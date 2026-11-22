# Building and installing on macOS

## Prerequisites (once)

| Tool | Check | Install |
| --- | --- | --- |
| Xcode Command Line Tools | `xcode-select -p` | `xcode-select --install` |
| Node.js 22.18 or later | `node -v` | `brew install node` |
| Rust (stable) | `cargo --version` | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |

Make sure `~/.cargo/bin` is on your PATH. For example, add
`export PATH="$HOME/.cargo/bin:$PATH"` to `~/.zshrc`.

## Build

```sh
cd /path/to/TeachingStudio
npm install                 # first time, and after dependencies change
npm test                    # optional: web and Rust tests
CI=true npm run tauri:build
```

`CI=true` makes the disk-image builder skip scripting Finder to arrange
the DMG window. Without it, macOS asks to let the terminal control
Finder.

Output (version from `package.json`, currently 0.5.1):

| File | Size | Use |
| --- | --- | --- |
| `src-tauri/target/release/bundle/macos/NodalWire Teaching Studio.app` | ≈ 3.7 MB | Run directly or copy to Applications |
| `src-tauri/target/release/bundle/dmg/NodalWire Teaching Studio_0.5.1_aarch64.dmg` | ≈ 2.1 MB | Distributable disk image |

To build only the `.app` (faster): `npx tauri build --bundles app`.

## Install or update

**From the DMG:** open it and drag the app onto **Applications**.

**From the build folder:**

```sh
rm -rf "/Applications/NodalWire Teaching Studio.app"
cp -R "src-tauri/target/release/bundle/macos/NodalWire Teaching Studio.app" /Applications/
```

Quit the app before replacing it. Settings (theme, recent lessons) are kept,
because they live in `~/Library/Application Support/academy.nodalwire.teachingstudio/`.
Lessons extracted while presenting go to
`~/Library/Caches/academy.nodalwire.teachingstudio/` and are removed
automatically.

## Signing and other Macs

Builds are **ad-hoc signed** (no Apple Developer ID).

- **On the Mac that built the app:** it opens normally.
- **On another Mac:** the first time, right-click the app and choose **Open**,
  then **Open** again (Gatekeeper).

To distribute without that warning, sign and notarise with an Apple
Developer ID. Set these environment variables before
`npm run tauri:build`:

```sh
export APPLE_SIGNING_IDENTITY="Developer ID Application: <Name> (<TEAMID>)"
export APPLE_ID="<apple id>" APPLE_PASSWORD="<app-specific password>" APPLE_TEAM_ID="<TEAMID>"
```

Tauri then signs and notarises the app during the build.

## Intel Macs

The default build targets the CPU of the Mac that builds it (Apple Silicon:
`aarch64`). For a universal app that also runs on Intel Macs:

```sh
rustup target add x86_64-apple-darwin
CI=true npx tauri build --target universal-apple-darwin
```

The universal build has not been tested yet.

## Development mode

```sh
npm run tauri:dev           # app with live reload of the UI (uses port 1420)
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `cargo: command not found` | Add `~/.cargo/bin` to PATH (see Prerequisites). |
| Port 1420 already in use | Another `tauri:dev` is running. Stop it first. |
| Double-clicking a `.nwlesson` opens an old copy | Open the `/Applications` copy once; macOS then uses it. |
| A video stays black | Launch from a terminal with `NWLESSON_DEBUG_ASSETS=1` (see README) and check the requests. Use H.264 MP4. |
