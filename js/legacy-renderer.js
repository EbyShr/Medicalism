/**
 * MEDLECTA LEGACY LIGHTWEIGHT COMPONENT RENDERER
 * Renders pre-compiled NCD and Radiology chapters without loading the 615 KB component bundle.
 * Preserves exact section DOM structure and text nodes so saved V1 highlights remain 100% anchored.
 */

window.ComponentRenderer = {
  /**
   * Renders the complete chapter content into the reading container
   */
  renderChapter(chapter, container) {
    if (!chapter || !container) return;

    let isExamActive = false;
    try {
      isExamActive = window.StudyFeatures && typeof window.StudyFeatures.isExamCramModeActive === 'function'
        ? window.StudyFeatures.isExamCramModeActive()
        : (localStorage.getItem('medicalism_exam_cram_mode') === 'true');
    } catch (e) {
      isExamActive = false;
    }

    const hasExamSummary = Boolean(chapter.examSummaryHtml);
    const sectionsList = Array.isArray(chapter.sections) ? chapter.sections : [];

    let html = `
      <article class="chapter-article" id="${chapter.id}">
    `;

    if (hasExamSummary) {
      html += `
        <!-- Chapter View Mode Switcher Bar -->
        <div class="chapter-view-mode-bar" id="chapterViewModeBar">
          <div class="view-mode-tabs" role="tablist">
            <button type="button" class="view-mode-tab ${!isExamActive ? 'is-active' : ''}" id="btnTabDetailed" role="tab" aria-selected="${!isExamActive}" onclick="window.setChapterViewMode ? window.setChapterViewMode('detailed') : (window.StudyFeatures && window.StudyFeatures.applyExamCramMode(false, true))">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
              <span>📖 درسنامه کامل</span>
            </button>
            <button type="button" class="view-mode-tab ${isExamActive ? 'is-active' : ''}" id="btnTabSummary" role="tab" aria-selected="${isExamActive}" onclick="window.setChapterViewMode ? window.setChapterViewMode('exam') : (window.StudyFeatures && window.StudyFeatures.applyExamCramMode(true, true))">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
              <span>⚡ حالت آزمون / شب امتحان</span>
            </button>
          </div>
          <div style="font-size: 0.82rem; color: var(--text-muted); font-weight: 700;">
            ${isExamActive ? '⚡ در حال مطالعه خلاصه آزمونی و مرور سریع' : '📖 در حال مطالعه درسنامه جامع'}
          </div>
        </div>
      `;
    }

    html += `
        <!-- Detailed Chapter View Container -->
        <div class="detailed-chapter-view" id="detailedChapterView" style="${hasExamSummary && isExamActive ? 'display: none;' : ''}">
          <!-- Chapter Hero Banner -->
          <header class="chapter-hero">
          <div class="chapter-meta-tag">
            ${chapter.isExam && !chapter.isFlagship ? `
              <span style="background: linear-gradient(135deg, #a855f7 0%, #ec4899 100%); color: #ffffff; padding: 2px 10px; border-radius: var(--radius-full); font-weight: 800; box-shadow: 0 0 12px rgba(236, 72, 153, 0.45);">بخش ویژه کوئیز</span>
              <span>•</span>
              <span>کیس‌های تصویری و شبیه‌ساز بالینی</span>
              <span>•</span>
              <span>${chapter.estimatedReadTime}</span>
            ` : `
              <span>فصل ${chapter.number}</span>
              <span>•</span>
              <span>${chapter.totalSections} بخش بالینی و اپیدمیولوژیک</span>
              <span>•</span>
              <span>${chapter.estimatedReadTime}</span>
            `}
          </div>
          <h1 class="chapter-title">${chapter.title}</h1>
          <div class="chapter-attribution">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            <div>
              <strong>مرجع علمی:</strong> ${chapter.author} — ${chapter.authorAffiliation}
            </div>
          </div>
        </header>

        <!-- Chapter Mind-Map if present -->
        ${chapter.mindMapHtml || ''}

        <!-- Sections Stream -->
        <div class="sections-stream">
    `;

    sectionsList.forEach(section => {
      html += this.renderSection(section, chapter.id);
    });

    html += `
        </div>
    `;

    // Chapter Completion Status Button
    let isCompleted = false;
    try {
      isCompleted = window.StudyFeatures && typeof window.StudyFeatures.isChapterCompleted === 'function'
        ? window.StudyFeatures.isChapterCompleted(chapter.id)
        : false;
    } catch (e) {
      isCompleted = false;
    }

    html += `
      <div class="chapter-completion-action-bar">
        <button type="button" class="btn-toggle-chapter-completed ${isCompleted ? 'is-completed' : ''}" data-chapter-id="${chapter.id}" onclick="window.StudyFeatures && window.StudyFeatures.toggleChapterCompletion('${chapter.id}')" aria-label="نشان کردن وضعیت مطالعه فصل">
          <span class="completion-checkbox-box">${isCompleted ? '✓' : ''}</span>
          <span class="completion-text">${isCompleted ? 'مطالعه‌شده (ثبت‌شده در کارنامه)' : 'نشان کردن این فصل به عنوان مطالعه‌شده'}</span>
        </button>
      </div>
    `;

    // End-of-Chapter Quiz Cross-Link
    const QUIZ_CHAPTER_MAP = {
      'ch-13': { quiz: 'ncd-ihd-irapen', title: 'بیماری‌های ایسکمیک قلب (IHD) و برنامه ایراپن', desc: 'سنجش دانش بالینی و پروتکل‌های کشوری IHD، فاکتورهای خطر قلبی‌عروقی و ارزیابی ۱۰ ساله سکته‌ها' },
      'ch-06': { quiz: 'ncd-obesity', title: 'چاقی و اضافه وزن', desc: 'تست‌های تشخیصی، معیارهای BMI، شاخص‌های دور کمر و پروتکل‌های مداخله تغذیه‌ای و درمانی' },
      'ch-36': { quiz: 'ncd-cancer', title: 'اصول کلی غربالگری و اپیدمیولوژی سرطان‌ها', desc: 'برنامه‌های ملی غربالگری سرطان‌های روده بزرگ، پستان و دهانه رحم و عوامل خطر اپیدمیولوژیک' },
      'ch-09': { quiz: 'ncd-stroke', title: 'سکته‌های مغزی و بیماری‌های عروق مغز', desc: 'علائم هشداردهنده FAST، زمان طلایی درمان، مدیریت حاد ایسکمی و پروتکل‌های توانبخشی' },
      'ch-12': { quiz: 'ncd-mental-health', title: 'سلامت روان و اختلالات شایع روانپزشکی', desc: 'غربالگری افسردگی، اضطراب، پیشگیری از خودکشی و راهنماهای بالینی ادغام در شبکه بهداشتی' },
      'ch-03': { quiz: 'ncd-diabetes', title: 'دیابت و اختلالات متابولیک', desc: 'معیارهای تشخیصی ADA و کشوری، تارگت‌های قند خون، رژیم درمانی و عوارض ماکرو و میکروواسکولار' },
      'ch-05': { quiz: 'ncd-substance-abuse', title: 'پیشگیری و مدیریت سوءمصرف مواد', desc: 'روش‌های مداخله مختصر، مواد روان‌گردان، اوپیوییدها و استراتژی‌های کاهش آسیب' },
      'ch-14': { quiz: 'ncd-cancer-pathobiology', title: 'پاتوبیولوژی و بیولوژی مولکولی سرطان', desc: 'مسیرهای انکوژنز، ژن‌های سرکوب‌گر تومور، مارکرهای مولکولی و درمان‌های هدفمند' },
      'ch-07': { quiz: 'ncd-hypertension', title: 'پرفشاری خون (هیپرتانسیون) و مدیریت آن', desc: 'طبقه‌بندی فشار خون، تارگت‌های درمانی، خط اول داروها و بحران‌های فشار خون' },
      'ch-04': { quiz: 'ncd-tobacco-control', title: 'دخانیات و برنامه‌های کنترل مصرف تنباکو', desc: 'راهکارهای MPOWER سازمان جهانی بهداشت، نیکوتین‌تراپی و مشاوره‌های ترک دخانیات' },
      'ch-11': { quiz: 'ncd-student-exam-1', title: 'مجموعه آزمون جامع بالینی ۱', desc: 'سوالات تالیفی کلاسی، تحلیل سناریوهای کیس‌محور و ارزیابی جامع NCD' },
      'ch-15': { quiz: 'ncd-student-exam-2', title: 'مجموعه آزمون جامع بالینی ۲', desc: 'سوالات تحلیلی چندگزینه‌ای، پروتکل‌های پیشگیری و ارتقای سلامت' }
    };

    let quizUrl = './quiz.html';
    let quizTitle = 'بانک جامع سوالات و آزمون‌های تحلیلی';
    let quizDesc = 'شبیه‌ساز آزمون‌های پزشکی، تحلیل سناریوهای بالینی کشوری و کارنامه هوشمند عملکرد';

    if (QUIZ_CHAPTER_MAP[chapter.id]) {
      const qInfo = QUIZ_CHAPTER_MAP[chapter.id];
      quizUrl = `./quiz.html?quiz=${qInfo.quiz}&mode=study`;
      quizTitle = qInfo.title;
      quizDesc = qInfo.desc;
    } else if (chapter.id.startsWith('rad-') || chapter.courseId === 'radiology') {
      quizUrl = './radiology.html#rad-exam';
      quizTitle = 'آزمون تعاملی کیس‌های بالینی رادیولوژی';
      quizDesc = '۱۹ سناریوی تشخیصی تصویری با کادربندی پاتولوژی و ارزیابی مهارت خواندن کلیشه‌ها';
    }

    html += `
      <section class="chapter-quiz-crosslink-card" aria-label="سنجش یادگیری در بانک سوالات">
        <div class="quiz-crosslink-header">
          <div class="quiz-crosslink-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
          </div>
          <div class="quiz-crosslink-info">
            <span class="quiz-crosslink-badge">سنجش یادگیری این فصل در بانک سوالات</span>
            <h4 class="quiz-crosslink-title">${quizTitle}</h4>
            <p class="quiz-crosslink-desc">${quizDesc}</p>
          </div>
        </div>
        <div class="quiz-crosslink-action">
          <a href="${quizUrl}" class="btn-quiz-crosslink">
            <span>ورود به آزمون و سنجش یادگیری</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(180deg);">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </a>
        </div>
      </section>
    `;

    // Chapter Navigation Footer (Progression between chapters)
    const chapters = window.ACTIVE_REGISTRY || window.CHAPTERS_REGISTRY || [];
    const currentIndex = chapters.findIndex(c => c.id === chapter.id);
    const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
    const nextChapter = (currentIndex >= 0 && currentIndex < chapters.length - 1) ? chapters[currentIndex + 1] : null;

    if (prevChapter || nextChapter) {
      html += `
        <footer class="chapter-nav-footer">
          <div class="chapter-nav-cards">
            ${prevChapter ? `
              <a href="#${prevChapter.id}" class="chapter-nav-card prev-chapter-card" data-chapter-target="${prevChapter.id}">
                <div class="card-direction">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(180deg);"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                  فصل قبلی
                </div>
                <div class="card-ch-title">فصل ${prevChapter.number}: ${prevChapter.shortTitle || prevChapter.title}</div>
                <div class="card-meta">${prevChapter.totalSections} بخش • ${prevChapter.estimatedReadTime}</div>
              </a>
            ` : '<div></div>'}
            ${nextChapter ? `
              <a href="#${nextChapter.id}" class="chapter-nav-card next-chapter-card" data-chapter-target="${nextChapter.id}">
                <div class="card-direction">
                  فصل بعدی
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                </div>
                <div class="card-ch-title">فصل ${nextChapter.number}: ${nextChapter.shortTitle || nextChapter.title}</div>
                <div class="card-meta">${nextChapter.totalSections} بخش • ${nextChapter.estimatedReadTime}</div>
              </a>
            ` : '<div></div>'}
          </div>
        </footer>
      `;
    }

    html += `
        </div> <!-- /detailedChapterView -->
    `;

    if (hasExamSummary) {
      html += `
        <!-- High-Yield Clean Exam Summary View Container -->
        <div class="exam-summary-view" id="examSummaryView" style="${isExamActive ? '' : 'display: none;'}">
          ${chapter.examSummaryHtml}
        </div>
      `;
    }

    html += `
      </article>
    `;

    container.innerHTML = html;
    try {
      this.bindSectionActions(container);
    } catch (e) {
      console.warn('Section actions bind warning:', e);
    }

    const toggleMindmapBtn = container.querySelector('#btnToggleMindmap, .btn-toggle-mindmap');
    if (toggleMindmapBtn) {
      toggleMindmapBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof window.toggleMindmapSection === 'function') {
          window.toggleMindmapSection(toggleMindmapBtn);
        }
      });
    }

    try {
      if (window.RadiologyModule && typeof window.RadiologyModule.bindContainerEvents === 'function') {
        window.RadiologyModule.bindContainerEvents(container);
      }
      if (window.ExamModule && typeof window.ExamModule.bindContainerEvents === 'function') {
        window.ExamModule.bindContainerEvents(container);
      }
    } catch (e) {
      console.warn('Module container bind warning:', e);
    }
  },

  /**
   * Renders an individual section using pre-compiled contentHtml (or live ExamModule for rad-exam)
   */
  renderSection(section, chapterId) {
    let isBookmarked = false;
    try {
      isBookmarked = window.appState ? window.appState.isBookmarked(section.id) : false;
    } catch (e) {
      isBookmarked = false;
    }

    if (chapterId === 'rad-exam') {
      const examBody = window.ExamModule ? window.ExamModule.renderExamSection(section, chapterId) : `<p>${section.summary || ''}</p>`;
      return `
        <div class="study-section exam-study-section-clean" id="${section.id}" data-chapter-id="${chapterId}" style="background: transparent; border: none; padding: 0; box-shadow: none;">
          ${examBody}
        </div>
      `;
    }

    let sectionBody = section.contentHtml || `<p>${section.summary || ''}</p>`;
    if (sectionBody.indexOf('<!--RAD_GALLERY:') !== -1 &&
        window.RadiologyModule && typeof window.RadiologyModule.renderGallery === 'function') {
      sectionBody = sectionBody.replace(/<!--RAD_GALLERY:([^:]+):([^>]+)-->/g, function (_m, chId, secId) {
        return window.RadiologyModule.renderGallery(secId, chId);
      });
    }

    return `
      <section class="study-section" id="${section.id}" data-chapter-id="${chapterId}">
        <div class="section-header-row">
          <div>
            <h2>
              ${section.badge ? `<span class="section-heading-badge" style="display: inline-flex; align-items: center; font-size: 0.72rem; font-weight: 800; padding: 2px 8px; border-radius: var(--radius-full); background: rgba(225, 29, 72, 0.12); color: #e11d48; margin-inline-end: 8px; border: 1px solid rgba(225, 29, 72, 0.25); vertical-align: middle;">${section.badge}</span>` : ''}
              <span>${section.title}</span>
            </h2>
            ${section.latinTitle ? `<div class="brand-subtitle latin-term">${section.latinTitle}</div>` : ''}
          </div>
          <div class="section-actions">
            <button class="action-mini-btn btn-bookmark ${isBookmarked ? 'is-bookmarked' : ''}" 
                    data-section-id="${section.id}" 
                    title="${isBookmarked ? 'حذف نشانک' : 'افزودن نشانک'}" 
                    aria-label="نشانک‌گذاری این بخش">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="${isBookmarked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
              </svg>
            </button>
            <button class="action-mini-btn btn-copy-link" 
                    data-section-id="${section.id}" 
                    title="کپی لینک مستقیم به این بخش" 
                    aria-label="کپی لینک بخش">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
              </svg>
            </button>
          </div>
        </div>
        <div class="section-content">
          ${sectionBody}
        </div>
      </section>
    `;
  },

  bindSectionActions(container) {
    container.querySelectorAll('.btn-bookmark').forEach(btn => {
      btn.addEventListener('click', () => {
        const secId = btn.getAttribute('data-section-id');
        if (window.appState && secId) {
          const isAdded = window.appState.toggleBookmark(secId);
          btn.classList.toggle('is-bookmarked', isAdded);
          btn.setAttribute('title', isAdded ? 'حذف نشانک' : 'افزودن نشانک');
          const svg = btn.querySelector('svg');
          if (svg) svg.setAttribute('fill', isAdded ? 'currentColor' : 'none');
          if (typeof window.showToast === 'function') {
            window.showToast(isAdded ? 'بخش به نشانک‌ها اضافه شد' : 'بخش از نشانک‌ها حذف شد');
          }
        }
      });
    });

    container.querySelectorAll('.btn-copy-link').forEach(btn => {
      btn.addEventListener('click', () => {
        const secId = btn.getAttribute('data-section-id');
        const url = window.location.origin + window.location.pathname + '#' + secId;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => {
            if (typeof window.showToast === 'function') {
              window.showToast('لینک بخش در کلیپ‌بورد کپی شد');
            }
          }).catch(() => {
            if (typeof window.showToast === 'function') {
              window.showToast('آدرس مستقیم: #' + secId);
            }
          });
        } else if (typeof window.showToast === 'function') {
          window.showToast('آدرس مستقیم: #' + secId);
        }
      });
    });

    container.querySelectorAll('.chapter-nav-card').forEach(card => {
      card.addEventListener('click', (e) => {
        e.preventDefault();
        const chTarget = card.getAttribute('data-chapter-target');
        if (chTarget && window.appState) {
          window.appState.setActiveChapter(chTarget);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          history.pushState(null, null, `#${chTarget}`);
        }
      });
    });
  }
};
