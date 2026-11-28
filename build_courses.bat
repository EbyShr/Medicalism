@echo off
chcp 65001 >nul
set PYTHONUTF8=1
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo   Medicalism V2.7 - Universal Course Compiler
echo ============================================================
echo.

set "PY_CMD="
where python >nul 2>&1
if not errorlevel 1 (
    set "PY_CMD=python"
) else (
    where py >nul 2>&1
    if not errorlevel 1 (
        set "PY_CMD=py -3"
    )
)

if "%PY_CMD%"=="" (
    echo [ERROR] Python 3 was not found in PATH.
    echo Please install Python 3 or add it to PATH, then re-run this script.
    if /I not "%~1"=="--nopause" pause
    exit /b 1
)

if not exist "content\v2" (
    echo [ERROR] Directory "content\v2" not found in "%CD%".
    if /I not "%~1"=="--nopause" pause
    exit /b 1
)

set /a COURSES_BUILT=0
set /a BUILD_ERRORS=0

for /D %%D in ("content\v2\*") do (
    set "COURSE_ID=%%~nxD"
    set "HAS_RAW="
    for %%F in ("%%~fD\*.json" "%%~fD\*.txt" "%%~fD\*.md") do (
        if /I not "%%~nxF"=="README.md" set "HAS_RAW=1"
    )
    if defined HAS_RAW (
        echo [COURSE] Compiling "!COURSE_ID!" from "content\v2\!COURSE_ID!" -^> "data\!COURSE_ID!"
        %PY_CMD% "scripts\compile_v2_course.py" --course "!COURSE_ID!" --input "content\v2\!COURSE_ID!" --output "data\!COURSE_ID!" --no-search-index
        if errorlevel 1 (
            echo [FAILED] Compilation failed for "!COURSE_ID!".
            set /a BUILD_ERRORS+=1
        ) else (
            set /a COURSES_BUILT+=1
        )
        echo.
    ) else (
        echo [SKIP] "!COURSE_ID!" has no .json, .txt, or .md chapter files.
    )
)

if %BUILD_ERRORS% GTR 0 (
    echo [ERROR] %BUILD_ERRORS% course build^(s^) failed. Fix the errors above and re-run.
    if /I not "%~1"=="--nopause" pause
    exit /b 1
)

if %COURSES_BUILT% EQU 0 (
    echo [WARN] No V2 courses were compiled.
    if /I not "%~1"=="--nopause" pause
    exit /b 0
)

if exist "scripts\build_global_search_index.py" (
    echo [SEARCH] Refreshing js\data\global-search-index.js...
    %PY_CMD% "scripts\build_global_search_index.py"
    if errorlevel 1 (
        echo [FAILED] Failed to refresh global search index.
        if /I not "%~1"=="--nopause" pause
        exit /b 1
    )
)

echo.
echo ============================================================
echo   DONE! Built %COURSES_BUILT% course^(s^) successfully.
echo ============================================================
if /I not "%~1"=="--nopause" pause
exit /b 0
