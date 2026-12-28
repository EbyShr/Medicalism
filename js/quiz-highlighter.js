/**
 * MEDICALISM ALBORZ — QUIZ PERSISTENT TEXT HIGHLIGHTER
 * Enables 4-color offline text highlighting in Question Stem, Answer Options,
 * and Explanation boxes across study/exam/review views using dedicated
 * localStorage key `medicalism_quiz_highlights_v1` (never touches `medicalism_highlights_v1`).
 */
(function () {
  'use strict';

  var HL_KEY = 'medicalism_quiz_highlights_v1';
  var ZONE_SELECTOR = '[data-hl-zone][data-hl-qkey]';
  var activeRange = null;
  var activeMark = null;
  var listenersBound = false;
  var toastTimer = null;
  var selTimer = null;

  function readHighlights() {
    try {
      var raw = localStorage.getItem(HL_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeHighlights(list) {
    try {
      localStorage.setItem(HL_KEY, JSON.stringify(Array.isArray(list) ? list : []));
    } catch (e) {}
  }

  function escAttr(val) {
    return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function showToast(msg) {
    if (!document.body || !msg) return;
    var el = document.getElementById('quizHlToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'quizHlToast';
      el.className = 'quiz-hl-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2000);
  }

  function isBottomBarMode() {
    return window.innerWidth < 1024 || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  }

  function ensurePopover() {
    var pop = document.getElementById('highlightPopover');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'highlightPopover';
    pop.className = 'highlight-popover';
    pop.innerHTML = '' +
      '<div class="popover-swatches">' +
        '<button type="button" class="swatch-btn color-yellow" data-color="yellow" aria-label="زرد"></button>' +
        '<button type="button" class="swatch-btn color-green" data-color="green" aria-label="سبز"></button>' +
        '<button type="button" class="swatch-btn color-pink" data-color="pink" aria-label="صورتی"></button>' +
        '<button type="button" class="swatch-btn color-blue" data-color="blue" aria-label="آبی"></button>' +
      '</div>' +
      '<button type="button" class="btn-delete-hl" id="popoverDeleteBtn" style="display:none;">حذف 🗑️</button>';
    if (document.body) document.body.appendChild(pop);

    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pop.querySelectorAll('.swatch-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        applyHighlightColor(btn.getAttribute('data-color'));
      });
    });
    var del = pop.querySelector('#popoverDeleteBtn');
    if (del) {
      del.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        deleteActiveHighlight();
      });
    }
    return pop;
  }

  function showPopover(rect, mark) {
    if (document.body && document.body.classList && document.body.classList.contains('brush-highlight-mode')) return;
    var pop = ensurePopover();
    activeMark = mark || null;
    if (mark) activeRange = null;
    var del = pop.querySelector('#popoverDeleteBtn');
    if (del) del.style.display = mark ? 'inline-flex' : 'none';
    var curColor = mark ? mark.getAttribute('data-color') : '';
    pop.querySelectorAll('.swatch-btn').forEach(function (b) {
      b.classList.toggle('is-active', Boolean(mark && b.getAttribute('data-color') === curColor));
    });
    pop.style.display = 'flex';

    if (isBottomBarMode()) {
      pop.style.left = '';
      pop.style.top = '';
      pop.classList.remove('popover-below');
      pop.classList.add('popover-bottom-dock');
      return;
    }

    pop.classList.remove('popover-bottom-dock');
    var x = Math.max(100, Math.min(window.innerWidth - 100, rect.left + rect.width / 2));
    var y = rect.bottom + 10;
    var below = true;
    if (y + 44 > window.innerHeight && rect.top - 48 > 0) {
      y = rect.top - 10;
      below = false;
    }
    y = below
      ? Math.max(12, Math.min(window.innerHeight - 54, y))
      : Math.max(54, Math.min(window.innerHeight - 12, y));
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    pop.classList.toggle('popover-below', below);
  }

  function hidePopover() {
    var pop = document.getElementById('highlightPopover');
    if (pop) {
      pop.style.display = 'none';
      pop.classList.remove('popover-bottom-dock');
    }
    activeRange = null;
    activeMark = null;
  }

  function attachMarkEvents(mark) {
    if (!mark) return;
    mark.addEventListener('click', function (ev) {
      if (document.body && document.body.classList && document.body.classList.contains('brush-highlight-mode')) return;
      ev.stopPropagation();
      ev.preventDefault();
      showPopover(mark.getBoundingClientRect(), mark);
    });
  }

  function buildTextMap(container) {
    var segments = [], parts = [], total = 0;
    if (!container || typeof document.createTreeWalker !== 'function') return { flatText: '', segments: segments };
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false), tn;
    while ((tn = walker.nextNode())) {
      if (tn.parentElement && tn.parentElement.closest('script, style, .btn-option-strikethrough, .quiz-option-key')) continue;
      var txt = tn.nodeValue || '';
      if (!txt.length) continue;
      segments.push({ node: tn, start: total, end: total + txt.length, length: txt.length });
      parts.push(txt);
      total += txt.length;
    }
    return { flatText: parts.join(''), segments: segments };
  }

  function domPointToFlatOffset(container, segments, node, offset) {
    if (!segments || !segments.length) return 0;
    if (node && node.nodeType === 3) {
      for (var i = 0; i < segments.length; i++) {
        if (segments[i].node === node) return segments[i].start + Math.max(0, Math.min(offset, segments[i].length));
      }
    }
    if (!container || !node) return 0;
    try {
      var pre = document.createRange();
      pre.setStart(container, 0);
      pre.setEnd(node, offset);
      var acc = 0;
      for (var j = 0; j < segments.length; j++) {
        if (pre.comparePoint(segments[j].node, segments[j].length) <= 0) acc = segments[j].end;
        else break;
      }
      return acc;
    } catch (e) {
      return 0;
    }
  }

  function measureRangeInContainer(range, container) {
    if (!range || !container) return null;
    var map = buildTextMap(container);
    if (!map.flatText) return null;
    var rawStart = domPointToFlatOffset(container, map.segments, range.startContainer, range.startOffset);
    var rawEnd = domPointToFlatOffset(container, map.segments, range.endContainer, range.endOffset);
    if (rawEnd < rawStart) { var t = rawStart; rawStart = rawEnd; rawEnd = t; }
    if (rawEnd <= rawStart) return null;
    var rawSlice = map.flatText.slice(rawStart, rawEnd);
    var lead = rawSlice.match(/^\s*/), trail = rawSlice.match(/\s*$/);
    var startOff = rawStart + (lead ? lead[0].length : 0);
    var endOff = rawEnd - (trail ? trail[0].length : 0);
    if (endOff <= startOff) return null;
    return {
      startOffset: startOff,
      endOffset: endOff,
      exact: map.flatText.slice(startOff, endOff),
      prefix: map.flatText.slice(Math.max(0, startOff - 32), startOff),
      suffix: map.flatText.slice(endOff, Math.min(map.flatText.length, endOff + 32)),
      flatText: map.flatText
    };
  }

  function scoreQuoteCandidate(flatText, candStart, candEnd, savedPrefix, savedSuffix) {
    var p = (savedPrefix || '').slice(-32), s = (savedSuffix || '').slice(0, 32);
    var candP = flatText.slice(Math.max(0, candStart - 32), candStart);
    var candS = flatText.slice(candEnd, Math.min(flatText.length, candEnd + 32));
    var pScore = 0, sScore = 0, i, len, contig, posM, ok;
    if (!p.length && !candP.length) pScore = 8;
    else if (p.length && candP.length) {
      len = Math.min(p.length, candP.length); contig = 0; posM = 0; ok = true;
      for (i = 1; i <= len; i++) {
        if (p[p.length - i] === candP[candP.length - i]) { posM++; if (ok) contig++; }
        else ok = false;
      }
      pScore = contig * 2 + posM;
    }
    if (!s.length && !candS.length) sScore = 8;
    else if (s.length && candS.length) {
      len = Math.min(s.length, candS.length); contig = 0; posM = 0; ok = true;
      for (i = 0; i < len; i++) {
        if (s[i] === candS[i]) { posM++; if (ok) contig++; }
        else ok = false;
      }
      sScore = contig * 2 + posM;
    }
    return pScore + sScore;
  }

  function resolveQuoteInFlatText(flatText, h) {
    var exact = (h && h.exact) || '';
    if (!exact || !flatText) return null;
    var savedP = typeof h.prefix === 'string' ? h.prefix : '';
    var savedS = typeof h.suffix === 'string' ? h.suffix : '';
    var hasOff = typeof h.startOffset === 'number' && typeof h.endOffset === 'number' && isFinite(h.startOffset) && isFinite(h.endOffset);

    if (hasOff && h.startOffset >= 0 && h.endOffset > h.startOffset && h.endOffset <= flatText.length && flatText.slice(h.startOffset, h.endOffset) === exact) {
      return { start: h.startOffset, end: h.endOffset };
    }

    var cands = [], idx = flatText.indexOf(exact);
    while (idx !== -1) {
      cands.push({ start: idx, end: idx + exact.length });
      idx = flatText.indexOf(exact, idx + 1);
    }
    if (!cands.length) return null;

    var best = null, bestSc = -1, bestDist = Infinity;
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i], sc = scoreQuoteCandidate(flatText, c.start, c.end, savedP, savedS);
      var dist = hasOff ? Math.abs(c.start - h.startOffset) : c.start;
      if (sc > bestSc || (sc === bestSc && dist < bestDist)) {
        best = c;
        bestSc = sc;
        bestDist = dist;
      }
    }
    return best;
  }

  function wrapSpanInContainer(container, start, end, id, color) {
    if (!container || end <= start || typeof document.createTreeWalker !== 'function') return null;
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    var targets = [], pos = 0, tn;
    while ((tn = walker.nextNode())) {
      if (tn.parentElement && tn.parentElement.closest('script, style, .btn-option-strikethrough, .quiz-option-key')) continue;
      var len = tn.nodeValue ? tn.nodeValue.length : 0;
      if (!len) continue;
      var nodeStart = pos, nodeEnd = pos + len;
      pos = nodeEnd;
      if (nodeEnd <= start) continue;
      if (nodeStart >= end) break;
      if (tn.parentElement && tn.parentElement.closest('mark.user-highlight')) continue;
      var sOff = Math.max(0, start - nodeStart), eOff = Math.min(len, end - nodeStart);
      if (eOff <= sOff) continue;
      var slice = tn.nodeValue.slice(sOff, eOff);
      if (slice.trim().length === 0 && /[\r\n\t]/.test(slice)) continue;
      targets.push({ tn: tn, sOff: sOff, eOff: eOff });
    }
    if (!targets.length) return null;
    var firstMark = null;
    for (var i = targets.length - 1; i >= 0; i--) {
      var item = targets[i], node = item.tn;
      if (!node.parentNode) continue;
      if (item.eOff < node.nodeValue.length) node.splitText(item.eOff);
      var mid = item.sOff > 0 ? node.splitText(item.sOff) : node;
      var mark = document.createElement('mark');
      mark.className = 'user-highlight';
      mark.setAttribute('data-color', color || 'yellow');
      mark.setAttribute('data-id', id);
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
      attachMarkEvents(mark);
      firstMark = mark;
    }
    return firstMark;
  }

  function unwrapHighlightMarks(marks) {
    var normSet = new Set();
    var arr = Array.isArray(marks) ? marks : Array.prototype.slice.call(marks || []);
    arr.forEach(function (seg) {
      if (!seg) return;
      var parent = seg.parentNode;
      if (parent) {
        normSet.add(parent);
        while (seg.firstChild) parent.insertBefore(seg.firstChild, seg);
        parent.removeChild(seg);
      }
    });
    normSet.forEach(function (el) {
      if (el && el.normalize) el.normalize();
    });
  }

  function resolveZoneContainer(nodeOrEl) {
    var el = nodeOrEl ? (nodeOrEl.nodeType === 1 ? nodeOrEl : nodeOrEl.parentElement) : null;
    if (!el || !el.closest) return null;
    return el.closest(ZONE_SELECTOR);
  }

  function createHighlightFromRange(range, color, opts) {
    if (!range || range.collapsed) return null;
    var startZone = resolveZoneContainer(range.startContainer);
    var endZone = resolveZoneContainer(range.endContainer);
    var zoneEl = startZone && endZone && startZone === endZone ? startZone : resolveZoneContainer(range.commonAncestorContainer);
    if (!zoneEl) return null;

    var qKey = zoneEl.getAttribute('data-hl-qkey') || '';
    var zone = zoneEl.getAttribute('data-hl-zone') || '';
    if (!qKey || !zone) return null;

    var measured = measureRangeInContainer(range, zoneEl);
    if (!measured || !measured.exact) return null;

    var hlId = 'qhl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    var mark = wrapSpanInContainer(zoneEl, measured.startOffset, measured.endOffset, hlId, color || 'yellow');
    if (!mark) return null;

    var all = readHighlights();
    all.push({
      id: hlId,
      qKey: qKey,
      zone: zone,
      color: color || 'yellow',
      exact: measured.exact,
      prefix: measured.prefix,
      suffix: measured.suffix,
      startOffset: measured.startOffset,
      endOffset: measured.endOffset,
      createdAt: Date.now()
    });
    writeHighlights(all);
    if (!opts || !opts.silent) showToast('متن با موفقیت هایلایت شد ✓');
    return mark;
  }

  function recolorHighlightMark(mark, color, opts) {
    if (!mark) return false;
    var id = mark.getAttribute('data-id');
    document.querySelectorAll('mark.user-highlight[data-id="' + escAttr(id) + '"]').forEach(function (m) {
      m.setAttribute('data-color', color);
    });
    var all = readHighlights();
    var item = all.find(function (h) { return h.id === id; });
    if (item) {
      item.color = color;
      writeHighlights(all);
    }
    if (!opts || !opts.silent) showToast('رنگ هایلایت تغییر یافت');
    return true;
  }

  function deleteHighlightMark(mark, opts) {
    if (!mark) return false;
    var id = mark.getAttribute('data-id');
    var segs = id ? Array.prototype.slice.call(document.querySelectorAll('mark.user-highlight[data-id="' + escAttr(id) + '"]')) : [mark];
    if (!segs.length) segs = [mark];
    unwrapHighlightMarks(segs);
    var next = readHighlights().filter(function (h) { return h.id !== id; });
    writeHighlights(next);
    if (activeMark && activeMark.getAttribute('data-id') === id) hidePopover();
    if (!opts || !opts.silent) showToast('هایلایت حذف شد');
    return true;
  }

  function applyHighlightColor(color) {
    if (activeMark) {
      recolorHighlightMark(activeMark, color);
      hidePopover();
      return;
    }
    if (!activeRange) {
      hidePopover();
      return;
    }
    createHighlightFromRange(activeRange, color);
    hidePopover();
    try { if (window.getSelection) window.getSelection().removeAllRanges(); } catch (e) {}
  }

  function deleteActiveHighlight() {
    if (!activeMark) {
      hidePopover();
      return;
    }
    deleteHighlightMark(activeMark);
    hidePopover();
  }

  function handleSelectionCheck() {
    if (document.body && document.body.classList && document.body.classList.contains('brush-highlight-mode')) return;
    if (!window.getSelection) return;
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;

    var range = sel.getRangeAt(0);
    if (!range || !range.toString().trim()) return;

    var startZone = resolveZoneContainer(range.startContainer);
    var endZone = resolveZoneContainer(range.endContainer);
    if (!startZone || !endZone || startZone !== endZone) return;

    activeRange = range.cloneRange();
    var rect = range.getBoundingClientRect();
    if (rect && (rect.width > 0 || rect.height > 0)) {
      showPopover(rect, null);
    }
  }

  function restoreForContainer(rootEl) {
    var root = rootEl || document;
    if (!root || typeof root.querySelectorAll !== 'function') return;
    var all = readHighlights();
    if (!all.length) return;

    var zones = Array.prototype.slice.call(root.querySelectorAll(ZONE_SELECTOR));
    if (root !== document && root.matches && root.matches(ZONE_SELECTOR)) zones.unshift(root);
    if (!zones.length) return;

    var grouped = new Map();
    all.forEach(function (h) {
      if (!h || !h.qKey || !h.zone || !h.exact || !h.id) return;
      var k = h.qKey + '::' + h.zone;
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(h);
    });

    zones.forEach(function (zoneEl) {
      var qKey = zoneEl.getAttribute('data-hl-qkey') || '';
      var zone = zoneEl.getAttribute('data-hl-zone') || '';
      var items = grouped.get(qKey + '::' + zone);
      if (!items || !items.length) return;

      var flat = buildTextMap(zoneEl).flatText;
      if (!flat) return;

      items.forEach(function (h) {
        if (zoneEl.querySelector('mark.user-highlight[data-id="' + escAttr(h.id) + '"]')) return;
        var hit = resolveQuoteInFlatText(flat, h);
        if (hit) {
          wrapSpanInContainer(zoneEl, hit.start, hit.end, h.id, h.color || 'yellow');
        }
      });
    });
  }

  function init() {
    if (listenersBound || !document.addEventListener) return;
    listenersBound = true;

    document.addEventListener('mouseup', function (e) {
      if (e.target && e.target.closest && (e.target.closest('#highlightPopover') || e.target.closest('.btn-option-strikethrough'))) return;
      setTimeout(handleSelectionCheck, 15);
    });

    document.addEventListener('touchend', function (e) {
      if (e.target && e.target.closest && (e.target.closest('#highlightPopover') || e.target.closest('.btn-option-strikethrough'))) return;
      setTimeout(handleSelectionCheck, 120);
    });

    document.addEventListener('selectionchange', function () {
      if (selTimer) clearTimeout(selTimer);
      selTimer = setTimeout(function () {
        var sel = window.getSelection ? window.getSelection() : null;
        if (!sel || sel.isCollapsed || !sel.toString().trim()) {
          if (!activeMark) hidePopover();
          return;
        }
        handleSelectionCheck();
      }, 220);
    });

    document.addEventListener('mousedown', function (e) {
      var pop = document.getElementById('highlightPopover');
      if (pop && !pop.contains(e.target) && !(e.target.closest && e.target.closest('mark.user-highlight'))) {
        hidePopover();
      }
    });
  }

  window.QuizHighlighter = {
    STORAGE_KEY: HL_KEY,
    init: init,
    restoreForContainer: restoreForContainer,
    createHighlightFromRange: createHighlightFromRange,
    recolorHighlightMark: recolorHighlightMark,
    deleteHighlightMark: deleteHighlightMark,
    getHighlights: readHighlights,
    hideHighlightPopover: hidePopover,
    hidePopover: hidePopover
  };
})();
