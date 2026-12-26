#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Integration & Regression Test Suite for Traditional Medicine (طب سنتی) Quiz Bank
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_JS = BASE_DIR / "data" / "quizzes" / "traditional_medicine_data.js"
DATA_JSON = BASE_DIR / "data" / "quizzes" / "traditional_medicine_quiz.json"
QUIZ_HTML = BASE_DIR / "quiz.html"
QUIZ_CSS = BASE_DIR / "css" / "quiz.css"
REGISTRY_JS = BASE_DIR / "js" / "data" / "quiz-registry.js"
ENGINE_JS = BASE_DIR / "js" / "quiz-engine.js"

# Visually verified end-of-file answer key from PDF pages 19-21 (1..80)
EXPECTED_PERSIAN_KEY = (
    "ج د ب د ب ج الف ج ج الف "
    "د الف د ج ج ج د د د ج "
    "د د ب الف الف ج د د الف ج "
    "ب ج د ب ج د د الف ج د "
    "الف د د ج ج ب الف د الف ج "
    "ب ج ب د د ب الف د د الف "
    "د الف ج ج د الف د الف ب ج "
    "د د د ج الف ب د د د ج"
).split()

PERSIAN_TO_KEY = {"الف": "A", "ب": "B", "ج": "C", "د": "D"}

OCR_LIGATURE_BUGS = [
    "سالمتی",
    "طوالنی",
    "عالج",
    "عالئم",
    "اخالط",
    "فضوالت",
    "بالفاصله",
    "باال",
    "داللت",
    "الغری",
    "گالبی",
    "باقال",
    "صالبت",
    "اختالل",
    "مالیم",
    "دالئل",
    "حاالت",
    "الزم",
    "معموال",
    "والسالم",
]


def test_data_parity_and_keys() -> list[dict]:
    print("--- Test 1: Data Parity, Schema, OCR Cleanliness & 80/80 Key Alignment ---")
    assert DATA_JS.exists(), f"Missing {DATA_JS}"
    assert DATA_JSON.exists(), f"Missing {DATA_JSON}"

    json_data = json.loads(DATA_JSON.read_text(encoding="utf-8-sig"))
    raw_js = DATA_JS.read_text(encoding="utf-8-sig").strip()
    prefix = "window.TRADITIONAL_MEDICINE_DATA ="
    assert raw_js.startswith(prefix), "JS file must assign window.TRADITIONAL_MEDICINE_DATA"
    js_payload = raw_js[len(prefix) :].strip().rstrip(";").strip()
    js_data = json.loads(js_payload)

    assert json_data == js_data, "JSON and JS datasets differ"
    assert len(json_data) == 80, f"Expected 80 questions, got {len(json_data)}"
    assert len(EXPECTED_PERSIAN_KEY) == 80

    seen_ids = set()
    for idx, q in enumerate(json_data, 1):
        expected_id = f"trad_q{idx}"
        assert q["id"] == expected_id and q["globalId"] == expected_id, f"Bad ID at {idx}: {q}"
        assert expected_id not in seen_ids
        seen_ids.add(expected_id)
        assert q["number"] == idx
        assert q["explanation"] == "", f"{expected_id} must have empty explanation"
        assert "detailed_explanation" not in q, f"{expected_id} must not have detailed_explanation"

        expected_key = PERSIAN_TO_KEY[EXPECTED_PERSIAN_KEY[idx - 1]]
        assert q["correct_answer"] == expected_key, (
            f"Key mismatch at Q{idx}: got {q['correct_answer']}, expected {expected_key}"
        )

        opts = q["options"]
        assert len(opts) == 4 and [o["key"] for o in opts] == ["A", "B", "C", "D"]
        assert sum(1 for o in opts if o["is_correct"]) == 1
        correct_opt = next(o for o in opts if o["is_correct"])
        assert correct_opt["key"] == expected_key

        all_text = " ".join([q["stem"]] + [o["text"] for o in opts])
        for bug in OCR_LIGATURE_BUGS:
            assert bug not in all_text, f"OCR ligature artifact {bug!r} found in Q{idx}: {all_text}"

    print("  PASS: 80/80 questions verified, 100% key match, 0 OCR ligature bugs.")
    return json_data


def test_lazy_load_and_payload() -> None:
    print("--- Test 2: Lazy-Load Architecture & Static Payload ---")
    html = QUIZ_HTML.read_text(encoding="utf-8")
    assert "traditional_medicine_data.js" not in html, (
        "quiz.html must NOT eagerly load traditional_medicine_data.js"
    )
    total_static = sum(
        p.stat().st_size
        for p in [
            QUIZ_HTML,
            QUIZ_CSS,
            BASE_DIR / "js" / "universal-shell.js",
            REGISTRY_JS,
            ENGINE_JS,
        ]
    )
    print(f"  Static payload (HTML + CSS + Shell + Registry + Engine): {total_static / 1024:.1f} KB")
    print(f"  Lazy data chunk (traditional_medicine_data.js): {DATA_JS.stat().st_size / 1024:.1f} KB")


