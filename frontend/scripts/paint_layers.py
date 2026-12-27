#!/usr/bin/env python3
"""Builds the paint layer for every Paint Shop vehicle photo.

A paint layer is the white body's shading in grey, with everything that is not painted
bodywork (glass, lamps, wheels, wood, the lit kitchen) made transparent. The app draws
color x shading over the photo, so one white-on-black photo can be shown in any color.

Adding a vehicle: put a 3:2 white-on-black photo in public/trucks, add it to TRUCK_MODELS
in src/pages/PaintShop.jsx, then run

    python3 scripts/paint_layers.py --sheet /tmp/check.jpg new_vehicle_id

and look at the sheet (left: what is left unpainted, in magenta; then three colors).
Fix stray paint with a few shapes in scripts/paint_layers.json and run it again.

Needs: pip install numpy opencv-python-headless pillow
"""
import argparse
import json
import os
import re

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
FRONTEND = os.path.dirname(HERE)
PUBLIC = os.path.join(FRONTEND, "public")
OUT_DIR = os.path.join(PUBLIC, "trucks", "paint")

DEFAULTS = dict(
    w_lo=0.035, w_hi=0.080,   # how much more orange than the body a pixel may be (lamp light, wood)
    s_hi=0.55,                # stronger color than this is a lamp or a sign, never white paint
    v_lo=0.13, v_hi=0.26,     # darker than this is glass, tyres and shadow, never paint
    min_part=0.006,           # drop loose pieces smaller than this share of the main body
    wheels=True,              # drop round loose pieces low in the picture: hubcaps and rims
    floor=None,               # nothing below this line (percent from the top) is paint: floor glow
    # Shapes, in percent of the picture: ["rect", x0, y0, x1, y1], ["ellipse", cx, cy, rx, ry],
    # ["poly", [[x, y], ...]] or ["fill", x, y, tolerance] (flood fill from one point).
    exclude=[], include=[],
)
TWEAKS = json.load(open(os.path.join(HERE, "paint_layers.json")))


def vehicles():
    """Vehicle id -> photo path, read from the Paint Shop so there is one list to keep."""
    source = open(os.path.join(FRONTEND, "src", "pages", "PaintShop.jsx")).read()
    block = re.search(r"const TRUCK_MODELS = \{([\s\S]*?)\n\};", source).group(1)
    return dict(re.findall(r'id:\s*"([^"]+)"[\s\S]*?photo:\s*"([^"]+)"', block))


def smooth(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def shapes_mask(shapes, h, w, img8):
    mask = np.zeros((h, w), np.uint8)
    for shape in shapes:
        kind = shape[0]
        if kind == "poly":
            points = np.array([[round(x * w / 100), round(y * h / 100)] for x, y in shape[1]], np.int32)
            cv2.fillPoly(mask, [points], 255)
        elif kind == "fill":
            tol = int(shape[3]) if len(shape) > 3 else 6
            filled = np.zeros((h + 2, w + 2), np.uint8)
            seed = (round(shape[1] * w / 100), round(shape[2] * h / 100))
            cv2.floodFill(img8.copy(), filled, seed, 0, (tol,) * 3, (tol,) * 3, 4 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
            mask |= cv2.dilate(filled[1:-1, 1:-1], np.ones((2 * max(1, round(w / 768)) + 1,) * 2, np.uint8))
        elif kind == "rect":
            _, x0, y0, x1, y1 = shape
            cv2.rectangle(mask, (round(x0 * w / 100), round(y0 * h / 100)), (round(x1 * w / 100), round(y1 * h / 100)), 255, -1)
        elif kind == "ellipse":
            _, cx, cy, rx, ry = shape
            cv2.ellipse(mask, (round(cx * w / 100), round(cy * h / 100)), (max(1, round(rx * w / 100)), max(1, round(ry * h / 100))), 0, 0, 360, 255, -1)
        else:
            raise ValueError(f"unknown shape {kind}")
    return mask > 0


def build(photo, cfg):
    """Returns the photo, the paint mask and the grey shading, all as 0..1 arrays."""
    img = np.asarray(Image.open(os.path.join(PUBLIC, photo.lstrip("/"))).convert("RGB")).astype(np.float32) / 255.0
    h, w = img.shape[:2]
    px = max(1, round(w / 768))                      # one "pixel" of the smaller photos
    soft = cv2.GaussianBlur(img, (0, 0), 1.2 * px)   # steadier color, less compression noise
    v = soft.max(axis=2)
    total = soft.sum(axis=2) + 1e-4
    rc, bc = soft[..., 0] / total, soft[..., 2] / total
    lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)

    # The body's own tint: the usual tint of bright pixels that are not lamp-lit orange.
    bright = (v > 0.5) & ((rc - bc) < 0.11)
    warm = (rc - bc) - float(np.median(rc[bright]) - np.median(bc[bright]))
    sat = (v - soft.min(axis=2)) / (v + 1e-4)
    body_tint = (1 - smooth(warm, cfg["w_lo"], cfg["w_hi"])) * (1 - smooth(sat, cfg["s_hi"], cfg["s_hi"] + 0.15))
    a = body_tint * smooth(v, cfg["v_lo"], cfg["v_hi"])

    img8 = cv2.GaussianBlur((img * 255).astype(np.uint8), (0, 0), 0.8 * px)
    cut = shapes_mask(cfg["exclude"], h, w, img8)
    if cfg["floor"]:
        cut[round(cfg["floor"] * h / 100):] = True

    core = (a > 0.5).astype(np.uint8)
    core = cv2.morphologyEx(core, cv2.MORPH_OPEN, np.ones((2 * px + 1, 2 * px + 1), np.uint8))
    core[cut] = 0
    _, labels, stats, centres = cv2.connectedComponentsWithStats(core, 8)
    areas = stats[1:, cv2.CC_STAT_AREA]
    keep = np.zeros_like(core, bool)
    for i, area in enumerate(areas, start=1):
        if area < cfg["min_part"] * areas.max():
            continue
        bw, bh = stats[i, cv2.CC_STAT_WIDTH], stats[i, cv2.CC_STAT_HEIGHT]
        round_and_low = (0.7 <= bw / bh <= 1.45 and area / (bw * bh) >= 0.38
                         and centres[i][1] / h >= 0.55 and 0.015 <= max(bw, bh) / w <= 0.13)
        if cfg["wheels"] and round_and_low and area < 0.2 * areas.max():
            continue
        keep |= labels == i
    if cfg["include"]:
        keep |= shapes_mask(cfg["include"], h, w, img8) & (v > cfg["v_lo"])

    # Soft edge: keep the smooth value near kept bodywork, and paint right up to (and just past)
    # the outline so no white rim shows. Past the outline the shading is dark, so nothing spills.
    near = cv2.dilate(keep.astype(np.uint8), np.ones((4 * px + 1, 4 * px + 1), np.uint8)) > 0
    alpha = np.where(near, a, 0.0)
    alpha[keep] = np.maximum(alpha[keep], 0.9)
    alpha[near & ~keep & (body_tint > 0.5) & (v < 0.55)] = 1.0
    alpha[cut] = 0
    alpha = cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), 0.6 * px)

    white = float(np.percentile(lum[alpha > 0.9], 96)) if (alpha > 0.9).any() else 1.0
    return img, alpha, np.clip(lum / white, 0, 1)


