"""Blender 4.x generator for LHB AC 3-Tier (3A) walkable coach with curtains & ladders."""

import os
from typing import Optional
from coaches.build_lhb_common import build_lhb_base
from common.blender4_utils import add_box, add_cylinder, clear_scene, export_glb, get_or_create_collection
from common.contract import LHB_FLOOR_Z
from common.materials import get_materials


def _add_vertical_ladder(prefix: str, x_pos: float, y_pos: float, interior, coll, mats):
    for dy in (-0.11, 0.11):
        add_cylinder(f"{prefix}_Rail_{dy:+.2f}", 0.015, 1.48, segments=6,
                     center=(x_pos, y_pos + dy, LHB_FLOOR_Z + 1.18),
                     material=mats["galv_steel"], parent=interior, coll=coll)
    for rz in (0.68, 1.02, 1.36, 1.70):
        add_cylinder(f"{prefix}_Rung_{rz:.2f}", 0.012, 0.24, segments=6, axis='Y',
                     center=(x_pos, y_pos, LHB_FLOOR_Z + rz),
                     material=mats["chrome"], parent=interior, coll=coll)


def build_lhb_3a(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("LHB_3A")
    root, _shell, interior = build_lhb_base(
        coll, mats, mats["lhb_red"], mats["berth_teal"], include_fans=True, window_grilles=False,
    )

    for bay in range(8):
        by = -7.8 + bay * 2.22
        for z_off in (0.46, 1.12, 1.72):
            add_box(f"3A_BerthL_{bay}_{z_off:.2f}", (0.70, 1.74, 0.11), (-1.08, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_teal"], parent=interior, coll=coll)
            add_box(f"3A_TrimL_{bay}_{z_off:.2f}", (0.72, 1.76, 0.025), (-1.08, by, LHB_FLOOR_Z + z_off - 0.065),
                    material=mats["galv_steel"], parent=interior, coll=coll)
        for z_off in (0.46, 1.62):
            add_box(f"3A_SideBerth_{bay}_{z_off:.2f}", (0.64, 1.82, 0.11), (1.14, by, LHB_FLOOR_Z + z_off),
                    material=mats["berth_teal"], parent=interior, coll=coll)
        # Pleated aisle curtain + ceiling AC louver + vertical steel ladder
        add_box(f"3A_Curtain_{bay}", (0.04, 1.60, 1.95), (-0.64, by, LHB_FLOOR_Z + 1.05),
                material=mats["curtain_blue"], parent=interior, coll=coll)
        add_box(f"3A_CurtainRod_{bay}", (0.03, 1.76, 0.03), (-0.64, by, LHB_FLOOR_Z + 2.04),
                material=mats["chrome"], parent=interior, coll=coll)
        add_box(f"3A_AC_Louver_{bay}", (0.42, 0.24, 0.05), (0.0, by, LHB_FLOOR_Z + 2.48),
                material=mats["lhb_silver"], parent=interior, coll=coll)
        _add_vertical_ladder(f"3A_Ladder_{bay}", -0.71, by + 0.96, interior, coll, mats)

    return export_glb(os.path.join(out_dir, "lhb_3a.glb"), [root])