def test_node_runtime() -> None:
    print("--- Test 3: Node.js Runtime Verification ---")
    node_script = r"""
const fs = require('fs');
const vm = require('vm');

const store = {};
const elements = {};
function makeEl(id) {
  return {
    id,
    style: {},
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, force) { if (force === undefined) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); } else if (force) { this._set.add(c); } else { this._set.delete(c); } },
      contains(c) { return this._set.has(c); }
    },
    innerHTML: '',
    textContent: '',
    disabled: false,
    setAttribute() {},
    getAttribute() { return null; },
    addEventListener() {},
    querySelector() { return makeEl(id + '_child'); },
    querySelectorAll() { return []; },
    closest() { return null; },
    scrollIntoView() {}
  };
}
[
  'quizHubView','quizCourseView','quizActiveView','quizScorecardView','quizzesGrid',
  'courseCategoryBadge','courseTotalBadge','courseTitle','courseDesc','courseModeStudy',
  'courseModeExam','courseTopicDropdown','courseDropdownTrigger','courseDropdownSelectedText',
  'courseDropdownMenu','courseTopicSearchInput','courseDropdownList','btnStartConfiguredQuiz',
  'btnStartConfiguredText','courseChaptersGrid','courseFlagshipSpotlight','activeQuizTitle',
  'questionCounter','questionTopicTag','questionSubmetaBar','quizProgressFill','quizTimerDisplay',
  'quizTimerWrapper','batchIndicatorBadge','batchIndicatorText','btnShuffleOrder','btnFlagQuestion',
  'btnModeStudy','btnModeExam','quizQuestionCard','questionStem','optionsList','shortAnswerActionBox',
  'explanationCard','explanationHeaderBadge','explanationBannersStack','explanationCardsContainer',
  'btnPrevQuestion','btnNextQuestion','btnNextBatch','btnSubmitExam','btnResetQuiz',
  'btnOpenMatrix','btnBackToHub','matrixModal','matrixGrid','matrixCloseBtn',
  'questionPacingTimer','questionPacingDisplay','courseFloatingActionBar','floatingSelectedText',
  'perfTotalAnswered','perfAccuracy','perfFlaggedCount','perfIncorrectCount',
  'fullReviewSection','fullReviewList'
].forEach(id => { elements[id] = makeEl(id); });

const documentObj = {
  body: {
    appendChild(scriptEl) {
      if (scriptEl && scriptEl.src && scriptEl.src.includes('traditional_medicine_data.js')) {
        vm.runInContext(fs.readFileSync('data/quizzes/traditional_medicine_data.js', 'utf8'), ctx);
        if (typeof scriptEl.onload === 'function') scriptEl.onload();
      }
    }
  },
  getElementById(id) { return elements[id] || null; },
  querySelector() { return null; },
  createElement(tag) { return { tagName: tag, src: '', async: true, onload: null, onerror: null }; },
  addEventListener() {},
  contains() { return false; }
};

const windowObj = {
  location: { search: '', pathname: '/quiz.html' },
  history: { pushState() {} },
  scrollTo() {},
  addEventListener() {},
  localStorage: {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  },
  document: documentObj,
  fetch: async () => ({ ok: false })
};
windowObj.window = windowObj;

const ctx = vm.createContext({
  window: windowObj,
  document: documentObj,
  localStorage: windowObj.localStorage,
  URLSearchParams,
  console,
  setTimeout,
  clearTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
  alert: () => {},
  confirm: () => true
});

vm.runInContext(fs.readFileSync('js/data/quiz-registry.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/quiz-engine.js', 'utf8'), ctx);

(async () => {
  const reg = ctx.window.QuizRegistry;
  const engine = ctx.window.medicalQuiz;
  engine.cacheDom();

  // Confirm lazy-loaded initially (not preloaded)
  if (ctx.window.TRADITIONAL_MEDICINE_DATA !== undefined) {
    throw new Error('TRADITIONAL_MEDICINE_DATA should NOT be preloaded on initial startup');
  }

  // Confirm Hub Card renders
  engine.renderHub();
  const hubHtml = elements.quizzesGrid.innerHTML;
  if (!hubHtml.includes('quiz-card-traditional-medicine') || !hubHtml.includes('بانک نمونه سوالات طب سنتی')) {
    throw new Error('Hub missing Traditional Medicine card');
  }

  // Lazy load all 3 batches via dynamic <script> injection
  const b1 = await reg.loadQuestions('traditional-medicine-b1');
  const b2 = await reg.loadQuestions('traditional-medicine-b2');
  const b3 = await reg.loadQuestions('traditional-medicine-b3');
  const all = await reg.loadQuestions('traditional-medicine-all');
  if (b1.length !== 27 || b2.length !== 27 || b3.length !== 26 || all.length !== 80) {
    throw new Error(`Unexpected batch counts: ${b1.length}, ${b2.length}, ${b3.length}, all=${all.length}`);
  }

  // Verify hasExplanationContent() is false for all 80 Trad Med questions
  for (const q of all) {
    if (engine.hasExplanationContent(q)) {
      throw new Error(`Expected hasExplanationContent=false for ${q.id}`);
    }
  }

  // Verify canShuffleOptions() guard
  const posSamples = [
    { stem: 'سوال تستی؟', options: [{key:'A',text:'گزینه ۱'},{key:'B',text:'گزینه ۲'},{key:'C',text:'گزینه ۳'},{key:'D',text:'همه موارد'}] },
    { stem: 'سوال تستی؟', options: [{key:'A',text:'گزینه ۱'},{key:'B',text:'گزینه ۲'},{key:'C',text:'گزینه ۳'},{key:'D',text:'هیچ‌کدام'}] },
    { stem: 'سوال تستی؟', options: [{key:'A',text:'گزینه ۱'},{key:'B',text:'گزینه ۲'},{key:'C',text:'الف و ب'},{key:'D',text:'گزینه ۴'}] },
    { stem: 'سوال تستی؟', options: [{key:'A',text:'گزینه ۱'},{key:'B',text:'گزینه ۲'},{key:'C',text:'ب و ج صحیح است'},{key:'D',text:'گزینه ۴'}] },
    { stem: 'سوال تستی؟', options: [{key:'A',text:'گزینه ۱'},{key:'B',text:'گزینه ۲'},{key:'C',text:'گزینه ۱ و ۲'},{key:'D',text:'گزینه ۴'}] },
    { stem: 'سوال تستی؟', options: [{key:'A',text:'گزینه ۱'},{key:'B',text:'موارد بالا'},{key:'C',text:'گزینه ۳'},{key:'D',text:'گزینه ۴'}] },
  ];
  posSamples.forEach((s, i) => {
    if (engine.canShuffleOptions(s)) {
      throw new Error(`canShuffleOptions() should return false for sample #${i}`);
    }
  });
  if (!engine.canShuffleOptions(all[0])) {
    throw new Error('canShuffleOptions() should return true for standard Trad Med question');
  }

  // Verify generateExplanationCardsHtml returns '' and viewFullReview omits explanation cards
  if (engine.generateExplanationCardsHtml(all[0]) !== '') {
    throw new Error('generateExplanationCardsHtml must return empty string for no-explanation question');
  }
  await engine.startQuiz('traditional-medicine-b1', 'exam', true);
  engine.handleOptionSelection(engine.filteredQuestions[0].correct_answer);
  const wrongOpt = engine.filteredQuestions[1].options.find(o => o.key !== engine.filteredQuestions[1].correct_answer).key;
  engine.goToNextQuestion();
  engine.handleOptionSelection(wrongOpt);
  engine.toggleFlagCurrent();
  engine.submitExam();
  engine.viewFullReview();
  const revHtml = elements.fullReviewList.innerHTML;
  if (revHtml.includes('quiz-explanation-card') || revHtml.includes('exp-card')) {
    throw new Error('viewFullReview must NOT emit explanation cards for Traditional Medicine');
  }
  if (revHtml.includes('undefined') || revHtml.includes('null')) {
    throw new Error('viewFullReview leaked undefined/null text');
  }

  // Verify computeStudentStats counts Traditional Medicine cleanly
  const stats = engine.computeStudentStats();
  if (stats.totalAnswered !== 2 || stats.totalCorrect !== 1 || stats.totalIncorrect !== 1 || stats.flaggedCount !== 1) {
    throw new Error('computeStudentStats mismatch: ' + JSON.stringify(stats));
  }

  // Verify Demography question still has explanation cards
  const demoSample = JSON.parse(fs.readFileSync('data/quizzes/demography_ch01_quiz.json', 'utf8'))[0];
  if (!engine.hasExplanationContent(demoSample)) {
    throw new Error('Demography question should have explanation content');
  }
  if (engine.canShuffleOptions(demoSample) === false && false) { /* unused */ }
  const preppedDemo = engine.prepareQuestionsForSession([demoSample]);
  if (preppedDemo[0]._optionsShuffled) {
    throw new Error('Demography question options must NOT be shuffled');
  }

  console.log(JSON.stringify({
    lazyInitOk: true,
    batches: [b1.length, b2.length, b3.length, all.length],
    stats: { totalAnswered: stats.totalAnswered, totalCorrect: stats.totalCorrect, totalIncorrect: stats.totalIncorrect, flaggedCount: stats.flaggedCount }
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
    assert proc.returncode == 0, f"Node runtime test failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    print(f"  PASS: Node.js runtime verified -> {proc.stdout.strip()}")


def main() -> int:
    test_data_parity_and_keys()
    test_lazy_load_and_payload()
    test_node_runtime()
    print("\nALL TRADITIONAL MEDICINE QUIZ TESTS PASSED 100%!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
