# Medlecta (مدلکتا) Alborz — Master Project Map & Architecture Guide

> **For every new or resumed AI chat & developer:** Read this file first before looking for files, running scripts, or editing courses/quizzes.  
> **Rebrand Note:** Public UI & branding were upgraded from **Medicalism (مدیکالیسم)** to **Medlecta (مدلکتا)**. Legacy `localStorage` keys (`medicalism_*`) and runtime V2 globals (`window.__MEDICALISM_V2_CACHE`, `window.MEDICALISM_V2_INDEX`, `medicalism.chapter.v2`) remain intact for live GitHub Pages backward compatibility.  
> **Last Reorganized:** 2027-01-01 (Repository deduplicated & organized into strict 3-layer separation: Runtime Frontend / Authoring Sources / Engineering & Docs).

---

## 1. What Happened & How the Project Evolved

Medlecta (مدلکتا) Alborz (`https://github.com/EbyShr/Medicalism.git`) is a Persian/RTL medical study web application for **ABZUMS (دانشگاه علوم پزشکی البرز)** that works identically over **`https://` (GitHub Pages)** and **offline `file://`** without any backend server.

The codebase evolved through three distinct architecture generations, which is why older chats sometimes reference legacy folders or different engines:

1. **Generation 1 (Legacy Monolith — V1):**
   - Built `communicable-and-noncommunicable-diseases.html` (formerly `course.html`) and `radiology.html`.
   - Loads full chapter HTML/JS monoliths eagerly (`js/data/chapters-registry.js`, `js/data/radiology-registry.js`, `js/components.js`).
   - Radiology also loads 504 diagnostic images + `images.json` manifests (now consolidated under `assets/radiology/`).
2. **Generation 1.5 (Chunked Surgery & PMP — V1.5):**
   - Built `surgery.html` (22 Lawrence General Surgery chapters + Master OSCE/PMP/KF guide) and `pmp-exam.html` (46 interactive Computerized PMP clinical cases).
   - Splits chapter payloads into `< 150 KB` / `< 100 KB` JS chunks loaded on demand via `<script>` tags (`data/surgery/`, `data/pmp/`) instead of one giant registry.
3. **Generation 2 (V2.7 Modular JSON Engine — Current Standard):**
   - Built `obgyn.html` (50 chapters) and `demography.html` (17 chapters), plus the modular `quiz.html` (5 quiz banks).
   - Authoring uses structured JSON/MD parts under `content/v2/<courseId>/` validated against `schema/chapter-v2.schema.json`.
   - `scripts/compile_v2_course.py` merges multi-part files, enforces `< 100 KB` per-chapter JS chunks (auto raw-deflating > 80 KB payloads), generates lightweight `data/<courseId>/index.js`, and `scripts/build_global_search_index.py` rebuilds `js/data/global-search-index.js`.
   - Features `universal-shell.js`, `design-system-v2.css`, `course-engine-v2.js`, Cram Mode, Learning Objectives, Brush Highlighter, Ink Labs, and offline HTML Chapter Export.

---

## 2. Live Entry Points & Engine Inventory

