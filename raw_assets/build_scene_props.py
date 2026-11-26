"""Generate high-detail 16/32-bit pixel-art dark-fantasy environment props & architectural sprites."""
import os
import math
import numpy as np
from PIL import Image, ImageDraw

OUT = r"d:\FZL\knights-blade\assets\sprites"
WORK = r"d:\FZL\knights-blade\raw_assets\video_work"
os.makedirs(OUT, exist_ok=True)
os.makedirs(WORK, exist_ok=True)

BAYER4 = np.array([
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
], dtype=np.float32) / 16.0 - 0.5


def new_canvas(w, h):
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def add_pixel_outline(img, outline_rgba=(9, 11, 18, 255)):
    arr = np.array(img)
    h, w, _ = arr.shape
    solid = arr[:, :, 3] > 128
    dil = solid.copy()
    for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        ys0, ys1 = max(0, -dy), h - max(0, dy)
        xs0, xs1 = max(0, -dx), w - max(0, dx)
        dil[max(0, dy):h - max(0, -dy), max(0, dx):w - max(0, -dx)] |= solid[ys0:ys1, xs0:xs1]
    border = dil & (~solid)
    arr[border] = outline_rgba
    return Image.fromarray(arr)


def add_stone_weathering(img, seed=42, moss=False, tint_crimson=False):
    rng = np.random.default_rng(seed)
    arr = np.array(img).astype(np.int16)
    h, w, _ = arr.shape
    mask = arr[:, :, 3] > 180
    for y in range(h):
        for x in range(w):
            if not mask[y, x]:
                continue
            b = BAYER4[y % 4, x % 4]
            noise = rng.integers(-6, 7)
            delta = int(b * 10 + noise)
            if moss and y < h * 0.32 and rng.random() < 0.25:
                arr[y, x, 0] = max(18, arr[y, x, 0] - 12)
                arr[y, x, 1] = min(210, arr[y, x, 1] + 22)
                arr[y, x, 2] = max(24, arr[y, x, 2] - 4)
            elif tint_crimson and rng.random() < 0.14:
                arr[y, x, 0] = min(220, arr[y, x, 0] + 18)
                arr[y, x, 2] = min(220, arr[y, x, 2] + 10)
            else:
                arr[y, x, :3] = np.clip(arr[y, x, :3] + delta, 8, 245)
    return Image.fromarray(arr.astype(np.uint8))


def make_rose_window():
    w, h = 136, 136
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    cx, cy = 68, 68
    # Outer gothic stone ring with carved notches
    d.ellipse([4, 4, 131, 131], fill=(24, 28, 46, 255))
    d.ellipse([10, 10, 125, 125], fill=(38, 44, 70, 255))
    d.ellipse([15, 15, 120, 120], fill=(16, 12, 32, 255))

    # Colored leaded stained glass sectors (alternating ruby, violet, sapphire)
    sector_cols = [
        (136, 19, 55, 210),
        (76, 29, 149, 200),
        (159, 18, 57, 215),
        (59, 7, 100, 205),
    ]
    for i in range(12):
        a0 = i * 30
        a1 = a0 + 27
        d.pieslice([17, 17, 118, 118], start=a0, end=a1, fill=sector_cols[i % 4])

    # Inner glowing rose ring & bright highlight panes
    for i in range(12):
        ang = math.radians(i * 30 + 13.5)
        px = int(cx + math.cos(ang) * 34)
        py = int(cy + math.sin(ang) * 34)
        d.ellipse([px - 5, py - 5, px + 5, py + 5], fill=(225, 29, 72, 220) if i % 2 == 0 else (168, 85, 247, 210))
        d.point((px - 1, py - 1), fill=(253, 164, 175, 235))

    # Stone tracery spokes + trefoil hub
    for i in range(12):
        ang = math.radians(i * 30)
        x1 = int(cx + math.cos(ang) * 52)
        y1 = int(cy + math.sin(ang) * 52)
        d.line([(cx, cy), (x1, y1)], fill=(20, 23, 38, 255), width=3)
        d.line([(cx, cy), (x1, y1)], fill=(45, 52, 82, 255), width=1)

    d.ellipse([44, 44, 91, 91], outline=(36, 42, 68, 255), width=3)
    d.ellipse([54, 54, 81, 81], fill=(126, 34, 206, 225), outline=(50, 58, 92, 255), width=2)
    d.ellipse([61, 61, 74, 74], fill=(244, 63, 94, 235))

    # Shattered jagged stone crack/missing gap across top-right quadrant for ancient ruined look
    d.polygon([(78, 16), (112, 26), (104, 52), (84, 40)], fill=(7, 9, 18, 235))
    d.line([(68, 68), (112, 26)], fill=(7, 9, 18, 255), width=2)
    d.line([(48, 20), (62, 48)], fill=(12, 14, 24, 255), width=2)

    return add_stone_weathering(add_pixel_outline(im), seed=101, tint_crimson=True)


