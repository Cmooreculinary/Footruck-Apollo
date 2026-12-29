"""Make the "window closed" picture of every vehicle that has a serving window.

    pip install pillow numpy scipy
    python scripts/closed_windows.py

Reads frontend/public/trucks (photos) and frontend/public/trucks/paint (grey shading of the
bodywork), fills each window and its raised flap with the body around it, and draws the seam of
the shut hatch. Writes trucks/closed/<id>.webp and trucks/closed/paint/<id>.webp.

All positions are in a 768 x 512 picture.
  fill:  areas replaced by blending the bodywork just above into the bodywork just below
  tips:  ends of a raised flap that cross a dark frame, so nothing is evened out
  shut:  open sides between posts, filled from the counter front below, darker under the roof
  outside: where only the raised flap was, past the end of the body
  seams: outlines of the shut hatches
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_dilation, gaussian_filter1d, uniform_filter1d

TRUCKS = Path(__file__).resolve().parent.parent / "frontend" / "public" / "trucks"

VEHICLES = {
    "truck_01": {
        "fill": [[(122, 135), (384, 135), (384, 160), (466, 160), (466, 285), (106, 285), (106, 135)]],
        "seams": [[(152, 148), (364, 148), (364, 278), (152, 278)], [(375, 165), (459, 165), (459, 278), (375, 278)]],
    },
    "truck_02": {
        "fill": [[(334, 147), (610, 152), (644, 164), (644, 177), (606, 184), (604, 287), (324, 287), (324, 147)]],
        "seams": [[(350, 153), (598, 158), (598, 282), (350, 282)]],
    },
    "truck_03": {
        "fill": [[(326, 142), (408, 134), (652, 142), (652, 154), (594, 160), (594, 279), (326, 279)]],
        "seams": [[(344, 146), (581, 150), (581, 273), (344, 275)]],
    },
    "truck_04": {
        "fill": [[(366, 107), (662, 107), (662, 124), (656, 140), (656, 288), (366, 288)]],
        "seams": [[(376, 114), (645, 114), (645, 261), (376, 261)]],
    },
    "truck_05": {
        "fill": [[(370, 128), (417, 114), (690, 121), (690, 132), (640, 140), (632, 200), (628, 258), (640, 264),
                  (640, 275), (612, 316), (370, 316)]],
        "outside": [(648, 116), (662, 128), (673, 142), (700, 142), (700, 110)],
        "seams": [[(384, 136), (606, 140), (606, 268), (384, 266)]],
    },
    "truck_06": {
        "shut": [[(246, 104), (562, 131), (566, 334), (242, 334)], [(156, 119), (239, 107), (239, 274), (152, 274)]],
        "seams": [[(250, 128), (560, 140), (560, 284), (250, 288)]],
    },
    "concession_trailer": {
        "fill": [[(184, 160), (300, 157), (430, 151), (493, 152), (493, 290), (488, 322), (240, 322), (232, 284),
                  (232, 274), (242, 240), (242, 180), (184, 175)]],
        "seams": [[(261, 164), (484, 158), (484, 282), (261, 284)]],
    },
    "container_20ft": {
        "ribbed": True,
        "fill": [[(296, 151), (388, 149), (668, 172), (668, 188), (608, 190), (608, 345), (296, 345)]],
        "outside": [(628, 160), (680, 160), (680, 195), (628, 195)],
        "seams": [[(302, 158), (582, 178), (582, 290), (302, 294)]],
    },
    "container_40ft": {
        "ribbed": True,
        "fill": [[(218, 166), (290, 166), (697, 195), (697, 210), (648, 212), (648, 316), (218, 350)]],
        "outside": [(649, 185), (710, 185), (710, 220), (649, 220)],
        "seams": [[(226, 174), (386, 185), (386, 284), (226, 288)], [(402, 187), (520, 195), (520, 281), (402, 284)],
                  [(534, 196), (626, 202), (626, 278), (534, 280)]],
    },
    "electric_kitchen_van": {
        "fill": [[(405, 180), (430, 179), (603, 192), (603, 204), (588, 224), (582, 268), (405, 268)]],
        "seams": [[(412, 185), (576, 196), (576, 265), (412, 265)]],
    },
    "euro_street_trailer": {
        "fill": [[(355, 134), (430, 134), (600, 150), (622, 153), (622, 256),
                  (610, 320), (372, 320), (372, 250), (362, 170), (355, 148)],
                 [(618, 150), (686, 156), (686, 169), (634, 175), (618, 175)], [(616, 256), (642, 258), (642, 273), (616, 278)]],
        "outside": [(612, 141), (622, 152), (628, 164), (632, 178), (640, 194), (700, 194), (700, 138)],
        "seams": [[(376, 146), (612, 160), (612, 267), (382, 270)]],
    },
    "taqueria_trailer": {
        "fill": [[(92, 162), (150, 145), (340, 139), (484, 128), (484, 290), (474, 322), (222, 322), (204, 288),
                  (204, 278), (206, 262), (200, 176), (170, 184), (92, 178)]],
        "outside": [(80, 150), (176, 150), (176, 190), (80, 190)],
        "seams": [[(222, 154), (477, 140), (477, 284), (222, 286)]],
    },
    "kei_kitchen_car": {
        "fill": [[(401, 133), (480, 132), (642, 147), (642, 159), (576, 168), (566, 215), (580, 260), (580, 273),
                  (558, 300), (401, 300)]],
        "outside": [(567, 135), (660, 135), (660, 285), (567, 285)],
        "seams": [[(406, 139), (557, 151), (557, 271), (406, 273)]],
    },
    "three_wheel_micro_truck": {
        "fill": [], "seams": [[(385, 158), (543, 166), (543, 306), (385, 312)]],
        "roof": {
            "clear": [(370, 134), (462, 96), (640, 112), (640, 132), (578, 172), (557, 190), (520, 154), (376, 150)],
            "body": [(371, 138), (440, 141), (514, 147), (534, 153), (547, 164), (554, 182), (554, 311), (380, 318)],
            "sample": (366, 160),
        },
    },
    "food_trike": {
        "fill": [[(393, 127), (440, 123), (480, 123), (652, 137), (652, 150), (578, 158), (568, 206), (560, 257), (393, 257)]],
        "outside": [(566, 128), (670, 128), (670, 216), (566, 216)],
        "seams": [[(398, 134), (556, 146), (556, 251), (398, 251)]],
    },
    "food_cart": {
        "shut": [[(337, 168), (523, 176), (523, 277), (337, 279)], [(270, 174), (326, 168), (326, 277), (268, 277)]],
        "seams": [],
    },
    "solar_ecargo_cart": {
        "shut": [[(387, 154), (535, 157), (535, 259), (387, 259)], [(322, 162), (377, 154), (377, 258), (320, 258)]],
        "seams": [],
    },
    "open_kiosk": {
        "shut": [[(312, 172), (586, 186), (586, 301), (312, 303)], [(188, 194), (296, 176), (296, 303), (186, 303)]],
        "seams": [],
    },
    "prefab_kiosk_pod": {
        "fill": [[(314, 161), (390, 158), (614, 176), (614, 189), (558, 194), (548, 240), (540, 280), (550, 286),
                  (550, 295), (532, 334), (314, 334)]],
        "outside": [(564, 165), (630, 165), (630, 196), (564, 196)],
        "seams": [[(322, 167), (530, 181), (530, 290), (322, 292)]],
    },
    "event_pod": {
        "fill": [[(334, 151), (420, 144), (588, 157), (588, 180), (582, 290), (562, 330), (334, 330)]],
        "tips": [[(588, 156), (657, 161), (657, 177), (588, 181)]],
        "outside": [(628, 156), (670, 156), (670, 182), (628, 182)],
        "seams": [[(341, 156), (561, 170), (561, 288), (341, 291)]],
    },
}


def scaled(points, k):
    return [(x * k, y * k) for x, y in points]


def coverage(size, polygon, blur=0.0):
    """How much of each pixel a polygon covers, 0 to 1, with smooth edges."""
    big = Image.new("L", (size[0] * 2, size[1] * 2))
    ImageDraw.Draw(big).polygon(scaled(polygon, 2), fill=255)
    small = big.resize(size, Image.BOX)
    return np.asarray(small.filter(ImageFilter.GaussianBlur(blur)) if blur else small, float) / 255


def runs(column):
    """(first, last) of every unbroken run of True."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], column.view(np.int8), [0]])))
    return zip(edges[::2], edges[1::2] - 1)


