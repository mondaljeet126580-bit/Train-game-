"""Blender 4.x generator for CLW WAP-7 Co-Co electric locomotive (LOD0, LOD1, LOD2)."""

import os
from common.blender4_utils import (
    add_box, add_cylinder, clear_scene, export_glb,
    get_or_create_collection, make_empty,
)
from common.contract import (
    HALF_GAUGE_M, WAP7_BODY_LEN, WAP7_BOGIE_CENTER,
    WAP7_WHEEL_DIAM, WAP7_WIDTH,
)
from common.materials import get_materials


def _build_pantograph(name: str, y_pos: float, z_base: float, parent, coll, mats):
    panto = make_empty(name, (0.0, y_pos, z_base), parent=parent, coll=coll)
    insulators = make_empty("Insulators", (0.0, 0.0, 0.0), parent=panto, coll=coll)
    for ix in (-0.42, 0.42):
        for iy in (-0.36, 0.36):
            add_cylinder(f"{name}_Ins_{ix}_{iy}", 0.075, 0.28, segments=10, center=(ix, iy, 0.14),
                         material=mats["insulator_brown"], parent=insulators, coll=coll)
    add_box(f"{name}_BaseFrame", (1.15, 0.96, 0.08), (0.0, 0.0, 0.30),
            material=mats["steel_dark"], parent=panto, coll=coll)

    lower = make_empty("LowerArm", (0.0, -0.35, 0.34), parent=panto, coll=coll)
    add_box(f"{name}_LowerBeam", (0.68, 1.35, 0.05), (0.0, 0.68, 0.32),
            material=mats["panto_red"], parent=lower, coll=coll)

    upper = make_empty("UpperArm", (0.0, 1.36, 0.62), parent=lower, coll=coll)
    add_box(f"{name}_UpperBeamL", (0.045, 1.48, 0.045), (-0.34, -0.74, 0.30),
            material=mats["panto_red"], parent=upper, coll=coll)
    add_box(f"{name}_UpperBeamR", (0.045, 1.48, 0.045), (0.34, -0.74, 0.30),
            material=mats["panto_red"], parent=upper, coll=coll)

    head = make_empty("CollectorHead", (0.0, -1.48, 0.60), parent=upper, coll=coll)
    add_box(f"{name}_PanBow", (1.82, 0.24, 0.045), (0.0, 0.0, 0.03),
            material=mats["copper_strip"], parent=head, coll=coll)
    add_box(f"{name}_HornL", (0.28, 0.04, 0.04), (-0.98, 0.0, -0.02),
            material=mats["panto_red"], parent=head, coll=coll)
    add_box(f"{name}_HornR", (0.28, 0.04, 0.04), (0.98, 0.0, -0.02),
            material=mats["panto_red"], parent=head, coll=coll)
    return panto


def _build_bogie(name: str, y_center: float, wheel_start_idx: int, parent, coll, mats, detailed: bool):
    bogie = make_empty(name, (0.0, y_center, 0.0), parent=parent, coll=coll)
    r = WAP7_WHEEL_DIAM / 2.0
    add_box(f"{name}_Frame", (2.28, 4.45, 0.32), (0.0, 0.0, r + 0.16),
            material=mats["steel_dark"], bevel=0.03 if detailed else 0.0, parent=bogie, coll=coll)
    if detailed:
        for sx in (-1.06, 1.06):
            for sy in (-1.1, 0.0, 1.1):
                add_cylinder(f"{name}_Spring_{sx}_{sy}", 0.11, 0.34, segments=8,
                             center=(sx, sy, r + 0.28), material=mats["rubber_black"], parent=bogie, coll=coll)
    for idx, oy in enumerate((-1.80, 0.0, 1.80)):
        w_idx = wheel_start_idx + idx
        w = make_empty(f"Wheel_{w_idx:02d}", (0.0, oy, r), parent=bogie, coll=coll)
        segs = 18 if detailed else 10
        add_cylinder(f"{name}_Axle_{w_idx}", 0.09, 2.02, segments=8, axis='X',
                     material=mats["steel_dark"], parent=w, coll=coll)
        for side_x in (-HALF_GAUGE_M, HALF_GAUGE_M):
            add_cylinder(f"{name}_Tyre_{w_idx}_{side_x:.2f}", r, 0.135, segments=segs, axis='X',
                         center=(side_x, 0.0, 0.0), material=mats["steel_wheel"], parent=w, coll=coll)
    return bogie


