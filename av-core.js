/* =====================================================================================
   AVDEN-Studio · AV-CORE · v3.2.5 «Dual Transport»
   Controller-First Runtime for AV Touch Panels · Pluggable Transports · Declarative DOM

   Copyright (c) 2026 Alexey A. Vyakhirev (Вяхирев Алексей Алексеевич)
   Licensed under the Apache License, Version 2.0 (see LICENSE and NOTICE)

   INTEGRATION:
   <script src="av-core.js"></script>
   <script src="panel-editor.js" id="pe-script"></script> <!-- optional, for visual editing -->

   TRANSPORTS (?transport=ws|crestron|mock or data-transport on #panel-stage):
   • ws       — Universal JSON WebSocket (?ws=ws://host:port/path)
   • crestron — CrComLib / WebXPanel (?host=...&ipId=0x03&port=49200&authToken=...)
   • mock     — Built-in local controller simulator (demo & commissioning)

   PUBLIC API (window.Panel):
   • Panel.send(type, join, val)            — Send control signal to processor (TX)
   • Panel.receive(msg | type, j, v)        — Receive feedback signal from processor (RX)
   • Panel.setDigital / setAnalog / setString / setSmart(join, val) — Update UI without TX
   • Panel.showPage(id) / back()            — Screen navigation (data-screen)
   • Panel.openDialog(id) / closeDialog(id) — Modal dialog control (data-dialog)
   • Panel.wake() / sleep()                 — Wake panel / show screensaver (#splash)
   • Panel.list(join).set/add/remove/select(...) — Dynamic multi-list management
   • Panel.use(mode, cfg) / connect / disconnect / resync — Transport management
   • Panel.setJoinMap(obj) / joinMap()      — Named-to-numeric join mapping table
   • Panel.rebuild() / fit()                — DOM re-binding and stage scaling
   • Panel.diagnostics() / stats()          — Binding diagnostics and bridge status

   RELEASE NOTES (v3.2.5):
   1. Safe-by-default static text: removed automatic string join assignment and DOM
      MutationObserver overhead; text nodes update only via explicit data-join-string
      (preserving legacy data-text-lock backward compatibility).
   2. Pointer capture handling prevents stuck buttons without emitting false join=0 on leave
   3. Suppressed native touch hold context menus on touch panels.
   4. Hybrid digital pulse + analog state join support on multi-state buttons
   5. Guaranteed element hiding with data-visibility-join over flex/grid layouts
   6. This release focuses on eliminating DOM reflows and boosting frame rates on touch panels
   7. SessionStorage-backed clientId & explicit panelKey support
   8. Touch-safe scroll vs. tap discrimination inside scrollable lists
   9. Idle AudioContext auto-suspend (3s) for low CPU/audio service load in 24/7 mode
   10. Vertical Slider Resizing & LLM Prompt Refinements
   11. Multi-State Button Builder, Icon Catalog & Solid Background Fill
   ===================================================================================== */



(function () {
  'use strict';
  if (window.__avCoreLoaded) return;
  window.__avCoreLoaded = true;

  /* ===================== КОНФИГУРАЦИЯ И СОСТОЯНИЕ ===================== */
  var CORE_VERSION = '3.2.5';
  var DEFAULT_WS = 'ws://192.168.1.49:1880/socket';
  var ACTIVE_TOKENS = ['is-active', 'active', 'is-open', 'open', 'visible', 'is-visible', 'show', 'shown'];
  var DEFAULT_LIST_COLORS = ['#2DD4BF', '#38BDF8', '#E879F9', '#FBBF24', '#34D399', '#A78BFA', '#F97316'];

  var MAX_OUTBOX = 80;
  var ANALOG_MIN_LIMIT = -65535;
  var ANALOG_MAX_LIMIT = 65535;
  function clampAnalog(v) {
    var n = Number(v);
    if (isNaN(n)) return 0;
    return clamp(n, ANALOG_MIN_LIMIT, ANALOG_MAX_LIMIT);
  }

  function readNumAttr(el, attr) {
    if (!el || !el.hasAttribute(attr)) return NaN;
    var raw = String(el.getAttribute(attr) || '').trim();
    if (raw === '') return NaN;
    var n = Number(raw);
    return isNaN(n) ? NaN : n;
  }

  function getMeterBounds(m) {
    var host = m && m.host, fill = m && m.fill;
    var min = readNumAttr(host, 'data-min');
    if (isNaN(min)) min = readNumAttr(fill, 'data-min');
    var max = readNumAttr(host, 'data-max');
    if (isNaN(max)) max = readNumAttr(fill, 'data-max');
    if (isNaN(min)) min = 0;
    if (isNaN(max)) max = 100;
    return { min: clampAnalog(min), max: clampAnalog(max) };
  }

  function getRangeBounds(r) {
    var min = readNumAttr(r, 'min');
    var max = readNumAttr(r, 'max');
    var step = readNumAttr(r, 'step');
    if (isNaN(min)) min = 0;
    if (isNaN(max)) max = 100;
    if (isNaN(step) || step <= 0) step = 1;
    return { min: clampAnalog(min), max: clampAnalog(max), step: step };
  }

  function getAnalogBounds(j) {
    var min = NaN, max = NaN, step = NaN;
    var ranges = domIndex.range.get(j) || [];
    for (var i = 0; i < ranges.length; i++) {
      var rb = getRangeBounds(ranges[i]);
      if (isNaN(min) && ranges[i].hasAttribute('min') && ranges[i].getAttribute('min').trim() !== '') min = rb.min;
      if (isNaN(max) && ranges[i].hasAttribute('max') && ranges[i].getAttribute('max').trim() !== '') max = rb.max;
      if (isNaN(step) && ranges[i].hasAttribute('step') && ranges[i].getAttribute('step').trim() !== '') step = rb.step;
    }
    var meters = domIndex.meter.get(j) || [];
    for (var m = 0; m < meters.length; m++) {
      var mb = getMeterBounds(meters[m]);
      var el = meters[m].host || meters[m].fill;
      if (isNaN(min) && el && String(el.getAttribute('data-min') || '').trim() !== '') min = mb.min;
      if (isNaN(max) && el && String(el.getAttribute('data-max') || '').trim() !== '') max = mb.max;
    }
    if (isNaN(min)) min = 0;
    if (isNaN(max)) max = 100;
    if (isNaN(step) || step <= 0) step = 1;
    return { min: clampAnalog(min), max: clampAnalog(max), step: step };
  }



  function stepPrecision(step) {
    var s = String(step);
    var dot = s.indexOf('.');
    return dot >= 0 ? (s.length - dot - 1) : 0;
  }

  function roundByStep(val, step) {
    var p = stepPrecision(step);
    if (p <= 0) return Math.round(val);
    var k = Math.pow(10, p);
    return Math.round(val * k) / k;
  }



  var state = {
    version: CORE_VERSION,
    transport: 'auto',
    wsUrl: DEFAULT_WS,
    host: '', ipId: '',
    online: false,
    bridgeReady: false,
    manualOffline: false,
    awake: true,
    activePage: null,
    pageHistory: [],
    digital: Object.create(null),
    analog: Object.create(null),
    analogRaw: Object.create(null),
    string: Object.create(null),
    smart: Object.create(null),
    lists: Object.create(null),
    selectedListItem: Object.create(null),
    routes: Object.create(null),
    camPoses: Object.create(null),
    soundEnabled: true,
    clockControlled: false,
    echo: false,
    analogScaleDefault: 1,
    smartSerial: false,
    autoJoin: false
  };

  var outbox = [];
  var pageMap = new Map();
  var dialogMap = new Map();
  var autoStrCounter = 300;
  var autoDigCounter = 900;

  var audioCtx = null;
  var audioIdleTimer = null;

  var clockTimer = null;
  var logSubscribers = [];
  var utf8Decoder = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8', { fatal: true }) : null;

  var joinMap = Object.create(null);
  var reverseMap = Object.create(null);
  var warnedLocal = new Set();

  /* ===================== УТИЛИТЫ ===================== */
  function emit(name, detail) {
    try { document.dispatchEvent(new CustomEvent('av:' + name, { detail: detail })); } catch (e) {}
  }
  function normJoin(j) { return j == null ? '' : String(j).trim(); }
  function isNum(v) { return /^\d+$/.test(String(v)); }
  function formatJoinOut(j) { var s = normJoin(j); return isNum(s) ? Number(s) : s; }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function getAttr(el, names) {
    for (var i = 0; i < names.length; i++) {
      var v = el.getAttribute(names[i]);
      if (v != null && v.trim() !== '') return v.trim();
    }
    return '';
  }
  function getDigitalJoin(el) { return getAttr(el, ['data-join-digital', 'data-digital-join', 'data-cmd-join']); }
  function getAnalogJoin(el) { return getAttr(el, ['data-join-analog', 'data-analog-join']); }
  function getStringJoin(el) { return getAttr(el, ['data-join-string', 'data-text-join']); }
  function isEditorNode(el) { return !!(el && el.closest && el.closest('[data-pe-ui]')); }

  function isLockedText(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hasAttribute('data-join-string') || el.hasAttribute('data-text-join')) return false;
    return el.hasAttribute('data-text-lock') || !!(el.closest && el.closest('[data-text-lock]'));
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toBool(v) {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    var s = String(v).trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'on' || s === 'yes';
  }
  function parseJSONAttr(el, attr) {
    if (!el) return null;
    var raw = el.getAttribute(attr);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { console.warn('[AV] invalid JSON in ' + attr, e); return null; }
  }
  function fixUtf8FromLatin1(str) {
    if (!utf8Decoder || !str || !/[\u0080-\u00FF]/.test(str)) return str;
    try {
      var bytes = new Uint8Array(str.length);
      for (var i = 0; i < str.length; i++) {
        var code = str.charCodeAt(i);
        if (code > 255) return str;
        bytes[i] = code;
      }
      return utf8Decoder.decode(bytes);
    } catch (e) { return str; }
  }
  function stageRoot() { return document.querySelector('[data-panel-root], #panel-stage'); }
  function urlParams() { return new URLSearchParams(window.location.search); }


/* ===================== ЗВУКОВОЙ ОТКЛИК ===================== */
  function scheduleAudioSuspend() {
    clearTimeout(audioIdleTimer);
    audioIdleTimer = setTimeout(function () {
      if (audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
        try {
          audioCtx.suspend().catch(function () {});
        } catch (e) {}
      }
    }, 3000); // Усыпляем звуковой движок через 3 секунды после последнего клика
  }

  function renderTone(kind) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    
    // Освобождаем узлы из памяти сразу после завершения звука
    osc.onended = function () {
      try { osc.disconnect(); gain.disconnect(); } catch (e) {}
    };

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880.00, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now); osc.stop(now + 0.23);
    } else if (kind === 'error') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(165, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now); osc.stop(now + 0.26);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.start(now); osc.stop(now + 0.035);
    }
    scheduleAudioSuspend();
  }

  function playFeedbackSound(kind) {
    if (!state.soundEnabled) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().then(function () {
          renderTone(kind);
        }).catch(function () {});
      } else {
        renderTone(kind);
      }
    } catch (e) {}
  }



  /* ===================== КАРТА JOIN’ОВ ===================== */
  function normalizeMapEntry(v) {
    if (v == null) return null;
    if (typeof v === 'number' || (typeof v === 'string' && isNum(v))) return { n: String(v), t: '', scale: 1, smart: false };
    if (typeof v === 'object') {
      var n = v.n != null ? String(v.n) : (v.join != null ? String(v.join) : '');
      if (!isNum(n)) return null;
      return {
        n: n,
        t: v.t || v.type ? String(v.t || v.type).toLowerCase().charAt(0) : '',
        scale: Number(v.scale) > 0 ? Number(v.scale) : 1,
        smart: !!v.smart
      };
    }
    return null;
  }
  function rebuildReverse() {
    reverseMap = Object.create(null);
    Object.keys(joinMap).forEach(function (name) {
      ['b', 'n', 's'].forEach(function (t) {
        var e = joinMap[name];
        if (e.t && e.t !== t) return;
        var key = t + ':' + e.n;
        if (!reverseMap[key]) reverseMap[key] = [];
        if (reverseMap[key].indexOf(name) < 0) reverseMap[key].push(name);
      });
    });
  }
  function setJoinMap(obj, silent) {
    if (!obj || typeof obj !== 'object') return 0;
    var count = 0;
    Object.keys(obj).forEach(function (name) {
      var e = normalizeMapEntry(obj[name]);
      if (!e) return;
      if (e.scale === 1 && state.analogScaleDefault !== 1) e.scaleForAnalog = state.analogScaleDefault;
      joinMap[normJoin(name)] = e;
      count++;
    });
    rebuildReverse();
    if (!silent) { resubscribe(); emit('joinmap', { count: count }); }
    return count;
  }


function loadConfigFromMarkup() {
    var root = stageRoot() || document.documentElement;
    var p = urlParams();
    var m = parseJSONAttr(document.querySelector('[data-join-map]'), 'data-join-map');
    if (m) setJoinMap(m, true);
    var gs = Number(root.getAttribute('data-analog-scale'));
    state.analogScaleDefault = gs > 0 ? gs : 1;
    state.smartSerial = root.hasAttribute('data-smart-serial');
    state.autoJoin = root.hasAttribute('data-auto-join') ||
                     document.documentElement.hasAttribute('data-auto-join') ||
                     p.get('autoJoin') === '1';
  }

  function crTypeOf(type) {
    var t = String(type).toLowerCase();
    if (t === 'digital' || t === 'd' || t === 'b') return 'b';
    if (t === 'analog' || t === 'a' || t === 'n') return 'n';
    return 's';
  }
  function resolveOut(type, join) {
    var name = normJoin(join), t = crTypeOf(type), mapped = joinMap[name];
    if (mapped) {
      var mt = mapped.t || t;
      var sc = mt === 'n' ? (mapped.scale !== 1 ? mapped.scale : (mapped.scaleForAnalog || state.analogScaleDefault)) : 1;
      return { n: mapped.n, t: mt, scale: sc, smart: mapped.smart, name: name };
    }
    if (isNum(name)) return { n: name, t: t, scale: t === 'n' ? state.analogScaleDefault : 1, smart: false, name: name };
    return null;
  }
  function resolveIn(crType, n) {
    var names = reverseMap[crType + ':' + String(n)];
    if (names && names.length) {
      return names.map(function (name) {
        var e = joinMap[name];
        var sc = crType === 'n' ? (e.scale !== 1 ? e.scale : (e.scaleForAnalog || state.analogScaleDefault)) : 1;
        return { name: name, scale: sc, smart: e.smart };
      });
    }
    return [{ name: String(n), scale: crType === 'n' ? state.analogScaleDefault : 1, smart: false }];
  }

  /* ===================== СЛОЙ ТРАНСПОРТА ===================== */
  var driver = null;
  var driverApi = null;


  var _lastWsKey = '';
  function status(online, text) {
    state.online = !!online;
    var label = text || (online ? 'Controller · online' : 'Controller · offline');
    setDigital('ctrl.online', online ? 1 : 0);
    setString('ctrl.status', label);

    var key = (state.online ? '1' : '0') + '|' + state.transport + '|' + state.wsUrl + '|' + label;
    if (key !== _lastWsKey) {
      _lastWsKey = key;
      emit('ws', { online: state.online, text: label, url: state.wsUrl, transport: state.transport });
    }
  }



