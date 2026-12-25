/**
 * Pure-Node procedural GLB generator using @gltf-transform/core.
 * Produces real Khronos glTF 2.0 binary .glb files in public/assets/models/
 * matching 100% of Blender 4.x node names & pivot origins so runtime uses
 * a single GLTFLoader codepath from Day 1.
 *
 * Coordinate lock (Three.js / glTF Y-up):
 *   -Z = forward (leading cab end), +Y = up, +X = right, y=0 = rail top.
 */

import fs from 'node:fs';
import path from 'node:path';
import { Document, Material, Node as GltfNode, NodeIO } from '@gltf-transform/core';

const OUT_DIR = path.resolve(process.cwd(), 'public/assets/models');
const BG_HALF_GAUGE = 0.838;
const LHB_FLOOR_Y = 1.32;
const OHE_CONTACT_Y = 5.50;
const OHE_MESSENGER_Y = 6.70;
const TRACK_SPACING = 4.725;
const PLATFORM_Y = 0.84;

type RGBA = [number, number, number, number];

class GlbBuilder {
  doc: Document;
  scene;
  buffer;
  mats = new Map<string, Material>();
  nodeNames: string[] = [];
  tris = 0;

  constructor() {
    this.doc = new Document();
    this.buffer = this.doc.createBuffer();
    this.scene = this.doc.createScene('Scene');
  }

  mat(
    name: string,
    color: RGBA,
    metallic = 0.1,
    roughness = 0.5,
    emissive?: [number, number, number],
    alphaMode?: 'OPAQUE' | 'BLEND',
  ): Material {
    const existing = this.mats.get(name);
    if (existing) return existing;
    const m = this.doc
      .createMaterial(name)
      .setBaseColorFactor(color)
      .setMetallicFactor(metallic)
      .setRoughnessFactor(roughness);
    if (emissive) m.setEmissiveFactor(emissive);
    if (alphaMode) m.setAlphaMode(alphaMode);
    this.mats.set(name, m);
    return m;
  }

  empty(name: string, pos: [number, number, number] = [0, 0, 0], parent?: GltfNode): GltfNode {
    const n = this.doc.createNode(name).setTranslation(pos);
    if (parent) parent.addChild(n);
    else this.scene.addChild(n);
    this.nodeNames.push(name);
    return n;
  }

  box(
    name: string,
    size: [number, number, number],
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
  ): GltfNode {
    const [sx, sy, sz] = size.map((v) => v * 0.5) as [number, number, number];
    // 24 verts (4 per face) with outward normals & UVs
    const faces: Array<{ n: [number, number, number]; v: [number, number, number][] }> = [
      { n: [0, 0, 1], v: [[-sx, -sy, sz], [sx, -sy, sz], [sx, sy, sz], [-sx, sy, sz]] },
      { n: [0, 0, -1], v: [[sx, -sy, -sz], [-sx, -sy, -sz], [-sx, sy, -sz], [sx, sy, -sz]] },
      { n: [1, 0, 0], v: [[sx, -sy, sz], [sx, -sy, -sz], [sx, sy, -sz], [sx, sy, sz]] },
      { n: [-1, 0, 0], v: [[-sx, -sy, -sz], [-sx, -sy, sz], [-sx, sy, sz], [-sx, sy, -sz]] },
      { n: [0, 1, 0], v: [[-sx, sy, sz], [sx, sy, sz], [sx, sy, -sz], [-sx, sy, -sz]] },
      { n: [0, -1, 0], v: [[-sx, -sy, -sz], [sx, -sy, -sz], [sx, -sy, sz], [-sx, -sy, sz]] },
    ];
    const positions = new Float32Array(24 * 3);
    const normals = new Float32Array(24 * 3);
    const uvs = new Float32Array(24 * 2);
    const indices = new Uint16Array(36);
    let vi = 0;
    let ii = 0;
    for (const f of faces) {
      const base = vi;
      const uvCoords = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 4; k++) {
        positions[vi * 3] = f.v[k][0];
        positions[vi * 3 + 1] = f.v[k][1];
        positions[vi * 3 + 2] = f.v[k][2];
        normals[vi * 3] = f.n[0];
        normals[vi * 3 + 1] = f.n[1];
        normals[vi * 3 + 2] = f.n[2];
        uvs[vi * 2] = uvCoords[k][0];
        uvs[vi * 2 + 1] = uvCoords[k][1];
        vi++;
      }
      indices[ii++] = base;
      indices[ii++] = base + 1;
      indices[ii++] = base + 2;
      indices[ii++] = base;
      indices[ii++] = base + 2;
      indices[ii++] = base + 3;
    }
    const prim = this.doc
      .createPrimitive()
      .setAttribute('POSITION', this.doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(this.buffer))
      .setAttribute('NORMAL', this.doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(this.buffer))
      .setAttribute('TEXCOORD_0', this.doc.createAccessor().setType('VEC2').setArray(uvs).setBuffer(this.buffer))
      .setIndices(this.doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(this.buffer))
      .setMaterial(material);

