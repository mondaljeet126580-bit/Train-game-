"""Blender 4.x generators for 1-in-8.5 (15 km/h) and 1-in-12 (30 km/h) animated switch turnouts."""

import os
from typing import Optional
from common.blender4_utils import add_box, clear_scene, export_glb, get_or_create_collection, make_empty
from common.contract import HALF_GAUGE_M
from common.materials import get_materials


def _build_turnout(out_dir: str, fname: str, blade_len: float, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("TURNOUT")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)

    # Stock rails + PSC turnout sleepers + check rail
    for sx in (-HALF_GAUGE_M, HALF_GAUGE_M):
        add_box(f"StockRail_{sx:+.2f}", (0.09, blade_len * 2.2, 0.17), (sx, blade_len * 0.6, -0.085),
                material=mats["steel_wheel"], parent=root, coll=coll)
    for si in range(6):
        sy = si * (blade_len * 0.28)
        add_box(f"TurnoutSleeper_{si}", (2.95, 0.24, 0.14), (0.0, sy, -0.22),
                material=mats["concrete"], parent=root, coll=coll)

    blade_l = make_empty("Blade_L", (-HALF_GAUGE_M + 0.06, 0.0, -0.08), parent=root, coll=coll)
    add_box("Blade_L_Mesh", (0.065, blade_len, 0.15), (0.0, blade_len / 2, 0.0),
            material=mats["steel_wheel"], parent=blade_l, coll=coll)

    blade_r = make_empty("Blade_R", (HALF_GAUGE_M - 0.06, 0.0, -0.08), parent=root, coll=coll)
    add_box("Blade_R_Mesh", (0.065, blade_len, 0.15), (0.0, blade_len / 2, 0.0),
            material=mats["steel_wheel"], parent=blade_r, coll=coll)

    add_box("Stretcher_Bar", (1.62, 0.12, 0.06), (0.0, 0.85, -0.10), material=mats["steel_dark"], parent=root, coll=coll)
    add_box("Point_Rod", (1.05, 0.06, 0.05), (-1.22, 0.85, -0.08), material=mats["steel_dark"], parent=root, coll=coll)
    add_box("Point_Machine", (0.95, 0.72, 0.42), (-1.75, 0.85, 0.04), material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Point_Cap", (0.98, 0.75, 0.08), (-1.75, 0.85, 0.28), material=mats["safety_yellow"], parent=root, coll=coll)
    add_box("Frog", (0.48, 2.20, 0.17), (HALF_GAUGE_M * 0.75, blade_len * 1.45, -0.085),
            material=mats["steel_dark"], parent=root, coll=coll)

    return export_glb(os.path.join(out_dir, fname), [root])


def build_turnouts(out_dir: str, tex_paths: Optional[dict] = None) -> list:
    return [
        _build_turnout(out_dir, "turnout_1in85.glb", 6.4, tex_paths),
        _build_turnout(out_dir, "turnout_1in12.glb", 10.1, tex_paths),
    ]
