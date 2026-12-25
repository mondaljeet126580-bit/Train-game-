export interface AssetManifestEntry {
  file: string;
  triangles: number;
  bytes: number;
  nodes: string[];
}

export interface AssetManifest {
  source: 'procedural' | 'blender-4.2';
  generatedAt: string;
  assets: AssetManifestEntry[];
}

export const REQUIRED_ASSET_NODES: Record<string, string[]> = {
  'wap7_lod0.glb': [
    'Root', 'Body', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04', 'Wheel_05', 'Wheel_06',
    'Panto_F', 'Panto_R',
    'Headlight_Twin_F', 'Headlight_Twin_R',
    'Marker_L', 'Marker_R', 'Wiper_L', 'Wiper_R',
    'Cab_Glass', 'Cab_Door_L', 'Cab_Door_R',
  ],
  'wap7_lod1.glb': ['Root', 'Body', 'Bogie_F', 'Bogie_R', 'Panto_F', 'Panto_R'],
  'wap7_lod2.glb': ['Root', 'Body'],
  'wap7_cab.glb': [
    'Cab_Root', 'Desk_Main', 'Lever_TEBE', 'Lever_Reverser',
    'Valve_A9', 'Valve_SA9', 'Switch_BLDJ', 'Switch_ZPT',
    'Switch_Sander', 'Switch_Wiper', 'Switch_Headlight', 'Switch_CabLight',
    'Button_Horn_H', 'Button_Horn_L', 'Pedal_VCD',
    'Lamp_VCD', 'Lamp_DJ', 'Lamp_LSFI', 'Lamp_LSSlip', 'Lamp_Panto',
    'Needle_Speed', 'Needle_BP', 'Needle_FP', 'Needle_MR', 'Needle_BC', 'Needle_KV',
    'Screen_DDU', 'Radio_VHF_Handset',
    'Crew_LP', 'Crew_ALP', 'Seat_LP', 'Seat_ALP',
    'Cab_Fan', 'Cab_Door_Exit',
  ],
  'wdg4_lod0.glb': [
    'Root', 'Body', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04', 'Wheel_05', 'Wheel_06',
    'Headlight_Twin_F', 'Headlight_Twin_R', 'Wiper_L', 'Wiper_R',
    'Exhaust_Stack', 'Cab_Anchor',
  ],
  'emu_lod0.glb': [
    'Root', 'Body', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04',
    'Panto_M', 'Headlight_Twin_F', 'Wiper_L', 'Wiper_R',
    'Door_Sliding_L', 'Door_Sliding_R', 'Cab_Anchor',
  ],
  'lhb_sl.glb': [
    'Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04',
    'Gangway_F', 'Gangway_R', 'Door_FL', 'Door_FR', 'Door_RL', 'Door_RR',
    'Fan_01', 'Fan_02', 'Fan_03', 'Fan_04', 'Fan_05', 'Fan_06', 'Fan_07', 'Fan_08',
    'ACP_Valve_Handle', 'ACP_Flasher_Lamp', 'HotAxle_Emitter_F', 'HotAxle_Emitter_R',
  ],
  'lhb_3a.glb': [
    'Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04',
    'Gangway_F', 'Gangway_R', 'Door_FL', 'Door_FR', 'Door_RL', 'Door_RR',
    'ACP_Valve_Handle', 'ACP_Flasher_Lamp', 'HotAxle_Emitter_F', 'HotAxle_Emitter_R',
  ],
  'lhb_gs.glb': [
    'Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04',
    'Gangway_F', 'Gangway_R', 'Door_FL', 'Door_FR', 'Door_RL', 'Door_RR',
    'ACP_Valve_Handle', 'ACP_Flasher_Lamp', 'HotAxle_Emitter_F', 'HotAxle_Emitter_R',
  ],
  'lhb_slr.glb': [
    'Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04',
    'Gangway_F', 'Gangway_R', 'Door_FL', 'Door_FR', 'Door_RL', 'Door_RR',
    'Tail_Lamp_Mesh', 'LV_Board', 'Guard_Desk', 'Guard_Flag_Slot', 'Handbrake_Wheel',
  ],
  'ohe_mast_single.glb': ['Root', 'Mast_Column', 'Bracket_Arm', 'Register_Arm'],
  'ohe_portal_4line.glb': ['Root', 'Portal_Boom'],
  'ohe_neutral_section.glb': ['Root', 'PTFE_Tube'],
  'board_ns_500m.glb': ['Root', 'Board_Plate'],
  'board_ns_250m.glb': ['Root', 'Board_Plate'],
  'board_ns_open_dj.glb': ['Root', 'Board_Plate'],
  'board_ns_close_dj.glb': ['Root', 'Board_Plate'],
  'turnout_1in85.glb': ['Blade_L', 'Blade_R', 'Stretcher_Bar', 'Point_Machine', 'Frog'],
  'turnout_1in12.glb': ['Blade_L', 'Blade_R', 'Stretcher_Bar', 'Point_Machine', 'Frog'],
  'signal_macls_4a.glb': [
    'Lens_R', 'Lens_Y1', 'Lens_G', 'Lens_Y2',
    'Feather_L1', 'Feather_L2', 'Feather_R1', 'Feather_R2',
    'Lens_C', 'Marker_G', 'Marker_A',
  ],
  'signal_shunt.glb': ['Root', 'Shunt_Disc'],
  'station_mega_kit.glb': ['Root', 'Platform_Slab', 'Canopy_Roof', 'Station_Board'],
  'lc_gate.glb': ['LC_Gate_L', 'LC_Gate_R', 'Warning_Bell', 'Strobe_Lamp'],
  'obstacle_pack.glb': ['Cattle', 'FallenTree', 'Boulder', 'StalledTruck', 'StalledAuto'],
  'staff_sm.glb': ['Arm_Flag', 'Flag_Green', 'Flag_Red', 'Torch_Mesh'],
};

export const ASSET_TRI_BUDGETS: Record<string, number> = {
  'wap7_lod0.glb': 18000,
  'wap7_lod1.glb': 4000,
  'wap7_lod2.glb': 1200,
  'wap7_cab.glb': 12000,
  'wdg4_lod0.glb': 18000,
  'emu_lod0.glb': 14000,
  'lhb_sl.glb': 14000,
  'lhb_3a.glb': 14000,
  'lhb_gs.glb': 14000,
  'lhb_slr.glb': 14000,
  default: 6000,
};
