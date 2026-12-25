"""Blender 4.x generators for Mega Junction kit (FOB/benches/water/tea), LC Gate (+road vehicles), Obstacles & SM staff."""

import math
import os
from typing import Optional
from common.blender4_utils import (
    add_box, add_cylinder, add_uv_quad, clear_scene,
    export_glb, get_or_create_collection, make_empty,
)
from common.contract import PLATFORM_HEIGHT_M
from common.materials import get_materials


def _add_waiting_truck(prefix: str, x: float, y: float, yaw: float, parent, coll, mats):
    """Parked Indian highway cargo truck facing the LC road (away from rail clearance)."""
    g = make_empty(prefix, (x, y, 0.0), parent=parent, coll=coll)
    g.rotation_euler = (0.0, 0.0, yaw)
    add_box(f"{prefix}_Cargo", (2.15, 4.40, 2.25), (0.0, -0.75, 1.92), material=mats["safety_yellow"], parent=g, coll=coll)
    add_box(f"{prefix}_Cab", (2.05, 1.55, 1.85), (0.0, 2.22, 1.65), material=mats["truck_blue"], parent=g, coll=coll)
    add_box(f"{prefix}_Crown", (2.08, 0.90, 0.34), (0.0, 2.10, 2.72), material=mats["tea_orange"], parent=g, coll=coll)
    add_box(f"{prefix}_Windshield", (1.76, 0.08, 0.62), (0.0, 2.98, 2.02), material=mats["glass_cab"], parent=g, coll=coll)
    for wx in (-0.98, 0.98):
        for wy in (-2.05, 1.95):
            add_cylinder(f"{prefix}_Wh_{wx:+.1f}_{wy:+.1f}", 0.44, 0.28, segments=10, axis='X',
                         center=(wx, wy, 0.44), material=mats["rubber_black"], parent=g, coll=coll)


def _add_waiting_auto(prefix: str, x: float, y: float, yaw: float, parent, coll, mats):
    """Iconic Indian green/yellow three-wheeler auto-rickshaw."""
    g = make_empty(prefix, (x, y, 0.0), parent=parent, coll=coll)
    g.rotation_euler = (0.0, 0.0, yaw)
    add_box(f"{prefix}_Lower", (1.28, 2.25, 0.72), (0.0, 0.0, 0.58), material=mats["auto_green"], parent=g, coll=coll)
    add_box(f"{prefix}_Canopy", (1.30, 2.10, 0.72), (0.0, -0.05, 1.32), material=mats["safety_yellow"], parent=g, coll=coll)
    add_box(f"{prefix}_Windshield", (1.12, 0.06, 0.46), (0.0, 1.06, 1.18), material=mats["glass_cab"], parent=g, coll=coll)
    add_cylinder(f"{prefix}_Wh_F", 0.22, 0.14, segments=8, axis='X', center=(0.0, 0.92, 0.22), material=mats["rubber_black"], parent=g, coll=coll)
    for wx in (-0.56, 0.56):
        add_cylinder(f"{prefix}_Wh_{wx:+.1f}", 0.22, 0.14, segments=8, axis='X', center=(wx, -0.78, 0.22), material=mats["rubber_black"], parent=g, coll=coll)


def _add_waiting_car(prefix: str, x: float, y: float, yaw: float, parent, coll, mats):
    g = make_empty(prefix, (x, y, 0.0), parent=parent, coll=coll)
    g.rotation_euler = (0.0, 0.0, yaw)
    add_box(f"{prefix}_Body", (1.68, 3.85, 0.68), (0.0, 0.0, 0.64), material=mats["uniform_white"], parent=g, coll=coll)
    add_box(f"{prefix}_Cabin", (1.50, 2.05, 0.58), (0.0, -0.25, 1.24), material=mats["uniform_white"], parent=g, coll=coll)
    add_box(f"{prefix}_Glass", (1.42, 2.10, 0.36), (0.0, -0.25, 1.24), material=mats["glass_cab"], parent=g, coll=coll)
    for wx in (-0.78, 0.78):
        for wy in (-1.22, 1.22):
            add_cylinder(f"{prefix}_Wh_{wx:+.1f}_{wy:+.1f}", 0.30, 0.18, segments=8, axis='X',
                         center=(wx, wy, 0.30), material=mats["rubber_black"], parent=g, coll=coll)


