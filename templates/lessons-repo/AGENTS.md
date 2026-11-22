# AGENTS.md — NodalWire lessons repository

This repository holds lesson **source folders** for NodalWire Teaching
Studio. Each lesson is packaged into a `.nwlesson` file and presented in the
Studio. The Studio is a player: it never runs code from a lesson.

## Specification

Follow the NodalWire Lesson Package Specification v1.0
(`docs/lesson-package-spec.md` in the Teaching Studio repository). In short:

- One folder per lesson: `lesson.json`, plus optional `scenes/`, `images/`,
  `videos/` and `assets/`.
- Allowed asset types: `.svg`, `.png`, `.jpg`, `.jpeg`, `.mp4`. No HTML, no
  JavaScript, no other JSON files inside a lesson folder.
- File names may contain only letters, digits, `.`, `_` and `-`, and must
  not start with `.`. No spaces.
- `lesson.json` has `formatVersion: "1.0"`, `id`, `title`, `version` and
  `topics[] → steps[] → blocks[]`.
- Steps: `{id, title, layout?: "stack"|"split", blocks[]}`, with at most one
  visual block (scene, image or video) per step.
- Text blocks: `heading {text}`, `paragraph {text}`,
  `bullets {items[], emphasis?[]}`.
- Visual blocks: `image {src, alt?, fit?}`,
  `video {src, autoplay?, muted?, loop?, start?, end?}`, and
  `scene {src, hide?[], highlight?[], transform?{id: {x,y,scale,rotate,opacity}}, motion?[{target, via[[x,y]], duration?}], duration?}`.
- Scenes are SVG files with a `viewBox`. Use unique `id`s on `<g>` groups
  you want to control, and the Studio's `nw-…` colour classes instead of
  fixed colours. Never use `<script>`, `<style>`, `<foreignObject>`,
  `<image>`, links, `on…` attributes or external URLs.
- Animation: each scene block states the complete diagram state for its
  step. Advancing one step animates the change, and every other navigation
  snaps to the state. To animate something, change its state between two
  consecutive steps that use the same SVG.
- **Each step is self-contained.** List everything that should be visible in
  that step. A step can be reached directly, so it must never depend on an
  earlier step.
- `notes.md` holds presenter notes. It is never packaged.

## Commands

```sh
nwlesson init <folder> --title "<Title>"
nwlesson validate <folder>    # must pass before you finish a change
nwlesson pack <folder>        # writes build/<id>.nwlesson
```

## Rules for agents

1. Run `nwlesson validate` after every change, and fix every reported error.
2. Keep text concise and suitable for presenting at 1920×1080. Prefer short
   bullets over long paragraphs.
3. Do not invent features the specification does not list. Unknown fields
   are ignored, and unknown block types are rejected.
4. Never put scripts, HTML or links to remote resources in a lesson.
5. Be technically accurate. The tools check structure, not facts. Flag any
   claim you are unsure of in `notes.md`.
