#!/usr/bin/env python3
"""
MEDLECTA ALBORZ — LEGACY COURSE PRE-COMPILER & CHUNKER (Wave 3)
Executes the existing ComponentRenderer in Node.js against:
  - js/data/chapters-registry.js (30 NCD & Communicable Disease chapters)
  - js/data/radiology-registry.js (5 Radiology chapters)

Outputs:
  1) Per-chapter raw-deflated (< 80 KB) on-demand JS chunks:
       data/ncd/<chapterId>.js
       data/radiology/<chapterId>.js
  2) Lightweight TOC & search-keyword indexes:
       data/ncd/index.js       (window.NCD_INDEX)
       data/radiology/index.js (window.RADIOLOGY_INDEX)

Guarantees byte-for-byte identical inner section HTML so V1 highlights and
offsets in localStorage (`medicalism_highlights_v1`) remain 100% anchored.

Usage:
  python scripts/build_legacy_chunks.py
"""

import base64
import html as html_lib
import json
import re
import subprocess
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHUNK_BUDGET_BYTES = 80 * 1024
NCD_INDEX_BUDGET_BYTES = 65 * 1024
RAD_INDEX_BUDGET_BYTES = 20 * 1024
ASSETS_VER = "20270101d"

STOPWORDS = {
    "در", "به", "از", "که", "و", "را", "با", "این", "آن", "برای", "است", "بود",
    "شد", "می", "های", "ها", "یک", "یا", "بر", "تا", "هم", "نیز", "هر", "چند",
    "دو", "سه", "شود", "شده", "دارد", "دارند", "کرد", "کند", "کنند", "باید",
    "نباید", "اگر", "اما", "ولی", "زیرا", "پس", "سپس", "بین", "روی", "زیر",
    "پیش", "قبل", "بعد", "طی", "هنگام", "صورت", "حالت", "مورد", "موارد", "انواع",
    "بخش", "فصل", "جدول", "شکل", "تصویر", "مطالعه", "بررسی", "توجه", "نکته",
    "همه", "سایر", "دیگر", "بیشتر", "کمتر", "بسیار", "خیلی", "فقط", "تنها",
    "بدون", "مانند", "مثل", "چنین", "همین", "همان", "خود", "آنها", "ایشان",
    "توسط", "جهت", "نسبت", "علت", "دلیل", "روش", "راه", "نوع", "سطح", "میزان",
    "بیماری", "بالینی", "اپیدمیولوژیک", "مکانیسم", "تعریف", "علائم", "نشان", "حدود",
    "وضعیت", "برابر", "سال", "ماه", "هفته", "روز", "اول", "دوم", "سوم", "چهارم",
    "گروه", "مراحل", "مستندات", "آزمایشگاهی", "کلینیکی", "محیطی", "درصدی", "متغیرهای",
    "تضاد", "منطقه", "جهان", "جهانی", "ایران", "کشور", "کار", "کاهش", "افزایش", "مهم",
    "اصلی", "شایع", "مختلف", "اساسی", "جامع", "ساختار", "الگو", "برنامه", "سلامت",
    "بهداشتی", "سازمان", "فرد", "افراد", "جمعیت", "بیمار", "بیماران", "درمان", "پیشگیری",
    "of", "the", "and", "in", "to", "for", "with", "or", "is", "are", "by", "on", "at", "an", "as"
}

NODE_EXTRACT_SCRIPT = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = process.argv[2];
const ctx = {
  window: {},
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null },
  console
};
ctx.window = ctx;
ctx.RadiologyModule = {
  renderGallery(secId, chId) {
    return `<!--RAD_GALLERY:${chId}:${secId}-->`;
  },
  getSectionImages() {
    return [];
  }
};

vm.runInNewContext(fs.readFileSync(path.join(root, 'js/data/chapters-registry.js'), 'utf8'), ctx);
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/data/radiology-registry.js'), 'utf8'), ctx);
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/components.js'), 'utf8'), ctx);

const cr = ctx.ComponentRenderer;

