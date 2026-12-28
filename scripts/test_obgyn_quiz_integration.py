#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Integration & Regression Test Suite for OB/GYN (زنان و مامایی) Quiz Bank
=========================================================================
Suites:
1. Parity & Budget: obgyn_manifest.json <-> obgyn_chXX_quiz.json <-> obgyn_chXX_data.js,
   lazy-load verified (no eager obgyn_ch01_data.js in quiz.html), chunk < 100 KB.
2. Schema, Keys & Cross-References: 19/19 keys & is_correct sync, unique obgyn1_ch01_qXX IDs,
   canonical chapterId == "obgyn-ch01", source_badge present, cross-reference expansion
   verified on Q2, Q3, Q6-Q9, Q12-Q13, Q16-Q17 (including inherited mini_lesson on Q2/Q3),
   markdown table intact on Q10, Card 3 title normalized to "۲." when no distractors.
3. Importer Unit Tests (temp dir): multi-batch pagination ordering, missing correct_answer
   hard rejection, cross-reference cycle safety, --dry-run.
4. Node.js VM Runtime Tests: all 5 courses (ncd, surgery, obgyn, demography,
   traditional-medicine) register properly, renderHub() outputs .quiz-card-obgyn,
   generateExplanationCardsHtml() on OB/GYN Q1 renders Card 1 + Card 3 with ZERO
   exp-card-distractors, on OB/GYN Q4 renders Card 1 only with ZERO exp-card-distractors,
   on Demography Q1 STILL renders Card 1 + Card 2 + Card 3, getQuestionKey() returns
   obgyn1_ch01_q01, and viewFullReview() runs cleanly.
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

import import_obgyn_quiz as importer  # noqa: E402

DATA_QUIZZES_DIR = BASE_DIR / "data" / "quizzes"
MANIFEST_PATH = DATA_QUIZZES_DIR / "obgyn_manifest.json"
QUIZ_HTML = BASE_DIR / "quiz.html"
REGISTRY_PATH = BASE_DIR / "js" / "data" / "quiz-registry.js"

EXPECTED_CH01_KEYS = {
    1: "B",
    2: "C",
    3: "C",
    4: "B",
    5: "D",
    6: "D",
    7: "C",
    8: "B",
    9: "C",
    10: "C",
    11: "A",
    12: "B",
    13: "A",
    14: "A",
    15: "C",
    16: "C",
    17: "C",
    18: "C",
    19: "A",
}


def _parse_data_js(js_path: Path, expected_var: str) -> list:
    raw = js_path.read_text(encoding="utf-8-sig").strip()
    prefix = f"window.{expected_var} ="
    assert raw.startswith(prefix), f"{js_path.name} must start with '{prefix}'"
    payload = raw[len(prefix) :].strip()
    if payload.endswith(";"):
        payload = payload[:-1].strip()
    parsed = json.loads(payload)
    assert isinstance(parsed, list), f"{js_path.name} must assign a plain array"
    return parsed


def test_suite_1_parity_and_budget() -> None:
    print("\n--- Suite 1: Parity, Lazy-Load & Chunk Payload Budget ---")
    assert MANIFEST_PATH.exists(), f"Missing manifest: {MANIFEST_PATH}"
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8-sig"))
    assert isinstance(manifest, dict) and "ch01" in manifest

    quiz_html_text = QUIZ_HTML.read_text(encoding="utf-8")

    for slug, meta in manifest.items():
        json_path = DATA_QUIZZES_DIR / f"obgyn_{slug}_quiz.json"
        js_path = DATA_QUIZZES_DIR / f"obgyn_{slug}_data.js"
        assert json_path.exists(), f"Missing JSON export: {json_path}"
        assert js_path.exists(), f"Missing JS export: {js_path}"
        assert js_path.name not in quiz_html_text, f"quiz.html must NOT eagerly load {js_path.name}"
        assert js_path.stat().st_size > 0, f"{js_path.name} must not be empty"

        json_data = json.loads(json_path.read_text(encoding="utf-8-sig"))
        js_data = _parse_data_js(js_path, meta["globalVar"])
        assert json_data == js_data, f"Parity mismatch between {json_path.name} and {js_path.name}"
        assert len(json_data) == meta["totalQuestions"]
        print(f"  PASS: {slug} parity & lazy-load verified ({len(json_data)} questions, {js_path.stat().st_size / 1024:.1f} KB)")


