**English** | [Русский](README.ru.md)

# AVDEN-Studio (AV-CORE & Panel Editor)

**An open-source, vendor-agnostic, HTML-first framework and in-browser WYSIWYG visual editor for building touch control interfaces for AV and smart home systems (Node-RED, Wiren Board, Crestron, Q-SYS, AMX).**

> **Project:** AVDEN-Studio · **Author & Architect:** Alexey A. Vyakhirev (Вяхирев Алексей Алексеевич) · 2026

---
<img width="640" height="330" alt="workflow1" src="https://github.com/user-attachments/assets/fe27efc7-67ea-4059-b385-6dfc08b8b6e8" />


## Philosophy & Key Features

This project is designed as a modern, open-source alternative to traditional AV interface development tools (Crestron Construct, VTPro-e, Node-RED Dashboard) and is built on five core principles:

1. **LLM-Native & Human-in-the-Loop (Built for Both AI and Engineers).**
   The architecture is engineered from the ground up for generating screens and widgets with Large Language Models (LLMs) using the [`AV-FULL-PANEL-SKILL.md`](AV-FULL-PANEL-SKILL.md) and [`AV-SCREEN.md`](AV-SCREEN.md) specifications. The LLM outputs clean, semantic HTML/CSS without proprietary formats, while the built-in visual editor (**Panel Editor**) provides precise manual fine-tuning, signal binding, and integrity validation.
2. **Pure HTML-First & Declarative Data-Contracts.**
   HTML markup is the single source of truth. All interaction logic (buttons, sliders, navigation, tabs, dynamic lists, video routing, preset hold-to-save) is declared through canonical `data-*` attributes with zero custom JavaScript business logic required.
3. **Vendor-Agnostic Dual Transport.**
   The UI layer is completely decoupled from the control processor protocol. A unified signal layer (`Digital`, `Analog`, `String`, `Smart`) runs seamlessly over:
   - **WebSocket** (universal JSON protocol for Node-RED, Q-SYS, AMX, Python backends);
   - **Crestron** (`CrComLib` / `WebXPanel`);
   - **Mock** (built-in local controller response simulator for offline debugging and demos).
4. **In-Browser WYSIWYG IDE & Dual-Mode Export.**
   The visual editor (`panel-editor.js`) attaches directly to a live panel in the browser. It supports live geometry editing (Smart Guides, group alignment), a join registry, a multi-state button manager, and dual export modes: saving a working project file with the editor attached, or exporting a standalone production build without Tailwind and the editor with all used CSS baked in.
5. **Field-Ready Commissioning (On-Site Engineering Diagnostics).**
   An autonomous commissioning terminal is built right into the interface: a live `TX/RX` signal log, visual join badges overlaid on elements, a test RX command generator, and safe-by-default static UI labels. Any label can be bound to a string join (`data-join-string`) directly in the visual editor when dynamic updates from the controller are needed.

## Repository Structure

