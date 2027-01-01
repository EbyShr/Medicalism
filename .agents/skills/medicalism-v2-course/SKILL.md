---
name: medicalism-v2-course
description: >-
  Use this skill when creating a new Medicalism V2.7 course, adding single-part
  or multi-part (-part1/-part2/-part3) chapters, compiling courses with
  build_courses.bat or compile_v2_course.py, or verifying V2 course pages.
---

# Medlecta V2.7 Course Creation & Build Runbook

> See `PROJECT_MAP.md` at repository root for the full directory layout and quiz/legacy workflows.

Follow this procedure whenever adding a new V2.7 course or compiling new chapter files.

## 1. Add or Update Raw Chapters
1. Place raw `.json`, `.txt`, or `.md` files into `content/v2/<courseId>/` (create the folder for a new course).
2. For multi-part chapters, name each part `<base>-part1`, `<base>-part2`, `<base>-part3` (`.json`, `.txt`, or `.md`).
   - Do not manually strip ```` ```json ```` fences, `📊` status lines, or minor trailing commas — `scripts/compile_v2_course.py` strips them automatically.
   - Files placed in `content/v2/<courseId>/` with another `courseId` (e.g., `"basic"`) are automatically bound to `<courseId>`.

## 2. Scaffold a New Course Page (New Courses Only)
When creating a brand-new `<courseId>` (skip if adding chapters to an existing course like `obgyn`):
1. Copy `obgyn.html` to `<courseId>.html` at the repository root and update:
   - `<title>`, `<meta name="description">`, brand title/subtitle, sidebar `aria-label` / header text.
   - `<script src="./data/<courseId>/index.js?v=YYYYMMDDa"></script>`
   - `window.CourseEngineV2.init({ courseId: '<courseId>', courseTitle: '<Persian Title>' });`
2. Register the new course in `scripts/build_global_search_index.py` under `V2_TRACK_META`:
   - `'<courseId>': { page: './<courseId>.html', label: '<Persian Label>', pillClass: 'pill-<courseId>' }`
3. Add the course card / entry link on `index.html` (and verify pill CSS styling if needed).

## 3. Compile Courses & Refresh Search Index
Run the 1-click builder from the workspace root (`--nopause` when invoked from CLI/agent):

```bat
build_courses.bat --nopause
```

Or compile a single course directly:

```sh
python scripts/compile_v2_course.py --course <courseId> --input content/v2/<courseId> --output data/<courseId>
```

Check compiler output to verify:
- Every chunk `data/<courseId>/<chapterId>.js` is `< 100 KB`.
- Multi-part chapters show `parts=N` with no missing/duplicate part warnings.
- `data/<courseId>/index.js` and `js/data/global-search-index.js` updated cleanly.

## 4. Verify in Browser (HTTP & `file://`)
1. Run the site-wide V2 regression suite:
   ```sh
   python tests/verify_v2_courses.py
   ```
2. For a new `<courseId>.html`, also test in Playwright across desktop (`1280x800`) and mobile (`375x812`), light and dark themes, under both `http://` and `file://`:
   - Zero console/page errors and `<= 1px` horizontal overflow.
   - Interactive blocks (`clinical_timeline` / `gestational_timeline`, `scoring_table`, `ward_orders`, `accordion`, Cram Mode) function properly.
   - User `localStorage` (`medicalism_highlights_v1`, `medicalism_ink_labs_v1`) stays intact.
