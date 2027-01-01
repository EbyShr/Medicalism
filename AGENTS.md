# Medlecta (مدلکتا) Alborz — Workspace Rules (V2.7)

> **Note:** Previously branded as **Medicalism (مدیکالیسم)**. Legacy `localStorage` keys (`medicalism_*`) and V2 chunk globals (`window.__MEDICALISM_V2_CACHE`, `window.MEDICALISM_V2_INDEX`, `medicalism.chapter.v2`) are intentionally preserved for live GitHub Pages user-data compatibility.
> **Master Project Map:** See [PROJECT_MAP.md](PROJECT_MAP.md) for the complete directory architecture, old-to-new path migration table, build/quiz commands, and live runtime map.

## 0. Directory Separation Contract
- **Runtime only:** Root `*.html`, `css/`, `js/`, `data/`, `assets/` — never store raw input files inside `data/`.
- **Authoring sources only:** `content/v2/<courseId>/` (V2.7 chapters), `content/quizzes/<course>/` (raw quizzes), `content/legacy/` (V1/V1.5 markdown sources).
- **Media:** Radiology galleries & manifests live in `assets/radiology/`; PMP images in `assets/pmp/`; OB/GYN quiz diagrams in `assets/quizzes/obgyn/`.
- **Active scripts & tests:** Active compilers/importers live at `scripts/` top level (`scripts/legacy/` holds historical builders); active tests live in `tests/verify_v2_courses.py` and `tests/e2e/`.

## 1. User Study Data Integrity (Critical)
- Never clear, reset, or destructively mutate `localStorage` keys holding user study data (`medicalism_highlights_v1`, `medicalism_ink_labs_v1`, `med_bookmarks`, `med_completed_chapters`) during course builds, engine upgrades, or chapter re-compilations.
- Keep `data-block-id` stable (`<section-id>-<block-id>`) so saved highlights and ink notes stay anchored across rebuilds.

## 2. V2.7 Course Architecture & Performance Budgets
- **Offline + HTTP compatibility:** Every V2 course page (e.g., `obgyn.html`) must work under both `http://` and `file://` via `<script>` chunk loading (`window.__MEDICALISM_V2_CACHE` and `window.MEDICALISM_V2_INDEX`) — never rely on `fetch()` for local chapter data.
- **Payload budgets:**
  - Per-chapter compiled chunk (`data/<courseId>/<chapterId>.js`): strictly `< 100 KB` (raw-deflate automatically when serialized JSON exceeds `80 KB`).
  - Course shell (`<courseId>.html` + CSS + engine JS, excluding `data/<courseId>/index.js`): `< 200 KB`.
  - `data/<courseId>/index.js` must contain lightweight TOC metadata only (never block bodies).
- **Reading times:** Computed automatically by `scripts/compile_v2_course.py` at `100 wpm`, excluding metadata keys (`sourceRef`, `verification`, IDs, etc.).

## 3. Raw Chapter & Multi-Part File Conventions
- Store raw chapter files in `content/v2/<courseId>/` as `.json`, `.txt`, or `.md` (excluding `README.md`).
- **Separate multi-part files:** Name parts `<base>-part1`, `<base>-part2`, `<base>-part3` (e.g., `basic-ch02-part1.json`, `basic-ch02-part2.md`). Single-part chapters omit `-partX`.
- **Folder-priority course binding:** Placing a file in `content/v2/<courseId>/` binds it to `<courseId>`, even if the JSON inside specifies another `courseId` (such as `"basic"`).
- **Strict validation invariants:**
  - Unique block IDs across the merged chapter (`p01-b001`, `p02-b001`, `b01`, etc.).
  - Every `table` row must match `columns.length`.
  - Merge `learningObjectives` and `source` metadata from Part 1, merge `sections[]` in exact part order (`part.current` with `-part(\d+)` filename fallback), and OR-combine `capabilities` flags.

## 4. V2.7 Schema, Renderer & RTL CSS Invariants
- `schema/chapter-v2.schema.json` and `js/course-engine-v2.js` accept both `"2.0"` and `"2.7"` chapters:
  - Canonical `clinical_timeline` (keep `gestational_timeline` as alias).
  - Canonical `guideline_update` callout `kind` (keep `acog_update` as alias).
  - Optional `learningObjectives[]` card (`🎯 اهداف یادگیری این فصل`) directly below `.v2-chapter-hero`.
  - Optional `source.edition`, `source.incompleteSource`, and per-block `sourceRef` / `verification`.
- **RTL Grid Safety:** When rendering `.v2-source-ref-row` inside CSS Grid containers such as `.v2-stat-strip`, keep `grid-column: 1 / -1` so citation tags span full width instead of creating an extra grid column.
- Always bump `?v=...` cache-busting query strings in `<courseId>.html` (and `js/course-engine-v2.js` chunk loader) when updating `css/course-v2.css`, `js/course-engine-v2.js`, or `data/<courseId>/index.js`.
