# NodalWire Lesson Package Specification — v1.0

> **Status:** implemented and enforced by Teaching Studio 0.3 and by
> `nwlesson validate`. New fields may be added in later versions, but
> existing fields will not change meaning.

## 1. Package file

A lesson is distributed as **one file** with the extension `.nwlesson`. The
file is a standard ZIP archive:

```text
packet-travel.nwlesson
├── lesson.json      required: the manifest (§4)
├── scenes/          SVG diagrams          (.svg)
├── images/          pictures              (.png .jpg .jpeg)
├── videos/          video clips           (.mp4)
└── assets/          other allowed files   (any allowed type)
```

- Only `lesson.json` may be at the top level. Everything else must be inside
  one of the four folders. Sub-folders are allowed (see §3 for the depth
  limit).
- Assets are referenced by their path inside the package, for example
  `scenes/network.svg`.
- Build packages with `nwlesson pack` (§7) rather than zipping by hand. The
  tool checks everything below and leaves out files that do not belong.

## 2. Allowed files

| Extension | Type | Content check |
| --- | --- | --- |
| `.svg` | image/svg+xml | text that starts with `<` |
| `.png` | image/png | PNG signature |
| `.jpg`, `.jpeg` | image/jpeg | JPEG signature |
| `.mp4` | video/mp4 | `ftyp` box |
| `lesson.json` | manifest | valid JSON and a valid manifest (§4) |

The content check confirms that a file really is the type its name says. A
web page renamed to `.png` is rejected. Any other file type, including
`.html`, `.js`, `.md` and other `.json` files, is rejected.

macOS metadata (`__MACOSX/`, `.DS_Store`) is ignored. It is neither
rejected nor extracted.

## 3. Safety rules

The Studio checks every package **before** extracting anything. If any rule
is broken, the whole package is refused, and the presenter sees the list of
problems. The lesson that is already open stays open.

**Paths**
- Paths are relative and use `/`. Absolute paths, `..`, `.`, empty segments
  and backslashes are rejected.
- Each name must start with a letter or digit, and may contain only
  `A–Z a–z 0–9 . _ -`. Spaces, accents and hidden files (starting with `.`)
  are not allowed.
- At most 200 characters and 6 levels (for example `assets/a/b/c/d/x.svg`).
- No two entries may differ only in letter case.

**Archive**
- Only stored or deflate compression. Encrypted entries and symbolic links
  are rejected.
- **ZIP-bomb protection:** an entry of 1 MiB or more may not compress better
  than 100:1. Sizes are enforced on the actual decompressed bytes, not only
  on what the archive headers claim.

**Limits** (single source: [`spec/package-rules.json`](../spec/package-rules.json))

| Limit | Value |
| --- | --- |
| Package file | 1 GiB |
| Total uncompressed | 2 GiB |
| One file | 1 GiB |
| `lesson.json` | 1 MiB |
| Entries | 2 000 |

**Never executed.** Lessons cannot contain scripts or HTML. Lesson text is
always shown as plain text. SVG scenes are sanitised before display (§5).
Package files are served to the presentation only through the Studio's
`nwlesson://` protocol, which can return nothing but files of the
validated package.

**Checked when a lesson opens** (and by `nwlesson validate`): every `src`
refers to a file in the package of the right kind, every scene element id
a step refers to exists in its SVG, and every SVG passes the scene rules.

## 4. Manifest (`lesson.json`)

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
          "blocks": [ /* content blocks, see §5 */ ]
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
- Unknown keys are ignored and dropped.
- **Each step is self-contained.** A step lists everything that is visible
  while it is active. A step can be reached directly (going back, or jumping
  to a topic), so it must never rely on an earlier step.

Manifest limits: 200 topics, 200 steps per topic, 50 blocks per step, 50
items per list, 2000 characters per text field. All problems are reported
at once.

## 5. Steps and content blocks

A step has `id`, `title`, `blocks` and an optional `layout`:

| `layout` | Effect |
| --- | --- |
| `"stack"` (default) | Blocks top to bottom. A visual block fills the remaining space. |
| `"split"` | Text blocks in a left column (about a third of the width), the visual block on the right. |

A step may contain **at most one visual block** (`scene`, `image` or
`video`) and any number of text blocks.

### Text blocks

| `type` | Fields | Meaning |
| --- | --- | --- |
| `heading` | `text` | Large title |
| `paragraph` | `text` | Body text |
| `bullets` | `items: string[]`, optional `emphasis: number[]` | List. When `emphasis` is set, the listed items (0-based indices) are highlighted and the other items are dimmed. |

All text is shown literally. HTML or markup is **never** interpreted.

### `image`

```json
{ "type": "image", "src": "images/topology.png", "alt": "Lab topology", "fit": "contain" }
```

`src` must be a `.png`, `.jpg` or `.jpeg` file in `images/`. `fit` is
`"contain"` (default, shows the whole image) or `"cover"` (fills the area).

### `video`

```json
{ "type": "video", "src": "videos/splice.mp4", "autoplay": true, "muted": true, "loop": false, "start": 3, "end": 18 }
```