    const mesh = this.doc.createMesh(name).addPrimitive(prim);
    const n = this.doc.createNode(name).setTranslation(pos).setMesh(mesh);
    if (parent) parent.addChild(n);
    else this.scene.addChild(n);
    this.nodeNames.push(name);
    this.tris += 12;
    return n;
  }

  cylinder(
    name: string,
    radius: number,
    length: number,
    segments: number,
    axis: 'X' | 'Y' | 'Z',
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
  ): GltfNode {
    const half = length * 0.5;
    const posArr: number[] = [];
    const normArr: number[] = [];
    const uvArr: number[] = [];
    const idxArr: number[] = [];

    const mapPt = (a: number, b: number, c: number): [number, number, number] => {
      if (axis === 'X') return [c, a, b];
      if (axis === 'Y') return [a, c, b];
      return [a, b, c];
    };

    // Side ring vertices
    for (let i = 0; i <= segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      const x0 = mapPt(ca * radius, sa * radius, -half);
      const x1 = mapPt(ca * radius, sa * radius, half);
      const nr = mapPt(ca, sa, 0);
      posArr.push(...x0, ...x1);
      normArr.push(...nr, ...nr);
      uvArr.push(i / segments, 0, i / segments, 1);
    }
    for (let i = 0; i < segments; i++) {
      const k = i * 2;
      idxArr.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }

    // Caps
    const capStartIdx = posArr.length / 3;
    const cn0 = mapPt(0, 0, -1);
    const cn1 = mapPt(0, 0, 1);
    posArr.push(...mapPt(0, 0, -half));
    normArr.push(...cn0);
    uvArr.push(0.5, 0.5);
    const c1Idx = capStartIdx + 1;
    posArr.push(...mapPt(0, 0, half));
    normArr.push(...cn1);
    uvArr.push(0.5, 0.5);
    const ring0 = posArr.length / 3;
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      posArr.push(...mapPt(ca * radius, sa * radius, -half));
      normArr.push(...cn0);
      uvArr.push(ca * 0.5 + 0.5, sa * 0.5 + 0.5);
    }
    const ring1 = posArr.length / 3;
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      posArr.push(...mapPt(ca * radius, sa * radius, half));
      normArr.push(...cn1);
      uvArr.push(ca * 0.5 + 0.5, sa * 0.5 + 0.5);
    }
    for (let i = 0; i < segments; i++) {
      const ni = (i + 1) % segments;
      idxArr.push(capStartIdx, ring0 + ni, ring0 + i);
      idxArr.push(c1Idx, ring1 + i, ring1 + ni);
    }

    const prim = this.doc
      .createPrimitive()
      .setAttribute('POSITION', this.doc.createAccessor().setType('VEC3').setArray(new Float32Array(posArr)).setBuffer(this.buffer))
      .setAttribute('NORMAL', this.doc.createAccessor().setType('VEC3').setArray(new Float32Array(normArr)).setBuffer(this.buffer))
      .setAttribute('TEXCOORD_0', this.doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvArr)).setBuffer(this.buffer))
      .setIndices(this.doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idxArr)).setBuffer(this.buffer))
      .setMaterial(material);

    const mesh = this.doc.createMesh(name).addPrimitive(prim);
    const n = this.doc.createNode(name).setTranslation(pos).setMesh(mesh);
    if (parent) parent.addChild(n);
    else this.scene.addChild(n);
    this.nodeNames.push(name);
    this.tris += idxArr.length / 3;
    return n;
  }

  palette() {
    return {
      wap7White: this.mat('MAT_WAP7_White', [0.91, 0.92, 0.90, 1], 0.16, 0.34),
      wap7Red: this.mat('MAT_WAP7_Red', [0.78, 0.12, 0.09, 1], 0.14, 0.38),
      roofGrey: this.mat('MAT_Roof_Grey', [0.29, 0.31, 0.34, 1], 0.36, 0.58),
      steelDark: this.mat('MAT_Steel_Dark', [0.14, 0.16, 0.18, 1], 0.72, 0.48),
      steelWheel: this.mat('MAT_Wheel_Steel', [0.48, 0.50, 0.53, 1], 0.88, 0.28),
      copper: this.mat('MAT_Copper', [0.76, 0.42, 0.20, 1], 0.85, 0.35),
      pantoRed: this.mat('MAT_Panto_Red', [0.80, 0.12, 0.10, 1], 0.42, 0.42),
      insulator: this.mat('MAT_Insulator', [0.36, 0.14, 0.08, 1], 0.05, 0.25),
      glass: this.mat('MAT_Glass_Cab', [0.24, 0.38, 0.46, 0.36], 0.12, 0.08, undefined, 'BLEND'),
      headlight: this.mat('MAT_Headlight', [1.0, 0.96, 0.84, 1], 0, 0.2, [1.0, 0.95, 0.75]),
      markerRed: this.mat('MAT_Marker_Red', [0.90, 0.12, 0.12, 1], 0, 0.25, [1.0, 0.08, 0.08]),
      markerWhite: this.mat('MAT_Marker_White', [0.96, 0.97, 1.0, 1], 0, 0.2, [0.9, 0.95, 1.0]),
      wdg4Blue: this.mat('MAT_WDG4_Blue', [0.07, 0.22, 0.48, 1], 0.22, 0.38),
      wdg4Silver: this.mat('MAT_WDG4_Silver', [0.78, 0.80, 0.82, 1], 0.62, 0.32),
      yellow: this.mat('MAT_Safety_Yellow', [0.95, 0.77, 0.08, 1], 0.08, 0.40),
      emuPurple: this.mat('MAT_EMU_Purple', [0.36, 0.14, 0.36, 1], 0.18, 0.40),
      emuCream: this.mat('MAT_EMU_Cream', [0.90, 0.87, 0.79, 1], 0.06, 0.45),
      lhbRed: this.mat('MAT_LHB_Red', [0.74, 0.10, 0.10, 1], 0.25, 0.34),
      lhbSilver: this.mat('MAT_LHB_Silver', [0.76, 0.78, 0.81, 1], 0.58, 0.34),
      cream: this.mat('MAT_Int_Cream', [0.85, 0.82, 0.74, 1], 0.0, 0.72),
      berthBlue: this.mat('MAT_Berth_Blue', [0.14, 0.36, 0.62, 1], 0.0, 0.68),
      berthTeal: this.mat('MAT_Berth_Teal', [0.12, 0.44, 0.48, 1], 0.0, 0.68),
      curtain: this.mat('MAT_Curtain', [0.18, 0.30, 0.48, 1], 0.0, 0.86),
      floor: this.mat('MAT_Floor_Grey', [0.27, 0.29, 0.32, 1], 0.06, 0.76),
      rubber: this.mat('MAT_Rubber', [0.06, 0.06, 0.07, 1], 0.0, 0.88),
      desk: this.mat('MAT_Desk_Slate', [0.16, 0.20, 0.24, 1], 0.22, 0.56),
      chrome: this.mat('MAT_Chrome', [0.86, 0.88, 0.90, 1], 0.94, 0.16),
      amber: this.mat('MAT_Lamp_Amber', [0.98, 0.68, 0.08, 1], 0.0, 0.25, [1.0, 0.62, 0.04]),
      green: this.mat('MAT_Lamp_Green', [0.06, 0.80, 0.45, 1], 0.0, 0.25, [0.05, 0.90, 0.42]),
      concrete: this.mat('MAT_Concrete', [0.58, 0.58, 0.54, 1], 0.0, 0.88),
      galv: this.mat('MAT_Galv_Steel', [0.62, 0.65, 0.68, 1], 0.68, 0.44),
      uniformBlue: this.mat('MAT_Uniform_Blue', [0.18, 0.34, 0.56, 1], 0.0, 0.82),
      uniformWhite: this.mat('MAT_Uniform_White', [0.92, 0.92, 0.90, 1], 0.0, 0.80),
      skin: this.mat('MAT_Skin', [0.56, 0.36, 0.24, 1], 0.0, 0.70),
      wood: this.mat('MAT_Wood', [0.34, 0.22, 0.12, 1], 0.0, 0.82),
      rock: this.mat('MAT_Rock', [0.35, 0.34, 0.31, 1], 0.0, 0.92),
      leaf: this.mat('MAT_Leaf', [0.17, 0.36, 0.13, 1], 0.0, 0.86),
      cattle: this.mat('MAT_Cattle', [0.48, 0.35, 0.24, 1], 0.0, 0.85),
    };
  }
}

async function writeGlb(filename: string, b: GlbBuilder, io: NodeIO) {
  const outPath = path.join(OUT_DIR, filename);
  await io.write(outPath, b.doc);
  const bytes = fs.statSync(outPath).size;
  return { file: filename, triangles: b.tris, bytes, nodes: b.nodeNames };
}

