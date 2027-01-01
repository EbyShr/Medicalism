#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Medical Study WebApp - Demography (اصول جمعیت‌شناسی) Multi-Part Quiz Importer & Validator
=========================================================================================
Ingests 1+ raw JSON parts from content/quizzes/demography/<slug>/, merges & normalizes
them into the Medicalism Quiz Bank schema, validates rendering safety & anti-bias policies,
optionally auto-fixes formatting or deterministically balances A/B/C/D keys, exports dual
JSON + _data.js files, updates data/quizzes/demography_manifest.json, and surgically syncs
the 'demography' course entry in js/data/quiz-registry.js.

Usage:
    python scripts/import_demography_quiz.py ch01
    python scripts/import_demography_quiz.py --all
    python scripts/import_demography_quiz.py ch01 --fix --balance-shuffle
    python scripts/import_demography_quiz.py ch01 --dry-run
"""

from __future__ import annotations

import argparse
import json
import os
import random
import re
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_RAW_ROOT = BASE_DIR / "content" / "quizzes" / "demography"
DEFAULT_OUT_DIR = BASE_DIR / "data" / "quizzes"
DEFAULT_MANIFEST_PATH = DEFAULT_OUT_DIR / "demography_manifest.json"
DEFAULT_REGISTRY_PATH = BASE_DIR / "js" / "data" / "quiz-registry.js"
DEFAULT_V2_INDEX_PATH = BASE_DIR / "data" / "demography" / "index.js"

VALID_KEYS = ("A", "B", "C", "D")
CORRECT_OPTION_EXPLANATION = "گزینه صحیح؛ مطابق تحلیل کامل در بخش ۱."
CANONICAL_TITLES = {
    "rationale_title": "۱. تحلیل پاسخ صحیح و منطق جمعیت‌شناختی",
    "distractors_title": "۲. کالبدشکافی سایر گزینه‌ها و دام‌های امتحانی",
    "mini_lesson_title": "۳. جمع‌بندی طلایی و نکات امتحانی",
}
FORBIDDEN_TITLE_TOKENS = ("لارنس", "بیمار", "lawrence")

SUPPORTED_RAW_EXTS = {".json", ".txt", ".md"}


def natural_sort_key(text: str) -> List[Any]:
    """Natural sort key so part2.json precedes part10.json."""
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", text)]


def normalize_slug(raw_slug: str, raw_root: Path = DEFAULT_RAW_ROOT) -> str:
    """Normalize chapter slug (e.g., demography-ch01 or ch01 -> ch01 when appropriate)."""
    slug = raw_slug.strip().lower().replace("-", "_").replace(" ", "_")
    slug = re.sub(r"_+", "_", slug).strip("_")
    if slug.startswith("demography_"):
        stripped = slug[len("demography_") :]
        if (raw_root / stripped).is_dir() or not (raw_root / slug).is_dir():
            slug = stripped
    return slug


def derive_chapter_id(slug: str, raw_questions: Optional[List[Dict[str, Any]]] = None) -> str:
    """Derive canonical V2 Demography chapterId (e.g. ch01 -> demography-ch01)."""
    m = re.match(r"^ch(\d+)(?:_|$)", slug)
    if m:
        return f"demography-ch{int(m.group(1)):02d}"
    if raw_questions:
        for q in raw_questions:
            cid = str(q.get("chapterId", "")).strip()
            if cid.startswith("demography-"):
                return cid
    return f"demography-{slug.replace('_', '-')}"


def load_v2_demography_index(index_path: Path = DEFAULT_V2_INDEX_PATH) -> Dict[str, Dict[str, Any]]:
    """Parse data/demography/index.js for authoritative chapter titles and curriculum order."""
    if not index_path.exists():
        return {}
    raw = index_path.read_text(encoding="utf-8-sig")
    marker = 'window.MEDICALISM_V2_INDEX["demography"]'
    pos = raw.find(marker)
    if pos == -1:
        pos = raw.find("window.MEDICALISM_V2_INDEX['demography']")
    if pos == -1:
        return {}
    eq_pos = raw.find("=", pos)
    if eq_pos == -1:
        return {}
    arr_start = raw.find("[", eq_pos)
    arr_end = raw.rfind("]")
    if arr_start == -1 or arr_end <= arr_start:
        return {}
    try:
        items = json.loads(raw[arr_start : arr_end + 1])
    except json.JSONDecodeError:
        return {}
    by_id: Dict[str, Dict[str, Any]] = {}
    for item in items:
        if isinstance(item, dict) and item.get("chapterId"):
            by_id[str(item["chapterId"])] = item
    return by_id


def strip_markdown_fences(raw_text: str) -> str:
    """Strip UTF-8 BOM and accidental ```json ... ``` markdown fences."""
    text = raw_text.lstrip("\ufeff").strip()
    fence_match = re.match(r"^```(?:json|JSON)?\s*\r?\n([\s\S]*?)\r?\n```\s*$", text)
    if fence_match:
        return fence_match.group(1).strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].lstrip().startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def discover_part_files(chapter_dir: Path) -> List[Path]:
    """Return sorted part files (.json, .txt, .md excluding README.md)."""
    if not chapter_dir.is_dir():
        return []
    files = [
        p
        for p in chapter_dir.iterdir()
        if p.is_file()
        and p.suffix.lower() in SUPPORTED_RAW_EXTS
        and p.name.lower() != "readme.md"
    ]
    return sorted(files, key=lambda p: natural_sort_key(p.name))


def load_raw_parts(chapter_dir: Path) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Load and merge all raw JSON parts in natural filename order."""
    errors: List[str] = []
    part_files = discover_part_files(chapter_dir)
    if not part_files:
        return [], [f"No raw part files (.json/.txt/.md) found in {chapter_dir}"]

    merged: List[Dict[str, Any]] = []
    for path in part_files:
        try:
            raw_text = path.read_text(encoding="utf-8-sig")
        except Exception as exc:
            errors.append(f"{path.name}: failed to read file ({exc})")
            continue

        cleaned = strip_markdown_fences(raw_text)
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}: invalid JSON at line {exc.lineno}, col {exc.colno}: {exc.msg}")
            continue

        if isinstance(parsed, dict) and isinstance(parsed.get("questions"), list):
            items = parsed["questions"]
        elif isinstance(parsed, list):
            items = parsed
        else:
            errors.append(f"{path.name}: expected JSON array or {{\"questions\": [...]}}")
            continue

        for idx, item in enumerate(items, 1):
            if not isinstance(item, dict):
                errors.append(f"{path.name} item #{idx}: expected JSON object")
                continue
            merged.append(item)

    if not merged and not errors:
        errors.append(f"Zero questions loaded from {chapter_dir}")
    return merged, errors