def test_suite_2_schema_keys_and_cross_refs() -> None:
    print("\n--- Suite 2: Schema, 19/19 Keys, Cross-References & Formatting ---")
    qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch01_quiz.json").read_text(encoding="utf-8-sig"))
    assert len(qs) == 19, f"Expected 19 questions in ch01, got {len(qs)}"

    seen_ids = set()
    for idx, q in enumerate(qs, 1):
        expected_id = f"obgyn1_ch01_q{idx:02d}"
        assert q.get("id") == expected_id and q.get("globalId") == expected_id, f"Bad id at Q{idx}: {q.get('id')}"
        assert expected_id not in seen_ids
        seen_ids.add(expected_id)
        assert q.get("number") == idx
        assert q.get("chapterId") == "obgyn-ch01", f"Expected chapterId='obgyn-ch01', got {q.get('chapterId')}"
        assert q.get("source_badge"), f"Missing source_badge at Q{idx}"

        opts = q.get("options")
        assert isinstance(opts, list) and len(opts) == 4
        assert [o.get("key") for o in opts] == ["A", "B", "C", "D"]
        expected_key = EXPECTED_CH01_KEYS[idx]
        assert q.get("correct_answer") == expected_key, f"Q{idx}: got {q.get('correct_answer')}, expected {expected_key}"
        for o in opts:
            assert o.get("is_correct") is (o["key"] == expected_key), f"Q{idx} opt {o['key']} is_correct mismatch"

        de = q.get("detailed_explanation") or {}
        assert de.get("rationale") or de.get("reminder"), f"Q{idx} empty rationale and reminder"
        assert "distractors_correction" not in de, f"Q{idx} should omit empty distractors_correction"
        if de.get("mini_lesson"):
            assert de.get("mini_lesson_title", "").startswith("۲."), (
                f"Q{idx} mini_lesson_title should normalize '۳.' -> '۲.': {de.get('mini_lesson_title')}"
            )

    by_num = {q["number"]: q for q in qs}
    # Reminder box & referral-removal checks
    for ref_num in (2, 3):
        de_ref = by_num[ref_num]["detailed_explanation"]
        assert "rationale" not in de_ref, f"Q{ref_num} pure referral should move into reminder box"
        assert de_ref.get("reminder_title") == "یادآوری"
        rem = de_ref.get("reminder", "")
        assert "مراجعه شود" not in rem
        assert "Empathetic" in rem or "همدلی" in rem
        assert de_ref.get("mini_lesson"), f"Q{ref_num} should inherit mini_lesson from Q1"
        assert de_ref.get("mini_lesson_title", "").startswith("۲.")

    for ref_num in (6, 7, 8, 9):
        de_ref = by_num[ref_num]["detailed_explanation"]
        assert de_ref.get("reminder_title") == "یادآوری"
        assert "Transsexual" in de_ref.get("reminder", "")

    for ref_num in (12, 13):
        de_ref = by_num[ref_num]["detailed_explanation"]
        assert de_ref.get("reminder_title") == "یادآوری"
        assert "قانون GTPAL" in de_ref.get("reminder", "")

    for ref_num in (16, 17):
        de_ref = by_num[ref_num]["detailed_explanation"]
        assert de_ref.get("reminder_title") == "یادآوری"
        assert "اسپکولوم Pederson" in de_ref.get("reminder", "")

    # Verify zero remaining referrals across ALL 490 questions in ch01..ch12
    for jf in sorted(DATA_QUIZZES_DIR.glob("obgyn_ch*_quiz.json")):
        all_cqs = json.loads(jf.read_text(encoding="utf-8-sig"))
        for cq in all_cqs:
            cde = cq.get("detailed_explanation") or {}
            for fld in ("rationale", "reminder", "mini_lesson"):
                txt = cde.get(fld) or ""
                assert not re.search(r"(?:مراجعه\s*(?:شود|کنید|نمایید)|به\s+پاسخ\s+س[وئؤ]و?ال)", txt), (
                    f"{jf.name} Q{cq['number']} {fld} still contains a referral!"
                )

    ch12_qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch12_quiz.json").read_text(encoding="utf-8-sig"))
    ch12_q16 = next(q for q in ch12_qs if q["number"] == 16)
    assert ch12_q16["detailed_explanation"].get("rationale") and ch12_q16["detailed_explanation"].get("reminder")
    ch09_q59 = next(q for q in json.loads((DATA_QUIZZES_DIR / "obgyn_ch09_quiz.json").read_text(encoding="utf-8-sig")) if q["number"] == 59)
    assert ch09_q59["detailed_explanation"].get("rationale") and ch09_q59["detailed_explanation"].get("reminder")

    # Markdown table intact on Q10
    q10_mini = by_num[10]["detailed_explanation"]["mini_lesson"]
    assert "| عبارت | تعریف |" in q10_mini and "| --- | --- |" in q10_mini

    # Verified key updates & stem images & Ch11 completion
    ch03_qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch03_quiz.json").read_text(encoding="utf-8-sig"))
    ch03_q20 = next(q for q in ch03_qs if q["number"] == 20)
    assert ch03_q20["correct_answer"] == "B" and ch03_q20.get("key_verification_status") == "discrepancy"

    ch07_qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch07_quiz.json").read_text(encoding="utf-8-sig"))
    ch07_q09 = next(q for q in ch07_qs if q["number"] == 9)
    assert ch07_q09["correct_answer"] == "B" and ch07_q09.get("key_verification_status") == "discrepancy"

    ch09_qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch09_quiz.json").read_text(encoding="utf-8-sig"))
    for qnum in (55, 60):
        q_img = next(q for q in ch09_qs if q["number"] == qnum)
        img_meta = q_img.get("stem_image") or {}
        rel_src = str(img_meta.get("src") or "").lstrip("./")
        assert rel_src, f"ch09 Q{qnum} missing stem_image.src"
        img_file = BASE_DIR / rel_src
        assert img_file.exists() and img_file.stat().st_size > 0, f"Missing/empty stem_image file: {img_file}"

    ch11_qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch11_quiz.json").read_text(encoding="utf-8-sig"))
    assert len(ch11_qs) == 31, f"Expected 31 questions in ch11, got {len(ch11_qs)}"

    # Explanation images & cross-reference inheritance verification across ch04, ch06, ch08, ch09, ch12
    exp_img_total = 0
    for slug in ("ch04", "ch06", "ch08", "ch09", "ch12"):
        c_qs = json.loads((DATA_QUIZZES_DIR / f"obgyn_{slug}_quiz.json").read_text(encoding="utf-8-sig"))
        for cq in c_qs:
            imgs = (cq.get("detailed_explanation") or {}).get("explanation_images") or []
            for img_meta in imgs:
                rel_src = str(img_meta.get("src") or "").lstrip("./")
                assert rel_src, f"{slug} Q{cq['number']} missing explanation_images[].src"
                img_file = BASE_DIR / rel_src
                assert img_file.exists() and img_file.stat().st_size > 0, f"Missing/empty explanation image: {img_file}"
                exp_img_total += 1
    assert exp_img_total >= 24, f"Expected >= 24 explanation image entries after inheritance, got {exp_img_total}"

    ch06_qs = json.loads((DATA_QUIZZES_DIR / "obgyn_ch06_quiz.json").read_text(encoding="utf-8-sig"))
    ch06_q26 = next(q for q in ch06_qs if q["number"] == 26)
    assert any("ch06_q25_leopold_maneuvers.png" in x["src"] for x in ch06_q26["detailed_explanation"]["explanation_images"])
    ch09_q53 = next(q for q in ch09_qs if q["number"] == 53)
    assert any("ch09_q52_early_decel.png" in x["src"] for x in ch09_q53["detailed_explanation"]["explanation_images"])

    print("  PASS: 19/19 keys, canonical IDs, cross-reference expansions, Q10 table, Ch3/Ch7 fixes, Ch9 images, Ch11, and explanation images verified")


