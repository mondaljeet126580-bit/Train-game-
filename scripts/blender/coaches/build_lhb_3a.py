"""Blender 4.x generator for LHB AC 3-Tier (3A) walkable coach."""

import os
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import add_box, clear_scene, export_glb, get_or_create_collection
from common.contract import LHB_FLOOR_Z
from common.materials import get_materials


def build_lhb_3a(out_dir: str) -> dict:
    clear_scene()
    mats = get_materials()
    coll = get_or_create_collection("LHB_3A")
    root, _shell, interior = build_lhb_base(coll, mats, mats["lhb_red"], mats["berth_teal"], include_fans=True)

    for bay in range(8):
        by = -7.8 + bay * 2.22
        for z_off in (0.46, 1.12, 1.72):
            add_box(f"3A_BerthL_{bay}_{z_off:.2f}", (0.70, 1.74, 0.11), (-1.08, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_teal"], parent=interior, coll=coll)
        for z_off in (0.46, 1.62):
            add_box(f"3A_SideBerth_{bay}_{z_off:.2f}", (0.64, 1.82, 0.11), (1.14, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_teal"], parent=interior, coll=coll)
        add_box(f"3A_Curtain_{bay}", (0.04, 1.60, 1.95), (-0.64, by, LHB_FLOOR_Z + 1.05),
                material=mats["curtain_blue"], parent=interior, coll=coll)
        add_box(f"3A_AC_Louver_{bay}", (0.42, 0.24, 0.05), (0.0, by, LHB_FLOOR_Z + 2.48),
                material=mats["lhb_silver"], parent=interior, coll=coll)

    return export_glb(os.path.join(out_dir, "lhb_3a.glb"), [root])