```text
├── av-core.js                        # Core runtime v3.2.5 (transports, DOM bindings, signed 16-bit, touch-safe lists)
├── panel-editor.js                   # Bilingual WYSIWYG visual editor v4.5.4 (live RU / EN switcher in toolbar)
├── tailwindcss.js                    # Local Tailwind CSS v3.4.17 JIT compiler (MIT, for offline development)
│
├── index_01.html … index_07.html     # Ready-to-use UI themes & panel templates
├── multi_state_button_demo.html      # Multi-state button (AVStates) showcase & sandbox
├── nodered_demo.html                 # Interactive touch panel demo for Node-RED integration
├── nodered_demo_flow.json            # Ready-to-import Node-RED flow (WebSocket router & full room logic)
│
├── AV-FULL-PANEL-SKILL.md            # Prompt for generating an entire index.html project from scratch
├── AV-TEMPLATE-SKILL.md              # Prompt for generating a branded template.html shell
├── AV-SCREEN.md                      # Prompt for generating standalone screens & dialogs
├── AV-WIDGET.md                      # Prompt for generating modular control widgets
├── AV-SMART-WIDGET.md                # Prompt for generating self-contained JS+SVG smart widgets
│
├── smart-widgets/                    # Ready-to-import Smart Widget library & prompt recipes
│   ├── README.md                     # Smart Widgets quick-start guide & Universal Prompt Wrapper
│   ├── av-components-pack.json       # Ready-to-import library of 10 core Smart Widgets
│   ├── widget-prompt-recipes.md      # 10 prompt specifications for the core widget pack
│   ├── widget-join-map-examples.md   # Signal mapping (D/A/S) & data-* reference
│   └── extra/                        # Bonus standalone widgets (dropdown menu, voltmeter, 10-band EQ, faders)
│
├── interactive-floorplans/           # Multi-floor architectural floorplan engine, templates & prompts
│   ├── README.md                     # Floorplan package overview & quick start
│   ├── CUSTOMIZATION_GUIDE.md        # Step-by-step guide: custom SVGs/images, adding floors, resizing
│   ├── AV-FLOORPLAN-WIDGET.md        # Prompt for generating multi-floor architectural floorplans
│   ├── AV-NESTED-SUBWIDGET.md        # Prompt for compact sub-widgets embedded inside rooms
│   ├── estate-floorplan-en.json      # Ready-to-import 3-layer template (1st Floor, 2nd Floor, Yard)
│   └── mini-rotary-dimmer-96.json    # Compact 96×96 rotary dimmer designed for room overlays
│
├── README.md                         # Main project documentation (EN + link to README.ru.md)
├── README.ru.md                      # Russian project documentation (RU + link to README.md)
├── NOTICE                            # Architectural manifesto & author attribution (EN, Apache 2.0 Section 4d)
├── LICENSE                           # Apache License 2.0 text
│
└── docs/
    ├── starter_template.html         # Clean 1280×720 base panel template (EN)
    ├── starter_template.ru.html      # Clean 1280×720 base panel template (RU)
    ├── AVDEN_QuickStart.html         # Engineering quick-start guide (EN)
    ├── AVDEN_QuickStart.ru.html      # Engineering quick-start guide (RU)
    │
    └── addons/                       # Ready-to-paste modular screens & widgets
        ├── starter_all_screens.html
        ├── 01_screen_climate.txt
        ├── 02_screen_audio_mixer.txt
        ├── 03_screen_video_matrix.txt
        ├── 04_screen_ptz_cameras.txt
        ├── 05_screen_vks_call.txt
        └── 06_widget_screen.txt


```

---
## Quick Start

This project requires no build steps, Node.js, npm, or internet access (CDN)—simply serve the folder with any static web server or open the HTML file directly in a browser. A local `tailwindcss.js` JIT compiler is bundled in the repository for instant offline development, while the final production build is exported with all CSS baked in.

### 1. Launch Modes & Connection Setup (WS / Crestron / Mock)

At startup, `av-core.js` automatically detects the active transport in the following order of priority:
1. **URL parameter:** `?transport=ws` | `crestron` | `mock`
2. **HTML attribute:** `data-transport="..."` on the root `#panel-stage` container
3. **Crestron bridge auto-detection:** if `CrComLib` / `WebXPanel` libraries are loaded or included via `<script>` tags—switches to `crestron`; otherwise defaults to universal `ws`.

#### WebSocket Configuration (`transport=ws`)
The server endpoint is resolved top-to-bottom (first match wins):
1. **Explicit JS call / Debugger:** `Panel.connect('ws://...')` or the input field in the built-in commissioning terminal
2. **URL parameter:** `?ws=ws://192.168.1.49:1880/socket`
3. **HTML markup or Panel Editor:** `data-ws-url="ws://..."` attribute on `#panel-stage` (editable visually in the right sidebar under **Properties → Controller / Crestron → WS URL**)
4. **Core fallback default:** `DEFAULT_WS = 'ws://192.168.1.49:1880/socket'` constant inside `av-core.js`

