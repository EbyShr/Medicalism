#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Integration & Regression Test Suite for Demography (اصول جمعیت‌شناسی) Quiz Bank
================================================================================
Suites:
1. Parity: demography_manifest.json <-> demography_<slug>_quiz.json <-> demography_<slug>_data.js
2. Schema & Sync: unique demo_<slug>_qXX id == globalId, sequential number, chapterId,
   4 options A-D, zero duplicate options, is_correct & distractor sync, no Lawrence leakage
3. Rendering Safety & Anti-Bias: 0 rendering warnings, balanced A/B/C/D, 0 Latin in options
4. Importer Unit Tests: fence stripping, Lawrence override, hard-error rejection, --fix,
   --balance-shuffle with non-colliding گزینه X / گزینه **X** remapping
5. Node.js Runtime & Regression Tests: load quiz-registry.js & quiz-engine.js in Node vm
   verifying ncd, surgery, demography registration, prepareQuestions(), renderHub(),
   generateExplanationCardsHtml(), and viewFullReview()
6. Existing NCD & Surgery File Integrity Check + optional Playwright E2E if installed
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = BASE_DIR / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

import import_demography_quiz as importer  # noqa: E402

DATA_QUIZZES_DIR = BASE_DIR / "data" / "quizzes"
MANIFEST_PATH = DATA_QUIZZES_DIR / "demography_manifest.json"
REGISTRY_PATH = BASE_DIR / "js" / "data" / "quiz-registry.js"
ENGINE_PATH = BASE_DIR / "js" / "quiz-engine.js"


def _parse_data_js(js_path: Path, expected_var: str) -> list:
    raw = js_path.read_text(encoding="utf-8-sig").strip()
    prefix = f"window.{expected_var} ="
    assert raw.startswith(prefix), f"{js_path.name} must start with '{prefix}'"
    payload = raw[len(prefix) :].strip()
    if payload.endswith(";"):
        payload = payload[:-1].strip()
    parsed = json.loads(payload)
    assert isinstance(parsed, list), f"{js_path.name} must assign a plain array, got {type(parsed).__name__}"
    return parsed


def test_suite_1_parity() -> None:
    print("\n--- Suite 1: Manifest <-> JSON <-> _data.js Parity ---")
    assert MANIFEST_PATH.exists(), f"Missing manifest: {MANIFEST_PATH}"
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8-sig"))
    assert isinstance(manifest, dict) and len(manifest) >= 1, "Manifest must contain at least 1 chapter"

    for slug, meta in manifest.items():
        json_path = DATA_QUIZZES_DIR / f"demography_{slug}_quiz.json"
        js_path = DATA_QUIZZES_DIR / f"demography_{slug}_data.js"
        assert json_path.exists(), f"Missing JSON export: {json_path}"
        assert js_path.exists(), f"Missing JS export: {js_path}"

        json_data = json.loads(json_path.read_text(encoding="utf-8-sig"))
        assert isinstance(json_data, list), f"{json_path.name} must be a plain array"
        js_data = _parse_data_js(js_path, meta["globalVar"])
        assert json_data == js_data, f"Parity mismatch between {json_path.name} and {js_path.name}"
        assert len(json_data) == meta["totalQuestions"], (
            f"{slug}: manifest count {meta['totalQuestions']} != actual {len(json_data)}"
        )
        print(f"  PASS: {slug} parity verified ({len(json_data)} questions)")


