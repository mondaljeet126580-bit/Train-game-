"""Blender 4.x generator for LHB Guard Brake Van (SLR) with Tail Lamp & LV board."""

import os
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import add_box, add_cylinder, clear_scene, export_glb, get_or_create_collection, make_empty
from common.contract import LHB_BODY_LEN, LHB_FLOOR_Z
from common.materials import get_materials


def build_lhb_slr(out_dir: str) -> dict:
    clear_scene()
    mats = get_materials()
    coll = get_or_create_collection("LHB_SLR")
    root, shell, interior = build_lhb_base(coll, mats, mats["lhb_red"], mats["safety_yellow"], include_fans=True)

    # Guard cabin desk, handbrake wheel, flag slot
    add_box("Guard_Desk", (1.22, 0.58, 0.88), (-0.75, -LHB_BODY_LEN / 2 + 2.4, LHB_FLOOR_Z + 0.44),
            material=mats["desk_slate"], parent=interior, coll=coll)
    hb = make_empty("Handbrake_Wheel", (0.85, -LHB_BODY_LEN / 2 + 2.1, LHB_FLOOR_Z + 1.05), parent=interior, coll=coll)
    add_cylinder("Handbrake_Rim", 0.24, 0.04, segments=14, axis='Y', material=mats["wap7_red"], parent=hb, coll=coll)
    make_empty("Guard_Flag_Slot", (-1.58, -LHB_BODY_LEN / 2 + 2.4, LHB_FLOOR_Z + 1.45), parent=shell, coll=coll)

    # Rear end iconic yellow X-cross stripes, bold LV board, and blinking red Tail Lamp
    rear_y = -LHB_BODY_LEN / 2 - 0.06
    add_box("LV_Board", (0.64, 0.04, 0.64), (0.0, rear_y, LHB_FLOOR_Z + 1.38),
            material=mats["safety_yellow"], parent=shell, coll=coll)
    add_cylinder("Tail_Lamp_Mesh", 0.14, 0.08, segments=12, axis='Y',
                 center=(0.0, rear_y - 0.04, LHB_FLOOR_Z + 2.18), material=mats["marker_red"], parent=shell, coll=coll)

    return export_glb(os.path.join(out_dir, "lhb_slr.glb"), [root])
