# -*- coding: utf-8 -*-
import os
import sys
from playwright.sync_api import sync_playwright

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')


def get_browser(p):
    chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    if not os.path.exists(chrome_path):
        chrome_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    return p.chromium.launch(executable_path=chrome_path, headless=True)


HELPER_JS = r"""
window.__hlTest = {
  buildFlatMap(root) {
    const segs = [];
    const parts = [];
    let pos = 0;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    let tn;
    while ((tn = w.nextNode())) {
      if (tn.parentElement && tn.parentElement.closest('script, style')) continue;
      const v = tn.nodeValue || '';
      if (!v.length) continue;
      segs.push({ node: tn, start: pos, end: pos + v.length });
      parts.push(v);
      pos += v.length;
    }
    return { text: parts.join(''), segs };
  },
  selectFlatSpan(root, startOff, endOff) {
    const map = this.buildFlatMap(root);
    let sN = null, sO = 0, eN = null, eO = 0;
    for (const seg of map.segs) {
      if (!sN && seg.end > startOff) {
        sN = seg.node;
        sO = startOff - seg.start;
      }
      if (sN && seg.end >= endOff) {
        eN = seg.node;
        eO = endOff - seg.start;
        break;
      }
    }
    if (!sN || !eN) throw new Error(`Could not resolve range [${startOff}, ${endOff}]`);
    const r = document.createRange();
    r.setStart(sN, sO);
    r.setEnd(eN, eO);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    return r;
  },
  checkNormalized(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    let prevParent = null;
    let emptyCount = 0;
    let unmergedCount = 0;
    let tn;
    while ((tn = w.nextNode())) {
      if ((tn.nodeValue || '').length === 0) emptyCount++;
      if (tn.previousSibling && tn.previousSibling.nodeType === Node.TEXT_NODE) unmergedCount++;
      prevParent = tn.parentNode;
    }
    return { emptyCount, unmergedCount };
  },
  measureMarkSpan(container, hlId) {
    const map = this.buildFlatMap(container);
    const marks = Array.from(container.querySelectorAll(`mark.user-highlight[data-id="${hlId}"]`));
    if (!marks.length) return null;
    let minStart = Infinity, maxEnd = -1;
    let combined = '';
    for (const m of marks) {
      combined += m.textContent || '';
      const w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT, null, false);
      let tn;
      while ((tn = w.nextNode())) {
        const seg = map.segs.find(s => s.node === tn);
        if (seg) {
          if (seg.start < minStart) minStart = seg.start;
          if (seg.end > maxEnd) maxEnd = seg.end;
        }
      }
    }
    return {
      markCount: marks.length,
      text: combined,
      start: minStart,
      end: maxEnd,
      sliceInContainer: map.text.slice(minStart, maxEnd)
    };
  }
};
"""