def is_body(colors):
    return colors[:, :3].max(axis=1) > 45


def steady(profile, width):
    """Even out a row of colors along the vehicle without mixing in the dark behind it."""
    solid = is_body(profile).astype(float)
    weight = gaussian_filter1d(solid, width)
    even = gaussian_filter1d(profile * solid[:, None], width, axis=0) / np.maximum(weight, 1e-3)[:, None]
    keep = np.clip(gaussian_filter1d(solid, 2) * 2 - 1, 0, 1)[:, None] * solid[:, None]
    return profile * (1 - keep) + even * keep


def blend_down(pixels, polygon, k, ribbed):
    """Every column runs from the color just above the area to the color just below it."""
    height, width, _ = pixels.shape
    core = coverage((width, height), polygon) > 0
    margin = round(6 * k)
    inside = binary_dilation(core, np.ones((1, 3)), iterations=margin)
    reach = max(2, round(3 * k))
    top, bottom = np.zeros((width, 4)), np.zeros((width, 4))
    spans = {}
    for x in np.flatnonzero(inside.any(axis=0)):
        first, last = min(a for a, _ in runs(inside[:, x])), max(b for _, b in runs(inside[:, x]))
        spans[x] = first, last
        top[x] = pixels[max(0, first - reach):first, x].mean(axis=0)
        bottom[x] = pixels[last + 1:last + 1 + reach, x].mean(axis=0)
    # Where one end is past the edge of the body, the other end speaks for the whole column.
    solid_top, solid_bottom = is_body(top), is_body(bottom)
    top[solid_bottom & ~solid_top] = bottom[solid_bottom & ~solid_top]
    bottom[solid_top & ~solid_bottom] = top[solid_top & ~solid_bottom]
    if not ribbed:
        top, bottom = steady(top, 7 * k), steady(bottom, 7 * k)
    out = pixels.copy()
    for x, (first, last) in spans.items():
        t = (np.arange(first, last + 1) - first + 0.5) / (last - first + 1)
        t = (t * t * (3 - 2 * t))[:, None]
        out[first:last + 1, x] = top[x] * (1 - t) + bottom[x] * t
    # The sides fade into the bodywork next to them.
    fade = np.clip(uniform_filter1d(inside.astype(float), 2 * margin + 1, axis=1) * 2 - 1, 0, 1)
    fade = np.maximum(fade, core)[..., None]
    return pixels * (1 - fade) + out * fade


