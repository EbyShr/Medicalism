/**
 * MEDICAL STUDY WEBAPP - STUDY FEATURES
 * Continuous font zoom, font family switcher, bookmarks drawer, reading progress, focus mode, and toasts.
 */

window.StudyFeatures = {
  init() {
    this.initFontControls();
    this.initReadingProgress();
    this.initBookmarksModal();
    this.initFocusMode();
    this.initThemeToggle();
    this.initChapterCompletion();
    this.initTextHighlighter();
    this.initExamCramMode();
  },

  /**
   * Continuous Font Zoom (A- / A+) and Font Family Selector
   */
  initFontControls() {
    const zoomInBtn = document.getElementById('zoomInBtn');
    const zoomOutBtn = document.getElementById('zoomOutBtn');
    const zoomDisplay = document.getElementById('zoomDisplay');
    const fontSelect = document.getElementById('fontSelect');

    if (!window.appState) return;

    // Apply initial state
    const updateZoomUI = (scale) => {
      if (zoomDisplay) {
        zoomDisplay.textContent = Math.round(scale * 100) + '%';
      }
    };

    updateZoomUI(window.appState.fontScale);
    window.appState.setFontScale(window.appState.fontScale); // apply to CSS

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', () => {
        window.appState.zoomIn();
      });
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', () => {
        window.appState.zoomOut();
      });
    }

    if (zoomDisplay) {
      zoomDisplay.addEventListener('click', () => {
        window.appState.resetZoom();
        window.showToast('اندازه قلم به مقدار پیش‌فرض ۱۰۰٪ بازنشانی شد');
      });
    }

    window.appState.subscribe('fontScale', (scale) => {
      updateZoomUI(scale);
    });

    // Font Family Select (Desktop & Mobile)
    const fontSelects = [document.getElementById('fontSelect'), document.getElementById('mobileFontSelect')].filter(Boolean);
    
    fontSelects.forEach(sel => {
      sel.value = window.appState.fontFamily;
      sel.addEventListener('change', (e) => {
        window.appState.setFontFamily(e.target.value);
        fontSelects.forEach(other => { if (other !== sel) other.value = e.target.value; });
        window.showToast(`قلم متن به «${sel.options[sel.selectedIndex].text}» تغییر یافت`);
      });
    });

    window.appState.subscribe('fontFamily', (fam) => {
      fontSelects.forEach(sel => { sel.value = fam; });
    });

    window.appState.setFontFamily(window.appState.fontFamily); // apply initial
  },

  /**
   * Global Theme Toggle
   */
  initThemeToggle() {
    const toggleBtn = document.getElementById('themeToggleBtn');
    if (!toggleBtn || !window.appState) return;

    const updateIcon = (theme) => {
      const sunIcon = toggleBtn.querySelector('.icon-sun');
      const moonIcon = toggleBtn.querySelector('.icon-moon');
      if (sunIcon && moonIcon) {
        if (theme === 'dark') {
          sunIcon.style.display = 'block';
          moonIcon.style.display = 'none';
          toggleBtn.setAttribute('title', 'تغییر به حالت روشن');
        } else {
          sunIcon.style.display = 'none';
          moonIcon.style.display = 'block';
          toggleBtn.setAttribute('title', 'تغییر به حالت تاریک');
        }
      }
    };

    updateIcon(window.appState.theme);
    document.documentElement.setAttribute('data-theme', window.appState.theme);

    toggleBtn.addEventListener('click', () => {
      if (window.MedicalismShell) {
        const next = window.appState.theme === 'dark' ? 'light' : 'dark';
        window.MedicalismShell.setTheme(next);
      } else {
        window.appState.toggleTheme();
      }
    });

    window.appState.subscribe('theme', (theme) => {
      updateIcon(theme);
    });
  },

  /**
   * Real-time Reading Progress Bar (GPU-composited --read-progress via rAF)
   */
  initReadingProgress() {
    const bar = document.getElementById('readingProgressBar');
    if (!bar) return;

    let rafPending = false;
    const update = () => {
      rafPending = false;
      const scrollPos = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
      const docHeight = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        document.body.scrollHeight - window.innerHeight,
        0
      );
      const ratio = docHeight > 0 ? Math.min(Math.max(scrollPos / docHeight, 0), 1) : 0;
      bar.style.setProperty('--read-progress', ratio.toFixed(4));
    };

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(update);
      }
    };

    if (!window.MedicalismShell) {
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
    }
    this._updateReadingProgress = update;
    update();
  },

  /**
   * Bookmarks Manager & Modal Dialog
   */
  initBookmarksModal() {
    const openBtn = document.getElementById('bookmarksToggleBtn');
    const backdrop = document.getElementById('bookmarksModalBackdrop');
    const listContainer = document.getElementById('bookmarksList');
    const countBadge = document.getElementById('bookmarksCountBadge');

    if (!window.appState) return;

    const updateBadge = (bookmarks) => {
      if (countBadge) {
        countBadge.textContent = bookmarks.length;
        countBadge.style.display = bookmarks.length > 0 ? 'inline-flex' : 'none';
      }
    };

    updateBadge(window.appState.bookmarks);
    window.appState.subscribe('bookmarks', (bms) => updateBadge(bms));

    const renderBookmarksList = () => {
      if (!listContainer) return;
      const bms = window.appState.bookmarks;
      const chapters = window.ACTIVE_REGISTRY || window.CHAPTERS_REGISTRY || [];

      if (bms.length === 0) {
        listContainer.innerHTML = `
          <div class="search-empty">
            هیچ بخشی هنوز نشانک‌گذاری نشده است.<br>
            برای ذخیره بخش‌ها و مرور سریع، روی آیکون نشانک کنار عنوان هر بخش کلیک کنید.
          </div>
        `;
        return;
      }

      let html = '';
      bms.forEach(secId => {
        let foundSec = null;
        let foundCh = null;

        for (const ch of chapters) {
          const s = ch.sections.find(sec => sec.id === secId);
          if (s) {
            foundSec = s;
            foundCh = ch;
            break;
          }
        }

        if (foundSec && foundCh) {
          html += `
            <div class="search-result-item" style="display: flex; flex-direction: row; align-items: center; justify-content: space-between;">
              <div style="flex: 1; cursor: pointer;" class="bookmark-jump-target" data-target-id="${foundSec.id}">
                <div class="search-result-meta">
                  <span class="search-result-chapter-badge">فصل ${foundCh.number}</span>
                  <span class="search-result-title">${foundSec.title}</span>
                </div>
                <div class="search-result-snippet">${foundSec.summary || ''}</div>
              </div>
              <button class="action-mini-btn btn-remove-bm" data-section-id="${foundSec.id}" title="حذف نشانک" style="margin-inline-start: var(--space-2);">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>
          `;
        }
      });

      listContainer.innerHTML = html;

      // Click to jump
      listContainer.querySelectorAll('.bookmark-jump-target').forEach(el => {
        el.addEventListener('click', () => {
          const id = el.getAttribute('data-target-id');
          if (id && window.AppNavigation) {
            if (backdrop) backdrop.classList.remove('is-active');
            document.body.style.overflow = '';
            window.AppNavigation.scrollToSection(id);
          }
        });
      });

      // Remove button
      listContainer.querySelectorAll('.btn-remove-bm').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = btn.getAttribute('data-section-id');
          if (id) {
            window.appState.toggleBookmark(id);
            renderBookmarksList();
          }
        });
      });
    };

    if (openBtn && backdrop) {
      openBtn.addEventListener('click', () => {
        renderBookmarksList();
        backdrop.classList.add('is-active');
        document.body.style.overflow = 'hidden';
      });

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          backdrop.classList.remove('is-active');
          document.body.style.overflow = '';
        }
      });

      const closeBtn = document.getElementById('bookmarksCloseBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          backdrop.classList.remove('is-active');
          document.body.style.overflow = '';
        });
      }
    }
  },

  /**
   * Distraction-Free Focus Mode Toggle
   */
  initFocusMode() {
    const focusBtn = document.getElementById('focusModeToggleBtn');
    if (!focusBtn || !window.appState) return;

    focusBtn.addEventListener('click', () => {
      window.appState.toggleFocusMode();
    });

    window.appState.subscribe('focusMode', (enabled) => {
      focusBtn.classList.toggle('is-active', enabled);
      focusBtn.setAttribute('title', enabled ? 'خروج از حالت تمرکز' : 'ورود به حالت تمرکز مطالعه');
      window.showToast(enabled ? 'حالت تمرکز فعال شد (نوارهای جانبی پنهان شدند)' : 'حالت تمرکز غیرفعال شد');
    });
  },

  /**
   * Chapter Completion Tracking & Study Progress
   */
  STORAGE_KEY_COMPLETED: 'med_completed_chapters',

  toPersianDigits(num) {
    if (num === null || num === undefined) return '';
    const id = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return num.toString().replace(/[0-9]/g, function (w) {
      return id[+w];
    });
  },

  getCompletedChapters() {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY_COMPLETED);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn('Error reading completed chapters:', e);
      return [];
    }
  },

  isChapterCompleted(chapterId) {
    if (!chapterId) return false;
    try {
      const completed = this.getCompletedChapters();
      return Array.isArray(completed) && completed.indexOf(chapterId) !== -1;
    } catch (e) {
      return false;
    }
  },

  toggleChapterCompletion(chapterId) {
    if (!chapterId) return false;
    let completed = this.getCompletedChapters();
    const index = completed.indexOf(chapterId);
    let isNowCompleted = false;

    if (index >= 0) {
      completed.splice(index, 1);
      isNowCompleted = false;
    } else {
      completed.push(chapterId);
      isNowCompleted = true;
    }

    try {
      localStorage.setItem(this.STORAGE_KEY_COMPLETED, JSON.stringify(completed));
    } catch (e) {
      console.warn('Error saving completed chapters:', e);
    }

    // 1. Update button state in active chapter view
    document.querySelectorAll(`.btn-toggle-chapter-completed[data-chapter-id="${chapterId}"]`).forEach(btn => {
      btn.classList.toggle('is-completed', isNowCompleted);
      const box = btn.querySelector('.completion-checkbox-box');
      if (box) box.textContent = isNowCompleted ? '✓' : '';
      const text = btn.querySelector('.completion-text');
      if (text) {
        text.textContent = isNowCompleted
          ? 'مطالعه‌شده (ثبت‌شده در کارنامه)'
          : 'نشان کردن این فصل به عنوان مطالعه‌شده';
      }
    });

    // 2. Update indicator badge in sidebar & mobile drawer nav trees
    document.querySelectorAll(`[data-nav-chapter="${chapterId}"]`).forEach(item => {
      item.classList.toggle('is-chapter-completed', isNowCompleted);
      const badge = item.querySelector('.nav-chapter-completed-badge');
      if (badge) {
        badge.style.display = isNowCompleted ? 'inline-flex' : 'none';
      }
    });

    // 3. Update Study Progress Widget
    this.updateStudyProgressWidget();

    // 4. Notify user with toast
    if (typeof window.showToast === 'function') {
      window.showToast(
        isNowCompleted
          ? 'فصل به عنوان مطالعه‌شده در کارنامه ثبت شد ✓'
          : 'علامت مطالعه این فصل برداشته شد'
      );
    }

    return isNowCompleted;
  },

  updateStudyProgressWidget() {
    const chapters = window.ACTIVE_REGISTRY || window.CHAPTERS_REGISTRY || [];
    const validChapters = chapters.filter(c => !c.isExam);
    const totalCount = validChapters.length > 0 ? validChapters.length : 30;

    const completed = this.getCompletedChapters();
    const completedSet = new Set(completed);
    const currentCompletedCount = validChapters.filter(c => completedSet.has(c.id)).length;

    const percentage = totalCount > 0 ? Math.round((currentCompletedCount / totalCount) * 100) : 0;

    const statsText = `${this.toPersianDigits(currentCompletedCount)} از ${this.toPersianDigits(totalCount)} فصل (${this.toPersianDigits(percentage)}٪)`;

    // Update desktop widget
    const statsEl = document.getElementById('studyProgressStats');
    const fillEl = document.getElementById('studyProgressFill');
    if (statsEl) statsEl.textContent = statsText;
    if (fillEl) fillEl.style.width = `${percentage}%`;

    // Update mobile widget
    const mobStatsEl = document.getElementById('mobileStudyProgressStats');
    const mobFillEl = document.getElementById('mobileStudyProgressFill');
    if (mobStatsEl) mobStatsEl.textContent = statsText;
    if (mobFillEl) mobFillEl.style.width = `${percentage}%`;
  },

  initChapterCompletion() {
    this.updateStudyProgressWidget();

    // Also update widget and reading progress bar when chapter changes
    if (window.appState) {
      window.appState.subscribe('activeChapterId', () => {
        this.updateStudyProgressWidget();
        setTimeout(() => {
          if (typeof this._updateReadingProgress === 'function') {
            this._updateReadingProgress();
          }
        }, 120);
      });
    }
  },

  /* ==========================================================================
     FEATURE 1: OFFLINE PERSISTENT TEXT HIGHLIGHTER (هایلایت متون آفلاین)
     ========================================================================== */
  STORAGE_KEY_HIGHLIGHTS: 'medicalism_highlights_v1',
  _activeRange: null,
  _activeMark: null,

  getHighlights() {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY_HIGHLIGHTS);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn('Error reading highlights:', e);
      return [];
    }
  },

  saveHighlights(highlights) {
    try {
      const safeHighlights = Array.isArray(highlights) ? highlights : [];
      localStorage.setItem(this.STORAGE_KEY_HIGHLIGHTS, JSON.stringify(safeHighlights));
    } catch (e) {
      console.warn('Error saving highlights:', e);
    }
    this.updateHighlightsBadge();
  },

  updateHighlightsBadge() {
    try {
      const list = this.getHighlights();
      const count = Array.isArray(list) ? list.length : 0;
      const badges = document.querySelectorAll('#highlightsCountBadge, #mobileHighlightsCountBadge');
      badges.forEach(badge => {
        badge.textContent = this.toPersianDigits(count);
        badge.style.display = count > 0 ? 'inline-flex' : 'none';
      });
      const modalPill = document.getElementById('highlightsModalCountPill');
      if (modalPill) {
        modalPill.textContent = `${this.toPersianDigits(count)} مورد`;
      }
      if (window.MedicalismShell && typeof window.MedicalismShell.syncDock === 'function') {
        window.MedicalismShell.syncDock();
      }
    } catch (e) {
      console.warn('Error updating highlights badge:', e);
    }
  },

  ensureHighlightPopover() {
    let popover = document.getElementById('highlightPopover');
    if (!popover) {
      popover = document.createElement('div');
      popover.id = 'highlightPopover';
      popover.className = 'highlight-popover';
      popover.setAttribute('role', 'toolbar');
      popover.setAttribute('aria-label', 'ابزار هایلایت متنی');
      popover.innerHTML = `
        <div class="popover-swatches">
          <button type="button" class="swatch-btn color-yellow" data-color="yellow" title="هایلایت زرد (#fef08a)" aria-label="رنگ زرد"></button>
          <button type="button" class="swatch-btn color-green" data-color="green" title="هایلایت سبز (#bbf7d0)" aria-label="رنگ سبز"></button>
          <button type="button" class="swatch-btn color-pink" data-color="pink" title="هایلایت صورتی (#fbcfe8)" aria-label="رنگ صورتی"></button>
          <button type="button" class="swatch-btn color-blue" data-color="blue" title="هایلایت آبی (#bae6fd)" aria-label="رنگ آبی"></button>
        </div>
        <div class="popover-divider" id="popoverDivider" style="display: none;"></div>
        <button type="button" class="btn-delete-hl" id="popoverDeleteBtn" title="حذف هایلایت (🗑️)" aria-label="حذف هایلایت" style="display: none;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          <span>حذف هایلایت (🗑️)</span>
        </button>
      `;
      document.body.appendChild(popover);

      // Prevent mousedown inside popover from deselecting text selection!
      popover.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });

      // Swatches selection
      popover.querySelectorAll('.swatch-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const color = btn.getAttribute('data-color');
          this.applyHighlightColor(color);
        });
      });

      // Delete button
      const delBtn = popover.querySelector('#popoverDeleteBtn');
      if (delBtn) {
        delBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.deleteActiveHighlight();
        });
      }
    }
    return popover;
  },

  showPopoverForSelection(range) {
    const popover = this.ensureHighlightPopover();
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    this._activeRange = range;
    this._activeMark = null;

    const delBtn = document.getElementById('popoverDeleteBtn');
    const divider = document.getElementById('popoverDivider');
    if (delBtn) delBtn.style.display = 'none';
    if (divider) divider.style.display = 'none';

    popover.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('is-active'));
    this.positionPopover(popover, rect);
  },

  showPopoverForMark(mark) {
    const popover = this.ensureHighlightPopover();
    const rect = mark.getBoundingClientRect();

    this._activeMark = mark;
    this._activeRange = null;

    const delBtn = document.getElementById('popoverDeleteBtn');
    const divider = document.getElementById('popoverDivider');
    if (delBtn) delBtn.style.display = 'inline-flex';
    if (divider) divider.style.display = 'block';

    const currentColor = mark.getAttribute('data-color') || 'yellow';
    popover.querySelectorAll('.swatch-btn').forEach(b => {
      b.classList.toggle('is-active', b.getAttribute('data-color') === currentColor);
    });

    this.positionPopover(popover, rect);
  },

  isBottomBarMode() {
    return window.innerWidth < 1024 || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  },

  positionPopover(popover, rect) {
    if (this.isBottomBarMode()) {
      popover.style.display = 'flex';
      popover.style.left = '';
      popover.style.top = '';
      popover.classList.remove('popover-below');
      popover.classList.add('popover-bottom-dock');
      return;
    }

    popover.classList.remove('popover-bottom-dock');
    popover.style.display = 'flex';
    const popoverWidth = popover.offsetWidth || 190;
    const popoverHeight = popover.offsetHeight || 38;

    let x = rect.left + (rect.width / 2);
    const padding = 12;
    x = Math.max(popoverWidth / 2 + padding, Math.min(window.innerWidth - popoverWidth / 2 - padding, x));

    // Place popover BELOW text selection by default to avoid collision with OS/browser selection toolbar (Copy, Share, etc.)
    let y = rect.bottom + 10;
    let isBelow = true;

    // Only flip above if placing below would overflow the viewport bottom edge
    if (rect.bottom + 10 + popoverHeight > window.innerHeight) {
      if (rect.top - popoverHeight - 10 > 0) {
        y = rect.top - 10;
        isBelow = false;
      }
    }

    popover.style.left = `${x}px`;
    popover.style.top = `${y}px`;
    popover.classList.toggle('popover-below', isBelow);
  },

  hideHighlightPopover() {
    const popover = document.getElementById('highlightPopover');
    if (popover) {
      popover.style.display = 'none';
      popover.classList.remove('popover-bottom-dock');
    }
    this._activeRange = null;
    this._activeMark = null;
  },

  escapeAttrValue(val) {
    return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  },

  getReadingRoot() {
    return document.querySelector('#chapterContentArea, .chapter-content, #main-content');
  },

  resolveAnchorContainer(nodeOrEl, readingRoot) {
    const root = readingRoot || this.getReadingRoot() || document.body;
    const rawEl = nodeOrEl
      ? (nodeOrEl.nodeType === Node.ELEMENT_NODE ? nodeOrEl : nodeOrEl.parentElement)
      : null;

    const findContained = (selector) => {
      if (!rawEl || typeof rawEl.closest !== 'function') return null;
      const found = rawEl.closest(selector);
      if (!found) return null;
      if (root && root !== document.body && !root.contains(found)) return null;
      return found;
    };

    const secEl = findContained('[data-section-id]:not(button):not(a):not(svg), .section-card, .study-section, .chapter-section');
    const secId = secEl ? (secEl.getAttribute('data-section-id') || secEl.id || '') : '';

    const blkEl = findContained('[data-block-id]');
    if (blkEl) {
      return {
        el: blkEl,
        anchorType: 'block',
        blockId: blkEl.getAttribute('data-block-id') || '',
        sectionId: secId,
        secEl
      };
    }

    if (secEl) {
      return {
        el: secEl,
        anchorType: 'section',
        blockId: '',
        sectionId: secId,
        secEl
      };
    }

    return {
      el: root || document.body,
      anchorType: 'chapter',
      blockId: '',
      sectionId: '',
      secEl: null
    };
  },

  buildTextMap(container) {
    const segments = [];
    const parts = [];
    let total = 0;
    if (!container) return { flatText: '', segments };

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    let tn;
    while ((tn = walker.nextNode())) {
      if (tn.parentElement && tn.parentElement.closest('script, style')) continue;
      const txt = tn.nodeValue || '';
      if (!txt.length) continue;
      segments.push({ node: tn, start: total, end: total + txt.length, length: txt.length });
      parts.push(txt);
      total += txt.length;
    }

    return { flatText: parts.join(''), segments };
  },

  domPointToFlatOffset(container, segments, node, offset) {
    if (!segments || segments.length === 0) return 0;
    if (node && node.nodeType === Node.TEXT_NODE) {
      for (let i = 0; i < segments.length; i++) {
        if (segments[i].node === node) {
          return segments[i].start + Math.max(0, Math.min(offset, segments[i].length));
        }
      }
    }
    if (!container || !node) return 0;
    try {
      const preRange = document.createRange();
      preRange.setStart(container, 0);
      preRange.setEnd(node, offset);
      let acc = 0;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (preRange.comparePoint(seg.node, seg.length) <= 0) {
          acc = seg.end;
        } else {
          break;
        }
      }
      return acc;
    } catch (err) {
      return 0;
    }
  },

  measureRangeInContainer(range, container) {
    if (!range || !container) return null;
    const map = this.buildTextMap(container);
    if (!map.flatText) return null;

    let rawStart = this.domPointToFlatOffset(container, map.segments, range.startContainer, range.startOffset);
    let rawEnd = this.domPointToFlatOffset(container, map.segments, range.endContainer, range.endOffset);
    if (rawEnd < rawStart) {
      const tmp = rawStart;
      rawStart = rawEnd;
      rawEnd = tmp;
    }
    if (rawEnd <= rawStart) return null;

    const rawSlice = map.flatText.slice(rawStart, rawEnd);
    const leadMatch = rawSlice.match(/^\s*/);
    const trailMatch = rawSlice.match(/\s*$/);
    const leadWs = leadMatch ? leadMatch[0].length : 0;
    const trailWs = trailMatch ? trailMatch[0].length : 0;

    const startOffset = rawStart + leadWs;
    const endOffset = rawEnd - trailWs;
    if (endOffset <= startOffset) return null;

    return {
      startOffset,
      endOffset,
      exact: map.flatText.slice(startOffset, endOffset),
      prefix: map.flatText.slice(Math.max(0, startOffset - 32), startOffset),
      suffix: map.flatText.slice(endOffset, Math.min(map.flatText.length, endOffset + 32)),
      flatText: map.flatText
    };
  },

  scoreQuoteCandidate(flatText, candStart, candEnd, savedPrefix, savedSuffix) {
    const p = (savedPrefix || '').slice(-32);
    const s = (savedSuffix || '').slice(0, 32);
    const candP = flatText.slice(Math.max(0, candStart - 32), candStart);
    const candS = flatText.slice(candEnd, Math.min(flatText.length, candEnd + 32));

    let pScore = 0;
    if (p.length === 0 && candP.length === 0) {
      pScore = 8;
    } else if (p.length > 0 && candP.length > 0) {
      const len = Math.min(p.length, candP.length);
      let contig = 0;
      let posMatches = 0;
      let stillContig = true;
      for (let i = 1; i <= len; i++) {
        if (p[p.length - i] === candP[candP.length - i]) {
          posMatches++;
          if (stillContig) contig++;
        } else {
          stillContig = false;
        }
      }
      pScore = contig * 2 + posMatches;
    }

    let sScore = 0;
    if (s.length === 0 && candS.length === 0) {
      sScore = 8;
    } else if (s.length > 0 && candS.length > 0) {
      const len = Math.min(s.length, candS.length);
      let contig = 0;
      let posMatches = 0;
      let stillContig = true;
      for (let i = 0; i < len; i++) {
        if (s[i] === candS[i]) {
          posMatches++;
          if (stillContig) contig++;
        } else {
          stillContig = false;
        }
      }
      sScore = contig * 2 + posMatches;
    }

    return pScore + sScore;
  },

  normalizeWithIndexMap(str, stripAllSpaceAndZwnj) {
    const chars = [];
    const origIndices = [];
    let lastWasSpace = false;

    for (let i = 0; i < str.length; i++) {
      let ch = str[i];
      if (ch === 'ي') ch = 'ی';
      else if (ch === 'ك') ch = 'ک';

      if (ch === '\u200B' || ch === '\u200D' || ch === '\u200E' || ch === '\u200F' || ch === '\uFEFF') {
        continue;
      }

      if (stripAllSpaceAndZwnj) {
        if (ch === '\u200C' || ch === '\u00A0' || /\s/.test(ch)) {
          continue;
        }
        chars.push(ch);
        origIndices.push(i);
      } else {
        if (ch === '\u00A0' || /\s/.test(ch)) {
          if (!lastWasSpace && chars.length > 0) {
            chars.push(' ');
            origIndices.push(i);
            lastWasSpace = true;
          }
          continue;
        }
        lastWasSpace = false;
        chars.push(ch);
        origIndices.push(i);
      }
    }

    if (!stripAllSpaceAndZwnj && chars.length > 0 && chars[chars.length - 1] === ' ') {
      chars.pop();
      origIndices.pop();
    }

    return { norm: chars.join(''), origIndices };
  },

  resolveQuoteInFlatText(flatText, h) {
    const exact = (h && (h.exact || h.text)) || '';
    if (!exact || !flatText) return null;

    const savedPrefix = typeof h.prefix === 'string' ? h.prefix : '';
    const savedSuffix = typeof h.suffix === 'string' ? h.suffix : '';
    const hasOffsets = typeof h.startOffset === 'number' &&
      typeof h.endOffset === 'number' &&
      Number.isFinite(h.startOffset) &&
      Number.isFinite(h.endOffset);

    // 1. Fast exact hit with context verification
    if (
      hasOffsets &&
      h.startOffset >= 0 &&
      h.endOffset > h.startOffset &&
      h.endOffset <= flatText.length &&
      flatText.slice(h.startOffset, h.endOffset) === exact
    ) {
      const actP = flatText.slice(Math.max(0, h.startOffset - 32), h.startOffset);
      const actS = flatText.slice(h.endOffset, Math.min(flatText.length, h.endOffset + 32));
      const pLen = Math.min(actP.length, savedPrefix.length, 32);
      const sLen = Math.min(actS.length, savedSuffix.length, 32);
      const pOk = !savedPrefix
        ? (h.anchorVersion === 2 ? actP.length === 0 : true)
        : (pLen > 0 ? actP.slice(-pLen) === savedPrefix.slice(-pLen) : actP.length === 0);
      const sOk = !savedSuffix
        ? (h.anchorVersion === 2 ? actS.length === 0 : true)
        : (sLen > 0 ? actS.slice(0, sLen) === savedSuffix.slice(0, sLen) : actS.length === 0);

      if (pOk && sOk) {
        return { start: h.startOffset, end: h.endOffset, exactMatch: true };
      }
    }

    // 2. Collect ALL exact occurrences in flatText
    const candidates = [];
    const seen = new Set();
    let idx = flatText.indexOf(exact);
    while (idx !== -1) {
      const end = idx + exact.length;
      const key = idx + ':' + end;
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push({ start: idx, end, fallback: false });
      }
      idx = flatText.indexOf(exact, idx + 1);
    }

    // 3. Whitespace / ZWNJ-tolerant fallback when exact string did not match
    let usedFallback = false;
    if (candidates.length === 0) {
      const collectNormalized = (stripAll) => {
        const hay = this.normalizeWithIndexMap(flatText, stripAll);
        const needle = this.normalizeWithIndexMap(exact, stripAll).norm;
        if (!needle) return;
        let mIdx = hay.norm.indexOf(needle);
        while (mIdx !== -1) {
          const origStart = hay.origIndices[mIdx];
          const origEnd = hay.origIndices[mIdx + needle.length - 1] + 1;
          if (origEnd > origStart && (origEnd - origStart) <= exact.length * 2 + 16) {
            const key = origStart + ':' + origEnd;
            if (!seen.has(key)) {
              seen.add(key);
              candidates.push({ start: origStart, end: origEnd, fallback: true });
            }
          }
          mIdx = hay.norm.indexOf(needle, mIdx + 1);
        }
      };

      collectNormalized(false);
      if (candidates.length === 0) {
        collectNormalized(true);
      }
      usedFallback = candidates.length > 0;
    }

    if (candidates.length === 0) return null;

    // 4. Score candidates by 32-char prefix/suffix match; break ties ONLY by proximity to startOffset
    const pNorm = usedFallback ? this.normalizeWithIndexMap(savedPrefix, true).norm : '';
    const sNorm = usedFallback ? this.normalizeWithIndexMap(savedSuffix, true).norm : '';

    let best = null;
    let bestScore = -1;
    let bestFallbackScore = -1;
    let bestDist = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const sc = this.scoreQuoteCandidate(flatText, c.start, c.end, savedPrefix, savedSuffix);
      let fbSc = 0;
      if (usedFallback) {
        const cP = this.normalizeWithIndexMap(flatText.slice(Math.max(0, c.start - 48), c.start), true).norm;
        const cS = this.normalizeWithIndexMap(flatText.slice(c.end, Math.min(flatText.length, c.end + 48)), true).norm;
        fbSc = this.scoreQuoteCandidate(cP + cS, cP.length, cP.length, pNorm, sNorm);
      }
      const dist = hasOffsets ? Math.abs(c.start - h.startOffset) : c.start;

      if (
        sc > bestScore ||
        (sc === bestScore && fbSc > bestFallbackScore) ||
        (sc === bestScore && fbSc === bestFallbackScore && dist < bestDist)
      ) {
        best = c;
        bestScore = sc;
        bestFallbackScore = fbSc;
        bestDist = dist;
      }
    }

    return best ? {
      start: best.start,
      end: best.end,
      exactMatch: flatText.slice(best.start, best.end) === exact
    } : null;
  },

  wrapSpanInContainer(container, start, end, id, color) {
    if (!container || end <= start) return null;

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    const targets = [];
    let pos = 0;
    let tn;

    while ((tn = walker.nextNode())) {
      if (tn.parentElement && tn.parentElement.closest('script, style')) continue;
      const len = tn.nodeValue ? tn.nodeValue.length : 0;
      if (!len) continue;

      const nodeStart = pos;
      const nodeEnd = pos + len;
      pos = nodeEnd;

      if (nodeEnd <= start) continue;
      if (nodeStart >= end) break;

      // Never nest <mark.user-highlight>, but pos already advanced over its text!
      if (tn.parentElement && tn.parentElement.closest('mark.user-highlight')) continue;

      const sOff = Math.max(0, start - nodeStart);
      const eOff = Math.min(len, end - nodeStart);
      if (eOff <= sOff) continue;

      const slice = tn.nodeValue.slice(sOff, eOff);
      if (
        slice.trim().length === 0 &&
        (/[\r\n\t]/.test(slice) || (tn.parentElement && /^(UL|OL|TABLE|TBODY|THEAD|TFOOT|TR|SECTION|ARTICLE|MAIN|NAV|HEADER|FOOTER|DIV)$/i.test(tn.parentElement.tagName)))
      ) {
        continue;
      }

      targets.push({ tn, sOff, eOff });
    }

    if (targets.length === 0) return null;

    let firstMark = null;
    for (let i = targets.length - 1; i >= 0; i--) {
      const item = targets[i];
      const node = item.tn;
      if (!node.parentNode) continue;
      if (item.eOff < node.nodeValue.length) node.splitText(item.eOff);
      const mid = item.sOff > 0 ? node.splitText(item.sOff) : node;
      const mark = document.createElement('mark');
      mark.className = 'user-highlight';
      mark.setAttribute('data-color', color || 'yellow');
      mark.setAttribute('data-id', id);
      mark.setAttribute('title', 'برای ویرایش یا حذف کلیک کنید');
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
      this.attachMarkEvents(mark);
      firstMark = mark;
    }

    return firstMark;
  },

  unwrapHighlightMarks(marks) {
    const parentsToNormalize = new Set();
    const arr = Array.isArray(marks) ? marks : Array.from(marks || []);
    arr.forEach(seg => {
      if (!seg) return;
      const parent = seg.parentNode;
      const block = seg.closest ? seg.closest('[data-block-id], [data-section-id]:not(button):not(a):not(svg), .section-card, .study-section, .chapter-section, p, li') : null;
      if (parent) {
        parentsToNormalize.add(parent);
        while (seg.firstChild) parent.insertBefore(seg.firstChild, seg);
        parent.removeChild(seg);
      }
      if (block) parentsToNormalize.add(block);
    });
    parentsToNormalize.forEach(el => {
      if (el && typeof el.normalize === 'function') el.normalize();
    });
  },

  wrapRangeSafely(range, id, color) {
    if (!range || range.collapsed) return null;
    let root = range.commonAncestorContainer;
    if (!root) return null;
    if (root.nodeType !== Node.ELEMENT_NODE) root = root.parentNode;
    if (!root) return null;

    const measured = this.measureRangeInContainer(range, root);
    if (!measured) return null;
    return this.wrapSpanInContainer(root, measured.startOffset, measured.endOffset, id, color);
  },

  recolorHighlightMark(mark, color, opts) {
    if (!mark) return false;
    const id = mark.getAttribute('data-id');
    document.querySelectorAll(`mark.user-highlight[data-id="${this.escapeAttrValue(id)}"]`).forEach(m => {
      m.setAttribute('data-color', color);
    });
    const highlights = this.getHighlights();
    const item = highlights.find(h => h.id === id);
    if (item) {
      item.color = color;
      this.saveHighlights(highlights);
    }
    if ((!opts || !opts.silent) && typeof window.showToast === 'function') {
      window.showToast('رنگ هایلایت تغییر یافت');
    }
    return true;
  },

  createHighlightFromRange(range, color, opts) {
    if (!range || range.collapsed) return null;

    const readingRoot = this.getReadingRoot() || document.body;
    const anchor = this.resolveAnchorContainer(range.commonAncestorContainer, readingRoot);
    const measured = this.measureRangeInContainer(range, anchor.el);
    if (!measured || !measured.exact) return null;

    const highlightId = 'hl_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const chapterId = window.appState ? window.appState.activeChapterId : 'ch-27';

    const secEl = anchor.secEl;
    const secHeadingEl = secEl ? secEl.querySelector('h2, h3') : null;
    const secTitle = (secHeadingEl && secHeadingEl.textContent) ? secHeadingEl.textContent.trim() : '';

    const chapters = window.ACTIVE_REGISTRY || window.CHAPTERS_REGISTRY || [];
    const chObj = chapters.find(c => c.id === chapterId);
    const chapterTitle = chObj ? (chObj.title || `فصل ${chObj.number}`) : chapterId;

    let mark = null;
    try {
      mark = this.wrapSpanInContainer(
        anchor.el,
        measured.startOffset,
        measured.endOffset,
        highlightId,
        color || 'yellow'
      );
    } catch (err) {
      console.warn('Could not wrap range safely in mark:', err);
    }

    if (!mark) return null;

    const highlights = this.getHighlights();
    highlights.push({
      id: highlightId,
      chapterId,
      sectionId: anchor.sectionId,
      blockId: anchor.blockId,
      anchorType: anchor.anchorType,
      anchorVersion: 2,
      sectionTitle: secTitle,
      chapterTitle,
      color: color || 'yellow',
      text: measured.exact,
      exact: measured.exact,
      prefix: measured.prefix,
      suffix: measured.suffix,
      startOffset: measured.startOffset,
      endOffset: measured.endOffset,
      createdAt: Date.now()
    });
    this.saveHighlights(highlights);

    const cramTarget = anchor.el && anchor.el.closest ? (anchor.el.closest('p, li') || anchor.el) : anchor.el;
    if (this.isExamCramModeActive() && cramTarget) {
      cramTarget.classList.add('cram-keep-visible');
    }

    if ((!opts || !opts.silent) && typeof window.showToast === 'function') {
      window.showToast('متن با موفقیت هایلایت شد ✓');
    }

    return mark;
  },

  deleteHighlightMark(mark, opts) {
    if (!mark) return false;
    const id = mark.getAttribute('data-id');
    const segs = id
      ? Array.from(document.querySelectorAll(`mark.user-highlight[data-id="${this.escapeAttrValue(id)}"]`))
      : [mark];
    if (segs.length === 0) segs.push(mark);

    this.unwrapHighlightMarks(segs);

    const highlights = this.getHighlights().filter(h => h.id !== id);
    this.saveHighlights(highlights);

    if (this._activeMark && this._activeMark.getAttribute('data-id') === id) {
      this.hideHighlightPopover();
    }
    if ((!opts || !opts.silent) && typeof window.showToast === 'function') {
      window.showToast('هایلایت حذف شد');
    }
    return true;
  },

  applyHighlightColor(color) {
    // 1. Changing color of an existing highlight
    if (this._activeMark) {
      this.recolorHighlightMark(this._activeMark, color);
      this.hideHighlightPopover();
      return;
    }

    // 2. Creating a new highlight from selection
    const selection = window.getSelection();
    let range = this._activeRange;
    if (!range && selection && selection.rangeCount > 0) {
      range = selection.getRangeAt(0);
    }
    if (!range) {
      this.hideHighlightPopover();
      return;
    }

    this.createHighlightFromRange(range, color);
    this.hideHighlightPopover();
    if (window.getSelection) {
      window.getSelection().removeAllRanges();
    }
  },

  deleteActiveHighlight() {
    if (!this._activeMark) {
      this.hideHighlightPopover();
      return;
    }
    this.deleteHighlightMark(this._activeMark);
    this.hideHighlightPopover();
  },

  deleteHighlightById(id) {
    // If marks currently in active DOM, unwrap all segments and normalize
    const segs = Array.from(document.querySelectorAll(`mark.user-highlight[data-id="${this.escapeAttrValue(id)}"]`));
    this.unwrapHighlightMarks(segs);

    const highlights = this.getHighlights().filter(h => h.id !== id);
    this.saveHighlights(highlights);
    this.renderHighlightsModalList();

    if (typeof window.showToast === 'function') {
      window.showToast('هایلایت حذف شد');
    }
  },

  attachMarkEvents(mark) {
    if (!mark) return;
    mark.addEventListener('click', (e) => {
      if (document.body.classList.contains('brush-highlight-mode')) return;
      e.stopPropagation();
      e.preventDefault();
      this.showPopoverForMark(mark);
    });
  },

  findTextRange(root, text, prefix, suffix) {
    if (!root || !text) return null;
    const map = this.buildTextMap(root);
    const resolved = this.resolveQuoteInFlatText(map.flatText, {
      exact: text,
      text,
      prefix,
      suffix
    });
    if (!resolved) return null;

    let startNode = null;
    let startOffset = 0;
    let endNode = null;
    let endOffset = 0;
    for (let i = 0; i < map.segments.length; i++) {
      const seg = map.segments[i];
      if (!startNode && seg.end > resolved.start) {
        startNode = seg.node;
        startOffset = resolved.start - seg.start;
      }
      if (startNode && seg.end >= resolved.end) {
        endNode = seg.node;
        endOffset = resolved.end - seg.start;
        break;
      }
    }
    if (!startNode || !endNode) return null;

    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    return range;
  },

  getContainerDepth(el) {
    let d = 0;
    let cur = el;
    while (cur && cur.parentElement) {
      d++;
      cur = cur.parentElement;
    }
    return d;
  },

  findSegmentEndpoint(segments, flatPos, isEnd) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (isEnd ? seg.end >= flatPos : seg.end > flatPos) {
        return seg.node;
      }
    }
    return null;
  },

  reapplyChapterHighlights(chapterId) {
    try {
      if (!chapterId) return;
      const allHighlights = this.getHighlights();
      if (!Array.isArray(allHighlights) || allHighlights.length === 0) return;

      const highlights = allHighlights.filter(
        h => h && typeof h === 'object' && h.chapterId === chapterId && h.id && (h.exact || h.text)
      );
      if (highlights.length === 0) return;

      const container = this.getReadingRoot();
      if (!container || !container.innerHTML || container.innerHTML.trim().length === 0) return;

      // Phase 1: Resolve ALL highlight spans against pure text BEFORE any DOM mutation
      const mapCache = new Map();
      const getMap = (el) => {
        if (!mapCache.has(el)) mapCache.set(el, this.buildTextMap(el));
        return mapCache.get(el);
      };

      const buckets = new Map();
      let didHeal = false;

      highlights.forEach(h => {
        try {
          if (document.querySelector(`mark.user-highlight[data-id="${this.escapeAttrValue(h.id)}"]`)) return;

          const candidates = [];
          if (h.blockId) {
            const blk = container.querySelector(`[data-block-id="${this.escapeAttrValue(h.blockId)}"]`);
            if (blk) candidates.push(blk);
          }
          if (h.sectionId) {
            const escSec = this.escapeAttrValue(h.sectionId);
            const sec = container.querySelector(`[data-section-id="${escSec}"]:not(button):not(a):not(svg)`) ||
              document.getElementById(h.sectionId);
            if (sec && (sec === container || container.contains(sec)) && candidates.indexOf(sec) === -1) {
              candidates.push(sec);
            }
          }
          if (candidates.indexOf(container) === -1) {
            candidates.push(container);
          }

          let resolved = null;
          let targetEl = null;
          for (let i = 0; i < candidates.length; i++) {
            const candEl = candidates[i];
            const candMap = getMap(candEl);
            const hit = this.resolveQuoteInFlatText(candMap.flatText, h);
            if (hit) {
              resolved = hit;
              targetEl = candEl;
              break;
            }
          }
          if (!resolved || !targetEl) return;

          // Refine to smallest stable container ([data-block-id], falling back to [data-section-id] / .section-card)
          let targetMap = getMap(targetEl);
          const sNode = this.findSegmentEndpoint(targetMap.segments, resolved.start, false);
          const eNode = this.findSegmentEndpoint(targetMap.segments, resolved.end, true);
          if (sNode && eNode) {
            const sAnchor = this.resolveAnchorContainer(sNode, container);
            const eAnchor = this.resolveAnchorContainer(eNode, container);
            if (
              sAnchor.el === eAnchor.el &&
              sAnchor.el !== targetEl &&
              targetEl.contains(sAnchor.el) &&
              (sAnchor.anchorType === 'block' || targetEl === container)
            ) {
              const refinedMap = getMap(sAnchor.el);
              const r = document.createRange();
              const sSeg = targetMap.segments.find(seg => seg.node === sNode);
              const eSeg = targetMap.segments.find(seg => seg.node === eNode);
              if (sSeg && eSeg) {
                r.setStart(sNode, resolved.start - sSeg.start);
                r.setEnd(eNode, resolved.end - eSeg.start);
                const refinedMeasured = this.measureRangeInContainer(r, sAnchor.el);
                if (refinedMeasured && refinedMeasured.exact) {
                  targetEl = sAnchor.el;
                  targetMap = refinedMap;
                  resolved = {
                    start: refinedMeasured.startOffset,
                    end: refinedMeasured.endOffset,
                    exactMatch: true
                  };
                }
              }
            }
          }

          // Auto-heal drifted or legacy highlight entries in-place without deleting
          const anchorMeta = this.resolveAnchorContainer(targetEl, container);
          const matchedExact = targetMap.flatText.slice(resolved.start, resolved.end);
          const matchedPrefix = targetMap.flatText.slice(Math.max(0, resolved.start - 32), resolved.start);
          const matchedSuffix = targetMap.flatText.slice(resolved.end, Math.min(targetMap.flatText.length, resolved.end + 32));

          if (
            h.anchorVersion !== 2 ||
            h.startOffset !== resolved.start ||
            h.endOffset !== resolved.end ||
            h.exact !== matchedExact ||
            h.text !== matchedExact ||
            h.prefix !== matchedPrefix ||
            h.suffix !== matchedSuffix ||
            (h.blockId || '') !== anchorMeta.blockId ||
            (h.anchorType || '') !== anchorMeta.anchorType ||
            (!h.sectionId && anchorMeta.sectionId)
          ) {
            h.exact = matchedExact;
            h.text = matchedExact;
            h.prefix = matchedPrefix;
            h.suffix = matchedSuffix;
            h.startOffset = resolved.start;
            h.endOffset = resolved.end;
            h.blockId = anchorMeta.blockId;
            if (anchorMeta.sectionId) h.sectionId = anchorMeta.sectionId;
            h.anchorType = anchorMeta.anchorType;
            h.anchorVersion = 2;
            didHeal = true;
          }

          if (!buckets.has(targetEl)) buckets.set(targetEl, []);
          buckets.get(targetEl).push({
            highlight: h,
            start: resolved.start,
            end: resolved.end
          });
        } catch (itemErr) {
          console.warn('Reapply single highlight warning:', itemErr);
        }
      });

      if (didHeal) {
        this.saveHighlights(allHighlights);
      }

      // Phase 2: Wrap ALL resolved spans in STRICT REVERSE ORDER (descending startOffset)
      const sortedContainers = Array.from(buckets.keys()).sort(
        (a, b) => this.getContainerDepth(b) - this.getContainerDepth(a)
      );

      sortedContainers.forEach(targetEl => {
        const spans = buckets.get(targetEl);
        spans.sort((a, b) => (b.start - a.start) || (a.end - b.end));
        spans.forEach(span => {
          try {
            this.wrapSpanInContainer(
              targetEl,
              span.start,
              span.end,
              span.highlight.id,
              span.highlight.color || 'yellow'
            );
          } catch (err) {
            console.warn('Reapply highlight error:', span.highlight.id, err);
          }
        });
      });

      if (this.isExamCramModeActive()) {
        this.scanExamCramElements(container);
      }
    } catch (err) {
      console.warn('Highlight restoration warning (non-fatal):', err);
    }
  },

  initTextHighlighter() {
    try {
      this.updateHighlightsBadge();
    } catch (e) {
      console.warn('Highlights badge update warning:', e);
    }

    // 1. Listen for mouseup / touchend / selectionchange inside chapter content
    const READING_SEL = '#chapterContentArea, .chapter-content, #main-content';
    const onSelectionCheck = () => {
      setTimeout(() => {
        if (document.body.classList.contains('brush-highlight-mode')) return;
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
          return;
        }

        const text = selection.toString().trim();
        if (text.length < 2) return;

        const range = selection.getRangeAt(0);
        const container = document.querySelector(READING_SEL);
        if (!container || !container.contains(range.commonAncestorContainer)) {
          return;
        }

        this.showPopoverForSelection(range);
      }, 30);
    };

    document.addEventListener('mouseup', (e) => {
      if (document.body.classList.contains('brush-highlight-mode')) return;
      if (e.target && e.target.closest && e.target.closest('#highlightPopover')) return;
      if (e.target && e.target.closest && e.target.closest('mark.user-highlight')) return;
      onSelectionCheck();
    });

    document.addEventListener('touchend', (e) => {
      if (document.body.classList.contains('brush-highlight-mode')) return;
      if (e.target && e.target.closest && e.target.closest('#highlightPopover')) return;
      if (e.target && e.target.closest && e.target.closest('mark.user-highlight')) return;
      onSelectionCheck();
    });

    let selTimer = null;
    document.addEventListener('selectionchange', () => {
      if (document.body.classList.contains('brush-highlight-mode')) return;
      if (!this.isBottomBarMode()) return;
      clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
          if (this._activeRange && !this._activeMark) {
            this.hideHighlightPopover();
          }
          return;
        }
        const text = selection.toString().trim();
        if (text.length < 2) return;
        const range = selection.getRangeAt(0);
        const container = document.querySelector(READING_SEL);
        if (container && container.contains(range.commonAncestorContainer)) {
          this._activeRange = range;
          const popover = document.getElementById('highlightPopover');
          if (popover && popover.style.display === 'flex' && !this._activeMark) return;
          this.showPopoverForSelection(range);
        }
      }, 260);
    });

    document.addEventListener('contextmenu', (e) => {
      const container = document.querySelector(READING_SEL);
      if (container && container.contains(e.target) && document.body.classList.contains('brush-highlight-mode')) {
        e.preventDefault();
      }
    });

    // 2. Hide popover when clicking elsewhere
    document.addEventListener('click', (e) => {
      const popover = document.getElementById('highlightPopover');
      if (!popover || popover.style.display === 'none') return;
      if (popover.contains(e.target)) return;
      if (e.target && e.target.closest && e.target.closest('mark.user-highlight')) return;

      this.hideHighlightPopover();
    });

    // 3. Re-apply highlights on initial load (after chapter HTML is injected)
    const activeChId = window.appState ? window.appState.activeChapterId : 'ch-27';
    setTimeout(() => {
      try {
        this.reapplyChapterHighlights(activeChId);
      } catch (e) {
        console.warn('Initial highlight restoration warning:', e);
      }
    }, 150);

    // 4. Re-apply highlights on chapter changes
    if (window.appState) {
      window.appState.subscribe('activeChapterId', (newChId) => {
        setTimeout(() => {
          try {
            this.reapplyChapterHighlights(newChId);
          } catch (e) {
            console.warn('Chapter switch highlight restoration warning:', e);
          }
        }, 120);
      });
    }

    // 5. Initialize Highlights Modal Drawer
    this.initHighlightsModal();
  },

  initHighlightsModal() {
    const triggerBtns = document.querySelectorAll('#highlightsToggleBtn, #mobileHighlightsBtn');
    const backdrop = document.getElementById('highlightsModalBackdrop');
    const closeBtn = document.getElementById('highlightsCloseBtn');
    const clearAllBtn = document.getElementById('clearAllHighlightsBtn');
    const printBtn = document.getElementById('printHighlightsBtn');

    triggerBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        this.openHighlightsModal();
      });
    });

    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          this.closeHighlightsModal();
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this.closeHighlightsModal();
      });
    }

    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        this.clearAllHighlights();
      });
    }

    if (printBtn) {
      printBtn.addEventListener('click', () => {
        this.printHighlightsSummary();
      });
    }
  },

  openHighlightsModal() {
    const backdrop = document.getElementById('highlightsModalBackdrop');
    if (!backdrop) return;
    this.renderHighlightsModalList();
    backdrop.classList.add('is-active');
    document.body.style.overflow = 'hidden';
  },

  closeHighlightsModal() {
    const backdrop = document.getElementById('highlightsModalBackdrop');
    if (backdrop) {
      backdrop.classList.remove('is-active');
      document.body.style.overflow = '';
    }
  },

  renderHighlightsModalList() {
    const container = document.getElementById('highlightsList');
    if (!container) return;

    const highlights = this.getHighlights();
    if (highlights.length === 0) {
      container.innerHTML = `
        <div class="search-empty" style="text-align: center; padding: 40px 20px;">
          <div style="font-size: 32px; margin-bottom: 12px;">🖍️</div>
          <div style="font-weight: 700; font-size: 15px; margin-bottom: 6px;">هنوز متنی هایلایت نشده است</div>
          <div style="color: var(--text-muted); font-size: 13px; max-width: 360px; margin: 0 auto; line-height: 1.6;">
            هنگام مطالعه، هر جمله یا عبارتی را در متن انتخاب کنید تا نوار ابزار هایلایت باز شود و آن را با رنگ‌های مختلف ذخیره کنید.
          </div>
        </div>
      `;
      return;
    }

    const groups = {};
    highlights.forEach(h => {
      if (!groups[h.chapterId]) groups[h.chapterId] = [];
      groups[h.chapterId].push(h);
    });

    const chapters = window.ACTIVE_REGISTRY || window.CHAPTERS_REGISTRY || [];
    const colorNames = {
      yellow: 'زرد',
      green: 'سبز',
      pink: 'صورتی',
      blue: 'آبی'
    };
    const colorHexes = {
      yellow: '#fef08a',
      green: '#bbf7d0',
      pink: '#fbcfe8',
      blue: '#bae6fd'
    };

    let html = '';
    for (const chId in groups) {
      const items = groups[chId];
      const chObj = chapters.find(c => c.id === chId);
      const chTitle = chObj ? chObj.title : (items[0].chapterTitle || chId);
      const chNum = chObj ? `فصل ${this.toPersianDigits(chObj.number)}` : chId;

      html += `
        <div class="highlights-chapter-group">
          <div class="highlights-chapter-header">
            <span class="highlights-ch-badge">${chNum}</span>
            <span class="highlights-ch-title">${this.escapeHtml(chTitle)}</span>
            <span class="highlights-ch-count">${this.toPersianDigits(items.length)} هایلایت</span>
          </div>
          <div class="highlights-items-container">
      `;

      items.forEach(item => {
        const cHex = colorHexes[item.color] || '#fef08a';
        const cName = colorNames[item.color] || 'زرد';
        html += `
          <div class="highlight-item-card" data-highlight-id="${item.id}" data-chapter-id="${item.chapterId}">
            <div class="highlight-item-color-bar" style="background-color: ${cHex};"></div>
            <div class="highlight-item-body btn-jump-to-highlight" data-highlight-id="${item.id}" data-chapter-id="${item.chapterId}" data-section-id="${item.sectionId || ''}">
              <div class="highlight-item-meta">
                <span class="highlight-color-tag color-${item.color}">${cName}</span>
                ${item.sectionTitle ? `<span class="highlight-section-badge">${this.escapeHtml(item.sectionTitle)}</span>` : ''}
              </div>
              <blockquote class="highlight-text-quote" style="border-right-color: ${cHex};">
                «${this.escapeHtml(item.text)}»
              </blockquote>
            </div>
            <div class="highlight-item-actions">
              <button type="button" class="action-mini-btn btn-delete-single-hl" data-highlight-id="${item.id}" title="حذف هایلایت" aria-label="حذف هایلایت">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              </button>
            </div>
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    }

    container.innerHTML = html;

    // Attach click to jump
    container.querySelectorAll('.btn-jump-to-highlight').forEach(el => {
      el.addEventListener('click', () => {
        const hlId = el.getAttribute('data-highlight-id');
        const chId = el.getAttribute('data-chapter-id');
        const secId = el.getAttribute('data-section-id');
        this.jumpToHighlight(hlId, chId, secId);
      });
    });

    // Attach delete single
    container.querySelectorAll('.btn-delete-single-hl').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const hlId = btn.getAttribute('data-highlight-id');
        this.deleteHighlightById(hlId);
      });
    });
  },

  jumpToHighlight(hlId, chapterId, sectionId) {
    this.closeHighlightsModal();

    const doScroll = () => {
      const mark = document.querySelector(`mark.user-highlight[data-id="${this.escapeAttrValue(hlId)}"]`);
      if (mark) {
        let cur = mark;
        while (cur && cur !== document.body) {
          if (cur.tagName === 'DETAILS') {
            cur.open = true;
          }
          if (
            cur.classList &&
            (cur.classList.contains('timeline-panel') || cur.classList.contains('v2-tl-panel')) &&
            !cur.classList.contains('is-active')
          ) {
            const card = cur.closest ? (cur.closest('.v2-timeline-card, .timeline-card') || cur.parentElement) : cur.parentElement;
            const mIdx = cur.getAttribute('data-milestone-index');
            const tlId = cur.getAttribute('data-tl-panel');
            const tabBtn = card && (
              (mIdx !== null ? card.querySelector(`[data-tl-node][data-milestone-index="${this.escapeAttrValue(mIdx)}"], button[data-milestone-index="${this.escapeAttrValue(mIdx)}"]`) : null) ||
              (tlId ? card.querySelector(`[data-tl-node="${this.escapeAttrValue(tlId)}"]`) : null)
            );
            if (tabBtn) {
              tabBtn.click();
            } else if (card) {
              card.querySelectorAll('.timeline-panel, .v2-tl-panel').forEach(p => {
                p.classList.toggle('is-active', p === cur);
              });
            } else {
              cur.classList.add('is-active');
            }
          }
          cur = cur.parentElement;
        }
        requestAnimationFrame(() => {
          mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
          mark.classList.add('highlight-jump-pulse');
          setTimeout(() => mark.classList.remove('highlight-jump-pulse'), 2500);
        });
      } else if (sectionId && window.AppNavigation) {
        window.AppNavigation.scrollToSection(sectionId);
      }
    };

    if (window.appState && window.appState.activeChapterId !== chapterId) {
      window.appState.setActiveChapter(chapterId);
      setTimeout(doScroll, 200);
    } else {
      doScroll();
    }
  },

  clearAllHighlights() {
    if (!confirm('آیا از پاک کردن تمامی هایلایت‌های ذخیره‌شده در این دوره اطمینان دارید؟')) return;

    localStorage.removeItem(this.STORAGE_KEY_HIGHLIGHTS);

    this.unwrapHighlightMarks(document.querySelectorAll('mark.user-highlight'));

    this.updateHighlightsBadge();
    this.renderHighlightsModalList();
    if (typeof window.showToast === 'function') {
      window.showToast('تمامی هایلایت‌ها با موفقیت پاک شدند');
    }
  },

  printHighlightsSummary() {
    const highlights = this.getHighlights();
    if (highlights.length === 0) {
      alert('هایلایتی برای چاپ وجود ندارد.');
      return;
    }

    const chapters = window.ACTIVE_REGISTRY || window.CHAPTERS_REGISTRY || [];
    const groups = {};
    highlights.forEach(h => {
      if (!groups[h.chapterId]) groups[h.chapterId] = [];
      groups[h.chapterId].push(h);
    });

    let contentHtml = `
      <div style="direction: rtl; font-family: Tahoma, Vazirmatn, sans-serif; padding: 24px; color: #1e293b;">
        <header style="border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
          <h1 style="font-size: 20px; color: #0284c7; margin: 0 0 6px 0;">مدیکالیسم البرز — چکیده و خلاصه هایلایت‌های درسی</h1>
          <p style="font-size: 12px; color: #64748b; margin: 0;">مجموع ${this.toPersianDigits(highlights.length)} مورد هایلایت کلیدی استخراج‌شده برای مرور سریع و شب امتحان</p>
        </header>
    `;

    for (const chId in groups) {
      const chObj = chapters.find(c => c.id === chId);
      const chTitle = chObj ? `فصل ${this.toPersianDigits(chObj.number)}: ${chObj.title}` : chId;
      contentHtml += `
        <div style="margin-bottom: 22px; page-break-inside: avoid;">
          <h2 style="font-size: 15px; background: #f1f5f9; padding: 6px 12px; border-radius: 6px; margin: 0 0 10px 0; border-right: 4px solid #0284c7;">
            ${this.escapeHtml(chTitle)}
          </h2>
          <ul style="list-style-type: none; padding: 0; margin: 0;">
      `;
      groups[chId].forEach(item => {
        contentHtml += `
          <li style="margin-bottom: 10px; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
            ${item.sectionTitle ? `<div style="font-size: 11px; font-weight: bold; color: #0284c7; margin-bottom: 4px;">${this.escapeHtml(item.sectionTitle)}</div>` : ''}
            <div style="font-size: 13px; line-height: 1.6;">«${this.escapeHtml(item.text)}»</div>
          </li>
        `;
      });
      contentHtml += `</ul></div>`;
    }

    contentHtml += `</div>`;

    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.write(`
        <!DOCTYPE html>
        <html lang="fa" dir="rtl">
        <head>
          <meta charset="UTF-8">
          <title>خلاصه هایلایت‌ها | مدیکالیسم</title>
          <style>
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          ${contentHtml}
          <script>
            window.onload = function() { window.print(); };
          <\/script>
        </body>
        </html>
      `);
      printWin.document.close();
    }
  },

  /* ==========================================================================
     FEATURE 2: "⚡ حالت شب امتحان" (NIGHT-BEFORE-EXAM HIGH-YIELD MODE)
     ========================================================================== */
  STORAGE_KEY_CRAM: 'medicalism_exam_cram_mode',

  isExamCramModeActive() {
    try {
      return localStorage.getItem(this.STORAGE_KEY_CRAM) === 'true';
    } catch (e) {
      return false;
    }
  },

  initExamCramMode() {
    const toggleBtns = document.querySelectorAll('#examCramToggleBtn, #mobileExamCramToggleBtn');
    if (toggleBtns.length === 0) {
      return; // Course has no cram mode support; never hide paragraphs on boot
    }
    const isInitiallyActive = this.isExamCramModeActive();

    this.applyExamCramMode(isInitiallyActive, false);

    toggleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const nextState = !this.isExamCramModeActive();
        this.applyExamCramMode(nextState, true);
      });
    });

    if (window.appState) {
      window.appState.subscribe('activeChapterId', () => {
        if (this.isExamCramModeActive()) {
          setTimeout(() => {
            this.applyExamCramMode(true, false);
          }, 120);
        }
      });
    }
  },

  applyExamCramMode(active, notify = true) {
    try {
      localStorage.setItem(this.STORAGE_KEY_CRAM, active ? 'true' : 'false');
    } catch (e) {}

    const containers = [
      document.getElementById('chapterContentArea'),
      document.querySelector('.chapter-content'),
      document.querySelector('.app-shell'),
      document.body
    ].filter(Boolean);

    containers.forEach(c => {
      c.classList.toggle('exam-cram-mode', active);
    });

    document.querySelectorAll('#examCramToggleBtn, #mobileExamCramToggleBtn').forEach(btn => {
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.title = active ? '📖 بازگشت به درسنامه کامل' : '⚡ حالت آزمون / شب امتحان (مرور سریع)';
      const label = btn.querySelector('.exam-cram-desktop-label');
      if (label) {
        label.textContent = active ? 'درسنامه کامل' : 'شب امتحان';
      }
    });

    const contentArea = document.getElementById('chapterContentArea') || document.querySelector('.chapter-content');
    const detailedView = document.getElementById('detailedChapterView');
    const summaryView = document.getElementById('examSummaryView');

    // TRUE VIEW-SWAP: If dedicated exam summary view is available in current chapter
    if (detailedView && summaryView) {
      detailedView.style.display = active ? 'none' : 'block';
      summaryView.style.display = active ? 'block' : 'none';

      // Update tabs on chapter-view-mode-bar if present
      const tabDetailed = document.getElementById('btnTabDetailed');
      const tabSummary = document.getElementById('btnTabSummary');
      if (tabDetailed && tabSummary) {
        tabDetailed.classList.toggle('is-active', !active);
        tabDetailed.setAttribute('aria-selected', !active ? 'true' : 'false');
        tabSummary.classList.toggle('is-active', active);
        tabSummary.setAttribute('aria-selected', active ? 'true' : 'false');
      }

      // Hide generic banner because dedicated summary view has its own rich hero banner
      const banner = document.getElementById('examCramBanner');
      if (banner) banner.style.display = 'none';

      if (active && contentArea) {
        contentArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      try {
        window.dispatchEvent(new CustomEvent('cramModeChanged', { detail: { active } }));
      } catch (e) {}

      try {
      window.dispatchEvent(new CustomEvent('cramModeChanged', { detail: { active } }));
    } catch (e) {}

    if (notify && typeof window.showToast === 'function') {
        window.showToast(
          active
            ? '⚡ حالت آزمون و مرور سریع شب امتحان فعال شد'
            : '📖 حالت مطالعه کامل درسنامه فعال شد'
        );
      }
      return;
    }

    // Fallback for chapters that do not yet have a dedicated examSummaryHtml
    let banner = document.getElementById('examCramBanner');

    if (active) {
      if (!banner && contentArea) {
        banner = document.createElement('div');
        banner.id = 'examCramBanner';
        banner.className = 'exam-cram-banner';
        banner.innerHTML = `
          <div class="cram-banner-content">
            <span class="cram-banner-badge">⚡ حالت شب امتحان</span>
            <span>در حال نمایش فشرده نکات کلیدی، تله‌های امتحانی، جداول مقایسه‌ای و هایلایت‌های شما.</span>
          </div>
          <button type="button" class="btn-exit-cram" id="btnExitCram">مطالعه کامل (خروج)</button>
        `;
        contentArea.insertBefore(banner, contentArea.firstChild);

        const exitBtn = banner.querySelector('#btnExitCram');
        if (exitBtn) {
          exitBtn.addEventListener('click', () => {
            this.applyExamCramMode(false, true);
          });
        }
      }
      if (banner) banner.style.display = 'flex';

      this.scanExamCramElements(contentArea);
    } else {
      if (banner) banner.style.display = 'none';
    }

    try {
      window.dispatchEvent(new CustomEvent('cramModeChanged', { detail: { active } }));
    } catch (e) {}

    if (notify && typeof window.showToast === 'function') {
      window.showToast(
        active
          ? '⚡ حالت شب امتحان فعال شد (مرور سریع نکات و هایلایت‌ها)'
          : 'حالت مطالعه کامل فعال شد (نمایش تمام متون)'
      );
    }
  },

  scanExamCramElements(container) {
    if (!container) return;

    const highYieldTags = [
      '[🎯 نکته تئوری]',
      '[⚠️ تله امتحانی]',
      '⚡ مرور شب امتحان',
      'نکته تئوری',
      'تله امتحانی',
      'مرور شب امتحان'
    ];

    container.querySelectorAll('p, li').forEach(el => {
      const text = el.textContent || '';
      const hasKeyword = highYieldTags.some(t => text.includes(t)) ||
                         !!el.querySelector('.badge-theory') ||
                         !!el.querySelector('.badge-trap');
      const hasHighlight = !!el.querySelector('mark.user-highlight');

      if (hasKeyword || hasHighlight) {
        el.classList.add('cram-keep-visible');
      } else {
        el.classList.remove('cram-keep-visible');
      }
    });
  },

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
};

/**
 * Global Toast System
 */
window.showToast = function(message, duration = 2800) {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" stroke-width="2.5">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 200ms ease-out';
    setTimeout(() => toast.remove(), 250);
  }, duration);
};



/**
 * Global handler for Chapter Mind-Map toggle button (with debounce against double-trigger)
 */
window.toggleMindmapSection = function(btn) {
  if (!btn) return;
  if (btn._lastToggleTime && (Date.now() - btn._lastToggleTime < 250)) {
    return;
  }
  btn._lastToggleTime = Date.now();
  const card = btn.closest('.chapter-mindmap-card') || btn.closest('.chapter-mindmap-container') || document;
  const content = card.querySelector('#mindmapContent, .mindmap-content');
  if (!content) return;
  const isCollapsed = content.classList.toggle('is-collapsed');
  btn.setAttribute('aria-expanded', !isCollapsed);
  btn.classList.toggle('is-collapsed', isCollapsed);
  const label = btn.querySelector('.mindmap-btn-text');
  if (label) {
    label.textContent = isCollapsed ? 'مشاهده نقشه' : 'جمع‌بندی نقشه';
  }
};


// Global Helper for Chapter View Switching (Detailed vs Exam Summary)
window.setChapterViewMode = function(mode) {
  if (window.StudyFeatures && typeof window.StudyFeatures.applyExamCramMode === 'function') {
    window.StudyFeatures.applyExamCramMode(mode === 'exam', true);
  }
};
