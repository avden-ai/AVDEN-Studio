/* =====================================================================================
   AVDEN-Studio · PANEL EDITOR · v4.5.4
   Embedded In-Browser WYSIWYG Visual IDE & Signal Manager for AV Touch Panels

   Copyright (c) 2026 Alexey A. Vyakhirev (Вяхирев Алексей Алексеевич)
   Licensed under the Apache License, Version 2.0 (see LICENSE and NOTICE)

   INTEGRATION (place after av-core.js and before </body>):
   <script src="panel-editor.js" id="pe-script"></script>

   CORE CAPABILITIES:
   • Visual Layout Editing: Smart Guides, group alignment & resizing
   • Signal Management: Join registry, conflict diagnostics, auto-allocation, and
     one-click migration (numeric <-> named joins)
   • Live Label & Typography Inspector: Direct editing of label text, font size, weight,
     color, and explicit string join (data-join-string) binding per label
   • AI-Native Clipboard Workflow: Instant paste of LLM-generated HTML screens and widgets
     (AV-FULL-PANEL-SKILL / AV-SCREEN / AV-WIDGET) with automatic join isolation
   • Multi-State Button Editor: Visual state builder (data-states) with inline SVG/PNG support
   • Portable Component Library: Style-baked and SVG-expanded self-contained snippets
   • Dual-Mode Clean Export: Deterministic DOM self-sanitization for working project files
     or standalone builds (with automatic Tailwind JIT reactivation on re-edit)

   KEYBOARD SHORTCUTS:
   • E — Toggle Edit Mode · J — Element Join Badges · S — Select Active Screen · O — Canvas Margin
   • Tab / H — Toggle Inspector / Top Toolbar · Ctrl+Z / Ctrl+Y — Undo / Redo · Ctrl+S — Save
   ===================================================================================== */


(function () {
  'use strict';
  if (window.__panelEditorLoaded) return;
  window.__panelEditorLoaded = true;



  /* ===================== АВТО-РЕАКТИВАЦИЯ TAILWIND ПРИ ПРАВКЕ БИЛДА ===================== */
  (function reviveTailwindForEditor() {
    if (window.tailwind) return;
    var bakedCss = document.getElementById('av-tailwind-css');
    var savedCfg = document.getElementById('av-tailwind-config');
    if (!bakedCss && !savedCfg) return;

    var peScript = document.getElementById('pe-script') || document.querySelector('script[src*="panel-editor"]');
    var basePath = '';
    if (peScript && peScript.getAttribute('src')) {
      basePath = peScript.getAttribute('src').replace(/[^/\\]+$/, '');
    }

    var tw = document.createElement('script');
    tw.src = basePath + 'tailwindcss.js';
    tw.onload = function () {
      if (savedCfg && savedCfg.textContent) {
        try { (new Function(savedCfg.textContent))(); } catch (e) { console.warn('[PE] tailwind.config:', e); }
      }
      if (bakedCss && bakedCss.isConnected) bakedCss.remove();
      if (typeof toast === 'function') toast('info', 'Tailwind JIT активирован для правки');
    };
    tw.onerror = function () {
      if (typeof toast === 'function') toast('warn', 'Не найден ' + basePath + 'tailwindcss.js — новые классы Tailwind могут не примениться');
    };
    document.head.appendChild(tw);
  })();




  if (!window.AVStates || !window.AVVisibility || !window.AVRadio || !window.AVStepRepeat) {
    console.error('[Panel Editor] Нужен av-core.js v3.1+ со встроенными рантаймами. Обновите ядро рядом с панелью.');
  }



  function ensureStatesRuntime() {
    if (window.AVStates) return;
    if (document.getElementById('av-states-compat')) return;
    var sc = document.createElement('script');
    sc.id = 'av-states-compat';
    sc.textContent = '(' + function () {
      if (window.AVStates) return;
      function isNum(v) { return /^\d+$/.test(String(v)); }
      function token(v) { return isNum(v) ? +v : String(v); }
      function normJoin(j) { return j == null ? '' : String(j).trim(); }
      function statesOf(el) { try { return JSON.parse(el.getAttribute('data-states') || '[]'); } catch (e) { return []; } }
      function apply(el, idx) {
        if (!el || el.nodeType !== 1) return;
        var list = statesOf(el); if (!list.length) return;
        idx = Math.max(0, Math.min(list.length - 1, idx | 0));
        var st = list[idx] || {};
        el.setAttribute('data-state-index', String(idx));
        var lab = el.querySelector('[data-role="label"]');
        if (lab && !lab.hasAttribute('data-text-lock')) {
          var txt = st.label != null ? String(st.label) : '';
          lab.textContent = txt;
          lab.style.display = txt ? '' : 'none';
        }

        var ico = el.querySelector('[data-role="icon"]');
        if (ico) {
          if (st.svg) ico.innerHTML = st.svg;
          else if (st.img) ico.innerHTML = '<img alt="" src="' + st.img.replace(/"/g, '&quot;') + '">';
          else ico.innerHTML = '';
          var ch = ico.firstElementChild;
          if (ch) { ch.style.width = '100%'; ch.style.height = '100%'; ch.style.display = 'block'; ch.style.objectFit = 'contain'; }
        }
        if (st.color) {
          el.style.setProperty('--st-c', st.color);
          el.style.borderColor = 'color-mix(in srgb, ' + st.color + ' 55%, transparent)';
        }
        if (st.bg) {
          el.style.setProperty('--st-bg', st.bg);
          el.style.background = st.bg;
        } else {
          el.style.removeProperty('--st-bg');
          el.style.removeProperty('background');
        }
        el.setAttribute('aria-pressed', idx > 0 ? 'true' : 'false');
      }
      window.AVStates = {
        apply: apply, states: statesOf, token: token,
        refresh: function () {
          document.querySelectorAll('[data-states]').forEach(function (el) {
            if (!el.closest('[data-pe-ui]')) apply(el, +(el.getAttribute('data-state-index') || 0));
          });
        },
        rx: function (join, value) {
          var key = normJoin(join);
          document.querySelectorAll('[data-states]').forEach(function (el) {
            if (!el.closest('[data-pe-ui]') && normJoin(el.getAttribute('data-state-join') || el.getAttribute('data-cmd-join')) === key) apply(el, value);
          });
        }
      };
      document.addEventListener('click', function (e) {
        if (document.body.classList.contains('pe-editing')) return;
        var el = e.target.closest && e.target.closest('[data-states]');
        if (!el || el.closest('[data-pe-ui]') || el.hasAttribute('data-static')) return;
        var list = statesOf(el); if (!list.length) return;
        var cur = +(el.getAttribute('data-state-index') || 0);
        var next = el.getAttribute('data-cmd-mode') === 'set' ? parseInt(el.getAttribute('data-cmd-value') || '0', 10) : (cur + 1) % list.length;
        apply(el, next);
        var j = el.getAttribute('data-state-join') || el.getAttribute('data-cmd-join');
        if (j && typeof window.sendControlSignal === 'function') window.sendControlSignal('analog', token(j), next);
        else if (j && window.Panel && typeof window.Panel.send === 'function') window.Panel.send('analog', token(j), next);
      });
      ['av:analog', 'av:serial'].forEach(function (ev) {
        document.addEventListener(ev, function (e) { if (e.detail && e.detail.join != null) window.AVStates.rx(e.detail.join, e.detail.value); });
      });
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.AVStates.refresh);
      else window.AVStates.refresh();
    }.toString() + ')();';
    document.body.appendChild(sc);
  }


  if (!window.AVStates && document.querySelector('[data-states]')) ensureStatesRuntime();


  /* ===================== МОДЕЛЬ JOIN: ОДИН ЭЛЕМЕНТ — ОДИН JOIN НА РОЛЬ ===================== */


  var ROLES = [
    { key: 'digital', label: 'Digital', canon: 'data-join-digital', alias: ['data-digital-join', 'data-cmd-join'], letter: 'D' },
    { key: 'analog', label: 'Analog', canon: 'data-join-analog', alias: ['data-analog-join'], letter: 'A' },
    { key: 'text', label: 'String', canon: 'data-join-string', alias: ['data-text-join'], letter: 'S' },
    { key: 'ph', label: 'Placeholder', canon: 'data-join-placeholder', alias: [], letter: 'P' },
    { key: 'state', label: 'State (analog)', canon: 'data-state-join', alias: [], letter: 'T' },
    { key: 'vis', label: 'Visibility (0/1)', canon: 'data-visibility-join', alias: [], letter: 'H' },
    { key: 'mute', label: 'Mute ref', canon: 'data-mute-join', alias: [], letter: 'M' },
    { key: 'readout', label: 'Readout ref', canon: 'data-readout-for', alias: [], letter: 'R' },
    { key: 'step', label: 'Step ref (analog)', canon: 'data-step-for', alias: [], letter: 'K' },
    { key: 'save', label: 'Preset save', canon: 'data-preset-save', alias: [], letter: 'W' }
  ];


  var ROLE_BY_KEY = {}, JOIN_ATTRS = [], ATTR_ROLE = {};
  ROLES.forEach(function (r) {
    ROLE_BY_KEY[r.key] = r;
    JOIN_ATTRS.push(r.canon); ATTR_ROLE[r.canon] = r.key;
    r.alias.forEach(function (a) { JOIN_ATTRS.push(a); ATTR_ROLE[a] = r.key; });
  });
  var BIND_TIME_ATTRS = ['data-latch', 'data-local', 'data-preset-save'];

  var SHOWN_ATTRS = JOIN_ATTRS.concat([
    'data-cmd-mode', 'data-state-type', 'data-state-mode', 'data-nav', 'data-app', 'data-active-class',
    'data-nav-dialog', 'data-nav-back', 'data-nav-toggle', 'data-nav-reset', 'data-nav-key',
    'data-source-target', 'data-cam-tab', 'data-audio-tab', 'data-visibility', 'data-initial',
    'data-active-style', 'data-icon-on', 'data-icon-off', 'data-char', 'data-pw-char', 'data-dtmf-char',
    'data-channel', 'data-no-join', 'data-dialog', 'data-screen', 'data-screensaver',
    'data-latch', 'data-local', 'data-label-on', 'data-label-off', 'data-tab-target', 'data-tab-panel',
    'data-tab-scope', 'data-tabs', 'data-enter-join', 'data-list-join', 'data-list-search',
    'data-list-empty', 'data-list-seed', 'data-list-colors', 'data-list-template', 'data-field',
    'data-route-dest', 'data-route-src', 'data-route-current', 'data-route-default', 'data-route-labels',
    'data-cam-pose', 'data-pose-scene', 'data-power-for', 'data-brightness-for', 'data-theme-toggle',
    'data-sound-toggle', 'data-width', 'data-height', 'data-panel-root', 'data-panel-key', 'data-suffix', 'data-drawer',
    'data-radio-group', 'data-radio-local', 'data-radio-scope', 'data-repeat', 'data-repeat-delay', 'data-repeat-rate',
    'data-min', 'data-max', 'data-step', 'data-precision'
  ]);

  var MANAGED_ATTRS = SHOWN_ATTRS.concat([
    'data-states', 'data-state-index', 'data-role', 'data-cmd-value', 'data-cmd-pulse-ms',
    'data-state-pulse-ms', 'data-cmd-echo', 'data-text-lock'
  ]);


  var LOCK_ATTR = 'data-text-lock';
  var NAME_RE = /^[A-Za-z][A-Za-z0-9_.\-]*$/;
  var ACTIVE_TOKENS = ['is-active', 'active', 'is-open', 'open', 'visible', 'is-visible', 'show', 'shown'];
  var TRANSIENT_CLASSES = ['flash', 'held', 'pr-done', 'bump', 'shake', 'is-pressed', 'is-shake', 'is-holding', 'jb-flash', 'jb-outline', 'is-leaving'];
  var PAGE_SEL = '[data-screen],.screen,.page,.av-page,[id^="screen-"],[id^="page-"],[id^="subpage-"]';
  var DIALOG_SEL = '.overlay,.av-modal,.modal,.dialog,[data-dialog],[id^="overlay-"],[id^="modal-"],[id^="dialog-"],#journal,#shutdown-overlay';
  var SAVER_SEL = '[data-screensaver],#splash,#screensaver';
  var SCREEN_SEL = PAGE_SEL + ',' + DIALOG_SEL + ',' + SAVER_SEL;
  var SAVER_RE = /screensaver|saver|standby|idle|splash/i;
  var ICON_SEL = '[data-role="icon"],.av-ico,.av-icon,script,style';
  var LABEL_HINT = /(^|[-_ ])(label|name|title|text|txt|caption|desc|subtitle)([-_ ]|$)/i;
  var BADGE_HINT = /(^|[-_ ])(num|number|idx|index|badge|count|digit|code|tag|chip|key)([-_ ]|$)/i;
  var DECOR_HINT = /(^|[-_ ])(track|bar|meter|progress|fill|thumb|knob|dot|led)([-_ ]|$)/i;

  function isNum(v) { return /^\d+$/.test(String(v)); }
  function family(v) { return isNum(v) ? 'num' : 'name'; }
  function validJoin(v) { return isNum(v) || NAME_RE.test(String(v)); }
  function panelNodes() { return Array.from(document.querySelectorAll('*')).filter(function (n) { return !n.closest('[data-pe-ui]'); }); }
  function isScreenEl(el) { return !!el && el.nodeType === 1 && el.matches(SCREEN_SEL); }
  function pressable(el) {
    if (!el || el.nodeType !== 1 || isScreenEl(el)) return false;
    if (el.tagName === 'BUTTON') return true;
    if (el.getAttribute('role') === 'button') return true;
    if (el.id === 'splash') return true;
    if (el.hasAttribute('data-nav') || el.hasAttribute('data-nav-back') || el.hasAttribute('data-nav-dialog')) return true;
    if (el.hasAttribute('data-char') || el.hasAttribute('data-pw-char') || el.hasAttribute('data-dtmf-char')) return true;
    return /\b(av-book-row|av-toggle|av-mute|av-check-row|av-preset|av-dpad-btn|av-key|list-item|book-item)\b/.test(el.className || '');
  }

  var _diagCache = null, _diagT = 0;
  function invalidateDiag() { _diagCache = null; }
  function readRole(el, role) {
    var r = ROLE_BY_KEY[role], attrs = [r.canon].concat(r.alias), found = null, extra = [];
    attrs.forEach(function (a) {
      var v = (el.getAttribute(a) || '').trim();
      if (!v) return;
      if (found === null) found = { attr: a, value: v };
      else extra.push({ attr: a, value: v });
    });
    return { role: role, canon: r.canon, main: found, extra: extra };
  }
  function writeRole(el, role, value) {
    var r = ROLE_BY_KEY[role], v = String(value == null ? '' : value).trim();
    var before = readRole(el, role);
    if (v) el.setAttribute(r.canon, v); else el.removeAttribute(r.canon);
    r.alias.forEach(function (a) { el.removeAttribute(a); });
    invalidateDiag();
    return !before.main || before.main.value !== v || before.main.attr !== r.canon || before.extra.length > 0;
  }
  function canonizeEl(el) {
    var changed = false;
    ROLES.forEach(function (r) {
      var info = readRole(el, r.key);
      if (!info.main) return;
      if (info.main.attr !== r.canon || info.extra.length) { writeRole(el, r.key, info.main.value); changed = true; }
    });
    return changed;
  }
  function canonizeAll() {
    var out = [];
    panelNodes().forEach(function (el) { if (canonizeEl(el)) out.push(el); });
    return out;
  }

  /* ===================== JOIN ЭКРАНА: чтение, запись, нормализация, копирование ===================== */
  function screenJoin(el) { var i = readRole(el, 'digital'); return i.main ? i.main.value : ''; }
  function screenId(el) { return el.id || el.getAttribute('data-screen') || el.getAttribute('data-dialog') || ''; }
  function joinFromId(el) {
    var id = screenId(el), k = kindOf(el);
    if (!id) return '';
    if (/^page-/.test(id)) return 'page.' + id.slice(5);
    if (/^modal-/.test(id)) return 'dialog.' + id.slice(6);
    if (/^dialog-/.test(id)) return 'dialog.' + id.slice(7);
    if (/^overlay-/.test(id)) return 'overlay.' + id.slice(8);
    if (/^screen-/.test(id)) return 'screen.' + id.slice(7);
    if (/^subpage-/.test(id)) return 'subpage.' + id.slice(8);
    if (id === 'splash' || id === 'screensaver') return 'panel.wake';
    if (id === 'journal') return 'dialog.debugger';
    if (id === 'shutdown-overlay') return 'system.shutdown.busy';
    return (k === 'dialog' ? 'dialog.' : k === 'saver' ? 'saver.' : 'page.') + id;
  }
  function rxCommandFor(el) {
    var j = screenJoin(el);
    if (!j) return '';
    return JSON.stringify({ type: 'digital', join: isNum(j) ? Number(j) : j, value: 1 });
  }
  function copyText(t, okMsg) {
    if (!t) { toast('warn', 'Нечего копировать'); return; }
    var done = function () { toast('ok', okMsg || 'Скопировано'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { legacyCopy(t, done); });
    } else legacyCopy(t, done);
  }
  function legacyCopy(t, done) {
    var ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('data-pe-ui', '1');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { }
    ta.remove();
    ok ? done() : toast('warn', 'Буфер недоступен — скопируйте вручную');
  }

  /* ===================== ПЕРЕПРИВЯЗКА ===================== */
  function syncLiveFields(root) {
    var one = function (n) {
      if (n.tagName === 'INPUT') {
        if (n.type === 'checkbox' || n.type === 'radio') { if (n.checked) n.setAttribute('checked', ''); else n.removeAttribute('checked'); }
        else n.setAttribute('value', n.value);
      } else if (n.tagName === 'TEXTAREA') n.textContent = n.value;
      else if (n.tagName === 'SELECT') Array.from(n.options).forEach(function (o) { if (o.selected) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
    };
    if (root.matches && root.matches('input,textarea,select')) one(root);
    if (root.querySelectorAll) root.querySelectorAll('input,textarea,select').forEach(one);
  }
  function softRebind() {
    invalidateDiag();
    if (window.Panel && typeof window.Panel.rebuild === 'function') { try { window.Panel.rebuild(); } catch (e) { } }
    else if (window.AVPanel && typeof window.AVPanel.rebind === 'function') { try { window.AVPanel.rebind(); } catch (e) { } }
    if (window.AVStates) window.AVStates.refresh();
    setTimeout(function () { paintBadges(); paintStats(); syncActiveChip(); }, 60);
  }
  function rebindChanged(els) {
    var uniq = [];
    (els || []).forEach(function (el) { if (el && uniq.indexOf(el) < 0) uniq.push(el); });
    var replaced = 0;
    uniq.forEach(function (el) {
      if (!el.isConnected || !pressable(el)) return;
      syncLiveFields(el);
      var clone = el.cloneNode(true);
      try { delete clone._bound; } catch (e) { }
      if (PE.sel === el) PE.sel = clone;
      el.replaceWith(clone);
      replaced++;
    });
    softRebind();
    return replaced;
  }

  /* ===================== ДИАГНОСТИКА ===================== */
  function diagnostics(force) {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (!force && _diagCache && now - _diagT < 150) return _diagCache;
    var multi = [], shared = [], legacy = [], invalid = [], noJoin = [], byDigital = new Map();
    panelNodes().forEach(function (el) {
      ROLES.forEach(function (r) {
        var info = readRole(el, r.key);
        if (!info.main) return;
        if (info.extra.length) multi.push({ el: el, role: r.key, keep: info.main, extra: info.extra });
        if (info.main.attr !== r.canon || info.extra.length) legacy.push({ el: el, role: r.key });
        if (!validJoin(info.main.value)) invalid.push({ el: el, role: r.key, value: info.main.value });
      });
      if (isScreenEl(el) && !screenJoin(el)) noJoin.push(el);
      var d = readRole(el, 'digital');
      if (d.main && pressable(el)) {
        if (!byDigital.has(d.main.value)) byDigital.set(d.main.value, []);
        byDigital.get(d.main.value).push(el);
      }
    });
    byDigital.forEach(function (els, v) { if (els.length > 1) shared.push({ value: v, els: els }); });
    _diagCache = { multi: multi, shared: shared, legacy: legacy, invalid: invalid, noJoin: noJoin };
    _diagT = now;
    return _diagCache;
  }
  function fixMulti() {
    var d = diagnostics(true), touched = [];
    d.multi.forEach(function (m) { writeRole(m.el, m.role, m.keep.value); touched.push(m.el); });
    return touched;
  }
  function fixShared() {
    var d = diagnostics(true), touched = [], used = usedSet(), reserved = new Set();
    d.shared.forEach(function (s) {
      s.els.slice(1).forEach(function (el) {
        var v = nextFree(s.value, used, reserved); reserved.add(v);
        writeRole(el, 'digital', v); touched.push(el);
      });
    });
    return touched;
  }
  function fixScreenJoins() {
    var d = diagnostics(true), touched = [];
    d.noJoin.forEach(function (el) {
      var v = joinFromId(el);
      if (v && validJoin(v)) { writeRole(el, 'digital', v); touched.push(el); }
    });
    return touched;
  }

  /* ===================== РЕЕСТР / ВЫДЕЛЕНИЕ JOIN ===================== */
  function registry() {
    var map = new Map();
    panelNodes().forEach(function (n) {
      JOIN_ATTRS.forEach(function (a) {
        var v = (n.getAttribute(a) || '').trim(); if (!v) return;
        var rec = map.get(v);
        if (!rec) { rec = { value: v, family: family(v), kinds: new Set(), attrs: new Set(), els: [] }; map.set(v, rec); }
        rec.kinds.add(ATTR_ROLE[a]); rec.attrs.add(a);
        if (rec.els.indexOf(n) < 0) rec.els.push(n);
      });
    });
    return map;
  }
  function usedSet() { var s = new Set(); registry().forEach(function (r, v) { s.add(v); }); return s; }
  function nextFree(v, used, reserved) {
    var taken = function (x) { return used.has(x) || reserved.has(x); };
    if (isNum(v)) {
      var m = 0; used.forEach(function (x) { if (isNum(x)) m = Math.max(m, +x); });
      var n = Math.ceil((m + 1) / 10) * 10 || 100;
      while (taken(String(n))) n += 10;
      return String(n);
    }
    var parts = String(v).split(/([_.\-])/), idx = -1;
    for (var i = parts.length - 1; i >= 0; i--) if (/^\d+$/.test(parts[i])) { idx = i; break; }
    if (idx >= 0) {
      var base = parts.slice(), k = +parts[idx];
      for (var t = 0; t < 999; t++) { k++; base[idx] = String(k); var c = base.join(''); if (!taken(c)) return c; }
    }
    var s = 2; while (taken(v + '_' + s)) s++;
    return v + '_' + s;
  }
  function valuesIn(root) {
    var out = [];
    var push = function (n) {
      JOIN_ATTRS.forEach(function (a) { var v = (n.getAttribute(a) || '').trim(); if (v && out.indexOf(v) < 0) out.push(v); });
    };
    push(root); root.querySelectorAll('*').forEach(push);
    return out;
  }
  function allocMap(values) {
    var used = usedSet(), reserved = new Set(), map = new Map();
    if (values.length && values.every(isNum)) {
      var m = 0; used.forEach(function (x) { if (isNum(x)) m = Math.max(m, +x); });
      var off = Math.ceil((m + 1) / 10) * 10 || 100;
      values.forEach(function (v) { map.set(v, String(+v + off)); });
      return map;
    }
    values.forEach(function (v) { var c = nextFree(v, used, reserved); map.set(v, c); reserved.add(c); });
    return map;
  }
  function applyMap(root, map) {
    var n = 0;
    var fix = function (el) {
      JOIN_ATTRS.forEach(function (a) { var v = (el.getAttribute(a) || '').trim(); if (v && map.has(v)) { el.setAttribute(a, map.get(v)); n++; } });
    };
    fix(root); root.querySelectorAll('*').forEach(fix);
    invalidateDiag();
    return n;
  }

  /* ===================== СОСТОЯНИЕ ===================== */
  var BAR_H = 44, DOCK_W = 356, UI_KEY = 'pe-ui-v44', LIB_KEY = 'pe-library-v2';
  var PE = {
    on: false, sel: null, root: null, drag: null, raf: 0, undo: [], redo: [],
    tab: 'props', lib: [], dock: true, jq: '', jfam: 'all', jkind: 'all', migPrefix: 'panel', mig: null,
    bar: true, offset: true, margin: 12, autoHide: false, handlePos: 'center', scale: 1,
    boot: null, bootScreen: '', resetOnExport: true, bootReport: null, lastReset: 0,
    textNodes: [], badges: false, pageBadgesHidden: false,
    newJoinsOnCopy: true
  };



  PE.sels = [];
  Object.defineProperty(PE, 'sel', {
    get: function () { return PE.sels[0] || null; },
    set: function (v) { PE.sels = v ? [v] : []; }
  });
  function isSelected(el) { return PE.sels.indexOf(el) >= 0; }
  function toggleSelect(el) {
    if (!el) return;
    if (isScreenEl(el)) { PE.sels = [el]; placeOv(); renderAll(); return; }
    // Если до этого был выделен сам экран — сбрасываем его
    PE.sels = PE.sels.filter(function (n) { return !isScreenEl(n) && document.contains(n); });
    var idx = PE.sels.indexOf(el);
    if (idx >= 0) PE.sels.splice(idx, 1);
    else PE.sels.push(el);
    placeOv(); flashOvTag(); renderAll();
  }



  try {
    var saved = JSON.parse(localStorage.getItem(UI_KEY) || localStorage.getItem('pe-ui-v43') || localStorage.getItem('pe-ui-v4') || '{}');
    ['bar', 'offset', 'margin', 'autoHide', 'handlePos', 'dock', 'resetOnExport', 'autoLock'].forEach(function (k) {
      if (saved[k] !== undefined) PE[k] = saved[k];
    });
  } catch (e) { }
  function saveUI() {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({
        bar: PE.bar, offset: PE.offset, margin: PE.margin, autoHide: PE.autoHide,
        handlePos: PE.handlePos, dock: PE.dock, resetOnExport: PE.resetOnExport, newJoinsOnCopy: PE.newJoinsOnCopy
      }));
    } catch (e) { }
  }
  function h(t, c, html) { var n = document.createElement(t); if (c) n.className = c; if (html != null) n.innerHTML = html; return n; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ui(n) { n.setAttribute('data-pe-ui', '1'); return n; }
  function $(id) { return document.querySelector('[data-pe-ui] #' + id); }
  function findRoot() {
    return document.querySelector('[data-panel-root]') || document.getElementById('panel-stage') ||
      document.getElementById('stage') || document.getElementById('app-viewport') || document.body;
  }
  function noteOf(el) {
    var tag = String(el.tagName || '').toLowerCase();
    var id = el.id ? '#' + el.id : '';
    var cls = String(el.className || '').split(/\s+/).filter(function (c) { return c && !/^pe-/.test(c); })[0];
    return tag + id + (cls ? '.' + cls : '');
  }

  /* ===================== ТЕКСТОВЫЕ УЗЛЫ ===================== */
  function inSvgGraphic(n) { var s = n.closest && n.closest('svg'); return !!s && !/^(TEXT|TSPAN)$/.test(n.tagName || ''); }
  function classOf(n) { return n.nodeType === 3 ? String((n.parentElement && n.parentElement.className) || '') : String(n.className || ''); }
  function readText(t) { return t ? String(t.node.textContent || '') : ''; }
  function textRank(t) {
    var n = t.node, cls = classOf(n), txt = readText(t).trim(), s = 0;
    var role = n.nodeType === 1 && n.getAttribute('data-role');
    if (role === 'label') s += 100;
    if (/\bav-label\b/.test(cls)) s += 90;
    if (LABEL_HINT.test(cls)) s += 60;
    if (BADGE_HINT.test(cls)) s -= 40;
    if (DECOR_HINT.test(cls)) s -= 80;
    if (/^\d+$/.test(txt)) s -= 30;
    if (txt.length >= 3) s += Math.min(20, txt.length);
    if (!txt) s -= 60;
    if (n.nodeType === 3) s += 25;
    return s;
  }
  function textCaption(t) {
    var n = t.node, cls = classOf(n);
    if (n.nodeType === 1 && n.getAttribute('data-role') === 'label') return 'Подпись';
    if (/\bav-label\b/.test(cls)) return 'Подпись';
    if (/(^|[-_ ])(num|number|idx|index|digit)([-_ ]|$)/i.test(cls)) return 'Номер';
    if (/(^|[-_ ])(name|title)([-_ ]|$)/i.test(cls)) return 'Название';
    if (/(^|[-_ ])(sub|desc|caption|hint|note)([-_ ]|$)/i.test(cls)) return 'Пояснение';
    if (/(^|[-_ ])(val|value|count)([-_ ]|$)/i.test(cls)) return 'Значение';
    return n.nodeType === 3 ? 'Текст' : 'Надпись';
  }
  function textTargets(el) {
    if (!el || el.nodeType !== 1) return [];
    var raw = [];
    var push = function (node) { if (node && !raw.some(function (t) { return t.node === node; })) raw.push({ node: node }); };
    if (el.getAttribute('data-role') === 'label') push(el);
    var lab = el.querySelector('[data-role="label"]'); if (lab) push(lab);
    var av = el.querySelector('.av-label'); if (av) push(av);
    Array.from(el.childNodes).forEach(function (n) { if (n.nodeType === 3 && n.textContent.trim()) push(n); });
    if (!el.children.length && !inSvgGraphic(el) && !el.matches(ICON_SEL)) push(el);
    Array.from(el.querySelectorAll('*')).forEach(function (c) {
      if (c.children.length || c.matches(ICON_SEL) || inSvgGraphic(c) || c.getAttribute('data-role') === 'label') return;
      push(c);
    });
    var out = raw.filter(function (t) {
      var txt = readText(t).trim();
      return txt ? true : (LABEL_HINT.test(classOf(t.node)) || (t.node.nodeType === 1 && t.node.getAttribute('data-role') === 'label'));
    });
    out.forEach(function (t) { t.rank = textRank(t); t.cap = textCaption(t); t.note = t.node.nodeType === 3 ? 'текст узла' : noteOf(t.node); });
    out.sort(function (a, b) { return b.rank - a.rank; });
    return out.slice(0, 8);
  }
  function labelHost(el, t) {
    var btn = el.hasAttribute('data-states') ? el : el.closest('[data-states]');
    if (!btn) return null;
    var lab = btn.querySelector('[data-role="label"]');
    if (!lab) return null;
    var node = t.node.nodeType === 3 ? t.node.parentElement : t.node;
    if (node !== lab) return null;
    return { btn: btn, idx: +(btn.getAttribute('data-state-index') || 0) };
  }


  /* ===================== ЭКРАНЫ / ДИАЛОГИ / ЗАСТАВКА ===================== */
  function screenNodes(scope) {
    return Array.from(scope.querySelectorAll(SCREEN_SEL)).filter(function (n) {
      return !n.closest('[data-pe-ui]') && !n.hasAttribute('data-pe-ui');
    });
  }
  function isSaver(n) {
    return !!n && (n.hasAttribute('data-screensaver') || n.matches(SAVER_SEL) || SAVER_RE.test((n.id || '') + ' ' + (n.getAttribute('class') || '')));
  }
  function kindOf(n) {
    if (!n) return 'page';
    if (isSaver(n)) return 'saver';
    if (n.matches(PAGE_SEL)) return 'page';
    if (n.matches(DIALOG_SEL)) return 'dialog';
    return 'page';
  }
  function kindLabel(k) { return k === 'dialog' ? 'dialog' : k === 'saver' ? 'screensaver' : 'page'; }
  function kindTag(k) { return k === 'dialog' ? 'DLG' : k === 'saver' ? 'SVR' : 'PAGE'; }
  function isOverlay(n) { return kindOf(n) === 'dialog'; }
  function hasActive(cls) { var l = String(cls || '').split(/\s+/); return ACTIVE_TOKENS.some(function (t) { return l.indexOf(t) >= 0; }); }
  function isOn(n) { return kindOf(n) === 'saver' ? !n.classList.contains('is-hidden') : hasActive(n.getAttribute('class')); }
  function nodeKey(n, i) {
    if (n.id) return 'id:' + n.id;
    var ds = n.getAttribute('data-screen') || n.getAttribute('data-dialog');
    return ds ? 'ds:' + ds + '#' + i : 'idx:' + i;
  }
  function screens() {
    var set = new Set();
    document.querySelectorAll(SCREEN_SEL).forEach(function (n) {
      if (!n.closest('[data-pe-ui]') && !n.hasAttribute('data-pe-ui')) set.add(n);
    });
    return Array.from(set);
  }
  function screensOfKind(k) { return screens().filter(function (n) { return kindOf(n) === k; }); }
  function activateNode(n) {
    var k = kindOf(n);
    n.classList.remove('hidden', 'is-hidden');
    if (k === 'dialog') { n.classList.add('is-active'); if (n.classList.contains('overlay') || n.hasAttribute('data-drawer')) n.classList.add('is-open'); }
    else if (k === 'page') { n.classList.add('is-active'); if (n.classList.contains('page')) n.classList.add('active'); }
  }
  function deactivateNode(n) {
    var k = kindOf(n);
    ACTIVE_TOKENS.forEach(function (t) { n.classList.remove(t); });
    if (k === 'saver') n.classList.add('is-hidden');
    else if (n.hasAttribute('data-screen')) n.classList.add('hidden');
  }
  function showScreen(el, alsoSelect) {
    if (!el) return;
    var k = kindOf(el), all = screens();
    if (k === 'page') {
      if (window.Panel && typeof window.Panel.showPage === 'function' && el.id) { try { window.Panel.showPage(el.id); } catch (e) { } }
      all.forEach(function (s) { if (s !== el && kindOf(s) !== 'saver') deactivateNode(s); });
      activateNode(el);
    } else if (k === 'dialog') {
      all.forEach(function (s) { if (s !== el && kindOf(s) === 'dialog') deactivateNode(s); });
      if (!all.some(function (s) { return kindOf(s) === 'page' && isOn(s); })) {
        var first = screensOfKind('page')[0]; if (first) activateNode(first);
      }
      if (window.Panel && typeof window.Panel.openDialog === 'function' && el.id) { try { window.Panel.openDialog(el.id); } catch (e) { } }
      activateNode(el);
    } else {
      all.forEach(function (s) { if (kindOf(s) === 'dialog') deactivateNode(s); });
      activateNode(el);
    }
    softRebind(); applyLayout(); fillScreens(); placeOv(); syncActiveChip();
    setTimeout(paintBadges, 320);
    if (alsoSelect) { select(el); }
    toast('info', kindLabel(k) + ' ' + screenId(el) + ' · D ' + (screenJoin(el) || '—'));
  }
  function activeScreen() {
    var list = screens(), act = list.filter(isOn);
    var dlg = act.filter(function (n) { return kindOf(n) === 'dialog'; });
    if (dlg.length) return dlg[dlg.length - 1];
    var sv = act.filter(function (n) { return kindOf(n) === 'saver'; });
    if (sv.length) return sv[sv.length - 1];
    var pg = act.filter(function (n) { return kindOf(n) === 'page'; });
    if (pg.length) return pg[pg.length - 1];
    return act[act.length - 1] || list[0] || null;
  }
  function fillScreens() {
    var s = $('pe-screen'); if (!s) return;
    var list = screens(), groups = { page: [], dialog: [], saver: [] };
    list.forEach(function (n, i) { groups[kindOf(n)].push({ n: n, i: i }); });
    var block = function (key, title) {
      if (!groups[key].length) return '';
      return '<optgroup label="' + esc(title + ' · ' + groups[key].length) + '">' +
        groups[key].map(function (r) {
          var j = screenJoin(r.n);
          var name = screenId(r.n) || (kindLabel(key) + ' ' + (r.i + 1));
          return '<option value="' + r.i + '"' + (isOn(r.n) ? ' selected' : '') + '>' +
            esc(name) + (j ? '  ·  D ' + esc(j) : '  ·  D —') + (isOn(r.n) ? ' •' : '') + '</option>';
        }).join('') + '</optgroup>';
    };
    s.innerHTML = block('page', 'Страницы') + block('dialog', 'Диалоги') + block('saver', 'Заставка');
    var cur = activeScreen();
    if (cur) s.value = String(list.indexOf(cur));
    var chip = $('pe-sstat');
    if (chip) chip.innerHTML = 'screens <b>' + groups.page.length + '</b> · dialogs <b>' + groups.dialog.length + '</b>';
    syncActiveChip();
  }
  function syncActiveChip() {
    var chip = $('pe-ajoin'); if (!chip) return;
    var el = activeScreen();
    if (!el) { chip.innerHTML = '▣ <b>нет экрана</b>'; chip.title = ''; return; }
    var j = screenJoin(el), id = screenId(el);
    chip.innerHTML = '▣ ' + esc(id) + ' · <b>D ' + esc(j || '—') + '</b>';
    chip.title = kindLabel(kindOf(el)) + ' ' + id + '\ndata-join-digital = ' + (j || 'none') + '\nClick — select screen (S)';
    chip.classList.toggle('hot', !j);
  }
  function selectActiveScreen() {
    var el = activeScreen();
    if (!el) { toast('warn', 'Активный экран не найден'); return; }
    if (!PE.on) setEdit(true);
    select(el); setTab('props');
    toast('ok', kindLabel(kindOf(el)) + ' ' + screenId(el) + ' · D ' + (screenJoin(el) || '—'));
  }

  /* ===================== СНИМОК ПЕРВОГО КАДРА ===================== */
  function captureBoot(force) {
    var root = PE.root || findRoot(), list = screenNodes(root), old = {};
    (PE.boot || []).forEach(function (r) { old[r.key] = r; });
    PE.boot = list.map(function (n, i) {
      var key = nodeKey(n, i), prev = (!force && old[key]) ? old[key] : null;
      return {
        key: key, cls: prev ? prev.cls : (n.getAttribute('class') || ''), id: n.id || '',
        ds: n.getAttribute('data-screen') || n.getAttribute('data-dialog') || '',
        saver: isSaver(n), overlay: isOverlay(n), kind: kindOf(n)
      };
    });
    if (force) PE.bootScreen = '';
    return PE.boot.length;
  }
  function bootOptions() { return (PE.boot || []).filter(function (r) { return !r.overlay; }); }
  function clsList(el) { return (el.getAttribute('class') || '').split(/\s+/).filter(Boolean); }
  function setCls(el, list) { var s = list.filter(Boolean).join(' '); if (s) el.setAttribute('class', s); else el.removeAttribute('class'); }
  function stripActive(el) { setCls(el, clsList(el).filter(function (c) { return ACTIVE_TOKENS.indexOf(c) < 0; })); }
  function hideSaver(el) { var l = clsList(el).filter(function (c) { return c !== 'is-hidden' && ACTIVE_TOKENS.indexOf(c) < 0; }); l.push('is-hidden'); setCls(el, l); }
  function showSaver(el) { setCls(el, clsList(el).filter(function (c) { return c !== 'is-hidden'; })); }
  function activatePageEl(el) {
    var l = clsList(el).filter(function (c) { return c !== 'hidden' && ACTIVE_TOKENS.indexOf(c) < 0; });
    l.push('is-active'); if (el.classList.contains('page')) l.push('active'); setCls(el, l);
  }
  function deactivatePageEl(el) {
    var l = clsList(el).filter(function (c) { return ACTIVE_TOKENS.indexOf(c) < 0; });
    if (el.hasAttribute('data-screen') && !el.classList.contains('av-page')) l.push('hidden');
    setCls(el, l);
  }
  function normalizeBoot(d) {
    if (!PE.resetOnExport) return 0;
    var changed = 0;
    if (PE.boot && PE.boot.length) {
      var list = screenNodes(d), map = {};
      PE.boot.forEach(function (r) { map[r.key] = r; });
      var pairs = list.map(function (el, i) { return { el: el, rec: map[nodeKey(el, i)] }; }).filter(function (p) { return p.rec; });
      pairs.forEach(function (p) {
        if ((p.el.getAttribute('class') || '') !== p.rec.cls) { p.el.setAttribute('class', p.rec.cls); changed++; }
      });
      var savers = pairs.filter(function (p) { return p.rec.saver; });
      var dialogs = pairs.filter(function (p) { return p.rec.overlay; });
      var pages = pairs.filter(function (p) { return !p.rec.saver && !p.rec.overlay; });
      if (PE.bootScreen) {
        var target = pairs.filter(function (p) { return p.rec.id === PE.bootScreen || p.rec.ds === PE.bootScreen; })[0];
        if (target && target.rec.saver) {
          savers.forEach(function (p) { showSaver(p.el); changed++; });
          dialogs.forEach(function (p) { stripActive(p.el); changed++; });
        } else if (target) {
          savers.forEach(function (p) { hideSaver(p.el); changed++; });
          dialogs.forEach(function (p) { stripActive(p.el); changed++; });
          pages.forEach(function (p) { if (p === target) activatePageEl(p.el); else deactivatePageEl(p.el); changed++; });
        }
      }
    }

    if (PE.resetOnExport) {
      Array.from(d.querySelectorAll('[data-pe-init-text]')).forEach(function (el) {
        var orig = el.getAttribute('data-pe-init-text');
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.setAttribute('value', orig);
        else el.textContent = orig;
        changed++;
      });
    }



    Array.from(d.querySelectorAll('*')).forEach(function (n) {
      if (n.closest('[data-pe-ui]') || !n.classList) return;
      var hit = TRANSIENT_CLASSES.filter(function (c) { return n.classList.contains(c); });
      if (!hit.length) return;
      hit.forEach(function (c) { n.classList.remove(c); });
      if (!n.getAttribute('class')) n.removeAttribute('class');
      changed++;
    });


    /* Сбрасываем группы табов [data-tabs] в исходное состояние */
    if (PE.resetOnExport) {
      Array.from(d.querySelectorAll('[data-tabs]')).forEach(function (group) {
        var btns = Array.from(group.querySelectorAll('[data-tab-target]'));
        if (!btns.length) return;
        var initBtn = btns.find(function (b) { return b.getAttribute('data-initial') === '1'; }) || btns[0];
        var initTarget = initBtn.getAttribute('data-tab-target');
        var scopeSel = initBtn.getAttribute('data-tab-scope');
        var scope = scopeSel ? d.querySelector(scopeSel) : (group.closest(SCREEN_SEL) || d);

        btns.forEach(function (b) {
          var on = (b === initBtn);
          b.classList.toggle('is-current', on);
          b.classList.remove('is-active', 'active');
          b.removeAttribute('data-initial');
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });

        if (scope) {
          Array.from(scope.querySelectorAll('[data-tab-panel]')).forEach(function (p) {
            /* Не трогаем панели вложенных таб-боксов, если сбрасываем внешний сайдбар */
            var pBox = p.closest('[data-tab-box]');
            var gBox = group.closest('[data-tab-box]');
            if (pBox !== gBox) return;
            p.classList.toggle('hidden', p.getAttribute('data-tab-panel') !== initTarget);
          });
        }
        changed++;
      });
    }

    /* Синхронизируем кнопки навигации [data-nav] с активной стартовой страницей */
    if (PE.resetOnExport) {
      var activePage = screenNodes(d).find(function (n) {
        return kindOf(n) === 'page' && hasActive(n.getAttribute('class'));
      });
      var activePageId = activePage ? (activePage.id || activePage.getAttribute('data-screen')) : '';
      if (activePageId) {
        Array.from(d.querySelectorAll('[data-nav]')).forEach(function (btn) {
          if (btn.closest('[data-pe-ui]')) return;
          var isMatch = (btn.getAttribute('data-nav') === activePageId);
          btn.classList.toggle('is-current', isMatch);
          btn.classList.remove('is-active', 'active');
          btn.setAttribute('aria-current', isMatch ? 'page' : 'false');
        });
        changed++;
      }
    }



    return changed;
  }
  function inspectFirstFrame() {
    var d = new DOMParser().parseFromString(cleanDocument(), 'text/html');
    var list = screenNodes(d);
    var act = list.filter(function (n) { return hasActive(n.getAttribute('class')); })
      .map(function (n) { return n.id || n.getAttribute('data-screen') || n.tagName.toLowerCase(); });
    var saver = list.filter(isSaver)[0];
    PE.bootReport = {
      active: act, saver: saver ? !saver.classList.contains('is-hidden') : null,
      total: list.length, dialogs: list.filter(isOverlay).length
    };
    return PE.bootReport;
  }

  /* ===================== СТИЛИ ===================== */
  var CSS = `:root{--pe-bg0:#070D16;--pe-bg1:#0A1420;--pe-bg2:#0E1C2C;--pe-surf:#122336;--pe-surf2:#17293E;--pe-line:#22405C;--pe-line2:#2E5375;--pe-txt:#E9F1F8;--pe-mut:#8CA3B8;--pe-dim:#5D7690;--pe-grn:#12B981;--pe-cyn:#22D3EE;--pe-blu:#3E8BFF;--pe-vio:#8B5CF6;--pe-amb:#F5A623;--pe-red:#F0455A;--pe-grad:linear-gradient(135deg,#12B981 0%,#22D3EE 55%,#3E8BFF 100%);--pe-bar-h:44px}
[data-pe-ui]{font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
[data-pe-ui] *{box-sizing:border-box}
#pe-bar{position:fixed;top:0;left:0;right:0;height:44px;z-index:2147483100;display:flex;align-items:center;gap:8px;padding:0 12px;color:var(--pe-txt);background:linear-gradient(180deg,var(--pe-surf2),var(--pe-bg2));border-bottom:1px solid var(--pe-line);box-shadow:0 6px 22px -14px #000;transition:transform .24s cubic-bezier(.3,1,.4,1),opacity .2s}
#pe-bar.pe-hidden{transform:translateY(-100%);opacity:0;pointer-events:none}
#pe-bar .brand{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:800;white-space:nowrap;flex:none}
#pe-bar .brand i{width:8px;height:8px;border-radius:99px;background:var(--pe-grad);box-shadow:0 0 9px var(--pe-cyn)}
#pe-bar .sp{flex:1;min-width:4px}
.pe-acts{display:flex;align-items:center;gap:6px;min-width:0;overflow-x:auto;scrollbar-width:none}
.pe-acts::-webkit-scrollbar{display:none}
#pe-handle{position:fixed;top:0;z-index:2147483101;height:20px;padding:0 12px;display:none;align-items:center;gap:6px;cursor:pointer;color:#04241A;background:var(--pe-grad);border:0;border-radius:0 0 9px 9px;font-family:inherit;font-size:10.5px;font-weight:800}
#pe-handle.on{display:flex}
#pe-handle.pe-left{left:14px}#pe-handle.pe-center{left:50%;transform:translateX(-50%)}#pe-handle.pe-right{right:14px}
.pe-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--pe-line2);cursor:pointer;white-space:nowrap;flex:none;background:linear-gradient(180deg,var(--pe-surf2),var(--pe-surf));color:var(--pe-txt);font-size:11.5px;font-weight:700;font-family:inherit;transition:transform .1s,filter .15s}
.pe-btn:hover{filter:brightness(1.18)}.pe-btn:active{transform:scale(.95)}
.pe-btn.pri{background:var(--pe-grad);border-color:transparent;color:#04241A}
.pe-btn.dgr{background:linear-gradient(135deg,#E23B52,#F0455A);border-color:transparent;color:#fff}
.pe-btn.vio{background:rgba(139,92,246,.16);border-color:rgba(139,92,246,.6);color:#C9B4FA}
.pe-btn.amb{background:rgba(245,166,35,.16);border-color:rgba(245,166,35,.6);color:#F8CD7E}
.pe-btn.on{background:rgba(18,185,129,.2);border-color:rgba(18,185,129,.75);color:#9FEED4}
.pe-btn.sm{height:23px;padding:0 7px;font-size:10.5px;border-radius:6px}
.pe-btn.xs{height:20px;padding:0 6px;font-size:9.5px;border-radius:5px}
.pe-btn.ico{width:28px;padding:0}
.pe-btn[disabled]{opacity:.35;pointer-events:none}
.pe-chip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:99px;flex:none;border:1px solid var(--pe-line);background:rgba(13,26,41,.6);font-size:10.5px;font-weight:700;color:var(--pe-mut);white-space:nowrap}
.pe-chip b{color:var(--pe-cyn)}
.pe-chip.hot{border-color:rgba(240,69,90,.65);color:#FFC2CB}
.pe-chip.act{cursor:pointer;max-width:330px;overflow:hidden;text-overflow:ellipsis;border-color:rgba(34,211,238,.5)}
.pe-chip.act:hover{filter:brightness(1.2)}
.pe-sel,.pe-inp,.pe-ta{border-radius:7px;border:1px solid var(--pe-line2);background:var(--pe-bg0);color:var(--pe-txt);font-size:11.5px;font-weight:600;padding:0 7px;height:26px;font-family:inherit;min-width:0}
.pe-sel optgroup{background:var(--pe-bg2);color:var(--pe-cyn);font-style:normal;font-weight:800}
.pe-sel option{background:var(--pe-bg0);color:var(--pe-txt)}
.pe-ta{height:auto;padding:7px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10.5px;line-height:1.5;resize:vertical;width:100%}
.pe-inp.mono{font-family:"JetBrains Mono",ui-monospace,monospace}
.pe-inp.bad{border-color:var(--pe-red);box-shadow:0 0 0 1px rgba(240,69,90,.4)}
.pe-inp.wide{flex:1;width:auto}
.pe-sel:focus,.pe-inp:focus,.pe-ta:focus{outline:2px solid var(--pe-cyn);outline-offset:1px}
input[type=range].pe-range{-webkit-appearance:none;appearance:none;width:96px;height:20px;background:none;cursor:pointer;margin:0}
input[type=range].pe-range::-webkit-slider-runnable-track{height:6px;border-radius:99px;border:1px solid var(--pe-line);background:linear-gradient(90deg,var(--pe-grn) 0%,var(--pe-cyn) var(--p,40%),var(--pe-bg0) var(--p,40%))}
input[type=range].pe-range::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;margin-top:-5.5px;border-radius:99px;background:#EAF6FF;border:3px solid var(--pe-grn)}
input[type=range].pe-range::-moz-range-track{height:6px;border-radius:99px;background:var(--pe-bg0);border:1px solid var(--pe-line)}
input[type=range].pe-range::-moz-range-progress{height:6px;border-radius:99px;background:linear-gradient(90deg,var(--pe-grn),var(--pe-cyn))}
input[type=range].pe-range::-moz-range-thumb{width:11px;height:11px;border-radius:99px;background:#EAF6FF;border:3px solid var(--pe-grn)}
.pe-sw{width:34px;height:19px;border-radius:99px;background:var(--pe-bg0);border:1px solid var(--pe-line2);position:relative;cursor:pointer;flex:none;transition:.18s}
.pe-sw i{position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:99px;background:var(--pe-dim);transition:.18s cubic-bezier(.4,1.5,.5,1)}
.pe-sw.on{background:rgba(18,185,129,.22);border-color:rgba(18,185,129,.7)}
.pe-sw.on i{left:17px;background:var(--pe-grad)}
#pe-dock{position:fixed;top:var(--pe-bar-h);right:0;bottom:0;width:356px;z-index:2147483099;display:flex;flex-direction:column;color:var(--pe-txt);background:linear-gradient(180deg,var(--pe-bg2),var(--pe-bg1));border-left:1px solid var(--pe-line2);box-shadow:-24px 0 60px -30px #000;transform:translateX(102%);transition:transform .24s cubic-bezier(.3,1,.4,1),top .24s}
#pe-dock.on{transform:none}
.pe-tabs{display:flex;gap:2px;padding:6px;border-bottom:1px solid var(--pe-line)}
.pe-tab{flex:1;height:27px;border-radius:7px;border:1px solid transparent;background:none;cursor:pointer;color:var(--pe-dim);font-size:10.5px;font-weight:700;font-family:inherit}
.pe-tab:hover{color:var(--pe-txt);background:rgba(34,64,92,.3)}
.pe-tab.on{background:var(--pe-grad);color:#04241A}
.pe-panes{flex:1;min-height:0;position:relative}
.pe-pane{position:absolute;inset:0;overflow-y:auto;padding:10px;display:none}
.pe-pane.on{display:block}
.pe-pane,.pe-ta{scrollbar-width:thin;scrollbar-color:var(--pe-grn) var(--pe-bg0)}
.pe-pane::-webkit-scrollbar,.pe-ta::-webkit-scrollbar{width:9px;height:9px}
.pe-pane::-webkit-scrollbar-track,.pe-ta::-webkit-scrollbar-track{background:var(--pe-bg0);border-radius:99px}
.pe-pane::-webkit-scrollbar-thumb,.pe-ta::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--pe-grn),var(--pe-cyn));border-radius:99px;border:2px solid var(--pe-bg0)}
.pe-grp{margin-bottom:11px;border:1px solid var(--pe-line);border-radius:11px;background:var(--pe-surf);overflow:hidden}
.pe-grp>h4{margin:0;padding:7px 10px;font-size:10px;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:var(--pe-dim);background:rgba(13,26,41,.45);border-bottom:1px solid var(--pe-line);display:flex;gap:6px;align-items:center}
.pe-grp>h4 em{margin-left:auto;font-style:normal;color:var(--pe-cyn);letter-spacing:0}
.pe-grp>div{padding:9px 10px;display:flex;flex-direction:column;gap:8px}
.pe-row{display:flex;align-items:center;gap:7px}
.pe-row label{flex:1;font-size:11px;font-weight:600;color:var(--pe-mut);min-width:0}
.pe-row .pe-inp,.pe-row .pe-sel{width:132px}
.pe-row .pe-inp.wide{width:auto}
.pe-jbox{border:1px solid var(--pe-line);border-radius:9px;background:var(--pe-surf2);padding:7px 8px;display:flex;flex-direction:column;gap:5px}
.pe-jbox.warn{border-color:rgba(245,166,35,.6)}
.pe-jhead{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:var(--pe-txt)}
.pe-jhead code{margin-left:auto;font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:500;color:var(--pe-dim)}
.pe-alias{font-family:"JetBrains Mono",monospace;font-size:9px;color:#F8CD7E;line-height:1.45;word-break:break-all}
.pe-owner{border:1px solid rgba(34,211,238,.45);border-radius:9px;background:rgba(34,211,238,.07);padding:7px 8px;display:flex;flex-direction:column;gap:5px}
.pe-owner .pe-jname{font-size:11.5px;color:#9BE9F7}
.pe-txt-row{display:flex;flex-direction:column;gap:5px;padding:7px 8px;border:1px solid var(--pe-line);border-radius:9px;background:var(--pe-surf2)}
.pe-txt-row.locked{border-color:rgba(18,185,129,.5)}
.pe-txt-head{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:var(--pe-txt)}
.pe-txt-head code{font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:500;color:var(--pe-dim);margin-left:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:130px}
.pe-txt-head i{width:7px;height:7px;border-radius:99px;background:var(--pe-cyn);flex:none;font-style:normal}
.pe-txt-head i.sec{background:var(--pe-dim)}
.pe-lockrow{display:flex;align-items:center;gap:6px}
.pe-lockrow span{flex:1;font-size:9.5px;font-weight:700;color:var(--pe-dim)}
.pe-note{font-size:10px;line-height:1.5;color:var(--pe-dim)}
.pe-note code{font-family:"JetBrains Mono",monospace;color:var(--pe-mut)}
.pe-note b{color:var(--pe-cyn)}
.pe-stat{font-family:"JetBrains Mono",monospace;font-size:10px;padding:7px 9px;border-radius:8px;background:var(--pe-bg0);border:1px solid var(--pe-line);color:var(--pe-mut);word-break:break-word;line-height:1.5}
.pe-stat.ok{border-color:rgba(18,185,129,.55);color:#9FEED4}
.pe-stat.warn{border-color:rgba(245,166,35,.6);color:#F8CD7E}
.pe-stat.err{border-color:rgba(240,69,90,.6);color:#FFC2CB}
.pe-st{border:1px solid var(--pe-line);border-radius:9px;background:var(--pe-surf2);padding:8px;display:flex;flex-direction:column;gap:6px}
.pe-st-h{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600}
.pe-st-h i{width:16px;height:16px;border-radius:5px;background:var(--pe-bg0);border:1px solid var(--pe-line2);display:flex;align-items:center;justify-content:center;font-size:9px;font-style:normal;color:var(--pe-cyn)}
.pe-thumb{width:32px;height:32px;border-radius:7px;border:1px solid var(--pe-line2);background:var(--pe-bg0);display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;margin-left:auto}
.pe-thumb img,.pe-thumb svg{max-width:100%;max-height:100%;display:block}
.pe-jrow{border:1px solid var(--pe-line);border-radius:9px;background:var(--pe-surf2);padding:7px 8px;display:flex;flex-direction:column;gap:6px}
.pe-jrow.bad{border-color:rgba(240,69,90,.6)}
.pe-jrow.dup{border-color:rgba(245,166,35,.65)}
.pe-jname{flex:1;min-width:0;font-family:"JetBrains Mono",monospace;font-size:11.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis}
.pe-tag{font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:700;padding:2px 5px;border-radius:5px;flex:none}
.pe-tag.num{background:rgba(245,166,35,.18);color:#F8CD7E}
.pe-tag.name{background:rgba(18,185,129,.18);color:#8FE8C8}
.pe-tag.dlg{background:rgba(139,92,246,.2);color:#C9B4FA}
.pe-tag.pg{background:rgba(62,139,255,.2);color:#A9CBFF}
.pe-tag.sv{background:rgba(34,211,238,.2);color:#9BE9F7}
.pe-kind{font-size:10px;font-weight:600;color:var(--pe-dim);font-family:"JetBrains Mono",monospace}
.pe-lib{display:flex;align-items:center;gap:7px;padding:7px 8px;border-radius:9px;border:1px solid var(--pe-line);background:var(--pe-surf2)}
.pe-lib b{flex:1;min-width:0;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pe-empty{padding:18px 8px;text-align:center;font-size:11px;color:var(--pe-dim)}
.pe-scrlist{display:flex;flex-direction:column;gap:5px}
.pe-scrrow{display:flex;flex-direction:column;gap:5px;padding:6px 7px;border-radius:8px;border:1px solid var(--pe-line);background:var(--pe-surf2)}
.pe-scrrow.on{border-color:rgba(18,185,129,.6)}
.pe-scrrow.sel{border-color:var(--pe-cyn);box-shadow:0 0 0 1px rgba(34,211,238,.35)}
.pe-scrhead{display:flex;align-items:center;gap:6px}
.pe-scrhead b{flex:1;min-width:0;font-size:11.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pe-scrjoin{display:flex;align-items:center;gap:5px}
.pe-scrjoin .pe-kind{flex:none}
.pe-scrjoin code{flex:1;min-width:0;font-family:"JetBrains Mono",monospace;font-size:10px;color:#8FE8C8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pe-ov{position:fixed;z-index:2147483090;pointer-events:none;display:none}
#pe-ov.on{display:block}
.pe-guide-v{position:fixed;top:0;bottom:0;width:1px;background:#F0455A;box-shadow:0 0 4px rgba(240,69,90,.8)}
.pe-guide-h{position:fixed;left:0;right:0;height:1px;background:#F0455A;box-shadow:0 0 4px rgba(240,69,90,.8)}
.pe-sub-ov{position:fixed;z-index:2147483088;pointer-events:none;border:1.5px dashed #34D399;border-radius:3px;background:rgba(52,211,153,.06)}
.pe-align-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
.pe-tree{display:flex;flex-direction:column;gap:2px}
.pe-tnode{display:flex;align-items:center;gap:5px;min-height:26px;padding:3px 6px;border-radius:7px;border:1px solid transparent;background:var(--pe-surf2);cursor:pointer;font-size:11px;color:var(--pe-txt);transition:background .12s,border-color .12s}
.pe-tnode:hover{border-color:var(--pe-line2);background:rgba(34,64,92,.45)}
.pe-tnode.sel{border-color:var(--pe-cyn);background:rgba(34,211,238,.14)}
.pe-tnode.hid{opacity:.48}
.pe-tnode .t-tag{font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:700;color:var(--pe-cyn);flex:none}
.pe-tnode .t-lbl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--pe-mut);font-size:10.5px}
.pe-tnode.sel .t-lbl{color:var(--pe-txt);font-weight:700}
.pe-tnode .t-j{font-family:"JetBrains Mono",monospace;font-size:9px;font-weight:800;padding:1px 4px;border-radius:4px;background:rgba(18,185,129,.18);color:#8FE8C8;flex:none;max-width:95px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pe-tnode .t-eye{border:0;background:none;color:var(--pe-dim);cursor:pointer;padding:0 3px;font-size:11px;line-height:1;flex:none}
.pe-tnode .t-eye:hover{color:var(--pe-txt)}
[data-pe-ghost-hide]{opacity:.14 !important;pointer-events:none !important;outline:1px dashed var(--pe-amb) !important}
.pe-ico-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:5px;max-height:176px;overflow-y:auto;padding:2px}
.pe-ico-cell{height:34px;border-radius:7px;border:1px solid var(--pe-line2);background:var(--pe-bg0);color:var(--pe-txt);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:.12s}
.pe-ico-cell:hover{border-color:var(--pe-cyn);color:var(--pe-cyn);background:rgba(34,211,238,.08)}
.pe-ico-cell.on{border-color:var(--pe-grn);background:rgba(18,185,129,.22);color:#9FEED4;box-shadow:0 0 0 1px rgba(18,185,129,.45)}
.pe-ico-cell svg{width:18px;height:18px;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}


.pe-badge.H{background:#94A3B8}


body.pe-editing [data-join-string]:empty:not(.hidden):not([hidden]):not([data-vis-hidden]),body.pe-editing [data-text-join]:empty:not(.hidden):not([hidden]):not([data-vis-hidden]){display:inline-block;min-width:36px;min-height:1.2em;outline:1px dashed #E879F9;background:rgba(232,121,249,.1);border-radius:4px}

body.pe-editing .av-meter{outline:1px dashed #38BDF8;min-height:8px}
body.pe-editing .av-meter:not([data-meter-axis="y"]) .av-meter-fill{min-width:35%;opacity:.65}
body.pe-editing .av-meter[data-meter-axis="y"] .av-meter-fill{min-height:35%;opacity:.65}
body.pe-editing .vslider-wrap > input{pointer-events:none}

#pe-ov .frame{position:absolute;inset:0;border:2px solid var(--pe-cyn);border-radius:3px;box-shadow:0 0 0 1px rgba(4,10,18,.6),0 0 18px -4px rgba(34,211,238,.8);pointer-events:auto;cursor:move}
#pe-ov .tag{position:absolute;left:-2px;top:-22px;height:20px;padding:0 7px;border-radius:6px 6px 0 0;background:var(--pe-cyn);color:#04241A;font-size:10px;font-weight:800;display:flex;align-items:center;white-space:nowrap;transition:opacity .35s ease}
#pe-ov .tag.pe-tag-fade{opacity:0;pointer-events:none}
#pe-ov .hd{position:absolute;width:11px;height:11px;background:#EAF6FF;border:2px solid var(--pe-grn);border-radius:3px;pointer-events:auto}
#pe-ov .hd[data-d="nw"]{left:-6px;top:-6px;cursor:nwse-resize}
#pe-ov .hd[data-d="n"]{left:calc(50% - 5px);top:-6px;cursor:ns-resize}
#pe-ov .hd[data-d="ne"]{right:-6px;top:-6px;cursor:nesw-resize}
#pe-ov .hd[data-d="e"]{right:-6px;top:calc(50% - 5px);cursor:ew-resize}
#pe-ov .hd[data-d="se"]{right:-6px;bottom:-6px;cursor:nwse-resize}
#pe-ov .hd[data-d="s"]{left:calc(50% - 5px);bottom:-6px;cursor:ns-resize}
#pe-ov .hd[data-d="sw"]{left:-6px;bottom:-6px;cursor:nesw-resize}
#pe-ov .hd[data-d="w"]{left:-6px;top:calc(50% - 5px);cursor:ew-resize}
#pe-badges{position:fixed;inset:0;z-index:2147483080;pointer-events:none;display:none}
#pe-badges.on{display:block}
.pe-badge{position:absolute;pointer-events:auto;cursor:pointer;max-width:230px;padding:1px 6px;border-radius:6px;font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:800;color:#06121E;line-height:1.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 7px rgba(0,0,0,.55);border:1px solid rgba(6,18,30,.35)}
.pe-badge.D{background:#34D399}.pe-badge.A{background:#38BDF8}.pe-badge.S{background:#E879F9}
.pe-badge.P{background:#F0ABFC}.pe-badge.T{background:#A78BFA}.pe-badge.M{background:#FB7185}
.pe-badge.R{background:#FBBF24}.pe-badge.K{background:#67E8F9}.pe-badge.W{background:#FDE68A}
.pe-badge.dup{outline:2px solid #F0455A;outline-offset:1px}
#pe-toasts{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483200;display:flex;flex-direction:column-reverse;gap:7px;align-items:center;pointer-events:none}
.pe-toast{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:10px;max-width:620px;background:rgba(10,20,32,.97);border:1px solid var(--pe-line2);color:#E9F1F8;font-size:12px;font-weight:700;box-shadow:0 16px 36px -14px #000;opacity:0;transform:translateY(8px) scale(.96);transition:.22s cubic-bezier(.3,1.3,.5,1)}
.pe-toast.on{opacity:1;transform:none}
.pe-toast i{width:7px;height:7px;border-radius:99px;flex:none}
.pe-toast.ok{border-color:rgba(18,185,129,.65)}.pe-toast.ok i{background:var(--pe-grn)}
.pe-toast.info{border-color:rgba(62,139,255,.6)}.pe-toast.info i{background:var(--pe-blu)}
.pe-toast.warn{border-color:rgba(245,166,35,.65)}.pe-toast.warn i{background:var(--pe-amb)}
.pe-toast.err{border-color:rgba(240,69,90,.7)}.pe-toast.err i{background:var(--pe-red)}
@media (prefers-reduced-motion:reduce){#pe-dock,#pe-bar,.pe-toast{transition:none!important}}`;
  var styleEl = document.createElement('style');
  styleEl.id = 'pe-css'; styleEl.setAttribute('data-pe-ui', '1'); styleEl.textContent = CSS;
  document.head.appendChild(styleEl);
  var layoutStyle = document.createElement('style');
  layoutStyle.id = 'pe-layout'; layoutStyle.setAttribute('data-pe-ui', '1');
  document.head.appendChild(layoutStyle);

  /* ===================== ТОСТЫ ===================== */
  var toasts = ui(h('div')); toasts.id = 'pe-toasts'; document.body.appendChild(toasts);
  function toast(kind, msg) {
    var n = ui(h('div', 'pe-toast ' + kind, '<i></i><span>' + esc(msg) + '</span>'));
    toasts.appendChild(n);
    requestAnimationFrame(function () { n.classList.add('on'); });
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(function () { n.classList.remove('on'); setTimeout(function () { n.remove(); }, 260); }, 3600);
  }

  /* ===================== ОТСТУП ХОЛСТА ===================== */
  function layoutCenter(el) {
    var x = 0, y = 0, n = el, guard = 0;
    while (n && guard++ < 40) { x += n.offsetLeft || 0; y += n.offsetTop || 0; n = n.offsetParent; }
    return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2 };
  }
  function applyLayout() {
    document.documentElement.style.setProperty('--pe-bar-h', (PE.bar ? BAR_H : 0) + 'px');
    PE.root = PE.root && document.contains(PE.root) ? PE.root : findRoot();
    var root = PE.root, chip = $('pe-scale');
    if (!PE.offset || !root || root === document.body || root === document.documentElement) {
      layoutStyle.textContent = ''; PE.scale = 1;
      if (chip) chip.innerHTML = 'scale <b>panel</b>';
      return;
    }
    var w = root.offsetWidth, hgt = root.offsetHeight;
    if (!w || !hgt) { layoutStyle.textContent = ''; return; }
    try { root.setAttribute('data-pe-root', '1'); } catch (e) { }
    layoutStyle.textContent = '[data-pe-root]{left:0 !important;top:0 !important;margin:0 !important;}';
    var dockW = (PE.dock && PE.on) ? DOCK_W : 0, top = PE.bar ? BAR_H : 0, m = PE.margin;
    var k = Math.min(Math.max(160, window.innerWidth - dockW - m * 2) / w, Math.max(120, window.innerHeight - top - m * 2) / hgt);
    var lc = layoutCenter(root);
    var tx = (window.innerWidth - dockW) / 2 - lc.x, ty = top + (window.innerHeight - top) / 2 - lc.y;
    layoutStyle.textContent = '[data-pe-root]{left:0 !important;top:0 !important;margin:0 !important;transform:translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) +
      'px) scale(' + k.toFixed(4) + ') !important;transform-origin:center center !important;}';
    PE.scale = k;
    //if (chip) chip.innerHTML = 'масштаб <b>' + Math.round(k * 100) + '%</b>';
    if (chip) chip.innerHTML = 'scale <b>' + Math.round(k * 100) + '%</b>';

  }


  /* ===================== СЕРИАЛИЗАЦИЯ ===================== */

  function cleanNode(n, keepEditor) {
    if (n.nodeType !== 1) return;
    if (n.hasAttribute('data-pe-ui') || n.id === 'pe-css' || n.id === 'pe-layout') { n.remove(); return; }
    if (!keepEditor) {
      if (n.id === 'pe-script' || (n.tagName === 'SCRIPT' && /panel-editor\.js/.test(n.getAttribute('src') || ''))) {
        n.remove(); return;
      }
    }
    Array.from(n.attributes).forEach(function (a) {
      if (/^data-pe-/.test(a.name) || a.name === 'contenteditable') n.removeAttribute(a.name);
    });
    if (n.classList) {
      Array.from(n.classList).forEach(function (c) { if (/^pe-/.test(c)) n.classList.remove(c); });
      if (!n.getAttribute('class')) n.removeAttribute('class');
    }
    Array.from(n.children).forEach(function (ch) { cleanNode(ch, keepEditor); });
  }



  function cleanElementHTML(el) {
    syncLiveFields(el);
    var c = el.cloneNode(true);
    Array.from(c.querySelectorAll('[data-pe-ui]')).forEach(function (n) { n.remove(); });
    cleanNode(c);
    TRANSIENT_CLASSES.forEach(function (t) { c.classList.remove(t); });
    Array.from(c.querySelectorAll('*')).forEach(function (n) {
      if (!n.classList) return;
      TRANSIENT_CLASSES.forEach(function (t) { n.classList.remove(t); });
      if (!n.getAttribute('class')) n.removeAttribute('class');
    });
    if (!c.getAttribute('class')) c.removeAttribute('class');
    return c.outerHTML;
  }


  function bakeElementHTML(el) {
    if (!el || !el.isConnected) return cleanElementHTML(el);
    syncLiveFields(el);
    var clone = el.cloneNode(true);
    var origList = [el].concat(Array.from(el.querySelectorAll('*')));
    var cloneList = [clone].concat(Array.from(clone.querySelectorAll('*')));

    var PROPS = [
      'display', 'flexDirection', 'flexWrap', 'alignItems', 'justifyContent', 'gap',
      'boxSizing', 'width', 'height', 'minWidth', 'minHeight', 'padding', 'borderRadius',
      'color', 'background', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
      'boxShadow', 'opacity', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight',
      'letterSpacing', 'textAlign', 'textTransform', 'whiteSpace', 'cursor'
    ];

    for (var i = 0; i < origList.length; i++) {
      var orig = origList[i], cln = cloneList[i];
      if (!orig || !cln || orig.nodeType !== 1) continue;
      /* Внутренности SVG (path, rect, circle) не трогаем */
      if (orig.closest('svg') && orig.tagName.toLowerCase() !== 'svg') continue;

      var cs = getComputedStyle(orig);
      PROPS.forEach(function (p) {
        if (!cln.style[p] && cs[p]) cln.style[p] = cs[p];
      });

      /* Разворачиваем <use href="#..."> в автономный SVG, чтобы иконки работали в любом проекте */
      Array.from(clone.querySelectorAll('use')).forEach(function (u) {
        var ref = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
        if (ref.charAt(0) !== '#') return;
        var sym = document.getElementById(ref.slice(1));
        var svg = u.closest('svg');
        if (!sym || !svg) return;
        if (!svg.getAttribute('viewBox') && sym.getAttribute('viewBox')) {
          svg.setAttribute('viewBox', sym.getAttribute('viewBox'));
        }
        svg.innerHTML = sym.innerHTML;
      });



      /* Сохраняем динамическую смену цветов для многосостоянийных кнопок */
      if (orig.hasAttribute('data-states')) {
        cln.style.borderColor = 'color-mix(in srgb, var(--st-c, #22D3EE) 55%, transparent)';
        cln.style.background = orig.style.background || 'var(--st-bg, rgba(34,211,238,.12))';
        cln.style.boxShadow = '0 0 22px -12px var(--st-c, #22D3EE), inset 0 1px 0 rgba(255,255,255,.05)';
      }
      if (orig.getAttribute('data-role') === 'icon') {
        cln.style.color = 'var(--st-c, #22D3EE)';
        cln.style.flex = 'none';
      }
      if (orig.getAttribute('data-role') === 'label') {
        cln.style.flex = '1';
      }
    }

    Array.from(clone.querySelectorAll('[data-pe-ui]')).forEach(function (n) { n.remove(); });
    cleanNode(clone);
    TRANSIENT_CLASSES.forEach(function (t) { clone.classList.remove(t); });
    Array.from(clone.querySelectorAll('*')).forEach(function (n) {
      if (!n.classList) return;
      TRANSIENT_CLASSES.forEach(function (t) { n.classList.remove(t); });
      if (!n.getAttribute('class')) n.removeAttribute('class');
    });
    if (!clone.getAttribute('class')) clone.removeAttribute('class');
    return clone.outerHTML;
  }


  function cleanDocument(forVerify, keepEditor, standalone) {
    syncLiveFields(document.body);
    var d = document.documentElement.cloneNode(true);
    Array.from(d.querySelectorAll('[data-pe-ui]')).forEach(function (n) { n.remove(); });
    var b = d.querySelector('body'); if (b) b.classList.remove('pe-editing');
    var r = d.querySelector('[data-pe-root]'); if (r) r.removeAttribute('data-pe-root');
    PE.lastReset = normalizeBoot(d);
    cleanNode(d, keepEditor && !forVerify && !standalone);

    /* Удаляем служебные рантайм-теги ядра — оно создаст их заново при запуске */
    Array.from(d.querySelectorAll('script[id^="av-"][id$="-runtime"]')).forEach(function (n) { n.remove(); });
    var tg = d.querySelector('#av-touch-guard'); if (tg) tg.remove();

    /* Оставляем только последний актуальный <style> от Tailwind (убираем дубли) */
    var twStyles = Array.from(d.querySelectorAll('style')).filter(function (s) {
      return s.id === 'av-tailwind-css' || /tailwindcss v\d/.test(s.textContent || '');
    });
    if (twStyles.length > 1) {
      twStyles.slice(0, -1).forEach(function (s) { s.remove(); });
    }
    if (twStyles.length) {
      twStyles[twStyles.length - 1].id = 'av-tailwind-css';
    }

    /* Автономный режим («Сохранить без»): вырезаем tailwindcss.js, а конфиг прячем в спящий тег */
    if (standalone) {
      Array.from(d.querySelectorAll('script')).forEach(function (sc) {
        var src = sc.getAttribute('src') || '';
        var txt = sc.textContent || '';
        if (/tailwindcss\.js|cdn\.tailwindcss\.com/i.test(src)) {
          sc.remove();
        } else if (!src && /\btailwind\.config\s*=/.test(txt)) {
          sc.setAttribute('type', 'text/tailwindcss-config');
          sc.id = 'av-tailwind-config';
        }
      });
    }

    if (forVerify) {
      var st = d.querySelector('[data-panel-root], #panel-stage');
      if (st) { st.setAttribute('data-transport', 'mock'); st.removeAttribute('data-ws-url'); }
      Array.from(d.querySelectorAll('script[src]')).forEach(function (n) {
        if (/cr-com-lib|webxpanel/i.test(n.getAttribute('src') || '')) n.remove();
      });
    }
    return '<!DOCTYPE html>\n' + d.outerHTML + '\n';
  }




  /* ===================== UNDO / REDO ===================== */
  function snapshot() {
    PE.root = PE.root || findRoot();
    PE.undo.push(cleanElementHTML(PE.root));
    if (PE.undo.length > 30) PE.undo.shift();
    PE.redo.length = 0; syncUndo();
  }
  function restore(html) {
    var wrap = document.createElement('div'); wrap.innerHTML = html;
    var next = wrap.firstElementChild; if (!next) return;
    var cur = PE.root;
    if (cur === document.body) {
      Array.from(document.body.children).forEach(function (n) { if (!n.hasAttribute('data-pe-ui')) n.remove(); });
      Array.from(next.childNodes).forEach(function (n) { document.body.insertBefore(n.cloneNode(true), toasts); });
    } else { cur.replaceWith(next); PE.root = next; }
    PE.sel = null; PE.textNodes = []; hideOv();
    softRebind();
    document.dispatchEvent(new CustomEvent('pe:restored'));
    captureBoot(); applyLayout(); renderAll();
  }
  function doUndo() { if (!PE.undo.length) { toast('warn', 'Нечего отменять'); return; } PE.redo.push(cleanElementHTML(PE.root)); restore(PE.undo.pop()); syncUndo(); toast('info', 'Отменено'); }
  function doRedo() { if (!PE.redo.length) { toast('warn', 'Нечего повторять'); return; } PE.undo.push(cleanElementHTML(PE.root)); restore(PE.redo.pop()); syncUndo(); toast('info', 'Повторено'); }
  function syncUndo() { var u = $('pe-undo'), r = $('pe-redo'); if (u) u.disabled = !PE.undo.length; if (r) r.disabled = !PE.redo.length; }

  /* ===================== ОВЕРЛЕЙ ВЫДЕЛЕНИЯ ===================== */
  var ov = ui(h('div')); ov.id = 'pe-ov';
  ov.innerHTML = '<div class="frame"></div><div class="tag"></div>' +
    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(function (d) { return '<div class="hd" data-d="' + d + '"></div>'; }).join('');
  document.body.appendChild(ov);
  var ovFrame = ov.querySelector('.frame'), ovTag = ov.querySelector('.tag');
  var ovTagTimer = 0;
  function flashOvTag() {
    if (!ovTag) return;
    ovTag.classList.remove('pe-tag-fade');
    clearTimeout(ovTagTimer);
    ovTagTimer = setTimeout(function () {
      if (!PE.drag) ovTag.classList.add('pe-tag-fade');
    }, 1500);
  }
  var subOvLayer = ui(h('div')); document.body.appendChild(subOvLayer);

  function hideOv() { clearTimeout(ovTagTimer); ov.classList.remove('on'); subOvLayer.innerHTML = ''; }

  function placeOv() {
    PE.sels = PE.sels.filter(function (n) { return n && document.contains(n); });
    if (!PE.on || !PE.sels.length) { hideOv(); return; }
    var r = getGroupScreenRect(PE.sels);
    if (!r || (r.width < 1 && r.height < 1)) { hideOv(); return; }

    ov.classList.add('on');
    ov.style.left = r.left + 'px'; ov.style.top = r.top + 'px';
    ov.style.width = r.width + 'px'; ov.style.height = r.height + 'px';
    var scale = PE.scale || 1;

    if (PE.sels.length === 1) {
      subOvLayer.innerHTML = '';
      ov.querySelectorAll('.hd').forEach(function (hd) { hd.style.display = ''; });
      var el = PE.sels[0], d = readRole(el, 'digital'), isScr = isScreenEl(el);
      var prefix = isScr ? '[' + kindLabel(kindOf(el)).toUpperCase() + '] ' : '';
      var host = isScr ? null : el.closest(SCREEN_SEL);
      if (host) prefix = '[' + kindLabel(kindOf(host)) + '] ';
      ovTag.textContent = prefix + noteOf(el) + (d.main ? '  ·  D ' + d.main.value : '  ·  D —') +
        '  ' + Math.round(r.width / scale) + '×' + Math.round(r.height / scale);
    } else {
      // Пунктирные рамки на каждый элемент группы; групповой ресайз скрываем, оставляем move
      ov.querySelectorAll('.hd').forEach(function (hd) { hd.style.display = ''; });
      ovTag.textContent = 'Группа: ' + PE.sels.length + ' эл.  ·  ' + Math.round(r.width / scale) + '×' + Math.round(r.height / scale);
      subOvLayer.innerHTML = PE.sels.map(function (el) {
        var rc = el.getBoundingClientRect();
        return '<div class="pe-sub-ov" style="left:' + rc.left + 'px;top:' + rc.top + 'px;width:' + rc.width + 'px;height:' + rc.height + 'px"></div>';
      }).join('');
    }
  }
  function loop() { placeOv(); positionBadges(); PE.raf = requestAnimationFrame(loop); }
  function select(el) { PE.sels = el ? [el] : []; placeOv(); flashOvTag(); renderAll(); }
  function px(v) { return Math.round(v) + 'px'; }




  /* ===================== SMART GUIDES (НАПРАВЛЯЮЩИЕ) ===================== */
  var guidesLayer = ui(h('div')); guidesLayer.id = 'pe-guides'; document.body.appendChild(guidesLayer);
  var snapCache = null;

  function hideGuides() {
    guidesLayer.classList.remove('on');
    guidesLayer.innerHTML = '';
  }

  function buildSnapCache(els) {
    var list = Array.isArray(els) ? els : [els];
    if (!list.length) return;
    var host = list[0].closest(SCREEN_SEL) || PE.root || document.body;
    var elRect = getGroupScreenRect(list);
    if (!elRect) return;
    var vLines = [], hLines = [];

    var isIgnored = function (n) {
      return list.some(function (s) { return n === s || s.contains(n) || n.contains(s); });
    };

    var candidates = [host].concat(Array.from(host.querySelectorAll('*')));
    candidates.forEach(function (n) {
      if (isIgnored(n) || n.closest('[data-pe-ui]') || !visibleEl(n)) return;
      var isTarget = (n === host) || pressable(n) || n.hasAttribute('data-states') ||
        n.hasAttribute('data-join-digital') || n.hasAttribute('data-join-analog') ||
        n.hasAttribute('data-join-string') || /\b(av-|card|box|panel|group|block|item|btn)\b/.test(n.className || '');
      if (!isTarget) return;

      var r = n.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      vLines.push(r.left, r.left + r.width / 2, r.right);
      hLines.push(r.top, r.top + r.height / 2, r.bottom);
    });

    var uniq = function (arr) {
      var s = new Set();
      arr.forEach(function (v) { s.add(Math.round(v * 2) / 2); });
      return Array.from(s);
    };

    snapCache = { v: uniq(vLines), h: uniq(hLines), startRect: elRect };
  }

  function showGuidesForEl(els) {
    var list = Array.isArray(els) ? els : [els];
    if (!snapCache) buildSnapCache(list);
    var r = getGroupScreenRect(list);
    if (!r || !snapCache) return;
    var xPoints = [r.left, r.left + r.width / 2, r.right];
    var yPoints = [r.top, r.top + r.height / 2, r.bottom];
    var activeV = [], activeH = [];

    xPoints.forEach(function (pt) {
      snapCache.v.forEach(function (lineX) {
        if (Math.abs(lineX - pt) < 0.8 && activeV.indexOf(lineX) < 0) activeV.push(lineX);
      });
    });
    yPoints.forEach(function (pt) {
      snapCache.h.forEach(function (lineY) {
        if (Math.abs(lineY - pt) < 0.8 && activeH.indexOf(lineY) < 0) activeH.push(lineY);
      });
    });

    if (activeV.length || activeH.length) {
      guidesLayer.classList.add('on');
      guidesLayer.innerHTML =
        activeV.map(function (x) { return '<div class="pe-guide-v" style="left:' + x + 'px"></div>'; }).join('') +
        activeH.map(function (y) { return '<div class="pe-guide-h" style="top:' + y + 'px"></div>'; }).join('');
    } else {
      hideGuides();
    }

    clearTimeout(keyGuideTimer);
    keyGuideTimer = setTimeout(function () {
      if (!PE.drag) { hideGuides(); snapCache = null; }
    }, 900);
  }

  function calcSnap(dxScreen, dyScreen, altKey) {
    if (!snapCache || altKey) {
      hideGuides();
      return { dx: dxScreen, dy: dyScreen };
    }
    var thr = 5; // порог прилипания в экранных пикселях
    var sr = snapCache.startRect;
    var curL = sr.left + dxScreen, curC = curL + sr.width / 2, curR = curL + sr.width;
    var curT = sr.top + dyScreen, curM = curT + sr.height / 2, curB = curT + sr.height;

    var bestX = null, minDx = thr + 1, activeV = [];
    var xPoints = [curL, curC, curR];
    snapCache.v.forEach(function (lineX) {
      xPoints.forEach(function (pt) {
        var diff = lineX - pt;
        if (Math.abs(diff) < minDx) { minDx = Math.abs(diff); bestX = diff; }
      });
    });
    if (bestX !== null) {
      dxScreen += bestX;
      // Собираем все линии, с которыми совпали после прилипания
      [sr.left + dxScreen, sr.left + dxScreen + sr.width / 2, sr.left + dxScreen + sr.width].forEach(function (pt) {
        snapCache.v.forEach(function (lineX) { if (Math.abs(lineX - pt) < 0.6) activeV.push(lineX); });
      });
    }

    var bestY = null, minDy = thr + 1, activeH = [];
    var yPoints = [curT, curM, curB];
    snapCache.h.forEach(function (lineY) {
      yPoints.forEach(function (pt) {
        var diff = lineY - pt;
        if (Math.abs(diff) < minDy) { minDy = Math.abs(diff); bestY = diff; }
      });
    });
    if (bestY !== null) {
      dyScreen += bestY;
      [sr.top + dyScreen, sr.top + dyScreen + sr.height / 2, sr.top + dyScreen + sr.height].forEach(function (pt) {
        snapCache.h.forEach(function (lineY) { if (Math.abs(lineY - pt) < 0.6) activeH.push(lineY); });
      });
    }

    // Отрисовка совпавших линий
    if (activeV.length || activeH.length) {
      guidesLayer.classList.add('on');
      guidesLayer.innerHTML =
        activeV.map(function (x) { return '<div class="pe-guide-v" style="left:' + x + 'px"></div>'; }).join('') +
        activeH.map(function (y) { return '<div class="pe-guide-h" style="top:' + y + 'px"></div>'; }).join('');
    } else {
      hideGuides();
    }

    return { dx: dxScreen, dy: dyScreen };
  }



  var keyGuideTimer = 0;

  /*
  function showGuidesForEl(el) {
    if (!snapCache) buildSnapCache(el);
    var r = el.getBoundingClientRect();
    var xPoints = [r.left, r.left + r.width / 2, r.right];
    var yPoints = [r.top, r.top + r.height / 2, r.bottom];
    var activeV = [], activeH = [];
  
    xPoints.forEach(function (pt) {
      snapCache.v.forEach(function (lineX) {
        if (Math.abs(lineX - pt) < 0.8 && activeV.indexOf(lineX) < 0) activeV.push(lineX);
      });
    });
    yPoints.forEach(function (pt) {
      snapCache.h.forEach(function (lineY) {
        if (Math.abs(lineY - pt) < 0.8 && activeH.indexOf(lineY) < 0) activeH.push(lineY);
      });
    });
  
    if (activeV.length || activeH.length) {
      guidesLayer.classList.add('on');
      guidesLayer.innerHTML =
        activeV.map(function (x) { return '<div class="pe-guide-v" style="left:' + x + 'px"></div>'; }).join('') +
        activeH.map(function (y) { return '<div class="pe-guide-h" style="top:' + y + 'px"></div>'; }).join('');
    } else {
      hideGuides();
    }
  
    clearTimeout(keyGuideTimer);
    keyGuideTimer = setTimeout(function () {
      if (!PE.drag) { hideGuides(); snapCache = null; }
    }, 900);
  }
  
  */

  function getGroupScreenRect(els) {
    var l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, ok = false;
    els.forEach(function (el) {
      if (!el || !document.contains(el)) return;
      var rc = el.getBoundingClientRect();
      if (rc.width < 1 && rc.height < 1) return;
      l = Math.min(l, rc.left); t = Math.min(t, rc.top);
      r = Math.max(r, rc.right); b = Math.max(b, rc.bottom);
      ok = true;
    });
    return ok ? { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t } : null;
  }


  function lockParentHeight(el) {
    var p = el && el.parentElement;
    if (!p || isScreenEl(p) || p === document.body) return;
    if (!p.style.minHeight) {
      var scale = PE.scale || 1;
      var h = Math.round(p.getBoundingClientRect().height / scale);
      if (h > 0) p.style.minHeight = h + 'px';
    }
  }


  function startDrag(e, dir) {
    if (!PE.sels.length) return;
    e.preventDefault(); e.stopPropagation(); snapshot();
    var k = PE.scale || 1;
    var grpScreen = getGroupScreenRect(PE.sels);

    // Фильтруем вложенных потомков, если выделен их родитель
    var targets = PE.sels.filter(function (el) {
      return !PE.sels.some(function (p) { return p !== el && p.contains(el); });
    });

    var items = targets.map(function (el) {
      var cs = getComputedStyle(el), abs = cs.position === 'absolute' || cs.position === 'fixed';
      var rEl = el.getBoundingClientRect();
      var parent = el.parentElement;
      var rPar = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 };

      // Относительные координаты элемента внутри общей рамки группы (0..1)
      var rx = grpScreen.width > 0 ? (rEl.left - grpScreen.left) / grpScreen.width : 0;
      var ry = grpScreen.height > 0 ? (rEl.top - grpScreen.top) / grpScreen.height : 0;
      var rw = grpScreen.width > 0 ? rEl.width / grpScreen.width : 1;
      var rh = grpScreen.height > 0 ? rEl.height / grpScreen.height : 1;

      var needDetach = !abs && (dir === 'move' || targets.length > 1);
      return {
        el: el,
        detach: needDetach,
        l: needDetach ? Math.round((rEl.left - rPar.left) / k) : (parseFloat(el.style.left) || (abs ? el.offsetLeft : 0)),
        t: needDetach ? Math.round((rEl.top - rPar.top) / k) : (parseFloat(el.style.top) || (abs ? el.offsetTop : 0)),
        w: Math.round(rEl.width / k),
        h: Math.round(rEl.height / k),
        // Смещение начала координат родителя относительно группы (в пикселях панели)
        parOffsetX: (grpScreen.left - rPar.left) / k,
        parOffsetY: (grpScreen.top - rPar.top) / k,
        rx: rx, ry: ry, rw: rw, rh: rh,
        pos: cs.position
      };
    });

    items.forEach(function (it) {
      if (it.detach) {
        lockParentHeight(it.el);
        it.el.style.position = 'absolute';
        it.el.style.left = it.l + 'px';
        it.el.style.top = it.t + 'px';
        it.el.style.width = it.w + 'px';
        it.el.style.height = it.h + 'px';
        it.el.style.margin = '0';
      }
      it.el.style.boxSizing = 'border-box';
    });

    PE.drag = {
      dir: dir, x: e.clientX, y: e.clientY, k: k, items: items,
      grpW: grpScreen.width / k,
      grpH: grpScreen.height / k
    };
    if (dir === 'move') buildSnapCache(targets);
    try { ov.setPointerCapture(e.pointerId); } catch (err) { }
  }


  function onMove(e) {
    var d = PE.drag; if (!d || !d.items.length) return;
    if (d.dir === 'move') {
      var snapped = calcSnap(e.clientX - d.x, e.clientY - d.y, e.altKey);
      var dx = snapped.dx / d.k, dy = snapped.dy / d.k;
      d.items.forEach(function (it) {
        it.el.style.left = px(it.l + dx);
        it.el.style.top = px(it.t + dy);
      });
    } else if (d.items.length === 1) {
      // Одиночный ресайз (без изменений)
      var it = d.items[0], el = it.el;
      var dx2 = (e.clientX - d.x) / d.k, dy2 = (e.clientY - d.y) / d.k;
      if (/e/.test(d.dir)) el.style.width = px(Math.max(16, it.w + dx2));
      if (/s/.test(d.dir)) el.style.height = px(Math.max(16, it.h + dy2));
      if (/w/.test(d.dir)) { el.style.width = px(Math.max(16, it.w - dx2)); el.style.left = px(it.l + dx2); }
      if (/n/.test(d.dir)) { el.style.height = px(Math.max(16, it.h - dy2)); el.style.top = px(it.t + dy2); }
      if (it.pos === 'static') el.style.position = 'relative';
      if (el.classList.contains('vslider-wrap')) el.style.setProperty('--vlen', Math.max(40, el.clientHeight) + 'px');
    } else {
      // Групповой пропорциональный ресайз
      var dxG = (e.clientX - d.x) / d.k, dyG = (e.clientY - d.y) / d.k;
      var newW = d.grpW, newH = d.grpH, shiftX = 0, shiftY = 0;

      if (/e/.test(d.dir)) newW = Math.max(24, d.grpW + dxG);
      if (/s/.test(d.dir)) newH = Math.max(24, d.grpH + dyG);
      if (/w/.test(d.dir)) {
        newW = Math.max(24, d.grpW - dxG);
        shiftX = d.grpW - newW;
      }
      if (/n/.test(d.dir)) {
        newH = Math.max(24, d.grpH - dyG);
        shiftY = d.grpH - newH;
      }

      d.items.forEach(function (it) {
        it.el.style.left = px(it.parOffsetX + shiftX + it.rx * newW);
        it.el.style.top = px(it.parOffsetY + shiftY + it.ry * newH);
        it.el.style.width = px(Math.max(12, it.rw * newW));
        it.el.style.height = px(Math.max(12, it.rh * newH));
      });
    }
    placeOv();
  }

  function endDrag(e) {
    if (!PE.drag) return;
    PE.drag = null;
    snapCache = null;
    hideGuides();
    renderProps();
    toast('ok', 'Геометрия записана в style=""');
  }



  var ovDownPos = null;


  var ovPending = null;

  ovFrame.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    e.stopPropagation();

    var prevDisp = ov.style.display;
    ov.style.display = 'none';
    var under = document.elementFromPoint(e.clientX, e.clientY);
    ov.style.display = prevDisp;

    if (e.shiftKey) {
      if (under && !under.closest('[data-pe-ui]') && !isScreenEl(under) && under !== PE.root) {
        var hit = PE.sels.find(function (s) { return s === under || s.contains(under); });
        toggleSelect(hit || under);
      }
      return;
    }

    // Если выделена группа и клик пришёлся мимо её элементов (например, в соседа внутри рамки)
    if (PE.sels.length > 1 && under && !under.closest('[data-pe-ui]')) {
      var hitMember = PE.sels.find(function (s) { return s === under || s.contains(under); });
      if (!hitMember) {
        if (under !== document.body && under !== document.documentElement) {
          select(e.altKey ? (under.closest(SCREEN_SEL) || under) : under);
        }
        return;
      }
    }

    // Не запускаем startDrag сразу! Ждём реального сдвига > 5px, чтобы не дёргать вёрстку при обычном клике
    ovPending = {
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
      under: under,
      altKey: e.altKey
    };
    try { ovFrame.setPointerCapture(e.pointerId); } catch (err) { }
  });

  ovFrame.addEventListener('pointermove', function (e) {
    if (!ovPending) return;
    if (Math.hypot(e.clientX - ovPending.x, e.clientY - ovPending.y) > 5) {
      var p = ovPending;
      ovPending = null;
      try { ovFrame.releasePointerCapture(p.pointerId); } catch (err) { }
      // Запускаем перетаскивание от исходной точки нажатия
      startDrag({
        clientX: p.x,
        clientY: p.y,
        pointerId: p.pointerId,
        preventDefault: function () { },
        stopPropagation: function () { }
      }, 'move');
    }
  });

  ovFrame.addEventListener('pointerup', function (e) {
    if (!ovPending) return;
    var p = ovPending;
    ovPending = null;
    try { ovFrame.releasePointerCapture(p.pointerId); } catch (err) { }

    // Сдвига не было — это обычный клик: проваливаемся во вложенный элемент (включая элементы внутри выделенного экрана)
    if (PE.sels.length === 1 && p.under && !p.under.closest('[data-pe-ui]')) {
      var cur = PE.sels[0];
      if (cur !== p.under && cur.contains(p.under) && p.under !== document.body && p.under !== document.documentElement) {
        select(p.altKey ? (p.under.closest(SCREEN_SEL) || p.under) : p.under);
      }
    }
  });


  ovFrame.addEventListener('pointercancel', function () {
    ovPending = null;
  });

  ovFrame.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
  });



  ov.querySelectorAll('.hd').forEach(function (hd) { hd.addEventListener('pointerdown', function (e) { startDrag(e, hd.dataset.d); }); });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  document.addEventListener('click', function (e) {
    if (!PE.on || e.target.closest('[data-pe-ui]')) return;
    e.preventDefault(); e.stopPropagation();
    if (e.target === document.body || e.target === document.documentElement) return;
    var target = e.altKey ? (e.target.closest(SCREEN_SEL) || e.target) : e.target;
    if (e.shiftKey) toggleSelect(target);
    else select(target);
  }, true);

  document.addEventListener('pointerdown', function (e) {
    if (!PE.on || e.target.closest('[data-pe-ui]') || e.target.closest('#pe-ov')) return;
    e.preventDefault(); e.stopPropagation();
  }, true);


  /* ===================== БЕЙДЖИ ===================== */
  var badgeLayer = ui(h('div')); badgeLayer.id = 'pe-badges'; document.body.appendChild(badgeLayer);
  var badgeItems = [];
  function visibleEl(el) {
    if (!el || !el.isConnected) return false;
    var pg = el.closest('.av-page'); if (pg && !pg.classList.contains('is-active')) return false;
    var md = el.closest('.av-modal'); if (md && !md.classList.contains('is-active')) return false;
    var jr = el.closest('#journal'); if (jr && !jr.classList.contains('is-open')) return false;
    var sp = el.closest('#splash'); if (sp && sp.classList.contains('is-hidden')) return false;
    var so = el.closest('#shutdown-overlay'); if (so && !so.classList.contains('is-active')) return false;
    if (el.closest('.hidden') && !(PE.on && el.closest('[data-vis-hidden]'))) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    var n = el;
    while (n && n !== document.body) {
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      n = n.parentElement;
    }
    return el.getClientRects().length > 0;
  }
  function positionBadges() {
    if (!PE.badges || !badgeItems.length) return;
    var barTop = (PE.bar ? BAR_H : 0) + 2;
    for (var i = 0; i < badgeItems.length; i++) {
      var it = badgeItems[i];
      if (!it.el.isConnected) { it.b.style.display = 'none'; continue; }
      var r = it.el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) { it.b.style.display = 'none'; continue; }
      it.b.style.display = '';
      var top = r.top - 15 - it.stack * 15;
      if (top < barTop) top = r.bottom + 2 + it.stack * 15;
      it.b.style.left = Math.max(2, Math.min(window.innerWidth - 60, r.left)) + 'px';
      it.b.style.top = top + 'px';
    }
  }
  function paintBadges() {
    badgeLayer.classList.toggle('on', PE.badges);
    badgeLayer.innerHTML = ''; badgeItems = [];
    Array.from(document.querySelectorAll('.jb-outline')).forEach(function (n) { n.classList.remove('jb-outline'); });
    if (!PE.badges) return;
    var dup = {};
    diagnostics().shared.forEach(function (s) { dup[s.value] = true; });
    var frag = document.createDocumentFragment();
    panelNodes().forEach(function (el) {
      if (isScreenEl(el)) return;                 // join экранов — в чипе шапки и в списках, без наложения
      if (el.closest('[data-no-join]') || !visibleEl(el)) return;
      var r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      var stack = 0;
      ROLES.forEach(function (role) {
        var info = readRole(el, role.key);
        if (!info.main) return;
        var b = document.createElement('span');
        b.className = 'pe-badge ' + role.letter + (role.key === 'digital' && dup[info.main.value] ? ' dup' : '');
        b.textContent = role.letter + ' ' + info.main.value + (info.extra.length ? '  ⚠' + info.extra.length : '');
        b.title = role.label + ' · ' + info.main.attr + ' = ' + info.main.value +
          (info.extra.length ? '\nЛИШНИЕ: ' + info.extra.map(function (x) { return x.attr + '=' + x.value; }).join(', ') : '') +
          '\n' + noteOf(el);
        b.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (!PE.on) setEdit(true);
          select(el.closest('.vslider-wrap') || el); setTab('props');
        });
        frag.appendChild(b);
        badgeItems.push({ el: el, b: b, stack: stack });
        stack++;
      });
      if (stack) el.classList.add('jb-outline');
    });
    badgeLayer.appendChild(frag);
    positionBadges();
  }
  function setBadges(v) {
    PE.badges = !!v;
    var pageLayer = document.getElementById('join-badges');
    if (pageLayer) {
      if (PE.badges) { pageLayer.dataset.pePrev = pageLayer.style.display || ''; pageLayer.style.display = 'none'; PE.pageBadgesHidden = true; }
      else if (PE.pageBadgesHidden) { pageLayer.style.display = pageLayer.dataset.pePrev || ''; PE.pageBadgesHidden = false; }
    }
    var b = $('pe-badges-btn'); if (b) b.classList.toggle('on', PE.badges);
    paintBadges();
    toast('info', PE.badges ? 'Join-ы элементов показаны (J) · join экранов — в чипе ▣ и во вкладке Join’ы' : 'Join-ы скрыты');
  }
  function paintStats() {
    var d = diagnostics(), reg = registry(), chip = $('pe-jstat');
    if (chip) {
      var problems = d.multi.length + d.shared.length + d.invalid.length + d.noJoin.length;
      chip.innerHTML = 'join <b>' + reg.size + '</b>' + (problems ? ' · ⚠' + problems : '');
      chip.classList.toggle('hot', problems > 0);
    }
    syncActiveChip();
  }

  /* ===================== КЛОНИРОВАНИЕ ЭКРАНОВ ===================== */
  function nextScreenId(base) {
    var clean = String(base || 'screen').replace(/[-_]\d+$/, '');
    var used = new Set(screens().map(function (s) { return screenId(s); }));
    var k = 2, sep = String(base).indexOf('_') >= 0 ? '_' : '-';
    while (used.has(clean + sep + k)) k++;
    return clean + sep + k;
  }
  function askScreenPlacement(defaultName, canAddNav, onConfirm, kind) {
    var list = screensOfKind(kind), cur = activeScreen();
    var wrap = ui(h('div'));
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483150;background:rgba(4,10,18,.75);display:flex;align-items:center;justify-content:center;';
    var opts = list.map(function (s, i) {
      return '<option value="' + i + '"' + (s === cur ? ' selected' : '') + '>После: ' + esc(screenId(s) || (kindLabel(kind) + ' ' + (i + 1))) + '</option>';
    }).join('');
    var noun = kind === 'dialog' ? 'диалога' : kind === 'saver' ? 'заставки' : 'страницы';
    wrap.innerHTML =
      '<div style="width:344px;background:var(--pe-bg2);border:1px solid var(--pe-line2);border-radius:12px;padding:14px;color:var(--pe-txt);box-shadow:0 20px 50px #000;display:flex;flex-direction:column;gap:10px">' +
      '<div style="font-size:12px;font-weight:800;color:var(--pe-cyn)">Куда вставить копию ' + noun + '?</div>' +
      '<div style="display:flex;flex-direction:column;gap:4px"><label style="font-size:10.5px;color:var(--pe-mut)">ID нового узла</label>' +
      '<input class="pe-inp mono wide" id="pe-m-name" value="' + esc(defaultName) + '"></div>' +
      '<div style="display:flex;flex-direction:column;gap:4px"><label style="font-size:10.5px;color:var(--pe-mut)">Позиция в слое</label>' +
      '<select class="pe-sel" id="pe-m-pos" style="width:100%">' + opts + '<option value="last">После последнего узла слоя</option>' +
      (PE.sel ? '<option value="sel">Внутрь выделенного (' + esc(PE.sel.tagName.toLowerCase()) + ')</option>' : '') + '</select></div>' +
      (canAddNav ? '<label style="display:flex;align-items:center;gap:7px;font-size:11px;color:var(--pe-mut);cursor:pointer"><input type="checkbox" id="pe-m-nav" style="accent-color:var(--pe-grn)"><span>Добавить кнопку в нижнее меню</span></label>' : '') +
      '<p style="margin:0;font-size:10px;line-height:1.5;color:var(--pe-dim)">' +
      (PE.newJoinsOnCopy ? 'Копия получит новые уникальные join’ы.' : 'Включён режим сохранения старых join’ов (изменить можно в Свойствах).') +
      '</p>' +
      '<div style="display:flex;gap:6px;margin-top:2px"><button class="pe-btn pri" id="pe-m-ok" style="flex:1">Вставить</button><button class="pe-btn" id="pe-m-cancel">Отмена</button></div></div>';
    document.body.appendChild(wrap);
    var nameInp = wrap.querySelector('#pe-m-name'); nameInp.focus(); nameInp.select();
    wrap.querySelector('#pe-m-cancel').onclick = function () { wrap.remove(); };
    wrap.querySelector('#pe-m-ok').onclick = function () {
      var name = nameInp.value.trim() || defaultName;
      var pos = wrap.querySelector('#pe-m-pos').value;
      var addNav = !!(wrap.querySelector('#pe-m-nav') && wrap.querySelector('#pe-m-nav').checked);
      wrap.remove(); onConfirm(name, pos, addNav);
    };
  }
  function layerContainer(kind) {
    var same = screensOfKind(kind);
    if (same.length && same[0].parentElement) return same[0].parentElement;
    if (kind === 'dialog') return document.getElementById('panel-stage') || document.querySelector('[data-panel-root]') || PE.root || findRoot();
    return document.getElementById('pages') || PE.root || findRoot();
  }
  function insertScreenNode(node, newId, pos, srcIdForNav, addNav, kind) {
    kind = kind || kindOf(node);
    if (node.id || !node.hasAttribute('data-screen')) node.id = newId;
    if (node.hasAttribute('data-screen')) node.setAttribute('data-screen', newId);
    if (kind === 'dialog') node.setAttribute('data-dialog', newId);
    else if (kind === 'saver') node.setAttribute('data-screensaver', '');
    else if (!node.matches(SCREEN_SEL)) node.setAttribute('data-screen', newId);
    node.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    var moved = PE.newJoinsOnCopy ? applyMap(node, allocMap(valuesIn(node))) : 0;
    var canon = canonizeEl(node) ? 1 : 0;
    node.querySelectorAll('*').forEach(function (n) { if (canonizeEl(n)) canon++; });
    ACTIVE_TOKENS.forEach(function (t) { node.classList.remove(t); });
    TRANSIENT_CLASSES.forEach(function (t) { node.classList.remove(t); });
    if (kind === 'saver') node.classList.add('is-hidden');
    else if (node.hasAttribute('data-screen') && !node.classList.contains('av-page')) node.classList.add('hidden');
    var list = screensOfKind(kind);
    if (pos === 'sel' && PE.sel) PE.sel.appendChild(node);
    else if (list.length) {
      var target = (pos === 'last') ? list[list.length - 1] : (list[+pos] || list[list.length - 1]);
      target.after(node);
    } else layerContainer(kind).appendChild(node);
    if (addNav && srcIdForNav && kind === 'page') {
      Array.from(document.querySelectorAll('[data-nav="' + srcIdForNav + '"]')).filter(function (n) {
        return !n.closest('[data-pe-ui]') && !node.contains(n);
      }).forEach(function (btn) {
        var nb = btn.cloneNode(true);
        nb.removeAttribute('id');
        nb.classList.remove('is-active', 'active', 'is-current');
        nb.setAttribute('data-nav', newId);
        var dj = readRole(nb, 'digital');
        if (dj.main) writeRole(nb, 'digital', nextFree(dj.main.value, usedSet(), new Set()));
        canonizeEl(nb);
        btn.after(nb);
        var p = btn.parentElement;
        if (p && getComputedStyle(p).display === 'grid') {
          var items = Array.from(p.children).filter(function (c) { return getComputedStyle(c).display !== 'none'; }).length;
          p.style.gridTemplateColumns = 'repeat(' + items + ', minmax(0, 1fr))';
        }
      });
    }
    captureBoot(); softRebind();
    showScreen(node); select(node); renderJoins();
    toast('ok', kindLabel(kind) + ' «' + newId + '» · D ' + (screenJoin(node) || '—') + (PE.newJoinsOnCopy ? ' · новых join’ов: ' + moved : ' · старые join сохранены'));

  }
  function duplicateScreen() {
    var src = activeScreen();
    if (!src) { toast('warn', 'Не найдена активная страница или диалог'); return; }
    var kind = kindOf(src), oldId = screenId(src) || (kind === 'dialog' ? 'modal' : kind === 'saver' ? 'splash' : 'screen');
    var hasNav = kind === 'page' && document.querySelectorAll('[data-nav="' + oldId + '"]').length > 0;
    askScreenPlacement(nextScreenId(oldId), hasNav, function (newId, pos, addNav) {
      snapshot(); insertScreenNode(src.cloneNode(true), newId, pos, oldId, addNav, kind);
    }, kind);
  }
  function copyScreenHTML() {
    var src = activeScreen();
    if (!src) { toast('warn', 'Нет активной страницы или диалога'); return; }
    copyText(cleanElementHTML(src), 'HTML скопирован: ' + kindLabel(kindOf(src)) + ' ' + screenId(src));
  }
  function pasteScreenHTML() {
    var processRaw = function (raw) {
      var w = document.createElement('div'); w.innerHTML = String(raw || '').trim();
      var node = w.firstElementChild;
      if (!node) { toast('err', 'В буфере нет HTML-элемента'); return; }
      var kind = kindOf(node);
      if (!node.matches(SCREEN_SEL)) {
        kind = /modal|dialog|overlay/i.test((node.id || '') + ' ' + (node.className || '')) ? 'dialog'
          : /splash|saver/i.test((node.id || '') + ' ' + (node.className || '')) ? 'saver' : 'page';
        if (kind === 'dialog') node.classList.add('av-modal');
      }
      var oldId = node.id || (kind === 'dialog' ? 'modal_pasted' : kind === 'saver' ? 'splash_pasted' : 'screen_pasted');
      askScreenPlacement(nextScreenId(oldId), false, function (newId, pos) {
        snapshot(); insertScreenNode(node, newId, pos, null, false, kind);
      }, kind);
    };
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(processRaw, function () {
        var m = prompt('Вставьте HTML страницы, диалога или заставки:'); if (m) processRaw(m);
      });
    } else { var m = prompt('Вставьте HTML страницы, диалога или заставки:'); if (m) processRaw(m); }
  }

  /* ===================== ГРУППЫ ===================== */
  function diagGroup(compact) {
    var d = diagnostics();
    var total = d.multi.length + d.shared.length + d.invalid.length + d.noJoin.length;
    var body = '';
    if (!total) {
      body = '<div class="pe-stat ok">✓ Конфликтов нет: один join на роль, у всех экранов есть join, общих digital у нажимаемых нет.</div>';
    } else {
      if (d.noJoin.length) {
        body += '<div class="pe-stat warn">⚠ Экраны без digital join: ' + d.noJoin.length + ' — ' + esc(d.noJoin.map(screenId).join(', ')) + '</div>' +
          '<button class="pe-btn amb" data-fix="screenjoins">Выдать join из ID (' + d.noJoin.length + ')</button>';
      }
      if (d.multi.length) {
        body += '<div class="pe-stat err">✕ Несколько join одной роли на узле: ' + d.multi.length + '</div>';
        if (!compact) body += d.multi.slice(0, 6).map(function (m, i) {
          return '<div class="pe-jrow bad" data-multi="' + i + '"><div class="pe-jhead"><span class="pe-tag num">' + esc(m.role) + '</span>' +
            '<span class="pe-jname">' + esc(m.keep.value) + '</span></div>' +
            '<div class="pe-alias">лишние: ' + esc(m.extra.map(function (x) { return x.attr + '=' + x.value; }).join(', ')) + '</div>' +
            '<div class="pe-kind">' + esc(noteOf(m.el)) + '</div>' +
            '<div class="pe-row"><button class="pe-btn sm" data-a="sel">◎</button><button class="pe-btn sm pri" data-a="fix">Оставить ' + esc(m.keep.value) + '</button></div></div>';
        }).join('');
        body += '<button class="pe-btn pri" data-fix="multi">Исправить все (' + d.multi.length + ')</button>';
      }
      if (d.shared.length) {
        body += '<div class="pe-stat warn">⚠ Один digital join на нескольких нажимаемых: ' + d.shared.length + '</div>';
        if (!compact) body += d.shared.slice(0, 6).map(function (s, i) {
          return '<div class="pe-jrow dup" data-shared="' + i + '"><div class="pe-jhead"><span class="pe-tag num">D</span>' +
            '<span class="pe-jname">' + esc(s.value) + '</span><span class="pe-kind">' + s.els.length + ' шт</span></div>' +
            '<div class="pe-kind">' + esc(s.els.map(noteOf).join(' · ')) + '</div>' +
            '<div class="pe-row"><button class="pe-btn sm" data-a="sel">◎</button><button class="pe-btn sm pri" data-a="fix">Выдать уникальные</button></div></div>';
        }).join('');
        body += '<button class="pe-btn pri" data-fix="shared">Развести все (' + d.shared.length + ')</button>';
      }
      if (d.invalid.length) body += '<div class="pe-stat err">✕ Недопустимых имён: ' + d.invalid.length + '</div>';
    }
    body += '<div class="pe-row"><button class="pe-btn amb" data-fix="canon" style="flex:1">Канонизировать атрибуты</button>' +
      '<button class="pe-btn" data-fix="rebind" title="Перепривязать выделенный элемент">Перепривязать</button></div>';
    return '<div class="pe-grp"><h4>Диагностика join’ов <em>' + (total ? '⚠ ' + total : 'чисто') + '</em></h4><div>' + body + '</div></div>';
  }

  function createSkeleton(type) {
    snapshot();
    if (type === 'page' || type === 'tabs-page') {
      var newId = nextScreenId('page');
      var page = document.createElement('section');
      page.className = 'av-page';
      page.id = newId;
      page.setAttribute('data-screen', newId);
      writeRole(page, 'digital', joinFromId(page));

      if (type === 'tabs-page') {
        var slug = newId.replace(/^page-/, '');
        var j1 = nextFree(slug + '.tab.1', usedSet(), new Set());
        var j2 = nextFree(slug + '.tab.2', usedSet(), new Set([j1]));

        // Проверяем, какие базовые классы уже используются в проекте
        var hasCard = !!document.querySelector('.av-card');
        var hasBtn = !!document.querySelector('.av-btn');
        var existingTab = document.querySelector('[data-tab-target]');
        var existingTitle = document.querySelector('.ws-title, .av-page h1, .av-page h2');

        var asideCls = hasCard ? 'av-card' : '';
        var tabCls = existingTab
          ? existingTab.className.replace(/\b(is-current|is-active|active)\b/g, '').trim()
          : (hasBtn ? 'av-btn' : '');
        var titleCls = existingTitle ? existingTitle.className : '';

        page.style.cssText = 'display:flex;flex-direction:row;gap:14px;padding:14px;';

        page.innerHTML =
          '<style>' +
          '[data-tab-panel].hidden{display:none!important;}' +
          '[data-tabs] [data-tab-target].is-current,' +
          '[data-tabs] [data-tab-target].is-active{' +
          'border-color:var(--acc,var(--teal,var(--accent,#22D3EE)))!important;' +
          'background:var(--acc-soft,color-mix(in srgb,var(--acc,var(--teal,#22D3EE)) 18%,transparent))!important;' +
          'color:var(--text,var(--ink,inherit))!important;' +
          '}' +
          '</style>' +
          '<aside class="' + asideCls + '" style="width:250px;flex:none;display:flex;flex-direction:column;padding:12px;gap:8px;' +
          (hasCard ? '' : 'background:var(--card0,var(--bg1,#1E293B));border:1px solid var(--line,var(--line-soft,#334155));border-radius:18px;') + '" data-tabs>' +
          '<button type="button" class="' + tabCls + ' is-current" data-tab-target="tab-1" data-join-digital="' + j1 + '" data-initial="1" ' +
          'style="width:100%;min-height:52px;padding:10px 14px;justify-content:flex-start;text-align:left;cursor:pointer' +
          (tabCls ? '' : ';border-radius:14px;border:1px solid var(--line,#334155);background:transparent;color:inherit;font-size:13px;font-weight:600') + '"><span>Вкладка 1</span></button>' +
          '<button type="button" class="' + tabCls + '" data-tab-target="tab-2" data-join-digital="' + j2 + '" ' +
          'style="width:100%;min-height:52px;padding:10px 14px;justify-content:flex-start;text-align:left;cursor:pointer' +
          (tabCls ? '' : ';border-radius:14px;border:1px solid var(--line,#334155);background:transparent;color:inherit;font-size:13px;font-weight:600') + '"><span>Вкладка 2</span></button>' +
          '</aside>' +
          '<main style="flex:1;min-width:0;position:relative">' +
          '<div data-tab-panel="tab-1" style="position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;gap:14px">' +
          '<h2 class="' + titleCls + '" style="' + (titleCls ? '' : 'margin:0;font-size:18px;font-weight:700;color:var(--sky-text,var(--teal,inherit))') + '">Заголовок вкладки 1</h2>' +
          '</div>' +
          '<div class="hidden" data-tab-panel="tab-2" style="position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;gap:14px">' +
          '<h2 class="' + titleCls + '" style="' + (titleCls ? '' : 'margin:0;font-size:18px;font-weight:700;color:var(--sky-text,var(--teal,inherit))') + '">Заголовок вкладки 2</h2>' +
          '</div>' +
          '</main>';
      } else {
        page.style.cssText = 'position:relative;padding:24px;';
      }

      var pages = screensOfKind('page');
      if (pages.length) pages[pages.length - 1].after(page);
      else layerContainer('page').appendChild(page);

      captureBoot(); softRebind(); showScreen(page, true);
      toast('ok', (type === 'tabs-page' ? 'Страница с вкладками' : 'Пустая страница') + ' «' + newId + '» создана');
      return;
    }

    if (type === 'dialog') {
      var dlgId = nextScreenId('modal');
      var jClose = nextFree(dlgId.replace(/^modal-/, 'btn.close.'), usedSet(), new Set());
      var dlg = document.createElement('div');
      dlg.className = 'av-modal';
      dlg.id = dlgId;
      dlg.setAttribute('data-dialog', dlgId);
      dlg.setAttribute('role', 'dialog');
      writeRole(dlg, 'digital', joinFromId(dlg));
      dlg.innerHTML =
        '<div style="width:520px;max-width:92%;min-height:240px;background:var(--surface,#1E293B);border:1px solid #475569;border-radius:14px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:16px;position:relative">' +
        '<h3 style="margin:0;color:var(--heading,#38BDF8);font-size:20px;font-weight:500;text-align:center">Заголовок диалога</h3>' +
        '<div style="flex:1;position:relative;min-height:80px"></div>' +
        '<div style="display:flex;justify-content:center;gap:12px">' +
        '<button type="button" data-dialog-close data-join-digital="' + jClose + '" style="min-width:150px;height:48px;padding:0 18px;border-radius:8px;border:2px solid var(--accent,#0088CC);background:var(--raise,#162032);color:var(--heading,#38BDF8);font-size:15px;cursor:pointer"><span>Закрыть</span></button>' +
        '</div>' +
        '</div>';

      var dlgs = screensOfKind('dialog');
      if (dlgs.length) dlgs[dlgs.length - 1].after(dlg);
      else layerContainer('dialog').appendChild(dlg);

      captureBoot(); softRebind(); showScreen(dlg, true);
      toast('ok', 'Диалог «' + dlgId + '» создан');
    }


    if (type === 'tabs-widget') {
      var hostScreen = activeScreen() || PE.root;
      if (!hostScreen) { toast('warn', 'Не найден активный экран'); return; }

      var slug = (screenId(hostScreen) || 'panel').replace(/^page-/, '');
      var boxKey = 'tb-' + Date.now().toString(36).slice(-4);
      var scopeSel = "[data-tab-box='" + boxKey + "']";

      var j1 = nextFree(slug + '.subtab.1', usedSet(), new Set());
      var j2 = nextFree(slug + '.subtab.2', usedSet(), new Set([j1]));

      var hasCard = !!document.querySelector('.av-card');
      var hasSeg = !!document.querySelector('.av-seg');
      var hasSegBtn = !!document.querySelector('.av-seg-btn');
      var hasBtn = !!document.querySelector('.av-btn');

      var boxCls = hasCard ? 'av-card' : '';
      var barCls = hasSeg ? 'av-seg' : '';
      var btnCls = hasSegBtn ? 'av-seg-btn' : (hasBtn ? 'av-btn' : '');

      var box = document.createElement('div');
      if (boxCls) box.className = boxCls;
      box.setAttribute('data-tab-box', boxKey);
      box.style.cssText = (hasCard ? 'padding:14px;' : 'padding:14px;background:var(--card0,var(--bg1,#1E293B));border:1px solid var(--line,var(--line-soft,#334155));border-radius:16px;') +
        'display:flex;flex-direction:column;gap:12px;min-width:360px;min-height:180px;';

      box.innerHTML =
        '<style>' +
        scopeSel + ' [data-tab-panel].hidden{display:none!important;}' +
        scopeSel + ' [data-tabs] [data-tab-target].is-current,' +
        scopeSel + ' [data-tabs] [data-tab-target].is-active{' +
        'border-color:var(--acc,var(--teal,var(--accent,#22D3EE)))!important;' +
        'background:var(--acc-soft,color-mix(in srgb,var(--acc,var(--teal,#22D3EE)) 22%,transparent))!important;' +
        'color:var(--text,var(--ink,inherit))!important;' +
        '}' +
        '</style>' +
        '<div class="' + barCls + '" data-tabs style="display:flex;flex-wrap:wrap;gap:6px;' + (barCls ? '' : 'padding:4px;border-radius:12px;background:var(--track,rgba(0,0,0,.25));border:1px solid var(--line-soft,#334155);') + '">' +
        '<button type="button" class="' + btnCls + ' is-current" data-tab-target="sub-1" data-tab-scope="' + scopeSel + '" data-join-digital="' + j1 + '" data-initial="1" ' +
        'style="min-height:38px;padding:0 16px;cursor:pointer' + (btnCls ? '' : ';border-radius:9px;border:1px solid transparent;background:transparent;color:inherit;font-size:13px;font-weight:700') + '"><span>Подвкладка 1</span></button>' +
        '<button type="button" class="' + btnCls + '" data-tab-target="sub-2" data-tab-scope="' + scopeSel + '" data-join-digital="' + j2 + '" ' +
        'style="min-height:38px;padding:0 16px;cursor:pointer' + (btnCls ? '' : ';border-radius:9px;border:1px solid transparent;background:transparent;color:inherit;font-size:13px;font-weight:700') + '"><span>Подвкладка 2</span></button>' +
        '</div>' +
        '<div style="flex:1;position:relative;min-height:100px">' +
        '<div data-tab-panel="sub-1" style="display:flex;flex-direction:column;gap:10px">' +
        '<div style="font-size:13px;opacity:.75">Содержимое подвкладки 1</div>' +
        '</div>' +
        '<div class="hidden" data-tab-panel="sub-2" style="display:flex;flex-direction:column;gap:10px">' +
        '<div style="font-size:13px;opacity:.75">Содержимое подвкладки 2</div>' +
        '</div>' +
        '</div>';

      // Если выделен контейнер внутри текущего экрана — вставляем внутрь него, иначе — в корень активного экрана
      var targetContainer = (PE.sel && !isScreenEl(PE.sel) && hostScreen.contains(PE.sel) && !/^(BUTTON|INPUT|IMG|SVG|HR|BR)$/.test(PE.sel.tagName))
        ? PE.sel
        : hostScreen;

      targetContainer.appendChild(box);
      select(box);
      softRebind();
      renderAll();
      toast('ok', 'Блок табов добавлен (поддерживает дублирование вкладок)');
      return;
    }


  }



  /* Компактный список экранов для вкладки «Свойства»: id + join + быстрый переход */
  function screensGroup() {
    var list = screens();
    var rows = function (k, title) {
      var g = list.filter(function (n) { return kindOf(n) === k; });
      if (!g.length) return '';
      return '<div class="pe-kind" style="margin-top:2px">' + esc(title) + ' · ' + g.length + '</div>' +
        g.map(function (n) {
          var i = list.indexOf(n), j = screenJoin(n);
          return '<div class="pe-scrrow' + (isOn(n) ? ' on' : '') + (PE.sel === n ? ' sel' : '') + '" data-scr="' + i + '">' +
            '<div class="pe-scrhead"><span class="pe-tag ' + (k === 'dialog' ? 'dlg' : k === 'saver' ? 'sv' : 'pg') + '">' + kindTag(k) + '</span>' +
            '<b>' + esc(screenId(n) || ('узел ' + i)) + '</b>' +
            '<button class="pe-btn xs" data-a="show" title="Показать и выделить">◎</button>' +
            '<button class="pe-btn xs vio" data-a="dup" title="Дублировать">⧉</button></div>' +
            '<div class="pe-scrjoin"><span class="pe-kind">D</span><code>' + esc(j || '— нет join —') + '</code>' +
            '<button class="pe-btn xs" data-a="copyjoin" title="Скопировать join">⎘</button>' +
            '<button class="pe-btn xs amb" data-a="copyrx" title="Скопировать RX-команду для контроллера">RX</button></div>' +
            '</div>';
        }).join('');
    };
    return '<div class="pe-grp"><h4>Экраны и диалоги <em>' + list.length + '</em></h4><div>' +
      '<div class="pe-row">' +
      '<button class="pe-btn sm pri" data-new-skel="page" style="flex:1" title="Создать пустую страницу">＋ Страница</button>' +
      '<button class="pe-btn sm vio" data-new-skel="tabs-page" style="flex:1" title="Создать страницу с боковым меню вкладок">＋ С табами</button>' +
      '<button class="pe-btn sm amb" data-new-skel="dialog" style="flex:1" title="Создать модальное окно">＋ Диалог</button>' +
      '</div>' +
      '<div class="pe-row">' +
      '<button class="pe-btn sm" data-new-skel="tabs-widget" style="flex:1" title="Вставить блок вкладок на текущую страницу (или внутрь выделенного контейнера)">＋ Блок табов на экран</button>' +
      '</div>' +
      '<div class="pe-scrlist">' +
      rows('page', 'Страницы') + rows('dialog', 'Диалоги') + rows('saver', 'Заставка') + '</div>' +
      '<p class="pe-note">◎ показать и выделить · ⧉ копия · ⎘ join · RX готовая команда. Полное редактирование join экранов — вкладка <b>Join’ы</b>.</p>' +
      '</div></div>';
  }


  /* Полный редактор join экранов для вкладки «Join’ы» */
  function screensJoinGroup() {
    var list = screens();
    var rows = function (k, title) {
      var g = list.filter(function (n) { return kindOf(n) === k; });
      if (!g.length) return '';
      return '<div class="pe-kind" style="margin-top:4px">' + esc(title) + ' · ' + g.length + '</div>' +
        g.map(function (n) {
          var i = list.indexOf(n), j = screenJoin(n), info = readRole(n, 'digital');
          var suggested = joinFromId(n);
          return '<div class="pe-scrrow' + (isOn(n) ? ' on' : '') + (PE.sel === n ? ' sel' : '') + '" data-scr="' + i + '">' +
            '<div class="pe-scrhead"><span class="pe-tag ' + (k === 'dialog' ? 'dlg' : k === 'saver' ? 'sv' : 'pg') + '">' + kindTag(k) + '</span>' +
            '<b>' + esc(screenId(n) || ('узел ' + i)) + '</b>' +
            '<span class="pe-kind">' + (isOn(n) ? 'открыт' : 'закрыт') + '</span>' +
            '<button class="pe-btn xs" data-a="show" title="Показать и выделить">◎</button></div>' +
            '<div class="pe-row"><input class="pe-inp mono wide' + (j && !validJoin(j) ? ' bad' : '') + '" data-scrjoin value="' + esc(j) + '" placeholder="' + esc(suggested) + '">' +
            '<button class="pe-btn sm pri" data-a="setjoin" title="Записать join">✎</button>' +
            '<button class="pe-btn sm vio" data-a="allocjoin" title="Свободный join">＋</button></div>' +
            '<div class="pe-row">' +
            '<button class="pe-btn xs" data-a="copyjoin">⎘ join</button>' +
            '<button class="pe-btn xs amb" data-a="copyrx">⎘ RX</button>' +
            '<button class="pe-btn xs" data-a="fromid" title="' + esc(suggested) + '">join из ID</button>' +
            '<button class="pe-btn xs dgr" data-a="clearjoin">✕</button></div>' +
            (info.extra.length ? '<div class="pe-alias">⚠ лишние: ' + esc(info.extra.map(function (x) { return x.attr + '=' + x.value; }).join(', ')) + '</div>' : '') +
            (info.main && info.main.attr !== 'data-join-digital' ? '<div class="pe-alias">значение в legacy ' + esc(info.main.attr) + '</div>' : '') +
            '</div>';
        }).join('');
    };
    return '<div class="pe-grp"><h4>Экраны и диалоги · join <em>' + list.length + '</em></h4><div>' +
      '<p class="pe-note">Здесь виден и правится <code>data-join-digital</code> каждой страницы, диалога и заставки — включая закрытые. <b>RX</b> копирует готовую команду для Node-RED.</p>' +
      '<div class="pe-scrlist">' + rows('page', 'Страницы') + rows('dialog', 'Диалоги и оверлеи') + rows('saver', 'Заставка') + '</div>' +
      '<div class="pe-row"><button class="pe-btn" data-a="copyall" style="flex:1">⎘ Карта экранов JSON</button>' +
      '<button class="pe-btn amb" data-a="allfromid">Все join из ID</button></div>' +
      '</div></div>';
  }

  function bootGroup() {
    var opts = bootOptions(), rep = PE.bootReport;
    var pgOpts = opts.filter(function (r) { return !r.saver; }), svOpts = opts.filter(function (r) { return r.saver; });
    var stat = 'Снимок: ' + (PE.boot ? PE.boot.length : 0) + ' узлов', cls = 'pe-stat';
    if (rep) {
      cls = 'pe-stat ' + ((rep.saver === true || rep.active.length === 1) ? 'ok' : 'warn');
      stat = 'Первый кадр → ' + (rep.saver ? 'заставка (splash)' : (rep.active.join(', ') || 'ничего')) + ' · диалогов ' + rep.dialogs;
    }
    var opt = function (r) {
      var v = r.id || r.ds;
      return '<option value="' + esc(v) + '"' + (PE.bootScreen === v ? ' selected' : '') + '>' + esc(v) + (r.saver ? ' (заставка)' : '') + '</option>';
    };
    return '<div class="pe-grp"><h4>Первый кадр <em>' + (PE.resetOnExport ? 'сброс' : 'как есть') + '</em></h4><div>' +
      '<div class="pe-row"><label>Сбрасывать при экспорте</label><div class="pe-sw' + (PE.resetOnExport ? ' on' : '') + '" data-ui="resetOnExport"><i></i></div></div>' +
      '<div class="pe-row"><label>Стартовый экран</label><select class="pe-sel" data-ui="bootScreen">' +
      '<option value=""' + (PE.bootScreen ? '' : ' selected') + '>как в исходнике</option>' +
      (pgOpts.length ? '<optgroup label="Страницы · ' + pgOpts.length + '">' + pgOpts.map(opt).join('') + '</optgroup>' : '') +
      (svOpts.length ? '<optgroup label="Заставка · ' + svOpts.length + '">' + svOpts.map(opt).join('') + '</optgroup>' : '') +
      '</select></div><div class="' + cls + '">' + esc(stat) + '</div>' +
      '<div class="pe-row"><button class="pe-btn" data-ui="bootProbe" style="flex:1">Первый кадр</button>' +
      '<button class="pe-btn amb" data-ui="bootRecapture">Переснять</button></div></div></div>';
  }


  function controllerGroup() {
    var root = PE.root || findRoot();
    var wsUrl = (root.getAttribute('data-ws-url') || '').trim();
    var panelKey = (root.getAttribute('data-panel-key') || '').trim();
    var ipId = (root.getAttribute('data-ipid') || root.getAttribute('data-ip-id') || '').trim();
    var token = (root.getAttribute('data-auth-token') || root.getAttribute('data-authtoken') || '').trim();
    var badge = panelKey || ipId || (wsUrl ? 'ws' : (token ? 'token' : 'по умолч.'));

    return '<div class="pe-grp"><h4>Контроллер / Crestron <em>' + esc(badge) + '</em></h4><div>' +
      '<div class="pe-row"><label>WS URL</label>' +
      '<input class="pe-inp mono" data-ctrl-attr="data-ws-url" value="' + esc(wsUrl) + '" placeholder="ws://192.168.1.49:1880/socket"></div>' +
      '<div class="pe-row"><label>Panel Key</label>' +
      '<input class="pe-inp mono" data-ctrl-attr="data-panel-key" value="' + esc(panelKey) + '" placeholder="demo_panel"></div>' +
      '<div class="pe-row"><label>IP-ID</label>' +
      '<input class="pe-inp mono" data-ctrl-attr="data-ipid" value="' + esc(ipId) + '" placeholder="0x03"></div>' +
      '<div class="pe-row"><label>Auth Token</label>' +
      '<input class="pe-inp mono" data-ctrl-attr="data-auth-token" value="' + esc(token) + '" placeholder="токен Crestron"></div>' +
      '</div></div>';
  }




  function interfaceGroup() {
    return '<div class="pe-grp"><h4>Интерфейс редактора</h4><div>' +
      '<div class="pe-row"><label>Join-ы элементов (J)</label><div class="pe-sw' + (PE.badges ? ' on' : '') + '" data-ui="badges"><i></i></div></div>' +
      '<div class="pe-row"><label>Новые join при копировании</label><div class="pe-sw' + (PE.newJoinsOnCopy ? ' on' : '') + '" data-ui="newJoinsOnCopy"><i></i></div></div>' +
      '<div class="pe-row"><label>Отступ холста</label><div class="pe-sw' + (PE.offset ? ' on' : '') + '" data-ui="offset"><i></i></div></div>' +
      '<div class="pe-row"><label>Поля вокруг</label><input type="range" class="pe-range" data-ui="margin" min="0" max="48" step="2" value="' + PE.margin + '"><span class="pe-chip" id="pe-margin-v"><b>' + PE.margin + 'px</b></span></div>' +
      '<div class="pe-row"><label>Шапка сверху</label><div class="pe-sw' + (PE.bar ? ' on' : '') + '" data-ui="bar"><i></i></div></div>' +
      '<div class="pe-row"><label>Скрывать в просмотре</label><div class="pe-sw' + (PE.autoHide ? ' on' : '') + '" data-ui="autoHide"><i></i></div></div>' +
      '<div class="pe-row"><label>Ярлык возврата</label><select class="pe-sel" data-ui="handlePos">' +
      ['left', 'center', 'right'].map(function (p) { return '<option value="' + p + '"' + (PE.handlePos === p ? ' selected' : '') + '>' + (p === 'left' ? 'слева' : p === 'center' ? 'по центру' : 'справа') + '</option>'; }).join('') +
      '</select></div><div class="pe-row"><button class="pe-btn" data-ui="reset" style="flex:1">Сбросить вид</button></div>' +
      '<p class="pe-note">Alt+клик — выделить экран вместо вложенного элемента. <b>S</b> — выделить активный экран.</p>' +
      '</div></div>';
  }


  /* единый обработчик строк экранов (используется в обеих вкладках) */
  function bindScreenRows(box) {
    var all = screens();
    box.querySelectorAll('[data-scr]').forEach(function (row) {
      var n = all[+row.dataset.scr]; if (!n) return;
      var on = function (sel, fn) { var b = row.querySelector(sel); if (b) b.onclick = fn; };
      on('[data-a="show"]', function () { if (!PE.on) setEdit(true); showScreen(n, true); setTab('props'); });
      on('[data-a="dup"]', function () {
        var k = kindOf(n), oldId = screenId(n) || (k === 'dialog' ? 'modal' : k === 'saver' ? 'splash' : 'screen');
        var hasNav = k === 'page' && document.querySelectorAll('[data-nav="' + oldId + '"]').length > 0;
        askScreenPlacement(nextScreenId(oldId), hasNav, function (newId, pos, addNav) {
          snapshot(); insertScreenNode(n.cloneNode(true), newId, pos, oldId, addNav, k);
        }, k);
      });
      on('[data-a="copyjoin"]', function () { copyText(screenJoin(n), 'join скопирован: ' + screenJoin(n)); });
      on('[data-a="copyrx"]', function () { copyText(rxCommandFor(n), 'RX-команда скопирована'); });
      on('[data-a="setjoin"]', function () {
        var inp = row.querySelector('[data-scrjoin]'); if (!inp) return;
        var v = inp.value.trim();
        if (v && !validJoin(v)) { inp.classList.add('bad'); toast('err', 'Недопустимый join: ' + v); return; }
        inp.classList.remove('bad');
        snapshot(); writeRole(n, 'digital', v); softRebind(); renderAll(); placeOv();
        toast('ok', screenId(n) + ' · D ' + (v || '—'));
      });
      on('[data-a="allocjoin"]', function () {
        var cur = screenJoin(n) || joinFromId(n);
        var v = nextFree(cur, usedSet(), new Set());
        snapshot(); writeRole(n, 'digital', v); softRebind(); renderAll();
        toast('ok', screenId(n) + ' · D ' + v);
      });
      on('[data-a="fromid"]', function () {
        var v = joinFromId(n);
        if (!v || !validJoin(v)) { toast('err', 'Не удалось вывести join из ID'); return; }
        snapshot(); writeRole(n, 'digital', v); softRebind(); renderAll();
        toast('ok', screenId(n) + ' · D ' + v);
      });
      on('[data-a="clearjoin"]', function () {
        snapshot(); writeRole(n, 'digital', ''); softRebind(); renderAll();
        toast('info', 'Join убран у ' + screenId(n));
      });
      on('[data-a="copyall"]', function () {
        var obj = {};
        screens().forEach(function (s) { obj[screenId(s)] = { kind: kindOf(s), join: screenJoin(s) || null, open: isOn(s) }; });
        copyText(JSON.stringify(obj, null, 2), 'Карта экранов скопирована');
      });
      on('[data-a="allfromid"]', function () {
        snapshot();
        var touched = [];
        screens().forEach(function (s) { var v = joinFromId(s); if (v && validJoin(v)) { writeRole(s, 'digital', v); touched.push(s); } });
        softRebind(); renderAll();
        toast('ok', 'Join из ID выставлен: ' + touched.length);
      });
      var inp = row.querySelector('[data-scrjoin]');
      if (inp) inp.onkeydown = function (e) {
        if (e.key === 'Enter') { e.preventDefault(); var b = row.querySelector('[data-a="setjoin"]'); if (b) b.click(); }
      };
    });

    box.querySelectorAll('[data-new-skel]').forEach(function (btn) {
      btn.onclick = function () { createSkeleton(btn.dataset.newSkel); };
    });

  }
  function bindGroups(box) {
    box.querySelectorAll('[data-ui]').forEach(function (n) {
      var k = n.dataset.ui;
      if (k === 'reset') { n.onclick = resetUI; return; }
      if (k === 'badges') { n.onclick = function () { setBadges(!PE.badges); renderProps(); }; return; }
      if (k === 'bootProbe') { n.onclick = function () { var r = inspectFirstFrame(); renderProps(); toast(r.saver || r.active.length === 1 ? 'ok' : 'warn', 'Первый кадр: ' + (r.saver ? 'splash' : (r.active.join(', ') || 'нет'))); }; return; }
      if (k === 'bootRecapture') { n.onclick = function () { var c = captureBoot(true); PE.bootReport = null; renderProps(); toast('ok', 'Снимок переснят: ' + c); }; return; }
      if (k === 'bootScreen') { n.onchange = function () { PE.bootScreen = n.value; PE.bootReport = null; renderProps(); }; return; }
      if (k === 'resetOnExport') { n.onclick = function () { PE.resetOnExport = !PE.resetOnExport; saveUI(); PE.bootReport = null; renderProps(); }; return; }
      if (k === 'newJoinsOnCopy') { n.onclick = function () { PE.newJoinsOnCopy = !PE.newJoinsOnCopy; saveUI(); renderProps(); toast('info', PE.newJoinsOnCopy ? 'При копировании: новые join' : 'При копировании: старые join сохраняются'); }; return; }
      if (k === 'margin') {
        var paint = function () { n.style.setProperty('--p', ((n.value - n.min) / (n.max - n.min)) * 100 + '%'); };
        paint();
        n.oninput = function () { PE.margin = +n.value; paint(); var v = box.querySelector('#pe-margin-v'); if (v) v.innerHTML = '<b>' + PE.margin + 'px</b>'; applyLayout(); saveUI(); };
        return;
      }
      if (k === 'handlePos') { n.onchange = function () { PE.handlePos = n.value; syncBar(); saveUI(); }; return; }
      n.onclick = function () {
        if (k === 'offset') setOffset(!PE.offset);
        else if (k === 'bar') setBar(!PE.bar);
        else if (k === 'autoHide') { PE.autoHide = !PE.autoHide; saveUI(); renderProps(); }
      };
    });
    box.querySelectorAll('[data-fix]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.fix;
        if (k === 'rebind') {
          if (!PE.sel) { toast('warn', 'Ничего не выделено'); return; }
          snapshot();
          var n = rebindChanged([PE.sel]);
          renderAll();
          toast('ok', n ? 'Узел перепривязан' : 'Узел не нажимаемый — перепривязка не нужна');
          return;
        }
        snapshot();
        var touched = [];
        if (k === 'multi') touched = fixMulti();
        else if (k === 'shared') touched = fixShared();
        else if (k === 'canon') touched = canonizeAll();
        else if (k === 'screenjoins') touched = fixScreenJoins();
        rebindChanged(touched); renderAll();
        toast('ok', 'Исправлено узлов: ' + touched.length);
      };
    });
    var dg = diagnostics();
    box.querySelectorAll('[data-multi]').forEach(function (row) {
      var m = dg.multi[+row.dataset.multi]; if (!m) return;
      row.querySelector('[data-a="sel"]').onclick = function () { select(m.el); m.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      row.querySelector('[data-a="fix"]').onclick = function () {
        snapshot(); writeRole(m.el, m.role, m.keep.value); rebindChanged([m.el]); renderAll(); toast('ok', 'Оставлен ' + m.keep.value);
      };
    });
    box.querySelectorAll('[data-shared]').forEach(function (row) {
      var s = dg.shared[+row.dataset.shared]; if (!s) return;
      row.querySelector('[data-a="sel"]').onclick = function () { select(s.els[0]); s.els[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      row.querySelector('[data-a="fix"]').onclick = function () {
        snapshot(); var used = usedSet(), res = new Set(), touched = [];
        s.els.slice(1).forEach(function (el) { var v = nextFree(s.value, used, res); res.add(v); writeRole(el, 'digital', v); touched.push(el); });
        rebindChanged(touched); renderAll(); toast('ok', 'Разведены: ' + touched.length);
      };
    });


    box.querySelectorAll('[data-ctrl-attr]').forEach(function (inp) {
      var commit = function () {
        var root = PE.root || findRoot();
        if (!root) return;
        var attr = inp.dataset.ctrlAttr;
        var val = inp.value.trim();
        var aliases = attr === 'data-ipid' ? ['data-ip-id']
          : attr === 'data-auth-token' ? ['data-authtoken'] : [];

        var cur = (root.getAttribute(attr) || '').trim();
        var hasAlias = aliases.some(function (a) { return root.hasAttribute(a); });
        if (cur === val && !hasAlias) return;

        snapshot();
        aliases.forEach(function (a) { root.removeAttribute(a); });
        if (val) root.setAttribute(attr, val);
        else root.removeAttribute(attr);

        renderProps();
        renderCode();

        if (window.Panel) {
          var mode = Panel.transport().mode;
          if ((attr === 'data-ws-url' || attr === 'data-panel-key') && mode === 'ws') {
            Panel.connect();
            var jbInp = document.getElementById('jb-url');
            if (jbInp) jbInp.value = Panel.wsState().url;
          } else if (attr !== 'data-ws-url' && attr !== 'data-panel-key' && mode === 'crestron') {
            Panel.connect();
          }
        }

        toast('ok', val ? (attr + ' = ' + val) : (attr + ' удалён'));
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); }
      };
    });



    bindScreenRows(box);

  }


  /* ===================== КАТАЛОГ И РЕДАКТОР ИКОНОК ===================== */
  var AV_ICON_LIB = {
    /* Источники и коммутация */
    'pc': '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="9" y1="6" x2="15" y2="6"/><line x1="9" y1="10" x2="15" y2="10"/><circle cx="12" cy="17" r="1"/>',
    'laptop': '<rect x="3" y="4" width="18" height="12" rx="2"/><line x1="2" y1="20" x2="22" y2="20"/>',
    'monitor': '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    'tv': '<rect x="2" y="7" width="20" height="15" rx="2"/><polyline points="17 2 12 7 7 2"/>',
    'tablet': '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    'smartphone': '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    'hdmi': '<path d="M4 7h16v6l-3 4H7l-3-4V7z"/><line x1="8" y1="11" x2="16" y2="11"/>',
    'usb': '<circle cx="10" cy="7" r="1"/><circle cx="4" cy="20" r="1"/><path d="M4.7 19.3 19 5"/><path d="m21 3-3 1 2 2Z"/><path d="M9.26 7.68 5 12l2 5"/><path d="m10 14 5 2 3.5-3.5"/><path d="m18 12 1-1 1 1-1 1Z"/>',
    'plug': '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    'wifi': '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
    'cast': '<path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M2 12a9 9 0 0 1 8 8"/><path d="M2 16a5 5 0 0 1 4 4"/><line x1="2" y1="20" x2="2.01" y2="20"/>',
    'route': '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    'grid': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    'server': '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>',
    'apple': '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/>',
    'doc-cam': '<path d="M9 3h6l2 4H7l2-4Z"/><path d="M12 7v10"/><path d="M5 21h14"/><path d="M8 17h8"/>',
    /* Аудио и видео */
    'speaker': '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    'speaker-x': '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
    'vol-down': '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>',
    'mic': '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    'mic-x': '<line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><line x1="12" y1="19" x2="12" y2="22"/>',
    'video': '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    'video-off': '<path d="M10.66 6H14a2 2 0 0 1 2 2v2.34l1 1L22 8v8"/><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2l10 10Z"/><line x1="2" y1="2" x2="22" y2="22"/>',
    'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    'projector': '<rect x="2" y="8" width="20" height="8" rx="2"/><circle cx="16" cy="12" r="2"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="6" y1="16" x2="6" y2="19"/><line x1="18" y1="16" x2="18" y2="19"/>',
    'screen-down': '<rect x="3" y="3" width="18" height="3" rx="1"/><path d="M5 6v10h14V6"/><polyline points="9 11 12 14 15 11"/>',
    'screen-up': '<rect x="3" y="3" width="18" height="3" rx="1"/><path d="M5 6v10h14V6"/><polyline points="9 13 12 10 15 13"/>',
    'headphones': '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    'music': '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    'sliders': '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/>',
    /* Управление, PTZ, транспорт, звонки */
    'power': '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>',
    'home': '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    'play': '<polygon points="6 3 20 12 6 21 6 3"/>',
    'pause': '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    'stop': '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    'skip-back': '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
    'skip-fwd': '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
    'arrow-up': '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
    'arrow-down': '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
    'arrow-left': '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    'arrow-right': '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    'chev-u': '<polyline points="18 15 12 9 6 15"/>',
    'chev-d': '<polyline points="6 9 12 15 18 9"/>',
    'chev-l': '<polyline points="15 18 9 12 15 6"/>',
    'chev-r': '<polyline points="9 18 15 12 9 6"/>',
    'zoom-in': '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
    'zoom-out': '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>',
    'maximize': '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
    'refresh': '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    'phone': '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    'phone-off': '<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="22" y1="2" x2="2" y2="22"/>',
    'share': '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>',
    'plus': '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    'minus': '<line x1="5" y1="12" x2="19" y2="12"/>',
    'check': '<polyline points="20 6 9 17 4 12"/>',
    'x': '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    /* Свет, климат, безопасность и статусы */
    'sun': '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"/><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"/>',
    'moon': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'bulb': '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    'blinds': '<path d="M3 3h18"/><path d="M20 7H8"/><path d="M20 11H8"/><path d="M10 19h10"/><path d="M8 15h12"/><path d="M4 3v14"/><circle cx="4" cy="19" r="2"/>',
    'snowflake': '<line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
    'thermometer': '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    'fan': '<path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z"/><circle cx="12" cy="12" r="1"/>',
    'lock': '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'unlock': '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    'info': '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    'alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    'question': '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'star': '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    'bookmark': '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>'
  };

  var _icoSearch = '';
  function findTargetIconEl(el) {
    if (!el || el.nodeType !== 1 || isScreenEl(el) || el.hasAttribute('data-states')) return null;
    if (el.tagName.toLowerCase() === 'svg') return el;
    var direct = Array.from(el.children).find(function (c) { return c.tagName && c.tagName.toLowerCase() === 'svg'; });
    if (direct) return direct;
    var tileSvg = el.querySelector('.av-tile svg, .av-ico svg');
    if (tileSvg) return tileSvg;
    return el.querySelector('svg');
  }

  function collectAvailableIcons() {
    var map = new Map();
    /* 1. Символы из спрайта текущего документа */
    document.querySelectorAll('symbol[id]').forEach(function (sym) {
      var id = sym.id;
      var vb = (sym.getAttribute('viewBox') || '0 0 24 24').trim().split(/\s+/);
      if (+vb[2] > 64 || +vb[3] > 64) return; /* пропускаем крупные иллюстрации */
      var key = id.replace(/^i-/, '');
      map.set(key, { key: key, symId: id, vb: sym.getAttribute('viewBox') || '0 0 24 24', inner: sym.innerHTML, fromDoc: true });
    });
    /* 2. Встроенный офлайн-каталог AV_ICON_LIB */
    Object.keys(AV_ICON_LIB).forEach(function (key) {
      if (!map.has(key)) {
        map.set(key, { key: key, symId: 'i-' + key, vb: '0 0 24 24', inner: AV_ICON_LIB[key], fromDoc: false });
      }
    });
    return Array.from(map.values());
  }

  function ensureSpriteSymbol(ico) {
    var existing = document.getElementById(ico.symId);
    if (existing) return ico.symId;
    var svgNs = 'http://' + 'www.w3.org/2000/svg';
    var defs = document.querySelector('svg defs');
    if (!defs) {
      var hostSvg = document.createElementNS(svgNs, 'svg');
      hostSvg.setAttribute('aria-hidden', 'true');
      hostSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      defs = document.createElementNS(svgNs, 'defs');
      hostSvg.appendChild(defs);
      document.body.prepend(hostSvg);
    }
    var sym = document.createElementNS(svgNs, 'symbol');
    sym.id = ico.symId;
    sym.setAttribute('viewBox', ico.vb || '0 0 24 24');
    sym.setAttribute('fill', 'none');
    sym.setAttribute('stroke', 'currentColor');
    sym.setAttribute('stroke-width', '2');
    sym.setAttribute('stroke-linecap', 'round');
    sym.setAttribute('stroke-linejoin', 'round');
    sym.innerHTML = ico.inner;
    defs.appendChild(sym);
    return ico.symId;
  }


  function iconEditorGroup(el) {
    if (!el || isScreenEl(el) || el.hasAttribute('data-states')) return '';
    var btnHost = pressable(el) ? el : (el.closest && el.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn'));
    var target = btnHost || el;
    var svg = findTargetIconEl(target);
    if (!pressable(target) && !svg) return '';

    var curHref = '';
    if (svg) {
      var u = svg.querySelector('use');
      if (u) curHref = (u.getAttribute('href') || u.getAttribute('xlink:href') || '').replace(/^#i?-?/, '');
    }

    var curImg = !svg ? target.querySelector('img.av-custom-ico') : null;
    var colVal = svg ? (svg.style.color || '') : (curImg ? (curImg.style.color || '') : '');

    var sizeKey = 'sm';
    if (svg) {
      if (svg.classList.contains('av-icon-xl')) sizeKey = 'xl';
      else if (svg.classList.contains('av-icon-lg')) sizeKey = 'lg';
      else if (!svg.classList.contains('av-icon-sm')) sizeKey = 'md';
    }

    var all = collectAvailableIcons();
    var q = _icoSearch.trim().toLowerCase();
    var list = q ? all.filter(function (x) { return x.key.indexOf(q) >= 0; }) : all;

    var cells = list.map(function (it) {
      var active = (curHref && (curHref === it.key || ('i-' + curHref) === it.symId)) ? ' on' : '';
      return '<button type="button" class="pe-ico-cell' + active + '" data-ico-pick="' + esc(it.key) + '" title="' + esc(it.key) + '">' +
        '<svg viewBox="' + esc(it.vb) + '">' + it.inner + '</svg></button>';
    }).join('');

    return '<div class="pe-grp"><h4>Иконка <em>' + esc(curHref || (svg ? 'inline' : (curImg ? 'img' : 'нет'))) + '</em></h4><div>' +
      '<div class="pe-row">' +
      '<input class="pe-inp wide" id="pe-ico-q" value="' + esc(_icoSearch) + '" placeholder="поиск: mic, hdmi, pc, light…">' +
      '<button class="pe-btn sm" id="pe-ico-file" title="Загрузить SVG или PNG файл">📁 Файл</button>' +
      ((svg || curImg) ? '<button class="pe-btn sm dgr" id="pe-ico-del" title="Удалить иконку">✕</button>' : '') +
      '</div>' +
      '<div class="pe-ico-grid">' + (cells || '<div class="pe-empty" style="grid-column:1/-1;padding:8px">Не найдено</div>') + '</div>' +
      ((svg || curImg) ? (
        '<div class="pe-row">' +
        '<label>Размер</label>' +
        '<button class="pe-btn xs' + (sizeKey === 'sm' ? ' pri' : '') + '" data-ico-sz="sm">18px</button>' +
        '<button class="pe-btn xs' + (sizeKey === 'md' ? ' pri' : '') + '" data-ico-sz="md">24px</button>' +
        '<button class="pe-btn xs' + (sizeKey === 'lg' ? ' pri' : '') + '" data-ico-sz="lg">32px</button>' +
        '<button class="pe-btn xs' + (sizeKey === 'xl' ? ' pri' : '') + '" data-ico-sz="xl">44px</button>' +
        '</div>' +
        '<div class="pe-row">' +
        '<label>Цвет иконки</label>' +
        '<input type="color" id="pe-ico-cpick" value="' + esc(/^#[0-9a-f]{6}$/i.test(colVal) ? colVal : '#22D3EE') + '" style="width:28px;height:24px;padding:0;border:1px solid var(--pe-line2);border-radius:6px;background:none;cursor:pointer">' +
        '<input class="pe-inp mono" id="pe-ico-col" value="' + esc(colVal) + '" placeholder="currentColor" style="width:110px">' +
        (colVal ? '<button class="pe-btn xs dgr" id="pe-ico-cclear" title="Сбросить цвет">✕</button>' : '') +
        '</div>'
      ) : '') +
      '</div></div>';
  }



  /* ===================== ЦВЕТА КНОПКИ (IDLE / ACTIVE) ===================== */
  function ensureBtnColorStyle() {
    var st = document.getElementById('av-btn-colors');
    if (!st) {
      st = document.createElement('style');
      st.id = 'av-btn-colors';
      st.textContent =
        '.av-btn[style*="--btn-idle"],.av-dpad-btn[style*="--btn-idle"],.av-preset[style*="--btn-idle"],.av-seg-btn[style*="--btn-idle"],.av-nav-item[style*="--btn-idle"]{' +
        'background:color-mix(in srgb,var(--btn-idle) 22%,var(--btn-b,#12233B))!important;' +
        'border-color:var(--btn-idle)!important;' +
        'color:var(--btn-idle)!important;' +
        '}' +
        '.av-btn[style*="--btn-active"]:active,.av-btn[style*="--btn-active"].is-pressed,.av-btn[style*="--btn-active"].is-active,' +
        '.av-dpad-btn[style*="--btn-active"]:active,.av-dpad-btn[style*="--btn-active"].is-pressed,.av-dpad-btn[style*="--btn-active"].is-active,' +
        '.av-preset[style*="--btn-active"]:active,.av-preset[style*="--btn-active"].is-pressed,.av-preset[style*="--btn-active"].is-active,' +
        '.av-seg-btn[style*="--btn-active"]:active,.av-seg-btn[style*="--btn-active"].is-pressed,.av-seg-btn[style*="--btn-active"].is-active,' +
        '.av-nav-item[style*="--btn-active"]:active,.av-nav-item[style*="--btn-active"].is-pressed,.av-nav-item[style*="--btn-active"].is-active{' +
        'background:color-mix(in srgb,var(--btn-active) 28%,var(--btn-b,#12233B))!important;' +
        'border-color:var(--btn-active)!important;' +
        'color:var(--btn-active)!important;' +
        'box-shadow:0 0 0 2px color-mix(in srgb,var(--btn-active) 30%,transparent),0 0 18px -4px color-mix(in srgb,var(--btn-active) 55%,transparent)!important;' +
        '}';
      document.head.appendChild(st);
    }
  }

  function btnColorsGroup(el) {
    if (!pressable(el) || el.hasAttribute('data-states')) return '';
    var idle = (el.style.getPropertyValue('--btn-idle') || '').trim();
    var act = (el.style.getPropertyValue('--btn-active') || '').trim();
    var badge = (idle || act) ? 'custom' : 'по умолч.';
    return '<div class="pe-grp"><h4>Цвета кнопки <em>' + esc(badge) + '</em></h4><div>' +
      '<div class="pe-row"><label>Цвет в покое</label>' +
      '<input type="color" data-btn-pick="--btn-idle" value="' + esc(/^#[0-9a-f]{6}$/i.test(idle) ? idle : '#34D399') + '" style="width:30px;height:24px;padding:0;border:1px solid var(--pe-line2);border-radius:6px;background:none;cursor:pointer">' +
      '<input class="pe-inp mono" data-btn-col="--btn-idle" value="' + esc(idle) + '" placeholder="#34D399 / var(--green)" style="width:118px">' +
      (idle ? '<button class="pe-btn xs dgr" data-btn-clr="--btn-idle" title="Сбросить">✕</button>' : '') +
      '</div>' +
      '<div class="pe-row"><label>Цвет при нажатии</label>' +
      '<input type="color" data-btn-pick="--btn-active" value="' + esc(/^#[0-9a-f]{6}$/i.test(act) ? act : '#FB4D5D') + '" style="width:30px;height:24px;padding:0;border:1px solid var(--pe-line2);border-radius:6px;background:none;cursor:pointer">' +
      '<input class="pe-inp mono" data-btn-col="--btn-active" value="' + esc(act) + '" placeholder="#FB4D5D / var(--red)" style="width:118px">' +
      (act ? '<button class="pe-btn xs dgr" data-btn-clr="--btn-active" title="Сбросить">✕</button>' : '') +
      '</div>' +
      '<div class="pe-row">' +
      '<button class="pe-btn xs" data-btn-preset="green-red" style="flex:1;color:#34D399">● Зелёный / Красный</button>' +
      '<button class="pe-btn xs" data-btn-preset="amber-green" style="flex:1;color:#FBBF24">● Янтарный / Зелёный</button>' +
      '<button class="pe-btn xs dgr" data-btn-preset="clear" title="Сбросить оба цвета">Сброс</button>' +
      '</div>' +
      '</div></div>';
  }



  /* ===================== АНАЛОГОВЫЙ ДИАПАЗОН И ШАГ ===================== */


  function resolveAnalogTarget(el) {
    if (!el || el.nodeType !== 1 || isScreenEl(el)) return null;
    if (el.classList.contains('av-meter-fill') && el.closest('.av-meter')) return el.closest('.av-meter');
    if (el.classList.contains('vslider-wrap')) return el.querySelector('input[type="range"]') || el;
    return el;
  }


  function isAnalogControl(el) {
    el = resolveAnalogTarget(el);
    if (!el) return false;
    if (el.tagName === 'INPUT' && el.type === 'range') return true;
    if (el.classList.contains('av-meter') || el.hasAttribute('data-meter') || el.hasAttribute('data-meter-for')) return true;
    if (el.classList.contains('av-step') || el.hasAttribute('data-repeat') || el.hasAttribute('data-step-for')) return true;
    if (el.hasAttribute('data-readout-for')) return true;
    return false;
  }


  function analogRangeGroup(el) {
    el = resolveAnalogTarget(el);
    if (!isAnalogControl(el)) return '';
    var isRange = el.tagName === 'INPUT' && el.type === 'range';
    var isMeter = el.classList.contains('av-meter') || el.hasAttribute('data-meter') || el.hasAttribute('data-meter-for');
    var isStep = el.classList.contains('av-step') || el.hasAttribute('data-repeat') || el.hasAttribute('data-step-for');
    var isReadout = el.hasAttribute('data-readout-for');

    var minVal = isRange ? (el.getAttribute('min') || '') : (el.getAttribute('data-min') || '');
    var maxVal = isRange ? (el.getAttribute('max') || '') : (el.getAttribute('data-max') || '');
    var stepVal = isRange ? (el.getAttribute('step') || '') : (el.getAttribute('data-step') || '');
    var precVal = el.getAttribute('data-precision') || '';
    var sufVal = el.getAttribute('data-suffix') || '';

    var badge = (minVal !== '' || maxVal !== '') ? ((minVal || '0') + '…' + (maxVal || '100')) : (stepVal ? ('шаг ' + stepVal) : '0…100');
    var html = '<div class="pe-grp"><h4>Аналоговый диапазон и шаг <em>' + esc(badge) + '</em></h4><div>';

    if (isRange || isMeter || isReadout) {
      html += '<div class="pe-row"><label>Min / Max (±65535)</label>' +
        '<input class="pe-inp mono" data-an-prop="min" value="' + esc(minVal) + '" placeholder="0" style="width:64px">' +
        '<input class="pe-inp mono" data-an-prop="max" value="' + esc(maxVal) + '" placeholder="100" style="width:64px"></div>';
    }

    var delayVal = el.getAttribute('data-repeat-delay') || '';
    var rateVal = el.getAttribute('data-repeat-rate') || '';

    if (isRange || isStep) {

      if (isStep) {
        html += '<div class="pe-row"><label>Задержка до повтора (мс)</label>' +
          '<input class="pe-inp mono" type="number" min="0" max="5000" step="50" data-an-prop="repeat-delay" value="' + esc(delayVal) + '" placeholder="450" style="width:132px"></div>' +
          '<div class="pe-row"><label>Интервал повтора (мс)</label>' +
          '<input class="pe-inp mono" type="number" min="20" max="2000" step="10" data-an-prop="repeat-rate" value="' + esc(rateVal) + '" placeholder="140" style="width:132px"></div>';
      }


      html += '<div class="pe-row"><label>' + (isStep ? 'Шаг (data-step)' : 'Шаг (step)') + '</label>' +
        '<input class="pe-inp mono" data-an-prop="step" value="' + esc(stepVal) + '" placeholder="' + (isStep ? '-5 / +5 / 0.5' : '1') + '" style="width:132px"></div>';
    }

    if (isReadout) {
      html += '<div class="pe-row"><label>Знаков после запятой</label>' +
        '<input class="pe-inp mono" type="number" min="0" max="4" data-an-prop="precision" value="' + esc(precVal) + '" placeholder="авто" style="width:64px"></div>' +
        '<div class="pe-row"><label>Ед. измерения (suffix)</label>' +
        '<input class="pe-inp mono" data-an-prop="suffix" value="' + esc(sufVal) + '" placeholder="%, dB, °C, V" style="width:132px"></div>';
    }

    if (isRange || isMeter || isReadout) {
      html += '<div class="pe-row">' +
        '<button class="pe-btn xs" data-an-preset="pct" style="flex:1" title="0 .. 100 %">0..100%</button>' +
        '<button class="pe-btn xs" data-an-preset="db" style="flex:1" title="-80 .. +12 dB">−80..12 dB</button>' +
        '<button class="pe-btn xs" data-an-preset="crestron" style="flex:1" title="0 .. 65535 (16-bit)">0..65535</button>' +
        '<button class="pe-btn xs" data-an-preset="volt" style="flex:1" title="0 .. 300 V">0..300 V</button>' +
        '</div>';
    } else if (isStep) {
      html += '<div class="pe-row">' +
        '<button class="pe-btn xs" data-step-preset="-10" style="flex:1">−10</button>' +
        '<button class="pe-btn xs" data-step-preset="-1" style="flex:1">−1</button>' +
        '<button class="pe-btn xs" data-step-preset="-0.5" style="flex:1">−0.5</button>' +
        '<button class="pe-btn xs" data-step-preset="0.5" style="flex:1">+0.5</button>' +
        '<button class="pe-btn xs" data-step-preset="1" style="flex:1">+1</button>' +
        '<button class="pe-btn xs" data-step-preset="10" style="flex:1">+10</button>' +
        '</div>';
    }

    html += '</div></div>';
    return html;
  }



  /* ===================== СВОЙСТВА ===================== */
  function ownerGroup(el) {
    if (isScreenEl(el)) return '';
    var host = el.closest(SCREEN_SEL);
    if (!host) return '';
    var j = screenJoin(host), k = kindOf(host);
    return '<div class="pe-grp"><h4>Экран-владелец <em>' + kindTag(k) + '</em></h4><div>' +
      '<div class="pe-owner"><div class="pe-jhead"><span class="pe-tag ' + (k === 'dialog' ? 'dlg' : k === 'saver' ? 'sv' : 'pg') + '">' + kindTag(k) + '</span>' +
      '<span class="pe-jname">' + esc(screenId(host)) + '</span></div>' +
      '<div class="pe-scrjoin"><span class="pe-kind">D</span><code>' + esc(j || '— нет join —') + '</code></div>' +
      '<div class="pe-row"><button class="pe-btn sm pri" id="pe-owner-sel" style="flex:1">▣ Выделить экран</button>' +
      '<button class="pe-btn sm" id="pe-owner-copy">⎘ join</button>' +
      '<button class="pe-btn sm amb" id="pe-owner-rx">⎘ RX</button></div></div>' +
      '<p class="pe-note">Join экрана открывает его по контроллеру: <code>{"type":"digital","join":"' + esc(j || '…') + '","value":1}</code></p>' +
      '</div></div>';
  }


  function renderProps() {

    var box = $('pe-props'); if (!box) return;
    var sysGroups = diagGroup(true) + bootGroup() + controllerGroup();

    if (!PE.sel) {
      box.innerHTML = interfaceGroup() + bootGroup() + controllerGroup() + diagGroup(true) +
        '<div class="pe-empty">Кликните элемент · Alt+клик — экран · S — активный экран</div>' + screensGroup();
      bindGroups(box);
      return;
    }



    var el = PE.sel, a = el.attributes, cs = getComputedStyle(el);
    PE.textNodes = textTargets(el);

    var vRange = el.classList.contains('vslider-wrap') ? el.querySelector('input[type="range"]') : null;
    var roleTarget = function (role) { return (vRange && role === 'analog') ? vRange : el; };

    var joinBoxes = ROLES.map(function (r) {
      var info = readRole(roleTarget(r.key), r.key);
      var v = info.main ? info.main.value : '';
      var bad = v && !validJoin(v);
      var warn = info.extra.length > 0;
      var isHidden = el.classList.contains('hidden');
      var btnsHtml =
        '<button class="pe-btn sm vio" data-role-alloc="' + r.key + '" title="Свободный join"' + (v ? ' style="flex:1"' : '') + '>＋</button>' +
        (r.key === 'vis' ? '<button class="pe-btn sm ' + (isHidden ? 'amb' : 'on') + '" data-role-vis-test title="Тест 0/1 (переключить видимость)"' + (v ? ' style="flex:1"' : '') + '>' + (isHidden ? '👁 0' : '👁 1') + '</button>' : '') +
        (v ? '<button class="pe-btn sm" data-role-copy="' + r.key + '" title="Скопировать" style="flex:1">⎘</button>' : '') +
        (v ? '<button class="pe-btn sm dgr" data-role-clear="' + r.key + '" title="Убрать" style="flex:1">✕</button>' : '');

      var controlsHtml = v
        ? ('<div class="pe-row"><input class="pe-inp mono wide' + (bad ? ' bad' : '') + '" data-role-join="' + r.key + '" list="pe-jlist" value="' + esc(v) + '" placeholder="' + esc(isScreenEl(el) ? joinFromId(el) : '1001 / display.power') + '"></div>' +
           '<div class="pe-row">' + btnsHtml + '</div>')
        : ('<div class="pe-row"><input class="pe-inp mono wide' + (bad ? ' bad' : '') + '" data-role-join="' + r.key + '" list="pe-jlist" value="' + esc(v) + '" placeholder="' + esc(isScreenEl(el) ? joinFromId(el) : '1001 / display.power') + '">' + btnsHtml + '</div>');

      return '<div class="pe-jbox' + (warn ? ' warn' : '') + '">' +
        '<div class="pe-jhead"><span class="pe-tag ' + (v && isNum(v) ? 'num' : 'name') + '">' + r.letter + '</span>' +
        '<span>' + esc(r.label) + '</span><code>' + esc(r.canon) + '</code></div>' +
        controlsHtml +

        (warn ? '<div class="pe-alias">⚠ лишние: ' + esc(info.extra.map(function (x) { return x.attr + '=' + x.value; }).join(', ')) + '</div>' : '') +
        (info.main && info.main.attr !== r.canon ? '<div class="pe-alias">значение в legacy ' + esc(info.main.attr) + '</div>' : '') +
        '</div>';
    }).join('');


    var labels = PE.textNodes.length ? PE.textNodes.map(function (t, i) {
      var host = labelHost(el, t);
      var ownerNode = t.node.nodeType === 3 ? t.node.parentElement : t.node;
      var isWrapped = t.node.nodeType === 1 || (ownerNode && ownerNode.childNodes.length === 1 && !ownerNode.children.length);
      var sjInfo = isWrapped && ownerNode ? readRole(ownerNode, 'text') : { main: null };

      var sj = sjInfo.main ? sjInfo.main.value : '';
      var bad = sj && !validJoin(sj);
      var csTxt = ownerNode ? getComputedStyle(ownerNode) : null;
      var curPx = ownerNode && ownerNode.style.fontSize ? parseInt(ownerNode.style.fontSize, 10) : (csTxt ? Math.round(parseFloat(csTxt.fontSize)) : 14);
      var isBold = csTxt ? (parseInt(csTxt.fontWeight, 10) >= 700 || csTxt.fontWeight === 'bold') : false;
      var isMono = ownerNode ? /mono/i.test(ownerNode.style.fontFamily || '') : false;
      var txtCol = ownerNode ? (ownerNode.style.color || '') : '';
      return '<div class="pe-txt-row' + (sj ? ' locked' : '') + '">' +
        '<div class="pe-txt-head"><i class="' + (i ? 'sec' : '') + '"></i>' + esc(t.cap) +
        (sj ? ' <span class="pe-tag name">S</span>' : '') + '<code>' + esc(t.note) + '</code></div>' +
        '<input class="pe-inp wide" data-text="' + i + '" value="' + esc(readText(t)) + '" placeholder="Текст надписи">' +
        '<div class="pe-row">' +
        '<span class="pe-kind" style="flex:none">px</span>' +
        '<button type="button" class="pe-btn xs" data-txt-sz-step="' + i + '" data-delta="-1" title="Уменьшить шрифт">−</button>' +
        '<input type="number" min="8" max="120" class="pe-inp mono" data-txt-sz="' + i + '" value="' + esc(curPx) + '" style="width:52px;text-align:center">' +
        '<button type="button" class="pe-btn xs" data-txt-sz-step="' + i + '" data-delta="1" title="Увеличить шрифт">+</button>' +
        '<button type="button" class="pe-btn xs' + (isBold ? ' pri' : '') + '" data-txt-bold="' + i + '" title="Жирный шрифт"><b>B</b></button>' +
        '<button type="button" class="pe-btn xs' + (isMono ? ' pri' : '') + '" data-txt-mono="' + i + '" title="Моноширинный шрифт (для цифр)">01</button>' +
        '<input type="color" data-txt-cpick="' + i + '" value="' + esc(/^#[0-9a-f]{6}$/i.test(txtCol) ? txtCol : '#E9F1F8') + '" title="Цвет текста" style="width:24px;height:22px;padding:0;border:1px solid var(--pe-line2);border-radius:5px;background:none;cursor:pointer">' +
        (txtCol ? '<button type="button" class="pe-btn xs dgr" data-txt-cclear="' + i + '" title="Сбросить цвет">✕</button>' : '') +
        '</div>' +




        (!host
          ? '<div class="pe-row"><span class="pe-kind" style="flex:none">S</span>' +
          '<input class="pe-inp mono wide' + (bad ? ' bad' : '') + '" data-text-sjoin="' + i + '" list="pe-jlist" value="' + esc(sj) + '" placeholder="статичный (без join)">' +
          '<button class="pe-btn sm vio" data-text-salloc="' + i + '" title="Назначить свободный String join">＋</button>' +
          (sj ? '<button class="pe-btn sm dgr" data-text-sclear="' + i + '" title="Сделать статичным (убрать join)">✕</button>' : '') + '</div>'
          : '<div class="pe-lockrow"><span>управляется через data-states</span></div>') +
        '</div>';
    }).join('') : '<div class="pe-empty">Текстовых узлов нет</div>';


    var dataRows = [];
    Array.from(a).forEach(function (at) {
      if (!/^data-/.test(at.name) || /^data-(pe|av|gjs)-/.test(at.name) || MANAGED_ATTRS.indexOf(at.name) >= 0) return;
      dataRows.push(at.name);
    });
    var dataGroup = '<div class="pe-grp"><h4>Прочие data-атрибуты <em>' + dataRows.length + '</em></h4><div>' +
      (dataRows.length ? dataRows.map(function (k) {
        return '<div class="pe-row" data-drow="' + esc(k) + '"><label>' + esc(k.replace('data-', '')) + '</label>' +
          '<input class="pe-inp mono" data-dval value="' + esc(a.getNamedItem(k).value) + '">' +
          '<button class="pe-btn sm dgr" data-ddel>✕</button></div>';
      }).join('') : '<div class="pe-empty">Нет</div>') +
      '<div class="pe-row"><input class="pe-inp mono" id="pe-dnew" placeholder="data-preset" style="width:112px">' +
      '<input class="pe-inp mono" id="pe-dnewv" placeholder="значение" style="flex:1;width:auto">' +
      '<button class="pe-btn sm pri" id="pe-dadd">＋</button></div></div></div>';

    var opts = Array.from(registry().keys()).map(function (v) { return '<option value="' + esc(v) + '">'; }).join('');

    var extra = [
      'data-nav', 'data-nav-dialog', 'data-nav-back', 'data-nav-toggle', 'data-nav-reset', 'data-nav-key',
      'data-radio-group', 'data-radio-local', 'data-repeat',
      'data-visibility', 'data-initial', 'data-active-style', 'data-latch', 'data-local', 'id', 'class'
    ];



    var rows2 = extra.map(function (k) {
      var v = a.getNamedItem(k) ? a.getNamedItem(k).value : '';
      return '<div class="pe-row"><label>' + esc(k.replace('data-', '')) + '</label><input class="pe-inp" data-attr="' + k + '" value="' + esc(v) + '"></div>';
    }).join('');


    var alignGroup = PE.sels.length > 1
      ? '<div class="pe-grp"><h4>Выравнивание группы <em>' + PE.sels.length + ' эл.</em></h4><div>' +
      '<div class="pe-align-grid">' +
      '<button class="pe-btn sm" data-align="left" title="По левому краю">⫷ Лево</button>' +
      '<button class="pe-btn sm" data-align="center" title="По горизонтальному центру">⫿ Центр X</button>' +
      '<button class="pe-btn sm" data-align="right" title="По правому краю">⫸ Право</button>' +
      '<button class="pe-btn sm" data-align="top" title="По верхнему краю">⊤ Верх</button>' +
      '<button class="pe-btn sm" data-align="middle" title="По вертикальному центру">⊟ Центр Y</button>' +
      '<button class="pe-btn sm" data-align="bottom" title="По нижнему краю">⊥ Низ</button>' +
      '</div>' +
      '<div class="pe-row">' +
      '<button class="pe-btn sm vio" data-align="dist-h" style="flex:1" title="Равные отступы по горизонтали">⇹ Распределить X</button>' +
      '<button class="pe-btn sm vio" data-align="dist-v" style="flex:1" title="Равные отступы по вертикали">⇳ Распределить Y</button>' +
      '</div>' +
      '<div class="pe-row">' +
      '<button class="pe-btn sm amb" data-align="same-w" style="flex:1" title="Сделать ширину как у первого выделенного элемента">↔ Одинаковая W</button>' +
      '<button class="pe-btn sm amb" data-align="same-h" style="flex:1" title="Сделать высоту как у первого выделенного элемента">↕ Одинаковая H</button>' +
      '</div>' +
      '<div class="pe-row"><button class="pe-btn sm dgr" id="pe-del-grp" style="flex:1">🗑 Удалить группу (' + PE.sels.length + ')</button></div>' +
      '</div></div>'
      : '';

    var curJc = el.style.justifyContent || cs.justifyContent;
    var curTa = el.style.textAlign || cs.textAlign;

    var styleGroup = !isScreenEl(el)
      ? '<div class="pe-grp"><h4>Оформление <em>' + esc(cs.display) + '</em></h4><div>' +
      '<div class="pe-row"><label>Контент (Flex)</label>' +
      '<button type="button" class="pe-btn xs' + (curJc === 'flex-start' ? ' pri' : '') + '" data-st-jc="flex-start" title="Прижать влево">⫷ Лево</button>' +
      '<button type="button" class="pe-btn xs' + (curJc === 'center' ? ' pri' : '') + '" data-st-jc="center" title="По центру">⫿ Центр</button>' +
      '<button type="button" class="pe-btn xs' + (curJc === 'flex-end' ? ' pri' : '') + '" data-st-jc="flex-end" title="Прижать вправо">⫸ Право</button>' +
      '</div>' +
      '<div class="pe-row"><label>Текст (Align)</label>' +
      '<button type="button" class="pe-btn xs' + (curTa === 'left' || curTa === 'start' ? ' pri' : '') + '" data-st-ta="left" title="Текст по левому краю">≡ Лево</button>' +
      '<button type="button" class="pe-btn xs' + (curTa === 'center' ? ' pri' : '') + '" data-st-ta="center" title="Текст по центру">≣ Центр</button>' +
      '<button type="button" class="pe-btn xs' + (curTa === 'right' || curTa === 'end' ? ' pri' : '') + '" data-st-ta="right" title="Текст по правому краю">≢ Право</button>' +
      '</div>' +
      '<div class="pe-row"><label>Padding / Gap</label>' +
      '<input class="pe-inp mono" id="pe-pad" style="width:62px" value="' + esc(el.style.padding || '') + '" placeholder="' + esc(cs.padding) + '" title="padding">' +
      '<input class="pe-inp mono" id="pe-gap" style="width:62px" value="' + esc(el.style.gap || '') + '" placeholder="' + esc(cs.gap === 'normal' ? '0px' : cs.gap) + '" title="gap">' +
      '</div>' +
      '<div class="pe-row"><label>Скругление (radius)</label>' +
      '<input class="pe-inp mono" id="pe-rad" value="' + esc(el.style.borderRadius || '') + '" placeholder="' + esc(cs.borderRadius) + '">' +
      '</div>' +
      '<div class="pe-row"><label>Рамка (border)</label>' +
      '<input class="pe-inp mono" id="pe-brd" value="' + esc(el.style.border || '') + '" placeholder="1px solid ...">' +
      '</div>' +
      '<div class="pe-row">' +
      '<button type="button" class="pe-btn xs vio" id="pe-st-copy" style="flex:1" title="Скопировать стиль элемента (Ctrl+Alt+C)">🖌 Копировать стиль</button>' +
      '<button type="button" class="pe-btn xs pri" id="pe-st-paste" style="flex:1"' + (_copiedStyle ? '' : ' disabled') + ' title="Применить скопированный стиль (Ctrl+Alt+V)">🎨 Применить' + (_copiedStyle ? ' (' + esc(_copiedStyle.sourceNote) + ')' : '') + '</button>' +
      '</div>' +
      '<div class="pe-row">' +
      '<button type="button" class="pe-btn xs dgr" data-st-preset="clear" style="flex:1" title="Сбросить inline-стили оформления">Сбросить оформление</button>' +
      '</div>' +

      '</div></div>'
      : '';

    box.innerHTML = alignGroup + ownerGroup(el) + iconEditorGroup(el) + btnColorsGroup(el) + analogRangeGroup(el) +
      '<datalist id="pe-jlist">' + opts + '</datalist>' +
      '<div class="pe-grp"><h4>Join’ы ' + (isScreenEl(el) ? kindLabel(kindOf(el)) : 'элемента') + ' <em>' + esc(noteOf(el)) + '</em></h4><div>' + joinBoxes +

      (isScreenEl(el) ? '<div class="pe-row"><button class="pe-btn sm amb" id="pe-scr-rx" style="flex:1">⎘ RX-команда открытия</button><button class="pe-btn sm" id="pe-scr-fromid">join из ID</button></div>' : '') +
      '<p class="pe-note">Один join на роль. Значение пишется в канонический атрибут, legacy-алиасы снимаются.</p></div></div>' +
      '<div class="pe-grp"><h4>Надписи <em>' + PE.textNodes.length + '</em></h4><div>' + labels +
      '<div class="pe-row"><button class="pe-btn vio" id="pe-text-add" style="flex:1">＋ Добавить надпись</button></div></div></div>' +

      '<div class="pe-grp"><h4>Узел</h4><div>' + rows2 + '</div></div>' + dataGroup +
      styleGroup +
      '<div class="pe-grp"><h4>Геометрия</h4><div>' +
      '<div class="pe-row"><label>Позиция</label><select class="pe-sel" id="pe-pos">' + ['static', 'relative', 'absolute', 'fixed'].map(function (p) { return '<option' + (cs.position === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '<div class="pe-row"><label>Ширина</label><input class="pe-inp mono" id="pe-w" value="' + esc(el.style.width || '') + '" placeholder="' + el.offsetWidth + 'px"></div>' +
      '<div class="pe-row"><label>Высота</label><input class="pe-inp mono" id="pe-h" value="' + esc(el.style.height || '') + '" placeholder="' + el.offsetHeight + 'px"></div>' +
      '<div class="pe-row"><label>Left / Top</label><input class="pe-inp mono" id="pe-l" style="width:62px" value="' + esc(el.style.left || '') + '"><input class="pe-inp mono" id="pe-t" style="width:62px" value="' + esc(el.style.top || '') + '"></div>' +
      '<div class="pe-row"><button class="pe-btn amb" id="pe-lock" style="flex:1">⤢ Зафиксировать</button><button class="pe-btn" id="pe-unlock" style="flex:1">Снять</button></div>' +
      '<div class="pe-row"><label>Слой (Z-index)</label>' +
      '<input class="pe-inp mono" id="pe-z" style="width:52px;text-align:center" value="' + esc(el.style.zIndex || '') + '" placeholder="' + esc(cs.zIndex === 'auto' ? '0' : cs.zIndex) + '">' +
      '<button type="button" class="pe-btn xs" id="pe-z-down" title="Опустить на слой ниже (назад)">▼ Ниже</button>' +
      '<button type="button" class="pe-btn xs" id="pe-z-up" title="Поднять на слой выше (вперёд)">▲ Выше</button>' +
      '</div>' +
      '<div class="pe-row"><button class="pe-btn" id="pe-detach2" style="flex:1">⇱ Отвязать от потока</button></div></div></div>' +
      '<div class="pe-grp"><h4>Действия</h4><div>' +
      '<div class="pe-row"><button class="pe-btn vio" id="pe-dup" style="flex:1">⧉ Дублировать</button><button class="pe-btn dgr" id="pe-del" style="flex:1">🗑 Удалить</button></div>' +
      '<div class="pe-row"><button class="pe-btn" id="pe-parent" style="flex:1">↑ Родитель</button></div>' +
      '</div></div>' +
      sysGroups +
      interfaceGroup() +
      screensGroup();


    bindGroups(box);

    box.querySelectorAll('[data-align]').forEach(function (b) {
      b.onclick = function () { alignSelected(b.dataset.align); };
    });
    var dgBtn = box.querySelector('#pe-del-grp');
    if (dgBtn) dgBtn.onclick = deleteSel;

    var os = box.querySelector('#pe-owner-sel');
    if (os) os.onclick = function () { var host = el.closest(SCREEN_SEL); if (host) { select(host); toast('ok', 'Выделен ' + kindLabel(kindOf(host)) + ' ' + screenId(host)); } };
    var oc = box.querySelector('#pe-owner-copy');
    if (oc) oc.onclick = function () { var host = el.closest(SCREEN_SEL); copyText(screenJoin(host), 'join экрана скопирован'); };
    var orx = box.querySelector('#pe-owner-rx');
    if (orx) orx.onclick = function () { var host = el.closest(SCREEN_SEL); copyText(rxCommandFor(host), 'RX-команда скопирована'); };
    var srx = box.querySelector('#pe-scr-rx');
    if (srx) srx.onclick = function () { copyText(rxCommandFor(el), 'RX-команда скопирована'); };
    var sfid = box.querySelector('#pe-scr-fromid');
    if (sfid) sfid.onclick = function () {
      var v = joinFromId(el);
      if (!v || !validJoin(v)) { toast('err', 'Не удалось вывести join из ID'); return; }
      snapshot(); writeRole(el, 'digital', v); softRebind(); renderAll(); toast('ok', 'D ' + v);
    };

    box.querySelectorAll('[data-role-join]').forEach(function (inp) {
      var commit = function () {
        var role = inp.dataset.roleJoin, targetEl = roleTarget(role), v = inp.value.trim();
        if (v && !validJoin(v)) { inp.classList.add('bad'); toast('err', 'Недопустимый join: ' + v); return; }
        inp.classList.remove('bad');
        var before = readRole(targetEl, role);
        if (before.main && before.main.value === v && before.main.attr === ROLE_BY_KEY[role].canon && !before.extra.length) return;
        snapshot(); writeRole(targetEl, role, v); rebindChanged([targetEl]); renderAll(); placeOv();
        toast('ok', ROLE_BY_KEY[role].label + ' = ' + (v || '—'));
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } };
    });
    box.querySelectorAll('[data-role-alloc]').forEach(function (b) {
      b.onclick = function () {
        var role = b.dataset.roleAlloc, targetEl = roleTarget(role), cur = readRole(targetEl, role);
        var seed = cur.main ? cur.main.value : (isScreenEl(el) && role === 'digital' ? joinFromId(el) : suggestName(el, role));
        var v = nextFree(seed, usedSet(), new Set());
        snapshot(); writeRole(targetEl, role, v); rebindChanged([targetEl]); renderAll(); toast('ok', ROLE_BY_KEY[role].label + ' = ' + v);
      };
    });
    box.querySelectorAll('[data-role-copy]').forEach(function (b) {
      b.onclick = function () { var i = readRole(roleTarget(b.dataset.roleCopy), b.dataset.roleCopy); copyText(i.main ? i.main.value : '', 'join скопирован'); };
    });
    box.querySelectorAll('[data-role-clear]').forEach(function (b) {
      b.onclick = function () { var targetEl = roleTarget(b.dataset.roleClear); snapshot(); writeRole(targetEl, b.dataset.roleClear, ''); rebindChanged([targetEl]); renderAll(); toast('info', 'Join убран'); };
    });

    var vtest = box.querySelector('[data-role-vis-test]');
    if (vtest) vtest.onclick = function () {
      snapshot();
      var nextShow = el.classList.contains('hidden');
      if (window.AVVisibility) window.AVVisibility.apply(el, nextShow ? 1 : 0);
      else {
        el.classList.toggle('hidden', !nextShow);
        el.toggleAttribute('data-vis-hidden', !nextShow);
      }
      placeOv(); renderProps(); paintBadges();
      toast('info', nextShow ? 'Видимость: 1 (показан)' : 'Видимость: 0 (скрыт)');
    };




    function ensureTextSpan(t) {
      if (!t) return null;
      if (t.node.nodeType === 1) return t.node;
      var p = t.node.parentElement;
      if (p && p.childNodes.length === 1 && !p.children.length && !isScreenEl(p)) return p;
      var sp = document.createElement('span');
      sp.textContent = t.node.textContent;
      t.node.replaceWith(sp);
      t.node = sp;
      return sp;
    }

    box.querySelectorAll('[data-text]').forEach(function (inp) {
      var commit = function () {
        var t = PE.textNodes[+inp.dataset.text];
        var ownerEl = t && (t.node.nodeType === 3 ? t.node.parentElement : t.node);
        if (!t || !ownerEl || !document.contains(ownerEl) || readText(t) === inp.value) return;
        snapshot(); t.node.textContent = inp.value;
        if (ownerEl.hasAttribute && ownerEl.hasAttribute('data-pe-init-text')) {
          ownerEl.setAttribute('data-pe-init-text', inp.value);
        }
        var host2 = labelHost(el, t);
        if (host2) {
          var st = readStates(host2.btn);
          if (st[host2.idx]) { st[host2.idx].label = inp.value; host2.btn.setAttribute('data-states', JSON.stringify(st)); }
        } else if (ownerEl.hasAttribute && ownerEl.hasAttribute(LOCK_ATTR)) {
          ownerEl.setAttribute(LOCK_ATTR, inp.value);
        }
        if (window.AVStates) window.AVStates.refresh();
        placeOv(); renderProps(); renderStates(); renderCode(); paintBadges();
        toast('ok', t.cap + ' обновлён');
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } };
    });

    box.querySelectorAll('[data-text-sjoin]').forEach(function (inp) {
      var commit = function () {
        var t = PE.textNodes[+inp.dataset.textSjoin], v = inp.value.trim();
        if (v && !validJoin(v)) { inp.classList.add('bad'); toast('err', 'Недопустимый join: ' + v); return; }
        inp.classList.remove('bad');
        snapshot();
        var target = ensureTextSpan(t);
        if (!target) return;
        if (v) target.removeAttribute(LOCK_ATTR);
        writeRole(target, 'text', v);
        softRebind(); renderAll(); placeOv();
        toast('ok', v ? ('String join = ' + v) : 'Надпись сделана статичной');
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } };
    });

    box.querySelectorAll('[data-text-salloc]').forEach(function (b) {
      b.onclick = function () {
        var t = PE.textNodes[+b.dataset.textSalloc];
        snapshot();
        var target = ensureTextSpan(t);
        if (!target) return;
        target.removeAttribute(LOCK_ATTR);
        var cur = readRole(target, 'text');
        var seed = cur.main ? cur.main.value : suggestName(target, 'text');
        var v = nextFree(seed, usedSet(), new Set());
        writeRole(target, 'text', v);
        softRebind(); renderAll(); placeOv();
        toast('ok', 'String join = ' + v);
      };
    });

    box.querySelectorAll('[data-text-sclear]').forEach(function (b) {
      b.onclick = function () {
        var t = PE.textNodes[+b.dataset.textSclear];
        var target = t && (t.node.nodeType === 3 ? t.node.parentElement : t.node);
        if (!target) return;
        snapshot();
        writeRole(target, 'text', '');
        softRebind(); renderAll(); placeOv();
        toast('info', 'String join убран (надпись статична)');
      };
    });


    var setTxtStyle = function (idx, fn) {
      var t = PE.textNodes[idx];
      snapshot();
      var target = ensureTextSpan(t);
      if (!target) return;
      fn(target);
      renderProps(); renderCode(); placeOv();
    };

    box.querySelectorAll('[data-txt-sz]').forEach(function (inp) {
      var commit = function () {
        var val = parseInt(inp.value, 10);
        if (isNaN(val) || val < 8 || val > 120) return;
        setTxtStyle(+inp.dataset.txtSz, function (el) { el.style.fontSize = val + 'px'; });
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } };
    });

    box.querySelectorAll('[data-txt-sz-step]').forEach(function (btn) {
      btn.onclick = function (e) {
        var idx = +btn.dataset.txtSzStep;
        var step = (e.shiftKey ? 4 : 1) * (+btn.dataset.delta || 1);
        setTxtStyle(idx, function (el) {
          var cur = parseInt(el.style.fontSize, 10) || Math.round(parseFloat(getComputedStyle(el).fontSize)) || 14;
          el.style.fontSize = Math.max(8, Math.min(120, cur + step)) + 'px';
        });
      };
    });

    box.querySelectorAll('[data-txt-bold]').forEach(function (btn) {
      btn.onclick = function () {
        setTxtStyle(+btn.dataset.txtBold, function (el) {
          var cur = parseInt(getComputedStyle(el).fontWeight, 10) || 400;
          el.style.fontWeight = cur >= 700 ? '500' : '700';
        });
      };
    });

    box.querySelectorAll('[data-txt-mono]').forEach(function (btn) {
      btn.onclick = function () {
        setTxtStyle(+btn.dataset.txtMono, function (el) {
          var isM = /mono/i.test(el.style.fontFamily || '');
          if (isM) el.style.removeProperty('font-family');
          else el.style.fontFamily = '"JetBrains Mono", ui-monospace, Consolas, monospace';
        });
      };
    });

    box.querySelectorAll('[data-txt-cpick]').forEach(function (pk) {
      pk.oninput = function () {
        var t = PE.textNodes[+pk.dataset.txtCpick];
        var owner = t && (t.node.nodeType === 3 ? t.node.parentElement : t.node);
        if (owner && !isScreenEl(owner)) owner.style.color = pk.value;
      };
      pk.onchange = function () {
        setTxtStyle(+pk.dataset.txtCpick, function (el) { el.style.color = pk.value; });
      };
    });

    box.querySelectorAll('[data-txt-cclear]').forEach(function (btn) {
      btn.onclick = function () {
        setTxtStyle(+btn.dataset.txtCclear, function (el) { el.style.removeProperty('color'); });
      };
    });



    var tadd = box.querySelector('#pe-text-add');
    if (tadd) tadd.onclick = function () {
      snapshot();
      var textHost = (el.closest && el.closest('svg')) ? (el.closest('svg').parentElement || el) : el;
      var sp = document.createElement('span');
      if (!textHost.querySelector('[data-role="label"]') && textHost.hasAttribute('data-states')) { sp.setAttribute('data-role', 'label'); sp.className = 'av-label'; }
      else sp.className = 'av-sub';
      sp.textContent = 'Новая надпись';
      textHost.appendChild(sp);
      if (textHost !== el) select(textHost);
      softRebind(); renderAll(); placeOv();
    };

    box.querySelectorAll('[data-drow]').forEach(function (row) {
      var k = row.dataset.drow;
      row.querySelector('[data-dval]').onchange = function (e) {
        snapshot(); var v = e.target.value.trim();
        if (v) el.setAttribute(k, v); else el.removeAttribute(k);
        if (BIND_TIME_ATTRS.indexOf(k) >= 0) rebindChanged([el]); else softRebind();
        renderCode(); placeOv();
      };
      row.querySelector('[data-ddel]').onclick = function () {
        snapshot(); el.removeAttribute(k);
        if (BIND_TIME_ATTRS.indexOf(k) >= 0) rebindChanged([el]); else softRebind();
        renderProps(); renderCode();
      };
    });
    var dadd = box.querySelector('#pe-dadd');
    if (dadd) dadd.onclick = function () {
      var nb = box.querySelector('#pe-dnew'), vb = box.querySelector('#pe-dnewv');
      var k = nb.value.trim().toLowerCase();
      if (k && !/^data-/.test(k)) k = 'data-' + k;
      if (!/^data-[a-z0-9][a-z0-9-]*$/.test(k) || /^data-(pe|av|gjs)-/.test(k)) { nb.classList.add('bad'); toast('err', 'Имя: data-имя, латиница и дефис'); return; }
      nb.classList.remove('bad'); snapshot(); el.setAttribute(k, vb.value.trim());
      if (BIND_TIME_ATTRS.indexOf(k) >= 0) rebindChanged([el]); else softRebind();
      renderProps(); renderCode();
    };
    box.querySelectorAll('[data-attr]').forEach(function (inp) {
      inp.onchange = function () {
        snapshot(); var k = inp.dataset.attr, v = inp.value.trim();
        if (v) el.setAttribute(k, v); else el.removeAttribute(k);
        if (BIND_TIME_ATTRS.indexOf(k) >= 0) rebindChanged([el]); else softRebind();
        renderAll(); placeOv();
      };
    });
    var pos = box.querySelector('#pe-pos');
    pos.onchange = function () {
      snapshot();
      if (pos.value !== 'static' && cs.position === 'static') { el.style.left = el.offsetLeft + 'px'; el.style.top = el.offsetTop + 'px'; }
      el.style.position = pos.value; placeOv(); renderProps();
    };


    ['pe-w', 'pe-h', 'pe-l', 'pe-t'].forEach(function (id) {
      var i = box.querySelector('#' + id);
      i.onchange = function () {
        snapshot();
        var map = { 'pe-w': 'width', 'pe-h': 'height', 'pe-l': 'left', 'pe-t': 'top' }, v = i.value.trim();
        if (v) el.style[map[id]] = /^-?\d+(\.\d+)?$/.test(v) ? v + 'px' : v; else el.style.removeProperty(map[id]);
        el.style.boxSizing = 'border-box';
        if (id === 'pe-h' && el.classList.contains('vslider-wrap')) el.style.setProperty('--vlen', Math.max(40, el.clientHeight) + 'px');
        placeOv();
      };
    });
    box.querySelector('#pe-lock').onclick = function () {
      snapshot();
      el.style.boxSizing = 'border-box'; el.style.width = el.offsetWidth + 'px'; el.style.height = el.offsetHeight + 'px'; el.style.flexShrink = '0';
      if (el.classList.contains('vslider-wrap')) el.style.setProperty('--vlen', Math.max(40, el.clientHeight) + 'px');
      if (cs.position === 'absolute' || cs.position === 'fixed') { el.style.left = el.offsetLeft + 'px'; el.style.top = el.offsetTop + 'px'; }
      placeOv(); renderProps();
    };

    box.querySelector('#pe-unlock').onclick = function () {
      snapshot();
      ['width', 'height', 'left', 'top', 'position', 'flex-shrink', 'box-sizing'].forEach(function (p) { el.style.removeProperty(p); });
      placeOv(); renderProps();
    };
    box.querySelector('#pe-detach2').onclick = detachFromFlow;


    var applyZIndex = function (modeOrVal) {
      snapshot();
      var targets = getGroupTargets();
      targets.forEach(function (tEl) {
        var csT = getComputedStyle(tEl);
        if (csT.position === 'static') tEl.style.position = 'relative';
        var curZ = parseInt(tEl.style.zIndex || csT.zIndex, 10);
        if (isNaN(curZ)) curZ = 0;

        if (modeOrVal === 'up') tEl.style.zIndex = String(curZ + 1);
        else if (modeOrVal === 'down') tEl.style.zIndex = String(Math.max(0, curZ - 1));
        else if (modeOrVal === '') { tEl.style.removeProperty('z-index'); }
        else if (/^-?\d+$/.test(modeOrVal)) tEl.style.zIndex = modeOrVal;
      });
      placeOv(); renderProps(); renderCode();
    };

    var zInp = box.querySelector('#pe-z');
    if (zInp) {
      zInp.onchange = function () { applyZIndex(zInp.value.trim()); };
      zInp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); applyZIndex(zInp.value.trim()); zInp.blur(); } };
    }
    var zUp = box.querySelector('#pe-z-up');
    if (zUp) zUp.onclick = function () { applyZIndex('up'); };
    var zDown = box.querySelector('#pe-z-down');
    if (zDown) zDown.onclick = function () { applyZIndex('down'); };



    // Вспомогательная функция: возвращает все выделенные элементы (или один текущий)
    var getGroupTargets = function () {
      var list = PE.sels.filter(function (n) { return n && !isScreenEl(n) && document.contains(n); });
      return list.length ? list : [el];
    };

    [['pe-pad', 'padding'], ['pe-gap', 'gap'], ['pe-rad', 'borderRadius'], ['pe-brd', 'border']].forEach(function (pair) {
      var inp = box.querySelector('#' + pair[0]);
      if (!inp) return;
      var commit = function () {
        snapshot();
        var v = inp.value.trim();
        var cssProp = pair[1].replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); });
        var targets = getGroupTargets();
        targets.forEach(function (tEl) {
          if (v) tEl.style[pair[1]] = /^-?\d+(\.\d+)?$/.test(v) ? v + 'px' : v;
          else tEl.style.removeProperty(cssProp);
        });
        placeOv(); renderProps(); renderCode();
        if (targets.length > 1) toast('ok', 'Применено к группе: ' + targets.length + ' эл.');
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } };
    });

    box.querySelectorAll('[data-st-jc]').forEach(function (btn) {
      btn.onclick = function () {
        snapshot();
        var val = btn.dataset.stJc;
        var targets = getGroupTargets();
        targets.forEach(function (tEl) {
          if (getComputedStyle(tEl).display.indexOf('flex') === -1) tEl.style.display = 'flex';
          tEl.style.justifyContent = val;
          tEl.style.textAlign = val === 'flex-start' ? 'left' : (val === 'flex-end' ? 'right' : 'center');
        });
        placeOv(); renderProps(); renderCode();
        if (targets.length > 1) toast('ok', 'Выравнивание применено: ' + targets.length + ' эл.');
      };
    });

    box.querySelectorAll('[data-st-ta]').forEach(function (btn) {
      btn.onclick = function () {
        snapshot();
        var targets = getGroupTargets();
        targets.forEach(function (tEl) { tEl.style.textAlign = btn.dataset.stTa; });
        placeOv(); renderProps(); renderCode();
      };
    });

    box.querySelectorAll('[data-st-preset]').forEach(function (btn) {
      btn.onclick = function () {
        snapshot();
        var targets = getGroupTargets();
        targets.forEach(function (tEl) {
          ['padding', 'gap', 'border-radius', 'border', 'justify-content', 'text-align'].forEach(function (p) { tEl.style.removeProperty(p); });
        });
        toast('info', 'Стили оформления сброшены' + (targets.length > 1 ? ' (' + targets.length + ' эл.)' : ''));
        placeOv(); renderProps(); renderCode();
      };
    });

    var stCopyBtn = box.querySelector('#pe-st-copy');
    if (stCopyBtn) stCopyBtn.onclick = copyElementStyle;
    var stPasteBtn = box.querySelector('#pe-st-paste');
    if (stPasteBtn) stPasteBtn.onclick = pasteElementStyle;

    box.querySelector('#pe-dup').onclick = duplicateSel;
    box.querySelector('#pe-del').onclick = deleteSel;

    var applyBtnColor = function (prop, val) {
      snapshot();
      var targets = getGroupTargets().filter(pressable);
      if (!targets.length) targets = [el];
      targets.forEach(function (tEl) {
        if (val) {
          ensureBtnColorStyle();
          tEl.style.setProperty(prop, val);
        } else {
          tEl.style.removeProperty(prop);
        }
      });
      renderProps();
      renderCode();
      placeOv();
    };

    box.querySelectorAll('[data-btn-pick]').forEach(function (pk) {
      pk.oninput = function () {
        ensureBtnColorStyle();
        var targets = getGroupTargets().filter(pressable);
        if (!targets.length) targets = [el];
        targets.forEach(function (tEl) { tEl.style.setProperty(pk.dataset.btnPick, pk.value); });
        var txt = box.querySelector('[data-btn-col="' + pk.dataset.btnPick + '"]');
        if (txt) txt.value = pk.value;
      };
      pk.onchange = function () { applyBtnColor(pk.dataset.btnPick, pk.value); };
    });

    box.querySelectorAll('[data-btn-col]').forEach(function (inp) {
      inp.onchange = function () { applyBtnColor(inp.dataset.btnCol, inp.value.trim()); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); inp.onchange(); inp.blur(); } };
    });
    box.querySelectorAll('[data-btn-clr]').forEach(function (btn) {
      btn.onclick = function () { applyBtnColor(btn.dataset.btnClr, ''); };
    });


    var targetAnEl = resolveAnalogTarget(el) || el;
    var isRangeEl = targetAnEl.tagName === 'INPUT' && targetAnEl.type === 'range';
    var syncAnalogPreview = function () {
      softRebind();
      var j = (targetAnEl.getAttribute('data-join-analog') || targetAnEl.getAttribute('data-meter-for') || targetAnEl.getAttribute('data-readout-for') || targetAnEl.getAttribute('data-step-for') || '').trim();
      if (j && window.Panel && typeof window.Panel.setAnalog === 'function') {
        var defMin = targetAnEl.hasAttribute('data-min') && targetAnEl.getAttribute('data-min').trim() !== ''
          ? Number(targetAnEl.getAttribute('data-min'))
          : 0;
        var cur = isRangeEl
          ? Number(targetAnEl.value)
          : (window.Panel.state.analogRaw[j] != null ? window.Panel.state.analogRaw[j] : defMin);
        window.Panel.setAnalog(j, cur);
      }
      renderProps();
      renderCode();
    };

    box.querySelectorAll('[data-an-prop]').forEach(function (inp) {
      var commit = function () {
        var prop = inp.dataset.anProp;
        var raw = inp.value.trim().replace('−', '-');
        snapshot();

        if (prop === 'min' || prop === 'max') {
          var attr = isRangeEl ? prop : ('data-' + prop);
          if (raw === '') {
            targetAnEl.removeAttribute(attr);
          } else {
            var num = Number(raw);
            if (isNaN(num) || num < -65535 || num > 65535) {
              inp.classList.add('bad');
              toast('err', 'Допустимый предел: от -65535 до 65535');
              return;
            }
            inp.classList.remove('bad');
            targetAnEl.setAttribute(attr, String(num));
            if (isRangeEl) {
              var cMin = targetAnEl.hasAttribute('min') ? Number(targetAnEl.min) : 0;
              var cMax = targetAnEl.hasAttribute('max') ? Number(targetAnEl.max) : 100;
              if (Number(targetAnEl.value) < cMin) targetAnEl.value = String(cMin);
              if (Number(targetAnEl.value) > cMax) targetAnEl.value = String(cMax);
            }
          }
        }

        else if (prop === 'step') {
          var sAttr = isRangeEl ? 'step' : 'data-step';
          if (raw === '') {
            el.removeAttribute(sAttr);
          } else {
            var sNum = Number(raw);
            if (isNaN(sNum) || sNum === 0 || Math.abs(sNum) > 65535) {
              inp.classList.add('bad');
              toast('err', 'Некорректный шаг');
              return;
            }
            inp.classList.remove('bad');
            el.setAttribute(sAttr, String(sNum));
          }
        } else if (prop === 'precision') {
          if (raw === '') el.removeAttribute('data-precision');
          else el.setAttribute('data-precision', String(Math.max(0, Math.min(4, parseInt(raw, 10) || 0))));
        } else if (prop === 'suffix') {
          if (raw === '') el.removeAttribute('data-suffix');
          else el.setAttribute('data-suffix', inp.value);
        }



        else if (prop === 'repeat-delay') {
          if (raw === '') {
            el.removeAttribute('data-repeat-delay');
          } else {
            var dNum = parseInt(raw, 10);
            if (isNaN(dNum) || dNum < 0 || dNum > 10000) {
              inp.classList.add('bad');
              toast('err', 'Задержка должна быть от 0 до 10000 мс');
              return;
            }
            inp.classList.remove('bad');
            el.setAttribute('data-repeat-delay', String(dNum));
          }
        } else if (prop === 'repeat-rate') {
          if (raw === '') {
            el.removeAttribute('data-repeat-rate');
          } else {
            var rNum = parseInt(raw, 10);
            if (isNaN(rNum) || rNum < 20 || rNum > 5000) {
              inp.classList.add('bad');
              toast('err', 'Интервал должен быть от 20 до 5000 мс');
              return;
            }
            inp.classList.remove('bad');
            el.setAttribute('data-repeat-rate', String(rNum));
          }
        }


        syncAnalogPreview();
        toast('ok', 'Параметр обновлён');
      };
      inp.onchange = commit;
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } };
    });

    box.querySelectorAll('[data-an-preset]').forEach(function (btn) {
      btn.onclick = function () {
        var presets = {
          pct: { min: 0, max: 100, step: 1, val: 50, suf: '%', prec: '' },
          db: { min: -80, max: 12, step: 1, val: -12, suf: ' dB', prec: '' },
          crestron: { min: 0, max: 65535, step: 100, val: 32768, suf: '', prec: '' },
          volt: { min: 0, max: 300, step: 1, val: 220, suf: ' V', prec: '' }
        };

        var p = presets[btn.dataset.anPreset];
        if (!p) return;
        snapshot();
        if (isRangeEl) {
          targetAnEl.setAttribute('min', String(p.min));
          targetAnEl.setAttribute('max', String(p.max));
          targetAnEl.setAttribute('step', String(p.step));
          targetAnEl.value = String(p.val);
          targetAnEl.setAttribute('value', String(p.val));
        } else {
          targetAnEl.setAttribute('data-min', String(p.min));
          targetAnEl.setAttribute('data-max', String(p.max));
          if (targetAnEl.hasAttribute('data-readout-for')) {
            if (p.suf) targetAnEl.setAttribute('data-suffix', p.suf);
            else targetAnEl.removeAttribute('data-suffix');
            if (p.prec) targetAnEl.setAttribute('data-precision', p.prec);
            else targetAnEl.removeAttribute('data-precision');
          }
        }
        syncAnalogPreview();
        toast('ok', 'Применён пресет ' + p.min + '..' + p.max + (p.suf ? ' (' + p.suf.trim() + ')' : ''));
      };
    });

    box.querySelectorAll('[data-step-preset]').forEach(function (btn) {
      btn.onclick = function () {
        var val = btn.dataset.stepPreset;
        snapshot();
        el.setAttribute('data-step', val);
        var lbl = el.querySelector('span');
        var disp = Number(val) > 0 ? ('+' + val) : val.replace('-', '−');
        if (lbl && !lbl.hasAttribute('data-join-string')) lbl.textContent = disp;
        else if (!el.children.length) el.textContent = disp;
        syncAnalogPreview();
        toast('ok', 'Шаг кнопки: ' + disp);
      };
    });





    box.querySelectorAll('[data-btn-preset]').forEach(function (btn) {
      btn.onclick = function () {
        var p = btn.dataset.btnPreset;
        snapshot();
        var targets = getGroupTargets().filter(pressable);
        if (!targets.length) targets = [el];
        targets.forEach(function (tEl) {
          if (p === 'clear') {
            tEl.style.removeProperty('--btn-idle');
            tEl.style.removeProperty('--btn-active');
          } else {
            ensureBtnColorStyle();
            if (p === 'green-red') {
              tEl.style.setProperty('--btn-idle', '#34D399');
              tEl.style.setProperty('--btn-active', '#FB4D5D');
            } else if (p === 'amber-green') {
              tEl.style.setProperty('--btn-idle', '#FBBF24');
              tEl.style.setProperty('--btn-active', '#34D399');
            }
          }
        });
        renderProps();
        renderCode();
        placeOv();
        toast('ok', p === 'clear' ? 'Цвета сброшены' : 'Цвета применены (' + targets.length + ' эл.)');
      };
    });

    box.querySelector('#pe-parent').onclick = function () { if (el.parentElement && el.parentElement !== document.body) select(el.parentElement); };


    var icoHost = pressable(el) ? el : ((el.closest && el.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn')) || el);
    var svgNs = 'http://' + 'www.w3.org/2000/svg';

    var icoQ = box.querySelector('#pe-ico-q');
    if (icoQ) icoQ.oninput = function () {
      _icoSearch = icoQ.value;
      var pos = icoQ.selectionStart || _icoSearch.length;
      renderProps();
      var nextQ = box.querySelector('#pe-ico-q');
      if (nextQ) { nextQ.focus(); nextQ.setSelectionRange(pos, pos); }
    };

    var cleanEmptySpansAndWrapText = function (hostEl) {
      Array.from(hostEl.querySelectorAll('span')).forEach(function (sp) {
        if (!sp.textContent.trim() && !sp.children.length && !sp.hasAttribute('data-join-string') && !sp.hasAttribute('data-role')) {
          sp.remove();
        }
      });
      Array.from(hostEl.childNodes).forEach(function (n) {
        if (n.nodeType === 3 && n.textContent.trim()) {
          var sp = document.createElement('span');
          sp.textContent = n.textContent.trim();
          n.replaceWith(sp);
        }
      });
    };

    box.querySelectorAll('[data-ico-pick]').forEach(function (btn) {
      btn.onclick = function () {
        var key = btn.dataset.icoPick;
        var ico = collectAvailableIcons().find(function (x) { return x.key === key; });
        if (!ico) return;
        snapshot();
        var symId = ensureSpriteSymbol(ico);
        var oldImg = icoHost.querySelector('img.av-custom-ico');
        if (oldImg) oldImg.remove();
        cleanEmptySpansAndWrapText(icoHost);
        var svg = findTargetIconEl(icoHost);
        if (!svg) {
          svg = document.createElementNS(svgNs, 'svg');
          svg.setAttribute('class', 'av-icon av-icon-sm');
          svg.style.width = '18px';
          svg.style.height = '18px';
          svg.style.flex = 'none';
          var hostBox = icoHost.querySelector('.av-tile') || icoHost;
          hostBox.prepend(svg);
        }
        svg.removeAttribute('viewBox');
        svg.removeAttribute('stroke');
        svg.removeAttribute('stroke-width');
        svg.removeAttribute('fill');
        svg.innerHTML = '<use href="#' + symId + '"/>';
        if (icoHost.hasAttribute('data-icon-off')) icoHost.setAttribute('data-icon-off', '#' + symId);
        if (el !== icoHost) select(icoHost);
        softRebind(); renderProps(); renderCode(); placeOv();
        toast('ok', 'Иконка: ' + symId);
      };
    });

    var icoFile = box.querySelector('#pe-ico-file');
    if (icoFile) icoFile.onclick = function () {
      pickFile('image/svg+xml,image/png,image/jpeg,image/webp', function (raw) {
        snapshot();
        var oldSvg = findTargetIconEl(icoHost);
        var oldImg = icoHost.querySelector('img.av-custom-ico');
        var hostBox = icoHost.querySelector('.av-tile') || icoHost;
        cleanEmptySpansAndWrapText(icoHost);
        if (/^data:image\/svg\+xml/i.test(raw)) {
          try {
            var b64 = raw.split(',')[1] || '';
            var svgTxt = decodeURIComponent(escape(atob(b64)));
            var w = document.createElement('div');
            w.innerHTML = svgTxt.trim();
            var parsed = w.querySelector('svg');
            if (parsed) {
              parsed.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
              parsed.removeAttribute('id');
              parsed.setAttribute('class', 'av-icon av-icon-sm');
              parsed.style.width = '18px';
              parsed.style.height = '18px';
              parsed.style.flex = 'none';
              if (oldImg) oldImg.remove();
              if (oldSvg) oldSvg.replaceWith(parsed);
              else hostBox.prepend(parsed);
              if (el !== icoHost) select(icoHost);
              renderProps(); renderCode(); placeOv();
              toast('ok', 'SVG-иконка загружена');
              return;
            }
          } catch (e) { }
        }
        if (oldSvg) oldSvg.remove();
        var img = oldImg || document.createElement('img');
        img.className = 'av-custom-ico';
        img.alt = '';
        img.src = raw;
        img.style.cssText = 'width:20px;height:20px;object-fit:contain;flex:none';
        if (!oldImg) hostBox.prepend(img);
        if (el !== icoHost) select(icoHost);
        renderProps(); renderCode(); placeOv();
        toast('ok', 'Изображение загружено');
      }, true);
    };

    var icoDel = box.querySelector('#pe-ico-del');
    if (icoDel) icoDel.onclick = function () {
      snapshot();
      var svg = findTargetIconEl(icoHost);
      var img = icoHost.querySelector('img.av-custom-ico');
      if (svg) svg.remove();
      if (img) img.remove();
      if (el !== icoHost) select(icoHost);
      renderProps(); renderCode(); placeOv();
      toast('info', 'Иконка удалена');
    };

    box.querySelectorAll('[data-ico-sz]').forEach(function (btn) {
      btn.onclick = function () {
        var sz = btn.dataset.icoSz;
        var pxMap = { sm: '18px', md: '24px', lg: '32px', xl: '44px' };
        snapshot();
        var targets = getGroupTargets();
        targets.forEach(function (tEl) {
          var host = pressable(tEl) ? tEl : ((tEl.closest && tEl.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn')) || tEl);
          var svg = findTargetIconEl(host);
          var img = host.querySelector('img.av-custom-ico');
          if (svg) {
            svg.classList.remove('av-icon-sm', 'av-icon-lg', 'av-icon-xl');
            svg.classList.add('av-icon');
            if (sz !== 'md') svg.classList.add('av-icon-' + sz);
            svg.style.width = pxMap[sz];
            svg.style.height = pxMap[sz];
          }
          if (img) { img.style.width = pxMap[sz]; img.style.height = pxMap[sz]; }
        });
        renderProps(); renderCode(); placeOv();
      };
    });

    var applyIcoColor = function (val) {
      snapshot();
      var targets = getGroupTargets();
      targets.forEach(function (tEl) {
        var host = pressable(tEl) ? tEl : ((tEl.closest && tEl.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn')) || tEl);
        var svg = findTargetIconEl(host);
        var img = host.querySelector('img.av-custom-ico');
        if (svg) { if (val) svg.style.color = val; else svg.style.removeProperty('color'); }
        if (img) { if (val) img.style.color = val; else img.style.removeProperty('color'); }
      });
      renderProps(); renderCode(); placeOv();
    };

    var icoCpick = box.querySelector('#pe-ico-cpick');
    if (icoCpick) {
      icoCpick.oninput = function () {
        getGroupTargets().forEach(function (tEl) {
          var host = pressable(tEl) ? tEl : ((tEl.closest && tEl.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn')) || tEl);
          var svg = findTargetIconEl(host);
          if (svg) svg.style.color = icoCpick.value;
        });
        var txt = box.querySelector('#pe-ico-col');
        if (txt) txt.value = icoCpick.value;
      };
      icoCpick.onchange = function () { applyIcoColor(icoCpick.value); };
    }
    var icoCol = box.querySelector('#pe-ico-col');
    if (icoCol) {
      icoCol.onchange = function () { applyIcoColor(icoCol.value.trim()); };
      icoCol.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); icoCol.onchange(); icoCol.blur(); } };
    }
    var icoCclr = box.querySelector('#pe-ico-cclear');
    if (icoCclr) icoCclr.onclick = function () { applyIcoColor(''); };


  }
  function suggestName(el, role) {
    var scr = el.closest(SCREEN_SEL);
    var scope = scr ? (screenId(scr) || 'panel') : 'panel';
    scope = String(scope).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'panel';
    var lab = ((el.querySelector('[data-role="label"]') || el).textContent || '').trim().toLowerCase();
    var slug = lab.replace(/[^a-zа-я0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 18);
    var tr = { 'микрофон': 'mic', 'камера': 'cam', 'звук': 'snd', 'громкость': 'lvl', 'вкл': 'on', 'выкл': 'off', 'источник': 'src', 'экран': 'scr', 'ракурс': 'preset', 'поддержка': 'support', 'питание': 'power' };
    Object.keys(tr).forEach(function (k) { slug = slug.replace(new RegExp(k, 'g'), tr[k]); });
    slug = slug.replace(/[^a-z0-9_]/g, '') || role;
    return scope + '_' + slug + '_' + role;
  }
  function detachFromFlow() {
    var el = PE.sel;
    if (!el || isScreenEl(el) || el.matches('[data-panel-root]')) { toast('warn', 'Экран отвязывать нельзя'); return; }
    var parent = el.parentElement; if (!parent) return;
    snapshot();
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    var rEl = el.getBoundingClientRect(), rPar = parent.getBoundingClientRect();
    var scale = PE.scale || parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stage-scale')) || 1;
    lockParentHeight(el);
    el.style.position = 'absolute';
    el.style.left = Math.round((rEl.left - rPar.left) / scale) + 'px';
    el.style.top = Math.round((rEl.top - rPar.top) / scale) + 'px';
    el.style.width = Math.round(rEl.width / scale) + 'px';
    el.style.height = Math.round(rEl.height / scale) + 'px';
    el.style.margin = '0'; el.style.flex = 'none';
    placeOv(); renderProps(); toast('ok', 'Элемент отвязан от потока');
  }


  /* ===================== ВЫРАВНИВАНИЕ И РАСПРЕДЕЛЕНИЕ ГРУППЫ ===================== */
  function alignSelected(mode) {
    var els = PE.sels.filter(function (n) { return n && !isScreenEl(n) && document.contains(n); });
    if (els.length < 2) { toast('warn', 'Выделите минимум 2 элемента (Shift+клик или рамкой)'); return; }
    snapshot();
    var scale = PE.scale || 1;

    // Переводим элементы в position:absolute с сохранением текущей визуальной позиции
    var items = els.map(function (el) {
      var parent = el.parentElement;
      if (parent && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
      var rEl = el.getBoundingClientRect(), rPar = parent.getBoundingClientRect();
      var l = (rEl.left - rPar.left) / scale;
      var t = (rEl.top - rPar.top) / scale;
      var w = rEl.width / scale;
      var h = rEl.height / scale;
      lockParentHeight(el);
      el.style.position = 'absolute';
      el.style.margin = '0';
      el.style.left = Math.round(l) + 'px';
      el.style.top = Math.round(t) + 'px';
      return { el: el, l: l, t: t, r: l + w, b: t + h, w: w, h: h, cx: l + w / 2, cy: t + h / 2 };
    });

    var minL = Math.min.apply(null, items.map(function (i) { return i.l; }));
    var maxR = Math.max.apply(null, items.map(function (i) { return i.r; }));
    var minT = Math.min.apply(null, items.map(function (i) { return i.t; }));
    var maxB = Math.max.apply(null, items.map(function (i) { return i.b; }));
    var midX = (minL + maxR) / 2, midY = (minT + maxB) / 2;

    if (mode === 'left') items.forEach(function (i) { i.el.style.left = Math.round(minL) + 'px'; });
    else if (mode === 'center') items.forEach(function (i) { i.el.style.left = Math.round(midX - i.w / 2) + 'px'; });
    else if (mode === 'right') items.forEach(function (i) { i.el.style.left = Math.round(maxR - i.w) + 'px'; });
    else if (mode === 'top') items.forEach(function (i) { i.el.style.top = Math.round(minT) + 'px'; });
    else if (mode === 'middle') items.forEach(function (i) { i.el.style.top = Math.round(midY - i.h / 2) + 'px'; });
    else if (mode === 'bottom') items.forEach(function (i) { i.el.style.top = Math.round(maxB - i.h) + 'px'; });
    else if (mode === 'dist-h') {
      if (items.length < 3) { toast('warn', 'Для распределения нужно 3+ элемента'); return; }
      items.sort(function (a, b) { return a.l - b.l; });
      var totalW = items.reduce(function (s, i) { return s + i.w; }, 0);
      var gapX = ((maxR - minL) - totalW) / (items.length - 1);
      var curX = minL;
      items.forEach(function (i) { i.el.style.left = Math.round(curX) + 'px'; curX += i.w + gapX; });
    } else if (mode === 'dist-v') {
      if (items.length < 3) { toast('warn', 'Для распределения нужно 3+ элемента'); return; }
      items.sort(function (a, b) { return a.t - b.t; });
      var totalH = items.reduce(function (s, i) { return s + i.h; }, 0);
      var gapY = ((maxB - minT) - totalH) / (items.length - 1);
      var curY = minT;
      items.forEach(function (i) { i.el.style.top = Math.round(curY) + 'px'; curY += i.h + gapY; });
    }
    else if (mode === 'same-w') {
      var targetW = Math.round(items[0].w);
      items.forEach(function (i) {
        i.el.style.boxSizing = 'border-box';
        i.el.style.width = targetW + 'px';
      });
    } else if (mode === 'same-h') {
      var targetH = Math.round(items[0].h);
      items.forEach(function (i) {
        i.el.style.boxSizing = 'border-box';
        i.el.style.height = targetH + 'px';
      });
    }


    placeOv();
    toast('ok', 'Выравнивание применено (' + items.length + ' эл.)');
  }

  function duplicateTabPair(tabBtn) {
    var oldTarget = tabBtn.getAttribute('data-tab-target');
    var scopeSel = tabBtn.getAttribute('data-tab-scope');
    var scope = scopeSel ? document.querySelector(scopeSel) : (tabBtn.closest(SCREEN_SEL) || PE.root || document);
    var srcPanel = scope ? scope.querySelector('[data-tab-panel="' + oldTarget + '"]') : null;
    if (!srcPanel) return null;

    var base = String(oldTarget || 'tab').replace(/[-_]\d+$/, '');
    var sep = String(oldTarget).indexOf('_') >= 0 ? '_' : '-';
    var k = 2;
    while (scope.querySelector('[data-tab-target="' + base + sep + k + '"],[data-tab-panel="' + base + sep + k + '"]')) k++;
    var newTarget = base + sep + k;

    // 1. Клонируем кнопку вкладки
    var btnClone = tabBtn.cloneNode(true);
    try { delete btnClone._bound; } catch (e) { }
    btnClone.removeAttribute('id');
    btnClone.classList.remove('is-current', 'is-active', 'active');
    btnClone.setAttribute('data-tab-target', newTarget);
    if (PE.newJoinsOnCopy) applyMap(btnClone, allocMap(valuesIn(btnClone)));
    canonizeEl(btnClone);

    // 2. Клонируем связанную панель вкладки со всеми контролами
    syncLiveFields(srcPanel);
    var panelClone = srcPanel.cloneNode(true);
    try { delete panelClone._bound; } catch (e) { }
    panelClone.querySelectorAll('*').forEach(function (n) { try { delete n._bound; } catch (e) { } });
    panelClone.removeAttribute('id');
    panelClone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    panelClone.setAttribute('data-tab-panel', newTarget);
    panelClone.classList.add('hidden');
    var moved = PE.newJoinsOnCopy ? applyMap(panelClone, allocMap(valuesIn(panelClone))) : 0;
    canonizeEl(panelClone);
    panelClone.querySelectorAll('*').forEach(canonizeEl);

    tabBtn.after(btnClone);
    srcPanel.after(panelClone);
    return { btn: btnClone, panel: panelClone, target: newTarget, moved: moved };
  }



  function duplicateSel() {
    if (!PE.sels.length) { toast('warn', 'Ничего не выделено'); return; }
    if (PE.sels.length === 1 && isScreenEl(PE.sels[0])) { duplicateScreen(); return; }


    if (PE.sels.length === 1 && PE.sels[0].hasAttribute('data-tab-target')) {
      snapshot();
      var res = duplicateTabPair(PE.sels[0]);
      if (res) {
        PE.sels = [res.btn];
        softRebind();
        // Сразу переключаем вид на новую вкладку, чтобы инженер мог её редактировать
        var prevEdit = PE.on;
        PE.on = false;
        try { res.btn.click(); } catch (e) { }
        PE.on = prevEdit;
        placeOv(); renderAll();
        toast('ok', 'Вкладка «' + res.target + '» скопирована с панелью' + (PE.newJoinsOnCopy ? ' · новых join: ' + res.moved : ''));
        return;
      }
    }



    // Фильтруем вложенных потомков, если выделен их родитель
    var targets = PE.sels.filter(function (el) {
      return el && !isScreenEl(el) && !PE.sels.some(function (p) { return p !== el && p.contains(el); });
    });
    if (!targets.length) return;

    snapshot();
    var clones = [];
    var totalMoved = 0;
    var totalCanon = 0;
    var scale = PE.scale || 1;
    var isGroup = targets.length > 1;

    // Замеряем позиции до изменения DOM (если копируем группу — сразу ставим сдвиг +20px)
    var plans = targets.map(function (el) {
      var cs = getComputedStyle(el);
      var abs = cs.position === 'absolute' || cs.position === 'fixed';
      var parent = el.parentElement;
      var rEl = el.getBoundingClientRect();
      var rPar = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 };
      return {
        el: el,
        abs: abs,
        l: abs ? (parseFloat(el.style.left) || el.offsetLeft) : Math.round((rEl.left - rPar.left) / scale),
        t: abs ? (parseFloat(el.style.top) || el.offsetTop) : Math.round((rEl.top - rPar.top) / scale),
        w: Math.round(rEl.width / scale),
        h: Math.round(rEl.height / scale)
      };
    });

    plans.forEach(function (p) {
      syncLiveFields(p.el);
      var c = p.el.cloneNode(true);

      try { delete c._bound; } catch (e) { }
      c.querySelectorAll('*').forEach(function (n) { try { delete n._bound; } catch (e) { } });

      c.removeAttribute('id');
      c.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });


      // Если копируем целый блок табов [data-tab-box] — выдаём ему уникальный ключ scope и обновляем внутренние стили/кнопки
      var tabBoxes = (c.hasAttribute('data-tab-box') ? [c] : []).concat(Array.from(c.querySelectorAll('[data-tab-box]')));
      tabBoxes.forEach(function (tb) {
        var oldKey = tb.getAttribute('data-tab-box');
        var newKey = 'tb-' + Math.random().toString(36).slice(2, 6);
        tb.setAttribute('data-tab-box', newKey);
        tb.querySelectorAll('[data-tab-scope]').forEach(function (btn) {
          btn.setAttribute('data-tab-scope', "[data-tab-box='" + newKey + "']");
        });
        var st = tb.querySelector('style');
        if (st && oldKey) st.textContent = st.textContent.split(oldKey).join(newKey);
      });


      if (PE.newJoinsOnCopy) {
        var map = allocMap(valuesIn(c));
        totalMoved += applyMap(c, map);
      }

      if (canonizeEl(c)) totalCanon++;
      c.querySelectorAll('*').forEach(function (n) { if (canonizeEl(n)) totalCanon++; });

      // Для группы (или уже абсолютных элементов) сдвигаем копию на +20px, чтобы не перекрывала оригинал
      if (isGroup || p.abs) {
        if (p.el.parentElement && getComputedStyle(p.el.parentElement).position === 'static') {
          p.el.parentElement.style.position = 'relative';
        }
        lockParentHeight(p.el);
        c.style.position = 'absolute';
        c.style.left = (p.l + 20) + 'px';
        c.style.top = (p.t + 20) + 'px';
        if (!p.abs) {
          c.style.width = p.w + 'px';
          c.style.height = p.h + 'px';
          c.style.margin = '0';
        }
      }

      p.el.after(c);
      clones.push(c);
    });

    PE.sels = clones;
    placeOv();
    softRebind();
    renderAll();

    var modeNote = PE.newJoinsOnCopy ? ('новых join’ов: ' + totalMoved) : 'старые join сохранены';
    toast('ok', 'Скопировано: ' + clones.length + ' эл. · ' + modeNote + (totalCanon ? ' · алиасов снято ' + totalCanon : ''));
  }



  function deleteSel() {
    if (!PE.sels.length) { toast('warn', 'Ничего не выделено'); return; }
    snapshot();
    var count = PE.sels.length;
    var p = PE.sels[0].parentElement;
    var removedPanels = 0;

    PE.sels.forEach(function (el) {
      if (!el || !el.isConnected) return;
      // Если удаляем кнопку вкладки — удаляем и связанную с ней панель [data-tab-panel]
      if (el.hasAttribute('data-tab-target')) {
        var target = el.getAttribute('data-tab-target');
        var scopeSel = el.getAttribute('data-tab-scope');
        var scope = scopeSel ? document.querySelector(scopeSel) : (el.closest(SCREEN_SEL) || PE.root || document);
        var panel = scope ? scope.querySelector('[data-tab-panel="' + target + '"]') : null;
        var wasCurrent = el.classList.contains('is-current');
        el.remove();
        if (panel) { panel.remove(); removedPanels++; }
        // Если удалили активную вкладку — активируем первую оставшуюся
        if (wasCurrent && scope) {
          var firstBtn = scope.querySelector('[data-tab-target]');
          if (firstBtn) {
            var prevEdit = PE.on;
            PE.on = false;
            try { firstBtn.click(); } catch (e) { }
            PE.on = prevEdit;
          }
        }
        return;
      }
      el.remove();
    });


    if (!activeScreen() && screensOfKind('page').length) {
      showScreen(screensOfKind('page')[0], false);
    }

    PE.sels = (count === 1 && p && p !== document.body && document.contains(p)) ? [p] : [];

    PE.textNodes = []; hideOv(); captureBoot(); softRebind(); renderAll();
    toast('info', 'Удалено элементов: ' + count + (removedPanels ? ' (и панелей вкладок: ' + removedPanels + ')' : '') + ' · Ctrl+Z вернёт');
  }


  /* ===================== ПИПЕТКА СТИЛЕЙ (COPY / PASTE STYLE) ===================== */
  var _copiedStyle = null;

  function copyElementStyle() {
    var el = PE.sel;
    if (!el || isScreenEl(el)) { toast('warn', 'Выделите элемент для копирования стиля'); return; }
    var cs = getComputedStyle(el);

    var host = pressable(el) ? el : ((el.closest && el.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn')) || el);
    var svg = findTargetIconEl(host);
    var img = host.querySelector('img.av-custom-ico');
    var icoData = null;
    if (svg) {
      icoData = {
        w: svg.style.width || '',
        h: svg.style.height || '',
        color: svg.style.color || '',
        clsSm: svg.classList.contains('av-icon-sm'),
        clsLg: svg.classList.contains('av-icon-lg'),
        clsXl: svg.classList.contains('av-icon-xl')
      };
    } else if (img) {
      icoData = { w: img.style.width || '', h: img.style.height || '', color: img.style.color || '' };
    }

    var tNodes = textTargets(el);
    var txtEl = tNodes[0] ? (tNodes[0].node.nodeType === 3 ? tNodes[0].node.parentElement : tNodes[0].node) : null;
    var txtData = (txtEl && txtEl !== el && !isScreenEl(txtEl)) ? {
      fontSize: txtEl.style.fontSize || '',
      fontWeight: txtEl.style.fontWeight || '',
      fontFamily: txtEl.style.fontFamily || '',
      color: txtEl.style.color || ''
    } : null;

    _copiedStyle = {
      sourceNote: noteOf(el),
      display: el.style.display || '',
      justifyContent: el.style.justifyContent || cs.justifyContent || '',
      alignItems: el.style.alignItems || '',
      textAlign: el.style.textAlign || cs.textAlign || '',
      padding: el.style.padding || cs.padding || '',
      gap: el.style.gap || (cs.gap === 'normal' ? '' : cs.gap) || '',
      borderRadius: el.style.borderRadius || cs.borderRadius || '',
      border: el.style.border || '',
      background: el.style.background || '',
      color: el.style.color || '',
      fontSize: el.style.fontSize || '',
      fontWeight: el.style.fontWeight || '',
      btnIdle: (el.style.getPropertyValue('--btn-idle') || '').trim(),
      btnActive: (el.style.getPropertyValue('--btn-active') || '').trim(),
      ico: icoData,
      txt: txtData
    };

    renderProps();
    toast('ok', 'Стиль скопирован: ' + _copiedStyle.sourceNote);
  }

  function pasteElementStyle() {
    if (!_copiedStyle) { toast('warn', 'Сначала скопируйте стиль (🖌 Копировать стиль)'); return; }
    var targets = PE.sels.filter(function (n) { return n && !isScreenEl(n) && document.contains(n); });
    if (!targets.length) { toast('warn', 'Выделите целевой элемент или группу'); return; }

    snapshot();
    var st = _copiedStyle;

    targets.forEach(function (tEl) {
      if (st.display) tEl.style.display = st.display;
      else if (st.justifyContent && getComputedStyle(tEl).display.indexOf('flex') === -1) tEl.style.display = 'flex';

      if (st.justifyContent) tEl.style.justifyContent = st.justifyContent;
      if (st.alignItems) tEl.style.alignItems = st.alignItems;
      if (st.textAlign) tEl.style.textAlign = st.textAlign;
      if (st.padding) tEl.style.padding = st.padding;
      if (st.gap) tEl.style.gap = st.gap;
      if (st.borderRadius) tEl.style.borderRadius = st.borderRadius;

      if (st.border) tEl.style.border = st.border;
      else tEl.style.removeProperty('border');

      if (st.background) tEl.style.background = st.background;
      else tEl.style.removeProperty('background');

      if (st.color) tEl.style.color = st.color;
      else tEl.style.removeProperty('color');

      if (st.fontSize) tEl.style.fontSize = st.fontSize;
      if (st.fontWeight) tEl.style.fontWeight = st.fontWeight;

      if (pressable(tEl)) {
        if (st.btnIdle || st.btnActive) ensureBtnColorStyle();
        if (st.btnIdle) tEl.style.setProperty('--btn-idle', st.btnIdle);
        else tEl.style.removeProperty('--btn-idle');

        if (st.btnActive) tEl.style.setProperty('--btn-active', st.btnActive);
        else tEl.style.removeProperty('--btn-active');
      }

      if (st.ico) {
        var host = pressable(tEl) ? tEl : ((tEl.closest && tEl.closest('button, [role="button"], .av-btn, .av-step, .av-nav-item, .av-seg-btn')) || tEl);
        var svg = findTargetIconEl(host);
        var img = host.querySelector('img.av-custom-ico');
        if (svg) {
          svg.classList.remove('av-icon-sm', 'av-icon-lg', 'av-icon-xl');
          svg.classList.add('av-icon');
          if (st.ico.clsSm) svg.classList.add('av-icon-sm');
          if (st.ico.clsLg) svg.classList.add('av-icon-lg');
          if (st.ico.clsXl) svg.classList.add('av-icon-xl');
          if (st.ico.w) svg.style.width = st.ico.w; else svg.style.removeProperty('width');
          if (st.ico.h) svg.style.height = st.ico.h; else svg.style.removeProperty('height');
          if (st.ico.color) svg.style.color = st.ico.color; else svg.style.removeProperty('color');
        }
        if (img) {
          if (st.ico.w) img.style.width = st.ico.w;
          if (st.ico.h) img.style.height = st.ico.h;
          if (st.ico.color) img.style.color = st.ico.color; else img.style.removeProperty('color');
        }
      }

      if (st.txt) {
        var tNodes = textTargets(tEl);
        var txtEl = tNodes[0] ? (tNodes[0].node.nodeType === 3 ? tNodes[0].node.parentElement : tNodes[0].node) : null;
        if (txtEl && txtEl !== tEl && !isScreenEl(txtEl)) {
          if (st.txt.fontSize) txtEl.style.fontSize = st.txt.fontSize;
          if (st.txt.fontWeight) txtEl.style.fontWeight = st.txt.fontWeight;
          if (st.txt.fontFamily) txtEl.style.fontFamily = st.txt.fontFamily;
          if (st.txt.color) txtEl.style.color = st.txt.color;
        }
      }
    });

    placeOv(); renderProps(); renderCode();
    toast('ok', 'Стиль применён (' + targets.length + ' эл.)');
  }




  /* ===================== РЕЕСТР JOIN ===================== */
  function renameJoin(oldV, newV) {
    if (!validJoin(newV)) { toast('err', 'Недопустимое имя: ' + newV); return false; }
    if (registry().has(newV) && newV !== oldV) { toast('err', 'Имя занято: ' + newV); return false; }
    var n = 0, touched = [];
    snapshot();
    panelNodes().forEach(function (el) {
      var hit = false;
      JOIN_ATTRS.forEach(function (a) { if ((el.getAttribute(a) || '').trim() === oldV) { el.setAttribute(a, newV); n++; hit = true; } });
      if (hit) touched.push(el);
    });
    invalidateDiag();
    canonizeAll().forEach(function (el) { if (touched.indexOf(el) < 0) touched.push(el); });
    rebindChanged(touched); renderAll();
    toast('ok', oldV + ' → ' + newV + ' · носителей ' + n);
    return true;
  }
  function buildMigration() {
    var reg = registry(), rows = [], used = usedSet(), reserved = new Set();
    reg.forEach(function (r, v) {
      if (!isNum(v)) return;
      var el = r.els[0], role = Array.from(r.kinds)[0];
      var base = suggestName(el, role).replace(/_(digital|analog|text|ph|state|mute|readout|step|save)$/, '');
      var name = ((PE.migPrefix ? PE.migPrefix + '_' : '') + base + '_' + v).replace(/_+/g, '_').toLowerCase();
      if (!NAME_RE.test(name)) name = 'j_' + name.replace(/[^a-z0-9_]/g, '');
      var cand = name, k = 2;
      while (used.has(cand) || reserved.has(cand)) { cand = name + '_' + k; k++; }
      reserved.add(cand); rows.push({ from: v, to: cand });
    });
    PE.mig = rows; return rows;
  }
  function applyJoinMap(map) {
    var n = 0, touched = [];
    panelNodes().forEach(function (el) {
      var hit = false;
      JOIN_ATTRS.forEach(function (a) { var v = (el.getAttribute(a) || '').trim(); if (v && map.has(v)) { el.setAttribute(a, map.get(v)); n++; hit = true; } });
      if (hit) touched.push(el);
    });
    invalidateDiag();
    canonizeAll().forEach(function (el) { if (touched.indexOf(el) < 0) touched.push(el); });
    rebindChanged(touched);
    return n;
  }
  function renderJoins() {
    var box = $('pe-joins'); if (!box) return;
    var reg = registry(), all = Array.from(reg.values());
    var dg = diagnostics();
    var dupSet = {}; dg.shared.forEach(function (s) { dupSet[s.value] = true; });
    var bad = all.filter(function (r) { return !validJoin(r.value); });
    var num = all.filter(function (r) { return r.family === 'num'; }).length;
    var list = all.filter(function (r) {
      if (PE.jfam !== 'all' && r.family !== PE.jfam) return false;
      if (PE.jkind !== 'all' && !r.kinds.has(PE.jkind)) return false;
      if (PE.jq && r.value.toLowerCase().indexOf(PE.jq.toLowerCase()) < 0) return false;
      return true;
    }).sort(function (a, b) { return a.value.localeCompare(b.value); });
    var kinds = ['all'].concat(ROLES.map(function (r) { return r.key; }));
    box.innerHTML = screensJoinGroup() + diagGroup(false) +
      '<div class="pe-grp"><h4>Реестр <em>' + all.length + ' · чисел ' + num + '</em></h4><div>' +
      '<div class="pe-row"><input class="pe-inp mono wide" id="pe-jq" placeholder="поиск join…" value="' + esc(PE.jq) + '"></div>' +
      '<div class="pe-row"><label>Семья</label><select class="pe-sel" id="pe-jfam">' +
      ['all', 'name', 'num'].map(function (f) { return '<option value="' + f + '"' + (PE.jfam === f ? ' selected' : '') + '>' + (f === 'all' ? 'все' : f === 'name' ? 'именованные' : 'числовые') + '</option>'; }).join('') + '</select></div>' +
      '<div class="pe-row"><label>Роль</label><select class="pe-sel" id="pe-jkind">' +
      kinds.map(function (k) { return '<option value="' + k + '"' + (PE.jkind === k ? ' selected' : '') + '>' + (k === 'all' ? 'все роли' : k) + '</option>'; }).join('') + '</select></div>' +
      (bad.length ? '<div class="pe-stat err">✕ Недопустимых имён: ' + bad.length + '</div>' : '') +
      '</div></div>' +
      '<div class="pe-grp"><h4>Join’ы элементов <em>' + list.length + '</em></h4><div>' +
      (list.length ? list.map(function (r) {
        var hosts = r.els.map(function (e) { var s = e.closest(SCREEN_SEL); return s ? screenId(s) : ''; }).filter(Boolean);
        var uniq = Array.from(new Set(hosts)).slice(0, 2).join(', ');
        var pressCount = r.els.filter(pressable).length;
        var scrCount = r.els.filter(isScreenEl).length;
        return '<div class="pe-jrow' + (validJoin(r.value) ? '' : ' bad') + (dupSet[r.value] ? ' dup' : '') + '" data-v="' + esc(r.value) + '">' +
          '<div class="pe-jhead"><span class="pe-tag ' + r.family + '">' + r.family + '</span>' +
          '<span class="pe-jname">' + esc(r.value) + '</span>' +
          '<span class="pe-kind">' + esc(Array.from(r.kinds).join('/')) + ' · ' + r.els.length +
          (scrCount ? ' · экранов ' + scrCount : '') + (pressCount > 1 ? ' ⚠' + pressCount : '') + '</span></div>' +
          '<div class="pe-kind">' + esc(Array.from(r.attrs).join(', ')) + (uniq ? ' · ' + esc(uniq) : '') + '</div>' +
          '<div class="pe-row"><input class="pe-inp mono wide" data-new value="' + esc(r.value) + '">' +
          '<button class="pe-btn sm pri" data-a="ren">✎</button>' +
          '<button class="pe-btn sm" data-a="copy">⎘</button>' +
          '<button class="pe-btn sm vio" data-a="dup">⧉</button>' +
          '<button class="pe-btn sm" data-a="sel">◎</button></div></div>';
      }).join('') : '<div class="pe-empty">Ничего не найдено</div>') + '</div></div>' +
      '<div class="pe-grp"><h4>Миграция чисел в имена</h4><div>' +
      '<div class="pe-row"><label>Префикс</label><input class="pe-inp mono" id="pe-migp" value="' + esc(PE.migPrefix) + '"></div>' +
      '<div class="pe-row"><button class="pe-btn" id="pe-migbuild" style="flex:1">Построить карту</button>' +
      '<button class="pe-btn pri" id="pe-migapply"' + (PE.mig && PE.mig.length ? '' : ' disabled') + '>Применить</button></div>' +
      (PE.mig && PE.mig.length ? PE.mig.map(function (m, i) {
        return '<div class="pe-row" data-mig="' + i + '"><span class="pe-kind" style="width:38px">' + esc(m.from) + '</span><input class="pe-inp mono wide" data-mto value="' + esc(m.to) + '"></div>';
      }).join('') : '<p class="pe-note">Карта не построена.</p>') +
      '<div class="pe-row"><button class="pe-btn" id="pe-mapexp" style="flex:1">Экспорт карты</button><button class="pe-btn" id="pe-mapimp" style="flex:1">Импорт карты</button></div></div></div>';

    bindGroups(box);
    box.querySelector('#pe-jq').oninput = function (e) { PE.jq = e.target.value; renderJoins(); };
    box.querySelector('#pe-jfam').onchange = function (e) { PE.jfam = e.target.value; renderJoins(); };
    box.querySelector('#pe-jkind').onchange = function (e) { PE.jkind = e.target.value; renderJoins(); };
    box.querySelectorAll('.pe-jrow[data-v]').forEach(function (row) {
      var v = row.dataset.v, rec = reg.get(v);
      row.querySelector('[data-a="ren"]').onclick = function () { renameJoin(v, row.querySelector('[data-new]').value.trim()); };
      row.querySelector('[data-a="copy"]').onclick = function () { copyText(v, 'join скопирован: ' + v); };
      row.querySelector('[data-a="dup"]').onclick = function () { renameJoin(v, nextFree(v, usedSet(), new Set())); };
      row.querySelector('[data-a="sel"]').onclick = function () {
        if (!rec || !rec.els[0]) return;
        var target = rec.els.filter(isScreenEl)[0] || rec.els[0];
        var host = target.closest(SCREEN_SEL);
        if (host && !isOn(host)) showScreen(host);
        if (!PE.on) setEdit(true);
        select(target);
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      };
    });
    box.querySelector('#pe-migp').onchange = function (e) { PE.migPrefix = e.target.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, ''); PE.mig = null; renderJoins(); };
    box.querySelector('#pe-migbuild').onclick = function () { buildMigration(); renderJoins(); toast('info', 'Карта: ' + (PE.mig ? PE.mig.length : 0)); };
    var ap = box.querySelector('#pe-migapply');
    if (ap) ap.onclick = function () {
      var map = new Map(), bad2 = 0;
      box.querySelectorAll('[data-mig]').forEach(function (r) {
        var to = r.querySelector('[data-mto]').value.trim();
        if (!validJoin(to) || isNum(to)) { bad2++; return; }
        map.set(PE.mig[+r.dataset.mig].from, to);
      });
      if (bad2) { toast('err', 'Недопустимых имён: ' + bad2); return; }
      var seen = new Set(), clash = 0;
      map.forEach(function (v) { if (seen.has(v)) clash++; seen.add(v); });
      if (clash) { toast('err', 'Повторы: ' + clash); return; }
      snapshot();
      var n = applyJoinMap(map);
      PE.mig = null; renderAll();
      toast('ok', 'Мигрировано носителей: ' + n);
    };
    box.querySelector('#pe-mapexp').onclick = function () {
      var obj = {}; (PE.mig || []).forEach(function (m) { obj[m.from] = m.to; });
      if (!Object.keys(obj).length) registry().forEach(function (r, v) { obj[v] = v; });
      download(JSON.stringify(obj, null, 2), 'join-map.json', 'application/json');
    };
    box.querySelector('#pe-mapimp').onclick = function () {
      pickFile('.json', function (txt) {
        try {
          var obj = JSON.parse(txt), map = new Map(), bad3 = 0;
          Object.keys(obj).forEach(function (k) { var v = String(obj[k]).trim(); if (!validJoin(v)) { bad3++; return; } map.set(String(k).trim(), v); });
          if (bad3) { toast('err', 'Недопустимых имён: ' + bad3); return; }
          snapshot();
          var n = applyJoinMap(map);
          renderAll(); toast('ok', 'Карта применена · ' + n);
        } catch (e) { toast('err', 'Импорт: ' + e.message); }
      });
    };
    paintStats();
  }

  /* ===================== СОСТОЯНИЯ ===================== */
  var _stPickerIdx = -1;
  var _stPickerQuery = '';

  function readStates(el) { try { return JSON.parse(el.getAttribute('data-states') || '[]'); } catch (e) { return []; } }

  function resolveStateTarget() {
    var el = PE.sel;
    if (!el || !el.isConnected) return { mode: 'create', container: activeScreen() || PE.root };
    if (el.hasAttribute('data-states')) return { mode: 'edit', btn: el };
    if (pressable(el) && !isScreenEl(el)) return { mode: 'edit', btn: el };
    var parentBtn = el.closest && el.closest('button, [role="button"], [data-states], .av-btn, .av-preset, .av-toggle');
    if (parentBtn && !isScreenEl(parentBtn)) return { mode: 'edit', btn: parentBtn };
    if (isScreenEl(el) || !/^(INPUT|IMG|SVG|HR|BR)$/.test(el.tagName)) {
      return { mode: 'create', container: el };
    }
    return { mode: 'create', container: activeScreen() || PE.root };
  }

  function createMultiStateButton(container) {
    var host = container || activeScreen() || PE.root;
    var btn = document.createElement('button');
    btn.type = 'button';
    if (document.querySelector('.av-btn')) btn.className = 'av-btn';
    btn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;gap:10px;min-width:168px;min-height:54px;padding:10px 16px;border-radius:12px;border:1px solid var(--line,#334155);background:var(--surf,#122336);color:var(--text,#E9F1F8);font-size:14px;font-weight:700;cursor:pointer;';

    if (isScreenEl(host) || getComputedStyle(host).position === 'relative' || getComputedStyle(host).position === 'absolute') {
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      btn.style.position = 'absolute';
      btn.style.left = '520px';
      btn.style.top = '320px';
      btn.style.margin = '0';
      btn.style.zIndex = '15';
    }
    host.appendChild(btn);
    return btn;
  }

  function writeStates(el, list) {
    el.setAttribute('data-states', JSON.stringify(list));
    el.setAttribute('data-state-type', 'analog');
    if (!el.getAttribute('data-state-join')) el.setAttribute('data-state-join', nextFree(suggestName(el, 'state'), usedSet(), new Set()));

    var ic = el.querySelector('[data-role="icon"]');
    if (!ic) {
      ic = document.createElement('span');
      ic.setAttribute('data-role', 'icon');
      ic.className = 'av-ico';
      ic.style.cssText = 'width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;flex:none;';
      el.prepend(ic);
    }
    var lb = el.querySelector('[data-role="label"]');
    if (!lb) {
      lb = document.createElement('span');
      lb.setAttribute('data-role', 'label');
      lb.className = 'av-label';
      lb.textContent = el.textContent.trim() || 'Состояние 0';
      Array.from(el.childNodes).forEach(function (n) { if (n !== ic && n.nodeType === 3) n.remove(); });
      el.appendChild(lb);
    }

    ensureStatesRuntime();
    if (window.AVStates) window.AVStates.apply(el, +(el.getAttribute('data-state-index') || 0));
  }

  function renderStateIconDrawer(curSvg) {
    var all = collectAvailableIcons();
    var q = _stPickerQuery.trim().toLowerCase();
    var list = q ? all.filter(function (x) { return x.key.indexOf(q) >= 0; }) : all;
    var cells = list.map(function (it) {
      var active = (curSvg && curSvg.indexOf('data-icon-key="' + it.key + '"') >= 0) ? ' on' : '';
      return '<button type="button" class="pe-ico-cell' + active + '" data-st-ico="' + esc(it.key) + '" title="' + esc(it.key) + '">' +
        '<svg viewBox="' + esc(it.vb) + '">' + it.inner + '</svg></button>';
    }).join('');

    return '<div style="display:flex;flex-direction:column;gap:6px;padding:6px;border-radius:8px;border:1px solid var(--pe-line2);background:var(--pe-bg1)">' +
      '<input class="pe-inp wide" data-st-ico-q value="' + esc(_stPickerQuery) + '" placeholder="поиск: mic, hdmi, pc, light…">' +
      '<div class="pe-ico-grid" style="max-height:132px">' + (cells || '<div class="pe-empty" style="grid-column:1/-1;padding:6px">Не найдено</div>') + '</div>' +
      '</div>';
  }

  function renderStates() {
    var box = $('pe-states'); if (!box) return;
    var target = resolveStateTarget();
    var isCreate = target.mode === 'create';
    var el = isCreate ? null : target.btn;
    var list = el ? readStates(el) : [];
    var containerName = isCreate ? (screenId(target.container) || noteOf(target.container)) : noteOf(el);

    /* 1. Режим создания новой кнопки или преобразования обычной кнопки */
    if (isCreate || !list.length) {
      _stPickerIdx = -1;
      box.innerHTML =
        '<div class="pe-grp"><h4>Кнопка со состояниями <em>' + esc(containerName) + '</em></h4><div>' +
        '<p class="pe-note">' + (isCreate
          ? 'Кнопка будет создана внутри <b>' + esc(containerName) + '</b> и сразу настроена на переключение состояний.'
          : 'Выбранная кнопка будет преобразована в кнопку со состояниями с привязкой к Analog join.') + '</p>' +
        '<div class="pe-row"><label>Количество состояний</label><input class="pe-inp mono" id="pe-n" type="number" min="2" max="8" value="3" style="width:64px"></div>' +
        '<div class="pe-row"><button class="pe-btn pri" id="pe-mk" style="flex:1">' +
        (isCreate ? '＋ Создать кнопку с состояниями' : '✦ Преобразовать в кнопку со состояниями') +
        '</button></div>' +
        '</div></div>';

      box.querySelector('#pe-mk').onclick = function () {
        snapshot();
        var n = Math.max(2, Math.min(8, +box.querySelector('#pe-n').value || 3));
        var btn = isCreate ? createMultiStateButton(target.container) : el;
        var pal = ['#5D7690', '#12B981', '#22D3EE', '#F5A623', '#F0455A', '#8B5CF6', '#3E8BFF', '#22C55E'];
        var next = [];
        for (var i = 0; i < n; i++) next.push({ label: 'Состояние ' + i, color: pal[i] || '#22D3EE' });
        writeStates(btn, next);
        select(btn);
        softRebind();
        renderAll();
        placeOv();
        toast('ok', isCreate ? 'Кнопка с ' + n + ' состояниями создана' : 'Кнопка преобразована (' + n + ' состояний)');
      };
      return;
    }

    /* 2. Режим редактирования существующей многосостоянийной кнопки */
    if (_stPickerIdx >= list.length) _stPickerIdx = -1;

    box.innerHTML =
      '<div class="pe-grp"><h4>Кнопка со состояниями <em>' + list.length + '</em></h4><div>' +
      '<div class="pe-row"><label>Состояний</label>' +
      '<input class="pe-inp mono" id="pe-n" type="number" min="2" max="8" value="' + list.length + '" style="width:56px">' +
      '<button class="pe-btn sm pri" id="pe-mk">Обновить</button>' +
      '<button class="pe-btn sm dgr" id="pe-st-clear" title="Убрать состояния и сделать обычной кнопкой">✕</button>' +
      '</div>' +
      '<div class="pe-row"><label>Analog join</label><input class="pe-inp mono" id="pe-sj" value="' + esc(el.getAttribute('data-state-join') || '') + '"></div>' +
      '<div class="pe-row"><label>Режим клика</label><select class="pe-sel" id="pe-sm"><option value="cycle">cycle (по кругу)</option><option value="set">set (задать значение)</option></select></div>' +
      '<div class="pe-row"><label>Показать</label>' +
      '<input type="range" class="pe-range" id="pe-sim" min="0" max="' + (list.length - 1) + '" value="' + (+(el.getAttribute('data-state-index') || 0)) + '" style="flex:1;width:auto">' +
      '<span class="pe-chip" id="pe-simv"><b>' + (el.getAttribute('data-state-index') || 0) + '</b></span>' +
      '</div>' +
      '</div></div>' +
      list.map(function (st, i) {
        var thumb = st.svg ? st.svg : (st.img ? '<img src="' + esc(st.img) + '" alt="">' : '');
        var pickerOpen = _stPickerIdx === i;
        return '<div class="pe-st" data-i="' + i + '">' +
          '<div class="pe-st-h"><i>' + i + '</i><span>Состояние ' + i + '</span><span class="pe-thumb" data-thumb>' + thumb + '</span></div>' +
          '<div class="pe-row"><label>Подпись</label><input class="pe-inp" data-f="label" value="' + esc(st.label || '') + '"></div>' +
          '<div class="pe-row"><label>Акцент / Фон</label>' +
          '<input type="color" data-f="color" value="' + esc(st.color || '#22D3EE') + '" title="Цвет рамки и иконки" style="width:34px;height:24px;padding:0;border:1px solid var(--pe-line2);border-radius:6px;background:none;cursor:pointer">' +
          '<input type="color" data-bg-pick value="' + esc(/^#[0-9a-f]{6}$/i.test(st.bg || '') ? st.bg : '#122336') + '" title="Выбрать фоновый цвет" style="width:34px;height:24px;padding:0;border:1px solid var(--pe-line2);border-radius:6px;background:none;cursor:pointer">' +
          '<input class="pe-inp mono" data-f="bg" value="' + esc(st.bg || '') + '" placeholder="auto" style="width:86px">' +
          (st.bg ? '<button type="button" class="pe-btn xs dgr" data-a="clrbg" title="Сбросить фон">✕</button>' : '') +
          '</div>' +
          '<div class="pe-row">' +
          '<button class="pe-btn sm' + (pickerOpen ? ' pri' : ' vio') + '" data-a="lib" style="flex:1" title="Выбрать готовую иконку из каталога">❖ Иконка</button>' +
          '<button class="pe-btn sm" data-a="file" style="flex:1">📁 PNG</button>' +
          '<button class="pe-btn sm" data-a="svg">✎ SVG</button>' +
          '<button class="pe-btn sm dgr" data-a="clr" title="Очистить иконку">✕</button>' +
          '</div>' +
          (pickerOpen ? renderStateIconDrawer(st.svg || '') : '') +
          '<textarea class="pe-ta" data-f="svg" rows="2" spellcheck="false" placeholder="<svg ...> или data:image...">' + esc(st.svg || st.img || '') + '</textarea>' +
          '</div>';
      }).join('');

    box.querySelector('#pe-mk').onclick = function () {
      snapshot();
      var n = Math.max(2, Math.min(8, +box.querySelector('#pe-n').value || 3)), old = readStates(el), next = [];
      var pal = ['#5D7690', '#12B981', '#22D3EE', '#F5A623', '#F0455A', '#8B5CF6', '#3E8BFF', '#22C55E'];
      for (var i = 0; i < n; i++) next.push(old[i] || { label: 'Состояние ' + i, color: pal[i] || '#22D3EE' });
      writeStates(el, next);
      if (PE.sel !== el) select(el);
      softRebind(); renderAll(); placeOv();
    };

    box.querySelector('#pe-st-clear').onclick = function () {
      snapshot();
      _stPickerIdx = -1;
      ['data-states', 'data-state-type', 'data-state-join', 'data-state-index', 'data-cmd-mode', 'aria-pressed'].forEach(function (a) {
        el.removeAttribute(a);
      });
      el.style.removeProperty('--st-c');
      el.style.removeProperty('--st-bg');
      el.style.removeProperty('border-color');
      el.style.removeProperty('background');
      softRebind(); renderAll(); placeOv();
      toast('info', 'Состояния удалены');
    };

    var sj = box.querySelector('#pe-sj');
    sj.onchange = function () {
      var v = sj.value.trim();
      if (v && !validJoin(v)) { sj.classList.add('bad'); return; }
      sj.classList.remove('bad'); snapshot();
      if (v) el.setAttribute('data-state-join', v); else el.removeAttribute('data-state-join');
      softRebind(); renderJoins();
    };

    var sm = box.querySelector('#pe-sm');
    sm.value = el.getAttribute('data-cmd-mode') === 'set' ? 'set' : 'cycle';
    sm.onchange = function () { snapshot(); el.setAttribute('data-cmd-mode', sm.value); };

    var sim = box.querySelector('#pe-sim');
    var paintSim = function () { sim.style.setProperty('--p', (list.length > 1 ? (+sim.value / (list.length - 1)) * 100 : 0) + '%'); };
    paintSim();
    sim.oninput = function () {
      paintSim();
      box.querySelector('#pe-simv').innerHTML = '<b>' + sim.value + '</b>';
      if (window.AVStates) window.AVStates.apply(el, +sim.value);
      placeOv();
    };

    box.querySelectorAll('.pe-st').forEach(function (card) {
      var i = +card.dataset.i;
      var commit = function () {
        var l = readStates(el);
        card.querySelectorAll('[data-f]').forEach(function (f) {
          var k = f.dataset.f, v = f.value;
          if (k === 'svg') { delete l[i].svg; delete l[i].img; if (/^\s*<svg/i.test(v)) l[i].svg = v; else if (v.trim()) l[i].img = v.trim(); }
          else if (k === 'label') { l[i].label = v; }
          else if (v) l[i][k] = v; else delete l[i][k];
        });
        writeStates(el, l);
        card.querySelector('[data-thumb]').innerHTML = l[i].svg || (l[i].img ? '<img src="' + esc(l[i].img) + '" alt="">' : '');
        placeOv();
      };
      card.querySelectorAll('[data-f]').forEach(function (f) { f.onchange = function () { snapshot(); commit(); }; });

      /* Открытие/закрытие сетки иконок в карточке */
      card.querySelector('[data-a="lib"]').onclick = function () {
        _stPickerIdx = (_stPickerIdx === i) ? -1 : i;
        renderStates();
        if (_stPickerIdx === i) {
          var qInp = box.querySelector('[data-st-ico-q]');
          if (qInp) qInp.focus();
        }
      };

      var bgPick = card.querySelector('[data-bg-pick]');
      if (bgPick) {
        bgPick.oninput = function () {
          var inp = card.querySelector('[data-f="bg"]');
          if (inp) inp.value = bgPick.value;
          el.setAttribute('data-state-index', String(i));
          commit();
        };
        bgPick.onchange = function () {
          snapshot();
          bgPick.oninput();
          renderStates();
        };
      }

      var clrBg = card.querySelector('[data-a="clrbg"]');
      if (clrBg) {
        clrBg.onclick = function () {
          snapshot();
          var l = readStates(el);
          delete l[i].bg;
          writeStates(el, l);
          renderStates();
          placeOv();
        };

      };

      /* Поиск иконок внутри карточки */
      var qInp = card.querySelector('[data-st-ico-q]');
      if (qInp) {
        qInp.oninput = function () {
          _stPickerQuery = qInp.value;
          var pos = qInp.selectionStart || _stPickerQuery.length;
          renderStates();
          var nextQ = box.querySelector('[data-st-ico-q]');
          if (nextQ) { nextQ.focus(); nextQ.setSelectionRange(pos, pos); }
        };
      }

      /* Выбор конкретной иконки из каталога */
      card.querySelectorAll('[data-st-ico]').forEach(function (btn) {
        btn.onclick = function () {
          var key = btn.dataset.stIco;
          var ico = collectAvailableIcons().find(function (x) { return x.key === key; });
          if (!ico) return;
          snapshot();
          var l = readStates(el);
          delete l[i].img;
          l[i].svg = '<svg viewBox="' + ico.vb + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" data-icon-key="' + ico.key + '">' + ico.inner + '</svg>';
          el.setAttribute('data-state-index', String(i));
          writeStates(el, l);
          renderStates();
          placeOv();
          toast('ok', 'Состояние ' + i + ' · иконка: ' + key);
        };
      });

      card.querySelector('[data-a="clr"]').onclick = function () { snapshot(); var l = readStates(el); delete l[i].svg; delete l[i].img; writeStates(el, l); renderStates(); };
      card.querySelector('[data-a="svg"]').onclick = function () { var ta = card.querySelector('[data-f="svg"]'); ta.focus(); ta.select(); };
      card.querySelector('[data-a="file"]').onclick = function () {
        pickFile('image/png,image/jpeg,image/svg+xml,image/webp', function (dataUrl) {
          snapshot(); var l = readStates(el); delete l[i].svg; l[i].img = dataUrl;
          writeStates(el, l); renderStates(); placeOv();
        }, true);
      };
    });
  }


  /* ===================== КОД ===================== */
  function renderCode() {
    var box = $('pe-code'); if (!box) return;
    var host = PE.sel ? (isScreenEl(PE.sel) ? PE.sel : PE.sel.closest(SCREEN_SEL)) : null;
    box.innerHTML = '<div class="pe-grp"><h4>Код выделенного <em>' + (PE.sel ? esc(PE.sel.tagName.toLowerCase()) : '—') + '</em></h4><div>' +
      '<textarea class="pe-ta" id="pe-out" rows="12" spellcheck="false"></textarea>' +
      '<div class="pe-row"><button class="pe-btn pri" id="pe-copy" style="flex:1">⧉ Копировать</button><button class="pe-btn amb" id="pe-copy-baked" style="flex:1" title="Скопировать автономный HTML со всеми стилями">⧉ Со стилями</button><button class="pe-btn" id="pe-save" style="flex:1">★ В базу</button></div>' +

      '<div class="pe-row"><button class="pe-btn" id="pe-apply" style="flex:1">Применить правки кода</button></div>' +
      (host ? '<div class="pe-row"><button class="pe-btn vio" id="pe-hostcode" style="flex:1">‹› Код ' + kindLabel(kindOf(host)) + '</button><button class="pe-btn amb" id="pe-hostrx">⎘ RX</button></div>' : '') +
      '</div></div>' +


      '<div class="pe-grp"><h4>Вставить компонент</h4><div>' +
      '<textarea class="pe-ta" id="pe-in" rows="7" spellcheck="false" placeholder="&lt;button data-join-digital=&quot;vol.up&quot;&gt;…"></textarea>' +
      '<div class="pe-row">' +
      '<button class="pe-btn pri" id="pe-ins-float" style="flex:1" title="По центру экрана поверх вёрстки (absolute)">⤢ Поверх</button>' +
      '<button class="pe-btn vio" id="pe-ins-inside" style="flex:1" title="Внутрь выделенного контейнера">↳ Внутрь</button>' +
      '<button class="pe-btn" id="pe-ins-after" style="flex:1" title="Сразу после выделенного элемента">→ После</button>' +
      '</div></div></div>';


    var out = box.querySelector('#pe-out');
    out.value = PE.sel ? cleanElementHTML(PE.sel) : '';
    box.querySelector('#pe-copy').onclick = function () {
      if (!out.value) return;
      copyText(out.value, 'Код в буфере');
    };


    box.querySelector('#pe-copy-baked').onclick = function () {
      if (!PE.sel) return;
      copyText(bakeElementHTML(PE.sel), 'Автономный код со стилями скопирован');
    };
    box.querySelector('#pe-save').onclick = function () {
      if (!PE.sel) return;
      var baked = bakeElementHTML(PE.sel);
      PE.lib.push({ id: 'c' + Date.now(), name: (screenId(PE.sel) || String(PE.sel.className).split(' ')[0] || PE.sel.tagName.toLowerCase()) + ' · ' + new Date().toLocaleTimeString('ru-RU'), html: baked });
      saveLib(); renderLib(); toast('ok', 'Сохранено в базу (со стилями)');
    };


    box.querySelector('#pe-apply').onclick = function () {
      if (!PE.sel) return;
      var w = document.createElement('div'); w.innerHTML = out.value.trim();
      var n = w.firstElementChild; if (!n) { toast('err', 'Не разобрано'); return; }
      snapshot(); PE.sel.replaceWith(n); select(n);
      canonizeAll(); softRebind(); captureBoot(); renderAll();
    };
    var hc = box.querySelector('#pe-hostcode');
    if (hc) hc.onclick = function () { out.value = cleanElementHTML(host); out.focus(); out.select(); };
    var hrx = box.querySelector('#pe-hostrx');
    if (hrx) hrx.onclick = function () { copyText(rxCommandFor(host), 'RX-команда скопирована'); };



    var insertRaw = function (mode) {
      var raw = box.querySelector('#pe-in').value.trim();
      if (!raw) { toast('err', 'Пусто'); return; }
      insertFromLib(raw, mode);
    };
    box.querySelector('#pe-ins-float').onclick = function () { insertRaw('float'); };
    box.querySelector('#pe-ins-inside').onclick = function () { insertRaw('inside'); };
    box.querySelector('#pe-ins-after').onclick = function () { insertRaw('after'); };

  }



  /* ===================== БИБЛИОТЕКА ===================== */
  function loadLib() { try { PE.lib = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); } catch (e) { PE.lib = []; } }
  function saveLib() { try { localStorage.setItem(LIB_KEY, JSON.stringify(PE.lib)); } catch (e) { toast('err', 'Библиотека не сохранена'); } }

  function download(text, name, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var u = URL.createObjectURL(blob), a = ui(h('a')); a.href = u; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 1200);
  }



  function pickFile(accept, cb, asDataUrl) {
    var inp = ui(document.createElement('input')); inp.type = 'file'; inp.accept = accept;
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { cb(String(r.result)); };
      r.onerror = function () { toast('err', 'Не удалось прочитать файл'); };
      if (asDataUrl) r.readAsDataURL(f); else r.readAsText(f);
    };
    inp.click();
  }



  function rekeyTabBoxes(root) {
    if (!root || root.nodeType !== 1) return;
    var boxes = (root.hasAttribute('data-tab-box') ? [root] : []).concat(Array.from(root.querySelectorAll('[data-tab-box]')));
    boxes.forEach(function (tb) {
      var oldKey = tb.getAttribute('data-tab-box');
      var newKey = 'tb-' + Math.random().toString(36).slice(2, 6);
      tb.setAttribute('data-tab-box', newKey);
      tb.querySelectorAll('[data-tab-scope]').forEach(function (btn) {
        btn.setAttribute('data-tab-scope', "[data-tab-box='" + newKey + "']");
      });
      var st = tb.querySelector('style');
      if (st && oldKey) st.textContent = st.textContent.split(oldKey).join(newKey);
    });
  }



  function insertFromLib(html, mode) {
    var w = document.createElement('div');
    w.innerHTML = html;
    var n = w.firstElementChild;
    if (!n) return;

    if (n.matches(SCREEN_SEL)) {
      var k = kindOf(n), oldId = n.id || (k === 'dialog' ? 'modal' : k === 'saver' ? 'splash' : 'screen');
      askScreenPlacement(nextScreenId(oldId), false, function (newId, pos) {
        snapshot(); insertScreenNode(n, newId, pos, null, false, k);
      }, k);
      return;
    }

    var hostScreen = activeScreen() || PE.root;
    snapshot();

    n.removeAttribute('id');
    n.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
    rekeyTabBoxes(n);

    if (PE.newJoinsOnCopy) applyMap(n, allocMap(valuesIn(n)));

    canonizeEl(n);
    n.querySelectorAll('*').forEach(canonizeEl);

    if (mode === 'float') {
      if (getComputedStyle(hostScreen).position === 'static') hostScreen.style.position = 'relative';
      n.style.position = 'absolute';
      n.style.left = '540px';
      n.style.top = '320px';
      n.style.margin = '0';
      n.style.zIndex = '20';
      hostScreen.appendChild(n);
    } else if (mode === 'inside') {
      var targetIn = (PE.sel && !/^(INPUT|IMG|SVG|HR|BR)$/.test(PE.sel.tagName)) ? PE.sel : hostScreen;
      targetIn.appendChild(n);
    } else {
      var targetAfter = (PE.sel && !isScreenEl(PE.sel) && PE.sel !== PE.root) ? PE.sel : null;
      if (targetAfter) targetAfter.after(n);
      else hostScreen.appendChild(n);
    }


    if (n.hasAttribute('data-states') || n.querySelector('[data-states]')) {
      ensureStatesRuntime();
    }


    select(n);
    softRebind();
    renderAll();
    toast('ok', mode === 'float' ? 'Вставлено поверх экрана (можно двигать)' : mode === 'inside' ? 'Вставлено внутрь блока' : 'Вставлено следом');
  }

  function renderLib() {
    var box = $('pe-lib'); if (!box) return;
    box.innerHTML = '<div class="pe-grp"><h4>Библиотека <em>' + PE.lib.length + '</em></h4><div>' +
      (PE.lib.length ? PE.lib.map(function (it) {
        return '<div class="pe-jrow" data-id="' + it.id + '">' +
          '<div class="pe-jhead"><b class="pe-jname">' + esc(it.name) + '</b>' +
          '<button class="pe-btn xs" data-a="copy" title="Скопировать HTML">⎘</button>' +
          '<button class="pe-btn xs dgr" data-a="del" title="Удалить">✕</button></div>' +
          '<div class="pe-row">' +
          '<button class="pe-btn sm pri" data-a="float" style="flex:1" title="По центру экрана поверх вёрстки (absolute)">⤢ Поверх</button>' +
          '<button class="pe-btn sm vio" data-a="inside" style="flex:1" title="Внутрь выделенного контейнера">↳ Внутрь</button>' +
          '<button class="pe-btn sm" data-a="after" style="flex:1" title="Сразу после выделенного элемента">→ После</button>' +
          '</div></div>';
      }).join('') : '<div class="pe-empty">Пусто</div>') +
      '<div class="pe-row"><button class="pe-btn" id="pe-lib-exp" style="flex:1">Экспорт JSON</button><button class="pe-btn" id="pe-lib-imp" style="flex:1">Импорт JSON</button></div></div></div>';

    box.querySelectorAll('.pe-jrow[data-id]').forEach(function (row) {
      var it = PE.lib.find(function (x) { return x.id === row.dataset.id; });
      if (!it) return;
      row.querySelector('[data-a="copy"]').onclick = function () { copyText(it.html, 'Скопировано'); };
      row.querySelector('[data-a="del"]').onclick = function () { PE.lib = PE.lib.filter(function (x) { return x.id !== it.id; }); saveLib(); renderLib(); };
      row.querySelector('[data-a="float"]').onclick = function () { insertFromLib(it.html, 'float'); };
      row.querySelector('[data-a="inside"]').onclick = function () { insertFromLib(it.html, 'inside'); };
      row.querySelector('[data-a="after"]').onclick = function () { insertFromLib(it.html, 'after'); };
    });


    box.querySelector('#pe-lib-exp').onclick = function () {
      if (!PE.lib.length) {
        toast('warn', 'База пуста — нечего экспортировать');
        return;
      }
      download(JSON.stringify(PE.lib, null, 2), 'av-components.json', 'application/json');
      toast('ok', 'Экспортировано компонентов: ' + PE.lib.length);
    };


    box.querySelector('#pe-lib-imp').onclick = function () {
      pickFile('.json', function (txt) {
        try {
          var arr = JSON.parse(txt);
          if (!Array.isArray(arr)) throw new Error('ожидался массив');
          PE.lib = PE.lib.concat(arr.map(function (x, i) { return { id: 'i' + Date.now() + i, name: x.name || 'компонент', html: x.html || '' }; }));
          saveLib(); renderLib(); toast('ok', 'Импортировано: ' + arr.length);
        } catch (e) { toast('err', 'Импорт: ' + e.message); }
      });
    };
  }


  /* ===================== ДЕРЕВО СЛОЁВ ===================== */
  var _layersAllTags = false;
  var _layersQuery = '';

  function renderLayers() {
    var box = $('pe-layers'); if (!box) return;
    var scr = activeScreen() || PE.root;
    var stageRoot = PE.root || findRoot();
    if (!scr && !stageRoot) { box.innerHTML = '<div class="pe-empty">Активный экран не найден</div>'; return; }

    // Собираем все видимые корневые зоны: шапку, активный экран и нижнюю навигацию
    var roots = [];
    if (stageRoot && stageRoot !== scr) {
      Array.from(stageRoot.children).forEach(function (ch) {
        if (ch.closest('[data-pe-ui]') || ch.hasAttribute('data-pe-ui')) return;
        if (/^(HEADER|NAV)$/.test(ch.tagName) || ch.querySelector('nav, .av-nav-item, [data-nav]')) {
          if (!isScreenEl(ch) && ch.id !== 'pages') roots.push(ch);
        }
      });
    }
    if (scr && roots.indexOf(scr) < 0) roots.splice(roots.length > 1 ? 1 : roots.length, 0, scr);

    var rows = [];
    var q = _layersQuery.trim().toLowerCase();

    var isMeaningful = function (el) {
      if (roots.indexOf(el) >= 0) return true;
      if (pressable(el) || isAnalogControl(el)) return true;
      if (el.hasAttribute('data-states') || el.hasAttribute('data-tabs') || el.hasAttribute('data-tab-panel') || el.hasAttribute('data-list-join') || el.hasAttribute('data-widget')) return true;
      if (ROLES.some(function (r) { return !!readRole(el, r.key).main; })) return true;
      if (/\b(av-card|av-led|av-chip|side|work|tab-panel|hud|dpad|keypad)\b/.test(el.className || '')) return true;
      if (!el.children.length && (el.textContent || '').trim().length > 0 && el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT') return true;
      return false;
    };


    var walk = function (el, depth) {
      if (!el || el.nodeType !== 1 || el.closest('[data-pe-ui]')) return;
      if (/^(STYLE|SCRIPT|TEMPLATE|DEFS|SYMBOL|USE|PATH|LINE|RECT|CIRCLE|POLYGON|POLYLINE)$/.test(el.tagName)) return;

      var showNode = _layersAllTags || isMeaningful(el);
      var tagTxt = noteOf(el);
      var rawText = Array.from(el.childNodes).filter(function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent.trim(); }).join(' ');
      if (!rawText && el.children.length <= 2) rawText = (el.textContent || '').trim().slice(0, 28);

      var jBadge = '';
      for (var i = 0; i < ROLES.length; i++) {
        var inf = readRole(el, ROLES[i].key);
        if (inf.main) { jBadge = ROLES[i].letter + ':' + inf.main.value; break; }
      }

      if (q) {
        var hay = (tagTxt + ' ' + rawText + ' ' + jBadge).toLowerCase();
        showNode = hay.indexOf(q) >= 0;
      }

      if (showNode) {
        rows.push({ el: el, depth: q ? 0 : depth, tag: tagTxt, label: rawText, join: jBadge });
      }
      var nextDepth = showNode ? depth + 1 : depth;
      Array.from(el.children).forEach(function (ch) { walk(ch, nextDepth); });
    };

    roots.forEach(function (rNode) { walk(rNode, 0); });

    var ghostCount = scr.querySelectorAll('[data-pe-ghost-hide]').length;

    box.innerHTML =
      '<div class="pe-grp"><h4>Слои экрана <em>' + esc(screenId(scr) || 'panel') + ' · ' + rows.length + '</em></h4><div>' +
      '<div class="pe-row"><input class="pe-inp wide" id="pe-ly-q" value="' + esc(_layersQuery) + '" placeholder="поиск по тегу, тексту, join…"></div>' +
      '<div class="pe-row">' +
      '<button type="button" class="pe-btn sm' + (!_layersAllTags ? ' pri' : '') + '" id="pe-ly-smart" style="flex:1">Контролы</button>' +
      '<button type="button" class="pe-btn sm' + (_layersAllTags ? ' pri' : '') + '" id="pe-ly-all" style="flex:1">Все теги</button>' +
      (ghostCount ? '<button type="button" class="pe-btn sm amb" id="pe-ly-unhide" title="Показать все временно скрытые глазиком слои">👁 Сброс (' + ghostCount + ')</button>' : '') +
      '</div>' +
      '<div class="pe-tree">' +
      rows.map(function (r, idx) {
        var isSel = isSelected(r.el);
        var isGhost = r.el.hasAttribute('data-pe-ghost-hide');
        var isDomHidden = r.el.classList.contains('hidden');
        var pad = Math.min(r.depth * 11, 88);
        return '<div class="pe-tnode' + (isSel ? ' sel' : '') + ((isGhost || isDomHidden) ? ' hid' : '') + '" data-ly-i="' + idx + '" style="padding-left:' + (6 + pad) + 'px">' +
          '<span class="t-tag">' + esc(r.tag) + '</span>' +
          '<span class="t-lbl">' + esc(r.label) + '</span>' +
          (r.join ? '<span class="t-j" title="' + esc(r.join) + '">' + esc(r.join) + '</span>' : '') +
          (r.el !== scr ? '<button type="button" class="t-eye" data-ly-eye="' + idx + '" title="Временно приглушить/показать слой при верстке">' + (isGhost ? '🙈' : '👁') + '</button>' : '') +
          '</div>';
      }).join('') +
      '</div>' +
      '<p class="pe-note">Клик — выделить слой (Shift+клик — в группу). Глазик 👁 приглушает слой только в редакторе, не меняя финальный код.</p>' +
      '</div></div>';

    var qInp = box.querySelector('#pe-ly-q');
    if (qInp) qInp.oninput = function () {
      _layersQuery = qInp.value;
      var pos = qInp.selectionStart || _layersQuery.length;
      renderLayers();
      var nextQ = box.querySelector('#pe-ly-q');
      if (nextQ) { nextQ.focus(); nextQ.setSelectionRange(pos, pos); }
    };

    box.querySelector('#pe-ly-smart').onclick = function () { _layersAllTags = false; renderLayers(); };
    box.querySelector('#pe-ly-all').onclick = function () { _layersAllTags = true; renderLayers(); };
    var unhideBtn = box.querySelector('#pe-ly-unhide');
    if (unhideBtn) unhideBtn.onclick = function () {
      scr.querySelectorAll('[data-pe-ghost-hide]').forEach(function (n) { n.removeAttribute('data-pe-ghost-hide'); });
      renderLayers();
    };

    box.querySelectorAll('[data-ly-i]').forEach(function (row) {
      row.onclick = function (e) {
        if (e.target.closest('[data-ly-eye]')) return;
        var item = rows[+row.dataset.lyI];
        if (!item || !item.el) return;
        if (!PE.on) setEdit(true);
        if (e.shiftKey) toggleSelect(item.el);
        else select(item.el);
      };
    });

    box.querySelectorAll('[data-ly-eye]').forEach(function (eye) {
      eye.onclick = function (e) {
        e.stopPropagation();
        var item = rows[+eye.dataset.lyEye];
        if (!item || !item.el) return;
        if (item.el.hasAttribute('data-pe-ghost-hide')) item.el.removeAttribute('data-pe-ghost-hide');
        else item.el.setAttribute('data-pe-ghost-hide', '1');
        renderLayers();
      };
    });
  }

  function renderAll() { renderProps(); renderLayers(); renderStates(); renderJoins(); renderCode(); fillScreens(); paintBadges(); paintStats(); }

  function warnEditBeforeExport() {
    var isEn = document.getElementById('pe-lang') && document.getElementById('pe-lang').textContent === 'EN';
    var wrap = ui(h('div'));
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483150;background:rgba(4,10,18,.78);display:flex;align-items:center;justify-content:center;';
    wrap.innerHTML =
      '<div style="width:360px;background:var(--pe-bg2);border:1px solid var(--pe-line2);border-radius:12px;padding:16px;color:var(--pe-txt);box-shadow:0 20px 50px #000;display:flex;flex-direction:column;gap:12px">' +
      '<div style="font-size:13px;font-weight:800;color:var(--pe-amb)">⚠ ' + (isEn ? 'Exit Editing Mode First' : 'Сначала выключите режим правки') + '</div>' +
      '<p style="margin:0;font-size:11.5px;line-height:1.5;color:var(--pe-mut)">' +
      (isEn
        ? 'Saving or exporting a build is available only when Editing mode is OFF (E), so you can verify the panel in preview mode first.'
        : 'Сохранение файла и экспорт билда доступны только при выключенном режиме редактирования (E), чтобы сначала проверить работу панели в режиме просмотра.') +
      '</p>' +
      '<div style="display:flex;gap:6px;margin-top:2px">' +
      '<button class="pe-btn pri" id="pe-exp-exit" style="flex:1">' + (isEn ? 'Exit Edit Mode' : 'Выключить правку') + '</button>' +
      '<button class="pe-btn" id="pe-exp-cancel">' + (isEn ? 'Cancel' : 'Отмена') + '</button>' +
      '</div></div>';
    document.body.appendChild(wrap);
    wrap.querySelector('#pe-exp-exit').onclick = function () {
      wrap.remove();
      setEdit(false);
      toast('info', isEn ? 'Editing disabled — verify preview and click Save' : 'Режим правки выключен — проверьте панель и нажмите «Сохранить»');
    };
    wrap.querySelector('#pe-exp-cancel').onclick = function () { wrap.remove(); };
  }

  function exportDoc() {
    if (PE.on) { warnEditBeforeExport(); return; }
    var html = cleanDocument(false, true);
    var name = (document.title || 'panel').replace(/[^\wа-яё.-]+/gi, '_').slice(0, 40) + '.html';
    download(html, name, 'text/html;charset=utf-8');
    var sv = screensOfKind('saver')[0];
    toast('ok', 'Сохранено (рабочий файл с редактором): ' + name + ' · старт: ' + (PE.bootScreen || 'как в исходнике') + ' · заставка ' + (sv && isOn(sv) ? 'вкл' : 'выкл'));
  }

  function exportCleanDoc() {
    if (PE.on) { warnEditBeforeExport(); return; }
    var html = cleanDocument(false, false, true);
    var base = (document.title || 'panel').replace(/[^\wа-яё.-]+/gi, '_').slice(0, 36);
    var name = base + '_standalone.html';
    download(html, name, 'text/html;charset=utf-8');
    var sv = screensOfKind('saver')[0];
    toast('ok', 'Автономный билд (без Tailwind и редактора): ' + name + ' · заставка ' + (sv && isOn(sv) ? 'вкл' : 'выкл'));
  }





  /* ===================== ИНТЕРФЕЙС ===================== */
  var bar = ui(h('div')); bar.id = 'pe-bar';
  bar.innerHTML =
    '<span class="brand"><i></i>Panel Editor</span><div class="pe-acts">' +
    '<button class="pe-btn" id="pe-toggle">✎ Правка</button>' +
    '<select class="pe-sel" id="pe-screen" style="width:250px" title="Страницы, диалоги, заставка — с их join"></select>' +
    '<button class="pe-btn" id="pe-screen-sel" title="Выделить активный экран · S">▣ Экран</button>' +
    '<button class="pe-btn vio ico" id="pe-scr-dup" title="Дублировать экран/диалог">⧉+</button>' +
    '<button class="pe-btn ico" id="pe-scr-copy" title="HTML в буфер">⎘</button>' +
    '<button class="pe-btn ico" id="pe-scr-paste" title="Вставить из буфера">📋</button>' +
    '<button class="pe-btn ico" id="pe-undo" title="Ctrl+Z">↶</button>' +
    '<button class="pe-btn ico" id="pe-redo" title="Ctrl+Y">↷</button>' +
    '<button class="pe-btn vio" id="pe-dup2">⧉ Копия</button>' +
    '<button class="pe-btn" id="pe-detach" title="position:absolute">⇱ Отвязать</button>' +
    '<button class="pe-btn" id="pe-badges-btn" title="Join-ы элементов · J">⌗ Join-ы</button>' +
    '<button class="pe-btn" id="pe-joins2">⌗ Реестр</button>' +
    '<button class="pe-btn" id="pe-code2">‹› Код</button>' +
    '<button class="pe-btn amb" id="pe-offset" title="O">⤢ Отступ</button>' +
    '</div><span class="sp"></span>' +
    '<span class="pe-chip act" id="pe-ajoin" title="Активный экран и его digital join">▣ <b>—</b></span>' +
    '<span class="pe-chip" id="pe-sstat">экраны <b>0</b> · диалоги <b>0</b></span>' +
    '<span class="pe-chip" id="pe-scale">scale <b>—</b></span>' +


    '<span class="pe-chip" id="pe-jstat">join <b>0</b></span>' +
    '<button class="pe-btn pri" id="pe-export" title="Сохранить рабочий файл с редактором и Tailwind (Ctrl+S)">💾 Сохранить</button>' +
    '<button class="pe-btn amb" id="pe-export-clean" title="Сохранить автономный билд без редактора и без Tailwind">📦 Сохранить без</button>' +
    '<button class="pe-btn ico" id="pe-dockbtn" title="Tab">⇥</button>' +
    '<button class="pe-btn ico" id="pe-hide" title="H">▴</button>';




  document.body.appendChild(bar);
  var handle = ui(h('button')); handle.id = 'pe-handle'; handle.innerHTML = '▾ Panel Editor';
  document.body.appendChild(handle);
  var dock = ui(h('aside')); dock.id = 'pe-dock';
  dock.innerHTML = '<nav class="pe-tabs">' +
    '<button class="pe-tab on" data-t="props">Свойства</button>' +
    '<button class="pe-tab" data-t="layers">Слои</button>' +
    '<button class="pe-tab" data-t="joins">Join’ы</button>' +
    '<button class="pe-tab" data-t="states">Состояния</button>' +
    '<button class="pe-tab" data-t="code">Код</button>' +
    '<button class="pe-tab" data-t="lib">База</button>' +
    '</nav><div class="pe-panes">' +
    '<section class="pe-pane on" data-t="props" id="pe-props"></section>' +
    '<section class="pe-pane" data-t="layers" id="pe-layers"></section>' +
    '<section class="pe-pane" data-t="joins" id="pe-joins"></section>' +
    '<section class="pe-pane" data-t="states" id="pe-states"></section>' +
    '<section class="pe-pane" data-t="code" id="pe-code"></section>' +
    '<section class="pe-pane" data-t="lib" id="pe-lib"></section></div>';
  document.body.appendChild(dock);
  function setTab(t) {
    PE.tab = t;
    dock.querySelectorAll('.pe-tab').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    dock.querySelectorAll('.pe-pane').forEach(function (p) { p.classList.toggle('on', p.dataset.t === t); });
    dock.classList.add('on'); PE.dock = true; saveUI(); applyLayout(); renderAll();
  }
  dock.querySelectorAll('.pe-tab').forEach(function (b) { b.onclick = function () { setTab(b.dataset.t); }; });
  function syncBar() {
    bar.classList.toggle('pe-hidden', !PE.bar);
    handle.className = 'pe-' + PE.handlePos + (PE.bar ? '' : ' on');
    handle.id = 'pe-handle';
    var ob = $('pe-offset'); if (ob) ob.classList.toggle('on', PE.offset);
    var hb = $('pe-hide'); if (hb) hb.textContent = PE.bar ? '▴' : '▾';
    var bb = $('pe-badges-btn'); if (bb) bb.classList.toggle('on', PE.badges);
  }
  function setBar(v) { PE.bar = v; syncBar(); applyLayout(); saveUI(); renderProps(); }
  function setOffset(v) { PE.offset = v; syncBar(); applyLayout(); saveUI(); renderProps(); }
  function setDock(v) { PE.dock = v; dock.classList.toggle('on', v && PE.on); saveUI(); applyLayout(); }
  function resetUI() {
    PE.bar = true; PE.offset = true; PE.margin = 12; PE.autoHide = false; PE.handlePos = 'center'; PE.dock = true;
    syncBar(); dock.classList.toggle('on', PE.on); applyLayout(); saveUI(); renderAll();
  }
  function setEdit(v) {
    PE.on = v;
    document.body.classList.toggle('pe-editing', v);
    $('pe-toggle').classList.toggle('on', v);
    $('pe-toggle').textContent = v ? '✎ Правка: вкл' : '✎ Правка';
    if (v) { PE.root = findRoot(); if (!PE.bar) setBar(true); else { dock.classList.toggle('on', PE.dock); loop(); renderAll(); } }
    else {
      cancelAnimationFrame(PE.raf); PE.raf = 0; hideOv(); PE.sel = null; PE.textNodes = [];
      if (PE.autoHide) { PE.bar = false; syncBar(); saveUI(); }
      dock.classList.toggle('on', PE.dock && !PE.autoHide);
      paintBadges();
    }
    applyLayout(); renderAll();
  }
  $('pe-toggle').onclick = function () { setEdit(!PE.on); };
  $('pe-undo').onclick = doUndo;
  $('pe-redo').onclick = doRedo;
  $('pe-dup2').onclick = duplicateSel;
  $('pe-detach').onclick = detachFromFlow;
  $('pe-screen-sel').onclick = selectActiveScreen;
  $('pe-ajoin').onclick = selectActiveScreen;
  $('pe-badges-btn').onclick = function () { setBadges(!PE.badges); renderProps(); };
  $('pe-joins2').onclick = function () { if (!PE.on) setEdit(true); setTab('joins'); };
  $('pe-code2').onclick = function () { if (!PE.on) setEdit(true); setTab('code'); };
  $('pe-offset').onclick = function () { setOffset(!PE.offset); };
  $('pe-export').onclick = exportDoc;
  $('pe-export-clean').onclick = exportCleanDoc;
  $('pe-dockbtn').onclick = function () { setDock(!PE.dock); };
  $('pe-hide').onclick = function () { setBar(false); };
  handle.onclick = function () { setBar(true); };
  $('pe-screen').onchange = function (e) { var s = screens()[+e.target.value]; if (s) { showScreen(s, true); setTab('props'); } };
  $('pe-scr-dup').onclick = duplicateScreen;
  $('pe-scr-copy').onclick = copyScreenHTML;
  $('pe-scr-paste').onclick = pasteScreenHTML;

  window.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); exportDoc(); return; }
    if (PE.on && (e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copyElementStyle(); return; }
    if (PE.on && (e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteElementStyle(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (PE.on && PE.sels.length && !PE.sels.some(isScreenEl) && /^Arrow(Up|Down|Left|Right)$/.test(e.key)) {
      e.preventDefault();
      if (!e.repeat) { snapshot(); snapCache = null; }
      var step = e.shiftKey ? 10 : 1;
      var dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      var dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

      // 1. Исключаем элементы, чей родитель тоже находится в выделении
      var targets = PE.sels.filter(function (el) {
        return !PE.sels.some(function (p) { return p !== el && p.contains(el); });
      });

      // 2. Фаза чтения: замеряем позиции ВСЕХ элементов до изменения DOM
      var scale = PE.scale || 1;
      var plan = targets.map(function (el) {
        var cs = getComputedStyle(el);
        if (cs.position === 'static') {
          var parent = el.parentElement;
          if (parent && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
          var rEl = el.getBoundingClientRect(), rPar = parent.getBoundingClientRect();
          return {
            el: el,
            detach: true,
            x: Math.round((rEl.left - rPar.left) / scale),
            y: Math.round((rEl.top - rPar.top) / scale),
            w: Math.round(rEl.width / scale),
            h: Math.round(rEl.height / scale)
          };
        }
        return {
          el: el,
          detach: false,
          x: parseFloat(el.style.left) || 0,
          y: parseFloat(el.style.top) || 0
        };
      });

      // 3. Фаза записи: применяем новые координаты ко всем разом
      plan.forEach(function (p) {
        if (p.detach) {
          lockParentHeight(p.el);
          p.el.style.position = 'absolute';
          p.el.style.width = p.w + 'px';
          p.el.style.height = p.h + 'px';
          p.el.style.margin = '0';
        }
        p.el.style.left = (p.x + dx) + 'px';
        p.el.style.top = (p.y + dy) + 'px';
      });

      placeOv();
      showGuidesForEl(targets);
      return;
    }

    var k = e.key.toLowerCase();
    if (k === 'e') { e.preventDefault(); setEdit(!PE.on); }
    else if (k === 'h') { e.preventDefault(); setBar(!PE.bar); }
    else if (k === 'o') { e.preventDefault(); setOffset(!PE.offset); }
    else if (k === 'j') { e.preventDefault(); setBadges(!PE.badges); renderProps(); }
    else if (k === 's') { e.preventDefault(); selectActiveScreen(); }
    else if (e.key === 'Escape' && PE.on) setEdit(false);
    else if (e.key === 'Tab' && PE.on) { e.preventDefault(); setDock(!PE.dock); }
    else if (e.key === 'Delete' && PE.on && PE.sel) { e.preventDefault(); deleteSel(); }
  });
  window.addEventListener('resize', function () { applyLayout(); placeOv(); paintBadges(); });
  window.addEventListener('scroll', function () { placeOv(); positionBadges(); }, true);
  document.addEventListener('av:rebuild', function () { setTimeout(function () { paintBadges(); paintStats(); }, 40); });
  document.addEventListener('av:list', function () { setTimeout(function () { paintBadges(); paintStats(); }, 80); });
  document.addEventListener('av:page', function () { setTimeout(function () { fillScreens(); paintBadges(); }, 340); });
  document.addEventListener('av:digital', function () { setTimeout(function () { fillScreens(); paintBadges(); }, 60); });

  loadLib(); renderLib(); syncBar();
  dock.classList.toggle('on', PE.dock && PE.on);
  PE.root = findRoot();
  captureBoot(true);
  applyLayout(); renderAll(); syncUndo(); fillScreens();
  setTimeout(function () {
    var changed = canonizeAll();
    if (changed.length) { rebindChanged(changed); renderAll(); toast('warn', 'Снято лишних join-атрибутов: ' + changed.length); }
    var missing = fixScreenJoins();
    if (missing.length) { softRebind(); renderAll(); toast('warn', 'Экранам без join выдан join из ID: ' + missing.length); }
    var d = diagnostics(true);
    if (d.shared.length) toast('warn', 'Общий digital join у ' + d.shared.length + ' групп — вкладка Join’ы → Развести');
    else {
      var a = activeScreen();
      toast('ok', 'Panel Editor v4.5.4 · join экранов виден в чипе ▣' + (a ? ': D ' + (screenJoin(a) || '—') : ''));
    }
  }, 400);


  /* ===================== ДВУЯЗЫЧНЫЙ ИНТЕРФЕЙС (RU / EN) ===================== */
  (function initEditorI18n() {
    var lang = 'ru';
    var i18nStyle = document.createElement('style');
    i18nStyle.setAttribute('data-pe-ui', '1');
    i18nStyle.textContent = '.pe-lockrow span{font-size:10.5px!important}.pe-note{font-size:10.5px!important}';
    document.head.appendChild(i18nStyle);

    try {
      var saved = localStorage.getItem('pe-lang');
      if (saved === 'ru' || saved === 'en') lang = saved;
      else lang = /^ru\b/i.test(navigator.language || '') ? 'ru' : 'en';
    } catch (e) { }

    /* Словарь точных совпадений */
    var EXACT = {
      '✎ Правка': '✎ Edit',
      '✎ Правка: вкл': '✎ Editing: ON',
      '▣ Экран': '▣ Screen',
      '⧉ Копия': '⧉ Duplicate',
      '⇱ Отвязать': '⇱ Detach',
      '⌗ Join-ы': '⌗ Joins',
      '⌗ Реестр': '⌗ Registry',
      '‹› Код': '‹› Code',
      '⤢ Отступ': '⤢ Margin',
      '💾 Сохранить': '💾 Save',
      '📦 Сохранить без': '📦 Export Build',
      'Свойства': 'Properties',
      'Join’ы': 'Joins',
      'Состояния': 'States',
      'Код': 'Code',
      'База': 'Library',
      'Проверка ещё не запускалась': 'Verification has not been run yet',
      'Проверяю…': 'Verifying…',
      'Сбрасывать при экспорте': 'Reset on export',
      'Стартовый экран': 'Startup screen',
      'как в исходнике': 'as in source',
      'Первый кадр': 'First Frame',
      'Переснять': 'Recapture',
      'Интерфейс редактора': 'Editor Interface',
      'Join-ы элементов (J)': 'Element Joins (J)',
      'Новые join при копировании': 'New joins on duplicate',
      'Отступ холста': 'Canvas margin',
      'Поля вокруг': 'Outer padding',
      'Шапка сверху': 'Top toolbar',
      'Скрывать в просмотре': 'Auto-hide in preview',
      'Ярлык возврата': 'Restore handle',
      'слева': 'left',
      'по центру': 'center',
      'справа': 'right',
      'Сбросить вид': 'Reset View',
      'Пока нет': 'None yet',
      '◎ Показать': '◎ Locate',
      'Снять': 'Unlock',
      '▣ Выделить экран': '▣ Select Screen',
      'Кликните элемент · Alt+клик — экран · S — активный экран': 'Click an element · Alt+click — screen · S — active screen',
      '⫷ Лево': '⫷ Left',
      '⫿ Центр X': '⫿ Center X',
      '⫸ Право': '⫸ Right',
      '⊤ Верх': '⊤ Top',
      '⊟ Центр Y': '⊟ Middle Y',
      '⊥ Низ': '⊥ Bottom',
      '⇹ Распределить X': '⇹ Distribute X',
      '⇳ Распределить Y': '⇳ Distribute Y',
      '↔ Одинаковая W': '↔ Same Width',
      '↕ Одинаковая H': '↕ Same Height',
      '⎘ RX-команда открытия': '⎘ Copy Open RX',
      'join из ID': 'Join from ID',
      'Текстовых узлов нет': 'No text nodes',
      'защищена': 'protected',
      'рантайм может перезаписать': 'runtime can overwrite',
      'подпись состояния': 'state label',
      'надписью владеет контроллер': 'controlled by string join',
      'составной узел': 'composite node',
      '＋ Добавить надпись': '＋ Add Label',
      'Новая надпись': 'New label',
      'Нет': 'None',
      'Узел': 'Node',
      'Геометрия': 'Geometry',
      'Позиция': 'Position',
      'Ширина': 'Width',
      'Высота': 'Height',
      '⤢ Зафиксировать': '⤢ Lock Size',
      '⇱ Отвязать от потока': '⇱ Detach from Flow',
      'Действия': 'Actions',
      '⧉ Дублировать': '⧉ Duplicate',
      '🗑 Удалить': '🗑 Delete',
      '↑ Родитель': '↑ Parent',
      '✓ Конфликтов нет: один join на роль, у всех экранов есть join, общих digital у нажимаемых нет.': '✓ No conflicts: one join per role, all screens have joins, no shared digital joins on buttons.',
      'Канонизировать атрибуты': 'Canonize Attributes',
      'Перепривязать': 'Rebind',
      'Выдать уникальные': 'Assign Unique',
      'открыт': 'open',
      'закрыт': 'closed',
      '⎘ Карта экранов JSON': '⎘ Copy Screens JSON',
      'Все join из ID': 'All Joins from ID',
      'Семья': 'Family',
      'все': 'all',
      'именованные': 'named',
      'числовые': 'numeric',
      'Роль': 'Role',
      'все роли': 'all roles',
      'Ничего не найдено': 'Nothing found',
      'Миграция чисел в имена': 'Migrate Numbers to Names',
      'Префикс': 'Prefix',
      'Построить карту': 'Build Map',
      'Применить': 'Apply',
      'Карта не построена.': 'Map not built yet.',
      'Экспорт карты': 'Export Map',
      'Импорт карты': 'Import Map',
      'Выделите кнопку': 'Select a button',
      'Состояний': 'States',
      'Создать': 'Create',
      'Режим клика': 'Click mode',
      'Показать': 'Preview',
      'Нажмите «Создать»': 'Click "Create"',
      '⧉ Копировать': '⧉ Copy',
      '⧉ Со стилями': '⧉ Copy Baked',
      '★ В базу': '★ To Library',
      'Применить правки кода': 'Apply Code Changes',
      'Вставить компонент': 'Insert Component',
      '⤢ Поверх': '⤢ Float',
      '↳ Внутрь': '↳ Inside',
      '→ После': '→ After',
      'Пусто': 'Empty',
      'Экспорт JSON': 'Export JSON',
      'Импорт JSON': 'Import JSON',
      'Вставить': 'Insert',
      'Отмена': 'Cancel',
      'Добавить кнопку в нижнее меню': 'Add button to bottom navigation bar',
      'Копия получит новые уникальные join’ы.': 'Copy will receive new unique joins.',
      'Включён режим сохранения старых join’ов (изменить можно в Свойствах).': 'Keep-joins mode is active (can be changed in Properties).',

      /* Заголовки текстовых узлов (в жёлтых рамках на скриншоте) */
      'Надпись': 'Label',
      'Подпись': 'Caption',
      'Номер': 'Number',
      'Название': 'Title',
      'Пояснение': 'Subtitle',
      'Значение': 'Value',
      'Текст': 'Text',

      /* Подсказки с вложенными тегами <b> и <code> */
      'Alt+клик — выделить экран вместо вложенного элемента.': 'Alt+click — select screen instead of nested element.',
      '— выделить активный экран.': '— select active screen.',
      'Join экрана открывает его по контроллеру:': 'Screen join opens it from controller:',
      'Один join на роль. Значение пишется в канонический атрибут, legacy-алиасы снимаются.': 'One join per role. Value is written to canonical attribute, legacy aliases are removed.',
      '◎ показать и выделить · ⧉ копия · ⎘ join · RX готовая команда. Полное редактирование join экранов — вкладка': '◎ show & select · ⧉ duplicate · ⎘ join · RX ready command. Full screen join editing — in tab',
      'Здесь виден и правится': 'Here you can view and edit',
      'каждой страницы, диалога и заставки — включая закрытые.': 'of every page, dialog and screensaver — including closed ones.',
      'копирует готовую команду для Node-RED.': 'copies a ready-to-use command for Node-RED.',
      'по умолч.': 'default',
      '＋ Страница': '＋ Page',
      '＋ С табами': '＋ Tabs Page',
      '＋ Диалог': '＋ Dialog',
      '＋ Блок табов на экран': '＋ Tabs Widget',
      'Panel Key': 'Panel Key',

      'Аналоговый диапазон и шаг': 'Analog Range & Step',
      'Знаков после запятой': 'Decimal precision',
      'Ед. измерения (suffix)': 'Unit suffix',
      'Параметр обновлён': 'Parameter updated',
      'Задержка до повтора (мс)': 'Repeat delay (ms)',
      'Интервал повтора (мс)': 'Repeat interval (ms)',
      '📁 Файл': '📁 File',
      'Цвет иконки': 'Icon color',
      /* Иконка и цвета кнопки */
      'Размер': 'Size',
      'Цвет в покое': 'Idle color',
      'Цвет при нажатии': 'Active color',
      '● Зелёный / Красный': '● Green / Red',
      '● Янтарный / Зелёный': '● Amber / Green',
      'Сброс': 'Reset',
      'нет': 'none',

      /* Вкладка Свойства и Состояния */
      'управляется через data-states': 'controlled via data-states',
      'значение': 'value',
      'Left / Top': 'Left / Top',

      /* Вкладка Join’ы и селект экранов */
      'Страницы': 'Pages',
      'Диалоги': 'Dialogs',
      'Заставка': 'Screensaver',
      'Экраны и диалоги': 'Screens & Dialogs',
      'Нет данных': 'No data',
      'экраны': 'screens',
      'диалоги': 'dialogs',

      /* Кнопки пресетов аналоговых значений */
      '0..100%': '0..100%',
      '−80..12 dB': '−80..12 dB',
      '❖ Иконка': '❖ Icon',
      'Количество состояний': 'Number of states',
      '＋ Создать кнопку с состояниями': '＋ Create Multi-State Button',
      '✦ Преобразовать в кнопку со состояниями': '✦ Convert to Multi-State',
      'Обновить': 'Update',
      'cycle (по кругу)': 'cycle (loop)',
      'set (задать значение)': 'set (fixed value)',
      /* Половинки фразы вокруг <b>containerName</b> */
      'Кнопка будет создана внутри': 'Button will be created inside',
      'и сразу настроена на переключение состояний.': 'and configured for state switching.',
      'Выбранная кнопка будет преобразована в кнопку со состояниями с привязкой к Analog join.': 'Selected button will be converted to multi-state with an Analog join.',
      'Акцент / Фон': 'Accent / Fill',
      'Оформление': 'Appearance',
      'Скругление (radius)': 'Border radius',
      'Рамка (border)': 'Border',
      'Сбросить оформление': 'Reset Appearance',
      'Контент (Flex)': 'Content (Flex)',
      'Текст (Align)': 'Text (Align)',
      '≡ Лево': '≡ Left',
      '≣ Центр': '≣ Center',
      '≢ Право': '≢ Right',
      'Слой (Z-index)': 'Layer (Z-index)',
      '▼ Ниже': '▼ Back',
      '▲ Выше': '▲ Front',
      'Слои': 'Layers',
      'Контролы': 'Controls',
      'Все теги': 'All Tags',
      /* Вкладка Слои */
      'Активный экран не найден': 'Active screen not found',
      'Клик — выделить слой (Shift+клик — в группу). Глазик 👁 приглушает слой только в редакторе, не меняя финальный код.': 'Click — select layer (Shift+click — add to group). Eye 👁 dims layer in editor only without changing output code.',
      /* Сброс оформления и подсказки во вкладке Свойства */
      'Стили оформления сброшены': 'Appearance styles reset',
      'Оставить': 'Keep',
      '🖌 Копировать стиль': '🖌 Copy Style',
      '🎨 Применить': '🎨 Paste Style',
      'Выделите элемент для копирования стиля': 'Select an element to copy style',
      'Сначала скопируйте стиль (🖌 Копировать стиль)': 'Copy a style first (🖌 Copy Style)',
      'Выделите целевой элемент или группу': 'Select a target element or group',


    };


    /* Регулярные выражения для динамических строк со счётчиками и переменными */
    var PATTERNS = [
      [/^Диагностика join’ов/, 'Join Diagnostics'],
      [/^чисто$/, 'clean'],
      [/^Сохранённый файл/, 'Saved File Verification'],
      [/^(\d+) защ\.$/, '$1 protected'],
      [/^Первый кадр/, 'First Frame'],
      [/^сброс$/, 'reset'],
      [/^как есть$/, 'as is'],
      [/^Снимок: (\d+) узлов$/, 'Snapshot: $1 nodes'],
      [/^Экран-владелец/, 'Owner Screen'],
      [/^Выравнивание группы/, 'Group Alignment'],
      [/^(\d+) эл\.$/, '$1 items'],
      [/^🗑 Удалить группу \((\d+)\)$/, '🗑 Delete Group ($1)'],
      [/^Join’ы страницы/, 'Page Joins'],
      [/^Join’ы диалога/, 'Dialog Joins'],
      [/^Join’ы заставки/, 'Screensaver Joins'],
      [/^Join’ы элемента/, 'Element Joins'],
      [/^Надписи/, 'Labels'],
      [/^Прочие data-атрибуты/, 'Other data-attributes'],
      [/^Экраны и диалоги · join/, 'Screens & Dialogs · Joins'],
      [/^Экраны и диалоги/, 'Screens & Dialogs'],
      [/^Страницы · (\d+)$/, 'Pages · $1'],
      [/^Диалоги · (\d+)$/, 'Dialogs · $1'],
      [/^Диалоги и оверлеи · (\d+)$/, 'Dialogs & Overlays · $1'],
      [/^Заставка · (\d+)$/, 'Screensaver · $1'],
      [/^— нет join —$/, '— no join —'],
      [/^Реестр/, 'Registry'],
      [/^Join’ы элементов/, 'Element Joins'],
      [/^Многосостоянийная кнопка/, 'Multi-State Button'],
      [/^Состояние (\d+)$/, 'State $1'],
      [/^Код выделенного/, 'Selected Code'],
      [/^‹› Код страница$/, '‹› Page Code'],
      [/^‹› Код диалог$/, '‹› Dialog Code'],
      [/^‹› Код заставка$/, '‹› Saver Code'],
      [/^Библиотека/, 'Component Library'],
      [/^Куда вставить копию (.+)\?$/, 'Where to insert copy ($1)?'],
      [/^ID нового узла$/, 'New node ID'],
      [/^Позиция в слое$/, 'Layer position'],
      [/^После: (.+)$/, 'After: $1'],
      [/^После последнего узла слоя$/, 'After last node in layer'],
      [/^Внутрь выделенного \((.+)\)$/, 'Inside selected ($1)'],
      [/^Исправить все \((\d+)\)$/, 'Fix All ($1)'],
      [/^Развести все \((\d+)\)$/, 'Split All ($1)'],
      [/^Выдать join из ID \((\d+)\)$/, 'Assign Join from ID ($1)'],
      [/^Оставить (.+)$/, 'Keep $1'],
      [/^⚠ Экраны без digital join: (.+)$/, '⚠ Screens without digital join: $1'],
      [/^✕ Несколько join одной роли на узле: (\d+)$/, '✕ Multiple joins for same role on node: $1'],
      [/^⚠ Один digital join на нескольких нажимаемых: (\d+)$/, '⚠ Shared digital join on pressable elements: $1'],
      [/^лишние: (.+)$/, 'extra: $1'],
      [/^значение в legacy (.+)$/, 'value in legacy $1'],
      [/^Геометрия записана в style=""$/, 'Geometry saved to style=""'],
      [/^Выделено элементов: (\d+)$/, 'Selected items: $1'],
      [/^Выравнивание применено \((\d+) эл\.\)$/, 'Alignment applied ($1 items)'],
      [/^Удалено элементов: (\d+) · Ctrl\+Z вернёт$/, 'Deleted items: $1 · Ctrl+Z to undo'],
      [/^Отменено$/, 'Undone'],
      [/^Повторено$/, 'Redone'],
      [/^Ничего не выделено$/, 'Nothing selected'],
      [/^Код в буфере$/, 'Code copied to clipboard'],
      [/^Автономный код со стилями скопирован$/, 'Baked standalone HTML copied'],
      [/^Сохранено в базу \(со стилями\)$/, 'Saved to library (with styles)'],
      [/^Вставлено поверх экрана \(можно двигать\)$/, 'Inserted floating (draggable)'],
      [/^Вставлено внутрь блока$/, 'Inserted inside container'],
      [/^Вставлено следом$/, 'Inserted after element'],
      [/^Снято лишних join-атрибутов: (\d+)$/, 'Removed duplicate join attributes: $1'],
      [/^Экранам без join выдан join из ID: (\d+)$/, 'Assigned ID-based joins to screens: $1'],
      [/^Общий digital join у (\d+) групп — вкладка Join’ы → Развести$/, 'Shared digital join in $1 groups — open Joins tab → Split'],
      [/^Panel Editor v4\.4\.2 · join экранов виден в чипе ▣(.*)$/, 'Panel Editor v4.5.4 · screen join shown in ▣ chip$1'],
      [/^Контроллер \/ Crestron/, 'Controller / Crestron'],
      [/^Вкладка «(.+)» скопирована с панелью(.*)$/, 'Tab "$1" duplicated with panel$2'],
      [/^(Пустая страница|Страница с вкладками) «(.+)» создана$/, '$1 "$2" created'],
      [/^Диалог «(.+)» создан$/, 'Dialog "$1" created'],
      [/^Удалено элементов: (\d+) \(и панелей вкладок: (\d+)\) · Ctrl\+Z вернёт$/, 'Deleted items: $1 (and tab panels: $2) · Ctrl+Z to undo'],
      [/^Аналоговый диапазон и шаг/, 'Analog Range & Step'],
      [/^Иконка/, 'Icon'],

      /* Заголовки и счетчики */
      [/^Цвета кнопки/, 'Button Colors'],
      [/^Группа: (\d+) эл\.  ·  (.+)$/, 'Group: $1 items  ·  $2'],
      [/^(\d+) шт$/, '$1 pcs'],
      [/^· экранов (\d+)$/, '· screens $1'],
      [/^узел (\d+)$/, 'node $1'],

      /* Шапка и селектор экранов (optgroup) */
      [/^Страницы · (\d+)$/, 'Pages · $1'],
      [/^Диалоги · (\d+)$/, 'Dialogs · $1'],
      [/^Заставка · (\d+)$/, 'Screensaver · $1'],

      /* Тосты при действиях */
      [/^Иконка: (.+)$/, 'Icon: $1'],
      [/^SVG-иконка загружена$/, 'SVG icon uploaded'],
      [/^Изображение загружено$/, 'Image uploaded'],
      [/^Иконка удалена$/, 'Icon removed'],
      [/^Цвета кнопки применены$/, 'Button colors applied'],
      [/^Цвета кнопки сброшены$/, 'Button colors reset'],
      [/^Применён пресет (.+)$/, 'Applied preset $1'],
      [/^Шаг кнопки: (.+)$/, 'Button step: $1'],
      [/^Блок табов добавлен.*$/, 'Tabs widget added'],
      [/^Узел перепривязан$/, 'Node rebound'],
      [/^Узел не нажимаемый — перепривязка не нужна$/, 'Node is not pressable — no rebind needed'],
      [/^Элемент отвязан от потока$/, 'Element detached from flow'],
      [/^Экран отвязывать нельзя$/, 'Screen cannot be detached'],
      [/^Карта экранов скопирована$/, 'Screens map copied'],
      [/^Join из ID выставлен: (\d+)$/, 'ID-based joins assigned: $1'],
      [/^Видимость: 1 \(показан\)$/, 'Visibility: 1 (shown)'],
      [/^Видимость: 0 \(скрыт\)$/, 'Visibility: 0 (hidden)'],
      [/^Надпись сделана статичной$/, 'Label set to static'],
      [/^String join убран \(надпись статична\)$/, 'String join removed (static label)'],
      [/^Кнопка с (\d+) состояниями создана$/, 'Created button with $1 states'],
      [/^Кнопка преобразована \((\d+) состояний\)$/, 'Button converted ($1 states)'],
      [/^Состояния удалены$/, 'States removed'],
      [/^Состояние (\d+) · иконка: (.+)$/, 'State $1 · icon: $2'],
      [/^Кнопка со состояниями/, 'Multi-State Button'],
      /* Вкладка Слои */
      [/^Слои экрана/, 'Screen Layers'],
      [/^👁 Сброс \((\d+)\)$/, '👁 Reset ($1)'],

      /* Тосты при групповом редактировании (из предыдущего шага) */
      [/^Применено к группе: (\d+) эл\.$/, 'Applied to group: $1 items'],
      [/^Выравнивание применено: (\d+) эл\.$/, 'Alignment applied: $1 items'],
      [/^Стили оформления сброшены \((\d+) эл\.\)$/, 'Appearance styles reset ($1 items)'],
      [/^Цвета применены \((\d+) эл\.\)$/, 'Colors applied ($1 items)'],
      [/^Цвета сброшены$/, 'Colors reset'],
      [/^🎨 Применить \((.+)\)$/, '🎨 Paste ($1)'],
      [/^Стиль скопирован: (.+)$/, 'Style copied: $1'],
      [/^Стиль применён \((\d+) эл\.\)$/, 'Style applied ($1 items)'],

    ];

    var ATTRS_MAP = {
      'поиск join…': 'search join…',
      'значение': 'value',
      'фон': 'background',
      'Страницы, диалоги, заставка — с их join': 'Pages, dialogs, screensaver — with digital joins',
      'Выделить активный экран · S': 'Select active screen · S',
      'Дублировать экран/диалог': 'Duplicate screen/dialog',
      'HTML в буфер': 'Copy HTML to clipboard',
      'Вставить из буфера': 'Paste HTML from clipboard',
      'Join-ы элементов · J': 'Toggle element join badges · J',
      'Сохранить рабочий файл проекта (с редактором и Tailwind) · Ctrl+S': 'Save working file (with Editor & Tailwind) · Ctrl+S',
      'Сохранить автономный билд без редактора и без Tailwind': 'Export standalone build (without Editor & Tailwind)',
      'Активный экран и его digital join': 'Active screen and its digital join',
      'Показать и выделить': 'Show & select',
      'Дублировать': 'Duplicate',
      'Скопировать join': 'Copy join',
      'Скопировать RX-команду для контроллера': 'Copy controller RX command',
      'Свободный join': 'Allocate free join',
      'Скопировать': 'Copy',
      'Убрать': 'Clear',
      'Тест 0/1 (переключить видимость)': 'Test 0/1 (toggle visibility)',
      'По левому краю': 'Align left',
      'По горизонтальному центру': 'Align center X',
      'По правому краю': 'Align right',
      'По верхнему краю': 'Align top',
      'По вертикальному центру': 'Align middle Y',
      'По нижнему краю': 'Align bottom',
      'Равные отступы по горизонтали': 'Distribute horizontally',
      'Равные отступы по вертикали': 'Distribute vertically',
      'Сделать ширину как у первого выделенного элемента': 'Match width of first selected',
      'Сделать высоту как у первого выделенного элемента': 'Match height of first selected',
      'Скопировать автономный HTML со всеми стилями': 'Copy standalone HTML with baked styles',
      'По центру экрана поверх вёрстки (absolute)': 'Center on screen as floating (absolute)',
      'Внутрь выделенного контейнера': 'Inside selected container',
      'Сразу после выделенного элемента': 'Right after selected element',
      'Сохранить рабочий файл с редактором и Tailwind (Ctrl+S)': 'Save working file with Editor and Tailwind (Ctrl+S)',
      'статичный (без join)': 'static (no join)',
      'токен Crestron': 'Crestron auth token',
      'Перепривязать выделенный элемент': 'Rebind selected element',
      'Создать пустую страницу': 'Create an empty page',
      'Создать страницу с боковым меню вкладок': 'Create a page with sidebar tabs',
      'Создать модальное окно': 'Create a modal dialog',
      /* Placeholders */
      'поиск: mic, hdmi, pc, light…': 'search: mic, hdmi, pc, light…',
      'Текст надписи': 'Label text',
      'статичный (без join)': 'static (no join)',
      'токен Crestron': 'Crestron auth token',
      'авто': 'auto',
      'нет': 'none',

      /* Titles */
      'Загрузить SVG или PNG файл': 'Upload SVG or PNG file',
      'Удалить иконку': 'Remove icon',
      'Сбросить': 'Reset',
      'Сбросить цвет': 'Reset color',
      'Сбросить оба цвета': 'Reset both colors',
      'Уменьшить шрифт': 'Decrease font size',
      'Увеличить шрифт': 'Increase font size',
      'Жирный шрифт': 'Bold font',
      'Моноширинный шрифт (для цифр)': 'Monospace font (for digits)',
      'Цвет текста': 'Text color',
      'Назначить свободный String join': 'Assign free String join',
      'Сделать статичным (убрать join)': 'Make static (remove join)',
      'Вставить блок вкладок на текущую страницу (или внутрь выделенного контейнера)': 'Insert tabs widget into current page (or selected container)',
      'Создать пустую страницу': 'Create empty page',
      'Создать страницу с боковым меню вкладок': 'Create page with sidebar tabs',
      'Создать модальное окно': 'Create modal dialog',
      'Перепривязать выделенный элемент': 'Rebind selected element',
      'Скопировать HTML': 'Copy HTML',
      'Удалить': 'Delete',
      'Записать join': 'Save join',
      'Выбрать готовую иконку из каталога': 'Choose icon from catalog',
      'Очистить иконку': 'Clear icon',
      'Убрать состояния и сделать обычной кнопкой': 'Remove states and revert to standard button',
      'Сбросить inline-стили оформления': 'Reset inline appearance styles',
      /* Плейсхолдеры и подсказки вкладки Слои */
      'поиск по тегу, тексту, join…': 'search by tag, text, join…',
      'Показать все временно скрытые глазиком слои': 'Show all layers temporarily dimmed with eye icon',
      'Временно приглушить/показать слой при верстке': 'Temporarily dim/show layer while editing',

      /* Подсказки кнопок оформления и Z-index */
      'Прижать влево': 'Align left',
      'По центру': 'Align center',
      'Прижать вправо': 'Align right',
      'Текст по левому краю': 'Text align left',
      'Текст по центру': 'Text align center',
      'Текст по правому краю': 'Text align right',
      'Опустить на слой ниже (назад)': 'Send backward (Z-index)',
      'Поднять на слой выше (вперёд)': 'Bring forward (Z-index)',
      'Скопировать стиль элемента (Ctrl+Alt+C)': 'Copy element style (Ctrl+Alt+C)',
      'Применить скопированный стиль (Ctrl+Alt+V)': 'Paste copied style (Ctrl+Alt+V)',

    };

    function tr(str) {
      if (lang !== 'en' || !str) return str;
      var trimmed = str.trim();
      if (!trimmed) return str;
      if (EXACT[trimmed]) return str.replace(trimmed, EXACT[trimmed]);
      for (var i = 0; i < PATTERNS.length; i++) {
        if (PATTERNS[i][0].test(trimmed)) {
          return str.replace(trimmed, trimmed.replace(PATTERNS[i][0], PATTERNS[i][1]));
        }
      }
      return str;
    }

    function translateTree(root) {
      if (lang !== 'en' || !root) return;
      if (root.nodeType === 3) {
        var next = tr(root.nodeValue);
        if (next !== root.nodeValue) root.nodeValue = next;
        return;
      }
      if (root.nodeType !== 1) return;
      if (root.tagName === 'TEXTAREA' || root.tagName === 'CODE') return;
      if (root.hasAttribute('title')) {
        var tt = root.getAttribute('title');
        if (ATTRS_MAP[tt]) root.setAttribute('title', ATTRS_MAP[tt]);
      }
      if (root.hasAttribute('placeholder')) {
        var ph = root.getAttribute('placeholder');
        if (ATTRS_MAP[ph]) root.setAttribute('placeholder', ATTRS_MAP[ph]);
      }
      for (var i = 0; i < root.childNodes.length; i++) {
        translateTree(root.childNodes[i]);
      }
      if (root.tagName === 'OPTGROUP' && root.hasAttribute('label')) {
        var lb = tr(root.getAttribute('label'));
        if (lb !== root.getAttribute('label')) root.setAttribute('label', lb);
      }
    }

    /* Наблюдатель за UI редактора: переводит все новые вкладки, тосты и модальные окна на лету */
    var mo = new MutationObserver(function (recs) {
      if (lang !== 'en') return;
      recs.forEach(function (r) {
        if (r.type === 'characterData' && r.target.parentElement && r.target.parentElement.closest('[data-pe-ui]')) {
          translateTree(r.target);
          return;
        }
        Array.prototype.forEach.call(r.addedNodes || [], function (n) {
          if (n.nodeType === 1 && (n.hasAttribute('data-pe-ui') || n.closest('[data-pe-ui]'))) {
            translateTree(n);
          }
        });
      });
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });

    var togBtn = document.getElementById('pe-toggle');
    if (togBtn) {
      togBtn.addEventListener('click', function () {
        if (lang === 'en') translateTree(togBtn);
      });
    }
    window.addEventListener('keydown', function (e) {
      if (lang === 'en' && e.key && e.key.toLowerCase() === 'e') {
        setTimeout(function () { var b = document.getElementById('pe-toggle'); if (b) translateTree(b); }, 0);
      }
    });


    /* Кнопка переключения языка RU / EN в верхней панели */
    var barEl = document.getElementById('pe-bar');
    var dockBtn = document.getElementById('pe-dockbtn');
    if (barEl && dockBtn) {
      var langBtn = document.createElement('button');
      langBtn.id = 'pe-lang';
      langBtn.className = 'pe-btn sm vio';
      langBtn.setAttribute('data-pe-ui', '1');
      langBtn.textContent = lang === 'en' ? 'EN' : 'RU';
      langBtn.title = 'Switch Editor Language (RU / EN)';
      langBtn.onclick = function () {
        lang = (lang === 'ru') ? 'en' : 'ru';
        try { localStorage.setItem('pe-lang', lang); } catch (e) { }
        langBtn.textContent = lang === 'en' ? 'EN' : 'RU';
        /* Перерисовываем UI редактора на выбранном языке */
        var tog = document.getElementById('pe-toggle');
        if (tog) tog.textContent = document.body.classList.contains('pe-editing') ? '✎ Правка: вкл' : '✎ Правка';
        var tabs = document.querySelectorAll('#pe-dock .pe-tab');
        var ruTabs = ['Свойства', 'Слои', 'Join’ы', 'Состояния', 'Код', 'База'];
        tabs.forEach(function (tb, idx) { if (ruTabs[idx]) tb.textContent = ruTabs[idx]; });
        var barBtns = {
          'pe-screen-sel': '▣ Экран', 'pe-dup2': '⧉ Копия', 'pe-detach': '⇱ Отвязать',
          'pe-badges-btn': '⌗ Join-ы', 'pe-joins2': '⌗ Реестр', 'pe-code2': '‹› Код',
          'pe-offset': '⤢ Отступ', 'pe-export': '💾 Сохранить', 'pe-export-clean': '📦 Сохранить без'
        };
        Object.keys(barBtns).forEach(function (id) {
          var b = document.getElementById(id);
          if (b) b.textContent = barBtns[id];
        });
        var activeTab = document.querySelector('#pe-dock .pe-tab.on');
        if (activeTab) activeTab.click();
        if (lang === 'en') {
          document.querySelectorAll('[data-pe-ui]').forEach(translateTree);
        }
      };
      barEl.insertBefore(langBtn, dockBtn);
    }

    /* Начальный перевод при запуске, если выбран английский */
    if (lang === 'en') {
      document.querySelectorAll('[data-pe-ui]').forEach(translateTree);
    }
  })();





})();