#### Panel Identification (`Panel Key`)
When connecting multiple independent touch panels to the same backend (e.g., Node-RED), assign each panel a unique technical key (such as `demo_panel`, `classroom_1`, or `meeting_2`). The key is resolved in the following priority order:
1. **URL parameter:** `?panel=classroom_1` (overrides HTML markup for quick testing or multi-room deployment from a single file)
2. **HTML attribute or Panel Editor:** `data-panel-key="classroom_1"` on `#panel-stage` (editable visually under **Properties → Controller / Crestron → Panel Key**)

*(Note: on connection loss or mobile wake-up, the panel automatically reconnects/re-registers with a `sessionStorage`-backed `clientId` and `panelKey`, sends `panel.hello`, and flushes only fresh queued commands under 2 seconds old—stale actions are discarded).*


### 2. Panel Editor Keyboard Shortcuts
- `E` — toggle visual edit mode on / off
- `J` — show / hide element join badges overlay
- `S` — select the currently active screen / dialog
- `Tab` — hide / show the right inspector sidebar
- `H` — hide / show the top toolbar
- `O` — toggle canvas margin and auto-scaling
- `Ctrl + Z` / `Ctrl + Y` — undo and redo actions
- `Ctrl + S` — save working project file (with editor and `tailwindcss.js`)

### 3. Connecting to a Crestron Processor (WebXPanel / CrComLib)
This repository does not include proprietary Crestron files (`cr-com-lib.*.js`, `webxpanel.*.js`). In `ws` and `mock` modes, the interface runs 100% standalone with no external dependencies.

To connect an external browser or touch panel to a Crestron control processor (4-Series / VC-4):
1. Place the Crestron libraries alongside your HTML file and include them **before** `av-core.js`:
   ```html
   <!-- ═══════════ CORE ═══════════ -->
   <script src="cr-com-lib.21e0d0c2.js"></script>
   <script src="av-core.js"></script>
   ```
2. Configure the connection parameters in **Panel Editor** (**Properties → Controller / Crestron → IP-ID / Auth Token**) or add `data-*` attributes directly to `#panel-stage` (priority: `JS cfg` → `URL ?param=` → `data-*` on `#panel-stage`):
   ```html
   <div id="panel-stage"
        data-panel-root=""
        data-host="192.168.1.50"
        data-ipid="0x03"
        data-port="49200"
        data-auth-token="YOUR_CRESTRON_TOKEN">
   ```
   * If `data-host` is omitted, `window.location.hostname` (the processor address serving the page) is used automatically.
   * Providing `data-auth-token` allows the panel to establish an authenticated CIP session immediately without requiring manual login in a separate browser tab.

### 4. Dual Export Modes & Re-attaching the Editor (`panel-editor.js`)

Two export modes are available in the **Panel Editor** top toolbar:

1. **“💾 Save” (`Ctrl + S`) — Working File for Ongoing Development:**
   * Saves the HTML file with `tailwindcss.js` and `panel-editor.js` still linked so you can reopen it and continue editing immediately without manually touching the code.
   * Automatically strips temporary editor overlays, resets the stage to its initial “first frame,” and deduplicates Tailwind `<style>` tags so the file size never bloats across repeated saves.
2. **“📦 Export Build” — Standalone Production Build (`*_standalone.html`):**
   * Strips the editor loader (`#pe-script`) and the `tailwindcss.js` JIT compiler script.
   * Bakes all used Tailwind CSS rules directly into `<head>` (`<style id="av-tailwind-css">`) and stores the theme configuration in an inert `<script type="text/tailwindcss-config" id="av-tailwind-config">` tag.
   * The resulting file runs 100% standalone with zero external JS dependencies and is ready to deploy onto a touch panel.

#### How to Make Any HTML File (New or `*_standalone.html`) Editable Again:
1. Open the HTML file in any text editor and make sure the `panel-editor.js` script tag is placed **after** `<script src="av-core.js"></script>` and **before** the closing `</body>` tag (with `tailwindcss.js` and `panel-editor.js` in the same folder):
   ```html
   <script src="av-core.js"></script>
   <!-- ... debugger code ... -->
   <script src="panel-editor.js" id="pe-script"></script>
   ```