def test_suite_2_schema_and_sync() -> None:
    print("\n--- Suite 2: Schema Compliance, Option Sync & Zero Lawrence Leakage ---")
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8-sig"))
    global_ids: set[str] = set()

    for slug, meta in manifest.items():
        questions = json.loads((DATA_QUIZZES_DIR / f"demography_{slug}_quiz.json").read_text(encoding="utf-8-sig"))
        for idx, q in enumerate(questions, 1):
            expected_id = f"demo_{slug}_q{idx:02d}"
            assert q.get("id") == expected_id, f"Expected id={expected_id}, got {q.get('id')}"
            assert q.get("globalId") == expected_id, f"Expected globalId={expected_id}, got {q.get('globalId')}"
            assert expected_id not in global_ids, f"Duplicate globalId: {expected_id}"
            global_ids.add(expected_id)

            assert q.get("number") == idx, f"{expected_id}: number={q.get('number')} != {idx}"
            assert q.get("chapterId") == meta["id"], f"{expected_id}: chapterId={q.get('chapterId')} != {meta['id']}"

            opts = q.get("options")
            assert isinstance(opts, list) and len(opts) == 4, f"{expected_id}: options count != 4"
            keys = [o.get("key") for o in opts]
            assert keys == ["A", "B", "C", "D"], f"{expected_id}: keys={keys}"
            opt_texts = [re.sub(r"\s+", " ", o.get("text", "")).strip() for o in opts]
            assert len(set(opt_texts)) == 4, f"{expected_id}: duplicate option text"

            corr = q.get("correct_answer")
            assert corr in ("A", "B", "C", "D"), f"{expected_id}: invalid correct_answer={corr}"

            de = q.get("detailed_explanation")
            assert isinstance(de, dict), f"{expected_id}: missing detailed_explanation"
            assert "lawrence_lesson" not in de, f"{expected_id}: lawrence_lesson must not be emitted"
            for title_key in ("rationale_title", "distractors_title", "mini_lesson_title"):
                title_val = str(de.get(title_key) or "")
                assert title_val.strip(), f"{expected_id}: empty {title_key}"
                low = title_val.lower()
                assert "لارنس" not in low and "بیمار" not in low and "lawrence" not in low, (
                    f"{expected_id}: leaked clinical/Lawrence word in {title_key}: {title_val}"
                )

            dist_list = de.get("distractors_correction")
            assert isinstance(dist_list, list) and len(dist_list) == 3, (
                f"{expected_id}: distractors_correction must have 3 wrong items"
            )
            dist_by_key = {d.get("key"): d for d in dist_list}
            assert corr not in dist_by_key, f"{expected_id}: correct answer {corr} leaked into distractors_correction"

            for o in opts:
                k = o["key"]
                if k == corr:
                    assert o.get("is_correct") is True
                    assert o.get("explanation") == importer.CORRECT_OPTION_EXPLANATION
                else:
                    assert o.get("is_correct") is False
                    d = dist_by_key.get(k)
                    assert d is not None and d.get("option") == k
                    assert o.get("explanation") and o["explanation"] == d.get("why_incorrect"), (
                        f"{expected_id} opt {k}: explanation != distractors_correction.why_incorrect"
                    )
        print(f"  PASS: {slug} schema & sync verified ({len(questions)} questions)")


def test_suite_3_rendering_and_antibias() -> None:
    print("\n--- Suite 3: Rendering Safety & Anti-Bias Policy ---")
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8-sig"))
    for slug in manifest:
        questions = json.loads((DATA_QUIZZES_DIR / f"demography_{slug}_quiz.json").read_text(encoding="utf-8-sig"))
        report = importer.inspect_quality_and_rendering(questions)
        assert not report["rendering_warnings"], f"{slug} rendering warnings: {report['rendering_warnings']}"
        assert not report["bias_warnings"], f"{slug} bias warnings: {report['bias_warnings']}"
        assert not report["latin_option_warnings"], f"{slug} latin option warnings: {report['latin_option_warnings']}"
        print(f"  PASS: {slug} 0 rendering warnings, balanced distribution, 0 Latin options")


def _sample_question(num: int = 1, correct: str = "A", extra_opt_md: bool = False) -> dict:
    return {
        "id": num,
        "number": num,
        "chapterId": "demography-ch99",
        "topic": "آزمایش",
        "source": "تست",
        "stem": "**سوال** آزمایشی با $x = 5$؟" if extra_opt_md else f"صورت سوال آزمایشی شماره {num}؟",
        "options": [
            {
                "key": "A",
                "text": "**گزینه** اول" if extra_opt_md else f"متن گزینه اول سوال {num}",
                "is_correct": correct == "A",
                "explanation": "گزینه **B** نادرست است." if correct != "A" else "متن قدیمی",
            },
            {
                "key": "B",
                "text": f"متن گزینه دوم سوال {num}",
                "is_correct": correct == "B",
                "explanation": "بررسی گزینه B: گزینه A نادرست است.\nخط دوم<br><u>تست</u>" if extra_opt_md else "توضیح رد گزینه B در مقایسه با گزینه A.",
            },
            {
                "key": "C",
                "text": f"متن گزینه سوم سوال {num}",
                "is_correct": correct == "C",
                "explanation": "توضیح رد گزینه C در برابر گزینه **A**.",
            },
            {
                "key": "D",
                "text": f"متن گزینه چهارم سوال {num}",
                "is_correct": correct == "D",
                "explanation": "توضیح رد گزینه D.",
            },
        ],
        "correct_answer": correct,
        "detailed_explanation": {
            "rationale_title": "۱. تحلیل پاسخ صحیح و مسیر مدیریت بیمار",
            "rationale": "# تیتر\nبررسی `فرمول` $\\Delta = x \\neq 0$ و گزینه A.",
            "distractors_title": "۲. کالبدشکافی لارنس",
            "distractors_correction": [],
            "mini_lesson_title": "",
            "lawrence_lesson": "درسنامه `کد` با $\\sqrt{4}$ و گزینه **A**.",
        },
    }


