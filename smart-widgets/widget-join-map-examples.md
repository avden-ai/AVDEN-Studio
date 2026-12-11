# Widget Join Map Examples

This document provides examples of signal mappings (Join Maps) and configurable `data-*` attributes for standard UI widgets.

---

## 1. Analog VU Meter · dB

### Join Map

| **Type** | **Default Join Name** | **Purpose** |
|---|---|---|
| **A** (`data-join-analog`) | `audio.vu.1` | Input analog signal level (0–100). A value of `82` corresponds to `0 dB` (the start of the red zone). |

---

## 2. Rotary Dimmer · 270°

### Join Map

| **Type** | **Default Join Name** | **Purpose** |
|---|---|---|
| **A** (`data-join-analog`) | `light.zone1.level` | Lighting brightness level (0–100%). Sent when rotating the ring and updated via controller feedback. |
| **D** (`data-join-digital`) | `light.zone1.power` | Central zone power on/off button (works with `data-latch` and `data-local`). |
| **D** (`data-join-digital`) | `light.zone1.off` | Pulse trigger for the `0%` ("Off") scene. |
| **D** (`data-join-digital`) | `light.zone1.half` | Pulse trigger for the `50%` scene. |
| **D** (`data-join-digital`) | `light.zone1.full` | Pulse trigger for the `100%` scene. |

### Configurable `data-*` Attributes (in Panel Editor)
* **`data-step`** *(default: `1`)* — Angle discretization step during rotation (e.g., set to `5` to change brightness in 5% increments).

---

## 3. RGB / CCT Color Wheel

### Join Map

| **Type** | **Default Join Name** | **Purpose** |
|---|---|---|
| **S** (`data-join-string`) | `light.rgb1.hex` | HEX code of the selected color (e.g., `#FF4D00`). Transmitted when touching the color wheel and received via RX from the controller. |
| **A** (`data-join-analog`) | `light.rgb1.cct` | White light color temperature (0–100%, corresponding to the `2700K–6500K` range). |
| **D** (`data-join-digital`) | `light.rgb1.mode.rgb` | Pulse trigger to switch the zone to RGB mode. |
| **D** (`data-join-digital`) | `light.rgb1.mode.cct` | Pulse trigger to switch the zone to white light (CCT) mode. |
| **D** (`data-join-digital`) | `light.rgb1.p1` … `p5` | Pulse triggers for the 5 quick color presets at the bottom. |

### Configurable `data-*` Attributes (in Panel Editor)
* **`data-cct-min`** *(default: `2700`)* — Minimum warm white color temperature in Kelvin.
* **`data-cct-max`** *(default: `6500`)* — Maximum cool white color temperature in Kelvin.

---

## 4. 10-Band Graphic EQ

### Join Map

| **Type** | **Default Join Name** | **Purpose** |
|---|---|---|
| **A** (`data-join-analog`) | `eq.band.31` … `eq.band.16k` *(10 bands)* | Band gain in dB (`−12` to `+12`, step `0.5`). TX on drag/keyboard input; RX updates slider position. |
| **D** (`data-join-digital`) | `eq.bypass` | Bypass state (`1` = EQ bypassed, curve dims). TX latch, RX feedback. |
| **D** (`data-join-digital`) | `eq.reset` | Pulse trigger to reset all bands to `0 dB`. TX on click; receiving RX `1` also triggers a reset. |

### Configurable `data-*` Attributes (Root)

| **Attribute** | **Default** | **Effect** |
|---|---|---|
| `data-min` / `data-max` | `-12` / `12` | Sets the dB range; updates the scale, ARIA attributes, and `RANGE` footer. |
| `data-step` | `0.5` | Snapping step for drag and keyboard adjustments. |
| `data-send-rate` | `40` | TX throttling interval during drag in ms (the final value is always sent on `pointerup`). |
| `data-join-analog` *(per-band)* | `eq.band.*` | Enables remapping upon duplication so cloned widgets operate independently. |

### Controls & Styling
* **Controls:** Drag along a column (mouse/touch/pen), double-click to reset a band to `0 dB`, or use the keyboard (`↑` `↓` `←` `→` / `PageUp` · `PageDown` / `Home` · `End` / `0`).
* **Theming:** Inherits CSS variables from the host (`--bg0…` / `--c-*`). If absent, the widget operates autonomously with built-in dark and light palettes.

---

> **Note:** You can view the Join Map for other widgets directly in the **AVDEN-Studio Panel Editor** by clicking on the corresponding widget element.
