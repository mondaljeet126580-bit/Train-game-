"""Blender 4.x generator for interactive 3D WAP-7 cab interior."""

import os
from common.blender4_utils import (
    add_box, add_cylinder, clear_scene, export_glb,
    get_or_create_collection, make_empty,
)
from common.materials import get_materials


def _build_crew_figure(name: str, pos, arm_name: str, arm_x: float, shirt_mat, parent, coll, mats):
    crew = make_empty(name, pos, parent=parent, coll=coll)
    add_box(f"{name}_Torso", (0.42, 0.24, 0.56), (0.0, 0.0, 0.32), material=shirt_mat, parent=crew, coll=coll)
    add_cylinder(f"{name}_Head", 0.11, 0.24, segments=12, center=(0.0, 0.0, 0.72), material=mats["skin_warm"], parent=crew, coll=coll)
    arm = make_empty(arm_name, (arm_x, 0.08, 0.50), parent=crew, coll=coll)
    add_box(f"{name}_Forearm", (0.09, 0.44, 0.09), (0.0, 0.22, -0.05), material=shirt_mat, parent=arm, coll=coll)
    return crew


def build_wap7_cab(out_dir: str) -> dict:
    clear_scene()
    mats = get_materials()
    coll = get_or_create_collection("WAP7_CAB")
    cab = make_empty("Cab_Root", (0.0, 0.0, 0.0), coll=coll)

    # Interior floor, walls, ceiling, rear bulkhead with exit door
    add_box("Cab_Floor", (2.98, 2.75, 0.10), (0.0, 0.0, -0.05), material=mats["floor_grey"], parent=cab, coll=coll)
    add_box("Cab_Wall_L", (0.10, 2.75, 2.25), (-1.49, 0.0, 1.12), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Wall_R", (0.10, 2.75, 2.25), (1.49, 0.0, 1.12), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Ceiling", (3.08, 2.80, 0.10), (0.0, 0.0, 2.28), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Bulkhead", (2.98, 0.10, 2.25), (0.0, -1.35, 1.12), material=mats["interior_cream"], parent=cab, coll=coll)
    add_box("Cab_Door_Exit", (0.68, 0.12, 1.88), (0.0, -1.32, 0.94), material=mats["desk_slate"], parent=cab, coll=coll)
    add_box("Cab_Front_Lower", (2.98, 0.22, 0.98), (0.0, 1.32, 0.49), material=mats["desk_slate"], parent=cab, coll=coll)

    # Main control desk
    desk = make_empty("Desk_Main", (0.0, 0.92, 0.92), parent=cab, coll=coll)
    add_box("Desk_Top", (2.82, 0.68, 0.12), (0.0, 0.0, 0.0), material=mats["desk_slate"], bevel=0.02, parent=desk, coll=coll)
    add_box("Desk_Panel", (2.78, 0.42, 0.26), (0.0, 0.18, 0.18), material=mats["steel_dark"], parent=desk, coll=coll)

    # Interactive levers & valves (pivots centered on shaft axis!)
    lev_te = make_empty("Lever_TEBE", (-0.82, -0.05, 0.08), parent=desk, coll=coll)
    add_box("Lever_TEBE_Shaft", (0.04, 0.04, 0.28), (0.0, 0.0, 0.14), material=mats["chrome"], parent=lev_te, coll=coll)
    add_box("Lever_TEBE_Grip", (0.14, 0.05, 0.05), (0.0, 0.0, 0.29), material=mats["safety_yellow"], parent=lev_te, coll=coll)

    lev_rev = make_empty("Lever_Reverser", (-0.56, -0.05, 0.08), parent=desk, coll=coll)
    add_box("Lever_Rev_Grip", (0.04, 0.16, 0.04), (0.0, 0.04, 0.08), material=mats["steel_dark"], parent=lev_rev, coll=coll)

    v_a9 = make_empty("Valve_A9", (-0.28, -0.04, 0.08), parent=desk, coll=coll)
    add_box("Valve_A9_Handle", (0.18, 0.045, 0.04), (0.06, 0.0, 0.14), material=mats["wap7_red"], parent=v_a9, coll=coll)

    v_sa9 = make_empty("Valve_SA9", (-0.06, -0.04, 0.08), parent=desk, coll=coll)
    add_box("Valve_SA9_Handle", (0.14, 0.04, 0.035), (0.05, 0.0, 0.10), material=mats["wdg4_yellow"], parent=v_sa9, coll=coll)

    for sname, sx in (
        ("Switch_BLDJ", 0.20), ("Switch_ZPT", 0.30), ("Switch_Sander", 0.40),
        ("Switch_Wiper", 0.50), ("Switch_Headlight", 0.60), ("Switch_CabLight", 0.70),
    ):
        sw = make_empty(sname, (sx, -0.04, 0.08), parent=desk, coll=coll)
        add_box(f"{sname}_Knob", (0.04, 0.06, 0.05), (0.0, 0.0, 0.03), material=mats["chrome"], parent=sw, coll=coll)

    add_cylinder("Button_Horn_H", 0.032, 0.04, segments=10, center=(-0.98, -0.14, 0.08), material=mats["lamp_amber"], parent=desk, coll=coll)
    add_cylinder("Button_Horn_L", 0.032, 0.04, segments=10, center=(-0.98, -0.22, 0.08), material=mats["lamp_green"], parent=desk, coll=coll)
    add_box("Pedal_VCD", (0.24, 0.18, 0.05), (-0.75, 0.62, 0.06), material=mats["rubber_black"], parent=cab, coll=coll)

    # Indicator Lamps
    for lname, lx, lmat in (
        ("Lamp_VCD", -0.78, mats["lamp_amber"]),
        ("Lamp_DJ", -0.66, mats["marker_red"]),
        ("Lamp_LSFI", -0.54, mats["lamp_amber"]),
        ("Lamp_LSSlip", -0.42, mats["lamp_amber"]),
        ("Lamp_Panto", -0.30, mats["lamp_green"]),
    ):
        add_cylinder(lname, 0.025, 0.03, segments=10, axis='Y',
                     center=(lx, 0.04, 0.24), material=lmat, parent=desk, coll=coll)

    # Live Dial Needles
    for nname, nx in (
        ("Needle_Speed", -0.68), ("Needle_BP", -0.44), ("Needle_FP", -0.24),
        ("Needle_MR", -0.04), ("Needle_BC", 0.16), ("Needle_KV", 0.36),
    ):
        add_cylinder(f"{nname}_Dial", 0.075, 0.02, segments=14, axis='Y',
                     center=(nx, 0.10, 0.30), material=mats["uniform_white"], parent=desk, coll=coll)
        nd = make_empty(nname, (nx, 0.08, 0.30), parent=desk, coll=coll)
        add_box(f"{nname}_Hand", (0.012, 0.01, 0.062), (0.0, 0.0, 0.028), material=mats["wap7_red"], parent=nd, coll=coll)

    add_box("Screen_DDU", (0.34, 0.03, 0.22), (0.76, 0.12, 0.28), material=mats["steel_dark"], parent=desk, coll=coll)
    add_box("Radio_VHF_Handset", (0.10, 0.08, 0.18), (1.16, 0.06, 0.22), material=mats["rubber_black"], parent=desk, coll=coll)

    # Seats, Crew LP & ALP, Cab Fan
    add_box("Seat_LP", (0.48, 0.46, 0.10), (-0.75, -0.20, 0.56), material=mats["berth_blue"], parent=cab, coll=coll)
    add_box("Seat_ALP", (0.48, 0.46, 0.10), (0.75, -0.20, 0.56), material=mats["berth_blue"], parent=cab, coll=coll)
    _build_crew_figure("Crew_LP", (-0.75, -0.22, 0.62), "Arm_R", 0.22, mats["uniform_blue"], cab, coll, mats)
    _build_crew_figure("Crew_ALP", (0.75, -0.22, 0.62), "Arm_L", -0.22, mats["uniform_white"], cab, coll, mats)

    fan = make_empty("Cab_Fan", (0.0, -0.10, 2.16), parent=cab, coll=coll)
    add_box("Cab_Fan_Blade1", (0.58, 0.08, 0.015), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=fan, coll=coll)
    add_box("Cab_Fan_Blade2", (0.08, 0.58, 0.015), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=fan, coll=coll)

    return export_glb(os.path.join(out_dir, "wap7_cab.glb"), [cab])