def build_wap7(out_dir: str, lod: int = 0) -> dict:
    clear_scene()
    mats = get_materials()
    coll = get_or_create_collection(f"WAP7_LOD{lod}")
    detailed = lod == 0

    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    body = make_empty("Body", (0.0, 0.0, 0.0), parent=root, coll=coll)

    # Underframe + cowcatchers
    add_box("Underframe", (WAP7_WIDTH - 0.12, WAP7_BODY_LEN - 0.4, 0.36), (0.0, 0.0, 1.18),
            material=mats["steel_dark"], bevel=0.04 if detailed else 0.0, parent=body, coll=coll)
    add_box("BatteryBox", (2.60, 4.60, 0.56), (0.0, 0.0, 0.78),
            material=mats["steel_dark"], parent=body, coll=coll)
    for end_s in (1.0, -1.0):
        add_box(f"Cowcatcher_{end_s:+.0f}", (2.92, 0.72, 0.52), (0.0, end_s * (WAP7_BODY_LEN / 2 + 0.12), 0.56),
                material=mats["wap7_red"], bevel=0.05 if detailed else 0.0, parent=body, coll=coll)
        add_box(f"Coupler_{end_s:+.0f}", (0.38, 0.78, 0.34), (0.0, end_s * (WAP7_BODY_LEN / 2 + 0.42), 1.08),
                material=mats["steel_dark"], parent=body, coll=coll)

    # Main carbody shell + iconic WAP-7 red belt
    add_box("Shell_Upper", (WAP7_WIDTH, WAP7_BODY_LEN, 2.38), (0.0, 0.0, 2.55),
            material=mats["wap7_white"], bevel=0.08 if detailed else 0.0, parent=body, coll=coll, smooth_angle_deg=38.0)
    add_box("Stripe_Red", (WAP7_WIDTH + 0.02, WAP7_BODY_LEN + 0.02, 0.46), (0.0, 0.0, 2.15),
            material=mats["wap7_red"], parent=body, coll=coll)
    add_box("Roof_Cap", (WAP7_WIDTH - 0.18, WAP7_BODY_LEN - 0.5, 0.36), (0.0, 0.0, 3.88),
            material=mats["wap7_grey_roof"], bevel=0.08 if detailed else 0.0, parent=body, coll=coll, smooth_angle_deg=40.0)

    if detailed:
        # Roof dynamic-brake louvers & side machine-room grills
        for ry in (-3.6, -1.2, 1.2, 3.6):
            add_box(f"RoofGrill_{ry:.1f}", (1.85, 1.75, 0.14), (0.0, ry, 4.10),
                    material=mats["steel_dark"], parent=body, coll=coll)
        for sx in (-WAP7_WIDTH / 2 - 0.015, WAP7_WIDTH / 2 + 0.015):
            for sy in (-4.8, -2.4, 0.0, 2.4, 4.8):
                add_box(f"Louver_{sx:.2f}_{sy:.1f}", (0.05, 1.60, 0.62), (sx, sy, 3.05),
                        material=mats["steel_dark"], parent=body, coll=coll)

    # Windshield, Cab Glass, Doors, Wipers, Headlights, Markers
    add_box("Cab_Glass", (2.68, WAP7_BODY_LEN + 0.04, 0.82), (0.0, 0.0, 3.08),
            material=mats["glass_cab"], parent=body, coll=coll)
    add_box("Cab_Door_L", (0.06, 0.72, 1.98), (-WAP7_WIDTH / 2 - 0.01, WAP7_BODY_LEN / 2 - 2.1, 2.38),
            material=mats["wap7_white"], parent=body, coll=coll)
    add_box("Cab_Door_R", (0.06, 0.72, 1.98), (WAP7_WIDTH / 2 + 0.01, WAP7_BODY_LEN / 2 - 2.1, 2.38),
            material=mats["wap7_white"], parent=body, coll=coll)

    add_box("Headlight_Twin_F", (0.58, 0.10, 0.28), (0.0, WAP7_BODY_LEN / 2 + 0.04, 3.55),
            material=mats["headlight_warm"], parent=body, coll=coll)
    add_box("Headlight_Twin_R", (0.58, 0.10, 0.28), (0.0, -WAP7_BODY_LEN / 2 - 0.04, 3.55),
            material=mats["headlight_warm"], parent=body, coll=coll)
    add_cylinder("Marker_L", 0.11, 0.08, segments=10, axis='Y',
                 center=(-0.95, WAP7_BODY_LEN / 2 + 0.04, 1.80), material=mats["marker_white"], parent=body, coll=coll)
    add_cylinder("Marker_R", 0.11, 0.08, segments=10, axis='Y',
                 center=(0.95, WAP7_BODY_LEN / 2 + 0.04, 1.80), material=mats["marker_red"], parent=body, coll=coll)

    wiper_l = make_empty("Wiper_L", (-0.65, WAP7_BODY_LEN / 2 + 0.07, 2.68), parent=body, coll=coll)
    add_box("Wiper_L_Blade", (0.03, 0.03, 0.62), (0.0, 0.0, 0.31), material=mats["rubber_black"], parent=wiper_l, coll=coll)
    wiper_r = make_empty("Wiper_R", (0.65, WAP7_BODY_LEN / 2 + 0.07, 2.68), parent=body, coll=coll)
    add_box("Wiper_R_Blade", (0.03, 0.03, 0.62), (0.0, 0.0, 0.31), material=mats["rubber_black"], parent=wiper_r, coll=coll)

    # Bogies & Pantographs
    _build_bogie("Bogie_F", WAP7_BOGIE_CENTER / 2, 1, root, coll, mats, detailed)
    _build_bogie("Bogie_R", -WAP7_BOGIE_CENTER / 2, 4, root, coll, mats, detailed)
    _build_pantograph("Panto_F", 5.85, 4.06, body, coll, mats)
    _build_pantograph("Panto_R", -5.85, 4.06, body, coll, mats)

    return export_glb(os.path.join(out_dir, f"wap7_lod{lod}.glb"), [root])
