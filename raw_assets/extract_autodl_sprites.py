"""Extract AutoDL video frames via 2d-sprite-frames pipeline + PS1PixelEngine and write sprites manifest."""
import json
import os
import sys
import glob
import subprocess
import cv2
import numpy as np
from PIL import Image

SKILL_SCRIPTS = r"C:\Users\Daraly56\.gemini\config\plugins\sprite-video-tools\skills\2d-sprite-frames\scripts"
sys.path.insert(0, SKILL_SCRIPTS)
from key_green import key_green
from pick_frames import read_video, pose_features, find_loop_window
from make_gif import head_anchor

RAW = r"d:\FZL\knights-blade\raw_assets"
OUT = r"d:\FZL\knights-blade\assets\sprites"
WORK = os.path.join(RAW, "video_work")
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT, exist_ok=True)


def pixelize_batch(png_paths, outdir, width, prefix, json_cfg='{"saturation":4,"contrast":6,"colorCount":28}'):
    if not png_paths:
        return []
    os.makedirs(outdir, exist_ok=True)
    cmd = [
        sys.executable,
        os.path.join(SKILL_SCRIPTS, "pixelize.py"),
        *png_paths,
        "--outdir", outdir,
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
    res = []
    for p in png_paths:
        stem = os.path.splitext(os.path.basename(p))[0]
        px_file = os.path.join(outdir, f"{stem}_px.png")
        dst_file = os.path.join(OUT, f"{prefix}_{stem}.png")
        Image.open(px_file).save(dst_file)
        res.append(dst_file)
    return res


def extract_loop_video(video_path, work_sub, nframes=8, width=60, prefix="knight_run"):
    if not os.path.isfile(video_path):
        print("Skip missing video:", video_path)
        return []
    fdir = os.path.join(WORK, work_sub, "frames")
    pdir = os.path.join(WORK, work_sub, "px")
    os.makedirs(fdir, exist_ok=True)
    cmd = [
        sys.executable,
        os.path.join(SKILL_SCRIPTS, "pick_frames.py"),
        video_path,
        "--outdir", fdir,
        "--nframes", str(nframes),
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(r.stdout.strip())
    if r.returncode != 0:
        print("pick_frames failed:", r.stderr)
        return []
    frames = sorted(glob.glob(os.path.join(fdir, "frame_*.png")))
    pxs = pixelize_batch(frames, pdir, width, prefix)
    # Stabilize horizontal head-top anchor and ground foot baseline across frames
    imgs = [Image.open(p).convert("RGBA") for p in pxs]
    if imgs:
        anchors = [head_anchor(im) for im in imgs]
        med_hx = float(np.median([a[0] for a in anchors]))
        mw = max(im.width for im in imgs) + 8
        mh = max(im.height for im in imgs) + 2
        aligned = []
        for path, im, (hx, _) in zip(pxs, imgs, anchors):
            a = np.array(im.getchannel("A"))
            ys, _ = np.where(a > 60)
            bot = int(ys.max()) if len(ys) else im.height - 1
            canvas = Image.new("RGBA", (mw, mh), (0, 0, 0, 0))
            dx = int(round(mw * 0.5 - hx))
            dy = (mh - 1) - bot
            canvas.paste(im, (dx, dy), im)
            canvas.save(path)
            aligned.append(canvas)
        strip = Image.new("RGBA", (mw * len(aligned), mh), (0, 0, 0, 0))
        for i, im in enumerate(aligned):
            strip.paste(im, (i * mw, 0), im)
        strip.save(os.path.join(WORK, f"{work_sub}_strip.png"))
    return pxs


def gentle_key_green(img_bgr, min_blob=120):
    """Green-screen keying tuned for thin bone/steel sprites without eroding pale gray pixels."""
    b, g, r = [c.astype(np.float32) for c in cv2.split(img_bgr)]
    h, w = img_bgr.shape[:2]
    m = max(4, min(h, w) // 40)
    border = np.concatenate([
        img_bgr[0:m].reshape(-1, 3),
        img_bgr[h - m:h].reshape(-1, 3),
        img_bgr[:, 0:m].reshape(-1, 3),
        img_bgr[:, w - m:w].reshape(-1, 3),
    ]).astype(np.float32)
    br, bg, bb = np.median(border[:, 2]), np.median(border[:, 1]), np.median(border[:, 0])
    exg = 2 * g - r - b
    key_exg = 2 * bg - br - bb
    lo, hi = key_exg * 0.44, key_exg * 0.72
    alpha = np.clip((hi - exg) / max(hi - lo, 1e-6), 0.0, 1.0)
    over = g > np.maximum(r, b)
    g_fix = np.where(over, np.maximum(r, b), g)
    edge = (alpha > 0.02) & (alpha < 0.98)
    g_fix = np.where(edge, np.minimum(g_fix, np.maximum(r, b) * 1.05 + 6), g_fix)
    rgb = np.clip(np.stack([r, g_fix, b], axis=2), 0, 255)
    rgba = np.dstack([rgb[:, :, 2], rgb[:, :, 1], rgb[:, :, 0], alpha * 255.0])
    rgba = np.clip(rgba, 0, 255).astype(np.uint8)
    mask = (rgba[:, :, 3] > 90).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    clean = np.zeros_like(mask)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= min_blob:
            clean[lab == i] = 1
    rgba[:, :, 3] = np.where(clean == 1, rgba[:, :, 3], 0).astype(np.uint8)
    return rgba, (int(br), int(bg), int(bb))


def extract_keyframes_from_video(video_path, work_sub, indices_map, width=68, prefix="knight_slash", is_frac=True, json_cfg='{"saturation":4,"contrast":6,"colorCount":28,"alphaThreshold":76}', foot_align=True):
    """Extract specific poses (by fraction or exact frame index) from a green-screen clip."""
    if not os.path.isfile(video_path):
        print("Skip missing video:", video_path)
        return {}
    frames = read_video(video_path)
    if not frames:
        return {}
    fdir = os.path.join(WORK, work_sub, "frames")
    pdir = os.path.join(WORK, work_sub, "px")
    os.makedirs(fdir, exist_ok=True)

    rgs = {}
    for name, val in indices_map.items():
        idx = int(round(val * (len(frames) - 1))) if is_frac else int(val)
        idx = min(len(frames) - 1, max(0, idx))
        rgba_bgra, key = gentle_key_green(frames[idx], min_blob=140)
        rgba = cv2.cvtColor(rgba_bgra, cv2.COLOR_BGRA2RGBA)
        rgs[name] = rgba
        print(f"{prefix}/{name} frame {idx}/{len(frames)} key={key}")

    # Unified union bbox across selected poses
    boxes = []
    for rgba in rgs.values():
        ys, xs = np.where(rgba[:, :, 3] > 60)
        if len(xs):
            boxes.append([xs.min(), ys.min(), xs.max(), ys.max()])
    if not boxes:
        return {}
    x0 = min(b[0] for b in boxes); y0 = min(b[1] for b in boxes)
    x1 = max(b[2] for b in boxes); y1 = max(b[3] for b in boxes)
    cw, ch = x1 - x0 + 1, y1 - y0 + 1
    w, h = int(round(cw * 1.06)), int(round(ch * 1.06))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    sx, sy = int(round(cx - w / 2)), int(round(cy - h / 2))
    H, W = next(iter(rgs.values())).shape[:2]

    png_list = []
    for name, rgba in rgs.items():
        canvas = np.zeros((h, w, 4), np.uint8)
        sx0, sy0 = max(0, sx), max(0, sy)
        sx1, sy1 = min(W, sx + w), min(H, sy + h)
        canvas[sy0 - sy:sy1 - sy, sx0 - sx:sx1 - sx] = rgba[sy0:sy1, sx0:sx1]
        out_p = os.path.join(fdir, f"{name}.png")
        Image.fromarray(canvas).save(out_p)
        png_list.append(out_p)

    pxs = pixelize_batch(png_list, pdir, width, prefix, json_cfg)
    imgs = [Image.open(p).convert("RGBA") for p in pxs]
    if imgs:
        anchors = [head_anchor(im) for im in imgs]
        # Compute unclipped horizontal canvas span keeping head anchors aligned cleanly
        rel_left = min(-hx for (hx, _) in anchors)
        rel_right = max(im.width - hx for im, (hx, _) in zip(imgs, anchors))
        anchor_x = -rel_left + 4
        mw = max(max(im.width for im in imgs) + 8, int(round((rel_right - rel_left) + 8)))
        mh = max(im.height for im in imgs) + 2
        aligned = []
        for path, im, (hx, _) in zip(pxs, imgs, anchors):
            a = np.array(im.getchannel("A"))
            ys, _ = np.where(a > 60)
            bot = int(ys.max()) if len(ys) else im.height - 1
            canvas = Image.new("RGBA", (mw, mh), (0, 0, 0, 0))
            dx = int(round(anchor_x - hx))
            dy = ((mh - 1) - bot) if foot_align else ((mh - im.height) // 2)
            canvas.paste(im, (dx, dy), im)
            canvas.save(path)
            aligned.append(canvas)
        strip = Image.new("RGBA", (mw * len(aligned), mh), (0, 0, 0, 0))
        for i, im in enumerate(aligned):
            strip.paste(im, (i * mw, 0), im)
        strip.save(os.path.join(WORK, f"{work_sub}_strip.png"))
    return {name: os.path.join(OUT, f"{prefix}_{name}.png") for name in rgs}


def build_manifest():
    entries = []
    for idx in range(4):
        fn = f"knight_idle_idle{idx}.png"
        if os.path.isfile(os.path.join(OUT, fn)):
            entries.append({"key": f"knight_idle_{idx}", "url": f"./assets/sprites/{fn}"})

    for idx in range(1, 9):
        fn = f"knight_run_frame_{idx:02d}.png"
        if os.path.isfile(os.path.join(OUT, fn)):
            entries.append({"key": f"knight_run_{idx - 1}", "url": f"./assets/sprites/{fn}"})

    slash_map = {
        "guard": "knight_guard",
        "slash1": "knight_slash_1",
        "slash2": "knight_slash_2",
        "slash3": "knight_slash_3",
        "dash": "knight_dash",
        "jump": "knight_jump",
    }
    for src_name, key in slash_map.items():
        fn = f"knight_slash_{src_name}.png"
        if os.path.isfile(os.path.join(OUT, fn)):
            entries.append({"key": key, "url": f"./assets/sprites/{fn}"})

    boss_map = {
        "idle0": "boss_idle_0",
        "idle1": "boss_idle_1",
        "idle2": "boss_idle_2",
        "idle3": "boss_idle_3",
        "windup": "boss_windup",
        "attack": "boss_attack",
        "walk0": "boss_walk_0",
        "walk1": "boss_walk_1",
        "walk2": "boss_walk_2",
        "walk3": "boss_walk_3",
        "walk4": "boss_walk_4",
        "walk5": "boss_walk_5",
        "lunge_windup": "boss_lunge_windup",
        "lunge": "boss_lunge",
        "cleave2": "boss_cleave2",
        "stagger": "boss_stagger",
        "slam_windup": "boss_slam_windup",
        "slam": "boss_slam",
        "leap": "boss_leap",
        "roar": "boss_roar",
        "kneel": "boss_kneel",
    }
    for src_name, key in boss_map.items():
        fn = f"boss_mordred_{src_name}.png"
        if os.path.isfile(os.path.join(OUT, fn)):
            entries.append({"key": key, "url": f"./assets/sprites/{fn}"})

    for bg_name in ("bg_moonlit", "bg_throne"):
        fn = f"{bg_name}.png"
        if os.path.isfile(os.path.join(OUT, fn)):
            entries.append({"key": bg_name, "url": f"./assets/sprites/{fn}"})

    for fn in sorted(os.listdir(OUT)):
        if fn.startswith("env_") and fn.endswith(".png"):
            key = fn[:-4]
            entries.append({"key": key, "url": f"./assets/sprites/{fn}"})

    # Enemy multi-frame animations
    enemy_maps = {
        "skeleton": {"walk0": "skeleton_walk_0", "walk1": "skeleton_walk_1", "walk2": "skeleton_walk_2", "walk3": "skeleton_walk_3", "walk4": "skeleton_walk_4", "walk5": "skeleton_walk_5", "windup": "skeleton_windup", "attack": "skeleton_attack"},
        "crossbowman": {"walk0": "crossbowman_walk_0", "walk1": "crossbowman_walk_1", "walk2": "crossbowman_walk_2", "walk3": "crossbowman_walk_3", "walk4": "crossbowman_walk_4", "walk5": "crossbowman_walk_5", "windup": "crossbowman_windup", "attack": "crossbowman_attack"},
        "gargoyle": {"walk0": "gargoyle_walk_0", "walk1": "gargoyle_walk_1", "walk2": "gargoyle_walk_2", "walk3": "gargoyle_walk_3", "walk4": "gargoyle_walk_4", "walk5": "gargoyle_walk_5", "windup": "gargoyle_windup", "attack": "gargoyle_attack"},
        "halberdier": {"walk0": "halberdier_walk_0", "walk1": "halberdier_walk_1", "walk2": "halberdier_walk_2", "walk3": "halberdier_walk_3", "walk4": "halberdier_walk_4", "walk5": "halberdier_walk_5", "windup": "halberdier_windup", "attack": "halberdier_attack"},
    }
    for prefix, emap in enemy_maps.items():
        for src_name, key in emap.items():
            fn = f"{prefix}_{src_name}.png"
            if os.path.isfile(os.path.join(OUT, fn)):
                entries.append({"key": key, "url": f"./assets/sprites/{fn}"})

    manifest_path = os.path.join(OUT, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fh:
        json.dump({"entries": entries}, fh, indent=2, ensure_ascii=False)
    print(f"Wrote manifest with {len(entries)} entries -> {manifest_path}")


if __name__ == "__main__":
    only = set(sys.argv[1:])
    run_all = len(only) == 0
    if run_all or "knight_idle" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "knight_slash.mp4"),
            "knight_idle",
            {"idle0": 0, "idle1": 1, "idle2": 2, "idle3": 72},
            width=58,
            prefix="knight_idle",
            is_frac=False,
        )
    if run_all or "knight_run" in only:
        extract_loop_video(os.path.join(RAW, "knight_run.mp4"), "knight_run", nframes=8, width=74, prefix="knight_run")
    if run_all or "knight_slash" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "knight_slash.mp4"),
            "knight_slash",
            {"guard": 50, "slash1": 25, "slash2": 10, "slash3": 60, "dash": 24, "jump": 45},
            width=82,
            prefix="knight_slash",
            is_frac=False,
        )
    if run_all or "boss_mordred" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "boss_mordred.mp4"),
            "boss_mordred",
            {"idle0": 0, "idle1": 10, "idle2": 18, "idle3": 65, "windup": 35, "attack": 50},
            width=116,
            prefix="boss_mordred",
            is_frac=False,
            json_cfg='{"saturation":6,"contrast":11,"colorCount":28}',
        )
    if run_all or "boss_mordred_combat2" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "boss_mordred_combat2.mp4"),
            "boss_mordred_combat2",
            {
                "walk0": 8,
                "walk1": 12,
                "walk2": 16,
                "walk3": 20,
                "walk4": 24,
                "walk5": 28,
                "lunge_windup": 50,
                "lunge": 60,
                "cleave2": 62,
                "stagger": 68,
            },
            width=126,
            prefix="boss_mordred",
            is_frac=False,
            json_cfg='{"saturation":6,"contrast":11,"colorCount":28}',
        )
    if run_all or "boss_mordred_abyss" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "boss_mordred_abyss.mp4"),
            "boss_mordred_abyss",
            {
                "slam_windup": 8,
                "slam": 24,
                "leap": 36,
                "roar": 56,
                "kneel": 70,
            },
            width=116,
            prefix="boss_mordred",
            is_frac=False,
            json_cfg='{"saturation":6,"contrast":11,"colorCount":28}',
        )
    if run_all or "skeleton" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "skeleton.mp4"),
            "skeleton",
            {"walk0": 0, "walk1": 4, "walk2": 8, "walk3": 12, "walk4": 16, "walk5": 20, "windup": 48, "attack": 60},
            width=64,
            prefix="skeleton",
            is_frac=False,
        )
    if run_all or "gargoyle" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "gargoyle.mp4"),
            "gargoyle",
            {"walk0": 20, "walk1": 24, "walk2": 28, "walk3": 32, "walk4": 36, "walk5": 40, "windup": 44, "attack": 56},
            width=64,
            prefix="gargoyle",
            is_frac=False,
            json_cfg='{"saturation":6,"contrast":10,"colorCount":28,"alphaThreshold":76}',
            foot_align=False,
        )
    if run_all or "crossbowman" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "crossbowman.mp4"),
            "crossbowman",
            {"walk0": 4, "walk1": 8, "walk2": 12, "walk3": 16, "walk4": 20, "walk5": 24, "windup": 52, "attack": 60},
            width=82,
            prefix="crossbowman",
            is_frac=False,
            json_cfg='{"saturation":4,"contrast":8,"colorCount":28,"alphaThreshold":76}',
        )
    if run_all or "halberdier" in only:
        extract_keyframes_from_video(
            os.path.join(RAW, "halberdier.mp4"),
            "halberdier",
            {"walk0": 0, "walk1": 4, "walk2": 8, "walk3": 12, "walk4": 16, "walk5": 20, "windup": 48, "attack": 56},
            width=92,
            prefix="halberdier",
            is_frac=False,
            json_cfg='{"saturation":4,"contrast":10,"colorCount":28,"alphaThreshold":76}',
        )
    build_manifest()
