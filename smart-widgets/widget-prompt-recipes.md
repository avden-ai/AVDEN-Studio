# AVDEN-Studio · Smart Widget Prompt Recipes

A curated collection of ready-to-use prompt specifications for generating self-contained interactive widgets powered by **AV-CORE v3.2.2+** and **Panel Editor v4.5.0+**.

---

## 📋 Universal Header (Prepend to Any Recipe)

Attach **`AV-SMART-WIDGET.md`** to your LLM session and prepend this header before pasting any recipe below:

```text
Study the attached AV-SMART-WIDGET.md system prompt. Generate ONE self-contained Smart Widget strictly following all its architectural rules:
1. Single root <div class="av-card ..."> tag — no <style> or <script> tags before it.
2. Static DOM / SVG Markup First: pre-render all scale ticks, labels, grid lines, and columns directly in HTML/SVG instead of generating them via document.createElementNS in JS.
3. Execute JavaScript ONLY via a hidden 1×1 GIF onload hook (<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="" style="display:none" data-no-join onload="...">) using ONLY single quotes inside onload.
4. Zero id="..." attributes anywhere inside the widget.
5. Dynamic data-join-* attributes on DOM elements; support arbitrary analog ranges within -65535..65535 via data-min/data-max and hydrate values from window.Panel.state.analogRaw[j].
6. Strict Offline Policy: zero external URLs (http://, https://, CDNs, remote fonts/icons); use theme CSS variables only, and no CSS transform: scale() on child SVG elements.
7. Output the result as a downloadable .json file formatted for AVDEN-Studio component library import ([{"name": "...", "html": "..."}]), followed by a concise Join Map table.

WIDGET SPECIFICATION:
```

---

## 1. Analog VU Audio Level Meter

```text
"Analog VU Audio Level Meter"
1. Visuals & Dimensions:
- Card width: w-[340px].
- Header: static title "Channel 1 Level" on the left; "PEAK" label and round LED indicator on the right (glows var(--red) when triggered).
- Center: recessed meter housing (bg-bg0 / bg-bg1) with a pre-rendered inline SVG dial (-20 to 0 dB in var(--dim)/var(--ink), 0 to +3 dB overload arc in var(--red)), a needle with drop shadow, and a pivot cap. Needle sweep angle must match the arc endpoints (-52° to +52°). In edit mode (body.pe-editing), lock the needle via CSS at ~0 dB.
- Footer: "Ballistics · 300 ms" on the left and live dB readout ("−∞ dB", "-3.5 dB", "+1.2 dB") on the right.
2. Controller Feedback (RX):
- Listens to av:analog on root data-join-analog (default: audio.vu.1) and hydrates from window.Panel.state.analogRaw.
- Maps incoming values across [data-min, data-max] (supports native dB scale data-min="-60" data-max="3" where 0 = 0 dB, or 0..100 scale) to needle angle and dB readout.
- Asymmetric ballistics via requestAnimationFrame (~45 ms attack, ~240 ms release). Automatically pauses the rAF loop when all visible needles settle and the peak LED turns off.
- Peak Hold: lights the red PEAK LED for ~950 ms whenever input >= data-peak-threshold.
3. Configurable data-* Attributes:
- data-join-analog="audio.vu.1", data-min="-60", data-max="3", data-peak-threshold="0".
```

---

## 2. Rotary Lighting Dimmer (270° Arc)

```text
"Rotary Lighting Dimmer"
1. Visuals & Dimensions:
- Card width: w-[320px].
- Header: static title "Zone 1 Lighting" and status chip "DMX / DALI".
- Center: 196×196px touch dial with a 270° SVG arc track, active fill arc (var(--amber)), draggable knob circle (r="9", expanding to r="11" while dragging), and a central circular On/Off toggle button displaying brightness percentage or value.
- Footer: 3 quick preset buttons ("Off", "50%", "100%").
2. Outgoing Controls (TX) & Feedback (RX):
- Dragging the arc maps angle across [data-min, data-max] (default: 0–100, or up to 0–65535 for 16-bit Crestron), quantizes by data-step, sends throttled (~38 ms) analog values on data-join-analog (default: light.zone1.level), and updates on incoming av:analog (ignoring RX while actively dragging).
- Center button toggles power via data-join-digital="light.zone1.power" (with data-latch data-local).
- Preset buttons send digital pulses (light.zone1.off, light.zone1.half, light.zone1.full) and set the level locally.
3. Configurable data-* Attributes:
- data-join-analog="light.zone1.level", data-min="0", data-max="100", data-step="1".
```

