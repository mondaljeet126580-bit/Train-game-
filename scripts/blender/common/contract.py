"""Shared Indian Railways dimensions and locked glTF node contracts.

Mirrors ARCHITECTURE_LOCK.md so Blender 4.x exports and Three.js procedural
GLBs expose byte-identical node hierarchies and pivot locations.

Blender coordinates: +X right, +Y forward (toward leading end), +Z up.
glTF export (export_yup=True) maps Blender (X, Y, Z) -> Three.js (X, Z, -Y),
so vehicle forward becomes -Z and rail top remains y = 0.000 m.
"""

BG_GAUGE_M = 1.676
HALF_GAUGE_M = BG_GAUGE_M / 2.0
TRACK_CENTER_SPACING_M = 4.725
RAIL_TOP_Z = 0.0
PLATFORM_HEIGHT_M = 0.84
OHE_CONTACT_WIRE_Z = 5.50
OHE_MESSENGER_WIRE_Z = 6.70

# Rolling stock (meters)
WAP7_BODY_LEN = 20.562
WAP7_COUPLER_LEN = 21.20
WAP7_WIDTH = 3.20
WAP7_HEIGHT = 4.28
WAP7_BOGIE_CENTER = 12.60
WAP7_WHEEL_DIAM = 1.092

WDG4_BODY_LEN = 21.24
WDG4_WIDTH = 3.06
WDG4_HEIGHT = 4.22
WDG4_BOGIE_CENTER = 13.20
WDG4_WHEEL_DIAM = 1.092

EMU_BODY_LEN = 20.72
EMU_WIDTH = 3.66
EMU_HEIGHT = 4.02
EMU_BOGIE_CENTER = 14.78
EMU_WHEEL_DIAM = 0.952

LHB_BODY_LEN = 23.54
LHB_COUPLER_LEN = 24.00
LHB_WIDTH = 3.24
LHB_HEIGHT = 4.04
LHB_FLOOR_Z = 1.32
LHB_BOGIE_CENTER = 14.90
LHB_WHEEL_DIAM = 0.915

REQUIRED_NODES = {
    "wap7_lod0.glb": [
        "Root", "Body", "Bogie_F", "Bogie_R",
        "Wheel_01", "Wheel_02", "Wheel_03", "Wheel_04", "Wheel_05", "Wheel_06",
        "Panto_F", "Panto_R",
        "Headlight_Twin_F", "Headlight_Twin_R",
        "Marker_L", "Marker_R", "Wiper_L", "Wiper_R",
        "Cab_Glass", "Cab_Door_L", "Cab_Door_R",
    ],
    "wap7_cab.glb": [
        "Cab_Root", "Desk_Main", "Lever_TEBE", "Lever_Reverser",
        "Valve_A9", "Valve_SA9", "Switch_BLDJ", "Switch_ZPT",
        "Switch_Sander", "Switch_Wiper", "Switch_Headlight", "Switch_CabLight",
        "Button_Horn_H", "Button_Horn_L", "Pedal_VCD",
        "Lamp_VCD", "Lamp_DJ", "Lamp_LSFI", "Lamp_LSSlip", "Lamp_Panto",
        "Needle_Speed", "Needle_BP", "Needle_FP", "Needle_MR", "Needle_BC", "Needle_KV",
        "Screen_DDU", "Radio_VHF_Handset",
        "Crew_LP", "Crew_ALP", "Seat_LP", "Seat_ALP",
        "Cab_Fan", "Cab_Door_Exit",
    ],
    "wdg4_lod0.glb": [
        "Root", "Body", "Bogie_F", "Bogie_R",
        "Wheel_01", "Wheel_02", "Wheel_03", "Wheel_04", "Wheel_05", "Wheel_06",
        "Headlight_Twin_F", "Headlight_Twin_R", "Wiper_L", "Wiper_R",
        "Exhaust_Stack", "Cab_Anchor",
    ],
    "emu_lod0.glb": [
        "Root", "Body", "Bogie_F", "Bogie_R",
        "Wheel_01", "Wheel_02", "Wheel_03", "Wheel_04",
        "Panto_M", "Headlight_Twin_F", "Wiper_L", "Wiper_R",
        "Door_Sliding_L", "Door_Sliding_R", "Cab_Anchor",
    ],
    "lhb_sl.glb": [
        "Root", "Shell_Ext", "Interior_Group", "Bogie_F", "Bogie_R",
        "Wheel_01", "Wheel_02", "Wheel_03", "Wheel_04",
        "Gangway_F", "Gangway_R",
        "Door_FL", "Door_FR", "Door_RL", "Door_RR",
        "Fan_01", "Fan_02", "Fan_03", "Fan_04", "Fan_05", "Fan_06", "Fan_07", "Fan_08",
        "ACP_Valve_Handle", "ACP_Flasher_Lamp",
        "HotAxle_Emitter_F", "HotAxle_Emitter_R",
    ],
    "lhb_slr.glb": [
        "Root", "Shell_Ext", "Interior_Group", "Bogie_F", "Bogie_R",
        "Wheel_01", "Wheel_02", "Wheel_03", "Wheel_04",
        "Gangway_F", "Gangway_R",
        "Door_FL", "Door_FR", "Door_RL", "Door_RR",
        "Tail_Lamp_Mesh", "LV_Board", "Guard_Desk", "Guard_Flag_Slot", "Handbrake_Wheel",
    ],
    "turnout_1in85.glb": ["Blade_L", "Blade_R", "Stretcher_Bar", "Point_Machine", "Frog"],
    "turnout_1in12.glb": ["Blade_L", "Blade_R", "Stretcher_Bar", "Point_Machine", "Frog"],
    "signal_macls_4a.glb": [
        "Lens_R", "Lens_Y1", "Lens_G", "Lens_Y2",
        "Feather_L1", "Feather_L2", "Feather_R1", "Feather_R2",
        "Lens_C", "Marker_G", "Marker_A",
    ],
    "lc_gate.glb": ["LC_Gate_L", "LC_Gate_R", "Warning_Bell", "Strobe_Lamp"],
    "obstacle_pack.glb": ["Cattle", "FallenTree", "Boulder", "StalledTruck", "StalledAuto"],
    "staff_sm.glb": ["Arm_Flag", "Flag_Green", "Flag_Red", "Torch_Mesh"],
}
