"""Derive the theme variants of the NodalWire Academy logo from the official file.

  on-light: the original artwork, resized only (black lettering, blue mark).
  on-dark:  neutral (black/grey) pixels recoloured to light grey so the
            lettering is readable on a dark stage; the blue mark is unchanged.

Alpha is preserved and nothing is redrawn.

Usage:
  python3 -I scripts/make-logo-variants.py assets/fulllogo_transparent_nobuffer.png public/branding
"""
import colorsys
import os
import sys

from PIL import Image

LIGHT_LETTERING = (226, 230, 236)  # matches the dark theme's text colour family
OUTPUT_WIDTH = 480                 # ample for a ~64px-high mark on a 2x display

src, out_dir = sys.argv[1], sys.argv[2]
original = Image.open(src).convert("RGBA")
size = (OUTPUT_WIDTH, round(original.height * OUTPUT_WIDTH / original.width))


def save(img: Image.Image, name: str) -> None:
    path = os.path.join(out_dir, name)
    img.resize(size, Image.LANCZOS).save(path, optimize=True)
    print(f"wrote {path} ({size[0]}x{size[1]})")


save(original, "nodalwire-academy-on-light.png")

dark = original.copy()
px = dark.load()
for y in range(dark.height):
    for x in range(dark.width):
        r, g, b, a = px[x, y]
        if a == 0:
            continue
        _, _, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if s < 0.25:  # neutral → lettering and its outline
            px[x, y] = (*LIGHT_LETTERING, a)
save(dark, "nodalwire-academy-on-dark.png")
