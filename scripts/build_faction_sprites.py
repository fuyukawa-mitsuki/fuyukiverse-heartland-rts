#!/usr/bin/env python3
"""
FuyukiVerse 1935: Major Faction Sprite Compositor & Stage 2 2K Wave Processor.

Modes:
  1. --stage1
     Builds all 96 visually distinct Stage 1 faction sprites
     (8 Great Powers x 6 units + 6 buildings) into public/sprites/factions/<id>/*.webp
     from the 2K universal transparent masters in assets/high-res/.
     Applies material-selective 1935 historical livery grading, subtle camo modulation,
     and supersampled painted national flags/roundels.

  2. --process-wave <FACTION_ID> --input-dir <DIR> --out-2k-dir <DIR>
     Processes 12 Stage 2 bespoke AI-generated images for a single Great Power:
       - Edge flood-fill white background removal with zero-halo alpha decontamination
       - Lanczos upscale + UnsharpMask to crisp 2048x2048 2K transparent PNG masters
       - Trimmed high-DPI WebP runtime sprites (384px units / 512px buildings)
         overwriting public/sprites/factions/<id>/*.webp
"""

import argparse
import math
import os
from collections import deque
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
HIGH_RES_DIR = REPO_ROOT / "assets" / "high-res"
PUBLIC_FACTIONS_DIR = REPO_ROOT / "public" / "sprites" / "factions"

UNIT_SLUGS = ["infantry", "anti_tank", "mechanized", "tank", "artillery", "air"]
BLD_SLUGS = ["hq", "barracks", "depot", "foundry", "artillery", "bunker"]

# Distinct 1935 FuyukiVerse visual livery profiles for all 8 Great Powers
FACTION_PROFILES: Dict[str, dict] = {
    "DEU": {
        "tint": (96, 108, 122),      # Feldgrau / Panzer Grey
        "strength": 0.62,
        "sat_mult": 0.62,
        "contrast": 1.08,
        "camo": None,
        "flag_type": "deu",
        "roundel_type": "deu",
    },
    "GBR": {
        "tint": (156, 138, 92),      # British Khaki-Sand
        "strength": 0.56,
        "sat_mult": 0.92,
        "contrast": 1.04,
        "camo": "gbr_earth",
        "flag_type": "gbr",
        "roundel_type": "gbr",
    },
    "RUS": {
        "tint": (62, 114, 72),       # Eurasian Forest Green
        "strength": 0.64,
        "sat_mult": 1.02,
        "contrast": 1.06,
        "camo": None,
        "flag_type": "rus",
        "roundel_type": "rus",
    },
    "JPN": {
        "tint": (176, 138, 72),      # Imperial Mustard-Ochre
        "strength": 0.62,
        "sat_mult": 1.12,
        "contrast": 1.05,
        "camo": "jpn_tritone",
        "flag_type": "jpn",
        "roundel_type": "jpn",
    },
    "USA": {
        "tint": (96, 114, 78),       # Olive Drab
        "strength": 0.54,
        "sat_mult": 0.88,
        "contrast": 1.07,
        "camo": None,
        "flag_type": "usa",
        "roundel_type": "usa",
    },
    "FRA": {
        "tint": (78, 112, 158),      # Horizon Blue-Slate
        "strength": 0.64,
        "sat_mult": 1.05,
        "contrast": 1.04,
        "camo": "fra_stripe",
        "flag_type": "fra",
        "roundel_type": "fra",
    },
    "ITA": {
        "tint": (126, 146, 86),      # Grigio-Verde / Mediterranean Olive
        "strength": 0.58,
        "sat_mult": 1.08,
        "contrast": 1.04,
        "camo": "ita_mottle",
        "flag_type": "ita",
        "roundel_type": "ita",
    },
    "CHI": {
        "tint": (70, 96, 138),       # Imperial Prussian Blue-Grey + Gold Accent
        "strength": 0.62,
        "sat_mult": 1.04,
        "contrast": 1.08,
        "camo": "chi_gold",
        "flag_type": "chi",
        "roundel_type": "chi",
    },
}