---

## 3. RGB / CCT Color Wheel

```text
"RGB / CCT Color Wheel"
1. Visuals & Dimensions:
- Card width: w-[340px].
- Header: color swatch square, static title "RGBW Lighting", and compact mode switcher ("RGB" / "CCT" using .av-seg / .av-seg-btn).
- Center: 196×196px circular touch pad with a draggable puck. In RGB mode, displays a full color wheel (conic-gradient + white radial center). In CCT mode, displays a vertical warm-to-cool white temperature gradient (2700K to 6500K). (Hardcoded HEX colors are permitted strictly inside the wheel gradient and the 5 color preset swatches).
- Telemetry row: mode label on the left and live HEX value (e.g., #2DD4BF) or Kelvin + percentage on the right.
- Footer: 5 quick color preset buttons (warm white, teal, sky blue, violet, coral).
2. Outgoing Controls (TX) & Feedback (RX):
- Dragging in RGB mode calculates HEX (#RRGGBB) and sends throttled (~38 ms) string signals on data-join-string (default: light.rgb1.hex).
- Dragging in CCT mode calculates 0–100% vertically and sends throttled analog signals on data-join-analog (default: light.rgb1.cct).
- Mode buttons send digital pulses (light.rgb1.mode.rgb, light.rgb1.mode.cct). Preset buttons send digital pulses (light.rgb1.p1 ... p5) and apply the color locally.
- Listens to av:string (switches to RGB and positions puck by HEX) and av:analog (switches to CCT and positions puck by temperature), ignoring RX while dragging.
3. Configurable data-* Attributes:
- data-cct-min="2700", data-cct-max="6500".
```

---

## 4. Live Telemetry Sparkline Chart

```text
"Telemetry Sparkline Chart"
1. Visuals & Dimensions:
- Card width: w-[380px].
- Header: static title "Room Temperature" on the left and live formatted value ("22.0 °C") on the right.
- Center: recessed chart box (bg-bg0 / bg-bg1) with a 300×90 SVG viewport containing pre-rendered dashed horizontal grid lines, a smooth SVG <polyline> curve (var(--teal)), and a translucent <polygon> area fill underneath.
- Footer: min/max scale labels ("MIN 16 °C" and "MAX 30 °C") in monospace font.
2. Controller Feedback (RX):
- Event-driven (no idle requestAnimationFrame loop): listens to av:analog on root data-join-analog (default: room.temp.1) and hydrates from window.Panel.state.analogRaw.
- Appends incoming numeric values (mapped across [data-min, data-max] within -65535..65535, e.g., temperature, voltage 0..300 V, or dB) to a rolling history array (capped by data-points) and recalculates SVG polyline/polygon coordinates whenever the widget is visible.
3. Configurable data-* Attributes:
- data-join-analog="room.temp.1", data-min="16", data-max="30", data-points="30", data-unit="°C".
```

---

## 5. 2D PTZ Camera Joystick

