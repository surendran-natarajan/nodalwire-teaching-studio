"""Generate the macOS app icon from the official NodalWire Academy logo.

The three blue bars are cut from assets/fulllogo_transparent_nobuffer.png
(their exact outline, not redrawn) and given a glossy 3D finish: a blue
gradient, cylinder shading, a specular highlight, a drop shadow and a few
sparkles, centred on a white rounded-square tile in macOS icon proportions
(824 px tile on a 1024 px canvas). The wordmark is left out because it is
unreadable at Dock and Finder sizes.

Usage:
  python3 -I scripts/make-app-icon.py assets/fulllogo_transparent_nobuffer.png src-tauri/app-icon.png
  npx tauri icon src-tauri/app-icon.png
"""
import colorsys
import math
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SS = 2                      # supersampling factor for smooth edges
SIZE = 1024 * SS
TILE = 824 * SS             # Apple icon grid: 824 px tile, 100 px margins
TILE_OFF = (SIZE - TILE) // 2
RADIUS = 186 * SS
MARK_HEIGHT = int(TILE * 0.60)

TOP_BLUE = (92, 178, 248)   # lighter than the brand blue #1D78C4
MID_BLUE = (29, 120, 196)   # brand blue
DEEP_BLUE = (10, 78, 150)


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def vertical_gradient(size, stops):
    """stops: [(position 0..1, (r, g, b)), ...]"""
    w, h = size
    col = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(h - 1, 1)
        for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
            if p0 <= t <= p1:
                col.putpixel((0, y), lerp(c0, c1, (t - p0) / (p1 - p0)))
                break
    return col.resize(size)


def blue_mask(logo):
    """Alpha mask of the blue bars (exact outline from the official artwork)."""
    px = logo.load()
    w, h = logo.size
    mask = Image.new("L", (w, h), 0)
    m = mask.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and b > r:
                _, _, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
                if s > 0.4:
                    m[x, y] = a
    # The taller bars are drawn as two segments whose edges pinch in by 1–2 px
    # where they meet; with 3D shading that reads as a seam. A small
    # morphological close (on a padded copy, so the bar ends are untouched)
    # fills only that notch.
    box = mask.getbbox()
    pad = 16
    padded = Image.new("L", (w + 2 * pad, h + 2 * pad), 0)
    padded.paste(mask, (pad, pad))
    closed = padded.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    return closed.crop((box[0] + pad, box[1] + pad, box[2] + pad, box[3] + pad))


def bar_ranges(mask):
    """Horizontal extents of each bar (columns that contain mark pixels)."""
    w, h = mask.size
    # Threshold so faint resampling pixels between the bars don't count.
    cols = [any(mask.getpixel((x, y)) > 96 for y in range(0, h, 4)) for x in range(w)]
    ranges, start = [], None
    for x, on in enumerate(cols + [False]):
        if on and start is None:
            start = x
        elif not on and start is not None:
            ranges.append((start, x - 1))
            start = None
    return [r for r in ranges if r[1] - r[0] > w * 0.05]


def bar_top(mask, x0, x1):
    """Highest row containing the bar between columns x0..x1."""
    cx = (x0 + x1) // 2
    for y in range(mask.height):
        if mask.getpixel((cx, y)) > 128:
            return y
    return 0


def sparkle(draw, cx, cy, r, alpha):
    """Four-point star."""
    thin = r * 0.18
    pts = [(cx, cy - r), (cx + thin, cy - thin), (cx + r, cy), (cx + thin, cy + thin),
           (cx, cy + r), (cx - thin, cy + thin), (cx - r, cy), (cx - thin, cy - thin)]
    draw.polygon(pts, fill=(255, 255, 255, alpha))


