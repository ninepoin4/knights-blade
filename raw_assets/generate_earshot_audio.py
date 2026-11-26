"""Generate all Knights Blade game sound effects using Leonxlnx/earshot."""
import json
import os
import subprocess
import sys
from earshot.sounds import registry

OUT_DIR = r"d:\FZL\knights-blade\assets\audio"
SPEC_PATH = r"d:\FZL\knights-blade\raw_assets\earshot_spec.json"
os.makedirs(OUT_DIR, exist_ok=True)

valid_ids = set(registry.ids())


def check_sound(sid):
    if sid not in valid_ids:
        raise SystemExit(f"Invalid earshot sound id: {sid}")


spec = {
    "format": ["webm", "mp3"],
    "sounds": [
        # Locomotion (multi-take variations!)
        {"name": "step", "sound": "step/concrete", "n": 4, "axes": {"bright": -0.2, "energy": -0.2}},
        {"name": "jump", "recipe": {
            "name": "knight_jump",
            "says": "armored knight leaping with cape rustle",
            "space": "hall",
            "dur": 0.34,
            "layers": [
                {"sound": "cloth/rustle", "cut": [0.0, 0.25], "pitch": 2.0, "gain": -2.0},
                {"sound": "whoosh/soft", "dur": 0.25, "pitch": 4.0, "gain": -4.0},
                {"sound": "step/concrete", "pitch": 3.0, "gain": -5.0},
            ],
        }},
        {"name": "land", "recipe": {
            "name": "knight_land",
            "says": "armored boots landing heavily on stone",
            "space": "hall",
            "dur": 0.38,
            "layers": [
                {"sound": "land/heavy", "cut": [0.0, 0.32], "pitch": 2.0, "gain": 0.0},
                {"sound": "step/concrete", "pitch": -4.0, "gain": -3.0},
                {"sound": "metal/drop", "cut": [0.0, 0.22], "pitch": -3.0, "gain": -10.0},
            ],
        }},
        {"name": "dash", "recipe": {
            "name": "shadow_dash",
            "says": "swift shadow dash cloak and blade air cut",
            "space": "hall",
            "dur": 0.36,
            "layers": [
                {"sound": "whoosh/fast", "pitch": -2.0, "gain": 0.0},
                {"sound": "cloth/rustle", "cut": [0.0, 0.28], "pitch": 4.0, "gain": -4.0},
                {"sound": "whoosh/blade", "cut": [0.0, 0.28], "gain": -7.0},
            ],
        }},

        # Sword Combat
        {"name": "slash1", "sound": "whoosh/blade", "n": 2, "axes": {"bright": 0.2}},
        {"name": "slash2", "sound": "sword/swing", "n": 2, "pitch": "D5", "axes": {"bright": 0.3, "energy": 0.2}},
        {"name": "slash3", "recipe": {
            "name": "heavy_cleave",
            "says": "heavy two-handed rune sword cleave",
            "space": "cathedral",
            "dur": 0.55,
            "layers": [
                {"sound": "sword/swing", "pitch": -4.0, "gain": 0.0},
                {"sound": "whoosh/deep", "cut": [0.0, 0.45], "gain": -4.0},
                {"sound": "shine/blade", "cut": [0.0, 0.35], "gain": -6.0},
            ],
        }},
        {"name": "plunge", "recipe": {
            "name": "plunge_dive",
            "says": "diving downward sword plunge slam",
            "space": "cathedral",
            "dur": 0.48,
            "layers": [
                {"sound": "whoosh/blade", "pitch": -5.0, "gain": 0.0},
                {"sound": "land/heavy", "cut": [0.0, 0.35], "at": 0.06, "pitch": -2.0, "gain": -2.0},
            ],
        }},
        {"name": "runeWave", "recipe": {
            "name": "azure_rune_wave",
            "says": "arcane sword crescent projectile release",
            "space": "cathedral",
            "dur": 0.72,
            "layers": [
                {"sound": "shine/blade", "gain": 0.0},
                {"sound": "magic/cast", "cut": [0.0, 0.65], "pitch": 2.0, "gain": -3.0},
                {"sound": "whoosh/fast", "pitch": -3.0, "gain": -4.0},
            ],
        }},

        # Impacts & Defense
        {"name": "hitFlesh_1", "seed": 0, "recipe": {
            "name": "blade_cut_flesh",
            "says": "sword slicing flesh and bone",
            "space": "room",
            "dur": 0.36,
            "layers": [
                {"sound": "sword/cut", "cut": [0.0, 0.30], "gain": 0.0},
                {"sound": "punch/body", "gain": -3.0},
            ],
        }},
        {"name": "hitFlesh_2", "seed": 1, "recipe": {
            "name": "blade_cut_flesh",
            "says": "sword slicing flesh and bone",
            "space": "room",
            "dur": 0.36,
            "layers": [
                {"sound": "sword/cut", "cut": [0.0, 0.30], "pitch": 1.5, "gain": 0.0},
                {"sound": "punch/body", "gain": -3.0},
            ],
        }},
        {"name": "hitFlesh_3", "seed": 2, "recipe": {
            "name": "blade_cut_flesh",
            "says": "sword slicing flesh and bone",
            "space": "room",
            "dur": 0.36,
            "layers": [
                {"sound": "sword/cut", "cut": [0.0, 0.30], "pitch": -1.5, "gain": 0.0},
                {"sound": "punch/body", "gain": -3.0},
            ],
        }},
        {"name": "hitArmor", "sound": "hit/metal", "n": 3, "axes": {"hard": 0.4, "energy": 0.3}},
        {"name": "parrySuccess", "recipe": {
            "name": "perfect_parry",
            "says": "resounding steel blade parry clang with cathedral shimmer",
            "space": "cathedral",
            "dur": 0.85,
            "layers": [
                {"sound": "clash/sword", "gain": 0.0},
                {"sound": "shine/blade", "pitch": 4.0, "gain": -3.0},
                {"sound": "knock/hollow", "pitch": -6.0, "gain": -4.0},
                {"sound": "bell/desk", "cut": [0.0, 0.65], "pitch": 2.0, "gain": -11.0},
            ],
        }},
        {"name": "guardBlock", "sound": "shield/block", "n": 2, "axes": {"hard": 0.2}},
        {"name": "playerHurt", "recipe": {
            "name": "knight_hurt",
            "says": "heavy armor struck with painful impact",
            "space": "hall",
            "dur": 0.45,
            "layers": [
                {"sound": "hit/metal", "cut": [0.0, 0.38], "pitch": -4.0, "gain": 0.0},
                {"sound": "punch/body", "pitch": -3.0, "gain": -2.0},
            ],
        }},

        # Interactables, Enemies, Boss
        {"name": "healFlask", "recipe": {
            "name": "sacred_flask",
            "says": "sacred flask uncorked with radiant healing shimmer",
            "space": "cathedral",
            "dur": 0.95,
            "layers": [
                {"sound": "cork/bottle", "cut": [0.0, 0.22], "gain": -3.0},
                {"sound": "sparkle/burst", "at": 0.05, "gain": 0.0},
                {"sound": "heal/chime", "cut": [0.0, 0.85], "at": 0.08, "gain": -4.0},
            ],
        }},
        {"name": "bonfireLit", "recipe": {
            "name": "bonfire_ignite",
            "says": "sword shrine igniting with sacred flame",
            "space": "cathedral",
            "dur": 1.35,
            "layers": [
                {"sound": "match/strike", "cut": [0.0, 0.45], "gain": -2.0},
                {"sound": "fire/whoosh", "cut": [0.0, 1.15], "at": 0.05, "gain": 0.0},
                {"sound": "magic/cast", "cut": [0.0, 1.0], "at": 0.12, "gain": -5.0},
            ],
        }},
        {"name": "pickup", "sound": "coin/bright", "axes": {"bright": 0.2}},
        {"name": "crossbowShot", "sound": "bow/shot", "n": 2, "axes": {"hard": 0.3}},
        {"name": "bossRoar", "recipe": {
            "name": "mordred_roar",
            "says": "cursed obsidian knight boss roaring in cathedral",
            "space": "cathedral",
            "dur": 1.85,
            "layers": [
                {"sound": "lion/roar", "cut": [0.0, 1.6], "pitch": -6.0, "gain": 0.0},
                {"sound": "horse/neigh", "cut": [0.0, 1.1], "pitch": -12.0, "at": 0.08, "gain": -8.0, "lowpass": 3200.0},
                {"sound": "fire/whoosh", "cut": [0.0, 1.4], "pitch": -6.0, "at": 0.15, "gain": -8.0},
                {"source": "noise", "color": "brown", "dur": 1.7, "lowpass": [80.0, 180.0], "gain": -14.0, "decay": 0.9},
            ],
        }},
        {"name": "bossSlam", "recipe": {
            "name": "obsidian_slam",
            "says": "massive obsidian greatsword shattering stone floor",
            "space": "cathedral",
            "dur": 1.05,
            "layers": [
                {"sound": "land/heavy", "pitch": -5.0, "gain": 0.0},
                {"sound": "break/rock", "cut": [0.0, 0.75], "pitch": -6.0, "gain": -2.0},
                {"sound": "boom/deep", "pitch": -3.0, "gain": -3.0},
            ],
        }},
        {"name": "crateBreak_1", "seed": 3, "recipe": {
            "name": "crate_smash",
            "says": "wooden crate and urn smashing apart",
            "space": "room",
            "dur": 0.55,
            "layers": [
                {"sound": "hit/wood", "gain": 0.0},
                {"sound": "twigs/snap", "events": {"count": 3, "gap": 0.05, "loose": 0.4}, "pitch": -3.0, "gain": -3.0},
            ],
        }},
        {"name": "crateBreak_2", "seed": 1, "recipe": {
            "name": "crate_smash",
            "says": "wooden crate and urn smashing apart",
            "space": "room",
            "dur": 0.55,
            "layers": [
                {"sound": "hit/wood", "pitch": -2.0, "gain": 0.0},
                {"sound": "twigs/snap", "events": {"count": 3, "gap": 0.05, "loose": 0.4}, "pitch": -1.0, "gain": -3.0},
            ],
        }},
        {"name": "gateSlam", "recipe": {
            "name": "sanctum_gate",
            "says": "heavy iron portcullis gate slamming and rattling",
            "space": "cathedral",
            "dur": 1.05,
            "layers": [
                {"sound": "door/slam", "pitch": -6.0, "gain": 0.0},
                {"sound": "gate/metal", "cut": [0.35, 1.15], "pitch": -6.0, "gain": -2.0},
                {"sound": "chain/rattle", "cut": [0.0, 0.7], "pitch": -5.0, "at": 0.05, "gain": -4.0},
            ],
        }},
        {"name": "uiClick", "sound": "click/soft"},
        {"name": "victoryFanfare", "sound": "win/fanfare", "voice": "harp"},
        {"name": "windBed", "sound": "wind/window", "dur": 12.0, "loop": True},
    ],
}

# Validate all sound references before calling earshot make
for entry in spec["sounds"]:
    if "sound" in entry:
        check_sound(entry["sound"])
    if "recipe" in entry:
        for layer in entry["recipe"]["layers"]:
            if "sound" in layer:
                check_sound(layer["sound"])

with open(SPEC_PATH, "w", encoding="utf-8") as fh:
    json.dump(spec, fh, indent=2, ensure_ascii=False)
print("Validated and wrote spec:", SPEC_PATH)

r = subprocess.run(
    [sys.executable, "-m", "earshot", "make", "--spec", SPEC_PATH, "-o", OUT_DIR],
    capture_output=True, text=True, encoding="utf-8", errors="replace",
)
print(r.stdout)
if r.returncode != 0:
    print(r.stderr, file=sys.stderr)
    raise SystemExit(r.returncode)