def apply_livery_grading(img: Image.Image, profile: dict) -> Image.Image:
    """Material-selective livery grading preserving dark ink lines and bright highlights."""
    arr = np.asarray(img.convert("RGBA"), dtype=np.float32)
    rgb = arr[..., :3] / 255.0
    alpha = arr[..., 3:4]

    lum = 0.299 * rgb[..., 0:1] + 0.587 * rgb[..., 1:2] + 0.114 * rgb[..., 2:3]

    # Midtone weight: protects ink outlines (lum < 0.12) and bright speculars (lum > 0.90)
    mid_w = np.clip((lum - 0.10) / 0.22, 0.0, 1.0) * np.clip((0.94 - lum) / 0.22, 0.0, 1.0)

    # Adjust saturation slightly before applying target faction tint
    sat_mult = profile["sat_mult"]
    rgb_sat = np.clip(lum + (rgb - lum) * sat_mult, 0.0, 1.0)

    tint = np.array(profile["tint"], dtype=np.float32).reshape(1, 1, 3) / 255.0
    # Multiply-soft-light hybrid tint scaled by pixel luminance for natural shaded metal/cloth
    tinted = np.clip(tint * (0.45 + 1.15 * lum), 0.0, 1.0)

    strength = profile["strength"] * mid_w
    out = rgb_sat * (1.0 - strength) + tinted * strength

    # Optional subtle procedural 1935 camouflage pattern modulated onto midtones
    camo = profile.get("camo")
    if camo:
        h, w = arr.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        nx = xx / max(1.0, w)
        ny = yy / max(1.0, h)
        if camo == "jpn_tritone":
            wave = np.sin(nx * 19.0 + ny * 9.0) * np.cos(ny * 17.0 - nx * 7.0)
            mask = (wave > 0.28).astype(np.float32)[..., None] * mid_w * 0.34
            patch = np.array([0.46, 0.31, 0.18], dtype=np.float32).reshape(1, 1, 3) * (0.45 + 1.1 * lum)
            out = out * (1.0 - mask) + patch * mask
        elif camo == "fra_stripe":
            wave = np.sin((nx * 14.0 + ny * 14.0) + 0.6 * np.sin(nx * 24.0))
            mask = (wave > 0.35).astype(np.float32)[..., None] * mid_w * 0.26
            patch = np.array([0.44, 0.49, 0.32], dtype=np.float32).reshape(1, 1, 3) * (0.5 + 1.05 * lum)
            out = out * (1.0 - mask) + patch * mask
        elif camo == "ita_mottle":
            wave = np.sin(nx * 26.0) * np.sin(ny * 26.0) + 0.5 * np.cos((nx + ny) * 18.0)
            mask = (wave > 0.42).astype(np.float32)[..., None] * mid_w * 0.28
            patch = np.array([0.74, 0.58, 0.34], dtype=np.float32).reshape(1, 1, 3) * (0.45 + 1.05 * lum)
            out = out * (1.0 - mask) + patch * mask
        elif camo == "gbr_earth":
            wave = np.sin(nx * 12.0 - ny * 11.0)
            mask = (wave > 0.30).astype(np.float32)[..., None] * mid_w * 0.22
            patch = np.array([0.36, 0.42, 0.28], dtype=np.float32).reshape(1, 1, 3) * (0.45 + 1.05 * lum)
            out = out * (1.0 - mask) + patch * mask
        elif camo == "chi_gold":
            # Subtle imperial gold highlight sheen on upper-lit edges
            hi_w = np.clip((lum - 0.58) / 0.25, 0.0, 1.0) * np.clip((0.92 - lum) / 0.15, 0.0, 1.0) * 0.38
            gold = np.array([0.85, 0.66, 0.18], dtype=np.float32).reshape(1, 1, 3)
            out = out * (1.0 - hi_w) + gold * hi_w

    # Gentle S-curve contrast boost
    c = profile["contrast"]
    out = np.clip((out - 0.5) * c + 0.5, 0.0, 1.0)

    res = np.concatenate([out * 255.0, alpha], axis=-1).astype(np.uint8)
    return Image.fromarray(res, mode="RGBA")