def main(src, dst):
    logo = Image.open(src).convert("RGBA")
    mask = blue_mask(logo)
    scale = MARK_HEIGHT / mask.height
    mask = mask.resize((round(mask.width * scale), MARK_HEIGHT), Image.LANCZOS)
    mw, mh = mask.size
    ranges = bar_ranges(mask)

    # ---- the bars: gradient + cylinder shading + specular highlight ----
    body = vertical_gradient((mw, mh), [(0, TOP_BLUE), (0.45, MID_BLUE), (1, DEEP_BLUE)]).convert("RGBA")
    shade = Image.new("L", (mw, mh), 0)        # darkening across each bar
    shine = Image.new("L", (mw, mh), 0)        # specular highlight
    sd, hd = ImageDraw.Draw(shade), ImageDraw.Draw(shine)
    for x0, x1 in ranges:
        width = x1 - x0 + 1
        for x in range(x0, x1 + 1):
            t = (x - x0) / max(width - 1, 1)
            # Rounded-cylinder falloff: bright near 35 %, darker at both edges.
            light = math.cos((t - 0.35) * math.pi * 0.95)
            sd.line([(x, 0), (x, mh)], fill=round(255 * (1 - max(light, 0)) * 0.55))
        # Glossy stripe on the left third of the bar.
        sx0, sx1 = x0 + width * 0.18, x0 + width * 0.36
        hd.rounded_rectangle([sx0, 0, sx1, mh], radius=width * 0.09, fill=200)
    shine = shine.filter(ImageFilter.GaussianBlur(mw * 0.012))
    fade = vertical_gradient((mw, mh), [(0, (255,) * 3), (1, (70,) * 3)]).convert("L")
    shine = ImageChops.multiply(shine, fade)

    dark = Image.new("RGBA", (mw, mh), (0, 30, 70, 255))
    body = Image.composite(dark, body, shade.point(lambda v: v * 0.55))
    white = Image.new("RGBA", (mw, mh), (255, 255, 255, 255))
    body = Image.composite(white, body, shine)
    body.putalpha(mask)

    # ---- the tile ----
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    tile_mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(tile_mask).rounded_rectangle(
        [TILE_OFF, TILE_OFF, TILE_OFF + TILE, TILE_OFF + TILE], radius=RADIUS, fill=255)

    tile_shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    tile_shadow.putalpha(tile_mask.point(lambda v: v * 0.30))
    tile_shadow = ImageChops.offset(tile_shadow, 0, 14 * SS).filter(ImageFilter.GaussianBlur(18 * SS))
    canvas = Image.alpha_composite(canvas, tile_shadow)

    tile = vertical_gradient((SIZE, SIZE), [(0, (255, 255, 255)), (0.6, (250, 251, 253)), (1, (232, 237, 244))])
    tile = tile.convert("RGBA")
    tile.putalpha(tile_mask)
    canvas = Image.alpha_composite(canvas, tile)

    # Thin rim so the white tile reads on white backgrounds.
    rim = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(rim).rounded_rectangle(
        [TILE_OFF, TILE_OFF, TILE_OFF + TILE, TILE_OFF + TILE], radius=RADIUS,
        outline=(0, 0, 0, 22), width=3 * SS)
    canvas = Image.alpha_composite(canvas, rim)

    # ---- place the mark with its drop shadow ----
    ox = (SIZE - mw) // 2
    oy = (SIZE - mh) // 2 + int(TILE * 0.02)
    mark_shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow_layer = Image.new("RGBA", (mw, mh), (8, 40, 90, 255))
    shadow_layer.putalpha(mask.point(lambda v: v * 0.38))
    mark_shadow.paste(shadow_layer, (ox + 10 * SS, oy + 18 * SS), shadow_layer)
    mark_shadow = mark_shadow.filter(ImageFilter.GaussianBlur(14 * SS))
    canvas = Image.alpha_composite(canvas, mark_shadow)
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    layer.paste(body, (ox, oy), body)
    canvas = Image.alpha_composite(canvas, layer)

    # ---- sparkles (the "glitter"), with a soft glow ----
    tall = ranges[-1]
    mid = ranges[1]
    tall_w, mid_w = tall[1] - tall[0], mid[1] - mid[0]
    mid_top = bar_top(mask, *mid)
    sparkles = [
        # A bright star just off the top-right of the tallest bar.
        (ox + tall[1] + mw * 0.05, oy + mh * 0.04, mw * 0.075, 255),
        # Small glints on the glossy side of the bars (white on blue).
        (ox + tall[0] + tall_w * 0.3, oy + mh * 0.10, mw * 0.03, 230),
        (ox + mid[0] + mid_w * 0.3, oy + mid_top + mh * 0.09, mw * 0.028, 225),
    ]
    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for cx, cy, r, _ in sparkles:
        gd.ellipse([cx - r * 0.7, cy - r * 0.7, cx + r * 0.7, cy + r * 0.7], fill=(120, 190, 255, 150))
    canvas = Image.alpha_composite(canvas, glow.filter(ImageFilter.GaussianBlur(10 * SS)))
    stars = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(stars)
    for cx, cy, r, a in sparkles:
        sparkle(sdraw, cx, cy, r, a)
    canvas = Image.alpha_composite(canvas, stars)

    canvas.resize((1024, 1024), Image.LANCZOS).save(dst, optimize=True)
    print(f"wrote {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