| Field | Default | Meaning |
| --- | --- | --- |
| `autoplay` | `true` | Start playing when the step is shown. |
| `muted` | `true` | Clip audio is off, so it never competes with your narration. |
| `loop` | `false` | Return to `start` at the end (or at `end`). |
| `start` / `end` | `0` / end of clip | Seconds. Playback **always restarts at `start`** when the step is shown. |

The Studio shows no video toolbar. The presenter clicks the video or
presses **Space** to pause or resume, and presses **R** to restart.
macOS only lets video start in response to a user action. Reaching the
step with a key or a click counts as one. If a lesson opens directly on a
video step, a small ▶ button appears until playback starts. Use H.264 MP4
files.

### `scene`: SVG diagrams with step-based animation

```json
{
  "type": "scene",
  "src": "scenes/network.svg",
  "hide": ["route-table"],
  "highlight": ["router-1"],
  "transform": { "packet": { "x": 670, "y": -120, "scale": 1, "rotate": 0, "opacity": 1 } },
  "motion": [{ "target": "packet", "via": [[340, 0]], "duration": 1600 }],
  "duration": 600
}
```

A scene block describes the **complete state** of the diagram in this step,
by SVG element `id`:

| Field | Meaning |
| --- | --- |
| `hide` | Elements that are hidden in this step. Every other element is visible. |
| `highlight` | Elements that glow in the theme's accent colour. |
| `transform` | Per element: `x`, `y` (offset from where the SVG draws it, in SVG units), `scale`, `rotate` (degrees), `opacity` (0–1). Omitted values are the defaults (0, 0, 1, 0, as drawn). |
| `motion` | When advancing into this step, move `target` through the `via` waypoints on its way to its position in this step, at constant speed. `duration` defaults to twice the block duration. |
| `duration` | Transition time in milliseconds (default 600). |

**How animation works (deterministic):**
- When the presenter **advances by one step** (→ or click) and both steps
  use the same SVG file, every element that changed animates from the
  previous step's state to this one. That covers fading in and out,
  moving, scaling, rotating, and motion along waypoints.
  Highlighting changes instantly.
- Every other way of arriving (←, ↑/↓, the sidebar, opening the lesson)
  **snaps** directly to the step's state.
- Moving on while an animation runs cancels it, and the next step's exact
  state is shown.
- **R** replays the step's animation.

**Rules for scene SVG files:**
- The root `<svg>` needs a `viewBox`. The diagram scales to fit the
  available area.
- Give every element you want to control a unique `id` (letters, digits,
  `_ . -`). Ids starting with `nw-` are reserved. Every id used in
  `lesson.json` must exist in the SVG; this is checked.
- Groups (`<g id="…">`) are the best targets. Hiding or highlighting a
  group affects everything inside it.
- `scale` and `rotate` work around the centre of the element's bounding
  box. To rotate around a different point, such as a clock hand around the
  clock's centre, make the element a group whose bounding box is centred on
  that point, for example by adding an invisible
  `<circle … fill="none"/>`.
- An element's own `transform="…"` attribute is kept. The Studio's offsets
  are applied in addition to it.
- **Not allowed:** `<script>`, `<style>`, `<foreignObject>`, `<image>`,
  links, `on…` attributes, external `url(…)`/`href`, and DOCTYPE/ENTITY
  declarations. The Studio removes anything that is not a plain drawing
  element, and `nwlesson validate` reports these up front.

**Theme-aware colours.** Use the Studio's classes instead of fixed colours,
so the same scene looks right in the dark and light themes:

| Class | Use |
| --- | --- |
| `nw-device` | Device body (surface fill, outline) |
| `nw-router` | Router body (surface fill, accent outline) |
| `nw-router-arrows`, `nw-accent-stroke` | Accent lines |
| `nw-link` | Links and connectors |
| `nw-callout` | Callout boxes |
| `nw-accent` | Accent fill (for example a packet) |
| `nw-on-accent` | Text on an accent fill |
| `nw-label`, `nw-muted-text` | Text (40 px); add `nw-small` for 30 px, `nw-mono` for monospace |
| `nw-expected` | Dashed reference lines |
| `nw-clock-hand` | Thick accent stroke |
| `nw-c1` … `nw-c4` | Four categorical fills |

`currentColor` is the theme's text colour. Fixed colours are allowed, but
they won't adapt to the theme.

## 6. Tooling

`nwlesson` (in this repository: `tools/nwlesson.ts`) uses the same validator
and the same rules file as the Studio.

```sh
nwlesson init <folder> [--id <id>] [--title <title>]  # new lesson folder
nwlesson validate <folder>                            # check, exit 1 on errors
nwlesson pack <folder> [--out <file>.nwlesson]        # validate, then package
```

`pack` is deterministic: packing the same folder twice gives an identical
file. Files at the top of the lesson folder other than `lesson.json` and the
four asset folders (for example `notes.md` or `README.md`) are reported and
left out.

See [authoring-lessons.md](authoring-lessons.md) for the recommended
workflow.