var OUTBOX_TTL_MS = 2000;

  function enqueue(msg, r) {
    var t = String(msg.type || '').toLowerCase();
    var key = t + ':' + normJoin(msg.join);
    var now = Date.now();
    // Для аналоговых/строковых/smart сигналов обновляем последнее значение вместо накопления дублей
    if (t === 'analog' || t === 'string' || t === 'smart') {
      for (var i = outbox.length - 1; i >= 0; i--) {
        var prev = outbox[i].msg;
        if (String(prev.type || '').toLowerCase() + ':' + normJoin(prev.join) === key) {
          outbox[i] = { msg: msg, r: r, queuedAt: now };
          return;
        }
      }
    }
    outbox.push({ msg: msg, r: r, queuedAt: now });
    if (outbox.length > MAX_OUTBOX) outbox.shift();
  }

  function flushOutbox() {
    if (!driverApi || !outbox.length || state.manualOffline) return;
    if (driverApi.state && !driverApi.state().open) return;
    var now = Date.now();
    var pending = outbox.splice(0, outbox.length);
    for (var i = 0; i < pending.length; i++) {
      if (now - (pending[i].queuedAt || now) > OUTBOX_TTL_MS) continue;
      try { driverApi.publish(pending[i].msg, pending[i].r); }
      catch (e) {
        for (var k = pending.length - 1; k >= i; k--) {
          outbox.unshift(pending[k]);
        }
        break;
      }
    }
  }


  function sendControlSignal(type, join, value, extra) {

  if (type && typeof type === 'object') {
    var m = type;
    var v = m.value !== undefined ? m.value : (m.val !== undefined ? m.val : m.text);
    return sendControlSignal(m.type, m.join, v, m.ts ? { ts: m.ts } : null);
  }
    var jStr = normJoin(join);
    if (!jStr) return;
    var msg = Object.assign({ type: String(type), join: formatJoinOut(join), value: value, ts: Date.now() }, extra || {});
    emit('log', { dir: 'TX', msg: msg });
    logSubscribers.forEach(function (fn) { try { fn({ dir: 'TX', msg: msg }); } catch (e) {} });
    if (state.echo) simulateControllerEcho(msg);

    var r = resolveOut(type, jStr);
    if (!driverApi) { enqueue(msg, r); return msg; }
    if (driverApi.caps.named && !r) r = { n: jStr, t: crTypeOf(type), scale: 1, smart: true, name: jStr };
    if (!r) {
      if (!warnedLocal.has(jStr)) {
        warnedLocal.add(jStr);
        console.info('[AV] join "' + jStr + '" is local: no numeric mapping in data-join-map for ' + state.transport + ' mode');
      }
      return msg;
    }
    if (state.manualOffline) { enqueue(msg, r); return msg; }
    try { driverApi.publish(msg, r); } catch (e) { enqueue(msg, r); }
    return msg;
  }

  function receiveControlSignal(msgOrType, join, value) {
    var msg = (typeof msgOrType === 'object' && msgOrType !== null) ? msgOrType : { type: msgOrType, join: join, value: value };
    if (!msg || !msg.type || msg.join == null) return;
    emit('log', { dir: 'RX', msg: msg });
    logSubscribers.forEach(function (fn) { try { fn({ dir: 'RX', msg: msg }); } catch (e) {} });
    var t = String(msg.type).toLowerCase(), j = normJoin(msg.join);
    var v = msg.value !== undefined ? msg.value : (msg.val !== undefined ? msg.val : msg.text);
    if (t === 'digital' || t === 'd' || t === 'b') setDigital(j, v, msg);
    else if (t === 'analog' || t === 'a' || t === 'n') setAnalog(j, v);
    else if (t === 'string' || t === 's' || t === 'text') setString(j, v);
    else if (t === 'smart' || t === 'm') setSmart(j, v, msg);
  }

  /* сбор всех join’ов разметки — нужен драйверам с подпиской */
  function collectJoinRefs() {
    var refs = [];
    var push = function (el, name, type) { if (name && !isEditorNode(el)) refs.push({ name: normJoin(name), type: type }); };
    document.querySelectorAll('[data-join-digital],[data-digital-join],[data-cmd-join],[data-mute-join],[data-power-for],[data-preset-save],[data-enter-join]')
      .forEach(function (el) {
        push(el, getDigitalJoin(el), 'digital');
        push(el, el.getAttribute('data-mute-join'), 'digital');
        push(el, el.getAttribute('data-power-for'), 'digital');
        push(el, el.getAttribute('data-preset-save'), 'digital');
        push(el, el.getAttribute('data-enter-join'), 'digital');
      });
    document.querySelectorAll('[data-join-analog],[data-analog-join],[data-readout-for],[data-brightness-for],[data-state-join]')
      .forEach(function (el) {
        push(el, getAnalogJoin(el), 'analog');
        push(el, getAttr(el, ['data-readout-for', 'data-brightness-for', 'data-state-join', 'data-step-for']), 'analog');  
      });

    document.querySelectorAll('[data-join-string],[data-text-join],[data-join-placeholder],[data-char-join]')
      .forEach(function (el) {
        push(el, getStringJoin(el), 'string');
        push(el, el.getAttribute('data-join-placeholder'), 'string');
        push(el, el.getAttribute('data-char-join'), 'string');
      });
    document.querySelectorAll('[data-join-smart],[data-list-join]').forEach(function (el) {
      push(el, el.getAttribute('data-join-smart'), 'smart');
      push(el, el.getAttribute('data-list-join'), 'smart');
    });
    Object.keys(joinMap).forEach(function (name) {
      var t = joinMap[name].t;
      refs.push({ name: name, type: t === 'b' ? 'digital' : t === 'n' ? 'analog' : 'string' });
    });
    return refs;
  }
  function resubscribe() {
    if (driverApi && typeof driverApi.subscribe === 'function') driverApi.subscribe(collectJoinRefs(), resolveOut, onDriverRx);
  }

  function onDriverRx(crType, n, raw) {
    resolveIn(crType, n).forEach(function (t) {
      if (crType === 'b') receiveControlSignal('digital', t.name, raw ? 1 : 0);
      else if (crType === 'n') {
        var numVal = Number(raw);
        var bounds = getAnalogBounds(t.name);
        if (bounds.min < 0 && numVal > 32767) {
          numVal = numVal - 65536;
        }
        receiveControlSignal('analog', t.name, clampAnalog(numVal / (t.scale || 1)));
      }
      else {
        var str = raw == null ? '' : fixUtf8FromLatin1(String(raw));
        var routed = false;
        if (t.smart || state.smartSerial) {
          var s = str.trim();
          if (s.charAt(0) === '{' || s.charAt(0) === '[') {
            try { var o = JSON.parse(s); if (o && typeof o === 'object') { receiveControlSignal('smart', t.name, o); routed = true; } } catch (e) {}
          }
        }
        if (!routed) receiveControlSignal('string', t.name, str);
      }
    });
  }




  function resetOnReconnect() {
    // 1. Digital: сбрасываем в 0 всё, кроме системных, экранов/диалогов и элементов с data-local
    Object.keys(state.digital).forEach(function (j) {
      if (j === 'ctrl.online' || j === 'panel.sound') return;
      if (pageMap.has(j) || dialogMap.has(j)) return;
      if (domIndex.splash && getDigitalJoin(domIndex.splash) === j) return;
      var els = domIndex.dig.get(j) || [];
      var hasLocal = els.some(function (el) { return el && el.hasAttribute('data-local'); });
      if (!hasLocal) setDigital(j, 0);
    });

    // 2. Analog: возвращаем слайдеры к исходному value из разметки (или в min шкалы)
    Object.keys(state.analog).forEach(function (j) {
      var ranges = domIndex.range.get(j) || [];
      var bounds = getAnalogBounds(j);
      var defVal = bounds.min;
      if (ranges.length && ranges[0].hasAttribute('value')) {
        defVal = Number(ranges[0].getAttribute('value'));
        if (isNaN(defVal)) defVal = bounds.min;
      }
      setAnalog(j, defVal);
    });


    // 3. String: возвращаем исходный текст из data-pe-init-text (или ""), не трогая часы и статус
    Object.keys(state.string).forEach(function (j) {
      if (j === 'ctrl.status' || /^sys\./.test(j)) return;
      var els = domIndex.str.get(j) || [];
      var orig = '';
      if (els.length && els[0].hasAttribute('data-pe-init-text')) {
        orig = els[0].getAttribute('data-pe-init-text') || '';
      }
      setString(j, orig);
    });

    // В самом конце resetOnReconnect():
    document.querySelectorAll('[data-initial="1"]').forEach(function (el) {
      if (isEditorNode(el)) return;
      var j = getDigitalJoin(el);
      if (j && !pageMap.has(j) && !dialogMap.has(j)) setDigital(j, 1);
    });

  }




  /* ---------- ДРАЙВЕР: универсальный JSON WebSocket (Resilient v2) ---------- */
  function driverWS() {
    var ws = null;
    var retryTimer = null;
    var connectTimer = null;
    var hbTimer = null;
    var attempts = 0;
    var everConnected = false;
    var manual = false;
    var url = DEFAULT_WS;
    var lastRxAt = 0;
    var lastPingAt = 0;

    var instanceId = '';
    try {
      instanceId = sessionStorage.getItem('av_client_id');
      if (!instanceId) {
        instanceId = 'inst_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
        sessionStorage.setItem('av_client_id', instanceId);
      }
    } catch (e) {
      instanceId = 'inst_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
    }

    var lastHelloAt = 0;
    function sendHello(isReconnect, force) {
      var now = Date.now();
      if (!force && now - lastHelloAt < 2000) return;
      lastHelloAt = now;

      var root = stageRoot() || document.documentElement;
      var explicitKey = urlParams().get('panel') ||
                        (root && root.getAttribute('data-panel-key')) ||
                        document.documentElement.getAttribute('data-panel-key') || '';

      sendControlSignal('smart', 'panel.hello', {
        panel: document.title || 'AV-Panel',
        panelKey: explicitKey.trim(),
        clientId: instanceId,
        version: CORE_VERSION,
        page: state.activePage || '',
        reconnected: !!isReconnect
      });
    }



    var CONNECT_TIMEOUT_MS = 8000;
    var PING_INTERVAL_MS = 10000;
    var RX_TIMEOUT_MS = 26000;


    function toWireJoin(j) {
      var s = normJoin(j);
      if (!s || s === 'panel.hello' || s.indexOf('user.') === 0) return s;
      return 'user.' + s;
    }

    function fromWireJoin(j) {
      var s = normJoin(j);
      return s.indexOf('user.') === 0 ? s.slice(5) : s;
    }



    function clearTimers() {
      clearTimeout(retryTimer); retryTimer = null;
      clearTimeout(connectTimer); connectTimer = null;
      clearInterval(hbTimer); hbTimer = null;
    }

    function sendRaw(obj) {
      if (!ws || ws.readyState !== 1) return false;
      try {
        ws.send(JSON.stringify(obj));
        return true;
      } catch (e) {
        return false;
      }
    }

    function startHeartbeat() {
      clearInterval(hbTimer);
      lastRxAt = Date.now();
      lastPingAt = 0;
      hbTimer = setInterval(function () {
        if (!ws || ws.readyState !== 1) return;
        var now = Date.now();
        // Если от сервера давно не было никаких данных (ни рабочих пакетов, ни pong)
        if (now - lastRxAt > RX_TIMEOUT_MS) {
          console.warn('[AV-WS] controller response timeout (' + Math.round((now - lastRxAt) / 1000) + 's), reconnecting…');
          try { ws.close(); } catch (e) {}
          return;
        }
        // Отправляем ping только если канал простаивает больше PING_INTERVAL_MS
        if (now - lastRxAt >= PING_INTERVAL_MS && now - lastPingAt >= PING_INTERVAL_MS) {
          lastPingAt = now;
          sendRaw({ type: 'ping', ts: now });
        }
      }, 3000);
    }

function connect(cfg) {
  if (typeof cfg === 'string') cfg = { url: cfg };
  cfg = cfg || {};
  var p = urlParams();
  var root = stageRoot() || document.documentElement;
  url = cfg.url || p.get('ws') || root.getAttribute('data-ws-url') || DEFAULT_WS;
  state.wsUrl = url;
      manual = false;
      clearTimers();
      if (ws) {
        try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); } catch (e) {}
        ws = null;
      }
      status(false, attempts > 0 ? ('Reconnecting (#' + attempts + ')…') : 'Connecting…');

      var sock;
      try {
        sock = new WebSocket(url);
      } catch (e) {
        status(false, 'Invalid WS URL');
        schedule();
        return;
      }
      ws = sock;

      connectTimer = setTimeout(function () {
        if (ws === sock && sock.readyState === 0) {
          console.warn('[AV-WS] connection timeout (' + CONNECT_TIMEOUT_MS + 'ms)');
          try { sock.close(); } catch (e) {}
        }
      }, CONNECT_TIMEOUT_MS);

      sock.onopen = function () {
        if (ws !== sock) return;
        clearTimeout(connectTimer); connectTimer = null;
        var isReconnect = everConnected;
        everConnected = true;
        attempts = 0;
        lastRxAt = Date.now();
        status(true, 'Controller · online');
        startHeartbeat();
        if (isReconnect) resetOnReconnect();


        sendHello(isReconnect, true);


        flushOutbox(); 
      };

      sock.onmessage = function (ev) {
        if (ws !== sock) return;
        lastRxAt = Date.now();
        try {
          var d = JSON.parse(ev.data);
          var list = Array.isArray(d) ? d : [d];
          for (var i = 0; i < list.length; i++) {
            var item = list[i];
            if (!item || typeof item !== 'object') continue;
            var t = String(item.type || '').toLowerCase();
            if (t === 'pong') continue;
            if (t === 'ping') { sendRaw({ type: 'pong', ts: item.ts || Date.now() }); continue; }
            if (typeof item.join === 'string' && item.join.indexOf('user.') === 0) {
              item = Object.assign({}, item, { join: fromWireJoin(item.join), _isUser: true });
            }
            receiveControlSignal(item);

          }
        } catch (e) {
          console.warn('[AV] non-JSON message from controller', ev.data);
        }
      };

      sock.onerror = function () {};

      sock.onclose = function () {
        if (ws !== sock) return;
        clearTimers();
        ws = null;
        status(false, 'Controller · offline');
        if (!manual) schedule();
      };
    }

    function schedule() {
      clearTimeout(retryTimer);
      attempts++;
      var base = Math.min(15000, 1200 * Math.pow(1.65, Math.min(attempts - 1, 6)));
      var jitter = Math.round(base * (0.75 + Math.random() * 0.5));
      retryTimer = setTimeout(function () {
        if (!manual && state.transport === 'ws') connect({ url: url });
      }, jitter);
    }

    function nudge() {
      if (manual || state.transport !== 'ws' || state.manualOffline) return;
      if (!ws || ws.readyState === 3) {
        attempts = 0;
        connect({ url: url });
      } else if (ws.readyState === 1) {
        lastPingAt = Date.now();
        sendRaw({ type: 'ping', ts: lastPingAt });
      }
    }

    if (!window._avWsRecoveryBound) {
      window._avWsRecoveryBound = true;
      window.addEventListener('online', function () {
        if (driverApi && typeof driverApi.nudge === 'function') driverApi.nudge();
      });


   document.addEventListener('visibilitychange', function () {
     if (!document.hidden && driverApi) {
       var st = driverApi.state ? driverApi.state() : null;
       var stale = !st || !st.open || (st.lastRxAgeMs != null && st.lastRxAgeMs > 20000);
       if (typeof driverApi.nudge === 'function') driverApi.nudge();
       if (stale && typeof driverApi.rehello === 'function') driverApi.rehello();
     }
   });



    }

    return {
      name: 'ws',
      caps: { named: true, smart: true, analogMax: 100, serialMax: 0, subscription: false },
      connect: connect,
      nudge: nudge,
      rehello: function () { sendHello(true, false); },
      disconnect: function () {
        manual = true;
        clearTimers();
        if (ws) {
          try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); } catch (e) {}
          ws = null;
        }
        status(false, 'Disconnected');
      },
      publish: function (msg) {
        if (!ws || ws.readyState !== 1) throw new Error('ws closed');
        ws.send(JSON.stringify({ type: msg.type, join: toWireJoin(msg.join), value: msg.value }));
      },
      subscribe: function () {},
      state: function () {
        return {
          open: !!(ws && ws.readyState === 1),
          url: url,
          attempts: attempts,
          lastRxAgeMs: lastRxAt ? (Date.now() - lastRxAt) : null
        };
      }
    };
  }


  /* ---------- ДРАЙВЕР: Crestron CrComLib / WebXPanel ---------- */
  function driverCrestron() {
    

    var subscribed = { b: new Set(), n: new Set(), s: new Set() };
    var eventsBound = false;
    var activeWxp = null;
    var connectingUntil = 0;

    function connect(cfg) {
      if (typeof cfg === 'string') {
        // Если передали строку из инпута дебаггера вида "wss://192.168.1.62:49200 (IP-ID 0x03)" — вытаскиваем чистый host
        var m = cfg.match(/^(?:wss?:\/\/)?([^:/\s(]+)/i);
        cfg = { host: m ? m[1] : '' };
      }
      cfg = cfg || {};
      var p = urlParams();
      var root = stageRoot() || document.documentElement;
      var attr = function (name) { return (root.getAttribute(name) || '').trim(); };

      var host = cfg.host || p.get('host') || attr('data-host') || window.location.hostname || '';
      var ipId = cfg.ipId || p.get('ipId') || attr('data-ipid') || attr('data-ip-id') || '0x03';
      var port = Number(cfg.port || p.get('port') || attr('data-port')) || 49200;
      var roomId = cfg.roomId || p.get('roomId') || attr('data-room-id') || attr('data-roomid') || '';
      var authToken = cfg.authToken || p.get('authToken') || attr('data-auth-token') || attr('data-authtoken') || '';

      state.host = host;
      state.ipId = ipId;
      state.wsUrl = host ? ('wss://' + host + ':' + port + ' (IP-ID ' + ipId + ')') : 'local bridge';

      var WXP = window.WebXPanel;
      var inContainer = WXP && typeof WXP.runsInContainerApp === 'function' ? WXP.runsInContainerApp() : false;
      var pkg = WXP && typeof WXP.getWebXPanel === 'function' ? WXP.getWebXPanel(!inContainer) : null;
      var wxp = pkg && (pkg.WebXPanel || pkg.default || pkg);
      var ev = (pkg && pkg.WebXPanelEvents) || {};
      activeWxp = wxp;

      if (inContainer) {
        state.bridgeReady = !!window.CrComLib;
        status(state.bridgeReady, state.bridgeReady ? 'Crestron · touchpanel' : 'Waiting for CrComLib');
      } else if (wxp && typeof wxp.initialize === 'function') {
        if (!eventsBound) {
          eventsBound = true;
          if (pkg && typeof pkg.enableDebugging === 'function' && p.get('debug') === '1') pkg.enableDebugging();
          wxp.addEventListener(ev.CONNECT_CIP || 'connect-cip', function () {
            state.bridgeReady = true;
            status(true, 'Crestron · online');
            resubscribe();
            flushOutbox();
            connectingUntil = 0;
          });
          wxp.addEventListener(ev.DISCONNECT_CIP || 'disconnect-cip', function () {
            status(false, 'Crestron · offline');
            connectingUntil = 0;
          });
          wxp.addEventListener(ev.ERROR_WS || 'error-ws', function (e) {
            console.error('[WebXPanel WS]', e);
            status(false, 'WebXPanel WS error');
            connectingUntil = 0;
          });
          wxp.addEventListener(ev.NOT_AUTHORIZED || 'not-authorized', function () {
            status(false, 'Crestron · authToken required');
            connectingUntil = 0;
          });
        }

        // Если уже было открыто соединение — мягко закрываем перед повторной инициализацией
        if (typeof wxp.disconnect === 'function') {
          try { wxp.disconnect(); } catch (e) {}
        }

        var conf = Object.assign({}, pkg.WebXPanelConfigParams || {});
        conf.host = host;
        conf.ipId = ipId;
        conf.port = port;
        if (host) conf.tokenUrl = 'https://' + host + '/cws/websocket/getWebSocketToken';
        if (roomId) conf.roomId = roomId;
        if (authToken) conf.authToken = authToken;

          connectingUntil = Date.now() + 4500;
        status(false, 'Connecting to processor…');
        setTimeout(function () {
          try {
            wxp.initialize(conf);
          } catch (e) {
            console.error('[WebXPanel] initialize', e);
          }
        }, 50);


        state.bridgeReady = !!window.CrComLib;
      } else {
        state.bridgeReady = !!window.CrComLib;
        status(false, state.bridgeReady ? 'CrComLib without WebXPanel' : 'Waiting for CrComLib bridge');
      }
      resubscribe();
    }



    return {
      name: 'crestron',
      caps: { named: false, smart: false, analogMax: 65535, serialMax: 255, subscription: true },
      connect: connect,
      disconnect: function () {
        connectingUntil = 0;
        if (activeWxp && typeof activeWxp.disconnect === 'function') {
          try { activeWxp.disconnect(); } catch (e) {}
        }
        if (window.CrComLib && typeof window.CrComLib.unsubscribeState === 'function') {
          ['b', 'n', 's'].forEach(function (t) {
            subscribed[t].forEach(function (n) { try { window.CrComLib.unsubscribeState(t, n); } catch (e) {} });
            subscribed[t].clear();
          });
        } else { subscribed.b.clear(); subscribed.n.clear(); subscribed.s.clear(); }
        status(false, 'Crestron · disconnected');
      },

      publish: function (msg, r) {
        if (!window.CrComLib) throw new Error('no CrComLib');
        if (r.t === 'b') window.CrComLib.publishEvent('b', r.n, toBool(msg.value));
        else if (r.t === 'n') {
          var scaled = Math.round((Number(msg.value) || 0) * (r.scale || 1));
          if (scaled < 0 && scaled >= -32768) {
            scaled = 65536 + scaled;
          }
          window.CrComLib.publishEvent('n', r.n, clamp(scaled, 0, ANALOG_MAX_LIMIT));
        }
        else {
          var payload = (String(msg.type).toLowerCase() === 'smart' && msg.value != null && typeof msg.value === 'object')
            ? JSON.stringify(msg.value) : (msg.value == null ? '' : String(msg.value));
          window.CrComLib.publishEvent('s', r.n, payload);
        }
      },

      subscribe: function (refs, resolve, onRx) {
        if (!window.CrComLib) return;
        var seen = new Set();
        refs.forEach(function (ref) {
          var r = resolve(ref.type, ref.name);
          if (!r) return;
          var key = r.t + ':' + r.n;
          if (seen.has(key) || subscribed[r.t].has(r.n)) return;
          seen.add(key);
          subscribed[r.t].add(r.n);
          
          var t = r.t, n = r.n;
          var initializing = true;
          try {
            window.CrComLib.subscribeState(t, n, function (val) {
              if (initializing && t === 's' && (val == null || val === '')) return;
              onRx(t, n, val);
            });
          } catch (e) { subscribed[t].delete(n); }
          initializing = false;


        });
      },
      resync: function () { subscribed.b.clear(); subscribed.n.clear(); subscribed.s.clear(); resubscribe(); },
      
state: function () {
  return {
    open: state.online || Date.now() < connectingUntil,
    url: state.wsUrl,
    subscribed: { b: subscribed.b.size, n: subscribed.n.size, s: subscribed.s.size }
  };
}


    };
  }

  /* ---------- ДРАЙВЕР: локальный имитатор ---------- */
  function driverMock() {
    return {
      name: 'mock',
      caps: { named: true, smart: true, analogMax: 100, serialMax: 0, subscription: false },
      connect: function () { state.wsUrl = 'mock://local'; status(true, 'Demo · simulator'); },
      disconnect: function () { status(false, 'Demo · disabled'); },
      publish: function (msg) { setTimeout(function () { simulateControllerEcho(msg, true); }, 60); },
      subscribe: function () {},
      state: function () { return { open: state.online, url: 'mock://local' }; }
    };
  }

  var DRIVERS = { ws: driverWS, crestron: driverCrestron, mock: driverMock };


  function detectMode() {
    var p = urlParams();
    var root = stageRoot() || document.documentElement;
    var forced = p.get('transport') || root.getAttribute('data-transport');
    if (forced && DRIVERS[forced]) return forced;

    // Если библиотека Crestron уже загружена ИЛИ её скрипт есть в HTML-разметке — сразу crestron
    if (window.CrComLib || window.WebXPanel ||
        document.querySelector('script[src*="cr-com-lib"],script[src*="webxpanel"]')) {
      return 'crestron';
    }

    return 'ws';
  }

  function useTransport(mode, cfg) {
    mode = mode === 'auto' || !mode ? detectMode() : mode;
    if (!DRIVERS[mode]) { console.warn('[AV] unknown transport', mode); return false; }
    if (driverApi && typeof driverApi.disconnect === 'function') { try { driverApi.disconnect(); } catch (e) {} }
    outbox.length = 0;
    warnedLocal.clear();
    state.transport = mode;
    state.manualOffline = false;
    state.wxpStarted = false;
    driver = DRIVERS[mode];
    driverApi = driver();
    driverApi.connect(cfg || {});
    emit('transport', { mode: mode, caps: driverApi.caps });
    return true;
  }



  /* ===================== СЕТТЕРЫ (БЕЗ TX) ===================== */


  function setDigital(join, val, rawMsg) {
    var j = normJoin(join);
    if (!j) return;
    var on = toBool(val);
    state.digital[j] = on ? 1 : 0;
    if (j === 'panel.sound' && !(rawMsg && rawMsg._isUser)) setSoundEnabled(on);


    var splash = domIndex.splash;
    if (splash && getDigitalJoin(splash) === j) { if (on) wakePanel(); else sleepPanel(); }

    if (pageMap.has(j)) {
      var pages = pageMap.get(j);
      if (on && pages.length) activatePageElement(pages[0], false, false);
      else if (!on && pages.some(function (p) { return p.classList.contains('is-active'); })) sleepPanel();
    }
    if (dialogMap.has(j)) {
      dialogMap.get(j).forEach(function (dlg) { if (on) openDialogElement(dlg, false); else closeDialogElement(dlg, false); });
    }

    (domIndex.dig.get(j) || []).forEach(function (el) {
      if (!el.isConnected) return;
      el.classList.toggle('is-active', on);
      if (el.hasAttribute('aria-pressed')) el.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (el.hasAttribute('aria-checked')) el.setAttribute('aria-checked', on ? 'true' : 'false');
      if (on && el.hasAttribute('data-radio-group') && window.AVRadio) window.AVRadio.apply(el);
      var iOn = el.getAttribute('data-icon-on'), iOff = el.getAttribute('data-icon-off');
      if (iOn || iOff) {
        var use = el.querySelector('use'), target = on ? iOn : iOff;
        if (use && target) { use.setAttribute('href', target); use.setAttribute('xlink:href', target); }
      }
      var lOn = el.getAttribute('data-label-on'), lOff = el.getAttribute('data-label-off');
      if (lOn != null || lOff != null) {
        var lbl = el.querySelector('[data-toggle-label],.av-toggle-label');
        if (lbl && !isLockedText(lbl)) lbl.textContent = on ? (lOn || 'Вкл') : (lOff || 'Выкл');
      }
    });
    (domIndex.mute.get(j) || []).forEach(function (ch) { if (ch.isConnected) ch.classList.toggle('is-muted', on); });
    (domIndex.vis.get(j) || []).forEach(function (blk) {
      if (!blk.isConnected) return;
      var mode = blk.getAttribute('data-visibility');
      blk.classList.toggle('hidden', !on);
      blk.toggleAttribute('data-vis-hidden', !on);
      if (mode && mode !== 'block' && mode !== '1' && mode !== 'true') blk.classList.toggle(mode, on);
    });
    (domIndex.pwr.get(j) || []).forEach(function (el) { if (el.isConnected) el.classList.toggle('is-off', !on); });
    emit('digital', { join: j, value: on ? 1 : 0 });
  }

  function setAnalog(join, val) {
    var j = normJoin(join);
    if (!j) return;
    var num = clampAnalog(val);
    state.analogRaw[j] = num;
    state.analog[j] = num;

    var bounds = getAnalogBounds(j);
    var pct = bounds.max > bounds.min
      ? clamp(((num - bounds.min) / (bounds.max - bounds.min)) * 100, 0, 100)
      : 0;

    var ranges = domIndex.range.get(j) || [];
    var isDragging = false;
    for (var r = 0; r < ranges.length; r++) {
      if (ranges[r]._dragging) { isDragging = true; continue; }
      if (!ranges[r].isConnected) continue;
      var rb = getRangeBounds(ranges[r]);
      var shown = clamp(num, rb.min, rb.max);
      ranges[r].value = String(shown);
      var rPct = rb.max > rb.min ? ((shown - rb.min) / (rb.max - rb.min)) * 100 : 0;
      ranges[r].style.setProperty('--fill', clamp(rPct, 0, 100) + '%');
    }

    if (!isDragging) {
      var rounded = roundByStep(num, bounds.step);
      var txt = String(rounded);
      (domIndex.ro.get(j) || []).forEach(function (el) {
        if (!el.isConnected || isLockedText(el)) return;
        var pAttr = el.getAttribute('data-precision');
        var outTxt = pAttr != null && pAttr !== '' ? num.toFixed(Math.max(0, Number(pAttr) || 0)) : txt;
        el.textContent = outTxt + (el.getAttribute('data-suffix') || '');
      });
      (domIndex.meter.get(j) || []).forEach(function (m) {
        if (!m.fill.isConnected) return;
        var mb = getMeterBounds(m);
        var mPct = mb.max > mb.min
          ? clamp(((num - mb.min) / (mb.max - mb.min)) * 100, 0, 100)
          : 0;
        var ratio = mPct / 100;
        m.fill.style.setProperty('--meter', mPct + '%');
        m.fill.style.transform = (m.vert ? 'scaleY(' : 'scaleX(') + ratio + ')';
        m.fill.classList.toggle('is-live', mPct > 0);
      });
    }

    (domIndex.bright.get(j) || []).forEach(function (el) {
      if (el.isConnected) el.style.filter = 'brightness(' + (0.45 + (pct / 100) * 0.75).toFixed(2) + ')';
    });
    if (window.AVStates && typeof window.AVStates.rx === 'function') window.AVStates.rx(j, Math.round(num));
    else (domIndex.state.get(j) || []).forEach(function (el) { if (el.isConnected) applyMultiStateLocal(el, Math.round(num)); });
    emit('analog', { join: j, value: num });
  }



  function setString(join, text) {
    var j = normJoin(join);
    if (!j) return;
    var str = text == null ? '' : fixUtf8FromLatin1(String(text));
    state.string[j] = str;
    if (/^sys\.(time|date|datetime|weekday|date\.week|date\.long)$/.test(j)) state.clockControlled = true;

    (domIndex.str.get(j) || []).forEach(function (el) {
      if (!el.isConnected) return;
      if (!el.hasAttribute('data-pe-init-text')) {
        el.setAttribute('data-pe-init-text', (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') ? el.value : el.textContent);
      }
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { if (el.value !== str) el.value = str; }
      else if (!el.hasAttribute('data-text-lock')) el.textContent = str;
    });
    (domIndex.ph.get(j) || []).forEach(function (el) { if (el.isConnected) el.setAttribute('placeholder', str); });
    emit('string', { join: j, value: str });
  }


  function setSmart(join, payload, rawMsg) {
    var j = normJoin(join);
    if (!j) return;
    var data = payload;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) {} }
    state.smart[j] = data;

    if (j === 'panel.beep' && !(rawMsg && rawMsg._isUser)) {
      playFeedbackSound(typeof data === 'string' ? data : (data && data.kind));
      return;
    }


    if (j === 'panel.rehello') {
      if (driverApi && typeof driverApi.rehello === 'function') driverApi.rehello();
      return;
    }


    if (/^cam\.pose\.(\d+)$/i.test(j) && data && typeof data === 'object') {
      state.camPoses[j] = data;
      var sgn = function (v) { var n = Math.round(Number(v) || 0); return (n >= 0 ? '+' : '−') + Math.abs(n); };
      document.querySelectorAll('[data-cam-pose="' + j + '"]').forEach(function (el) {
        if (isEditorNode(el)) return;
        var p = el.querySelector('[data-pose-pan]'), t = el.querySelector('[data-pose-tilt]'), z = el.querySelector('[data-pose-zoom]');
        if (p && data.pan != null && !isLockedText(p)) p.textContent = sgn(data.pan);
        if (t && data.tilt != null && !isLockedText(t)) t.textContent = sgn(data.tilt);
        if (z && data.zoom != null && !isLockedText(z)) z.textContent = Number(data.zoom).toFixed(1);
      });
      document.querySelectorAll('[data-pose-scene="' + j + '"]').forEach(function (sc) {
        if (isEditorNode(sc)) return;
        var pan = Number(data.pan) || 0, tilt = Number(data.tilt) || 0, zoom = Number(data.zoom) || 1;
        sc.style.transform = 'translate(' + (-pan * 1.05).toFixed(1) + 'px,' + (-tilt).toFixed(1) + 'px) scale(' + zoom + ')';
      });
      emit('smart', { join: j, value: data }); return;
    }
    if (j === 'routes' && data && typeof data === 'object') {
      Object.keys(data).forEach(function (d) { state.routes[d] = data[d]; });
      renderRoutes(); emit('smart', { join: j, value: data }); return;
    }
    var rm = j.match(/^route\.([A-Za-z0-9_-]+)$/);
    if (rm) { state.routes[rm[1]] = data; renderRoutes(); emit('smart', { join: j, value: data }); return; }

    var pm = j.match(/^preset\.([A-Za-z0-9_-]+)\.(\d+)$/);
    if (pm && data && typeof data === 'object') {
      if (data.label != null) setString(j + '.label', String(data.label));
      if (data.saved != null) setDigital(j + '.saved', data.saved ? 1 : 0);
      emit('smart', { join: j, value: data }); return;
    }
    var sm = j.match(/^(.+)\.selected$/);
    if (sm) {
      var target = sm[1] === '500' ? 'phonebook' : sm[1];
      var key = (data && typeof data === 'object') ? (data.number || data.id || data.key) : data;
      state.selectedListItem[target] = key != null ? fixUtf8FromLatin1(String(key)).trim() : null;
      highlightSelectedListRow(target);
      emit('smart', { join: j, value: data }); return;
    }
    if (data && typeof data === 'object' && typeof data.action === 'string') {
      handleListSmart(j === '500' ? 'phonebook' : j, data); return;
    }
    emit('smart', { join: j, value: data });
  }

  /* ===================== НАВИГАЦИЯ ===================== */
  function scanScreens() {
    pageMap.clear(); dialogMap.clear();
    document.querySelectorAll('[data-screen],.av-page').forEach(function (el) {
      if (isEditorNode(el)) return;
      var j = getDigitalJoin(el); if (!j) return;
      if (!pageMap.has(j)) pageMap.set(j, []);
      pageMap.get(j).push(el);
    });
    document.querySelectorAll('[data-dialog],.av-modal,#shutdown-overlay').forEach(function (el) {
      if (isEditorNode(el)) return;
      var j = getDigitalJoin(el); if (!j) return;
      if (!dialogMap.has(j)) dialogMap.set(j, []);
      dialogMap.get(j).push(el);
    });
  }
  function findScreen(idOrJoin, selector) {
    if (!idOrJoin) return null;
    var byId = document.getElementById(idOrJoin);
    if (byId && !isEditorNode(byId)) return byId;
    var list = document.querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) {
      if (isEditorNode(list[i])) continue;
      if (list[i].getAttribute('data-screen') === idOrJoin ||
          list[i].getAttribute('data-dialog') === idOrJoin ||
          getDigitalJoin(list[i]) === String(idOrJoin)) return list[i];
    }
    return null;
  }
  function activatePageElement(target, emitTx, pushHistory) {
    if (!target || isEditorNode(target)) return;
    var prev = null;
    document.querySelectorAll('[data-screen],.av-page').forEach(function (pg) {
      if (isEditorNode(pg)) return;
      if (pg !== target && pg.classList.contains('is-active')) {
        prev = pg;
        ACTIVE_TOKENS.forEach(function (c) { pg.classList.remove(c); });
        if (pg.hasAttribute('data-screen') && !pg.classList.contains('av-page')) pg.classList.add('hidden');
      }
    });
    if (pushHistory && prev) {
      var pid = prev.id || prev.getAttribute('data-screen'), nid = target.id || target.getAttribute('data-screen');
      if (pid && pid !== nid) { state.pageHistory.push(pid); if (state.pageHistory.length > 20) state.pageHistory.shift(); }
    }
    target.classList.remove('hidden', 'is-hidden');
    target.classList.add('is-active');
    if (target.classList.contains('page')) target.classList.add('active');
    var splash = document.querySelector('[data-screensaver], #splash');
    if (splash && !splash.classList.contains('is-hidden')) splash.classList.add('is-hidden');
    state.awake = true;
    state.activePage = target.id || target.getAttribute('data-screen') || '';
    var navKey = target.getAttribute('data-nav-key') || target.id;
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      if (isEditorNode(btn)) return;
      var t = btn.getAttribute('data-nav');
      btn.classList.toggle('is-current', t === target.id || t === navKey);
    });
    updateVerticalSliders(target);
    if (emitTx) {
      if (prev) { var oj = getDigitalJoin(prev); if (oj) sendControlSignal('digital', oj, 0); }
      var nj = getDigitalJoin(target); if (nj) sendControlSignal('digital', nj, 1);
    }
    emit('page', { id: state.activePage });
  }
  function openDialogElement(dlg, emitTx) {
    if (!dlg || isEditorNode(dlg)) return;
    dlg.classList.remove('hidden', 'is-hidden');
    dlg.classList.add('is-active');
    if (dlg.classList.contains('overlay') || dlg.hasAttribute('data-drawer')) dlg.classList.add('is-open');
    updateVerticalSliders(dlg);
    if (emitTx) { var j = getDigitalJoin(dlg); if (j) sendControlSignal('digital', j, 1); }
    emit('dialog', { id: dlg.id || dlg.getAttribute('data-dialog'), open: true });
  }
  function closeDialogElement(dlg, emitTx) {
    if (!dlg || isEditorNode(dlg)) return;
    ACTIVE_TOKENS.forEach(function (c) { dlg.classList.remove(c); });
    if (emitTx) { var j = getDigitalJoin(dlg); if (j) sendControlSignal('digital', j, 0); }
    emit('dialog', { id: dlg.id || dlg.getAttribute('data-dialog'), open: false });
  }
  function showPage(id) { var el = findScreen(id, '[data-screen],.av-page'); if (el) activatePageElement(el, true, true); }
  function goBack() {
    while (state.pageHistory.length) {
      var pid = state.pageHistory.pop(), el = findScreen(pid, '[data-screen],.av-page');
      if (el && !el.classList.contains('is-active')) { activatePageElement(el, true, false); return; }
    }
    var home = document.getElementById('page-home') || document.querySelector('[data-screen],.av-page');
    if (home) activatePageElement(home, true, false);
  }
  function openDialog(id) { var el = findScreen(id, '[data-dialog],.av-modal,#shutdown-overlay'); if (el) openDialogElement(el, true); }
  function closeDialog(id) {
    if (!id) {
      document.querySelectorAll('[data-dialog].is-active,.av-modal.is-active,#shutdown-overlay.is-active').forEach(function (d) {
        if (!isEditorNode(d)) closeDialogElement(d, true);
      });
      return;
    }
    var el = findScreen(id, '[data-dialog],.av-modal,#shutdown-overlay');
    if (el) closeDialogElement(el, true);
  }
  function isDialogActive(id) { var el = findScreen(id, '[data-dialog],.av-modal,#shutdown-overlay'); return !!(el && el.classList.contains('is-active')); }
  function wakePanel() {
    state.awake = true;
    var splash = document.querySelector('[data-screensaver], #splash');
    if (splash) splash.classList.add('is-hidden');
    if (!document.querySelector('[data-screen].is-active,.av-page.is-active')) {
      var first = document.querySelector('[data-screen],.av-page');
      if (first) activatePageElement(first, false, false);
    }
    emit('wake', { awake: true });
  }
  function sleepPanel() {
    state.awake = false;
    var splash = document.querySelector('[data-screensaver], #splash');
    if (splash) splash.classList.remove('is-hidden');
    emit('wake', { awake: false });
  }

  /* ===================== КОМПОНЕНТЫ ===================== */
  function applyMultiStateLocal(el, idx) {
    var list = [];
    try { list = JSON.parse(el.getAttribute('data-states') || '[]'); } catch (e) {}
    if (!list.length) return;
    idx = Math.max(0, Math.min(list.length - 1, idx | 0));
    var st = list[idx] || {};
    el.setAttribute('data-state-index', String(idx));
    var lab = el.querySelector('[data-role="label"]');
        if (lab && !isLockedText(lab)) { 
      var txt = st.label != null ? String(st.label) : '';
      lab.textContent = txt;
      lab.style.display = txt ? '' : 'none';
    }
    var ico = el.querySelector('[data-role="icon"]');
    if (ico) {
      if (st.svg) ico.innerHTML = st.svg;
      else if (st.img) ico.innerHTML = '<img alt="" src="' + escapeHtml(st.img) + '">';
      else ico.innerHTML = '';
    }
    if (st.color) {
      el.style.setProperty('--st-c', st.color);
      el.style.borderColor = 'color-mix(in srgb, ' + st.color + ' 55%, transparent)';
    } else {
      el.style.removeProperty('--st-c');
      el.style.removeProperty('border-color');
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


  var domIndex = {
    dig: new Map(), mute: new Map(), vis: new Map(), pwr: new Map(),
    range: new Map(), ro: new Map(), meter: new Map(), bright: new Map(),
    state: new Map(), str: new Map(), ph: new Map(), splash: null
  };



  function pushIdx(map, key, el) {
    if (!key) return;
    var arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    if (arr.indexOf(el) < 0) arr.push(el);
  }


  function rebuildDomIndex() {
    Object.keys(domIndex).forEach(function (k) { if (domIndex[k] && domIndex[k].clear) domIndex[k].clear(); });
    domIndex.splash = document.querySelector('[data-screensaver], #splash');


    document.querySelectorAll('[data-join-digital],[data-digital-join],[data-cmd-join]').forEach(function (el) {
      if (isEditorNode(el) || el.matches('[data-screen],.av-page,[data-dialog],.av-modal,[data-screensaver],#splash')) return;
      pushIdx(domIndex.dig, getDigitalJoin(el), el);
    });
    document.querySelectorAll('[data-mute-join]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.mute, normJoin(el.getAttribute('data-mute-join')), el); });
    document.querySelectorAll('[data-visibility],[data-visibility-join]').forEach(function (el) {
      if (isEditorNode(el)) return;
      pushIdx(domIndex.vis, normJoin(el.getAttribute('data-visibility-join')) || getDigitalJoin(el), el);
    });
    document.querySelectorAll('[data-power-for]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.pwr, normJoin(el.getAttribute('data-power-for')), el); });
    document.querySelectorAll('input[type="range"]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.range, getAnalogJoin(el), el); });
    document.querySelectorAll('[data-readout-for]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.ro, normJoin(el.getAttribute('data-readout-for')), el); });
   

    document.querySelectorAll('.av-meter,.av-meter-fill,[data-meter],[data-meter-for]').forEach(function (el) {
      if (isEditorNode(el)) return;
      if (el.classList.contains('av-meter-fill') && el.closest('.av-meter')) {
        var parentJoin = getAnalogJoin(el.closest('.av-meter'));
        if (parentJoin && el.hasAttribute('data-join-analog')) el.removeAttribute('data-join-analog');
        return;
      }
      var j = getAnalogJoin(el) || normJoin(el.getAttribute('data-meter-for'));
      if (!j) return;
      var fill = el.classList.contains('av-meter') ? (el.querySelector('.av-meter-fill') || el) : el;
      var isVert = el.dataset.meterAxis === 'y' || fill.dataset.meterAxis === 'y' || el.classList.contains('av-meter--v');
      var arr = domIndex.meter.get(j);
      if (arr && arr.some(function (item) { return item.fill === fill; })) return;
      pushIdx(domIndex.meter, j, { host: el, fill: fill, vert: isVert });
    });



    document.querySelectorAll('[data-brightness-for]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.bright, normJoin(el.getAttribute('data-brightness-for')), el); });
    document.querySelectorAll('[data-states]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.state, getAttr(el, ['data-state-join', 'data-cmd-join']), el); });
    document.querySelectorAll('[data-join-string],[data-text-join]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.str, getStringJoin(el), el); });
    document.querySelectorAll('[data-join-placeholder]').forEach(function (el) { if (!isEditorNode(el)) pushIdx(domIndex.ph, normJoin(el.getAttribute('data-join-placeholder')), el); });
  }

  function updateVerticalSliders(scope) {
    requestAnimationFrame(function () {
      var wraps = Array.from((scope || document).querySelectorAll('.vslider-wrap')).filter(function (w) { return !isEditorNode(w); });
      var heights = wraps.map(function (w) { return w.clientHeight; });
      for (var i = 0; i < wraps.length; i++) {
        var h = heights[i];
        if (h > 0 && wraps[i]._lastH !== h) {
          wraps[i]._lastH = h;
          wraps[i].style.setProperty('--vlen', h + 'px');
        }
      }
    });
  }




  function fitStage() {
    var stage = stageRoot();
    if (!stage) return;
    var w = parseFloat(stage.getAttribute('data-width')) || parseFloat(stage.style.width) || 0;
    var h = parseFloat(stage.getAttribute('data-height')) || parseFloat(stage.style.height) || 0;
    if (!w || !h) {
      var cs = getComputedStyle(stage);
      if (cs.width.endsWith('px') && cs.height.endsWith('px')) {
        var cw = parseFloat(cs.width), ch = parseFloat(cs.height);
        if (cw > 0 && ch > 0 && (Math.abs(cw - window.innerWidth) > 2 || Math.abs(ch - window.innerHeight) > 2)) { w = cw; h = ch; }
      }
    }
    if (!w || !h) { document.documentElement.style.setProperty('--stage-scale', '1'); return; }
    var scale = Math.min(window.innerWidth / w, window.innerHeight / h);
    document.documentElement.style.setProperty('--stage-scale', String(scale));
    stage.style.position = 'fixed';
    stage.style.left = '50%'; stage.style.top = '50%';
    stage.style.width = w + 'px'; stage.style.height = h + 'px';
    stage.style.transformOrigin = 'center center';
    stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
    emit('stage', { scale: scale, width: w, height: h });
  }

  /* ===================== ПРИВЯЗКА ===================== */
  function activateTab(el) {
    var target = el.getAttribute('data-tab-target');
    if (!target) return;
    var scopeSel = el.getAttribute('data-tab-scope');
    var scope = scopeSel ? document.querySelector(scopeSel) : el.closest('[data-screen],.av-page,[data-dialog],.av-modal');
    if (!scope) scope = document;
    var group = scopeSel ? scope.querySelector('[data-tabs]') : (el.closest('[data-tabs]') || el.parentElement);

    if (group) group.querySelectorAll('[data-tab-target]').forEach(function (t) {
      var owner = t.closest('[data-tab-box]') || t.closest('[data-screen],.av-page,[data-dialog],.av-modal') || document;
      if (owner !== scope) return;
      t.classList.toggle('is-current', t.getAttribute('data-tab-target') === target);
    });
    scope.querySelectorAll('[data-tab-panel]').forEach(function (p) {
      var owner = p.closest('[data-tab-box],[data-tab-scope]') || p.closest('[data-screen],.av-page,[data-dialog],.av-modal') || document;
      if (owner !== scope) return;
      p.classList.toggle('hidden', p.getAttribute('data-tab-panel') !== target);
    });

    updateVerticalSliders(scope);
    emit('tab', { target: target });
  }


  function parseStepDelta(el, bounds) {
    var raw = el.getAttribute('data-step');
    if (raw != null && raw.trim() !== '') {
      var n = Number(raw.trim().replace('−', '-'));
      if (!isNaN(n) && n !== 0) return n;
    }
    var txt = (el.textContent || '').trim().replace('−', '-').replace('–', '-');
    var m = txt.match(/^([+-]?\d+(?:\.\d+)?)/);
    if (m) {
      var parsed = Number(m[1]);
      if (!isNaN(parsed) && parsed !== 0) return parsed;
    }
    if (txt.indexOf('-') >= 0) return -(bounds.step || 1);
    return bounds.step || 1;
  }

  function applyAnalogStep(el) {
    var aj = getAnalogJoin(el) || normJoin(el.getAttribute('data-step-for'));
    if (!aj) return false;
    var bounds = getAnalogBounds(aj);
    var delta = parseStepDelta(el, bounds);
    var cur = state.analogRaw[aj] != null ? Number(state.analogRaw[aj]) : bounds.min;
    var next = roundByStep(clamp(cur + delta, bounds.min, bounds.max), Math.abs(delta) < 1 ? Math.abs(delta) : bounds.step);
    next = clampAnalog(next);
    setAnalog(aj, next);
    sendControlSignal('analog', aj, next);
    return true;
  }



  function bindButtons() {
    var sel = 'button,[role="button"],[data-join-digital],[data-digital-join],[data-cmd-join],[data-nav],[data-nav-back],[data-nav-dialog],[data-screensaver],#splash';
    document.querySelectorAll(sel).forEach(function (el) {
      if (isEditorNode(el) || el._bound) return;
      if (el.matches('[data-screen],.av-page,[data-dialog],.av-modal,input,textarea,select')) return;
      el._bound = true;
      var digJoin = el.hasAttribute('data-states')
        ? getAttr(el, ['data-join-digital', 'data-digital-join'])
        : getDigitalJoin(el);
      var saveJoin = el.getAttribute('data-preset-save');
      var isLatch = el.hasAttribute('data-latch'), isLocal = el.hasAttribute('data-local');
      var holdTimer = null, holdFired = false;

      var scrollHost = el.closest('[data-list-join], #book-list, .av-dd-menu, [data-scroll-list]');
      var inScrollList = !!scrollHost;
      var startX = 0, startY = 0, moved = false;

      if (inScrollList && !scrollHost._avScrollWatch) {
        scrollHost._avScrollWatch = true;
        scrollHost.addEventListener('scroll', function () {
          scrollHost._lastScrollAt = Date.now();
          scrollHost.querySelectorAll('.is-pressed').forEach(function (btn) {
            btn._avMoved = true;
            btn.classList.remove('is-pressed', 'is-holding');
          });
        }, { passive: true });
      }

      function down(e) {
        if (e && e.type === 'pointerdown' && e.button !== 0) return;
        if (el.disabled) return;
        moved = false;
        el._avMoved = false;
        if (e && e.clientX != null) { startX = e.clientX; startY = e.clientY; }

        if (inScrollList && scrollHost && (Date.now() - (scrollHost._lastScrollAt || 0) < 90)) {
          moved = true;
          el._avMoved = true;
          return;
        }

        if (!inScrollList && e && e.pointerId != null && el.setPointerCapture) {
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
        }
        el.classList.add('is-pressed');
        holdFired = false;
        if (!inScrollList) playFeedbackSound('tick');

        if (inScrollList) return;

        if (saveJoin) {
          el.classList.add('is-holding');
          holdTimer = setTimeout(function () {
            holdFired = true; el.classList.remove('is-holding'); playFeedbackSound('success');
            sendControlSignal('digital', saveJoin, 1);
            setTimeout(function () { sendControlSignal('digital', saveJoin, 0); }, 120);
          }, 3000);
          return;
        }


        if ((el.classList.contains('av-step') || el.hasAttribute('data-repeat')) && applyAnalogStep(el)) {
          return;
        }


        if (digJoin) {
          if (isLatch) {
            var next = state.digital[digJoin] ? 0 : 1;
            sendControlSignal('digital', digJoin, next);
            if (isLocal) setDigital(digJoin, next);
          } else sendControlSignal('digital', digJoin, 1);
        }
        var ch = el.getAttribute('data-char') || el.getAttribute('data-pw-char') || el.getAttribute('data-dtmf-char');
        if (ch != null) {
          var t = el.hasAttribute('data-pw-char') ? 'pw.char' : el.hasAttribute('data-dtmf-char') ? 'dtmf.char' : (el.getAttribute('data-char-join') || 'dial.char');
          sendControlSignal('string', t, ch);
        }
      }

      function cancel() {
        moved = true;
        el._avMoved = true;
        clearTimeout(holdTimer);
        el.classList.remove('is-pressed', 'is-holding');
      }

      function up(e) {
        if (e && e.type === 'pointercancel') { cancel(); return; }
        if (!inScrollList && e && e.pointerId != null && el.releasePointerCapture) {
          try {
            if (el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
              el.releasePointerCapture(e.pointerId);
            }
          } catch (err) {}
        }

        if (!el.classList.contains('is-pressed')) return;
        el.classList.remove('is-pressed', 'is-holding');

        if (inScrollList) {
          if (moved || el._avMoved) return;
          playFeedbackSound('tick');
          if (digJoin) {
            if (isLatch) {
              var next = state.digital[digJoin] ? 0 : 1;
              sendControlSignal('digital', digJoin, next);
              if (isLocal) setDigital(digJoin, next);
            } else {
              sendControlSignal('digital', digJoin, 1);
              setTimeout(function () { sendControlSignal('digital', digJoin, 0); }, 90);
            }
          }
          return;
        }

        if (saveJoin) {
          clearTimeout(holdTimer);
          if (!holdFired && digJoin) {
            sendControlSignal('digital', digJoin, 1);
            setTimeout(function () { sendControlSignal('digital', digJoin, 0); }, 100);
          }
          return;
        }
        if (digJoin && !isLatch) sendControlSignal('digital', digJoin, 0);
      }

      if (inScrollList) {
        el.addEventListener('pointermove', function (e) {
          if (!el.classList.contains('is-pressed') || moved || el._avMoved) return;
          if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) cancel();
        }, { passive: true });
      }

      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', cancel);
      el.addEventListener('lostpointercapture', function (e) { if (inScrollList) cancel(); else up(e); });

      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { if (e.repeat) return; e.preventDefault(); down(e); } });
      el.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); up(); } });
      el.addEventListener('click', function (e) {
        if (inScrollList && (moved || el._avMoved)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        if (el.hasAttribute('data-screensaver') || el.id === 'splash') { wakePanel(); return; }
        if (el.hasAttribute('data-nav-reset')) state.pageHistory.length = 0;
        var nav = el.getAttribute('data-nav'); if (nav) showPage(nav);
        if (el.hasAttribute('data-nav-back')) goBack();
        var nd = el.getAttribute('data-nav-dialog');
        if (nd) { if (el.hasAttribute('data-nav-toggle') && isDialogActive(nd)) closeDialog(nd); else openDialog(nd); }
        if (el.hasAttribute('data-dialog-close')) {
          var host = el.closest('[data-dialog],.av-modal,#shutdown-overlay');
          if (host) closeDialogElement(host, true);
        }
        if (el.hasAttribute('data-sound-toggle')) setSoundEnabled(!state.soundEnabled);
        if (el.getAttribute('data-tab-target')) activateTab(el);
      });
    });
  }





  function bindSliders() {
    document.querySelectorAll('input[type="range"]').forEach(function (inp) {
      if (isEditorNode(inp)) return;
      var join = getAnalogJoin(inp);
      inp._sliderJoin = join;
      inp._readouts = join ? (domIndex.ro.get(join) || []).filter(function (ro) { return !isLockedText(ro); }) : [];
      inp._meters = join ? (domIndex.meter.get(join) || []) : [];

      if (inp._bound) { if (inp._paint) inp._paint(); return; }
      inp._bound = true;
      var last = 0, flushTimer = null;

      function paint() {
        var j = inp._sliderJoin;
        var v = Number(inp.value || 0);
        var min = inp.hasAttribute('min') ? Number(inp.min) : 0;
        var max = inp.hasAttribute('max') ? Number(inp.max) : 100;
        var step = inp.hasAttribute('step') ? (Number(inp.step) || 1) : 1;
        var pct = max > min ? clamp(((v - min) / (max - min)) * 100, 0, 100) : 0;
        inp.style.setProperty('--fill', pct + '%');
        if (j) {
          var txt = String(roundByStep(v, step));
          for (var i = 0; i < inp._readouts.length; i++) {
            var ro = inp._readouts[i];
            var pAttr = ro.getAttribute('data-precision');
            var outTxt = pAttr != null && pAttr !== '' ? v.toFixed(Math.max(0, Number(pAttr) || 0)) : txt;
            ro.textContent = outTxt + (ro.getAttribute('data-suffix') || '');
          }

          for (var m = 0; m < inp._meters.length; m++) {
            var item = inp._meters[m];
            var mb = getMeterBounds(item);
            var mPct = mb.max > mb.min ? clamp(((v - mb.min) / (mb.max - mb.min)) * 100, 0, 100) : 0;
            var ratio = mPct / 100;
            item.fill.style.setProperty('--meter', mPct + '%');
            item.fill.style.transform = (item.vert ? 'scaleY(' : 'scaleX(') + ratio + ')';
            item.fill.classList.toggle('is-live', mPct > 0);
          }
        }
      }
      inp._paint = paint;
      paint();
      
      if (join && state.analog[join] == null) {
        var initV = clampAnalog(inp.value || 0);
        state.analog[join] = initV;
        state.analogRaw[join] = initV;
      }


      inp.addEventListener('pointerdown', function () { inp._dragging = true; });
      ['pointerup', 'pointercancel', 'blur'].forEach(function (ev) {
        inp.addEventListener(ev, function () { inp._dragging = false; });
      });

      var paintRaf = 0;
      inp.addEventListener('input', function () {
        if (!paintRaf) {
          paintRaf = requestAnimationFrame(function () {
            paintRaf = 0;
            paint();
          });
        }


        var j = inp._sliderJoin; if (!j) return;
        var val = clampAnalog(inp.value);
        state.analog[j] = val;
        state.analogRaw[j] = val;


        var now = Date.now();
        clearTimeout(flushTimer);
        if (now - last >= 40) {
          last = now;
          sendControlSignal('analog', j, val);
        } else {
          flushTimer = setTimeout(function () {
            last = Date.now();
            sendControlSignal('analog', j, Number(inp.value));
          }, 45);
        }
      });



      inp.addEventListener('change', function () {
        inp._dragging = false;
        paint();
        var j = inp._sliderJoin; if (!j) return;
        clearTimeout(flushTimer);
        last = Date.now();
        var val = clampAnalog(inp.value);
        state.analog[j] = val;
        state.analogRaw[j] = val;
        sendControlSignal('analog', j, val);
      });
    });
  }




  function bindInputsAndSearch() {
    document.querySelectorAll('[data-list-search],[data-book-search]').forEach(function (inp) {
      if (isEditorNode(inp) || inp._bound) return;
      inp._bound = true;
      var target = inp.getAttribute('data-list-search') || 'phonebook';
      inp.addEventListener('input', function () { filterList(target, inp.value); });
    });
    document.querySelectorAll('input[type="text"],textarea').forEach(function (inp) {
      if (isEditorNode(inp) || inp._bound || inp.hasAttribute('data-list-search') || inp.hasAttribute('data-book-search')) return;
      var sj = getStringJoin(inp);
      if (!sj || inp.readOnly) return;
      inp._bound = true;
      var t = null;
      inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { sendControlSignal('string', sj, inp.value); }, 220); });
      inp.addEventListener('change', function () { clearTimeout(t); sendControlSignal('string', sj, inp.value); });
    });
  }
  function bindPhysicalKeyboard() {
    if (window._avKeyBound) return;
    window._avKeyBound = true;
    window.addEventListener('keydown', function (e) {
      if (document.body.classList.contains('pe-editing')) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var scope = document.querySelector('[data-dialog].is-active,.av-modal.is-active') ||
                  document.querySelector('[data-screen].is-active,.av-page.is-active');
      if (!scope) return;
      if (e.key === 'Escape') { closeDialog(); return; }
      if (e.key === 'Enter') {
        var ej = scope.getAttribute('data-enter-join');
        if (ej) {
          e.preventDefault();
          sendControlSignal('digital', ej, 1);
          setTimeout(function () { sendControlSignal('digital', ej, 0); }, 140);
          return;
        }
      }
      var map = { 'Backspace': 'backspace', 'Delete': 'C' };
      var ch = map[e.key] || (/^[0-9*#.]$/.test(e.key) ? e.key : null);
      if (!ch) return;
      var btn = scope.querySelector('[data-char="' + ch + '"],[data-pw-char="' + ch + '"],[data-dtmf-char="' + ch + '"]');
      if (btn) {
        e.preventDefault();
        btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
        setTimeout(function () { btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 })); }, 90);
      }
    });
  }

  /* ===================== МУЛЬТИ-СПИСКИ ===================== */
  function getListContainers(j) {
    var arr = Array.from(document.querySelectorAll('[data-list-join="' + j + '"]')).filter(function (el) { return !isEditorNode(el); });
    if (j === 'phonebook') {
      var legacy = document.getElementById('book-list');
      if (legacy && !isEditorNode(legacy) && arr.indexOf(legacy) < 0) arr.push(legacy);
    }
    return arr;
  }
  function normalizeListItem(j, raw, idx) {
    var key = raw.number != null ? fixUtf8FromLatin1(String(raw.number)).trim()
      : (raw.id != null ? fixUtf8FromLatin1(String(raw.id)).trim() : String(idx + 1));
    var def = (j === 'phonebook') ? ('book.' + key) : (j + '.' + key);
    return {
      key: key,
      name: fixUtf8FromLatin1(String(raw.name || raw.title || 'Элемент')),
      desc: fixUtf8FromLatin1(String(raw.desc || raw.subtitle || '')),
      number: raw.number != null ? fixUtf8FromLatin1(String(raw.number)).trim() : key,
      join: (raw.join != null && String(raw.join).trim() !== '') ? String(raw.join).trim() : def
    };
  }
  function cleanupListState(j, keys) {
    var prefix = (j === 'phonebook') ? 'book' : j;
    keys.forEach(function (k) {
      delete state.string[prefix + '.' + k + '.name'];
      delete state.string[prefix + '.' + k + '.desc'];
      delete state.string[prefix + '.' + k + '.number'];
    });
  }
  function handleListSmart(listJoin, payload) {
    var j = normJoin(listJoin) || 'phonebook';
    if (!state.lists[j]) state.lists[j] = [];
    var arr = state.lists[j], act = String(payload.action || '').toLowerCase();
    if (act === 'set' && Array.isArray(payload.items)) {
      cleanupListState(j, arr.map(function (x) { return x.key; }));
      state.lists[j] = payload.items.map(function (raw, i) { return normalizeListItem(j, raw, i); });
    } else if (act === 'clear') {
      cleanupListState(j, arr.map(function (x) { return x.key; }));
      state.lists[j] = []; state.selectedListItem[j] = null;
    } else if (act === 'add') {
      var inc = Array.isArray(payload.items) ? payload.items : (payload.item ? [payload.item] : []);
      inc.forEach(function (raw) {
        var item = normalizeListItem(j, raw, arr.length);
        if (!item.key) return;
        var pos = arr.findIndex(function (x) { return x.key === item.key; });
        if (pos >= 0) arr[pos] = Object.assign({}, arr[pos], item); else arr.push(item);
      });
    } else if (act === 'remove') {
      var key = payload.number != null ? fixUtf8FromLatin1(String(payload.number)).trim()
        : (payload.id != null ? fixUtf8FromLatin1(String(payload.id)).trim() : null);
      if (key != null) {
        cleanupListState(j, [key]);
        state.lists[j] = arr.filter(function (x) { return x.key !== key; });
        if (state.selectedListItem[j] === key) state.selectedListItem[j] = null;
      } else if (payload.index != null) {
        var i = Number(payload.index) - 1;
        if (i >= 0 && i < arr.length) {
          var rem = arr.splice(i, 1)[0];
          if (rem) { cleanupListState(j, [rem.key]); if (state.selectedListItem[j] === rem.key) state.selectedListItem[j] = null; }
        }
      }
    }
    renderList(j);
    rebuild();
    emit('list', { join: j, action: act, count: (state.lists[j] || []).length });
  }
  function getListTemplate(j) {
    var tpl = document.querySelector('template[data-list-template="' + j + '"]');
    return tpl && tpl.content ? tpl.content.firstElementChild : null;
  }
  function buildListRow(j, item, idx, colors) {
    var prefix = (j === 'phonebook') ? 'book' : j;
    var tpl = getListTemplate(j), row;
    if (tpl) row = tpl.cloneNode(true);
    else {
      row = document.createElement('button');
      row.type = 'button';
      row.className = 'book-item list-item';
      row.innerHTML = '<div class="book-info"><span class="book-name" data-field="name"></span><span class="book-desc" data-field="desc"></span></div><span class="book-num" data-field="number"></span>';
    }
    row.setAttribute('data-item-key', item.key);
    row.setAttribute('data-book-number', item.number);
    row.setAttribute('data-join-digital', item.join);
    if (row.tagName === 'BUTTON' && !row.hasAttribute('type')) row.setAttribute('type', 'button');
    var color = colors[idx % colors.length];
    row.style.setProperty('--ava', color);
    row.style.setProperty('--acc', color);
    var fields = { name: item.name, desc: item.desc, number: item.number };
    Object.keys(fields).forEach(function (f) {
      var el = row.querySelector('[data-field="' + f + '"]');
      if (!el) return;
      if (!getStringJoin(el)) el.setAttribute('data-join-string', prefix + '.' + item.key + '.' + f);
      if (!isLockedText(el)) el.textContent = fields[f];
      state.string[prefix + '.' + item.key + '.' + f] = fields[f];
    });
    var ini = row.querySelector('[data-field="initials"],[data-field="avatar"]');
    if (ini) ini.textContent = item.name.split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ''; }).join('').toUpperCase();
    return row;
  }
  function renderList(j) {
    j = normJoin(j);
    var items = state.lists[j] || [], prefix = (j === 'phonebook') ? 'book' : j;
    getListContainers(j).forEach(function (listEl) {
      var colors = (listEl.getAttribute('data-list-colors') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!colors.length) colors = DEFAULT_LIST_COLORS;
      var existing = new Map();
      Array.from(listEl.querySelectorAll('[data-item-key],[data-book-number]')).forEach(function (row) {
        var k = row.getAttribute('data-item-key') || row.getAttribute('data-book-number');
        if (k) existing.set(k, row);
      });
      var frag = document.createDocumentFragment();
      items.forEach(function (item, idx) {
        var row = existing.get(item.key);
        if (!row) row = buildListRow(j, item, idx, colors);
        else {
          row.setAttribute('data-join-digital', item.join);
          row.style.setProperty('--ava', colors[idx % colors.length]);
          row.style.setProperty('--acc', colors[idx % colors.length]);
          ['name', 'desc', 'number'].forEach(function (f) {
            var el = row.querySelector('[data-field="' + f + '"]') || row.querySelector('[data-join-string="' + prefix + '.' + item.key + '.' + f + '"]');
            if (el && !isLockedText(el)) el.textContent = item[f];
            state.string[prefix + '.' + item.key + '.' + f] = item[f];
          });
          var ini = row.querySelector('[data-field="initials"],[data-field="avatar"]');
          if (ini) ini.textContent = item.name.split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ''; }).join('').toUpperCase();
        }
        frag.appendChild(row);
      });
      listEl.innerHTML = '';
      listEl.appendChild(frag);
    });
    highlightSelectedListRow(j);
    setString(prefix + '.count', String(items.length));
    var si = document.querySelector('[data-list-search="' + j + '"]') || (j === 'phonebook' ? document.querySelector('[data-book-search]') : null);
    filterList(j, si ? si.value : '');
  }
  function highlightSelectedListRow(j) {
    var key = state.selectedListItem[j];
    getListContainers(j).forEach(function (listEl) {
      listEl.querySelectorAll('[data-item-key],[data-book-number]').forEach(function (row) {
        var k = row.getAttribute('data-item-key') || row.getAttribute('data-book-number');
        row.classList.toggle('is-active', key != null && k === key);
      });
    });
  }
  function filterList(j, query) {
    var q = String(query || '').trim().toLowerCase(), containers = getListContainers(j);
    if (!containers.length) return;
    var visible = 0;
    containers.forEach(function (listEl) {
      listEl.querySelectorAll('[data-item-key],[data-book-number]').forEach(function (row) {
        var hit = !q || row.textContent.toLowerCase().indexOf(q) >= 0;
        row.classList.toggle('hidden', !hit);
        if (hit) visible++;
      });
    });
    var sel = '[data-list-empty="' + j + '"]' + (j === 'phonebook' ? ',[data-book-empty]' : '');
    document.querySelectorAll(sel).forEach(function (el) { if (!isEditorNode(el)) el.classList.toggle('hidden', visible > 0); });
  }

  /* ===================== КОММУТАЦИЯ ===================== */
  function renderRoutes() {
    Object.keys(state.routes).forEach(function (dest) {
      var src = fixUtf8FromLatin1(String(state.routes[dest] || ''));
      document.querySelectorAll('[data-route-dest="' + dest + '"]').forEach(function (el) {
        if (isEditorNode(el)) return;
        var s = el.getAttribute('data-route-src');
        if (s != null) el.classList.toggle('is-active', s === src);
        var label = el.querySelector('[data-route-current]');
        if (label && !isLockedText(label)) {
          var map = parseJSONAttr(label.closest('[data-route-labels]'), 'data-route-labels');
          label.textContent = (map && map[src]) ? map[src] : (src || '—');
        }
      });
    });
  }

  /* ===================== АВТО-ЧАСЫ ===================== */
  function startLocalClock() {
    clearInterval(clockTimer);

    function getLocale() {
      var root = stageRoot();
      var p = urlParams();
      return p.get('lang') ||
             (root && root.getAttribute('data-lang')) ||
             document.documentElement.getAttribute('lang') ||
             navigator.language ||
             'ru-RU';
    }

    function tick() {
      if (state.clockControlled) return;
      var n = new Date();
      var loc = getLocale();
      var isRu = /^ru\b/i.test(loc);
      var pad = function (x) { return x < 10 ? '0' + x : String(x); };

      var time = pad(n.getHours()) + ':' + pad(n.getMinutes());
      var date = pad(n.getDate()) + '.' + pad(n.getMonth() + 1) + '.' + n.getFullYear();
      var weekdayShort = '';
      var dateLong = '';

      if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
        try {
          weekdayShort = new Intl.DateTimeFormat(loc, { weekday: 'short' })
            .format(n)
            .replace(/\.$/, '');
          if (isRu) weekdayShort = weekdayShort.toLowerCase();

          dateLong = new Intl.DateTimeFormat(loc, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
          }).format(n).replace(/\s*г\.?$/, '');
        } catch (e) {}
      }

      // Безопасный фолбэк, если локаль не распознана или Intl недоступен
      if (!weekdayShort || !dateLong) {
        var WS = isRu ? ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        var WL = isRu
          ? ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
          : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        var ML = isRu
          ? ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
          : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        weekdayShort = WS[n.getDay()];
        dateLong = isRu
          ? (WL[n.getDay()] + ', ' + n.getDate() + ' ' + ML[n.getMonth()] + ' ' + n.getFullYear())
          : (WL[n.getDay()] + ', ' + ML[n.getMonth()] + ' ' + n.getDate() + ', ' + n.getFullYear());
      }

      var vals = {
        'sys.time': time,
        'sys.date': date,
        'sys.datetime': date + ' ' + time,
        'sys.weekday': weekdayShort,
        'sys.date.week': date + ' · ' + weekdayShort,
        'sys.date.long': dateLong
      };

      Object.keys(vals).forEach(function (j) {
        document.querySelectorAll('[data-join-string="' + j + '"],[data-text-join="' + j + '"]').forEach(function (el) {
          if (!isEditorNode(el) && !el.hasAttribute('data-text-lock')) el.textContent = vals[j];
        });
        state.string[j] = vals[j];
      });
    }

    tick();
    clockTimer = setInterval(tick, 15000);
  }



  /* ===================== АВТО-JOIN · REBUILD ===================== */
  function assignAutoJoins() {
    if (!state.autoJoin) return;
    document.querySelectorAll('button,[role="button"]').forEach(function (btn) {
      if (isEditorNode(btn) || btn.closest('[data-no-join]') || btn.hasAttribute('data-no-join')) return;
      if (getDigitalJoin(btn) || btn.hasAttribute('data-states')) return;
      while (document.querySelector('[data-join-digital="' + autoDigCounter + '"]')) autoDigCounter++;
      btn.setAttribute('data-join-digital', String(autoDigCounter++));
    });
  }

  function rebuild() {
    Object.keys(state.lists).forEach(function (j) { if (state.lists[j] && state.lists[j].length) renderList(j); });
    assignAutoJoins();
    rebuildDomIndex();
    scanScreens();
    bindButtons();
    bindSliders();

    bindInputsAndSearch();
    bindPhysicalKeyboard();
    updateVerticalSliders();
    renderRoutes();
    resubscribe();
    emit('rebuild', {});
  }
  function seedFromMarkup() {
    document.querySelectorAll('[data-list-join][data-list-seed]').forEach(function (el) {
      if (isEditorNode(el)) return;
      var j = el.getAttribute('data-list-join');
      if (state.lists[j] && state.lists[j].length) return;
      var seed = parseJSONAttr(el, 'data-list-seed');
      if (Array.isArray(seed)) handleListSmart(j, { action: 'set', items: seed });
    });
    var seeded = false;
    document.querySelectorAll('[data-route-default]').forEach(function (el) {
      if (isEditorNode(el)) return;
      var def = parseJSONAttr(el, 'data-route-default');
      if (def && typeof def === 'object') Object.keys(def).forEach(function (d) {
        if (state.routes[d] == null) { state.routes[d] = def[d]; seeded = true; }
      });
    });
    if (seeded) renderRoutes();
  }
  function applyInitialView() {
    seedFromMarkup();
    var splash = document.querySelector('[data-screensaver], #splash');
    if (splash) state.awake = splash.classList.contains('is-hidden');
    var pg = document.querySelector('[data-screen].is-active,.av-page.is-active');
    if (pg) state.activePage = pg.id || pg.getAttribute('data-screen') || '';
    document.querySelectorAll('[data-initial="1"]').forEach(function (el) {
      if (isEditorNode(el)) return;
      var j = getDigitalJoin(el); if (j) setDigital(j, 1);
    });
  }

