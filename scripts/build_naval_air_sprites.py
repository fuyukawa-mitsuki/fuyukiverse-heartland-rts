#!/usr/bin/env python3
"""
Builds cohesive 1935 WWII isometric RGBA sprites (WebP + PNG) for Tactical RTS
Naval & Air units and structures:
  - unit_gunboat.{webp,png}
  - unit_monitor.{webp,png}
  - unit_fighter.{webp,png}
  - unit_dive_bomber.{webp,png}
  - bld_naval_pier.{webp,png}
  - bld_airfield.{webp,png}

Rendered at 2x supersampled resolution with directional lighting, panel rivets,
structural shadows, and downsampled with LANCZOS for crisp painterly silhouettes.
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "sprites"


def iso_poly(cx: float, cy: float, pts: list[tuple[float, float, float]], scale: float = 1.0) -> list[tuple[float, float]]:
    """Projects 3D local coords (x right-down, y left-down, z up) into 2:1 isometric screen coords."""
    out: list[tuple[float, float]] = []
    for x, y, z in pts:
        sx = cx + (x - y) * 0.866 * scale
        sy = cy + (x + y) * 0.44 * scale - z * 0.92 * scale
        out.append((sx, sy))
    return out


def draw_iso_box(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    x0: float,
    y0: float,
    z0: float,
    dx: float,
    dy: float,
    dz: float,
    top_col: tuple[int, int, int, int],
    left_col: tuple[int, int, int, int],
    right_col: tuple[int, int, int, int],
    outline: tuple[int, int, int, int] = (22, 24, 28, 255),
    scale: float = 1.0,
    width: int = 2,
) -> None:
    x1, y1, z1 = x0 + dx, y0 + dy, z0 + dz
    # Left face (facing +y)
    left_face = iso_poly(cx, cy, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], scale)
    # Right face (facing +x)
    right_face = iso_poly(cx, cy, [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], scale)
    # Top face (facing +z)
    top_face = iso_poly(cx, cy, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], scale)

    draw.polygon(left_face, fill=left_col, outline=outline)
    draw.polygon(right_face, fill=right_col, outline=outline)
    draw.polygon(top_face, fill=top_col, outline=outline)
    if width > 1:
        draw.line(top_face + [top_face[0]], fill=outline, width=width)
        draw.line(left_face + [left_face[0]], fill=outline, width=width)
        draw.line(right_face + [right_face[0]], fill=outline, width=width)


def add_soft_shadow(img: Image.Image, ellipse_box: tuple[float, float, float, float], alpha: int = 88) -> None:
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse(ellipse_box, fill=(10, 14, 18, alpha))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=14))
    img.alpha_composite(shadow)


def finish_and_save(img: Image.Image, stem: str, target_w: int) -> None:
    # Crop with clean padding and resize smoothly
    bbox = img.getbbox()
    if bbox:
        pad = 24
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(img.width, bbox[2] + pad)
        y1 = min(img.height, bbox[3] + pad)
        img = img.crop((x0, y0, x1, y1))
    ratio = target_w / img.width
    target_h = max(64, int(round(img.height * ratio)))
    final = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    final.save(OUT_DIR / f"{stem}.webp", "WEBP", quality=92, method=6)
    final.save(OUT_DIR / f"{stem}.png", "PNG", optimize=True)
    print(f"Saved {stem}: {final.size}")


def build_unit_gunboat() -> None:
    w, h = 768, 540
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    add_soft_shadow(img, (110, 290, 660, 465), alpha=95)
    d = ImageDraw.Draw(img)
    cx, cy = w * 0.50, h * 0.62
    s = 2.1

    # Foam wake & water reflection ellipse
    wake = iso_poly(cx, cy, [(-115, -36, 0), (125, -24, 0), (145, 0, 0), (125, 24, 0), (-115, 36, 0), (-132, 0, 0)], s)
    d.polygon(wake, fill=(176, 214, 232, 110), outline=(224, 242, 250, 165))

    # Lower steel hull (angled bow pointing +x)
    hull_pts_bot = [(-96, -28, 2), (76, -26, 2), (126, 0, 6), (76, 26, 2), (-96, 28, 2)]
    hull_pts_top = [(-92, -26, 22), (72, -24, 24), (120, 0, 28), (72, 24, 24), (-92, 26, 22)]

    # Hull starboard side (visible +y side)
    side_poly = iso_poly(cx, cy, [hull_pts_bot[4], hull_pts_bot[3], hull_pts_bot[2], hull_pts_top[2], hull_pts_top[3], hull_pts_top[4]], s)
    d.polygon(side_poly, fill=(68, 79, 90, 255), outline=(20, 24, 28, 255))
    # Anti-fouling red waterline stripe
    waterline = iso_poly(cx, cy, [(-96, 28, 2), (76, 26, 2), (126, 0, 6), (123, 0, 11), (75, 25, 8), (-95, 27, 8)], s)
    d.polygon(waterline, fill=(138, 44, 42, 255), outline=(42, 18, 18, 255))
    # Stern face
    stern_poly = iso_poly(cx, cy, [hull_pts_bot[0], hull_pts_bot[4], hull_pts_top[4], hull_pts_top[0]], s)
    d.polygon(stern_poly, fill=(52, 60, 70, 255), outline=(20, 24, 28, 255))
    # Timber/steel main deck
    deck_poly = iso_poly(cx, cy, hull_pts_top, s)
    d.polygon(deck_poly, fill=(128, 134, 138, 255), outline=(24, 28, 32, 255))
    # Inner teak deck insert
    teak_poly = iso_poly(cx, cy, [(-82, -19, 23), (62, -17, 25), (96, 0, 27), (62, 17, 25), (-82, 19, 23)], s)
    d.polygon(teak_poly, fill=(154, 130, 96, 255), outline=(88, 72, 52, 255))

    # Aft engine housing
    draw_iso_box(d, cx, cy, -74, -15, 23, 38, 30, 16, (108, 118, 126, 255), (72, 82, 92, 255), (86, 96, 108, 255), scale=s)
    # Armored pilothouse / bridge
    draw_iso_box(d, cx, cy, -28, -17, 23, 46, 34, 28, (132, 142, 150, 255), (78, 88, 98, 255), (98, 108, 118, 255), scale=s)
    # Bridge dark armored slit windows
    win_front = iso_poly(cx, cy, [(18, -12, 41), (18, 12, 41), (18, 12, 46), (18, -12, 46)], s)
    d.polygon(win_front, fill=(28, 42, 54, 255), outline=(14, 18, 22, 255))
    win_side = iso_poly(cx, cy, [(-16, 17, 41), (12, 17, 41), (12, 17, 46), (-16, 17, 46)], s)
    d.polygon(win_side, fill=(24, 36, 46, 255), outline=(14, 18, 22, 255))

    # Funnel exhaust stack
    draw_iso_box(d, cx, cy, -42, -7, 39, 14, 14, 26, (44, 46, 50, 255), (62, 66, 72, 255), (82, 88, 94, 255), scale=s)
    # Signal mast + yardarm + red naval pennant
    mast_b = iso_poly(cx, cy, [(-12, 0, 51)], s)[0]
    mast_t = iso_poly(cx, cy, [(-18, 0, 96)], s)[0]
    d.line([mast_b, mast_t], fill=(32, 36, 40, 255), width=5)
    yard_l = iso_poly(cx, cy, [(-16, -18, 82)], s)[0]
    yard_r = iso_poly(cx, cy, [(-16, 18, 82)], s)[0]
    d.line([yard_l, yard_r], fill=(42, 46, 52, 255), width=3)
    pennant = iso_poly(cx, cy, [(-18, 0, 94), (-44, 4, 90), (-18, 0, 84)], s)
    d.polygon(pennant, fill=(205, 48, 44, 255), outline=(72, 18, 18, 255))

    # Bow twin rapid-fire gun turret
    draw_iso_box(d, cx, cy, 42, -12, 25, 26, 24, 14, (138, 148, 156, 255), (82, 92, 102, 255), (104, 114, 124, 255), scale=s)
    for off_y in (-4, 4):
        b0 = iso_poly(cx, cy, [(68, off_y, 33)], s)[0]
        b1 = iso_poly(cx, cy, [(106, off_y, 36)], s)[0]
        d.line([b0, b1], fill=(36, 40, 46, 255), width=5)
        d.line([b0, b1], fill=(168, 176, 184, 255), width=2)

    # Stern depth-charge rack / AA gun
    draw_iso_box(d, cx, cy, -84, -8, 23, 14, 16, 10, (118, 124, 130, 255), (72, 78, 84, 255), (88, 94, 102, 255), scale=s)

    finish_and_save(img, "unit_gunboat", 384)


def build_unit_monitor() -> None:
    w, h = 768, 560
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    add_soft_shadow(img, (75, 295, 695, 495), alpha=105)
    d = ImageDraw.Draw(img)
    cx, cy = w * 0.50, h * 0.63
    s = 2.05

    # Heavy bow wave & wake
    wake = iso_poly(cx, cy, [(-138, -46, 0), (132, -38, 0), (166, 0, 0), (132, 38, 0), (-138, 46, 0), (-154, 0, 0)], s)
    d.polygon(wake, fill=(162, 206, 228, 118), outline=(228, 245, 252, 170))

    # Heavy armored battleship/monitor hull
    bot = [(-122, -38, 2), (96, -34, 2), (148, 0, 8), (96, 34, 2), (-122, 38, 2)]
    top = [(-116, -36, 28), (92, -32, 30), (142, 0, 35), (92, 32, 30), (-116, 36, 28)]

    side = iso_poly(cx, cy, [bot[4], bot[3], bot[2], top[2], top[3], top[4]], s)
    d.polygon(side, fill=(60, 72, 84, 255), outline=(18, 22, 26, 255))
    # Armored belt band
    belt = iso_poly(cx, cy, [(-118, 37, 12), (94, 33, 12), (144, 0, 17), (143, 0, 24), (93, 32, 20), (-117, 36, 20)], s)
    d.polygon(belt, fill=(78, 90, 102, 255), outline=(34, 40, 48, 255))
    # Crimson lower hull waterline
    wl = iso_poly(cx, cy, [(-122, 38, 2), (96, 34, 2), (148, 0, 8), (145, 0, 13), (95, 33, 9), (-121, 37, 9)], s)
    d.polygon(wl, fill=(146, 42, 40, 255), outline=(44, 16, 16, 255))
    # Stern
    stern = iso_poly(cx, cy, [bot[0], bot[4], top[4], top[0]], s)
    d.polygon(stern, fill=(46, 54, 64, 255), outline=(18, 22, 26, 255))
    # Main steel deck
    deck = iso_poly(cx, cy, top, s)
    d.polygon(deck, fill=(122, 130, 138, 255), outline=(22, 26, 30, 255))
    teak = iso_poly(cx, cy, [(-106, -27, 29), (82, -24, 31), (118, 0, 33), (82, 24, 31), (-106, 27, 29)], s)
    d.polygon(teak, fill=(148, 124, 92, 255), outline=(86, 70, 50, 255))

    # Aft heavy dual turret
    draw_iso_box(d, cx, cy, -98, -16, 29, 34, 32, 17, (132, 142, 152, 255), (76, 86, 98, 255), (96, 108, 120, 255), scale=s)
    for off_y in (-6, 6):
        b0 = iso_poly(cx, cy, [(-98, off_y, 38)], s)[0]
        b1 = iso_poly(cx, cy, [(-138, off_y, 41)], s)[0]
        d.line([b0, b1], fill=(30, 34, 40, 255), width=7)
        d.line([b0, b1], fill=(162, 172, 182, 255), width=3)

    # Central superstructure + armored citadel + bridge tower
    draw_iso_box(d, cx, cy, -44, -22, 29, 86, 44, 22, (118, 128, 138, 255), (70, 80, 92, 255), (90, 100, 114, 255), scale=s)
    # Tier 2 conning bridge
    draw_iso_box(d, cx, cy, -8, -16, 51, 38, 32, 26, (138, 148, 158, 255), (82, 92, 104, 255), (104, 116, 128, 255), scale=s)
    # Tier 3 rangefinder director
    draw_iso_box(d, cx, cy, 2, -10, 77, 18, 20, 16, (152, 162, 172, 255), (88, 98, 112, 255), (112, 124, 136, 255), scale=s)
    # Rangefinder horizontal bar
    rf_l = iso_poly(cx, cy, [(11, -22, 89)], s)[0]
    rf_r = iso_poly(cx, cy, [(11, 22, 89)], s)[0]
    d.line([rf_l, rf_r], fill=(42, 48, 56, 255), width=6)

    # Twin smokestack funnels
    draw_iso_box(d, cx, cy, -36, -9, 51, 18, 18, 32, (36, 38, 42, 255), (66, 72, 80, 255), (84, 92, 100, 255), scale=s)
    # Funnel stripe
    stripe = iso_poly(cx, cy, [(-36, 9, 73), (-18, 9, 73), (-18, 9, 78), (-36, 9, 78)], s)
    d.polygon(stripe, fill=(198, 52, 46, 255))

    # Tripod lattice mast
    m_base = iso_poly(cx, cy, [(-6, 0, 77)], s)[0]
    m_top = iso_poly(cx, cy, [(-10, 0, 122)], s)[0]
    d.line([m_base, m_top], fill=(30, 34, 40, 255), width=5)
    d.line([iso_poly(cx, cy, [(-12, -20, 106)], s)[0], iso_poly(cx, cy, [(-12, 20, 106)], s)[0]], fill=(38, 44, 52, 255), width=3)
    flag = iso_poly(cx, cy, [(-10, 0, 120), (-40, 4, 114), (-10, 0, 108)], s)
    d.polygon(flag, fill=(214, 162, 34, 255), outline=(72, 52, 12, 255))

    # Fore heavy dual 12-inch turret
    draw_iso_box(d, cx, cy, 52, -17, 30, 38, 34, 19, (142, 152, 162, 255), (84, 94, 106, 255), (108, 120, 132, 255), scale=s)
    for off_y in (-7, 7):
        b0 = iso_poly(cx, cy, [(90, off_y, 40)], s)[0]
        b1 = iso_poly(cx, cy, [(144, off_y, 45)], s)[0]
        d.line([b0, b1], fill=(28, 32, 38, 255), width=8)
        d.line([b0, b1], fill=(176, 186, 196, 255), width=3)

    finish_and_save(img, "unit_monitor", 384)


def build_unit_fighter() -> None:
    w, h = 880, 620
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    # Distant ground shadow below aircraft
    add_soft_shadow(img, (265, 415, 615, 540), alpha=62)
    d = ImageDraw.Draw(img)
    cx, cy = w * 0.50, h * 0.52
    s = 2.15

    # Swept elliptical wings (spanning -y to +y)
    wing = iso_poly(
        cx, cy,
        [
            (38, -112, 28),
            (52, -32, 26),
            (52, 32, 26),
            (38, 112, 28),
            (10, 122, 29),
            (-18, 96, 28),
            (-26, 26, 25),
            (-26, -26, 25),
            (-18, -96, 28),
            (10, -122, 29),
        ],
        s,
    )
    d.polygon(wing, fill=(118, 130, 122, 255), outline=(22, 26, 28, 255))
    # Wing underside bevel highlight
    wing_hi = iso_poly(cx, cy, [(36, -104, 29), (46, 0, 27), (36, 104, 29), (20, 108, 29), (22, 0, 27), (20, -108, 29)], s)
    d.polygon(wing_hi, fill=(146, 158, 150, 255))

    # Wingtips yellow tactical identification bands
    for sign in (-1, 1):
        tip = iso_poly(cx, cy, [(34, sign * 92, 29), (38, sign * 112, 29), (10, sign * 120, 29), (-4, sign * 100, 29)], s)
        d.polygon(tip, fill=(216, 174, 48, 255), outline=(44, 36, 16, 255))

    # Wing roundel insignia
    for sign in (-1, 1):
        rx, ry = iso_poly(cx, cy, [(12, sign * 64, 30)], s)[0]
        d.ellipse((rx - 22, ry - 12, rx + 22, ry + 12), fill=(26, 58, 114, 255), outline=(240, 240, 236, 255), width=3)
        d.ellipse((rx - 10, ry - 6, rx + 10, ry + 6), fill=(208, 44, 40, 255))

    # Tailplane horizontal stabilizers
    tail_h = iso_poly(cx, cy, [(-78, -42, 34), (-64, -10, 34), (-64, 10, 34), (-78, 42, 34), (-96, 36, 34), (-98, -36, 34)], s)
    d.polygon(tail_h, fill=(106, 118, 112, 255), outline=(22, 26, 28, 255))

    # Sleek fuselage body (nose at +x, tail at -x)
    fuse_side = iso_poly(cx, cy, [(-96, 6, 32), (82, 13, 28), (110, 0, 30), (82, 11, 44), (-96, 5, 42)], s)
    d.polygon(fuse_side, fill=(78, 90, 86, 255), outline=(20, 24, 26, 255))
    fuse_top = iso_poly(cx, cy, [(-96, -5, 42), (82, -11, 44), (110, 0, 34), (82, 11, 44), (-96, 5, 42)], s)
    d.polygon(fuse_top, fill=(134, 146, 138, 255), outline=(20, 24, 26, 255))

    # Engine cowling nose cone (signal red spinner)
    nose = iso_poly(cx, cy, [(86, -10, 38), (114, 0, 34), (86, 10, 38), (86, 10, 28), (114, 0, 30), (86, -10, 28)], s)
    d.polygon(nose, fill=(198, 46, 42, 255), outline=(36, 14, 14, 255))

    # Spinning propeller blur disc
    px, py = iso_poly(cx, cy, [(116, 0, 32)], s)[0]
    d.ellipse((px - 10, py - 34, px + 10, py + 34), fill=(228, 236, 242, 125), outline=(248, 250, 252, 210), width=3)

    # Glass bubble cockpit canopy
    canopy = iso_poly(cx, cy, [(-16, -7, 43), (26, -8, 45), (34, 0, 54), (26, 8, 45), (-16, 7, 43), (-24, 0, 48)], s)
    d.polygon(canopy, fill=(96, 168, 206, 245), outline=(20, 34, 44, 255))
    glint = iso_poly(cx, cy, [(0, -4, 48), (20, -4, 49), (22, 1, 52), (0, 1, 50)], s)
    d.polygon(glint, fill=(214, 240, 252, 210))

    # Vertical tail fin
    fin = iso_poly(cx, cy, [(-66, 0, 42), (-98, 0, 42), (-102, 0, 74), (-80, 0, 72)], s)
    d.polygon(fin, fill=(128, 138, 130, 255), outline=(20, 24, 26, 255))
    fin_stripe = iso_poly(cx, cy, [(-84, 0, 44), (-96, 0, 44), (-98, 0, 68), (-86, 0, 68)], s)
    d.polygon(fin_stripe, fill=(208, 46, 42, 255))

    finish_and_save(img, "unit_fighter", 384)


def build_unit_dive_bomber() -> None:
    w, h = 900, 660
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    add_soft_shadow(img, (250, 450, 650, 580), alpha=68)
    d = ImageDraw.Draw(img)
    cx, cy = w * 0.50, h * 0.52
    s = 2.10

    # Broad inverted-gull tactical bomber wings
    wing = iso_poly(
        cx, cy,
        [
            (46, -124, 30),
            (60, -34, 22),
            (60, 34, 22),
            (46, 124, 30),
            (6, 132, 30),
            (-26, 110, 29),
            (-36, 30, 21),
            (-36, -30, 21),
            (-26, -110, 29),
            (6, -132, 30),
        ],
        s,
    )
    d.polygon(wing, fill=(92, 102, 86, 255), outline=(20, 24, 20, 255))
    # Splinter camo polygons on wings
    camo1 = iso_poly(cx, cy, [(44, -108, 30), (50, -44, 24), (2, -52, 24), (-8, -112, 30)], s)
    d.polygon(camo1, fill=(68, 78, 64, 255))
    camo2 = iso_poly(cx, cy, [(48, 38, 24), (42, 112, 30), (0, 116, 30), (-12, 46, 24)], s)
    d.polygon(camo2, fill=(68, 78, 64, 255))

    # Wing-mounted dive brakes & bomb racks
    for sign in (-1, 1):
        b0 = iso_poly(cx, cy, [(16, sign * 58, 22)], s)[0]
        b1 = iso_poly(cx, cy, [(38, sign * 58, 22)], s)[0]
        d.line([b0, b1], fill=(42, 44, 48, 255), width=8)
        rx, ry = iso_poly(cx, cy, [(14, sign * 84, 30)], s)[0]
        d.ellipse((rx - 20, ry - 11, rx + 20, ry + 11), fill=(214, 170, 42, 255), outline=(28, 28, 28, 255), width=3)
        d.ellipse((rx - 9, ry - 5, rx + 9, ry + 5), fill=(36, 40, 44, 255))

    # Heavy under-fuselage 500kg ordnance bomb visible below belly
    bomb = iso_poly(cx, cy, [(-14, 4, 12), (44, 4, 12), (56, 0, 16), (44, -4, 18), (-14, -4, 18)], s)
    d.polygon(bomb, fill=(52, 56, 62, 255), outline=(18, 20, 22, 255))

    # Tailplane
    tail_h = iso_poly(cx, cy, [(-84, -48, 36), (-68, -12, 36), (-68, 12, 36), (-84, 48, 36), (-106, 42, 36), (-106, -42, 36)], s)
    d.polygon(tail_h, fill=(84, 94, 78, 255), outline=(20, 24, 20, 255))

    # Heavy twin-seat bomber fuselage
    fuse_side = iso_poly(cx, cy, [(-104, 8, 32), (88, 16, 28), (118, 0, 32), (88, 14, 48), (-104, 7, 46)], s)
    d.polygon(fuse_side, fill=(66, 74, 64, 255), outline=(18, 22, 18, 255))
    fuse_top = iso_poly(cx, cy, [(-104, -7, 46), (88, -14, 48), (118, 0, 36), (88, 14, 48), (-104, 7, 46)], s)
    d.polygon(fuse_top, fill=(104, 114, 96, 255), outline=(18, 22, 18, 255))

    # Armored radial engine cowling + yellow nose band
    cowl = iso_poly(cx, cy, [(84, -14, 46), (118, 0, 36), (84, 14, 46), (84, 14, 29), (118, 0, 31), (84, -14, 29)], s)
    d.polygon(cowl, fill=(210, 166, 44, 255), outline=(42, 34, 14, 255))
    px, py = iso_poly(cx, cy, [(122, 0, 34)], s)[0]
    d.ellipse((px - 11, py - 38, px + 11, py + 38), fill=(224, 234, 240, 125), outline=(248, 250, 252, 210), width=3)

    # Long greenhouse twin-seat canopy with structural ribs
    canopy = iso_poly(cx, cy, [(-42, -9, 46), (34, -10, 48), (44, 0, 58), (34, 10, 48), (-42, 9, 46), (-50, 0, 53)], s)
    d.polygon(canopy, fill=(92, 158, 192, 245), outline=(20, 30, 38, 255))
    for rx in (-24, -4, 16):
        r0 = iso_poly(cx, cy, [(rx, -9, 47)], s)[0]
        r1 = iso_poly(cx, cy, [(rx, 0, 56)], s)[0]
        r2 = iso_poly(cx, cy, [(rx, 9, 47)], s)[0]
        d.line([r0, r1, r2], fill=(42, 48, 50, 255), width=3)

    # Tall squared bomber tail fin
    fin = iso_poly(cx, cy, [(-70, 0, 46), (-106, 0, 46), (-110, 0, 84), (-84, 0, 82)], s)
    d.polygon(fin, fill=(96, 106, 90, 255), outline=(20, 24, 20, 255))
    fin_band = iso_poly(cx, cy, [(-88, 0, 50), (-104, 0, 50), (-106, 0, 76), (-90, 0, 76)], s)
    d.polygon(fin_band, fill=(208, 48, 42, 255))

    finish_and_save(img, "unit_dive_bomber", 384)


def build_bld_naval_pier() -> None:
    w, h = 1220, 1020
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    add_soft_shadow(img, (200, 490, 1020, 880), alpha=85)
    d = ImageDraw.Draw(img)
    cx, cy = w * 0.50, h * 0.58
    s = 2.35

    # Water apron under pier side
    water_edge = iso_poly(cx, cy, [(-150, 10, 0), (155, 10, 0), (155, 145, 0), (-150, 145, 0)], s)
    d.polygon(water_edge, fill=(44, 104, 138, 175), outline=(144, 198, 224, 195))

    # Heavy concrete quay foundation (landward half)
    draw_iso_box(d, cx, cy, -145, -125, 0, 290, 145, 22, (158, 154, 146, 255), (108, 104, 98, 255), (126, 122, 114, 255), scale=s)

    # Timber pier pilings extending over water
    for px in (-120, -60, 0, 60, 120):
        for py in (40, 85, 125):
            draw_iso_box(d, cx, cy, px - 5, py - 5, -10, 10, 10, 32, (98, 74, 52, 255), (68, 50, 34, 255), (82, 62, 42, 255), scale=s, width=1)

    # Timber pier deck + side jetty finger
    draw_iso_box(d, cx, cy, -138, 20, 18, 276, 48, 8, (156, 128, 92, 255), (108, 84, 56, 255), (126, 98, 68, 255), scale=s)
    draw_iso_box(d, cx, cy, -138, 68, 18, 64, 70, 8, (150, 122, 86, 255), (102, 78, 52, 255), (120, 94, 64, 255), scale=s)
    draw_iso_box(d, cx, cy, 74, 68, 18, 64, 70, 8, (150, 122, 86, 255), (102, 78, 52, 255), (120, 94, 64, 255), scale=s)

    # Plank seams on pier deck
    for px in range(-125, 130, 16):
        p0 = iso_poly(cx, cy, [(px, 21, 26)], s)[0]
        p1 = iso_poly(cx, cy, [(px, 67, 26)], s)[0]
        d.line([p0, p1], fill=(92, 70, 46, 165), width=2)

    # Brick harbor warehouse / boathouse on quay
    draw_iso_box(d, cx, cy, -125, -108, 22, 135, 96, 62, (132, 126, 118, 255), (124, 78, 66, 255), (148, 96, 82, 255), scale=s)
    # Pitched corrugated roof
    ridge_l = (-125, -60, 114)
    ridge_r = (10, -60, 114)
    roof_f = iso_poly(cx, cy, [(-125, -12, 84), (10, -12, 84), ridge_r, ridge_l], s)
    roof_b = iso_poly(cx, cy, [(-125, -108, 84), (10, -108, 84), ridge_r, ridge_l], s)
    gable = iso_poly(cx, cy, [(10, -108, 84), (10, -12, 84), ridge_r], s)
    d.polygon(roof_b, fill=(78, 88, 98, 255), outline=(22, 26, 30, 255))
    d.polygon(roof_f, fill=(98, 110, 122, 255), outline=(22, 26, 30, 255))
    d.polygon(gable, fill=(138, 88, 76, 255), outline=(22, 26, 30, 255))

    # Warehouse doorway facing pier
    door = iso_poly(cx, cy, [(-85, -12, 22), (-32, -12, 22), (-32, -12, 62), (-85, -12, 62)], s)
    d.polygon(door, fill=(38, 42, 46, 255), outline=(18, 20, 22, 255))

    # Harbor steel gantry crane on right quay
    draw_iso_box(d, cx, cy, 38, -76, 22, 42, 42, 34, (148, 124, 58, 255), (108, 88, 40, 255), (128, 106, 48, 255), scale=s)
    # Crane mast & boom arm angled toward slipway
    c_base = iso_poly(cx, cy, [(59, -55, 56)], s)[0]
    c_top = iso_poly(cx, cy, [(59, -55, 134)], s)[0]
    c_tip = iso_poly(cx, cy, [(42, 48, 152)], s)[0]
    c_back = iso_poly(cx, cy, [(76, -110, 104)], s)[0]
    d.line([c_base, c_top], fill=(42, 44, 48, 255), width=12)
    d.line([c_base, c_top], fill=(176, 146, 56, 255), width=6)
    d.line([c_base, c_tip], fill=(38, 40, 44, 255), width=11)
    d.line([c_base, c_tip], fill=(186, 154, 62, 255), width=5)
    d.line([c_top, c_tip], fill=(34, 36, 40, 255), width=4)
    d.line([c_top, c_back], fill=(34, 36, 40, 255), width=4)
    # Hanging hoist cable & cargo crate
    hook_end = iso_poly(cx, cy, [(42, 48, 74)], s)[0]
    d.line([c_tip, hook_end], fill=(28, 30, 34, 255), width=3)
    draw_iso_box(d, cx, cy, 30, 36, 46, 24, 24, 22, (164, 132, 82, 255), (118, 92, 54, 255), (138, 108, 66, 255), scale=s)

    # Stacked supply crates & fuel barrels on quay
    draw_iso_box(d, cx, cy, 96, -24, 22, 26, 26, 22, (158, 136, 94, 255), (112, 94, 62, 255), (132, 112, 74, 255), scale=s)
    draw_iso_box(d, cx, cy, -118, 28, 26, 22, 22, 18, (152, 62, 52, 255), (108, 42, 34, 255), (128, 52, 42, 255), scale=s)

    # Mooring bollards along pier edge
    for bx, by in [(-112, 128), (-84, 128), (88, 128), (120, 128), (-18, 56), (26, 56)]:
        draw_iso_box(d, cx, cy, bx, by, 26, 8, 8, 10, (54, 58, 64, 255), (34, 38, 42, 255), (44, 48, 54, 255), scale=s, width=1)

    finish_and_save(img, "bld_naval_pier", 512)


def build_bld_airfield() -> None:
    w, h = 1220, 1020
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    add_soft_shadow(img, (190, 495, 1030, 875), alpha=78)
    d = ImageDraw.Draw(img)
    cx, cy = w * 0.50, h * 0.59
    s = 2.32

    # Compacted earth & concrete airfield tarmac pad
    pad = iso_poly(cx, cy, [(-158, -142, 0), (158, -142, 0), (158, 142, 0), (-158, 142, 0)], s)
    d.polygon(pad, fill=(134, 130, 120, 255), outline=(44, 44, 40, 255))

    # Dark asphalt runway strip across front half (+y)
    runway = iso_poly(cx, cy, [(-152, 12, 2), (152, 12, 2), (152, 126, 2), (-152, 126, 2)], s)
    d.polygon(runway, fill=(70, 74, 78, 255), outline=(34, 36, 38, 255))
    # Painted white runway centerline dashes & threshold stripes
    for rx in range(-124, 120, 42):
        dash = iso_poly(cx, cy, [(rx, 64, 3), (rx + 24, 64, 3), (rx + 24, 74, 3), (rx, 74, 3)], s)
        d.polygon(dash, fill=(238, 236, 226, 235))
    for ty in (24, 44, 92, 110):
        th = iso_poly(cx, cy, [(126, ty, 3), (144, ty, 3), (144, ty + 8, 3), (126, ty + 8, 3)], s)
        d.polygon(th, fill=(236, 234, 224, 225))
    # Yellow taxi apron circle
    apron_pt = iso_poly(cx, cy, [(-22, -20, 3)], s)[0]
    d.ellipse((apron_pt[0] - 58, apron_pt[1] - 28, apron_pt[0] + 58, apron_pt[1] + 28), outline=(218, 182, 54, 220), width=5)

    # Arched Quonset / steel aircraft hangar (back-left)
    hx0, hy0, hdx, hdy, hbase, htop = -138, -126, 152, 92, 4, 96
    # Hangar rear walls
    draw_iso_box(d, cx, cy, hx0, hy0, hbase, hdx, hdy, 52, (98, 108, 112, 255), (72, 80, 84, 255), (86, 94, 98, 255), scale=s)
    # Arched corrugated roof segments
    steps = 8
    for i in range(steps):
        t0 = i / steps
        t1 = (i + 1) / steps
        ya = hy0 + hdy * t0
        yb = hy0 + hdy * t1
        za = hbase + 52 + math.sin(t0 * math.pi) * 44
        zb = hbase + 52 + math.sin(t1 * math.pi) * 44
        shade = int(84 + math.sin((t0 + t1) * 0.5 * math.pi) * 52)
        seg = iso_poly(cx, cy, [(hx0, ya, za), (hx0 + hdx, ya, za), (hx0 + hdx, yb, zb), (hx0, yb, zb)], s)
        d.polygon(seg, fill=(shade, shade + 6, shade + 8, 255), outline=(36, 40, 42, 255))
    # Dark open hangar bay door facing right-front
    bay = iso_poly(cx, cy, [(hx0 + hdx, hy0 + 14, hbase), (hx0 + hdx, hy0 + hdy - 14, hbase), (hx0 + hdx, hy0 + hdy - 14, hbase + 54), (hx0 + hdx, hy0 + 14, hbase + 54)], s)
    d.polygon(bay, fill=(28, 32, 36, 255), outline=(16, 18, 20, 255))
    # Painted red/white airfield roof stripe
    stripe = iso_poly(cx, cy, [(-96, hy0 + 12, hbase + 74), (-52, hy0 + 12, hbase + 74), (-52, hy0 + hdy - 12, hbase + 74), (-96, hy0 + hdy - 12, hbase + 74)], s)
    d.polygon(stripe, fill=(204, 52, 46, 215))

    # Control tower (back-right)
    draw_iso_box(d, cx, cy, 48, -116, 4, 62, 62, 82, (162, 156, 144, 255), (112, 108, 98, 255), (134, 128, 118, 255), scale=s)
    # Glass observation deck
    draw_iso_box(d, cx, cy, 44, -120, 86, 70, 70, 30, (124, 134, 140, 255), (72, 130, 162, 255), (92, 154, 186, 255), scale=s)
    # Tower roof cap + rotating radio/radar mast
    draw_iso_box(d, cx, cy, 40, -124, 116, 78, 78, 8, (112, 118, 124, 255), (68, 74, 80, 255), (86, 92, 98, 255), scale=s)
    r_base = iso_poly(cx, cy, [(79, -85, 124)], s)[0]
    r_top = iso_poly(cx, cy, [(79, -85, 164)], s)[0]
    d.line([r_base, r_top], fill=(32, 36, 40, 255), width=5)
    d.line([iso_poly(cx, cy, [(62, -98, 154)], s)[0], iso_poly(cx, cy, [(96, -72, 154)], s)[0]], fill=(44, 48, 54, 255), width=4)

    # Windsock mast on front-left edge
    w_base = iso_poly(cx, cy, [(-132, -8, 4)], s)[0]
    w_top = iso_poly(cx, cy, [(-132, -8, 72)], s)[0]
    d.line([w_base, w_top], fill=(54, 58, 62, 255), width=4)
    sock = iso_poly(cx, cy, [(-132, -8, 70), (-102, 2, 66), (-102, 2, 58), (-132, -8, 60)], s)
    d.polygon(sock, fill=(224, 82, 36, 255), outline=(64, 24, 12, 255))

    # Fuel storage tanks & drums
    draw_iso_box(d, cx, cy, 114, -44, 4, 34, 24, 22, (166, 72, 58, 255), (118, 48, 38, 255), (140, 60, 48, 255), scale=s)
    draw_iso_box(d, cx, cy, 114, -14, 4, 26, 22, 18, (148, 134, 92, 255), (104, 94, 64, 255), (124, 112, 78, 255), scale=s)

    finish_and_save(img, "bld_airfield", 512)


def main() -> None:
    build_unit_gunboat()
    build_unit_monitor()
    build_unit_fighter()
    build_unit_dive_bomber()
    build_bld_naval_pier()
    build_bld_airfield()


if __name__ == "__main__":
    main()