def test_suite_4_importer_unit_tests() -> None:
    print("\n--- Suite 4: Importer Unit Tests (Fences, Hard Errors, --fix, --balance-shuffle) ---")
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)

        # 4a. Markdown fence stripping + Lawrence title override + --fix + --balance-shuffle
        ch_dir = root / "raw" / "ch99"
        ch_dir.mkdir(parents=True)
        out_dir = root / "out"
        manifest_path = out_dir / "demography_manifest.json"
        reg_path = root / "quiz-registry.js"
        reg_path.write_text(REGISTRY_PATH.read_text(encoding="utf-8"), encoding="utf-8")

        p1 = [_sample_question(1, "A", extra_opt_md=True), _sample_question(2, "A")]
        p2 = [_sample_question(3, "A"), _sample_question(4, "A")]
        (ch_dir / "part1.json").write_text("```json\n" + json.dumps(p1, ensure_ascii=False) + "\n```\n", encoding="utf-8")
        (ch_dir / "part2.json").write_text(json.dumps(p2, ensure_ascii=False), encoding="utf-8")

        res = importer.process_chapter(
            "ch99",
            raw_root=root / "raw",
            out_dir=out_dir,
            manifest_path=manifest_path,
            registry_path=reg_path,
            apply_fix=True,
            balance_shuffle=True,
            dry_run=False,
        )
        qs = res["questions"]
        assert len(qs) == 4
        assert [q["correct_answer"] for q in qs] == ["B", "D", "A", "C"], "Balanced shuffle failed"
        assert res["report"]["rendering_warnings"] == [], f"--fix left warnings: {res['report']['rendering_warnings']}"

        q1 = qs[0]
        assert q1["detailed_explanation"]["rationale_title"] == importer.CANONICAL_TITLES["rationale_title"]
        assert q1["detailed_explanation"]["distractors_title"] == importer.CANONICAL_TITLES["distractors_title"]
        assert q1["detailed_explanation"]["mini_lesson_title"] == importer.CANONICAL_TITLES["mini_lesson_title"]
        assert "lawrence_lesson" not in q1["detailed_explanation"]
        # Q1 original correct A -> mapped to B; check rationale & mini_lesson remapped 'گزینه A' -> 'گزینه B' without collision
        assert "گزینه B" in q1["detailed_explanation"]["rationale"]
        assert "گزینه **B**" in q1["detailed_explanation"]["mini_lesson"]
        # Original opt B ('متن گزینه دوم سوال 1') should now be one of A/C/D and its explanation should reference گزینه B (new correct)
        moved_opt2 = next(o for o in q1["options"] if "گزینه دوم" in o["text"])
        assert "گزینه B" in moved_opt2["explanation"], f"Expected remapped 'گزینه B', got: {moved_opt2['explanation']}"

        # 4b. Hard error tests
        bad_cases = [
            ("bad_json", "{not valid json"),
            ("three_opts", json.dumps([{**_sample_question(1), "options": _sample_question(1)["options"][:3]}], ensure_ascii=False)),
            (
                "dup_opt_text",
                json.dumps(
                    [
                        {
                            **_sample_question(1),
                            "options": [
                                {**_sample_question(1)["options"][0], "text": "تکراری"},
                                {**_sample_question(1)["options"][1], "text": "تکراری"},
                                _sample_question(1)["options"][2],
                                _sample_question(1)["options"][3],
                            ],
                        }
                    ],
                    ensure_ascii=False,
                ),
            ),
            (
                "missing_rationale",
                json.dumps(
                    [
                        {
                            **_sample_question(1),
                            "detailed_explanation": {"rationale": ""},
                        }
                    ],
                    ensure_ascii=False,
                ),
            ),
            (
                "missing_distractor",
                json.dumps(
                    [
                        {
                            **_sample_question(1),
                            "options": [
                                _sample_question(1)["options"][0],
                                {**_sample_question(1)["options"][1], "explanation": ""},
                                _sample_question(1)["options"][2],
                                _sample_question(1)["options"][3],
                            ],
                        }
                    ],
                    ensure_ascii=False,
                ),
            ),
        ]
        for name, payload in bad_cases:
            bad_dir = root / "raw" / name
            bad_dir.mkdir(parents=True)
            (bad_dir / "part1.json").write_text(payload, encoding="utf-8")
            failed = False
            try:
                importer.process_chapter(name, raw_root=root / "raw", dry_run=True)
            except ValueError:
                failed = True
            assert failed, f"Hard-error case '{name}' did not abort!"

    print("  PASS: All importer unit tests passed")


