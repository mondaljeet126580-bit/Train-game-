"""Shared LHB coach shell, FIAT bogie, doors, gangways, fans, and ACP hardware."""

from common.blender4_utils import add_box, add_cylinder, make_empty
from common.contract import (
    HALF_GAUGE_M, LHB_BODY_LEN, LHB_BOGIE_CENTER,
    LHB_FLOOR_Z, LHB_WHEEL_DIAM, LHB_WIDTH,
)


def build_lhb_base(coll, mats, shell_mat, stripe_mat, include_fans: bool = True):
    root = make_empty("Root", (0.0, 0.0, 0.0), coll=coll)
    shell = make_empty("Shell_Ext", (0.0, 0.0, 0.0), parent=root, coll=coll)
    interior = make_empty("Interior_Group", (0.0, 0.0, 0.0), parent=root, coll=coll)

    # Underframe & water/battery tanks
    add_box("Underframe", (LHB_WIDTH - 0.16, LHB_BODY_LEN, 0.28), (0.0, 0.0, LHB_FLOOR_Z - 0.14),
            material=mats["steel_dark"], parent=shell, coll=coll)
    add_box("UnderTank_A", (2.10, 4.20, 0.44), (0.0, -2.5, 0.85), material=mats["steel_dark"], parent=shell, coll=coll)
    add_box("UnderTank_B", (2.10, 3.80, 0.44), (0.0, 2.5, 0.85), material=mats["steel_dark"], parent=shell, coll=coll)

    # Hollow exterior side walls (left/right lower + window band + upper), end walls with vestibule doorway
    wall_h_low = 0.92
    wall_h_up = 0.68
    roof_z = 3.92
    for sx in (-LHB_WIDTH / 2 + 0.05, LHB_WIDTH / 2 - 0.05):
        add_box(f"SideLower_{sx:+.2f}", (0.10, LHB_BODY_LEN - 2.6, wall_h_low), (sx, 0.0, LHB_FLOOR_Z + wall_h_low / 2),
                material=shell_mat, parent=shell, coll=coll)
        add_box(f"SideStripe_{sx:+.2f}", (0.12, LHB_BODY_LEN - 2.6, 0.22), (sx, 0.0, LHB_FLOOR_Z + 0.72),
                material=stripe_mat, parent=shell, coll=coll)
        add_box(f"SideUpper_{sx:+.2f}", (0.10, LHB_BODY_LEN, wall_h_up), (sx, 0.0, roof_z - wall_h_up / 2 - 0.04),
                material=shell_mat, parent=shell, coll=coll)
        add_box(f"SideGlass_{sx:+.2f}", (0.03, LHB_BODY_LEN - 4.0, 0.92), (sx, 0.0, LHB_FLOOR_Z + 1.38),
                material=mats["glass_cab"], parent=shell, coll=coll)

    add_box("Roof_Shell", (LHB_WIDTH - 0.04, LHB_BODY_LEN, 0.24), (0.0, 0.0, roof_z + 0.06),
            material=mats["lhb_silver"], bevel=0.06, parent=shell, coll=coll, smooth_angle_deg=42.0)

    # End bulkheads with 0.95 m wide gangway doorway
    for ey, label in ((LHB_BODY_LEN / 2 - 0.05, "F"), (-LHB_BODY_LEN / 2 + 0.05, "R")):
        add_box(f"EndWall_L_{label}", (1.12, 0.10, 2.60), (-1.06, ey, LHB_FLOOR_Z + 1.30),
                material=shell_mat, parent=shell, coll=coll)
        add_box(f"EndWall_R_{label}", (1.12, 0.10, 2.60), (1.06, ey, LHB_FLOOR_Z + 1.30),
                material=shell_mat, parent=shell, coll=coll)
        add_box(f"EndWall_Top_{label}", (1.04, 0.10, 0.62), (0.0, ey, LHB_FLOOR_Z + 2.30),
                material=shell_mat, parent=shell, coll=coll)
        gw = make_empty(f"Gangway_{label}", (0.0, ey + (0.24 if label == "F" else -0.24), LHB_FLOOR_Z + 1.02),
                        parent=shell, coll=coll)
        add_box(f"Gangway_Bellows_{label}", (1.08, 0.44, 2.04), (0.0, 0.0, 0.0),
                material=mats["rubber_black"], parent=gw, coll=coll)

    # Openable vestibule side doors (hinged/sliding pivots)
    door_specs = [
        ("Door_FL", (-LHB_WIDTH / 2 + 0.03, LHB_BODY_LEN / 2 - 1.15, LHB_FLOOR_Z + 1.0)),
        ("Door_FR", (LHB_WIDTH / 2 - 0.03, LHB_BODY_LEN / 2 - 1.15, LHB_FLOOR_Z + 1.0)),
        ("Door_RL", (-LHB_WIDTH / 2 + 0.03, -LHB_BODY_LEN / 2 + 1.15, LHB_FLOOR_Z + 1.0)),
        ("Door_RR", (LHB_WIDTH / 2 - 0.03, -LHB_BODY_LEN / 2 + 1.15, LHB_FLOOR_Z + 1.0)),
    ]
    for dname, dpos in door_specs:
        d = make_empty(dname, dpos, parent=shell, coll=coll)
        add_box(f"{dname}_Leaf", (0.07, 0.88, 1.98), (0.0, 0.0, 0.0), material=shell_mat, parent=d, coll=coll)

    # Interior floor & luggage racks
    add_box("Int_Floor", (LHB_WIDTH - 0.22, LHB_BODY_LEN - 0.24, 0.08), (0.0, 0.0, LHB_FLOOR_Z),
            material=mats["floor_grey"], parent=interior, coll=coll)
    for sx in (-1.12, 1.12):
        add_box(f"LuggageRack_{sx:+.2f}", (0.58, LHB_BODY_LEN - 5.2, 0.05), (sx, 0.0, LHB_FLOOR_Z + 1.94),
                material=mats["galv_steel"], parent=interior, coll=coll)

    # Ceiling fans
    if include_fans:
        for idx in range(8):
            fy = -8.4 + idx * 2.4
            fan = make_empty(f"Fan_{idx + 1:02d}", (0.0, fy, LHB_FLOOR_Z + 2.38), parent=interior, coll=coll)
            add_box(f"Fan_{idx + 1:02d}_B1", (0.52, 0.06, 0.015), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=fan, coll=coll)
            add_box(f"Fan_{idx + 1:02d}_B2", (0.06, 0.52, 0.015), (0.0, 0.0, 0.0), material=mats["steel_dark"], parent=fan, coll=coll)

    # ACP Pull-Chain Handle & Exterior Flasher Lamp
    acp = make_empty("ACP_Valve_Handle", (-0.98, 2.2, LHB_FLOOR_Z + 1.82), parent=interior, coll=coll)
    add_box("ACP_Ring", (0.14, 0.04, 0.16), (0.0, 0.0, -0.08), material=mats["wap7_red"], parent=acp, coll=coll)
    add_cylinder("ACP_Flasher_Lamp", 0.09, 0.08, segments=10, axis='X',
                 center=(LHB_WIDTH / 2 + 0.03, 0.0, LHB_FLOOR_Z + 2.22), material=mats["lamp_amber"], parent=shell, coll=coll)

    # FIAT Bogies + Hot Axle emitter markers
    r = LHB_WHEEL_DIAM / 2.0
    for bname, by, wstart, em_name in (
        ("Bogie_F", LHB_BOGIE_CENTER / 2, 1, "HotAxle_Emitter_F"),
        ("Bogie_R", -LHB_BOGIE_CENTER / 2, 3, "HotAxle_Emitter_R"),
    ):
        bogie = make_empty(bname, (0.0, by, 0.0), parent=root, coll=coll)
        add_box(f"{bname}_Frame", (2.24, 3.53, 0.28), (0.0, 0.0, r + 0.20),
                material=mats["steel_dark"], parent=bogie, coll=coll)
        make_empty(em_name, (HALF_GAUGE_M + 0.22, 0.0, r), parent=bogie, coll=coll)
        for i, oy in enumerate((-1.28, 1.28)):
            w = make_empty(f"Wheel_{wstart + i:02d}", (0.0, oy, r), parent=bogie, coll=coll)
            add_cylinder(f"{bname}_Ax_{i}", 0.08, 1.98, segments=8, axis='X',
                         material=mats["steel_dark"], parent=w, coll=coll)
            for sx in (-HALF_GAUGE_M, HALF_GAUGE_M):
                add_cylinder(f"{bname}_Wh_{i}_{sx:.2f}", r, 0.125, segments=14, axis='X',
                             center=(sx, 0.0, 0.0), material=mats["steel_wheel"], parent=w, coll=coll)

    return root, shell, interior
