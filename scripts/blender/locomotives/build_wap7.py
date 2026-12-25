"""Blender 4.x generator for hyper-realistic CLW WAP-7 Co-Co electric loco (LOD0/1/2)."""

import math
import os
from typing import Optional
from common.blender4_utils import (
    add_box, add_cone, add_cylinder, add_ribbed_insulator, add_uv_quad,
    clear_scene, export_glb, get_or_create_collection, make_empty,
)
from common.contract import (
    HALF_GAUGE_M, WAP7_BODY_LEN, WAP7_BOGIE_CENTER,
    WAP7_WHEEL_DIAM, WAP7_WIDTH,
)
from common.materials import get_materials


def _build_pantograph(name: str, y_pos: float, z_base: float, parent, coll, mats, detailed: bool):
    panto = make_empty(name, (0.0, y_pos, z_base), parent=parent, coll=coll)
    insulators = make_empty("Insulators", (0.0, 0.0, 0.0), parent=panto, coll=coll)
    for ix in (-0.44, 0.44):
        for iy in (-0.38, 0.38):
            if detailed:
                add_ribbed_insulator(
                    f"{name}_Ins_{ix:.2f}_{iy:.2f}", 0.085, 0.30, sheds=4, axis='Z',
                    center=(ix, iy, 0.15), material=mats["insulator_brown"], parent=insulators, coll=coll,
                )
            else:
                add_cylinder(
                    f"{name}_Ins_{ix:.2f}_{iy:.2f}", 0.075, 0.28, segments=8,
                    center=(ix, iy, 0.14), material=mats["insulator_brown"], parent=insulators, coll=coll,
                )
    add_box(f"{name}_BaseFrame", (1.18, 0.98, 0.08), (0.0, 0.0, 0.32),
            material=mats["steel_dark"], parent=panto, coll=coll)
    if detailed:
        add_cylinder(f"{name}_AirBellows", 0.085, 0.42, segments=10, axis='Y',
                     center=(0.0, -0.08, 0.40), material=mats["rubber_black"], parent=panto, coll=coll)
        add_box(f"{name}_SpringBox", (0.28, 0.18, 0.12), (0.0, 0.28, 0.39),
                material=mats["panto_red"], parent=panto, coll=coll)

    # 4-bar pantograph articulated arms (locked pivot names LowerArm -> UpperArm -> CollectorHead)
    lower = make_empty("LowerArm", (0.0, -0.35, 0.36), parent=panto, coll=coll)
    for sx in (-0.30, 0.30):
        add_box(f"{name}_LowerBar_{sx:+.2f}", (0.055, 1.38, 0.055), (sx, 0.65, 0.32),
                rotation=(math.radians(24.0), 0.0, 0.0), material=mats["panto_red"], parent=lower, coll=coll)
    if detailed:
        add_box(f"{name}_LowerCross", (0.64, 0.05, 0.05), (0.0, 0.68, 0.32),
                material=mats["panto_red"], parent=lower, coll=coll)
        add_box(f"{name}_LowerDiag", (0.82, 0.04, 0.04), (0.0, 0.68, 0.32),
                rotation=(0.0, 0.0, math.radians(52.0)), material=mats["steel_dark"], parent=lower, coll=coll)

    upper = make_empty("UpperArm", (0.0, 1.32, 0.62), parent=lower, coll=coll)
    for sx in (-0.32, 0.32):
        add_box(f"{name}_UpperBar_{sx:+.2f}", (0.045, 1.48, 0.045), (sx, -0.70, 0.30),
                rotation=(math.radians(-22.0), 0.0, 0.0), material=mats["panto_red"], parent=upper, coll=coll)
    if detailed:
        add_cylinder(f"{name}_Knuckle", 0.055, 0.72, segments=8, axis='X',
                     center=(0.0, 0.0, 0.0), material=mats["steel_dark"], parent=upper, coll=coll)
        add_box(f"{name}_UpperTie", (0.68, 0.04, 0.04), (0.0, -0.72, 0.31),
                material=mats["panto_red"], parent=upper, coll=coll)

    head = make_empty("CollectorHead", (0.0, -1.42, 0.58), parent=upper, coll=coll)
    add_box(f"{name}_PanBow", (1.84, 0.24, 0.04), (0.0, 0.0, 0.01),
            material=mats["copper_strip"], parent=head, coll=coll)
    # Dual carbon contact strips sitting flush on collector head
    add_box(f"{name}_CarbonStrip_F", (1.76, 0.055, 0.03), (0.0, 0.075, 0.04),
            material=mats["carbon_strip"], parent=head, coll=coll)
    add_box(f"{name}_CarbonStrip_R", (1.76, 0.055, 0.03), (0.0, -0.075, 0.04),
            material=mats["carbon_strip"], parent=head, coll=coll)
    add_box(f"{name}_HornL", (0.30, 0.045, 0.04), (-1.00, 0.0, -0.025),
            rotation=(0.0, math.radians(-18.0), 0.0), material=mats["panto_red"], parent=head, coll=coll)
    add_box(f"{name}_HornR", (0.30, 0.045, 0.04), (1.00, 0.0, -0.025),
            rotation=(0.0, math.radians(18.0), 0.0), material=mats["panto_red"], parent=head, coll=coll)
    return panto