```text
"2D PTZ Camera Joystick"
1. Visuals & Dimensions:
- Card width: w-[320px].
- Header: static title "PTZ Joystick · Cam 1" on the left and status chip "VISCA / IP" on the right.
- Center: 196×196px circular touch arena (bg-bg1 / bg-bg0) with concentric dashed range ring, crosshair lines, and a spring-centered draggable stick puck (46×46px) with inline crosshair SVG icon.
- Footer: live monospace axis readout ("PAN 0 · TILT 0") on the left and a "Home" button (data-join-digital="cam.1.home") on the right.
2. Outgoing Controls (TX):
- Dragging the stick clamps motion inside the circle radius, displays relative Pan/Tilt offsets (-50 to +50), and maps output across [data-min, data-max] (default: 0–100 where 50 = center/stop, or -50..50 where 0 = stop), sending throttled (~40 ms) analog values on data-join-analog (default: cam.1.pan) and data-tilt-join (default: cam.1.tilt).
- On pointerup / pointercancel, smoothly animates the stick back to center and immediately sends the center/stop value ((min + max) / 2) to both Pan and Tilt joins to stop camera movement.
3. Configurable data-* Attributes:
- data-join-analog="cam.1.pan", data-tilt-join="cam.1.tilt", data-min="0", data-max="100".
```
---

## 6. Speaker Countdown Timer

```text
"Speaker Countdown Timer"
1. Visuals & Dimensions:
- Card width: w-[340px].
- Header: static title "Speaker Timer" on the left and status chip ("Ready" / "Running" / "Paused" / "Time Up") on the right.
- Center: recessed display box (bg-bg0 / bg-bg1) with large monospace digits ("15:00") and a full-width horizontal progress bar underneath.
- Color states: normal in var(--teal), switches to var(--amber) when remaining time <= warning threshold, and switches to blinking var(--red) at 00:00.
- Footer: 3 buttons — primary "Start" / "Pause" toggle (data-join-digital="timer.1.start"), "+1m" button (data-join-digital="timer.1.add"), and "Reset" button (data-join-digital="timer.1.reset").
2. Outgoing Controls (TX):
- Runs a 1-second interval timer when started (only while connected in DOM); on every tick, add-minute, or reset, transmits the formatted MM:SS string to the controller via data-join-string (default: timer.1.text).
3. Configurable data-* Attributes:
- data-join-string="timer.1.text", data-duration="900" (initial seconds), data-warn-sec="60" (amber warning threshold in seconds).
```

---

## 7. Climate & HVAC Thermostat

```text
"Climate HVAC Thermostat"
1. Visuals & Dimensions:
- Card width: w-[340px].
- Header: static title "Room Climate" on the left and a status chip displaying the live room temperature ("Now: 22.5°") on the right.
- Center: 184×184px circular SVG arc gauge displaying the target setpoint temperature ("22.0°") and active operating mode ("Cooling" / "Heating" / "Auto Mode"). Arc color adapts to mode: var(--blue) for Cool, var(--orange) for Heat, var(--teal) for Auto.
- Middle row: two step buttons ("−0.5°" and "+0.5°") using class="av-step" with data-step="-0.5" / data-step="0.5" (and optional digital joins hvac.1.down, hvac.1.up).
- Footer: 3 mutually exclusive mode radio buttons ("Cool", "Heat", "Auto") using data-radio-group="hvac-mode" data-radio-local and digital joins (hvac.1.cool, hvac.1.heat, hvac.1.auto).
2. Outgoing Controls (TX) & Feedback (RX):
- Tapping or holding −0.5° or +0.5° adjusts the target temperature within [data-min, data-max] by data-step, updates the arc and readout, and sends the new numeric value on root data-join-analog (default: hvac.1.setpoint).
- Listens to av:analog and hydrates from window.Panel.state.analogRaw for both data-join-analog (updates target setpoint) and data-current-join (default: hvac.1.current, updates live room temperature chip).
3. Configurable data-* Attributes:
- data-join-analog="hvac.1.setpoint", data-current-join="hvac.1.current", data-min="16", data-max="30", data-step="0.5".
```

---

## 8. Motorized Blinds / Projection Screen Controller