function renderBody(sec, chapterId) {
  if (chapterId === 'ch-01') return cr.renderChapter1Section(sec);
  if (chapterId === 'ch-02') return cr.renderChapter2Section(sec);
  if (chapterId === 'ch-03') return cr.renderChapter3Section(sec);
  if (chapterId === 'ch-04') return cr.renderChapter4Section(sec);
  if (chapterId === 'ch-05') return cr.renderChapter5Section(sec);
  if (chapterId === 'ch-06') return cr.renderChapter6Section(sec);
  if (chapterId === 'ch-07') return cr.renderChapter7Section(sec);
  if (chapterId === 'ch-08') return cr.renderChapter8Section(sec);
  if (chapterId === 'ch-09') return cr.renderChapter9Section(sec);
  if (chapterId === 'ch-10') return cr.renderChapter10Section(sec);
  if (chapterId === 'ch-11') return cr.renderChapter11Section(sec);
  if (chapterId === 'ch-12') return cr.renderChapter12Section(sec);
  if (chapterId === 'ch-13') return cr.renderChapter13Section(sec);
  if (chapterId === 'ch-14') return cr.renderChapter14Section(sec);
  if (chapterId === 'ch-15') return cr.renderChapter15Section(sec);
  if (chapterId === 'ch-16') return cr.renderChapter16Section(sec);
  if (chapterId === 'ch-17') return cr.renderChapter17Section(sec);
  if (chapterId === 'ch-18') return cr.renderChapter18Section(sec);
  if (chapterId === 'ch-19') return cr.renderChapter19Section(sec);
  if (chapterId === 'ch-20') return cr.renderChapter20Section(sec);
  if (chapterId === 'ch-22') return cr.renderChapter22Section(sec);
  if (chapterId === 'ch-23') return cr.renderChapter23Section(sec);
  if (chapterId === 'ch-24') return cr.renderChapter24Section(sec);
  if (chapterId === 'ch-25') return cr.renderChapter25Section(sec);
  if (chapterId === 'ch-26') return cr.renderChapter26Section(sec);
  if (chapterId === 'ch-27') return cr.renderChapter27Section(sec);
  if (chapterId === 'ch-28') return cr.renderChapter28Section(sec);
  if (chapterId === 'ch-29') return cr.renderChapter29Section(sec);
  if (chapterId === 'ch-30') return cr.renderChapter30Section(sec);
  if (chapterId === 'ch-31') return cr.renderChapter31Section(sec);
  if (chapterId === 'ch-36') return cr.renderChapter36Section(sec);
  if (chapterId === 'ch-32' || chapterId === 'rad-ch01') return cr.renderChapter32Section(sec, chapterId);
  if (chapterId === 'rad-ch02') return cr.renderChapterAbdominalSection(sec, chapterId);
  if (chapterId === 'rad-ch03') return cr.renderChapterBrainCTSection(sec, chapterId);
  if (chapterId === 'rad-ch04') return cr.renderChapterUrinaryContrastSection(sec, chapterId);
  if (sec.contentHtml) return sec.contentHtml;
  return `<p>${sec.summary || ''}</p>`;
}

function packChapter(ch) {
  const isDyn = ch.id === 'rad-exam';
  const out = {
    id: ch.id,
    slug: ch.slug,
    courseId: ch.courseId,
    courseTitle: ch.courseTitle,
    number: ch.number,
    title: ch.title,
    shortTitle: ch.shortTitle,
    author: ch.author,
    authorAffiliation: ch.authorAffiliation,
    estimatedReadTime: ch.estimatedReadTime,
    totalSections: ch.totalSections || (ch.sections ? ch.sections.length : 0),
    hasImages: ch.hasImages,
    mindMapHtml: ch.mindMapHtml,
    examSummaryHtml: ch.examSummaryHtml,
    isExam: ch.isExam,
    isFlagship: ch.isFlagship,
    prevChapterId: ch.prevChapterId,
    nextChapterId: ch.nextChapterId,
    sections: (ch.sections || []).map((sec) => {
      const entry = {
        id: sec.id,
        number: sec.number,
        title: sec.title,
        latinTitle: sec.latinTitle,
        badge: sec.badge,
        summary: sec.summary
      };
      if (!isDyn) {
        entry.contentHtml = renderBody(sec, ch.id);
      }
      return entry;
    })
  };
  for (const k of Object.keys(out)) {
    if (out[k] === undefined) delete out[k];
  }
  out.sections.forEach((s) => {
    for (const k of Object.keys(s)) {
      if (s[k] === undefined) delete s[k];
    }
  });
  return out;
}