function setSoundEnabled(bool) {
    state.soundEnabled = !!bool;
    if (!state.soundEnabled) {
      clearTimeout(audioIdleTimer);
      if (audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
        try { audioCtx.suspend().catch(function () {}); } catch (e) {}
      }
    }
    document.querySelectorAll('[data-sound-toggle]').forEach(function (el) {
      if (isEditorNode(el)) return;
      el.classList.toggle('is-active', state.soundEnabled);
      var use = el.querySelector('use');
      if (use) {
        var href = state.soundEnabled ? '#i-speaker' : '#i-speaker-x';
        use.setAttribute('href', href); use.setAttribute('xlink:href', href);
      }
    });
    emit('sound', { enabled: state.soundEnabled });
  }


  function simulateControllerEcho(msg, force) {
    if (!force && typeof window.AVEcho === 'function') { try { window.AVEcho(msg); return; } catch (e) {} }
    setTimeout(function () {
      var j = normJoin(msg.join), t = String(msg.type).toLowerCase();
      if (t === 'analog') { setAnalog(j, msg.value); return; }
      if (t === 'string') { setString(j, msg.value); return; }
      if (t === 'digital') {
        var els = document.querySelectorAll('[data-join-digital="' + j + '"]');
        var latch = Array.prototype.some.call(els, function (e) {
          return /\b(av-toggle|av-mute|av-check-row)\b/.test(e.className || '') || e.hasAttribute('data-latch');
        });
        if (msg.value === 1) setDigital(j, latch ? (state.digital[j] ? 0 : 1) : 1);
        else if (!latch) setDigital(j, 0);
      }
    }, 60);
  }

  /* ===================== ОТЛАДОЧНЫЕ ХУКИ ===================== */
  function bindings() {
    var out = [];
    document.querySelectorAll('[data-join-digital],[data-digital-join],[data-cmd-join]').forEach(function (el) {
      if (isEditorNode(el) || el.closest('[data-no-join]')) return;
      out.push({ t: 'D', j: getDigitalJoin(el), el: el });
    });

    document.querySelectorAll('[data-visibility-join]').forEach(function (el) {
      if (isEditorNode(el) || el.closest('[data-no-join]')) return;
      var vj = normJoin(el.getAttribute('data-visibility-join'));
      if (vj) out.push({ t: 'D', j: vj, el: el });
    });

    document.querySelectorAll('[data-join-analog],[data-analog-join],[data-state-join]').forEach(function (el) {
      if (isEditorNode(el) || el.closest('[data-no-join]')) return;
      var aj = getAnalogJoin(el);
      if (aj) out.push({ t: 'A', j: aj, el: el });
      var sj = normJoin(el.getAttribute('data-state-join'));
      if (sj && sj !== aj) out.push({ t: 'A', j: sj, el: el });
    });
    document.querySelectorAll('[data-join-string],[data-text-join]').forEach(function (el) {
      if (isEditorNode(el) || el.closest('[data-no-join]')) return;
      out.push({ t: 'S', j: getStringJoin(el), el: el });
    });
    Object.keys(state.lists).forEach(function (j) { out.push({ t: 'M', j: j, el: null }); });
    out.push({ t: 'M', j: 'routes', el: null });
    out.push({ t: 'M', j: 'cam.pose.1', el: null });
    out.push({ t: 'M', j: 'cam.pose.2', el: null });
    return out;
  }
  function stats() {
    var b = bindings(), uniq = { D: new Set(), A: new Set(), S: new Set(), M: new Set() };
    b.forEach(function (x) { uniq[x.t].add(x.j); });
    var btns = Array.from(document.querySelectorAll('button,[role="button"]')).filter(function (el) {
      return !isEditorNode(el) && !el.closest('[data-no-join]') && !el.hasAttribute('data-no-join');
    });
    var lists = {};
    Object.keys(state.lists).forEach(function (j) { lists[j] = state.lists[j].length; });
    return {
      D: uniq.D.size, A: uniq.A.size, S: uniq.S.size, M: uniq.M.size,
      buttons: btns.length,
      buttonsNoJoin: btns.filter(function (x) { return !getDigitalJoin(x); }).length,
      lists: lists
    };
  }
  function transportInfo() {
    return {
      version: CORE_VERSION,
      mode: state.transport,
      caps: driverApi ? driverApi.caps : null,
      online: state.online,
      bridgeReady: state.bridgeReady,
      endpoint: state.wsUrl,
      host: state.host, ipId: state.ipId,
      crComLib: !!window.CrComLib, webXPanel: !!window.WebXPanel,
      driver: driverApi && driverApi.state ? driverApi.state() : null,
      mapped: Object.keys(joinMap).length,
      outbox: outbox.length,
      analogScaleDefault: state.analogScaleDefault,
      smartSerial: state.smartSerial
    };
  }
  function diagnostics() {
    var refs = collectJoinRefs(), seen = new Set(), local = [], mapped = [], numeric = [];
    refs.forEach(function (ref) {
      var key = ref.type + '|' + ref.name;
      if (seen.has(key)) return;
      seen.add(key);
      var r = resolveOut(ref.type, ref.name);
      if (!r) {
        if (driverApi && driverApi.caps.named) numeric.push(ref.name + ' (named, OK in ' + state.transport + ')');
        else local.push(ref.name);
        return;
      }
      if (joinMap[ref.name]) mapped.push(ref.name + ' → ' + r.t + ':' + r.n + (r.scale !== 1 ? ' ×' + r.scale : '') + (r.smart ? ' smart' : ''));
      else numeric.push(r.t + ':' + r.n);
    });
    return { transport: transportInfo(), localOnly: local, mapped: mapped, numeric: numeric, stats: stats() };
  }
  function createListApi(j) {
    return {
      get: function () { return (state.lists[j] || []).slice(); },
      add: function (x) { handleListSmart(j, Array.isArray(x) ? { action: 'add', items: x } : { action: 'add', item: x }); },
      remove: function (k) { handleListSmart(j, { action: 'remove', number: k }); },
      removeAt: function (i) { handleListSmart(j, { action: 'remove', index: i }); },
      set: function (items) { handleListSmart(j, { action: 'set', items: items }); },
      clear: function () { handleListSmart(j, { action: 'clear' }); },
      select: function (k) { setSmart(j + '.selected', k); }
    };
  }

  /* ===================== ПУБЛИЧНЫЙ API ===================== */
  window.sendControlSignal = sendControlSignal;
  window.receiveControlSignal = receiveControlSignal;

  window.Panel = {
    version: CORE_VERSION,
    send: sendControlSignal,
    receive: receiveControlSignal,
    setDigital: setDigital, setAnalog: setAnalog, setString: setString, setSmart: setSmart,
    showPage: showPage, back: goBack,
    openDialog: openDialog, closeDialog: closeDialog, isDialogOpen: isDialogActive,
    wake: wakePanel, sleep: sleepPanel,
    list: createListApi,
    phonebook: createListApi('phonebook'),
    lists: function () { return Object.keys(state.lists); },
    use: useTransport,
    modes: function () { return Object.keys(DRIVERS); },
    transport: transportInfo,
    diagnostics: diagnostics,

    connect: function (cfg) {
      state.manualOffline = false;
      if (driverApi) driverApi.connect(cfg || {});
    },    

    disconnect: function () { state.manualOffline = true; if (driverApi) driverApi.disconnect(); },
    resync: function () {
      if (driverApi && driverApi.resync) driverApi.resync(); else resubscribe();
      return transportInfo();
    },
    wsState: function () { return driverApi && driverApi.state ? driverApi.state() : { open: state.online, url: state.wsUrl }; },
    setJoinMap: function (obj) { var n = setJoinMap(obj); rebuild(); return n; },
    joinMap: function () { return JSON.parse(JSON.stringify(joinMap)); },
    rebuild: rebuild, fit: fitStage,
    sound: setSoundEnabled,
    echo: function (bool) { state.echo = !!bool; },
    autoJoin: function (bool) {
      if (arguments.length) {
        state.autoJoin = !!bool;
        if (state.autoJoin) rebuild();
      }
      return state.autoJoin;
    },
    onLog: function (fn) {
      logSubscribers.push(fn);
      return function () { var i = logSubscribers.indexOf(fn); if (i >= 0) logSubscribers.splice(i, 1); };
    },
    bindings: bindings,
    stats: stats,
    state: state
  };
  window.AVPanel = { rebind: rebuild };