def _should_replace_title(title: Any) -> bool:
    s = str(title or "").strip()
    if not s:
        return True
    low = s.lower()
    return any(tok in low for tok in FORBIDDEN_TITLE_TOKENS)


def _extract_distractor_map(raw_distractors: Any) -> Dict[str, str]:
    """Normalize raw distractors_correction (list or dict) into {KEY: text}."""
    out: Dict[str, str] = {}
    if isinstance(raw_distractors, list):
        for entry in raw_distractors:
            if not isinstance(entry, dict):
                continue
            k = str(entry.get("key") or entry.get("option") or entry.get("opt") or "").strip().upper()
            txt = str(entry.get("why_incorrect") or entry.get("text") or entry.get("correction") or "").strip()
            if k in VALID_KEYS and txt:
                out[k] = txt
    elif isinstance(raw_distractors, dict):
        for k_raw, v in raw_distractors.items():
            k = str(k_raw).strip().upper()
            if isinstance(v, dict):
                txt = str(v.get("why_incorrect") or v.get("text") or v.get("correction") or "").strip()
            else:
                txt = str(v or "").strip()
            if k in VALID_KEYS and txt:
                out[k] = txt
    return out


def _strip_redundant_distractor_prefix(text: str) -> str:
    return re.sub(
        r"^(?:-\s*)?(?:\*\*)?بررسی گزینه\s*[A-Da-d]:(?:\*\*)?\s*",
        "",
        text.strip(),
        flags=re.IGNORECASE,
    ).strip()


def remap_option_letters(text: str, orig_to_new: Dict[str, str]) -> str:
    """
    Single-pass non-colliding remap of 'گزینه A' .. 'گزینه D' (including bold/italic/bracket forms)
    to their shuffled keys.
    """
    if not text or not orig_to_new:
        return text

    pattern = re.compile(r"(گزینه\s*(?:\*\*|\*|\[)?)([A-Da-d])((?:\*\*|\*|\])?)(?![A-Za-z0-9_])")

    def repl(match: re.Match[str]) -> str:
        prefix, letter, suffix = match.group(1), match.group(2).upper(), match.group(3)
        mapped = orig_to_new.get(letter, letter)
        return f"{prefix}{mapped}{suffix}"

    return pattern.sub(repl, text)


