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


def run_demography_timeline_test(browser, base_dir):
    print("\n=== TEST 1: DEMOGRAPHY CLINICAL_TIMELINE (M1 + M3 HIGHLIGHT, TAB SWITCH, RELOAD, DRAWER JUMP) ===")
    url = f"file:///{os.path.join(base_dir, 'demography.html').replace(os.sep, '/')}"
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(url)
    page.wait_for_load_state("networkidle")
    page.evaluate("() => localStorage.clear()")
    page.reload()
    page.wait_for_load_state("networkidle")
    page.wait_for_selector(".v2-timeline-card .timeline-panel")

    uid = page.evaluate("() => document.querySelector('.v2-timeline-card').getAttribute('data-timeline-uid')")
    assert uid, "Expected a clinical_timeline card on initial chapter"
    card_sel = f".v2-timeline-card[data-timeline-uid='{uid}']"

    # 1. Verify all 5 milestone panels rendered once, only m0 visible
    panels_info = page.evaluate("""(cardSel) => {
      const card = document.querySelector(cardSel);
      const panels = Array.from(card.querySelectorAll('.timeline-panel'));
      return panels.map(p => ({
        blockId: p.getAttribute('data-block-id'),
        idx: p.getAttribute('data-milestone-index'),
        active: p.classList.contains('is-active'),
        display: getComputedStyle(p).display
      }));
    }""", card_sel)
    assert len(panels_info) == 5, f"Expected 5 timeline panels in DOM, got {len(panels_info)}"
    for idx, p in enumerate(panels_info):
        assert p["blockId"] == f"{uid}-m{idx}", f"Unexpected blockId: {p}"
        assert p["idx"] == str(idx)
        if idx == 0:
            assert p["active"] and p["display"] != "none", f"m0 should be visible: {p}"
        else:
            assert (not p["active"]) and p["display"] == "none", f"m{idx} should be hidden: {p}"
    print("PASS: All 5 timeline panels rendered once with stable data-block-id and CSS visibility toggle!")

    # 2. Highlight text in Milestone 1 (m0)
    hl1 = page.evaluate("""(uid) => {
      const p0 = document.querySelector(`[data-block-id="${uid}-m0"] .v2-tl-summary`);
      const tn = p0.firstChild;
      const r = document.createRange();
      r.setStart(tn, 0);
      r.setEnd(tn, Math.min(24, tn.nodeValue.length));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return new Promise(resolve => {
        setTimeout(() => {
          document.querySelector('#highlightPopover .swatch-btn[data-color="yellow"]').click();
          const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
          resolve(all[all.length - 1]);
        }, 80);
      });
    }""", uid)
    assert hl1["blockId"] == f"{uid}-m0", f"HL1 should anchor to m0: {hl1}"
    assert page.locator(f"[data-block-id='{uid}-m0'] mark.user-highlight[data-id='{hl1['id']}']").is_visible()

    # 3. Switch to Milestone 2 (m1), then Milestone 3 (m2), and highlight text in Milestone 3 (m2)
    page.click(f"{card_sel} [data-tl-node][data-milestone-index='1']")
    page.click(f"{card_sel} [data-tl-node][data-milestone-index='2']")
    assert page.locator(f"[data-block-id='{uid}-m2']").is_visible()

    hl3 = page.evaluate("""(uid) => {
      const p2 = document.querySelector(`[data-block-id="${uid}-m2"] .v2-tl-summary`);
      const tn = p2.firstChild;
      const r = document.createRange();
      r.setStart(tn, 0);
      r.setEnd(tn, Math.min(26, tn.nodeValue.length));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return new Promise(resolve => {
        setTimeout(() => {
          document.querySelector('#highlightPopover .swatch-btn[data-color="green"]').click();
          const all = JSON.parse(localStorage.getItem('medicalism_highlights_v1') || '[]');
          resolve(all[all.length - 1]);
        }, 80);
      });
    }""", uid)
    assert hl3["blockId"] == f"{uid}-m2", f"HL3 should anchor to m2: {hl3}"
    assert page.locator(f"[data-block-id='{uid}-m2'] mark.user-highlight[data-id='{hl3['id']}']").is_visible()

    # 4. Switch back to Milestone 1 (m0) -> HL1 MUST STILL be present & visible!
    page.click(f"{card_sel} [data-tl-node][data-milestone-index='0']")
    m1_mark = page.locator(f"[data-block-id='{uid}-m0'] mark.user-highlight[data-id='{hl1['id']}']")
    assert m1_mark.count() >= 1 and m1_mark.first.is_visible(), "HL1 mark disappeared after switching tabs!"
    assert m1_mark.all_inner_texts() and "".join(m1_mark.all_inner_texts()) == hl1["exact"]

    # Switch back to Milestone 3 (m2) -> HL3 MUST STILL be present & visible!
    page.click(f"{card_sel} [data-tl-node][data-milestone-index='2']")
    m3_mark = page.locator(f"[data-block-id='{uid}-m2'] mark.user-highlight[data-id='{hl3['id']}']")
    assert m3_mark.count() >= 1 and m3_mark.first.is_visible(), "HL3 mark disappeared after switching tabs!"
    print("PASS: Switching tabs back and forth keeps both Milestone 1 and Milestone 3 <mark> highlights intact!")

    # 5. Reload page -> m0 is active; BOTH HL1 (visible) and HL3 (in hidden m2) must be restored!
    page.reload()
    page.wait_for_load_state("networkidle")
    page.wait_for_selector(f"[data-block-id='{uid}-m0'] mark.user-highlight[data-id='{hl1['id']}']")
    assert page.locator(f"[data-block-id='{uid}-m0'] mark.user-highlight[data-id='{hl1['id']}']").first.is_visible()
    assert page.locator(f"[data-block-id='{uid}-m2'] mark.user-highlight[data-id='{hl3['id']}']").count() >= 1, (
        "Milestone 3 highlight must restore into hidden m2 panel on reload!"
    )
    assert not page.locator(f"[data-block-id='{uid}-m2']").is_visible(), "m2 should start hidden on reload"
    print("PASS: Reload restored both Milestone 1 (visible) and Milestone 3 (hidden panel) highlights!")

    # 6. Open "هایلایت‌های من" drawer and click Milestone 3 highlight -> auto-switches tab to m2!
    page.evaluate("() => document.getElementById('highlightsToggleBtn').click()")
    page.wait_for_selector("#highlightsModalBackdrop.is-active")
    page.click(f"#highlightsList [data-jump-hl='{hl3['id']}']")
    page.wait_for_timeout(200)

    assert page.locator(f"[data-block-id='{uid}-m2']").is_visible(), "Jumping to HL3 must auto-activate Milestone 3 panel!"
    assert not page.locator(f"[data-block-id='{uid}-m0']").is_visible(), "m0 should deactivate when jumping to HL3"
    assert page.locator(f"{card_sel} [data-tl-node][data-milestone-index='2']").evaluate("el => el.classList.contains('is-active')")
    assert page.locator(f"[data-block-id='{uid}-m2'] mark.user-highlight[data-id='{hl3['id']}']").first.is_visible()

    # 7. Jump back to Milestone 1 highlight from drawer -> auto-switches tab back to m0!
    page.evaluate("() => document.getElementById('highlightsToggleBtn').click()")
    page.wait_for_selector("#highlightsModalBackdrop.is-active")
    page.click(f"#highlightsList [data-jump-hl='{hl1['id']}']")
    page.wait_for_timeout(200)

    assert page.locator(f"[data-block-id='{uid}-m0']").is_visible(), "Jumping to HL1 must auto-activate Milestone 1 panel!"
    assert page.locator(f"[data-block-id='{uid}-m0'] mark.user-highlight[data-id='{hl1['id']}']").first.is_visible()
    print("PASS: Clicking highlights in 'هایلایت‌های من' drawer auto-switches timeline tabs and reveals marks!")

    page.close()


