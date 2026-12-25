"""Blender 4.x generators for 25kV OHE masts, portals, Neutral Section & warning boards."""

import os
from common.blender4_utils import add_box, add_cylinder, clear_scene, export_glb, get_or_create_collection, make_empty
from common.contract import OHE_CONTACT_WIRE_Z, OHE_MESSENGER_WIRE_Z, TRACK_CENTER_SPACING_M
from common.materials import get_materials


def build_ohe_assets(out_dir: str) -> list:
    results = []
    mats = get_materials()

    # Single cantilever mast
    clear_scene()
    coll = get_or_create_collection("OHE_MAST")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("Mast_Column", (0.24, 0.24, 7.60), (-2.65, 0.0, 3.80), material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Foundation", (0.68, 0.68, 0.50), (-2.65, 0.0, 0.25), material=mats["concrete"], parent=root, coll=coll)
    add_box("Bracket_Arm", (2.85, 0.08, 0.08), (-1.22, 0.0, OHE_MESSENGER_WIRE_Z), material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Register_Arm", (2.75, 0.06, 0.06), (-1.28, 0.0, OHE_CONTACT_WIRE_Z + 0.14), material=mats["galv_steel"], parent=root, coll=coll)
    add_cylinder("Stay_Insulator", 0.09, 0.42, segments=10, axis='X', center=(-2.12, 0.0, OHE_MESSENGER_WIRE_Z),
                 material=mats["insulator_brown"], parent=root, coll=coll)
    add_cylinder("Bracket_Insulator", 0.09, 0.42, segments=10, axis='X', center=(-2.12, 0.0, OHE_CONTACT_WIRE_Z + 0.14),
                 material=mats["insulator_brown"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "ohe_mast_single.glb"), [root]))

    # 4-line trunk portal
    clear_scene()
    coll = get_or_create_collection("OHE_PORTAL")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    span = TRACK_CENTER_SPACING_M * 4.0 + 3.2
    for sx in (-span / 2, span / 2):
        add_box(f"Portal_Leg_{sx:+.1f}", (0.34, 0.38, 8.20), (sx, 0.0, 4.10), material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Portal_Boom", (span + 0.4, 0.32, 0.56), (0.0, 0.0, 7.65), material=mats["galv_steel"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "ohe_portal_4line.glb"), [root]))

    # Neutral Section PTFE assembly
    clear_scene()
    coll = get_or_create_collection("OHE_NS")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_cylinder("PTFE_Tube", 0.055, 6.20, segments=10, axis='Y', center=(0.0, 0.0, OHE_CONTACT_WIRE_Z),
                 material=mats["insulator_brown"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "ohe_neutral_section.glb"), [root]))

    # Reflective Warning Boards
    for fname, color_key in (
        ("board_ns_500m.glb", "safety_yellow"),
        ("board_ns_250m.glb", "safety_yellow"),
        ("board_ns_open_dj.glb", "wap7_red"),
        ("board_ns_close_dj.glb", "lamp_green"),
    ):
        clear_scene()
        coll = get_or_create_collection("NS_BOARD")
        root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
        add_box("Post", (0.10, 0.10, 3.0), (-2.35, 0.0, 1.5), material=mats["steel_dark"], parent=root, coll=coll)
        add_box("Board_Plate", (0.95, 0.06, 0.72), (-2.35, 0.04, 2.85), material=mats[color_key], parent=root, coll=coll)
        results.append(export_glb(os.path.join(out_dir, fname), [root]))

    return results