2. Open the file in a browser and press **`E`** (or click **“✎ Edit”** in the top toolbar).
3. If the file was exported in **“📦 Export Build”** mode, the editor will automatically detect the missing live Tailwind runtime on startup, restore `tailwind.config`, remove the static `#av-tailwind-css` tag, and dynamically load `tailwindcss.js`—allowing you to insert new screens and widgets right away.

> **Important:** Always include the `id="pe-script"` attribute—the exporter uses it to locate and cleanly strip the editor loader during final production export.
## Controlling Screens & Elements via WebSocket

Screens, dialogs, and UI controls update their states in response to simple JSON messages sent from a control processor or Node-RED. Joins can be either numeric or named. User interactions on the panel also emit matching JSON messages (signal type, join name/number, and value) back over WebSocket. All labels are static by default; any label can be assigned a `data-join-string` attribute in the editor to allow dynamic text updates from the controller (`{"type":"string","join":"...","value":"..."}`).


1. **Show a screen** with `join = "page.audio"`:
   `{"type":"digital","join":"page.audio","value":1}`
2. **Set a button’s visual active state:**
   `{"type":"digital","join":"222","value":1}`
3. **Arbitrary Analog Ranges (`-65535..65535`) & Precision:** sliders (`<input type="range">`) and numeric readouts (`[data-readout-for]`) support any scale within `-65535..65535` (e.g., `0..100%`, `-80..12 dB`, `0..300 V`, `0..65535` Crestron 16-bit) via `min`, `max`, `step`, `data-min`, `data-max`, `data-precision`, and `data-suffix` attributes. When connected to Crestron, the runtime automatically detects negative scales (`min < 0` / `data-min < 0`) and converts signed 16-bit values (`Format = 1d`, `-32768..32767`) bidirectionally:
   `{"type":"analog","join":"dsp.gain","value":-12.5}`
4. **Visibility Control (`Visibility Join`):** when `data-visibility-join` is assigned to an element in the editor, it can be hidden or shown using `0` and `1` (`{"type":"digital","join":"...","value":0}`).
5. **Multi-State Buttons (`AVStates`):** switch the active visual state via the button’s `Analog Join` (`{"type":"analog","join":"...","value":2}`).
6. **VU Level Meters (`.av-meter`) & Step Repeat Buttons (`.av-step`):** bind level meters via `data-join-analog="..."` with custom scales (`data-min="-80" data-max="12"`; add `data-meter-axis="y"` for vertical bottom-to-top bars). Step buttons (`.av-step` / `[data-repeat]`) support both digital pulses via `data-join-digital` and direct analog stepping via `data-step-for="dsp.gain"` with `data-step="-0.5"` (or `+5`, `-10`, `+1000`); hold delay and repeat rate are customizable per button via `data-repeat-delay` and `data-repeat-rate` (in ms).



## Managing Address Books & Lists via WebSocket

Dynamic lists (such as a video conferencing directory with `data-list-join="phonebook"`) are controlled from a processor or Node-RED via `smart` JSON messages. Each row automatically receives string joins formatted as `book.<number>.name`, `book.<number>.desc`, `book.<number>.number`, along with the `book.count` readout.

### 1. Add or Update an Entry (`action: "add"`)
If an entry with the same `number` already exists in the list, it is updated in place; otherwise, it is appended to the end:
```json
{
  "type": "smart",
  "join": "phonebook",
  "value": {
    "action": "add",
    "item": {
      "name": "Conference Room 05.300",
      "desc": "Building B · 5th Floor",
      "number": "53001",
      "join": 411
    }
  }
}
```
*(The `"join"` field defines the digital signal emitted when the user taps this row; if omitted, the runtime automatically assigns `book.53001`.)*

