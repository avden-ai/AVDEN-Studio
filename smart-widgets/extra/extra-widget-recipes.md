# AVDEN-Studio · Extended Smart Widget Recipes (Bonus Pack)

A supplementary collection of prompt specifications for **AVDEN-Studio** (`av-core.js` v3.1.9+ & `panel-editor.js` v4.4.8+), covering segmented level faders, the 10-band graphic equalizer, and the analog edgewise AC voltmeter.

> **Best Practice:** Always attach **`AV-SMART-WIDGET.md`**, prepend the **Universal Header** below, and instruct the LLM to output the result as a downloadable `.json` or `.html` file so Markdown formatters do not alter inline `onload` scripts.

---

## 📋 Universal Header (Prepend to Any Recipe)

```text
Study the attached AV-SMART-WIDGET.md system prompt. Generate ONE self-contained Smart Widget strictly following all its architectural rules:
1. Single root <div class="av-card ..."> tag — no <style> or <script> tags before it.
2. Static DOM / SVG Markup First: pre-render all scale ticks, labels, grid lines, and columns directly in HTML/SVG instead of generating them via document.createElementNS in JS.
3. Execute JavaScript ONLY via a hidden 1×1 GIF onload hook (<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="" style="display:none" data-no-join onload="...">) using ONLY single quotes inside onload.
4. Zero id="..." attributes anywhere inside the widget.
5. Dynamic data-join-* attributes on DOM elements; hydrate unclamped analog values from window.Panel.state.analogRaw[j].
6. Strict Offline Policy: zero external URLs (http://, https://, CDNs, remote fonts/icons); use theme CSS variables only, and no CSS transform: scale() on child SVG elements.
7. Output the result as a downloadable .json file formatted for AVDEN-Studio component library import ([{"name": "...", "html": "..."}]), followed by a concise Join Map table.

WIDGET SPECIFICATION:
```

---

## Recipe #11: AC Edgewise Analog Voltmeter (0–300 V~)

```text
"AC Edgewise Analog Voltmeter"
1. Visuals & Flexible Resizing:
- Card width: w-[340px] without fixed height (using aspect-ratio: 316/132 on the meter bezel so the widget scales proportionally when resized in Panel Editor).
- Center: recessed edgewise panel meter housing (bg-bg0 / bg-bg1) with a pre-rendered inline SVG curved scale (0 to 300 V~ across 31 ticks with major labels at 0, 50, 100, 150, 200, 250, 300; warning zone >= data-warn highlighted in var(--amber)), a red triangular pointer moving along the arc, and a centered "V~" unit label. In edit mode (body.pe-editing), position the pointer at ~220 V for visual alignment.
- Footer: static label "AC VOLTAGE" on the left and live numeric readout ("0.0 V~", turning var(--amber) above threshold) on the right.

2. Controller Feedback (RX):
- Listens to av:analog on root data-join-analog (default: power.ac.voltage) and hydrates unclamped voltage values from window.Panel.state.analogRaw.
- Smooth spring-damper needle inertia via requestAnimationFrame; automatically pauses the rAF loop once all visible needles settle (Math.abs(target - current) < 0.05 and velocity ~0).

3. Configurable data-* Attributes:
- data-join-analog="power.ac.voltage", data-min="0", data-max="300", data-warn="245".
```

---

## Recipe #12: 10-Band Graphic Audio Equalizer

```text
"10-Band Graphic Audio Equalizer"
1. Visuals & Dimensions:
- Card width: w-[520px].
- Header: static title "Графический эквалайзер" (or "Graphic Equalizer") with "10-BAND" badge on the left; "Reset 0 dB" button (data-join-digital="eq.reset") and "Bypass" latch toggle button (data-join-digital="eq.bypass" data-latch="1") on the right.
- Center: recessed EQ viewport (aspect-ratio: 488/210, bg-bg0 / bg-bg1) with pre-rendered SVG horizontal dB grid lines (+12, +6, 0, -6, -12), 10 pre-rendered ISO octave columns (31, 63, 125, 250, 500, 1k, 2k, 4k, 8k, 16k), positive/negative gain stems (var(--teal) / var(--red)), draggable circular handles, top live dB value readouts, and a continuous SVG <polyline> response curve with translucent <polygon> area fill. In edit mode (body.pe-editing), display a sample V-shaped EQ curve.
- Footer: dynamic range label ("RANGE: -12 … +12 dB") on the left and static "ISO OCTAVE · Q 1.41" caption on the right.

2. Outgoing Controls (TX) & Feedback (RX):
- Each of the 10 band hit zones carries its own data-join-analog (eq.band.31 ... eq.band.16k) so Panel Editor automatically remaps all 10 channels upon duplication.
- Dragging any band snaps to data-step (default: 0.5 dB), updates the curve in real time, and sends throttled (~40 ms) unclamped dB values on that band's join (plus guaranteed final value on pointerup). Double-clicking a band resets it to 0 dB.
- Tapping "Reset 0 dB" zeroes all 10 bands and sends a digital pulse on eq.reset (receiving RX 1 on eq.reset also triggers a reset). Tapping "Bypass" toggles bypass state and dims the EQ curve.
- Listens to av:analog and hydrates unclamped dB values from window.Panel.state.analogRaw (ignoring RX on any band actively being dragged).

3. Configurable data-* Attributes:
- data-min="-12", data-max="12", data-step="0.5", data-send-rate="40".
```

