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
type Quat = [number, number, number, number];

function eulerToQuat(rx = 0, ry = 0, rz = 0): Quat {
  const cx = Math.cos(rx * 0.5);
  const sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5);
  const sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5);
  const sz = Math.sin(rz * 0.5);
  // XYZ Euler order
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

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

  empty(
    name: string,
    pos: [number, number, number] = [0, 0, 0],
    parent?: GltfNode,
    rotEuler?: [number, number, number],
  ): GltfNode {
    const n = this.doc.createNode(name).setTranslation(pos);
    if (rotEuler) n.setRotation(eulerToQuat(rotEuler[0], rotEuler[1], rotEuler[2]));
    if (parent) parent.addChild(n);
    else this.scene.addChild(n);
    this.nodeNames.push(name);
    return n;
  }

  private addRawMesh(
    name: string,
    positions: Float32Array<ArrayBuffer>,
    normals: Float32Array<ArrayBuffer>,
    uvs: Float32Array<ArrayBuffer>,
    indices: Uint16Array<ArrayBuffer>,
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
    rotEuler?: [number, number, number],
  ): GltfNode {
    const prim = this.doc
      .createPrimitive()
      .setAttribute('POSITION', this.doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(this.buffer))
      .setAttribute('NORMAL', this.doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(this.buffer))
      .setAttribute('TEXCOORD_0', this.doc.createAccessor().setType('VEC2').setArray(uvs).setBuffer(this.buffer))
      .setIndices(this.doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(this.buffer))
      .setMaterial(material);

    const mesh = this.doc.createMesh(name).addPrimitive(prim);
    const n = this.doc.createNode(name).setTranslation(pos).setMesh(mesh);
    if (rotEuler) n.setRotation(eulerToQuat(rotEuler[0], rotEuler[1], rotEuler[2]));
    if (parent) parent.addChild(n);
    else this.scene.addChild(n);
    this.nodeNames.push(name);
    this.tris += indices.length / 3;
    return n;
  }

  box(
    name: string,
    size: [number, number, number],
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
    rotEuler?: [number, number, number],
  ): GltfNode {
    const [sx, sy, sz] = size.map((v) => v * 0.5) as [number, number, number];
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
    const uvCoords = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const f of faces) {
      const base = vi;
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
    return this.addRawMesh(name, positions, normals, uvs, indices, pos, material, parent, rotEuler);
  }

  cone(
    name: string,
    radiusBot: number,
    radiusTop: number,
    length: number,
    segments: number,
    axis: 'X' | 'Y' | 'Z',
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
    rotEuler?: [number, number, number],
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
    const slope = (radiusBot - radiusTop) / Math.max(0.001, length);
    const invLen = 1 / Math.hypot(1, slope);

    for (let i = 0; i <= segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      posArr.push(...mapPt(ca * radiusBot, sa * radiusBot, -half));
      posArr.push(...mapPt(ca * radiusTop, sa * radiusTop, half));
      const nr = mapPt(ca * invLen, sa * invLen, slope * invLen);
      normArr.push(...nr, ...nr);
      uvArr.push(i / segments, 0, i / segments, 1);
    }
    for (let i = 0; i < segments; i++) {
      const k = i * 2;
      idxArr.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }

    // End caps
    const c0Idx = posArr.length / 3;
    const cn0 = mapPt(0, 0, -1);
    const cn1 = mapPt(0, 0, 1);
    posArr.push(...mapPt(0, 0, -half)); normArr.push(...cn0); uvArr.push(0.5, 0.5);
    const c1Idx = c0Idx + 1;
    posArr.push(...mapPt(0, 0, half)); normArr.push(...cn1); uvArr.push(0.5, 0.5);
    const ring0 = posArr.length / 3;
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      posArr.push(...mapPt(Math.cos(th) * radiusBot, Math.sin(th) * radiusBot, -half));
      normArr.push(...cn0);
      uvArr.push(Math.cos(th) * 0.5 + 0.5, Math.sin(th) * 0.5 + 0.5);
    }
    const ring1 = posArr.length / 3;
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      posArr.push(...mapPt(Math.cos(th) * radiusTop, Math.sin(th) * radiusTop, half));
      normArr.push(...cn1);
      uvArr.push(Math.cos(th) * 0.5 + 0.5, Math.sin(th) * 0.5 + 0.5);
    }
    for (let i = 0; i < segments; i++) {
      const ni = (i + 1) % segments;
      idxArr.push(c0Idx, ring0 + ni, ring0 + i);
      idxArr.push(c1Idx, ring1 + i, ring1 + ni);
    }
    return this.addRawMesh(
      name,
      new Float32Array(posArr),
      new Float32Array(normArr),
      new Float32Array(uvArr),
      new Uint16Array(idxArr),
      pos,
      material,
      parent,
      rotEuler,
    );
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
    rotEuler?: [number, number, number],
  ): GltfNode {
    return this.cone(name, radius, radius, length, segments, axis, pos, material, parent, rotEuler);
  }

  /**
   * Single-mesh multi-shed 25kV ceramic insulator for sharp realism at tiny draw-call cost.
   */
  ribbedInsulator(
    name: string,
    radius: number,
    length: number,
    sheds: number,
    axis: 'X' | 'Y' | 'Z',
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
  ): GltfNode {
    const posArr: number[] = [];
    const normArr: number[] = [];
    const uvArr: number[] = [];
    const idxArr: number[] = [];
    const segs = 8;
    const mapPt = (a: number, b: number, c: number): [number, number, number] => {
      if (axis === 'X') return [c, a, b];
      if (axis === 'Y') return [a, c, b];
      return [a, b, c];
    };
    const pushCyl = (r0: number, r1: number, z0: number, z1: number) => {
      const base = posArr.length / 3;
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        const ca = Math.cos(th);
        const sa = Math.sin(th);
        posArr.push(...mapPt(ca * r0, sa * r0, z0));
        posArr.push(...mapPt(ca * r1, sa * r1, z1));
        const nr = mapPt(ca, sa, 0);
        normArr.push(...nr, ...nr);
        uvArr.push(i / segs, 0, i / segs, 1);
      }
      for (let i = 0; i < segs; i++) {
        const k = base + i * 2;
        idxArr.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    };
    pushCyl(radius * 0.56, radius * 0.56, -length * 0.5, length * 0.5);
    const discH = length / (sheds * 2.5);
    for (let s = 0; s < sheds; s++) {
      const zMid = ((s + 0.5) / sheds - 0.5) * length * 0.80;
      pushCyl(radius, radius * 0.84, zMid - discH * 0.5, zMid + discH * 0.5);
      // Simple cap ring approximation via narrow collar
      pushCyl(radius * 0.56, radius, zMid - discH * 0.55, zMid - discH * 0.5);
      pushCyl(radius * 0.84, radius * 0.56, zMid + discH * 0.5, zMid + discH * 0.55);
    }
    return this.addRawMesh(
      name,
      new Float32Array(posArr),
      new Float32Array(normArr),
      new Float32Array(uvArr),
      new Uint16Array(idxArr),
      pos,
      material,
      parent,
    );
  }

  /**
   * Planar quad with exact UV rect (u0, v0 bottom-left -> u1, v1 top-right) for CanvasTexture signage & dial atlas.
   */
  uvQuad(
    name: string,
    width: number,
    height: number,
    pos: [number, number, number],
    normalAxis: '+Z' | '-Z' | '+X' | '-X',
    uvRect: [number, number, number, number],
    material: Material,
    parent?: GltfNode,
  ): GltfNode {
    const hw = width * 0.5;
    const hh = height * 0.5;
    let verts: [number, number, number][];
    let n: [number, number, number];
    if (normalAxis === '+Z') {
      verts = [[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]];
      n = [0, 0, 1];
    } else if (normalAxis === '-Z') {
      verts = [[hw, -hh, 0], [-hw, -hh, 0], [-hw, hh, 0], [hw, hh, 0]];
      n = [0, 0, -1];
    } else if (normalAxis === '+X') {
      verts = [[0, -hh, hw], [0, -hh, -hw], [0, hh, -hw], [0, hh, hw]];
      n = [1, 0, 0];
    } else {
      verts = [[0, -hh, -hw], [0, -hh, hw], [0, hh, hw], [0, hh, -hw]];
      n = [-1, 0, 0];
    }
    const [u0, v0, u1, v1] = uvRect;
    const positions = new Float32Array([
      ...verts[0], ...verts[1], ...verts[2], ...verts[3],
    ]);
    const normals = new Float32Array([...n, ...n, ...n, ...n]);
    const uvs = new Float32Array([u0, v0, u1, v0, u1, v1, u0, v1]);
    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
    return this.addRawMesh(name, positions, normals, uvs, indices, pos, material, parent);
  }

  /**
   * Semicircular upper visor sun hood over signal lenses opening toward +Z (approaching train).
   */
  visorHood(
    name: string,
    radius: number,
    depth: number,
    segments: number,
    pos: [number, number, number],
    material: Material,
    parent?: GltfNode,
  ): GltfNode {
    const posArr: number[] = [];
    const normArr: number[] = [];
    const uvArr: number[] = [];
    const idxArr: number[] = [];
    const ri = radius * 0.87;
    for (let i = 0; i <= segments; i++) {
      const ang = ((-10 + (200 * i) / segments) * Math.PI) / 180;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Outer ring (z=0 back, z=depth front)
      posArr.push(ca * radius, sa * radius, 0, ca * radius, sa * radius, depth);
      normArr.push(ca, sa, 0, ca, sa, 0);
      uvArr.push(i / segments, 0, i / segments, 1);
    }
    for (let i = 0; i < segments; i++) {
      const k = i * 2;
      idxArr.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    // Inner arc reversed
    const baseIn = posArr.length / 3;
    for (let i = 0; i <= segments; i++) {
      const ang = ((-10 + (200 * i) / segments) * Math.PI) / 180;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      posArr.push(ca * ri, sa * ri, 0, ca * ri, sa * ri, depth);
      normArr.push(-ca, -sa, 0, -ca, -sa, 0);
      uvArr.push(i / segments, 0, i / segments, 1);
    }
    for (let i = 0; i < segments; i++) {
      const k = baseIn + i * 2;
      idxArr.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    return this.addRawMesh(
      name,
      new Float32Array(posArr),
      new Float32Array(normArr),
      new Float32Array(uvArr),
      new Uint16Array(idxArr),
      pos,
      material,
      parent,
    );
  }

  palette() {
    return {
      wap7White: this.mat('MAT_WAP7_White', [0.91, 0.92, 0.90, 1], 0.16, 0.34),
      wap7Red: this.mat('MAT_WAP7_Red', [0.78, 0.12, 0.09, 1], 0.14, 0.38),
      roofGrey: this.mat('MAT_Roof_Grey', [0.29, 0.31, 0.34, 1], 0.36, 0.58),
      steelDark: this.mat('MAT_Steel_Dark', [0.22, 0.24, 0.27, 1], 0.28, 0.56),
      steelWheel: this.mat('MAT_Wheel_Steel', [0.48, 0.50, 0.53, 1], 0.45, 0.38),
      copper: this.mat('MAT_Copper', [0.76, 0.42, 0.20, 1], 0.55, 0.38),
      carbonStrip: this.mat('MAT_Carbon_Strip', [0.14, 0.15, 0.17, 1], 0.25, 0.48),
      pantoRed: this.mat('MAT_Panto_Red', [0.80, 0.12, 0.10, 1], 0.32, 0.42),
      insulator: this.mat('MAT_Insulator', [0.40, 0.16, 0.09, 1], 0.05, 0.25),
      ceramicWhite: this.mat('MAT_Ceramic_White', [0.88, 0.87, 0.83, 1], 0.04, 0.22),
      glass: this.mat('MAT_Glass_Cab', [0.24, 0.38, 0.46, 0.36], 0.12, 0.08, undefined, 'BLEND'),
      headlight: this.mat('MAT_Headlight', [1.0, 0.96, 0.84, 1], 0, 0.2, [1.0, 0.95, 0.75]),
      markerRed: this.mat('MAT_Marker_Red', [0.90, 0.12, 0.12, 1], 0, 0.25, [1.0, 0.08, 0.08]),
      markerWhite: this.mat('MAT_Marker_White', [0.96, 0.97, 1.0, 1], 0, 0.2, [0.9, 0.95, 1.0]),
      flasherAmber: this.mat('MAT_Flasher_Amber', [1.0, 0.68, 0.06, 1], 0, 0.25, [0.95, 0.60, 0.04]),
      ledTube: this.mat('MAT_LED_Tube', [0.95, 0.97, 1.0, 1], 0, 0.22, [0.35, 0.38, 0.42]),
      wdg4Blue: this.mat('MAT_WDG4_Blue', [0.09, 0.25, 0.52, 1], 0.18, 0.40),
      wdg4Silver: this.mat('MAT_WDG4_Silver', [0.80, 0.82, 0.84, 1], 0.28, 0.42),
      yellow: this.mat('MAT_Safety_Yellow', [0.95, 0.77, 0.08, 1], 0.08, 0.40),
      emuPurple: this.mat('MAT_EMU_Purple', [0.38, 0.16, 0.38, 1], 0.14, 0.42),
      emuCream: this.mat('MAT_EMU_Cream', [0.90, 0.87, 0.79, 1], 0.06, 0.45),
      lhbRed: this.mat('MAT_LHB_Red', [0.76, 0.11, 0.10, 1], 0.18, 0.38),
      lhbRedRib: this.mat('MAT_LHB_Red_Rib', [0.64, 0.09, 0.09, 1], 0.20, 0.40),
      lhbSilver: this.mat('MAT_LHB_Silver', [0.78, 0.80, 0.83, 1], 0.26, 0.44),
      cream: this.mat('MAT_Int_Cream', [0.85, 0.82, 0.74, 1], 0.0, 0.72),
      berthBlue: this.mat('MAT_Berth_Blue', [0.14, 0.38, 0.66, 1], 0.0, 0.68),
      berthTeal: this.mat('MAT_Berth_Teal', [0.12, 0.46, 0.50, 1], 0.0, 0.68),
      curtain: this.mat('MAT_Curtain', [0.18, 0.30, 0.48, 1], 0.0, 0.86),
      floor: this.mat('MAT_Floor_Grey', [0.32, 0.34, 0.37, 1], 0.06, 0.76),
      rubber: this.mat('MAT_Rubber', [0.10, 0.10, 0.12, 1], 0.0, 0.88),
      asphalt: this.mat('MAT_Asphalt', [0.20, 0.21, 0.22, 1], 0.0, 0.92),
      desk: this.mat('MAT_Desk_Slate', [0.22, 0.26, 0.30, 1], 0.14, 0.56),
      chrome: this.mat('MAT_Chrome', [0.86, 0.88, 0.90, 1], 0.55, 0.24),
      brass: this.mat('MAT_Brass', [0.86, 0.67, 0.24, 1], 0.55, 0.30),
      amber: this.mat('MAT_Lamp_Amber', [0.98, 0.68, 0.08, 1], 0.0, 0.25, [1.0, 0.62, 0.04]),
      green: this.mat('MAT_Lamp_Green', [0.06, 0.80, 0.45, 1], 0.0, 0.25, [0.05, 0.90, 0.42]),
      concrete: this.mat('MAT_Concrete', [0.64, 0.64, 0.60, 1], 0.0, 0.88),
      galv: this.mat('MAT_Galv_Steel', [0.72, 0.75, 0.78, 1], 0.20, 0.56),
      fobBlue: this.mat('MAT_FOB_Blue', [0.24, 0.48, 0.74, 1], 0.18, 0.54),
      tileBlue: this.mat('MAT_Tile_Blue', [0.20, 0.50, 0.68, 1], 0.05, 0.28),
      teaOrange: this.mat('MAT_Tea_Orange', [0.86, 0.34, 0.12, 1], 0.05, 0.62),
      teaGreen: this.mat('MAT_Tea_Green', [0.12, 0.44, 0.22, 1], 0.08, 0.60),
      uniformBlue: this.mat('MAT_Uniform_Blue', [0.18, 0.34, 0.56, 1], 0.0, 0.82),
      uniformWhite: this.mat('MAT_Uniform_White', [0.92, 0.92, 0.90, 1], 0.0, 0.80),
      skin: this.mat('MAT_Skin', [0.56, 0.36, 0.24, 1], 0.0, 0.70),
      wood: this.mat('MAT_Wood', [0.34, 0.22, 0.12, 1], 0.0, 0.82),
      rock: this.mat('MAT_Rock', [0.35, 0.34, 0.31, 1], 0.0, 0.92),
      leaf: this.mat('MAT_Leaf', [0.17, 0.36, 0.13, 1], 0.0, 0.86),
      cattle: this.mat('MAT_Cattle', [0.48, 0.35, 0.24, 1], 0.0, 0.85),
      autoGreen: this.mat('MAT_Auto_Green', [0.08, 0.46, 0.20, 1], 0.18, 0.42),
      truckBlue: this.mat('MAT_Truck_Blue', [0.14, 0.26, 0.58, 1], 0.22, 0.45),
      hoseRed: this.mat('MAT_Hose_Red', [0.68, 0.14, 0.12, 1], 0.05, 0.72),
      hoseWhite: this.mat('MAT_Hose_White', [0.82, 0.84, 0.82, 1], 0.05, 0.72),
      dialAtlas: this.mat('MAT_Dial_Atlas', [0.12, 0.18, 0.24, 1], 0.0, 0.28, [0.12, 0.22, 0.30]),
      coachBoard: this.mat('MAT_Coach_Board', [0.08, 0.24, 0.48, 1], 0.0, 0.38),
      stationBoard: this.mat('MAT_Station_Board', [0.95, 0.78, 0.08, 1], 0.0, 0.42),
      lvBoard: this.mat('MAT_LV_Board', [0.96, 0.80, 0.08, 1], 0.0, 0.35),
    };
  }
}

async function writeGlb(filename: string, b: GlbBuilder, io: NodeIO) {
  const outPath = path.join(OUT_DIR, filename);
  await io.write(outPath, b.doc);
  const bytes = fs.statSync(outPath).size;
  return { file: filename, triangles: b.tris, bytes, nodes: b.nodeNames };
}

function addPanto(
  b: GlbBuilder,
  name: string,
  zPos: number,
  yBase: number,
  parent: GltfNode,
  p: ReturnType<GlbBuilder['palette']>,
  detailed: boolean,
) {
  const panto = b.empty(name, [0, yBase, zPos], parent);
  const ins = b.empty('Insulators', [0, 0, 0], panto);
  for (const ix of [-0.44, 0.44]) {
    for (const iz of [-0.38, 0.38]) {
      if (detailed) {
        b.ribbedInsulator(`${name}_Ins_${ix}_${iz}`, 0.085, 0.30, 4, 'Y', [ix, 0.15, iz], p.insulator, ins);
      } else {
        b.cylinder(`${name}_Ins_${ix}_${iz}`, 0.075, 0.28, 8, 'Y', [ix, 0.14, iz], p.insulator, ins);
      }
    }
  }
  b.box(`${name}_Base`, [1.18, 0.08, 0.98], [0, 0.31, 0], p.steelDark, panto);
  if (detailed) {
    b.cylinder(`${name}_AirBellows`, 0.085, 0.42, 8, 'Z', [0, 0.39, 0.08], p.rubber, panto);
    b.box(`${name}_SpringBox`, [0.28, 0.12, 0.18], [0, 0.38, -0.28], p.pantoRed, panto);
  }
  const lower = b.empty('LowerArm', [0, 0.35, 0.34], panto);
  b.box(`${name}_LowerL`, [0.055, 0.055, 1.38], [-0.30, 0.28, -0.60], p.pantoRed, lower, [0.40, 0, 0]);
  b.box(`${name}_LowerR`, [0.055, 0.055, 1.38], [0.30, 0.28, -0.60], p.pantoRed, lower, [0.40, 0, 0]);
  if (detailed) {
    b.box(`${name}_LowerCross`, [0.64, 0.05, 0.05], [0, 0.28, -0.60], p.pantoRed, lower);
    b.box(`${name}_LowerDiag`, [0.78, 0.04, 0.04], [0, 0.28, -0.60], p.steelDark, lower, [0, 0.85, 0]);
  }
  const upper = b.empty('UpperArm', [0, 0.58, -1.24], lower);
  b.box(`${name}_UpperL`, [0.045, 0.045, 1.48], [-0.32, 0.28, 0.66], p.pantoRed, upper, [-0.38, 0, 0]);
  b.box(`${name}_UpperR`, [0.045, 0.045, 1.48], [0.32, 0.28, 0.66], p.pantoRed, upper, [-0.38, 0, 0]);
  if (detailed) {
    b.cylinder(`${name}_Knuckle`, 0.055, 0.72, 8, 'X', [0, 0, 0], p.steelDark, upper);
    b.box(`${name}_UpperTie`, [0.68, 0.04, 0.04], [0, 0.29, 0.66], p.pantoRed, upper);
  }
  const head = b.empty('CollectorHead', [0, 0.56, 1.34], upper);
  b.box(`${name}_PanBow`, [1.84, 0.04, 0.24], [0, 0.01, 0], p.copper, head);
  b.box(`${name}_CarbonF`, [1.76, 0.03, 0.055], [0, 0.04, -0.075], p.carbonStrip, head);
  b.box(`${name}_CarbonR`, [1.76, 0.03, 0.055], [0, 0.04, 0.075], p.carbonStrip, head);
  b.box(`${name}_HornL`, [0.30, 0.04, 0.045], [-1.00, -0.02, 0], p.pantoRed, head, [0, 0, 0.30]);
  b.box(`${name}_HornR`, [0.30, 0.04, 0.045], [1.00, -0.02, 0], p.pantoRed, head, [0, 0, -0.30]);
}

function addWheelset(b: GlbBuilder, name: string, zOff: number, radius: number, segs: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  const w = b.empty(name, [0, radius, zOff], parent);
  b.cylinder(`${name}_Axle`, 0.085, 2.02, 8, 'X', [0, 0, 0], p.steelDark, w);
  b.cylinder(`${name}_L`, radius, 0.13, segs, 'X', [-BG_HALF_GAUGE, 0, 0], p.steelDark, w);
  b.cylinder(`${name}_R`, radius, 0.13, segs, 'X', [BG_HALF_GAUGE, 0, 0], p.steelDark, w);
}

function addCouplerAndHoses(b: GlbBuilder, endS: -1 | 1, bodyLen: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>, detailed: boolean) {
  const tag = endS < 0 ? 'F' : 'R';
  const ez = endS * (bodyLen * 0.5);
  b.box(`Cowcatcher_${tag}`, [2.94, 0.52, 0.74], [0, 0.56, ez + endS * 0.14], p.wap7Red, parent);
  b.box(`Coupler_${tag}`, [0.38, 0.34, 0.78], [0, 1.08, ez + endS * 0.44], p.steelDark, parent);
  if (!detailed) return;
  b.box(`CouplerKnuckle_${tag}`, [0.48, 0.38, 0.24], [0, 1.08, ez + endS * 0.78], p.steelWheel, parent);
  for (const sx of [-0.95, 0.0, 0.95]) {
    b.box(`RailGuardRib_${tag}_${sx}`, [0.14, 0.46, 0.06], [sx, 0.54, ez + endS * 0.52], p.yellow, parent);
  }
  for (const [side, mat, hn] of [[-0.46, p.hoseWhite, 'BP'], [0.46, p.hoseRed, 'FP']] as Array<[number, Material, string]>) {
    b.cylinder(`AngleCock_${tag}_${hn}`, 0.05, 0.16, 8, 'Z', [side, 0.98, ez + endS * 0.30], p.brass, parent);
    b.cylinder(`AirHose_${tag}_${hn}`, 0.036, 0.52, 8, 'Y', [side, 0.72, ez + endS * 0.42], mat, parent, [0.28 * endS, 0, 0]);
    b.box(`HosePalm_${tag}_${hn}`, [0.09, 0.08, 0.09], [side, 0.48, ez + endS * 0.49], p.steelDark, parent);
  }
  for (const sx of [-1.38, 1.38]) {
    b.cylinder(`Handrail_${tag}_${sx}`, 0.022, 1.35, 6, 'Y', [sx, 1.88, ez + endS * 0.14], p.yellow, parent);
  }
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
  if (lod < 2) {
    b.box('Stripe_Pin_Lower', [W + 0.03, 0.10, L + 0.03], [0, 1.50, 0], p.wap7Red, body);
  }
  b.box('Roof_Cap', [W - 0.18, 0.36, L - 0.4], [0, 3.88, 0], p.roofGrey, body);

  if (lod < 2) {
    b.box('BatteryBox', [2.58, 0.54, 4.4], [0, 0.78, 0], p.steelDark, body);
    addCouplerAndHoses(b, -1, L, body, p, det);
    addCouplerAndHoses(b, 1, L, body, p, det);
    if (det) {
      for (const rz of [-3.6, -1.2, 1.2, 3.6]) {
        b.box(`RoofGrill_${rz}`, [1.85, 0.14, 1.72], [0, 4.10, rz], p.steelDark, body);
      }
      for (const bz of [-4.4, -2.5, 0, 2.5, 4.4]) {
        b.ribbedInsulator(`RoofIns_${bz}`, 0.08, 0.34, 3, 'Y', [0.68, 4.22, bz], p.ceramicWhite, body);
      }
      b.cylinder('RoofBusbar_25kV', 0.028, 11.4, 8, 'Z', [0.68, 4.40, 0], p.copper, body);
      b.cylinder('VCB_Dome', 0.24, 0.36, 10, 'Y', [-0.58, 4.22, 0], p.insulator, body);
      for (const endS of [-1, 1]) {
        const tag = endS < 0 ? 'F' : 'R';
        for (const [hx, hlen] of [[-0.24, 0.44], [0.24, 0.36]]) {
          b.cone(`AirHorn_${tag}_${hx}`, 0.035, 0.09, hlen, 8, 'Z', [hx, 4.16, endS * (L / 2 - 1.1)], p.brass, body, [0, endS < 0 ? Math.PI : 0, 0]);
        }
      }
      for (const sx of [-W / 2 - 0.015, W / 2 + 0.015]) {
        const sideTag = sx < 0 ? 'L' : 'R';
        for (const sz of [-4.8, -2.4, 0, 2.4, 4.8]) {
          b.box(`Louver_${sideTag}_${sz}`, [0.04, 0.58, 1.56], [sx, 3.04, sz], p.steelDark, body);
        }
        b.box(`CabStep_${sideTag}`, [0.16, 0.06, 0.62], [sx * 0.99, 1.04, -L / 2 + 2.1], p.yellow, body);
        b.box(`SideMirror_${sideTag}`, [0.14, 0.34, 0.10], [sx + (sx < 0 ? -0.12 : 0.12), 3.05, -L / 2 + 1.3], p.steelDark, body);
      }
      // Side crest plaque & front/rear numberplate backing
      b.box('Crest_L', [0.04, 0.42, 1.8], [-W / 2 - 0.015, 2.15, 0], p.yellow, body);
      b.box('Crest_R', [0.04, 0.42, 1.8], [W / 2 + 0.015, 2.15, 0], p.yellow, body);
      b.box('NumberPlate_F', [1.15, 0.40, 0.04], [0, 2.15, -L / 2 - 0.03], p.yellow, body);
      b.box('NumberPlate_R', [1.15, 0.40, 0.04], [0, 2.15, L / 2 + 0.03], p.yellow, body);
    }
    b.box('Cab_Glass', [2.68, 0.78, L + 0.04], [0, 3.12, 0], p.glass, body);
    b.box('Cab_Door_L', [0.06, 1.96, 0.72], [-W / 2 - 0.01, 2.38, -L / 2 + 2.1], p.wap7White, body);
    b.box('Cab_Door_R', [0.06, 1.96, 0.72], [W / 2 + 0.01, 2.38, -L / 2 + 2.1], p.wap7White, body);

    if (det) {
      b.box('Headlight_Bezel_F', [0.68, 0.34, 0.14], [0, 3.56, -L / 2 - 0.03], p.steelDark, body);
      b.box('Headlight_Bezel_R', [0.68, 0.34, 0.14], [0, 3.56, L / 2 + 0.03], p.steelDark, body);
    }
    b.box('Headlight_Twin_F', [0.58, 0.24, 0.10], [0, 3.56, -L / 2 - 0.06], p.headlight, body);
    b.box('Headlight_Twin_R', [0.58, 0.24, 0.10], [0, 3.56, L / 2 + 0.06], p.headlight, body);

    // Yellow Emergency Flasher Lamps (protected so VehicleView can blink them!)
    b.cylinder('Flasher_Lamp_F', 0.095, 0.10, 10, 'Z', [0, 1.66, -L / 2 - 0.05], p.flasherAmber, body);
    b.cylinder('Flasher_Lamp_R', 0.095, 0.10, 10, 'Z', [0, 1.66, L / 2 + 0.05], p.flasherAmber, body);

    b.cylinder('Marker_L', 0.11, 0.08, 10, 'Z', [-0.95, 1.82, -L / 2 - 0.04], p.markerWhite, body);
    b.cylinder('Marker_R', 0.11, 0.08, 10, 'Z', [0.95, 1.82, -L / 2 - 0.04], p.markerRed, body);

    const wl = b.empty('Wiper_L', [-0.65, 2.72, -L / 2 - 0.07], body);
    b.box('Wiper_L_Arm', [0.025, 0.56, 0.03], [0, 0.28, 0], p.steelDark, wl);
    b.box('Wiper_L_Blade', [0.032, 0.62, 0.036], [0.04, 0.34, -0.02], p.rubber, wl);
    const wr = b.empty('Wiper_R', [0.65, 2.72, -L / 2 - 0.07], body);
    b.box('Wiper_R_Arm', [0.025, 0.56, 0.03], [0, 0.28, 0], p.steelDark, wr);
    b.box('Wiper_R_Blade', [0.032, 0.62, 0.036], [0.04, 0.34, -0.02], p.rubber, wr);

    addPanto(b, 'Panto_F', -5.85, 4.06, body, p, det);
    addPanto(b, 'Panto_R', 5.85, 4.06, body, p, det);

    const segs = det ? 14 : 8;
    const bf = b.empty('Bogie_F', [0, 0, -6.30], root);
    b.box('Bogie_F_Frame', [2.28, 0.32, 4.48], [0, 0.70, 0], p.steelDark, bf);
    const br = b.empty('Bogie_R', [0, 0, 6.30], root);
    b.box('Bogie_R_Frame', [2.28, 0.32, 4.48], [0, 0.70, 0], p.steelDark, br);
    if (det) {
      for (const bog of [bf, br]) {
        for (const sx of [-1.08, 1.08]) {
          for (const sz of [-1.15, 0, 1.15]) {
            b.cylinder(`${bog.getName()}_Spr_${sx}_${sz}`, 0.115, 0.36, 8, 'Y', [sx, 0.85, sz], p.rubber, bog);
          }
        }
      }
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
  b.box('Cab_Door_Handle', [0.04, 0.14, 0.05], [0.24, 0.98, 1.24], p.chrome, cab);
  b.box('Cab_Front_Lower', [2.98, 0.96, 0.22], [0, 0.48, -1.32], p.desk, cab);

  // Side pillars framing wide windshield + slim center rubber mullion + sun visors + wiper motors + LED
  b.box('Pillar_FL', [0.18, 1.35, 0.18], [-1.38, 1.62, -1.28], p.desk, cab);
  b.box('Pillar_FR', [0.18, 1.35, 0.18], [1.38, 1.62, -1.28], p.desk, cab);
  b.box('Pillar_Mid', [0.045, 1.35, 0.05], [0, 1.62, -1.30], p.rubber, cab);
  for (const vx of [-0.72, 0.72]) {
    b.box(`SunVisor_${vx}`, [0.88, 0.03, 0.26], [vx, 2.15, -1.14], p.rubber, cab, [-0.30, 0, 0]);
    b.box(`WiperMotor_${vx}`, [0.14, 0.10, 0.12], [vx, 1.04, -1.22], p.steelDark, cab);
  }
  b.box('Cab_LED_Strip', [1.28, 0.04, 0.09], [0, 2.21, 0.35], p.ledTube, cab);

  // Control desk: Desk_Panel recessed back to z=-0.33 (front face at z=-0.22) so dials/DDU/lamps sit cleanly in front!
  const desk = b.empty('Desk_Main', [0, 0.92, -0.92], cab);
  b.box('Desk_Top', [2.82, 0.12, 0.68], [0, 0, 0], p.desk, desk);
  b.box('Desk_Panel', [2.78, 0.38, 0.22], [0, 0.25, -0.33], p.steelDark, desk);
  b.box('Desk_TrimStrip', [2.80, 0.03, 0.04], [0, 0.05, 0.33], p.wap7Red, desk);

  // Interactive levers & valves mounted cleanly on Desk_Top (y=+0.06) with full stems
  b.box('Quadrant_TEBE', [0.14, 0.03, 0.26], [-0.82, 0.072, 0.10], p.chrome, desk);
  const te = b.empty('Lever_TEBE', [-0.82, 0.06, 0.10], desk);
  b.box('Lever_TEBE_Shaft', [0.04, 0.28, 0.04], [0, 0.14, 0], p.chrome, te);
  b.box('Lever_TEBE_Grip', [0.14, 0.05, 0.05], [0, 0.29, 0], p.yellow, te);

  const rev = b.empty('Lever_Reverser', [-0.56, 0.06, 0.10], desk);
  b.box('Lever_Rev_Stem', [0.035, 0.10, 0.035], [0, 0.05, 0], p.chrome, rev);
  b.box('Lever_Rev_Grip', [0.04, 0.04, 0.16], [0, 0.10, -0.04], p.steelDark, rev);

  b.cylinder('Quadrant_A9', 0.11, 0.028, 12, 'Y', [-0.28, 0.072, 0.10], p.chrome, desk);
  const a9 = b.empty('Valve_A9', [-0.28, 0.06, 0.10], desk);
  b.cylinder('Valve_A9_Stem', 0.022, 0.13, 8, 'Y', [0, 0.065, 0], p.chrome, a9);
  b.box('Valve_A9_Handle', [0.18, 0.04, 0.045], [0.07, 0.13, 0], p.wap7Red, a9);

  b.cylinder('Quadrant_SA9', 0.09, 0.028, 12, 'Y', [-0.06, 0.072, 0.10], p.chrome, desk);
  const sa9 = b.empty('Valve_SA9', [-0.06, 0.06, 0.10], desk);
  b.cylinder('Valve_SA9_Stem', 0.020, 0.10, 8, 'Y', [0, 0.05, 0], p.chrome, sa9);
  b.box('Valve_SA9_Handle', [0.14, 0.035, 0.04], [0.055, 0.10, 0], p.yellow, sa9);

  for (const [sname, sx] of [
    ['Switch_BLDJ', 0.20], ['Switch_ZPT', 0.30], ['Switch_Sander', 0.40],
    ['Switch_Wiper', 0.50], ['Switch_Headlight', 0.60], ['Switch_CabLight', 0.70],
  ] as Array<[string, number]>) {
    const sw = b.empty(sname, [sx, 0.06, 0.10], desk);
    b.box(`${sname}_Knob`, [0.04, 0.05, 0.06], [0, 0.025, 0], p.chrome, sw);
  }

  b.cylinder('Button_Horn_H', 0.032, 0.04, 10, 'Y', [-0.98, 0.08, 0.16], p.amber, desk);
  b.cylinder('Button_Horn_L', 0.032, 0.04, 10, 'Y', [-0.98, 0.08, 0.24], p.green, desk);
  b.box('Pedal_VCD', [0.24, 0.05, 0.18], [-0.75, 0.06, -0.62], p.rubber, cab);

  for (const [lname, lx, mat] of [
    ['Lamp_VCD', -0.78, p.amber],
    ['Lamp_DJ', -0.62, p.markerRed],
    ['Lamp_LSFI', -0.46, p.amber],
    ['Lamp_LSSlip', -0.30, p.amber],
    ['Lamp_Panto', -0.14, p.green],
  ] as Array<[string, number, Material]>) {
    b.cylinder(lname, 0.024, 0.03, 10, 'Z', [lx, 0.125, -0.205], mat, desk);
  }

  // 3x2 Labeled Backlit Dial Atlas UV quads + animated Needles clearly exposed in front of Desk_Panel
  const dialSpecs: Array<[string, number, number, number]> = [
    ['Needle_Speed', -0.80, 0, 1],
    ['Needle_BP', -0.58, 1, 1],
    ['Needle_FP', -0.36, 2, 1],
    ['Needle_MR', -0.14, 0, 0],
    ['Needle_BC', 0.08, 1, 0],
    ['Needle_KV', 0.30, 2, 0],
  ];
  for (const [nname, nx, col, row] of dialSpecs) {
    b.cylinder(`${nname}_Bezel`, 0.095, 0.022, 14, 'Z', [nx, 0.28, -0.215], p.steelDark, desk);
    b.uvQuad(
      `Dial_Face_${nname.replace('Needle_', '')}`,
      0.17,
      0.17,
      [nx, 0.28, -0.198],
      '+Z',
      [col / 3, row / 2, (col + 1) / 3, (row + 1) / 2],
      p.dialAtlas,
      desk,
    );
    const nd = b.empty(nname, [nx, 0.28, -0.188], desk);
    b.box(`${nname}_Hand`, [0.012, 0.068, 0.01], [0, 0.03, 0], p.wap7Red, nd);
    b.cylinder(`${nname}_Hub`, 0.012, 0.018, 8, 'Z', [0, 0, 0.002], p.chrome, nd);
  }

  b.box('DDU_Bezel', [0.44, 0.30, 0.04], [0.72, 0.26, -0.215], p.steelDark, desk);
  b.box('Screen_DDU', [0.40, 0.25, 0.025], [0.72, 0.26, -0.196], p.steelDark, desk);
  b.box('Radio_VHF_Base', [0.14, 0.22, 0.08], [1.16, 0.24, -0.20], p.steelDark, desk);
  b.box('Radio_VHF_Handset', [0.10, 0.18, 0.07], [1.16, 0.24, -0.17], p.rubber, desk);

  // Seats with pedestals & backrests
  for (const [sname, sx] of [['Seat_LP', -0.75], ['Seat_ALP', 0.75]] as Array<[string, number]>) {
    b.box(sname, [0.48, 0.10, 0.46], [sx, 0.56, 0.20], p.berthBlue, cab);
    b.box(`${sname}_Back`, [0.48, 0.56, 0.08], [sx, 0.88, 0.44], p.berthBlue, cab);
    b.cylinder(`${sname}_Pedestal`, 0.08, 0.52, 8, 'Y', [sx, 0.26, 0.20], p.steelDark, cab);
  }

  // Uniformed Indian Railways LP & ALP crew with caps, epaulettes & animated arms
  const addCrew = (name: string, x: number, shirt: Material, armName: string, armX: number) => {
    const cr = b.empty(name, [x, 0.62, 0.22], cab);
    b.box(`${name}_Legs`, [0.38, 0.16, 0.44], [0, 0.04, -0.16], p.desk, cr);
    b.box(`${name}_Torso`, [0.42, 0.56, 0.24], [0, 0.34, 0], shirt, cr);
    b.box(`${name}_Collar`, [0.20, 0.08, 0.18], [0, 0.62, -0.04], p.uniformWhite, cr);
    for (const ex of [-0.17, 0.17]) {
      b.box(`${name}_Ep_${ex}`, [0.10, 0.025, 0.08], [ex, 0.63, 0], p.yellow, cr);
    }
    b.cylinder(`${name}_Head`, 0.11, 0.23, 10, 'Y', [0, 0.74, 0], p.skin, cr);
    b.cylinder(`${name}_Cap`, 0.125, 0.075, 10, 'Y', [0, 0.85, 0], p.uniformBlue, cr);
    b.box(`${name}_CapVisor`, [0.20, 0.018, 0.11], [0, 0.82, -0.11], p.rubber, cr);
    const arm = b.empty(armName, [armX, 0.52, -0.08], cr);
    b.box(`${name}_Forearm`, [0.09, 0.09, 0.44], [0, -0.05, -0.22], shirt, arm);
    b.box(`${name}_Hand`, [0.07, 0.06, 0.08], [0, -0.05, -0.44], p.skin, arm);
  };
  addCrew('Crew_LP', -0.75, p.uniformBlue, 'Arm_R', 0.22);
  addCrew('Crew_ALP', 0.75, p.uniformWhite, 'Arm_L', -0.22);

  const fan = b.empty('Cab_Fan', [0, 2.16, 0.10], cab);
  b.cylinder('Cab_Fan_Hub', 0.065, 0.05, 8, 'Y', [0, 0.01, 0], p.steelDark, fan);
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
  for (const rz of [4.4, 5.8, 7.2]) {
    b.cylinder(`RadFan_${rz}`, 0.56, 0.08, 10, 'Y', [0, 3.78, rz], p.steelDark, body);
  }
  b.box('ShortHood', [2.88, 1.55, 2.60], [0, 2.18, -7.8], p.wdg4Blue, body);
  b.box('YellowStripe', [3.08, 0.32, 20.6], [0, 1.55, 0], p.yellow, body);
  b.box('CabHouse', [3.00, 2.62, 3.20], [0, 2.74, -5.1], p.wdg4Blue, body);
  b.box('Cab_Glass', [2.60, 0.78, 0.14], [0, 3.32, -6.72], p.glass, body);
  for (const sx of [-1.38, 1.38]) {
    b.box(`WalkwayRail_${sx}`, [0.04, 0.96, 13.6], [sx, 1.92, 2.2], p.yellow, body);
  }
  addCouplerAndHoses(b, -1, 21.24, body, p, true);
  addCouplerAndHoses(b, 1, 21.24, body, p, false);

  b.cylinder('Exhaust_Stack', 0.28, 0.55, 10, 'Y', [0, 3.92, -1.8], p.steelDark, body);
  b.box('Headlight_Twin_F', [0.52, 0.24, 0.10], [0, 2.55, -9.15], p.headlight, body);
  b.box('Headlight_Twin_R', [0.52, 0.24, 0.10], [0, 3.30, 9.35], p.headlight, body);
  b.cylinder('Flasher_Lamp_F', 0.09, 0.09, 10, 'Z', [0, 2.86, -9.16], p.flasherAmber, body);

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
  b.box('Coupler_F', [0.34, 0.30, 0.62], [0, 0.96, -10.66], p.steelDark, body);
  b.cylinder('AirHose_F_BP', 0.032, 0.42, 8, 'Y', [-0.40, 0.68, -10.64], p.hoseWhite, body);
  b.cylinder('Flasher_Lamp_F', 0.085, 0.09, 10, 'Z', [0, 2.02, -10.44], p.flasherAmber, body);

  b.box('Door_Sliding_L', [0.06, 1.92, 1.38], [-1.84, 2.12, -2.0], p.steelDark, body);
  b.box('Door_Sliding_R', [0.06, 1.92, 1.38], [1.84, 2.12, -2.0], p.steelDark, body);
  b.box('Headlight_Twin_F', [0.48, 0.22, 0.08], [0, 3.30, -10.42], p.headlight, body);
  const wl = b.empty('Wiper_L', [-0.65, 2.25, -10.44], body);
  b.box('Wiper_L_Blade', [0.03, 0.52, 0.03], [0, 0.26, 0], p.rubber, wl);
  const wr = b.empty('Wiper_R', [0.65, 2.25, -10.44], body);
  b.box('Wiper_R_Blade', [0.03, 0.52, 0.03], [0, 0.26, 0], p.rubber, wr);
  b.empty('Cab_Anchor', [-0.70, 2.68, -9.1], body);
  addPanto(b, 'Panto_M', -1.8, 3.92, body, p, true);

  for (const [bname, bz, ws] of [['Bogie_F', -7.39, 1], ['Bogie_R', 7.39, 3]] as Array<[string, number, number]>) {
    const bog = b.empty(bname, [0, 0, bz], root);
    b.box(`${bname}_Frame`, [2.30, 0.28, 3.20], [0, 0.62, 0], p.steelDark, bog);
    addWheelset(b, `Wheel_0${ws}`, -1.25, 0.476, 10, bog, p);
    addWheelset(b, `Wheel_0${ws + 1}`, 1.25, 0.476, 10, bog, p);
  }
  return b;
}

function addVerticalLadder(b: GlbBuilder, prefix: string, xPos: number, zPos: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  for (const dz of [-0.11, 0.11]) {
    b.cylinder(`${prefix}_Rail_${dz}`, 0.015, 1.48, 6, 'Y', [xPos, LHB_FLOOR_Y + 1.18, zPos + dz], p.galv, parent);
  }
  for (const ry of [0.68, 1.02, 1.36, 1.70]) {
    b.cylinder(`${prefix}_Rung_${ry}`, 0.012, 0.24, 6, 'Z', [xPos, LHB_FLOOR_Y + ry, zPos], p.chrome, parent);
  }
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
  const hasGrilles = variant === 'SL' || variant === 'GS' || variant === 'SLR';

  b.box('Underframe', [W - 0.16, 0.28, L], [0, LHB_FLOOR_Y - 0.14, 0], p.steelDark, shell);
  b.box('UnderTank_A', [2.1, 0.44, 4.2], [0, 0.85, 2.5], p.steelDark, shell);
  b.box('UnderTank_B', [2.1, 0.44, 3.8], [0, 0.85, -2.5], p.steelDark, shell);
  b.box('Solebar_L', [0.06, 0.16, L], [-W / 2 + 0.04, LHB_FLOOR_Y - 0.08, 0], p.lhbSilver, shell);
  b.box('Solebar_R', [0.06, 0.16, L], [W / 2 - 0.04, LHB_FLOOR_Y - 0.08, 0], p.lhbSilver, shell);

  for (const sx of [-W / 2 + 0.05, W / 2 - 0.05]) {
    const sign = sx < 0 ? -1 : 1;
    const tag = sx < 0 ? 'L' : 'R';
    b.box(`SideLower_${tag}`, [0.10, 0.92, L - 2.6], [sx, LHB_FLOOR_Y + 0.46, 0], p.lhbRed, shell);
    b.box(`SideStripe_${tag}`, [0.12, 0.22, L - 2.6], [sx, LHB_FLOOR_Y + 0.72, 0], stripeMat, shell);
    b.box(`SideUpper_${tag}`, [0.10, 0.68, L], [sx, 3.54, 0], p.lhbRed, shell);
    b.box(`SideGlass_${tag}`, [0.03, 0.92, L - 4.0], [sx, LHB_FLOOR_Y + 1.38, 0], p.glass, shell);
    // Exterior horizontal corrugation ribs + upper rain gutter (shared materials for tight DC batching)
    for (const ry of [0.18, 0.36, 0.54]) {
      b.box(`Corrugation_${tag}_${ry}`, [0.025, 0.045, L - 2.7], [sx + sign * 0.055, LHB_FLOOR_Y + ry, 0], p.lhbRed, shell);
    }
    b.box(`RainGutter_${tag}`, [0.06, 0.045, L - 0.4], [sx + sign * 0.05, 3.86, 0], p.lhbSilver, shell);
    // Window mullions
    for (let bi = 0; bi < 9; bi++) {
      b.box(`WinPillar_${tag}_${bi}`, [0.08, 0.96, 0.16], [sx, LHB_FLOOR_Y + 1.38, -8.8 + bi * 2.2], p.lhbRed, shell);
    }
    // SL / GS / SLR horizontal stainless safety window grilles (shared lhbSilver)
    if (hasGrilles) {
      for (const gy of [1.14, 1.38, 1.62]) {
        b.box(`WindowGrille_${tag}_${gy}`, [0.022, 0.022, L - 4.1], [sx + sign * 0.035, LHB_FLOOR_Y + gy, 0], p.lhbSilver, shell);
      }
    }
    // Coach Route Board & Number Board (merged into 1 mesh per coach by MAT_Coach_Board!)
    b.uvQuad(
      `Coach_Board_${tag}`,
      1.64,
      0.40,
      [sx + sign * 0.072, LHB_FLOOR_Y + 0.72, 0],
      sx < 0 ? '-X' : '+X',
      [0, 0, 1, 1],
      p.coachBoard,
      shell,
    );
    b.uvQuad(
      `Coach_Num_${tag}`,
      0.56,
      0.30,
      [sx + sign * 0.072, LHB_FLOOR_Y + 0.72, -L / 2 + 2.35],
      sx < 0 ? '-X' : '+X',
      [0, 0, 1, 1],
      p.coachBoard,
      shell,
    );
  }
  b.box('Roof_Shell', [W - 0.04, 0.24, L], [0, 3.98, 0], p.lhbSilver, shell);
  for (const rx of [-0.95, 0, 0.95]) {
    b.box(`RoofRib_${rx}`, [0.09, 0.04, L - 0.8], [rx, 4.12, 0], p.lhbSilver, shell);
  }

  for (const [ez, lbl] of [[-L / 2 + 0.05, 'F'], [L / 2 - 0.05, 'R']] as Array<[number, string]>) {
    b.box(`EndWall_L_${lbl}`, [1.12, 2.60, 0.10], [-1.06, LHB_FLOOR_Y + 1.30, ez], p.lhbRed, shell);
    b.box(`EndWall_R_${lbl}`, [1.12, 2.60, 0.10], [1.06, LHB_FLOOR_Y + 1.30, ez], p.lhbRed, shell);
    b.box(`EndWall_Top_${lbl}`, [1.04, 0.62, 0.10], [0, LHB_FLOOR_Y + 2.30, ez], p.lhbRed, shell);
    const gw = b.empty(`Gangway_${lbl}`, [0, LHB_FLOOR_Y + 1.02, ez + (lbl === 'F' ? -0.24 : 0.24)], shell);
    b.box(`Gangway_Bellows_${lbl}`, [1.08, 2.04, 0.44], [0, 0, 0], p.rubber, gw);
    for (const pi of [-0.14, 0, 0.14]) {
      b.box(`Gangway_Pleat_${lbl}_${pi}`, [1.12, 2.08, 0.05], [0, 0, pi], p.rubber, gw);
    }
    b.box(`Gangway_Footplate_${lbl}`, [0.98, 0.04, 0.56], [0, -1.00, 0], p.rubber, gw);
  }

  for (const [dname, dx, dz] of [
    ['Door_FL', -W / 2 + 0.03, -L / 2 + 1.15],
    ['Door_FR', W / 2 - 0.03, -L / 2 + 1.15],
    ['Door_RL', -W / 2 + 0.03, L / 2 - 1.15],
    ['Door_RR', W / 2 - 0.03, L / 2 - 1.15],
  ] as Array<[string, number, number]>) {
    const sign = dx < 0 ? -1 : 1;
    const d = b.empty(dname, [dx, LHB_FLOOR_Y + 1.0, dz], shell);
    b.box(`${dname}_Leaf`, [0.07, 1.98, 0.88], [0, 0, 0], p.lhbRed, d);
    b.cylinder(`${dname}_Grab`, 0.02, 0.82, 6, 'Y', [dx + sign * 0.06, LHB_FLOOR_Y + 0.90, dz + 0.44], p.yellow, shell);
    b.box(`${dname}_Step`, [0.20, 0.05, 0.88], [sign * 0.08, LHB_FLOOR_Y - 0.44, dz], p.steelDark, shell);
  }

  // Interior shared fittings + LED tube strips
  b.box('Int_Floor', [W - 0.22, 0.08, L - 0.24], [0, LHB_FLOOR_Y, 0], p.floor, interior);
  for (const sx of [-1.12, 1.12]) {
    b.box(`LuggageRack_${sx}`, [0.58, 0.05, L - 5.2], [sx, LHB_FLOOR_Y + 1.94, 0], p.galv, interior);
  }
  for (let i = 0; i < 8; i++) {
    const fz = -8.4 + i * 2.4;
    const fan = b.empty(`Fan_0${i + 1}`, [0, LHB_FLOOR_Y + 2.38, fz], interior);
    b.cylinder(`Fan_0${i + 1}_Hub`, 0.075, 0.05, 8, 'Y', [0, 0.01, 0], p.steelDark, fan);
    b.box(`Fan_0${i + 1}_B1`, [0.52, 0.015, 0.06], [0, 0, 0], p.steelDark, fan);
    b.box(`Fan_0${i + 1}_B2`, [0.06, 0.015, 0.52], [0, 0, 0], p.steelDark, fan);
    b.box(`LED_Tube_0${i + 1}`, [0.065, 0.035, 1.08], [i % 2 === 0 ? -0.54 : 0.54, LHB_FLOOR_Y + 2.47, fz], p.ledTube, interior);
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
        b.box(`${variant}_Fr_${bay}_${yo}`, [0.70, 0.03, 1.74], [-1.08, LHB_FLOOR_Y + yo - 0.06, bz], p.galv, interior);
      }
      for (const yo of [0.46, 1.62]) {
        b.box(`${variant}_SB_${bay}_${yo}`, [0.62, 0.10, 1.80], [1.14, LHB_FLOOR_Y + yo, bz], bmat, interior);
      }
      b.box(`${variant}_Div_${bay}`, [0.72, 2.15, 0.06], [-1.08, LHB_FLOOR_Y + 1.08, bz + 1.06], p.cream, interior);
      addVerticalLadder(b, `${variant}_Ladder_${bay}`, -0.73, bz + 0.96, interior, p);
      if (variant === '3A') {
        b.box(`3A_Curtain_${bay}`, [0.04, 1.92, 1.56], [-0.64, LHB_FLOOR_Y + 1.04, bz], p.curtain, interior);
        b.box(`3A_Rod_${bay}`, [0.03, 0.03, 1.76], [-0.64, LHB_FLOOR_Y + 2.04, bz], p.chrome, interior);
        b.box(`3A_AC_${bay}`, [0.42, 0.05, 0.24], [0, LHB_FLOOR_Y + 2.48, bz], p.lhbSilver, interior);
      }
    }
  } else if (variant === 'GS') {
    // Unobstructed wide-open center aisle — overhead handrails sit cleanly above bench edges
    for (const sx of [-0.82, 0.82]) {
      b.box(`GS_Handrail_${sx}`, [0.03, 0.03, 18.2], [sx, LHB_FLOOR_Y + 1.92, 0], p.galv, interior);
    }
    for (let row = 0; row < 10; row++) {
      const rz = -8.4 + row * 1.85;
      for (const sx of [-1.04, 1.04]) {
        b.box(`GS_Bench_${row}_${sx}`, [0.82, 0.08, 0.56], [sx, LHB_FLOOR_Y + 0.44, rz], p.galv, interior);
        b.box(`GS_Back_${row}_${sx}`, [0.82, 0.52, 0.08], [sx, LHB_FLOOR_Y + 0.72, rz + 0.24], p.berthBlue, interior);
      }
    }
  } else {
    // Guard SLR Brake Van + Hooded Tail Lamp + LV Board
    b.box('Guard_Desk', [1.22, 0.88, 0.58], [-0.75, LHB_FLOOR_Y + 0.44, L / 2 - 2.4], p.desk, interior);
    b.box('Guard_Chair', [0.44, 0.50, 0.44], [-0.75, LHB_FLOOR_Y + 0.25, L / 2 - 3.05], p.berthBlue, interior);
    const hb = b.empty('Handbrake_Wheel', [0.85, LHB_FLOOR_Y + 1.05, L / 2 - 2.1], interior);
    b.cylinder('Handbrake_Rim', 0.24, 0.04, 12, 'Z', [0, 0, 0], p.wap7Red, hb);
    b.box('Handbrake_Spoke_H', [0.46, 0.03, 0.03], [0, 0, 0], p.steelDark, hb);
    b.box('Handbrake_Spoke_V', [0.03, 0.46, 0.03], [0, 0, 0], p.steelDark, hb);
    b.empty('Guard_Flag_Slot', [-1.58, LHB_FLOOR_Y + 1.45, L / 2 - 2.4], shell);
    b.box('LV_Board_Back', [0.68, 0.68, 0.04], [0, LHB_FLOOR_Y + 1.38, L / 2 + 0.06], p.steelDark, shell);
    b.uvQuad('LV_Board', 0.64, 0.64, [0, LHB_FLOOR_Y + 1.38, L / 2 + 0.088], '+Z', [0, 0, 1, 1], p.lvBoard, shell);
    b.cylinder('Tail_Lamp_Housing', 0.165, 0.10, 12, 'Z', [0, LHB_FLOOR_Y + 2.18, L / 2 + 0.04], p.steelDark, shell);
    b.cylinder('Tail_Lamp_Mesh', 0.135, 0.06, 12, 'Z', [0, LHB_FLOOR_Y + 2.18, L / 2 + 0.09], p.markerRed, shell);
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

function addWaitingTruck(b: GlbBuilder, prefix: string, x: number, z: number, ry: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  const g = b.empty(prefix, [x, 0, z], parent, [0, ry, 0]);
  b.box(`${prefix}_Cargo`, [2.15, 2.25, 4.40], [0, 1.92, 0.75], p.yellow, g);
  b.box(`${prefix}_Cab`, [2.05, 1.85, 1.55], [0, 1.65, -2.22], p.truckBlue, g);
  b.box(`${prefix}_Crown`, [2.08, 0.34, 0.90], [0, 2.72, -2.10], p.teaOrange, g);
  b.box(`${prefix}_Glass`, [1.76, 0.62, 0.08], [0, 2.02, -2.98], p.glass, g);
  for (const wx of [-0.98, 0.98]) {
    for (const wz of [-1.95, 2.05]) {
      b.cylinder(`${prefix}_Wh_${wx}_${wz}`, 0.44, 0.28, 8, 'X', [wx, 0.44, wz], p.rubber, g);
    }
  }
}

function addWaitingAuto(b: GlbBuilder, prefix: string, x: number, z: number, ry: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  const g = b.empty(prefix, [x, 0, z], parent, [0, ry, 0]);
  b.box(`${prefix}_Lower`, [1.28, 0.72, 2.25], [0, 0.58, 0], p.autoGreen, g);
  b.box(`${prefix}_Canopy`, [1.30, 0.72, 2.10], [0, 1.32, 0.05], p.yellow, g);
  b.box(`${prefix}_Glass`, [1.12, 0.46, 0.06], [0, 1.18, -1.06], p.glass, g);
  b.cylinder(`${prefix}_WhF`, 0.22, 0.14, 8, 'X', [0, 0.22, -0.92], p.rubber, g);
  for (const wx of [-0.56, 0.56]) {
    b.cylinder(`${prefix}_Wh_${wx}`, 0.22, 0.14, 8, 'X', [wx, 0.22, 0.78], p.rubber, g);
  }
}

function addWaitingCar(b: GlbBuilder, prefix: string, x: number, z: number, ry: number, parent: GltfNode, p: ReturnType<GlbBuilder['palette']>) {
  const g = b.empty(prefix, [x, 0, z], parent, [0, ry, 0]);
  b.box(`${prefix}_Body`, [1.68, 0.68, 3.85], [0, 0.64, 0], p.uniformWhite, g);
  b.box(`${prefix}_Cabin`, [1.50, 0.58, 2.05], [0, 1.24, 0.25], p.uniformWhite, g);
  b.box(`${prefix}_Glass`, [1.42, 0.36, 2.10], [0, 1.24, 0.25], p.glass, g);
  for (const wx of [-0.78, 0.78]) {
    for (const wz of [-1.22, 1.22]) {
      b.cylinder(`${prefix}_Wh_${wx}_${wz}`, 0.30, 0.18, 8, 'X', [wx, 0.30, wz], p.rubber, g);
    }
  }
}

function buildInfraAssets() {
  const out: Array<[string, GlbBuilder]> = [];

  // OHE Mast with ribbed ceramic insulators & diagonal stay arm
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Mast_Column', [0.24, 7.6, 0.24], [-2.65, 3.8, 0], p.galv, r);
    b.box('Foundation', [0.72, 0.50, 0.72], [-2.65, 0.25, 0], p.concrete, r);
    b.box('Bracket_Arm', [2.85, 0.08, 0.08], [-1.22, OHE_MESSENGER_Y, 0], p.galv, r);
    b.box('Stay_Tube_Diag', [2.65, 0.055, 0.055], [-1.35, (OHE_MESSENGER_Y + OHE_CONTACT_Y) * 0.5 + 0.14, 0], p.galv, r, [0, 0, 0.38]);
    b.box('Register_Arm', [2.75, 0.06, 0.06], [-1.28, OHE_CONTACT_Y + 0.14, 0], p.galv, r);
    b.cylinder('Dropper_Wire', 0.015, OHE_MESSENGER_Y - OHE_CONTACT_Y, 6, 'Y', [-0.05, (OHE_MESSENGER_Y + OHE_CONTACT_Y) * 0.5, 0], p.copper, r);
    b.ribbedInsulator('Stay_Ins', 0.095, 0.44, 4, 'X', [-2.12, OHE_MESSENGER_Y, 0], p.insulator, r);
    b.ribbedInsulator('Brk_Ins', 0.095, 0.44, 4, 'X', [-2.12, OHE_CONTACT_Y + 0.14, 0], p.insulator, r);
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
    for (const px of [-8, -4, 0, 4, 8]) {
      b.ribbedInsulator(`Portal_Ins_${px}`, 0.08, 0.42, 3, 'Y', [px, 7.12, 0], p.ceramicWhite, r);
    }
    out.push(['ohe_portal_4line.glb', b]);
  }
  // Neutral Section PTFE
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.cylinder('PTFE_Tube', 0.055, 6.2, 8, 'Z', [0, OHE_CONTACT_Y, 0], p.ceramicWhite, r);
    for (const iz of [-3.2, 3.2]) {
      b.ribbedInsulator(`NS_EndIns_${iz}`, 0.09, 0.50, 4, 'Z', [0, OHE_CONTACT_Y, iz], p.insulator, r);
    }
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
    b.box('Board_Back', [0.98, 0.74, 0.05], [-2.35, 2.85, -0.02], p.steelDark, r);
    b.box('Board_Plate', [0.94, 0.70, 0.04], [-2.35, 2.85, 0.02], p[key], r);
    out.push([fname, b]);
  }
  // Turnouts
  for (const [fname, len] of [['turnout_1in85.glb', 6.4], ['turnout_1in12.glb', 10.1]] as Array<[string, number]>) {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('StockRail_L', [0.09, 0.17, len * 2.2], [-BG_HALF_GAUGE, -0.085, -len * 0.6], p.steelWheel, r);
    b.box('StockRail_R', [0.09, 0.17, len * 2.2], [BG_HALF_GAUGE, -0.085, -len * 0.6], p.steelWheel, r);
    for (let si = 0; si < 5; si++) {
      b.box(`TurnoutSleeper_${si}`, [2.95, 0.14, 0.24], [0, -0.22, -si * len * 0.3], p.concrete, r);
    }
    const bl = b.empty('Blade_L', [-BG_HALF_GAUGE + 0.06, -0.08, 0], r);
    b.box('Blade_L_Mesh', [0.065, 0.15, len], [0, 0, -len / 2], p.steelWheel, bl);
    const br = b.empty('Blade_R', [BG_HALF_GAUGE - 0.06, -0.08, 0], r);
    b.box('Blade_R_Mesh', [0.065, 0.15, len], [0, 0, -len / 2], p.steelWheel, br);
    b.box('Stretcher_Bar', [1.62, 0.06, 0.12], [0, -0.10, -0.85], p.steelDark, r);
    b.box('Point_Rod', [1.05, 0.05, 0.06], [-1.22, -0.08, -0.85], p.steelDark, r);
    b.box('Point_Machine', [0.95, 0.42, 0.72], [-1.75, 0.04, -0.85], p.galv, r);
    b.box('Point_Cap', [0.98, 0.08, 0.75], [-1.75, 0.28, -0.85], p.yellow, r);
    b.box('Frog', [0.48, 0.17, 2.20], [BG_HALF_GAUGE * 0.75, -0.085, -len * 1.45], p.steelDark, r);
    out.push([fname, b]);
  }
  // 4-Aspect MACLS Signal with semicircular visor sun hoods, ladder & relay box
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Plinth', [0.68, 0.34, 0.68], [0, 0.17, 0], p.concrete, r);
    b.cylinder('Post', 0.10, 5.2, 10, 'Y', [0, 2.6, 0], p.galv, r);
    b.box('RelayBox', [0.48, 0.68, 0.34], [0, 1.32, -0.30], p.galv, r);
    for (const lx of [-0.18, 0.18]) {
      b.cylinder(`LadderRail_${lx}`, 0.018, 4.4, 6, 'Y', [lx, 2.55, -0.24], p.steelDark, r);
    }
    for (const ly of [0.85, 1.35, 1.85, 2.35, 2.85, 3.35, 3.85, 4.35]) {
      b.box(`LadderRung_${ly}`, [0.38, 0.025, 0.025], [0, ly, -0.24], p.steelDark, r);
    }
    b.box('Aspect_Head', [0.50, 1.62, 0.24], [0, 4.42, -0.06], p.rubber, r);
    b.box('Aspect_Border', [0.56, 1.68, 0.03], [0, 4.42, 0.05], p.uniformWhite, r);
    for (const [lname, ly, mat] of [
      ['Lens_R', 3.90, p.markerRed],
      ['Lens_Y1', 4.24, p.amber],
      ['Lens_G', 4.58, p.green],
      ['Lens_Y2', 4.92, p.amber],
    ] as Array<[string, number, Material]>) {
      b.cylinder(lname, 0.105, 0.06, 10, 'Z', [0, ly, 0.08], mat, r);
      b.visorHood(`Hood_${lname}`, 0.125, 0.28, 8, [0, ly, 0.06], p.rubber, r);
    }
    for (const [sideS, tag] of [[-1, 'L'], [1, 'R']] as Array<[number, string]>) {
      b.box(`FeatherArm_${tag}`, [0.72, 0.06, 0.05], [sideS * 0.36, 5.42, -0.04], p.steelDark, r, [0, 0, sideS * 0.45]);
    }
    for (const [fname, fx, fy] of [
      ['Feather_L1', -0.36, 5.38], ['Feather_L2', -0.58, 5.62],
      ['Feather_R1', 0.36, 5.38], ['Feather_R2', 0.58, 5.62],
    ] as Array<[string, number, number]>) {
      b.cylinder(fname, 0.075, 0.05, 8, 'Z', [fx, fy, 0.04], p.markerWhite, r);
      b.visorHood(`Hood_${fname}`, 0.09, 0.16, 7, [fx, fy, 0.02], p.rubber, r);
    }
    b.cylinder('Lens_C_Housing', 0.13, 0.12, 8, 'Z', [0, 3.32, 0.02], p.rubber, r);
    b.cylinder('Lens_C', 0.08, 0.05, 8, 'Z', [0, 3.32, 0.06], p.amber, r);
    b.visorHood('Hood_Lens_C', 0.095, 0.18, 7, [0, 3.32, 0.05], p.rubber, r);
    b.box('Marker_G', [0.34, 0.34, 0.04], [0, 2.72, 0.04], p.yellow, r);
    b.box('Marker_A', [0.34, 0.34, 0.04], [0, 2.28, 0.04], p.uniformWhite, r);
    out.push(['signal_macls_4a.glb', b]);
  }
  // Shunt Signal
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Shunt_Plinth', [0.42, 0.22, 0.42], [0, 0.11, 0], p.concrete, r);
    b.cylinder('Shunt_Post', 0.07, 1.35, 8, 'Y', [0, 0.675, 0], p.steelDark, r);
    b.cylinder('Shunt_Disc', 0.24, 0.08, 12, 'Z', [0, 1.35, 0.02], p.rubber, r);
    out.push(['signal_shunt.glb', b]);
  }
  // Station Mega Kit (platform, yellow tactile strip, trilingual board, benches, water booth, tea stall, FOB)
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Platform_Slab', [9.2, PLATFORM_Y, 40], [0, PLATFORM_Y / 2, 0], p.concrete, r);
    b.box('Tactile_Edge_L', [0.35, 0.04, 40], [-4.25, PLATFORM_Y + 0.02, 0], p.yellow, r);
    b.box('Tactile_Edge_R', [0.35, 0.04, 40], [4.25, PLATFORM_Y + 0.02, 0], p.yellow, r);
    for (const pz of [-14, 0, 14]) {
      b.cylinder(`Pillar_${pz}`, 0.16, 4.4, 8, 'Y', [0, PLATFORM_Y + 2.2, pz], p.wap7Red, r);
      b.box(`CanopyRafter_${pz}`, [8.6, 0.22, 0.14], [0, PLATFORM_Y + 4.30, pz], p.galv, r);
    }
    b.box('Canopy_Roof', [8.8, 0.22, 38], [0, PLATFORM_Y + 4.48, 0], p.galv, r);
    b.box('Canopy_LED', [0.14, 0.05, 24], [2.2, PLATFORM_Y + 4.24, 0], p.ledTube, r);
    b.box('Station_Board_Frame', [2.88, 1.06, 0.10], [0, PLATFORM_Y + 3.2, 0], p.steelDark, r);
    b.uvQuad('Station_Board', 2.80, 1.00, [0, PLATFORM_Y + 3.2, 0.06], '+Z', [0, 0, 1, 1], p.stationBoard, r);
    // Benches
    for (const bz of [-9.5, 9.5]) {
      b.box(`Bench_Seat_${bz}`, [0.62, 0.08, 2.2], [-1.4, PLATFORM_Y + 0.46, bz], p.wood, r);
      b.box(`Bench_Back_${bz}`, [0.08, 0.48, 2.2], [-1.68, PLATFORM_Y + 0.74, bz], p.wap7Red, r);
      for (const lz of [-0.85, 0.85]) {
        b.box(`Bench_Leg_${bz}_${lz}`, [0.56, 0.44, 0.12], [-1.4, PLATFORM_Y + 0.22, bz + lz], p.concrete, r);
      }
    }
    // Water tap booth
    b.box('WaterBooth_Plinth', [1.65, 0.90, 2.40], [-2.6, PLATFORM_Y + 0.45, -4.5], p.tileBlue, r);
    b.box('WaterBooth_Back', [0.14, 1.35, 2.40], [-3.35, PLATFORM_Y + 1.56, -4.5], p.tileBlue, r);
    b.box('WaterBooth_Roof', [1.85, 0.14, 2.60], [-2.6, PLATFORM_Y + 2.28, -4.5], p.galv, r);
    for (const tz of [-5.0, -4.0]) {
      b.cylinder(`WaterTap_${tz}`, 0.035, 0.20, 6, 'X', [-2.15, PLATFORM_Y + 1.05, tz], p.brass, r);
    }
    // Tea Stall
    b.box('TeaStall_Counter', [1.75, 0.98, 2.80], [-2.4, PLATFORM_Y + 0.49, 5.2], p.teaOrange, r);
    b.box('TeaStall_Canopy', [2.10, 0.18, 3.00], [-2.4, PLATFORM_Y + 2.38, 5.2], p.teaGreen, r);
    for (const pz of [3.95, 6.45]) {
      b.cylinder(`TeaStall_Post_${pz}`, 0.045, 2.30, 6, 'Y', [-1.62, PLATFORM_Y + 1.15, pz], p.steelDark, r);
    }
    for (const uz of [4.65, 5.35]) {
      b.cylinder(`TeaUrn_${uz}`, 0.16, 0.34, 8, 'Y', [-2.10, PLATFORM_Y + 1.15, uz], p.chrome, r);
    }
    // Foot Over Bridge (FOB)
    b.box('FOB_Deck', [16.0, 0.28, 2.40], [5.5, PLATFORM_Y + 6.40, 16.0], p.concrete, r);
    for (const tz of [14.85, 17.15]) {
      b.box(`FOB_Truss_${tz}`, [16.0, 1.50, 0.16], [5.5, PLATFORM_Y + 7.25, tz], p.fobBlue, r);
    }
    b.box('FOB_Roof', [16.2, 0.14, 2.60], [5.5, PLATFORM_Y + 8.15, 16.0], p.galv, r);
    b.box('FOB_Stairs', [2.10, 0.28, 8.20], [-2.1, PLATFORM_Y + 3.20, 10.6], p.fobBlue, r, [-0.68, 0, 0]);
    out.push(['station_mega_kit.glb', b]);
  }
  // LC Gate with striped booms, counterweights, apron & waiting Indian road vehicles
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('Road_Apron', [28.0, 0.06, 6.20], [0, -0.02, 0], p.asphalt, r);
    for (const sb of [-4.4, 4.4]) {
      b.box(`SpeedBreaker_${sb}`, [0.55, 0.10, 6.0], [sb, 0.02, 0], p.yellow, r);
    }
    b.box('Gate_Cabin', [2.6, 2.6, 2.2], [-5.2, 1.3, -3.8], p.concrete, r);
    b.box('Gate_CabinRoof', [3.0, 0.22, 2.6], [-5.2, 2.72, -3.8], p.wap7Red, r);
    const gl = b.empty('LC_Gate_L', [-3.2, 1.05, 3.5], r);
    b.box('LC_Boom_L', [6.4, 0.14, 0.12], [3.2, 0, 0], p.yellow, gl);
    for (const bx of [0.9, 2.1, 3.3, 4.5, 5.7]) {
      b.box(`LC_Stripe_L_${bx}`, [0.55, 0.16, 0.14], [bx, 0, 0], p.rubber, gl);
    }
    b.cylinder('LC_StopDisc_L', 0.28, 0.04, 10, 'Z', [3.2, 0, 0.08], p.markerRed, gl);
    b.box('LC_Counter_L', [0.72, 0.36, 0.24], [-0.42, 0, 0], p.steelDark, gl);

    const gr = b.empty('LC_Gate_R', [3.2, 1.05, -3.5], r);
    b.box('LC_Boom_R', [6.4, 0.14, 0.12], [-3.2, 0, 0], p.yellow, gr);
    for (const bx of [-0.9, -2.1, -3.3, -4.5, -5.7]) {
      b.box(`LC_Stripe_R_${bx}`, [0.55, 0.16, 0.14], [bx, 0, 0], p.rubber, gr);
    }
    b.cylinder('LC_StopDisc_R', 0.28, 0.04, 10, 'Z', [-3.2, 0, -0.08], p.markerRed, gr);
    b.box('LC_Counter_R', [0.72, 0.36, 0.24], [0.42, 0, 0], p.steelDark, gr);

    b.cylinder('Warning_Bell', 0.16, 0.18, 8, 'Y', [-3.2, 2.2, 3.5], p.steelDark, r);
    b.cylinder('Strobe_Lamp', 0.12, 0.12, 8, 'Y', [-3.2, 2.55, 3.5], p.markerRed, r);

    // Waiting Indian road vehicles parked behind closed gate booms (outside track clearance!)
    addWaitingTruck(b, 'Wait_Truck_L', -9.2, 1.6, -Math.PI / 2, r, p);
    addWaitingAuto(b, 'Wait_Auto_L', -7.2, -1.4, -Math.PI / 2, r, p);
    addWaitingCar(b, 'Wait_Car_R', 8.6, -1.6, Math.PI / 2, r, p);
    addWaitingAuto(b, 'Wait_Auto_R', 6.8, 1.4, Math.PI / 2, r, p);
    out.push(['lc_gate.glb', b]);
  }
  // Obstacle Pack
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    const c = b.empty('Cattle', [0, 0, 0], r);
    b.box('Cattle_Body', [0.68, 0.72, 1.65], [0, 1.05, 0], p.cattle, c);
    b.box('Cattle_Hump', [0.42, 0.24, 0.44], [0, 1.48, -0.42], p.cattle, c);
    b.box('Cattle_Head', [0.36, 0.36, 0.42], [0, 1.38, -0.96], p.cattle, c);
    b.cylinder('Cattle_HornL', 0.03, 0.24, 6, 'Y', [-0.18, 1.62, -0.98], p.uniformWhite, c, [0, 0, 0.3]);
    b.cylinder('Cattle_HornR', 0.03, 0.24, 6, 'Y', [0.18, 1.62, -0.98], p.uniformWhite, c, [0, 0, -0.3]);
    b.box('Cattle_Leg1', [0.14, 0.72, 0.14], [-0.22, 0.36, -0.58], p.cattle, c);
    b.box('Cattle_Leg2', [0.14, 0.72, 0.14], [0.22, 0.36, -0.58], p.cattle, c);
    b.box('Cattle_Leg3', [0.14, 0.72, 0.14], [-0.22, 0.36, 0.58], p.cattle, c);
    b.box('Cattle_Leg4', [0.14, 0.72, 0.14], [0.22, 0.36, 0.58], p.cattle, c);
    const t = b.empty('FallenTree', [0, 0, 0], r);
    b.cylinder('Tree_Trunk', 0.32, 6.2, 8, 'X', [0, 0.42, 0], p.wood, t);
    b.cylinder('Tree_Branch', 0.16, 2.2, 6, 'Z', [1.2, 0.72, -0.8], p.wood, t, [0, 0.5, 0]);
    b.box('Tree_Canopy', [2.6, 1.6, 2.2], [2.2, 0.95, 0], p.leaf, t);
    const bl = b.empty('Boulder', [0, 0, 0], r);
    b.box('Boulder_Rock', [1.9, 1.4, 1.7], [0, 0.7, 0], p.rock, bl);
    b.box('Boulder_Sub', [0.85, 0.60, 0.75], [1.1, 0.30, -0.4], p.rock, bl);
    const tr = b.empty('StalledTruck', [0, 0, 0], r);
    addWaitingTruck(b, 'TruckMesh', 0, 0, 0, tr, p);
    const au = b.empty('StalledAuto', [0, 0, 0], r);
    addWaitingAuto(b, 'AutoMesh', 0, 0, 0, au, p);
    out.push(['obstacle_pack.glb', b]);
  }
  // SM Staff with peaked cap, belt, green/red flag & night torch
  {
    const b = new GlbBuilder(); const p = b.palette();
    const r = b.empty('Root');
    b.box('SM_Torso', [0.44, 0.62, 0.24], [0, 1.24, 0], p.uniformWhite, r);
    b.box('SM_Belt', [0.46, 0.06, 0.26], [0, 0.96, 0], p.rubber, r);
    b.box('SM_Legs', [0.38, 0.88, 0.22], [0, 0.44, 0], p.uniformWhite, r);
    b.cylinder('SM_Head', 0.12, 0.25, 10, 'Y', [0, 1.68, 0], p.skin, r);
    b.cylinder('SM_Cap', 0.135, 0.08, 10, 'Y', [0, 1.81, 0], p.uniformBlue, r);
    const arm = b.empty('Arm_Flag', [0.28, 1.48, 0], r);
    b.cylinder('Flag_Pole', 0.016, 0.62, 6, 'X', [0.28, 0.06, 0], p.wood, arm);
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
  console.log(`[generate_procedural_glbs] Wrote ${entries.length} GLBs to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
