#!/usr/bin/env python3
"""
MEDLECTA ALBORZ — UNIFIED SITE HEALTH-CHECK CLI
Validates:
  1) Branding integrity (Medlecta / مدلکتا across HTML & active JS UI strings)
  2) Internal link & static asset resolution across all 8 active HTML pages
  3) Cache-bust (?v=...) consistency for shared CSS & JS shells
  4) Eager startup payload ceilings & per-chapter chunk size budgets (<100 KB V2, <80 KB Legacy)
  5) Quiz registry <-> JSON/_data.js integrity and Radiology/PMP/OBGYN media existence
  6) Live GitHub Pages user-data preservation keys in js/universal-shell.js

Usage:
  python scripts/check_site_health.py [--e2e]
"""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

ACTIVE_PAGES = [
    "index.html",
    "obgyn.html",
    "demography.html",
    "surgery.html",
    "communicable-and-noncommunicable-diseases.html",
    "radiology.html",
    "quiz.html",
    "pmp-exam.html",
]

ALL_ROOT_HTML = ACTIVE_PAGES + ["course.html"]

ACTIVE_JS = [
    "js/universal-shell.js",
    "js/course-engine-v2.js",
    "js/chapter-exporter.js",
    "js/study-features.js",
    "js/brush-highlighter.js",
    "js/ink-labs.js",
    "js/quiz-engine.js",
    "js/quiz-highlighter.js",
    "js/pmp-engine.js",
    "js/pmp-loader.js",
    "js/radiology.js",
    "js/exam.js",
    "js/legacy-chunk-loader.js",
    "js/legacy-renderer.js",
    "js/surgery-loader.js",
    "js/surgery-renderer.js",
    "js/navigation.js",
    "js/search.js",
    "js/router.js",
    "js/state.js",
    "js/app.js",
]

ASSET_REF_RE = re.compile(
    r"""(?:<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']|<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']|<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']|<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'])""",
    re.IGNORECASE,
)

PAYLOAD_ASSET_RE = re.compile(
    r"""(?:<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>|<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>|<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*rel\s*=\s*["']stylesheet["'][^>]*>)""",
    re.IGNORECASE,
)


def check_branding() -> list[str]:
    errs = []
    for hp in ALL_ROOT_HTML:
        fp = ROOT / hp
        if not fp.exists():
            errs.append(f"Missing HTML file: {hp}")
            continue
        txt = fp.read_text(encoding="utf-8")
        if "مدیکالیسم" in txt:
            errs.append(f"{hp}: still contains 'مدیکالیسم'")
        visible = re.sub(r"<script\b.*?</script>", "", txt, flags=re.S | re.I)
        if re.search(r"medicalism", visible, re.I):
            errs.append(f"{hp}: visible HTML contains 'medicalism'")

    for jp in ACTIVE_JS:
        fp = ROOT / jp
        if not fp.exists():
            errs.append(f"Missing active JS file: {jp}")
            continue
        txt = fp.read_text(encoding="utf-8")
        if "مدیکالیسم" in txt:
            errs.append(f"{jp}: contains 'مدیکالیسم'")
    return errs


def check_links_and_cache_bust() -> list[str]:
    errs = []
    version_map: dict[str, dict[str, str]] = {}
    tracked = (
        "css/design-system-v2.css",
        "js/universal-shell.js",
        "js/navigation.js",
        "js/search.js",
        "js/app.js",
    )

    for hp in ACTIVE_PAGES:
        txt = (ROOT / hp).read_text(encoding="utf-8")
        for m in ASSET_REF_RE.finditer(txt):
            ref = m.group(1) or m.group(2) or m.group(3) or m.group(4)
            if not ref or ref.startswith(("http://", "https://", "//", "data:", "mailto:", "#")):
                continue
            path_part, _, query_part = ref.split("#")[0].partition("?")
            clean = path_part.lstrip("./")
            if not (ROOT / clean).exists():
                errs.append(f"{hp}: broken local reference '{ref}'")
            if clean in tracked:
                v_match = re.search(r"(?:^|&)v=([^&]+)", query_part)
                version_map.setdefault(clean, {})[hp] = v_match.group(1) if v_match else "(missing)"

    for asset, per_page in version_map.items():
        vals = set(per_page.values())
        if len(vals) != 1 or "(missing)" in vals:
            errs.append(f"Inconsistent ?v= on {asset}: {per_page}")
    return errs


