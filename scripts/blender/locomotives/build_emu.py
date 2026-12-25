"""Blender 4.x generator for suburban 3-phase EMU/MEMU motor coach."""

import os
from typing import Optional
from common.blender4_utils import (
    add_box, add_cylinder, add_ribbed_insulator, clear_scene, export_glb,
    get_or_create_collection, make_empty,
)
from common.contract import (
    EMU_BODY_LEN, EMU_BOGIE_CENTER, EMU_WHEEL_DIAM, EMU_WIDTH, HALF_GAUGE_M,
)
from common.materials import get_materials


def build_emu(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("EMU_LOD0")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    body = make_empty("Body", (0.0, 0.0, 0.0), parent=root, coll=coll)

    add_box("Underframe", (EMU_WIDTH - 0.18, EMU_BODY_LEN, 0.30), (0.0, 0.0, 0.98),
            material=mats["steel_dark"], parent=body, coll=coll)
    add_box("Shell_Cream", (EMU_WIDTH, EMU_BODY_LEN, 2.52), (0.0, 0.0, 2.38),
            material=mats["emu_cream"], bevel=0.08, parent=body, coll=coll, smooth_angle_deg=38.0)
    add_box("Band_Purple", (EMU_WIDTH + 0.02, EMU_BODY_LEN + 0.02, 0.62), (0.0, 0.0, 1.56),
            material=mats["emu_purple"], parent=body, coll=coll)
    add_box("Nose_Yellow", (EMU_WIDTH + 0.03, 0.25, 1.20), (0.0, EMU_BODY_LEN / 2 - 0.06, 1.75),
            material=mats["safety_yellow"], parent=body, coll=coll)
    add_box("Roof", (EMU_WIDTH - 0.20, EMU_BODY_LEN - 0.30, 0.28), (0.0, 0.0, 3.76),
            material=mats["wap7_grey_roof"], bevel=0.06, parent=body, coll=coll)
    add_box("Resistor_Grid", (1.80, 4.20, 0.26), (0.0, -3.5, 4.02),
            material=mats["steel_dark"], parent=body, coll=coll)
    add_box("Coupler_F", (0.34, 0.62, 0.30), (0.0, EMU_BODY_LEN / 2 + 0.30, 0.96),
            material=mats["steel_dark"], parent=body, coll=coll)
    add_cylinder("AirHose_F_BP", 0.032, 0.42, segments=8, center=(-0.40, EMU_BODY_LEN / 2 + 0.28, 0.68),
                 material=mats["hose_white"], parent=body, coll=coll)
    add_cylinder("Flasher_Lamp_F", 0.085, 0.09, segments=10, axis='Y',
                 center=(0.0, EMU_BODY_LEN / 2 + 0.08, 2.02), material=mats["flasher_amber"], parent=body, coll=coll)

    add_box("Door_Sliding_L", (0.06, 1.38, 1.92), (-EMU_WIDTH / 2 - 0.01, 2.0, 2.12),
            material=mats["steel_dark"], parent=body, coll=coll)
    add_box("Door_Sliding_R", (0.06, 1.38, 1.92), (EMU_WIDTH / 2 + 0.01, 2.0, 2.12),
            material=mats["steel_dark"], parent=body, coll=coll)
    add_box("Headlight_Twin_F", (0.48, 0.08, 0.22), (0.0, EMU_BODY_LEN / 2 + 0.08, 3.30),
            material=mats["headlight_warm"], parent=body, coll=coll)
    wiper_l = make_empty("Wiper_L", (-0.65, EMU_BODY_LEN / 2 + 0.09, 2.25), parent=body, coll=coll)
    add_box("Wiper_L_Blade", (0.03, 0.03, 0.52), (0.0, 0.0, 0.26), material=mats["rubber_black"], parent=wiper_l, coll=coll)
    wiper_r = make_empty("Wiper_R", (0.65, EMU_BODY_LEN / 2 + 0.09, 2.25), parent=body, coll=coll)
    add_box("Wiper_R_Blade", (0.03, 0.03, 0.52), (0.0, 0.0, 0.26), material=mats["rubber_black"], parent=wiper_r, coll=coll)
    make_empty("Cab_Anchor", (-0.70, EMU_BODY_LEN / 2 - 1.25, 2.68), parent=body, coll=coll)

    panto = make_empty("Panto_M", (0.0, 1.8, 3.92), parent=body, coll=coll)
    ins = make_empty("Insulators", (0.0, 0.0, 0.0), parent=panto, coll=coll)
    for ix in (-0.38, 0.38):
        for iy in (-0.30, 0.30):
            add_ribbed_insulator(f"EMU_Ins_{ix:+.2f}_{iy:+.2f}", 0.07, 0.24, sheds=3,
                                 center=(ix, iy, 0.12), material=mats["insulator_brown"], parent=ins, coll=coll)
    lower = make_empty("LowerArm", (0.0, -0.32, 0.25), parent=panto, coll=coll)
    add_box("Panto_L", (0.58, 1.25, 0.045), (0.0, 0.62, 0.30), material=mats["panto_red"], parent=lower, coll=coll)
    upper = make_empty("UpperArm", (0.0, 1.25, 0.58), parent=lower, coll=coll)
    add_box("Panto_U", (0.58, 1.35, 0.045), (0.0, -0.68, 0.28), material=mats["panto_red"], parent=upper, coll=coll)
    head = make_empty("CollectorHead", (0.0, -1.35, 0.56), parent=upper, coll=coll)
    add_box("Panto_Bow", (1.72, 0.20, 0.04), (0.0, 0.0, 0.01), material=mats["copper_strip"], parent=head, coll=coll)
    add_box("Panto_Carbon", (1.66, 0.06, 0.03), (0.0, 0.0, 0.04), material=mats["carbon_strip"], parent=head, coll=coll)

    r = EMU_WHEEL_DIAM / 2.0
    for bname, by, wstart in (("Bogie_F", EMU_BOGIE_CENTER / 2, 1), ("Bogie_R", -EMU_BOGIE_CENTER / 2, 3)):
        bogie = make_empty(bname, (0.0, by, 0.0), parent=root, coll=coll)
        add_box(f"{bname}_Frame", (2.30, 3.20, 0.28), (0.0, 0.0, r + 0.14),
                material=mats["steel_dark"], parent=bogie, coll=coll)
        for i, oy in enumerate((-1.25, 1.25)):
            w = make_empty(f"Wheel_{wstart + i:02d}", (0.0, oy, r), parent=bogie, coll=coll)
            for sx in (-HALF_GAUGE_M, HALF_GAUGE_M):
                add_cylinder(f"{bname}_Wh_{i}_{sx:.2f}", r, 0.125, segments=14, axis='X',
                             center=(sx, 0.0, 0.0), material=mats["steel_wheel"], parent=w, coll=coll)

    return export_glb(os.path.join(out_dir, "emu_lod0.glb"), [root])