def run_v2_obgyn_stress(browser, base_dir):
    print("\n=== TEST 1: V2.7 OBGYN STRESS TEST (4 HL -> DEL #2 -> ADD #5 -> 2x RELOAD, WITH <bdi> & REPEATED WORDS) ===")
    url = f"file:///{os.path.join(base_dir, 'obgyn.html').replace(os.sep, '/')}"
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.add_init_script(HELPER_JS)
    page.goto(url)
    page.wait_for_load_state("networkidle")
    page.evaluate("() => localStorage.clear()")
    page.reload()
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("#chapterContentArea [data-block-id='obgyn-ch01-s01-b01'] p")

    # Inspect target paragraph with <bdi class="ltr-term"> pills and repeated Persian words
    info = page.evaluate("""() => {
      const blk = document.querySelector("[data-block-id='obgyn-ch01-s01-b01']");
      const p = blk.querySelector('p');
      const bdis = Array.from(p.querySelectorAll('bdi.ltr-term')).map(b => b.textContent);
      const map = window.__hlTest.buildFlatMap(blk);
      const txt = map.text;
      // Find two occurrences of 'زنان'
      const z1 = txt.indexOf('زنان');
      const z2 = txt.indexOf('زنان', z1 + 1);
      // Find first and second <bdi> offsets inside blk
      const bdiEls = p.querySelectorAll('bdi.ltr-term');
      const r1 = document.createRange(); r1.selectNodeContents(bdiEls[0]);
      const r2 = document.createRange(); r2.selectNodeContents(bdiEls[1]);
      // Measure spans crossing each <bdi>
      const b1Idx = txt.indexOf(bdis[0]);
      const b2Idx = txt.indexOf(bdis[1]);
      return {
        bdis,
        txt,
        spans: [
          { name: 'hl1_rep1', color: 'yellow', start: z1, end: z1 + 'زنان و زایمان'.length },
          { name: 'hl2_bdi1', color: 'green', start: Math.max(0, b1Idx - 6), end: b1Idx + bdis[0].length + 6 },
          { name: 'hl3_rep2', color: 'pink', start: z2, end: z2 + 'زنان'.length },
          { name: 'hl4_bdi2', color: 'blue', start: Math.max(0, b2Idx - 8), end: b2Idx + bdis[1].length + 5 }
        ]
      };
    }""")

    bdi_count = len(info["bdis"])
    assert bdi_count >= 2, f"Expected >=2 <bdi.ltr-term> pills, got {bdi_count}"
    spans = info["spans"]
    # Ensure spans are pairwise disjoint
    for i in range(len(spans)):
        for j in range(i + 1, len(spans)):
            a, b = spans[i], spans[j]
            assert a["end"] <= b["start"] or b["end"] <= a["start"], f"Spans overlap: {a} vs {b}"

    expected = {}
    for sp in spans:
        sp_expected_text = info["txt"][sp["start"]:sp["end"]]
        # Create highlight via Selection + CourseEngineV2 popover UI
        created = page.evaluate("""({start, end, color}) => {
          const blk = document.querySelector("[data-block-id='obgyn-ch01-s01-b01']");
          const r = window.__hlTest.selectFlatSpan(blk, start, end);
          // Trigger mouseup so real popover flow runs
          document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          return new Promise(resolve => {
            setTimeout(() => {
              const btn = document.querySelector(`#highlightPopover .swatch-btn[data-color="${color}"]`);
              btn.click();
              const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
              resolve(all[all.length - 1]);
            }, 80);
          });
        }""", sp)

        assert created["anchorVersion"] == 2, f"Expected anchorVersion 2, got {created}"
        assert created["blockId"] == "obgyn-ch01-s01-b01"
        assert created["exact"] == sp_expected_text, f"Saved exact mismatch: {created['exact']!r} != {sp_expected_text!r}"
        assert created["startOffset"] == sp["start"], f"Saved startOffset mismatch: {created['startOffset']} != {sp['start']}"
        assert created["endOffset"] == sp["end"], f"Saved endOffset mismatch: {created['endOffset']} != {sp['end']}"
        assert created["prefix"] == info["txt"][max(0, sp["start"] - 32):sp["start"]]
        assert created["suffix"] == info["txt"][sp["end"]:sp["end"] + 32]
        expected[created["id"]] = {
            "exact": sp_expected_text,
            "start": sp["start"],
            "end": sp["end"],
            "color": sp["color"],
        }

    # Verify <bdi class="ltr-term"> pills were NOT split
    cur_bdis = page.evaluate("""() => {
      const p = document.querySelector("[data-block-id='obgyn-ch01-s01-b01'] p");
      return Array.from(p.querySelectorAll('bdi.ltr-term')).map(b => b.textContent);
    }""")
    assert cur_bdis == info["bdis"], f"<bdi.ltr-term> pills altered! {cur_bdis} != {info['bdis']}"

    # Delete Highlight #2 (hl2_bdi1) via clicking mark + delete button
    hl2_id = list(expected.keys())[1]
    page.locator(f"mark.user-highlight[data-id='{hl2_id}']").first.click()
    page.wait_for_selector("#popoverDeleteBtn", state="visible")
    page.click("#popoverDeleteBtn")
    page.wait_for_timeout(120)
    del expected[hl2_id]

    assert page.locator(f"mark.user-highlight[data-id='{hl2_id}']").count() == 0, "HL2 marks must be removed"
    norm_info = page.evaluate("""() => {
      const blk = document.querySelector("[data-block-id='obgyn-ch01-s01-b01']");
      return window.__hlTest.checkNormalized(blk);
    }""")
    assert norm_info["emptyCount"] == 0 and norm_info["unmergedCount"] == 0, f"DOM not normalized after delete: {norm_info}"

    # Add Highlight #5 inside the freed region (across the first <bdi.ltr-term> pill, while HL1, HL3, HL4 exist!)
    hl5_span = {
        "start": spans[1]["start"] + 1,
        "end": spans[1]["end"] - 1,
        "color": "green",
    }
    hl5_expected_text = info["txt"][hl5_span["start"]:hl5_span["end"]]
    hl5 = page.evaluate("""({start, end, color}) => {
      const blk = document.querySelector("[data-block-id='obgyn-ch01-s01-b01']");
      window.__hlTest.selectFlatSpan(blk, start, end);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return new Promise(resolve => {
        setTimeout(() => {
          document.querySelector(`#highlightPopover .swatch-btn[data-color="${color}"]`).click();
          const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
          resolve(all[all.length - 1]);
        }, 80);
      });
    }""", hl5_span)
    assert hl5["startOffset"] == hl5_span["start"] and hl5["endOffset"] == hl5_span["end"], f"HL5 offset drift on save: {hl5}"
    assert hl5["exact"] == hl5_expected_text
    expected[hl5["id"]] = {
        "exact": hl5_expected_text,
        "start": hl5_span["start"],
        "end": hl5_span["end"],
        "color": hl5_span["color"],
    }

    # Reload twice and verify ZERO character drift on every single remaining highlight
    for reload_num in (1, 2):
        page.reload()
        page.wait_for_load_state("networkidle")
        page.wait_for_selector("#chapterContentArea [data-block-id='obgyn-ch01-s01-b01'] mark.user-highlight")
        page.wait_for_timeout(150)

        cur_bdis = page.evaluate("""() => {
          const p = document.querySelector("[data-block-id='obgyn-ch01-s01-b01'] p");
          return Array.from(p.querySelectorAll('bdi.ltr-term')).map(b => b.textContent);
        }""")
        assert cur_bdis == info["bdis"], f"Reload #{reload_num}: <bdi.ltr-term> pills split/altered: {cur_bdis}"

        ls_all = page.evaluate("() => JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]')")
        assert len(ls_all) == 4, f"Reload #{reload_num}: expected 4 highlights in localStorage, got {len(ls_all)}"

        for hl_id, exp in expected.items():
            measured = page.evaluate("""(id) => {
              const blk = document.querySelector("[data-block-id='obgyn-ch01-s01-b01']");
              return window.__hlTest.measureMarkSpan(blk, id);
            }""", hl_id)
            assert measured is not None, f"Reload #{reload_num}: highlight {hl_id} missing from DOM"
            assert measured["text"] == exp["exact"], (
                f"Reload #{reload_num} DRIFT on {hl_id}: got {measured['text']!r}, expected {exp['exact']!r}"
            )
            assert measured["start"] == exp["start"] and measured["end"] == exp["end"], (
                f"Reload #{reload_num} OFFSET DRIFT on {hl_id}: [{measured['start']}, {measured['end']}] != [{exp['start']}, {exp['end']}]"
            )
        print(f"PASS: OBGYN Reload #{reload_num} — all 4 remaining highlights restored with 0 char drift and intact <bdi.ltr-term> pills!")

    page.close()