def compute_page_payload(page_name: str) -> tuple[int, list[tuple[str, int]]]:
    p_path = ROOT / page_name
    total = p_path.stat().st_size
    txt = p_path.read_text(encoding="utf-8")
    seen = set()
    files = [(page_name, total)]
    for m in PAYLOAD_ASSET_RE.finditer(txt):
        ref = m.group(1) or m.group(2) or m.group(3)
        if not ref or ref.startswith(("http://", "https://", "//", "data:")):
            continue
        clean = ref.split("?")[0].split("#")[0].lstrip("./")
        if clean in seen:
            continue
        seen.add(clean)
        fp = ROOT / clean
        if fp.exists():
            sz = fp.stat().st_size
            total += sz
            files.append((clean, sz))
    return total, files


def check_payload_budgets() -> tuple[list[str], dict[str, float]]:
    errs = []
    report_kb: dict[str, float] = {}
    ceilings = {
        "index.html": 170.0,
        "surgery.html": 560.0,
        "communicable-and-noncommunicable-diseases.html": 545.0,
        "radiology.html": 600.0,
        "quiz.html": 470.0,
        "pmp-exam.html": 360.0,
    }
    shell_ceilings = {
        ("obgyn.html", "data/obgyn/index.js"): 225.0,
        ("demography.html", "data/demography/index.js"): 225.0,
    }

    for hp in ACTIVE_PAGES:
        tot_b, _ = compute_page_payload(hp)
        tot_kb = round(tot_b / 1024, 2)
        report_kb[hp] = tot_kb
        if hp in ceilings and tot_kb >= ceilings[hp]:
            errs.append(f"{hp} eager payload {tot_kb:.2f} KB >= {ceilings[hp]} KB")

    for (hp, idx_rel), lim in shell_ceilings.items():
        tot_b, _ = compute_page_payload(hp)
        idx_b = (ROOT / idx_rel).stat().st_size
        shell_kb = round((tot_b - idx_b) / 1024, 2)
        report_kb[f"{hp} (shell)"] = shell_kb
        if shell_kb >= lim:
            errs.append(f"{hp} shell {shell_kb:.2f} KB >= {lim} KB")

    for course_dir in ("data/obgyn", "data/demography"):
        d = ROOT / course_dir
        if not d.exists():
            errs.append(f"Missing V2 output directory: {course_dir}")
            continue
        for fp in sorted(d.glob("*.js")):
            if fp.name == "index.js":
                continue
            kb = fp.stat().st_size / 1024
            if kb >= 100.0:
                errs.append(f"V2 chunk {course_dir}/{fp.name} is {kb:.2f} KB >= 100 KB")

    for course_dir in ("data/ncd", "data/radiology"):
        d = ROOT / course_dir
        if not d.exists():
            errs.append(f"Missing legacy chunk directory: {course_dir}")
            continue
        for fp in sorted(d.glob("*.js")):
            if fp.name == "index.js":
                continue
            kb = fp.stat().st_size / 1024
            if kb >= 80.0:
                errs.append(f"Legacy chunk {course_dir}/{fp.name} is {kb:.2f} KB >= 80 KB")

    return errs, report_kb