function addPanto(b: GlbBuilder, name: string, zPos: number, yBase: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  const panto = b.empty(name, [0, yBase, zPos], parent);
  const ins = b.empty('Insulators', [0, 0, 0], panto);
  for (const ix of [-0.42, 0.42]) {
    for (const iz of [-0.36, 0.36]) {
      b.cylinder(`${name}_Ins_${ix}_${iz}`, 0.075, 0.26, 8, 'Y', [ix, 0.13, iz], p.insulator, ins);
    }
  }
  b.box(`${name}_Base`, [1.15, 0.08, 0.95], [0, 0.29, 0], p.steelDark, panto);
  const lower = b.empty('LowerArm', [0, 0.33, 0.34], panto);
  b.box(`${name}_LowerL`, [0.05, 0.05, 1.32], [-0.30, 0.26, -0.60], p.pantoRed, lower);
  b.box(`${name}_LowerR`, [0.05, 0.05, 1.32], [0.30, 0.26, -0.60], p.pantoRed, lower);
  const upper = b.empty('UpperArm', [0, 0.52, -1.20], lower);
  b.box(`${name}_UpperL`, [0.045, 0.045, 1.44], [-0.32, 0.28, 0.66], p.pantoRed, upper);
  b.box(`${name}_UpperR`, [0.045, 0.045, 1.44], [0.32, 0.28, 0.66], p.pantoRed, upper);
  const head = b.empty('CollectorHead', [0, 0.56, 1.32], upper);
  b.box(`${name}_PanBow`, [1.80, 0.045, 0.22], [0, 0.025, 0], p.copper, head);
  b.box(`${name}_HornL`, [0.28, 0.04, 0.04], [-1.02, -0.02, 0], p.pantoRed, head);
  b.box(`${name}_HornR`, [0.28, 0.04, 0.04], [1.02, -0.02, 0], p.pantoRed, head);
}

function addWheelset(b: GlbBuilder, name: string, zOff: number, radius: number, segs: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  const w = b.empty(name, [0, radius, zOff], parent);
  b.cylinder(`${name}_Axle`, 0.085, 2.02, 8, 'X', [0, 0, 0], p.steelDark, w);
  b.cylinder(`${name}_L`, radius, 0.13, segs, 'X', [-BG_HALF_GAUGE, 0, 0], p.steelWheel, w);
  b.cylinder(`${name}_R`, radius, 0.13, segs, 'X', [BG_HALF_GAUGE, 0, 0], p.steelWheel, w);
}

function buildWap7(lod: 0 | 1 | 2): GlbBuilder {
  const b = new GlbBuilder();
  const p = b.palette();
  const root = b.empty('Root');
  const body = b.empty('Body', [0, 0, 0], root);
  const L = 20.562;
  const W = 3.20;
  const det = lod === 0;

  b.box('Underframe', [W - 0.14, 0.36, L - 0.3], [0, 1.18, 0], p.steelDark, body);
  b.box('Shell_Upper', [W, 2.38, L], [0, 2.55, 0], p.wap7White, body);
  b.box('Stripe_Red', [W + 0.02, 0.46, L + 0.02], [0, 2.15, 0], p.wap7Red, body);
  b.box('Roof_Cap', [W - 0.18, 0.36, L - 0.4], [0, 3.88, 0], p.roofGrey, body);

  if (lod < 2) {
    b.box('BatteryBox', [2.58, 0.54, 4.4], [0, 0.78, 0], p.steelDark, body);
    for (const s of [-1, 1]) {
      b.box(`Cowcatcher_${s}`, [2.9, 0.52, 0.70], [0, 0.56, s * (L / 2 + 0.10)], p.wap7Red, body);
      b.box(`Coupler_${s}`, [0.36, 0.32, 0.76], [0, 1.08, s * (L / 2 + 0.42)], p.steelDark, body);
    }
    if (det) {
      for (const rz of [-3.6, -1.2, 1.2, 3.6]) {
        b.box(`RoofGrill_${rz}`, [1.85, 0.14, 1.72], [0, 4.10, rz], p.steelDark, body);
      }
      for (const sx of [-W / 2 - 0.015, W / 2 + 0.015]) {
        for (const sz of [-4.8, -2.4, 0, 2.4, 4.8]) {
          b.box(`Louver_${sx}_${sz}`, [0.04, 0.58, 1.56], [sx, 3.04, sz], p.steelDark, body);
        }
      }
      // Side crest plaque & grab rails
      b.box('Crest_L', [0.04, 0.42, 1.8], [-W / 2 - 0.015, 2.15, 0], p.yellow, body);
      b.box('Crest_R', [0.04, 0.42, 1.8], [W / 2 + 0.015, 2.15, 0], p.yellow, body);
    }
    b.box('Cab_Glass', [2.68, 0.78, L + 0.04], [0, 3.12, 0], p.glass, body);
    b.box('Cab_Door_L', [0.06, 1.96, 0.72], [-W / 2 - 0.01, 2.38, -L / 2 + 2.1], p.wap7White, body);
    b.box('Cab_Door_R', [0.06, 1.96, 0.72], [W / 2 + 0.01, 2.38, -L / 2 + 2.1], p.wap7White, body);

    b.box('Headlight_Twin_F', [0.58, 0.28, 0.10], [0, 3.55, -L / 2 - 0.04], p.headlight, body);
    b.box('Headlight_Twin_R', [0.58, 0.28, 0.10], [0, 3.55, L / 2 + 0.04], p.headlight, body);
    b.cylinder('Marker_L', 0.11, 0.08, 10, 'Z', [-0.95, 1.82, -L / 2 - 0.04], p.markerWhite, body);
    b.cylinder('Marker_R', 0.11, 0.08, 10, 'Z', [0.95, 1.82, -L / 2 - 0.04], p.markerRed, body);

    const wl = b.empty('Wiper_L', [-0.65, 2.72, -L / 2 - 0.07], body);
    b.box('Wiper_L_Blade', [0.03, 0.60, 0.03], [0, 0.30, 0], p.rubber, wl);
    const wr = b.empty('Wiper_R', [0.65, 2.72, -L / 2 - 0.07], body);
    b.box('Wiper_R_Blade', [0.03, 0.60, 0.03], [0, 0.30, 0], p.rubber, wr);

    addPanto(b, 'Panto_F', -5.85, 4.06, body, p);
    addPanto(b, 'Panto_R', 5.85, 4.06, body, p);

    const segs = det ? 14 : 8;
    const bf = b.empty('Bogie_F', [0, 0, -6.30], root);
    b.box('Bogie_F_Frame', [2.28, 0.32, 4.45], [0, 0.70, 0], p.steelDark, bf);
    const br = b.empty('Bogie_R', [0, 0, 6.30], root);
    b.box('Bogie_R_Frame', [2.28, 0.32, 4.45], [0, 0.70, 0], p.steelDark, br);

    if (det) {
      addWheelset(b, 'Wheel_01', -1.80, 0.546, segs, bf, p);
      addWheelset(b, 'Wheel_02', 0, 0.546, segs, bf, p);
      addWheelset(b, 'Wheel_03', 1.80, 0.546, segs, bf, p);
      addWheelset(b, 'Wheel_04', -1.80, 0.546, segs, br, p);
      addWheelset(b, 'Wheel_05', 0, 0.546, segs, br, p);
      addWheelset(b, 'Wheel_06', 1.80, 0.546, segs, br, p);
    }
  }
  return b;
}