def test_suite_5_node_runtime_and_regression() -> None:
    print("\n--- Suite 5: Node.js Runtime & Zero-Regression Tests (ncd, surgery, demography) ---")
    node_script = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeEl(id) {
  return {
    id,
    style: {},
    innerHTML: '',
    textContent: '',
    value: '',
    disabled: false,
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, f) { if (f === undefined) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); } else if (f) { this._set.add(c); } else { this._set.delete(c); } },
      contains(c) { return this._set.has(c); }
    },
    addEventListener() {},
    setAttribute() {},
    getAttribute() { return ''; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    scrollIntoView() {}
  };
}

const elements = {};
const getEl = (id) => (elements[id] = elements[id] || makeEl(id));

const storage = new Map();
const localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear()
};

const windowObj = {
  location: { search: '', pathname: '/quiz.html' },
  history: { pushState() {} },
  scrollTo() {},
  addEventListener() {},
  localStorage
};

const documentObj = {
  getElementById: getEl,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  contains: () => true,
  createElement: () => makeEl('script'),
  body: { appendChild() {} }
};

const ctx = vm.createContext({
  window: windowObj,
  document: documentObj,
  localStorage,
  console,
  URLSearchParams,
  alert: () => {},
  confirm: () => true,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  fetch: async () => ({ ok: false })
});
windowObj.window = windowObj;
windowObj.document = documentObj;

// Preload all Demography _data.js files listed in demography_manifest.json
const manifest = JSON.parse(fs.readFileSync('data/quizzes/demography_manifest.json', 'utf8'));
const manifestEntries = Object.values(manifest);
let expectedDemoTotal = 0;
for (const entry of manifestEntries) {
  expectedDemoTotal += Number(entry.totalQuestions || 0);
  const dataPath = `data/quizzes/demography_${entry.slug}_data.js`;
  vm.runInContext(fs.readFileSync(dataPath, 'utf8'), ctx);
}
vm.runInContext(fs.readFileSync('js/data/quiz-registry.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/quiz-engine.js', 'utf8'), ctx);

