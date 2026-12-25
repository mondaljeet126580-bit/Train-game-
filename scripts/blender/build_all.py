"""CLI orchestrator for headless Blender 4.2 LTS asset generation.

Usage:
  blender --background --python scripts/blender/build_all.py -- --target all --out build/raw_glb
"""

import argparse
import json
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from coaches.build_lhb_3a import build_lhb_3a
from coaches.build_lhb_gs import build_lhb_gs
from coaches.build_lhb_sl import build_lhb_sl
from coaches.build_lhb_slr import build_lhb_slr
from common.blender4_utils import clear_scene
from common.contract import REQUIRED_NODES
from common.procedural_textures import generate_ir_textures
from infrastructure.build_ohe import build_ohe_assets
from infrastructure.build_signals import build_signals
from infrastructure.build_station import build_station_and_props
from infrastructure.build_turnout import build_turnouts
from locomotives.build_emu import build_emu
from locomotives.build_wap7 import build_wap7
from locomotives.build_wap7_cab import build_wap7_cab
from locomotives.build_wdg4 import build_wdg4


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", choices=["all", "loco", "coaches", "infra"], default="all")
    parser.add_argument("--out", default="build/raw_glb")
    return parser.parse_args(argv)


def main():
    args = parse_args()
    out_dir = os.path.abspath(args.out)
    tex_dir = os.path.join(os.path.dirname(out_dir), "textures")
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(tex_dir, exist_ok=True)

    # Pre-bake Indian Railways signage, dial atlas, LV board & plaque PNGs once
    clear_scene()
    tex_paths = generate_ir_textures(tex_dir)
    report = []

    if args.target in ("all", "loco"):
        for lod in (0, 1, 2):
            report.append(build_wap7(out_dir, lod=lod, tex_paths=tex_paths))
        report.append(build_wap7_cab(out_dir, tex_paths=tex_paths))
        report.append(build_wdg4(out_dir, tex_paths=tex_paths))
        report.append(build_emu(out_dir, tex_paths=tex_paths))

    if args.target in ("all", "coaches"):
        report.append(build_lhb_sl(out_dir, tex_paths=tex_paths))
        report.append(build_lhb_3a(out_dir, tex_paths=tex_paths))
        report.append(build_lhb_gs(out_dir, tex_paths=tex_paths))
        report.append(build_lhb_slr(out_dir, tex_paths=tex_paths))

    if args.target in ("all", "infra"):
        report.extend(build_ohe_assets(out_dir, tex_paths=tex_paths))
        report.extend(build_turnouts(out_dir, tex_paths=tex_paths))
        report.extend(build_signals(out_dir, tex_paths=tex_paths))
        report.extend(build_station_and_props(out_dir, tex_paths=tex_paths))

    # Strict contract verification inside Blender run
    missing = {}
    for entry in report:
        req = REQUIRED_NODES.get(entry["file"], [])
        node_set = set(entry["nodes"])
        absent = [n for n in req if n not in node_set]
        if absent:
            missing[entry["file"]] = absent

    audit_path = os.path.join(os.path.dirname(out_dir), "blender_audit.json")
    with open(audit_path, "w", encoding="utf-8") as f:
        json.dump({"assets": report, "textures": tex_paths, "missingNodes": missing}, f, indent=2)

    if missing:
        raise RuntimeError(f"Blender glTF contract check failed: {missing}")

    print(f"[Bharat Rail Sim 3D] Exported {len(report)} GLBs and {len(tex_paths)} textures to {out_dir}")


if __name__ == "__main__":
    main()
