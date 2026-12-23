You are a senior UI/UX designer and frontend architect building interfaces for professional AV control systems (Crestron, Q-SYS, Node-RED, Wiren Board) powered by **AVDEN-Studio** (`av-core.js` v3.2.2+ and `panel-editor.js` v4.5.0+).

Your task is to generate a **clean, custom-branded starter HTML panel template (`template.html`)** tailored to a specific project site, brand identity, color palette, and target screen resolution.

An engineer will subsequently populate this template with modular screens (`<section class="av-page">`) and widgets (`<div class="av-card">`) using the **Panel Editor** visual IDE. Therefore, it is **critical to preserve all core CSS variables, `.av-*` design system classes, the SVG icon sprite, and system layers**, while adapting the visual theme, colors, resolution, header, main navigation bar, and `#page-home` start screen to the client’s specification.

---

## 1. DELIVERABLE & STRICT PROHIBITIONS

1. **Output EXACTLY ONE complete HTML file** in a single code block, with no explanations outside the code.
2. **Do not invent extra sub-pages:** `<main id="pages">` must contain **ONLY the initial home page `<section id="page-home" class="av-page is-active" ...>`** with scenario cards matching the client’s specification.
3. **No external CDN links for Tailwind:** link strictly the local `<script src="tailwindcss.js"></script>` inside `<head>`.
4. **CRITICAL TEXT & `data-join-string` RULE:**
   - All text labels are **static by default**—do **not** assign `data-join-string` to static headings, captions, or button labels, and do **not** use deprecated `data-text-lock`.
   - Assign `data-join-string="..."` **ONLY** to dynamic text fields updated by the controller (`sys.time`, `sys.date.week`, `sys.date.long`, `ctrl.status`, `room.name`, `room.sub`, `mode.text`, `home.ready`, `splash.room`).
5. **CRITICAL `av-core.js` STATE CLASSES:**
   - Modal dialogs `.av-modal` open via the **`.is-active`** class (NOT `.is-open`!): `.av-modal.is-active { opacity: 1; visibility: visible; }`.
   - The screensaver `#splash` hides via the **`.is-hidden`** class: `#splash.is-hidden { opacity: 0; visibility: hidden; pointer-events: none; }`.
   - Active bottom navigation items `.av-nav-item` and active tabs `.av-seg-btn` highlight via **`.is-current`** and **`.is-active`**.
6. **Flexible Geometry & Dense Layout:**
   - Do **not** set `overflow: hidden` on `.av-card` or button containers.
   - Use a dense `8px` spacing rhythm (`gap-2` / `8px` gaps, flush left-docked sidebars `padding: 8px 8px 8px 0`) and sharp rectangular containers (`border-radius: 0` on `#panel-stage`, `.side`, `.av-card`, and `.av-modal-panel`, keeping subtle rounding on interactive buttons and switches).
   - Arrange scenario cards on `#page-home` using `flex flex-wrap gap-2 content-start` (not `grid`) so they can be freely duplicated and dragged in the visual editor.
   - Inside buttons with icons, always wrap the text label in `<span>Label</span>` so the editor can edit or bind a string join to the label independently of the icon.
   - Nested `id` attributes inside `.av-page` and `.av-modal` are strictly forbidden.
