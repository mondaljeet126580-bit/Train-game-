"""Blender 4.x generator for LHB Sleeper (SL) walkable coach."""

import os
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import add_box, clear_scene, export_glb, get_or_create_collection
from common.contract import LHB_FLOOR_Z
from common.materials import get_materials


def build_lhb_sl(out_dir: str) -> dict:
    clear_scene()
    mats = get_materials()
    coll = get_or_create_collection("LHB_SL")
    root, _shell, interior = build_lhb_base(coll, mats, mats["lhb_red"], mats["lhb_silver"], include_fans=True)

    # 8 bays x 2 sides (lower, middle, upper berths + side berths), leaving clean center aisle
    for bay in range(8):
        by = -7.8 + bay * 2.22
        for z_off in (0.46, 1.12, 1.72):
            add_box(f"SL_BerthL_{bay}_{z_off:.2f}", (0.68, 1.72, 0.10), (-1.10, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_blue"], parent=interior, coll=coll)
        for z_off in (0.46, 1.62):
            add_box(f"SL_SideBerth_{bay}_{z_off:.2f}", (0.62, 1.82, 0.10), (1.16, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_blue"], parent=interior, coll=coll)
        add_box(f"SL_Divider_{bay}", (0.72, 0.06, 2.20), (-1.10, by + 1.06, LHB_FLOOR_Z + 1.10),
                material=mats["interior_cream"], parent=interior, coll=coll)

    return export_glb(os.path.join(out_dir, "lhb_sl.glb"), [root])
