"""Blender 4.x generator for LHB Guard Brake Van (SLR) with hooded Tail Lamp & LV board."""

import os
from typing import Optional
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import (
    add_box, add_cylinder, add_uv_quad, clear_scene,
    export_glb, get_or_create_collection, make_empty,
)
from common.contract import LHB_BODY_LEN, LHB_FLOOR_Z
from common.materials import get_materials


def build_lhb_slr(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("LHB_SLR")
    root, shell, interior = build_lhb_base(
        coll, mats, mats["lhb_red"], mats["safety_yellow"], include_fans=True, window_grilles=True,
    )

    # Guard cabin desk, seat, spoked handbrake wheel, flag slot
    add_box("Guard_Desk", (1.22, 0.58, 0.88), (-0.75, -LHB_BODY_LEN / 2 + 2.4, LHB_FLOOR_Z + 0.44),
            material=mats["desk_slate"], parent=interior, coll=coll)
    add_box("Guard_Chair", (0.44, 0.44, 0.50), (-0.75, -LHB_BODY_LEN / 2 + 3.05, LHB_FLOOR_Z + 0.25),
            material=mats["berth_blue"], parent=interior, coll=coll)
    hb = make_empty("Handbrake_Wheel", (0.85, -LHB_BODY_LEN / 2 + 2.1, LHB_FLOOR_Z + 1.05), parent=interior, coll=coll)
    add_cylinder("Handbrake_Rim", 0.24, 0.04, segments=14, axis='Y', material=mats["wap7_red"], parent=hb, coll=coll)
    add_box("Handbrake_Spoke_H", (0.46, 0.03, 0.03), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=hb, coll=coll)
    add_box("Handbrake_Spoke_V", (0.03, 0.03, 0.46), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=hb, coll=coll)
    make_empty("Guard_Flag_Slot", (-1.58, -LHB_BODY_LEN / 2 + 2.4, LHB_FLOOR_Z + 1.45), parent=shell, coll=coll)

    # Rear end iconic yellow/black LV board + hooded blinking red Tail Lamp
    rear_y = -LHB_BODY_LEN / 2 - 0.06
    add_box("LV_Board_Back", (0.68, 0.04, 0.68), (0.0, rear_y, LHB_FLOOR_Z + 1.38),
            material=mats["steel_dark"], parent=shell, coll=coll)
    add_uv_quad("LV_Board", 0.64, 0.64, center=(0.0, rear_y - 0.026, LHB_FLOOR_Z + 1.38),
                normal_axis='-Y', material=mats["lv_board_tex"], parent=shell, coll=coll)
    add_cylinder("Tail_Lamp_Housing", 0.165, 0.10, segments=12, axis='Y',
                 center=(0.0, rear_y - 0.02, LHB_FLOOR_Z + 2.18), material=mats["steel_dark"], parent=shell, coll=coll)
    add_cylinder("Tail_Lamp_Mesh", 0.135, 0.06, segments=12, axis='Y',
                 center=(0.0, rear_y - 0.06, LHB_FLOOR_Z + 2.18), material=mats["marker_red"], parent=shell, coll=coll)

    return export_glb(os.path.join(out_dir, "lhb_slr.glb"), [root])