```text
"Motorized Blinds / Screen"
1. Visuals & Dimensions:
- Card width: w-[340px].
- Header: static title "Window Blinds 1" on the left and live position percentage ("40%") on the right.
- Center: 148px-tall interactive window frame (bg-bg0 / bg-bg1) with a subtle windowpane grid and a draggable blind shade overlay (striped texture with a bottom handle bar).
- Footer: 3 action buttons — "▲ Up" (blinds.1.up), "■ Stop" (blinds.1.stop), and "▼ Down" (blinds.1.down).
2. Outgoing Controls (TX) & Feedback (RX):
- Dragging the window/shade vertically moves the shade in real time across [data-min, data-max] (default: 0–100%) and sends the target position on root data-join-analog (default: blinds.1.pos) on pointerdown and pointerup.
- Tapping Up/Down sends digital pulses and previews min / max locally.
- Listens to av:analog on data-join-analog (and hydrates from window.Panel.state.analogRaw) to update shade height and percentage readout from controller feedback (ignoring RX while actively dragging).
3. Configurable data-* Attributes:
- data-join-analog="blinds.1.pos", data-min="0", data-max="100".
```

---

## 9. 5-Band Graphic Audio Equalizer

```text
"5-Band Graphic Audio Equalizer"
1. Visuals & Dimensions:
- Card width: w-[400px].
- Header: static title "DSP Equalizer · 5-Band" on the left; "Flat" button (data-join-digital="dsp.eq1.flat") and "Bypass" latch toggle button (data-join-digital="dsp.eq1.bypass" data-active-style="danger" data-latch data-local) on the right.
- Center: 156px-tall recessed EQ viewport (bg-bg0 / bg-bg1) containing 5 pre-rendered vertical fader rails with draggable circular handles (native dB range data-min="-12" data-max="12", step data-step="0.5", center 0 = 0 dB), a dashed horizontal 0 dB reference line, and an interactive SVG frequency response <polyline> curve with translucent <polygon> area fill underneath.
- Footer: 5 static monospace frequency labels ("100Hz", "330Hz", "1kHz", "3.3kHz", "10kHz").
2. Outgoing Controls (TX) & Feedback (RX):
- Each band rail carries its own data-join-analog (dsp.eq1.b1 ... b5) so Panel Editor automatically remaps all 5 bands on widget duplication.
- Dragging any band handle quantizes by data-step (0.5 dB), updates the SVG response curve in real time, and sends throttled (~38 ms) analog values (-12 to +12 dB) on that band's join.
- Tapping "Flat" resets all 5 bands to 0 dB and sends 0 to all 5 analog joins. Tapping "Bypass" dims the EQ curve opacity.
- Listens to av:analog on all 5 band joins (and hydrates from window.Panel.state.analogRaw) to update handle positions and the SVG curve from DSP controller feedback (ignoring RX on any band currently being dragged).
3. Configurable data-* Attributes:
- data-min="-12", data-max="12", data-step="0.5".
```

---

## 10. Air Quality & CO₂ Sensor Gauge

```text
"Air Quality & CO2 Sensor Gauge"
1. Visuals & Dimensions:
- Card width: w-[320px].
- Header: static title "Air Quality · CO₂" on the left and a dynamic status chip ("Good" / "Moderate" / "High") on the right.
- Center: 176×176px circular SVG ring gauge (rotated -90° so progress starts at 12 o'clock) displaying the numeric CO₂ concentration ("600") and "ppm" unit in the center.
- Threshold color states: var(--green) when below warning threshold, var(--amber) between warning and alert thresholds, and var(--red) at or above alert threshold.
- Footer: static monospace range labels ("400 ppm" and "2000 ppm").
2. Controller Feedback (RX):
- Event-driven (no idle requestAnimationFrame loop): listens to av:analog on root data-join-analog (default: sensor.1.co2) and hydrates values from window.Panel.state.analogRaw.
- Maps the incoming value across [data-min, data-max] (within -65535..65535) to update the SVG ring stroke-dashoffset, numeric readout, status chip label, and threshold color state.
3. Configurable data-* Attributes:
- data-join-analog="sensor.1.co2", data-min="400", data-max="2000", data-warn="800", data-alert="1200".
```
