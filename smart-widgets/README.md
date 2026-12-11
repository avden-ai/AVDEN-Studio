# AVDEN-Studio · Smart Widget Prompt Pack & Component Library

This directory contains the ready-to-import Smart Widget library, prompt recipes, and signal mapping documentation for generating **100% compatible, offline-ready custom interactive widgets** for **AVDEN-Studio** (`av-core.js` v3.1.9+ & `panel-editor.js` v4.4.8+) using any modern LLM (Claude, ChatGPT, Gemini, Qwen, DeepSeek).

---

## ⚠️ Best Practice: Always Request File Output (`.json` or `.html`)

> **Important:** Web chat interfaces frequently corrupt long single-line `img[onload="..."]` attributes during Markdown rendering (stripping array brackets `[]`, escaping quotes, or truncating long lines).
>
> **How to prompt the LLM for 100% reliable results:**
> Always end your request with:
> **`"Output the result as a downloadable .json file ready for AVDEN-Studio component library import (av-components-pack.json) or as a raw .html file."`**

---

## 📁 Directory Structure

| File / Folder | Description | How to Use |
| :--- | :--- | :--- |
| **`../AV-SMART-WIDGET.md`** | **Core system prompt & architectural specification** *(in repository root)* | Attach to an LLM along with a widget specification to generate self-contained, offline-ready custom controls. |
| **`av-components-pack.json`** | **Ready-to-import library of 10 core Smart Widgets** | Import directly into AVDEN-Studio via **Panel Editor (`E`) → Library Import** (includes VU Meter, Rotary Dimmer, RGB/CCT Wheel, Sparkline Chart, PTZ Joystick, Speaker Timer, HVAC Thermostat, Blinds, 5-Band EQ, and CO₂ Gauge). |
| **`widget-prompt-recipes.md`** | **10 prompt specifications for the core widget pack** | Copy any recipe alongside the Universal Header to regenerate or customize the core widgets. |
| **`widget-join-map-examples.md`** | **Signal mapping (`D`/`A`/`S`) & `data-*` reference** | Reference guide showing default join names and configurable attributes for standard widgets. |
| **`extra/`** | **Bonus standalone widgets & extended recipes** | Contains `extra-widget-recipes.md` plus standalone `.html` components (`ac-edgewise-voltmeter.html`, `graphic-eq-10band.html`, `level-fader-horizontal.html`, `level-fader-vertical.html`). |

---

## ⚡ Quick Start: Generating Custom Smart Widgets in 15 Seconds

You can generate complex interactive controls without touching build tools or writing boilerplate code:

1. Open your preferred LLM (Claude, ChatGPT, Gemini, etc.) and attach **`AV-SMART-WIDGET.md`** from the repository root.
2. Paste the **Universal Prompt Wrapper** below followed by a short description of the widget you need (or pick one from **`widget-prompt-recipes.md`** / **`extra/extra-widget-recipes.md`**).
3. Download the generated `.json` (or `.html`) file and import it into **AVDEN-Studio** via **Panel Editor (`E`) → Library Import** or **`Code → Insert Component`** (**`⤢ Float`** / **`↳ Inside`**).
4. *(Optional)* Click **`★ To Library`** to save the widget into your reusable local library.
# AVDEN-Studio · Smart Widget Prompt Pack & Component Library

This directory contains the ready-to-import Smart Widget library, prompt recipes, and signal mapping documentation for generating **100% compatible, offline-ready custom interactive widgets** for **AVDEN-Studio** (`av-core.js` v3.1.9+ & `panel-editor.js` v4.4.8+) using any modern LLM (Claude, ChatGPT, Gemini, Qwen, DeepSeek).

---

## ⚠️ Best Practice: Always Request File Output (`.json` or `.html`)

> **Important:** Web chat interfaces frequently corrupt long single-line `img[onload="..."]` attributes during Markdown rendering (stripping array brackets `[]`, escaping quotes, or truncating long lines).
>
> **How to prompt the LLM for 100% reliable results:**
> Always end your request with:
> **`"Output the result as a downloadable .json file ready for AVDEN-Studio component library import (av-components-pack.json) or as a raw .html file."`**

---

## 📁 Directory Structure

| File / Folder | Description | How to Use |
| :--- | :--- | :--- |
| **`../AV-SMART-WIDGET.md`** | **Core system prompt & architectural specification** *(in repository root)* | Attach to an LLM along with a widget specification to generate self-contained, offline-ready custom controls. |
| **`av-components-pack.json`** | **Ready-to-import library of 10 core Smart Widgets** | Import directly into AVDEN-Studio via **Panel Editor (`E`) → Library Import** (includes VU Meter, Rotary Dimmer, RGB/CCT Wheel, Sparkline Chart, PTZ Joystick, Speaker Timer, HVAC Thermostat, Blinds, 5-Band EQ, and CO₂ Gauge). |
| **`widget-prompt-recipes.md`** | **10 prompt specifications for the core widget pack** | Copy any recipe alongside the Universal Header to regenerate or customize the core widgets. |
| **`widget-join-map-examples.md`** | **Signal mapping (`D`/`A`/`S`) & `data-*` reference** | Reference guide showing default join names and configurable attributes for standard widgets. |
| **`extra/`** | **Bonus standalone widgets & extended recipes** | Contains `extra-widget-recipes.md` plus standalone `.html` components (`ac-edgewise-voltmeter.html`, `graphic-eq-10band.html`, `level-fader-horizontal.html`, `level-fader-vertical.html`). |

---

## ⚡ Quick Start: Generating Custom Smart Widgets in 15 Seconds

You can generate complex interactive controls without touching build tools or writing boilerplate code:

1. Open your preferred LLM (Claude, ChatGPT, Gemini, etc.) and attach **`AV-SMART-WIDGET.md`** from the repository root.
2. Paste the **Universal Prompt Wrapper** below followed by a short description of the widget you need (or pick one from **`widget-prompt-recipes.md`** / **`extra/extra-widget-recipes.md`**).
3. Download the generated `.json` (or `.html`) file and import it into **AVDEN-Studio** via **Panel Editor (`E`) → Library Import** or **`Code → Insert Component`** (**`⤢ Float`** / **`↳ Inside`**).
4. *(Optional)* Click **`★ To Library`** to save the widget into your reusable local library.
