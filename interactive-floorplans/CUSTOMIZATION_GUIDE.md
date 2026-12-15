# Customizing the Interactive Floorplan Widget (`estate-floorplan-en`) in AVDEN-Studio

This guide explains how to adapt the **Country Estate & Yard** floorplan widget (`estate-floorplan-en`) to any building or property layout—whether it is a 1-bedroom apartment, a multi-story house, or a commercial office—by replacing the floorplan graphics, adding/removing floors, placing custom buttons and sensors, nesting interactive sub-widgets inside rooms, and resizing the widget for different touchscreen resolutions.

---

## 1. Architecture Overview

The widget uses a **Two-Layer Hybrid Architecture** inside a `728×440` stage:

1. **Background Plan Layer (`.av-est-svg`):** Holds architectural walls, room outlines, fences, and water/garden areas. It has `pointer-events: none` and `data-no-join`, so it scales cleanly during Pan & Pinch-Zoom without interfering with clicks or cluttering the editor with join badges.
2. **Interactive Overlay Layer (`.av-est-layer`):** Holds native HTML controls (`<button>`, `<span>`, and nested `.av-card` widgets) positioned via `position: absolute`. Because these are standard DOM elements, **Panel Editor** lets you drag, resize, duplicate (`Ctrl+D`), and bind them to joins visually on the canvas.

---

## 2. Installation & Initial Verification

1. Open your panel in **Panel Editor** (`E`).
2. Import `estate-floorplan-en.json` via **Component Library → Import** (or paste the HTML via **Code → Insert Component**).
3. Thanks to the self-initializing `img[onload]` hook, the Pan/Zoom and floor-switching engine activates immediately (you can also click **Save** and reload `F5` at any time).
4. Exit Edit Mode (`E`) to verify:
   - Switching between **1st Floor**, **2nd Floor**, and **Yard**.
   - Dragging empty floor space to pan and using two fingers (or `+` / `−` / `⟲`) to zoom.

---

## 3. Replacing the Floorplan Graphics (Per Floor)

Because Panel Editor edits widget markup via its built-in HTML inspector, you replace the floorplan background by pasting your own SVG paths or an `<img>` tag into the widget's code.

### Option A: Custom Vector SVG Floorplan (Recommended)
Vector SVG shapes remain crisp at any zoom level (`0.85×` to `2.5×`) and automatically adapt to your panel's light/dark theme tokens.

1. Draw or export your floorplan in **Figma**, **Inkscape**, **Illustrator**, or **Sweet Home 3D** as an `.svg` file.
2. Set your artboard/viewBox to **`728×440`** (or keep proportional dimensions; see Section 7 to resize the stage).
3. Open the `.svg` file in any text editor and copy the inner vector tags (`<path>`, `<rect>`, `<line>`, `<polygon>`, `<circle>`).
4. In **Panel Editor**, select the floorplan widget and click **`‹› Code`** in the right inspector.
5. Find `<g data-fp-svg-layer="1">` (or `"2"`, `"yard"`) and replace the sample `<rect>` elements with your SVG geometry.
6. *(Optional)* Assign the widget's built-in theme classes to your paths so colors match your UI theme:
   - `class="av-est-wall"` — Thick outer building walls (`stroke: var(--line)`)
   - `class="av-est-fence"` — Dashed property boundary (`stroke-dasharray: 8 5`)
   - `class="av-est-room"` — Interior room tint and border (`var(--blue)`)
   - `class="av-est-garden"` — Lawn / landscape areas (`var(--green)`)
   - `class="av-est-water"` — Swimming pool / pond (`var(--teal)`)

#### Important Tips When Importing External SVGs (Scaling & Conflicting IDs)
* **Scaling an SVG with a different `viewBox`:** If your exported floorplan uses a different coordinate grid (for example, `1456×880` instead of `728×440`), you do not have to redraw it. Simply wrap your pasted shapes in a `<g>` tag with a `transform="scale(...)"` attribute inside that floor's layer:
  ```html
  <g data-fp-svg-layer="1">
    <g transform="scale(0.5)">
      <!-- Paste your 1456x880 SVG paths here -->
    </g>
  </g>
  ```
* **Avoiding conflicting `id` and `<style>` names across floors:**
  1. Never use `id="..."` attributes inside the widget—Panel Editor relies on `id`-free markup when cloning widgets (`Ctrl+D`). If your SVG editor exported `id="Layer_1"` or `id="Rectangle_1"`, delete those `id` attributes.
  2. If you export two different floors from **Adobe Illustrator**, both files may contain generic `<style>` classes like `.st0 { fill: #ccc; }`. Because all floor layers share one `<svg>` container, `.st0` from Floor 2 will override `.st0` from Floor 1. Either replace `<style>` classes with inline `fill="..."` / `stroke="..."` attributes, use the widget's built-in `.av-est-*` classes, or rename `.st0` to `.f1-st0` and `.f2-st0`.