def _build_coupler_and_hoses(end_s: float, parent, coll, mats, detailed: bool):
    tag = "F" if end_s > 0 else "R"
    ey = end_s * (WAP7_BODY_LEN / 2.0)
    add_box(f"Cowcatcher_{tag}", (2.94, 0.74, 0.52), (0.0, ey + end_s * 0.14, 0.56),
            material=mats["wap7_red"], bevel=0.05 if detailed else 0.0, parent=parent, coll=coll)
    add_box(f"Coupler_{tag}", (0.38, 0.78, 0.34), (0.0, ey + end_s * 0.44, 1.08),
            material=mats["steel_dark"], parent=parent, coll=coll)
    if not detailed:
        return
    # CBC knuckle head + cowcatcher hazard stripes
    add_box(f"CouplerKnuckle_{tag}", (0.48, 0.24, 0.38), (0.0, ey + end_s * 0.78, 1.08),
            material=mats["steel_wheel"], parent=parent, coll=coll)
    for sx in (-0.95, 0.0, 0.95):
        add_box(f"RailGuardRib_{tag}_{sx:+.2f}", (0.14, 0.06, 0.46), (sx, ey + end_s * 0.52, 0.54),
                material=mats["safety_yellow"], parent=parent, coll=coll)
    # Twin BP (white) & FP (red) air-brake hoses with angle-cock valves + hanging loop
    for side, hose_mat, hname in ((-0.46, mats["hose_white"], "BP"), (0.46, mats["hose_red"], "FP")):
        add_cylinder(f"AngleCock_{tag}_{hname}", 0.05, 0.16, segments=8, axis='Y',
                     center=(side, ey + end_s * 0.30, 0.98), material=mats["brass"], parent=parent, coll=coll)
        add_cylinder(f"AirHose_{tag}_{hname}_A", 0.036, 0.52, segments=8, axis='Z',
                     center=(side, ey + end_s * 0.42, 0.72), rotation=(math.radians(16.0 * end_s), 0.0, 0.0),
                     material=hose_mat, parent=parent, coll=coll)
        add_box(f"HosePalm_{tag}_{hname}", (0.09, 0.09, 0.08), (side, ey + end_s * 0.49, 0.48),
                material=mats["steel_dark"], parent=parent, coll=coll)
    # Buffers / side grab irons
    for sx in (-1.38, 1.38):
        add_cylinder(f"Handrail_{tag}_{sx:+.2f}", 0.022, 1.35, segments=6, axis='Z',
                     center=(sx, ey + end_s * 0.14, 1.88), material=mats["safety_yellow"], parent=parent, coll=coll)