### 2. Remove an Entry by Number (`action: "remove"`)
```json
{
  "type": "smart",
  "join": "phonebook",
  "value": {
    "action": "remove",
    "number": "53001"
  }
}
```

### 3. Replace the Entire List or Clear It (`set` / `clear`)
* **Replace the entire list:** `{"type":"smart","join":"phonebook","value":{"action":"set","items":[ ... ]}}`
* **Clear the list:** `{"type":"smart","join":"phonebook","value":{"action":"clear"}}`

**Dropdown Menus:** For compact source/routing selectors backed by the same `Panel.list(...)` API (with auto up/down direction and touch-safe scrolling), see [`smart-widgets/extra/av-dropdown-menu.json`](smart-widgets/extra/av-dropdown-menu.json) and its API reference in [`smart-widgets/extra/av-dropdown-menu.md`](smart-widgets/extra/av-dropdown-menu.md).

---
## AI-Generation Workflow (LLM Integration)

Six specialized prompt files tailored to different stages of development are included in the repository (alongside ready-to-use modular screens and widgets in docs/addons/, smart-widgets/, and interactive-floorplans/):

### A. Generating a Full Project from Scratch (`AV-FULL-PANEL-SKILL.md`)
Use this prompt file when you want to build an **entire `index.html` interface from scratch** based on a specification, sketch, or screenshot of an existing system:
1. Pass [`AV-FULL-PANEL-SKILL.md`](AV-FULL-PANEL-SKILL.md) as the system instruction to your LLM (Claude, GPT, Gemini, Cursor) along with your project description or reference screenshot.
2. Save the generated code to a file (e.g., `my_panel.html`) next to `av-core.js`, `panel-editor.js`, and `tailwindcss.js`.
3. Open the file in a browser and press **`E`**—all screens, dialogs, sliders, and join bindings are immediately ready for visual fine-tuning in **Panel Editor**.

### B. Generating a Custom Branded Starter Template (`AV-TEMPLATE-SKILL.md`)
Use this prompt file when you need a **custom branded panel shell (`template.html`)** matching a specific client’s colors, visual identity, and screen resolution (complete with header, bottom dock bar, splash screen, system dialogs, and `#page-home`) to serve as a foundation for modular screens:
1. Provide [`AV-TEMPLATE-SKILL.md`](AV-TEMPLATE-SKILL.md) to your LLM along with brand guidelines, color palette, target resolution (e.g., `1280×800` or portrait `800×1280`), and main menu sections.
2. Save the resulting `template.html` next to `av-core.js`, `panel-editor.js`, and `tailwindcss.js`.
3. All core CSS variables and `.av-*` classes remain intact, so any screen from `docs/addons/` or `AV-SCREEN.md` drops into the new design with zero manual re-theming.
### C. Adding New Pages & Dialogs to a Project (`AV-SCREEN.md`)
Use this prompt file to **extend a base or custom template** with new full-size pages (`<section class="av-page">`) or modal dialogs (`<div class="av-modal">`):
1. Provide [`AV-SCREEN.md`](AV-SCREEN.md) in your LLM context.
2. Describe the desired screen or dialog (e.g., *“Create a climate and motorized shades control page `page-climate`”*).
3. Copy the generated HTML code to your clipboard and click **`📋` (Paste from Clipboard)** in the **Panel Editor** top toolbar—the editor automatically detects the container type, assigns unique joins, optionally adds a button to the bottom navigation bar, and binds all controls to `av-core.js`.

### D. Adding Modular Widgets & Control Cards (`AV-WIDGET.md`)
Use this prompt file to **embed standalone control cards** (`<div class="av-card">`) inside an existing screen (such as a projection screen controller, thermostat, or relay group):
1. Provide [`AV-WIDGET.md`](AV-WIDGET.md) in your LLM context and describe the widget you need.
2. Copy the generated HTML card markup and open the **“Code → Insert Component”** tab in the **Panel Editor** sidebar.
3. Choose the placement mode: **“⤢ Float”** (free-floating overlay on the canvas), **“↳ Inside”** (nested inside the selected container), or **“→ After”** (inserted immediately after the selected element).