---

## Recipe #13: Vertical Segmented Level Fader (32 Segments)

```text
"Vertical Segmented Level Fader"
1. Visuals & Flexible Resizing:
- Card size: w-[124px] h-[380px] box-border, using flex-col justify-between so the fader bar stretches proportionally when resized vertically or horizontally in Panel Editor.
- Expose customizable segment colors as inline CSS variables on the root div: --seg-low:var(--teal); --seg-mid:var(--amber); --seg-high:var(--red); --seg-off:var(--track).
- Top header: static channel title ("Mic 1") and bold monospace percentage readout ("65%").
- Controls stack: "+" step button (.av-btn .av-step, data-join-digital="audio.ch1.up") at top -> vertical 32-segment pre-rendered touch bar (flex-direction: column-reverse, segments 1–22 in --seg-low, 23–28 in --seg-mid, 29–32 in --seg-high) -> "−" step button (.av-btn .av-step, data-join-digital="audio.ch1.down") -> 2-state Mute toggle button at bottom (data-active-style="danger" data-latch data-local, data-join-digital="audio.ch1.mute", switching between speaker and crossed-out speaker SVG icons and dimming active segments when muted).

2. Outgoing Controls (TX) & Feedback (RX):
- Touching or dragging vertically along the segmented bar updates lit segments and percentage readout locally and sends throttled (~38 ms) analog values (0–100) on root data-join-analog (default: audio.ch1.level).
- Pressing "+" or "−" sends digital pulses (with native .av-step auto-repeat) and increments/decrements the local level by data-step (default: 1) when in local/mock mode.
- Listens to av:analog (and hydrates from window.Panel.state.analogRaw) on data-join-analog (ignoring RX while actively dragging) and av:digital on data-mute-join (default: audio.ch1.mute) to sync mute visuals.

3. Configurable data-* Attributes:
- data-join-analog="audio.ch1.level", data-mute-join="audio.ch1.mute", data-step="1".
```

---

## Recipe #14: Horizontal Segmented Level Fader (32 Segments)

```text
"Horizontal Segmented Level Fader"
1. Visuals & Flexible Resizing:
- Card size: w-[440px] h-[108px] min-h-[96px] box-border, using flex-col so the control row stretches cleanly when resized by its handles in Panel Editor.
- Expose customizable segment colors as inline CSS variables on the root div: --seg-low:var(--teal); --seg-mid:var(--amber); --seg-high:var(--red); --seg-off:var(--track).
- Top row: symmetrical left spacer (96px) so the static channel title ("Mic 1 · Podium") sits centered directly above the segmented bar, with the live monospace percentage readout ("65%") aligned on the far right.
- Bottom control row (flex: 1, min-height: 44px): Mute toggle button on the left (data-active-style="danger" data-latch data-local, data-join-digital="audio.ch1.mute", switching to crossed-out red speaker icon and dimming active segments when active) -> "−" button (.av-btn .av-step, data-join-digital="audio.ch1.down") -> horizontal 32-segment pre-rendered touch bar (flex-direction: row, segments 1–22 in --seg-low, 23–28 in --seg-mid, 29–32 in --seg-high) -> "+" button (.av-btn .av-step, data-join-digital="audio.ch1.up") on the far right.

2. Outgoing Controls (TX) & Feedback (RX):
- Touching or dragging horizontally across the segmented bar updates lit segments and percentage readout locally and sends throttled (~38 ms) analog values (0–100) on root data-join-analog (default: audio.ch1.level).
- Pressing "+" or "−" sends digital pulses (with native .av-step auto-repeat) and adjusts the local level by data-step (default: 1) when in local/mock mode.
- Listens to av:analog (and hydrates from window.Panel.state.analogRaw) on data-join-analog (ignoring RX while actively dragging) and av:digital on data-mute-join (default: audio.ch1.mute).

3. Configurable data-* Attributes:
- data-join-analog="audio.ch1.level", data-mute-join="audio.ch1.mute", data-step="1".
```
