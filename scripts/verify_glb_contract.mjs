/**
 * Verifies every GLB in public/assets/models/ conforms to ARCHITECTURE_LOCK.md
 * required node names, mobile triangle budgets, byte sizes, and estimated GPU VRAM.
 */

import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const REQUIRED = {
  'wap7_lod0.glb': [
    'Root', 'Body', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04', 'Wheel_05', 'Wheel_06',
    'Panto_F', 'Panto_R', 'Headlight_Twin_F', 'Headlight_Twin_R',
    'Marker_L', 'Marker_R', 'Wiper_L', 'Wiper_R', 'Cab_Glass', 'Cab_Door_L', 'Cab_Door_R',
  ],
  'wap7_lod1.glb': ['Root', 'Body', 'Bogie_F', 'Bogie_R', 'Panto_F', 'Panto_R'],
  'wap7_lod2.glb': ['Root', 'Body'],
  'wap7_cab.glb': [
    'Cab_Root', 'Desk_Main', 'Lever_TEBE', 'Lever_Reverser', 'Valve_A9', 'Valve_SA9',
    'Switch_BLDJ', 'Switch_ZPT', 'Switch_Sander', 'Switch_Wiper', 'Switch_Headlight', 'Switch_CabLight',
    'Button_Horn_H', 'Button_Horn_L', 'Pedal_VCD', 'Lamp_VCD', 'Lamp_DJ', 'Lamp_LSFI',
    'Lamp_LSSlip', 'Lamp_Panto', 'Needle_Speed', 'Needle_BP', 'Needle_FP', 'Needle_MR',
    'Needle_BC', 'Needle_KV', 'Screen_DDU', 'Radio_VHF_Handset', 'Crew_LP', 'Crew_ALP',
    'Seat_LP', 'Seat_ALP', 'Cab_Fan', 'Cab_Door_Exit',
  ],
  'wdg4_lod0.glb': [
    'Root', 'Body', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04', 'Wheel_05', 'Wheel_06',
    'Headlight_Twin_F', 'Headlight_Twin_R', 'Wiper_L', 'Wiper_R', 'Exhaust_Stack', 'Cab_Anchor',
  ],
  'emu_lod0.glb': [
    'Root', 'Body', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04',
    'Panto_M', 'Headlight_Twin_F', 'Wiper_L', 'Wiper_R', 'Door_Sliding_L', 'Door_Sliding_R', 'Cab_Anchor',
  ],
  'lhb_sl.glb': [
    'Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R',
    'Wheel_01', 'Wheel_02', 'Wheel_03', 'Wheel_04', 'Gangway_F', 'Gangway_R',
    'Door_FL', 'Door_FR', 'Door_RL', 'Door_RR',
    'Fan_01', 'Fan_02', 'Fan_03', 'Fan_04', 'Fan_05', 'Fan_06', 'Fan_07', 'Fan_08',
    'ACP_Valve_Handle', 'ACP_Flasher_Lamp', 'HotAxle_Emitter_F', 'HotAxle_Emitter_R',
  ],
  'lhb_3a.glb': ['Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R', 'Gangway_F', 'Gangway_R', 'ACP_Valve_Handle', 'ACP_Flasher_Lamp'],
  'lhb_gs.glb': ['Root', 'Shell_Ext', 'Interior_Group', 'Bogie_F', 'Bogie_R', 'Gangway_F', 'Gangway_R', 'ACP_Valve_Handle', 'ACP_Flasher_Lamp'],
  'lhb_slr.glb': ['Root', 'Shell_Ext', 'Interior_Group', 'Tail_Lamp_Mesh', 'LV_Board', 'Guard_Desk', 'Guard_Flag_Slot', 'Handbrake_Wheel'],
  'ohe_mast_single.glb': ['Root', 'Mast_Column', 'Bracket_Arm', 'Register_Arm'],
  'ohe_portal_4line.glb': ['Root', 'Portal_Boom'],
  'ohe_neutral_section.glb': ['Root', 'PTFE_Tube'],
  'board_ns_500m.glb': ['Root', 'Board_Plate'],
  'board_ns_250m.glb': ['Root', 'Board_Plate'],
  'board_ns_open_dj.glb': ['Root', 'Board_Plate'],
  'board_ns_close_dj.glb': ['Root', 'Board_Plate'],
  'turnout_1in85.glb': ['Blade_L', 'Blade_R', 'Stretcher_Bar', 'Point_Machine', 'Frog'],
  'turnout_1in12.glb': ['Blade_L', 'Blade_R', 'Stretcher_Bar', 'Point_Machine', 'Frog'],
  'signal_macls_4a.glb': ['Lens_R', 'Lens_Y1', 'Lens_G', 'Lens_Y2', 'Feather_L1', 'Feather_L2', 'Feather_R1', 'Feather_R2', 'Lens_C', 'Marker_G', 'Marker_A'],
  'signal_shunt.glb': ['Root', 'Shunt_Disc'],
  'station_mega_kit.glb': ['Root', 'Platform_Slab', 'Canopy_Roof', 'Station_Board'],
  'lc_gate.glb': ['LC_Gate_L', 'LC_Gate_R', 'Warning_Bell', 'Strobe_Lamp'],
  'obstacle_pack.glb': ['Cattle', 'FallenTree', 'Boulder', 'StalledTruck', 'StalledAuto'],
  'staff_sm.glb': ['Arm_Flag', 'Flag_Green', 'Flag_Red', 'Torch_Mesh'],
};

