import type { Theme } from "./theme.ts";

/**
 * Branding configuration.
 *
 * Both logo files are derived from the official logo
 * (assets/fulllogo_transparent_nobuffer.png) by scripts/make-logo-variants.py:
 *  - light theme: the original artwork (black lettering), resized only;
 *  - dark theme:  lettering recoloured to light grey, blue mark unchanged.
 * Set `logos` to null to show the text placeholder instead; the placeholder is
 * also used if an image fails to load.
 *
 * Sizes are in logical stage pixels (the 1920×1080 canvas), so the mark has
 * the same proportions in the window, in fullscreen and in an OBS capture.
 */
export interface BrandingConfig {
  /** Logo image per theme, or null to show the text placeholder. */
  readonly logos: Readonly<Record<Theme, string>> | null;
  /** Rendered logo height; width follows the image's own aspect ratio. */
  readonly heightPx: number;
  /** Distance from the right and bottom edges of the stage. */
  readonly marginPx: number;
  /** 0–1. Keep it subtle so it does not compete with lesson content. */
  readonly opacity: number;
  readonly placeholderText: string;
}

export const brandingConfig: BrandingConfig = {
  logos: {
    dark: "/branding/nodalwire-academy-on-dark.png",
    light: "/branding/nodalwire-academy-on-light.png",
  },
  heightPx: 64,
  marginPx: 28,
  opacity: 0.55,
  placeholderText: "NodalWire Academy",
};
