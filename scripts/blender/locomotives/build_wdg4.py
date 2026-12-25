"""Blender 4.x generator for EMD WDG-4 diesel-electric freight locomotive."""

import os
from typing import Optional
from common.blender4_utils import (
    add_box, add_cylinder, clear_scene, export_glb,
    get_or_create_collection, make_empty,
)
from common.contract import (
    HALF_GAUGE_M, WDG4_BODY_LEN, WDG4_BOGIE_CENTER,
    WDG4_WHEEL_DIAM, WDG4_WIDTH,
)
from common.materials import get_materials


def build_wdg4(out_dir: str, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection("WDG4_LOD0")
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    body = make_empty("Body", (0.0, 0.0, 0.0), parent=root, coll=coll)

    add_box("Underframe", (WDG4_WIDTH, WDG4_BODY_LEN, 0.38), (0.0, 0.0, 1.24),
            material=mats["steel_dark"], bevel=0.04, parent=body, coll=coll)
    add_box("FuelTank", (2.45, 7.20, 0.68), (0.0, 0.0, 0.72),
            material=mats["steel_dark"], parent=body, coll=coll)
    add_box("LongHood", (2.20, 13.80, 2.25), (0.0, -2.4, 2.52),
            material=mats["wdg4_blue"], bevel=0.05, parent=body, coll=coll)
    add_box("RadiatorFlare", (2.98, 5.20, 0.76), (0.0, -5.8, 3.38),
            material=mats["wdg4_silver"], bevel=0.05, parent=body, coll=coll)
    for ry in (-7.2, -5.8, -4.4):
        add_cylinder(f"RadFan_{ry:.1f}", 0.56, 0.08, segments=12, center=(0.0, ry, 3.78),
                     material=mats["steel_dark"], parent=body, coll=coll)
    add_box("ShortHood", (2.88, 2.60, 1.55), (0.0, 7.8, 2.18),
            material=mats["wdg4_blue"], bevel=0.06, parent=body, coll=coll)
    add_box("YellowStripe", (WDG4_WIDTH + 0.02, WDG4_BODY_LEN - 0.5, 0.32), (0.0, 0.0, 1.55),
            material=mats["wdg4_yellow"], parent=body, coll=coll)
    add_box("CabHouse", (3.00, 3.20, 2.62), (0.0, 5.1, 2.74),
            material=mats["wdg4_blue"], bevel=0.06, parent=body, coll=coll)
    add_box("Cab_Glass", (2.60, 0.14, 0.78), (0.0, 6.72, 3.32),
            material=mats["glass_cab"], parent=body, coll=coll)
    for sx in (-1.38, 1.38):
        add_box(f"WalkwayRail_{sx:+.2f}", (0.04, 13.6, 0.96), (sx, -2.2, 1.92),
                material=mats["safety_yellow"], parent=body, coll=coll)

    # Couplers + twin air-brake hoses
    for end_s, tag in ((1.0, "F"), (-1.0, "R")):
        ey = end_s * (WDG4_BODY_LEN / 2.0)
        add_box(f"Coupler_{tag}", (0.38, 0.72, 0.32), (0.0, ey + end_s * 0.36, 1.08),
                material=mats["steel_dark"], parent=body, coll=coll)
        add_cylinder(f"AirHose_{tag}_BP", 0.036, 0.48, segments=8, center=(-0.44, ey + end_s * 0.38, 0.74),
                     material=mats["hose_white"], parent=body, coll=coll)
        add_cylinder(f"AirHose_{tag}_FP", 0.036, 0.48, segments=8, center=(0.44, ey + end_s * 0.38, 0.74),
                     material=mats["hose_red"], parent=body, coll=coll)

    add_cylinder("Exhaust_Stack", 0.28, 0.55, segments=12, center=(0.0, 1.8, 3.92),
                 material=mats["steel_dark"], parent=body, coll=coll)
    add_box("Headlight_Twin_F", (0.52, 0.10, 0.24), (0.0, 9.15, 2.55),
            material=mats["headlight_warm"], parent=body, coll=coll)
    add_box("Headlight_Twin_R", (0.52, 0.10, 0.24), (0.0, -9.35, 3.30),
            material=mats["headlight_warm"], parent=body, coll=coll)
    add_cylinder("Flasher_Lamp_F", 0.09, 0.09, segments=10, axis='Y', center=(0.0, 9.16, 2.86),
                 material=mats["flasher_amber"], parent=body, coll=coll)

    wiper_l = make_empty("Wiper_L", (-0.60, 6.78, 2.95), parent=body, coll=coll)
    add_box("Wiper_L_Blade", (0.03, 0.03, 0.55), (0.0, 0.0, 0.28), material=mats["rubber_black"], parent=wiper_l, coll=coll)
    wiper_r = make_empty("Wiper_R", (0.60, 6.78, 2.95), parent=body, coll=coll)
    add_box("Wiper_R_Blade", (0.03, 0.03, 0.55), (0.0, 0.0, 0.28), material=mats["rubber_black"], parent=wiper_r, coll=coll)
    make_empty("Cab_Anchor", (-0.65, 5.4, 3.25), parent=body, coll=coll)

    r = WDG4_WHEEL_DIAM / 2.0
    for bname, by, wstart in (("Bogie_F", WDG4_BOGIE_CENTER / 2, 1), ("Bogie_R", -WDG4_BOGIE_CENTER / 2, 4)):
        bogie = make_empty(bname, (0.0, by, 0.0), parent=root, coll=coll)
        add_box(f"{bname}_Frame", (2.28, 4.65, 0.34), (0.0, 0.0, r + 0.18),
                material=mats["steel_dark"], parent=bogie, coll=coll)
        for i, oy in enumerate((-1.90, 0.0, 1.90)):
            w = make_empty(f"Wheel_{wstart + i:02d}", (0.0, oy, r), parent=bogie, coll=coll)
            add_cylinder(f"{bname}_Ax_{i}", 0.09, 2.02, segments=8, axis='X',
                         material=mats["steel_dark"], parent=w, coll=coll)
            for sx in (-HALF_GAUGE_M, HALF_GAUGE_M):
                add_cylinder(f"{bname}_Wh_{i}_{sx:.2f}", r, 0.135, segments=16, axis='X',
                             center=(sx, 0.0, 0.0), material=mats["steel_wheel"], parent=w, coll=coll)

    return export_glb(os.path.join(out_dir, "wdg4_lod0.glb"), [root])