def _math_to_plain_unicode(expr: str) -> str:
    """Convert simple inline LaTeX math into clean plain Unicode text."""
    s = expr.strip()
    s = re.sub(r"\\text\{([^}]+)\}", r"\1", s)
    s = re.sub(r"\\mathrm\{([^}]+)\}", r"\1", s)
    s = re.sub(r"\\mathbf\{([^}]+)\}", r"\1", s)
    s = re.sub(r"\\frac\{([^}]+)\}\{([^}]+)\}", r"\1/\2", s)
    s = re.sub(r"\\sqrt\{([^}]+)\}", r"√(\1)", s)
    replacements = {
        r"^\circ C": "°C",
        r"^\circ F": "°F",
        r"\circ": "°",
        r"\geq": "≥",
        r"\ge": "≥",
        r"\leq": "≤",
        r"\le": "≤",
        r"\neq": "≠",
        r"\approx": "≈",
        r"\times": "×",
        r"\cdot": "×",
        r"\pm": "±",
        r"\Delta": "Δ",
        r"\rightarrow": "→",
        r"\leftarrow": "←",
        r"\implies": "⇒",
        r"\alpha": "α",
        r"\beta": "β",
        r"\gamma": "γ",
        r"\mu": "μ",
        r"\%": "%",
        r"\_": "_",
    }
    for tok, rep in replacements.items():
        s = s.replace(tok, rep)
    s = re.sub(r"\\([A-Za-z]+)", r"\1", s)
    return s.strip()


