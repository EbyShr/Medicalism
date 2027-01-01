# Medlecta (مدلکتا) Alborz — Full-Stack Site Audit & Zero-Downtime Upgrade Blueprint

> **Audit Date:** 2027-01-01  
> **Rebrand Note:** Public UI & branding were upgraded from **Medicalism (مدیکالیسم)** to **Medlecta (مدلکتا)** in Wave 1 while preserving all `medicalism_*` `localStorage` keys and runtime chunk globals for live GitHub Pages users.
> **Reference Gold Standard:** `obgyn.html` + `js/course-engine-v2.js` + `css/course-v2.css` + `css/design-system-v2.css` (V2.7 Engine)  
> **Primary Constraint:** Live users study on GitHub Pages (`EbyShr/Medicalism`) and offline `file://` every day — **zero broken URLs, zero `localStorage` data loss, and zero broken highlight/ink anchors**.

---

## 1. Executive Summary

Comparing all 8 live pages (`index.html`, `obgyn.html`, `demography.html`, `surgery.html`, `communicable-and-noncommunicable-diseases.html`, `radiology.html`, `quiz.html`, `pmp-exam.html`) confirms what was observed: **`obgyn.html` and `demography.html` run on the modern V2.7 engine, while the other courses and tools run on three older frontend/data architectures with noticeable divergence in performance, visual polish, navigation links, and study-tool parity.**

### Engine & Architecture Parity Matrix

| Page | Engine Generation | CSS Bundle | Eager JS Bundle | Total Startup Payload | Chunked On-Demand? | Interactive V2.7 Blocks |
|---|---|---|---|---:|---|---|
| **`obgyn.html`** | **V2.7 Native** (`course-engine-v2.js`) | 2 files (**64.6 KB**) | 3 files (**244.4 KB**, incl. 107.7 KB `index.js`) | **321.7 KB** | Yes (50 chunks, 31–74 KB) | All 10 primitives + Learning Objectives + Cram |
| **`demography.html`** | **V2.7 Native** (`course-engine-v2.js`) | 2 files (**64.6 KB**) | 3 files (**186.3 KB**, incl. 49.5 KB `index.js`) | **263.5 KB** | Yes (17 chunks, 25–77 KB) | All 10 primitives + Learning Objectives + Cram |
| **`surgery.html`** | **V1.5 Chunked** (`surgery-loader.js` + `surgery-renderer.js` + `app.js`) | 9 files (**311.7 KB**) | 10 files (**208.6 KB**) | **538.1 KB** | Yes (23 chunks, 38–140.5 KB) | Custom HTML renderers + Cram + OSCE filter |
| **`communicable-and-noncommunicable-diseases.html`** | **V1 Monolith** (`components.js` + `app.js`) | 8 files (**242.3 KB**) | 9 files (**1,433.2 KB**) | **1,690.4 KB** | **No** (650.5 KB `chapters-registry.js` + 615.8 KB `components.js` eager!) | Legacy HTML blocks; no Cram |
| **`radiology.html`** | **V1 Monolith** (`radiology.js` + `exam.js` + `components.js`) | 9 files (**190.0 KB**) | 11 files (**1,090.3 KB**) | **1,295.7 KB** | **No** (152.4 KB registry + 615.8 KB `components.js` eager; `images.json` via `fetch()`) | Gallery viewer + 20-Q image exam |
| **`quiz.html`** | **Modular Quiz** (`quiz-engine.js` + `quiz-highlighter.js`) | 2 files (**119.4 KB**) | 4 files (**304.7 KB**) | **452.6 KB** | Yes (`*_data.js`, 66–600 KB) | 5 courses, 3-card rationales, highlighter, shuffle |
| **`pmp-exam.html`** | **Chunked PMP** (`pmp-loader.js` + `pmp-engine.js`) | 7 files (**135.6 KB**) | 4 files (**191.1 KB**) | **331.7 KB** | Yes (8 chunks, 27–92 KB) | 46 multi-stage clinical cases + grading |
| **`index.html`** | **Portal Hub** (`universal-shell.js` + inline JS) | 2 files (**73.3 KB**) | 1 file (**46.2 KB**) | **156.5 KB** | Lazy search index (70.3 KB) | Bento grid + global search |

