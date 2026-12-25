"""Blender 4.x generator for hyper-realistic interactive 3D WAP-7 cab interior."""

import os
from typing import Optional
from common.blender4_utils import (
    add_box, add_cylinder, add_uv_quad, clear_scene, export_glb,
    get_or_create_collection, make_empty,
)
from common.materials import get_materials


def _build_crew_figure(name: str, pos, arm_name: str, arm_x: float, shirt_mat, parent, coll, mats):
    crew = make_empty(name, pos, parent=parent, coll=coll)
    add_box(f"{name}_Legs", (0.38, 0.44, 0.16), (0.0, 0.16, 0.04), material=mats["desk_slate"], parent=crew, coll=coll)
    add_box(f"{name}_Torso", (0.42, 0.24, 0.56), (0.0, 0.0, 0.34), material=shirt_mat, parent=crew, coll=coll)
    add_box(f"{name}_Collar", (0.20, 0.18, 0.08), (0.0, 0.04, 0.62), material=mats["uniform_white"], parent=crew, coll=coll)
    for ex in (-0.17, 0.17):
        add_box(f"{name}_Epaulette_{ex:+.2f}", (0.10, 0.08, 0.025), (ex, 0.0, 0.63),
                material=mats["safety_yellow"], parent=crew, coll=coll)
    add_cylinder(f"{name}_Head", 0.11, 0.23, segments=12, center=(0.0, 0.0, 0.74), material=mats["skin_warm"], parent=crew, coll=coll)
    add_cylinder(f"{name}_Cap", 0.125, 0.075, segments=12, center=(0.0, 0.0, 0.85), material=mats["uniform_blue"], parent=crew, coll=coll)
    add_box(f"{name}_CapVisor", (0.20, 0.11, 0.018), (0.0, 0.11, 0.82), material=mats["rubber_black"], parent=crew, coll=coll)
    arm = make_empty(arm_name, (arm_x, 0.08, 0.52), parent=crew, coll=coll)
    add_box(f"{name}_Forearm", (0.09, 0.44, 0.09), (0.0, 0.22, -0.05), material=shirt_mat, parent=arm, coll=coll)
    add_box(f"{name}_Hand", (0.07, 0.08, 0.06), (0.0, 0.44, -0.05), material=mats["skin_warm"], parent=arm, coll=coll)
    return crew