(async () => {
  const reg = ctx.window.QuizRegistry;
  const quizzes = reg.getAllQuizzes();
  const ids = quizzes.map(q => q.id);
  if (!ids.includes('ncd') || !ids.includes('surgery') || !ids.includes('demography')) {
    throw new Error('Missing expected courses in getAllQuizzes(): ' + JSON.stringify(ids));
  }

  const ncd = reg.getQuizById('ncd');
  const surg = reg.getQuizById('surgery');
  const demo = reg.getQuizById('demography');

  if (ncd.totalQuestions !== 295) throw new Error('NCD totalQuestions changed: ' + ncd.totalQuestions);
  if (surg.chapters.filter(c => !c.isAll).length !== 25) throw new Error('Surgery chapter count changed');
  if (demo.totalQuestions !== expectedDemoTotal) {
    throw new Error(`Demography totalQuestions ${demo.totalQuestions} !== expected ${expectedDemoTotal}`);
  }

  const demoQs = await reg.loadQuestions('demography-all');
  if (demoQs.length !== expectedDemoTotal) {
    throw new Error(`demography-all loaded ${demoQs.length} !== expected ${expectedDemoTotal}`);
  }
  for (const q of demoQs) {
    if (!String(q.globalId || '').startsWith('demo_') || q.globalId !== q.id) {
      throw new Error(`prepareQuestions corrupted demo_ globalId: id=${q.id}, globalId=${q.globalId}`);
    }
  }

  const engine = ctx.window.medicalQuiz;
  engine.cacheDom();
  engine.renderHub();
  const hubHtml = elements.quizzesGrid.innerHTML;
  if (!hubHtml.includes('data-quiz-id="ncd"')) throw new Error('Hub missing NCD card');
  if (!hubHtml.includes('quiz-card-surgery')) throw new Error('Hub missing Surgery card');
  if (!hubHtml.includes('quiz-card-demography')) throw new Error('Hub missing Demography card');

  // Verify explanation cards & viewFullReview for Demography vs Surgery
  engine.currentCourseId = 'demography';
  engine.currentQuiz = reg.getQuizById('demography-ch01');
  engine.filteredQuestions = demoQs;
  engine.answers = { [demoQs[0].globalId]: demoQs[0].correct_answer };
  engine.viewFullReview();
  const demoReviewHtml = elements.fullReviewList.innerHTML;
  if (demoReviewHtml.includes('لارنس')) throw new Error('Demography full review leaked لارنس');
  if (!demoReviewHtml.includes('منطق جمعیت‌شناختی')) throw new Error('Demography full review missing expected header/title');

  engine.currentCourseId = 'surgery';
  engine.currentQuiz = reg.getQuizById('surgery-ch10-hernia');
  engine.viewFullReview();
  const surgReviewHtml = elements.fullReviewList.innerHTML;
  if (!surgReviewHtml.includes('درسنامه بالینی لارنس')) throw new Error('Surgery full review header regression');

  console.log(JSON.stringify({
    courses: ids,
    ncdTotal: ncd.totalQuestions,
    surgeryChapters: surg.chapters.filter(c => !c.isAll).length,
    demographyTotal: demo.totalQuestions,
    demoLoaded: demoQs.length
  }));
})().catch(err => {
  console.error(err);
  process.exit(1);
});
"""
    proc = subprocess.run(
        ["node", "-e", node_script],
        cwd=str(BASE_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if proc.returncode != 0:
        raise AssertionError(f"Node.js runtime test failed:\nSTDOUT: {proc.stdout}\nSTDERR: {proc.stderr}")
    print(f"  PASS: Node.js runtime verified -> {proc.stdout.strip()}")


def test_suite_6_existing_ncd_surgery_integrity_and_optional_playwright() -> None:
    print("\n--- Suite 6: Existing NCD & Surgery File Integrity (+ Optional Playwright) ---")
    reg_text = REGISTRY_PATH.read_text(encoding="utf-8")
    file_urls = re.findall(r"fileUrl\s*:\s*['\"](\./data/quizzes/[^'\"]+_quiz\.json)['\"]", reg_text)
    assert len(file_urls) >= 35, f"Expected >= 35 quiz fileUrls, found {len(file_urls)}"

    for rel in file_urls:
        json_p = BASE_DIR / rel.lstrip("./")
        js_p = BASE_DIR / rel.lstrip("./").replace("_quiz.json", "_data.js")
        assert json_p.exists(), f"Missing quiz JSON: {json_p}"
        assert js_p.exists(), f"Missing quiz JS: {js_p}"
        data = json.loads(json_p.read_text(encoding="utf-8-sig"))
        qs = data if isinstance(data, list) else (data.get("questions") if isinstance(data, dict) else None)
        assert isinstance(qs, list) and len(qs) > 0, f"Empty or invalid JSON questions: {json_p}"
    print(f"  PASS: All {len(file_urls)} registered quiz JSON + _data.js files exist and parse cleanly")

    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except ImportError:
        print("  INFO: Playwright not installed in Python environment; skipping browser E2E check.")
        return

    chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    if not Path(chrome_path).exists():
        chrome_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    quiz_url = f"file:///{(BASE_DIR / 'quiz.html').as_posix()}"

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome_path, headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(quiz_url)
        page.wait_for_load_state("networkidle")
        assert page.locator(".quiz-card-demography").is_visible(), "Demography card must be visible in Hub"
        page.locator(".quiz-card-demography button.btn-open-course").click()
        page.wait_for_timeout(250)
        assert page.locator("#quizCourseView").is_visible()
        page.close()
        browser.close()
    print("  PASS: Playwright browser E2E verified")


def main() -> int:
    test_suite_1_parity()
    test_suite_2_schema_and_sync()
    test_suite_3_rendering_and_antibias()
    test_suite_4_importer_unit_tests()
    test_suite_5_node_runtime_and_regression()
    test_suite_6_existing_ncd_surgery_integrity_and_optional_playwright()
    print("\n==================================================================")
    print("ALL DEMOGRAPHY QUIZ INTEGRATION & REGRESSION TESTS PASSED 100%!")
    print("==================================================================")
    return 0


if __name__ == "__main__":
    sys.exit(main())
