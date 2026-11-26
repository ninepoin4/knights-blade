"""Extract Sir Aldric idle & 4 enemy sprites from concept/green-screen sheets and pixelize via PS1PixelEngine."""
import os
import sys
import subprocess
import cv2
import numpy as np
from PIL import Image

SKILL_SCRIPTS = r"C:\Users\Daraly56\.gemini\config\plugins\sprite-video-tools\skills\2d-sprite-frames\scripts"
sys.path.insert(0, SKILL_SCRIPTS)
from key_green import key_green

RAW = r"d:\FZL\knights-blade\raw_assets"
TMP = os.path.join(RAW, "extracted")
OUT = r"d:\FZL\knights-blade\assets\sprites"
os.makedirs(TMP, exist_ok=True)
os.makedirs(OUT, exist_ok=True)


def extract_white_bg_character(src_path, dst_path):
    bgr = cv2.imread(src_path, cv2.IMREAD_COLOR)
    h, w = bgr.shape[:2]
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    # Near-white background mask connected to image borders
    white = ((bgr[:, :, 0] > 235) & (bgr[:, :, 1] > 235) & (bgr[:, :, 2] > 235)).astype(np.uint8)
    ff = white.copy()
    mask = np.zeros((h + 2, w + 2), np.uint8)
    for x in range(0, w, 16):
        if ff[0, x] == 1:
            cv2.floodFill(ff, mask, (x, 0), 2)
        if ff[h - 1, x] == 1:
            cv2.floodFill(ff, mask, (x, h - 1), 2)
    for y in range(0, h, 16):
        if ff[y, 0] == 1:
            cv2.floodFill(ff, mask, (0, y), 2)
        if ff[y, w - 1] == 1:
            cv2.floodFill(ff, mask, (w - 1, y), 2)
    bg = (ff == 2)
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # Soft feather 1px edge against white halo
    lum = bgr.mean(axis=2)
    edge = (~bg) & (lum > 215) & (hsv[:, :, 1] < 25)
    dil = cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    alpha[edge & dil] = 0

    rgba = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGBA)
    rgba[:, :, 3] = alpha
    ys, xs = np.where(alpha > 60)
    pad = 8
    x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad)
    x1, y1 = min(w, xs.max() + pad + 1), min(h, ys.max() + pad + 1)
    crop = rgba[y0:y1, x0:x1]
    Image.fromarray(crop).save(dst_path)
    print("Extracted hero concept:", dst_path, crop.shape)


def extract_enemies(src_path):
    bgr = cv2.imread(src_path, cv2.IMREAD_COLOR)
    h, w = bgr.shape[:2]
    mh, mw = h // 2, w // 2
    quads = {
        "skeleton": bgr[0:mh, 0:mw],
        "crossbowman": bgr[0:mh, mw:w],
        "gargoyle": bgr[mh:h, 0:mw],
        "halberdier": bgr[mh:h, mw:w],
    }
    paths = {}
    for name, q in quads.items():
        rgba_bgra, key = key_green(q, soft=True, min_blob=180)
        rgba = cv2.cvtColor(rgba_bgra, cv2.COLOR_BGRA2RGBA)
        ys, xs = np.where(rgba[:, :, 3] > 60)
        pad = 6
        x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad)
        x1, y1 = min(q.shape[1], xs.max() + pad + 1), min(q.shape[0], ys.max() + pad + 1)
        crop = rgba[y0:y1, x0:x1]
        dst = os.path.join(TMP, f"{name}_raw.png")
        Image.fromarray(crop).save(dst)
        paths[name] = dst
        print(f"Extracted {name}: {crop.shape}, key={key}")
    return paths


def pixelize_item(src_png, out_dir, width, json_cfg):
    cmd = [
        sys.executable,
        os.path.join(SKILL_SCRIPTS, "pixelize.py"),
        src_png,
        "--outdir", out_dir,
        "--width", str(width),
        "--scale", "1",
        "--preset", "rpg-outline",
        "--suffix", "_px",
        "--json", json_cfg,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(r.stdout.strip())
    if r.returncode != 0:
        raise SystemExit(r.stderr)


if __name__ == "__main__":
    hero_raw = os.path.join(TMP, "knight_idle_raw.png")
    extract_white_bg_character(os.path.join(RAW, "sir_aldric_concept.jpg"), hero_raw)
    enemy_raws = extract_enemies(os.path.join(RAW, "enemies_sheet.jpg"))

    # Pixelize at exact 1:1 virtual pixel resolution for our 640x360 canvas (knight ~56px tall)
    pixelize_item(hero_raw, OUT, 50, '{"saturation":4,"contrast":6,"colorCount":28}')
    pixelize_item(enemy_raws["skeleton"], OUT, 44, '{"saturation":4,"contrast":6,"colorCount":24}')
    pixelize_item(enemy_raws["crossbowman"], OUT, 48, '{"saturation":4,"contrast":8,"colorCount":24}')
    pixelize_item(enemy_raws["gargoyle"], OUT, 46, '{"saturation":6,"contrast":8,"colorCount":24}')
    pixelize_item(enemy_raws["halberdier"], OUT, 74, '{"saturation":4,"contrast":10,"colorCount":28}')
