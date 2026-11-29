# Items needing review

Questions and uncertainties found while writing
[project-case-study.md](project-case-study.md),
[public-project-overview.md](public-project-overview.md) and
[project-summary.txt](project-summary.txt). The public overview contains no
review notes; everything that needs a decision is listed here.

## Contribution

1. **Your role beyond ownership.** The repository shows that you authored
   every commit and that each was co-authored by Claude. It does not show
   who wrote the specification, the phase plan, the package format or the
   design decisions, or how much of the code you reviewed or changed by
   hand. Both documents currently say only that you own the project and
   developed it with an AI coding assistant. If you defined the product,
   wrote the specification or reviewed every change, say so and the
   documents can be made more specific.
2. **"Built by" in the summary.** [project-summary.txt](project-summary.txt)
   says "Built by Surendran Natarajan with AI-assisted development". Check
   that this wording matches how you want the AI's part described.

## Use and adoption

3. **Has the app been used for real recordings?** No published videos,
   lessons beyond the sample, or other users are recorded. The documents
   therefore describe intended benefits only. If you have recorded or
   published lessons with it, that would be a verifiable result worth
   adding, with a link if public.
4. **Distribution.** The documents state that the app is not formally
   released and is ad-hoc signed. Confirm this is still true.

## Disclosure

5. **Security design in the public overview.** It describes the package
   safety checks at a high level (unsafe paths, disguised file types,
   oversized archives, SVG cleaning) without implementation details.
   Confirm you are comfortable sharing that level.
6. **Product and brand names.** The public overview names "NodalWire
   Teaching Studio" and NodalWire. Confirm the product name is meant to be
   public.

## Next steps

7. **Future plans.** The repository defines no work after Phase 5, so the
   documents say no further phases are defined. Add any plans you want to
   share (for example signing, Windows or Intel support, more content
   types).

## Screenshots

The repository contains no screenshots, so none are used. Recommended
captures, using the sample lesson and the dark theme:

1. The welcome screen with the recent lessons list.
2. A *Packet Forwarding* step mid-animation, with the topic sidebar shown.
3. Fullscreen with a freehand annotation over a diagram.
4. The error panel after opening an invalid package (use a deliberately
   broken test package, not a real lesson).

Before using any of them publicly, check that file paths, user names and
recent-file names visible on screen are acceptable.

## Other observations

8. **Stale architecture notes.** [architecture.md](architecture.md) still
   says "No custom Rust commands yet" in its overview diagram and lists
   Phase 3 and 4 work as planned. The case study relies on the code and
   the current decisions instead. It was not changed, because it is outside
   the scope of this documentation task.

## Resolved

- **Purpose:** the app is built for NodalWire Academy. The documents now
  say so.
- **Website:** the public overview will not be used on a website. It is
  kept as a standalone overview that can be shared.
- **License:** a proprietary, all-rights-reserved notice was added
  (`LICENSE`), naming Surendran Natarajan as the copyright holder. Change
  the holder if the rights belong to a NodalWire company instead.
- **Repository details:** the GitHub description and topics were added,
  and the repository was renamed to `nodalwire-teaching-studio`.