def draw_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r_outer: float, r_inner: float, fill: Tuple[int, int, int, int]):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    draw.polygon(pts, fill=fill)


def make_roundel_badge(kind: str, size: int = 128) -> Image.Image:
    """Renders a crisp supersampled 1935 military roundel / tactical insignia."""
    s = size * 2
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pad = int(s * 0.08)
    cx = cy = s / 2.0
    r = s / 2.0 - pad

    # Subtle dark drop-shadow rim
    d.ellipse([pad - 4, pad - 2, s - pad + 4, s - pad + 6], fill=(15, 15, 15, 150))
    # Outer dark ink ring
    d.ellipse([pad, pad, s - pad, s - pad], fill=(22, 24, 28, 245))
    inner_p = pad + int(s * 0.05)

    if kind == "deu":
        # Feldgrau disc with white-gold-black Republican Reichswehr cross
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(72, 82, 94, 250))
        arm = int(r * 0.62)
        thick_w = int(r * 0.28)
        thick_b = int(r * 0.16)
        d.rectangle([cx - arm, cy - thick_w, cx + arm, cy + thick_w], fill=(245, 240, 224, 255))
        d.rectangle([cx - thick_w, cy - arm, cx + thick_w, cy + arm], fill=(245, 240, 224, 255))
        d.rectangle([cx - arm + 6, cy - thick_b, cx + arm - 6, cy + thick_b], fill=(24, 26, 30, 255))
        d.rectangle([cx - thick_b, cy - arm + 6, cx + thick_b, cy + arm - 6], fill=(24, 26, 30, 255))
        # Center gold dot
        gd = int(r * 0.14)
        d.ellipse([cx - gd, cy - gd, cx + gd, cy + gd], fill=(216, 168, 36, 255))
    elif kind == "gbr":
        # Classic RAF red-white-blue concentric roundel
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(29, 64, 138, 255))
        p2 = inner_p + int(r * 0.26)
        d.ellipse([p2, p2, s - p2, s - p2], fill=(246, 244, 236, 255))
        p3 = inner_p + int(r * 0.50)
        d.ellipse([p3, p3, s - p3, s - p3], fill=(198, 46, 46, 255))
    elif kind == "rus":
        # Eurasian green disc with bold white-blue-red chevron shield
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(38, 110, 68, 255))
        # Horizontal tricolor bar across center
        bh = int(r * 0.18)
        d.rectangle([inner_p + 10, cy - bh * 1.5, s - inner_p - 10, cy - bh * 0.5], fill=(245, 244, 238, 255))
        d.rectangle([inner_p + 10, cy - bh * 0.5, s - inner_p - 10, cy + bh * 0.5], fill=(36, 86, 168, 255))
        d.rectangle([inner_p + 10, cy + bh * 0.5, s - inner_p - 10, cy + bh * 1.5], fill=(196, 44, 44, 255))
        draw_star(d, cx, cy, r * 0.34, r * 0.14, (230, 186, 54, 255))
    elif kind == "jpn":
        # Crisp pearl-white disc with vermilion Imperial sun
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(245, 241, 230, 255))
        p2 = inner_p + int(r * 0.24)
        d.ellipse([p2, p2, s - p2, s - p2], fill=(208, 42, 34, 255))
    elif kind == "usa":
        # Navy circle with bold crisp white 5-point star + crimson center dot
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(26, 68, 132, 255))
        draw_star(d, cx, cy, r * 0.72, r * 0.30, (248, 248, 244, 255))
        cd = int(r * 0.16)
        d.ellipse([cx - cd, cy - cd, cx + cd, cy + cd], fill=(204, 46, 46, 255))
    elif kind == "fra":
        # French Armée de l'Air tricolor cockade (red outer, white mid, blue center)
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(198, 44, 44, 255))
        p2 = inner_p + int(r * 0.26)
        d.ellipse([p2, p2, s - p2, s - p2], fill=(246, 245, 240, 255))
        p3 = inner_p + int(r * 0.52)
        d.ellipse([p3, p3, s - p3, s - p3], fill=(42, 92, 196, 255))
    elif kind == "ita":
        # Italian Treaty of Rome: green-white-red tricolor ring + gold imperial center
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(64, 138, 44, 255))
        p2 = inner_p + int(r * 0.22)
        d.ellipse([p2, p2, s - p2, s - p2], fill=(246, 244, 236, 255))
        p3 = inner_p + int(r * 0.44)
        d.ellipse([p3, p3, s - p3, s - p3], fill=(192, 42, 42, 255))
        p4 = inner_p + int(r * 0.64)
        d.ellipse([p4, p4, s - p4, s - p4], fill=(224, 178, 44, 255))
    elif kind == "chi":
        # Chinese Empire: Prussian blue circle with radiant Imperial gold 8-point emblem
        d.ellipse([inner_p, inner_p, s - inner_p, s - inner_p], fill=(32, 68, 146, 255))
        pts = []
        for i in range(16):
            ang = -math.pi / 2 + i * math.pi / 8
            rr = r * 0.72 if i % 2 == 0 else r * 0.36
            pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
        d.polygon(pts, fill=(228, 176, 36, 255))
        cd = int(r * 0.22)
        d.ellipse([cx - cd, cy - cd, cx + cd, cy + cd], fill=(184, 38, 34, 255))

    return im.resize((size, size), Image.Resampling.LANCZOS)