def sheen(hexcolor):
    """Gloss added on dark paints so a black truck keeps its shape. Mirrors paintSheen() in the app."""
    r, g, b = (int(hexcolor[i:i + 2], 16) / 255.0 for i in (1, 3, 5))
    return round(0.16 * (1 - (0.2126 * r + 0.7152 * g + 0.0722 * b)) ** 2, 3)


def composite(img, alpha, shade, hexcolor):
    """The picture as the app draws it: color x shading over the photo, plus the gloss."""
    color = np.array([int(hexcolor[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255.0
    a3, s3 = alpha[..., None], shade[..., None]
    out = img * (1 - a3) + (color * s3) * a3
    return np.clip(out + a3 * sheen(hexcolor) * s3 * (1 - out), 0, 1)


def save_layer(alpha, shade, path):
    rgba = np.dstack([np.repeat((shade * (alpha > 0))[..., None], 3, 2), alpha])
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA").save(path, "WEBP", quality=80, method=6, alpha_quality=100)


def check_sheet(built, path, colors=("#EC5B13", "#24466F", "#16191B"), cell=640):
    rows = cell * 2 // 3
    sheet = Image.new("RGB", ((len(colors) + 1) * cell, len(built) * rows))
    draw = ImageDraw.Draw(sheet)
    for row, (name, (img, alpha, shade)) in enumerate(built.items()):
        left_alone = img * 0.35 + np.array([0.55, 0.0, 0.45], np.float32) * 0.65
        cells = [img * alpha[..., None] + left_alone * (1 - alpha[..., None])]
        cells += [composite(img, alpha, shade, color) for color in colors]
        for col, picture in enumerate(cells):
            tile = Image.fromarray((picture * 255).astype(np.uint8)).resize((cell, rows), Image.LANCZOS)
            sheet.paste(tile, (col * cell, row * rows))
        draw.text((6, row * rows + 4), name, fill=(255, 220, 0))
    sheet.save(path, quality=90)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("names", nargs="*", help="vehicle ids (default: all)")
    parser.add_argument("--sheet", help="also write a check sheet (JPEG) of these vehicles")
    args = parser.parse_args()
    photos = vehicles()
    os.makedirs(OUT_DIR, exist_ok=True)
    built = {}
    for name in args.names or photos:
        built[name] = build(photos[name], {**DEFAULTS, **TWEAKS.get(name, {})})
        path = os.path.join(OUT_DIR, f"{name}.webp")
        save_layer(built[name][1], built[name][2], path)
        print(f"{name}: {os.path.getsize(path):,} bytes, paint covers {(built[name][1] > 0.5).mean() * 100:.1f}% of the picture")
    if args.sheet:
        check_sheet(built, args.sheet)
        print("check sheet:", args.sheet)
