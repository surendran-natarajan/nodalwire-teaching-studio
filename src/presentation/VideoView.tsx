import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { VideoBlock } from "../lesson/types.ts";

interface VideoViewProps {
  readonly block: VideoBlock;
  readonly url: string;
  /** Changes when the presenter replays the step: restart from `start`. */
  readonly replayNonce: number;
  /** Changes when the presenter presses Space: toggle play/pause. */
  readonly toggleNonce: number;
}

/**
 * Lesson-defined video playback with no visible toolbar. Each time the step
 * is shown (StepView remounts this per step) or replayed, playback restarts
 * at `start`; `autoplay` (default on) decides whether it plays immediately.
 * Clicking the video or pressing Space toggles play/pause.
 *
 * The macOS webview only lets media play in response to a user action.
 * Navigating with a key or click is one, so playback is started in a layout
 * effect (synchronously with that action). If the system still refuses —
 * e.g. a lesson opened straight onto a video step — a small play button is
 * shown until playback starts.
 */
export function VideoView({ block, url, replayNonce, toggleNonce }: VideoViewProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  const start = block.start ?? 0;

  const play = (video: HTMLVideoElement) => {
    const result = video.play();
    result?.catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "NotAllowedError") setBlocked(true);
    });
  };

  useLayoutEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.currentTime = start;
    if (block.autoplay ?? true) play(video);
    else video.pause?.();
    return () => video.pause?.();
  }, [block, start, replayNonce]);

  const firstToggle = useRef(toggleNonce);
  useLayoutEffect(() => {
    const video = ref.current;
    if (!video || toggleNonce === firstToggle.current) return;
    if (video.paused) play(video);
    else video.pause();
  }, [toggleNonce]);

  // Keep the attribute in sync too (React only sets the muted property).
  useEffect(() => {
    ref.current?.toggleAttribute("muted", block.muted ?? true);
  }, [block.muted]);

  const onTimeUpdate = () => {
    const video = ref.current;
    if (!video || block.end === undefined || video.currentTime < block.end) return;
    if (block.loop) {
      video.currentTime = start;
      play(video);
    } else {
      video.pause();
    }
  };

  const onEnded = () => {
    const video = ref.current;
    if (video && block.loop) {
      video.currentTime = start;
      play(video);
    }
  };

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) play(video);
    else video.pause();
  };

  return (
    <div className="video-frame">
      <video
        ref={ref}
        className="block-video"
        src={url}
        muted={block.muted ?? true}
        playsInline
        preload="auto"
        onTimeUpdate={onTimeUpdate}
        onEnded={onEnded}
        onPlay={() => setBlocked(false)}
        onClick={toggle}
        data-testid="video"
      />
      {blocked && (
        <button type="button" className="video-play" onClick={toggle} aria-label="Play video" data-testid="video-play">
          ▶
        </button>
      )}
    </div>
  );
}
