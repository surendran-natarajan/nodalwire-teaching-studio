# Authoring lessons

Lessons are content and the Studio is the player. Keep them in a
**separate folder or git repository**, not inside this app repository.

## 1. One-time setup

Make the `nwlesson` command available everywhere (requires Node 22.18 or
later):

```sh
cd /path/to/TeachingStudio
npm install
npm link          # installs the `nwlesson` command
nwlesson --help
```

Without `npm link`, run it as `node /path/to/TeachingStudio/tools/nwlesson.ts …`.

## 2. Lessons repository layout

```text
nodalwire-lessons/
├── AGENTS.md                 ← instructions for Claude Code / Codex (template below)
├── README.md
├── packet-travel/            ← one folder per lesson (editable source)
│   ├── lesson.json           ← required; the only file the Studio reads
│   ├── scenes/ images/ videos/ assets/
│   └── notes.md              ← optional presenter notes; never packaged
└── build/                    ← packaged output (git-ignore it, or commit releases)
    └── packet-travel.nwlesson
```

Starter files are in [`templates/lessons-repo/`](../templates/lessons-repo/).
Copy `AGENTS.md`, `README.md` and `.gitignore` from there into your lessons
repository.

## 3. Workflow

```sh
nwlesson init fibre-basics --title "Fibre Optic Basics"   # new lesson
# …edit fibre-basics/lesson.json (by hand or with a coding agent)…
nwlesson validate fibre-basics                            # check it
nwlesson pack fibre-basics                                # → build/fibre-basics.nwlesson
```

Then open `build/fibre-basics.nwlesson` in the Studio: double-click it in
Finder, drag it onto the window, or use **File → Open Lesson…** (⌘O).

## 4. What is validated, and when

| Check | `nwlesson validate` / `pack` | Studio, when opening |
| --- | --- | --- |
| Manifest structure, ids, block types, limits | ✅ | ✅ (same code) |
| File names, folders, allowed types | ✅ | ✅ (same rules file) |
| File content matches its extension | ✅ | ✅ |
| Archive safety (traversal, ZIP bombs, symlinks…) | n/a (pack produces a safe archive) | ✅ |
| Technical accuracy of the lesson | ❌ | ❌ (this is the author's review) |

If `nwlesson validate` passes, the Studio will open the package.

## 5. Presenter notes

`notes.md` (or any other file at the top of the lesson folder) stays in the
source folder and is never packaged. Use it for the outline, the narration
and the talking points.
