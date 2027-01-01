#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Traditional Medicine Past Exam Parser & Strict Answer-Key Verifier
==================================================================
Reads Traditional Medicine exam files (.pdf, .docx, .txt, .md), extracts
100% of questions and options verbatim (normalizing Persian/Arabic numerals
and option labels الف/ب/ج/د, 1-4, A-D), matches each question to the
end-of-file Answer Key, asserts zero off-by-one shifts, and outputs:
  - data/quizzes/traditional_medicine_data.js   (lazy-loaded global array)
  - data/quizzes/traditional_medicine_quiz.json (identical JSON parity file)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_INPUT = BASE_DIR / "content" / "quizzes" / "traditional_medicine" / "traditional_medicine_past_exam.txt"
OUT_JS = BASE_DIR / "data" / "quizzes" / "traditional_medicine_data.js"
OUT_JSON = BASE_DIR / "data" / "quizzes" / "traditional_medicine_quiz.json"

DIGIT_TRANS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

LABEL_TO_KEY = {
    "الف": "A",
    "ا": "A",
    "ب": "B",
    "ج": "C",
    "د": "D",
    "1": "A",
    "2": "B",
    "3": "C",
    "4": "D",
    "A": "A",
    "B": "B",
    "C": "C",
    "D": "D",
    "a": "A",
    "b": "B",
    "c": "C",
    "d": "D",
}

KEY_TO_PERSIAN = {
    "A": "الف",
    "B": "ب",
    "C": "ج",
    "D": "د",
}

BATCHES = [
    (
        1,
        27,
        "traditional-medicine-b1",
        "کلیات، تاریخچه، مزاج‌شناسی، اخلاط و تدابیر آب، غذا و فصول",
    ),
    (
        28,
        54,
        "traditional-medicine-b2",
        "سته ضروریه، تشخیص مزاج، غلات، حبوبات، گوشت‌ها و لبنیات",
    ),
    (
        55,
        80,
        "traditional-medicine-b3",
        "خواص میوه‌ها، مغزها، گوشت‌ها و سبزیجات در طب ایرانی",
    ),
]


def normalize_digits(text: str) -> str:
    return text.translate(DIGIT_TRANS)


def read_input_text(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"Input file not found: {path}")
    suffix = path.suffix.lower()

    if suffix in {".txt", ".md"}:
        return path.read_text(encoding="utf-8-sig")

    if suffix == ".pdf":
        try:
            import pymupdf  # type: ignore

            doc = pymupdf.open(str(path))
            pages = [page.get_text("text") for page in doc]
            doc.close()
            return "\n".join(pages)
        except ImportError:
            pass

        try:
            import fitz  # type: ignore

            doc = fitz.open(str(path))
            pages = [page.get_text("text") for page in doc]
            doc.close()
            return "\n".join(pages)
        except ImportError:
            pass

        try:
            from pypdf import PdfReader  # type: ignore

            reader = PdfReader(str(path))
            return "\n".join((p.extract_text() or "") for p in reader.pages)
        except ImportError:
            pass

        try:
            import pdfplumber  # type: ignore

            with pdfplumber.open(str(path)) as pdf:
                return "\n".join((p.extract_text() or "") for p in pdf.pages)
        except ImportError as exc:
            raise RuntimeError(
                "No PDF reader library available (install pymupdf, pypdf, or pdfplumber)."
            ) from exc

    if suffix == ".docx":
        try:
            import docx  # type: ignore

            document = docx.Document(str(path))
            return "\n".join(p.text for p in document.paragraphs)
        except ImportError:
            with zipfile.ZipFile(path, "r") as zf:
                xml_bytes = zf.read("word/document.xml")
            root = ET.fromstring(xml_bytes)
            ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
            paras = []
            for p in root.findall(".//w:p", ns):
                runs = [t.text for t in p.findall(".//w:t", ns) if t.text]
                if runs:
                    paras.append("".join(runs))
            return "\n".join(paras)

    raise ValueError(f"Unsupported file format: {suffix}")


def split_body_and_key(raw_text: str) -> tuple[str, str]:
    pattern = re.compile(
        r"(?m)^\s*(?:کلید\s+پاسخنامه|کلید\s+سوالات|پاسخنامه(?:\s+کلیدی)?|کلید)\s*[:：]?\s*$"
    )
    matches = list(pattern.finditer(raw_text))
    if not matches:
        raise ValueError("Could not locate end-of-file Answer Key heading (پاسخنامه).")
    last_match = matches[-1]
    return raw_text[: last_match.start()], raw_text[last_match.end() :]


def _clean_line(line: str) -> str:
    return re.sub(r"\s+", " ", line.replace("\u200f", "").replace("\u200e", "")).strip()


