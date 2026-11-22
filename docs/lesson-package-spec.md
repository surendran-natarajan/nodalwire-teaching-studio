# NodalWire Lesson Package Specification — v1.0 (DRAFT)

> **Status: draft.** This document describes the manifest that the app
> validates today (Phase 1). The packaging rules (ZIP archive, assets,
> scenes, media, animations) are planned for Phases 2–3. They will be
> finalised before v1.0 is declared stable.

## 1. Package

A lesson is distributed as a single file with the extension `.nwlesson`. The
file is a ZIP archive (Phase 2) with this structure:

```text
example.nwlesson
├── lesson.json      (required) manifest
├── scenes/          SVG scenes (Phase 3)
├── images/          PNG / JPEG (Phase 3)
├── videos/          MP4 (Phase 3)
└── assets/          other static assets
```

All asset references are relative paths inside the archive.

## 2. Manifest (`lesson.json`) — implemented

```jsonc
{
  "formatVersion": "1.0",            // must be exactly "1.0"
  "id": "packet-travel",             // lowercase a–z, 0–9, "-"; max 100 characters
  "title": "How Data Packets Travel Through a Network",
  "version": "0.1.0",                // lesson content version (author-defined)
  "topics": [
    {
      "id": "network-overview",
      "title": "Network Overview",
      "steps": [
        {
          "id": "intro",
          "title": "What is a network?",   // short label
          "blocks": [ /* content blocks, see §3 */ ]
        }
      ]
    }
  ]
}
```

Rules:

- `topics`, `steps` and `blocks` must be non-empty arrays.
- Topic ids must be unique within the lesson. Step ids must be unique within
  their topic.
- Unknown keys are ignored and dropped. Future fields will be added under
  explicit names.
- **Each step is self-contained.** A step lists everything that is visible
  while it is active. Viewers can reach any step directly (by going back or
  by jumping to a topic), so a step must never rely on an earlier step.

## 3. Content blocks — implemented

| `type` | Fields | Meaning |
| --- | --- | --- |
| `heading` | `text` | Large title |
| `paragraph` | `text` | Body text |
| `bullets` | `items: string[]`, optional `emphasis: number[]` | List. When `emphasis` is set, the listed items (0-based indices) are highlighted and the other items are dimmed. |

All text is shown literally. HTML or markup is **never** interpreted.

## 4. Limits — implemented

| Limit | Value |
| --- | --- |
| Topics per lesson | 200 |
| Steps per topic | 200 |
| Blocks per step | 50 |
| Items per bullets block | 50 |
| Characters per text field | 2000 |
| Id length | 100 |

A manifest that breaks any rule is rejected as a whole. The rejection lists
every issue found.

## 5. Planned (not yet implemented)

- **Phase 2 — archive safety:** a maximum compressed size and a maximum
  uncompressed size; limits on the entry count and the compression ratio
  (protection against ZIP bombs); rejection of absolute paths, `..`
  segments, symlinks and duplicate entries; an allow-list of file
  extensions (`.json`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.mp4`).
- **Phase 3 — scenes and animation:** a `scene` block that references
  `scenes/*.svg`, which is sanitised (no `<script>`, `on*` attributes,
  `<foreignObject>` or external references). Also `image` and `video`
  blocks. A declarative `animations` list per step targeting SVG element
  ids: show/hide, opacity, translate, scale, rotate, highlight. Each
  animation has an explicit start state and end state, following the
  self-contained step rule in §2.
- **Phase 3 — themes:** the Studio has a dark theme and a light theme.
  Scenes will use theme-aware colours (`currentColor`, or classes the
  Studio styles), so one lesson looks right in either theme.