def shut_side(pixels, polygon, k):
    """A panel between two posts, in the color of the counter front below it."""
    height, width, _ = pixels.shape
    cover = coverage((width, height), polygon)
    inside = cover > 0
    low = max(y for _, y in polygon)
    left, right = (round(f([x for x, _ in polygon])) for f in (min, max))
    row = round(low + 22 * k)
    front = pixels[row:row + round(12 * k), left:right].reshape(-1, 4)
    color = np.median(front[front[:, 3] > 200], axis=0)
    panel = pixels.copy()
    slat = 6 * k
    for x in np.flatnonzero(inside.any(axis=0)):
        rows = np.flatnonzero(inside[:, x])
        # Lighter away from the roof's shadow, with the ripple of a roll-down shutter.
        t = np.clip((rows - rows[0]) / max(1, 0.5 * (rows[-1] - rows[0])), 0, 1)
        ripple = 1 - 0.13 * (((rows[-1] - rows) % slat) / slat) ** 3
        panel[rows, x, :3] = color[:3] * ((0.68 + 0.3 * t) * ripple)[:, None]
        panel[rows, x, 3] = 255
    return pixels * (1 - cover[..., None]) + panel * cover[..., None]


def rebuild_roof(pixels, roof, k, empty):
    """The three-wheeler's flap is its own roof line, so the body under it is drawn again."""
    height, width, _ = pixels.shape
    clear = coverage((width, height), roof["clear"])[..., None]
    out = pixels * (1 - clear) + empty * clear
    x, y = (round(v * k) for v in roof["sample"])
    top = np.median(pixels[y:y + 8, x - 4:x + 4].reshape(-1, 4), axis=0)
    cover = coverage((width, height), roof["body"])
    base = round(313 * k)
    bottom = np.median(pixels[base - 2:base + 2, round(400 * k):round(520 * k)].reshape(-1, 4), axis=0)
    ys = np.clip((np.arange(height) - 138 * k) / (175 * k), 0, 1)[:, None, None]
    body = np.broadcast_to(top * (1 - ys) + bottom * ys, pixels.shape).copy()
    # Rounded shoulders: a little darker towards the roof edge and the back.
    inner = coverage((width, height), roof["body"], blur=5 * k)
    body[..., :3] *= (0.66 + 0.34 * np.clip(inner * 2 - 1, 0, 1) ** 0.6)[..., None]
    return out * (1 - cover[..., None]) + body * cover[..., None]