const payload = {
  ncd: (ctx.CHAPTERS_REGISTRY || []).map(packChapter),
  radiology: (ctx.RADIOLOGY_REGISTRY || []).map(packChapter)
};

process.stdout.write(JSON.stringify(payload));
"""


def deflate_raw_base64(text: str) -> str:
    comp = zlib.compressobj(level=9, method=zlib.DEFLATED, wbits=-15)
    raw_bytes = text.encode("utf-8")
    compressed = comp.compress(raw_bytes) + comp.flush()
    return base64.b64encode(compressed).decode("ascii")


def extract_keywords(content_html: str, title: str = "", summary: str = "", max_chars: int = 38) -> str:
    if not content_html:
        return ""
    clean_html = re.sub(r"<!--RAD_GALLERY:[^>]+-->", " ", content_html)
    # Prioritize highlighted clinical terms (headings, bold, table headers, bdi)
    priority_chunks = re.findall(r"<(?:strong|b|h[3-6]|th|bdi)\b[^>]*>(.*?)</(?:strong|b|h[3-6]|th|bdi)>", clean_html, re.I | re.S)
    stripped_priority = html_lib.unescape(re.sub(r"<[^>]+>", " ", " ".join(priority_chunks)))
    stripped_all = html_lib.unescape(re.sub(r"<[^>]+>", " ", clean_html))

    def _norm(s: str) -> str:
        return s.replace("\u200c", " ").replace("\u200b", " ").replace("ي", "ی").replace("ك", "ک")

    baseline = _norm(f"{title} {summary}").lower()
    baseline_words = set(re.findall(r"[A-Za-z0-9\u0600-\u06FF+-]{2,}", baseline))

    prio_tokens = re.findall(r"[A-Za-z0-9\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF.+\-/]{1,}", _norm(stripped_priority))
    all_tokens = re.findall(r"[A-Za-z0-9\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF.+\-/]{1,}", _norm(stripped_all))

    seen = set(baseline_words)
    kept = []
    total_len = 0

    for tok in prio_tokens + all_tokens:
        low = tok.lower().strip(".,:;()[]{}\"'«»؟،")
        if len(low) < 2 or low.isdigit() or low in STOPWORDS or low in seen:
            continue
        seen.add(low)
        add_len = len(low) + (1 if kept else 0)
        if total_len + add_len > max_chars:
            continue
        kept.append(low)
        total_len += add_len
        if total_len >= max_chars - 2:
            break

    return " ".join(kept)


def truncate_summary(text: str, max_chars: int = 120) -> str:
    if not text:
        return ""
    clean = re.sub(r"\s+", " ", str(text)).strip()
    if len(clean) <= max_chars:
        return clean
    cut = clean[:max_chars].rsplit(" ", 1)[0].strip()
    return (cut or clean[:max_chars].strip()) + "…"


def build_course_chunks(
    chapters: list[dict],
    out_dir: Path,
    rel_data_prefix: str,
    index_var: str,
    index_budget: int,
) -> tuple[int, int]:
    out_dir.mkdir(parents=True, exist_ok=True)
    # Remove stale chapter files if any (preserve index.js until rewritten)
    expected_files = {f"{ch['id']}.js" for ch in chapters} | {"index.js"}
    for existing in out_dir.glob("*.js"):
        if existing.name not in expected_files:
            existing.unlink()

    index_entries = []
    max_chunk = 0
    total_chunk_bytes = 0

    for ch in chapters:
        ch_id = ch["id"]
        is_dyn = ch_id == "rad-exam"

        serialized = json.dumps(ch, ensure_ascii=False, separators=(",", ":"))
        b64 = deflate_raw_base64(serialized)
        chunk_js = (
            "window.__CHAPTER_CHUNK_CACHE=window.__CHAPTER_CHUNK_CACHE||{};\n"
            f'window.__CHAPTER_CHUNK_CACHE[{json.dumps(ch_id)}]=window.__decodeChapterChunk({json.dumps(b64)});\n'
        )
        chunk_path = out_dir / f"{ch_id}.js"
        chunk_path.write_text(chunk_js, encoding="utf-8")
        chunk_size = chunk_path.stat().st_size
        total_chunk_bytes += chunk_size
        if chunk_size > max_chunk:
            max_chunk = chunk_size
        if chunk_size >= CHUNK_BUDGET_BYTES:
            raise RuntimeError(
                f"Chunk budget exceeded: {chunk_path} is {chunk_size} bytes (limit < {CHUNK_BUDGET_BYTES})"
            )

        idx_sections = []
        for sec in ch.get("sections", []):
            raw_sum = sec.get("summary", "")
            sec_meta = {
                "id": sec["id"],
                "title": sec.get("title", ""),
                "latinTitle": sec.get("latinTitle", ""),
                "badge": sec.get("badge", ""),
                "summary": raw_sum if is_dyn else truncate_summary(raw_sum, 44),
            }
            if is_dyn and sec.get("number") is not None:
                sec_meta["number"] = sec.get("number")
            if not is_dyn and sec.get("contentHtml"):
                kw = extract_keywords(
                    sec["contentHtml"],
                    sec.get("title", ""),
                    sec_meta["summary"],
                    max_chars=32,
                )
                if kw:
                    sec_meta["searchKeywords"] = kw
            for k in list(sec_meta.keys()):
                if sec_meta[k] in (None, ""):
                    del sec_meta[k]
            idx_sections.append(sec_meta)

        idx_entry = {
            "id": ch_id,
            "courseId": ch.get("courseId"),
            "number": ch.get("number"),
            "title": ch.get("title", ""),
            "shortTitle": ch.get("shortTitle", ""),
            "estimatedReadTime": ch.get("estimatedReadTime", ""),
            "totalSections": ch.get("totalSections", len(idx_sections)),
            "isExam": ch.get("isExam"),
            "isFlagship": ch.get("isFlagship"),
            "isInlineDynamic": True if is_dyn else None,
            "sections": idx_sections,
        }
        if is_dyn or rel_data_prefix != "data/ncd":
            idx_entry["dataFile"] = f"./{rel_data_prefix}/{ch_id}.js?v={ASSETS_VER}"
        if is_dyn:
            idx_entry["courseTitle"] = ch.get("courseTitle")
            idx_entry["author"] = ch.get("author", "")
            idx_entry["authorAffiliation"] = ch.get("authorAffiliation", "")
        for k in list(idx_entry.keys()):
            if idx_entry[k] is None:
                del idx_entry[k]
        index_entries.append(idx_entry)

    index_path = out_dir / "index.js"
    index_js = (
        f"window.{index_var}="
        + json.dumps(index_entries, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    index_path.write_text(index_js, encoding="utf-8")
    index_size = index_path.stat().st_size
    if index_size >= index_budget:
        raise RuntimeError(
            f"Index budget exceeded: {index_path} is {index_size} bytes (limit < {index_budget})"
        )

    return max_chunk, index_size


def main() -> int:
    proc = subprocess.run(
        ["node", "-", str(ROOT)],
        input=NODE_EXTRACT_SCRIPT,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if proc.returncode != 0:
        sys.stderr.write(proc.stderr)
        return proc.returncode
    data = json.loads(proc.stdout)
    ncd_chapters = data["ncd"]
    rad_chapters = data["radiology"]

    ncd_max, ncd_idx = build_course_chunks(
        ncd_chapters,
        ROOT / "data" / "ncd",
        "data/ncd",
        "NCD_INDEX",
        NCD_INDEX_BUDGET_BYTES,
    )
    rad_max, rad_idx = build_course_chunks(
        rad_chapters,
        ROOT / "data" / "radiology",
        "data/radiology",
        "RADIOLOGY_INDEX",
        RAD_INDEX_BUDGET_BYTES,
    )

    print(
        f"[NCD] {len(ncd_chapters)} chapters compiled -> data/ncd/ "
        f"(index: {ncd_idx/1024:.2f} KB, max chunk: {ncd_max/1024:.2f} KB)"
    )
    print(
        f"[RAD] {len(rad_chapters)} chapters compiled -> data/radiology/ "
        f"(index: {rad_idx/1024:.2f} KB, max chunk: {rad_max/1024:.2f} KB)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