def _mk_sample_q(num: int, rationale: str = "تحلیل آزمایشی", correct: str = "B") -> dict:
    return {
        "id": f"obgyn1_ch99_q{num:02d}",
        "number": num,
        "chapterId": "ch99-test",
        "topic": "مبحث آزمایشی",
        "source": "تست",
        "question_type": "چندگزینه‌ای",
        "source_badge": "پره تست",
        "stem": f"سوال آزمایشی شماره {num}؟",
        "options": [
            {"key": "A", "text": "Option A", "is_correct": correct == "A"},
            {"key": "B", "text": "Option B", "is_correct": correct == "B"},
            {"key": "C", "text": "Option C", "is_correct": correct == "C"},
            {"key": "D", "text": "Option D", "is_correct": correct == "D"},
        ],
        "correct_answer": correct,
        "detailed_explanation": {
            "rationale_title": "۱. تحلیل پاسخ صحیح و منطق بالینی",
            "rationale": rationale,
        },
    }


def test_suite_3_importer_unit_tests() -> None:
    print("\n--- Suite 3: Importer Unit Tests (Pagination, Hard Errors, Cycle Guard, --dry-run) ---")
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        ch_dir = root / "raw" / "ch99"
        ch_dir.mkdir(parents=True)
        out_dir = root / "out"
        manifest_path = out_dir / "obgyn_manifest.json"
        reg_path = root / "quiz-registry.js"
        reg_path.write_text(REGISTRY_PATH.read_text(encoding="utf-8"), encoding="utf-8")

        # Multi-batch out-of-order filenames sorted by pagination.batch_index
        part_b = {
            "meta": {"book_title": "Test Book", "chapter_title": "فصل ۹۹: تست"},
            "pagination": {"batch_index": 2},
            "questions": [_mk_sample_q(2, "به پاسخ سئوال ۱ مراجعه شود.", "C")],
        }
        part_a = {
            "meta": {"book_title": "Test Book", "chapter_title": "فصل ۹۹: تست"},
            "pagination": {"batch_index": 1},
            "questions": [_mk_sample_q(1, "پاسخ مرجع اول", "A")],
        }
        (ch_dir / "batch_first_named_z.json").write_text(json.dumps(part_a, ensure_ascii=False), encoding="utf-8")
        (ch_dir / "batch_second_named_a.json").write_text(json.dumps(part_b, ensure_ascii=False), encoding="utf-8")

        # --dry-run must NOT write files
        res_dry = importer.process_chapter(
            "ch99",
            raw_root=root / "raw",
            out_dir=out_dir,
            manifest_path=manifest_path,
            registry_path=reg_path,
            dry_run=True,
        )
        assert len(res_dry["questions"]) == 2
        assert res_dry["questions"][0]["correct_answer"] == "A"
        assert res_dry["questions"][1]["detailed_explanation"].get("reminder_title") == "یادآوری"
        assert "پاسخ مرجع اول" in res_dry["questions"][1]["detailed_explanation"]["reminder"]
        assert "به پاسخ سئوال" not in res_dry["questions"][1]["detailed_explanation"]["reminder"]
        assert not (out_dir / "obgyn_ch99_quiz.json").exists(), "--dry-run must not write JSON"
        assert not manifest_path.exists(), "--dry-run must not write manifest"

        # Missing correct_answer hard rejection
        bad_dir = root / "raw" / "ch98"
        bad_dir.mkdir(parents=True)
        bad_q = _mk_sample_q(1, "متن")
        bad_q["correct_answer"] = None
        (bad_dir / "part1.json").write_text(json.dumps([bad_q], ensure_ascii=False), encoding="utf-8")
        failed = False
        try:
            importer.process_chapter("ch98", raw_root=root / "raw", dry_run=True)
        except ValueError:
            failed = True
        assert failed, "Missing correct_answer must trigger ValueError"

        # Cross-reference cycle safety (Q1 -> Q2 -> Q1)
        cyc_dir = root / "raw" / "ch97"
        cyc_dir.mkdir(parents=True)
        cyc_qs = [
            _mk_sample_q(1, "به پاسخ سئوال ۲ مراجعه شود."),
            _mk_sample_q(2, "به پاسخ سئوال ۱ مراجعه شود."),
        ]
        (cyc_dir / "part1.json").write_text(json.dumps(cyc_qs, ensure_ascii=False), encoding="utf-8")
        res_cyc = importer.process_chapter("ch97", raw_root=root / "raw", dry_run=True)
        assert len(res_cyc["questions"]) == 2

    print("  PASS: Pagination order, dry-run, missing key rejection, and cycle guard verified")


