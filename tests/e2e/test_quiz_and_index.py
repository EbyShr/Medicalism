# -*- coding: utf-8 -*-
import os
import sys
import json
from playwright.sync_api import sync_playwright

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

def test_quiz_and_index():
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    index_path = os.path.join(base_dir, "index.html")
    index_url = f"file:///{index_path.replace(os.sep, '/')}"
    quiz_path = os.path.join(base_dir, "quiz.html")
    quiz_url = f"file:///{quiz_path.replace(os.sep, '/')}"

    breakpoints = [320, 360, 390, 430, 768, 1024, 1440, 1920, 2560]
    errors = []

    with sync_playwright() as p:
        chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
        if not os.path.exists(chrome_path):
            chrome_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
        browser = p.chromium.launch(executable_path=chrome_path, headless=True)

        print("\n=======================================================")
        print("=== TEST PART A: INDEX.HTML HERO, STATS & BENTO GRID ===")
        print("=======================================================")

        # 1. Zero horizontal overflow across all breakpoints including 1920px & 2560px
        for bp in breakpoints:
            page = browser.new_page(viewport={"width": bp, "height": 900})
            page.goto(index_url, wait_until="domcontentloaded")
            page.wait_for_timeout(250)

            overflow = page.evaluate("""() => {
                const docEl = document.documentElement;
                const body = document.body;
                const scrollW = Math.max(docEl.scrollWidth, body.scrollWidth);
                const clientW = docEl.clientWidth;
                return {
                    scrollW,
                    clientW,
                    hasOverflow: scrollW > clientW
                };
            }""")
            if overflow["hasOverflow"]:
                msg = f"[index.html] Overflow at {bp}px! scrollW={overflow['scrollW']}, clientW={overflow['clientW']}"
                print(msg)
                errors.append(msg)
            else:
                print(f"[index.html] PASS: {bp}px zero horizontal overflow (scrollW={overflow['scrollW']}, clientW={overflow['clientW']})")
            page.close()

        # 2. Check 1920px ultra-wide layout & background
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.goto(index_url, wait_until="domcontentloaded")
        page.wait_for_timeout(250)

        hero_box = page.locator(".portal-hero").bounding_box()
        doc_width = page.evaluate("() => document.documentElement.clientWidth")
        assert hero_box["width"] >= doc_width - 1, f"Hero width {hero_box['width']} must span full client width {doc_width}"
        print(f"[index.html] PASS: Hero spans full ultra-wide width: {hero_box['width']}px >= {doc_width}px")

        # 3. Check Quick Stats Strip
        stats_strip = page.locator(".portal-stats-strip")
        assert stats_strip.is_visible(), "Stats strip must be visible"
        stat_items = stats_strip.locator(".stat-pill-item").all()
        assert len(stat_items) == 4, f"Expected 4 stat pills in stats strip, got {len(stat_items)}"
        stats_text = stats_strip.inner_text()
        assert "۱۲۵" in stats_text and "فصل" in stats_text, f"Unexpected chapters stat: {stats_text}"
        assert "۴۹۵" in stats_text and "رادیولوژی" in stats_text, f"Unexpected radiology stat: {stats_text}"
        assert "۲,۶۰۰+" in stats_text and "سوال" in stats_text, f"Unexpected quiz stat: {stats_text}"
        assert "۱۰۰٪" in stats_text or "آفلاین" in stats_text
        print("[index.html] PASS: Quick Stats Strip verified with strictly 4 live metric pills!")

        # 4. Check 7-Card Bento Grid ("ماژول‌ها و دوره‌های آموزشی سامانه البرز")
        bento_grid = page.locator(".portal-bento-grid")
        assert bento_grid.is_visible(), "Bento grid must be visible"
        bento_cards = bento_grid.locator(".bento-card").all()
        assert len(bento_cards) == 7, f"Expected 7 cards in Bento Grid, got {len(bento_cards)}"

        expected_modules = [
            ("obgyn", "زنان و زایمان", "obgyn.html"),
            ("demography", "اصول جمعیت‌شناسی", "demography.html"),
            ("surgery", "جراحی جنرال", "surgery.html"),
            ("diseases", "بیماری‌های واگیر و غیرواگیر", "communicable-and-noncommunicable-diseases.html"),
            ("radiology", "رادیولوژی", "radiology.html"),
            ("quiz", "بانک جامع آزمون", "quiz.html"),
            ("pmp-exam", "PMP", "pmp-exam.html"),
        ]
        for idx, (mod_key, title_part, href_part) in enumerate(expected_modules):
            card = bento_cards[idx]
            assert card.get_attribute("data-module") == mod_key
            txt = card.inner_text()
            assert title_part in txt, f"Card {mod_key} missing '{title_part}': {txt}"
            href = card.locator("a.bento-cta-btn").first.get_attribute("href")
            assert href_part in href, f"Card {mod_key} bad href: {href}"

        print("[index.html] PASS: 7-Card Bento Grid verified with all modules, titles, and links!")
        page.close()

        print("\n=======================================================")
        print("=== TEST PART B: QUIZ.HTML HUB & PERFORMANCE BANNER ===")
        print("=======================================================")

        # 1. Zero horizontal overflow across all breakpoints for quiz.html
        for bp in breakpoints:
            page = browser.new_page(viewport={"width": bp, "height": 900})
            page.goto(quiz_url, wait_until="domcontentloaded")
            page.wait_for_timeout(250)

            overflow = page.evaluate("""() => {
                const docEl = document.documentElement;
                const body = document.body;
                const scrollW = Math.max(docEl.scrollWidth, body.scrollWidth);
                const clientW = docEl.clientWidth;
                return {
                    scrollW,
                    clientW,
                    hasOverflow: scrollW > clientW
                };
            }""")
            if overflow["hasOverflow"]:
                msg = f"[quiz.html] Overflow at {bp}px! scrollW={overflow['scrollW']}, clientW={overflow['clientW']}"
                print(msg)
                errors.append(msg)
            else:
                print(f"[quiz.html] PASS: {bp}px zero horizontal overflow (scrollW={overflow['scrollW']}, clientW={overflow['clientW']})")
            page.close()

        # 2. Performance Overview Banner & 8 Hub Cards (Desktop 1440px)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        # Clear storage first
        page.goto(quiz_url, wait_until="domcontentloaded")
        page.wait_for_timeout(250)
        page.evaluate("() => localStorage.clear()")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(300)

        # Verify Student Performance Overview Banner
        banner = page.locator("#studentPerformanceBanner")
        assert banner.is_visible(), "Student Performance Banner must be visible"
        assert page.locator("#perfTotalAnswered").inner_text() == "۰"
        assert page.locator("#perfAccuracy").inner_text() == "۰٪"
        assert page.locator("#perfFlaggedCount").inner_text() == "۰"
        assert page.locator("#perfIncorrectCount").inner_text() == "۰"
        print("[quiz.html] PASS: Student Performance Overview Banner visible with initial zero state!")

        # Verify Course Hub Grid has all 8 cards (NCD, Surgery, OB/GYN, Demography, TradMed, Smart Review, Radiology, PMP)
        quiz_cards = page.locator("#quizzesGrid .quiz-card").all()
        assert len(quiz_cards) == 8, f"Expected 8 cards in quizzesGrid, got {len(quiz_cards)}"
        print(f"[quiz.html] PASS: Course hub grid has all 8 cards!")

        ncd_card = page.locator('#quizzesGrid .quiz-card[data-quiz-id="ncd"]')
        assert "بیماری‌های غیرواگیر" in ncd_card.inner_text()

        surg_card = page.locator('#quizzesGrid .quiz-card.quiz-card-surgery')
        assert "جراحی جنرال" in surg_card.inner_text() and "لارنس" in surg_card.inner_text()

        ob_card = page.locator('#quizzesGrid .quiz-card.quiz-card-obgyn')
        assert ob_card.is_visible()

        demo_card = page.locator('#quizzesGrid .quiz-card.quiz-card-demography')
        assert demo_card.is_visible()

        trad_card = page.locator('#quizzesGrid .quiz-card.quiz-card-traditional-medicine')
        assert trad_card.is_visible()

        review_card = page.locator('#quizzesGrid .quiz-card.quiz-card-review')
        assert "بانک هوشمند مرور شخصی" in review_card.inner_text()

        rad_card = page.locator('#quizzesGrid .quiz-card.quiz-card-radiology')
        assert "رادیولوژی بالینی" in rad_card.inner_text()
        rad_link = rad_card.locator("a.btn-open-course").get_attribute("href")
        assert "radiology.html#rad-exam" in rad_link

        # Test Smart Review empty state modal when clicking with 0 stats
        review_btn = review_card.locator("button.btn-open-course")
        review_btn.click()
        page.wait_for_timeout(200)
        empty_modal = page.locator("#reviewEmptyModal")
        assert empty_modal.is_visible(), "Empty state modal should open when clicking review with 0 questions"
        print("[quiz.html] PASS: Empty state modal opened gracefully when no flagged/incorrect questions exist!")
        page.click(".btn-review-empty-close")
        page.wait_for_timeout(200)
        assert not empty_modal.is_visible(), "Empty state modal should close"

        # Now simulate answering 2 questions: 1 correct, 1 incorrect, and flagging 1 question in localStorage
        page.evaluate("""async () => {
            // Ensure lazy-loaded bank is in memory so computeStudentStats scores Q1 & Q2 accurately
            await window.QuizRegistry.loadQuestions('ncd-ihd-irapen');
            // Chapter: ncd-ihd-irapen -> Q1: correct 'A', Q2: correct 'C'
            localStorage.setItem('med_quiz_answers_ncd-ihd-irapen', JSON.stringify({ '1': 'A', '2': 'B' }));
            localStorage.setItem('med_quiz_flags_ncd-ihd-irapen', JSON.stringify([1]));
            window.medicalQuiz.renderHub();
        }""")
        page.wait_for_timeout(300)

        total_ans = page.locator("#perfTotalAnswered").inner_text()
        acc = page.locator("#perfAccuracy").inner_text()
        flagged = page.locator("#perfFlaggedCount").inner_text()
        inc = page.locator("#perfIncorrectCount").inner_text()

        print(f"[quiz.html] Simulated stats: Answered={total_ans}, Accuracy={acc}, Flagged={flagged}, Incorrect={inc}")
        assert total_ans == "۲", f"Expected 2 answered questions, got {total_ans}"
        assert flagged == "۱", f"Expected 1 flagged question, got {flagged}"
        assert inc == "۱", f"Expected 1 incorrect question, got {inc}"
        assert acc == "۵۰٪", f"Expected 50% accuracy, got {acc}"
        print("[quiz.html] PASS: Real-time localStorage calculations reflect 100% accurate metrics in overview banner!")

        # Now test clicking Smart Review card when review questions exist
        review_btn.click()
        page.wait_for_timeout(300)
        assert page.locator("#quizActiveView").is_visible(), "Smart review should launch active quiz view"
        active_title = page.locator("#activeQuizTitle").inner_text()
        assert "مرور" in active_title, f"Expected review in title, got {active_title}"
        print(f"[quiz.html] PASS: Smart Review launched successfully into quiz session ({active_title})!")

        # Return to hub
        page.click("#btnBackToHub")
        page.wait_for_timeout(200)
        assert page.locator("#quizHubView").is_visible(), "Should return to hub"
        print("[quiz.html] PASS: Return to hub from smart review verified smoothly!")

        page.close()
        browser.close()

    if errors:
        print("\nERRORS ENCOUNTERED:")
        for err in errors:
            print(f" - {err}")
        sys.exit(1)
    else:
        print("\n========================================================================================")
        print("ALL NEW UI/UX FEATURES IN INDEX.HTML AND QUIZ.HTML PASSED WITH 100% SUCCESS!")
        print("========================================================================================")

if __name__ == "__main__":
    test_quiz_and_index()
