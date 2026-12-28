/**
 * MEDICAL STUDY WEBAPP - QUIZ & QUESTION BANK ENGINE (موتور هوشمند آزمون و بانک سوال)
 * 
 * Implements:
 * - Data Layer loader & registry integration
 * - Study Mode (پاسخ آنی و نمایش تحلیل) vs Exam Mode (شبیه‌ساز و کارنامه پایانی)
 * - Topic filter & selection
 * - Rationale & Distractors Correction breakdown
 * - LocalStorage persistence & retake
 * - Keyboard shortcuts & Question matrix navigation
 */

(function () {
  'use strict';

  class MedicalQuizEngine {
    constructor() {
      this.currentQuiz = null;
      this.currentCourseId = 'ncd';
      this.selectedCourseTopicId = 'ncd-all';
      this.selectedCourseMode = 'study';
      this.allQuestions = [];
      this.filteredQuestions = [];
      this.studyBatch = [];
      this.seenQuestionIdsInStudy = new Set();
      this.currentIndex = 0;
      this.mode = 'study'; // 'study' or 'exam'
      this.answers = {}; // { [questionId]: selectedKey }
      this.flags = new Set(); // Set of questionIds
      this.isSubmitted = false;
      this.activeTopic = 'all';
      this.shuffleOrder = this.loadShufflePreference();
      this.timerSeconds = 0;
      this.timerInterval = null;

      // Professional Question Bank Features (UWorld / Amboss)
      this.strikes = {}; // { [qId]: Set of struck option keys }
      this.pacingSeconds = 0;
      this.pacingInterval = null;
      this.questionPacingMap = {}; // { [qId]: seconds spent }

      // DOM Elements
      this.dom = {};
    }

    /**
     * Initialize engine on DOM Ready
     */
    init() {
      this.cacheDom();
      this.bindGlobalEvents();
      this.updateShuffleOrderUi();
      if (window.QuizHighlighter && typeof window.QuizHighlighter.init === 'function') {
        window.QuizHighlighter.init();
      }
      this.handleUrlParams();
      if (!this.dom.activeView || this.dom.activeView.style.display !== 'block') {
        this.renderHub();
      }
    }

    cacheDom() {
      this.dom.hubView = document.getElementById('quizHubView');
      this.dom.courseView = document.getElementById('quizCourseView');
      this.dom.activeView = document.getElementById('quizActiveView');
      this.dom.scorecardView = document.getElementById('quizScorecardView');
      
      this.dom.quizzesGrid = document.getElementById('quizzesGrid');
      
      // Course View Elements
      this.dom.courseCategoryBadge = document.getElementById('courseCategoryBadge');
      this.dom.courseTotalBadge = document.getElementById('courseTotalBadge');
      this.dom.courseTitle = document.getElementById('courseTitle');
      this.dom.courseDesc = document.getElementById('courseDesc');
      this.dom.courseModeStudy = document.getElementById('courseModeStudy');
      this.dom.courseModeExam = document.getElementById('courseModeExam');
      this.dom.courseOrderSequential = document.getElementById('courseOrderSequential');
      this.dom.courseOrderShuffled = document.getElementById('courseOrderShuffled');
      this.dom.courseTopicDropdown = document.getElementById('courseTopicDropdown');
      this.dom.courseDropdownTrigger = document.getElementById('courseDropdownTrigger');
      this.dom.courseDropdownSelectedText = document.getElementById('courseDropdownSelectedText');
      this.dom.courseDropdownMenu = document.getElementById('courseDropdownMenu');
      this.dom.courseTopicSearchInput = document.getElementById('courseTopicSearchInput');
      this.dom.courseDropdownList = document.getElementById('courseDropdownList');
      this.dom.btnStartConfiguredQuiz = document.getElementById('btnStartConfiguredQuiz');
      this.dom.btnStartConfiguredText = document.getElementById('btnStartConfiguredText');
      this.dom.courseChaptersGrid = document.getElementById('courseChaptersGrid');

      // Active View Elements
      this.dom.courseFlagshipSpotlight = document.getElementById('courseFlagshipSpotlight');
      this.dom.activeQuizTitle = document.getElementById('activeQuizTitle');
      this.dom.questionCounter = document.getElementById('questionCounter');
      this.dom.questionTopicTag = document.getElementById('questionTopicTag');
      this.dom.questionSubmetaBar = document.getElementById('questionSubmetaBar');
      this.dom.progressBar = document.getElementById('quizProgressFill');
      this.dom.timerDisplay = document.getElementById('quizTimerDisplay');
      this.dom.timerWrapper = document.getElementById('quizTimerWrapper');
      this.dom.batchIndicatorBadge = document.getElementById('batchIndicatorBadge');
      this.dom.batchIndicatorText = document.getElementById('batchIndicatorText');
      this.dom.btnToggleShuffleOrder = document.getElementById('btnToggleShuffleOrder');
      this.dom.btnShuffleOrder = document.getElementById('btnShuffleOrder');
      
      this.dom.btnFlag = document.getElementById('btnFlagQuestion');
      this.dom.btnStudyMode = document.getElementById('btnModeStudy');
      this.dom.btnExamMode = document.getElementById('btnModeExam');
      
      this.dom.questionCard = document.getElementById('quizQuestionCard');
      this.dom.questionStem = document.getElementById('questionStem');
      this.dom.questionStemMedia = document.getElementById('questionStemMedia');
      this.dom.optionsList = document.getElementById('optionsList');
      this.dom.shortAnswerActionBox = document.getElementById('shortAnswerActionBox');
      this.dom.explanationCard = document.getElementById('explanationCard');
      this.dom.explanationHeaderBadge = document.getElementById('explanationHeaderBadge');
      this.dom.explanationBannersStack = document.getElementById('explanationBannersStack');
      this.dom.explanationCardsContainer = document.getElementById('explanationCardsContainer');
      this.dom.legacyRationaleContainer = document.getElementById('legacyRationaleContainer');
      this.dom.distractorsContainer = document.getElementById('legacyDistractorsContainer') || document.querySelector('.distractors-container');
      this.dom.rationaleBox = document.getElementById('rationaleText');
      this.dom.distractorsList = document.getElementById('distractorsList');
      
      this.dom.btnPrev = document.getElementById('btnPrevQuestion');
      this.dom.btnNext = document.getElementById('btnNextQuestion');
      this.dom.btnNextBatch = document.getElementById('btnNextBatch');
      this.dom.btnSubmit = document.getElementById('btnSubmitExam');
      this.dom.btnReset = document.getElementById('btnResetQuiz');
      this.dom.btnMatrix = document.getElementById('btnOpenMatrix');
      this.dom.btnBackHub = document.getElementById('btnBackToHub');
      
      // Question Matrix Modal
      this.dom.matrixModal = document.getElementById('matrixModal');
      this.dom.matrixGrid = document.getElementById('matrixGrid');
      this.dom.matrixCloseBtn = document.getElementById('matrixCloseBtn');

      // Pacing Timer & Floating Multi-Select Bar
      this.dom.questionPacingTimer = document.getElementById('questionPacingTimer');
      this.dom.questionPacingDisplay = document.getElementById('questionPacingDisplay');
      this.dom.courseFloatingActionBar = document.getElementById('courseFloatingActionBar');
      this.dom.floatingSelectedText = document.getElementById('floatingSelectedText');
    }

    bindGlobalEvents() {
      // Back to Hub or Course View
      if (this.dom.btnBackHub) {
        this.dom.btnBackHub.addEventListener('click', () => this.returnToCourseView());
      }

      // Mode toggles in Active View
      if (this.dom.btnStudyMode) {
        this.dom.btnStudyMode.addEventListener('click', () => this.switchMode('study'));
      }
      if (this.dom.btnExamMode) {
        this.dom.btnExamMode.addEventListener('click', () => this.switchMode('exam'));
      }

      // Flag question
      if (this.dom.btnFlag) {
        this.dom.btnFlag.addEventListener('click', () => this.toggleFlagCurrent());
      }

      // Navigation
      if (this.dom.btnPrev) {
        this.dom.btnPrev.addEventListener('click', () => this.goToPrevQuestion());
      }
      if (this.dom.btnNext) {
        this.dom.btnNext.addEventListener('click', () => this.goToNextQuestion());
      }
      if (this.dom.btnNextBatch) {
        this.dom.btnNextBatch.addEventListener('click', () => this.loadNextRandomBatch());
      }
      if (this.dom.btnSubmit) {
        this.dom.btnSubmit.addEventListener('click', () => this.confirmSubmitExam());
      }
      if (this.dom.btnReset) {
        this.dom.btnReset.addEventListener('click', () => this.confirmResetQuiz());
      }

      // Matrix Modal
      if (this.dom.btnMatrix) {
        this.dom.btnMatrix.addEventListener('click', () => this.openMatrixModal());
      }
      if (this.dom.matrixCloseBtn) {
        this.dom.matrixCloseBtn.addEventListener('click', () => this.closeMatrixModal());
      }
      if (this.dom.matrixModal) {
        this.dom.matrixModal.addEventListener('click', (e) => {
          if (e.target === this.dom.matrixModal) this.closeMatrixModal();
        });
      }

      // Click outside to close course dropdown menu
      document.addEventListener('click', (e) => {
        if (!document.contains(e.target)) return;
        if (!e.target.closest('#courseTopicDropdown')) {
          this.closeCourseDropdown();
        }
      });

      // Keyboard Shortcuts
      window.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));
    }

    handleUrlParams() {
      const params = new URLSearchParams(window.location.search);
      const quizId = params.get('quiz');
      const mode = params.get('mode');
      const courseId = params.get('course');
      
      if (quizId) {
        const quiz = window.QuizRegistry.getQuizById(quizId);
        if (quiz && (quiz.totalQuestions > 0 || (quiz.fallbackQuestions && quiz.fallbackQuestions.length > 0))) {
          this.startQuiz(quizId, mode === 'exam' ? 'exam' : 'study');
          return;
        }
      }
      
      if (courseId) {
        this.openCourseTopics(courseId);
      }
    }

    /* ==========================================================================
       VIEW 1: RENDER HUB (فهرست کلی دروس و پورتال‌های آزمون)
       ========================================================================== */
    toPersianDigits(num) {
      if (num === null || num === undefined) return '';
      const farsiDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
      return num.toString().replace(/\d/g, d => farsiDigits[parseInt(d, 10)]);
    }

    loadStoredFlags(quizId) {
      try {
        const stored = localStorage.getItem(`med_quiz_flags_${quizId}`);
        return stored ? JSON.parse(stored) : [];
      } catch (e) {
        return [];
      }
    }

    getStatsCache() {
      try {
        const raw = localStorage.getItem('med_quiz_stats_v2');
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
      } catch (e) {
        return {};
      }
    }

    syncCompactStatsCache() {
      if (!this.currentQuiz || !Array.isArray(this.allQuestions) || this.allQuestions.length === 0) return;
      try {
        const cache = this.getStatsCache();
        const byChapter = new Map();
        this.allQuestions.forEach(q => {
          const chId = q.chapterId || this.currentQuiz.id;
          if (!byChapter.has(chId)) byChapter.set(chId, []);
          byChapter.get(chId).push(q);
        });

        byChapter.forEach((qs, chId) => {
          let answered = 0;
          let correct = 0;
          let incorrect = 0;
          let flagged = 0;
          const chStoredAns = this.loadStoredAnswers(chId);
          const chStoredFlags = this.loadStoredFlags(chId);

          qs.forEach(q => {
            const qKey = this.getQuestionKey(q);
            const isFlagged = this.flags.has(qKey) || this.flags.has(q.id) || this.flags.has(String(q.id)) ||
              chStoredFlags.includes(qKey) || chStoredFlags.includes(q.id) || chStoredFlags.includes(String(q.id));
            if (isFlagged) flagged++;

            const ans = (this.answers && (this.answers[qKey] ?? this.answers[q.id] ?? this.answers[String(q.id)])) ??
              (chStoredAns[qKey] ?? chStoredAns[q.id] ?? chStoredAns[String(q.id)]);
            if (ans !== undefined && ans !== null) {
              answered++;
              if (q.correct_answer && ans === q.correct_answer) correct++;
              else if (q.correct_answer) incorrect++;
            }
          });

          cache[chId] = { answered, correct, incorrect, flagged, total: qs.length };
        });

        localStorage.setItem('med_quiz_stats_v2', JSON.stringify(cache));
      } catch (e) {
        console.warn('Could not sync compact quiz stats:', e);
      }
    }

    computeStudentStats() {
      const courses = (window.QuizRegistry && typeof window.QuizRegistry.getAllQuizzes === 'function')
        ? window.QuizRegistry.getAllQuizzes()
        : [];
      const statsCache = this.getStatsCache();

      let totalAnswered = 0;
      let totalCorrect = 0;
      let totalIncorrect = 0;
      let totalFlagged = 0;
      const flaggedQuestionsMap = new Map();
      const incorrectQuestionsMap = new Map();
      const chaptersToLoadForReview = new Set();

      courses.forEach(course => {
        const chapters = (course.chapters && Array.isArray(course.chapters))
          ? course.chapters.filter(c => !c.isAll)
          : [course];

        const globalAnswers = this.loadStoredAnswers(course.id);
        const allAnswers = this.loadStoredAnswers(`${course.id}-all`);
        const globalFlags = this.loadStoredFlags(course.id);
        const allFlags = this.loadStoredFlags(`${course.id}-all`);

        chapters.forEach(ch => {
          const cachedQuestions = (window.QuizRegistry && window.QuizRegistry.questionsCache && window.QuizRegistry.questionsCache.get(ch.id)) ||
            (Array.isArray(ch.fallbackQuestions) && ch.fallbackQuestions.length > 0 ? ch.fallbackQuestions : null);

          const chAnswers = this.loadStoredAnswers(ch.id);
          const chFlags = this.loadStoredFlags(ch.id);
          const hasStoredForCh = Object.keys(chAnswers).length > 0 || chFlags.length > 0 ||
            Object.keys(globalAnswers).length > 0 || Object.keys(allAnswers).length > 0 ||
            globalFlags.length > 0 || allFlags.length > 0;

          if (cachedQuestions && cachedQuestions.length > 0) {
            const seenKeys = new Map();
            const seenFlags = new Set();

            cachedQuestions.forEach(q => {
              const gKey = q.globalId || `${ch.id}_${q.id}`;
              const isFlagged = chFlags.includes(gKey) || chFlags.includes(q.id) || chFlags.includes(String(q.id)) ||
                globalFlags.includes(gKey) || globalFlags.includes(q.id) ||
                allFlags.includes(gKey) || allFlags.includes(q.id);
              if (isFlagged && !seenFlags.has(gKey)) {
                seenFlags.add(gKey);
                flaggedQuestionsMap.set(gKey, { ...q, chapterId: ch.id, chapterTitle: ch.shortTitle || ch.title });
              }

              const isPrefixedId = typeof q.id === 'string' && (q.id.startsWith('surg_') || q.id.startsWith('demo_') || q.id.startsWith('ncd_') || q.id.startsWith('rad_') || q.id.startsWith('trad_') || q.id.startsWith('obgyn'));
              const userAns = chAnswers[gKey] ?? chAnswers[q.id] ?? chAnswers[String(q.id)] ??
                globalAnswers[gKey] ?? (isPrefixedId ? globalAnswers[q.id] : undefined) ??
                allAnswers[gKey] ?? (isPrefixedId ? allAnswers[q.id] : undefined);

              if (userAns !== undefined && userAns !== null && !seenKeys.has(gKey)) {
                const isCorrect = q.correct_answer ? (userAns === q.correct_answer) : true;
                seenKeys.set(gKey, isCorrect);
                if (!isCorrect) {
                  incorrectQuestionsMap.set(gKey, { ...q, chapterId: ch.id, chapterTitle: ch.shortTitle || ch.title, userAns });
                }
              }
            });

            totalFlagged += seenFlags.size;
            seenKeys.forEach(isCorrect => {
              totalAnswered++;
              if (isCorrect) totalCorrect++;
              else totalIncorrect++;
            });
          } else {
            // Unloaded lazy chapter: read compact cache or raw localStorage key counts without blocking
            const cachedStat = statsCache[ch.id];
            const ansCount = Object.keys(chAnswers).length;
            const flagCount = chFlags.length;
            if (cachedStat && typeof cachedStat.answered === 'number') {
              totalAnswered += cachedStat.answered;
              totalCorrect += cachedStat.correct || 0;
              totalIncorrect += cachedStat.incorrect || 0;
              totalFlagged += Math.max(cachedStat.flagged || 0, flagCount);
              if ((cachedStat.incorrect || 0) > 0 || (cachedStat.flagged || 0) > 0 || flagCount > 0) {
                chaptersToLoadForReview.add(ch.id);
              }
            } else {
              totalAnswered += ansCount;
              totalFlagged += flagCount;
              if (hasStoredForCh) chaptersToLoadForReview.add(ch.id);
            }
          }
        });
      });

      const gradedTotal = totalCorrect + totalIncorrect;
      const accuracy = gradedTotal > 0 ? Math.round((totalCorrect / gradedTotal) * 100) : 0;

      return {
        totalAnswered,
        totalCorrect,
        totalIncorrect,
        accuracy,
        flaggedCount: Math.max(totalFlagged, flaggedQuestionsMap.size),
        flaggedQuestions: Array.from(flaggedQuestionsMap.values()),
        incorrectQuestions: Array.from(incorrectQuestionsMap.values()),
        chaptersToLoadForReview: Array.from(chaptersToLoadForReview)
      };
    }

    updateStudentPerformanceOverview(precomputedStats = null) {
      const stats = precomputedStats || this.computeStudentStats();

      const elTotal = document.getElementById('perfTotalAnswered');
      const elAcc = document.getElementById('perfAccuracy');
      const elFlag = document.getElementById('perfFlaggedCount');
      const elInc = document.getElementById('perfIncorrectCount');

      if (elTotal) elTotal.textContent = this.toPersianDigits(stats.totalAnswered);
      if (elAcc) elAcc.textContent = (stats.totalCorrect + stats.totalIncorrect) > 0 ? `${this.toPersianDigits(stats.accuracy)}٪` : '۰٪';
      if (elFlag) elFlag.textContent = this.toPersianDigits(stats.flaggedCount);
      if (elInc) elInc.textContent = this.toPersianDigits(stats.totalIncorrect);
      return stats;
    }

    async launchSmartReview() {
      let stats = this.computeStudentStats();
      if (stats.chaptersToLoadForReview && stats.chaptersToLoadForReview.length > 0 && window.QuizRegistry) {
        await Promise.all(stats.chaptersToLoadForReview.map(id => window.QuizRegistry.loadQuestions(id).catch(() => [])));
        stats = this.computeStudentStats();
      }

      const combinedMap = new Map();
      (stats.flaggedQuestions || []).forEach(q => combinedMap.set(q.globalId || `${q.chapterId}_${q.id}`, q));
      (stats.incorrectQuestions || []).forEach(q => combinedMap.set(q.globalId || `${q.chapterId}_${q.id}`, q));
      const questions = Array.from(combinedMap.values());

      if (questions.length === 0) {
        this.openReviewEmptyModal();
        return;
      }

      this.startCustomReviewQuiz(questions, `بانک هوشمند مرور شخصی (${this.toPersianDigits(questions.length)} سوال)`);
    }

    openReviewEmptyModal() {
      const modal = document.getElementById('reviewEmptyModal');
      if (modal) modal.style.display = 'flex';
    }

    closeReviewEmptyModal() {
      const modal = document.getElementById('reviewEmptyModal');
      if (modal) modal.style.display = 'none';
    }

    async startCustomReviewQuiz(questions, title = 'بانک هوشمند مرور شخصی') {
      try {
        const quizMeta = {
          id: 'smart-review',
          title: title,
          category: 'مرور هوشمند شخصی'
        };

        this.currentQuiz = quizMeta;
        this.mode = 'study';
        this.currentIndex = 0;
        this.activeTopic = 'all';

        this.allQuestions = [...questions];
        this.filteredQuestions = this.prepareQuestionsForSession(this.shuffleArray([...this.allQuestions]));
        this.answers = {};
        this.flags = new Set(this.allQuestions.map(q => q.id));
        this.isSubmitted = false;

        if (this.dom.hubView) this.dom.hubView.style.display = 'none';
        if (this.dom.courseView) this.dom.courseView.style.display = 'none';
        if (this.dom.scorecardView) this.dom.scorecardView.style.display = 'none';
        if (this.dom.activeView) this.dom.activeView.style.display = 'block';
        if (this.dom.courseFloatingActionBar) this.dom.courseFloatingActionBar.style.display = 'none';

        if (this.dom.activeQuizTitle) {
          this.dom.activeQuizTitle.textContent = quizMeta.title;
        }

        this.updateModePills();
        this.renderCurrentQuestion();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        console.error("Error starting custom review quiz:", err);
      }
    }

    isPracticeOnlyQuiz(quiz = this.currentQuiz) {
      return Boolean(quiz && (quiz.practiceOnly || quiz.isFlagshipRecalls || quiz.id === 'surgery-recent-recalls'));
    }

    isSequentialOnlyQuiz(quiz = this.currentQuiz) {
      return Boolean(quiz && (quiz.isSequentialOnly || quiz.isFlagshipRecalls || quiz.id === 'surgery-recent-recalls'));
    }

    generateFlagshipRecallsCardHtml(recallsQuiz, variant = 'hub') {
      if (!recallsQuiz) return '';
      const total = recallsQuiz.totalQuestions || 135;
      return `
        <div class="quiz-card quiz-card-flagship-recalls ${variant === 'course' ? 'is-course-spotlight' : ''}" data-quiz-id="${recallsQuiz.id}">
          <div class="flagship-recalls-body">
            <div class="quiz-card-header">
              <span class="quiz-card-category flagship-recalls-category">
                🔥 ویژه امتحان جراحی • فقط حالت تمرینی و درسنامه
              </span>
              <span class="quiz-card-badge flagship-recalls-badge">
                ${this.toPersianDigits(total)} سوال پرتکرار • مرور ترتیبی ۱ تا ${this.toPersianDigits(total)}
              </span>
            </div>
            <h3 class="quiz-card-title flagship-recalls-title">${recallsQuiz.title}</h3>
            <p class="quiz-card-desc flagship-recalls-desc">${recallsQuiz.description}</p>
            <div class="flagship-recalls-highlights">
              <span class="flagship-pill pill-emerald">✅ ۸۰ سوال چندگزینه‌ای (۲، ۳ و ۴ گزینه‌ای)</span>
              <span class="flagship-pill pill-indigo">✍️ ۵۵ سوال تشریحی کوتاه‌پاسخ + دکمه نمایش پاسخ</span>
              <span class="flagship-pill pill-crimson">⚠️ راستی‌آزمایی و اصلاح کلیدهای اشتباه دانشجویی</span>
              <span class="flagship-pill pill-amber">🔢 ترتیب استاندارد و پیوسته موضوعی (بدون بُرزدن)</span>
            </div>
          </div>
          <div class="flagship-recalls-actions">
            <div class="flagship-mode-note">فقط حالت آموزشی و درسنامه (آزمون رسمی غیرفعال برای حفظ ترتیب مباحث)</div>
            <button type="button" class="btn-flagship-recalls-cta" onclick="window.medicalQuiz.startQuiz('${recallsQuiz.id}', 'study', true)">
              <span>📖 شروع مرور ترتیبی سوالات و درسنامه‌ها</span>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <polyline points="15 18 9 12 15 6"></polyline>
              </svg>
            </button>
          </div>
        </div>
      `;
    }

    renderHub() {
      if (!this.dom.hubView) return;
      this.dom.hubView.style.display = 'block';
      if (this.dom.courseView) this.dom.courseView.style.display = 'none';
      if (this.dom.activeView) this.dom.activeView.style.display = 'none';
      if (this.dom.scorecardView) this.dom.scorecardView.style.display = 'none';

      // Compute once and update Student Performance Overview
      const stats = this.updateStudentPerformanceOverview();

      const quizzes = window.QuizRegistry ? window.QuizRegistry.getAllQuizzes() : [];
      if (!this.dom.quizzesGrid) return;

      const ncdQuiz = quizzes.find(q => q.id === 'ncd') || quizzes[0];

      const flaggedCountPersian = this.toPersianDigits(stats.flaggedCount);
      const incorrectCountPersian = this.toPersianDigits(stats.totalIncorrect);
      const totalReviewCount = stats.flaggedCount + stats.totalIncorrect;
      const totalReviewPersian = this.toPersianDigits(totalReviewCount);

      const ncdIndividual = (ncdQuiz && ncdQuiz.chapters && ncdQuiz.chapters.filter(c => !c.isAll)) || [];
      const ncdChaptersCount = ncdIndividual.length;

      const reviewCourseId = (this.currentQuiz && (this.currentQuiz.parentQuizId || this.currentQuiz.id)) || this.currentCourseId || '';
      const reviewHeaderTitle = reviewCourseId === 'surgery'
        ? 'پاسخ تشریحی، مستندات علمی و درسنامه بالینی لارنس'
        : reviewCourseId === 'demography'
          ? 'پاسخ تشریحی، منطق جمعیت‌شناختی و نکات امتحانی'
          : reviewCourseId === 'obgyn'
            ? 'پاسخ تشریحی، نکات بالینی و مرور امتحانی زنان و مامایی'
            : 'پاسخ تشریحی، مستندات علمی و نکات کلیدی';

      let html = '';

      // Card 1: NCD Question Bank
      if (ncdQuiz) {
        html += `
          <div class="quiz-card" data-quiz-id="${ncdQuiz.id}">
            <div>
              <div class="quiz-card-header">
                <span class="quiz-card-category" style="color: ${ncdQuiz.categoryColor || '#0284c7'}; background: ${ncdQuiz.categoryColor ? ncdQuiz.categoryColor + '18' : 'rgba(2, 132, 199, 0.1)'};">
                  ${ncdQuiz.category || 'بیماری‌های غیرواگیر'}
                </span>
                <span class="quiz-card-badge">${ncdQuiz.badge || `${ncdQuiz.totalQuestions} سوال`}</span>
              </div>
              <h3 class="quiz-card-title">${ncdQuiz.title}</h3>
              <p class="quiz-card-desc">${ncdQuiz.description}</p>
            </div>
            <div>
              <div class="quiz-card-meta">
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                  </svg>
                  <span>${ncdChaptersCount} سرفصل و مبحث آموزشی</span>
                </div>
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>حالت ۵تایی و شبیه‌ساز رسمی</span>
                </div>
              </div>
              <div>
                <button type="button" class="btn-open-course" onclick="window.medicalQuiz.openCourseTopics('${ncdQuiz.id}')">
                  <span>مشاهده سرفصل‌ها و ورود به آزمون</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // Card 2: General Surgery (Lawrence - جراحی جنرال لارنس)
      const surgQuiz = quizzes.find(q => q.id === 'surgery');
      if (surgQuiz) {
        const surgIndividual = (surgQuiz.chapters && surgQuiz.chapters.filter(c => !c.isAll)) || [];
        const surgChaptersCount = surgIndividual.length;
        const surgTotalQuestions = surgQuiz.totalQuestions || 0;
        const surgBadge = surgQuiz.badge || `${this.toPersianDigits(surgTotalQuestions)} سوال در ${this.toPersianDigits(surgChaptersCount)} مبحث`;

        html += `
          <div class="quiz-card quiz-card-surgery" data-quiz-id="${surgQuiz.id}">
            <div>
              <div class="quiz-card-header">
                <span class="quiz-card-category" style="color: #e11d48; background: rgba(225, 29, 72, 0.1);">
                  ${surgQuiz.category || 'جراحی جنرال لارنس'}
                </span>
                <span class="quiz-card-badge" style="background: rgba(225, 29, 72, 0.08); color: #e11d48; border-color: rgba(225, 29, 72, 0.25);">
                  ${this.toPersianDigits(surgBadge)}
                </span>
              </div>
              <h3 class="quiz-card-title">${surgQuiz.title}</h3>
              <p class="quiz-card-desc">${surgQuiz.description}</p>
            </div>
            <div>
              <div class="quiz-card-meta">
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2">
                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                  </svg>
                  <span>${this.toPersianDigits(surgChaptersCount)} فصل و مبحث جامع لارنس</span>
                </div>
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>حالت ۵تایی و شبیه‌ساز رسمی</span>
                </div>
              </div>
              <div>
                <button type="button" class="btn-open-course" style="background: linear-gradient(135deg, #e11d48, #be123c);" onclick="window.medicalQuiz.openCourseTopics('${surgQuiz.id}')">
                  <span>مشاهده سرفصل‌ها و ورود به آزمون جراحی</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // Card 2.2: OB/GYN (زنان و مامایی)
      const obgynQuiz = quizzes.find(q => q.id === 'obgyn');
      if (obgynQuiz) {
        const obgynIndividual = (obgynQuiz.chapters && obgynQuiz.chapters.filter(c => !c.isAll)) || [];
        const obgynChaptersCount = obgynIndividual.length;
        const obgynTotalQuestions = obgynQuiz.totalQuestions || 0;
        const obgynBadge = obgynQuiz.badge || `${this.toPersianDigits(obgynTotalQuestions)} سوال در ${this.toPersianDigits(obgynChaptersCount)} فصل`;

        html += `
          <div class="quiz-card quiz-card-obgyn" data-quiz-id="${obgynQuiz.id}">
            <div>
              <div class="quiz-card-header">
                <span class="quiz-card-category" style="color: #db2777; background: rgba(219, 39, 119, 0.12); display: inline-flex; align-items: center; gap: 6px;">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#db2777" stroke-width="2.2" aria-hidden="true">
                    <path d="M12 2a5 5 0 1 0 5 5 5 5 0 0 0-5-5z"></path>
                    <path d="M12 12v10M8 18h8"></path>
                  </svg>
                  <span>${obgynQuiz.category || 'زنان و زایمان'}</span>
                </span>
                <span class="quiz-card-badge" style="background: rgba(219, 39, 119, 0.08); color: #db2777; border-color: rgba(219, 39, 119, 0.25);">
                  ${this.toPersianDigits(obgynBadge)}
                </span>
              </div>
              <h3 class="quiz-card-title">${obgynQuiz.title}</h3>
              <p class="quiz-card-desc">${obgynQuiz.description}</p>
            </div>
            <div>
              <div class="quiz-card-meta">
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#db2777" stroke-width="2">
                    <path d="M12 2a5 5 0 1 0 5 5 5 5 0 0 0-5-5z"></path>
                    <path d="M12 12v10M8 18h8"></path>
                  </svg>
                  <span>${this.toPersianDigits(obgynChaptersCount)} فصل و مبحث امتحانی زنان و مامایی</span>
                </div>
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#db2777" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>حالت آموزشی و شبیه‌ساز رسمی</span>
                </div>
              </div>
              <div>
                <button type="button" class="btn-open-course" style="background: linear-gradient(135deg, #db2777, #be185d);" onclick="window.medicalQuiz.openCourseTopics('${obgynQuiz.id}')">
                  <span>مشاهده فصول و ورود به آزمون زنان و مامایی</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // Card 2.5: Demography (اصول جمعیت‌شناسی)
      const demoQuiz = quizzes.find(q => q.id === 'demography');
      if (demoQuiz) {
        const demoIndividual = (demoQuiz.chapters && demoQuiz.chapters.filter(c => !c.isAll)) || [];
        const demoChaptersCount = demoIndividual.length;
        const demoTotalQuestions = demoQuiz.totalQuestions || 0;
        const demoBadge = demoQuiz.badge || `${this.toPersianDigits(demoTotalQuestions)} سوال در ${this.toPersianDigits(demoChaptersCount)} مبحث`;

        html += `
          <div class="quiz-card quiz-card-demography" data-quiz-id="${demoQuiz.id}">
            <div>
              <div class="quiz-card-header">
                <span class="quiz-card-category" style="color: #0d9488; background: rgba(13, 148, 136, 0.12);">
                  ${demoQuiz.category || 'اصول جمعیت‌شناسی'}
                </span>
                <span class="quiz-card-badge" style="background: rgba(13, 148, 136, 0.08); color: #0d9488; border-color: rgba(13, 148, 136, 0.25);">
                  ${this.toPersianDigits(demoBadge)}
                </span>
              </div>
              <h3 class="quiz-card-title">${demoQuiz.title}</h3>
              <p class="quiz-card-desc">${demoQuiz.description}</p>
            </div>
            <div>
              <div class="quiz-card-meta">
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                  </svg>
                  <span>${this.toPersianDigits(demoChaptersCount)} فصل و مبحث اصول جمعیت‌شناسی</span>
                </div>
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>حالت آموزشی و شبیه‌ساز رسمی</span>
                </div>
              </div>
              <div>
                <button type="button" class="btn-open-course" style="background: linear-gradient(135deg, #0d9488, #0f766e);" onclick="window.medicalQuiz.openCourseTopics('${demoQuiz.id}')">
                  <span>مشاهده سرفصل‌ها و ورود به آزمون جمعیت‌شناسی</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // Card 2.7: Traditional Medicine (طب سنتی و ایرانی)
      const tradQuiz = quizzes.find(q => q.id === 'traditional-medicine');
      if (tradQuiz) {
        const tradIndividual = (tradQuiz.chapters && tradQuiz.chapters.filter(c => !c.isAll)) || [];
        const tradChaptersCount = tradIndividual.length;
        const tradTotalQuestions = tradQuiz.totalQuestions || 0;
        const tradBadge = tradQuiz.badge || `${this.toPersianDigits(tradTotalQuestions)} سوال در ${this.toPersianDigits(tradChaptersCount)} بخش`;

        html += `
          <div class="quiz-card quiz-card-traditional-medicine" data-quiz-id="${tradQuiz.id}">
            <div>
              <div class="quiz-card-header">
                <span class="quiz-card-category" style="color: #059669; background: rgba(5, 150, 105, 0.12); display: inline-flex; align-items: center; gap: 6px;">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path>
                    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path>
                  </svg>
                  <span>${tradQuiz.category || 'طب سنتی و ایرانی'}</span>
                </span>
                <span class="quiz-card-badge" style="background: rgba(5, 150, 105, 0.08); color: #059669; border-color: rgba(5, 150, 105, 0.25);">
                  ${this.toPersianDigits(tradBadge)}
                </span>
              </div>
              <h3 class="quiz-card-title">${tradQuiz.title}</h3>
              <p class="quiz-card-desc">${tradQuiz.description}</p>
            </div>
            <div>
              <div class="quiz-card-meta">
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path>
                    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path>
                  </svg>
                  <span>${this.toPersianDigits(tradChaptersCount)} بخش تمرینی و امتحانی • ${this.toPersianDigits(tradTotalQuestions)} سوال</span>
                </div>
                <div class="quiz-card-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>حالت آموزشی و شبیه‌ساز رسمی</span>
                </div>
              </div>
              <div>
                <button type="button" class="btn-open-course" style="background: linear-gradient(135deg, #059669, #047857);" onclick="window.medicalQuiz.openCourseTopics('${tradQuiz.id}')">
                  <span>مشاهده بخش‌ها و ورود به آزمون طب سنتی</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // Card 3: Smart Personal Review Bank (سوالات نشان‌شده و غلط‌ها)
      html += `
        <div class="quiz-card quiz-card-review" data-quiz-id="smart-review">
          <div>
            <div class="quiz-card-header">
              <span class="quiz-card-category" style="color: #d97706; background: rgba(217, 119, 6, 0.12);">
                مرور هوشمند شخصی
              </span>
              <span class="quiz-card-badge" style="background: rgba(217, 119, 6, 0.1); color: #d97706; border-color: rgba(217, 119, 6, 0.3);">
                ${totalReviewCount > 0 ? `${totalReviewPersian} سوال آماده مرور` : 'شخصی‌سازی شده'}
              </span>
            </div>
            <h3 class="quiz-card-title">بانک هوشمند مرور شخصی (سوالات نشان‌شده و غلط‌ها)</h3>
            <p class="quiz-card-desc">
              سامانه هوشمند بازآموزی بالینی؛ دسترسی متمرکز به سوالاتی که در جریان آزمون‌ها نشان‌کرده‌اید (⭐️) یا به آن‌ها پاسخ نادرست داده‌اید، جهت رفع خطاهای تشخیصی.
            </p>
          </div>
          <div>
            <div class="quiz-card-meta">
              <div class="quiz-card-meta-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#d97706" stroke-width="2.2">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                </svg>
                <span style="font-weight: 700;">${flaggedCountPersian} سوال نشان‌شده (⭐️ شک‌دار)</span>
              </div>
              <div class="quiz-card-meta-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2.2">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="15" y1="9" x2="9" y2="15"></line>
                  <line x1="9" y1="9" x2="15" y2="15"></line>
                </svg>
                <span style="font-weight: 700;">${incorrectCountPersian} پاسخ نادرست برای بازبینی</span>
              </div>
            </div>
            <div>
              <button type="button" class="btn-open-course" style="background: linear-gradient(135deg, #d97706, #b45309);" onclick="window.medicalQuiz.launchSmartReview()">
                <span>شروع جلسه مرور شخصی</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
              </button>
            </div>
          </div>
        </div>
      `;

      // Card 3: Radiology Clinical Cases Exam
      html += `
        <div class="quiz-card quiz-card-radiology" data-quiz-id="radiology-cases">
          <div>
            <div class="quiz-card-header">
              <span class="quiz-card-category" style="color: #0ea5e9; background: rgba(14, 165, 233, 0.12);">
                رادیولوژی بالینی
              </span>
              <span class="quiz-card-badge" style="background: rgba(14, 165, 233, 0.1); color: #0284c7; border-color: rgba(14, 165, 233, 0.3);">
                ۲۰ کیس تصویری
              </span>
            </div>
            <h3 class="quiz-card-title">آزمون کیس‌های بالینی رادیولوژی (۲۰ کیس تصویری)</h3>
            <p class="quiz-card-desc">
              آزمون تعاملی تفسیر گرافی‌های واقعی بالینی (ترومای اسکلتی، شکم حاد، CT مغز و مجاری ادراری) با قابلیت فعال‌سازی کادرهای تشخیصی پاتولوژی (Bounding Boxes).
            </p>
          </div>
          <div>
            <div class="quiz-card-meta">
              <div class="quiz-card-meta-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" stroke-width="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <circle cx="8.5" cy="8.5" r="1.5"></circle>
                  <polyline points="21 15 16 10 5 21"></polyline>
                </svg>
                <span>۲۰ کیس استاندارد همراه با کلیشه</span>
              </div>
              <div class="quiz-card-meta-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" stroke-width="2">
                  <polyline points="9 11 12 14 22 4"></polyline>
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                </svg>
                <span>کادرهای اختصاصی پاتولوژی و پاسخ تشریحی</span>
              </div>
            </div>
            <div>
              <a href="./radiology.html#rad-exam" class="btn-open-course" style="background: linear-gradient(135deg, #0ea5e9, #0284c7); text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px;">
                <span>ورود به آزمون رادیولوژی</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
              </a>
            </div>
          </div>
        </div>
      `;

      // Card 4: PMP Clinical Exam Simulator (Standard Peer Card)
      html += `
        <div class="quiz-card" data-quiz-id="pmp-simulator">
          <div>
            <div class="quiz-card-header">
              <span class="quiz-card-category" style="color: #4f46e5; background: rgba(79, 70, 229, 0.12);">
                شبیه‌ساز ایستگاه بالینی
              </span>
              <span class="quiz-card-badge" style="background: rgba(79, 70, 229, 0.1); color: #4f46e5; border-color: rgba(79, 70, 229, 0.3);">
                ۴۶ کیس • ۱۰۰ مرحله
              </span>
            </div>
            <h3 class="quiz-card-title">شبیه‌ساز آزمون PMP و کیس‌های بالینی جراحی</h3>
            <p class="quiz-card-desc">
              شبیه‌ساز تعاملی مدیریت مرحله‌ای بیمار (Patient Management Problem) با نمره‌دهی استاندارد + / −، تصاویر تشخیصی و تحلیل خطاهای بالینی.
            </p>
          </div>
          <div>
            <div class="quiz-card-meta">
              <div class="quiz-card-meta-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="2">
                  <rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line>
                </svg>
                <span>۴۶ سناریوی مرحله‌به‌مرحله جراحی</span>
              </div>
            </div>
            <div>
              <a href="./pmp-exam.html" class="btn-open-course" style="background: linear-gradient(135deg, #4f46e5, #0d9488); text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px;">
                <span>ورود به شبیه‌ساز PMP</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
              </a>
            </div>
          </div>
        </div>
      `;

      this.dom.quizzesGrid.innerHTML = html;
    }

    /* ==========================================================================
       VIEW 1.5: COURSE TOPICS VIEW (صفحه اختصاصی مباحث درس با فیلتر بالا)
       ========================================================================== */
    openCourseTopics(courseId = 'ncd') {
      if (courseId === 'surgery-recent-recalls') {
        this.startQuiz('surgery-recent-recalls', 'study', true);
        return;
      }
      const course = window.QuizRegistry.getQuizById(courseId);
      if (!course) return;

      this.currentCourseId = courseId;
      const individual = (course.chapters && course.chapters.filter(c => !c.isAll && !c.practiceOnly)) || [];
      // Select all standard chapters by default
      this.selectedChapterIds = new Set(individual.map(c => c.id));
      this.selectedCourseMode = 'study';

      if (this.dom.hubView) this.dom.hubView.style.display = 'none';
      if (this.dom.activeView) this.dom.activeView.style.display = 'none';
      if (this.dom.scorecardView) this.dom.scorecardView.style.display = 'none';
      if (this.dom.courseView) this.dom.courseView.style.display = 'block';

      // Meta & Header
      if (this.dom.courseCategoryBadge) this.dom.courseCategoryBadge.textContent = course.category || 'بیماری‌های غیرواگیر';
      if (this.dom.courseTotalBadge) this.dom.courseTotalBadge.textContent = course.badge || `${course.totalQuestions} سوال`;
      if (this.dom.courseTitle) this.dom.courseTitle.textContent = course.title;
      if (this.dom.courseDesc) this.dom.courseDesc.textContent = course.description;

      // Clear temporary flagship promo spotlight (recent recalls now lives neatly inside Surgery chapters)
      const spotlightEl = this.dom.courseFlagshipSpotlight || document.getElementById('courseFlagshipSpotlight');
      if (spotlightEl) {
        spotlightEl.innerHTML = '';
      }

      // Populate Chapters Grid
      this.renderCourseChaptersGrid(course);

      // Populate Dropdown
      this.renderCourseTopicDropdown(course);

      // Update Filter Bar Controls (mode, shuffle order, button text)
      this.updateShuffleOrderUi();
      this.updateCourseFilterBar();

      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    renderCourseChaptersGrid(course) {
      if (!this.dom.courseChaptersGrid || !course.chapters) return;
      const chapters = course.chapters.filter(c => !c.isAll);
      const statsCache = this.getStatsCache();

      this.dom.courseChaptersGrid.innerHTML = chapters.map((ch, idx) => {
        const questions = (window.QuizRegistry && window.QuizRegistry.questionsCache && window.QuizRegistry.questionsCache.get(ch.id)) ||
          (Array.isArray(ch.fallbackQuestions) && ch.fallbackQuestions.length > 0 ? ch.fallbackQuestions : []);
        const totalChQuestions = ch.totalQuestions || questions.length || 0;

        const chAnswers = this.loadStoredAnswers(ch.id);
        const globalAnswers = this.loadStoredAnswers(course.id || 'ncd');
        const allAnswers = this.loadStoredAnswers(`${course.id || 'ncd'}-all`);

        let answeredCount = 0;
        let correctCount = 0;

        if (questions.length > 0) {
          questions.forEach(q => {
            const qKey = q.globalId || `${ch.id}_${q.id}`;
            const isPrefixedId = typeof q.id === 'string' && (q.id.startsWith('surg_') || q.id.startsWith('demo_') || q.id.startsWith('ncd_') || q.id.startsWith('rad_') || q.id.startsWith('trad_') || q.id.startsWith('obgyn'));
            const ans = chAnswers[qKey] ?? chAnswers[q.id] ?? chAnswers[String(q.id)] ??
                        globalAnswers[qKey] ?? (isPrefixedId ? globalAnswers[q.id] : undefined) ??
                        allAnswers[qKey] ?? (isPrefixedId ? allAnswers[q.id] : undefined);
            if (ans !== undefined && ans !== null) {
              answeredCount++;
              if (ans === q.correct_answer) correctCount++;
            }
          });
        } else if (statsCache[ch.id]) {
          answeredCount = statsCache[ch.id].answered || 0;
          correctCount = statsCache[ch.id].correct || 0;
        } else {
          answeredCount = Object.keys(chAnswers).length;
        }

        const accuracy = (answeredCount > 0 && correctCount > 0) ? Math.round((correctCount / answeredCount) * 100) : 0;
        const progressPercent = totalChQuestions > 0 ? Math.min(100, Math.round((answeredCount / totalChQuestions) * 100)) : 0;
        const isSelected = this.selectedChapterIds.has(ch.id);
        const isSpecial = !!ch.isSpecialExam;
        const isPracticeOnly = !!ch.practiceOnly;

        return `
          <div class="chapter-card ${isSpecial ? 'is-special-exam' : ''}" data-chapter-id="${ch.id}">
            <div>
              ${isSpecial ? `
                <div class="special-exam-ribbon">
                  <span>⭐ سوالات تالیف کلاسی (احتمال بالای آزمون)</span>
                </div>
              ` : ''}
              <div class="chapter-card-header">
                <span class="chapter-card-num ${isSpecial ? 'is-special-num' : ''}">${isSpecial ? `★ منتخب امتحانی ${idx + 1}` : (isPracticeOnly ? 'بانک تمرینی' : `مبحث ${idx + 1}`)}</span>
                ${!isPracticeOnly ? `
                  <button type="button" class="chapter-select-pill ${isSelected ? 'is-selected' : ''}" 
                          onclick="window.medicalQuiz.toggleCourseTopic('${ch.id}')" 
                          title="${isSelected ? 'کلیک کنید تا از آزمون ترکیبی خارج شود' : 'کلیک کنید تا به آزمون ترکیبی افزوده شود'}">
                    <span class="item-checkbox" style="width: 14px; height: 14px; min-width: 14px; border-radius: 3px; font-size: 10px;">
                      ${isSelected ? '✓' : ''}
                    </span>
                    <span>${isSelected ? 'انتخاب‌شده' : 'افزودن به آزمون'}</span>
                  </button>
                ` : ''}
                <span class="chapter-card-badge">${ch.badge || `${ch.totalQuestions} سوال`}</span>
              </div>
              <h4 class="chapter-card-title">${ch.title}</h4>
              <p class="chapter-card-desc">${ch.description || (ch.shortTitle ? `مجموعه سوالات استاندارد مبحث «${ch.shortTitle}» با تحلیل دام‌های گزینه‌ها.` : 'تحلیل جامع بر اساس گایدلاین‌های کشوری')}</p>
            </div>
            <div>
              <div class="chapter-card-meta">
                <span>⏱️ زمان تخمینی: ${ch.estimatedMinutes || 25} دقیقه</span>
                ${answeredCount > 0 
                  ? `<span class="chapter-mastery-pill" style="color: ${accuracy >= 70 ? '#059669' : (accuracy >= 40 ? '#0284c7' : '#d97706')}; background: ${accuracy >= 70 ? 'rgba(5, 150, 105, 0.1)' : (accuracy >= 40 ? 'rgba(2, 132, 199, 0.1)' : 'rgba(217, 119, 6, 0.1)')};">
                       ✓ ${this.toPersianDigits(answeredCount)} از ${this.toPersianDigits(totalChQuestions)} پاسخ داده شده${correctCount > 0 ? ` (${this.toPersianDigits(accuracy)}٪ دقت)` : ''}
                     </span>`
                  : `<span class="chapter-mastery-pill is-unstarted">شروع نشده (۰ از ${this.toPersianDigits(totalChQuestions)})</span>`
                }
              </div>
              <div class="chapter-card-buttons">
                ${isPracticeOnly ? `
                  <button type="button" class="btn-mode-study" style="grid-column: 1 / -1;" onclick="window.medicalQuiz.startSingleChapterQuiz('${ch.id}', 'study')" title="مرور ترتیبی سوالات و پاسخ تشریحی">
                    <span>📖 شروع مرور ترتیبی (آموزشی)</span>
                  </button>
                ` : `
                  <button type="button" class="btn-mode-study" onclick="window.medicalQuiz.startSingleChapterQuiz('${ch.id}', 'study')" title="مطالعه آموزشی این مبحث">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                    </svg>
                    <span>${this.shuffleOrder ? 'آموزشی (تصادفی)' : 'آموزشی (ترتیبی)'}</span>
                  </button>
                  <button type="button" class="btn-mode-exam" onclick="window.medicalQuiz.startSingleChapterQuiz('${ch.id}', 'exam')" title="شبیه‌ساز آزمون فقط این مبحث">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                    </svg>
                    <span>شبیه‌ساز آزمون</span>
                  </button>
                `}
              </div>
            </div>

            <!-- Topic Mastery Progress Track -->
            <div class="topic-mastery-progress-track" title="میزان پیشرفت پاسخ‌دهی به این مبحث: ${progressPercent}٪">
              <div class="topic-mastery-progress-fill" style="width: ${progressPercent}%; background: ${accuracy >= 70 ? '#059669' : (accuracy >= 40 ? '#0284c7' : '#d97706')};"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    renderCourseTopicDropdown(course) {
      if (!this.dom.courseDropdownList || !course.chapters) return;
      const individual = course.chapters.filter(c => !c.isAll && !c.practiceOnly);
      const isAllSelected = individual.length > 0 && individual.every(c => this.selectedChapterIds.has(c.id));
      const totalQuestions = individual.reduce((sum, c) => sum + (c.totalQuestions || 0), 0);

      let listHtml = `
        <button type="button" class="course-dropdown-item ${isAllSelected ? 'is-selected' : ''}" 
                data-topic-id="all" 
                data-search-text="همه مباحث آزمون جامع کل سوالات"
                onclick="window.medicalQuiz.toggleAllCourseTopics(event)">
          <div class="item-content">
            <span class="item-checkbox">${isAllSelected ? '✓' : ''}</span>
            <span style="font-weight: 800;">همه مباحث (آزمون جامع)</span>
          </div>
          <span class="item-badge">${totalQuestions} سوال</span>
        </button>
      `;

      individual.forEach(ch => {
        const isSelected = this.selectedChapterIds.has(ch.id);
        const isSpecial = !!ch.isSpecialExam;
        listHtml += `
          <button type="button" class="course-dropdown-item ${isSelected ? 'is-selected' : ''} ${isSpecial ? 'is-special-item' : ''}" 
                  data-topic-id="${ch.id}" 
                  data-search-text="${this.escapeHtml((isSpecial ? 'منتخب امتحانی تالیف دانشجویان ' : '') + ch.title + ' ' + (ch.shortTitle || ''))}"
                  onclick="window.medicalQuiz.toggleCourseTopic('${ch.id}', event)">
            <div class="item-content">
              <span class="item-checkbox">${isSelected ? '✓' : ''}</span>
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${ch.title}</span>
            </div>
            <span class="item-badge">${ch.badge || `${ch.totalQuestions} سوال`}</span>
          </button>
        `;
      });

      this.dom.courseDropdownList.innerHTML = listHtml;
    }

    toggleCourseTopic(chapterId, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (this.selectedChapterIds.has(chapterId)) {
        this.selectedChapterIds.delete(chapterId);
      } else {
        this.selectedChapterIds.add(chapterId);
      }
      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      if (course) {
        this.renderCourseTopicDropdown(course);
        this.renderCourseChaptersGrid(course);
      }
      this.updateCourseFilterBar();
    }

    toggleAllCourseTopics(event) {
      if (event && event.stopPropagation) event.stopPropagation();
      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      if (!course || !course.chapters) return;
      const individual = course.chapters.filter(c => !c.isAll && !c.practiceOnly);
      const isAllSelected = individual.every(c => this.selectedChapterIds.has(c.id));

      if (isAllSelected) {
        this.selectedChapterIds.clear();
      } else {
        individual.forEach(c => this.selectedChapterIds.add(c.id));
      }
      this.renderCourseTopicDropdown(course);
      this.renderCourseChaptersGrid(course);
      this.updateCourseFilterBar();
    }

    selectAllCourseTopics(event) {
      if (event && event.stopPropagation) event.stopPropagation();
      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      if (!course || !course.chapters) return;
      const individual = course.chapters.filter(c => !c.isAll && !c.practiceOnly);
      individual.forEach(c => this.selectedChapterIds.add(c.id));
      this.renderCourseTopicDropdown(course);
      this.renderCourseChaptersGrid(course);
      this.updateCourseFilterBar();
    }

    clearAllCourseTopics(event) {
      if (event && event.stopPropagation) event.stopPropagation();
      this.selectedChapterIds.clear();
      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      if (course) {
        this.renderCourseTopicDropdown(course);
        this.renderCourseChaptersGrid(course);
      }
      this.updateCourseFilterBar();
    }

    setCourseMode(mode) {
      this.selectedCourseMode = mode;
      this.updateCourseFilterBar();
    }

    updateCourseFilterBar() {
      if (this.dom.courseModeStudy && this.dom.courseModeExam) {
        if (this.selectedCourseMode === 'study') {
          this.dom.courseModeStudy.classList.add('is-active-study');
          this.dom.courseModeExam.classList.remove('is-active-exam');
        } else {
          this.dom.courseModeStudy.classList.remove('is-active-study');
          this.dom.courseModeExam.classList.add('is-active-exam');
        }
      }

      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      const individual = (course && course.chapters && course.chapters.filter(c => !c.isAll && !c.practiceOnly)) || [];
      const totalPossible = individual.length;
      const selectedCount = this.selectedChapterIds.size;

      let totalSelectedQuestions = 0;
      let singleSelectedChapter = null;
      individual.forEach(ch => {
        if (this.selectedChapterIds.has(ch.id)) {
          totalSelectedQuestions += (ch.totalQuestions || 0);
          singleSelectedChapter = ch;
        }
      });

      if (this.dom.courseDropdownSelectedText) {
        if (selectedCount === 0) {
          this.dom.courseDropdownSelectedText.textContent = 'هیچ مبحثی انتخاب نشده (لطفاً انتخاب کنید)';
        } else if (selectedCount === totalPossible) {
          this.dom.courseDropdownSelectedText.textContent = `همه ${totalPossible} مبحث (آزمون جامع - ${totalSelectedQuestions} سوال)`;
        } else if (selectedCount === 1 && singleSelectedChapter) {
          this.dom.courseDropdownSelectedText.textContent = `${singleSelectedChapter.title} (${singleSelectedChapter.totalQuestions} سوال)`;
        } else {
          this.dom.courseDropdownSelectedText.textContent = `${selectedCount} مبحث انتخابی (${totalSelectedQuestions} سوال)`;
        }
      }

      if (this.dom.btnStartConfiguredText) {
        if (selectedCount === 0) {
          this.dom.btnStartConfiguredText.textContent = 'لطفاً حداقل یک مبحث را انتخاب کنید';
        } else if (this.selectedCourseMode === 'study') {
          this.dom.btnStartConfiguredText.textContent = `شروع حالت آموزشی (${totalSelectedQuestions} سوال • ${this.shuffleOrder ? 'چیدمان تصادفی' : 'ترتیب ۱ تا آخر'})`;
          if (this.dom.btnStartConfiguredQuiz) {
            this.dom.btnStartConfiguredQuiz.classList.remove('is-exam-mode');
          }
        } else {
          this.dom.btnStartConfiguredText.textContent = `شروع شبیه‌ساز آزمون رسمی (${totalSelectedQuestions} سوال)`;
          if (this.dom.btnStartConfiguredQuiz) {
            this.dom.btnStartConfiguredQuiz.classList.add('is-exam-mode');
          }
        }
      }

      // Sticky Floating Bottom Multi-Select Action Bar
      const floatingBar = this.dom.courseFloatingActionBar || document.getElementById('courseFloatingActionBar');
      const floatingText = this.dom.floatingSelectedText || document.getElementById('floatingSelectedText');
      if (floatingBar) {
        if (this.dom.courseView && this.dom.courseView.style.display !== 'none' && selectedCount > 0) {
          floatingBar.style.display = 'block';
          if (floatingText) {
            floatingText.textContent = `${this.toPersianDigits(selectedCount)} مبحث انتخاب شده (${this.toPersianDigits(totalSelectedQuestions)} سوال)`;
          }
        } else {
          floatingBar.style.display = 'none';
        }
      }
    }

    startFloatingQuiz(mode = 'study') {
      this.selectedCourseMode = mode;
      this.startConfiguredCourseQuiz();
    }

    toggleCourseDropdown() {
      if (!this.dom.courseDropdownMenu || !this.dom.courseDropdownTrigger) return;
      const isOpen = this.dom.courseDropdownMenu.style.display === 'block';
      if (isOpen) {
        this.closeCourseDropdown();
      } else {
        this.dom.courseDropdownMenu.style.display = 'block';
        this.dom.courseDropdownTrigger.classList.add('is-open');
        this.dom.courseDropdownTrigger.setAttribute('aria-expanded', 'true');
        if (this.dom.courseTopicSearchInput) {
          this.dom.courseTopicSearchInput.value = '';
          this.filterCourseDropdown('');
          setTimeout(() => this.dom.courseTopicSearchInput.focus(), 60);
        }
      }
    }

    closeCourseDropdown() {
      if (this.dom.courseDropdownMenu) this.dom.courseDropdownMenu.style.display = 'none';
      if (this.dom.courseDropdownTrigger) {
        this.dom.courseDropdownTrigger.classList.remove('is-open');
        this.dom.courseDropdownTrigger.setAttribute('aria-expanded', 'false');
      }
    }

    filterCourseDropdown(query) {
      if (!this.dom.courseDropdownList) return;
      const qNorm = (query || '').trim().toLowerCase();
      const items = this.dom.courseDropdownList.querySelectorAll('.course-dropdown-item');
      items.forEach(item => {
        const text = (item.getAttribute('data-search-text') || '').toLowerCase();
        item.style.display = text.includes(qNorm) ? 'flex' : 'none';
      });
    }

    startSingleChapterQuiz(chapterId, mode = 'study') {
      this.startQuiz(chapterId, mode, true);
    }

    startConfiguredCourseQuiz() {
      if (this.selectedChapterIds.size === 0) {
        alert("لطفاً حداقل یک مبحث را برای شروع آزمون انتخاب کنید.");
        return;
      }
      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      const individual = (course && course.chapters && course.chapters.filter(c => !c.isAll && !c.practiceOnly)) || [];
      const isAllSelected = individual.length > 0 && individual.every(c => this.selectedChapterIds.has(c.id));

      if (isAllSelected) {
        this.startQuiz(`${this.currentCourseId}-all`, this.selectedCourseMode, true);
      } else {
        const selectedList = Array.from(this.selectedChapterIds);
        this.startQuiz(selectedList, this.selectedCourseMode, true);
      }
    }

    returnToCourseView() {
      if (this.currentQuiz && this.currentQuiz.id === 'smart-review') {
        this.returnToHub();
        return;
      }

      if (this.timerInterval) {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
      }
      this.saveState();

      if (this.dom.activeView) this.dom.activeView.style.display = 'none';
      if (this.dom.scorecardView) this.dom.scorecardView.style.display = 'none';
      if (this.dom.hubView) this.dom.hubView.style.display = 'none';
      
      this.openCourseTopics(this.currentCourseId || 'ncd');

      window.history.pushState({}, '', window.location.pathname);
    }

    /* ==========================================================================
       START QUIZ & RANDOM QUESTION ORDER ENGINE (حالت مطالعه با چیدمان تصادفی)
       ========================================================================== */
    getQuestionKey(q) {
      if (!q) return '';
      if (q.globalId) return String(q.globalId);
      const idStr = String(q.id || '');
      if (idStr.startsWith('surg_') || idStr.startsWith('ncd_') || idStr.startsWith('rad_') || idStr.startsWith('demo_') || idStr.startsWith('trad_') || idStr.startsWith('obgyn')) {
        return idStr;
      }
      const chap = q.chapterId || (this.currentQuiz && this.currentQuiz.id) || 'global';
      return `${chap}_${idStr}`;
    }

    shuffleArray(arr) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    hasExplanationContent(question) {
      if (!question || typeof question !== 'object') return false;
      if (typeof question.explanation === 'string' && question.explanation.trim().length > 0) return true;
      if (typeof question.correct_answer_text === 'string' && question.correct_answer_text.trim().length > 0) return true;
      if (typeof question.key_verification === 'string' && question.key_verification.trim().length > 0) return true;
      if (Array.isArray(question.options) && question.options.some(o => o && typeof o.explanation === 'string' && o.explanation.trim().length > 0)) {
        return true;
      }
      const de = question.detailed_explanation;
      if (de && typeof de === 'object') {
        if (typeof de.rationale === 'string' && de.rationale.trim().length > 0) return true;
        if (typeof de.reminder === 'string' && de.reminder.trim().length > 0) return true;
        if (typeof de.distractors_markdown === 'string' && de.distractors_markdown.trim().length > 0) return true;
        if (typeof de.mini_lesson === 'string' && de.mini_lesson.trim().length > 0) return true;
        if (typeof de.lawrence_lesson === 'string' && de.lawrence_lesson.trim().length > 0) return true;
        const dists = this.getDistractorsList(de.distractors_correction);
        if (dists.some(d => d && typeof d.text === 'string' && d.text.trim().length > 0)) return true;
      }
      return false;
    }

    loadShufflePreference() {
      try {
        const stored = localStorage.getItem('med_quiz_shuffle_order');
        if (stored === 'false') return false;
        if (stored === 'true') return true;
      } catch (e) {}
      return true;
    }

    saveShufflePreference() {
      try {
        localStorage.setItem('med_quiz_shuffle_order', this.shuffleOrder ? 'true' : 'false');
      } catch (e) {}
    }

    isShufflingActive(quiz = this.currentQuiz) {
      return this.mode === 'study' && !this.isSequentialOnlyQuiz(quiz) && this.shuffleOrder;
    }

    updateShuffleOrderUi() {
      if (this.dom.courseOrderSequential && this.dom.courseOrderShuffled) {
        this.dom.courseOrderSequential.classList.toggle('is-active-study', !this.shuffleOrder);
        this.dom.courseOrderShuffled.classList.toggle('is-active-study', this.shuffleOrder);
      }
      if (this.dom.btnToggleShuffleOrder) {
        this.dom.btnToggleShuffleOrder.classList.toggle('is-sequential-active', !this.shuffleOrder);
        this.dom.btnToggleShuffleOrder.innerHTML = this.shuffleOrder
          ? '<span>🔀 ترتیب: تصادفی (خاموش کردن بُر)</span>'
          : '<span>🔢 ترتیب: ۱ تا آخر (بُرزدن: خاموش)</span>';
      }
    }

    setShuffleOrder(enabled) {
      this.shuffleOrder = Boolean(enabled);
      this.saveShufflePreference();
      this.updateShuffleOrderUi();
      const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
      if (course && this.dom.courseView && this.dom.courseView.style.display !== 'none') {
        this.renderCourseChaptersGrid(course);
        this.updateCourseFilterBar();
      }
      if (this.dom.activeView && this.dom.activeView.style.display !== 'none' && Array.isArray(this.allQuestions) && this.allQuestions.length > 0 && this.mode === 'study' && !this.isSequentialOnlyQuiz()) {
        const curQ = this.filteredQuestions && this.filteredQuestions[this.currentIndex];
        const curKey = curQ ? this.getQuestionKey(curQ) : null;
        this.filteredQuestions = this.isShufflingActive()
          ? this.prepareQuestionsForSession(this.shuffleArray([...this.allQuestions]))
          : this.prepareQuestionsForSession([...this.allQuestions]);
        const foundIdx = curKey ? this.filteredQuestions.findIndex(item => this.getQuestionKey(item) === curKey) : -1;
        this.currentIndex = foundIdx >= 0 ? foundIdx : 0;
        this.renderCurrentQuestion();
      }
    }

    toggleShuffleOrder() {
      this.setShuffleOrder(!this.shuffleOrder);
    }

    canShuffleOptions(question) {
      if (!question || !Array.isArray(question.options) || question.options.length < 2) return false;
      const normalizeFa = (s) => this.persianToEnglishDigits(String(s || ''))
        .replace(/ي/g, 'ی')
        .replace(/ك/g, 'ک')
        .replace(/\u200c/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const combined = normalizeFa([question.stem || '', ...question.options.map(o => (o && o.text) || '')].join(' | '));
      const positionDependentPatterns = [
        /همه\s*موارد/,
        /تمامی\s*موارد/,
        /کلیه\s*موارد/,
        /همه\s*گزینه/,
        /هیچ\s*کدام/,
        /هیچ\s*یک/,
        /(?:موارد|گزینه(?:\s*های)?)\s*(?:بالا|فوق|قبلی|ذکر\s*شده)/,
        /(?:^|[\s،,\(])(?:الف|ب|ج|د)\s+و\s+(?:الف|ب|ج|د)(?:$|[\s،,\.\)])/,
        /گزینه(?:\s*های)?\s*[1-4a-dA-D]\s*و\s*[1-4a-dA-D]/,
        /هر\s*دو\s*(?:مورد|گزینه)/
      ];

      return !positionDependentPatterns.some(re => re.test(combined));
    }

    prepareQuestionsForSession(questions) {
      if (!Array.isArray(questions)) return [];
      if (!this.isShufflingActive()) return questions;
      return questions.map(q => {
        if (!q || this.hasExplanationContent(q) || !this.canShuffleOptions(q)) {
          return q;
        }
        return {
          ...q,
          options: this.shuffleArray(q.options),
          _optionsShuffled: true
        };
      });
    }

    shuffleCurrentQuestions() {
      if (!this.isShufflingActive()) return;
      if (!this.allQuestions || this.allQuestions.length === 0) return;
      this.filteredQuestions = this.prepareQuestionsForSession(this.shuffleArray([...this.allQuestions]));
      this.currentIndex = 0;
      this.answers = {};
      this.flags = new Set();
      this.strikes = {};
      this.isSubmitted = false;
      this.pacingSeconds = 0;
      this.questionPacingMap = {};
      this.renderCurrentQuestion();
      if (this.dom.explanationCard) this.dom.explanationCard.style.display = 'none';
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }

    loadNextRandomBatch() {
      this.shuffleCurrentQuestions();
    }

    async startQuiz(quizId, initialMode = 'study', isFreshSession = false) {
      try {
        let quizMeta = null;
        if (typeof quizId === 'string') {
          quizMeta = window.QuizRegistry.getQuizById(quizId);
        } else if (Array.isArray(quizId)) {
          const course = window.QuizRegistry.getQuizById(this.currentCourseId || 'ncd');
          quizMeta = {
            id: quizId.join(','),
            title: quizId.length === 1 && course && course.chapters
              ? (course.chapters.find(c => c.id === quizId[0]) || {}).title || 'آزمون مبحث انتخابی'
              : `آزمون مباحث ترکیبی انتخابی (${quizId.length} مبحث)`,
            category: (course && course.category) || 'بیماری‌های غیرواگیر'
          };
        }

        if (!quizMeta) {
          quizMeta = { id: 'custom-quiz', title: 'آزمون تخصصی', category: 'بیماری‌های غیرواگیر' };
        }

        const isPractice = this.isPracticeOnlyQuiz(quizMeta);
        const isSequential = this.isSequentialOnlyQuiz(quizMeta);

        this.currentQuiz = quizMeta;
        if (quizMeta.parentQuizId) this.currentCourseId = quizMeta.parentQuizId;
        this.mode = isPractice ? 'study' : initialMode;
        this.currentIndex = 0;
        this.activeTopic = 'all';

        // Load Questions via Registry
        this.allQuestions = await window.QuizRegistry.loadQuestions(quizId);
        if (!this.allQuestions || this.allQuestions.length === 0) {
          alert("هنوز سوالی برای این آزمون بارگذاری نشده است. به محض ارسال فایل سوالات، در این بخش قرار خواهد گرفت.");
          return;
        }

        // Clean session initialization for Study Mode or fresh runs (ensures 0 pre-answered questions)
        if (this.mode === 'study' || isFreshSession) {
          this.answers = {};
          this.flags = new Set();
          this.strikes = {};
          this.isSubmitted = false;
          this.timerSeconds = 0;
          this.pacingSeconds = 0;
          this.questionPacingMap = {};
          const qIdStr = typeof quizId === 'string' ? quizId : (Array.isArray(quizId) ? quizId.join(',') : '');
          if (qIdStr) {
            try {
              localStorage.removeItem(`med_quiz_answers_${qIdStr}`);
              localStorage.removeItem(`med_quiz_flags_${qIdStr}`);
              localStorage.removeItem(`med_quiz_submitted_${qIdStr}`);
              localStorage.removeItem(`med_quiz_time_${qIdStr}`);
            } catch (e) {}
          }
        } else {
          // Restore state from LocalStorage for resuming exam session
          this.restoreState();
        }

        if (this.isShufflingActive(quizMeta)) {
          // Shuffle all questions in randomized order across selected topics!
          this.filteredQuestions = this.prepareQuestionsForSession(this.shuffleArray([...this.allQuestions]));
          this.currentIndex = 0;
        } else {
          // Strict 1-to-N sequential order preserved
          this.filteredQuestions = this.prepareQuestionsForSession([...this.allQuestions]);
          this.currentIndex = 0;
        }

        // If exam was already submitted, restore Scorecard directly
        if (this.isSubmitted && this.mode === 'exam') {
          this.renderScorecard();
          return;
        }

        // Switch Views
        if (this.dom.hubView) this.dom.hubView.style.display = 'none';
        if (this.dom.courseView) this.dom.courseView.style.display = 'none';
        if (this.dom.scorecardView) this.dom.scorecardView.style.display = 'none';
        if (this.dom.activeView) this.dom.activeView.style.display = 'block';
        if (this.dom.courseFloatingActionBar) this.dom.courseFloatingActionBar.style.display = 'none';

        // Setup UI
        this.updateHeaderMeta();
        this.updateModePills();
        this.startTimerIfNeeded();

        // Render current question
        this.renderCurrentQuestion();

        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Update URL without reload
        const qParam = Array.isArray(quizId) ? quizId.join(',') : quizId;
        const newUrl = `${window.location.pathname}?quiz=${qParam}&mode=${this.mode}`;
        window.history.pushState({ path: newUrl }, '', newUrl);

      } catch (err) {
        console.error(err);
        alert(`خطا در باز کردن آزمون: ${err.message}`);
      }
    }

    /* ==========================================================================
       VIEW 2: QUESTION RENDERING & INTERACTIONS
       ========================================================================== */
    renderFigureHtml(imgObj, fallbackAlt, extraClass = '') {
      if (!imgObj || !imgObj.src) return '';
      const src = String(imgObj.src || '').trim();
      if (!src) return '';
      const alt = String(imgObj.alt || fallbackAlt || 'تصویر آموزشی').trim();
      const caption = String(imgObj.caption || '').trim();
      const figCls = extraClass ? `quiz-stem-figure ${extraClass}` : 'quiz-stem-figure';
      return `
        <figure class="${figCls}">
          <div class="quiz-stem-img-frame">
            <img src="${this.escapeHtml(src)}" alt="${this.escapeHtml(alt)}" loading="lazy" decoding="async" class="quiz-stem-img">
          </div>
          ${caption ? `<figcaption class="quiz-stem-caption">${this.escapeHtml(caption)}</figcaption>` : ''}
        </figure>
      `;
    }

    renderStemImageHtml(q) {
      if (!q || !q.stem_image) return '';
      return this.renderFigureHtml(q.stem_image, `تصویر سوال ${q.number || ''}`);
    }

    renderExplanationImagesHtml(exp, qNum) {
      if (!exp || !Array.isArray(exp.explanation_images) || exp.explanation_images.length === 0) return '';
      const figuresHtml = exp.explanation_images
        .map((img, idx) => this.renderFigureHtml(
          img,
          `تصویر پاسخنامه سوال ${qNum || ''} (${idx + 1})`,
          'exp-explanation-figure'
        ))
        .filter(Boolean)
        .join('');
      return figuresHtml ? `<div class="exp-media-gallery">${figuresHtml}</div>` : '';
    }

    renderCurrentQuestion() {
      if (this.filteredQuestions.length === 0) {
        this.dom.questionStem.textContent = "هیچ سوالی با این فیلتر یافت نشد.";
        if (this.dom.questionStemMedia) {
          this.dom.questionStemMedia.innerHTML = "";
          this.dom.questionStemMedia.style.display = "none";
        }
        this.dom.optionsList.innerHTML = "";
        this.dom.explanationCard.style.display = "none";
        return;
      }

      const q = this.filteredQuestions[this.currentIndex];
      const qKey = this.getQuestionKey(q);
      const isAnswered = this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
      const selectedKey = this.answers[qKey] || (q.id && this.answers[q.id]);
      const isFlagged = this.flags.has(qKey) || (q.id && this.flags.has(q.id));
      const isSequential = this.isSequentialOnlyQuiz();
      const optsArray = Array.isArray(q.options) ? q.options : [];
      const isShortAnswer = Boolean(q.is_short_answer || optsArray.length === 0);

      // Meta & Header
      if (this.dom.questionCounter) {
        if (isSequential || (this.mode === 'study' && !this.shuffleOrder)) {
          const dispNum = q.number || (this.currentIndex + 1);
          this.dom.questionCounter.textContent = `سوال ${this.toPersianDigits(dispNum)} از ${this.toPersianDigits(this.filteredQuestions.length)} (مرور ترتیبی)`;
        } else if (this.isShufflingActive()) {
          this.dom.questionCounter.textContent = `سوال ${this.currentIndex + 1} از ${this.filteredQuestions.length} (چیدمان تصادفی)`;
        } else {
          this.dom.questionCounter.textContent = `سوال ${this.currentIndex + 1} از ${this.filteredQuestions.length}`;
        }
      }

      if (this.dom.questionTopicTag) {
        if (q.topic) {
          this.dom.questionTopicTag.textContent = q.topic;
          this.dom.questionTopicTag.style.display = 'inline-flex';
        } else {
          this.dom.questionTopicTag.style.display = 'none';
        }
      }

      // Submeta bar (Question Type + Source/Frequency badges)
      if (this.dom.questionSubmetaBar) {
        if (q.source_badge || q.question_type || q.is_frequent) {
          const typeLabel = isShortAnswer
            ? '✍️ پاسخ کوتاه (بدون گزینه)'
            : `☑️ چندگزینه‌ای (${this.toPersianDigits(optsArray.length)} گزینه‌ای)`;
          let subHtml = `<span class="question-type-pill ${isShortAnswer ? 'is-short-answer' : 'is-mc'}">${typeLabel}</span>`;
          if (q.source_badge) {
            subHtml += `<span class="question-source-pill ${q.is_frequent ? 'is-frequent' : ''}">${this.escapeHtml(q.source_badge)}</span>`;
          }
          this.dom.questionSubmetaBar.innerHTML = subHtml;
          this.dom.questionSubmetaBar.style.display = 'flex';
        } else {
          this.dom.questionSubmetaBar.innerHTML = '';
          this.dom.questionSubmetaBar.style.display = 'none';
        }
      }
      
      // Progress Bar
      if (this.dom.progressBar) {
        const percent = Math.round(((this.currentIndex + 1) / this.filteredQuestions.length) * 100);
        this.dom.progressBar.style.width = `${percent}%`;
      }

      // Batch Indicator & Shuffle Toggle in Active View
      this.updateShuffleOrderUi();
      if (isSequential) {
        if (this.dom.batchIndicatorBadge) {
          this.dom.batchIndicatorBadge.style.display = 'inline-flex';
          this.dom.batchIndicatorBadge.classList.add('is-sequential-badge');
        }
        if (this.dom.batchIndicatorText) {
          this.dom.batchIndicatorText.textContent = `🔢 مرور ترتیبی و پیوسته (سوال ۱ تا ${this.toPersianDigits(this.filteredQuestions.length)})`;
        }
        if (this.dom.btnToggleShuffleOrder) {
          this.dom.btnToggleShuffleOrder.style.display = 'none';
        }
        if (this.dom.btnShuffleOrder) {
          this.dom.btnShuffleOrder.style.display = 'none';
        }
        if (this.dom.btnNextBatch) {
          this.dom.btnNextBatch.style.display = 'none';
        }
      } else if (this.mode === 'study') {
        if (this.dom.batchIndicatorBadge) {
          this.dom.batchIndicatorBadge.style.display = 'inline-flex';
          this.dom.batchIndicatorBadge.classList.toggle('is-sequential-badge', !this.shuffleOrder);
        }
        if (this.dom.batchIndicatorText) {
          this.dom.batchIndicatorText.textContent = this.shuffleOrder
            ? 'چیدمان تصادفی سوالات'
            : `ترتیب اصلی سوالات (۱ تا ${this.toPersianDigits(this.filteredQuestions.length)})`;
        }
        if (this.dom.btnToggleShuffleOrder) {
          this.dom.btnToggleShuffleOrder.style.display = 'inline-flex';
        }
        if (this.dom.btnShuffleOrder) {
          this.dom.btnShuffleOrder.style.display = this.shuffleOrder ? 'inline-flex' : 'none';
        }
        if (this.dom.btnNextBatch) {
          this.dom.btnNextBatch.style.display = 'none';
        }
      } else {
        if (this.dom.batchIndicatorBadge) {
          this.dom.batchIndicatorBadge.style.display = 'none';
          this.dom.batchIndicatorBadge.classList.remove('is-sequential-badge');
        }
        if (this.dom.btnToggleShuffleOrder) {
          this.dom.btnToggleShuffleOrder.style.display = 'none';
        }
        if (this.dom.btnShuffleOrder) {
          this.dom.btnShuffleOrder.style.display = 'none';
        }
        if (this.dom.btnNextBatch) {
          this.dom.btnNextBatch.style.display = 'none';
        }
      }

      // Flag button state
      if (this.dom.btnFlag) {
        if (isFlagged) {
          this.dom.btnFlag.classList.add('is-flagged');
          this.dom.btnFlag.innerHTML = `
            <svg width="15" height="15" viewBox="0 0 24 24" fill="#d97706" stroke="#d97706" stroke-width="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
            <span>نشان‌شده</span>
          `;
        } else {
          this.dom.btnFlag.classList.remove('is-flagged');
          this.dom.btnFlag.innerHTML = `
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
            <span>نشان‌کردن سوال</span>
          `;
        }
      }

      // Question Stem (supports inline bold/math/multiline formatting + highlighting)
      this.dom.questionStem.setAttribute('data-hl-qkey', qKey);
      this.dom.questionStem.setAttribute('data-hl-zone', 'stem');
      this.dom.questionStem.innerHTML = this.formatMarkdownText(q.stem || '', { questionNumber: q.number });
      if (this.dom.questionStemMedia) {
        const stemImgHtml = this.renderStemImageHtml(q);
        this.dom.questionStemMedia.innerHTML = stemImgHtml;
        this.dom.questionStemMedia.style.display = stemImgHtml ? 'block' : 'none';
      }
      if (this.dom.optionsList) {
        this.dom.optionsList.setAttribute('data-hl-qkey', qKey);
        this.dom.optionsList.setAttribute('data-hl-zone', 'options');
      }

      // Per-Question Pacing Timer Handling
      if (isAnswered) {
        this.stopPacingTimer(qKey);
      } else {
        this.startPacingTimer(qKey);
      }

      // Render Options OR Short-Answer Reveal Button
      const showFeedback = (this.mode === 'study' && isAnswered) || this.isSubmitted;
      if (isShortAnswer) {
        this.dom.optionsList.innerHTML = '';
        this.dom.optionsList.style.display = 'none';
        if (this.dom.shortAnswerActionBox) {
          if (!isAnswered) {
            this.dom.shortAnswerActionBox.innerHTML = `
              <button type="button" class="btn-reveal-short-answer" id="btnRevealShortAnswer" onclick="window.medicalQuiz.revealShortAnswer()">
                <span class="reveal-btn-icon">👁️</span>
                <span>نمایش پاسخ صحیح و درسنامه جامع</span>
                <kbd class="reveal-btn-kbd">Space</kbd>
              </button>
            `;
            this.dom.shortAnswerActionBox.style.display = 'flex';
          } else {
            this.dom.shortAnswerActionBox.innerHTML = '';
            this.dom.shortAnswerActionBox.style.display = 'none';
          }
        }
      } else {
        if (this.dom.shortAnswerActionBox) {
          this.dom.shortAnswerActionBox.innerHTML = '';
          this.dom.shortAnswerActionBox.style.display = 'none';
        }
        this.dom.optionsList.style.display = 'flex';

        const qStrikes = (this.strikes && this.strikes[qKey]) || new Set();
        const displayKeys = ['A', 'B', 'C', 'D'];
        let optionsHtml = '';

        optsArray.forEach((opt, optIdx) => {
          const optKey = opt.key;
          const displayKey = (q._optionsShuffled && displayKeys[optIdx]) ? displayKeys[optIdx] : optKey;
          let optClasses = ['quiz-option'];

          const isStruck = qStrikes.has(optKey);
          if (isStruck) {
            optClasses.push('strikethrough');
          }

          if (this.mode === 'exam' && !this.isSubmitted) {
            if (selectedKey === optKey) {
              optClasses.push('is-selected');
            }
          } else if (showFeedback) {
            if (optKey === q.correct_answer) {
              optClasses.push('is-correct');
            } else if (selectedKey === optKey) {
              optClasses.push('is-wrong');
            }
            optClasses.push('is-disabled');
          }

          let statusIconHtml = '';
          if (showFeedback) {
            if (optKey === q.correct_answer) {
              statusIconHtml = `
                <span class="option-status-icon" style="color: #059669;">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </span>
              `;
            } else if (selectedKey === optKey) {
              statusIconHtml = `
                <span class="option-status-icon" style="color: #dc2626;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </span>
              `;
            }
          }

          const strikeBtnHtml = `
            <button type="button" class="btn-option-strikethrough ${isStruck ? 'is-active-strike' : ''}" 
                    data-strike-key="${optKey}" 
                    title="${isStruck ? 'حذف خط‌خوردگی گزینه' : 'خط زدن این گزینه (رد گزینه)'}" 
                    aria-label="${isStruck ? 'حذف خط‌خوردگی' : 'خط زدن گزینه'} ${displayKey}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          `;

          optionsHtml += `
            <div role="button" tabindex="0" class="${optClasses.join(' ')}" data-option-key="${optKey}">
              <span class="quiz-option-key">${displayKey}</span>
              <span class="quiz-option-text">${this.formatInlineMarkdown(opt.text)}</span>
              ${strikeBtnHtml}
              ${statusIconHtml}
            </div>
          `;
        });

        this.dom.optionsList.innerHTML = optionsHtml;

        // Attach option listeners (click, contextmenu, strike button, spacebar)
        this.dom.optionsList.querySelectorAll('.quiz-option').forEach(el => {
          const key = el.getAttribute('data-option-key');

          // Normal click on option selects it (unless strike button, highlight mark, or active text selection)
          el.addEventListener('click', (e) => {
            if (e.target.closest('.btn-option-strikethrough')) return;
            if (e.target.closest('mark.user-highlight')) return;
            try {
              const sel = window.getSelection ? window.getSelection() : null;
              if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
            } catch (err) {}
            this.handleOptionSelection(key);
          });

          // Right-click toggles strike-through
          el.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.toggleOptionStrike(qKey, key);
          });

          // Keyboard accessibility (Space on focused option)
          el.addEventListener('keydown', (e) => {
            if (e.key === ' ' || e.key === 'Spacebar') {
              e.preventDefault();
              this.handleOptionSelection(key);
            }
          });

          // Strike button click toggles strike-through without selecting
          const strikeBtn = el.querySelector('.btn-option-strikethrough');
          if (strikeBtn) {
            strikeBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              e.preventDefault();
              this.toggleOptionStrike(qKey, key);
            });
          }
        });
      }

      // Render Explanation Card (Immediately in Study Mode after answering, or in Exam Review — ONLY if explanation exists)
      if (showFeedback && this.hasExplanationContent(q)) {
        this.dom.explanationCard.setAttribute('data-hl-qkey', qKey);
        this.dom.explanationCard.setAttribute('data-hl-zone', 'explanation');
        this.renderExplanationCard(q);
        this.dom.explanationCard.style.display = 'block';
      } else {
        if (this.dom.explanationBannersStack) this.dom.explanationBannersStack.innerHTML = '';
        if (this.dom.explanationCardsContainer) this.dom.explanationCardsContainer.innerHTML = '';
        if (this.dom.explanationCard) {
          if (typeof this.dom.explanationCard.removeAttribute === 'function') {
            this.dom.explanationCard.removeAttribute('data-hl-qkey');
          }
          this.dom.explanationCard.style.display = 'none';
        }
      }

      if (window.QuizHighlighter && typeof window.QuizHighlighter.restoreForContainer === 'function') {
        window.QuizHighlighter.restoreForContainer(this.dom.questionCard);
      }

      // Nav buttons state
      this.dom.btnPrev.disabled = (this.currentIndex === 0);
      this.dom.btnNext.disabled = (this.currentIndex === this.filteredQuestions.length - 1);
      this.dom.btnNext.innerHTML = `
        <span>سوال بعدی</span>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
      `;
    }

    revealShortAnswer() {
      const q = this.filteredQuestions && this.filteredQuestions[this.currentIndex];
      if (!q) return;
      const qKey = this.getQuestionKey(q);
      if (this.mode === 'study' && (this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id)))) {
        return;
      }

      this.stopPacingTimer(qKey);
      this.answers[qKey] = 'REVEALED';
      this.saveState();
      this.renderCurrentQuestion();

      setTimeout(() => {
        if (this.dom.explanationCard) {
          this.dom.explanationCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 150);
    }

    jumpToQuestionByNumber(qNum) {
      const num = parseInt(qNum, 10);
      if (!num || !this.filteredQuestions || this.filteredQuestions.length === 0) return;
      let idx = this.filteredQuestions.findIndex(item => Number(item.number) === num);
      if (idx < 0 && num >= 1 && num <= this.filteredQuestions.length) {
        idx = num - 1;
      }
      if (idx >= 0 && idx < this.filteredQuestions.length) {
        this.currentIndex = idx;
        this.renderCurrentQuestion();
        this.closeMatrixModal();
        const card = this.dom.questionCard || document.getElementById('quizQuestionCard');
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 120, behavior: 'smooth' });
        }
      }
    }

    handleOptionSelection(optionKey) {
      const q = this.filteredQuestions[this.currentIndex];
      const qKey = this.getQuestionKey(q);

      // In Study Mode, if already answered, don't re-answer unless reset
      if (this.mode === 'study' && (this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id)))) {
        return;
      }

      // Stop pacing timer for this question
      this.stopPacingTimer(qKey);

      // Record answer under globally unique key
      this.answers[qKey] = optionKey;
      this.saveState();

      // Re-render question
      this.renderCurrentQuestion();

      // Auto scroll to explanation if Study Mode and explanation card is visible
      if (this.mode === 'study' && this.dom.explanationCard && this.dom.explanationCard.style.display !== 'none') {
        setTimeout(() => {
          if (this.dom.explanationCard && this.dom.explanationCard.style.display !== 'none') {
            this.dom.explanationCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }, 150);
      }
    }

    toggleOptionStrike(qKey, optKey) {
      if (!this.strikes) this.strikes = {};
      if (!this.strikes[qKey]) this.strikes[qKey] = new Set();
      
      const qStrikes = this.strikes[qKey];
      if (qStrikes.has(optKey)) {
        qStrikes.delete(optKey);
      } else {
        qStrikes.add(optKey);
      }

      if (this.dom.optionsList) {
        const optEl = this.dom.optionsList.querySelector(`.quiz-option[data-option-key="${optKey}"]`);
        if (optEl) {
          const isStruck = qStrikes.has(optKey);
          optEl.classList.toggle('strikethrough', isStruck);
          const btn = optEl.querySelector('.btn-option-strikethrough');
          if (btn) {
            btn.classList.toggle('is-active-strike', isStruck);
            btn.setAttribute('title', isStruck ? 'حذف خط‌خوردگی گزینه' : 'خط زدن این گزینه (رد گزینه)');
            btn.setAttribute('aria-label', `${isStruck ? 'حذف خط‌خوردگی' : 'خط زدن گزینه'} ${optKey}`);
          }
        }
      }
    }

    startPacingTimer(qKey) {
      this.clearPacingInterval();
      this.pacingSeconds = (this.questionPacingMap && this.questionPacingMap[qKey]) || 0;
      this.updatePacingDisplay(false);

      this.pacingInterval = setInterval(() => {
        this.pacingSeconds++;
        if (this.questionPacingMap) this.questionPacingMap[qKey] = this.pacingSeconds;
        this.updatePacingDisplay(false);
      }, 1000);
    }

    stopPacingTimer(qKey) {
      this.clearPacingInterval();
      if (qKey && this.questionPacingMap) {
        this.questionPacingMap[qKey] = this.pacingSeconds;
      }
      this.updatePacingDisplay(true);
    }

    clearPacingInterval() {
      if (this.pacingInterval) {
        clearInterval(this.pacingInterval);
        this.pacingInterval = null;
      }
    }

    updatePacingDisplay(isFrozen = false) {
      const display = this.dom.questionPacingDisplay || document.getElementById('questionPacingDisplay');
      const timerBadge = this.dom.questionPacingTimer || document.getElementById('questionPacingTimer');
      if (!display) return;

      const sec = this.pacingSeconds || 0;
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      const timeFormatted = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
      display.textContent = `⏱ ${this.toPersianDigits(timeFormatted)}`;

      if (timerBadge) {
        if (sec > 90) {
          timerBadge.classList.add('is-slow');
        } else {
          timerBadge.classList.remove('is-slow');
        }
        if (isFrozen) {
          timerBadge.classList.add('is-frozen');
        } else {
          timerBadge.classList.remove('is-frozen');
        }
      }
    }

    getDistractorsList(distractors) {
      if (!distractors) return [];
      if (Array.isArray(distractors)) {
        return distractors.map(item => ({
          key: item.key || item.option || item.opt || '',
          text: item.why_incorrect || item.text || item.correction || (typeof item === 'string' ? item : '')
        })).filter(d => d.key || d.text);
      }
      if (typeof distractors === 'object') {
        return Object.entries(distractors).map(([k, v]) => ({
          key: k,
          text: typeof v === 'object' && v !== null ? (v.why_incorrect || v.text || v.correction || JSON.stringify(v)) : String(v || '')
        })).filter(d => d.key || d.text);
      }
      return [];
    }

    formatMathExpr(raw, isDisplay = false) {
      if (!raw) return '';
      let s = String(raw).trim();
      s = s.replace(/\\text\{([^}]+)\}/g, '$1');
      s = s.replace(/\\mathrm\{([^}]+)\}/g, '$1');
      s = s.replace(/\\mathbf\{([^}]+)\}/g, '<strong>$1</strong>');
      s = s.replace(/\^\\circ\s*C/g, '°C');
      s = s.replace(/\^\\circ\s*F/g, '°F');
      s = s.replace(/\\circ/g, '°');
      s = s.replace(/\\ge/g, '≥').replace(/\\geq/g, '≥');
      s = s.replace(/\\le/g, '≤').replace(/\\leq/g, '≤');
      s = s.replace(/\\pm/g, '±');
      s = s.replace(/\\times/g, '×');
      s = s.replace(/\\approx/g, '≈');
      s = s.replace(/\\sim/g, '~');
      s = s.replace(/\\implies/g, '⇒');
      s = s.replace(/\\rightarrow/g, '→').replace(/\\to\b/g, '→');
      s = s.replace(/\\leftarrow/g, '←');
      s = s.replace(/\\uparrow/g, '↑');
      s = s.replace(/\\downarrow/g, '↓');
      s = s.replace(/\\mu/g, 'μ');
      s = s.replace(/\\alpha/g, 'α');
      s = s.replace(/\\beta/g, 'β');
      s = s.replace(/\\gamma/g, 'γ');
      s = s.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2');
      s = s.replace(/\\\s+/g, ' ');
      s = s.replace(/\\%/g, '%').replace(/\\_/g, '_');
      if (isDisplay) {
        return `<div class="exp-math-block" dir="ltr">${s}</div>`;
      }
      return `<span class="med-measure" dir="ltr">${s}</span>`;
    }

    formatMarkdownTables(text) {
      if (!text) return '';
      return text.replace(/((?:^\|[^\n]+\|(?:\r?\n|$))+)/gm, (tableText) => {
        const rows = tableText.trim().split('\n').map(r => r.trim()).filter(Boolean);
        if (rows.length < 2) return tableText;

        let tableHtml = '<div class="table-responsive" dir="rtl"><table class="clinical-table" dir="rtl" style="direction: rtl; text-align: right;">';
        let hasHeader = false;
        let inBody = false;

        rows.forEach((row, rowIdx) => {
          if (row.match(/^\|[\s\-:|]+\|$/)) {
            if (hasHeader && !inBody) {
              tableHtml += '<tbody>';
              inBody = true;
            }
            return;
          }
          const cells = row.split('|').slice(1, -1).map(c => c.trim());
          if (rowIdx === 0 && rows.length > 1 && rows[1].match(/^\|[\s\-:|]+\|$/)) {
            tableHtml += '<thead><tr>' + cells.map(c => `<th style="text-align: right;">${c}</th>`).join('') + '</tr></thead>';
            hasHeader = true;
          } else {
            if (!inBody) {
              tableHtml += '<tbody>';
              inBody = true;
            }
            tableHtml += '<tr>' + cells.map(c => `<td style="text-align: right;">${c}</td>`).join('') + '</tr>';
          }
        });

        if (inBody) tableHtml += '</tbody>';
        tableHtml += '</table></div>';
        return '\n' + tableHtml + '\n';
      });
    }

    persianToEnglishDigits(str) {
      const map = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
      return String(str || '').replace(/[۰-۹]/g, d => map[d] || d);
    }

    linkQuestionReferences(html, currentQuestionNumber = null) {
      if (!html) return html;
      const total = (this.filteredQuestions && this.filteredQuestions.length) || 135;
      const parts = html.split(/(<[^>]+>)/g);
      return parts.map((segment, idx) => {
        // Leave HTML tags verbatim
        if (idx % 2 === 1) return segment;
        return segment.replace(/س[وئ]و?ال\s+([۰-۹\d]+)(?![۰-۹\d])/g, (match, numStr, offset, fullStr) => {
          const before = fullStr.slice(Math.max(0, offset - 15), offset);
          const after = fullStr.slice(offset + match.length, offset + match.length + 20);
          if (/نکته\s*$/.test(before) || /^\s*(?:پایان|منبع|امتحان)/.test(after)) {
            return match;
          }
          const numVal = parseInt(this.persianToEnglishDigits(numStr), 10);
          if (!numVal || numVal < 1 || numVal > total || (currentQuestionNumber && numVal === Number(currentQuestionNumber))) {
            return match;
          }
          return `<button type="button" class="inline-question-jump-link" onclick="window.medicalQuiz.jumpToQuestionByNumber(${numVal})" title="پرش مستقیم به سوال ${this.toPersianDigits(numVal)}">🔗 سوال ${numStr}</button>`;
        });
      }).join('');
    }

    formatInlineMarkdown(text, opts = {}) {
      if (!text) return '';
      let s = this.escapeHtml(String(text));
      const mathTokens = [];
      const pushMath = (expr, isDisplay) => {
        const token = `\x00MATH${mathTokens.length}\x00`;
        mathTokens.push(this.formatMathExpr(expr, isDisplay));
        return token;
      };

      s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => pushMath(m, false));
      s = s.replace(/\$([^\$]+)\$/g, (_, m) => pushMath(m, false));
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      s = s.replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/g, '<u>$1</u>');
      s = s.replace(/\x00MATH(\d+)\x00/g, (_, idx) => mathTokens[parseInt(idx, 10)] || '');
      s = s.replace(/\r?\n/g, '<br>');

      if (opts && opts.enableQuestionLinks) {
        s = this.linkQuestionReferences(s, opts.questionNumber);
      }
      return s;
    }

    formatMarkdownText(text, opts = {}) {
      if (!text) return '';
      let s = this.escapeHtml(String(text).replace(/\r\n/g, '\n'));

      // Extract Display Math $$...$$ and Inline Math $...$ before markdown bold/italic
      const mathTokens = [];
      const pushMath = (expr, isDisplay) => {
        const token = `\x00MATH${mathTokens.length}\x00`;
        mathTokens.push(this.formatMathExpr(expr, isDisplay));
        return token;
      };

      s = s.replace(/\$\$\s*([\s\S]*?)\s*\$\$/g, (_, mathExpr) => `\n${pushMath(mathExpr, true)}\n`);
      s = s.replace(/\$([^\$]+)\$/g, (_, mathExpr) => pushMath(mathExpr, false));

      // Markdown Bold & Italic & HTML tags used in text
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      s = s.replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/g, '<u>$1</u>');
      s = s.replace(/&lt;br\s*\/?&gt;/gi, '<br>');

      // Markdown Tables (before line-by-line paragraph wrapping)
      if (s.includes('|') && (s.includes('\n|') || s.trim().startsWith('|'))) {
        s = this.formatMarkdownTables(s);
      }

      // Restore math tokens before building paragraphs/tables
      s = s.replace(/\x00MATH(\d+)\x00/g, (_, idx) => mathTokens[parseInt(idx, 10)] || '');

      // Markdown Bullet Lists, Numbered Lists, Blockquotes, and Paragraphs
      const lines = s.split('\n');
      let inList = false;
      let listType = 'ul';
      const output = [];

      for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        const trimmed = line.trim();

        const bqMatch = trimmed.match(/^&gt;\s*(.*)/);
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)/);
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);

        if (bqMatch) {
          if (inList) {
            output.push(`</${listType}>`);
            inList = false;
          }
          output.push(`<blockquote class="exp-blockquote">${bqMatch[1]}</blockquote>`);
        } else if (bulletMatch) {
          if (!inList || listType !== 'ul') {
            if (inList) output.push(`</${listType}>`);
            output.push('<ul>');
            inList = true;
            listType = 'ul';
          }
          const isSub = /^\s{2,}[-*•]\s+/.test(line);
          output.push(`<li${isSub ? ' class="exp-subitem"' : ''}>${bulletMatch[1]}</li>`);
        } else if (numMatch) {
          if (!inList || listType !== 'ol') {
            if (inList) output.push(`</${listType}>`);
            output.push('<ol>');
            inList = true;
            listType = 'ol';
          }
          const isSub = /^\s{2,}\d+\.\s+/.test(line);
          output.push(`<li${isSub ? ' class="exp-subitem"' : ''}>${numMatch[2]}</li>`);
        } else {
          if (inList) {
            output.push(`</${listType}>`);
            inList = false;
          }
          if (trimmed.length > 0) {
            if (/^<(?:div|table|blockquote|ul|ol|h[1-6])\b/i.test(trimmed)) {
              output.push(trimmed);
            } else {
              output.push(`<p class="exp-para">${line}</p>`);
            }
          }
        }
      }
      if (inList) {
        output.push(`</${listType}>`);
      }

      let finalHtml = output.join('\n');
      if (opts && opts.enableQuestionLinks) {
        finalHtml = this.linkQuestionReferences(finalHtml, opts.questionNumber);
      }
      return finalHtml;
    }

    formatDistractorText(text) {
      if (!text) return '';
      // Strip leading redundant 'بررسی گزینه X:'
      let s = String(text).replace(/^(?:-\s*)?(?:\*\*)?بررسی گزینه\s*[A-DА-Яa-d]:(?:\*\*)?\s*/i, '');
      
      let html = this.escapeHtml(s);

      // Format LaTeX math
      html = html.replace(/\$([^\$]+)\$/g, (m, mathExpr) => {
        return this.formatMathExpr(mathExpr);
      });

      // Markdown bold & italic
      html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

      // Highlight clinical warnings and consequence phrases
      const alertKeywords = [
        /⚠️\s*(?:پیامد بالینی|تله بالینی|هشدار بالینی)?:?/g,
        /\b(?:خطای مرگبار پزشکی|کنترااندیکاسیون مطلق|بزرگ‌ترین دام امتحانی!|بزرگ‌ترین دام امتحانی|Reduction en masse|Flood Syndrome|Flood syndrome)\b/g
      ];

      alertKeywords.forEach(pattern => {
        html = html.replace(pattern, '<span class="clinical-alert-pill">$&</span>');
      });

      return html;
    }

    generateExplanationCardsHtml(question) {
      if (!question || !this.hasExplanationContent(question)) return '';
      const exp = question.detailed_explanation || {};
      const rationale = (exp.rationale || '').trim();
      const hasRationale = rationale.length > 0;
      const reminder = (exp.reminder || '').trim();
      const hasReminder = reminder.length > 0;
      const distractors = this.getDistractorsList(exp.distractors_correction);
      const miniLesson = exp.mini_lesson || exp.lawrence_lesson || '';
      const enableQLinks = Boolean(this.isSequentialOnlyQuiz() || question.chapterId === 'surgery-recent-recalls');
      const mdOpts = { questionNumber: question.number, enableQuestionLinks: enableQLinks };

      // CARD 1: Emerald Green Rationale Card (تحلیل پاسخ صحیح و منطق بالینی)
      let card1Html = '';
      if (hasRationale) {
        const card1TitleText = exp.rationale_title
          ? `✅ ${exp.rationale_title}${question.correct_answer ? ` (گزینه [${question.correct_answer}])` : ''}`
          : `✅ ۱. تحلیل پاسخ صحیح و مسیر مدیریت بیمار${question.correct_answer ? ` (گزینه [${question.correct_answer}])` : ''}`;

        card1Html = `
          <div class="exp-card exp-card-correct">
            <div class="exp-card-header exp-header-correct">
              <div class="exp-card-header-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
                <span>${this.escapeHtml(card1TitleText)}</span>
              </div>
              <span class="exp-badge exp-badge-emerald">پاسخ قطعی رفرنس</span>
            </div>
            <div class="exp-card-body exp-body-correct">
              ${this.formatMarkdownText(rationale, mdOpts)}
              ${!hasReminder ? this.renderExplanationImagesHtml(exp, question.number) : ''}
            </div>
          </div>
        `;
      }

      // CARD 1.5: Dedicated Reminder Box (یادآوری) for repeated / referenced topics
      let reminderCardHtml = '';
      if (hasReminder) {
        const remTitleBase = exp.reminder_title || 'یادآوری';
        const remTitleText = (!hasRationale && question.correct_answer)
          ? `💡 ${remTitleBase} (پاسخ صحیح: گزینه [${question.correct_answer}])`
          : `💡 ${remTitleBase}`;
        const remBadge = hasRationale ? 'مرور کامل مبحث مرجع' : 'مرور نکته مرجع';

        reminderCardHtml = `
          <div class="exp-card exp-card-reminder">
            <div class="exp-card-header exp-header-reminder">
              <div class="exp-card-header-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
                  <path d="M9 18h6"></path>
                  <path d="M10 22h4"></path>
                  <path d="M12 2a7 7 0 0 0-4 12.7c.7.5 1 1.2 1 2v.3h6v-.3c0-.8.3-1.5 1-2A7 7 0 0 0 12 2z"></path>
                </svg>
                <span>${this.escapeHtml(remTitleText)}</span>
              </div>
              <span class="exp-badge exp-badge-reminder">${remBadge}</span>
            </div>
            <div class="exp-card-body exp-body-reminder">
              ${this.formatMarkdownText(reminder, mdOpts)}
              ${this.renderExplanationImagesHtml(exp, question.number)}
            </div>
          </div>
        `;
      }

      // CARD 2: Amber/Coral Distractor Breakdown OR Verbatim Markdown Differential Section
      let card2Html = '';
      const wrongOptions = (question.options && Array.isArray(question.options))
        ? question.options.filter(opt => opt.key !== question.correct_answer)
        : [];
      const hasAnyDistractorContent = Boolean(
        (exp.distractors_markdown && exp.distractors_markdown.trim().length > 0) ||
        wrongOptions.some(opt =>
          (opt.explanation && opt.explanation.trim().length > 0) ||
          distractors.some(d => d.key === opt.key && d.text && d.text.trim().length > 0)
        ) ||
        (wrongOptions.length === 0 && distractors.some(d => d.text && d.text.trim().length > 0))
      );

      if (hasAnyDistractorContent) {
        let card2BodyHtml = '';
        if (exp.distractors_markdown && exp.distractors_markdown.trim().length > 0) {
          card2BodyHtml = `<div class="exp-distractors-rich-markdown">${this.formatMarkdownText(exp.distractors_markdown, mdOpts)}</div>`;
        } else if (wrongOptions.length > 0) {
          card2BodyHtml = wrongOptions.map(opt => {
            const matchedDist = distractors.find(d => d.key === opt.key);
            const whyIncorrect = opt.explanation || (matchedDist && matchedDist.text) || 'تحلیل تفکیک‌شده‌ای برای این گزینه موجود نیست.';
            return `
              <div class="distractor-subcard">
                <div class="distractor-subcard-header">
                  <div class="distractor-subcard-tag">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="15" y1="9" x2="9" y2="15"></line>
                      <line x1="9" y1="9" x2="15" y2="15"></line>
                    </svg>
                    <span>رد گزینه [${opt.key}]</span>
                  </div>
                  <div class="distractor-subcard-preview" title="${this.escapeHtml(opt.text)}">
                    ${this.escapeHtml(opt.text)}
                  </div>
                </div>
                <div class="distractor-subcard-body">
                  ${this.formatDistractorText(whyIncorrect)}
                </div>
              </div>
            `;
          }).join('');
        } else if (distractors.length > 0) {
          card2BodyHtml = distractors.map(d => `
            <div class="distractor-subcard">
              <div class="distractor-subcard-header">
                <div class="distractor-subcard-tag">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="15" y1="9" x2="9" y2="15"></line>
                    <line x1="9" y1="9" x2="15" y2="15"></line>
                  </svg>
                  <span>رد گزینه [${d.key}]</span>
                </div>
              </div>
              <div class="distractor-subcard-body">
                ${this.formatDistractorText(d.text)}
              </div>
            </div>
          `).join('');
        }

        const card2TitleText = exp.distractors_title
          ? `🔍 ${exp.distractors_title}`
          : '🔍 ۲. کالبدشکافی سایر گزینه‌ها و تشخیص‌های افتراقی';

        card2Html = `
          <div class="exp-card exp-card-distractors">
            <div class="exp-card-header exp-header-distractors">
              <div class="exp-card-header-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
                <span>${this.escapeHtml(card2TitleText)}</span>
              </div>
              <span class="exp-badge exp-badge-amber">کالبدشکافی و افتراق</span>
            </div>
            <div class="exp-card-body exp-body-distractors">
              ${card2BodyHtml}
            </div>
          </div>
        `;
      }

      // CARD 3: Royal Blue / Indigo Mini-Lesson Card (درسنامه مکمل لارنس)
      let card3Html = '';
      if (miniLesson && miniLesson.trim().length > 0) {
        const card3TitleText = exp.mini_lesson_title
          ? `📚 ${exp.mini_lesson_title}`
          : '📚 ۳. درسنامه مکمل لارنس (نکات پیرامونی و جمع‌بندی طلایی)';

        card3Html = `
          <div class="exp-card exp-card-lesson">
            <div class="exp-card-header exp-header-lesson">
              <div class="exp-card-header-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                </svg>
                <span>${this.escapeHtml(card3TitleText)}</span>
              </div>
              <span class="exp-badge exp-badge-indigo">نکات کلیدی های‌ییلد</span>
            </div>
            <div class="exp-card-body exp-body-lesson">
              ${this.formatMarkdownText(miniLesson, mdOpts)}
            </div>
          </div>
        `;
      }

      return `
        <div class="exp-cards-container">
          ${card1Html}
          ${reminderCardHtml}
          ${card2Html}
          ${card3Html}
        </div>
      `;
    }

    generateExplanationBannersHtml(question) {
      if (!question) return '';
      const enableQLinks = Boolean(this.isSequentialOnlyQuiz() || question.chapterId === 'surgery-recent-recalls');
      const mdOpts = { questionNumber: question.number, enableQuestionLinks: enableQLinks };
      const reviewCourseId = (this.currentQuiz && (this.currentQuiz.parentQuizId || this.currentQuiz.id)) || this.currentCourseId || '';
      const reviewHeaderTitle = reviewCourseId === 'surgery'
        ? 'پاسخ تشریحی، مستندات علمی و درسنامه بالینی لارنس'
        : reviewCourseId === 'demography'
          ? 'پاسخ تشریحی، منطق جمعیت‌شناختی و نکات امتحانی'
          : reviewCourseId === 'obgyn'
            ? 'پاسخ تشریحی، نکات بالینی و مرور امتحانی زنان و مامایی'
            : 'پاسخ تشریحی، مستندات علمی و نکات کلیدی';

      let html = '';

      // 1. Highlighted Emerald Answer Box (definitive correct answer text)
      if (question.correct_answer_text) {
        html += `
          <div class="emerald-definitive-answer-box">
            <div class="emerald-answer-header">
              <span class="emerald-answer-pill">✅ پاسخ صحیح</span>
              ${question.is_short_answer ? '<span class="emerald-answer-subpill">✍️ پاسخ تشریحی کوتاه‌پاسخ</span>' : ''}
            </div>
            <div class="emerald-answer-content">
              ${this.formatMarkdownText(question.correct_answer_text, mdOpts)}
            </div>
          </div>
        `;
      }

      // 2. High-Visibility Student Key Fact-Check Banner (بررسی صحت کلید منبع)
      if (question.key_verification) {
        const isDisc = question.key_verification_status === 'discrepancy' ||
          question.key_verification.includes('⚠️') ||
          question.key_verification.includes('هشدار');

        if (isDisc) {
          html += `
            <div class="key-factcheck-banner is-discrepancy" role="alert">
              <div class="key-factcheck-top">
                <span class="key-factcheck-status-badge is-discrepancy-badge">⚠️ بررسی صحت کلید منبع • هشدار اصلاح کلید اشتباه دانشجویی</span>
              </div>
              <div class="key-factcheck-body">
                ${this.formatMarkdownText(question.key_verification, mdOpts)}
              </div>
            </div>
          `;
        } else {
          html += `
            <div class="key-factcheck-banner is-verified">
              <div class="key-factcheck-top">
                <span class="key-factcheck-status-badge is-verified-badge">✅ بررسی صحت کلید منبع</span>
              </div>
              <div class="key-factcheck-body">
                ${this.formatMarkdownText(question.key_verification, mdOpts)}
              </div>
            </div>
          `;
        }
      }

      return html;
    }

    renderExplanationCard(question) {
      if (!question) return;

      // Render Definitive Emerald Answer Box & Student Key Fact-Check Banner at top
      const bannersEl = this.dom.explanationBannersStack || document.getElementById('explanationBannersStack');
      if (bannersEl) {
        const bannersHtml = this.generateExplanationBannersHtml(question);
        bannersEl.innerHTML = bannersHtml;
        bannersEl.style.display = bannersHtml ? 'flex' : 'none';
      }

      // Render Multi-Card 3-Part Vibrant UI (Card 1: Rationale, Card 2: Distractors, Card 3: Mini-Lesson)
      if (this.dom.explanationCardsContainer) {
        this.dom.explanationCardsContainer.innerHTML = this.generateExplanationCardsHtml(question);
      }

      // Completely disable and hide legacy duplicate boxes so only the new styled cards appear
      if (this.dom.distractorsContainer) {
        this.dom.distractorsContainer.style.display = 'none';
      }
      if (this.dom.distractorsList) {
        this.dom.distractorsList.innerHTML = '';
      }
      if (this.dom.legacyRationaleContainer) {
        this.dom.legacyRationaleContainer.style.display = 'none';
      }
      if (this.dom.rationaleBox) {
        this.dom.rationaleBox.textContent = '';
      }
    }

    /* ==========================================================================
       NAVIGATION & QUESTION MATRIX
       ========================================================================== */
    goToPrevQuestion() {
      if (this.currentIndex > 0) {
        this.currentIndex--;
        this.renderCurrentQuestion();
      }
    }

    goToNextQuestion() {
      if (this.currentIndex < this.filteredQuestions.length - 1) {
        this.currentIndex++;
        this.renderCurrentQuestion();
      }
    }

    toggleFlagCurrent() {
      const q = this.filteredQuestions[this.currentIndex];
      if (!q) return;
      const qKey = this.getQuestionKey(q);
      if (this.flags.has(qKey) || (q.id && this.flags.has(q.id))) {
        this.flags.delete(qKey);
        if (q.id) this.flags.delete(q.id);
      } else {
        this.flags.add(qKey);
      }
      this.saveState();
      this.renderCurrentQuestion();
    }

    openMatrixModal() {
      if (!this.dom.matrixModal || !this.dom.matrixGrid) return;
      let gridHtml = '';

      this.filteredQuestions.forEach((q, idx) => {
        const qKey = this.getQuestionKey(q);
        const isAnswered = this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
        const selectedKey = this.answers[qKey] || (q.id && this.answers[q.id]);
        const isFlagged = this.flags.has(qKey) || (q.id && this.flags.has(q.id));
        const isActive = idx === this.currentIndex;

        let btnClasses = ['matrix-q-btn'];
        if (isActive) btnClasses.push('is-active-q');
        
        if (this.isSubmitted || this.mode === 'study') {
          if (isAnswered) {
            if (selectedKey === 'REVEALED' || selectedKey === q.correct_answer) {
              btnClasses.push('is-correct');
            } else {
              btnClasses.push('is-wrong');
            }
          }
        } else if (isAnswered) {
          btnClasses.push('is-answered');
        }

        const displayNum = (this.isSequentialOnlyQuiz() || (this.mode === 'study' && !this.shuffleOrder)) && q.number ? q.number : (idx + 1);
        gridHtml += `
          <button type="button" class="${btnClasses.join(' ')}" onclick="window.medicalQuiz.jumpToQuestion(${idx})">
            <span>${this.toPersianDigits(displayNum)}</span>
            ${isFlagged ? '<span class="matrix-flag-indicator"></span>' : ''}
          </button>
        `;
      });

      this.dom.matrixGrid.innerHTML = gridHtml;
      this.dom.matrixModal.classList.add('is-open');
    }

    closeMatrixModal() {
      if (this.dom.matrixModal) {
        this.dom.matrixModal.classList.remove('is-open');
      }
    }

    jumpToQuestion(index) {
      if (index >= 0 && index < this.filteredQuestions.length) {
        this.currentIndex = index;
        this.renderCurrentQuestion();
        this.closeMatrixModal();
        window.scrollTo({ top: 180, behavior: 'smooth' });
      }
    }

    /* ==========================================================================
       MODE SWITCHING & TIMER
       ========================================================================== */
    switchMode(newMode) {
      if (this.isPracticeOnlyQuiz()) return;
      if (this.mode === newMode) return;
      this.mode = newMode;
      
      if (this.isShufflingActive()) {
        this.filteredQuestions = this.prepareQuestionsForSession(this.shuffleArray([...this.allQuestions]));
        this.currentIndex = 0;
      } else {
        this.filteredQuestions = this.prepareQuestionsForSession([...this.allQuestions]);
        this.currentIndex = 0;
      }

      this.saveState();
      this.updateModePills();
      this.startTimerIfNeeded();
      this.renderCurrentQuestion();
    }

    updateModePills() {
      const isPracticeOnly = this.isPracticeOnlyQuiz();
      if (this.dom.btnStudyMode && this.dom.btnExamMode) {
        const studyLabel = this.dom.btnStudyMode.querySelector('span');
        if (isPracticeOnly) {
          this.dom.btnExamMode.style.display = 'none';
          if (studyLabel) studyLabel.textContent = 'حالت تمرینی و درسنامه';
        } else {
          this.dom.btnExamMode.style.display = 'inline-flex';
          if (studyLabel) studyLabel.textContent = 'آموزشی';
        }

        if (isPracticeOnly || this.mode === 'study') {
          this.dom.btnStudyMode.classList.add('is-active-study');
          this.dom.btnExamMode.classList.remove('is-active-exam');
          if (this.dom.btnSubmit) this.dom.btnSubmit.style.display = 'none';
          if (this.dom.timerWrapper) this.dom.timerWrapper.style.display = 'none';
        } else {
          this.dom.btnStudyMode.classList.remove('is-active-study');
          this.dom.btnExamMode.classList.add('is-active-exam');
          if (this.dom.btnSubmit) this.dom.btnSubmit.style.display = 'inline-flex';
          if (this.dom.timerWrapper) this.dom.timerWrapper.style.display = 'inline-flex';
        }
      }
    }

    startTimerIfNeeded() {
      if (this.mode === 'exam' && !this.isSubmitted) {
        if (!this.timerInterval) {
          this.timerInterval = setInterval(() => {
            this.timerSeconds++;
            this.updateTimerDisplay();
          }, 1000);
        }
      } else {
        if (this.timerInterval) {
          clearInterval(this.timerInterval);
          this.timerInterval = null;
        }
      }
      this.updateTimerDisplay();
    }

    updateTimerDisplay() {
      if (!this.dom.timerDisplay) return;
      const m = Math.floor(this.timerSeconds / 60);
      const s = this.timerSeconds % 60;
      this.dom.timerDisplay.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    /* ==========================================================================
       EXAM SUBMISSION & SCORECARD (کارنامه و ثبت آزمون)
       ========================================================================== */
    confirmSubmitExam() {
      const total = this.filteredQuestions.length;
      const answered = this.filteredQuestions.filter(q => {
        const qKey = this.getQuestionKey(q);
        return this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
      }).length;
      const unanswered = total - answered;

      let msg = `آیا از ثبت نهایی و اتمام آزمون اطمینان دارید؟\n\nتعداد کل سوالات: ${total}\nپاسخ‌داده‌شده: ${answered}`;
      if (unanswered > 0) {
        msg += `\nسوالات بدون پاسخ: ${unanswered} سوال`;
      }

      if (confirm(msg)) {
        this.submitExam();
      }
    }

    submitExam() {
      this.isSubmitted = true;
      if (this.timerInterval) {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
      }
      this.saveState();
      this.renderScorecard();
    }

    renderScorecard() {
      if (!this.dom.scorecardView) return;

      this.dom.activeView.style.display = 'none';
      this.dom.hubView.style.display = 'none';
      this.dom.scorecardView.style.display = 'block';

      const total = this.filteredQuestions.length;
      let correct = 0;
      let wrong = 0;
      let unanswered = 0;

      this.filteredQuestions.forEach(q => {
        const qKey = this.getQuestionKey(q);
        const isAns = this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
        const userChoice = this.answers[qKey] || (q.id && this.answers[q.id]);
        if (!isAns) {
          unanswered++;
        } else if (userChoice === q.correct_answer) {
          correct++;
        } else {
          wrong++;
        }
      });

      const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
      const m = Math.floor(this.timerSeconds / 60);
      const s = this.timerSeconds % 60;
      const timeStr = `${m} دقیقه و ${s} ثانیه`;

      let verdictText = 'تسلط کامل و نتیجه عالی';
      let verdictClass = 'verdict-excellent';
      if (percentage < 50) {
        verdictText = 'نیاز به مطالعه و مرور مجدد مباحث';
        verdictClass = 'verdict-needs-review';
      } else if (percentage < 75) {
        verdictText = 'نتیجه بسیار خوب، قابل ارتقا';
        verdictClass = 'verdict-good';
      }

      // Calculate SVG Circle Dash Offset (Circumference ~ 377px)
      const circumference = 2 * Math.PI * 52;
      const offset = circumference - (percentage / 100) * circumference;

      const hasAnyExplanation = this.filteredQuestions.some(q => this.hasExplanationContent(q));
      const reviewBtnLabel = hasAnyExplanation ? 'مشاهده پاسخنامه تشریحی کل سوالات' : 'مشاهده پاسخنامه و کلید سوالات';
      const reviewSectionTitle = hasAnyExplanation ? 'پاسخنامه تشریحی و تحلیل تفکیک‌شده سوالات' : 'مرور سوالات و کلید پاسخنامه';

      this.dom.scorecardView.innerHTML = `
        <div class="quiz-scorecard-card">
          <span class="scorecard-badge">کارنامه رسمی خودارزیابی بالینی</span>
          <h2 class="scorecard-title">${this.currentQuiz ? this.currentQuiz.title : 'کارنامه آزمون'}</h2>
          
          <div class="score-circle-wrapper">
            <svg class="score-circle-svg" viewBox="0 0 120 120">
              <defs>
                <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#0284c7" />
                  <stop offset="100%" stop-color="#10b981" />
                </linearGradient>
              </defs>
              <circle class="score-circle-bg" cx="60" cy="60" r="52"></circle>
              <circle class="score-circle-bar" cx="60" cy="60" r="52" 
                style="stroke-dasharray: ${circumference}; stroke-dashoffset: ${offset};"></circle>
            </svg>
            <div class="score-circle-text">
              <span class="score-percentage">${percentage}٪</span>
              <span class="score-label">نمره نهایی</span>
            </div>
          </div>

          <div>
            <span class="score-verdict ${verdictClass}">${verdictText}</span>
          </div>

          <div class="score-stats-grid">
            <div class="score-stat-box">
              <div class="score-stat-value text-correct">${correct}</div>
              <div class="score-stat-title">پاسخ‌های صحیح</div>
            </div>
            <div class="score-stat-box">
              <div class="score-stat-value text-wrong">${wrong}</div>
              <div class="score-stat-title">پاسخ‌های نادرست</div>
            </div>
            <div class="score-stat-box">
              <div class="score-stat-value text-unanswered">${unanswered}</div>
              <div class="score-stat-title">بدون پاسخ</div>
            </div>
            <div class="score-stat-box">
              <div class="score-stat-value text-flagged">${this.flags.size}</div>
              <div class="score-stat-title">نشان‌شده‌ها</div>
            </div>
            <div class="score-stat-box">
              <div class="score-stat-value" style="font-size: 16px; color: var(--text-primary);">${timeStr}</div>
              <div class="score-stat-title">زمان صرف‌شده</div>
            </div>
          </div>

          <div class="scorecard-buttons">
            <button type="button" class="btn-mode-exam" onclick="window.medicalQuiz.viewFullReview()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
              </svg>
              <span>${reviewBtnLabel}</span>
            </button>
            ${(wrong > 0 || unanswered > 0) ? `
              <button type="button" class="btn-mode-study" onclick="window.medicalQuiz.retakeMistakesOnly()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <polyline points="1 4 1 10 7 10"></polyline>
                  <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
                </svg>
                <span>آزمون مجدد سوالات غلط و نزده</span>
              </button>
            ` : ''}
            <button type="button" class="btn-reset-quiz" onclick="window.medicalQuiz.confirmResetQuiz()">
              <span>شروع مجدد آزمون</span>
            </button>
            <button type="button" class="btn-back-hub" onclick="window.medicalQuiz.returnToCourseView()">
              <span>بازگشت به فهرست مباحث این درس</span>
            </button>
          </div>
        </div>

        <div id="fullReviewSection" class="quiz-full-review-section" style="display: none;">
          <div class="full-review-header">
            <h3 class="full-review-title">${reviewSectionTitle}</h3>
          </div>
          <div id="fullReviewList"></div>
        </div>
      `;

      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    viewFullReview() {
      const section = document.getElementById('fullReviewSection');
      const list = document.getElementById('fullReviewList');
      if (!section || !list) return;

      section.style.display = 'block';

      const reviewCourseId = (this.currentQuiz && (this.currentQuiz.parentQuizId || this.currentQuiz.id)) || this.currentCourseId || '';
      const reviewHeaderTitle = reviewCourseId === 'surgery'
        ? 'پاسخ تشریحی، مستندات علمی و درسنامه بالینی لارنس'
        : reviewCourseId === 'demography'
          ? 'پاسخ تشریحی، منطق جمعیت‌شناختی و نکات امتحانی'
          : reviewCourseId === 'obgyn'
            ? 'پاسخ تشریحی، نکات بالینی و مرور امتحانی زنان و مامایی'
            : 'پاسخ تشریحی، مستندات علمی و نکات کلیدی';

      const displayKeys = ['A', 'B', 'C', 'D'];
      let html = '';
      this.filteredQuestions.forEach((q, idx) => {
        const qKey = this.getQuestionKey(q);
        const isAnswered = this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
        const userChoice = this.answers[qKey] || (q.id && this.answers[q.id]);
        const isCorrect = isAnswered && userChoice === q.correct_answer;
        const hasExp = this.hasExplanationContent(q);
        const opts = Array.isArray(q.options) ? q.options : [];
        const getDispKey = (canonicalKey) => {
          if (!q._optionsShuffled || !canonicalKey) return canonicalKey;
          const pos = opts.findIndex(o => o.key === canonicalKey);
          return (pos >= 0 && displayKeys[pos]) ? displayKeys[pos] : canonicalKey;
        };
        const userDispChoice = getDispKey(userChoice);
        const correctDispChoice = getDispKey(q.correct_answer);

        html += `
          <div class="quiz-question-card" style="margin-block-end: var(--space-6);">
            <div class="question-header">
              <span class="question-number-badge">سوال ${idx + 1}</span>
              ${isCorrect ? `
                <span class="explanation-correct-badge" style="margin-inline-start: auto;">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  <span>پاسخ صحیح داده‌اید</span>
                </span>
              ` : isAnswered ? `
                <span class="score-stat-value text-wrong" style="font-size: 12px; margin-inline-start: auto;">
                  پاسخ شما [${userDispChoice}] نادرست بود (گزینه صحیح: [${correctDispChoice}])
                </span>
              ` : `
                <span style="font-size: 12px; color: var(--text-muted); margin-inline-start: auto;">بی‌پاسخ (گزینه صحیح: [${correctDispChoice}])</span>
              `}
            </div>

            <div class="quiz-stem" data-hl-qkey="${this.escapeHtml(qKey)}" data-hl-zone="stem">${this.escapeHtml(q.stem)}</div>
            ${this.renderStemImageHtml(q)}

            <div class="quiz-options-list" data-hl-qkey="${this.escapeHtml(qKey)}" data-hl-zone="options">
              ${opts.map((opt, optIdx) => {
                let cls = ['quiz-option', 'is-disabled'];
                if (opt.key === q.correct_answer) cls.push('is-correct');
                else if (userChoice === opt.key) cls.push('is-wrong');
                const dispKey = (q._optionsShuffled && displayKeys[optIdx]) ? displayKeys[optIdx] : opt.key;

                return `
                  <div class="${cls.join(' ')}">
                    <span class="quiz-option-key">${dispKey}</span>
                    <span class="quiz-option-text">${this.escapeHtml(opt.text)}</span>
                  </div>
                `;
              }).join('')}
            </div>

            ${hasExp ? `
              <div class="quiz-explanation-card" data-hl-qkey="${this.escapeHtml(qKey)}" data-hl-zone="explanation" style="display: block; margin-block-start: var(--space-4);">
                <div class="explanation-main-header">
                  <div class="explanation-title">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                    <span>${reviewHeaderTitle}</span>
                  </div>
                  <span class="explanation-correct-badge">پاسخنامه مستند</span>
                </div>
                ${this.generateExplanationCardsHtml(q)}
              </div>
            ` : ''}
          </div>
        `;
      });

      list.innerHTML = html;
      section.scrollIntoView({ behavior: 'smooth' });
    }

    retakeMistakesOnly() {
      const wrongOrUnanswered = this.filteredQuestions.filter(q => {
        const qKey = this.getQuestionKey(q);
        const isAnswered = this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
        const userChoice = this.answers[qKey] || (q.id && this.answers[q.id]);
        return !isAnswered || userChoice !== q.correct_answer;
      });

      if (wrongOrUnanswered.length === 0) {
        alert("هیچ سوال نادرست یا بدون پاسخی برای مرور وجود ندارد!");
        return;
      }

      this.filteredQuestions = this.prepareQuestionsForSession(this.shuffleArray(wrongOrUnanswered));
      this.currentIndex = 0;
      this.isSubmitted = false;
      this.mode = 'study'; // Start study mode for smart review
      
      // Clear answers for these questions only
      wrongOrUnanswered.forEach(q => {
        const qKey = this.getQuestionKey(q);
        delete this.answers[qKey];
        if (q.id) delete this.answers[q.id];
      });
      this.saveState();

      this.dom.scorecardView.style.display = 'none';
      this.dom.activeView.style.display = 'block';
      this.updateModePills();
      this.renderCurrentQuestion();
    }

    confirmResetQuiz() {
      if (confirm("آیا مطمئن هستید که می‌خواهید پاسخ‌ها را پاک کرده و آزمون را از ابتدا آغاز کنید؟")) {
        this.resetQuiz();
      }
    }

    resetQuiz() {
      if (!this.currentQuiz) return;
      const qId = this.currentQuiz.id;

      localStorage.removeItem(`med_quiz_answers_${qId}`);
      localStorage.removeItem(`med_quiz_flags_${qId}`);
      localStorage.removeItem(`med_quiz_submitted_${qId}`);
      localStorage.removeItem(`med_quiz_time_${qId}`);

      this.answers = {};
      this.flags.clear();
      this.isSubmitted = false;
      this.timerSeconds = 0;
      this.currentIndex = 0;
      this.syncCompactStatsCache();

      this.clearPacingInterval();
      this.pacingSeconds = 0;
      this.questionPacingMap = {};
      this.strikes = {};

      if (this.timerInterval) {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
      }

      this.dom.scorecardView.style.display = 'none';
      this.dom.activeView.style.display = 'block';
      if (this.isShufflingActive()) {
        this.filteredQuestions = this.prepareQuestionsForSession(this.shuffleArray([...this.allQuestions]));
      } else {
        this.filteredQuestions = this.prepareQuestionsForSession([...this.allQuestions]);
      }
      this.updateModePills();
      this.startTimerIfNeeded();
      this.renderCurrentQuestion();
    }

    returnToHub() {
      if (this.timerInterval) {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
      }
      this.clearPacingInterval();
      this.saveState();
      
      if (this.dom.courseFloatingActionBar) {
        this.dom.courseFloatingActionBar.style.display = 'none';
      }

      this.dom.activeView.style.display = 'none';
      this.dom.scorecardView.style.display = 'none';
      this.dom.hubView.style.display = 'block';
      this.renderHub();

      // Clean URL params
      window.history.pushState({}, '', window.location.pathname);
    }

    /* ==========================================================================
       LOCALSTORAGE PERSISTENCE
       ========================================================================== */
    saveState() {
      if (!this.currentQuiz) return;
      const qId = this.currentQuiz.id;
      try {
        localStorage.setItem(`med_quiz_answers_${qId}`, JSON.stringify(this.answers));
        localStorage.setItem(`med_quiz_flags_${qId}`, JSON.stringify(Array.from(this.flags)));
        localStorage.setItem(`med_quiz_submitted_${qId}`, JSON.stringify(this.isSubmitted));
        localStorage.setItem(`med_quiz_mode_${qId}`, this.mode);
        localStorage.setItem(`med_quiz_topic_${qId}`, this.activeTopic);
        localStorage.setItem(`med_quiz_time_${qId}`, this.timerSeconds.toString());
        this.syncCompactStatsCache();
      } catch (e) {
        console.warn("Could not save quiz state to localStorage:", e);
      }
    }

    restoreState() {
      if (!this.currentQuiz) return;
      const qId = this.currentQuiz.id;
      try {
        this.answers = this.loadStoredAnswers(qId);
        
        const storedFlags = localStorage.getItem(`med_quiz_flags_${qId}`);
        if (storedFlags) this.flags = new Set(JSON.parse(storedFlags));

        const storedSubmitted = localStorage.getItem(`med_quiz_submitted_${qId}`);
        if (storedSubmitted) this.isSubmitted = JSON.parse(storedSubmitted);

        const storedTopic = localStorage.getItem(`med_quiz_topic_${qId}`);
        if (storedTopic) this.activeTopic = storedTopic;

        const storedTime = localStorage.getItem(`med_quiz_time_${qId}`);
        if (storedTime) this.timerSeconds = parseInt(storedTime, 10) || 0;

      } catch (e) {
        console.warn("Could not restore quiz state:", e);
      }
    }

    loadStoredAnswers(quizId) {
      try {
        const stored = localStorage.getItem(`med_quiz_answers_${quizId}`);
        return stored ? JSON.parse(stored) : {};
      } catch (e) {
        return {};
      }
    }

    /* ==========================================================================
       KEYBOARD SHORTCUTS
       ========================================================================== */
    handleKeyboardShortcuts(e) {
      // Don't intercept when focusing input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (!this.dom.activeView || this.dom.activeView.style.display !== 'block') return;

      // Close modal on Escape
      if (this.dom.matrixModal && this.dom.matrixModal.classList.contains('is-open')) {
        if (e.key === 'Escape') {
          this.closeMatrixModal();
        }
        return;
      }

      const q = this.filteredQuestions && this.filteredQuestions[this.currentIndex];
      if (!q) return;

      const qKey = this.getQuestionKey(q);
      const isAnswered = this.answers.hasOwnProperty(qKey) || (q.id && String(q.id) === qKey && this.answers.hasOwnProperty(q.id));
      const isShortAnswer = Boolean(q.is_short_answer || !Array.isArray(q.options) || q.options.length === 0);

      if (e.key === 'ArrowLeft') {
        // Next in RTL
        e.preventDefault();
        this.goToNextQuestion();
      } else if (e.key === ' ' || e.key === 'Spacebar') {
        if (isShortAnswer && !isAnswered && !e.target.closest('button, [role="button"], a')) {
          e.preventDefault();
          this.revealShortAnswer();
        }
      } else if (e.key === 'Enter') {
        if (isShortAnswer && !isAnswered) {
          if (!e.target.closest('button, [role="button"], a')) {
            e.preventDefault();
            this.revealShortAnswer();
          }
        } else if (isAnswered && !e.target.closest('.quiz-top-toolbar button, .nav-arrows-bar button, .inline-question-jump-link, a')) {
          e.preventDefault();
          this.goToNextQuestion();
        }
      } else if (e.key === 'ArrowRight') {
        // Prev in RTL
        e.preventDefault();
        this.goToPrevQuestion();
      } else if (e.key === 'f' || e.key === 'F' || e.key === 'ب') {
        e.preventDefault();
        this.toggleFlagCurrent();
      } else if (e.key === 'Escape') {
        this.closeCourseDropdown();
        this.closeMatrixModal();
      } else if (['1', '2', '3', '4', '۱', '۲', '۳', '۴'].includes(e.key)) {
        e.preventDefault();
        const map = { '1': 1, '2': 2, '3': 3, '4': 4, '۱': 1, '۲': 2, '۳': 3, '۴': 4 };
        const num = map[e.key];
        if (q.options && q.options[num - 1]) {
          this.handleOptionSelection(q.options[num - 1].key);
        }
      } else if (['a', 'b', 'c', 'd', 'A', 'B', 'C', 'D'].includes(e.key)) {
        e.preventDefault();
        const letter = e.key.toUpperCase();
        if (q.options) {
          const letterIdx = ['A', 'B', 'C', 'D'].indexOf(letter);
          const found = (q._optionsShuffled && letterIdx >= 0 && q.options[letterIdx])
            ? q.options[letterIdx]
            : q.options.find(opt => opt.key.toUpperCase() === letter);
          if (found) {
            this.handleOptionSelection(found.key);
          }
        }
      }
    }

    updateHeaderMeta() {
      if (this.dom.activeQuizTitle && this.currentQuiz) {
        this.dom.activeQuizTitle.textContent = this.currentQuiz.title;
      }
      if (this.dom.activeView) {
        const backSpan = this.dom.activeView.querySelector('#btnBackToCourse span, #btnBackToHub span');
        if (backSpan) {
          backSpan.textContent = this.isPracticeOnlyQuiz() ? 'بازگشت به بانک‌ها' : 'فهرست مباحث';
        }
      }
    }

    escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  }

  // Instantiate and expose globally
  window.medicalQuiz = new MedicalQuizEngine();

  document.addEventListener('DOMContentLoaded', () => {
    window.medicalQuiz.init();
  });
})();
