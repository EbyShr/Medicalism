/**
 * MEDLECTA ALBORZ — SELF-CONTAINED OFFLINE CHAPTER EXPORTER
 * Generates a clean, museum-grade, 100% offline HTML snapshot of the active chapter
 * preserving <mark class="user-highlight"> highlights, Ink Labs SVG overlays & dotted
 * sketchpads, tables, callouts, accordions, interactive timelines, and scoring tables.
 * Strictly read-only: never mutates or clears localStorage study data.
 */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var INK_KEY = 'medicalism_ink_labs_v1';

  function escHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toFa(n) {
    if (n === null || n === undefined) return '';
    var d = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return String(n).replace(/[0-9]/g, function (x) { return d[+x]; });
  }

  function showToast(msg) {
    if (window.MedicalismShell && typeof window.MedicalismShell.showToast === 'function') {
      window.MedicalismShell.showToast(msg);
    } else if (typeof window.showToast === 'function') {
      window.showToast(msg);
    }
  }

  function safeReadStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function resolveChapterId(root) {
    if (window.CourseEngineV2 && typeof window.CourseEngineV2.getActiveChapterId === 'function') {
      var idFromV2 = window.CourseEngineV2.getActiveChapterId();
      if (idFromV2) return String(idFromV2);
    }
    var art = root.querySelector('article[id]');
    if (art && art.id) return art.id;
    if (window.appState && window.appState.activeChapterId) {
      return String(window.appState.activeChapterId);
    }
    var saved = safeReadStorage('med_active_chapter');
    if (saved) {
      try {
        var parsed = JSON.parse(saved);
        if (parsed) return String(parsed);
      } catch (e) {
        return saved.replace(/^"+|"+$/g, '');
      }
    }
    return 'chapter';
  }

  function sanitizeFilenamePart(str) {
    return String(str || 'chapter')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'chapter';
  }

  function formatInlineSafe(raw) {
    if (!raw) return '';
    if (window.CourseEngineV2 && typeof window.CourseEngineV2.formatInline === 'function') {
      return window.CourseEngineV2.formatInline(raw);
    }
    return escHtml(raw).replace(/\r?\n/g, '<br>');
  }

  function findBlockByUid(chapter, uid) {
    if (!chapter || !uid) return null;
    var found = null;
    function walk(blocks) {
      for (var i = 0; i < (blocks || []).length; i++) {
        var b = blocks[i];
        if (!b) continue;
        if ((b.blockId || b.id) === uid) { found = b; return; }
        if (b.blocks) walk(b.blocks);
      }
    }
    (chapter.sections || []).forEach(function (s) {
      if (!found) walk(s.blocks);
    });
    return found;
  }

  function buildTimelinePanelFallback(nd) {
    if (!nd) return '';
    var toneMap = { danger: 'danger', warning: 'warning', success: 'success', info: 'info', neutral: 'neutral' };
    var tone = toneMap[nd.tone] || 'info';
    var html = '<div class="v2-tl-panel-head">' +
      '<div class="v2-tl-headline">' + formatInlineSafe(nd.headline) + '</div>' +
      (nd.badge ? '<span class="v2-cell-pill tone-' + tone + '">' + escHtml(nd.badge) + '</span>' : '') +
    '</div>' +
    '<div class="v2-tl-summary">' + formatInlineSafe(nd.summary) + '</div>';
    if (Array.isArray(nd.actions) && nd.actions.length) {
      html += '<ul class="v2-tl-actions">';
      nd.actions.forEach(function (a) { html += '<li>' + formatInlineSafe(a) + '</li>'; });
      html += '</ul>';
    }
    if (Array.isArray(nd.checklist) && nd.checklist.length) {
      html += '<div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border-subtle);font-size:12px;"><strong>پایش بالینی:</strong> ' +
        nd.checklist.map(formatInlineSafe).join(' • ') + '</div>';
    }
    if (Array.isArray(nd.redFlags) && nd.redFlags.length) {
      html += '<div style="margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--state-danger-bg);border:1px solid var(--state-danger-border);font-size:12.5px;color:var(--state-danger);font-weight:700;">🚨 ' +
        nd.redFlags.map(formatInlineSafe).join(' | ') + '</div>';
    }
    return html;
  }

  function buildQuadraticPath(pts) {
    if (!Array.isArray(pts) || pts.length === 0) return '';
    var r = function (n) { return Math.round(n * 10) / 10; };
    if (pts.length === 1) {
      var x = r(pts[0][0]), y = r(pts[0][1]);
      return 'M ' + x + ' ' + y + ' L ' + r(x + 0.2) + ' ' + y;
    }
    if (pts.length === 2) {
      return 'M ' + r(pts[0][0]) + ' ' + r(pts[0][1]) + ' L ' + r(pts[1][0]) + ' ' + r(pts[1][1]);
    }
    var parts = ['M ' + r(pts[0][0]) + ' ' + r(pts[0][1])];
    for (var i = 1; i < pts.length - 1; i++) {
      var mx = r((pts[i][0] + pts[i + 1][0]) / 2);
      var my = r((pts[i][1] + pts[i + 1][1]) / 2);
      parts.push('Q ' + r(pts[i][0]) + ' ' + r(pts[i][1]) + ' ' + mx + ' ' + my);
    }
    var last = pts[pts.length - 1];
    parts.push('L ' + r(last[0]) + ' ' + r(last[1]));
    return parts.join(' ');
  }

  function createSvgPath(st) {
    var d = st.d || buildQuadraticPath(st.points);
    if (!d) return null;
    var p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('class', 'ink-stroke');
    if (st.id) p.setAttribute('data-stroke-id', st.id);
    p.setAttribute('data-ink-color', st.color || 'auto');
    p.setAttribute('d', d);
    p.setAttribute('stroke-width', String(st.width || 4));
    if (st.opacity !== undefined && st.opacity < 1) {
      p.setAttribute('opacity', String(st.opacity));
    }
    return p;
  }

  function reconstructSavedInkIfMissing(clone, chapterId) {
    if (clone.querySelector('.ink-card-overlay, .ink-sketchpad-card')) return;
    var raw = safeReadStorage(INK_KEY);
    if (!raw) return;
    var store;
    try { store = JSON.parse(raw); } catch (e) { return; }
    var chData = store && store.chapters && store.chapters[chapterId];
    if (!chData || typeof chData !== 'object') return;

    var sections = clone.querySelectorAll('.v2-section, .section-card, .study-section');
    var overlays = chData.overlays || {};
    var sketchpads = chData.sketchpads || {};

    sections.forEach(function (secEl, idx) {
      var secId = secEl.id || ('sec-' + idx);
      var ov = overlays[secId];
      if (ov && Array.isArray(ov.strokes) && ov.strokes.length > 0) {
        var vw = ov.vw || 1000;
        var vh = ov.vh || 500;
        var ovSvg = document.createElementNS(SVG_NS, 'svg');
        ovSvg.setAttribute('class', 'ink-card-overlay');
        ovSvg.setAttribute('data-ink-kind', 'overlay');
        ovSvg.setAttribute('data-chapter-id', chapterId);
        ovSvg.setAttribute('data-section-id', secId);
        ovSvg.setAttribute('viewBox', '0 0 ' + vw + ' ' + vh);
        ovSvg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
        ov.strokes.forEach(function (st) {
          var p = st ? createSvgPath(st) : null;
          if (p) ovSvg.appendChild(p);
        });
        if (ovSvg.querySelectorAll('path').length > 0) {
          secEl.appendChild(ovSvg);
        }
      }

      var pads = Array.isArray(sketchpads[secId]) ? sketchpads[secId] : [];
      pads.forEach(function (pad) {
        if (!pad || !pad.id) return;
        var h = pad.height || 420;
        var card = document.createElement('div');
        card.className = 'ink-sketchpad-card';
        card.setAttribute('data-pad-card-id', pad.id);
        card.innerHTML =
          '<div class="ink-sketchpad-header">' +
            '<div class="ink-sketchpad-title"><span>📝 برگه دستنویس نقطه‌ای</span></div>' +
          '</div>' +
          '<div class="ink-sketchpad-paper" style="--pad-h:' + h + ';"></div>';
        var paper = card.querySelector('.ink-sketchpad-paper');
        var svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'ink-sketchpad-svg');
        svg.setAttribute('data-ink-kind', 'sketchpad');
        svg.setAttribute('data-chapter-id', chapterId);
        svg.setAttribute('data-section-id', secId);
        svg.setAttribute('data-pad-id', pad.id);
        svg.setAttribute('viewBox', '0 0 1000 ' + h);
        svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
        (pad.strokes || []).forEach(function (st) {
          var p = st ? createSvgPath(st) : null;
          if (p) svg.appendChild(p);
        });
        paper.appendChild(svg);
        secEl.appendChild(card);
      });
    });
  }

  function hydrateInteractiveBlocks(clone, chapterId) {
    var activeChapter = null;
    if (window.CourseEngineV2 && typeof window.CourseEngineV2.getActiveChapter === 'function') {
      activeChapter = window.CourseEngineV2.getActiveChapter();
    } else if (window.__MEDICALISM_V2_CACHE && window.__MEDICALISM_V2_CACHE[chapterId]) {
      activeChapter = window.__MEDICALISM_V2_CACHE[chapterId];
    }
    if (!activeChapter) return;

    // 1. Preserve already-rendered timeline milestone panels (including highlights) or backfill legacy single-panel DOM
    clone.querySelectorAll('.v2-timeline-card[data-timeline-uid]').forEach(function (card) {
      var uid = card.getAttribute('data-timeline-uid');
      var blk = findBlockByUid(activeChapter, uid);
      if (!blk || !Array.isArray(blk.nodes) || blk.nodes.length === 0) return;

      var existingPanels = card.querySelectorAll('.v2-tl-panel, .timeline-panel');
      var activeBtn = card.querySelector('.v2-tl-node.is-active') || card.querySelector('.v2-tl-node');
      var activeId = activeBtn ? activeBtn.getAttribute('data-tl-node') : blk.nodes[0].id;

      if (existingPanels.length >= blk.nodes.length) {
        existingPanels.forEach(function (p, idx) {
          var pid = p.getAttribute('data-tl-panel') || (blk.nodes[idx] && blk.nodes[idx].id) || '';
          if (pid && !p.hasAttribute('data-tl-panel')) p.setAttribute('data-tl-panel', pid);
          var act = p.classList.contains('is-active') || pid === activeId;
          p.classList.toggle('is-active', act);
          if (act) p.removeAttribute('hidden');
          else p.setAttribute('hidden', '');
        });
        return;
      }

      var activePanel = existingPanels[0];
      if (!activePanel) return;

      activePanel.setAttribute('data-tl-panel', activeId);
      activePanel.classList.add('is-active');
      activePanel.removeAttribute('hidden');

      var insertAnchor = activePanel;
      var renderPanel = (window.CourseEngineV2 && typeof window.CourseEngineV2.renderTimelinePanelHtml === 'function')
        ? window.CourseEngineV2.renderTimelinePanelHtml
        : buildTimelinePanelFallback;

      blk.nodes.forEach(function (nd, idx) {
        if (!nd || nd.id === activeId) return;
        var panel = document.createElement('div');
        panel.className = 'v2-tl-panel timeline-panel';
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('data-milestone-index', String(idx));
        panel.setAttribute('data-tl-panel', nd.id);
        panel.setAttribute('hidden', '');
        panel.innerHTML = renderPanel(nd);
        insertAnchor.parentNode.insertBefore(panel, insertAnchor.nextSibling);
        insertAnchor = panel;
      });
    });

    // 2. Embed scoring table interpretation metadata for offline click-to-sum calculators
    clone.querySelectorAll('.v2-scoring-card[data-scoring-uid]').forEach(function (card) {
      var uid = card.getAttribute('data-scoring-uid');
      var blk = findBlockByUid(activeChapter, uid);
      if (!blk || blk.interactive === false) return;
      var meta = {
        unit: escHtml(blk.scoreUnit || 'امتیاز'),
        interpretations: (blk.interpretations || []).map(function (it) {
          var tone = /^[a-z0-9_-]+$/i.test(it.tone || '') ? it.tone : 'info';
          return {
            min: Number(it.min),
            max: Number(it.max),
            tone: tone,
            labelHtml: formatInlineSafe(it.label || ''),
            actionHtml: formatInlineSafe(it.action || '')
          };
        })
      };
      card.setAttribute('data-scoring-meta', JSON.stringify(meta));
    });
  }

  function cleanClonedDom(clone) {
    // Strip editing controls, live navigation chrome, and interactive-only buttons
    var stripSelectors = [
      '.ink-add-pad-row',
      '.ink-add-pad-btn',
      '.ink-sketchpad-actions',
      '[data-pad-grow]',
      '[data-pad-delete]',
      '[data-pad-collapse]',
      '.v2-section-actions',
      '.section-actions',
      '.btn-bookmark',
      '.btn-copy-link',
      '[data-v2-export-chapter]',
      '.v2-hero-export-btn',
      '.v2-completion-bar',
      '.chapter-completion-action-bar',
      '.v2-chapter-nav-cards',
      '.chapter-nav-footer',
      '.chapter-quiz-crosslink-card',
      '#v2ExitCramInlineBtn',
      '#chapterViewModeBar',
      '#v2InkToolbar',
      '#highlightPopover',
      '#v2BrushDock',
      '#v2InkLiveStatus'
    ];
    clone.querySelectorAll(stripSelectors.join(',')).forEach(function (el) {
      el.remove();
    });

    // Strip empty ink overlays with zero <path> strokes
    clone.querySelectorAll('.ink-card-overlay').forEach(function (svg) {
      if (svg.querySelectorAll('path').length === 0) {
        svg.remove();
      }
    });

    // Ensure all dotted sketchpads are expanded in the offline snapshot
    clone.querySelectorAll('.ink-sketchpad-card.is-collapsed').forEach(function (card) {
      card.classList.remove('is-collapsed');
    });

    // Surgery page: drop whichever view (detailed vs exam summary) is hidden
    ['detailedChapterView', 'examSummaryView'].forEach(function (viewId) {
      var v = clone.querySelector('#' + viewId);
      if (v && v.style && v.style.display === 'none') {
        v.remove();
      }
    });

    // Replace broken relative home links inside breadcrumbs with plain spans
    clone.querySelectorAll('.v2-breadcrumb a').forEach(function (a) {
      var span = document.createElement('span');
      span.textContent = a.textContent;
      a.parentNode.replaceChild(span, a);
    });

    // Strip dead inline onclick handlers referencing live app globals
    clone.querySelectorAll('[onclick]').forEach(function (el) {
      var oc = el.getAttribute('onclick') || '';
      if (/StudyFeatures|setChapterViewMode|toggleMindmapSection/.test(oc)) {
        el.removeAttribute('onclick');
      }
    });
  }

  function syncLiveStatesToClone(sourceRoot, clone) {
    var srcChecks = sourceRoot.querySelectorAll('input[type="checkbox"]');
    var dstChecks = clone.querySelectorAll('input[type="checkbox"]');
    for (var i = 0; i < srcChecks.length && i < dstChecks.length; i++) {
      if (srcChecks[i].checked) dstChecks[i].setAttribute('checked', '');
      else dstChecks[i].removeAttribute('checked');
    }

    var srcDetails = sourceRoot.querySelectorAll('details');
    var dstDetails = clone.querySelectorAll('details');
    for (var j = 0; j < srcDetails.length && j < dstDetails.length; j++) {
      if (srcDetails[j].open) dstDetails[j].setAttribute('open', '');
      else dstDetails[j].removeAttribute('open');
    }
  }

  function collectActiveCss() {
    var chunks = [];
    var sheets = document.styleSheets || [];
    for (var i = 0; i < sheets.length; i++) {
      var sheet = sheets[i];
      if (!sheet) continue;
      try {
        var rules = sheet.cssRules;
        if (!rules || rules.length === 0) continue;
        var textParts = [];
        for (var r = 0; r < rules.length; r++) {
          textParts.push(rules[r].cssText);
        }
        var joined = textParts.join('\n');
        var mediaText = (sheet.media && sheet.media.mediaText) ? sheet.media.mediaText.trim() : '';
        if (mediaText && mediaText !== 'all' && mediaText !== 'screen') {
          if (joined.trim().indexOf('@media') !== 0) {
            joined = '@media ' + mediaText + ' {\n' + joined + '\n}';
          }
        }
        chunks.push(joined);
      } catch (e) {
        // Cross-origin font stylesheets (Google Fonts / jsDelivr) throw SecurityError; skip safely
      }
    }
    return chunks.join('\n\n').replace(/<\/style/gi, '<\\/style');
  }

  function buildStandaloneCss(hasInlinedCss) {
    var fallbackCore = hasInlinedCss ? '' : (
      ':root{--bg-body:#F1F5F9;--bg-surface:#FFFFFF;--bg-surface-secondary:#F8FAFC;--bg-surface-hover:#F1F5F9;' +
      '--text-primary:#0f172a;--text-secondary:#334155;--text-muted:#64748b;--text-inverse:#ffffff;' +
      '--border-subtle:rgba(15,23,42,.13);--border-default:rgba(15,23,42,.18);--accent-primary:#0d9488;' +
      '--accent-primary-subtle:rgba(13,148,136,.10);--state-danger:#dc2626;--state-danger-bg:#fef2f2;--state-danger-border:rgba(220,38,38,.28);' +
      '--state-info:#0284c7;--state-info-bg:#f0f9ff;--state-warning:#d97706;--state-warning-bg:#fffbeb;--state-success:#059669;--state-success-bg:#ecfdf5;}' +
      '[data-theme="dark"]{--bg-body:#0b1120;--bg-surface:#131c31;--bg-surface-secondary:#17223a;--bg-surface-hover:#253659;' +
      '--text-primary:#f1f5f9;--text-secondary:#cbd5e1;--text-muted:#94a3b8;--text-inverse:#0b1120;' +
      '--border-subtle:rgba(148,163,184,.14);--border-default:rgba(148,163,184,.22);--accent-primary:#2dd4bf;' +
      '--accent-primary-subtle:rgba(45,212,191,.12);--state-danger:#f87171;--state-danger-bg:rgba(239,68,68,.14);--state-danger-border:rgba(248,113,113,.36);}' +
      'body{margin:0;background:var(--bg-body);color:var(--text-primary);direction:rtl;text-align:right;line-height:1.65;}' +
      'mark.user-highlight{border-radius:4px;padding:1px 3px;color:#0f172a;}' +
      'mark.user-highlight[data-color="yellow"]{background:#fef08a;}mark.user-highlight[data-color="green"]{background:#bbf7d0;}' +
      'mark.user-highlight[data-color="pink"]{background:#fbcfe8;}mark.user-highlight[data-color="blue"]{background:#bae6fd;}'
    );

    return fallbackCore + '\n' +
      ':root{color-scheme:light dark;--font-offline-fallback:\'Vazirmatn\',\'Google Sans\',\'Segoe UI\',Tahoma,system-ui,-apple-system,sans-serif;--ink-auto-color:#0f172a;--ink-dot-color:rgba(100,116,139,.34);--ink-paper-bg:#ffffff;}' +
      ':root:has(> head > meta[name="color-scheme"][content="dark"]){color-scheme:dark;}' +
      ':root:has(> head > meta[name="color-scheme"][content="light"]){color-scheme:light;}' +
      '[data-theme="dark"]{--ink-auto-color:#f8fafc;--ink-dot-color:rgba(148,163,184,.28);--ink-paper-bg:#111a2e;}' +
      'body{font-family:var(--font-current,var(--font-offline-fallback));font-size:calc(16px * var(--font-scale,1));}' +
      '[hidden]{display:none !important;}' +
      '.med-export-bar{position:sticky;top:0;z-index:100;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px clamp(12px,3vw,28px);background:var(--bg-glass-solid,var(--bg-surface));border-bottom:1px solid var(--border-subtle);box-shadow:0 2px 10px rgba(15,23,42,.06);}' +
      '.med-export-meta{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 220px;}' +
      '.med-export-title{font-size:13.5px;font-weight:800;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.med-export-sub{font-size:11px;color:var(--text-muted);font-weight:600;}' +
      '.med-export-controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}' +
      '.med-exp-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 10px;border-radius:9999px;border:1px solid var(--border-default);background:var(--bg-surface);color:var(--text-primary);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;}' +
      '.med-exp-btn:hover{border-color:var(--accent-primary);color:var(--accent-primary);}' +
      '.med-exp-btn[aria-pressed="true"]{background:var(--accent-primary-subtle);border-color:var(--accent-primary);color:var(--accent-primary);}' +
      '.med-exp-btn:focus-visible{outline:2px solid var(--accent-primary);outline-offset:2px;}' +
      '.med-export-main{width:100%;max-width:1020px;margin:0 auto;padding:20px clamp(12px,3vw,28px) 64px;}' +
      '.med-export-main.v2-content,.med-export-main.app-content{max-width:1020px;padding:20px clamp(12px,3vw,28px) 64px;}' +
      '.v2-section,.section-card,.study-section{position:relative;}' +
      '.ink-card-overlay{position:absolute;inset:0;width:100%;height:100%;z-index:6;border-radius:inherit;overflow:visible;pointer-events:none !important;}' +
      'path.ink-stroke{fill:none;stroke-linecap:round;stroke-linejoin:round;}' +
      'path.ink-stroke[data-ink-color="auto"]{stroke:var(--ink-auto-color);}' +
      'path.ink-stroke[data-ink-color="blue"]{stroke:#2563eb;}' +
      'path.ink-stroke[data-ink-color="red"]{stroke:#ef4444;}' +
      'path.ink-stroke[data-ink-color="green"]{stroke:#10b981;}' +
      'path.ink-stroke[data-ink-color="amber"]{stroke:#eab308;}' +
      '[data-theme="dark"] path.ink-stroke[data-ink-color="blue"]{stroke:#60a5fa;}' +
      '[data-theme="dark"] path.ink-stroke[data-ink-color="amber"]{stroke:#facc15;}' +
      '.ink-sketchpad-card{margin-top:14px;border:1px solid var(--border-default,rgba(15,23,42,.14));border-radius:16px;background:var(--ink-paper-bg);box-shadow:var(--v2-card-shadow,0 4px 16px -4px rgba(15,23,42,.08));overflow:hidden;}' +
      '.ink-sketchpad-header{display:flex;align-items:center;justify-content:space-between;padding:9px 14px;background:var(--bg-surface-secondary,#f8fafc);border-bottom:1px solid var(--border-subtle,rgba(15,23,42,.1));}' +
      '.ink-sketchpad-title{font-size:12.5px;font-weight:800;color:var(--text-primary);}' +
      '.ink-sketchpad-paper{position:relative;width:100%;aspect-ratio:1000 / var(--pad-h,420);background-color:var(--ink-paper-bg);background-image:radial-gradient(circle,var(--ink-dot-color) 1.25px,transparent 1.25px);background-size:20px 20px;}' +
      '.ink-sketchpad-svg{display:block;width:100%;height:100%;pointer-events:none;}' +
      'body.export-hide-ink .ink-card-overlay,body.export-hide-ink .ink-sketchpad-card{display:none !important;}' +
      '@media print{.med-export-bar{display:none !important;}.med-export-main{max-width:100%;padding:0;}mark.user-highlight,.ink-sketchpad-paper,.v2-callout,.v2-cell-pill{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}';
  }

  function buildOfflineRuntimeScript() {
    return [
      '(function(){',
      'var r=document.documentElement,b=document.body,m=document.querySelector(\'meta[name="color-scheme"]\');',
      'var fa=function(n){var d="۰۱۲۳۴۵۶۷۸۹";return String(n).replace(/[0-9]/g,function(x){return d[+x];});};',
      'var tb=document.getElementById("medExpThemeBtn"),ib=document.getElementById("medExpInkBtn");',
      'var setTheme=function(t){r.setAttribute("data-theme",t);if(m)m.content=t;if(tb)tb.textContent=t==="dark"?"☀️ روشن":"🌙 تاریک";};',
      'if(tb)tb.addEventListener("click",function(){setTheme(r.getAttribute("data-theme")==="dark"?"light":"dark");});',
      'var stepZoom=function(d){var cur=parseFloat(getComputedStyle(r).getPropertyValue("--font-scale"))||1;var nxt=Math.round(Math.min(1.4,Math.max(0.8,cur+d))*100)/100;r.style.setProperty("--font-scale",String(nxt));};',
      'var zo=document.getElementById("medExpZoomOut"),zi=document.getElementById("medExpZoomIn"),pb=document.getElementById("medExpPrintBtn");',
      'if(zo)zo.addEventListener("click",function(){stepZoom(-0.08);});',
      'if(zi)zi.addEventListener("click",function(){stepZoom(0.08);});',
      'if(ib)ib.addEventListener("click",function(){var h=b.classList.toggle("export-hide-ink");ib.setAttribute("aria-pressed",h?"true":"false");ib.textContent=h?"👁️ نمایش دستخط":"👁️ دستخطها";});',
      'if(pb)pb.addEventListener("click",function(){window.print();});',
      'document.querySelectorAll(".v2-timeline-card").forEach(function(card){',
      'card.querySelectorAll("[data-tl-node]").forEach(function(btn){btn.addEventListener("click",function(){',
      'var id=btn.getAttribute("data-tl-node");',
      'card.querySelectorAll("[data-tl-node]").forEach(function(x){var a=x===btn;x.classList.toggle("is-active",a);x.setAttribute("aria-selected",a?"true":"false");});',
      'card.querySelectorAll("[data-tl-panel]").forEach(function(p){var a=p.getAttribute("data-tl-panel")===id;p.classList.toggle("is-active",a);p.hidden=!a;});',
      '});});});',
      'document.querySelectorAll(".v2-scoring-card").forEach(function(card){',
      'var meta={};try{meta=JSON.parse(card.getAttribute("data-scoring-meta")||"{}");}catch(e){return;}',
      'var valEl=card.querySelector(".v2-score-val"),resEl=card.querySelector(".v2-score-result-bar"),rst=card.querySelector(".v2-score-reset");',
      'var upd=function(){var sel=card.querySelectorAll(".v2-score-cell-btn.is-selected"),tot=0;sel.forEach(function(b){tot+=parseFloat(b.getAttribute("data-points"))||0;});if(valEl)valEl.textContent=fa(tot);if(!resEl)return;',
      'if(!sel.length){resEl.innerHTML="<span style=\\"color:var(--text-muted);\\">برای محاسبه وضعیت، از هر ردیف یک گزینه را انتخاب کنید.</span>";return;}',
      'var mt=(meta.interpretations||[]).find(function(it){return tot>=it.min&&tot<=it.max;});',
      'if(mt)resEl.innerHTML="<div style=\\"display:flex;align-items:center;gap:8px;flex-wrap:wrap;\\"><span class=\\"v2-cell-pill tone-"+mt.tone+"\\">"+mt.labelHtml+" ("+fa(tot)+" "+(meta.unit||"امتیاز")+")</span><span style=\\"color:var(--text-primary);font-weight:600;\\">"+mt.actionHtml+"</span></div>";};',
      'card.querySelectorAll("tr[data-criterion-id]").forEach(function(row){',
      'row.querySelectorAll(".v2-score-cell-btn").forEach(function(btn){btn.addEventListener("click",function(){',
      'row.querySelectorAll(".v2-score-cell-btn").forEach(function(x){x.classList.remove("is-selected");});btn.classList.add("is-selected");upd();});});});',
      'if(rst)rst.addEventListener("click",function(){card.querySelectorAll(".v2-score-cell-btn.is-selected").forEach(function(x){x.classList.remove("is-selected");});upd();});',
      '});',
      'document.querySelectorAll(".v2-order-item .v2-order-checkbox").forEach(function(cb){cb.addEventListener("change",function(){var lbl=cb.closest(".v2-order-item");if(lbl)lbl.classList.toggle("is-checked",cb.checked);});});',
      '})();'
    ].join('');
  }

  function exportCurrentChapterAsHTML() {
    var root = document.querySelector('#chapterContentArea, #main-content, .chapter-content');
    if (!root || !root.innerHTML || !root.innerHTML.trim()) {
      showToast('فصلی برای دانلود یافت نشد');
      return null;
    }

    var chapterId = resolveChapterId(root);
    var safeChapterId = sanitizeFilenamePart(chapterId);
    var titleEl = root.querySelector('.v2-chapter-title, .chapter-title, h1');
    var chapterTitle = (titleEl && titleEl.textContent) ? titleEl.textContent.trim() : (document.title || 'درسنامه مدلکتا');

    var now = new Date();
    var dateIso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    var persianDate = dateIso;
    try {
      persianDate = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(now);
    } catch (e) {}

    var theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var fontScale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--font-scale')) || 1;
    var fontFamily = (getComputedStyle(document.documentElement).getPropertyValue('--font-current') || '').trim() ||
      "'Vazirmatn', 'Google Sans', 'Segoe UI', Tahoma, system-ui, -apple-system, sans-serif";

    var clone = root.cloneNode(true);
    syncLiveStatesToClone(root, clone);
    reconstructSavedInkIfMissing(clone, chapterId);
    hydrateInteractiveBlocks(clone, chapterId);
    cleanClonedDom(clone);

    var inlinedCss = collectActiveCss();
    var standaloneCss = buildStandaloneCss(Boolean(inlinedCss));
    var hasCramV2 = root.classList.contains('v2-cram-active');
    var hasCramLegacy = document.body && document.body.classList.contains('exam-cram-mode');

    var mainClasses = ['med-export-main'];
    if (root.classList.contains('v2-content')) mainClasses.push('v2-content');
    if (root.classList.contains('chapter-content')) mainClasses.push('chapter-content');
    if (hasCramV2) mainClasses.push('v2-cram-active');

    var themeBtnLabel = theme === 'dark' ? '☀️ روشن' : '🌙 تاریک';
    var safeFontStyle = fontFamily.replace(/"/g, "'");

    var html = '<!DOCTYPE html>\n' +
      '<html lang="fa" dir="rtl" data-theme="' + escHtml(theme) + '" style="--font-scale:' + escHtml(fontScale) + ';--font-current:' + escHtml(safeFontStyle) + ';">\n' +
      '<head>\n' +
      '  <meta charset="UTF-8" />\n' +
      '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n' +
      '  <meta name="color-scheme" content="' + escHtml(theme) + '" />\n' +
      '  <title>' + escHtml(chapterTitle) + ' | نسخه آفلاین مدلکتا البرز</title>\n' +
      '  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css" media="print" onload="this.media=\'all\'" />\n' +
      '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&display=swap" media="print" onload="this.media=\'all\'" />\n' +
      '  <noscript>\n' +
      '    <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css" />\n' +
      '    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&display=swap" />\n' +
      '  </noscript>\n' +
      '  <style id="medicalism-inlined-css">\n' + inlinedCss + '\n  </style>\n' +
      '  <style id="medicalism-export-styles">\n' + standaloneCss + '\n  </style>\n' +
      '</head>\n' +
      '<body' + (hasCramLegacy ? ' class="exam-cram-mode"' : '') + '>\n' +
      '  <header class="med-export-bar" role="banner">\n' +
      '    <div class="med-export-meta">\n' +
      '      <div class="med-export-title">' + escHtml(chapterTitle) + '</div>\n' +
      '      <div class="med-export-sub">نسخه آفلاین مدلکتا البرز • ذخیره: ' + escHtml(persianDate) + '</div>\n' +
      '    </div>\n' +
      '    <div class="med-export-controls">\n' +
      '      <button type="button" class="med-exp-btn" id="medExpThemeBtn" aria-label="تغییر تم روشن و تاریک">' + themeBtnLabel + '</button>\n' +
      '      <button type="button" class="med-exp-btn" id="medExpZoomOut" aria-label="کوچک‌تر کردن متن">A−</button>\n' +
      '      <button type="button" class="med-exp-btn" id="medExpZoomIn" aria-label="بزرگ‌تر کردن متن">A+</button>\n' +
      '      <button type="button" class="med-exp-btn" id="medExpInkBtn" aria-pressed="false" aria-label="نمایش یا مخفی کردن دستخط‌ها">👁️ دستخطها</button>\n' +
      '      <button type="button" class="med-exp-btn" id="medExpPrintBtn" aria-label="چاپ یا خروجی PDF">🖨️ چاپ / PDF</button>\n' +
      '    </div>\n' +
      '  </header>\n' +
      '  <main class="' + escHtml(mainClasses.join(' ')) + '">\n' +
           clone.innerHTML + '\n' +
      '  </main>\n' +
      '  <script>\n' + buildOfflineRuntimeScript() + '\n  </script>\n' +
      '</body>\n' +
      '</html>';

    var filename = 'Medlecta-' + safeChapterId + '-' + dateIso + '.html';
    var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 250);

    showToast('📥 فایل آفلاین این فصل با هایلایت و دستخط دانلود شد');
    return { filename: filename, html: html, bytes: blob.size };
  }

  window.exportCurrentChapterAsHTML = exportCurrentChapterAsHTML;
  window.MedicalismChapterExporter = {
    exportCurrentChapterAsHTML: exportCurrentChapterAsHTML
  };
  window.MedlectaChapterExporter = window.MedicalismChapterExporter;
})();
