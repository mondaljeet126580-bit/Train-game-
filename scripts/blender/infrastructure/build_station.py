"""Blender 4.x generators for Mega Junction kit, LC Gate, Obstacles, and SM staff."""

import os
from common.blender4_utils import add_box, add_cylinder, clear_scene, export_glb, get_or_create_collection, make_empty
from common.contract import PLATFORM_HEIGHT_M
from common.materials import get_materials


def build_station_and_props(out_dir: str) -> list:
    results = []
    mats = get_materials()

    # Modular Mega Junction platform segment (40 m bay with canopy & yellow tactile edge)
    clear_scene()
    coll = get_or_create_collection("STATION_MEGA")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("Platform_Slab", (9.2, 40.0, PLATFORM_HEIGHT_M), (0.0, 0.0, PLATFORM_HEIGHT_M / 2),
            material=mats["concrete"], parent=root, coll=coll)
    add_box("Tactile_Edge_L", (0.35, 40.0, 0.04), (-4.25, 0.0, PLATFORM_HEIGHT_M + 0.02),
            material=mats["safety_yellow"], parent=root, coll=coll)
    add_box("Tactile_Edge_R", (0.35, 40.0, 0.04), (4.25, 0.0, PLATFORM_HEIGHT_M + 0.02),
            material=mats["safety_yellow"], parent=root, coll=coll)
    for py in (-14.0, 0.0, 14.0):
        add_cylinder(f"Pillar_{py:.0f}", 0.16, 4.40, segments=10, center=(0.0, py, PLATFORM_HEIGHT_M + 2.2),
                     material=mats["wap7_red"], parent=root, coll=coll)
    add_box("Canopy_Roof", (8.8, 38.0, 0.22), (0.0, 0.0, PLATFORM_HEIGHT_M + 4.48),
            material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Station_Board", (2.8, 0.12, 0.85), (0.0, 0.0, PLATFORM_HEIGHT_M + 3.2),
            material=mats["safety_yellow"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "station_mega_kit.glb"), [root]))

    # Level Crossing Gate with articulated boom barriers
    clear_scene()
    coll = get_or_create_collection("LC_GATE")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("Gate_Cabin", (2.6, 2.2, 2.6), (-5.2, 3.8, 1.3), material=mats["concrete"], parent=root, coll=coll)
    gl = make_empty("LC_Gate_L", (-3.2, -3.5, 1.05), parent=root, coll=coll)
    add_box("LC_Boom_L", (6.4, 0.12, 0.14), (3.2, 0.0, 0.0), material=mats["safety_yellow"], parent=gl, coll=coll)
    gr = make_empty("LC_Gate_R", (3.2, 3.5, 1.05), parent=root, coll=coll)
    add_box("LC_Boom_R", (6.4, 0.12, 0.14), (-3.2, 0.0, 0.0), material=mats["safety_yellow"], parent=gr, coll=coll)
    add_cylinder("Warning_Bell", 0.16, 0.18, segments=10, center=(-3.2, -3.5, 2.2), material=mats["steel_dark"], parent=root, coll=coll)
    add_cylinder("Strobe_Lamp", 0.12, 0.12, segments=10, center=(-3.2, -3.5, 2.55), material=mats["marker_red"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "lc_gate.glb"), [root]))

    # Obstacle pack
    clear_scene()
    coll = get_or_create_collection("OBSTACLES")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    cattle = make_empty("Cattle", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_box("Cattle_Body", (0.68, 1.65, 0.72), (0.0, 0.0, 1.05), material=mats["cattle_brown"], parent=cattle, coll=coll)
    add_box("Cattle_Head", (0.36, 0.42, 0.36), (0.0, 0.96, 1.38), material=mats["cattle_brown"], parent=cattle, coll=coll)
    tree = make_empty("FallenTree", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_cylinder("Tree_Trunk", 0.32, 6.2, segments=10, axis='X', center=(0.0, 0.0, 0.42), material=mats["wood_brown"], parent=tree, coll=coll)
    add_box("Tree_Canopy", (2.6, 2.2, 1.6), (2.2, 0.0, 0.95), material=mats["leaf_green"], parent=tree, coll=coll)
    boulder = make_empty("Boulder", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_box("Boulder_Rock", (1.9, 1.7, 1.4), (0.0, 0.0, 0.7), bevel=0.35, material=mats["rock_grey"], parent=boulder, coll=coll)
    truck = make_empty("StalledTruck", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_box("Truck_Cargo", (2.2, 4.6, 2.2), (0.0, -0.8, 1.8), material=mats["safety_yellow"], parent=truck, coll=coll)
    add_box("Truck_Cab", (2.1, 1.6, 1.8), (0.0, 2.3, 1.6), material=mats["wap7_red"], parent=truck, coll=coll)
    auto = make_empty("StalledAuto", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_box("Auto_Body", (1.35, 2.4, 1.45), (0.0, 0.0, 0.95), material=mats["lamp_green"], parent=auto, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "obstacle_pack.glb"), [root]))

    # Station Master staff with green/red flag & night torch
    clear_scene()
    coll = get_or_create_collection("STAFF_SM")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("SM_Torso", (0.44, 0.24, 0.62), (0.0, 0.0, 1.24), material=mats["uniform_white"], parent=root, coll=coll)
    add_box("SM_Legs", (0.38, 0.22, 0.88), (0.0, 0.0, 0.44), material=mats["uniform_white"], parent=root, coll=coll)
    add_cylinder("SM_Head", 0.12, 0.25, segments=12, center=(0.0, 0.0, 1.68), material=mats["skin_warm"], parent=root, coll=coll)
    arm = make_empty("Arm_Flag", (0.28, 0.0, 1.48), parent=root, coll=coll)
    add_box("Flag_Green", (0.45, 0.03, 0.32), (0.42, 0.0, 0.12), material=mats["lamp_green"], parent=arm, coll=coll)
    add_box("Flag_Red", (0.45, 0.03, 0.32), (0.42, 0.0, 0.12), material=mats["marker_red"], parent=arm, coll=coll)
    add_cylinder("Torch_Mesh", 0.055, 0.26, segments=10, axis='X', center=(0.30, 0.0, 0.0),
                 material=mats["headlight_warm"], parent=arm, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "staff_sm.glb"), [root]))

    return results