def run_study_features_jump_test(browser, base_dir):
    print("\n=== TEST 2: STUDY-FEATURES jumpToHighlight AUTO-SWITCHES <details> + INACTIVE .timeline-panel ===")
    url = f"file:///{os.path.join(base_dir, 'communicable-and-noncommunicable-diseases.html').replace(os.sep, '/')}"
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(url)
    page.wait_for_load_state("networkidle")

    ok = page.evaluate("""() => {
      const sec = document.getElementById('ch27-sec01');
      const det = document.createElement('details');
      det.innerHTML = `
        <summary>خلاصه</summary>
        <div class="v2-timeline-card">
          <div class="v2-timeline-track">
            <button type="button" class="v2-tl-node is-active" data-tl-node="n0" data-milestone-index="0">۱</button>
            <button type="button" class="v2-tl-node" data-tl-node="n1" data-milestone-index="1">۲</button>
          </div>
          <div class="v2-tl-panel timeline-panel is-active" data-milestone-index="0" data-tl-panel="n0"><p>متن مرحله اول</p></div>
          <div class="v2-tl-panel timeline-panel" style="display:none" data-milestone-index="1" data-tl-panel="n1"><p>متن <mark class="user-highlight" data-id="hl_sf_tl">مرحله دوم</mark></p></div>
        </div>
      `;
      det.querySelectorAll('[data-tl-node]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = btn.getAttribute('data-milestone-index');
          det.querySelectorAll('[data-tl-node]').forEach(b => b.classList.toggle('is-active', b === btn));
          det.querySelectorAll('.timeline-panel').forEach(p => {
            const act = p.getAttribute('data-milestone-index') === idx;
            p.classList.toggle('is-active', act);
            p.style.display = act ? 'block' : 'none';
          });
        });
      });
      sec.appendChild(det);
      window.StudyFeatures.jumpToHighlight('hl_sf_tl', 'ch-27', 'ch27-sec01');
      return {
        detailsOpen: det.open,
        panel1Active: det.querySelector('.timeline-panel[data-milestone-index="1"]').classList.contains('is-active'),
        panel0Active: det.querySelector('.timeline-panel[data-milestone-index="0"]').classList.contains('is-active'),
        btn1Active: det.querySelector('[data-tl-node][data-milestone-index="1"]').classList.contains('is-active')
      };
    }""")
    assert ok["detailsOpen"] and ok["panel1Active"] and (not ok["panel0Active"]) and ok["btn1Active"], f"StudyFeatures jump failed: {ok}"
    print("PASS: StudyFeatures.jumpToHighlight opened <details> and auto-switched inactive .timeline-panel tab!")
    page.close()


def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    with sync_playwright() as p:
        browser = get_browser(p)
        try:
            run_demography_timeline_test(browser, base_dir)
            run_study_features_jump_test(browser, base_dir)
        finally:
            browser.close()
    print("\nALL TIMELINE HIGHLIGHT PRESERVATION & JUMP TESTS PASSED!")


if __name__ == "__main__":
    main()
