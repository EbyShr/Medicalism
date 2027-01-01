#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Medical Study WebApp - OB/GYN (زنان و مامایی) Multi-Part Quiz Importer & Validator
===================================================================================
Ingests 1+ raw JSON/MD/TXT parts from content/quizzes/obgyn/<slug>/ (including
2.0-medicalism-native paginated envelopes), merges & normalizes them into the
Medicalism Quiz Bank schema, expands intra-chapter cross-references verbatim,
validates rendering safety & answer key completeness, exports dual JSON + _data.js
files, updates data/quizzes/obgyn_manifest.json, and surgically syncs the 'obgyn'
course entry in js/data/quiz-registry.js.

Usage:
    python scripts/import_obgyn_quiz.py ch01
    python scripts/import_obgyn_quiz.py --all
    python scripts/import_obgyn_quiz.py ch01 --fix
    python scripts/import_obgyn_quiz.py ch01 --dry-run
"""

from __future__ import annotations

import argparse
import json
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
DEFAULT_RAW_ROOT = BASE_DIR / "content" / "quizzes" / "obgyn"
DEFAULT_OUT_DIR = BASE_DIR / "data" / "quizzes"
DEFAULT_MANIFEST_PATH = DEFAULT_OUT_DIR / "obgyn_manifest.json"
DEFAULT_REGISTRY_PATH = BASE_DIR / "js" / "data" / "quiz-registry.js"
DEFAULT_V2_INDEX_PATH = BASE_DIR / "data" / "obgyn" / "index.js"

VALID_KEYS = ("A", "B", "C", "D")
CORRECT_OPTION_EXPLANATION = "گزینه صحیح؛ مطابق تحلیل کامل در بخش ۱."
SUPPORTED_RAW_EXTS = {".json", ".txt", ".md"}
DIGIT_TRANS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

CROSS_REF_RE = re.compile(
    r"^به\s+(?:جدول\s+ارائه\s+شده\s+در\s+)?پاسخ\s+(?:به\s+)?س[وئؤ]و?ال(?:ات)?\s+([۰-۹٠-٩\d]+)(?:\s+و\s+([۰-۹٠-٩\d]+))?\s+مراجعه\s+شود\.?\s*$"
)
PRE_PASTED_REF_RE = re.compile(
    r"^به\s+(?:جدول\s+ارائه\s+شده\s+در\s+)?پاسخ\s+(?:به\s+)?س[وئؤ]و?ال(?:ات)?\s+([۰-۹٠-٩\d]+)(?:\s+و\s+([۰-۹٠-٩\d]+))?\s+مراجعه\s+شود\.?\s*\n+([\s\S]+)$"
)
TRAILING_ALSO_REF_RE = re.compile(
    r"(?:[؛،.]?\s*)?همچنین\s+به\s+(?:جدول\s+ارائه\s+شده\s+در\s+)?پاسخ\s+(?:به\s+)?س[وئؤ]و?ال(?:ات)?\s+([۰-۹٠-٩\d]+)(?:\s+و\s+([۰-۹٠-٩\d]+))?\s+مراجعه\s+شود\.?\s*$"
)
INLINE_TABLE_ALGO_REF_RE = re.compile(
    r"((?:بر\s*اساس|با\s+توجه\s+به)\s+)?(جدول|الگوریتم)\s+(?:[^\n،.]{0,25}\s+)?ارائه[\u200c\s]+شده\s+در\s+پاسخ\s+(?:به\s+)?س[وئؤ]و?ال\s+([۰-۹٠-٩\d]+)"
)
NEXT_PAGE_TABLE_REF_RE = re.compile(
    r"(?:با\s+توجه\s+به\s+)?جدول\s+(?:ارائه\s+شده\s+در\s+)?صفحه\s+بعد"
)


def natural_sort_key(text: str) -> List[Any]:
    """Natural sort key so part2.json precedes part10.json."""
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", text)]


def normalize_slug(raw_slug: str, raw_root: Path = DEFAULT_RAW_ROOT) -> str:
    """Normalize chapter slug (e.g., obgyn-ch01 or ch01 -> ch01 when appropriate)."""
    slug = raw_slug.strip().lower().replace("-", "_").replace(" ", "_")
    slug = re.sub(r"_+", "_", slug).strip("_")
    if slug.startswith("obgyn_"):
        stripped = slug[len("obgyn_") :]
        if (raw_root / stripped).is_dir() or not (raw_root / slug).is_dir():
            slug = stripped
    return slug


def derive_chapter_id(slug: str, raw_questions: Optional[List[Dict[str, Any]]] = None) -> str:
    """Derive canonical V2 OB/GYN chapterId (e.g. ch01 -> obgyn-ch01)."""
    m = re.match(r"^ch(\d+)(?:_|$)", slug)
    if m:
        return f"obgyn-ch{int(m.group(1)):02d}"
    if raw_questions:
        for q in raw_questions:
            cid = str(q.get("chapterId", "")).strip()
            if re.match(r"^obgyn-ch\d+", cid):
                return cid
    return f"obgyn-{slug.replace('_', '-')}"


def load_v2_obgyn_index(index_path: Path = DEFAULT_V2_INDEX_PATH) -> Dict[str, Dict[str, Any]]:
    """Parse data/obgyn/index.js for authoritative chapter titles and curriculum order."""
    if not index_path.exists():
        return {}
    raw = index_path.read_text(encoding="utf-8-sig")
    marker = 'window.MEDICALISM_V2_INDEX["obgyn"]'
    pos = raw.find(marker)
    if pos == -1:
        pos = raw.find("window.MEDICALISM_V2_INDEX['obgyn']")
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


def load_raw_parts(chapter_dir: Path) -> Tuple[List[Dict[str, Any]], Dict[str, Any], List[str]]:
    """Load and merge all raw JSON parts sorted by (pagination.batch_index, filename)."""
    errors: List[str] = []
    part_files = discover_part_files(chapter_dir)
    if not part_files:
        return [], {}, [f"No raw part files (.json/.txt/.md) found in {chapter_dir}"]

    parsed_parts: List[Tuple[int, List[Any], str, Dict[str, Any], List[Dict[str, Any]]]] = []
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

        part_meta: Dict[str, Any] = {}
        batch_idx = 10**9
        if isinstance(parsed, dict) and isinstance(parsed.get("questions"), list):
            items = parsed["questions"]
            if isinstance(parsed.get("meta"), dict):
                part_meta = parsed["meta"]
            pagination = parsed.get("pagination")
            if isinstance(pagination, dict) and isinstance(pagination.get("batch_index"), int):
                batch_idx = pagination["batch_index"]
        elif isinstance(parsed, list):
            items = parsed
        else:
            errors.append(f"{path.name}: expected JSON array or {{\"questions\": [...]}}")
            continue

        valid_items: List[Dict[str, Any]] = []
        for idx, item in enumerate(items, 1):
            if not isinstance(item, dict):
                errors.append(f"{path.name} item #{idx}: expected JSON object")
                continue
            valid_items.append(item)

        parsed_parts.append((batch_idx, natural_sort_key(path.name), path.name, part_meta, valid_items))

    parsed_parts.sort(key=lambda t: (t[0], t[1]))

    merged: List[Dict[str, Any]] = []
    primary_meta: Dict[str, Any] = {}
    for _, _, _, part_meta, items in parsed_parts:
        if not primary_meta and part_meta:
            primary_meta = part_meta
        merged.extend(items)

    if not merged and not errors:
        errors.append(f"Zero questions loaded from {chapter_dir}")
    return merged, primary_meta, errors


def _extract_distractor_map(raw_distractors: Any) -> Dict[str, str]:
    """Normalize optional raw distractors_correction (list or dict) into {KEY: text}."""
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
    """Single-pass non-colliding remap of 'گزینه A'..'گزینه D' to shuffled keys."""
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


def _to_persian_digits(num: int) -> str:
    return str(num).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


def _normalize_image_list(raw_imgs: Any, default_alt_prefix: str) -> List[Dict[str, str]]:
    """Normalize a dict or list of {src, alt, caption} image descriptors."""
    if not raw_imgs:
        return []
    items = [raw_imgs] if isinstance(raw_imgs, dict) else (raw_imgs if isinstance(raw_imgs, list) else [])
    result: List[Dict[str, str]] = []
    for pos, item in enumerate(items, 1):
        if not isinstance(item, dict):
            continue
        src = str(item.get("src") or "").strip()
        if not src:
            continue
        default_alt = default_alt_prefix if len(items) == 1 else f"{default_alt_prefix} ({pos})"
        img_obj: Dict[str, str] = {
            "src": src,
            "alt": str(item.get("alt") or default_alt).strip(),
        }
        caption = str(item.get("caption") or "").strip()
        if caption:
            img_obj["caption"] = caption
        result.append(img_obj)
    return result


def build_reference_lookup(raw_questions: List[Dict[str, Any]]) -> Dict[int, Dict[str, Any]]:
    """Map 1-based question number -> raw rationale/mini_lesson/explanation_images for cross-reference resolution."""
    lookup: Dict[int, Dict[str, Any]] = {}
    for idx, raw_q in enumerate(raw_questions, 1):
        raw_num = raw_q.get("number")
        try:
            q_num = int(str(raw_num).translate(DIGIT_TRANS)) if raw_num is not None else idx
        except ValueError:
            q_num = idx
        exp = raw_q.get("detailed_explanation")
        if not isinstance(exp, dict):
            exp = {}
        rationale = str(exp.get("rationale") or "").strip()
        mini_lesson = str(exp.get("mini_lesson") or "").strip()
        mini_lesson_title = str(exp.get("mini_lesson_title") or "").strip()
        exp_images = _normalize_image_list(exp.get("explanation_images"), f"تصویر پاسخنامه سوال {q_num}")
        lookup[q_num] = {
            "rationale": rationale,
            "mini_lesson": mini_lesson,
            "mini_lesson_title": mini_lesson_title,
            "explanation_images": exp_images,
        }
    return lookup


def _strip_boilerplate_ref_artifacts(text: str) -> str:
    """Remove leftover page/question-number boilerplate while preserving clinical prose verbatim."""
    if not text:
        return ""
    s = text.strip()
    # Remove standalone "به جدول ... مراجعه شود." lines since the table is already shown below/in reminder
    s = re.sub(
        r"(?m)^به\s+جدول\s+[^\n]*?(?:در\s+(?:صفحه\s+بعد|بالای\s+صفحه)\s+)?مراجعه\s+شود\.?\s*$",
        "",
        s,
    )
    # Remove dangling figure/page referrals like "به شکل صفحه بعد مراجعه شود."
    s = re.sub(
        r"\s*به\s+(?:شکل|تصویر|نمودار)\s+(?:ارائه\s+شده\s+)?(?:در\s+)?(?:صفحه\s+بعد|بالای\s+صفحه)\s+مراجعه\s+شود\.?",
        "",
        s,
    )
    # Remove standalone or inline-leading pre-pasted reference header ("**متن پاسخ مرجع (سئوال ۱۵):** ...")
    s = re.sub(
        r"(?m)^(?:>\s*)?\*\*[^*\n]*?متن\s+(?:کامل\s+)?(?:پاسخ\s+)?مرجع[^*\n]*?\*\*:?\s*",
        "",
        s,
    )
    # Convert "**متن ارجاع[‌ ]?[داده[‌ ]?]?شده از پاسخنامه سئوال X (عنوان):**" to "**عنوان:**"
    s = re.sub(
        r"(?m)^(?:>\s*)?\*\*(?:متن|جدول)\s+ارجاع(?:[\u200c\s]*داده)?[\u200c\s]*شده\s+از\s+پاسخ(?:نامه)?\s+س[وئؤ]و?ال(?:ات)?[^*(\n]*?\(([^)\n]+)\)[^*\n]*?\*\*:?\s*",
        r"**\1:**\n",
        s,
    )
    # Remove plain "**متن ارجاع[‌ ]?[داده[‌ ]?]?شده از پاسخ[نامه] سئوالات X و Y:**" headers
    s = re.sub(
        r"(?m)^(?:>\s*)?\*\*[^*\n]*?(?:متن|جدول)\s+ارجاع(?:[\u200c\s]*داده)?[\u200c\s]*شده\s+از\s+پاسخ(?:نامه)?[^*\n]*?\*\*:?\s*",
        "",
        s,
    )
    # Remove standalone "**نقل از پاسخ سئوال/سؤال(ات) X [و Y]:**" headers
    s = re.sub(
        r"(?m)^(?:>\s*)?\*\*نقل\s+از\s+پاسخ(?:نامه)?\s+س[وئؤ]و?ال(?:ات)?[^*\n]*?\*\*:?\s*",
        "",
        s,
    )
    # Remove parenthetical "(متن پاسخ مرجع سئوال ۱)" or "(مربوط به پاسخ سئوال ۱۰)" or "(نقل از پاسخ سئوال ۸)" from headings/captions
    s = re.sub(
        r"\s*\(\s*(?:متن\s+(?:کامل\s+)?(?:پاسخ\s+)?مرجع|(?:مربوط\s+به|نقل\s+از|از)\s+(?:(?:شکل|جدول|تصویر)\s+)?(?:پاسخ\s+)?س[وئؤ]و?ال(?:ات)?)\s*[^)]*\)",
        "",
        s,
    )
    # Clean "واکسیناسیون زنان در صفحه بعد" / "در صفحه بعد" / "در بالای صفحه" self-page wording
    s = re.sub(r"ارائه\s+شده\s+واکسیناسیون\s+زنان\s+در\s+صفحه\s+بعد", "زیر", s)
    s = re.sub(r"در\s+(?:صفحه\s+بعد|بالای\s+صفحه)", "زیر", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def _resolve_target_entry(
    target_nums: List[int],
    q_num: int,
    ref_lookup: Dict[int, Dict[str, Any]],
    prefer_table_or_algo: bool = False,
) -> Tuple[str, str, str, List[Dict[str, str]]]:
    """Follow cross-reference chain(s) safely with a cycle guard."""
    parts: List[str] = []
    resolved_mini = ""
    resolved_mini_title = ""
    resolved_imgs: List[Dict[str, str]] = []

    for start_num in target_nums:
        visited = {q_num}
        cur = start_num
        while cur in ref_lookup and cur not in visited:
            visited.add(cur)
            target = ref_lookup[cur]
            t_rat = target.get("rationale", "").strip()
            t_mini = target.get("mini_lesson", "").strip()
            if not resolved_mini and t_mini:
                resolved_mini = t_mini
                resolved_mini_title = target.get("mini_lesson_title", "")
            if not resolved_imgs and target.get("explanation_images"):
                resolved_imgs = list(target["explanation_images"])

            m_pure = CROSS_REF_RE.match(t_rat)
            if m_pure:
                cur = int(m_pure.group(1).translate(DIGIT_TRANS))
                continue

            m_prepasted = PRE_PASTED_REF_RE.match(t_rat)
            body = m_prepasted.group(3).strip() if m_prepasted else t_rat
            # Check if target itself has a trailing "همچنین به پاسخ ... مراجعه شود." chain (e.g., ch06 Q55->Q54->Q49)
            m_tail = TRAILING_ALSO_REF_RE.search(body)
            tail_nums: List[int] = []
            if m_tail:
                tail_nums.append(int(m_tail.group(1).translate(DIGIT_TRANS)))
                if m_tail.group(2):
                    tail_nums.append(int(m_tail.group(2).translate(DIGIT_TRANS)))
                body = body[: m_tail.start()].rstrip(" ؛،.")
                if body and not body.endswith((".", "!", "؟", ":")):
                    body += "."
            if prefer_table_or_algo and "|" not in body and t_mini and ("|" in t_mini or "الگوریتم" in t_mini):
                chosen = _strip_boilerplate_ref_artifacts(t_mini)
            else:
                chosen = _strip_boilerplate_ref_artifacts(body)
            if chosen and chosen not in parts:
                parts.append(chosen)
            if tail_nums:
                sub_txt, s_mini, s_mini_title, s_imgs = _resolve_target_entry(
                    tail_nums, cur, ref_lookup, prefer_table_or_algo=("جدول" in m_tail.group(0))
                )
                if not resolved_mini and s_mini:
                    resolved_mini = s_mini
                    resolved_mini_title = s_mini_title
                if not resolved_imgs and s_imgs:
                    resolved_imgs = list(s_imgs)
                if sub_txt and sub_txt not in parts:
                    parts.append(sub_txt)
            break

    return "\n\n".join(parts).strip(), resolved_mini, resolved_mini_title, resolved_imgs


def resolve_cross_reference(
    q_num: int,
    rationale: str,
    mini_lesson: str,
    mini_lesson_title: str,
    ref_lookup: Dict[int, Dict[str, Any]],
    explanation_images: Optional[List[Dict[str, str]]] = None,
) -> Tuple[str, str, str, str, List[Dict[str, str]]]:
    """
    Eliminate inter-question referrals ('به پاسخ سئوال X مراجعه شود.', 'همچنین به پاسخ ...',
    inline table/algorithm refs) and return (clean_rationale, reminder, mini_lesson,
    mini_lesson_title, explanation_images) with inherited assets preserved.
    """
    own_imgs = list(explanation_images or [])
    raw_rat = rationale.strip()
    clean_mini = _strip_boilerplate_ref_artifacts(mini_lesson)
    cur_mini_title = mini_lesson_title
    reminder_parts: List[str] = []

    def _absorb_meta(r_mini: str, r_mini_title: str, r_imgs: List[Dict[str, str]]) -> None:
        nonlocal clean_mini, cur_mini_title, own_imgs
        if not clean_mini and r_mini:
            clean_mini = _strip_boilerplate_ref_artifacts(r_mini)
            if not cur_mini_title and r_mini_title:
                cur_mini_title = r_mini_title
        if not own_imgs and r_imgs:
            own_imgs = list(r_imgs)

    # Pattern 1: Pure referral ("به پاسخ سئوال X [و Y] مراجعه شود.")
    m_pure = CROSS_REF_RE.match(raw_rat)
    if m_pure:
        nums = [int(m_pure.group(1).translate(DIGIT_TRANS))]
        if m_pure.group(2):
            nums.append(int(m_pure.group(2).translate(DIGIT_TRANS)))
        rem_txt, r_mini, r_mini_title, r_imgs = _resolve_target_entry(nums, q_num, ref_lookup)
        _absorb_meta(r_mini, r_mini_title, r_imgs)
        if not rem_txt:
            return raw_rat, "", clean_mini, cur_mini_title, own_imgs
        return "", rem_txt, clean_mini, cur_mini_title, own_imgs

    # Pattern 2: Pre-pasted referral block ("به پاسخ سئوال X مراجعه شود.\n\n...")
    m_pre = PRE_PASTED_REF_RE.match(raw_rat)
    if m_pre:
        nums = [int(m_pre.group(1).translate(DIGIT_TRANS))]
        if m_pre.group(2):
            nums.append(int(m_pre.group(2).translate(DIGIT_TRANS)))
        _, r_mini, r_mini_title, r_imgs = _resolve_target_entry(nums, q_num, ref_lookup)
        _absorb_meta(r_mini, r_mini_title, r_imgs)
        rem_txt = _strip_boilerplate_ref_artifacts(m_pre.group(3))
        return "", rem_txt, clean_mini, cur_mini_title, own_imgs

    working_rat = raw_rat

    # Pattern 3a: Own direct paragraph ending with "همچنین به پاسخ ... مراجعه شود." + pre-pasted reference block below
    m_trail_pre = re.search(
        r"(?:[؛،.]?\s*)?همچنین\s+به\s+(?:جدول\s+ارائه\s+شده\s+در\s+)?پاسخ\s+(?:به\s+)?س[وئؤ]و?ال(?:ات)?\s+([۰-۹٠-٩\d]+)(?:\s+و\s+([۰-۹٠-٩\d]+))?\s+مراجعه\s+شود\.?\s*\n+([\s\S]+)$",
        working_rat,
    )
    if m_trail_pre:
        nums = [int(m_trail_pre.group(1).translate(DIGIT_TRANS))]
        if m_trail_pre.group(2):
            nums.append(int(m_trail_pre.group(2).translate(DIGIT_TRANS)))
        _, r_mini, r_mini_title, r_imgs = _resolve_target_entry(nums, q_num, ref_lookup)
        _absorb_meta(r_mini, r_mini_title, r_imgs)
        working_rat = working_rat[: m_trail_pre.start()].rstrip(" ؛،.")
        if working_rat and not working_rat.endswith((".", "!", "؟", ":")):
            working_rat += "."
        rem_txt = _strip_boilerplate_ref_artifacts(m_trail_pre.group(3))
        if rem_txt:
            reminder_parts.append(rem_txt)

    # Pattern 3b: Own direct rationale + trailing "همچنین به پاسخ ... سئوال X مراجعه شود."
    m_trail = TRAILING_ALSO_REF_RE.search(working_rat)
    if m_trail:
        nums = [int(m_trail.group(1).translate(DIGIT_TRANS))]
        if m_trail.group(2):
            nums.append(int(m_trail.group(2).translate(DIGIT_TRANS)))
        working_rat = working_rat[: m_trail.start()].rstrip(" ؛،.")
        if working_rat and not working_rat.endswith((".", "!", "؟", ":")):
            working_rat += "."
        rem_txt, r_mini, r_mini_title, r_imgs = _resolve_target_entry(
            nums, q_num, ref_lookup, prefer_table_or_algo=("جدول" in m_trail.group(0))
        )
        _absorb_meta(r_mini, r_mini_title, r_imgs)
        if rem_txt:
            reminder_parts.append(rem_txt)

    # Pattern 4a: Inline "براساس/با توجه به جدول/الگوریتم ارائه شده در پاسخ به سؤال X"
    ref_table_nums: List[int] = []

    def _replace_inline_table_ref(m: re.Match) -> str:
        prefix = (m.group(1) or "").strip()
        noun = m.group(2)
        tnum = int(m.group(3).translate(DIGIT_TRANS))
        if tnum not in ref_table_nums:
            ref_table_nums.append(tnum)
        return f"{prefix + ' ' if prefix else ''}{noun} یادآوری زیر"

    working_rat = INLINE_TABLE_ALGO_REF_RE.sub(_replace_inline_table_ref, working_rat)
    if ref_table_nums:
        rem_txt, r_mini, r_mini_title, r_imgs = _resolve_target_entry(
            ref_table_nums, q_num, ref_lookup, prefer_table_or_algo=True
        )
        if rem_txt and rem_txt == _strip_boilerplate_ref_artifacts(r_mini):
            _absorb_meta("", "", [])
        else:
            _absorb_meta(r_mini, r_mini_title, r_imgs)
        if rem_txt and rem_txt not in reminder_parts:
            reminder_parts.append(rem_txt)

    # Pattern 4b: "با توجه به جدول صفحه بعد" (e.g. Ch6 Q19 -> Q17 table) where table isn't in own rationale/mini
    if NEXT_PAGE_TABLE_REF_RE.search(working_rat) and "|" not in working_rat and "|" not in clean_mini:
        working_rat = NEXT_PAGE_TABLE_REF_RE.sub("با توجه به جدول یادآوری زیر", working_rat)
        # Look back up to 5 questions for the chapter's nearest table in rationale or mini_lesson
        for prev_num in range(q_num - 1, max(0, q_num - 6), -1):
            t_entry = ref_lookup.get(prev_num)
            if not t_entry:
                continue
            cand_tbl = t_entry.get("mini_lesson") if "|" in (t_entry.get("mini_lesson") or "") else (
                t_entry.get("rationale") if "|" in (t_entry.get("rationale") or "") else ""
            )
            if cand_tbl:
                cleaned_tbl = _strip_boilerplate_ref_artifacts(cand_tbl)
                if cleaned_tbl and cleaned_tbl not in reminder_parts:
                    reminder_parts.append(cleaned_tbl)
                break

    working_rat = _strip_boilerplate_ref_artifacts(working_rat)
    final_reminder = "\n\n".join(p for p in reminder_parts if p).strip()
    return working_rat, final_reminder, clean_mini, cur_mini_title, own_imgs


def normalize_mini_lesson_title(title: str, has_distractors: bool) -> str:
    """When Card 2 (distractors) is absent, renumber leading '۳.' -> '۲.' cleanly."""
    clean = _strip_boilerplate_ref_artifacts(str(title or "").strip())
    if not clean:
        return "۲. نکات تکمیلی و جمع‌بندی" if not has_distractors else "۳. نکات تکمیلی و جمع‌بندی"
    if not has_distractors:
        clean = re.sub(r"^[۳3]\s*\.", "۲.", clean)
    return clean


def normalize_questions(
    raw_questions: List[Dict[str, Any]],
    slug: str,
    chapter_id: str,
    apply_fix: bool = False,
    balance_shuffle: bool = False,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Merge, normalize, validate options/keys, expand cross-references verbatim,
    preserve optional metadata/distractors, and optionally apply --fix / --balance-shuffle.
    """
    hard_errors: List[str] = []
    normalized: List[Dict[str, Any]] = []
    balanced_slots = ["B", "D", "A", "C"]
    seen_ids: set[str] = set()
    ref_lookup = build_reference_lookup(raw_questions)

    for idx, raw_q in enumerate(raw_questions, 1):
        raw_id = str(raw_q.get("id") or "").strip()
        qid = raw_id if raw_id.startswith("obgyn") else f"obgyn_{slug}_q{idx:02d}"
        if qid in seen_ids:
            hard_errors.append(f"Q{idx}: duplicate question id '{qid}'")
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
            hard_errors.append(f"Q{idx} ({qid}): invalid or missing correct_answer '{raw_q.get('correct_answer')}'")
            continue

        raw_exp = raw_q.get("detailed_explanation")
        if not isinstance(raw_exp, dict):
            raw_exp = {}

        raw_rationale = str(raw_exp.get("rationale") or "").strip()
        raw_mini = str(raw_exp.get("mini_lesson") or "").strip()
        raw_mini_title = str(raw_exp.get("mini_lesson_title") or "").strip()

        raw_num = raw_q.get("number")
        try:
            q_num_for_ref = int(str(raw_num).translate(DIGIT_TRANS)) if raw_num is not None else idx
        except ValueError:
            q_num_for_ref = idx

        raw_exp_imgs = _normalize_image_list(
            raw_exp.get("explanation_images"), f"تصویر پاسخنامه سوال {q_num_for_ref}"
        )
        rationale, reminder, mini_lesson, mini_lesson_title, final_exp_imgs = resolve_cross_reference(
            q_num_for_ref, raw_rationale, raw_mini, raw_mini_title, ref_lookup, raw_exp_imgs
        )

        if apply_fix:
            if rationale:
                rationale = clean_rich_markdown_text(rationale)
            if reminder:
                reminder = clean_rich_markdown_text(reminder)
        if not rationale and not reminder:
            hard_errors.append(f"Q{idx} ({qid}): missing detailed_explanation.rationale")

        if apply_fix and mini_lesson:
            mini_lesson = clean_rich_markdown_text(mini_lesson)

        dist_map = _extract_distractor_map(raw_exp.get("distractors_correction"))
        distractors_markdown = str(raw_exp.get("distractors_markdown") or "").strip()

        bound_options: List[Dict[str, Any]] = []
        norm_opt_texts: List[str] = []
        has_any_wrong_exp = False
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
                exp_text = ""
            else:
                opt_exp = _strip_redundant_distractor_prefix(str(raw_o.get("explanation") or ""))
                dist_exp = _strip_redundant_distractor_prefix(dist_map.get(k, ""))
                exp_text = opt_exp or dist_exp
                if apply_fix and exp_text:
                    exp_text = clean_distractor_text(exp_text)
                if exp_text:
                    has_any_wrong_exp = True

            bound_options.append(
                {
                    "orig_key": k,
                    "text": opt_text,
                    "is_correct": is_corr,
                    "explanation": exp_text,
                }
            )

        corr_norm = next(
            re.sub(r"\s+", " ", o["text"]).strip() for o in bound_options if o["is_correct"]
        )
        if norm_opt_texts.count(corr_norm) > 1:
            hard_errors.append(f"Q{idx} ({qid}): correct option text duplicates another option")

        has_distractors = bool(has_any_wrong_exp or distractors_markdown)

        final_correct = orig_correct
        final_options: List[Dict[str, Any]] = []
        final_rationale = rationale
        final_reminder = reminder
        final_mini_lesson = mini_lesson

        if balance_shuffle:
            target_key = balanced_slots[(idx - 1) % len(balanced_slots)]
            remaining_keys = [k for k in VALID_KEYS if k != target_key]
            rng = random.Random(f"obgyn_{slug}_{idx}")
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
                opt_dict: Dict[str, Any] = {
                    "key": k,
                    "text": matched["text"],
                    "is_correct": matched["is_correct"],
                }
                if matched["is_correct"] and has_distractors:
                    opt_dict["explanation"] = CORRECT_OPTION_EXPLANATION
                elif not matched["is_correct"] and matched["explanation"]:
                    opt_dict["explanation"] = remap_option_letters(matched["explanation"], orig_to_new)
                final_options.append(opt_dict)
            if final_rationale:
                final_rationale = remap_option_letters(final_rationale, orig_to_new)
            if final_reminder:
                final_reminder = remap_option_letters(final_reminder, orig_to_new)
            if final_mini_lesson:
                final_mini_lesson = remap_option_letters(final_mini_lesson, orig_to_new)
        else:
            for o in bound_options:
                opt_dict = {
                    "key": o["orig_key"],
                    "text": o["text"],
                    "is_correct": o["is_correct"],
                }
                if o["is_correct"] and has_distractors:
                    opt_dict["explanation"] = CORRECT_OPTION_EXPLANATION
                elif not o["is_correct"] and o["explanation"]:
                    opt_dict["explanation"] = o["explanation"]
                final_options.append(opt_dict)

        detailed_explanation: Dict[str, Any] = {}
        if final_rationale:
            detailed_explanation["rationale_title"] = str(
                raw_exp.get("rationale_title") or "۱. تحلیل پاسخ صحیح و منطق بالینی"
            ).strip()
            detailed_explanation["rationale"] = final_rationale
        if final_reminder:
            detailed_explanation["reminder_title"] = "یادآوری"
            detailed_explanation["reminder"] = final_reminder

        if distractors_markdown:
            detailed_explanation["distractors_title"] = str(
                raw_exp.get("distractors_title") or "۲. کالبدشکافی سایر گزینه‌ها و تشخیص‌های افتراقی"
            ).strip()
            detailed_explanation["distractors_markdown"] = distractors_markdown
        elif has_any_wrong_exp:
            distractors_correction = [
                {
                    "option": o["key"],
                    "key": o["key"],
                    "why_incorrect": o["explanation"],
                }
                for o in final_options
                if not o["is_correct"] and o.get("explanation")
            ]
            if distractors_correction:
                detailed_explanation["distractors_title"] = str(
                    raw_exp.get("distractors_title") or "۲. کالبدشکافی سایر گزینه‌ها و تشخیص‌های افتراقی"
                ).strip()
                detailed_explanation["distractors_correction"] = distractors_correction

        if final_mini_lesson:
            detailed_explanation["mini_lesson_title"] = normalize_mini_lesson_title(
                mini_lesson_title, has_distractors
            )
            detailed_explanation["mini_lesson"] = final_mini_lesson
        if final_exp_imgs:
            detailed_explanation["explanation_images"] = final_exp_imgs

        q_obj: Dict[str, Any] = {
            "id": qid,
            "globalId": qid,
            "number": idx,
            "chapterId": chapter_id,
            "topic": str(raw_q.get("topic") or "زنان و مامایی").strip(),
            "source": str(raw_q.get("source") or "").strip(),
        }
        if raw_q.get("question_type"):
            q_obj["question_type"] = str(raw_q["question_type"]).strip()
        if raw_q.get("source_badge"):
            q_obj["source_badge"] = str(raw_q["source_badge"]).strip()
        if raw_q.get("is_frequent") is True:
            q_obj["is_frequent"] = True

        q_obj["stem"] = stem
        raw_stem_img = raw_q.get("stem_image")
        if isinstance(raw_stem_img, dict) and str(raw_stem_img.get("src") or "").strip():
            stem_img_obj: Dict[str, str] = {
                "src": str(raw_stem_img.get("src") or "").strip(),
                "alt": str(raw_stem_img.get("alt") or f"تصویر سوال {idx}").strip(),
            }
            caption = str(raw_stem_img.get("caption") or "").strip()
            if caption:
                stem_img_obj["caption"] = caption
            q_obj["stem_image"] = stem_img_obj
        q_obj["options"] = final_options
        q_obj["correct_answer"] = final_correct
        if raw_q.get("correct_answer_text"):
            q_obj["correct_answer_text"] = str(raw_q["correct_answer_text"]).strip()
        if raw_q.get("key_verification_status"):
            q_obj["key_verification_status"] = str(raw_q["key_verification_status"]).strip()
        if raw_q.get("key_verification"):
            kv = str(raw_q["key_verification"]).strip()
            q_obj["key_verification"] = remap_option_letters(kv, orig_to_new) if balance_shuffle else kv
        q_obj["detailed_explanation"] = detailed_explanation

        normalized.append(q_obj)

    return normalized, hard_errors