function buildWap7Cab(): GlbBuilder {
  const b = new GlbBuilder();
  const p = b.palette();
  const cab = b.empty('Cab_Root');

  b.box('Cab_Floor', [2.98, 0.10, 2.75], [0, -0.05, 0], p.floor, cab);
  b.box('Cab_Wall_L', [0.10, 2.25, 2.75], [-1.49, 1.12, 0], p.cream, cab);
  b.box('Cab_Wall_R', [0.10, 2.25, 2.75], [1.49, 1.12, 0], p.cream, cab);
  b.box('Cab_Ceiling', [3.08, 0.10, 2.80], [0, 2.28, 0], p.cream, cab);
  b.box('Cab_Bulkhead', [2.98, 2.25, 0.10], [0, 1.12, 1.35], p.cream, cab);
  b.box('Cab_Door_Exit', [0.68, 1.88, 0.12], [0, 0.94, 1.32], p.desk, cab);
  b.box('Cab_Front_Lower', [2.98, 0.98, 0.22], [0, 0.49, -1.32], p.desk, cab);

  // Side pillars framing wide windshield
  b.box('Pillar_FL', [0.22, 1.35, 0.22], [-1.36, 1.62, -1.28], p.desk, cab);
  b.box('Pillar_FR', [0.22, 1.35, 0.22], [1.36, 1.62, -1.28], p.desk, cab);
  b.box('Pillar_Mid', [0.12, 1.35, 0.14], [0, 1.62, -1.30], p.desk, cab);

  const desk = b.empty('Desk_Main', [0, 0.92, -0.92], cab);
  b.box('Desk_Top', [2.82, 0.12, 0.68], [0, 0, 0], p.desk, desk);
  b.box('Desk_Panel', [2.78, 0.26, 0.42], [0, 0.18, -0.18], p.steelDark, desk);

  // Interactive levers & valves
  const te = b.empty('Lever_TEBE', [-0.82, 0.08, 0.05], desk);
  b.box('Lever_TEBE_Shaft', [0.04, 0.28, 0.04], [0, 0.14, 0], p.chrome, te);
  b.box('Lever_TEBE_Grip', [0.14, 0.05, 0.05], [0, 0.29, 0], p.yellow, te);

  const rev = b.empty('Lever_Reverser', [-0.56, 0.08, 0.05], desk);
  b.box('Lever_Rev_Grip', [0.04, 0.04, 0.16], [0, 0.08, -0.04], p.steelDark, rev);

  const a9 = b.empty('Valve_A9', [-0.28, 0.08, 0.04], desk);
  b.box('Valve_A9_Handle', [0.18, 0.04, 0.045], [0.06, 0.14, 0], p.wap7Red, a9);

  const sa9 = b.empty('Valve_SA9', [-0.06, 0.08, 0.04], desk);
  b.box('Valve_SA9_Handle', [0.14, 0.035, 0.04], [0.05, 0.10, 0], p.yellow, sa9);

  for (const [sname, sx] of [
    ['Switch_BLDJ', 0.20], ['Switch_ZPT', 0.30], ['Switch_Sander', 0.40],
    ['Switch_Wiper', 0.50], ['Switch_Headlight', 0.60], ['Switch_CabLight', 0.70],
  ] as Array<[string, number]>) {
    const sw = b.empty(sname, [sx, 0.08, 0.04], desk);
    b.box(`${sname}_Knob`, [0.04, 0.05, 0.06], [0, 0.03, 0], p.chrome, sw);
  }

  b.cylinder('Button_Horn_H', 0.032, 0.04, 10, 'Y', [-0.98, 0.08, 0.14], p.amber, desk);
  b.cylinder('Button_Horn_L', 0.032, 0.04, 10, 'Y', [-0.98, 0.08, 0.22], p.green, desk);
  b.box('Pedal_VCD', [0.24, 0.05, 0.18], [-0.75, 0.06, -0.62], p.rubber, cab);

  for (const [lname, lx, mat] of [
    ['Lamp_VCD', -0.78, p.amber],
    ['Lamp_DJ', -0.66, p.markerRed],
    ['Lamp_LSFI', -0.54, p.amber],
    ['Lamp_LSSlip', -0.42, p.amber],
    ['Lamp_Panto', -0.30, p.green],
  ] as Array<[string, number, Material]>) {
    b.cylinder(lname, 0.025, 0.03, 10, 'Z', [lx, 0.24, -0.02], mat, desk);
  }

  for (const [nname, nx] of [
    ['Needle_Speed', -0.68], ['Needle_BP', -0.44], ['Needle_FP', -0.24],
    ['Needle_MR', -0.04], ['Needle_BC', 0.16], ['Needle_KV', 0.36],
  ] as Array<[string, number]>) {
    b.cylinder(`${nname}_Dial`, 0.075, 0.02, 12, 'Z', [nx, 0.30, -0.10], p.uniformWhite, desk);
    const nd = b.empty(nname, [nx, 0.30, -0.08], desk);
    b.box(`${nname}_Hand`, [0.012, 0.062, 0.01], [0, 0.028, 0], p.wap7Red, nd);
  }

  b.box('Screen_DDU', [0.36, 0.24, 0.03], [0.78, 0.29, -0.10], p.steelDark, desk);
  b.box('Radio_VHF_Handset', [0.10, 0.18, 0.08], [1.16, 0.22, -0.06], p.rubber, desk);

  b.box('Seat_LP', [0.48, 0.10, 0.46], [-0.75, 0.56, 0.20], p.berthBlue, cab);
  b.box('Seat_ALP', [0.48, 0.10, 0.46], [0.75, 0.56, 0.20], p.berthBlue, cab);

  const lp = b.empty('Crew_LP', [-0.75, 0.62, 0.22], cab);
  b.box('LP_Torso', [0.42, 0.56, 0.24], [0, 0.32, 0], p.uniformBlue, lp);
  b.cylinder('LP_Head', 0.11, 0.24, 10, 'Y', [0, 0.72, 0], p.skin, lp);
  const lpArm = b.empty('Arm_R', [0.22, 0.50, -0.08], lp);
  b.box('LP_Forearm', [0.09, 0.09, 0.44], [0, -0.05, -0.22], p.uniformBlue, lpArm);

  const alp = b.empty('Crew_ALP', [0.75, 0.62, 0.22], cab);
  b.box('ALP_Torso', [0.42, 0.56, 0.24], [0, 0.32, 0], p.uniformWhite, alp);
  b.cylinder('ALP_Head', 0.11, 0.24, 10, 'Y', [0, 0.72, 0], p.skin, alp);
  const alpArm = b.empty('Arm_L', [-0.22, 0.50, -0.08], alp);
  b.box('ALP_Forearm', [0.09, 0.09, 0.44], [0, -0.05, -0.22], p.uniformWhite, alpArm);

  const fan = b.empty('Cab_Fan', [0, 2.16, 0.10], cab);
  b.box('Cab_Fan_B1', [0.58, 0.015, 0.08], [0, 0, 0], p.steelDark, fan);
  b.box('Cab_Fan_B2', [0.08, 0.015, 0.58], [0, 0, 0], p.steelDark, fan);
  return b;
}