| Module | Public Entry Page | Engine / Runtime Scripts | Compiled Runtime Data | Raw Source Location |
|---|---|---|---|---|
| **Portal Hub** | `index.html` | `js/universal-shell.js`, inline portal script | `js/data/global-search-index.js` | Auto-built via `scripts/build_global_search_index.py` |
| **OB/GYN (زنان و زایمان)** | `obgyn.html` | **V2.7** (`js/course-engine-v2.js`, `js/universal-shell.js`) | `data/obgyn/index.js` + 50 chunks | `content/v2/obgyn/` (50 JSONs) |
| **Demography (جمعیت‌شناسی)** | `demography.html` | **V2.7** (`js/course-engine-v2.js`, `js/universal-shell.js`) | `data/demography/index.js` + 17 chunks | `content/v2/demography/` (43 multi-part JSONs) |
| **General Surgery + OSCE** | `surgery.html` | **V1.5** (`js/surgery-loader.js`, `js/surgery-renderer.js`, `js/app.js`) | `js/surgery-index.js` + `data/surgery/chapter-0..22.js` | `content/legacy/surgery/` (24 chapters, 23 summaries, OSCE guide) |
| **Communicable & NCD** | `communicable-and-noncommunicable-diseases.html` (`course.html` redirects here) | **V1.5 Chunked** (`js/legacy-chunk-loader.js`, `js/legacy-renderer.js`, `js/navigation.js`, `js/app.js`) | `data/ncd/index.js` (63 KB) + 30 chunks (`< 28 KB`) | `content/legacy/ncd-rad/` + `js/data/chapters-registry.js` + `js/components.js` |
| **Radiology + Visual Exam** | `radiology.html` | **V1.5 Chunked** (`js/legacy-chunk-loader.js`, `js/legacy-renderer.js`, `js/radiology.js`, `js/exam.js`, `js/app.js`) | `data/radiology/index.js` (13 KB) + 5 chunks + `assets/radiology/` | `content/legacy/ncd-rad/` + `js/data/radiology-registry.js` + `assets/radiology/` |
| **Unified Quiz Bank** | `quiz.html` | **Modular Quiz** (`js/quiz-engine.js`, `js/quiz-highlighter.js`, `js/data/quiz-registry.js`) | `data/quizzes/*_data.js`, `*_quiz.json`, `*_manifest.json` + `assets/quizzes/obgyn/` | `content/quizzes/{obgyn,demography,surgery,traditional_medicine}/` |
| **PMP Surgery Simulator** | `pmp-exam.html` | **Chunked PMP** (`js/pmp-loader.js`, `js/pmp-engine.js`) | `js/pmp-exam-index.js` + `data/pmp/pmp-chunk-0..7.js` + `assets/pmp/` | `_archive/EXAM_P34_...html` (untracked local backup) |

---

## 3. Clean Directory Architecture (3-Layer Separation)

```text
Medicalism/
├── *.html                                  # 9 live root HTML entry pages (never move — GitHub Pages URLs!)
├── build_courses.bat                       # [LOCAL ONLY, *.bat ignored] 1-click V2.7 compiler + global search index builder
├── start_preview.bat                       # [LOCAL ONLY, *.bat ignored] 1-click local Medlecta preview server (http://127.0.0.1:8765/)
├── PROJECT_MAP.md                          # THIS FILE — master project orientation & runbook
├── AGENTS.md                               # Workspace rules & protected invariants
├── .gitignore
│
├── css/                                    # [RUNTIME] All CSS stylesheets
├── js/                                     # [RUNTIME] All engines + js/data/ registries
│   └── data/                               #   chapters-registry.js, radiology-registry.js, quiz-registry.js, global-search-index.js
├── assets/                                 # [RUNTIME] All static images & gallery manifests
│   ├── pmp/                                #   42 PMP clinical case images
│   ├── quizzes/obgyn/                      #   38 OB/GYN quiz diagrams
│   └── radiology/                          #   rad-ch01..04, rad-exam (+ rad-exam.json), ch-32
├── data/                                   # [RUNTIME ONLY] Strictly compiled browser chunks & manifests
│   ├── obgyn/                              #   Compiled V2.7 OB/GYN chunks + index.js
│   ├── demography/                         #   Compiled V2.7 Demography chunks + index.js
│   ├── ncd/                                #   Pre-compiled raw-deflate NCD chunks (30 ch) + index.js
│   ├── radiology/                          #   Pre-compiled raw-deflate Radiology chunks (5 ch) + index.js
│   ├── surgery/                            #   Compiled Surgery chapter-0..22.js chunks
│   ├── pmp/                                #   Compiled PMP pmp-chunk-0..7.js chunks
│   └── quizzes/                            #   Compiled *_data.js, *_quiz.json, *_manifest.json
│
├── content/                                # [AUTHORING] Single source of truth for ALL raw inputs
│   ├── v2/                                 #   Active V2.7 raw chapter inputs (obgyn/, demography/)
│   ├── quizzes/                            #   All raw quiz source inputs (obgyn/, demography/, surgery/, traditional_medicine/)
│   └── legacy/                             #   Historical V1/V1.5 markdown sources (ncd-rad/, surgery/)
│
├── schema/                                 # [SPEC] V2.7 JSON Schema (chapter-v2.schema.json)
├── scripts/                                # [ENGINEERING] 13 active production compilers, chunkers & health checks
│   ├── build_legacy_chunks.py              #   Pre-compiles data/ncd/ & data/radiology/ (< 80 KB chunks)
│   ├── check_site_health.py                #   Unified health CLI (branding, links, budgets, media, --e2e)
│   └── legacy/                             #   46 historical Surgery summary builders & one-off inspectors
├── tests/                                  # [QA] Unified test & verification suites
│   ├── verify_v2_courses.py                #   Site-wide V2 HTTP & file:// verification suite
│   ├── e2e/                                #   Playwright E2E & quiz integration tests
│   └── legacy/                             #   18 historical Surgery parser/fix verification scripts
├── docs/                                   # [DOCS] Audits, architecture notes & AI authoring prompts
│   └── prompts/                            #   Medical Study WebApp prompts & exports/ (.docx/.pdf)
├── .agents/skills/medicalism-v2-course/    # [AGENT SKILL] V2.7 course build runbook
└── _archive/                               # [UNTRACKED LOCAL BACKUP] Never commit or delete
```

