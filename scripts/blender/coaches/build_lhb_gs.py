"""Blender 4.x generator for LHB General Unreserved (GS) walkable coach with window grilles."""

import os
from typing import Optional
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import add_box, clear_scene, export_glb, get_or_create_collection
from common.contract import LHB_FLOOR_Z
from common.materials import get_materials


def build_lhb_gs(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("LHB_GS")
    root, _shell, interior = build_lhb_base(
        coll, mats, mats["lhb_red"], mats["safety_yellow"], include_fans=True, window_grilles=True,
    )

    # Clear unobstructed center walkway — overhead handrails sit cleanly above seat edges
    for sx in (-0.82, 0.82):
        add_box(f"GS_Handrail_{sx:+.2f}", (0.03, 18.2, 0.03), (sx, 0.0, LHB_FLOOR_Z + 1.92),
                material=mats["galv_steel"], parent=interior, coll=coll)
    for row in range(10):
        ry = -8.4 + row * 1.85
        for sx in (-1.04, 1.04):
            add_box(f"GS_Bench_{row}_{sx:+.2f}", (0.82, 0.56, 0.08), (sx, ry, LHB_FLOOR_Z + 0.44),
                    material=mats["galv_steel"], parent=interior, coll=coll)
            add_box(f"GS_Back_{row}_{sx:+.2f}", (0.82, 0.08, 0.52), (sx, ry - 0.24, LHB_FLOOR_Z + 0.72),
                    material=mats["berth_blue"], parent=interior, coll=coll)

    return export_glb(os.path.join(out_dir, "lhb_gs.glb"), [root])