function buildWdg4(): GlbBuilder {
  const b = new GlbBuilder();
  const p = b.palette();
  const root = b.empty('Root');
  const body = b.empty('Body', [0, 0, 0], root);

  b.box('Underframe', [3.06, 0.38, 21.24], [0, 1.24, 0], p.steelDark, body);
  b.box('FuelTank', [2.45, 0.68, 7.20], [0, 0.72, 0], p.steelDark, body);
  b.box('LongHood', [2.20, 2.25, 13.8], [0, 2.52, 2.4], p.wdg4Blue, body);
  b.box('RadiatorFlare', [2.98, 0.76, 5.20], [0, 3.38, 5.8], p.wdg4Silver, body);
  b.box('ShortHood', [2.88, 1.55, 2.60], [0, 2.18, -7.8], p.wdg4Blue, body);
  b.box('YellowStripe', [3.08, 0.32, 20.6], [0, 1.55, 0], p.yellow, body);
  b.box('CabHouse', [3.00, 2.62, 3.20], [0, 2.74, -5.1], p.wdg4Blue, body);
  b.box('Cab_Glass', [2.60, 0.78, 0.14], [0, 3.32, -6.72], p.glass, body);
  b.cylinder('Exhaust_Stack', 0.28, 0.55, 10, 'Y', [0, 3.92, -1.8], p.steelDark, body);
  b.box('Headlight_Twin_F', [0.52, 0.24, 0.10], [0, 2.55, -9.15], p.headlight, body);
  b.box('Headlight_Twin_R', [0.52, 0.24, 0.10], [0, 3.30, 9.35], p.headlight, body);
  const wl = b.empty('Wiper_L', [-0.60, 2.95, -6.78], body);
  b.box('Wiper_L_Blade', [0.03, 0.54, 0.03], [0, 0.27, 0], p.rubber, wl);
  const wr = b.empty('Wiper_R', [0.60, 2.95, -6.78], body);
  b.box('Wiper_R_Blade', [0.03, 0.54, 0.03], [0, 0.27, 0], p.rubber, wr);
  b.empty('Cab_Anchor', [-0.65, 3.25, -5.4], body);

  for (const [bname, bz, ws] of [['Bogie_F', -6.6, 1], ['Bogie_R', 6.6, 4]] as Array<[string, number, number]>) {
    const bog = b.empty(bname, [0, 0, bz], root);
    b.box(`${bname}_Frame`, [2.28, 0.34, 4.65], [0, 0.72, 0], p.steelDark, bog);
    addWheelset(b, `Wheel_0${ws}`, -1.9, 0.546, 12, bog, p);
    addWheelset(b, `Wheel_0${ws + 1}`, 0, 0.546, 12, bog, p);
    addWheelset(b, `Wheel_0${ws + 2}`, 1.9, 0.546, 12, bog, p);
  }
  return b;
}

function buildEmu(): GlbBuilder {
  const b = new GlbBuilder();
  const p = b.palette();
  const root = b.empty('Root');
  const body = b.empty('Body', [0, 0, 0], root);

  b.box('Underframe', [3.48, 0.30, 20.72], [0, 0.98, 0], p.steelDark, body);
  b.box('Shell_Cream', [3.66, 2.52, 20.72], [0, 2.38, 0], p.emuCream, body);
  b.box('Band_Purple', [3.68, 0.62, 20.74], [0, 1.56, 0], p.emuPurple, body);
  b.box('Nose_Yellow', [3.68, 1.20, 0.26], [0, 1.75, -10.3], p.yellow, body);
  b.box('Roof', [3.46, 0.28, 20.42], [0, 3.76, 0], p.roofGrey, body);
  b.box('Resistor_Grid', [1.80, 0.26, 4.20], [0, 4.02, 3.5], p.steelDark, body);
  b.box('Door_Sliding_L', [0.06, 1.92, 1.38], [-1.84, 2.12, -2.0], p.steelDark, body);
  b.box('Door_Sliding_R', [0.06, 1.92, 1.38], [1.84, 2.12, -2.0], p.steelDark, body);
  b.box('Headlight_Twin_F', [0.48, 0.22, 0.08], [0, 3.30, -10.42], p.headlight, body);
  const wl = b.empty('Wiper_L', [-0.65, 2.25, -10.44], body);
  b.box('Wiper_L_Blade', [0.03, 0.52, 0.03], [0, 0.26, 0], p.rubber, wl);
  const wr = b.empty('Wiper_R', [0.65, 2.25, -10.44], body);
  b.box('Wiper_R_Blade', [0.03, 0.52, 0.03], [0, 0.26, 0], p.rubber, wr);
  b.empty('Cab_Anchor', [-0.70, 2.68, -9.1], body);
  addPanto(b, 'Panto_M', -1.8, 3.92, body, p);

  for (const [bname, bz, ws] of [['Bogie_F', -7.39, 1], ['Bogie_R', 7.39, 3]] as Array<[string, number, number]>) {
    const bog = b.empty(bname, [0, 0, bz], root);
    b.box(`${bname}_Frame`, [2.30, 0.28, 3.20], [0, 0.62, 0], p.steelDark, bog);
    addWheelset(b, `Wheel_0${ws}`, -1.25, 0.476, 10, bog, p);
    addWheelset(b, `Wheel_0${ws + 1}`, 1.25, 0.476, 10, bog, p);
  }
  return b;
}