def _build_bogie(name: str, y_center: float, wheel_start_idx: int, parent, coll, mats, detailed: bool):
    bogie = make_empty(name, (0.0, y_center, 0.0), parent=parent, coll=coll)
    r = WAP7_WHEEL_DIAM / 2.0
    add_box(f"{name}_Frame", (2.28, 4.48, 0.32), (0.0, 0.0, r + 0.16),
            material=mats["steel_dark"], bevel=0.03 if detailed else 0.0, parent=bogie, coll=coll)
    if detailed:
        for sx in (-1.08, 1.08):
            for sy in (-1.15, 0.0, 1.15):
                add_cylinder(f"{name}_Spring_{sx:+.2f}_{sy:.2f}", 0.115, 0.36, segments=8,
                             center=(sx, sy, r + 0.30), material=mats["rubber_black"], parent=bogie, coll=coll)
            add_box(f"{name}_SandPipe_{sx:+.2f}", (0.06, 0.10, 0.42), (sx * 0.78, 2.05, r - 0.12),
                    material=mats["steel_dark"], parent=bogie, coll=coll)
    for idx, oy in enumerate((-1.80, 0.0, 1.80)):
        w_idx = wheel_start_idx + idx
        w = make_empty(f"Wheel_{w_idx:02d}", (0.0, oy, r), parent=bogie, coll=coll)
        segs = 18 if detailed else 10
        add_cylinder(f"{name}_Axle_{w_idx}", 0.09, 2.02, segments=8, axis='X',
                     material=mats["steel_dark"], parent=w, coll=coll)
        for side_x in (-HALF_GAUGE_M, HALF_GAUGE_M):
            add_cylinder(f"{name}_Tyre_{w_idx}_{side_x:+.2f}", r, 0.135, segments=segs, axis='X',
                         center=(side_x, 0.0, 0.0), material=mats["steel_wheel"], parent=w, coll=coll)
            if detailed:
                add_cylinder(f"{name}_Flange_{w_idx}_{side_x:+.2f}", r + 0.032, 0.03, segments=segs, axis='X',
                             center=(side_x + (-0.07 if side_x > 0 else 0.07), 0.0, 0.0),
                             material=mats["steel_wheel"], parent=w, coll=coll)
    return bogie