def run_legacy_stress(browser, base_dir):
    print("\n=== TEST 2: LEGACY COURSE STRESS TEST (js/study-features.js: 4 HL -> DEL #2 -> ADD #5 -> 2x RELOAD + <bdi> SAFETY) ===")
    url = f"file:///{os.path.join(base_dir, 'communicable-and-noncommunicable-diseases.html').replace(os.sep, '/')}"
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.add_init_script(HELPER_JS)
    page.goto(url)
    page.wait_for_load_state("networkidle")
    page.evaluate("() => localStorage.clear()")
    page.reload()
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("#ch27-sec02 p")

    # Part A: Native unmodified legacy paragraph with repeated Persian words
    info = page.evaluate("""() => {
      const sec = document.getElementById('ch27-sec02');
      const p = sec.querySelectorAll('p')[0];
      const map = window.__hlTest.buildFlatMap(sec);
      const pStart = window.__hlTest.buildFlatMap(sec).text.indexOf(p.textContent);
      const pTxt = p.textContent;
      const w1 = pTxt.indexOf('نسبت');
      const w2 = pTxt.indexOf('نسبت', w1 + 1);
      const m1 = pTxt.indexOf('سرخک');
      const endStart = Math.max(w2 + 20, pTxt.length - 45);
      return {
        secText: map.text,
        spans: [
          { color: 'yellow', start: pStart + w1, end: pStart + w1 + 12 },
          { color: 'green', start: pStart + m1, end: pStart + m1 + 17 },
          { color: 'pink', start: pStart + w2, end: pStart + w2 + 12 },
          { color: 'blue', start: pStart + endStart, end: pStart + endStart + 18 }
        ].map(sp => {
          const raw = map.text.slice(sp.start, sp.end);
          const lead = raw.match(/^\s*/)[0].length;
          const trail = raw.match(/\s*$/)[0].length;
          return { color: sp.color, start: sp.start + lead, end: sp.end - trail };
        })
      };
    }""")

    spans = info["spans"]
    for i in range(len(spans)):
        for j in range(i + 1, len(spans)):
            a, b = spans[i], spans[j]
            assert a["end"] <= b["start"] or b["end"] <= a["start"], f"Legacy spans overlap: {a} vs {b}"

    expected = {}
    for sp in spans:
        exp_text = info["secText"][sp["start"]:sp["end"]]
        created = page.evaluate("""({start, end, color}) => {
          const sec = document.getElementById('ch27-sec02');
          window.__hlTest.selectFlatSpan(sec, start, end);
          document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          return new Promise(resolve => {
            setTimeout(() => {
              document.querySelector(`#highlightPopover .swatch-btn[data-color="${color}"]`).click();
              const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
              resolve(all[all.length - 1]);
            }, 80);
          });
        }""", sp)
        assert created["anchorVersion"] == 2
        assert created["sectionId"] == "ch27-sec02"
        assert created["startOffset"] == sp["start"] and created["endOffset"] == sp["end"]
        assert created["exact"] == exp_text
        expected[created["id"]] = {"exact": exp_text, "start": sp["start"], "end": sp["end"]}

    # Delete #2
    hl2_id = list(expected.keys())[1]
    page.locator(f"mark.user-highlight[data-id='{hl2_id}']").first.click()
    page.wait_for_selector("#popoverDeleteBtn", state="visible")
    page.click("#popoverDeleteBtn")
    page.wait_for_timeout(120)
    del expected[hl2_id]

    norm_info = page.evaluate("() => window.__hlTest.checkNormalized(document.getElementById('ch27-sec02'))")
    assert norm_info["emptyCount"] == 0 and norm_info["unmergedCount"] == 0, f"Legacy DOM not normalized: {norm_info}"

    # Add #5 in cleared region (trimmed of outer whitespace)
    hl5_raw_s = spans[1]["start"] + 2
    hl5_raw_e = spans[1]["end"] - 2
    hl5_raw = info["secText"][hl5_raw_s:hl5_raw_e]
    hl5_s = hl5_raw_s + (len(hl5_raw) - len(hl5_raw.lstrip()))
    hl5_e = hl5_raw_e - (len(hl5_raw) - len(hl5_raw.rstrip()))
    hl5_sp = {"color": "green", "start": hl5_s, "end": hl5_e}
    hl5_txt = info["secText"][hl5_sp["start"]:hl5_sp["end"]]
    hl5 = page.evaluate("""({start, end, color}) => {
      const sec = document.getElementById('ch27-sec02');
      window.__hlTest.selectFlatSpan(sec, start, end);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return new Promise(resolve => {
        setTimeout(() => {
          document.querySelector(`#highlightPopover .swatch-btn[data-color="${color}"]`).click();
          const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
          resolve(all[all.length - 1]);
        }, 80);
      });
    }""", hl5_sp)
    assert hl5["startOffset"] == hl5_sp["start"] and hl5["endOffset"] == hl5_sp["end"]
    expected[hl5["id"]] = {"exact": hl5_txt, "start": hl5_sp["start"], "end": hl5_sp["end"]}

    for reload_num in (1, 2):
        page.reload()
        page.wait_for_load_state("networkidle")
        page.wait_for_selector("#ch27-sec02 mark.user-highlight")
        page.wait_for_timeout(150)
        for hl_id, exp in expected.items():
            m = page.evaluate("""(id) => window.__hlTest.measureMarkSpan(document.getElementById('ch27-sec02'), id)""", hl_id)
            assert m is not None and m["text"] == exp["exact"], f"Legacy reload #{reload_num} drift: {m} vs {exp}"
            assert m["start"] == exp["start"] and m["end"] == exp["end"], f"Legacy reload #{reload_num} offset drift: {m} vs {exp}"
        print(f"PASS: Legacy Reload #{reload_num} — all 4 remaining highlights restored with 0 char drift!")

    # Part B: Verify StudyFeatures <bdi class="ltr-term"> safety & reverse-order restore
    page.evaluate("""() => {
      localStorage.clear();
      const sec = document.getElementById('ch27-sec01');
      const p = document.createElement('p');
      p.setAttribute('data-block-id', 'test-bdi-blk');
      p.innerHTML = 'بیماری مسری <bdi class="ltr-term">Measles Virus</bdi> در جمعیت و بیماری مسری <bdi class="ltr-term">Rubella Virus</bdi> در کودکان دیده می‌شود.';
      sec.prepend(p);

      const full = p.textContent;
      const s1 = full.indexOf('بیماری');
      const s2 = full.indexOf('مسری <bdi') === -1 ? full.indexOf('Measles') - 5 : 0;
      const b1 = full.indexOf('Measles Virus');
      const s3 = full.indexOf('بیماری', b1);
      const b2 = full.indexOf('Rubella Virus');

      const spans = [
        [s1, s1 + 6, 'yellow'],
        [b1 - 5, b1 + 'Measles Virus'.length + 3, 'green'],
        [s3, s3 + 6, 'pink'],
        [b2 - 4, b2 + 'Rubella Virus'.length + 3, 'blue']
      ];
      spans.forEach(([a, b, c]) => {
        const r = window.__hlTest.selectFlatSpan(p, a, b);
        window.StudyFeatures.createHighlightFromRange(r, c, { silent: true });
      });
      // Delete #2
      const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1'));
      const m2 = p.querySelector(`mark.user-highlight[data-id="${all[1].id}"]`);
      window.StudyFeatures.deleteHighlightMark(m2, { silent: true });
      // Add #5 across first <bdi>
      const r5 = window.__hlTest.selectFlatSpan(p, b1 - 4, b1 + 'Measles Virus'.length + 2);
      window.StudyFeatures.createHighlightFromRange(r5, 'green', { silent: true });
      // Unwrap DOM only and re-run reapplyChapterHighlights to simulate reload
      p.querySelectorAll('mark.user-highlight').forEach(m => {
        const par = m.parentNode;
        while (m.firstChild) par.insertBefore(m.firstChild, m);
        par.removeChild(m);
      });
      p.normalize();
      window.StudyFeatures.reapplyChapterHighlights('ch-27');
    }""")

    bdi_check = page.evaluate("""() => {
      const p = document.querySelector("[data-block-id='test-bdi-blk']");
      const bdis = Array.from(p.querySelectorAll('bdi.ltr-term')).map(b => b.textContent);
      const saved = JSON.parse(localStorage.getItem('medicalism_highlights_v1'));
      const results = saved.map(h => {
        const m = window.__hlTest.measureMarkSpan(p, h.id);
        return { id: h.id, expected: h.exact, actual: m ? m.text : null, expOff: [h.startOffset, h.endOffset], actOff: m ? [m.start, m.end] : null };
      });
      return { bdis, results };
    }""")
    assert bdi_check["bdis"] == ["Measles Virus", "Rubella Virus"], f"StudyFeatures split <bdi.ltr-term>: {bdi_check['bdis']}"
    for r in bdi_check["results"]:
        assert r["actual"] == r["expected"] and r["actOff"] == r["expOff"], f"StudyFeatures <bdi> drift: {r}"
    print("PASS: StudyFeatures preserved <bdi.ltr-term> pills and restored 4 highlights with 0 char drift!")
    page.close()


