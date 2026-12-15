# Country Estate & Yard — Interactive 3-Layer Floorplan Widget for AVDEN-Studio

Following the discussion on **multi-floor switching**, **touchscreen Pan & Pinch-Zoom without accidental triggers**, and **placing multiple controls inside zones**, we expanded our **Interactive Floorplan Widget** for **AVDEN-Studio** into a complete **3-Layer Country Estate & Yard** template (`1st Floor`, `2nd Floor`, and `Yard`) designed for `1280×720` touchscreens and direct Node-RED WebSocket integration.

---

## Why This Template Works as a Self-Contained Floorplan Engine

The ready-to-use `estate-floorplan-en` widget is essentially a **self-contained mini-engine for architectural floorplans**. In **90% of real-world projects**, you won't need an AI or a prompt at all—everything can be customized visually right inside **Panel Editor**:

* **Unlimited Floors & Zones:** Add extra floors or outdoor zones simply by duplicating three HTML blocks (`button[data-fp-floor-btn]`, `g[data-fp-svg-layer]`, and `div[data-fp-layer]`) without touching a single line of JavaScript.
* **Custom Floorplan Graphics:** Paste any vector export from **Figma**, **Inkscape**, or **Sweet Home 3D** inside `<g data-fp-svg-layer>`, or drop in a standard `<img>` blueprint.
* **Unlimited Buttons, Sensors & Nested Sub-Widgets:** Every element placed on top of the floorplan is a native HTML element. Inside Panel Editor, you can duplicate controls with `Ctrl+D`, drag and resize them with your mouse, customize colors/sizes, and bind them to new joins in a couple of clicks.

### When Should You Use the `AV-FLOORPLAN-WIDGET.md` Prompt?
The included system prompt (`AV-FLOORPLAN-WIDGET.md`) serves as a **fast-start accelerator** for cases where you already have a large list of rooms and I/O signals (for example, from a project spreadsheet or Node-RED flow) and don't want to manually place and rename 40 buttons. Paste the prompt into your preferred AI to generate a custom starting layout with pre-wired joins and room outlines in seconds, then fine-tune the positioning visually with your mouse in Panel Editor.

Together, this gives you a complete workflow:
1. **Ready-to-Use Template (`estate-floorplan-en.json`)** + **Manual Customization Guide (`CUSTOMIZATION_GUIDE.md`)** for most projects.
2. **System Prompt (`AV-FLOORPLAN-WIDGET.md`)** for generating complex multi-room floorplans from scratch.

---

## Key Features & Architecture

* **3-Layer Multi-Zone Architecture (`1st Floor` / `2nd Floor` / `Yard`):** Switch seamlessly between indoor rooms (Living Room, Kitchen, Boiler Room, Master Bedroom, Kids Room, Bathroom) and outdoor property zones (Facade Lighting, Pool & Heater, Driveway Gate, Garden Sprinklers) with a live active-device counter per layer.
* **Two-Layer Hybrid Design (Zero Manual Coordinate Math):** Your architectural SVG floorplan (or raster image) sits on a scalable background layer (`728×440`), while native HTML buttons, status LEDs, climate readouts, and even nested rotary dimmers sit on an overlay layer that pans and zooms in sync.
* **Touch-Safe Pan, Pinch-Zoom & Nested Control Protection:** Single-finger drag pans the map only when touching empty floor or yard space—tapping buttons, triggering momentary gate pulses, or rotating nested dimmer rings never drags the map. Two-finger pinch-zoom and HUD buttons (`+`, `−`, `⟲`) scale smoothly from `0.85×` to `2.5×`.
* **Instant Clipboard & Library Import:** Uses the self-initializing `img[onload]` pattern so the widget initializes immediately upon import or paste without requiring a browser reload.
* **Direct Node-RED WebSocket Integration:** Uses lightweight JSON payloads with standard `websocket in/out` nodes—no Vue/React build step required:
  * Digital control (`TX`/`RX`): `{"type":"digital","join":"user.est.f1.living.light","value":1}`
  * Telemetry string (`RX`): `{"type":"string","join":"user.est.yard.pool.temp","value":"Water +28.0°C · Heating"}`

---

## Included Files

* `estate-floorplan-en.json` — Ready-to-import component package for **AVDEN-Studio** (`Component Library → Import`).
* `CUSTOMIZATION_GUIDE.md` — Step-by-step guide on swapping floorplan SVGs/images, adding floors, choosing screen resolutions, and nesting sub-widgets.
* `AV-FLOORPLAN-WIDGET.md` — System prompt for generating custom multi-floor widgets from a room/signal list.
