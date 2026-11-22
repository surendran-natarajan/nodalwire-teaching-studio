import { useState } from "react";
import type { BrandingConfig } from "../config/branding.ts";
import type { Theme } from "../config/theme.ts";

interface BrandingProps {
  readonly config: BrandingConfig;
  readonly theme: Theme;
}

/** Small, static brand mark pinned to the bottom-right of the stage. */
export function Branding({ config, theme }: BrandingProps) {
  // Track the failed source, so switching theme retries with the other file.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = config.logos?.[theme] ?? null;
  const style = {
    right: config.marginPx,
    bottom: config.marginPx,
    height: config.heightPx,
    opacity: config.opacity,
  };
  if (src && src !== failedSrc) {
    return (
      <img
        className="branding branding-logo"
        src={src}
        alt="NodalWire Academy"
        style={style}
        draggable={false}
        onError={() => setFailedSrc(src)}
        data-testid="branding-logo"
      />
    );
  }
  return (
    <div
      className="branding branding-placeholder"
      style={{ ...style, height: 36, fontSize: 18 }}
      aria-label="Branding placeholder"
      data-testid="branding-placeholder"
    >
      {config.placeholderText}
    </div>
  );
}