### E. Generating Interactive Smart Widgets with Encapsulated JS & SVG (`AV-SMART-WIDGET.md`)
Use this prompt file when you need **complex, self-contained interactive instruments** (such as analog VU/voltmeters with ballistics, rotary dimmers, RGB/CCT color wheels, 10-band graphic EQs, live sparkline charts, or 2D PTZ joysticks) that run 100% offline with zero external dependencies:
1. Provide [`AV-SMART-WIDGET.md`](AV-SMART-WIDGET.md) to your LLM along with a specification (or pick a ready-to-use recipe from [`smart-widgets/widget-prompt-recipes.md`](smart-widgets/widget-prompt-recipes.md)).
2. Save or download the generated widget as a `.json` or `.html` file and import it via **Panel Editor → Library Import** (or paste into **“Code → Insert Component”**).
3. A ready-to-import library of **10 core Smart Widgets** ([`smart-widgets/av-components-pack.json`](smart-widgets/av-components-pack.json)) plus bonus instruments in [`smart-widgets/extra/`](smart-widgets/extra/) are already included in the repository.

### F. Building Multi-Floor Interactive Floorplans (`interactive-floorplans/`)
Use the [`interactive-floorplans/`](interactive-floorplans/) package to create zoomable, multi-story architectural floorplans and property maps with room toggles, climate readouts, status LEDs, and nested sub-widgets:
1. **Ready-to-Use Engine ([`estate-floorplan-en.json`](interactive-floorplans/estate-floorplan-en.json)):** Import directly into **Panel Editor** (`Component Library → Import`). Add or remove floors, paste custom SVG vectors from Figma/Inkscape/Sweet Home 3D, or drop in raster `<img>` blueprints visually without editing JavaScript—see [`CUSTOMIZATION_GUIDE.md`](interactive-floorplans/CUSTOMIZATION_GUIDE.md).
2. **Generate Custom Floorplans from a Signal List ([`AV-FLOORPLAN-WIDGET.md`](interactive-floorplans/AV-FLOORPLAN-WIDGET.md)):** Provide this prompt to your LLM along with your room list and I/O table to generate a pre-wired multi-floor layout with touch-safe Pan & Pinch-Zoom.
3. **Embed Compact Room Controls ([`AV-NESTED-SUBWIDGET.md`](interactive-floorplans/AV-NESTED-SUBWIDGET.md)):** Generate zoom-aware mini-widgets (such as [`mini-rotary-dimmer-96.json`](interactive-floorplans/mini-rotary-dimmer-96.json)) that sit inside floorplan rooms without interfering with map panning.

---
## Video Wall Module (`LEDWall` v4)

A built-in standalone widget for controlling multi-window video walls and video processors. It supports an unlimited number of displays, automatic SVG layout thumbnail generation, and safe card duplication in **Panel Editor** (when joins are remapped in the editor, the module reads updated signals directly from DOM attributes).

### 1. Placing on a Screen
Add an empty container with the `data-lw-frame="<id>"` attribute (matching an `id` defined in `window.LEDWALL_CONFIG.frames`):
```html
<div class="av-card p-4 flex flex-col gap-3" data-lw-frame="led1"></div>
```

### 2. Configuring Layouts & Sources (`window.LEDWALL_CONFIG`)
* **Layouts (`layouts`):** define window grids in percentages (`0–100%`) using the `Z(id, x, y, w, h, prefix, fontSize, color)` helper. SVG icons for layout selector buttons are generated automatically.
* **Sources (`sources`):** populate the button grid inside the `#modal-led-source` modal (`[data-lw-src-grid]`).