**Golden Rule:**
- **Browser runtime** loads **only** from root `*.html`, `css/`, `js/`, `data/`, and `assets/`.
- **Raw authoring inputs** live **only** in `content/` (`content/v2/`, `content/quizzes/`, `content/legacy/`). Never place raw input files inside `data/`.

---

## 4. Old Path → New Path Migration Table (For Older Chats)

If an older chat or prompt refers to an old path, use this exact mapping:

| Old Path (Before 2027-01-01) | New Canonical Path | Notes |
|---|---|---|
| `data/obgyn_quizzes_raw/<slug>/` | `content/quizzes/obgyn/<slug>/` | Raw OB/GYN MCQ JSON/MD/TXT parts |
| `data/demography_quizzes_raw/<slug>/` | `content/quizzes/demography/<slug>/` | Raw Demography MCQ JSON parts |
| `data/surgery_quizzes/*.md` | `content/quizzes/surgery/*.md` | Raw Surgery quiz markdowns |
| `chapters/Surgery/quizzes/*.md` | *(Deleted exact duplicate)* | Identical to `content/quizzes/surgery/*.md` |
| `Exam F.md` (repo root) | `content/quizzes/surgery/Exam F.md` | Raw recent surgery recall exam markdown |
| `content/quizzes/traditional_medicine_past_exam.txt` | `content/quizzes/traditional_medicine/traditional_medicine_past_exam.txt` | Raw Traditional Medicine exam |
| `chapters/Surgery/*.md` & `summaries/*.md` | `content/legacy/surgery/` | Raw Lawrence Surgery & OSCE markdowns |
| `*.md` Surgery files at repo root (24 files) | *(Deleted exact duplicates)* | Identical to `content/legacy/surgery/summaries/*.md` & `Master OSCE...md` |
| `content/chapters/*.md` | `content/legacy/ncd-rad/` | Legacy V1 NCD & Radiology markdowns |
| `chapters/rad-ch01..04/`, `chapters/rad-exam/`, `chapters/rad-exam.json`, `chapters/ch-32/` | `assets/radiology/...` | Runtime Radiology images & `images.json` manifests |
| `scratch/verify_v2_phases1_3.py` | `tests/verify_v2_courses.py` | Promoted out of gitignored `scratch/` |
| `test_*.py` at repo root (11 files) | `tests/e2e/test_*.py` | Root Playwright E2E test suites |
| `scripts/test_obgyn_quiz_integration.py`, `test_demography_quiz_integration.py`, `test_traditional_medicine_quiz.py` | `tests/e2e/` | Active quiz integration suites |
| `scripts/test_*.py` & `scripts/verify_*.py` (18 legacy files) | `tests/legacy/` | Historical Surgery/V1 verification scripts |
| `scripts/build_*_exam_summary.py`, `inspect_*.py`, etc. (46 files) | `scripts/legacy/` | Historical one-off Surgery builders & inspectors |
| `Prompts/*.md` & `Prompts/New folder/` | `docs/prompts/` (older `New folder/` deleted) | `.docx`/`.pdf` exports moved to `docs/prompts/exports/` |
| `chapters_32.json` & `scratch/` (66 throwaway files) | *(Removed)* | Obsolete untracked scratch clutter |

---

## 5. Common Workflows & Commands (Where to Put Files & What to Run)

### A. Add or Update a V2.7 Course / Chapter (`obgyn`, `demography`, or new `<courseId>`)
1. Put raw `.json` / `.md` / `.txt` files (or `-part1`, `-part2`, `-part3` parts) into `content/v2/<courseId>/`.
2. Run the 1-click builder from repo root:
   ```bat
   build_courses.bat --nopause
   ```
   Or compile one course directly:
   ```sh
   python scripts/compile_v2_course.py --course <courseId> --input content/v2/<courseId> --output data/<courseId>
   python scripts/build_global_search_index.py
   ```