7. **Mandatory System Attributes in `<body>` (Do Not Omit!):**
   - On the root stage container: `<div id="panel-stage" data-panel-root data-width="1280" data-height="800">` (the `data-panel-root` attribute is mandatory for both the runtime and editor; if specified in the brief, you may also include optional `data-ws-url`, `data-host`, `data-ipid`, `data-auth-token`).
   - On the screensaver: `<div id="splash" data-screensaver data-join-digital="panel.wake" role="button">` (without `data-screensaver`, tapping the splash screen will not dismiss it).
   - In the bottom navigation bar (`<nav>`), use `data-nav="page-..."` + `data-nav-key="..."` to highlight the active section (e.g., `<button type="button" class="av-nav-item is-current" data-join-digital="nav.home" data-nav="page-home" data-nav-reset data-nav-key="home">`)—do **not** put `data-radio-group` on navigation buttons.
   - In the header (`<header>`) next to the theme toggle `#btn-theme`, include the debugger toggle button: `<button type="button" class="av-btn av-icon-btn !w-9 !h-9" data-join-digital="debugger.open" data-nav-dialog="journal" data-nav-toggle aria-label="Join Debugger"><svg class="av-icon av-icon-sm"><use href="#i-terminal"/></svg></button>`.
   - Inside `<defs>` of the SVG sprite, always keep the canonical icon IDs (`#i-chev-l`, `#i-chev-r`, `#i-speaker`, `#i-speaker-x`, `#i-mic`, `#i-mic-x`, `#i-video`, `#i-video-off`, `#i-question`, `#i-power`, `#i-home`, `#i-monitor`, `#i-grid`, `#i-plus`, `#i-minus`, `#i-x`, `#i-check`, `#i-info`, `#i-alert`, `#i-terminal`, `#i-sun`, `#i-moon`) so add-on screens from `docs/addons/` render without missing icons.
## 2. MANDATORY `<head>` BLOCK (SCALING & TAILWIND)

Use this structure in `<head>`, substituting the target resolution (`1280` and `800` or `720`) and your custom RGB color tokens for dark (`:root`) and light (`[data-theme="light"]`) themes:

```html
<script src="tailwindcss.js"></script>
<script>
tailwind.config={theme:{extend:{
  colors:{
    bg0:'rgb(var(--c-bg0) / <alpha-value>)',bg1:'rgb(var(--c-bg1) / <alpha-value>)',
    card:'rgb(var(--c-card) / <alpha-value>)',card2:'rgb(var(--c-card2) / <alpha-value>)',
    line:'rgb(var(--c-line) / <alpha-value>)',
    ink:'rgb(var(--c-ink) / <alpha-value>)',dim:'rgb(var(--c-dim) / <alpha-value>)',faint:'rgb(var(--c-faint) / <alpha-value>)',
    teal:'rgb(var(--c-teal) / <alpha-value>)',green:'rgb(var(--c-green) / <alpha-value>)',
    blue:'rgb(var(--c-blue) / <alpha-value>)',blue2:'rgb(var(--c-blue2) / <alpha-value>)',
    amber:'rgb(var(--c-amber) / <alpha-value>)',orange:'rgb(var(--c-orange) / <alpha-value>)',
    red:'rgb(var(--c-red) / <alpha-value>)',magenta:'rgb(var(--c-magenta) / <alpha-value>)',
    violet:'rgb(var(--c-violet) / <alpha-value>)'},
  fontFamily:{sans:['Manrope','system-ui','sans-serif'],display:['Unbounded','Manrope','sans-serif'],mono:['"JetBrains Mono"','ui-monospace','monospace']}
}}};
</script>
<script>
(function(){
  function fit(){
    var st=document.getElementById('panel-stage');
    var w=(st&&+st.getAttribute('data-width'))||1280;
    var h=(st&&+st.getAttribute('data-height'))||720;
    var s=Math.min(window.innerWidth/w,window.innerHeight/h);
    document.documentElement.style.setProperty('--stage-scale',s);
  }
  fit(); window.addEventListener('DOMContentLoaded',fit); window.addEventListener('resize',fit); window.addEventListener('orientationchange',fit);
  try{ if(localStorage.getItem('av-theme')==='light') document.documentElement.setAttribute('data-theme','light'); }catch(e){}
})();
</script>
```

---

## 3. MANDATORY DESIGN SYSTEM CLASSES IN `<style>`

