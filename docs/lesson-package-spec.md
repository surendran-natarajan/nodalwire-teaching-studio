# NodalWire Lesson Package Specification — v1.0

> **Status:** §1–§5 (the package format, its safety rules and the manifest)
> are implemented and enforced. Scenes, media and animations (§6) arrive in
> Phase 3. They will add new block types without changing anything below.
> Until Phase 3 is complete, the specification may still gain fields, but
> fields that exist will not change meaning.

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
always shown as plain text. In Phase 3, SVG files will be sanitised before
display.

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

## 5. Content blocks

| `type` | Fields | Meaning |
| --- | --- | --- |
| `heading` | `text` | Large title |
| `paragraph` | `text` | Body text |
| `bullets` | `items: string[]`, optional `emphasis: number[]` | List. When `emphasis` is set, the listed items (0-based indices) are highlighted and the other items are dimmed. |

All text is shown literally. HTML or markup is **never** interpreted.

## 6. Planned for Phase 3

- A `scene` block that references `scenes/*.svg`. The SVG is sanitised: no
  `<script>`, no `on*` attributes, no `<foreignObject>`, no external
  references.
- `image` and `video` blocks. Assets are served to the presentation only
  through the Studio's `nwlesson://` protocol, and only files listed in the
  validated package can be fetched.
- A declarative `animations` list per step, targeting SVG element ids:
  show/hide, opacity, translate, scale, rotate, highlight. Each animation
  has an explicit start state and end state, following the self-contained
  step rule.
- **Themes:** the Studio has a dark theme and a light theme. Scenes will use
  theme-aware colours (`currentColor`, or classes the Studio styles), so one
  lesson looks right in either theme.
- The validator will check that every referenced asset exists in the
  package.

## 7. Tooling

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