def make_shattered_throne():
    w, h = 104, 108
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Tiered dais base
    d.rectangle([8, 96, 95, 105], fill=(28, 32, 48, 255))
    d.rectangle([8, 96, 95, 98], fill=(64, 74, 106, 255))
    d.rectangle([16, 86, 87, 96], fill=(34, 40, 60, 255))
    d.rectangle([16, 86, 87, 88], fill=(74, 86, 122, 255))

    # High gothic obsidian spires behind seat
    for sx, sy, sw in [(26, 20, 10), (47, 6, 10), (68, 22, 10)]:
        d.polygon([(sx, 86), (sx + sw, 86), (sx + sw - 1, sy + 14), (sx + sw // 2, sy), (sx + 1, sy + 14)], fill=(26, 28, 44, 255))
        d.line([(sx + 2, sy + 15), (sx + 2, 84)], fill=(68, 76, 112, 255), width=1)
    # Jagged shattered crown crest (left horn broken)
    d.polygon([(35, 26), (69, 26), (64, 86), (40, 86)], fill=(20, 22, 36, 255))
    d.polygon([(47, 6), (52, 2), (57, 6), (59, 28), (45, 28)], fill=(38, 42, 64, 255))
    # Broken top notch on right spire
    d.polygon([(69, 18), (79, 22), (76, 30)], fill=(0, 0, 0, 0))

    # Tattered crimson-violet backrest tapestry & cushion
    d.polygon([(38, 36), (66, 36), (64, 72), (59, 66), (52, 74), (45, 65), (39, 71)], fill=(112, 18, 46, 255))
    d.rectangle([42, 39, 61, 56], fill=(138, 24, 58, 255))
    # Carved skull relief crest
    d.ellipse([47, 30, 56, 39], fill=(148, 163, 184, 255))
    d.point((49, 34), fill=(225, 29, 72, 255))
    d.point((54, 34), fill=(225, 29, 72, 255))

    # Heavy obsidian armrests & throne seat cushion
    d.rectangle([28, 66, 75, 86], fill=(30, 34, 54, 255))
    d.rectangle([34, 67, 69, 73], fill=(127, 29, 48, 255))
    d.rectangle([36, 67, 67, 69], fill=(190, 42, 72, 255))
    # Armrests with carved gargoyle finials
    d.rectangle([24, 56, 36, 86], fill=(42, 48, 72, 255))
    d.rectangle([67, 56, 79, 86], fill=(42, 48, 72, 255))
    d.rectangle([24, 56, 36, 59], fill=(92, 104, 146, 255))
    d.rectangle([67, 56, 79, 59], fill=(92, 104, 146, 255))

    return add_stone_weathering(add_pixel_outline(im), seed=202, tint_crimson=True)


def make_dawn_altar():
    w, h = 76, 94
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Two-tier marble-slate altar plinth
    d.rectangle([6, 82, 69, 91], fill=(56, 68, 92, 255))
    d.rectangle([6, 82, 69, 84], fill=(148, 163, 184, 255))
    d.rectangle([14, 68, 61, 82], fill=(71, 85, 105, 255))
    d.rectangle([14, 68, 61, 70], fill=(203, 213, 225, 255))
    d.rectangle([22, 54, 53, 68], fill=(82, 98, 122, 255))
    d.rectangle([22, 54, 53, 56], fill=(226, 232, 240, 255))

    # Angelic stone wings carved beside altar
    d.polygon([(24, 68), (8, 42), (16, 40), (28, 58)], fill=(148, 163, 184, 255))
    d.polygon([(51, 68), (67, 42), (59, 40), (47, 58)], fill=(148, 163, 184, 255))
    d.line([(12, 44), (24, 62)], fill=(241, 245, 249, 255))
    d.line([(63, 44), (51, 62)], fill=(241, 245, 249, 255))

    # Sacred golden sun-emblem etched on front slab
    d.ellipse([33, 58, 42, 67], fill=(245, 158, 11, 255))
    d.ellipse([35, 60, 40, 65], fill=(254, 240, 138, 255))

    # Upright Dawn Longsword embedded into pedestal
    d.rectangle([36, 20, 39, 55], fill=(254, 240, 138, 255))
    d.line([(37, 21), (37, 54)], fill=(255, 255, 255, 255))
    # Winged golden crossguard & pommel
    d.polygon([(24, 22), (37, 25), (51, 22), (48, 27), (27, 27)], fill=(217, 119, 6, 255))
    d.rectangle([27, 23, 48, 25], fill=(251, 191, 36, 255))
    d.rectangle([36, 10, 39, 23], fill=(120, 53, 15, 255))
    d.ellipse([34, 6, 41, 12], fill=(251, 191, 36, 255))

    return add_stone_weathering(add_pixel_outline(im), seed=303)


def make_bonfire_shrine():
    w, h = 44, 46
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Stone ash basin + skulls/charred stones
    d.polygon([(4, 42), (10, 34), (34, 34), (40, 42)], fill=(45, 52, 68, 255))
    d.rectangle([11, 35, 33, 38], fill=(71, 85, 105, 255))
    # Coiled embers & skull ornament
    d.ellipse([8, 36, 15, 42], fill=(148, 163, 184, 255))
    d.point((10, 39), fill=(15, 23, 42, 255))
    d.point((13, 39), fill=(15, 23, 42, 255))
    d.ellipse([28, 36, 35, 42], fill=(100, 116, 139, 255))
    d.rectangle([16, 36, 27, 40], fill=(14, 165, 233, 255))
    d.rectangle([18, 35, 25, 38], fill=(125, 211, 252, 255))

    # Planted coiled iron greatsword
    d.polygon([(20, 36), (23, 36), (24, 14), (20, 14)], fill=(148, 163, 184, 255))
    d.line([(21, 15), (21, 35)], fill=(226, 232, 240, 255))
    d.rectangle([14, 12, 29, 15], fill=(71, 85, 105, 255))
    d.rectangle([15, 13, 28, 14], fill=(203, 213, 225, 255))
    d.rectangle([20, 5, 23, 13], fill=(92, 64, 51, 255))
    d.ellipse([19, 2, 24, 6], fill=(148, 163, 184, 255))

    return add_pixel_outline(im)


def make_runestone():
    w, h = 32, 48
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Tapered gothic obelisk with bevels
    d.polygon([(6, 45), (25, 45), (23, 12), (16, 4), (8, 12)], fill=(41, 50, 74, 255))
    d.polygon([(7, 45), (14, 45), (14, 6), (8, 12)], fill=(58, 70, 102, 255))
    d.line([(16, 5), (8, 13), (7, 44)], fill=(94, 114, 160, 255))
    # Pedestal base
    d.rectangle([4, 41, 27, 46], fill=(28, 34, 52, 255))
    d.rectangle([5, 41, 26, 42], fill=(80, 96, 136, 255))
    # Crack lines
    d.line([(22, 18), (17, 24), (20, 28)], fill=(18, 22, 34, 255))
    return add_stone_weathering(add_pixel_outline(im), seed=404, moss=True)


def make_belfry_bell():
    w, h = 58, 66
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Iron yoke & timber top beam mount
    d.rectangle([26, 2, 31, 14], fill=(71, 85, 105, 255))
    d.rectangle([16, 10, 41, 18], fill=(69, 44, 28, 255))
    d.rectangle([18, 11, 39, 13], fill=(120, 82, 54, 255))
    # Cast bronze bell body with tarnished green verdigris patina
    d.polygon([(20, 18), (37, 18), (44, 46), (51, 55), (6, 55), (13, 46)], fill=(96, 72, 42, 255))
    d.polygon([(21, 19), (29, 19), (26, 54), (9, 54), (15, 46)], fill=(138, 106, 62, 255))
    d.line([(17, 24), (11, 52)], fill=(188, 152, 92, 255), width=2)
    # Verdigris streaks & ancient crack
    d.line([(33, 26), (36, 38), (32, 48), (35, 54)], fill=(20, 16, 12, 255), width=2)
    d.rectangle([23, 21, 27, 32], fill=(45, 95, 86, 255))
    # Ornate rim & iron clapper ball
    d.rectangle([7, 51, 50, 56], fill=(120, 90, 50, 255))
    d.ellipse([25, 54, 32, 62], fill=(51, 65, 85, 255))
    d.point((27, 56), fill=(148, 163, 184, 255))
    return add_pixel_outline(im)


def make_gargoyle_statue():
    w, h = 42, 48
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Chiseled pedestal plinth
    d.rectangle([5, 36, 36, 46], fill=(42, 49, 70, 255))
    d.rectangle([5, 36, 36, 38], fill=(90, 104, 142, 255))
    d.rectangle([8, 33, 33, 36], fill=(56, 66, 94, 255))
    # Crouching winged stone demon silhouette
    d.polygon([(12, 33), (28, 33), (25, 19), (15, 19)], fill=(64, 74, 102, 255))
    # Folded stone bat wings
    d.polygon([(16, 22), (6, 8), (11, 20), (14, 28)], fill=(48, 56, 82, 255))
    d.polygon([(24, 22), (35, 9), (30, 20), (26, 28)], fill=(54, 64, 90, 255))
    # Head & stone horns
    d.ellipse([15, 12, 26, 22], fill=(78, 90, 122, 255))
    d.polygon([(15, 14), (11, 7), (18, 12)], fill=(96, 110, 148, 255))
    d.polygon([(25, 14), (29, 7), (22, 12)], fill=(96, 110, 148, 255))
    d.point((18, 16), fill=(20, 24, 38, 255))
    d.point((22, 16), fill=(20, 24, 38, 255))
    return add_stone_weathering(add_pixel_outline(im), seed=505, moss=True)


def make_arch_window(crimson=True):
    w, h = 44, 78
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Stone gothic pointed arch frame
    d.polygon([(4, 75), (39, 75), (39, 28), (22, 4), (4, 28)], fill=(30, 36, 56, 255))
    d.polygon([(8, 71), (35, 71), (35, 30), (22, 10), (8, 30)], fill=(12, 10, 24, 255))
    # Stained glass lead panes
    c_main = (112, 20, 56, 210) if crimson else (30, 58, 138, 205)
    c_hi = (190, 30, 75, 225) if crimson else (56, 130, 220, 215)
    d.polygon([(10, 69), (33, 69), (33, 31), (22, 13), (10, 31)], fill=c_main)
    for py in range(26, 68, 12):
        d.rectangle([12, py, 19, py + 8], fill=c_hi)
        d.rectangle([24, py, 31, py + 8], fill=c_hi)
    # Tracery mullions & quatrefoil diamond
    d.line([(22, 14), (22, 70)], fill=(24, 28, 46, 255), width=2)
    d.line([(15, 24), (15, 70)], fill=(24, 28, 46, 255), width=1)
    d.line([(28, 24), (28, 70)], fill=(24, 28, 46, 255), width=1)
    d.ellipse([17, 19, 26, 28], fill=(168, 85, 247, 220) if crimson else (125, 211, 252, 220), outline=(24, 28, 46, 255))
    # Stone sill
    d.rectangle([2, 71, 41, 76], fill=(56, 66, 96, 255))
    d.rectangle([2, 71, 41, 72], fill=(98, 114, 156, 255))
    return add_stone_weathering(add_pixel_outline(im), seed=606, tint_crimson=crimson)


def make_chandelier():
    w, h = 48, 42
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Chain & upper ring
    for cy in range(2, 16, 4):
        d.rectangle([23, cy, 24, cy + 2], fill=(100, 116, 139, 255))
    d.polygon([(18, 18), (29, 18), (25, 13), (22, 13)], fill=(51, 65, 85, 255))
    # Curved forged-iron arms
    d.rectangle([5, 23, 42, 26], fill=(40, 48, 66, 255))
    d.rectangle([6, 23, 41, 24], fill=(94, 108, 138, 255))
    d.line([(23, 18), (8, 24)], fill=(71, 85, 105, 255), width=2)
    d.line([(24, 18), (39, 24)], fill=(71, 85, 105, 255), width=2)
    # Candles & wax cups
    for cx in [7, 16, 31, 40]:
        d.rectangle([cx - 2, 22, cx + 2, 24], fill=(100, 116, 139, 255))
        d.rectangle([cx - 1, 16, cx + 1, 22], fill=(226, 232, 240, 255))
        d.rectangle([cx, 12, cx + 1, 15], fill=(251, 146, 60, 255))
        d.point((cx, 13), fill=(254, 249, 195, 255))
    # Bottom spiked finial
    d.polygon([(20, 26), (27, 26), (23, 38)], fill=(51, 65, 85, 255))
    return add_pixel_outline(im)


def make_crate():
    w, h = 24, 24
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    d.rectangle([1, 1, 22, 22], fill=(92, 58, 34, 255))
    d.rectangle([3, 3, 20, 20], fill=(116, 74, 44, 255))
    for y in [7, 12, 17]:
        d.line([(3, y), (20, y)], fill=(64, 38, 20, 255))
    d.line([(3, 3), (20, 20)], fill=(78, 48, 28, 255), width=2)
    d.line([(20, 3), (3, 20)], fill=(138, 92, 56, 255), width=1)
    # Iron corner bands + rivets
    d.rectangle([1, 1, 22, 22], outline=(62, 74, 98, 255), width=2)
    d.rectangle([1, 1, 22, 2], fill=(120, 138, 168, 255))
    for rx, ry in [(2, 2), (21, 2), (2, 21), (21, 21)]:
        d.point((rx, ry), fill=(203, 213, 225, 255))
    return add_pixel_outline(im)


def make_urn():
    w, h = 18, 22
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    d.ellipse([2, 6, 15, 20], fill=(71, 82, 104, 255))
    d.ellipse([3, 7, 10, 18], fill=(102, 118, 148, 255))
    d.rectangle([5, 2, 12, 7], fill=(84, 96, 122, 255))
    d.rectangle([4, 1, 13, 3], fill=(148, 163, 184, 255))
    # Carved trim band & crack
    d.line([(3, 12), (14, 12)], fill=(148, 163, 184, 255))
    d.line([(9, 7), (11, 14)], fill=(24, 28, 42, 255))
    return add_pixel_outline(im)


def make_crystal():
    w, h = 22, 26
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # 3 faceted cyan runic crystal shards on stone rock base
    d.polygon([(3, 24), (8, 10), (12, 24)], fill=(14, 116, 144, 255))
    d.polygon([(8, 24), (11, 3), (16, 11), (15, 24)], fill=(56, 189, 248, 255))
    d.polygon([(8, 24), (11, 3), (12, 13), (11, 24)], fill=(186, 230, 253, 255))
    d.polygon([(14, 24), (18, 11), (20, 24)], fill=(34, 211, 238, 255))
    d.rectangle([2, 21, 19, 24], fill=(42, 50, 72, 255))
    return add_pixel_outline(im)


def make_banner(violet=False):
    w, h = 24, 52
    im = new_canvas(w, h)
    d = ImageDraw.Draw(im)
    # Iron crossbar + hanging finials
    d.rectangle([1, 2, 22, 4], fill=(100, 116, 139, 255))
    d.rectangle([0, 1, 2, 5], fill=(148, 163, 184, 255))
    d.rectangle([21, 1, 23, 5], fill=(148, 163, 184, 255))
    c_dark = (68, 22, 118, 255) if violet else (106, 20, 32, 255)
    c_mid = (98, 36, 168, 255) if violet else (148, 32, 46, 255)
    c_gold = (234, 179, 8, 255)
    # Cloth pleats + tattered swallows-tail bottom
    d.polygon([(3, 5), (20, 5), (20, 48), (15, 42), (12, 49), (8, 41), (3, 47)], fill=c_dark)
    d.rectangle([5, 6, 10, 40], fill=c_mid)
    d.rectangle([14, 6, 17, 42], fill=c_mid)
    # Gold border & heraldic sword-cross sigil
    d.line([(4, 7), (4, 44)], fill=c_gold)
    d.line([(19, 7), (19, 44)], fill=c_gold)
    d.rectangle([11, 13, 12, 29], fill=(254, 240, 138, 255))
    d.rectangle([7, 18, 16, 20], fill=c_gold)
    return add_pixel_outline(im)


if __name__ == "__main__":
    props = {
        "env_rose_window": make_rose_window(),
        "env_throne": make_shattered_throne(),
        "env_dawn_altar": make_dawn_altar(),
        "env_bonfire": make_bonfire_shrine(),
        "env_runestone": make_runestone(),
        "env_belfry_bell": make_belfry_bell(),
        "env_gargoyle_statue": make_gargoyle_statue(),
        "env_arch_crimson": make_arch_window(True),
        "env_arch_moon": make_arch_window(False),
        "env_chandelier": make_chandelier(),
        "env_crate": make_crate(),
        "env_urn": make_urn(),
        "env_crystal": make_crystal(),
        "env_banner_crimson": make_banner(False),
        "env_banner_violet": make_banner(True),
    }

    for k, im in props.items():
        p = os.path.join(OUT, f"{k}.png")
        im.save(p)
        print("Saved prop:", k, im.size)

    # Preview composite for visual inspection
    cols = 5
    cell_w, cell_h = 148, 128
    rows = (len(props) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (14, 18, 30, 255))
    for i, (k, im) in enumerate(props.items()):
        r, c = divmod(i, cols)
        ox = c * cell_w + (cell_w - im.width) // 2
        oy = r * cell_h + (cell_h - im.height) // 2
        sheet.paste(im, (ox, oy), im)
    sheet_p = os.path.join(WORK, "env_props_preview.png")
    sheet.save(sheet_p)
    print("Preview:", sheet_p)