def run_legacy_preservation_and_autoheal_test(browser, base_dir):
    print("\n=== TEST 3: PRESERVE EXISTING V1 HIGHLIGHTS + AUTO-HEAL DRIFTED + ZWNJ FALLBACK ===")
    for fname, ch_id, target_sel, zwnj_word in [
        ("obgyn.html", "obgyn-ch01", "[data-block-id='obgyn-ch01-s01-b01'] p:nth-of-type(2)", "می‌شود"),
        ("communicable-and-noncommunicable-diseases.html", "ch-27", "#ch27-sec02 p", "بیماری‌زایی"),
    ]:
        url = f"file:///{os.path.join(base_dir, fname).replace(os.sep, '/')}"
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.add_init_script(HELPER_JS)
        page.goto(url)
        page.wait_for_load_state("networkidle")
        page.wait_for_selector(target_sel)

        # Build 3 synthetic legacy/drifted/ZWNJ-tweaked entries from real chapter text
        seeded = page.evaluate("""({chId, sel, zwnjWord}) => {
          const p = document.querySelector(sel);
          const blk = p.closest('[data-block-id]') || p.closest('.study-section') || p;
          const sec = p.closest('.study-section');
          const txt = blk.textContent;
          const pTxt = p.textContent;
          const pOff = txt.indexOf(pTxt);

          // 1. Legacy v1 highlight (no startOffset, no endOffset, no exact, no blockId, no anchorVersion)
          const idx1 = pOff + 10;
          const len1 = 18;
          const h1Text = txt.slice(idx1, idx1 + len1).trim();
          const h1Start = txt.indexOf(h1Text, idx1);

          // 2. Deliberately drifted highlight (+12 char corrupted startOffset/endOffset, valid prefix/suffix)
          const idx2 = pOff + Math.min(pTxt.length - 30, 50);
          const h2Text = txt.slice(idx2, idx2 + 15).trim();
          const h2Start = txt.indexOf(h2Text, idx2);

          // 3. ZWNJ-tweaked highlight (ZWNJ replaced with space)
          const zIdx = txt.indexOf(zwnjWord);
          const zTweaked = zwnjWord.replace(/\\u200c/g, ' ');

          const entries = [
            {
              id: 'hl_legacy_v1',
              chapterId: chId,
              sectionId: sec ? sec.id : '',
              color: 'yellow',
              text: h1Text,
              prefix: txt.slice(Math.max(0, h1Start - 32), h1Start),
              suffix: txt.slice(h1Start + h1Text.length, h1Start + h1Text.length + 32),
              createdAt: 1700000000001
            },
            {
              id: 'hl_drifted_v2',
              chapterId: chId,
              sectionId: sec ? sec.id : '',
              color: 'pink',
              text: h2Text,
              exact: h2Text,
              prefix: txt.slice(Math.max(0, h2Start - 32), h2Start),
              suffix: txt.slice(h2Start + h2Text.length, h2Start + h2Text.length + 32),
              startOffset: h2Start + 12,
              endOffset: h2Start + h2Text.length + 12,
              anchorVersion: 2,
              createdAt: 1700000000002
            },
            {
              id: 'hl_zwnj_fallback',
              chapterId: chId,
              sectionId: sec ? sec.id : '',
              color: 'blue',
              text: zTweaked,
              prefix: txt.slice(Math.max(0, zIdx - 32), zIdx),
              suffix: txt.slice(zIdx + zwnjWord.length, zIdx + zwnjWord.length + 32),
              createdAt: 1700000000003
            }
          ];
          localStorage.setItem('medicalism_highlights_v1', JSON.stringify(entries));
          return {
            h1: { text: h1Text, start: h1Start, end: h1Start + h1Text.length },
            h2: { text: h2Text, start: h2Start, end: h2Start + h2Text.length },
            h3: { text: zwnjWord, start: zIdx, end: zIdx + zwnjWord.length }
          };
        }""", {"chId": ch_id, "sel": target_sel, "zwnjWord": zwnj_word})

        page.reload()
        page.wait_for_load_state("networkidle")
        page.wait_for_selector("mark.user-highlight")
        page.wait_for_timeout(200)

        verified = page.evaluate("""(sel) => {
          const p = document.querySelector(sel);
          const container = p.closest('[data-block-id]') || p.closest('.study-section') || p;
          const ls = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
          const out = {};
          for (const h of ls) {
            const m = window.__hlTest.measureMarkSpan(container, h.id);
            out[h.id] = { ls: h, dom: m };
          }
          return { count: ls.length, out };
        }""", target_sel)

        assert verified["count"] == 3, f"{fname}: Expected all 3 highlights preserved, got {verified['count']}"
        for key, exp in [("hl_legacy_v1", seeded["h1"]), ("hl_drifted_v2", seeded["h2"]), ("hl_zwnj_fallback", seeded["h3"])]:
            item = verified["out"][key]
            assert item["dom"] is not None, f"{fname}: {key} not restored in DOM"
            assert item["dom"]["text"] == exp["text"], f"{fname}: {key} DOM mismatch: {item['dom']['text']!r} != {exp['text']!r}"
            assert item["dom"]["start"] == exp["start"] and item["dom"]["end"] == exp["end"], (
                f"{fname}: {key} offset mismatch: {item['dom']} vs {exp}"
            )
            assert item["ls"]["anchorVersion"] == 2, f"{fname}: {key} was not auto-healed to anchorVersion 2"
            assert item["ls"]["startOffset"] == exp["start"] and item["ls"]["endOffset"] == exp["end"], (
                f"{fname}: {key} localStorage offsets not auto-healed: {item['ls']}"
            )
        print(f"PASS: {fname} — legacy v1, drifted (+12 chars), and ZWNJ-tweaked highlights all preserved, restored accurately, and auto-healed!")
        page.close()


def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    with sync_playwright() as p:
        browser = get_browser(p)
        try:
            run_v2_obgyn_stress(browser, base_dir)
            run_legacy_stress(browser, base_dir)
            run_legacy_preservation_and_autoheal_test(browser, base_dir)
        finally:
            browser.close()
    print("\nALL W3C TEXTQUOTESELECTOR + REVERSE-ORDER HIGHLIGHT STRESS TESTS PASSED WITH ZERO DRIFT!")


if __name__ == "__main__":
    main()