### Option B: Raster Image (PNG / JPG / WebP / Base64)
If you only have a rendered floorplan image:

1. Open **`‹› Code`** on the widget.
2. Inside `<div class="av-est-stage">`, place an `<img>` element inside a specific floor layer (so it switches automatically with the floor tab):
   ```html
   <div class="av-est-layer" data-fp-layer="1">
     <img src="floor1.png" alt="" class="absolute inset-0 w-full h-full object-contain pointer-events-none" data-no-join>
     <!-- Room buttons and labels go below this line -->
   </div>
   ```
   *(Tip: To keep your exported `_standalone.html` 100% self-contained without external image files, convert the PNG/JPG to a `data:image/png;base64,...` URI.)*

---

## 4. Adding or Removing Floors & Zones

The JavaScript driver automatically pairs any tab button, SVG layer, and control layer that share the same identifier in `data-fp-floor-btn`, `data-fp-svg-layer`, and `data-fp-layer`. **You do not need to edit any JavaScript.**

### Adding a New Floor (e.g., "3rd Floor" or "Basement")
Open **`‹› Code`** on the widget and add three matching blocks:

1. **Add a Tab Button** inside `<div class="av-est-tabs">`:
   ```html
   <button type="button" class="av-est-tab" data-fp-floor-btn="3" data-join-digital="est.floor.3">
     <span>3rd Floor</span>
   </button>
   ```

2. **Add the Floor's SVG Layer** inside `<svg class="av-est-svg">`:
   ```html
   <g data-fp-svg-layer="3" style="display:none">
     <rect class="av-est-wall" x="14" y="14" width="700" height="412" rx="10"/>
     <rect class="av-est-room" x="26" y="26" width="676" height="388" rx="8"/>
   </g>
   ```

3. **Add the Floor's Interactive Controls Layer** inside `<div class="av-est-stage">`:
   ```html
   <div class="av-est-layer hidden" data-fp-layer="3">
     <span class="av-est-title" style="left:42px;top:40px">Attic Lounge</span>
     <span class="av-est-temp" style="left:42px;top:60px" data-join-string="est.f3.lounge.temp">21.0°C · 45%</span>
     <span class="av-est-led" style="left:674px;top:42px" data-join-digital="est.f3.lounge.motion"></span>
     <button type="button" class="av-est-btn" style="left:42px;top:194px;width:120px" data-join-digital="est.f3.lounge.light" data-latch data-local>
       <span>Main Light</span>
     </button>
   </div>
   ```

4. Click **Apply** and **Save** the panel.

### Removing an Unused Floor (e.g., Removing "Yard")
Simply delete the `<button data-fp-floor-btn="yard">`, `<g data-fp-svg-layer="yard">`, and `<div data-fp-layer="yard">` blocks in **`‹› Code`**.

---

## 5. Placing & Customizing Controls, LEDs & Labels Visually

Once your floorplan layers are set up, arrange all room controls visually in **Panel Editor**:

1. **Activate the Target Floor First:** With Edit Mode **off**, click the floor tab you want to edit (e.g., **2nd Floor**).
2. **Enter Edit Mode (`E`) & Show Joins (`J`):** Colored join badges will appear above every button, LED sensor, and telemetry readout on the active floor.
3. **Drag & Resize:** Click any room label, temperature readout, LED dot, or button and drag it into position on your floorplan.
4. **Duplicate Elements (`Ctrl+D` / `⧉ Copy`):**
   - Select any existing control on the active floor and click **`⧉ Copy`**.
   - Panel Editor places the duplicate inside the current `[data-fp-layer]` and automatically assigns a unique, conflict-free join name (e.g., `est.f1.living.light_2`).
   - The header counter (`Active devices: N`) automatically counts all active `.av-est-btn` buttons on the currently visible floor.

### Configuring Control Types & Join Attributes

| Element | CSS Class | Attributes | Behavior & Customization |
| :--- | :--- | :--- | :--- |
| **Toggle Switch** | `.av-est-btn` | `data-join-digital="..."` `data-latch` `data-local` | Sends `1`/`0` on tap (`TX`) and glows teal when controller feedback is `1` (`RX`). |
| **Momentary Pulse** | `.av-est-btn` | `data-join-digital="..."` `data-local` | Remove `data-latch` for gates, garage doors, or bells (sends `1` on press, `0` on release). |
| **Status LED** | `.av-est-led` | `data-join-digital="..."` | Read-only indicator (`RX`). Turns amber (`var(--amber)`) when join value is `1` (motion, window contact, leak, alarm). |
| **Climate / Status Text** | `.av-est-temp` | `data-join-string="..."` | Read-only text (`RX`). Updates live when controller sends a string (e.g., `"22.5°C · 46%"`). |
| **Static Room Title** | `.av-est-title` | *(none)* | Static label. Edit text directly in the Inspector's **Labels** section. |

