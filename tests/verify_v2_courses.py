import functools
import http.server
import json
import os
import re
import socketserver
import threading
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PAGES = [
    "index.html",
    "obgyn.html",
    "demography.html",
    "surgery.html",
    "communicable-and-noncommunicable-diseases.html",
    "radiology.html",
    "quiz.html",
    "pmp-exam.html",
]


def measure_static_payloads():
    print("=== 1. STATIC PAYLOAD AUDIT (HTML + Local CSS + Initial JS) ===")
    results = {}
    asset_re = re.compile(
        r"""(?:<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>|<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>|<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*rel\s*=\s*["']stylesheet["'][^>]*>)""",
        re.IGNORECASE,
    )
    for page in PAGES:
        p_path = ROOT / page
        html_bytes = p_path.stat().st_size
        text = p_path.read_text(encoding="utf-8")
        total = html_bytes
        seen = set()
        files = [(page, html_bytes)]
        for m in asset_re.finditer(text):
            raw_ref = m.group(1) or m.group(2) or m.group(3)
            if not raw_ref or raw_ref.startswith(("http://", "https://", "//", "data:")):
                continue
            clean = raw_ref.split("?")[0].split("#")[0].lstrip("./")
            if clean in seen:
                continue
            seen.add(clean)
            fp = ROOT / clean
            if fp.exists():
                sz = fp.stat().st_size
                total += sz
                files.append((clean, sz))
        results[page] = {"total_bytes": total, "total_kb": round(total / 1024, 2), "files": files}
        print(f"  {page:48s}: {total / 1024:7.2f} KB ({len(files)} files)")

    assert results["index.html"]["total_kb"] < 170, f"index.html too large: {results['index.html']['total_kb']} KB"
    assert results["communicable-and-noncommunicable-diseases.html"]["total_kb"] < 545, (
        f"NCD eager payload too large: {results['communicable-and-noncommunicable-diseases.html']['total_kb']} KB"
    )
    assert results["radiology.html"]["total_kb"] < 600, (
        f"Radiology eager payload too large: {results['radiology.html']['total_kb']} KB"
    )
    assert results["surgery.html"]["total_kb"] < 560, f"surgery.html too large: {results['surgery.html']['total_kb']} KB"
    assert results["quiz.html"]["total_kb"] < 470, f"quiz.html too large: {results['quiz.html']['total_kb']} KB"
    obgyn_shell_kb = round((results["obgyn.html"]["total_bytes"] - (ROOT / "data/obgyn/index.js").stat().st_size) / 1024, 2)
    print(f"  obgyn.html shell (excl. TOC index.js)         : {obgyn_shell_kb:7.2f} KB")
    assert obgyn_shell_kb < 220, f"obgyn.html shell too large: {obgyn_shell_kb} KB"

    ch_files = sorted((ROOT / "data/obgyn").glob("obgyn-ch*.js"))
    for ch_fp in ch_files:
        ch_kb = round(ch_fp.stat().st_size / 1024, 2)
        print(f"  data/obgyn/{ch_fp.name:36s}: {ch_kb:7.2f} KB")
        assert ch_kb < 100, f"{ch_fp.name} too large: {ch_kb} KB"
    idx_kb = round((ROOT / "data/obgyn/index.js").stat().st_size / 1024, 2)
    print(f"  data/obgyn/index.js                             : {idx_kb:7.2f} KB ({len(ch_files)} chapters)")
    assert idx_kb < max(20, len(ch_files) * 3), f"obgyn index too large: {idx_kb} KB for {len(ch_files)} chapters"
    return results


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    httpd.request_queue_size = 128
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def run_browser_checks(port):
    base = f"http://127.0.0.1:{port}"
    failures = []

    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            try:
                browser = pw.chromium.launch(channel="msedge", headless=True)
            except Exception:
                browser = pw.chromium.launch(headless=True)

        # ---- Check A: All 8 pages x Desktop(1280x800)/Mobile(375x812) x Light/Dark ----
        print("\n=== 2. SITE-WIDE PLAYWRIGHT LAYOUT, THEME, BRAND & LINK CHECK (8 PAGES x 2 VIEWPORTS x 2 THEMES) ===")
        for theme in ("light", "dark"):
            for vp_name, vp in (("desktop", {"width": 1280, "height": 800}), ("mobile", {"width": 375, "height": 812})):
                for page_name in PAGES:
                    ctx = browser.new_context(viewport=vp, locale="fa-IR")
                    ctx.add_init_script(f"localStorage.setItem('med_theme', '{theme}');")
                    page = ctx.new_page()
                    console_errs = []
                    page_errs = []
                    failed_reqs = []
                    page.on("console", lambda msg: console_errs.append(msg.text) if msg.type == "error" else None)
                    page.on("pageerror", lambda err: page_errs.append(str(err)))
                    page.on("requestfailed", lambda req: failed_reqs.append(f"{req.url}: {req.failure}"))

                    url = f"{base}/{page_name}"
                    page.goto(url, wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_timeout(450)

                    metrics = page.evaluate(r"""() => {
                        const bStyle = getComputedStyle(document.body);
                        const htmlEl = document.documentElement;
                        const visibleTxt = (document.title || '') + ' ' + (document.body.innerText || '');
                        const badLinks = Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => {
                            if (!h || h.startsWith('#') || h.startsWith('http://') || h.startsWith('https://') || h.startsWith('mailto:')) return false;
                            const clean = h.split('#')[0].split('?')[0];
                            return !clean.endsWith('.html');
                        });
                        const relHtmlLinks = Array.from(document.querySelectorAll('a[href]'))
                            .map(a => a.getAttribute('href'))
                            .filter(h => h && !h.startsWith('#') && !h.startsWith('http') && !h.startsWith('mailto:'))
                            .map(h => h.split('#')[0].split('?')[0].replace(/^\.\//, ''));
                        return {
                            themeAttr: htmlEl.getAttribute('data-theme'),
                            colorSchemeMeta: (document.querySelector('meta[name="color-scheme"]') || {}).content || '',
                            bgColor: bStyle.backgroundColor,
                            overflow: document.documentElement.scrollWidth - window.innerWidth,
                            innerW: window.innerWidth,
                            scrollW: document.documentElement.scrollWidth,
                            hasSettingsTrigger: !!document.querySelector('[data-v2-settings-trigger]'),
                            hasSahelInitially: !!document.querySelector('link[href*="sahel-font"][rel="stylesheet"]'),
                            hasShabnamInitially: !!document.querySelector('link[href*="shabnam-font"][rel="stylesheet"]'),
                            hasOldBrandFa: visibleTxt.includes('مدیکالیسم'),
                            hasOldBrandEn: /medicalism/i.test(visibleTxt),
                            badLinks,
                            relHtmlLinks: Array.from(new Set(relHtmlLinks)),
                        };
                    }""")

                    expected_bg = "rgb(241, 245, 249)" if theme == "light" else "rgb(11, 17, 32)"
                    ok = True
                    reasons = []
                    if console_errs or page_errs:
                        ok = False
                        reasons.append(f"console/page errs={console_errs + page_errs}; failed={failed_reqs[:4]}")
                    if metrics["overflow"] > 1:
                        ok = False
                        reasons.append(f"overflow={metrics['overflow']}px ({metrics['scrollW']}>{metrics['innerW']})")
                    if metrics["themeAttr"] != theme:
                        ok = False
                        reasons.append(f"data-theme={metrics['themeAttr']} != {theme}")
                    if metrics["bgColor"] != expected_bg:
                        ok = False
                        reasons.append(f"body bg={metrics['bgColor']} != {expected_bg}")
                    if not metrics["hasSettingsTrigger"]:
                        ok = False
                        reasons.append("missing [data-v2-settings-trigger]")
                    if metrics["hasSahelInitially"] or metrics["hasShabnamInitially"]:
                        ok = False
                        reasons.append("non-default font loaded upfront")
                    if metrics["hasOldBrandFa"] or metrics["hasOldBrandEn"]:
                        ok = False
                        reasons.append(f"old brand leaked (fa={metrics['hasOldBrandFa']}, en={metrics['hasOldBrandEn']})")
                    missing_targets = [t for t in metrics["relHtmlLinks"] if not (ROOT / t).exists()]
                    if metrics["badLinks"] or missing_targets:
                        ok = False
                        reasons.append(f"broken links: bad={metrics['badLinks']} missing={missing_targets}")

                    status = "PASS" if ok else "FAIL"
                    extra = f" -> {'; '.join(reasons)}" if reasons else ""
                    print(f"  [{status}] {page_name:45s} | {vp_name:7s} | {theme:5s} | bg={metrics['bgColor']} | ovf={metrics['overflow']}px{extra}")
                    if not ok:
                        failures.append(f"{page_name} [{vp_name}/{theme}]: " + "; ".join(reasons))
                    ctx.close()

        # ---- Check B: Universal Settings Drawer (Theme, Lazy Font, Zoom, Backup Merge/Replace) ----
        print("\n=== 3. UNIVERSAL SETTINGS DRAWER & LOCAL PROFILE SYNC CHECK ===")
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.goto(f"{base}/obgyn.html", wait_until="domcontentloaded")
        page.wait_for_timeout(450)
        page.click("[data-v2-settings-trigger]")
        page.wait_for_timeout(150)

        dlg_open = page.evaluate("document.getElementById('v2SettingsDialog').open === true")
        has_focus_row = page.evaluate("!!document.getElementById('v2FocusSwitch')")
        # Lazy font test: switch to Sahel
        sahel_before = page.evaluate("!!document.getElementById('v2-font-css-sahel')")
        page.click("button[data-v2-font='sahel']")
        page.wait_for_timeout(100)
        sahel_after = page.evaluate("!!document.getElementById('v2-font-css-sahel')")
        font_var = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--font-current')")
        # Zoom test: click + zoom
        scale_before = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--font-scale').trim()")
        page.click("#v2ZoomInBtn")
        scale_after = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--font-scale').trim()")
        # Theme test inside drawer
        page.click("button[data-v2-theme='dark']")
        theme_dark = page.evaluate("document.documentElement.getAttribute('data-theme')")
        # Backup Merge test preserving existing highlight
        backup_res = page.evaluate("""() => {
            localStorage.setItem('medicalism_highlights_v1', JSON.stringify([{
                id: 'hl_existing', chapterId: 'obgyn-ch18', text: 'سولفات منیزیم', color: 'yellow'
            }]));
            localStorage.setItem('med_bookmarks', JSON.stringify(['sec-existing']));
            const snapOut = window.MedicalismSync.exportSnapshot();
            const snap = window.MedlectaSync.importSnapshot({
                version: 2,
                app: 'medicalism-alborz',
                data: {
                    med_theme: 'light',
                    med_font_scale: '1.15',
                    medicalism_highlights_v1: JSON.stringify([{
                        id: 'hl_imported', chapterId: 'obgyn-ch18', text: 'لابه‌تالول', color: 'green'
                    }]),
                    medicalism_quiz_highlights_v1: JSON.stringify([{
                        id: 'qhl_imported', qKey: 'obgyn1_ch01_q01', text: 'نمونه هایلایت آزمون', color: 'yellow'
                    }]),
                    med_bookmarks: JSON.stringify(['sec-imported'])
                }
            }, 'merge');
            const hl = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
            const qhl = JSON.parse(localStorage.getItem('medicalism_quiz_highlights_v1') || '[]');
            const bm = JSON.parse(localStorage.getItem('med_bookmarks') || '[]');
            const snapAfter = window.MedlectaSync.exportSnapshot();
            return { hlCount: hl.length, qhlCount: qhl.length, bmCount: bm.length, applied: snap.appliedKeys, exportApp: snapOut.app, hasQhlKey: ('medicalism_quiz_highlights_v1' in snapAfter.data) };
        }""")
        print(f"  drawer.open={dlg_open}, focusToggle={has_focus_row}, sahelLazy={sahel_before}->{sahel_after}, zoom={scale_before}->{scale_after}, dark={theme_dark}, mergeBackup={backup_res}")
        if not (dlg_open and has_focus_row and (not sahel_before) and sahel_after and ("Sahel" in font_var) and float(scale_after) > float(scale_before) and theme_dark == "dark" and backup_res["hlCount"] == 2 and backup_res["qhlCount"] == 1 and backup_res["bmCount"] == 2 and backup_res["exportApp"] == "medlecta-alborz" and backup_res["hasQhlKey"]):
            failures.append(f"UniversalSettings check failed: dlg={dlg_open}, focus={has_focus_row}, sahel={sahel_before}->{sahel_after}, zoom={scale_before}->{scale_after}, merge={backup_res}")
        ctx.close()

        # ---- Check C: Phase 2 Cleanup & Search Index & Quiz Lazy-Loading (HTTP + file://) ----
        print("\n=== 4. PHASE 2 CLEANUP, GLOBAL SEARCH & QUIZ ENGINE CHECKS ===")
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.goto(f"{base}/index.html", wait_until="domcontentloaded")
        page.wait_for_timeout(350)
        idx_info = page.evaluate("""() => {
            const urgentCount = document.querySelectorAll('.bento-tag-urgent, .spotlight-urgent, .bento-card-urgent').length;
            const pulseCount = document.querySelectorAll('.pill-pulse, .urgent-badge').length;
            const textAll = document.body.innerText;
            return {
                urgentCount, pulseCount,
                hasFeaturedObgyn: !!document.querySelector('a[href="./obgyn.html"]'),
                hasOldSurgerySpotlight: textAll.includes('کلینیک فوری جراحی') || textAll.includes('سوالات پرتکرار امتحان جراحی')
            };
        }""")
        page.fill("#heroSearchInput", "حاملگی پست‌ترم")
        page.wait_for_selector('#heroSearchResults a[href*="obgyn.html"]', timeout=3000)
        ob_hit = page.evaluate("""() => {
            const a = document.querySelector('#heroSearchResults a[href*="obgyn.html"]');
            return a ? a.getAttribute('href') : null;
        }""")
        page.fill("#heroSearchInput", "فتق")
        page.wait_for_selector('#heroSearchResults a[href*="surgery.html"]', timeout=3000)
        surg_hit = page.evaluate("""() => {
            const a = document.querySelector('#heroSearchResults a[href*="surgery.html"]');
            return a ? a.getAttribute('href') : null;
        }""")
        print(f"  index.html: info={idx_info}, search('حاملگی پست‌ترم')={ob_hit}, search('فتق')={surg_hit}")
        if idx_info["urgentCount"] or idx_info["pulseCount"] or idx_info["hasOldSurgerySpotlight"] or not idx_info["hasFeaturedObgyn"] or not ob_hit or not surg_hit:
            failures.append(f"index.html check failed: {idx_info}, ob_hit={ob_hit}, surg_hit={surg_hit}")

        # Check communicable & radiology no Cram button + radiology sidebar progress
        for cpage in ("communicable-and-noncommunicable-diseases.html", "radiology.html"):
            page.goto(f"{base}/{cpage}", wait_until="domcontentloaded")
            page.wait_for_timeout(450)
            c_info = page.evaluate("""() => ({
                hasCramBtn: !!document.getElementById('examCramToggleBtn'),
                hiddenParaCount: document.querySelectorAll('.cram-hidden, .exam-hidden').length,
                hasSidebarProg: !!document.getElementById('sidebarStudyProgressWidget')
            })""")
            print(f"  {cpage}: {c_info}")
            if c_info["hasCramBtn"] or c_info["hiddenParaCount"] > 0 or not c_info["hasSidebarProg"]:
                failures.append(f"{cpage} check failed: {c_info}")

        # Check surgery.html
        page.goto(f"{base}/surgery.html", wait_until="domcontentloaded")
        page.wait_for_timeout(450)
        s_info = page.evaluate("""() => ({
            hasCramBtn: !!document.getElementById('examCramToggleBtn'),
            hasDock: !!document.getElementById('v2QuickDock'),
            hasSidebarProg: !!document.getElementById('sidebarStudyProgressWidget'),
            hasRecallsUrgentBox: !!document.querySelector('.sidebar-recalls-cta, .urgent-exam-banner')
        })""")
        print(f"  surgery.html: {s_info}")
        if not s_info["hasCramBtn"] or not s_info["hasDock"] or s_info["hasRecallsUrgentBox"]:
            failures.append(f"surgery.html check failed: {s_info}")

        # Check quiz.html on BOTH HTTP and file://
        for proto_label, quiz_url in (("http", f"{base}/quiz.html"), ("file", (ROOT / "quiz.html").as_uri())):
            page.goto(quiz_url, wait_until="domcontentloaded")
            page.wait_for_timeout(450)
            banner_dropdowns = page.evaluate("document.querySelectorAll('.student-performance-banner .course-dropdown-wrapper').length")
            perf_before = page.text_content("#perfTotalAnswered")
            # Open Surgery topics and dynamically load surgery-ch10-hernia via chapter card click
            page.evaluate("""() => {
                window.medicalQuiz.openCourseTopics('surgery');
            }""")
            page.wait_for_selector('.chapter-card[data-chapter-id="surgery-ch10-hernia"] .chapter-card-buttons button', timeout=3000)
            page.click('.chapter-card[data-chapter-id="surgery-ch10-hernia"] .chapter-card-buttons button')
            page.wait_for_selector(".quiz-option[data-option-key]", timeout=4000)
            q_loaded = page.evaluate("document.querySelectorAll('.quiz-option[data-option-key]').length > 0")
            # Answer first question + check multi-course computeStudentStats updates perfTotalAnswered
            if q_loaded:
                page.click(".quiz-option[data-option-key]")
                page.wait_for_timeout(200)
            # Return to NCD topics and test NCD quiz lazy-loading
            page.evaluate("window.medicalQuiz.openCourseTopics('ncd')")
            page.wait_for_selector('.chapter-card[data-chapter-id="ncd-diabetes"] .chapter-card-buttons button', timeout=3000)
            page.click('.chapter-card[data-chapter-id="ncd-diabetes"] .chapter-card-buttons button')
            page.wait_for_selector(".quiz-option[data-option-key]", timeout=4000)
            ncd_loaded = page.evaluate("document.querySelectorAll('.quiz-option[data-option-key]').length > 0")
            # Return to hub to inspect perfTotalAnswered
            page.evaluate("window.medicalQuiz.renderHub()")
            page.wait_for_timeout(250)
            perf_after = page.text_content("#perfTotalAnswered")
            print(f"  quiz.html ({proto_label}): bannerDropdowns={banner_dropdowns}, surgLoaded={q_loaded}, ncdLoaded={ncd_loaded}, perf={perf_before}->{perf_after}")
            if banner_dropdowns != 0 or not q_loaded or not ncd_loaded or perf_before == perf_after:
                failures.append(f"quiz.html ({proto_label}) failed: dropdowns={banner_dropdowns}, surg={q_loaded}, ncd={ncd_loaded}, perf={perf_before}->{perf_after}")
        ctx.close()

        # ---- Check D: OB/GYN V2 Pilot (10 blocks, Timeline, Bishop Score, Cram, Highlighter in Accordion) HTTP + file:// ----
        print("\n=== 5. OB/GYN V2 ENGINE & OBGYN-CH18 PILOT CHECK (HTTP + FILE://) ===")
        for proto_label, ob_url in (("http", f"{base}/obgyn.html#obgyn-ch18"), ("file", (ROOT / "obgyn.html").as_uri() + "#obgyn-ch18")):
            ctx = browser.new_context(viewport={"width": 1280, "height": 800})
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.goto(ob_url, wait_until="domcontentloaded")
            page.wait_for_timeout(600)

            block_types = page.evaluate("""() => {
                const types = new Set();
                document.querySelectorAll('[data-v2-block]').forEach(el => types.add(el.getAttribute('data-v2-block')));
                return Array.from(types).sort();
            }""")
            # Gestational timeline click test (click node index 1 and verify active panel swaps)
            tl_info = page.evaluate("""() => {
                const tabs = document.querySelectorAll('.v2-tl-node');
                const panels = document.querySelectorAll('.v2-tl-panel');
                const activeBefore = document.querySelector('.v2-tl-panel.is-active');
                if (tabs.length < 2 || panels.length < 2 || !activeBefore) return null;
                const beforeText = activeBefore.textContent.slice(0, 60);
                tabs[1].click();
                const activeAfter = document.querySelector('.v2-tl-panel.is-active');
                const afterText = activeAfter ? activeAfter.textContent.slice(0, 60) : '';
                return {
                    count: tabs.length,
                    switchedPanel: activeAfter === panels[1],
                    changed: beforeText !== afterText && activeAfter === panels[1],
                    switchedTitle: afterText
                };
            }""")
            # Bishop scoring table test: click 1 cell in each of 5 rows -> compute sum = 2+2+1+2+1 = 8
            score_info = page.evaluate("""() => {
                const card = document.querySelector('.v2-scoring-card');
                if (!card) return null;
                const rows = card.querySelectorAll('tbody tr');
                const picks = [2, 2, 1, 2, 1];
                rows.forEach((tr, i) => {
                    const targetPt = String(picks[i] !== undefined ? picks[i] : 1);
                    const btn = tr.querySelector('.v2-score-cell-btn[data-points="' + targetPt + '"]') || tr.querySelector('.v2-score-cell-btn');
                    if (btn) btn.click();
                });
                const res = card.querySelector('.v2-score-result-bar');
                return res ? res.textContent.trim() : '';
            }""")
            # Cram toggle test
            cram_before = page.evaluate("document.getElementById('chapterContentArea').classList.contains('v2-cram-active')")
            page.click("#examCramToggleBtn")
            cram_after = page.evaluate("document.getElementById('chapterContentArea').classList.contains('v2-cram-active')")
            page.click("#examCramToggleBtn")  # turn back off before highlight test

            # Highlight inside collapsed <details> accordion -> reload -> verify jump auto-expands accordion
            hl_info = page.evaluate("""() => {
                const det = document.querySelector('details.v2-accordion');
                if (!det) return { ok: false, reason: 'no details' };
                det.open = true;
                det.scrollIntoView({ block: 'center' });
                const body = det.querySelector('.v2-accordion-body');
                if (!body) return { ok: false, reason: 'no body' };
                const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, null);
                let txtNode = null;
                while ((txtNode = w.nextNode())) {
                    if (txtNode.nodeValue && txtNode.nodeValue.trim().length >= 10) break;
                }
                if (!txtNode) return { ok: false, reason: 'no text node' };
                const sel = window.getSelection();
                const range = document.createRange();
                const trimText = txtNode.nodeValue.trim();
                const startOff = txtNode.nodeValue.indexOf(trimText);
                const len = Math.min(18, trimText.length);
                range.setStart(txtNode, startOff);
                range.setEnd(txtNode, startOff + len);
                sel.removeAllRanges();
                sel.addRange(range);
                return { ok: true, sample: sel.toString() };
            }""")
            if hl_info and hl_info.get("ok"):
                page.dispatch_event(".v2-accordion-body", "mouseup")
                page.wait_for_timeout(150)
                page.click(".highlight-popover .swatch-btn.color-yellow")
                page.wait_for_timeout(150)

            page.reload(wait_until="domcontentloaded")
            page.wait_for_timeout(600)
            after_reload = page.evaluate("""() => {
                const det = document.querySelector('details.v2-accordion');
                const markInDet = det ? det.querySelector('mark.user-highlight') : null;
                const detOpenBeforeJump = det ? det.open : null;
                document.getElementById('highlightsToggleBtn').click();
                const jumpRow = document.querySelector('#highlightsList [data-jump-hl]');
                if (jumpRow) jumpRow.click();
                return {
                    hasMarkInDet: !!markInDet,
                    detOpenBeforeJump,
                    detOpenAfterJump: det ? det.open : null
                };
            }""")
            page.wait_for_timeout(150)

            print(f"  obgyn.html ({proto_label}): errs={errs}, blocks={len(block_types)} {block_types}")
            print(f"    timeline={tl_info}")
            print(f"    bishopScore='{score_info}' | cram={cram_before}->{cram_after}")
            print(f"    highlightInAccordion={after_reload}")

            expected_blocks = {"accordion", "callout", "gestational_timeline", "osce_card", "prose", "scoring_table", "stat_strip", "table", "pathway", "ward_orders"}
            if errs or set(block_types) != expected_blocks or not tl_info or not tl_info.get("changed") or not ("۸" in (score_info or "") or "8" in (score_info or "")) or not cram_after or not after_reload.get("hasMarkInDet") or not after_reload.get("detOpenAfterJump"):
                failures.append(f"obgyn.html ({proto_label}) failed: errs={errs}, blocks={block_types}, tl={tl_info}, score={score_info}, cram={cram_after}, hl={after_reload}")
            ctx.close()

        browser.close()

    print("\n=== SUMMARY ===")
    if failures:
        print(f"FAILED ({len(failures)}):")
        for f in failures:
            print("  -", f)
        raise SystemExit(1)
    else:
        print("ALL V2 PHASE 1-3 CHECKS PASSED 100%!")


if __name__ == "__main__":
    measure_static_payloads()
    httpd, port = start_server()
    try:
        run_browser_checks(port)
    finally:
        httpd.shutdown()