3. Verify:
   ```sh
   python tests/verify_v2_courses.py
   ```

### B. Import or Update Quizzes (`quiz.html`)
- **OB/GYN:** Put parts in `content/quizzes/obgyn/<slug>/`, then run:
  ```sh
  python scripts/import_obgyn_quiz.py <slug>
  python tests/e2e/test_obgyn_quiz_integration.py
  ```
- **Demography:** Put parts in `content/quizzes/demography/<slug>/`, then run:
  ```sh
  python scripts/import_demography_quiz.py <slug>
  python tests/e2e/test_demography_quiz_integration.py
  ```
- **General Surgery:** Put/edit `.md` in `content/quizzes/surgery/`, then run:
  ```sh
  python scripts/import_surgery_quiz.py
  python tests/e2e/test_surgery_quiz_integration.py
  ```
- **Recent Surgery Recalls (`Exam F.md`):** Edit `content/quizzes/surgery/Exam F.md`, then run:
  ```sh
  python scripts/import_recent_surgery_recalls.py
  ```
- **Traditional Medicine:** Edit `content/quizzes/traditional_medicine/traditional_medicine_past_exam.txt`, then run:
  ```sh
  python scripts/import_traditional_medicine_quiz.py
  python tests/e2e/test_traditional_medicine_quiz.py
  ```

### C. Rebuild Legacy NCD, Radiology, Surgery, or PMP Chunks
- **NCD & Radiology (`data/ncd/`, `data/radiology/`):** `python scripts/build_legacy_chunks.py` (pre-compiles `js/data/chapters-registry.js`, `js/data/radiology-registry.js`, and `js/components.js` via Node into raw-deflate `< 80 KB` runtime chunks for `js/legacy-chunk-loader.js` + `js/legacy-renderer.js`; keep `chapters-registry.js`, `radiology-registry.js`, and `components.js` intact for `course.html` and rebuilds).
- **Surgery chapters & chunked data:** `python scripts/build_surgery_chapters.py` then `python scripts/build_fast_surgery.py` (reads `content/legacy/surgery/`).
- **PMP exam chunks:** `python scripts/build_pmp_exam_chunks.py` (reads `_archive/EXAM_P34_...html`, outputs `data/pmp/`, `assets/pmp/`, `js/pmp-exam-index.js`).

### D. Unified Site Health Check
- Run fast integrity, link, branding, cache-bust, media, and budget validation:
  ```sh
  python scripts/check_site_health.py
  ```
- Run with full Playwright & quiz E2E verification suite:
  ```sh
  python scripts/check_site_health.py --e2e
  ```

---

## 6. Protected Production Invariants (Never Break Live Users!)

1. **User `localStorage` Keys (Read-Only / Never Reset, Rename, or Wipe — Legacy `medicalism_*` Prefix Preserved for Live Users):**
   - `medicalism_highlights_v1` — Brush Highlighter text highlights (`TextQuoteSelector` + `blockId`)
   - `medicalism_quiz_highlights_v1` — Quiz Bank persistent text highlights
   - `medicalism_ink_labs_v1` — Ink Labs / Apple Pencil drawings anchored to `data-block-id`
   - `medicalism_exam_cram_mode` — Cram Mode toggle state
   - `med_bookmarks` — Saved chapter/section bookmarks
   - `med_completed_chapters` — Completed chapter tracking
   - Quiz progress, flags, & stats keys (`med_quiz_*`)
2. **Block Anchor Stability:** Keep `data-block-id` (`<section-id>-<block-id>`) stable across rebuilds so user highlights and ink drawings stay anchored.
3. **HTTP + `file://` Parity:** Never rely on `fetch()` for V2 chapters or quiz banks; always load via `<script>` chunks (`window.__MEDICALISM_V2_CACHE`, `window.MEDICALISM_V2_INDEX`, `*_data.js`).
4. **Payload Budgets:** Every compiled V2 chapter chunk `data/<courseId>/<chapterId>.js` must remain `< 100 KB`; course shell `< 200 KB`.
5. **Cache Busting:** Whenever modifying CSS, JS engines, or `index.js` / `quiz-registry.js`, bump `?v=YYYYMMDDx` in the corresponding `.html` and registry files so GitHub Pages users don't get stale browser caches.