---

## 2. Detailed Findings Across Frontend, Backend/Data & UX

### A. Performance & Payload Bottlenecks
1. **1.65 MB / 1.27 MB Eager Startup on V1 Courses:**
   - `communicable-and-noncommunicable-diseases.html` loads **1,690.4 KB** eagerly (`chapters-registry.js` 650.5 KB + `components.js` 615.8 KB + 8 CSS files 242.3 KB), over **5× heavier** than `obgyn.html` (321.7 KB).
   - `radiology.html` loads **1,295.7 KB** eagerly (`components.js` 615.8 KB + `radiology-registry.js` 152.4 KB + `radiology.js` 91.1 KB + `exam.js` 62.4 KB + 9 CSS files 190 KB), even though `components.js` only renders 4 radiology chapters.
2. **Surgery Chunks Exceeding the `< 100 KB` Budget:**
   - 6 chunks in `data/surgery/` exceed 100 KB: `chapter-21.js` (**140.53 KB**), `chapter-22.js` (**122.54 KB**), `chapter-20.js` (**117.21 KB**), `chapter-2.js` (**108.06 KB**), `chapter-14.js` (**105.37 KB**), `chapter-19.js` (**101.48 KB**).
3. **`obgyn/index.js` Growing Above 100 KB:**
   - `data/obgyn/index.js` is **107.66 KB** across 50 chapters (still passes the dynamic `max(20, 50*3) = 150 KB` check, though trimming verbose section `summary` strings or non-rendered fields would cut it by ~30–40%).
4. **`quiz.html` Exceeded Legacy `360 KB` Startup Budget (Now `452.59 KB`):**
   - `js/quiz-engine.js` (151.9 KB) + `css/quiz.css` (90.0 KB) + `js/data/quiz-registry.js` (87.5 KB) + `js/universal-shell.js` (46.2 KB) + `js/design-system-v2.css` (29.4 KB) + `quiz.html` (28.4 KB) + `js/quiz-highlighter.js` (19.1 KB) = **452.59 KB** (noted in `tests/verify_v2_courses.py` assertion).
   - Many lazy `data/quizzes/*_data.js` files are also large uncompressed payloads (e.g., `surgery_recent_recalls_data.js` **600.12 KB**, `surgery_cardiothoracic_surgery_data.js` **419.74 KB**, `obgyn_ch06_data.js` **264.62 KB**, `demography_ch05_data.js` **247.65 KB**).
5. **Radiology Gallery Offline (`file://`) Limitation:**
   - `js/radiology.js` loads `assets/radiology/${chapterId}/images.json` via `fetch()` — under `file://` without an embedded fallback manifest, browsers block `fetch()` of local JSON files (`rad-ch01..04` galleries fall back only if cached). Meanwhile `rad-exam` works 100% offline because `js/exam.js` embeds the image list directly.

### B. Visual, Typography & Shell Inconsistencies
1. **Two Competing Header & Layout Systems:**
   - `obgyn.html` and `demography.html` use the clean `.v2-header`, `.v2-sidebar`, `.v2-brand`, and `.v2-content` system (`css/course-v2.css` + `css/design-system-v2.css`).
   - `surgery.html`, `communicable-and-noncommunicable-diseases.html`, and `radiology.html` stack **7–9 legacy CSS files** (`tokens.css`, `base.css`, `layout.css`, `components.css`, `medical-widgets.css`, `dark-theme.css`, plus `design-system-v2.css` at the end to patch theme tokens).
   - `quiz.html` and `index.html` use `.portal-header`, while `pmp-exam.html` uses `.app-header.pmp-app-header` with yet another CSS stack (7 CSS files).
2. **Font Loading & Typographic Divergence:**
   - `obgyn.html` & `demography.html` preload `Vazirmatn v33.003` (from jsDelivr) + `Google Sans` (for crisp LTR clinical terminology).
   - All other 6 pages load `Vazirmatn` + `JetBrains Mono` from `fonts.googleapis.com` via `media="print" onload="this.media='all'"` without `Google Sans` preloaded.