def make_flag_banner(kind: str, w: int = 128, h: int = 176) -> Image.Image:
    """Renders a supersampled 1935 hoisted flagpole with waving national pennant for buildings."""
    sw, sh = w * 2, h * 2
    im = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    pole_x = int(sw * 0.16)
    pole_top = int(sh * 0.08)
    pole_bot = int(sh * 0.94)

    # Pole shadow + dark metallic pole + finial orb
    d.line([(pole_x + 4, pole_top + 4), (pole_x + 4, pole_bot)], fill=(15, 15, 15, 130), width=10)
    d.line([(pole_x, pole_top), (pole_x, pole_bot)], fill=(48, 52, 58, 255), width=9)
    d.line([(pole_x - 2, pole_top), (pole_x - 2, pole_bot)], fill=(130, 136, 145, 220), width=3)
    d.ellipse([pole_x - 9, pole_top - 12, pole_x + 9, pole_top + 6], fill=(214, 172, 48, 255), outline=(25, 25, 25, 255), width=3)

    fx0 = pole_x + 5
    fy0 = pole_top + 10
    fw = int(sw * 0.74)
    fh = int(sh * 0.44)

    # Flag shadow
    d.rectangle([fx0 + 4, fy0 + 6, fx0 + fw + 4, fy0 + fh + 6], fill=(10, 10, 10, 115))

    if kind == "deu":
        # Black-Red-Gold Republican Reichswehr banner with central badge
        t = fh // 3
        d.rectangle([fx0, fy0, fx0 + fw, fy0 + t], fill=(28, 30, 34, 255))
        d.rectangle([fx0, fy0 + t, fx0 + fw, fy0 + 2 * t], fill=(196, 38, 38, 255))
        d.rectangle([fx0, fy0 + 2 * t, fx0 + fw, fy0 + fh], fill=(224, 176, 36, 255))
    elif kind == "gbr":
        # Crimson-blue-white Union-style Imperial command banner
        d.rectangle([fx0, fy0, fx0 + fw, fy0 + fh], fill=(26, 62, 138, 255))
        d.line([(fx0, fy0), (fx0 + fw, fy0 + fh)], fill=(246, 244, 236, 255), width=20)
        d.line([(fx0 + fw, fy0), (fx0, fy0 + fh)], fill=(246, 244, 236, 255), width=20)
        d.line([(fx0, fy0), (fx0 + fw, fy0 + fh)], fill=(198, 42, 42, 255), width=8)
        d.line([(fx0 + fw, fy0), (fx0, fy0 + fh)], fill=(198, 42, 42, 255), width=8)
        d.rectangle([fx0, fy0 + fh // 2 - 14, fx0 + fw, fy0 + fh // 2 + 14], fill=(246, 244, 236, 255))
        d.rectangle([fx0 + fw // 2 - 14, fy0, fx0 + fw // 2 + 14, fy0 + fh], fill=(246, 244, 236, 255))
        d.rectangle([fx0, fy0 + fh // 2 - 8, fx0 + fw, fy0 + fh // 2 + 8], fill=(198, 42, 42, 255))
        d.rectangle([fx0 + fw // 2 - 8, fy0, fx0 + fw // 2 + 8, fy0 + fh], fill=(198, 42, 42, 255))
    elif kind == "rus":
        # Eurasian Union green-gold-tricolor command banner
        t = fh // 3
        d.rectangle([fx0, fy0, fx0 + fw, fy0 + t], fill=(246, 244, 236, 255))
        d.rectangle([fx0, fy0 + t, fx0 + fw, fy0 + 2 * t], fill=(34, 88, 174, 255))
        d.rectangle([fx0, fy0 + 2 * t, fx0 + fw, fy0 + fh], fill=(196, 44, 44, 255))
        # Eurasian green hoist canton
        d.rectangle([fx0, fy0, fx0 + int(fw * 0.36), fy0 + fh], fill=(34, 114, 68, 255))
        draw_star(d, fx0 + fw * 0.18, fy0 + fh * 0.5, fh * 0.24, fh * 0.10, (232, 188, 52, 255))
    elif kind == "jpn":
        # Imperial Sun banner
        d.rectangle([fx0, fy0, fx0 + fw, fy0 + fh], fill=(248, 244, 234, 255))
        cx, cy = fx0 + fw * 0.48, fy0 + fh * 0.50
        for a in range(0, 360, 30):
            rad = math.radians(a)
            rad2 = math.radians(a + 12)
            d.polygon([
                (cx, cy),
                (cx + fw * 0.9 * math.cos(rad), cy + fw * 0.9 * math.sin(rad)),
                (cx + fw * 0.9 * math.cos(rad2), cy + fw * 0.9 * math.sin(rad2)),
            ], fill=(208, 44, 34, 255))
        # Clip rays cleanly inside flag box via mask
        r_sun = int(fh * 0.28)
        d.ellipse([cx - r_sun, cy - r_sun, cx + r_sun, cy + r_sun], fill=(208, 44, 34, 255))
        # Clear outside flag box
        d.rectangle([0, 0, sw, fy0 - 1], fill=(0, 0, 0, 0))
        d.rectangle([0, fy0 + fh + 1, sw, sh], fill=(0, 0, 0, 0))
        d.rectangle([fx0 + fw + 1, 0, sw, sh], fill=(0, 0, 0, 0))
        # Redraw pole cleanly
        d.line([(pole_x, pole_top), (pole_x, pole_bot)], fill=(48, 52, 58, 255), width=9)
        d.ellipse([pole_x - 9, pole_top - 12, pole_x + 9, pole_top + 6], fill=(214, 172, 48, 255), outline=(25, 25, 25, 255), width=3)
    elif kind == "usa":
        # Stars & Stripes banner
        stripes = 7
        sh_s = fh / stripes
        for i in range(stripes):
            col = (196, 44, 44, 255) if i % 2 == 0 else (246, 244, 236, 255)
            d.rectangle([fx0, int(fy0 + i * sh_s), fx0 + fw, int(fy0 + (i + 1) * sh_s)], fill=col)
        cw, ch = int(fw * 0.44), int(fh * 0.56)
        d.rectangle([fx0, fy0, fx0 + cw, fy0 + ch], fill=(24, 62, 130, 255))
        draw_star(d, fx0 + cw * 0.5, fy0 + ch * 0.5, ch * 0.34, ch * 0.14, (248, 248, 244, 255))
    elif kind == "fra":
        # Vertical French tricolor
        t = fw // 3
        d.rectangle([fx0, fy0, fx0 + t, fy0 + fh], fill=(34, 82, 186, 255))
        d.rectangle([fx0 + t, fy0, fx0 + 2 * t, fy0 + fh], fill=(246, 245, 240, 255))
        d.rectangle([fx0 + 2 * t, fy0, fx0 + fw, fy0 + fh], fill=(198, 44, 44, 255))
    elif kind == "ita":
        # Vertical Italian tricolor + gold Roman shield center
        t = fw // 3
        d.rectangle([fx0, fy0, fx0 + t, fy0 + fh], fill=(56, 136, 44, 255))
        d.rectangle([fx0 + t, fy0, fx0 + 2 * t, fy0 + fh], fill=(246, 244, 236, 255))
        d.rectangle([fx0 + 2 * t, fy0, fx0 + fw, fy0 + fh], fill=(194, 42, 42, 255))
        cx, cy = fx0 + fw * 0.5, fy0 + fh * 0.5
        sr = int(fh * 0.22)
        d.rectangle([cx - sr, cy - sr, cx + sr, cy + sr], fill=(218, 172, 38, 255), outline=(42, 32, 14, 255), width=3)
    elif kind == "chi":
        # Chinese Empire Prussian blue & imperial gold dragon banner
        d.rectangle([fx0, fy0, fx0 + fw, fy0 + fh], fill=(224, 174, 34, 255))
        d.rectangle([fx0, fy0, fx0 + int(fw * 0.42), fy0 + int(fh * 0.54)], fill=(28, 66, 144, 255))
        draw_star(d, fx0 + fw * 0.21, fy0 + fh * 0.27, fh * 0.18, fh * 0.08, (246, 244, 236, 255))
        # Crimson Imperial border bar
        d.rectangle([fx0 + int(fw * 0.42), fy0 + int(fh * 0.68), fx0 + fw, fy0 + fh], fill=(184, 38, 34, 255))

    # Crisp dark ink outline around the flag cloth
    d.rectangle([fx0, fy0, fx0 + fw, fy0 + fh], outline=(24, 24, 24, 245), width=4)

    return im.resize((w, h), Image.Resampling.LANCZOS)


def trim_and_resize(img: Image.Image, max_edge: int) -> Image.Image:
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    w, h = img.size
    scale = min(max_edge / max(1, w), max_edge / max(1, h), 1.0)
    nw = max(1, int(round(w * scale)))
    nh = max(1, int(round(h * scale)))
    if nw != w or nh != h:
        img = img.resize((nw, nh), Image.Resampling.LANCZOS)
    return img


def build_stage1():
    """Generates all 96 Stage 1 faction sprites into public/sprites/factions/<id>/*.webp."""
    total_written = 0
    total_bytes = 0

    for fac_id, profile in FACTION_PROFILES.items():
        out_dir = PUBLIC_FACTIONS_DIR / fac_id.lower()
        out_dir.mkdir(parents=True, exist_ok=True)
        roundel_unit = make_roundel_badge(profile["roundel_type"], size=58)
        flag_bld = make_flag_banner(profile["flag_type"], w=78, h=110)

        # Units (6)
        for slug in UNIT_SLUGS:
            src_path = HIGH_RES_DIR / "units" / f"unit_{slug}_transparent_2k.png"
            if not src_path.exists():
                raise FileNotFoundError(f"Missing universal 2K master: {src_path}")
            base = Image.open(src_path).convert("RGBA")
            graded = apply_livery_grading(base, profile)
            sprite = trim_and_resize(graded, max_edge=384)

            # Composite painted military roundel cleanly into upper-right quadrant
            sw, sh = sprite.size
            pad_w, pad_h = max(sw, 180), max(sh, 180)
            canvas = Image.new("RGBA", (pad_w, pad_h), (0, 0, 0, 0))
            ox = (pad_w - sw) // 2
            oy = (pad_h - sh) // 2
            canvas.alpha_composite(sprite, (ox, oy))
            rx = max(4, ox + sw - roundel_unit.width - 8)
            ry = max(4, oy + 6)
            canvas.alpha_composite(roundel_unit, (rx, ry))

            final_sprite = trim_and_resize(canvas, max_edge=384)
            out_path = out_dir / f"unit_{slug}.webp"
            final_sprite.save(out_path, format="WEBP", quality=90, method=5)
            total_written += 1
            total_bytes += out_path.stat().st_size

        # Buildings (6)
        for slug in BLD_SLUGS:
            src_path = HIGH_RES_DIR / "buildings" / f"bld_{slug}_transparent_2k.png"
            if not src_path.exists():
                raise FileNotFoundError(f"Missing universal 2K master: {src_path}")
            base = Image.open(src_path).convert("RGBA")
            graded = apply_livery_grading(base, profile)
            sprite = trim_and_resize(graded, max_edge=460)

            # Plant faction flagpole banner solidly onto the building's roof/parapet
            sw, sh = sprite.size
            extra_top = 18
            canvas = Image.new("RGBA", (sw + 24, sh + extra_top), (0, 0, 0, 0))
            canvas.alpha_composite(sprite, (12, extra_top))
            # Find highest opaque pixel along x ~ 62% of sprite width so pole plants into masonry
            arr_s = np.asarray(sprite)
            col_x = min(sw - 1, max(0, int(sw * 0.62)))
            opaque_ys = np.where(arr_s[:, col_x, 3] > 180)[0]
            roof_y = int(opaque_ys[0]) if len(opaque_ys) > 0 else int(sh * 0.35)
            fx = max(6, min(canvas.width - flag_bld.width - 4, 12 + col_x - int(flag_bld.width * 0.16)))
            fy = max(2, extra_top + roof_y - flag_bld.height + 24)
            canvas.alpha_composite(flag_bld, (fx, fy))

            final_sprite = trim_and_resize(canvas, max_edge=512)
            out_path = out_dir / f"bld_{slug}.webp"
            final_sprite.save(out_path, format="WEBP", quality=90, method=5)
            total_written += 1
            total_bytes += out_path.stat().st_size

        print(f"[Stage 1] Built 12 sprites for {fac_id} -> {out_dir}")

    print(f"DONE: {total_written} Stage 1 faction sprites generated ({total_bytes / (1024 * 1024):.2f} MB total).")


def remove_white_bg_floodfill(img: Image.Image, thresh: int = 238, soft: int = 28) -> Image.Image:
    """Zero-halo BFS edge flood-fill background removal for studio #FFFFFF AI art."""
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    h, w = arr.shape[:2]
    r, g, b = arr[..., 0].astype(np.int16), arr[..., 1].astype(np.int16), arr[..., 2].astype(np.int16)

    # Candidate background pixels: bright and low-chroma near white
    bright = (r >= thresh - soft) & (g >= thresh - soft) & (b >= thresh - soft)
    maxc = np.maximum(np.maximum(r, g), b)
    minc = np.minimum(np.minimum(r, g), b)
    low_sat = (maxc - minc) <= 28
    is_bg_cand = bright & low_sat

    visited = np.zeros((h, w), dtype=bool)
    q: deque = deque()
    for x in range(w):
        if is_bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Feather 1-2px fringe pixels bordering background to eliminate white halo
    alpha_img = Image.fromarray(alpha, mode="L")
    eroded = alpha_img.filter(ImageFilter.MinFilter(3))
    blurred = eroded.filter(ImageFilter.GaussianBlur(radius=0.8))
    alpha_clean = np.minimum(alpha, np.array(blurred, dtype=np.uint8))

    out = arr.copy()
    out[..., 3] = alpha_clean
    return Image.fromarray(out, mode="RGBA")


def process_stage2_wave(faction_id: str, input_dir: Path, out_2k_dir: Path):
    """
    Processes 12 Stage 2 bespoke AI images for one Great Power:
      - Writes 2048x2048 2K transparent PNG masters to out_2k_dir
      - Overwrites public/sprites/factions/<id>/*.webp with crisp high-DPI runtime sprites
    """
    fac = faction_id.upper()
    if fac not in FACTION_PROFILES:
        raise ValueError(f"Unknown Great Power ID: {fac}")

    out_2k_dir.mkdir(parents=True, exist_ok=True)
    out_webp_dir = PUBLIC_FACTIONS_DIR / fac.lower()
    out_webp_dir.mkdir(parents=True, exist_ok=True)

    expected = [
        *[("unit", s, 384) for s in UNIT_SLUGS],
        *[("bld", s, 512) for s in BLD_SLUGS],
    ]
    processed = 0

    for prefix, slug, max_edge in expected:
        stem = f"{prefix}_{slug}"
        matches = sorted(
            [p for p in input_dir.iterdir() if p.is_file() and stem in p.stem.lower() and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")]
        )
        if not matches:
            print(f"[WARN] Missing input image for {fac} {stem} in {input_dir}")
            continue
        src = Image.open(matches[0]).convert("RGB")
        # Upscale to true 2K (2048x2048) with Lanczos + crisp UnsharpMask
        up2k = src.resize((2048, 2048), Image.Resampling.LANCZOS).filter(
            ImageFilter.UnsharpMask(radius=1.2, percent=95, threshold=3)
        )
        cutout_2k = remove_white_bg_floodfill(up2k)
        master_path = out_2k_dir / f"{fac.lower()}_{stem}_transparent_2k.png"
        cutout_2k.save(master_path, format="PNG", optimize=True)

        # Export trimmed runtime WebP sprite
        runtime_sprite = trim_and_resize(cutout_2k, max_edge=max_edge)
        webp_path = out_webp_dir / f"{stem}.webp"
        runtime_sprite.save(webp_path, format="WEBP", quality=92, method=6)
        processed += 1
        print(f"[Stage 2 {fac}] {stem}: 2K master -> {master_path.name} | runtime -> {webp_path.name} ({webp_path.stat().st_size // 1024} KB)")

    print(f"DONE: Processed {processed}/12 Stage 2 assets for {fac}.")


def main():
    parser = argparse.ArgumentParser(description="FuyukiVerse 1935 Faction Sprite Pipeline")
    parser.add_argument("--stage1", action="store_true", help="Build all 96 Stage 1 stylized faction sprites")
    parser.add_argument("--process-wave", metavar="FACTION_ID", help="Process 12 Stage 2 bespoke AI images for one Great Power")
    parser.add_argument("--input-dir", type=Path, help="Input directory containing raw Stage 2 images")
    parser.add_argument("--out-2k-dir", type=Path, help="Output directory for 2048x2048 transparent PNG masters")
    args = parser.parse_args()

    if args.stage1:
        build_stage1()
    elif args.process_wave:
        if not args.input_dir or not args.out_2k_dir:
            parser.error("--process-wave requires --input-dir and --out-2k-dir")
        process_stage2_wave(args.process_wave, args.input_dir, args.out_2k_dir)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