def draw_seams(pixels, seams, k):
    """A dark gap with a light lower lip, as a shut hatch shows in daylight."""
    height, width, _ = pixels.shape
    shade, light = (Image.new("L", (width * 2, height * 2)) for _ in range(2))
    for seam in seams:
        for image, shift, value in ((shade, 0, 150), (light, 1.3, 70)):
            points = [(x * 2 * k, (y + shift) * 2 * k) for x, y in seam]
            ImageDraw.Draw(image).line(points + points[:2], fill=value, width=max(2, round(2.2 * k)), joint="curve")
    dark, lip = (np.asarray(i.resize((width, height), Image.BOX), float)[..., None] / 255 for i in (shade, light))
    out = pixels.copy()
    out[..., :3] = out[..., :3] + (255 - out[..., :3]) * lip * 0.5
    out[..., :3] *= 1 - dark
    return out


def close(picture, spec, empty):
    k = picture.width / 768
    pixels = np.asarray(picture.convert("RGBA"), float)
    for polygon in spec.get("fill", []):
        pixels = blend_down(pixels, scaled(polygon, k), k, spec.get("ribbed"))
    for polygon in spec.get("tips", []):
        pixels = blend_down(pixels, scaled(polygon, k), k, ribbed=True)
    for polygon in spec.get("shut", []):
        pixels = shut_side(pixels, scaled(polygon, k), k)
    if "outside" in spec:
        past = coverage(picture.size, scaled(spec["outside"], k))[..., None]
        pixels = pixels * (1 - past) + np.array(empty, float) * past
    if "roof" in spec:
        roof = {**spec["roof"], "clear": scaled(spec["roof"]["clear"], k), "body": scaled(spec["roof"]["body"], k)}
        pixels = rebuild_roof(pixels, roof, k, np.array(empty, float))
    return Image.fromarray(np.clip(draw_seams(pixels, spec["seams"], k) + 0.5, 0, 255).astype(np.uint8), "RGBA")


def main():
    (TRUCKS / "closed" / "paint").mkdir(parents=True, exist_ok=True)
    for name, spec in VEHICLES.items():
        photo = TRUCKS / ("" if name.startswith("truck_") else "formats") / f"{name}.webp"
        close(Image.open(photo), spec, (0, 0, 0, 255)).convert("RGB").save(TRUCKS / "closed" / f"{name}.webp", quality=84, method=6)
        close(Image.open(TRUCKS / "paint" / f"{name}.webp"), spec, (0, 0, 0, 0)).save(
            TRUCKS / "closed" / "paint" / f"{name}.webp", quality=84, method=6)
        print(name)


if __name__ == "__main__":
    main()