3. **Cache-Busting `?v=` & Asset Version Drift:**
   - `js/universal-shell.js`: `obgyn`, `demography`, `surgery`, `ncd`, `radiology` load `?v=20261203b`, while **`index.html`, `quiz.html`, and `pmp-exam.html` still load older `?v=20261130e`**!
   - `css/design-system-v2.css`: `obgyn` & `demography` load `?v=20261121f`, `index`/`surgery`/`ncd`/`radiology` load `?v=20261121d`, and `quiz`/`pmp-exam` load `?v=20261121`.
   - `med_reduced_motion` early FOUC guard is present in `obgyn.html` & `demography.html`, but missing in the other 6 pages.
4. **Offline Export & Study Tool UX Parity:**
   - `universal-shell.js` provides Brush Highlighter, Ink Labs, Offline Chapter HTML Export (`chapter-exporter.js`), and the Quick-Dock on any page with `#chapterContentArea` / `.chapter-content`, **but** `obgyn.html` & `demography.html` render much cleaner block cards (`data-v2-block`) with `Learning Objectives`, interactive `clinical_timeline`, `scoring_table`, `ward_orders`, `osce_card`, and per-block `sourceRef` citations that V1/V1.5 chapters lack.

### C. Navigation, Cross-Links & Stale Metrics
1. **Broken/Incomplete Cross-Links:**
   - `demography.html` line 124 sidebar link points to `./quiz.html` instead of `./quiz.html?course=demography`.
   - `quiz.html` "دوره‌های آموزشی" header dropdown (`lines 60–115`) lists `obgyn.html`, `surgery.html`, `communicable-and-noncommunicable-diseases.html`, and `radiology.html` — **it is missing `demography.html`**!
   - `radiology.html` quiz buttons link to generic `./quiz.html` instead of `./radiology.html#rad-exam` or a radiology filter.
2. **Outdated Counts on `index.html`:**
   - Stats strip (`lines 196–211`) claims **`۵۸+ فصل آموزشی`** and **`۸۸۰+ سوال و کیس`** — actual live totals are **125 chapters** (50 OB/GYN + 17 Demography + 23 Surgery + 30 NCD/Comm + 5 Radiology) and **2,546 MCQs + 46 PMP cases + 20 Radiology exam Qs = 2,612+ questions & cases**!
   - Quiz Bento card (`line 393`) claims **"۳۷ مبحث تخصصی (جراحی، ریکال‌ها، غیرواگیر و رادیولوژی)"** — actual live quiz bank has **80 chapter/exam banks across 5 courses** (OB/GYN 25, Surgery 25, Demography 17, NCD 12, Traditional Medicine 1)!
   - `index.html` lazy search index query string (`global-search-index.js?v=20261202g`) should be kept auto-synced whenever `build_global_search_index.py` runs.

### D. `localStorage` & Live GitHub User Safety Audit
Every `localStorage` key used in production was audited:

