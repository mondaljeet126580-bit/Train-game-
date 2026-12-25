"""Blender 4.x generators for Left-hand 4-Aspect MACLS & Shunt signals."""

import os
from common.blender4_utils import add_box, add_cylinder, clear_scene, export_glb, get_or_create_collection, make_empty
from common.materials import get_materials


def build_signals(out_dir: str) -> list:
    results = []
    mats = get_materials()

    clear_scene()
    coll = get_or_create_collection("SIGNAL_MACLS")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_cylinder("Post", 0.10, 5.20, segments=12, center=(0.0, 0.0, 2.60), material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Aspect_Head", (0.46, 0.24, 1.56), (0.0, 0.10, 4.42), material=mats["rubber_black"], parent=root, coll=coll)
    add_cylinder("Lens_R", 0.105, 0.06, segments=12, axis='Y', center=(0.0, -0.04, 3.90), material=mats["marker_red"], parent=root, coll=coll)
    add_cylinder("Lens_Y1", 0.105, 0.06, segments=12, axis='Y', center=(0.0, -0.04, 4.24), material=mats["lamp_amber"], parent=root, coll=coll)
    add_cylinder("Lens_G", 0.105, 0.06, segments=12, axis='Y', center=(0.0, -0.04, 4.58), material=mats["lamp_green"], parent=root, coll=coll)
    add_cylinder("Lens_Y2", 0.105, 0.06, segments=12, axis='Y', center=(0.0, -0.04, 4.92), material=mats["lamp_amber"], parent=root, coll=coll)

    # Junction Route Feathers
    for fname, fx, fz in (
        ("Feather_L1", -0.36, 5.38), ("Feather_L2", -0.58, 5.62),
        ("Feather_R1", 0.36, 5.38), ("Feather_R2", 0.58, 5.62),
    ):
        add_cylinder(fname, 0.075, 0.05, segments=10, axis='Y', center=(fx, -0.02, fz),
                     material=mats["marker_white"], parent=root, coll=coll)

    # Calling-On miniature C disc + G / A marker boards
    add_cylinder("Lens_C", 0.08, 0.05, segments=10, axis='Y', center=(0.0, -0.03, 3.32),
                 material=mats["lamp_amber"], parent=root, coll=coll)
    add_box("Marker_G", (0.34, 0.04, 0.34), (0.0, -0.02, 2.72), material=mats["safety_yellow"], parent=root, coll=coll)
    add_box("Marker_A", (0.34, 0.04, 0.34), (0.0, -0.02, 2.28), material=mats["uniform_white"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "signal_macls_4a.glb"), [root]))

    # Shunt position-light disc
    clear_scene()
    coll = get_or_create_collection("SIGNAL_SHUNT")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_cylinder("Shunt_Post", 0.07, 1.35, segments=10, center=(0.0, 0.0, 0.675), material=mats["steel_dark"], parent=root, coll=coll)
    add_cylinder("Shunt_Disc", 0.24, 0.08, segments=14, axis='Y', center=(0.0, 0.02, 1.35),
                 material=mats["rubber_black"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "signal_shunt.glb"), [root]))

    return results