def check_quiz_and_media() -> list[str]:
    errs = []
    qr_text = (ROOT / "js/data/quiz-registry.js").read_text(encoding="utf-8")
    file_urls = sorted(set(re.findall(r"fileUrl\s*:\s*['\"]([^'\"]+)['\"]", qr_text)))
    data_scripts = sorted(set(re.findall(r"dataScript\s*:\s*['\"]([^'\"]+)['\"]", qr_text)))

    if not file_urls:
        errs.append("No fileUrl entries found in js/data/quiz-registry.js")
    for rel in file_urls:
        fp = ROOT / rel.lstrip("./")
        if not fp.exists():
            errs.append(f"Missing quiz JSON: {rel}")
            continue
        try:
            data = json.loads(fp.read_text(encoding="utf-8"))
            items = data if isinstance(data, list) else data.get("questions", [])
            if not items:
                errs.append(f"Empty quiz JSON: {rel}")
        except Exception as exc:
            errs.append(f"Invalid quiz JSON {rel}: {exc}")

    for rel in data_scripts:
        clean_rel = rel.split("?")[0].split("#")[0].lstrip("./")
        fp = ROOT / clean_rel
        if not fp.exists():
            errs.append(f"Missing quiz dataScript: {rel}")
            continue
        txt = fp.read_text(encoding="utf-8")
        m = re.match(r"^.*?window\.[A-Za-z0-9_]+\s*=\s*(\[.*\]);?\s*$", txt, re.S)
        if not m:
            errs.append(f"Unexpected _data.js wrapper in {rel}")
            continue
        try:
            arr = json.loads(m.group(1))
            if not arr:
                errs.append(f"Empty _data.js array in {rel}")
        except Exception as exc:
            errs.append(f"Invalid JSON inside {rel}: {exc}")

    # Radiology manifests (rad-ch01..04)
    for ch in ("rad-ch01", "rad-ch02", "rad-ch03", "rad-ch04"):
        mpath = ROOT / "assets/radiology" / ch / "images.json"
        if not mpath.exists():
            errs.append(f"Missing radiology manifest: {mpath.relative_to(ROOT)}")
            continue
        manifest = json.loads(mpath.read_text(encoding="utf-8"))
        sections_map = manifest.get("sections", {}) if isinstance(manifest, dict) else {}
        if not sections_map:
            errs.append(f"Empty sections in radiology manifest: {ch}")
            continue
        for _sec, imgs in sections_map.items():
            for item in imgs:
                fname = item.get("file", "") if isinstance(item, dict) else str(item)
                if fname and not (ROOT / "assets/radiology" / ch / "images" / fname).exists():
                    errs.append(f"Missing radiology image in {ch}: {fname}")

    # Exam images in js/exam.js
    ex_text = (ROOT / "js/exam.js").read_text(encoding="utf-8")
    ex_imgs = re.findall(r"""['"](\.?/assets/radiology/rad-exam/[^'"]+)['"]""", ex_text)
    if len(ex_imgs) < 19:
        errs.append(f"Expected >=19 rad-exam image refs in js/exam.js, found {len(ex_imgs)}")
    for img_ref in ex_imgs:
        if not (ROOT / img_ref.lstrip("./")).exists():
            errs.append(f"Missing rad-exam image: {img_ref}")

    # OB/GYN quiz diagrams
    for dp in sorted((ROOT / "data/quizzes").glob("obgyn*_data.js")):
        txt = dp.read_text(encoding="utf-8")
        for img_ref in re.findall(r"""assets/quizzes/obgyn/[^"'\\]+""", txt):
            if not (ROOT / img_ref).exists():
                errs.append(f"Missing OB/GYN quiz diagram in {dp.name}: {img_ref}")

    # PMP images
    pmp_imgs = list((ROOT / "assets/pmp").glob("*.*")) if (ROOT / "assets/pmp").exists() else []
    if len(pmp_imgs) < 10:
        errs.append(f"Expected >=10 PMP assets in assets/pmp/, found {len(pmp_imgs)}")
    for pmp_js in sorted((ROOT / "data/pmp").glob("*.js")) if (ROOT / "data/pmp").exists() else []:
        txt = pmp_js.read_text(encoding="utf-8")
        for img_ref in re.findall(r"""assets/pmp/[^"'\\]+""", txt):
            if not (ROOT / img_ref).exists():
                errs.append(f"Missing PMP image in {pmp_js.name}: {img_ref}")

    return errs