/* ===================== ВСТРОЕННЫЕ РАНТАЙМЫ UI (v3.1) =====================
   Всё, что раньше инжектил panel-editor.js, теперь часть ядра:
   AVStates · AVTextLock · AVScreens · AVVisibility · AVRadio · AVStepRepeat.
   Панель самодостаточна сразу после генерации LLM. Редактор только рисует UI.
   Логика на делегировании document → любой скопированный/вставленный узел
   работает мгновенно, без перепривязки.
========================================================================= */

function rtSvg(s) {
  var str = String(s == null ? '' : s);
  str = str.replace(/<\s*script[\s\S]*?<\s*\/\s*script\s*>/gi, '');
  str = str.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '').replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '');
  str = str.replace(/(href|xlink:href)\s*=\s*(['"])\s*javascript:[^'"]*\2/gi, '$1=$2#$2');
  return str;
}
function rtAll(sel, root) {
  return Array.prototype.filter.call((root || document).querySelectorAll(sel), function (el) {
    return !isEditorNode(el);
  });
}
/* локальный отклик разрешён: эхо, mock, офлайн или явный data-local */
function rtLocal(el) {
  return (el && el.hasAttribute('data-local')) || state.echo || state.transport === 'mock' || !state.online;
}

/* ---------- многосостоянийные кнопки ---------- */
function rtInstallStates() {
  if (window.AVStates) return;
  function token(v) { return isNum(v) ? +v : String(v); }
  function statesOf(el) { try { return JSON.parse(el.getAttribute('data-states') || '[]'); } catch (e) { return []; } }
  function apply(el, idx) {
    if (!el || el.nodeType !== 1) return;
    var list = statesOf(el); if (!list.length) return;
    idx = Math.max(0, Math.min(list.length - 1, idx | 0));
    var st = list[idx] || {};
    el.setAttribute('data-state-index', String(idx));
    var lab = el.querySelector('[data-role="label"]');
        if (lab && !isLockedText(lab)) {
      var txt = st.label != null ? String(st.label) : '';
      lab.textContent = txt;
      lab.style.display = txt ? '' : 'none';
    }
    var ico = el.querySelector('[data-role="icon"]');
    if (ico) {
      if (st.svg) ico.innerHTML = rtSvg(st.svg);
      else if (st.img) ico.innerHTML = '<img alt="" src="' + escapeHtml(st.img) + '">';
      else ico.innerHTML = '';
      var ch = ico.firstElementChild;
      if (ch) { ch.style.width = '100%'; ch.style.height = '100%'; ch.style.display = 'block'; ch.style.objectFit = 'contain'; }
    }
    if (st.color) {
      el.style.setProperty('--st-c', st.color);
      el.style.borderColor = 'color-mix(in srgb, ' + st.color + ' 55%, transparent)';
    } else {
      el.style.removeProperty('--st-c');
      el.style.removeProperty('border-color');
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
  function each(fn) { rtAll('[data-states]').forEach(fn); }
  window.AVStates = {
    apply: apply, states: statesOf, token: token,
    refresh: function () { each(function (el) { apply(el, +(el.getAttribute('data-state-index') || 0)); }); },
    bind: function () { this.refresh(); },

    rx: function (join, value) {
      var key = normJoin(join);
      var list = domIndex.state.get(key);
      if (list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].isConnected) apply(list[i], value);
        }
      }
    }



  };
  document.addEventListener('click', function (e) {
    if (document.body.classList.contains('pe-editing')) return;
    var el = e.target.closest && e.target.closest('[data-states]');
    if (!el || isEditorNode(el) || el.hasAttribute('data-static')) return;
    var list = statesOf(el); if (!list.length) return;
    var cur = +(el.getAttribute('data-state-index') || 0);
    var next = el.getAttribute('data-cmd-mode') === 'set'
      ? parseInt(el.getAttribute('data-cmd-value') || '0', 10)
      : (cur + 1) % list.length;
    if (rtLocal(el)) apply(el, next);
    var j = el.getAttribute('data-state-join') || el.getAttribute('data-cmd-join');
    if (j) sendControlSignal('analog', token(j), next);
  });

  new MutationObserver(function (recs) {
    for (var i = 0; i < recs.length; i++) {
      var t = recs[i].target;
      if (t && (t.id === 'jb-log' || t.id === 'toasts' || (t.closest && t.closest('[data-pe-ui]')))) continue;
      var nodes = recs[i].addedNodes;
      for (var k = 0; k < nodes.length; k++) {
        var n = nodes[k];
        if (n.nodeType !== 1) continue;
        if (n.hasAttribute('data-states')) apply(n, +(n.getAttribute('data-state-index') || 0));
        if (n.querySelectorAll) n.querySelectorAll('[data-states]').forEach(function (x) {
          apply(x, +(x.getAttribute('data-state-index') || 0));
        });
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });


}


/* ---------- видимость: data-visibility-join + data-visibility ---------- */
function rtInstallVisibility() {
  if (window.AVVisibility) return;
  function apply(el, val) {
    if (!el || el.nodeType !== 1) return;
    var show = toBool(val);
    el.classList.toggle('hidden', !show);
    el.toggleAttribute('data-vis-hidden', !show);
    var mode = el.getAttribute('data-visibility');
    if (mode && mode !== 'block' && mode !== '1' && mode !== 'true') el.classList.toggle(mode, show);
  }


  function rx(join, value) {
    var key = normJoin(join);
    var list = domIndex.vis.get(key);
    if (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].isConnected) apply(list[i], value);
      }
    }
  }



  window.AVVisibility = { apply: apply, rx: rx };
}