def build_wap7_cab(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("WAP7_CAB")
    cab = make_empty("Cab_Root", (0.0, 0.0, 0.0), coll=coll)

    # Interior floor, walls, ceiling, rear bulkhead, exit door, slim windshield mullion & visors
    add_box("Cab_Floor", (2.98, 2.75, 0.10), (0.0, 0.0, -0.05), material=mats["floor_grey"], parent=cab, coll=coll)
    add_box("Cab_Wall_L", (0.10, 2.75, 2.25), (-1.49, 0.0, 1.12), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Wall_R", (0.10, 2.75, 2.25), (1.49, 0.0, 1.12), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Ceiling", (3.08, 2.80, 0.10), (0.0, 0.0, 2.28), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Bulkhead", (2.98, 0.10, 2.25), (0.0, -1.35, 1.12), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Door_Exit", (0.68, 0.12, 1.88), (0.0, -1.32, 0.94), material=mats["desk_slate"], parent=cab, coll=coll)
    add_box("Cab_Door_Handle", (0.04, 0.05, 0.14), (0.24, -1.24, 0.98), material=mats["chrome"], parent=cab, coll=coll)
    add_box("Cab_Front_Lower", (2.98, 0.22, 0.96), (0.0, 1.32, 0.48), material=mats["desk_slate"], parent=cab, coll=coll)
    add_box("Pillar_FL", (0.18, 0.18, 1.35), (-1.38, 1.28, 1.62), material=mats["desk_slate"], parent=cab, coll=coll)
    add_box("Pillar_FR", (0.18, 0.18, 1.35), (1.38, 1.28, 1.62), material=mats["desk_slate"], parent=cab, coll=coll)
    add_box("Pillar_Mid", (0.045, 0.05, 1.35), (0.0, 1.30, 1.62), material=mats["rubber_black"], parent=cab, coll=coll)
    for vx in (-0.72, 0.72):
        add_box(f"SunVisor_{vx:+.2f}", (0.88, 0.26, 0.03), (vx, 1.14, 2.15),
                rotation=(0.30, 0.0, 0.0), material=mats["rubber_black"], parent=cab, coll=coll)
        add_box(f"WiperMotor_{vx:+.2f}", (0.14, 0.12, 0.10), (vx, 1.22, 1.04),
                material=mats["steel_dark"], parent=cab, coll=coll)
    add_box("Cab_LED_Strip", (1.28, 0.09, 0.04), (0.0, -0.35, 2.21),
            material=mats["led_tube"], parent=cab, coll=coll)

    # Control desk: Desk_Panel sits recessed at +Y=0.33 (Three.js z=-0.33), front face at +Y=0.22 (-Z=-0.22)
    # so all 6 backlit dials, needles, indicator lamps & DDU sit cleanly IN FRONT with zero clipping!
    desk = make_empty("Desk_Main", (0.0, 0.92, 0.92), parent=cab, coll=coll)
    add_box("Desk_Top", (2.82, 0.68, 0.12), (0.0, 0.0, 0.0), material=mats["desk_slate"], bevel=0.02, parent=desk, coll=coll)
    add_box("Desk_Panel", (2.78, 0.22, 0.38), (0.0, 0.33, 0.25), material=mats["steel_dark"], parent=desk, coll=coll)
    add_box("Desk_TrimStrip", (2.80, 0.04, 0.03), (0.0, -0.33, 0.05), material=mats["wap7_red"], parent=desk, coll=coll)

    # Interactive levers & valves mounted cleanly on Desk_Top surface (z=+0.06) with full stems
    add_box("Quadrant_TEBE", (0.14, 0.26, 0.03), (-0.82, -0.10, 0.072), material=mats["chrome"], parent=desk, coll=coll)
    lev_te = make_empty("Lever_TEBE", (-0.82, -0.10, 0.06), parent=desk, coll=coll)
    add_box("Lever_TEBE_Shaft", (0.04, 0.04, 0.28), (0.0, 0.0, 0.14), material=mats["chrome"], parent=lev_te, coll=coll)
    add_box("Lever_TEBE_Grip", (0.14, 0.05, 0.05), (0.0, 0.0, 0.29), material=mats["safety_yellow"], parent=lev_te, coll=coll)

    lev_rev = make_empty("Lever_Reverser", (-0.56, -0.10, 0.06), parent=desk, coll=coll)
    add_box("Lever_Rev_Stem", (0.035, 0.035, 0.10), (0.0, 0.0, 0.05), material=mats["chrome"], parent=lev_rev, coll=coll)
    add_box("Lever_Rev_Grip", (0.04, 0.16, 0.04), (0.0, 0.04, 0.10), material=mats["steel_dark"], parent=lev_rev, coll=coll)

    add_cylinder("Quadrant_A9", 0.11, 0.028, segments=12, center=(-0.28, -0.10, 0.072), material=mats["chrome"], parent=desk, coll=coll)
    v_a9 = make_empty("Valve_A9", (-0.28, -0.10, 0.06), parent=desk, coll=coll)
    add_cylinder("Valve_A9_Stem", 0.022, 0.13, segments=8, center=(0.0, 0.0, 0.065), material=mats["chrome"], parent=v_a9, coll=coll)
    add_box("Valve_A9_Handle", (0.18, 0.045, 0.04), (0.07, 0.0, 0.13), material=mats["wap7_red"], parent=v_a9, coll=coll)

    add_cylinder("Quadrant_SA9", 0.09, 0.028, segments=12, center=(-0.06, -0.10, 0.072), material=mats["chrome"], parent=desk, coll=coll)
    v_sa9 = make_empty("Valve_SA9", (-0.06, -0.10, 0.06), parent=desk, coll=coll)
    add_cylinder("Valve_SA9_Stem", 0.020, 0.10, segments=8, center=(0.0, 0.0, 0.05), material=mats["chrome"], parent=v_sa9, coll=coll)
    add_box("Valve_SA9_Handle", (0.14, 0.04, 0.035), (0.055, 0.0, 0.10), material=mats["wdg4_yellow"], parent=v_sa9, coll=coll)

    for sname, sx in (
        ("Switch_BLDJ", 0.20), ("Switch_ZPT", 0.30), ("Switch_Sander", 0.40),
        ("Switch_Wiper", 0.50), ("Switch_Headlight", 0.60), ("Switch_CabLight", 0.70),
    ):
        sw = make_empty(sname, (sx, -0.10, 0.06), parent=desk, coll=coll)
        add_box(f"{sname}_Knob", (0.04, 0.06, 0.05), (0.0, 0.0, 0.025), material=mats["chrome"], parent=sw, coll=coll)

    add_cylinder("Button_Horn_H", 0.032, 0.04, segments=10, center=(-0.98, -0.16, 0.08), material=mats["lamp_amber"], parent=desk, coll=coll)
    add_cylinder("Button_Horn_L", 0.032, 0.04, segments=10, center=(-0.98, -0.24, 0.08), material=mats["lamp_green"], parent=desk, coll=coll)
    add_box("Pedal_VCD", (0.24, 0.18, 0.05), (-0.75, 0.62, 0.06), material=mats["rubber_black"], parent=cab, coll=coll)

    # Indicator Lamps cleanly below the gauge cluster on the exposed console face
    for lname, lx, lmat in (
        ("Lamp_VCD", -0.78, mats["lamp_amber"]),
        ("Lamp_DJ", -0.62, mats["marker_red"]),
        ("Lamp_LSFI", -0.46, mats["lamp_amber"]),
        ("Lamp_LSSlip", -0.30, mats["lamp_amber"]),
        ("Lamp_Panto", -0.14, mats["lamp_green"]),
    ):
        add_cylinder(lname, 0.024, 0.03, segments=10, axis='Y',
                     center=(lx, 0.205, 0.125), material=lmat, parent=desk, coll=coll)

    # 3x2 Labeled Backlit Dial Atlas faces + animated Needles cleanly in front of Desk_Panel
    dial_specs = [
        ("Needle_Speed", -0.80, 0, 1),
        ("Needle_BP", -0.58, 1, 1),
        ("Needle_FP", -0.36, 2, 1),
        ("Needle_MR", -0.14, 0, 0),
        ("Needle_BC", 0.08, 1, 0),
        ("Needle_KV", 0.30, 2, 0),
    ]
    for nname, nx, col, row in dial_specs:
        add_cylinder(f"{nname}_Bezel", 0.095, 0.022, segments=14, axis='Y',
                     center=(nx, 0.215, 0.28), material=mats["steel_dark"], parent=desk, coll=coll)
        u0, u1 = col / 3.0, (col + 1) / 3.0
        v0, v1 = row / 2.0, (row + 1) / 2.0
        add_uv_quad(
            f"Dial_Face_{nname.replace('Needle_', '')}", 0.17, 0.17,
            center=(nx, 0.198, 0.28), normal_axis='-Y', uv_rect=(u0, v0, u1, v1),
            material=mats["dial_atlas"], parent=desk, coll=coll,
        )
        nd = make_empty(nname, (nx, 0.188, 0.28), parent=desk, coll=coll)
        add_box(f"{nname}_Hand", (0.012, 0.01, 0.068), (0.0, 0.0, 0.03), material=mats["wap7_red"], parent=nd, coll=coll)
        add_cylinder(f"{nname}_Hub", 0.012, 0.018, segments=8, axis='Y',
                     center=(0.0, -0.002, 0.0), material=mats["chrome"], parent=nd, coll=coll)

    # Hooded Screen_DDU + VHF handset cleanly exposed in front of Desk_Panel
    add_box("DDU_Bezel", (0.44, 0.04, 0.30), (0.72, 0.215, 0.26), material=mats["steel_dark"], parent=desk, coll=coll)
    add_box("Screen_DDU", (0.40, 0.025, 0.25), (0.72, 0.198, 0.26), material=mats["steel_dark"], parent=desk, coll=coll)
    add_box("Radio_VHF_Base", (0.14, 0.08, 0.22), (1.16, 0.20, 0.24), material=mats["steel_dark"], parent=desk, coll=coll)
    add_box("Radio_VHF_Handset", (0.10, 0.07, 0.18), (1.16, 0.17, 0.24), material=mats["rubber_black"], parent=desk, coll=coll)

    for sname, sx in (("Seat_LP", -0.75), ("Seat_ALP", 0.75)):
        add_box(sname, (0.48, 0.46, 0.10), (sx, -0.20, 0.56), material=mats["berth_blue"], parent=cab, coll=coll)
        add_box(f"{sname}_Back", (0.48, 0.08, 0.56), (sx, -0.44, 0.88), material=mats["berth_blue"], parent=cab, coll=coll)
        add_cylinder(f"{sname}_Pedestal", 0.08, 0.52, segments=10, center=(sx, -0.20, 0.26), material=mats["steel_dark"], parent=cab, coll=coll)

    _build_crew_figure("Crew_LP", (-0.75, -0.22, 0.62), "Arm_R", 0.22, mats["uniform_blue"], cab, coll, mats)
    _build_crew_figure("Crew_ALP", (0.75, -0.22, 0.62), "Arm_L", -0.22, mats["uniform_white"], cab, coll, mats)

    fan = make_empty("Cab_Fan", (0.0, -0.10, 2.16), parent=cab, coll=coll)
    add_cylinder("Cab_Fan_Hub", 0.065, 0.05, segments=10, center=(0.0, 0.0, 0.01), material=mats["steel_dark"], parent=fan, coll=coll)
    add_box("Cab_Fan_Blade1", (0.58, 0.08, 0.015), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=fan, coll=coll)
    add_box("Cab_Fan_Blade2", (0.08, 0.58, 0.015), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=fan, coll=coll)

    return export_glb(os.path.join(out_dir, "wap7_cab.glb"), [cab])