def build_station_and_props(out_dir: str, tex_paths: Optional[dict] = None) -> list:
    results = []
    mats = get_materials(tex_paths)

    # Modular Mega Junction platform segment (40 m bay with tactile strip, trilingual board, FOB, benches, water booth, tea stall)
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
        add_box(f"CanopyRafter_{py:.0f}", (8.6, 0.14, 0.22), (0.0, py, PLATFORM_HEIGHT_M + 4.30),
                material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Canopy_Roof", (8.8, 38.0, 0.22), (0.0, 0.0, PLATFORM_HEIGHT_M + 4.48),
            material=mats["galv_steel"], parent=root, coll=coll)
    add_box("Canopy_LED_Strip", (0.14, 24.0, 0.05), (2.2, 0.0, PLATFORM_HEIGHT_M + 4.24),
            material=mats["led_tube"], parent=root, coll=coll)

    # Trilingual Indian Railways yellow station board (both faces textured)
    add_box("Station_Board_Frame", (2.88, 0.10, 1.06), (0.0, 0.0, PLATFORM_HEIGHT_M + 3.2),
            material=mats["steel_dark"], parent=root, coll=coll)
    add_uv_quad("Station_Board", 2.80, 1.00, center=(0.0, -0.06, PLATFORM_HEIGHT_M + 3.2),
                normal_axis='-Y', material=mats["station_board_tex"], parent=root, coll=coll)
    add_uv_quad("Station_Board_Rear", 2.80, 1.00, center=(0.0, 0.06, PLATFORM_HEIGHT_M + 3.2),
                normal_axis='+Y', material=mats["station_board_tex"], parent=root, coll=coll)

    # Platform benches (concrete legs + wood/red seat slats)
    for by in (-9.5, 9.5):
        add_box(f"Bench_Seat_{by:+.1f}", (0.62, 2.20, 0.08), (-1.4, by, PLATFORM_HEIGHT_M + 0.46),
                material=mats["wood_brown"], parent=root, coll=coll)
        add_box(f"Bench_Back_{by:+.1f}", (0.08, 2.20, 0.48), (-1.68, by, PLATFORM_HEIGHT_M + 0.74),
                material=mats["wap7_red"], parent=root, coll=coll)
        for ly in (-0.85, 0.85):
            add_box(f"Bench_Leg_{by:+.1f}_{ly:+.1f}", (0.56, 0.12, 0.44), (-1.4, by + ly, PLATFORM_HEIGHT_M + 0.22),
                    material=mats["concrete"], parent=root, coll=coll)

    # Drinking water tap booth (blue tiled plinth + twin brass taps + shelter)
    add_box("WaterBooth_Plinth", (1.65, 2.40, 0.90), (-2.6, -4.5, PLATFORM_HEIGHT_M + 0.45),
            material=mats["tile_blue"], parent=root, coll=coll)
    add_box("WaterBooth_Back", (0.14, 2.40, 1.35), (-3.35, -4.5, PLATFORM_HEIGHT_M + 1.56),
            material=mats["tile_blue"], parent=root, coll=coll)
    add_box("WaterBooth_Roof", (1.85, 2.60, 0.14), (-2.6, -4.5, PLATFORM_HEIGHT_M + 2.28),
            material=mats["galv_steel"], parent=root, coll=coll)
    for ty in (-5.0, -4.0):
        add_cylinder(f"WaterTap_{ty:.1f}", 0.035, 0.20, segments=6, axis='X',
                     center=(-2.15, ty, PLATFORM_HEIGHT_M + 1.05), material=mats["brass"], parent=root, coll=coll)

    # Iconic Indian Railways Tea Stall (orange/green awning + counter + kettle urns)
    add_box("TeaStall_Counter", (1.75, 2.80, 0.98), (-2.4, 5.2, PLATFORM_HEIGHT_M + 0.49),
            material=mats["tea_orange"], parent=root, coll=coll)
    add_box("TeaStall_Canopy", (2.10, 3.00, 0.18), (-2.4, 5.2, PLATFORM_HEIGHT_M + 2.38),
            material=mats["tea_green"], parent=root, coll=coll)
    for py in (3.95, 6.45):
        add_cylinder(f"TeaStall_Post_{py:.1f}", 0.045, 2.30, segments=6,
                     center=(-1.62, py, PLATFORM_HEIGHT_M + 1.15), material=mats["steel_dark"], parent=root, coll=coll)
    for uy in (4.65, 5.35):
        add_cylinder(f"TeaUrn_{uy:.2f}", 0.16, 0.34, segments=8,
                     center=(-2.10, uy, PLATFORM_HEIGHT_M + 1.15), material=mats["chrome"], parent=root, coll=coll)

    # Foot Over Bridge (FOB) steel truss span & stairs rising above canopy
    add_box("FOB_Deck", (16.0, 2.40, 0.28), (5.5, 16.0, PLATFORM_HEIGHT_M + 6.40),
            material=mats["concrete"], parent=root, coll=coll)
    for ty in (14.85, 17.15):
        add_box(f"FOB_Truss_{ty:.1f}", (16.0, 0.16, 1.50), (5.5, ty, PLATFORM_HEIGHT_M + 7.25),
                material=mats["fob_blue"], parent=root, coll=coll)
    add_box("FOB_Roof", (16.2, 2.60, 0.14), (5.5, 16.0, PLATFORM_HEIGHT_M + 8.15),
            material=mats["galv_steel"], parent=root, coll=coll)
    add_box("FOB_Stairs", (2.10, 8.20, 0.28), (-2.1, 10.6, PLATFORM_HEIGHT_M + 3.20),
            rotation=(math.radians(40.0), 0.0, 0.0), material=mats["fob_blue"], parent=root, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "station_mega_kit.glb"), [root]))

    # Level Crossing Gate with striped booms, counterweights, apron & waiting Indian road vehicles
    clear_scene()
    coll = get_or_create_collection("LC_GATE")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("Road_Apron", (28.0, 6.20, 0.06), (0.0, 0.0, -0.02), material=mats["asphalt"], parent=root, coll=coll)
    for sb in (-4.4, 4.4):
        add_box(f"SpeedBreaker_{sb:+.1f}", (0.55, 6.0, 0.10), (sb, 0.0, 0.02), material=mats["safety_yellow"], parent=root, coll=coll)
    add_box("Gate_Cabin", (2.6, 2.2, 2.6), (-5.2, 3.8, 1.3), material=mats["concrete"], parent=root, coll=coll)
    add_box("Gate_CabinRoof", (3.0, 2.6, 0.22), (-5.2, 3.8, 2.72), material=mats["wap7_red"], parent=root, coll=coll)

    gl = make_empty("LC_Gate_L", (-3.2, -3.5, 1.05), parent=root, coll=coll)
    add_box("LC_Boom_L", (6.4, 0.12, 0.14), (3.2, 0.0, 0.0), material=mats["safety_yellow"], parent=gl, coll=coll)
    for bx in (0.9, 2.1, 3.3, 4.5, 5.7):
        add_box(f"LC_Stripe_L_{bx:.1f}", (0.55, 0.14, 0.16), (bx, 0.0, 0.0), material=mats["rubber_black"], parent=gl, coll=coll)
    add_cylinder("LC_StopDisc_L", 0.28, 0.04, segments=12, axis='Y', center=(3.2, -0.08, 0.0),
                 material=mats["marker_red"], parent=gl, coll=coll)
    add_box("LC_Counter_L", (0.72, 0.24, 0.36), (-0.42, 0.0, 0.0), material=mats["steel_dark"], parent=gl, coll=coll)

    gr = make_empty("LC_Gate_R", (3.2, 3.5, 1.05), parent=root, coll=coll)
    add_box("LC_Boom_R", (6.4, 0.12, 0.14), (-3.2, 0.0, 0.0), material=mats["safety_yellow"], parent=gr, coll=coll)
    for bx in (-0.9, -2.1, -3.3, -4.5, -5.7):
        add_box(f"LC_Stripe_R_{bx:.1f}", (0.55, 0.14, 0.16), (bx, 0.0, 0.0), material=mats["rubber_black"], parent=gr, coll=coll)
    add_cylinder("LC_StopDisc_R", 0.28, 0.04, segments=12, axis='Y', center=(-3.2, 0.08, 0.0),
                 material=mats["marker_red"], parent=gr, coll=coll)
    add_box("LC_Counter_R", (0.72, 0.24, 0.36), (0.42, 0.0, 0.0), material=mats["steel_dark"], parent=gr, coll=coll)

    add_cylinder("Warning_Bell", 0.16, 0.18, segments=10, center=(-3.2, -3.5, 2.2), material=mats["steel_dark"], parent=root, coll=coll)
    add_cylinder("Strobe_Lamp", 0.12, 0.12, segments=10, center=(-3.2, -3.5, 2.55), material=mats["marker_red"], parent=root, coll=coll)

    # Waiting Indian road vehicles cleanly stopped behind closed booms (never clips tracks!)
    _add_waiting_truck("Wait_Truck_L", -9.2, -1.6, math.radians(-90.0), root, coll, mats)
    _add_waiting_auto("Wait_Auto_L", -7.2, 1.4, math.radians(-90.0), root, coll, mats)
    _add_waiting_car("Wait_Car_R", 8.6, 1.6, math.radians(90.0), root, coll, mats)
    _add_waiting_auto("Wait_Auto_R", 6.8, -1.4, math.radians(90.0), root, coll, mats)
    results.append(export_glb(os.path.join(out_dir, "lc_gate.glb"), [root]))

    # Enhanced Obstacle Pack
    clear_scene()
    coll = get_or_create_collection("OBSTACLES")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    cattle = make_empty("Cattle", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_box("Cattle_Body", (0.68, 1.65, 0.72), (0.0, 0.0, 1.05), material=mats["cattle_brown"], parent=cattle, coll=coll)
    add_box("Cattle_Hump", (0.42, 0.44, 0.24), (0.0, 0.42, 1.48), material=mats["cattle_brown"], parent=cattle, coll=coll)
    add_box("Cattle_Head", (0.36, 0.42, 0.36), (0.0, 0.96, 1.38), material=mats["cattle_brown"], parent=cattle, coll=coll)
    for hx in (-0.18, 0.18):
        add_cylinder(f"Cattle_Horn_{hx:+.2f}", 0.03, 0.24, segments=6, center=(hx, 0.98, 1.62),
                     rotation=(0.0, hx * 1.4, 0.0), material=mats["uniform_white"], parent=cattle, coll=coll)
    for lx in (-0.22, 0.22):
        for ly in (-0.58, 0.58):
            add_box(f"Cattle_Leg_{lx:+.1f}_{ly:+.1f}", (0.14, 0.14, 0.72), (lx, ly, 0.36),
                    material=mats["cattle_brown"], parent=cattle, coll=coll)

    tree = make_empty("FallenTree", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_cylinder("Tree_Trunk", 0.32, 6.2, segments=10, axis='X', center=(0.0, 0.0, 0.42), material=mats["wood_brown"], parent=tree, coll=coll)
    add_cylinder("Tree_Branch", 0.16, 2.2, segments=8, axis='Y', center=(1.2, 0.8, 0.72),
                 rotation=(0.0, 0.0, 0.5), material=mats["wood_brown"], parent=tree, coll=coll)
    add_box("Tree_Canopy", (2.6, 2.2, 1.6), (2.2, 0.0, 0.95), material=mats["leaf_green"], parent=tree, coll=coll)

    boulder = make_empty("Boulder", (0.0, 0.0, 0.0), parent=root, coll=coll)
    add_box("Boulder_Rock", (1.9, 1.7, 1.4), (0.0, 0.0, 0.7), bevel=0.35, material=mats["rock_grey"], parent=boulder, coll=coll)
    add_box("Boulder_Sub", (0.85, 0.75, 0.60), (1.1, 0.4, 0.30), bevel=0.18, material=mats["rock_grey"], parent=boulder, coll=coll)

    truck = make_empty("StalledTruck", (0.0, 0.0, 0.0), parent=root, coll=coll)
    _add_waiting_truck("TruckMesh", 0.0, 0.0, 0.0, truck, coll, mats)
    auto = make_empty("StalledAuto", (0.0, 0.0, 0.0), parent=root, coll=coll)
    _add_waiting_auto("AutoMesh", 0.0, 0.0, 0.0, auto, coll, mats)
    results.append(export_glb(os.path.join(out_dir, "obstacle_pack.glb"), [root]))

    # Station Master staff with peaked cap, green/red flag & hooded night torch
    clear_scene()
    coll = get_or_create_collection("STAFF_SM")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    add_box("SM_Torso", (0.44, 0.24, 0.62), (0.0, 0.0, 1.24), material=mats["uniform_white"], parent=root, coll=coll)
    add_box("SM_Belt", (0.46, 0.26, 0.06), (0.0, 0.0, 0.96), material=mats["rubber_black"], parent=root, coll=coll)
    add_box("SM_Legs", (0.38, 0.22, 0.88), (0.0, 0.0, 0.44), material=mats["uniform_white"], parent=root, coll=coll)
    add_cylinder("SM_Head", 0.12, 0.25, segments=12, center=(0.0, 0.0, 1.68), material=mats["skin_warm"], parent=root, coll=coll)
    add_cylinder("SM_Cap", 0.135, 0.08, segments=12, center=(0.0, 0.0, 1.81), material=mats["uniform_blue"], parent=root, coll=coll)
    arm = make_empty("Arm_Flag", (0.28, 0.0, 1.48), parent=root, coll=coll)
    add_cylinder("Flag_Pole", 0.016, 0.62, segments=6, axis='X', center=(0.28, 0.0, 0.06), material=mats["wood_brown"], parent=arm, coll=coll)
    add_box("Flag_Green", (0.45, 0.03, 0.32), (0.42, 0.0, 0.12), material=mats["lamp_green"], parent=arm, coll=coll)
    add_box("Flag_Red", (0.45, 0.03, 0.32), (0.42, 0.0, 0.12), material=mats["marker_red"], parent=arm, coll=coll)
    add_cylinder("Torch_Mesh", 0.055, 0.26, segments=10, axis='X', center=(0.30, 0.0, 0.0),
                 material=mats["headlight_warm"], parent=arm, coll=coll)
    results.append(export_glb(os.path.join(out_dir, "staff_sm.glb"), [root]))

    return results