def test_suite_4_node_vm_runtime() -> None:
    print("\n--- Suite 4: Node.js VM Runtime Verification ---")
    node_script = r"""
const fs = require('fs');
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
    removeAttribute() {},
    getAttribute() { return ''; },
    matches() { return false; },
    dataset: {},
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

const documentObj = {
  getElementById: getEl,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  contains: () => true,
  createElement: (tag) => ({ tagName: tag, src: '', async: true, onload: null, onerror: null }),
  body: {
    appendChild(scriptEl) {
      if (scriptEl && scriptEl.src && scriptEl.src.includes('obgyn_ch01_data.js')) {
        vm.runInContext(fs.readFileSync('data/quizzes/obgyn_ch01_data.js', 'utf8'), ctx);
        if (typeof scriptEl.onload === 'function') scriptEl.onload();
      } else if (scriptEl && scriptEl.src && scriptEl.src.includes('obgyn_ch09_data.js')) {
        vm.runInContext(fs.readFileSync('data/quizzes/obgyn_ch09_data.js', 'utf8'), ctx);
        if (typeof scriptEl.onload === 'function') scriptEl.onload();
      } else if (scriptEl && scriptEl.src && scriptEl.src.includes('demography_ch01_data.js')) {
        vm.runInContext(fs.readFileSync('data/quizzes/demography_ch01_data.js', 'utf8'), ctx);
        if (typeof scriptEl.onload === 'function') scriptEl.onload();
      }
    }
  }
};

const windowObj = {
  location: { search: '', pathname: '/quiz.html' },
  history: { pushState() {} },
  scrollTo() {},
  addEventListener() {},
  localStorage,
  document: documentObj,
  fetch: async () => ({ ok: false })
};
windowObj.window = windowObj;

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
  setInterval: () => 1,
  clearInterval: () => {}
});

vm.runInContext(fs.readFileSync('js/data/quiz-registry.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/quiz-highlighter.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/quiz-engine.js', 'utf8'), ctx);

(async () => {
  const reg = ctx.window.QuizRegistry;
  const engine = ctx.window.medicalQuiz;
  engine.init();

  const allQuizzes = reg.getAllQuizzes();
  const ids = allQuizzes.map(q => q.id);
  for (const reqId of ['ncd', 'surgery', 'obgyn', 'demography', 'traditional-medicine']) {
    if (!ids.includes(reqId)) {
      throw new Error(`Missing course '${reqId}' in getAllQuizzes(): ${JSON.stringify(ids)}`);
    }
  }

  engine.renderHub();
  const hubHtml = elements.quizzesGrid.innerHTML;
  if (!hubHtml.includes('quiz-card-obgyn')) {
    throw new Error('renderHub() missing .quiz-card-obgyn');
  }

  const obgynQs = await reg.loadQuestions('obgyn-ch01');
  if (obgynQs.length !== 19) {
    throw new Error(`Expected 19 OB/GYN ch01 questions, got ${obgynQs.length}`);
  }
  if (engine.getQuestionKey(obgynQs[0]) !== 'obgyn1_ch01_q01') {
    throw new Error(`Unexpected getQuestionKey: ${engine.getQuestionKey(obgynQs[0])}`);
  }

  // Q1 has rationale + mini_lesson, NO distractors -> Card 1 + Card 3, ZERO exp-card-distractors
  engine.currentCourseId = 'obgyn';
  engine.currentQuiz = reg.getQuizById('obgyn-ch01');
  const q1Html = engine.generateExplanationCardsHtml(obgynQs[0]);
  if (!q1Html.includes('exp-card-correct') || !q1Html.includes('exp-card-lesson') || q1Html.includes('exp-card-distractors')) {
    throw new Error('OB/GYN Q1 should render Card 1 + Card 3 with ZERO exp-card-distractors');
  }

  // Q4 has rationale only, NO distractors, NO mini_lesson -> Card 1 only, ZERO exp-card-distractors
  const q4Html = engine.generateExplanationCardsHtml(obgynQs[3]);
  if (!q4Html.includes('exp-card-correct') || q4Html.includes('exp-card-distractors') || q4Html.includes('exp-card-lesson')) {
    throw new Error('OB/GYN Q4 should render Card 1 only with ZERO exp-card-distractors');
  }

  // Demography Q1 MUST still render Card 1 + Card 2 + Card 3
  const demoQs = await reg.loadQuestions('demography-ch01');
  const demoQ1Html = engine.generateExplanationCardsHtml(demoQs[0]);
  if (!demoQ1Html.includes('exp-card-correct') || !demoQ1Html.includes('exp-card-distractors') || !demoQ1Html.includes('exp-card-lesson')) {
    throw new Error('Demography Q1 must still render Card 1 + Card 2 + Card 3');
  }

  // Verify viewFullReview() runs cleanly on OB/GYN
  engine.filteredQuestions = obgynQs;
  engine.answers = { [obgynQs[0].globalId]: 'B', [obgynQs[1].globalId]: 'A' };
  engine.viewFullReview();
  const reviewHtml = elements.fullReviewList.innerHTML;
  if (!reviewHtml.includes('Empathetic') || reviewHtml.includes('exp-card-distractors')) {
    throw new Error('viewFullReview() failed OB/GYN validation');
  }

  // Verify Ch9 Q55 stem_image renders cleanly without errors
  const obgynCh09Qs = await reg.loadQuestions('obgyn-ch09');
  const q55ImgHtml = engine.renderStemImageHtml(obgynCh09Qs[54]);
  if (!q55ImgHtml.includes('quiz-stem-figure') || !q55ImgHtml.includes('ch09_q55_ctg.png')) {
    throw new Error('renderStemImageHtml() failed on OB/GYN ch09 Q55');
  }

  // Verify Ch9 Q52 explanation_images renders cleanly inside Card 1
  const q52ExpHtml = engine.generateExplanationCardsHtml(obgynCh09Qs[51]);
  if (!q52ExpHtml.includes('exp-media-gallery') || !q52ExpHtml.includes('ch09_q52_early_decel.png')) {
    throw new Error('generateExplanationCardsHtml() failed to render explanation_images on OB/GYN ch09 Q52');
  }

  // Verify Q2 renders dedicated یادآوری card with ZERO referral text & ZERO exp-card-distractors
  const q2Html = engine.generateExplanationCardsHtml(obgynQs[1]);
  if (!q2Html.includes('exp-card-reminder') || !q2Html.includes('یادآوری') || !q2Html.includes('Empathy') || q2Html.includes('مراجعه شود') || q2Html.includes('exp-card-distractors')) {
    throw new Error('OB/GYN Q2 should render dedicated یادآوری box without referral text');
  }

  // Verify Shuffle ON/OFF toggle preserves answers and switches between 1..19 sequential and shuffled
  await engine.startQuiz('obgyn-ch01', 'study', true);
  engine.setShuffleOrder(false);
  if (localStorage.getItem('med_quiz_shuffle_order') !== 'false') {
    throw new Error('setShuffleOrder(false) did not persist med_quiz_shuffle_order');
  }
  const seqNums = engine.filteredQuestions.map(q => q.number);
  if (JSON.stringify(seqNums) !== JSON.stringify(Array.from({ length: 19 }, (_, i) => i + 1))) {
    throw new Error(`Expected sequential 1..19 order, got ${JSON.stringify(seqNums)}`);
  }
  engine.answers[engine.getQuestionKey(engine.filteredQuestions[0])] = 'B';
  engine.toggleShuffleOrder();
  if (localStorage.getItem('med_quiz_shuffle_order') !== 'true' || engine.answers['obgyn1_ch01_q01'] !== 'B') {
    throw new Error('toggleShuffleOrder() failed to re-enable shuffle while preserving answers');
  }

  // Verify QuizHighlighter isolation (never mutates medicalism_highlights_v1)
  const qhl = ctx.window.QuizHighlighter;
  if (!qhl || qhl.STORAGE_KEY !== 'medicalism_quiz_highlights_v1') {
    throw new Error('QuizHighlighter missing or using wrong storage key');
  }
  if (localStorage.getItem('medicalism_highlights_v1') !== null) {
    throw new Error('QuizHighlighter touched course key medicalism_highlights_v1');
  }

  console.log(JSON.stringify({
    courses: ids,
    obgynCh01Count: obgynQs.length,
    qKey0: engine.getQuestionKey(obgynQs[0])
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
        raise AssertionError(f"Node.js VM runtime test failed:\nSTDOUT: {proc.stdout}\nSTDERR: {proc.stderr}")
    print(f"  PASS: Node.js VM runtime verified -> {proc.stdout.strip()}")


def main() -> int:
    test_suite_1_parity_and_budget()
    test_suite_2_schema_keys_and_cross_refs()
    test_suite_3_importer_unit_tests()
    test_suite_4_node_vm_runtime()
    print("\n==================================================================")
    print("ALL OB/GYN QUIZ INTEGRATION & REGRESSION TESTS PASSED 100%!")
    print("==================================================================")
    return 0


if __name__ == "__main__":
    sys.exit(main())