def check_user_data_preservation() -> list[str]:
    errs = []
    shell = (ROOT / "js/universal-shell.js").read_text(encoding="utf-8")
    required_keys = [
        "medicalism_highlights_v1",
        "medicalism_ink_labs_v1",
        "medicalism_quiz_highlights_v1",
        "med_bookmarks",
        "med_completed_chapters",
    ]
    for k in required_keys:
        if k not in shell:
            errs.append(f"js/universal-shell.js missing required sync key: {k}")
    if "app: 'medlecta-alborz'" not in shell:
        errs.append("js/universal-shell.js exportSnapshot must emit app: 'medlecta-alborz'")
    m_imp = re.search(r"importSnapshot:\s*function\s*\([^)]*\)\s*\{(.*?)var data = parsed\.data;", shell, re.S)
    if not m_imp:
        errs.append("js/universal-shell.js importSnapshot signature changed unexpectedly")
    elif re.search(r"parsed\.app\s*[!=]==", m_imp.group(1)):
        errs.append("js/universal-shell.js importSnapshot must NOT reject legacy 'medicalism-alborz' backups")
    return errs


def main() -> int:
    parser = argparse.ArgumentParser(description="Medlecta Alborz site health check")
    parser.add_argument("--e2e", action="store_true", help="Also run Playwright & integration test suite")
    args = parser.parse_args()

    all_errs: list[str] = []

    b_errs = check_branding()
    all_errs.extend(b_errs)
    print(f"[1/5] Branding check:         {'PASS' if not b_errs else f'FAIL ({len(b_errs)})'}")

    l_errs = check_links_and_cache_bust()
    all_errs.extend(l_errs)
    print(f"[2/5] Links & cache-bust:     {'PASS' if not l_errs else f'FAIL ({len(l_errs)})'}")

    p_errs, report_kb = check_payload_budgets()
    all_errs.extend(p_errs)
    print(f"[3/5] Payloads & chunks:      {'PASS' if not p_errs else f'FAIL ({len(p_errs)})'}")
    for k, v in report_kb.items():
        print(f"      - {k:46s}: {v:7.2f} KB")

    q_errs = check_quiz_and_media()
    all_errs.extend(q_errs)
    print(f"[4/5] Quiz & media assets:    {'PASS' if not q_errs else f'FAIL ({len(q_errs)})'}")

    u_errs = check_user_data_preservation()
    all_errs.extend(u_errs)
    print(f"[5/5] User-data sync keys:    {'PASS' if not u_errs else f'FAIL ({len(u_errs)})'}")

    if all_errs:
        print("\nFAILURES:")
        for e in all_errs:
            print("  -", e)
        return 1

    if args.e2e:
        tests = [
            ["python", "tests/verify_v2_courses.py"],
            ["python", "tests/e2e/test_highlight_anchoring_stress.py"],
            ["python", "tests/e2e/test_timeline_highlights.py"],
            ["python", "tests/e2e/test_quiz_and_index.py"],
            ["python", "tests/e2e/test_surgery_integration.py"],
            ["python", "tests/e2e/test_surgery_biliary_exam_mode.py"],
            ["python", "tests/e2e/test_obgyn_quiz_integration.py"],
            ["python", "tests/e2e/test_demography_quiz_integration.py"],
            ["python", "tests/e2e/test_traditional_medicine_quiz.py"],
        ]
        for cmd in tests:
            print(f"\n[E2E] Running {' '.join(cmd)} ...")
            proc = subprocess.run(cmd, cwd=ROOT)
            if proc.returncode != 0:
                return proc.returncode

    print("\nALL SITE HEALTH CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