def parse_questions(body_text: str) -> list[dict]:
    q_header_re = re.compile(r"^\s*([0-9۰-۹٠-٩]+)\s*[\)\(\.\-–:]\s*(.*)$")
    q_rtl_re = re.compile(r"^\s*[\)\(]\s*([0-9۰-۹٠-٩]+)\s*(.*)$")
    opt_re = re.compile(
        r"^\s*(الف|ب|ج|د|[1-4۱-۴١-٤]|[A-Da-d])\s*[\)\(\.\-–:]\s*(.*)$"
    )

    questions: list[dict] = []
    current_q: dict | None = None
    current_opt: dict | None = None

    for raw_line in body_text.splitlines():
        line = _clean_line(raw_line)
        if not line:
            continue
        if line in {"هو الشافی", "والسلام", "والسالم"}:
            continue

        # Check option line first (single-letter or 1-4)
        opt_m = opt_re.match(line)
        if opt_m and current_q is not None:
            raw_label = normalize_digits(opt_m.group(1)).strip()
            canon_key = LABEL_TO_KEY.get(raw_label)
            if canon_key:
                # Guard against a numbered question header like "1) کدام..." when current_q already has 4 options
                is_numeric_label = raw_label in {"1", "2", "3", "4"}
                if not (is_numeric_label and len(current_q["options"]) >= 4):
                    opt_text = opt_m.group(2).strip()
                    current_opt = {"key": canon_key, "text": opt_text}
                    current_q["options"].append(current_opt)
                    continue

        q_m = q_header_re.match(line) or q_rtl_re.match(line)
        if q_m:
            q_num = int(normalize_digits(q_m.group(1)))
            stem = q_m.group(2).strip()
            current_q = {
                "number": q_num,
                "stem": stem,
                "options": [],
            }
            questions.append(current_q)
            current_opt = None
            continue

        # Multi-line continuation
        if current_opt is not None:
            current_opt["text"] = f"{current_opt['text']} {line}".strip()
        elif current_q is not None:
            current_q["stem"] = f"{current_q['stem']} {line}".strip()

    return questions


def parse_answer_key(key_text: str) -> dict[int, str]:
    answer_key: dict[int, str] = {}
    lines = [_clean_line(l) for l in key_text.splitlines() if _clean_line(l)]

    single_re = re.compile(
        r"^\s*([0-9۰-۹٠-٩]+)\s*[\)\(\.\-–:]\s*(الف|ب|ج|د|[1-4۱-۴١-٤]|[A-Da-d])\s*$"
    )
    rtl_single_re = re.compile(
        r"^\s*(الف|ب|ج|د|[1-4۱-۴١-٤]|[A-Da-d])\s*[\)\(\.\-–:]\s*([0-9۰-۹٠-٩]+)\s*$"
    )
    num_only_re = re.compile(r"^\s*[\)\(]?\s*([0-9۰-۹٠-٩]+)\s*[\)\(\.\-–:]?\s*$")
    key_only_re = re.compile(r"^\s*(الف|ب|ج|د|[1-4۱-۴١-٤]|[A-Da-d])\s*$")

    i = 0
    while i < len(lines):
        line = lines[i]
        if line in {"والسلام", "والسالم"}:
            i += 1
            continue

        m1 = single_re.match(line)
        if m1:
            num = int(normalize_digits(m1.group(1)))
            ans = LABEL_TO_KEY[normalize_digits(m1.group(2))]
            if num in answer_key:
                raise ValueError(f"Duplicate answer key entry for question {num}")
            answer_key[num] = ans
            i += 1
            continue

        m2 = rtl_single_re.match(line)
        if m2:
            ans = LABEL_TO_KEY[normalize_digits(m2.group(1))]
            num = int(normalize_digits(m2.group(2)))
            if num in answer_key:
                raise ValueError(f"Duplicate answer key entry for question {num}")
            answer_key[num] = ans
            i += 1
            continue

        # Handle two-line OCR split (e.g. "الف\n)57" or "57)\nالف")
        if i + 1 < len(lines):
            nxt = lines[i + 1]
            mk = key_only_re.match(line)
            mn = num_only_re.match(nxt)
            if mk and mn:
                ans = LABEL_TO_KEY[normalize_digits(mk.group(1))]
                num = int(normalize_digits(mn.group(1)))
                if num in answer_key:
                    raise ValueError(f"Duplicate answer key entry for question {num}")
                answer_key[num] = ans
                i += 2
                continue

            mn2 = num_only_re.match(line)
            mk2 = key_only_re.match(nxt)
            if mn2 and mk2:
                num = int(normalize_digits(mn2.group(1)))
                ans = LABEL_TO_KEY[normalize_digits(mk2.group(1))]
                if num in answer_key:
                    raise ValueError(f"Duplicate answer key entry for question {num}")
                answer_key[num] = ans
                i += 2
                continue

        raise ValueError(f"Unrecognized line in Answer Key section: {line!r}")

    return answer_key


def get_batch_meta(q_num: int) -> tuple[str, str]:
    for start, end, chapter_id, topic in BATCHES:
        if start <= q_num <= end:
            return chapter_id, topic
    return "traditional-medicine-b1", "طب سنتی و ایرانی"