def build_wap7(out_dir: str, lod: int = 0, tex_paths: Optional[dict] = None) -> dict:
    clear_scene()
    mats = get_materials(tex_paths)
    coll = get_or_create_collection(f"WAP7_LOD{lod}")
    detailed = lod == 0

    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    body = make_empty("Body", (0.0, 0.0, 0.0), parent=root, coll=coll)

    # Underframe + battery/compressor boxes + couplers + air-brake hoses
    add_box("Underframe", (WAP7_WIDTH - 0.12, WAP7_BODY_LEN - 0.4, 0.36), (0.0, 0.0, 1.18),
            material=mats["steel_dark"], bevel=0.04 if detailed else 0.0, parent=body, coll=coll)
    add_box("BatteryBox", (2.60, 4.60, 0.56), (0.0, 0.0, 0.78),
            material=mats["steel_dark"], parent=body, coll=coll)
    if lod < 2:
        _build_coupler_and_hoses(1.0, body, coll, mats, detailed)
        _build_coupler_and_hoses(-1.0, body, coll, mats, detailed)

    # Main carbody shell + iconic WAP-7 white/red belt + pinstripe
    add_box("Shell_Upper", (WAP7_WIDTH, WAP7_BODY_LEN, 2.38), (0.0, 0.0, 2.55),
            material=mats["wap7_white"], bevel=0.08 if detailed else 0.0, parent=body, coll=coll, smooth_angle_deg=38.0)
    add_box("Stripe_Red", (WAP7_WIDTH + 0.02, WAP7_BODY_LEN + 0.02, 0.46), (0.0, 0.0, 2.15),
            material=mats["wap7_red"], parent=body, coll=coll)
    if lod < 2:
        add_box("Stripe_Pin_Lower", (WAP7_WIDTH + 0.03, WAP7_BODY_LEN + 0.03, 0.10), (0.0, 0.0, 1.50),
                material=mats["wap7_red"], parent=body, coll=coll)
    add_box("Roof_Cap", (WAP7_WIDTH - 0.18, WAP7_BODY_LEN - 0.5, 0.36), (0.0, 0.0, 3.88),
            material=mats["wap7_grey_roof"], bevel=0.08 if detailed else 0.0, parent=body, coll=coll, smooth_angle_deg=40.0)

    if detailed:
        # Roof dynamic-brake louvers, 25kV ceramic busbar insulators, VCB dome & twin air horns
        for ry in (-3.6, -1.2, 1.2, 3.6):
            add_box(f"RoofGrill_{ry:.1f}", (1.85, 1.75, 0.14), (0.0, ry, 4.10),
                    material=mats["steel_dark"], parent=body, coll=coll)
        for by in (-4.4, -2.5, 0.0, 2.5, 4.4):
            add_ribbed_insulator(f"RoofIns_{by:+.1f}", 0.08, 0.34, sheds=3, axis='Z',
                                 center=(0.68, by, 4.22), material=mats["ceramic_white"], parent=body, coll=coll)
        add_cylinder("RoofBusbar_25kV", 0.028, 11.4, segments=8, axis='Y',
                     center=(0.68, 0.0, 4.40), material=mats["copper_strip"], parent=body, coll=coll)
        add_cylinder("VCB_Dome", 0.24, 0.36, segments=12, center=(-0.58, 0.0, 4.22),
                     material=mats["insulator_brown"], parent=body, coll=coll)
        for end_s in (1.0, -1.0):
            tag = "F" if end_s > 0 else "R"
            for hx, hlen in ((-0.24, 0.44), (0.24, 0.36)):
                add_cone(f"AirHorn_{tag}_{hx:+.2f}", 0.035, 0.09, hlen, segments=8, axis='Y',
                         center=(hx, end_s * (WAP7_BODY_LEN / 2 - 1.1), 4.16),
                         rotation=(0.0, 0.0, 0.0 if end_s > 0 else math.pi),
                         material=mats["brass"], parent=body, coll=coll)
        for sx in (-WAP7_WIDTH / 2 - 0.015, WAP7_WIDTH / 2 + 0.015):
            side_tag = "L" if sx < 0 else "R"
            for sy in (-4.8, -2.4, 0.0, 2.4, 4.8):
                add_box(f"Louver_{side_tag}_{sy:.1f}", (0.05, 1.60, 0.62), (sx, sy, 3.05),
                        material=mats["steel_dark"], parent=body, coll=coll)
            # Side WAP-7 30284 numberplate + side mirrors + boarding footsteps
            add_uv_quad(
                f"NumberPlate_{side_tag}", 1.45, 0.50,
                center=(sx + (-0.03 if sx < 0 else 0.03), 0.0, 2.15),
                normal_axis='-X' if sx < 0 else '+X',
                material=mats["wap7_plate_tex"], parent=body, coll=coll,
            )
            add_box(f"CabStep_{side_tag}", (0.16, 0.62, 0.06), (sx * 0.99, WAP7_BODY_LEN / 2 - 2.1, 1.04),
                    material=mats["safety_yellow"], parent=body, coll=coll)
            add_box(f"SideMirror_{side_tag}", (0.14, 0.10, 0.34), (sx + (-0.12 if sx < 0 else 0.12), WAP7_BODY_LEN / 2 - 1.3, 3.05),
                    material=mats["steel_dark"], parent=body, coll=coll)
        # Front & rear textured numberplates
        add_uv_quad("NumberPlate_F", 1.15, 0.40, center=(0.0, WAP7_BODY_LEN / 2 + 0.03, 2.15),
                    normal_axis='+Y', material=mats["wap7_plate_tex"], parent=body, coll=coll)
        add_uv_quad("NumberPlate_R", 1.15, 0.40, center=(0.0, -WAP7_BODY_LEN / 2 - 0.03, 2.15),
                    normal_axis='-Y', material=mats["wap7_plate_tex"], parent=body, coll=coll)

    # Windshield, Cab Glass, Doors, Wipers, Twin-Beam Headlights, Yellow Flashers, Markers
    add_box("Cab_Glass", (2.68, WAP7_BODY_LEN + 0.04, 0.82), (0.0, 0.0, 3.08),
            material=mats["glass_cab"], parent=body, coll=coll)
    add_box("Cab_Door_L", (0.06, 0.72, 1.98), (-WAP7_WIDTH / 2 - 0.01, WAP7_BODY_LEN / 2 - 2.1, 2.38),
            material=mats["wap7_white"], parent=body, coll=coll)
    add_box("Cab_Door_R", (0.06, 0.72, 1.98), (WAP7_WIDTH / 2 + 0.01, WAP7_BODY_LEN / 2 - 2.1, 2.38),
            material=mats["wap7_white"], parent=body, coll=coll)

    # Hooded twin-beam headlamps (F & R)
    if detailed:
        add_box("Headlight_Bezel_F", (0.68, 0.14, 0.34), (0.0, WAP7_BODY_LEN / 2 + 0.03, 3.56),
                material=mats["steel_dark"], parent=body, coll=coll)
        add_box("Headlight_Bezel_R", (0.68, 0.14, 0.34), (0.0, -WAP7_BODY_LEN / 2 - 0.03, 3.56),
                material=mats["steel_dark"], parent=body, coll=coll)
    add_box("Headlight_Twin_F", (0.58, 0.10, 0.24), (0.0, WAP7_BODY_LEN / 2 + 0.06, 3.56),
            material=mats["headlight_warm"], parent=body, coll=coll)
    add_box("Headlight_Twin_R", (0.58, 0.10, 0.24), (0.0, -WAP7_BODY_LEN / 2 - 0.06, 3.56),
            material=mats["headlight_warm"], parent=body, coll=coll)

    # Iconic Indian Railways yellow flasher lamp (above coupler/below windshield)
    if lod < 2:
        add_cylinder("Flasher_Lamp_F", 0.095, 0.10, segments=10, axis='Y',
                     center=(0.0, WAP7_BODY_LEN / 2 + 0.05, 1.66), material=mats["flasher_amber"], parent=body, coll=coll)
        add_cylinder("Flasher_Lamp_R", 0.095, 0.10, segments=10, axis='Y',
                     center=(0.0, -WAP7_BODY_LEN / 2 - 0.05, 1.66), material=mats["flasher_amber"], parent=body, coll=coll)

    add_cylinder("Marker_L", 0.11, 0.08, segments=10, axis='Y',
                 center=(-0.95, WAP7_BODY_LEN / 2 + 0.04, 1.80), material=mats["marker_white"], parent=body, coll=coll)
    add_cylinder("Marker_R", 0.11, 0.08, segments=10, axis='Y',
                 center=(0.95, WAP7_BODY_LEN / 2 + 0.04, 1.80), material=mats["marker_red"], parent=body, coll=coll)

    # Front windshield wipers (twin arm + blade)
    for wname, wx in (("Wiper_L", -0.65), ("Wiper_R", 0.65)):
        wiper = make_empty(wname, (wx, WAP7_BODY_LEN / 2 + 0.07, 2.68), parent=body, coll=coll)
        add_box(f"{wname}_Arm", (0.025, 0.03, 0.56), (0.0, 0.0, 0.28),
                material=mats["steel_dark"], parent=wiper, coll=coll)
        add_box(f"{wname}_Blade", (0.032, 0.036, 0.62), (0.04, 0.02, 0.34),
                material=mats["rubber_black"], parent=wiper, coll=coll)

    # Bogies & Pantographs
    _build_bogie("Bogie_F", WAP7_BOGIE_CENTER / 2, 1, root, coll, mats, detailed)
    _build_bogie("Bogie_R", -WAP7_BOGIE_CENTER / 2, 4, root, coll, mats, detailed)
    _build_pantograph("Panto_F", 5.85, 4.06, body, coll, mats, detailed)
    _build_pantograph("Panto_R", -5.85, 4.06, body, coll, mats, detailed)

    return export_glb(os.path.join(out_dir, f"wap7_lod{lod}.glb"), [root])