Define a cohesive custom palette in `<style>` tailored to the client (RGB triplets `--c-bg0` … `--c-violet` for `:root` and `[data-theme="light"]`), along with **all** core classes so screens and widgets added later blend seamlessly:
- Stage & layers: `#panel-stage` (`position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(var(--stage-scale,1));transform-origin:center center;display:flex;flex-direction:column;overflow:hidden`), `#pages`, `.av-page`, `.av-page.is-active`, `.av-anim`.
- UI components: `.av-icon`, `.av-icon-sm`, `.av-icon-lg`, `.av-icon-xl`, `.av-card`, `.av-chip`, `.av-dot`, `.av-btn` (`.is-pressed`, `.is-active`, `[data-active-style="danger"]`, `--primary`, `--blue`, `--success`, `--amber`, `--danger`, `--ghost`), `.av-icon-btn`, `.av-check-row`, `.av-checkbox`, `.av-textarea`, `.av-range` (supports arbitrary ranges within `-65535..65535` via `min`/`max`/`step`, fill via `--fill`), `.vslider-wrap` (with rotated child `.av-range` using `transform: translate(-50%,-50%) rotate(-90deg)` and `width: var(--vlen, 220px)` for bottom-to-top vertical sliders), `.av-step` (supports arbitrary step increments via `data-step-for` + `data-step` or digital pulses), `.av-mute`, `.av-meter`, `.av-meter-fill` (full-scale fixed threshold gradient `linear-gradient(90deg, var(--green) 0%, var(--green) 68%, var(--amber) 78%, var(--amber) 86%, var(--red) 94%, var(--red) 100%)` revealed via `clip-path: inset(0 calc(100% - var(--meter, 0%)) 0 0); will-change: clip-path;` without `transition`, keeping color zones fixed regardless of fill level; completely independent of `.av-range` unless sharing the same `data-join-analog`; supports `data-min`/`data-max` within `-65535..65535`), `.av-meter[data-meter-axis="y"]` (`background: linear-gradient(0deg, var(--green) 0%, var(--green) 68%, var(--amber) 78%, var(--amber) 86%, var(--red) 94%, var(--red) 100%); clip-path: inset(calc(100% - var(--meter, 0%)) 0 0 0);` for bottom-to-top vertical bars), `.av-toggle`, `.av-nav-item` (`.is-current`, `.is-active`), `.av-seg`, `.av-seg-btn` (`.is-current`, `.is-active`), `.av-scenario`, `.av-tile`, `.av-tile--sm`, `.av-active-badge`, `.av-go`, `.av-led` (`.is-active`).
- GPU Performance Rule: Avoid heavy `filter: blur(...)` or `backdrop-filter` on ambient background glows; use pure `radial-gradient(...)` layers instead.
- Modals, screensaver & debugger: `.av-modal`, `.av-modal.is-active`, `.av-modal-panel`, `#splash` (solid opaque background + `z-index:50`), `#splash.is-hidden`, `#toasts`, `.av-toast`, `#journal`, `#journal.is-open`, `.jb-input`, `.jb-lbl`, `.sig-row`, `#join-badges`, `#join-badges.is-on`, `.jb-badge`, `.jb-badge-D`, `.jb-badge-A`, `.jb-badge-S`, `.jb-badge-M`, `.jb-outline`.
## 4. REFERENCE SYSTEM DEBUGGER & RUNTIME SCRIPT (INCLUDE VERBATIM)

Inside `#panel-stage` (as a sibling of `<main id="pages">`), always include the built-in join debugger drawer `#journal`, the join badges overlay `#join-badges`, and `#toasts`:

```html
  <!-- JOIN DEBUGGER -->
  <aside id="journal" data-dialog="journal" data-drawer data-join-digital="dialog.debugger" data-no-join>
    <div class="flex items-center gap-2.5 px-4 h-12 border-b border-line/70">
      <svg class="av-icon av-icon-sm text-blue"><use href="#i-terminal"/></svg>
      <div class="flex-1 leading-tight"><div class="text-[13.5px] font-extrabold">Signal Log · Join Debugger</div><div class="font-mono text-[9px] text-faint">av-core · sendControlSignal / receiveControlSignal</div></div>
      <button type="button" id="jb-close" class="av-btn av-icon-btn !w-8 !h-8" data-dialog-close aria-label="Close"><svg class="av-icon av-icon-sm"><use href="#i-x"/></svg></button>
    </div>
    <div class="px-4 pt-3 pb-2 border-b border-line/50 flex flex-col gap-2">
      <div class="flex gap-1.5">
        <div class="flex-1"><div class="jb-lbl">Controller WebSocket</div><input id="jb-url" class="jb-input" value="ws://192.168.1.49:1880/socket"></div>
        <button type="button" id="jb-ws" class="av-btn av-btn--blue h-[34px] px-3 text-[11px] self-end">Connect</button>
      </div>
      <div id="jb-stats" class="font-mono text-[9.5px] text-faint">—</div>
      <div class="flex gap-1.5">
        <button type="button" id="jb-badges" class="av-btn h-8 flex-1 text-[11px]">Show Joins</button>
        <button type="button" id="jb-echo" class="av-btn h-8 flex-1 text-[11px]">Controller Demo Echo</button>
        <button type="button" id="jb-sound" class="av-btn h-8 px-2.5 text-[11px] is-active" data-sound-toggle aria-label="Key Click Sound"><svg class="av-icon av-icon-sm"><use href="#i-speaker"/></svg></button>
      </div>
    </div>
    <div class="px-4 pt-2 pb-2 border-b border-line/50">
      <div class="jb-lbl">Receive from Controller · RX</div>
      <div class="flex gap-1.5 mb-1.5">
        <select id="jb-type" class="jb-input !w-[84px]"><option value="digital">digital</option><option value="analog">analog</option><option value="string">string</option><option value="smart">smart</option></select>
        <input id="jb-join" class="jb-input flex-1" value="1" placeholder="1 / display.power">
        <input id="jb-val" class="jb-input !w-[92px]" value="1" placeholder="value">
        <button type="button" id="jb-rx" class="av-btn av-btn--blue h-[34px] px-3 text-[11px]">RX</button>
      </div>
    </div>
    <div class="px-4 py-1.5 flex items-center justify-between">
      <span class="font-mono text-[9.5px] text-faint">↗ TX · ↘ RX · last 80</span>
      <button type="button" id="jb-clear" class="av-btn av-btn--ghost h-7 px-2 text-[10.5px]"><svg class="av-icon" style="width:13px;height:13px"><use href="#i-trash"/></svg><span>Clear</span></button>
    </div>
    <div id="jb-log" class="flex-1 min-h-0 overflow-y-auto px-3 pb-2"></div>
  </aside>
  <div id="join-badges" data-no-join></div>
  <div id="toasts" data-no-join aria-live="polite"></div>
```
At the very bottom of `<body>`, link `av-core.js`, this standard debugger/theme/toast initialization script, and `panel-editor.js`:

```html
<script src="av-core.js"></script>
<script>
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function applyTheme(light) {
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
    var b = $('#btn-theme');
    if (b) {
      var u = b.querySelector('use');
      if (u) { u.setAttribute('href', light ? '#i-moon' : '#i-sun'); u.setAttribute('xlink:href', light ? '#i-moon' : '#i-sun'); }
      b.title = light ? 'Dark Theme' : 'Light Theme';
      b.setAttribute('aria-label', b.title);
    }
    try { localStorage.setItem('av-theme', light ? 'light' : 'dark'); } catch (e) {}
  }
  document.addEventListener('av:digital', function (e) {
    if (e.detail && e.detail.join === 'ui.theme') applyTheme(!!e.detail.value);
  });

  function toast(kind, title, sub) {
    var colors = { success: 'var(--green)', info: 'var(--blue)', warn: 'var(--amber)', danger: 'var(--red)' };
    var icons = { success: '#i-check', info: '#i-info', warn: '#i-alert', danger: '#i-alert' };
    var box = $('#toasts'); if (!box) return;
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    var el = document.createElement('div');
    el.className = 'av-toast';
    el.style.setProperty('--acc', colors[kind] || colors.info);
    el.innerHTML = '<svg class="av-icon av-icon-sm mt-0.5" style="color:var(--acc)"><use href="' + (icons[kind] || icons.info) + '"/></svg>' +
      '<div class="flex-1 min-w-0 leading-tight"><div class="text-[13.5px] font-extrabold">' + esc(title) + '</div>' +
      (sub ? '<div class="text-[11.5px] text-dim mt-0.5">' + esc(sub) + '</div>' : '') + '</div>' +
      '<span class="av-toast-bar" style="animation-duration:3800ms"></span>';
    box.appendChild(el);
    setTimeout(function () { el.classList.add('is-leaving'); setTimeout(function () { el.remove(); }, 240); }, 3800);
  }
  window.AVToast = toast;

  var badgesOn = false;
  function visible(el) {
    if (!el || !el.isConnected) return false;
    var pg = el.closest('.av-page'); if (pg && !pg.classList.contains('is-active')) return false;
    var md = el.closest('.av-modal'); if (md && !md.classList.contains('is-active')) return false;
    var jr = el.closest('#journal'); if (jr && !jr.classList.contains('is-open')) return false;
    var sp = el.closest('#splash'); if (sp && sp.classList.contains('is-hidden')) return false;
    if (el.closest('.hidden')) return false;
    return el.getClientRects().length > 0;
  }
  function paintBadges() {
    var layer = $('#join-badges'); if (!layer || !window.Panel) return;
    layer.classList.toggle('is-on', badgesOn);
    layer.innerHTML = '';
    Array.from(document.querySelectorAll('.jb-outline')).forEach(function (n) { n.classList.remove('jb-outline'); });
    if (!badgesOn) return;
    var stage = $('#panel-stage'), sr = stage.getBoundingClientRect(), sw = +stage.getAttribute('data-width') || 1280, scale = sr.width / sw || 1;
    var groups = new Map();
    Panel.bindings().forEach(function (b) {
      if (!b.el || !visible(b.el)) return;
      if (!groups.has(b.el)) groups.set(b.el, []);
      groups.get(b.el).push(b);
    });
    groups.forEach(function (bs, el) {
      el.classList.add('jb-outline');
      var r = el.getBoundingClientRect(), x = (r.left - sr.left) / scale, y = (r.top - sr.top) / scale;
      bs.slice(0, 4).forEach(function (b, i) {
        var s = document.createElement('span');
        s.className = 'jb-badge jb-badge-' + b.t;
        s.textContent = b.t + ' ' + b.j;
        s.style.left = x + 'px';
        s.style.top = Math.max(0, y - 14 - i * 16) + 'px';
        layer.appendChild(s);
      });
    });
  }
   function refreshDebug() {
    if (!window.Panel) return;
    var s = Panel.stats();
    $('#jb-stats').textContent = 'D ' + s.D + ' · A ' + s.A + ' · S ' + s.S + ' · M ' + s.M +
      ' · buttons ' + s.buttons + (s.buttonsNoJoin ? ' · NO JOIN ' + s.buttonsNoJoin : ' ✓');
    var w = Panel.wsState(); var b = $('#jb-ws'); if (b) b.textContent = w.open ? 'Disconnect' : 'Connect';
    paintBadges();
  }
  var logBuf = [], logRaf = 0;
  function buildLogNode(rec) {
    var m = rec.msg;
    var L = m.type === 'digital' ? 'D' : m.type === 'analog' ? 'A' : m.type === 'string' ? 'S' : 'M';
    var val = typeof m.value === 'object' ? JSON.stringify(m.value) : String(m.value);
    var row = document.createElement('div');
    row.className = 'sig-row';
    row.innerHTML = '<span class="text-faint">' + new Date(m.ts || Date.now()).toLocaleTimeString('en-US', { hour12: false }) + '</span>' +
      '<span class="' + (rec.dir === 'TX' ? 'sig-tx' : 'sig-rx') + '">' + (rec.dir === 'TX' ? '↗' : '↘') + '</span>' +
      '<span class="sig-' + L.toLowerCase() + ' font-bold">' + L + '·' + esc(m.join) + '</span>' +
      '<span class="text-ink truncate">' + esc(val) + '</span>';
    return row;
  }
  function flushLog() {
    logRaf = 0;
    var jr = $('#journal'), box = $('#jb-log');
    if (!box || !jr || !jr.classList.contains('is-open') || !logBuf.length) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < logBuf.length; i++) frag.appendChild(buildLogNode(logBuf[i]));
    logBuf.length = 0;
    box.appendChild(frag);
    while (box.children.length > 80) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }
  function logRow(rec) {
    logBuf.push(rec);
    if (logBuf.length > 80) logBuf.shift();
    var jr = $('#journal');
    if (jr && jr.classList.contains('is-open') && !logRaf) logRaf = requestAnimationFrame(flushLog);
  }

  function initDebug() {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'light');
    if (!window.Panel) return;
    $('#jb-url').value = Panel.wsState().url;
    Panel.onLog(logRow);
    $('#jb-clear').addEventListener('click', function () { logBuf.length = 0; $('#jb-log').innerHTML = ''; });
    document.addEventListener('av:dialog', function (e) { if (e.detail && e.detail.id === 'journal' && e.detail.open) flushLog(); });

    $('#jb-badges').addEventListener('click', function () { badgesOn = !badgesOn; this.classList.toggle('is-active', badgesOn); paintBadges(); });
    $('#jb-echo').addEventListener('click', function () {
      var on = !this.classList.contains('is-active');
      this.classList.toggle('is-active', on); Panel.echo(on);
      toast(on ? 'warn' : 'info', on ? 'Demo Echo Enabled' : 'Demo Echo Disabled');
    });
    $('#jb-ws').addEventListener('click', function () {
      if (Panel.wsState().open) Panel.disconnect(); else Panel.connect($('#jb-url').value.trim());
      setTimeout(refreshDebug, 400);
    });
    $('#jb-rx').addEventListener('click', function () {
      var t = $('#jb-type').value, j = $('#jb-join').value.trim(); if (!j) return;
      var v = $('#jb-val').value;
      if (t === 'digital' || t === 'analog') v = +v || 0;
      if (t === 'smart') { try { v = JSON.parse(v); } catch (e) { toast('danger', 'JSON Error', e.message); return; } }
      Panel.receive({ type: t, join: j, value: v });
      refreshDebug();
    });
    document.addEventListener('av:rebuild', refreshDebug);
    document.addEventListener('av:page', function () { setTimeout(refreshDebug, 340); });
    document.addEventListener('av:ws', function (e) { refreshDebug(); if (e.detail.online) toast('success', 'Controller Connected', e.detail.url); });
    document.addEventListener('av:stage', function (e) {
      var c = $('#scale-caption');
      if (c) { c.textContent = 'AV PANEL · ' + (e.detail.width || 1280) + '×' + (e.detail.height || 720) + ' · ' + Math.round(e.detail.scale * 100) + '%'; c.style.opacity = e.detail.scale > .985 ? 0 : 1; }
      setTimeout(paintBadges, 60);
    });
    window.addEventListener('resize', function () { setTimeout(paintBadges, 120); });
    setTimeout(refreshDebug, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDebug);
  else initDebug();
})();
</script>
<script src="panel-editor.js" id="pe-script"></script>
```