def build_and_verify(questions: list[dict], answer_key: dict[int, str]) -> list[dict]:
    assert len(questions) > 0, "No questions extracted!"
    q_nums = [q["number"] for q in questions]
    expected_nums = list(range(1, len(questions) + 1))

    assert q_nums == expected_nums, (
        f"Question numbers not contiguous 1..{len(questions)}: got {q_nums}"
    )
    assert len(questions) == len(answer_key), (
        f"Question count ({len(questions)}) != Answer Key count ({len(answer_key)})"
    )
    missing_keys = sorted(set(q_nums) - set(answer_key.keys()))
    extra_keys = sorted(set(answer_key.keys()) - set(q_nums))
    assert not missing_keys and not extra_keys, (
        f"Key mismatch! missing={missing_keys}, extra={extra_keys}"
    )

    output: list[dict] = []
    seen_ids: set[str] = set()

    for q in questions:
        num = q["number"]
        stem = q["stem"].strip()
        assert stem, f"Q{num}: empty stem"

        opts = q["options"]
        assert len(opts) == 4, f"Q{num}: expected 4 options, found {len(opts)}"
        keys = [o["key"] for o in opts]
        assert keys == ["A", "B", "C", "D"], f"Q{num}: option keys {keys} != ['A','B','C','D']"

        texts = [o["text"].strip() for o in opts]
        assert all(texts), f"Q{num}: empty option text found"
        assert len(set(texts)) == 4, f"Q{num}: duplicate option texts: {texts}"

        correct_key = answer_key[num]
        assert correct_key in {"A", "B", "C", "D"}, f"Q{num}: invalid key {correct_key}"

        qid = f"trad_q{num}"
        assert qid not in seen_ids, f"Duplicate ID: {qid}"
        seen_ids.add(qid)

        chapter_id, topic = get_batch_meta(num)
        formatted_opts = [
            {
                "key": o["key"],
                "text": o["text"].strip(),
                "is_correct": (o["key"] == correct_key),
            }
            for o in opts
        ]
        assert sum(1 for o in formatted_opts if o["is_correct"]) == 1, (
            f"Q{num}: expected exactly 1 is_correct=True option"
        )

        output.append(
            {
                "id": qid,
                "globalId": qid,
                "number": num,
                "chapterId": chapter_id,
                "topic": topic,
                "stem": stem,
                "options": formatted_opts,
                "correct_answer": correct_key,
                "explanation": "",
            }
        )

    return output


def print_verification_report(input_path: Path, dataset: list[dict], answer_key: dict[int, str]) -> None:
    total_q = len(dataset)
    total_k = len(answer_key)
    dist = Counter(item["correct_answer"] for item in dataset)

    print("=" * 78)
    print("TRADITIONAL MEDICINE QUIZ IMPORT & ANSWER-KEY VERIFICATION REPORT")
    print("=" * 78)
    print(f"Source File            : {input_path}")
    print(f"Total Questions Parsed : {total_q}")
    print(f"Total Keys Matched     : {total_k}")
    print(f"Missing / Extra Keys   : 0 / 0 (100% 1-to-1 contiguous alignment)")
    print(
        "Answer Distribution    : "
        + ", ".join(f"{k}({KEY_TO_PERSIAN[k]})={dist.get(k, 0)}" for k in ("A", "B", "C", "D"))
    )
    print("-" * 78)
    print("SPOT-CHECK ALIGNMENT (First 3, Middle 3, Last 3):")

    mid = total_q // 2 - 1  # index for Q39, Q40, Q41 when total_q=80
    spot_indices = [0, 1, 2, mid - 1, mid, mid + 1, total_q - 3, total_q - 2, total_q - 1]
    seen = []
    for idx in spot_indices:
        if 0 <= idx < total_q and idx not in seen:
            seen.append(idx)

    for idx in seen:
        q = dataset[idx]
        c_key = q["correct_answer"]
        c_opt = next(o["text"] for o in q["options"] if o["key"] == c_key)
        p_key = KEY_TO_PERSIAN[c_key]
        stem_short = q["stem"][:60] + ("..." if len(q["stem"]) > 60 else "")
        print(f"  [{q['id']:8s}] Q{q['number']:02d} -> Key: {p_key} ({c_key})")
        print(f"             Stem   : {stem_short}")
        print(f"             Answer : {c_opt}")
    print("=" * 78)


def write_outputs(dataset: list[dict]) -> None:
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    json_payload = json.dumps(dataset, ensure_ascii=False, indent=2)
    OUT_JSON.write_text(json_payload + "\n", encoding="utf-8")
    OUT_JS.write_text(
        f"window.TRADITIONAL_MEDICINE_DATA = {json_payload};\n",
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Import Traditional Medicine past exam questions with strict key alignment."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_INPUT,
        help="Path to source file (.pdf, .docx, .txt, or .md).",
    )
    args = parser.parse_args()

    raw_text = read_input_text(args.input)
    body_text, key_text = split_body_and_key(raw_text)
    questions = parse_questions(body_text)
    answer_key = parse_answer_key(key_text)
    dataset = build_and_verify(questions, answer_key)
    write_outputs(dataset)
    print_verification_report(args.input, dataset, answer_key)
    print(f"Wrote: {OUT_JS} ({OUT_JS.stat().st_size} bytes)")
    print(f"Wrote: {OUT_JSON} ({OUT_JSON.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