def inspect_quality_and_rendering(questions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Run rendering-safety checks and answer distribution analysis (Latin options allowed in OB/GYN)."""
    rendering_warnings: List[str] = []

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
            exp = opt.get("explanation") or ""
            if not opt["is_correct"] and exp:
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

    return {
        "rendering_warnings": rendering_warnings,
        "distribution": dist_pct,
        "total": total,
    }


def export_chapter_files(slug: str, questions: List[Dict[str, Any]], out_dir: Path = DEFAULT_OUT_DIR) -> Tuple[Path, Path]:
    """Write data/quizzes/obgyn_<slug>_quiz.json and obgyn_<slug>_data.js."""
    out_dir.mkdir(parents=True, exist_ok=True)
    var_name = f"OBGYN_{slug.upper()}_DATA"
    json_path = out_dir / f"obgyn_{slug}_quiz.json"
    js_path = out_dir / f"obgyn_{slug}_data.js"

    json_path.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    js_content = f"window.{var_name} = {json.dumps(questions, ensure_ascii=False, indent=2)};\n"
    js_path.write_text(js_content, encoding="utf-8")
    return json_path, js_path


def build_chapter_meta(
    slug: str,
    chapter_id: str,
    questions: List[Dict[str, Any]],
    raw_meta: Dict[str, Any],
    v2_index: Dict[str, Dict[str, Any]],
    version_tag: Optional[str] = None,
) -> Dict[str, Any]:
    """Build manifest metadata entry using raw envelope meta with V2 OB/GYN index fallback."""
    v2 = v2_index.get(chapter_id, {})
    num = v2.get("number")
    if isinstance(num, int):
        order = num
    else:
        m = re.match(r"^ch(\d+)", slug)
        order = int(m.group(1)) if m else 999

    raw_ch_title = str(raw_meta.get("chapter_title") or "").strip()
    v2_title = str(v2.get("title") or "").strip()
    if raw_ch_title:
        title = raw_ch_title if raw_ch_title.startswith("فصل") else f"فصل {_to_persian_digits(order)}: {raw_ch_title}"
    elif v2_title and isinstance(num, int):
        title = f"فصل {_to_persian_digits(num)}: {v2_title}"
    elif v2_title:
        title = v2_title
    else:
        title = f"فصل {_to_persian_digits(order)}: {slug}"

    short_title = str(v2.get("shortTitle") or "").strip()
    if not short_title:
        short_title = re.sub(r"^فصل\s+[۰-۹\d]+\s*[:：]\s*", "", title).strip() or title

    book_title = str(raw_meta.get("book_title") or "زنان و مامایی (QB Series)").strip()
    description = f"مجموعه {len(questions)} سوال امتحانی «{short_title}» بر اساس {book_title} با پاسخنامه تشریحی."

    ver = version_tag or datetime.now().strftime("%Y%m%d")
    var_name = f"OBGYN_{slug.upper()}_DATA"
    return {
        "id": chapter_id,
        "slug": slug,
        "order": order,
        "title": title,
        "shortTitle": short_title,
        "badge": f"{len(questions)} سوال",
        "totalQuestions": len(questions),
        "estimatedMinutes": max(20, len(questions)),
        "fileUrl": f"./data/quizzes/obgyn_{slug}_quiz.json",
        "dataScript": f"./data/quizzes/obgyn_{slug}_data.js?v={ver}",
        "globalVar": var_name,
        "description": description,
    }


def update_manifest(
    chapter_meta: Dict[str, Any], manifest_path: Path = DEFAULT_MANIFEST_PATH
) -> Dict[str, Dict[str, Any]]:
    """Update data/quizzes/obgyn_manifest.json with the chapter entry."""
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
    """Surgically update ONLY the 'obgyn' course object in js/data/quiz-registry.js."""
    if not registry_path.exists():
        raise FileNotFoundError(f"Registry file not found: {registry_path}")

    content = registry_path.read_text(encoding="utf-8")
    ordered_items = sorted(manifest.values(), key=lambda item: (item.get("order", 999), item.get("slug", "")))
    total_q = sum(int(item.get("totalQuestions", 0)) for item in ordered_items)

    chapters_js = [
        f"""        {{
          id: 'obgyn-all',
          title: 'همه مباحث (آزمون جامع زنان و مامایی)',
          shortTitle: 'آزمون جامع زنان و مامایی',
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
    obgyn_block = f"""{{
      id: 'obgyn',
      title: 'بانک جامع سوالات زنان و مامایی (QB Series & بکمن)',
      shortTitle: 'زنان و مامایی',
      category: 'زنان و زایمان',
      categoryColor: '#db2777',
      description: 'مجموعه سوالات امتحانی زنان و مامایی (ارتقاء، پرانترنی، پایان ترم و پره‌تست بکمن) از سری QB دکتر کامران احمدی همراه با پاسخنامه تشریحی و نکات کلیدی.',
      chapters: [
{chapters_block}
      ]
    }}"""

    span = find_js_course_object_span(content, "obgyn")
    if span:
        s_idx, e_idx = span
        updated = content[:s_idx] + obgyn_block + content[e_idx:]
    else:
        surg_span = find_js_course_object_span(content, "surgery")
        if surg_span:
            ins = surg_span[1]
            updated = content[:ins] + ",\n    " + obgyn_block + content[ins:]
        else:
            end_match = re.search(r"(\n\s*\];\s*\n\s*class QuizRegistryService)", content)
            if not end_match:
                raise RuntimeError("Could not locate insertion point in quiz-registry.js")
            ins = end_match.start(1)
            updated = content[:ins] + ",\n    " + obgyn_block + content[ins:]

    registry_path.write_text(updated, encoding="utf-8")


def print_quality_report(slug: str, chapter_id: str, part_count: int, report: Dict[str, Any]) -> None:
    print("\n==================================================================")
    print(f"OB/GYN Quiz Report :: {slug} ({chapter_id})")
    print("==================================================================")
    print(f"  Part files merged : {part_count}")
    print(f"  Total questions   : {report['total']}")
    dist_str = ", ".join(
        f"{k}: {cnt} ({pct:.1f}%)" for k, (cnt, pct) in report["distribution"].items()
    )
    print(f"  Answer balance    : {dist_str}")

    if report["rendering_warnings"]:
        print(f"  [Rendering Warnings ({len(report['rendering_warnings'])})]")
        for w in report["rendering_warnings"]:
            print(f"    - {w}")
    else:
        print("  Quality status    : CLEAN (0 rendering warnings)")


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
    version_tag: Optional[str] = None,
) -> Dict[str, Any]:
    """Run full ingestion, normalization, validation, and export for one OB/GYN chapter."""
    slug = normalize_slug(raw_slug, raw_root)
    chapter_dir = raw_root / slug
    part_files = discover_part_files(chapter_dir)
    raw_questions, raw_meta, load_errors = load_raw_parts(chapter_dir)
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
    v2_index = load_v2_obgyn_index(v2_index_path)
    meta = build_chapter_meta(slug, chapter_id, questions, raw_meta, v2_index, version_tag=version_tag)
    manifest = update_manifest(meta, manifest_path=manifest_path)
    sync_quiz_registry_js(manifest, registry_path=registry_path)

    print(f"  -> Exported JSON  : {json_path.relative_to(BASE_DIR) if json_path.is_relative_to(BASE_DIR) else json_path}")
    print(f"  -> Exported JS    : {js_path.relative_to(BASE_DIR) if js_path.is_relative_to(BASE_DIR) else js_path}")
    print(f"  -> Updated Manifest & Registry ({len(manifest)} chapter(s))")
    return {"slug": slug, "chapterId": chapter_id, "questions": questions, "report": report}


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Automated multi-part MCQ JSON importer & validator for OB/GYN (زنان و مامایی)."
    )
    parser.add_argument("slug", nargs="?", help="Chapter folder slug under content/quizzes/obgyn/ (e.g. ch01)")
    parser.add_argument("--all", action="store_true", help="Process all chapter folders under raw root")
    parser.add_argument("--fix", action="store_true", help="Auto-clean rendering-safety issues before export")
    parser.add_argument(
        "--balance-shuffle",
        action="store_true",
        help="Optional deterministic A/B/C/D balance shuffle (OFF by default to keep QB key order)",
    )
    parser.add_argument("--dry-run", action="store_true", help="Validate and report without writing files")
    parser.add_argument("--raw-dir", default=str(DEFAULT_RAW_ROOT), help="Override raw root directory")
    parser.add_argument("--version", default=None, help="Override cache-busting ?v= tag for dataScript")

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
                version_tag=args.version,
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
