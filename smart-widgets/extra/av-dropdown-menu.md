# Dropdown Selector Widget (`av-dropdown-menu`)

A self-contained, touch-safe dropdown menu widget for **AVDEN-Studio** (`AV-CORE v3.2.0+` & `Panel Editor v4.4.8+`) backed by the native multi-list engine (`Panel.list(join)`).

## Key Features
* **Auto-Direction Opening:** Automatically measures available stage space and opens upward (`is-up`) when placed near the bottom edge of a `1280×720` screen.
* **Touch-Safe Scrolling:** Differentiates between vertical swipe scrolling and item tap selection (`< 6px` movement threshold).
* **Multi-Instance Isolation:** Automatically resolves unique list channels (`sources.menu`, `sources.menu_2`, `sources.menu_3`, …) when inserted multiple times from the component library or duplicated with `Ctrl+D`.
* **Bidirectional Sync:** Emits a `Digital` pulse when a user selects an option and updates dynamically from controller `Smart` commands.

---

## Join Map & Configurable `data-*` Attributes

| Type | Join / Attribute | Default | Purpose |
| :--- | :--- | :--- | :--- |
| **M** (Smart) | `data-menu-list` | `sources.menu` | List channel ID (`sources.menu`, `sources.menu_2`, …). Editable in Panel Editor’s *Other data-attributes*. |
| **M** (Smart) | `<list>.selected` | `sources.menu.selected` | Highlight an active item and update the closed button label from the controller. |
| **D** (Digital) | `item.join` | `<list>.<id>` | Pulse (`1 → 0`) emitted to the controller when the user taps that menu option. |
| **S** (String) | `data-join-string` | *(optional)* | Optional string join to override the closed trigger button text from the controller. |
| **Attr** | `data-max-height` | `360` | Maximum dropdown height in pixels before vertical scrollbar appears. |
| **Attr** | `data-placeholder` | `Выберите источник...` | Default button label when no item is selected. |
| **Attr** | `data-list-seed` | `[...]` | Initial JSON array of items loaded on startup if the list is empty. |

---

## Browser Console & JavaScript API (`Panel.list`)

Use the built-in `Panel.list('<list-name>')` API to inspect or modify any dropdown instance at runtime:

```javascript
// 1. Check all active list channels on the current screen
Panel.lists(); // -> ['sources.menu', 'sources.menu_2']

// 2. Replace all items in the first dropdown
Panel.list('sources.menu').set([
  { id: 'pc',     name: 'Room PC',       desc: 'Windows 11 · 4K', join: 'src.pc' },
  { id: 'hdmi1',  name: 'Lectern HDMI',  desc: 'Table input',     join: 'src.hdmi1' },
  { id: 'airplay',name: 'Wireless Cast', desc: 'AirPlay / Miracast', join: 'src.wifi' }
]);

// 3. Add a single item (or update an existing item with the same id)
Panel.list('sources.menu').add({
  id: 'cam1',
  name: 'PTZ Camera 1',
  desc: 'Front wide shot',
  join: 'src.cam1'
});

// 4. Remove an item by its id
Panel.list('sources.menu').remove('hdmi1');

// 5. Programmatically select an active item (updates button label & highlight)
Panel.list('sources.menu').select('pc');

// 6. Clear all items
Panel.list('sources.menu').clear();
```

---

## Node-RED / WebSocket JSON Protocol

Send standard `smart` JSON payloads from a **Node-RED** `websocket out` node (note the `user.` prefix used by `av-core.js` WebSocket transport):

### Replace Entire List (`set`)
```json
{
  "type": "smart",
  "join": "user.sources.menu",
  "value": {
    "action": "set",
    "items": [
      { "id": "hdmi1", "name": "HDMI 1 · Laptop", "join": "src.hdmi1" },
      { "id": "hdmi2", "name": "HDMI 2 · Codec",  "join": "src.hdmi2" },
      { "id": "appletv", "name": "Apple TV 4K",   "join": "src.appletv" }
    ]
  }
}
```

### Add One or Multiple Items (`add`)
```json
{
  "type": "smart",
  "join": "user.sources.menu",
  "value": {
    "action": "add",
    "item": {
      "id": "doccam",
      "name": "Document Camera",
      "desc": "USB / HDMI 3",
      "join": "src.doccam"
    }
  }
}
```

### Remove Item (`remove`)
```json
{
  "type": "smart",
  "join": "user.sources.menu",
  "value": {
    "action": "remove",
    "id": "hdmi2"
  }
}
```

### Set Active Selection from Controller (`<list>.selected`)
```json
{
  "type": "smart",
  "join": "user.sources.menu.selected",
  "value": "hdmi1"
}
```

### Receiving User Selection in Node-RED (`websocket in`)
When a user taps an option on the touch panel, AV-CORE emits a standard digital pulse on that item's `join`:
```json
{ "type": "digital", "join": "user.src.hdmi1", "value": 1 }
```