function buildLhbCoach(variant: 'SL' | '3A' | 'GS' | 'SLR'): GlbBuilder {
  const b = new GlbBuilder();
  const p = b.palette();
  const root = b.empty('Root');
  const shell = b.empty('Shell_Ext', [0, 0, 0], root);
  const interior = b.empty('Interior_Group', [0, 0, 0], root);
  const L = 23.54;
  const W = 3.24;
  const stripeMat = variant === '3A' ? p.berthTeal : variant === 'SL' ? p.lhbSilver : p.yellow;

  b.box('Underframe', [W - 0.16, 0.28, L], [0, LHB_FLOOR_Y - 0.14, 0], p.steelDark, shell);
  b.box('UnderTank_A', [2.1, 0.44, 4.2], [0, 0.85, 2.5], p.steelDark, shell);
  b.box('UnderTank_B', [2.1, 0.44, 3.8], [0, 0.85, -2.5], p.steelDark, shell);

  for (const sx of [-W / 2 + 0.05, W / 2 - 0.05]) {
    b.box(`SideLower_${sx}`, [0.10, 0.92, L - 2.6], [sx, LHB_FLOOR_Y + 0.46, 0], p.lhbRed, shell);
    b.box(`SideStripe_${sx}`, [0.12, 0.22, L - 2.6], [sx, LHB_FLOOR_Y + 0.72, 0], stripeMat, shell);
    b.box(`SideUpper_${sx}`, [0.10, 0.68, L], [sx, 3.54, 0], p.lhbRed, shell);
    b.box(`SideGlass_${sx}`, [0.03, 0.92, L - 4.0], [sx, LHB_FLOOR_Y + 1.38, 0], p.glass, shell);
  }
  b.box('Roof_Shell', [W - 0.04, 0.24, L], [0, 3.98, 0], p.lhbSilver, shell);

  for (const [ez, lbl] of [[-L / 2 + 0.05, 'F'], [L / 2 - 0.05, 'R']] as Array<[number, string]>) {
    b.box(`EndWall_L_${lbl}`, [1.12, 2.60, 0.10], [-1.06, LHB_FLOOR_Y + 1.30, ez], p.lhbRed, shell);
    b.box(`EndWall_R_${lbl}`, [1.12, 2.60, 0.10], [1.06, LHB_FLOOR_Y + 1.30, ez], p.lhbRed, shell);
    b.box(`EndWall_Top_${lbl}`, [1.04, 0.62, 0.10], [0, LHB_FLOOR_Y + 2.30, ez], p.lhbRed, shell);
    const gw = b.empty(`Gangway_${lbl}`, [0, LHB_FLOOR_Y + 1.02, ez + (lbl === 'F' ? -0.24 : 0.24)], shell);
    b.box(`Gangway_Bellows_${lbl}`, [1.08, 2.04, 0.44], [0, 0, 0], p.rubber, gw);
  }

  for (const [dname, dx, dz] of [
    ['Door_FL', -W / 2 + 0.03, -L / 2 + 1.15],
    ['Door_FR', W / 2 - 0.03, -L / 2 + 1.15],
    ['Door_RL', -W / 2 + 0.03, L / 2 - 1.15],
    ['Door_RR', W / 2 - 0.03, L / 2 - 1.15],
  ] as Array<[string, number, number]>) {
    const d = b.empty(dname, [dx, LHB_FLOOR_Y + 1.0, dz], shell);
    b.box(`${dname}_Leaf`, [0.07, 1.98, 0.88], [0, 0, 0], p.lhbRed, d);
  }

  // Interior shared fittings
  b.box('Int_Floor', [W - 0.22, 0.08, L - 0.24], [0, LHB_FLOOR_Y, 0], p.floor, interior);
  for (const sx of [-1.12, 1.12]) {
    b.box(`LuggageRack_${sx}`, [0.58, 0.05, L - 5.2], [sx, LHB_FLOOR_Y + 1.94, 0], p.galv, interior);
  }
  for (let i = 0; i < 8; i++) {
    const fan = b.empty(`Fan_0${i + 1}`, [0, LHB_FLOOR_Y + 2.38, -8.4 + i * 2.4], interior);
    b.box(`Fan_0${i + 1}_B1`, [0.52, 0.015, 0.06], [0, 0, 0], p.steelDark, fan);
    b.box(`Fan_0${i + 1}_B2`, [0.06, 0.015, 0.52], [0, 0, 0], p.steelDark, fan);
  }

  const acp = b.empty('ACP_Valve_Handle', [-0.98, LHB_FLOOR_Y + 1.82, -2.2], interior);
  b.box('ACP_Ring', [0.14, 0.16, 0.04], [0, -0.08, 0], p.wap7Red, acp);
  b.cylinder('ACP_Flasher_Lamp', 0.09, 0.08, 10, 'X', [W / 2 + 0.03, LHB_FLOOR_Y + 2.22, 0], p.amber, shell);

  if (variant === 'SL' || variant === '3A') {
    const bmat = variant === '3A' ? p.berthTeal : p.berthBlue;
    for (let bay = 0; bay < 8; bay++) {
      const bz = -7.8 + bay * 2.22;
      for (const yo of [0.46, 1.12, 1.72]) {
        b.box(`${variant}_B_${bay}_${yo}`, [0.68, 0.10, 1.72], [-1.08, LHB_FLOOR_Y + yo, bz], bmat, interior);
      }
      for (const yo of [0.46, 1.62]) {
        b.box(`${variant}_SB_${bay}_${yo}`, [0.62, 0.10, 1.80], [1.14, LHB_FLOOR_Y + yo, bz], bmat, interior);
      }
      b.box(`${variant}_Div_${bay}`, [0.72, 2.15, 0.06], [-1.08, LHB_FLOOR_Y + 1.08, bz + 1.06], p.cream, interior);
      if (variant === '3A') {
        b.box(`3A_Curtain_${bay}`, [0.04, 1.92, 1.56], [-0.64, LHB_FLOOR_Y + 1.04, bz], p.curtain, interior);
      }
    }
  } else if (variant === 'GS') {
    for (let row = 0; row < 10; row++) {
      const rz = -8.4 + row * 1.85;
      for (const sx of [-1.04, 1.04]) {
        b.box(`GS_Bench_${row}_${sx}`, [0.82, 0.08, 0.56], [sx, LHB_FLOOR_Y + 0.44, rz], p.galv, interior);
        b.box(`GS_Back_${row}_${sx}`, [0.82, 0.52, 0.08], [sx, LHB_FLOOR_Y + 0.72, rz + 0.24], p.berthBlue, interior);
      }
      b.cylinder(`GS_Pole_${row}`, 0.025, 2.38, 6, 'Y', [-0.45, LHB_FLOOR_Y + 1.19, rz], p.chrome, interior);
    }
  } else {
    // SLR Guard Brake Van + LV Board + Tail Lamp
    b.box('Guard_Desk', [1.22, 0.88, 0.58], [-0.75, LHB_FLOOR_Y + 0.44, L / 2 - 2.4], p.desk, interior);
    const hb = b.empty('Handbrake_Wheel', [0.85, LHB_FLOOR_Y + 1.05, L / 2 - 2.1], interior);
    b.cylinder('Handbrake_Rim', 0.24, 0.04, 12, 'Z', [0, 0, 0], p.wap7Red, hb);
    b.empty('Guard_Flag_Slot', [-1.58, LHB_FLOOR_Y + 1.45, L / 2 - 2.4], shell);
    b.box('LV_Board', [0.64, 0.64, 0.04], [0, LHB_FLOOR_Y + 1.38, L / 2 + 0.06], p.yellow, shell);
    b.cylinder('Tail_Lamp_Mesh', 0.14, 0.08, 12, 'Z', [0, LHB_FLOOR_Y + 2.18, L / 2 + 0.08], p.markerRed, shell);
  }

  for (const [bname, bz, ws, em] of [
    ['Bogie_F', -7.45, 1, 'HotAxle_Emitter_F'],
    ['Bogie_R', 7.45, 3, 'HotAxle_Emitter_R'],
  ] as Array<[string, number, number, string]>) {
    const bog = b.empty(bname, [0, 0, bz], root);
    b.box(`${bname}_Frame`, [2.24, 0.28, 3.53], [0, 0.66, 0], p.steelDark, bog);
    b.empty(em, [BG_HALF_GAUGE + 0.22, 0.46, 0], bog);
    addWheelset(b, `Wheel_0${ws}`, -1.28, 0.4575, 10, bog, p);
    addWheelset(b, `Wheel_0${ws + 1}`, 1.28, 0.4575, 10, bog, p);
  }
  return b;
}

