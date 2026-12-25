"""Blender 4.x generators for Left-hand 4-Aspect MACLS (with sun hoods & ladder) & Shunt signals."""

import math
import os
from typing import Optional
from common.blender4_utils import (
    add_box, add_cylinder, add_open_cylinder_hood, clear_scene,
    export_glb, get_or_create_collection, make_empty,
)
from common.materials import get_materials


def build_signals(out_dir: str, tex_paths: Optional[dict] = None) -> list:
    results = []
    mats = get_materials(tex_paths)

    clear_scene()
    coll = get_or_create_collection("SIGNAL_MACLS")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("Plinth", (0.68, 0.68, 0.34), (0.0, 0.0, 0.17), material=mats["concrete"], parent=root, coll=coll)
    add_cylinder("Post", 0.10, 5.20, segments=12, center=(0.0, 0.0, 2.60), material=mats["galv_steel"], parent=root, coll=coll)
    add_box("RelayBox", (0.48, 0.34, 0.68), (0.0, 0.30, 1.32), material=mats["galv_steel"], parent=root, coll=coll)
    # Rear maintenance ladder rails + rungs
    for lx in (-0.18, 0.18):
        add_cylinder(f"LadderRail_{lx:+.2f}", 0.018, 4.40, segments=6, center=(lx, 0.24, 2.55),
                     material=mats["steel_dark"], parent=root, coll=coll)
    for lz in (0.85, 1.35, 1.85, 2.35, 2.85, 3.35, 3.85, 4.35):
        add_box(f"LadderRung_{lz:.2f}", (0.38, 0.025, 0.025), (0.0, 0.24, lz),
                material=mats["steel_dark"], parent=root, coll=coll)

    # Signal head with white high-vis border backing + cylindrical visor sun hoods
    add_box("Aspect_Head", (0.50, 0.24, 1.62), (0.0, 0.10, 4.42), material=mats["rubber_black"], parent=root, coll=coll)
    add_box("Aspect_Border", (0.56, 0.03, 1.68), (0.0, 0.01, 4.42), material=mats["uniform_white"], parent=root, coll=coll)
    for lname, lz, lmat in (
        ("Lens_R", 3.90, mats["marker_red"]),
        ("Lens_Y1", 4.24, mats["lamp_amber"]),
        ("Lens_G", 4.58, mats["lamp_green"]),
        ("Lens_Y2", 4.92, mats["lamp_amber"]),
    ):
        add_cylinder(lname, 0.105, 0.06, segments=12, axis='Y', center=(0.0, -0.04, lz),
                     material=lmat, parent=root, coll=coll)
        add_open_cylinder_hood(f"Hood_{lname}", 0.125, 0.28, segments=10, center=(0.0, -0.03, lz),
                               material=mats["rubber_black"], parent=root, coll=coll)

    # Junction Route Feathers with strut arms & mini sun hoods
    for side_s, tag in ((-1.0, "L"), (1.0, "R")):
        add_box(f"FeatherArm_{tag}", (0.72, 0.05, 0.06), (side_s * 0.36, 0.04, 5.42),
                rotation=(0.0, side_s * math.radians(-26.0), 0.0), material=mats["steel_dark"], parent=root, coll=coll)
    for fname, fx, fz in (
        ("Feather_L1", -0.36, 5.38), ("Feather_L2", -0.58, 5.62),
        ("Feather_R1", 0.36, 5.38), ("Feather_R2", 0.58, 5.62),
    ):
        add_cylinder(fname, 0.075, 0.05, segments=10, axis='Y', center=(fx, -0.02, fz),
                     material=mats["marker_white"], parent=root, coll=coll)
        add_open_cylinder_hood(f"Hood_{fname}", 0.09, 0.16, segments=8, center=(fx, -0.02, fz),
                               material=mats["rubber_black"], parent=root, coll=coll)

    # Calling-On miniature C disc + sun hood + G / A marker boards
    add_cylinder("Lens_C_Housing", 0.13, 0.12, segments=10, axis='Y', center=(0.0, 0.03, 3.32),
                 material=mats["rubber_black"], parent=root, coll=coll)
    add_cylinder("Lens_C", 0.08, 0.05, segments=10, axis='Y', center=(0.0, -0.03, 3.32),
                 material=mats["lamp_amber"], parent=root, coll=coll)
    add_open_cylinder_hood("Hood_Lens_C", 0.095, 0.18, segments=8, center=(0.0, -0.02, 3.32),
                           material=mats["rubber_black"], parent=root, coll=coll)
    add_box("Marker_G", (0.34, 0.04, 0.34), (0.0, -0.02, 2.72), material=mats["safety_yellow"], parent=root, coll=coll)
    add_box("Marker_A", (0.34, 0.04, 0.34), (0.0, -0.02, 2.28), material=mats["uniform_white"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "signal_macls_4a.glb"), [root]))

    # Shunt position-light disc
    clear_scene()
    coll = get_or_create_collection("SIGNAL_SHUNT")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("Shunt_Plinth", (0.42, 0.42, 0.22), (0.0, 0.0, 0.11), material=mats["concrete"], parent=root, coll=coll)
    add_cylinder("Shunt_Post", 0.07, 1.35, segments=10, center=(0.0, 0.0, 0.675), material=mats["steel_dark"], parent=root, coll=coll)
    add_cylinder("Shunt_Disc", 0.24, 0.08, segments=14, axis='Y', center=(0.0, 0.02, 1.35),
                 material=mats["rubber_black"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "signal_shunt.glb"), [root]))

    return results
