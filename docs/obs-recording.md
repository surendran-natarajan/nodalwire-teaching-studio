# Recording with OBS Studio

The Studio presents and OBS records. The Studio has no recording
features of its own.

## What the Studio guarantees (checked in tests or on the built app)

| Property | Why it matters for OBS |
| --- | --- |
| The window title is always **"NodalWire Teaching Studio"**, whatever lesson is open | OBS window-capture sources match by title and keep working when you switch lessons |
| The window never resizes itself (it stays at the size you set, 1440×900 at first launch) | The capture source does not jump or rescale |
| The presentation area is always 16:9 (letterboxed, never stretched) | It maps exactly onto a 1920×1080 canvas |
| No system popups or notifications. Errors and help appear inside the window, and only when you ask | Nothing unexpected appears in a take |
| No network access | No update prompts or remote content |
| Drawings and animations use the presentation's own coordinates | They stay aligned at any capture size |

## Recommended setup

**Option A: fullscreen + display capture (simplest, pixel-exact)**
1. In the Studio press **F**. The presentation fills the screen, and the
   sidebar and control bar are hidden.
2. In OBS add **Display Capture** for that screen.
3. OBS → Settings → Video: **Base and Output resolution 1920×1080**.
   On a screen that isn't 16:9, OBS shows the Studio's letterbox bars;
   crop them with the source's **Edit Transform** if you prefer.

**Option B: window capture (keep working in other windows)**
1. In OBS add **macOS Screen Capture → Window** and choose "NodalWire
   Teaching Studio".
2. Hide the sidebar (**S**). To record only the slide, add a crop filter
   that removes the control bar at the bottom. The control bar is hidden
   anyway in fullscreen.
3. Size the window so the slide is large. The slide stays 16:9 inside it.

## During a take

| Action | Key |
| --- | --- |
| Next / previous step | → / ← (or click the slide) |
| Next / previous topic | ↓ / ↑ |
| Replay a step's animation or video | R |
| Pause or resume a video | Space |
| Draw / stop drawing / clear | I / Esc / C |
| Show the topic list | S (in fullscreen it opens as an overlay and closes after you pick a topic) |

**Tips**
- Open the lesson **before** you start recording. Recording then starts on
  a clean slide.
- Animations play when you advance one step. To show one again, press
  **R** rather than going back and forth.
- Video clips are muted by default, so your microphone is the only voice
  in the recording.
- The NodalWire logo is small and dimmed in the bottom-right corner of
  the slide. Its size and opacity are set in `src/config/branding.ts`.
- Hide the mouse pointer in OBS (source properties → uncheck "Show
  cursor") unless you are pointing at things.

## Before your first real recording

Do one 30-second test take and check:

- [ ] The text is sharp at 1920×1080, and diagram labels are readable.
- [ ] An animation step (for example Packet Forwarding → → →) looks smooth.
- [ ] A drawing made with `I` stays on the diagram in the recording.
- [ ] If the lesson has video: it plays, and its sound is as intended.
- [ ] The theme (dark or light, **T**) suits your recording.