def clean_plain_text_field(text: str) -> str:
    """Auto-fix helper for stem and options[].text (escapeHtml-only fields)."""
    s = str(text or "")
    s = re.sub(r"\$\$\s*([\s\S]*?)\s*\$\$", lambda m: _math_to_plain_unicode(m.group(1)), s)
    s = re.sub(r"\$([^\$]+)\$", lambda m: _math_to_plain_unicode(m.group(1)), s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    s = s.replace("`", "")
    s = s.replace("\\", "")
    return s.strip()


def clean_distractor_text(text: str) -> str:
    """Auto-fix helper for single-paragraph distractor explanations."""
    s = str(text or "")
    s = re.sub(r"\$\$\s*([\s\S]*?)\s*\$\$", lambda m: f"${m.group(1).strip()}$", s)
    s = re.sub(r"<br\s*/?>", " ", s, flags=re.IGNORECASE)
    s = re.sub(r"</?u>", "", s, flags=re.IGNORECASE)
    s = s.replace("`", "")
    s = re.sub(r"\r?\n+", " ", s)
    s = re.sub(r"\s{2,}", " ", s)
    return s.strip()


def clean_rich_markdown_text(text: str) -> str:
    """Auto-fix helper for rationale and mini_lesson (formatMarkdownText fields)."""
    s = str(text or "")

    def fix_math(match: re.Match[str], is_display: bool) -> str:
        inner = match.group(1)
        inner = inner.replace(r"\Delta", "Δ").replace(r"\neq", "≠").replace(r"\cdot", r"\times")
        inner = re.sub(r"\\sqrt\{([^}]+)\}", r"√(\1)", inner)
        inner = re.sub(r"\\begin\{[^}]+\}|\\end\{[^}]+\}", "", inner)
        return f"$${inner.strip()}$$" if is_display else f"${inner.strip()}$"

    s = re.sub(r"\$\$([\s\S]*?)\$\$", lambda m: fix_math(m, True), s)
    s = re.sub(r"\$([^\$]+)\$", lambda m: fix_math(m, False), s)
    s = re.sub(r"```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)```", r"\1", s)
    s = s.replace("`", "")
    s = re.sub(r"(?m)^#{1,6}\s+(.+?)\s*$", r"**\1**", s)
    return s.strip()


def normalize_questions(
    raw_questions: List[Dict[str, Any]],
    slug: str,
    chapter_id: str,
    apply_fix: bool = False,
    balance_shuffle: bool = False,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Merge, normalize, validate options/keys, sync distractors, override titles,
    and optionally apply --fix and --balance-shuffle.
    """
    hard_errors: List[str] = []
    normalized: List[Dict[str, Any]] = []
    balanced_slots = ["B", "D", "A", "C"]
    seen_ids: set[str] = set()

    for idx, raw_q in enumerate(raw_questions, 1):
        qid = f"demo_{slug}_q{idx:02d}"
        if qid in seen_ids:
            hard_errors.append(f"Q{idx}: duplicate generated id '{qid}'")
        seen_ids.add(qid)

        stem = str(raw_q.get("stem") or "").strip()
        if apply_fix:
            stem = clean_plain_text_field(stem)
        if not stem:
            hard_errors.append(f"Q{idx} ({qid}): missing or empty stem")

        raw_opts = raw_q.get("options")
        if not isinstance(raw_opts, list) or len(raw_opts) != 4:
            cnt = len(raw_opts) if isinstance(raw_opts, list) else type(raw_opts).__name__
            hard_errors.append(f"Q{idx} ({qid}): expected exactly 4 options, got {cnt}")
            continue

        opts_by_key: Dict[str, Dict[str, Any]] = {}
        opt_key_error = False
        for o in raw_opts:
            if not isinstance(o, dict):
                opt_key_error = True
                break
            k = str(o.get("key") or "").strip().upper()
            if k not in VALID_KEYS or k in opts_by_key:
                opt_key_error = True
                break
            opts_by_key[k] = o

        if opt_key_error or set(opts_by_key.keys()) != set(VALID_KEYS):
            hard_errors.append(
                f"Q{idx} ({qid}): option keys must be exact set {{A, B, C, D}}, got {list(opts_by_key.keys())}"
            )
            continue

        orig_correct = str(raw_q.get("correct_answer") or "").strip().upper()
        if orig_correct not in VALID_KEYS:
            hard_errors.append(f"Q{idx} ({qid}): invalid correct_answer '{raw_q.get('correct_answer')}'")
            continue

        raw_exp = raw_q.get("detailed_explanation")
        if not isinstance(raw_exp, dict):
            raw_exp = {}

        rationale = str(raw_exp.get("rationale") or "").strip()
        if apply_fix:
            rationale = clean_rich_markdown_text(rationale)
        if not rationale:
            hard_errors.append(f"Q{idx} ({qid}): missing detailed_explanation.rationale")

        raw_mini = raw_exp.get("mini_lesson")
        if not raw_mini or not str(raw_mini).strip():
            raw_mini = raw_exp.get("lawrence_lesson") or ""
        mini_lesson = str(raw_mini).strip()
        if apply_fix and mini_lesson:
            mini_lesson = clean_rich_markdown_text(mini_lesson)

        dist_map = _extract_distractor_map(raw_exp.get("distractors_correction"))

        # Check option texts & collect synchronized distractor rationales
        bound_options: List[Dict[str, Any]] = []
        norm_opt_texts: List[str] = []
        for k in VALID_KEYS:
            raw_o = opts_by_key[k]
            opt_text = str(raw_o.get("text") or "").strip()
            if apply_fix:
                opt_text = clean_plain_text_field(opt_text)
            if not opt_text:
                hard_errors.append(f"Q{idx} ({qid}): empty text in option {k}")
            norm_opt_texts.append(re.sub(r"\s+", " ", opt_text).strip())

            is_corr = k == orig_correct
            if is_corr:
                exp_text = CORRECT_OPTION_EXPLANATION
            else:
                opt_exp = _strip_redundant_distractor_prefix(str(raw_o.get("explanation") or ""))
                dist_exp = _strip_redundant_distractor_prefix(dist_map.get(k, ""))
                exp_text = opt_exp or dist_exp
                if apply_fix and exp_text:
                    exp_text = clean_distractor_text(exp_text)
                if not exp_text:
                    hard_errors.append(f"Q{idx} ({qid}): missing distractor rationale for wrong option {k}")

            bound_options.append(
                {
                    "orig_key": k,
                    "text": opt_text,
                    "is_correct": is_corr,
                    "explanation": exp_text,
                }
            )

        if len(set(norm_opt_texts)) != 4:
            hard_errors.append(f"Q{idx} ({qid}): duplicate option text detected within question")

        # Optional deterministic A/B/C/D balance shuffle
        final_correct = orig_correct
        final_options: List[Dict[str, Any]] = []
        final_rationale = rationale
        final_mini_lesson = mini_lesson

        if balance_shuffle:
            target_key = balanced_slots[(idx - 1) % len(balanced_slots)]
            remaining_keys = [k for k in VALID_KEYS if k != target_key]
            rng = random.Random(f"demo_{slug}_{idx}")
            other_opts = [o for o in bound_options if not o["is_correct"]]
            rng.shuffle(other_opts)

            corr_opt = next(o for o in bound_options if o["is_correct"])
            orig_to_new: Dict[str, str] = {corr_opt["orig_key"]: target_key}
            for k, o in zip(remaining_keys, other_opts):
                orig_to_new[o["orig_key"]] = k

            final_correct = target_key
            for k in VALID_KEYS:
                orig_k = next(ok for ok, nk in orig_to_new.items() if nk == k)
                matched = next(o for o in bound_options if o["orig_key"] == orig_k)
                exp_mapped = (
                    CORRECT_OPTION_EXPLANATION
                    if matched["is_correct"]
                    else remap_option_letters(matched["explanation"], orig_to_new)
                )
                final_options.append(
                    {
                        "key": k,
                        "text": matched["text"],
                        "is_correct": matched["is_correct"],
                        "explanation": exp_mapped,
                    }
                )
            final_rationale = remap_option_letters(rationale, orig_to_new)
            if final_mini_lesson:
                final_mini_lesson = remap_option_letters(final_mini_lesson, orig_to_new)
        else:
            for o in bound_options:
                final_options.append(
                    {
                        "key": o["orig_key"],
                        "text": o["text"],
                        "is_correct": o["is_correct"],
                        "explanation": o["explanation"],
                    }
                )

        distractors_correction = [
            {
                "option": o["key"],
                "key": o["key"],
                "why_incorrect": o["explanation"],
            }
            for o in final_options
            if not o["is_correct"]
        ]

        rationale_title = (
            CANONICAL_TITLES["rationale_title"]
            if _should_replace_title(raw_exp.get("rationale_title"))
            else str(raw_exp.get("rationale_title")).strip()
        )
        distractors_title = (
            CANONICAL_TITLES["distractors_title"]
            if _should_replace_title(raw_exp.get("distractors_title"))
            else str(raw_exp.get("distractors_title")).strip()
        )
        mini_lesson_title = (
            CANONICAL_TITLES["mini_lesson_title"]
            if _should_replace_title(raw_exp.get("mini_lesson_title"))
            else str(raw_exp.get("mini_lesson_title")).strip()
        )

        detailed_explanation: Dict[str, Any] = {
            "rationale_title": rationale_title,
            "rationale": final_rationale,
            "distractors_title": distractors_title,
            "distractors_correction": distractors_correction,
            "mini_lesson_title": mini_lesson_title,
            "mini_lesson": final_mini_lesson,
        }

        q_obj: Dict[str, Any] = {
            "id": qid,
            "globalId": qid,
            "number": idx,
            "chapterId": chapter_id,
            "topic": str(raw_q.get("topic") or "اصول جمعیت‌شناسی").strip(),
            "source": str(raw_q.get("source") or "").strip(),
            "stem": stem,
            "options": final_options,
            "correct_answer": final_correct,
            "detailed_explanation": detailed_explanation,
        }
        normalized.append(q_obj)

    return normalized, hard_errors


def inspect_quality_and_rendering(questions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Run rendering-safety checks, answer distribution analysis, and Persian-only options policy check.
    """
    rendering_warnings: List[str] = []
    latin_option_warnings: List[str] = []

    plain_unsafe_re = re.compile(r"\*\*|\*|`|\$|\\")
    distractor_unsafe_re = re.compile(r"\r|\n|\$\$|<u>|</u>|<br\s*/?>|\|[\s\-:|]+\||`", re.IGNORECASE)
    distractor_bullet_re = re.compile(r"(?:^|\s)[•]\s|(?:^|\n)\s*[-*]\s+")
    unsupported_latex_tok_re = re.compile(r"\\(?:Delta|neq|sqrt|cdot|begin)\b")
    unsupported_md_re = re.compile(r"(?m)^#{1,6}\s|```|`")

    for q in questions:
        qid = q["id"]
        if plain_unsafe_re.search(q["stem"]):
            rendering_warnings.append(f"{qid}: stem contains raw Markdown/LaTeX characters (**, *, `, $, \\)")

        for opt in q["options"]:
            k = opt["key"]
            txt = opt["text"]
            if plain_unsafe_re.search(txt):
                rendering_warnings.append(f"{qid} opt {k}: option text contains raw Markdown/LaTeX (**, *, `, $, \\)")
            latin_words = re.findall(r"\b[A-Za-z]{2,}\b", txt)
            if latin_words:
                latin_option_warnings.append(f"{qid} opt {k}: Latin words in option text ({', '.join(latin_words[:5])})")
            if not opt["is_correct"]:
                exp = opt["explanation"]
                if distractor_unsafe_re.search(exp) or distractor_bullet_re.search(exp):
                    rendering_warnings.append(
                        f"{qid} opt {k}: distractor explanation contains newline/list/table/$$/<u>/<br>/backtick"
                    )

        de = q["detailed_explanation"]
        for d in de.get("distractors_correction", []):
            if distractor_unsafe_re.search(d["why_incorrect"]) or distractor_bullet_re.search(d["why_incorrect"]):
                rendering_warnings.append(
                    f"{qid} distractor {d['key']}: why_incorrect contains newline/list/table/$$/<u>/<br>/backtick"
                )

        for field_name in ("rationale", "mini_lesson"):
            val = de.get(field_name, "") or ""
            if unsupported_md_re.search(val):
                rendering_warnings.append(f"{qid} {field_name}: contains unsupported Markdown (# heading or backtick/fence)")
            if unsupported_latex_tok_re.search(val):
                rendering_warnings.append(
                    f"{qid} {field_name}: contains unsupported LaTeX token (\\Delta, \\neq, \\sqrt, \\cdot, \\begin)"
                )
            for math_m in re.finditer(r"\$\$?([\s\S]*?)\$\$?", val):
                expr = math_m.group(1)
                cleaned_expr = expr.replace(r"\circ", "").replace(r"\_", "")
                if "_" in cleaned_expr or "^" in cleaned_expr:
                    rendering_warnings.append(f"{qid} {field_name}: math expression contains '_' or '^' ({expr.strip()})")

    counts = Counter(q["correct_answer"] for q in questions)
    total = len(questions)
    dist_pct = {k: (counts.get(k, 0), (counts.get(k, 0) / total * 100.0) if total else 0.0) for k in VALID_KEYS}
    bias_warnings: List[str] = []
    if total >= 4:
        for k, (cnt, pct) in dist_pct.items():
            if pct < 15.0 or pct > 35.0:
                bias_warnings.append(f"Answer key {k} share is {pct:.1f}% ({cnt}/{total}), outside 15%-35% target")

    return {
        "rendering_warnings": rendering_warnings,
        "latin_option_warnings": latin_option_warnings,
        "bias_warnings": bias_warnings,
        "distribution": dist_pct,
        "total": total,
    }


def export_chapter_files(slug: str, questions: List[Dict[str, Any]], out_dir: Path = DEFAULT_OUT_DIR) -> Tuple[Path, Path]:
    """Write data/quizzes/demography_<slug>_quiz.json and demography_<slug>_data.js."""
    out_dir.mkdir(parents=True, exist_ok=True)
    var_name = f"DEMOGRAPHY_{slug.upper()}_DATA"
    json_path = out_dir / f"demography_{slug}_quiz.json"
    js_path = out_dir / f"demography_{slug}_data.js"

    json_path.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    js_content = f"window.{var_name} = {json.dumps(questions, ensure_ascii=False, indent=2)};\n"
    js_path.write_text(js_content, encoding="utf-8")
    return json_path, js_path


def build_chapter_meta(
    slug: str,
    chapter_id: str,
    questions: List[Dict[str, Any]],
    v2_index: Dict[str, Dict[str, Any]],
    version_tag: Optional[str] = None,
) -> Dict[str, Any]:
    """Build manifest metadata entry using V2 Demography index when available."""
    v2 = v2_index.get(chapter_id, {})
    num = v2.get("number")
    if isinstance(num, int):
        order = num
    else:
        m = re.match(r"^ch(\d+)", slug)
        order = 100 + int(m.group(1)) if m else 999

    raw_title = str(v2.get("title") or "").strip()
    short_title = str(v2.get("shortTitle") or slug.replace("_", " ").title()).strip()
    if raw_title and isinstance(num, int):
        title = f"فصل {num}: {raw_title}"
    elif raw_title:
        title = raw_title
    else:
        title = f"مبحث: {short_title}"

    source_info = v2.get("source") if isinstance(v2.get("source"), dict) else {}
    textbook = str(source_info.get("textbook") or "منبع درسی اصول جمعیت‌شناسی").strip()
    description = f"مجموعه {len(questions)} سوال تحلیلی و محاسباتی مبحث «{short_title}» بر اساس {textbook}."

    ver = version_tag or datetime.now().strftime("%Y%m%d")
    var_name = f"DEMOGRAPHY_{slug.upper()}_DATA"
    return {
        "id": chapter_id,
        "slug": slug,
        "order": order,
        "title": title,
        "shortTitle": short_title,
        "badge": f"{len(questions)} سوال",
        "totalQuestions": len(questions),
        "estimatedMinutes": max(20, len(questions)),
        "fileUrl": f"./data/quizzes/demography_{slug}_quiz.json",
        "dataScript": f"./data/quizzes/demography_{slug}_data.js?v={ver}",
        "globalVar": var_name,
        "description": description,
    }


def update_manifest(
    chapter_meta: Dict[str, Any], manifest_path: Path = DEFAULT_MANIFEST_PATH
) -> Dict[str, Dict[str, Any]]:
    """Update data/quizzes/demography_manifest.json with the chapter entry."""
    manifest: Dict[str, Dict[str, Any]] = {}
    if manifest_path.exists():
        try:
            loaded = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
            if isinstance(loaded, dict):
                manifest = loaded
        except Exception:
            manifest = {}

    manifest[chapter_meta["slug"]] = chapter_meta
    ordered = dict(sorted(manifest.items(), key=lambda kv: (kv[1].get("order", 999), kv[0])))
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return ordered


def find_js_course_object_span(content: str, course_id: str) -> Optional[Tuple[int, int]]:
    """
    Brace-depth-aware locator for `{ id: '<course_id>', ... }` inside INITIAL_QUIZZES.
    Ignores braces inside JS single/double/template strings and comments.
    """
    id_match = re.search(rf"\bid\s*:\s*['\"]{re.escape(course_id)}['\"]", content)
    if not id_match:
        return None

    # Walk backward from id_match to find its enclosing '{'
    start = id_match.start()
    depth = 0
    obj_start = -1
    i = start
    while i >= 0:
        ch = content[i]
        if ch == "}":
            depth += 1
        elif ch == "{":
            if depth == 0:
                obj_start = i
                break
            depth -= 1
        i -= 1
    if obj_start == -1:
        return None

    # Walk forward from obj_start counting brace depth while skipping strings/comments
    depth = 0
    n = len(content)
    i = obj_start
    in_quote: Optional[str] = None
    in_line_comment = False
    in_block_comment = False
    while i < n:
        ch = content[i]
        nxt = content[i + 1] if i + 1 < n else ""
        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
        elif in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 1
        elif in_quote:
            if ch == "\\":
                i += 1
            elif ch == in_quote:
                in_quote = None
        else:
            if ch == "/" and nxt == "/":
                in_line_comment = True
                i += 1
            elif ch == "/" and nxt == "*":
                in_block_comment = True
                i += 1
            elif ch in ("'", '"', "`"):
                in_quote = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return obj_start, i + 1
        i += 1
    return None


def _js_str(val: str) -> str:
    return json.dumps(str(val), ensure_ascii=False)


def sync_quiz_registry_js(
    manifest: Dict[str, Dict[str, Any]], registry_path: Path = DEFAULT_REGISTRY_PATH
) -> None:
    """Surgically update ONLY the 'demography' course object in js/data/quiz-registry.js."""
    if not registry_path.exists():
        raise FileNotFoundError(f"Registry file not found: {registry_path}")

    content = registry_path.read_text(encoding="utf-8")
    ordered_items = sorted(manifest.values(), key=lambda item: (item.get("order", 999), item.get("slug", "")))
    total_q = sum(int(item.get("totalQuestions", 0)) for item in ordered_items)

    chapters_js = [
        f"""        {{
          id: 'demography-all',
          title: 'همه مباحث (آزمون جامع اصول جمعیت‌شناسی)',
          shortTitle: 'آزمون جامع جمعیت‌شناسی',
          badge: {_js_str(f"{total_q} سوال")},
          totalQuestions: {total_q},
          estimatedMinutes: {max(30, total_q)},
          isAll: true
        }}"""
    ]

    for item in ordered_items:
        var_name = item["globalVar"]
        chapters_js.append(
            f"""        {{
          id: {_js_str(item["id"])},
          title: {_js_str(item["title"])},
          shortTitle: {_js_str(item["shortTitle"])},
          badge: {_js_str(item["badge"])},
          totalQuestions: {int(item["totalQuestions"])},
          estimatedMinutes: {int(item["estimatedMinutes"])},
          fileUrl: {_js_str(item["fileUrl"])},
          dataScript: {_js_str(item["dataScript"])},
          globalVar: {_js_str(var_name)},
          fallbackQuestions: (typeof window !== 'undefined' && Array.isArray(window.{var_name})) ? window.{var_name} : [],
          description: {_js_str(item["description"])}
        }}"""
        )

    chapters_block = ",\n".join(chapters_js)
    demography_block = f"""{{
      id: 'demography',
      title: 'بانک جامع سوالات اصول جمعیت‌شناسی و سلامت جمعیت',
      shortTitle: 'اصول جمعیت‌شناسی',
      category: 'اصول جمعیت‌شناسی',
      categoryColor: '#0d9488',
      description: 'مجموعه سوالات تحلیلی و محاسباتی اصول جمعیت‌شناسی و پزشکی اجتماعی؛ شامل شاخص‌های جمعیتی، سلامت خانواده، مادران، کودکان، میانسالان، سالمندان و بهداشت روان در شبکه PHC.',
      chapters: [
{chapters_block}
      ]
    }}"""

    span = find_js_course_object_span(content, "demography")
    if span:
        s_idx, e_idx = span
        updated = content[:s_idx] + demography_block + content[e_idx:]
    else:
        end_match = re.search(r"(\n\s*\];\s*\n\s*class QuizRegistryService)", content)
        if not end_match:
            raise RuntimeError("Could not locate INITIAL_QUIZZES closing bracket in quiz-registry.js")
        ins = end_match.start(1)
        updated = content[:ins] + ",\n    " + demography_block + content[ins:]

    registry_path.write_text(updated, encoding="utf-8")


def print_quality_report(slug: str, chapter_id: str, part_count: int, report: Dict[str, Any]) -> None:
    print(f"\n==================================================================")
    print(f"Demography Quiz Report :: {slug} ({chapter_id})")
    print(f"==================================================================")
    print(f"  Part files merged : {part_count}")
    print(f"  Total questions   : {report['total']}")
    dist_str = ", ".join(
        f"{k}: {cnt} ({pct:.1f}%)" for k, (cnt, pct) in report["distribution"].items()
    )
    print(f"  Answer balance    : {dist_str}")

    if report["bias_warnings"]:
        print("  [Bias Warnings]")
        for w in report["bias_warnings"]:
            print(f"    - {w}")
    if report["rendering_warnings"]:
        print(f"  [Rendering Warnings ({len(report['rendering_warnings'])})]")
        for w in report["rendering_warnings"]:
            print(f"    - {w}")
    if report["latin_option_warnings"]:
        print(f"  [Policy Warnings - Latin in Options ({len(report['latin_option_warnings'])})]")
        for w in report["latin_option_warnings"]:
            print(f"    - {w}")
    if not (report["bias_warnings"] or report["rendering_warnings"] or report["latin_option_warnings"]):
        print("  Quality status    : CLEAN (0 warnings)")


def process_chapter(
    raw_slug: str,
    raw_root: Path = DEFAULT_RAW_ROOT,
    out_dir: Path = DEFAULT_OUT_DIR,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    registry_path: Path = DEFAULT_REGISTRY_PATH,
    v2_index_path: Path = DEFAULT_V2_INDEX_PATH,
    apply_fix: bool = False,
    balance_shuffle: bool = False,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """Run full ingestion, normalization, validation, and export for one chapter."""
    slug = normalize_slug(raw_slug, raw_root)
    chapter_dir = raw_root / slug
    part_files = discover_part_files(chapter_dir)
    raw_questions, load_errors = load_raw_parts(chapter_dir)
    if load_errors:
        raise ValueError("Hard errors during raw file loading:\n  - " + "\n  - ".join(load_errors))

    chapter_id = derive_chapter_id(slug, raw_questions)
    questions, norm_errors = normalize_questions(
        raw_questions,
        slug=slug,
        chapter_id=chapter_id,
        apply_fix=apply_fix,
        balance_shuffle=balance_shuffle,
    )
    if norm_errors:
        raise ValueError("Hard validation errors:\n  - " + "\n  - ".join(norm_errors))

    report = inspect_quality_and_rendering(questions)
    print_quality_report(slug, chapter_id, len(part_files), report)

    if dry_run:
        print("  [Dry Run] No files written.")
        return {"slug": slug, "chapterId": chapter_id, "questions": questions, "report": report}

    json_path, js_path = export_chapter_files(slug, questions, out_dir=out_dir)
    v2_index = load_v2_demography_index(v2_index_path)
    meta = build_chapter_meta(slug, chapter_id, questions, v2_index)
    manifest = update_manifest(meta, manifest_path=manifest_path)
    sync_quiz_registry_js(manifest, registry_path=registry_path)

    print(f"  -> Exported JSON  : {json_path.relative_to(BASE_DIR) if json_path.is_relative_to(BASE_DIR) else json_path}")
    print(f"  -> Exported JS    : {js_path.relative_to(BASE_DIR) if js_path.is_relative_to(BASE_DIR) else js_path}")
    print(f"  -> Updated Manifest & Registry ({len(manifest)} chapter(s))")
    return {"slug": slug, "chapterId": chapter_id, "questions": questions, "report": report}


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Automated multi-part MCQ JSON importer & validator for Demography (اصول جمعیت‌شناسی)."
    )
    parser.add_argument("slug", nargs="?", help="Chapter folder slug under content/quizzes/demography/ (e.g. ch01)")
    parser.add_argument("--all", action="store_true", help="Process all chapter folders under raw root")
    parser.add_argument("--fix", action="store_true", help="Auto-clean rendering-safety issues before export")
    parser.add_argument(
        "--balance-shuffle",
        action="store_true",
        help="Deterministically balance A/B/C/D correct answers and safely remap option references",
    )
    parser.add_argument("--dry-run", action="store_true", help="Validate and report without writing files")
    parser.add_argument("--raw-dir", default=str(DEFAULT_RAW_ROOT), help="Override raw root directory")

    args = parser.parse_args(argv)
    raw_root = Path(args.raw_dir)

    if args.all:
        if not raw_root.is_dir():
            print(f"Error: raw directory not found: {raw_root}", file=sys.stderr)
            return 1
        slugs = sorted(
            [p.name for p in raw_root.iterdir() if p.is_dir() and discover_part_files(p)],
            key=natural_sort_key,
        )
        if not slugs:
            print(f"Error: no chapter folders with part files found in {raw_root}", file=sys.stderr)
            return 1
    elif args.slug:
        slugs = [args.slug]
    else:
        parser.print_help()
        return 1

    try:
        for slug in slugs:
            process_chapter(
                slug,
                raw_root=raw_root,
                apply_fix=args.fix,
                balance_shuffle=args.balance_shuffle,
                dry_run=args.dry_run,
            )
    except ValueError as exc:
        print(f"\nABORTED: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"\nERROR: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