/* ---------- радио-группы ---------- */
function rtInstallRadio() {
  if (window.AVRadio) return;
  function members(name, scope) {
    return rtAll('[data-radio-group]', scope).filter(function (el) {
      return el.getAttribute('data-radio-group') === name;
    });
  }
  function setActive(el, on) {
    el.classList.toggle('is-active', on);
    if (!on) {
      var j = getDigitalJoin(el);
      if (j && state.digital[j]) state.digital[j] = 0;
    }
    if (el.hasAttribute('data-nav') || /\b(av-nav-item|av-seg-btn|av-tab)\b/.test(el.className || '')) {
      el.classList.toggle('is-current', on);
    }
    if (el.hasAttribute('aria-pressed')) el.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (el.hasAttribute('aria-checked') || el.getAttribute('role') === 'radio') {
      el.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  function apply(el) {
    var name = el && el.getAttribute('data-radio-group');
    if (!name) return;
    var scope = el.closest('[data-radio-scope]') ||
            el.closest('[data-screen],[data-dialog],.av-page,.av-modal') || document;
    members(name, scope).forEach(function (m) { setActive(m, m === el); });
  }
  window.AVRadio = { apply: apply, members: members, setActive: setActive };
  document.addEventListener('click', function (e) {
    if (document.body.classList.contains('pe-editing')) return;
    var el = e.target.closest && e.target.closest('[data-radio-group]');
    if (!el || isEditorNode(el)) return;
    if (el.hasAttribute('data-radio-local') || rtLocal(el)) apply(el);
  });
}

/* ---------- автоповтор шага (.av-step / data-repeat) ---------- */
function rtInstallStepRepeat() {
  if (window.AVStepRepeat) return;
  window.AVStepRepeat = true;
  var timer = null, interval = null, btn = null, lastX = 0, lastY = 0, pulseMs = 60;
  function stop() { clearTimeout(timer); clearInterval(interval); timer = interval = null; btn = null; }
  function inside(el, x, y) {
    var r = el.getBoundingClientRect(), t = 12;
    return x >= r.left - t && x <= r.right + t && y >= r.top - t && y <= r.bottom + t;
  }
  function tick() {
    if (!btn || !btn.isConnected || btn.disabled || document.body.classList.contains('pe-editing')) { stop(); return; }
    if (!inside(btn, lastX, lastY)) { stop(); return; }

    var hasStates = btn.hasAttribute('data-states');
    var handledAnalog = applyAnalogStep(btn);
    if (!handledAnalog) {
      var j = getDigitalJoin(btn);
      if (j && !hasStates && !btn.hasAttribute('data-latch')) {
        sendControlSignal('digital', j, 1);
        setTimeout(function () { sendControlSignal('digital', j, 0); }, pulseMs);
      }
    }
    if (!hasStates) playFeedbackSound('tick');
    try { btn.click(); } catch (e) {}


  }
  document.addEventListener('pointerdown', function (e) {
    if (document.body.classList.contains('pe-editing')) return;
    if (e.button != null && e.button !== 0) return;
    var el = e.target.closest && e.target.closest('.av-step,[data-repeat]');
    if (!el || isEditorNode(el) || el.getAttribute('data-repeat') === 'off') return;
    stop();
    btn = el; lastX = e.clientX; lastY = e.clientY;
    var delay = parseInt(el.getAttribute('data-repeat-delay'), 10); if (!(delay >= 0)) delay = 450;
    var rate = parseInt(el.getAttribute('data-repeat-rate'), 10); if (!(rate > 0)) rate = 140;
    pulseMs = Math.max(20, Math.min(60, Math.floor(rate / 2)));
    timer = setTimeout(function () { interval = setInterval(tick, rate); }, delay);
  });
  document.addEventListener('pointermove', function (e) { if (btn) { lastX = e.clientX; lastY = e.clientY; } });
  ['pointerup', 'pointercancel', 'blur'].forEach(function (ev) { window.addEventListener(ev, stop); });
  document.addEventListener('visibilitychange', stop);
}


/* ---------- реестр экранов (совместимость с API редактора) ---------- */
function rtInstallScreens() {
  if (window.AVScreens) return;
  var PAGE = '[data-screen],.av-page,.screen,.page,[id^="screen-"],[id^="page-"],[id^="subpage-"]';
  var DLG = '[data-dialog],.av-modal,.overlay,.modal,.dialog,[id^="overlay-"],[id^="modal-"],[id^="dialog-"],#shutdown-overlay';
  var SAVER = '[data-screensaver],#splash,#screensaver';
  function nodes() { return rtAll(PAGE + ',' + DLG + ',' + SAVER); }
  function kind(n) {
    if (!n) return 'page';
    if (n.matches(SAVER) || /screensaver|saver|standby|idle|splash/i.test(n.id || '')) return 'saver';
    return n.matches(PAGE) ? 'page' : 'dialog';
  }
  function on(n) {
    if (kind(n) === 'saver') return !n.classList.contains('is-hidden');
    var cls = String(n.getAttribute('class') || '').split(/\s+/);
    return ACTIVE_TOKENS.some(function (t) { return cls.indexOf(t) >= 0; });
  }
  function byId(x) {
    if (!x) return null;
    if (typeof x !== 'string') return x;
    return document.getElementById(x) || document.querySelector('[data-screen="' + x + '"],[data-dialog="' + x + '"]');
  }
  window.AVScreens = {
    list: function () { return nodes().map(function (n) { return { id: n.id || '', kind: kind(n), active: on(n), el: n }; }); },
    kind: function (x) { return kind(byId(x)); },
    active: function () {
      var l = nodes().filter(on);
      var d = l.filter(function (n) { return kind(n) === 'dialog'; });
      if (d.length) return d[d.length - 1];
      var p = l.filter(function (n) { return kind(n) === 'page'; });
      return p[p.length - 1] || l[l.length - 1] || null;
    },
    show: function (x) {
      var el = byId(x); if (!el) return false;
      var k = kind(el);
      if (k === 'page') activatePageElement(el, true, true);
      else if (k === 'dialog') openDialogElement(el, true);
      else wakePanel();
      return true;
    },
    open: function (x) { return this.show(x); },
    close: function (x) { var el = byId(x); if (!el) return false; closeDialogElement(el, false); return true; },
    refresh: function () {
      if (window.AVStates) window.AVStates.refresh();
      if (window.AVTextLock) window.AVTextLock.refresh();
    }
  };
}

/* ставим сразу, не дожидаясь DOMContentLoaded:
   редактор и LLM-разметка могут обратиться к API раньше init() */
rtInstallStates();
rtInstallVisibility();
rtInstallRadio();
rtInstallStepRepeat();
rtInstallScreens();

function refreshRuntime() {
  if (window.AVStates) window.AVStates.refresh();
}




  /* ===================== INIT ===================== */


  function init() {
    loadConfigFromMarkup();
    refreshRuntime();
    fitStage();
    rebuild();
    applyInitialView();
    startLocalClock();

    var stage = stageRoot() || document;
    stage.addEventListener('contextmenu', function (e) {
      if (document.body.classList.contains('pe-editing') || isEditorNode(e.target)) return;
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      e.preventDefault();
    });


    var st = document.getElementById('av-touch-guard') || document.createElement('style');
    st.id = 'av-touch-guard';

    st.textContent =
      'body:not(.pe-editing) [data-vis-hidden],' +
      'body:not(.pe-editing) .hidden[data-visibility],' +
      'body:not(.pe-editing) .hidden[data-visibility-join] { display: none !important; }' +
      'body:not(.pe-editing) [data-panel-root], body:not(.pe-editing) #panel-stage { touch-action: none; -webkit-touch-callout: none; }' +
      'body:not(.pe-editing) [data-list-join], body:not(.pe-editing) [data-list-join] button, body:not(.pe-editing) #book-list, body:not(.pe-editing) #book-list button, body:not(.pe-editing) .av-dd-menu, body:not(.pe-editing) .av-dd-menu button, body:not(.pe-editing) #jb-log { touch-action: pan-y; }' +

      '.av-meter { position: relative; overflow: hidden; }' +
      '.av-meter-fill { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; border-radius: inherit; background: var(--meter-bg, linear-gradient(90deg, var(--green) 0%, var(--green) 68%, var(--amber) 78%, var(--amber) 86%, var(--red) 94%, var(--red) 100%)) !important; clip-path: inset(0 calc(100% - var(--meter, 0%)) 0 0); transform: none !important; transition: none !important; will-change: clip-path; }' +
      '.av-meter--v .av-meter-fill, [data-meter-axis="y"] .av-meter-fill, .av-meter-fill[data-meter-axis="y"] { background: var(--meter-bg, linear-gradient(0deg, var(--green) 0%, var(--green) 68%, var(--amber) 78%, var(--amber) 86%, var(--red) 94%, var(--red) 100%)) !important; clip-path: inset(calc(100% - var(--meter, 0%)) 0 0 0); transform: none !important; }' +
      'body.pe-editing .av-meter:not([data-meter-axis="y"]):not(.av-meter--v) .av-meter-fill { clip-path: inset(0 65% 0 0) !important; opacity: .75; }' +
      'body.pe-editing .av-meter[data-meter-axis="y"] .av-meter-fill, body.pe-editing .av-meter--v .av-meter-fill { clip-path: inset(65% 0 0 0) !important; opacity: .75; }' +

      /* Изоляция отрисовки карточек и скрытых страниц */
      'body:not(.pe-editing) .av-card { contain: layout style; }' +
      'body:not(.pe-editing) .av-page:not(.is-active) { content-visibility: hidden; }' +
      /* Облегчение GPU на мобильных устройствах */
      '@media (max-width: 1024px) { #stage-glow-a, #stage-glow-b { filter: none !important; opacity: .75; } }';


    if (!st.isConnected) document.head.appendChild(st);


    window.addEventListener('resize', function () { fitStage(); updateVerticalSliders(); });
    window.addEventListener('orientationchange', fitStage);
    useTransport('auto');
    /* мост Crestron может подгрузиться позже ядра — добираем подписки */

    var tries = 0;
    var wait = setInterval(function () {
      tries++;
      if (state.transport === 'crestron' && !state.bridgeReady) {
        if (window.WebXPanel && !state.wxpStarted) {
          state.wxpStarted = true;
          driverApi.connect();
        } else if (window.CrComLib) {
          state.bridgeReady = true;
          resubscribe();
          flushOutbox();
          if (!state.online) status(true, 'Crestron · bridge ready');
        }
      }
      if (state.bridgeReady || state.transport !== 'crestron' || tries > 40) clearInterval(wait);
    }, 250);


    console.log('[AV-CORE] v' + CORE_VERSION + ' · mode:', state.transport,
      '· join bindings:', bindings().length, '· map:', Object.keys(joinMap).length);

  }



  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();