const TRI_BUDGET = {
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

const MAX_TOTAL_VRAM_MB = 128;
const MAX_SINGLE_GLB_BYTES = 12 * 1024 * 1024;

function parseArg(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

const dir = path.resolve(parseArg('--dir') ?? 'public/assets/models');
const reportArg = parseArg('--report');

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let failed = false;
let totalBytes = 0;
let totalTris = 0;
let totalVramBytes = 0;
const entries = [];

for (const [file, reqNodes] of Object.entries(REQUIRED)) {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) {
    console.error(`FAIL missing file: ${file}`);
    failed = true;
    continue;
  }
  const bytes = fs.statSync(full).size;
  totalBytes += bytes;
  if (bytes > MAX_SINGLE_GLB_BYTES) {
    console.error(`FAIL ${file} bytes=${bytes} exceeds single GLB limit=${MAX_SINGLE_GLB_BYTES}`);
    failed = true;
  }

  const doc = await io.read(full);
  const nodes = new Set(doc.getRoot().listNodes().map((n) => n.getName()));
  const missing = reqNodes.filter((n) => !nodes.has(n));
  if (missing.length > 0) {
    console.error(`FAIL ${file} missing nodes: ${missing.join(', ')}`);
    failed = true;
  }

  let tris = 0;
  let geoBytes = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const ix = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      tris += ix ? ix.getCount() / 3 : pos.getCount() / 3;
      if (ix) geoBytes += ix.getArray()?.byteLength ?? 0;
      for (const attr of prim.listAttributes()) {
        geoBytes += attr.getArray()?.byteLength ?? 0;
      }
    }
  }

  // Estimate uncompressed RGBA8 GPU texture VRAM (+33% mipmap chain)
  let texCount = 0;
  let texVramBytes = 0;
  for (const tex of doc.getRoot().listTextures()) {
    texCount += 1;
    const sz = tex.getSize();
    if (sz && sz[0] > 0 && sz[1] > 0) {
      texVramBytes += Math.ceil(sz[0] * sz[1] * 4 * 1.33);
    } else {
      // Fallback conservative estimate from compressed image payload
      texVramBytes += (tex.getImage()?.byteLength ?? 0) * 6;
    }
  }
  const estVramBytes = geoBytes + texVramBytes;
  totalTris += Math.round(tris);
  totalVramBytes += estVramBytes;

  const maxTris = TRI_BUDGET[file] ?? TRI_BUDGET.default;
  const okTris = tris <= maxTris;
  if (!okTris) {
    console.error(`FAIL ${file} tris=${tris} exceeds budget=${maxTris}`);
    failed = true;
  } else {
    console.log(
      `OK   ${file.padEnd(24)} nodes=${String(nodes.size).padStart(3)} tris=${String(Math.round(tris)).padStart(5)}/${String(maxTris).padStart(5)} bytes=${String((bytes / 1024).toFixed(1)).padStart(6)}KB tex=${texCount} vram=${(estVramBytes / (1024 * 1024)).toFixed(2)}MB`,
    );
  }
  entries.push({
    file,
    nodes: nodes.size,
    triangles: Math.round(tris),
    budgetTris: maxTris,
    bytes,
    textures: texCount,
    estimatedVramBytes: estVramBytes,
    missingNodes: missing,
  });
}

const totalVramMb = totalVramBytes / (1024 * 1024);
if (totalVramMb > MAX_TOTAL_VRAM_MB) {
  console.error(`FAIL total estimated VRAM ${totalVramMb.toFixed(2)} MB exceeds ${MAX_TOTAL_VRAM_MB} MB budget`);
  failed = true;
}

if (reportArg) {
  const reportPath = path.resolve(reportArg);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        dir,
        checkedAt: new Date().toISOString(),
        totalFiles: entries.length,
        totalTris,
        totalBytes,
        totalEstimatedVramMb: Number(totalVramMb.toFixed(2)),
        maxVramBudgetMb: MAX_TOTAL_VRAM_MB,
        passed: !failed,
        assets: entries,
      },
      null,
      2,
    ),
  );
}

if (failed) process.exit(1);
console.log(
  `[verify_glb_contract] All ${entries.length} GLBs PASS! totalTris=${totalTris} totalSize=${(totalBytes / 1024).toFixed(1)}KB estVRAM=${totalVramMb.toFixed(2)}/${MAX_TOTAL_VRAM_MB}MB`,
);