| Key / Prefix | Owner Script(s) | Included in `MedicalismSync` Backup? | Compatibility Rule |
|---|---|---|---|
| `medicalism_highlights_v1` | `course-engine-v2.js`, `study-features.js`, `universal-shell.js` | **Yes** | **CRITICAL:** Uses `chapterId`, `sectionId`, `blockId` (`data-block-id`), and W3C `TextQuoteSelector`. Never alter `data-block-id` generation or strip section wrappers. |
| `medicalism_ink_labs_v1` | `ink-labs.js`, `chapter-exporter.js`, `universal-shell.js` | **Yes** | Anchored by `chapterId` -> `overlays[blockId]` & `sketchpads[sectionId]`. |
| `med_bookmarks` | `state.js`, `course-engine-v2.js`, `universal-shell.js` | **Yes** | Stores chapter/section bookmark IDs (`obgyn-ch01`, `surg-ch10`, `ch-27`, etc.). |
| `med_completed_chapters` | `study-features.js`, `course-engine-v2.js`, `universal-shell.js` | **Yes** | Array of completed chapter IDs. |
| `med_active_chapter` | `state.js`, `ink-labs.js`, `surgery.html` | **Yes** | Last opened chapter ID. |
| `med_theme`, `med_font_family`, `med_font_scale`, `med_reduced_motion` | `universal-shell.js`, `state.js`, all `*.html` | **Yes** | User appearance preferences. |
| `med_brush_highlight_mode`, `med_brush_active_tool`, `med_ink_labs_enabled`, `med_ink_palm_rejection`, `med_ink_scroll_lock` | `universal-shell.js`, `brush-highlighter.js`, `ink-labs.js` | **Yes** (except `med_brush_active_tool` — add!) | Tool state preferences. |
| `medicalism_exam_cram_mode`, `rad_exam_mode`, `v2_orders_*` | `course-engine-v2.js`, `study-features.js`, `exam.js` | **Yes** | Cram toggle, rad exam mode, ward orders checkboxes. |
| `med_quiz_stats_v2`, `med_quiz_answers_*`, `med_quiz_flags_*`, `med_quiz_submitted_*`, `med_quiz_mode_*`, `med_quiz_topic_*`, `med_quiz_time_*`, `med_quiz_shuffle_order` | `quiz-engine.js`, `universal-shell.js` | **Yes** | Quiz progress & scorecard metrics. |
| **`medicalism_quiz_highlights_v1`** | `quiz-highlighter.js` | **NO (Gap Found!)** | **Must be added** to `EXACT_SYNC_KEYS` in `js/universal-shell.js` so backup/restore includes quiz highlights! |
| `pmp1:exam:session`, `pmp1:practice:session` | `pmp-engine.js`, `universal-shell.js` | **Yes** | Active PMP simulator sessions. |

### E. Pre-Existing Test Drift Found During Reorganization Verification
1. `tests/verify_v2_courses.py` line 56 asserts `quiz.html < 360 KB` (currently `452.59 KB`), and line 322 checks `.v2-tl-panel` text mutation instead of `.v2-tl-panel.is-active` (after commit `e7e3413` switched timelines to non-destructive CSS visibility toggles).
2. `tests/e2e/test_surgery_integration.py` line 62 still expects chapter index 0 to be Chapter 1 (`ارزیابی و مدیریت حوالی عمل`) instead of the OSCE Guide module (`بسته ویژه: راهنمای جامع آزمون‌های آسکی...`) that was prepended at index 0.

---

## 3. Prioritized Zero-Downtime Upgrade Roadmap

All upgrades below are designed to be shipped incrementally to `main` (GitHub Pages) **without breaking any URL, bookmark, highlight, ink drawing, or quiz session**.

### Wave 1 — Consistency, Cross-Links & Medlecta Rebrand *(COMPLETED & VERIFIED)*
1. **Complete Medlecta (مدلکتا) Rebrand:**
   - Replaced user-visible **Medicalism / مدیکالیسم** branding with **Medlecta / مدلکتا** across all 9 HTML pages, JS UI modules, exports (`medlecta-profile-*.json`, `Medlecta-*.html`), and non-breaking global aliases (`MedlectaShell`, `MedlectaSync`, `MedlectaChapterExporter`, `MedlectaBrushEngine`, `MedlectaInkLabs`), while keeping live `localStorage` keys (`medicalism_*`) and runtime chunk caches 100% backward compatible.
2. **Sync `universal-shell.js` & `design-system-v2.css` across all 8 active pages:**
   - Added `medicalism_quiz_highlights_v1` + `med_brush_active_tool` to `EXACT_SYNC_KEYS`, standardized `med_reduced_motion` early init, and unified `Vazirmatn v33.003` + `Google Sans` preloading.
3. **Fix Navigation & `index.html` Accuracy:**
   - Pointed `demography.html` sidebar & mobile quiz links to `./quiz.html?course=demography`; added `demography.html` & `pmp-exam.html` to header course dropdowns; fixed `radiology.html` shortcut links to `./radiology.html#rad-exam`; updated `index.html` live totals (**۱۲۵ فصل آموزشی**, **۴۹۵ کلیشه رادیولوژی**, **۲,۶۰۰+ سوال و کیس**, 5 banks / 80 quizzes).
