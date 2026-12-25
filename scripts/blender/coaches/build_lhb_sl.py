"""Blender 4.x generator for LHB Sleeper (SL) walkable coach with ladders & window grilles."""

import os
from typing import Optional
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import add_box, add_cylinder, clear_scene, export_glb, get_or_create_collection
from common.contract import LHB_FLOOR_Z
from common.materials import get_materials


def _add_vertical_ladder(prefix: str, x_pos: float, y_pos: float, interior, coll, mats):
    """Build compact vertical steel ladder at bay edge clear of center aisle."""
    for dy in (-0.11, 0.11):
        add_cylinder(f"{prefix}_Rail_{dy:+.2f}", 0.015, 1.48, segments=6,
                     center=(x_pos, y_pos + dy, LHB_FLOOR_Z + 1.18),
                     material=mats["galv_steel"], parent=interior, coll=coll)
    for rz in (0.68, 1.02, 1.36, 1.70):
        add_cylinder(f"{prefix}_Rung_{rz:.2f}", 0.012, 0.24, segments=6, axis='Y',
                     center=(x_pos, y_pos, LHB_FLOOR_Z + rz),
                     material=mats["chrome"], parent=interior, coll=coll)


def build_lhb_sl(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("LHB_SL")
    root, _shell, interior = build_lhb_base(
        coll, mats, mats["lhb_red"], mats["lhb_silver"], include_fans=True, window_grilles=True,
    )

    for bay in range(8):
        by = -7.8 + bay * 2.22
        for z_off in (0.46, 1.12, 1.72):
            add_box(f"SL_BerthL_{bay}_{z_off:.2f}", (0.68, 1.72, 0.10), (-1.10, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_blue"], parent=interior, coll=coll)
            add_box(f"SL_FrameL_{bay}_{z_off:.2f}", (0.70, 1.74, 0.03), (-1.10, by, LHB_FLOOR_Z + z_off - 0.06),
                    material=mats["galv_steel"], parent=interior, coll=coll)
        for z_off in (0.46, 1.62):
            add_box(f"SL_SideBerth_{bay}_{z_off:.2f}", (0.62, 1.82, 0.10), (1.16, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_blue"], parent=interior, coll=coll)
        add_box(f"SL_Divider_{bay}", (0.72, 0.06, 2.20), (-1.10, by + 1.06, LHB_FLOOR_Z + 1.10),
                material=mats["interior_cream"], parent=interior, coll=coll)
        _add_vertical_ladder(f"SL_Ladder_{bay}", -0.73, by + 0.96, interior, coll, mats)

    return export_glb(os.path.join(out_dir, "lhb_sl.glb"), [root])