> **Customizing LED Colors:** By default, active `.av-est-led` dots glow amber (`var(--amber)`). To make a security alarm LED glow red or a ready indicator glow green, add an inline style in the inspector or code: `style="left:338px;top:280px;--amber:var(--red)"`.

---

## 6. Nesting Sub-Widgets Inside Rooms (Dimmers, Sliders, Cards)

You can embed full **AVDEN-Studio** widgets—such as a **Rotary Dimmer**, **Thermostat**, or **Media Mini-Player**—directly inside any floor layer (`[data-fp-layer]`):

1. Switch to the target floor in View Mode, then enter **Edit Mode (`E`)**.
2. Insert or paste the sub-widget (e.g., a Rotary Dimmer) and drag it inside the `[data-fp-layer]` container on the floorplan.
3. **Built-in Touch Isolation:** The floorplan's `pointerdown` listener explicitly skips `setPointerCapture` and panning whenever a touch starts on:
   - `button` or `input` elements
   - Rotary dimmer parts (`svg.av-dim-svg`, `[data-dim-dial]`, `[data-dim-arc]`, `[data-dim-knob]`, `[data-rotary-dimmer]`)
   - Any nested card (`e.target.closest('.av-card') !== root`)
   - Any custom element marked with `data-no-pan`

As a result, users can rotate a dimmer ring or drag a slider inside a room without accidentally dragging the floorplan underneath.

---

## 7. Choosing & Adjusting Widget Resolution for Different Screens

The root card uses Tailwind's `p-4` padding (`16px` left + `16px` right = `32px` total horizontal padding). Therefore, the outer card width is always **Stage Width + 32px**.

### Recommended Presets for Common Touchscreens

| Target Display / Use Case | Root Card Width Class (`W + 32`) | Stage Dimensions (`W × H`) | Notes |
| :--- | :--- | :--- | :--- |
| **Compact (7" wall panel / `1024×600`)** | `w-[640px]` | `608 × 360` | Leaves room for a sidebar with scenes or climate cards. |
| **Standard (Default template)** | `w-[760px]` | `728 × 440` | Balanced default for `1280×720` touchscreens. |
| **Widescreen (10"–12" tablet)** | `w-[992px]` | `960 × 560` | Ideal for detailed multi-room houses with nested dimmers. |
| **Full-Canvas (`1280×720` dedicated view)** | `w-[1216px]` | `1184 × 600` | Maximizes floorplan visibility across almost the entire screen. |

### How to Resize the Widget to Any Custom `W × H`

To change the stage size from `728×440` to any custom `W × H` (for example, `960×560`), update **4 places** in **`‹› Code`**:

1. **Root `<div>` width class:** Change `w-[760px]` to `w-[992px]` (`W + 32`).
2. **CSS dimensions inside `<style>`:**
   - Update `.av-est-view` height: `height: 560px;`
   - Update `.av-est-stage` size: `width: 960px; height: 560px;`
3. **SVG `viewBox`:** Update `<svg class="av-est-svg" viewBox="0 0 960 560" ...>`.
   > **Quick Tip:** If you resize the card but do not want to redraw your existing vector floorplan, you can leave `viewBox="0 0 728 440"` unchanged—the browser will automatically scale your vector graphics to fit the new stage size without losing sharpness. You will only need to drag the HTML buttons into their updated positions in Panel Editor.
4. **Pan-clamping bounds in `img[onload]`:** Inside `applyTx()`, replace `728` and `440` with your new `W` and `H`:
   ```javascript
   var vw = vp.clientWidth || 960, vh = vp.clientHeight || 560;
   var sw = 960 * st.k, sh = 560 * st.k;
   ```

---

## 8. Node-RED WebSocket Integration

Connect Node-RED's standard `websocket in` and `websocket out` nodes to AVDEN-Studio using lightweight JSON payloads:

* **Receive button press from panel (`websocket in`):**
  ```json
  { "type": "digital", "join": "user.est.f1.living.light", "value": 1 }
  ```
* **Update LED sensor or button feedback on panel (`websocket out`):**
  ```json
  { "type": "digital", "join": "user.est.f1.kitchen.leak", "value": 1 }
  ```
* **Update room temperature / status string (`websocket out`):**
  ```json
  { "type": "string", "join": "user.est.yard.pool.temp", "value": "Water +28.0°C · Heating" }
  ```
