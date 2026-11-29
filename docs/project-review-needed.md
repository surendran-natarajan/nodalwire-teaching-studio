# Items needing review

There are no outstanding questions. The decisions behind
[project-case-study.md](project-case-study.md),
[public-project-overview.md](public-project-overview.md) and
[project-summary.txt](project-summary.txt) are recorded below. The public
overview contains no review notes.

The only open suggestion is optional: screenshots.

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
- **Use:** confirmed that the app has been used to create academic videos
  for NodalWire Academy. The case study, public overview and summary now
  say so.
- **Public disclosure:** confirmed that the product name, NodalWire, its
  use and the high-level security design may be shared publicly.
- **Architecture notes:** `architecture.md` was brought up to date with
  the implementation (overview diagram, Rust commands, accepted block
  types, completed phases).
- **Role:** confirmed. Surendran defined the product, wrote the
  specification and the phase plan, and reviewed and tested the work; the
  code was implemented with AI-assisted development (Claude Code).
- **Summary wording:** "Designed and directed by Surendran Natarajan;
  implemented with AI-assisted development (Claude Code)."
- **Evidence of use:** the documents state the use only, without a count
  or a link.
- **Distribution:** versions 0.5.0 and 0.5.1 are tagged in git. No GitHub
  release has been published, and the build is ad-hoc signed (no signing
  identity in the build configuration).
- **Next steps:** more platforms (Intel Macs and Windows) and more
  NodalWire Academy lessons. Neither has been started.