function buildInfraAssets() {
  const out: Array<[string, GlbBuilder]> = [];

  // OHE Mast
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Mast_Column', [0.24, 7.6, 0.24], [-2.65, 3.8, 0], p.galv, r);
    b.box('Foundation', [0.68, 0.50, 0.68], [-2.65, 0.25, 0], p.concrete, r);
    b.box('Bracket_Arm', [2.85, 0.08, 0.08], [-1.22, OHE_MESSENGER_Y, 0], p.galv, r);
    b.box('Register_Arm', [2.75, 0.06, 0.06], [-1.28, OHE_CONTACT_Y + 0.14, 0], p.galv, r);
    b.cylinder('Stay_Ins', 0.09, 0.42, 8, 'X', [-2.12, OHE_MESSENGER_Y, 0], p.insulator, r);
    b.cylinder('Brk_Ins', 0.09, 0.42, 8, 'X', [-2.12, OHE_CONTACT_Y + 0.14, 0], p.insulator, r);
    out.push(['ohe_mast_single.glb', b]);
  }
  // 4-Line Portal
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    const span = TRACK_SPACING * 4 + 3.2;
    b.box('Portal_Leg_L', [0.34, 8.2, 0.38], [-span / 2, 4.1, 0], p.galv, r);
    b.box('Portal_Leg_R', [0.34, 8.2, 0.38], [span / 2, 4.1, 0], p.galv, r);
    b.box('Portal_Boom', [span + 0.4, 0.56, 0.32], [0, 7.65, 0], p.galv, r);
    out.push(['ohe_portal_4line.glb', b]);
  }
  // Neutral Section PTFE
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.cylinder('PTFE_Tube', 0.055, 6.2, 8, 'Z', [0, OHE_CONTACT_Y, 0], p.insulator, r);
    out.push(['ohe_neutral_section.glb', b]);
  }
  // NS Warning Boards
  for (const [fname, key] of [
    ['board_ns_500m.glb', 'yellow'],
    ['board_ns_250m.glb', 'yellow'],
    ['board_ns_open_dj.glb', 'wap7Red'],
    ['board_ns_close_dj.glb', 'green'],
  ] as Array<[string, keyof ReturnType<GlbBuilder['palette']>]>) {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Post', [0.10, 3.0, 0.10], [-2.35, 1.5, 0], p.steelDark, r);
    b.box('Board_Plate', [0.95, 0.72, 0.06], [-2.35, 2.85, 0], p[key], r);
    out.push([fname, b]);
  }
  // Turnouts
  for (const [fname, len] of [['turnout_1in85.glb', 6.4], ['turnout_1in12.glb', 10.1]] as Array<[string, number]>) {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('StockRail_L', [0.09, 0.17, len * 2.2], [-BG_HALF_GAUGE, -0.085, -len * 0.6], p.steelWheel, r);
    b.box('StockRail_R', [0.09, 0.17, len * 2.2], [BG_HALF_GAUGE, -0.085, -len * 0.6], p.steelWheel, r);
    const bl = b.empty('Blade_L', [-BG_HALF_GAUGE + 0.06, -0.08, 0], r);
    b.box('Blade_L_Mesh', [0.065, 0.15, len], [0, 0, -len / 2], p.steelWheel, bl);
    const br = b.empty('Blade_R', [BG_HALF_GAUGE - 0.06, -0.08, 0], r);
    b.box('Blade_R_Mesh', [0.065, 0.15, len], [0, 0, -len / 2], p.steelWheel, br);
    b.box('Stretcher_Bar', [1.62, 0.06, 0.12], [0, -0.10, -0.85], p.steelDark, r);
    b.box('Point_Machine', [0.95, 0.42, 0.72], [-1.75, 0.04, -0.85], p.galv, r);
    b.box('Frog', [0.48, 0.17, 2.20], [BG_HALF_GAUGE * 0.75, -0.085, -len * 1.45], p.steelDark, r);
    out.push([fname, b]);
  }
  // 4-Aspect MACLS Signal
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.cylinder('Post', 0.10, 5.2, 10, 'Y', [0, 2.6, 0], p.galv, r);
    b.box('Aspect_Head', [0.46, 1.56, 0.24], [0, 4.42, -0.06], p.rubber, r);
    b.cylinder('Lens_R', 0.105, 0.06, 10, 'Z', [0, 3.90, 0.08], p.markerRed, r);
    b.cylinder('Lens_Y1', 0.105, 0.06, 10, 'Z', [0, 4.24, 0.08], p.amber, r);
    b.cylinder('Lens_G', 0.105, 0.06, 10, 'Z', [0, 4.58, 0.08], p.green, r);
    b.cylinder('Lens_Y2', 0.105, 0.06, 10, 'Z', [0, 4.92, 0.08], p.amber, r);
    b.cylinder('Feather_L1', 0.075, 0.05, 8, 'Z', [-0.36, 5.38, 0.04], p.markerWhite, r);
    b.cylinder('Feather_L2', 0.075, 0.05, 8, 'Z', [-0.58, 5.62, 0.04], p.markerWhite, r);
    b.cylinder('Feather_R1', 0.075, 0.05, 8, 'Z', [0.36, 5.38, 0.04], p.markerWhite, r);
    b.cylinder('Feather_R2', 0.075, 0.05, 8, 'Z', [0.58, 5.62, 0.04], p.markerWhite, r);
    b.cylinder('Lens_C', 0.08, 0.05, 8, 'Z', [0, 3.32, 0.06], p.amber, r);
    b.box('Marker_G', [0.34, 0.34, 0.04], [0, 2.72, 0.04], p.yellow, r);
    b.box('Marker_A', [0.34, 0.34, 0.04], [0, 2.28, 0.04], p.uniformWhite, r);
    out.push(['signal_macls_4a.glb', b]);
  }
  // Shunt Signal
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.cylinder('Shunt_Post', 0.07, 1.35, 8, 'Y', [0, 0.675, 0], p.steelDark, r);
    b.cylinder('Shunt_Disc', 0.24, 0.08, 12, 'Z', [0, 1.35, 0.02], p.rubber, r);
    out.push(['signal_shunt.glb', b]);
  }
  // Station Mega Kit
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Platform_Slab', [9.2, PLATFORM_Y, 40], [0, PLATFORM_Y / 2, 0], p.concrete, r);
    b.box('Tactile_Edge_L', [0.35, 0.04, 40], [-4.25, PLATFORM_Y + 0.02, 0], p.yellow, r);
    b.box('Tactile_Edge_R', [0.35, 0.04, 40], [4.25, PLATFORM_Y + 0.02, 0], p.yellow, r);
    for (const pz of [-14, 0, 14]) b.cylinder(`Pillar_${pz}`, 0.16, 4.4, 8, 'Y', [0, PLATFORM_Y + 2.2, pz], p.wap7Red, r);
    b.box('Canopy_Roof', [8.8, 0.22, 38], [0, PLATFORM_Y + 4.48, 0], p.galv, r);
    b.box('Station_Board', [2.8, 0.85, 0.12], [0, PLATFORM_Y + 3.2, 0], p.yellow, r);
    out.push(['station_mega_kit.glb', b]);
  }
  // LC Gate
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Gate_Cabin', [2.6, 2.6, 2.2], [-5.2, 1.3, -3.8], p.concrete, r);
    const gl = b.empty('LC_Gate_L', [-3.2, 1.05, 3.5], r);
    b.box('LC_Boom_L', [6.4, 0.14, 0.12], [3.2, 0, 0], p.yellow, gl);
    const gr = b.empty('LC_Gate_R', [3.2, 1.05, -3.5], r);
    b.box('LC_Boom_R', [6.4, 0.14, 0.12], [-3.2, 0, 0], p.yellow, gr);
    b.cylinder('Warning_Bell', 0.16, 0.18, 8, 'Y', [-3.2, 2.2, 3.5], p.steelDark, r);
    b.cylinder('Strobe_Lamp', 0.12, 0.12, 8, 'Y', [-3.2, 2.55, 3.5], p.markerRed, r);
    out.push(['lc_gate.glb', b]);
  }
  // Obstacle Pack
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    const c = b.empty('Cattle', [0, 0, 0], r);
    b.box('Cattle_Body', [0.68, 0.72, 1.65], [0, 1.05, 0], p.cattle, c);
    b.box('Cattle_Head', [0.36, 0.36, 0.42], [0, 1.38, -0.96], p.cattle, c);
    b.box('Cattle_Leg1', [0.14, 0.72, 0.14], [-0.22, 0.36, -0.58], p.cattle, c);
    b.box('Cattle_Leg2', [0.14, 0.72, 0.14], [0.22, 0.36, -0.58], p.cattle, c);
    b.box('Cattle_Leg3', [0.14, 0.72, 0.14], [-0.22, 0.36, 0.58], p.cattle, c);
    b.box('Cattle_Leg4', [0.14, 0.72, 0.14], [0.22, 0.36, 0.58], p.cattle, c);
    const t = b.empty('FallenTree', [0, 0, 0], r);
    b.cylinder('Tree_Trunk', 0.32, 6.2, 8, 'X', [0, 0.42, 0], p.wood, t);
    b.box('Tree_Canopy', [2.6, 1.6, 2.2], [2.2, 0.95, 0], p.leaf, t);
    const bl = b.empty('Boulder', [0, 0, 0], r);
    b.box('Boulder_Rock', [1.9, 1.4, 1.7], [0, 0.7, 0], p.rock, bl);
    const tr = b.empty('StalledTruck', [0, 0, 0], r);
    b.box('Truck_Cargo', [2.2, 2.2, 4.6], [0, 1.8, 0.8], p.yellow, tr);
    b.box('Truck_Cab', [2.1, 1.8, 1.6], [0, 1.6, -2.3], p.wap7Red, tr);
    const au = b.empty('StalledAuto', [0, 0, 0], r);
    b.box('Auto_Body', [1.35, 1.45, 2.4], [0, 0.95, 0], p.green, au);
    out.push(['obstacle_pack.glb', b]);
  }
  // SM Staff with green/red flag & night torch
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('SM_Torso', [0.44, 0.62, 0.24], [0, 1.24, 0], p.uniformWhite, r);
    b.box('SM_Legs', [0.38, 0.88, 0.22], [0, 0.44, 0], p.uniformWhite, r);
    b.cylinder('SM_Head', 0.12, 0.25, 10, 'Y', [0, 1.68, 0], p.skin, r);
    const arm = b.empty('Arm_Flag', [0.28, 1.48, 0], r);
    b.box('Flag_Green', [0.45, 0.32, 0.03], [0.42, 0.12, 0], p.green, arm);
    b.box('Flag_Red', [0.45, 0.32, 0.03], [0.42, 0.12, 0], p.markerRed, arm);
    b.cylinder('Torch_Mesh', 0.055, 0.26, 8, 'X', [0.30, 0, 0], p.headlight, arm);
    out.push(['staff_sm.glb', b]);
  }
  return out;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const io = new NodeIO();
  const entries = [];

  entries.push(await writeGlb('wap7_lod0.glb', buildWap7(0), io));
  entries.push(await writeGlb('wap7_lod1.glb', buildWap7(1), io));
  entries.push(await writeGlb('wap7_lod2.glb', buildWap7(2), io));
  entries.push(await writeGlb('wap7_cab.glb', buildWap7Cab(), io));
  entries.push(await writeGlb('wdg4_lod0.glb', buildWdg4(), io));
  entries.push(await writeGlb('emu_lod0.glb', buildEmu(), io));
  entries.push(await writeGlb('lhb_sl.glb', buildLhbCoach('SL'), io));
  entries.push(await writeGlb('lhb_3a.glb', buildLhbCoach('3A'), io));
  entries.push(await writeGlb('lhb_gs.glb', buildLhbCoach('GS'), io));
  entries.push(await writeGlb('lhb_slr.glb', buildLhbCoach('SLR'), io));

  for (const [fname, builder] of buildInfraAssets()) {
    entries.push(await writeGlb(fname, builder, io));
  }

  const manifest = {
    source: 'procedural',
    generatedAt: new Date().toISOString(),
    assets: entries,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`[Procedural GLB] Generated ${entries.length} binary GLBs in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