* **Synchronization Mode (`controllerDriven`):**
  * `false` *(Local / Optimistic mode)* — the panel switches layouts, opens the source picker dialog on zone tap, and updates the window label immediately while simultaneously sending TX commands.
  * `true` *(Controller-Driven mode)* — the panel only emits TX pulses on user taps and waits for controller RX confirmation for every step:
    1. Tapping a layout button sends `led1.set.<layout>` (`1`); the layout updates only when the controller sends back `string` `led1.layout` (or `digital` `led1.set.<layout>` = `1`).
    2. Tapping a window zone sends `led1.<layout>.<zone>.open` (`1`); the source picker dialog `#modal-led-source` opens only when the controller responds with `digital` `led1.<layout>.<zone>.open` = `1` (allowing the processor to block editing or pre-select context).
    3. Selecting a source inside the open dialog sends `led.src.<source>` (`1`); the window label updates via `string` `led1.<layout>.<zone>.name` (or `digital` `led.src.<source>` = `1` while the dialog is open).


### 3. Signal Protocol (TX / RX Contract)

| Direction | Type | Join (Example) | Description |
| :--- | :--- | :--- | :--- |
| **TX** (Panel → Controller) | `Digital` | `led1.set.quad` | Pulse `1` when selecting the “Quad” layout |
| **TX / RX** (Bidirectional) | `Digital` | `led1.quad.a.open` | **TX:** tap on window `A` · **RX (`1`):** open source picker dialog (when `controllerDriven: true`) |
| **TX** (Panel → Controller) | `Digital` | `led.src.hdmi` | Pulse `1` when selecting the “Laptop · HDMI” source |
| **TX / RX** (Toggle) | `Digital` | `led.ctrl.local` | Toggle panel logic mode (`1` — local/optimistic, `0` — controller-driven) |
| **RX** (Controller → Panel) | `String` | `led1.layout` | Active layout ID (`"full"`, `"duo"`, `"quad"`, `"pip"`) |
| **RX** (Controller → Panel) | `String` | `led1.layout.name` | Display name of the active layout shown in the card badge |
| **RX** (Controller → Panel) | `String` | `led1.quad.a.name` | Current source label in window `A` (`""` resets to placeholder) |
| **RX** (Controller → Panel) | `Digital` | `led.dialog.close` | Force-close the source picker dialog (`value: 1`) |


### 4. Programmatic API (`window.LEDWall`)
* `LEDWall.setLayout(frameId, layoutId)` — switch the layout across all instances of video wall `frameId`
* `LEDWall.addLayout(frameId, layoutObj)` / `removeLayout(frameId, layoutId)` — dynamically add or remove a layout at runtime
* `LEDWall.addZone(frameId, layoutId, zoneObj)` / `removeZone(frameId, layoutId, zoneId)` — dynamically add or remove a window inside a layout
* `LEDWall.setBackground(frameId, layoutId, css)` — update the layout background style
* `LEDWall.setControllerDriven(bool)` — toggle strict controller synchronization mode
## License, Attribution & Commercial Use

### Open Source License
This project’s source code is distributed under the permissive **Apache License 2.0** (see [`LICENSE`](LICENSE)).  
When creating forks, modifications, or derivative works, retaining the [`NOTICE`](NOTICE) file and preserving author attribution to **Alexey A. Vyakhirev (Вяхирев Алексей Алексеевич)** is mandatory under Section 4(d) of the Apache License 2.0.

### Commercial OEM Licensing & Customization
For system integrators, AV hardware manufacturers, and enterprise clients, the following options are available:
* **Commercial OEM License (Dual Licensing):** the right to embed the editor and runtime into closed-source, proprietary hardware/software appliances without the obligation to display `NOTICE` attributions.
* **Custom Engineering & Integration:** adapting the core runtime to proprietary controller protocols, developing custom design systems, and building corporate component libraries.
* **Official Template & Design System Catalog:** turnkey vertical interface packages and integrations will soon be available at [avden.pro](https://avden.pro).

For commercial licensing, rights transfer, and custom development inquiries, please contact the author directly:
* **Copyright Holder:** Alexey A. Vyakhirev (Вяхирев Алексей Алексеевич)
* **GitHub:** [avden-ai/AVDEN-Studio](https://github.com)
* **Contact Email:** aav7ivv@gmail.com