4. **Update Test Coverage:**
   - Expanded `tests/verify_v2_courses.py` to test all 8 pages × 2 viewports × 2 themes, brand-leakage & link assertions, `.v2-tl-panel.is-active`, and updated `tests/e2e/test_surgery_integration.py` + `tests/e2e/test_quiz_and_index.py`.

### Wave 2 — Visual Unification & Study-Feature Parity *(COMPLETED & VERIFIED)*
1. **Unified Visual Shell Layer (`css/design-system-v2.css` Section 7):**
   - Unified `.v2-home-btn` across all course headers (`obgyn`, `demography`, `surgery`, `ncd`, `radiology`), harmonized `.app-header`, `.app-sidebar`, `.mobile-drawer`, `.chapter-hero`, `.study-section`, `.chapter-nav-card`, `Google Sans` `.ltr-term` typography, dark-mode surfaces, and `:focus-visible` outlines.
2. **Verified `file://` Offline Radiology Galleries:**
   - Confirmed `js/radiology.js` `manifestCache` matches all 474 images across `rad-ch01..04` (`assets/radiology/*/images.json`) and works cleanly offline under `file://` alongside all 19 `rad-exam` cases.

### Wave 3 — Backend Pipeline & Performance Modernization *(COMPLETED & VERIFIED)*
1. **Pre-Compiled & Chunked NCD and Radiology (`scripts/build_legacy_chunks.py`):**
   - Compiled all 30 NCD chapters into `data/ncd/` (30 raw-deflate chunks, max `27.97 KB`, lightweight `index.js` `63.06 KB`) and all 5 Radiology chapters into `data/radiology/` (max `27.35 KB`, `index.js` `13.09 KB`), served via `js/legacy-chunk-loader.js` + `js/legacy-renderer.js` (`ChapterChunkLoader`) with byte-for-byte identical section HTML so existing V1 highlights (`medicalism_highlights_v1`) remain 100% anchored.
   - Retired the 650 KB `chapters-registry.js`, 152 KB `radiology-registry.js`, and 615 KB `components.js` from eager page loads on `communicable-and-noncommunicable-diseases.html` and `radiology.html` (kept intact on disk for `course.html` and future rebuilds).
2. **Compacted Runtime Quiz Data Bundles (`data/quizzes/*_data.js`):**
   - Minified JSON whitespace across all 80 `*_data.js` bundles (54 files compacted from `11,496.26 KB` to `10,892.27 KB`, saving **`603.99 KB`** with 100% `json.loads` parity across 2,546 questions).
3. **Unified Health-Check CLI (`scripts/check_site_health.py`):**
   - Validates branding, internal link/asset resolution, `?v=` cache-bust consistency, startup/chunk payload budgets, quiz & media manifests, `localStorage` key preservation, and optional `--e2e` suite execution.

### Before vs. After Optimization Metrics

| Metric / Page | Before Audit | After Wave 1–3 | Change |
|---|---:|---:|---|
| **`communicable-and-noncommunicable-diseases.html` eager startup** | 1,690.4 KB | **525.46 KB** | **-69.0%** (now on-demand `< 28 KB` chunks) |
| **`radiology.html` eager startup** | 1,295.7 KB | **579.94 KB** | **-55.5%** (now on-demand `< 28 KB` chunks + live `ExamModule`) |
| **Runtime `data/quizzes/*_data.js` (80 files)** | 11,496.26 KB | **10,892.27 KB** | **-603.99 KB** (whitespace-compacted JSON) |
| **User-facing branding (`Medlecta / مدلکتا`)** | Mixed `Medicalism` | **100% Unified** | 0 old brand leaks across all 9 HTML + JS UI |
| **Site-wide Playwright coverage (`verify_v2_courses.py`)** | 7 pages, stale V1 checks | **8 pages × 2 VP × 2 themes** | 32 layout/theme/brand/link checks + full E2E |
