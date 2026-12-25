import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetLoader } from '@assets/assetLoader';
import type { FloatingOrigin } from './floatingOrigin';
import { getActiveTracksAtS, getBiomeAtS, LEVEL_CROSSINGS, STATIONS, type StationDef } from './routeData';
import { evaluateTrackPose, getTunnelSpans, ROUTE_TOTAL_LENGTH_M } from './trackMath';
import { DEFAULT_NEUTRAL_SECTIONS, getWireStaggerAt } from '@sim/ohe';
import type { SimSnapshot } from '@sim/types';

const CHUNK_SIZE_M = 500;
const RAIL_HALF_GAUGE = 0.838;

interface ActiveChunk {
  idx: number;
  group: THREE.Group;
  worldAnchor: { x: number; y: number; z: number };
}

// Authentic trilingual station signage: English / Hindi (Devanagari) / Bengali (Bangla)
const STATION_TRILINGUAL: Record<string, { hi: string; bn: string; msl: string }> = {
  KYN: { hi: 'कल्याणपुर सेंट्रल', bn: 'কল্যাণপুর সেন্ট্রাল', msl: 'MSL 18.2M' },
  DDR: { hi: 'दादर वेस्ट सबर्बन', bn: 'দাদার ওয়েস্ট', msl: 'MSL 11.4M' },
  KJT: { hi: 'कर्जत वैली जंक्शन', bn: 'কর্জত ভ্যালি জংশন', msl: 'MSL 56.0M' },
  IND: { hi: 'इंद्रायणी ब्रिज केबिन', bn: 'ইন্দ্রাণী ব্রিজ', msl: 'MSL 42.5M' },
  LNL: { hi: 'लोनावला घाट पास', bn: 'লোনাভালা ঘাট পাস', msl: 'MSL 624.8M' },
  CHW: { hi: 'चिंचवड़ लूप हॉल्ट', bn: 'চিঞ্চওয়াড় হল্ট', msl: 'MSL 568.0M' },
  BNJ: { hi: 'भारत नगर जंक्शन', bn: 'ভারত নগর জংশন', msl: 'MSL 559.2M' },
};

function makeColoredGeo(
  raw: THREE.BufferGeometry,
  colorHex: number,
  tx = 0,
  ty = 0,
  tz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
    g.applyMatrix4(m);
  }
  if (tx !== 0 || ty !== 0 || tz !== 0) g.translate(tx, ty, tz);
  const count = g.attributes.position.count;
  const col = new THREE.Color(colorHex);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function buildStationBayGeometry(includeStalls: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // Platform slab, yellow tactile edge, sunlit canopy roof, red pillars
    makeColoredGeo(new THREE.BoxGeometry(9.2, 0.84, 40), 0x9b9992, 0, 0.42, 0),
    makeColoredGeo(new THREE.BoxGeometry(0.35, 0.04, 40), 0xf2c714, 4.25, 0.86, 0),
    makeColoredGeo(new THREE.BoxGeometry(8.8, 0.22, 38), 0xb0b8c2, 0, 5.32, 0),
    makeColoredGeo(new THREE.CylinderGeometry(0.15, 0.15, 4.4, 7), 0xb8241e, 0, 3.04, -12),
    makeColoredGeo(new THREE.CylinderGeometry(0.15, 0.15, 4.4, 7), 0xb8241e, 0, 3.04, 12),
    // Platform bench (wooden seat + IR red backrest)
    makeColoredGeo(new THREE.BoxGeometry(0.62, 0.09, 2.2), 0x7c502b, 1.1, 1.30, -7),
    makeColoredGeo(new THREE.BoxGeometry(0.09, 0.48, 2.2), 0xb8241e, 0.8, 1.56, -7),
  ];
  if (includeStalls) {
    // Blue-tiled drinking water booth + IR orange/green tea stall
    parts.push(
      makeColoredGeo(new THREE.BoxGeometry(1.5, 1.85, 2.4), 0x2c8bc2, -2.2, 1.76, 6),
      makeColoredGeo(new THREE.BoxGeometry(1.7, 0.98, 2.7), 0xe05d22, -2.0, 1.33, -14),
      makeColoredGeo(new THREE.BoxGeometry(2.1, 0.18, 3.0), 0x227a3e, -2.0, 3.22, -14),
    );
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge station bay geometry');
  return merged;
}

function buildFobGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    makeColoredGeo(new THREE.BoxGeometry(19.0, 0.30, 2.6), 0x9b9992, -1.5, 7.25, 0),
    makeColoredGeo(new THREE.BoxGeometry(19.4, 0.16, 2.9), 0xb0b8c2, -1.5, 9.0, 0),
    makeColoredGeo(new THREE.BoxGeometry(19.0, 1.5, 0.16), 0x3c78b4, -1.5, 8.10, -1.22),
    makeColoredGeo(new THREE.BoxGeometry(19.0, 1.5, 0.16), 0x3c78b4, -1.5, 8.10, 1.22),
    makeColoredGeo(new THREE.BoxGeometry(2.1, 0.30, 9.4), 0x3c78b4, -7.6, 4.0, 5.2, 0.68, 0, 0),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge FOB geometry');
  return merged;
}

function buildBoardFrameGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    makeColoredGeo(new THREE.BoxGeometry(4.8, 2.0, 0.14), 0x2f353c, 0, 3.55, 0),
    makeColoredGeo(new THREE.BoxGeometry(0.14, 3.8, 0.14), 0x2f353c, -1.8, 1.9, 0),
    makeColoredGeo(new THREE.BoxGeometry(0.14, 3.8, 0.14), 0x2f353c, 1.8, 1.9, 0),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge station board frame');
  return merged;
}

function buildDoubleFaceBoardPlaneGeometry(): THREE.BufferGeometry {
  const front = new THREE.PlaneGeometry(4.6, 1.85).toNonIndexed();
  front.translate(0, 3.55, 0.085);
  const back = new THREE.PlaneGeometry(4.6, 1.85).toNonIndexed();
  back.rotateY(Math.PI);
  back.translate(0, 3.55, -0.085);
  const merged = mergeGeometries([front, back], false);
  front.dispose();
  back.dispose();
  if (!merged) throw new Error('Failed to merge station board planes');
  return merged;
}

function buildTreeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    makeColoredGeo(new THREE.CylinderGeometry(0.28, 0.38, 4.2, 6), 0x5c4028, 0, 2.1, 0),
    makeColoredGeo(new THREE.ConeGeometry(2.6, 5.2, 7), 0x376e2a, 0, 5.8, 0),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge tree geometry');
  return merged;
}

function buildSingleMastGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    makeColoredGeo(new THREE.BoxGeometry(0.24, 7.6, 0.24), 0x8c95a0, -2.65, 3.8, 0),
    makeColoredGeo(new THREE.BoxGeometry(2.85, 0.08, 0.08), 0x8c95a0, -1.22, 6.7, 0),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge single OHE mast');
  return merged;
}

function buildPortalMastGeometry(): THREE.BufferGeometry {
  const span = 4.725 * 4 + 3.2;
  const parts: THREE.BufferGeometry[] = [
    makeColoredGeo(new THREE.BoxGeometry(0.34, 8.2, 0.38), 0x8c95a0, -span / 2, 4.1, 0),
    makeColoredGeo(new THREE.BoxGeometry(0.34, 8.2, 0.38), 0x8c95a0, span / 2, 4.1, 0),
    makeColoredGeo(new THREE.BoxGeometry(span + 0.4, 0.56, 0.32), 0x8c95a0, 0, 7.65, 0),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge 4-line OHE portal');
  return merged;
}

/**
 * 500m recyclable chunk streamer covering all 6 biomes across 38.4 km with
 * vertex-colored merged InstancedMeshes to stay comfortably inside <=150 draw calls across all views.
 */
export class ChunkStreamer {
  private readonly parent: THREE.Group;
  private readonly assets: AssetLoader;
  private readonly origin: FloatingOrigin;
  private readonly chunks = new Map<number, ActiveChunk>();
  private readonly boardMats = new Map<string, THREE.MeshBasicMaterial>();

  // Shared geometries built once
  private readonly stationBaySimpleGeo = buildStationBayGeometry(false);
  private readonly stationBayFullGeo = buildStationBayGeometry(true);
  private readonly fobGeo = buildFobGeometry();
  private readonly boardFrameGeo = buildBoardFrameGeometry();
  private readonly boardPlanesGeo = buildDoubleFaceBoardPlaneGeometry();
  private readonly treeGeo = buildTreeGeometry();
  private readonly singleMastGeo = buildSingleMastGeometry();
  private readonly portalMastGeo = buildPortalMastGeometry();
  private readonly canopyLedGeo = new THREE.BoxGeometry(0.16, 0.05, 22);

  // Shared materials calibrated for bright daylight rendering WITHOUT an envMap
  private readonly vColorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.14 });
  private readonly railMat = new THREE.MeshStandardMaterial({ color: 0x8d96a1, metalness: 0.45, roughness: 0.38 });
  private readonly ballastMat = new THREE.MeshStandardMaterial({ color: 0x5c5750, roughness: 0.96, metalness: 0.0 });
  private readonly sleeperMat = new THREE.MeshStandardMaterial({ color: 0x9b9992, roughness: 0.92, metalness: 0.0 });
  private readonly wireMat = new THREE.MeshBasicMaterial({ color: 0x1a1d22 });
  private readonly tunnelMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.95, side: THREE.BackSide });
  private readonly bridgeSteelMat = new THREE.MeshStandardMaterial({ color: 0x627080, metalness: 0.25, roughness: 0.56 });
  private readonly waterMat = new THREE.MeshStandardMaterial({ color: 0x1d5b79, roughness: 0.18, metalness: 0.25 });
  private readonly canopyLedMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: new THREE.Color(0xfff1c9),
    emissiveIntensity: 0.3,
    roughness: 0.25,
  });

  private readonly buildingMats = [
    new THREE.MeshStandardMaterial({ color: 0xc2b39b, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0xb98b6d, roughness: 0.9 }),
  ];

  private readonly groundMats = {
    MEGA_JUNCTION: new THREE.MeshStandardMaterial({ color: 0x5d5a53, roughness: 0.95 }),
    SUBURBS: new THREE.MeshStandardMaterial({ color: 0x67655c, roughness: 0.94 }),
    RURAL_FIELDS: new THREE.MeshStandardMaterial({ color: 0x5f823a, roughness: 0.92 }),
    RIVER_BRIDGE: new THREE.MeshStandardMaterial({ color: 0x3b6070, roughness: 0.86 }),
    MOUNTAIN_GHAT: new THREE.MeshStandardMaterial({ color: 0x56524b, roughness: 0.95 }),
    LOCO_SHED: new THREE.MeshStandardMaterial({ color: 0x4f5359, roughness: 0.95 }),
  };

  private readonly signalMeshes = new Map<string, THREE.Group>();
  private readonly turnoutMeshes = new Map<string, THREE.Group>();
  private readonly lcMeshes = new Map<string, THREE.Group>();

  constructor(parent: THREE.Group, assets: AssetLoader, origin: FloatingOrigin) {
    this.parent = parent;
    this.assets = assets;
    this.origin = origin;
  }

  update(playerS: number, fogActive: boolean, snap: SimSnapshot): void {
    const rearDist = 600;
    const aheadDist = fogActive ? 850 : 1400;
    const minIdx = Math.max(0, Math.floor((playerS - rearDist) / CHUNK_SIZE_M));
    const maxIdx = Math.min(
      Math.ceil(ROUTE_TOTAL_LENGTH_M / CHUNK_SIZE_M),
      Math.floor((playerS + aheadDist) / CHUNK_SIZE_M),
    );

    const lowLight =
      snap.scenario.timeOfDay === 'NIGHT' || snap.scenario.timeOfDay === 'DUSK' || fogActive;
    this.canopyLedMat.emissiveIntensity = lowLight ? 2.4 : 0.25;

    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minIdx || idx > maxIdx) {
        this.parent.remove(chunk.group);
        this.chunks.delete(idx);
      }
    }

    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!this.chunks.has(idx)) {
        const chunk = this.buildChunk(idx);
        this.chunks.set(idx, chunk);
        this.parent.add(chunk.group);
      }
    }

    for (const chunk of this.chunks.values()) {
      const g = this.origin.toGpu(chunk.worldAnchor.x, chunk.worldAnchor.y, chunk.worldAnchor.z);
      chunk.group.position.set(g.x, g.y, g.z);
    }

    this.syncDynamicProps(snap);
  }

  private getStationBoardMaterial(st: StationDef): THREE.MeshBasicMaterial {
    const existing = this.boardMats.get(st.code);
    if (existing) return existing;

    const meta = STATION_TRILINGUAL[st.code] ?? { hi: st.name, bn: st.name, msl: 'MSL 20M' };
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ebbd0c';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#08080a';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 494, 238);
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 464, 208);

    ctx.fillStyle = '#050507';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = 'bold 42px "Noto Sans Devanagari", "Kohinoor Devanagari", "FreeSans", sans-serif';
    ctx.fillText(meta.hi, 256, 68);

    ctx.font = 'bold 38px "Liberation Sans", "DejaVu Sans", "FreeSans", sans-serif';
    ctx.fillText(st.name.toUpperCase(), 256, 128);

    ctx.font = 'bold 38px "Noto Sans Bengali", "Kohinoor Bangla", "FreeSans", sans-serif';
    ctx.fillText(meta.bn, 256, 184);

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${st.code}  ·  ${meta.msl}  ·  ${st.defaultStopPlatform}`, 256, 222);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    this.boardMats.set(st.code, mat);
    return mat;
  }

  private buildChunk(idx: number): ActiveChunk {
    const sStart = idx * CHUNK_SIZE_M;
    const sEnd = Math.min(ROUTE_TOTAL_LENGTH_M, sStart + CHUNK_SIZE_M);
    const sMid = (sStart + sEnd) * 0.5;
    const anchorPose = evaluateTrackPose(sMid, 'DN_MAIN');
    const anchor = { x: anchorPose.x, y: anchorPose.y, z: anchorPose.z };
    const biome = getBiomeAtS(sMid);

    const group = new THREE.Group();
    const toLocal = (wx: number, wy: number, wz: number) =>
      new THREE.Vector3(wx - anchor.x, wy - anchor.y, wz - anchor.z);

    // Ground terrain ribbon
    const groundGeo = new THREE.PlaneGeometry(180, CHUNK_SIZE_M + 8);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, this.groundMats[biome]);
    ground.rotation.y = anchorPose.yaw;
    ground.position.y = biome === 'RIVER_BRIDGE' ? -14.2 : -0.32;
    group.add(ground);

    if (biome === 'RIVER_BRIDGE') {
      const riverGeo = new THREE.PlaneGeometry(240, CHUNK_SIZE_M + 10);
      riverGeo.rotateX(-Math.PI / 2);
      const river = new THREE.Mesh(riverGeo, this.waterMat);
      river.position.y = -11.5;
      group.add(river);
    }

    const segStep = 25;
    const segCount = Math.max(1, Math.ceil((sEnd - sStart) / segStep));
    const tracks = getActiveTracksAtS(sMid);

    const dummy = new THREE.Object3D();
    const ballastGeo = new THREE.BoxGeometry(3.5, 0.28, segStep + 0.6);
    const railGeo = new THREE.BoxGeometry(0.08, 0.16, segStep + 0.6);
    const sleeperGeo = new THREE.BoxGeometry(2.55, 0.12, 0.24);
    const wireGeo = new THREE.BoxGeometry(0.03, 0.03, segStep + 0.6);

    const totalBallast = segCount * tracks.length;
    const instBallast = new THREE.InstancedMesh(ballastGeo, this.ballastMat, totalBallast);
    const instRails = new THREE.InstancedMesh(railGeo, this.railMat, totalBallast * 2);
    const instWires = new THREE.InstancedMesh(wireGeo, this.wireMat, totalBallast * 2);
    let bi = 0;
    let ri = 0;
    let wi = 0;

    const sleeperStep = 2.0;
    const sleepersPerTrack = Math.floor((sEnd - sStart) / sleeperStep);
    const instSleepers = new THREE.InstancedMesh(sleeperGeo, this.sleeperMat, sleepersPerTrack * tracks.length);
    let si = 0;

    for (const tid of tracks) {
      for (let i = 0; i < segCount; i++) {
        const s0 = sStart + i * segStep;
        const sm = s0 + segStep * 0.5;
        const p = evaluateTrackPose(sm, tid);
        const lp = toLocal(p.x, p.y, p.z);

        dummy.position.set(lp.x, lp.y - 0.18, lp.z);
        dummy.rotation.set(p.pitch, p.yaw, p.cantRoll);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instBallast.setMatrixAt(bi++, dummy.matrix);

        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);
        for (const side of [-RAIL_HALF_GAUGE, RAIL_HALF_GAUGE]) {
          dummy.position.set(lp.x + cosY * side, lp.y - 0.08, lp.z - sinY * side);
          dummy.rotation.set(p.pitch, p.yaw, p.cantRoll);
          dummy.updateMatrix();
          instRails.setMatrixAt(ri++, dummy.matrix);
        }

        const stag = getWireStaggerAt(sm);
        dummy.position.set(lp.x + cosY * stag, lp.y + 5.50, lp.z - sinY * stag);
        dummy.rotation.set(p.pitch, p.yaw, 0);
        dummy.updateMatrix();
        instWires.setMatrixAt(wi++, dummy.matrix);

        dummy.position.set(lp.x, lp.y + 6.45, lp.z);
        dummy.updateMatrix();
        instWires.setMatrixAt(wi++, dummy.matrix);
      }

      for (let sl = 0; sl < sleepersPerTrack; sl++) {
        const p = evaluateTrackPose(sStart + sl * sleeperStep, tid);
        const lp = toLocal(p.x, p.y, p.z);
        dummy.position.set(lp.x, lp.y - 0.14, lp.z);
        dummy.rotation.set(p.pitch, p.yaw, p.cantRoll);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instSleepers.setMatrixAt(si++, dummy.matrix);
      }
    }
    group.add(instBallast, instRails, instSleepers, instWires);

    // OHE Masts / Portals every 54 m (merged into 1 DC per chunk!)
    const mastPositions: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3 }> = [];
    for (let s = Math.ceil(sStart / 54) * 54; s < sEnd; s += 54) {
      const p = evaluateTrackPose(s, 'DN_MAIN');
      mastPositions.push({ p, lp: toLocal(p.x, p.y, p.z) });
    }
    if (mastPositions.length > 0) {
      const isWide = tracks.length >= 4;
      const masts = new THREE.InstancedMesh(
        isWide ? this.portalMastGeo : this.singleMastGeo,
        this.vColorMat,
        mastPositions.length,
      );
      mastPositions.forEach(({ p, lp }, mi) => {
        dummy.position.copy(lp);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        masts.setMatrixAt(mi, dummy.matrix);
      });
      group.add(masts);
    }

    // Neutral Section PTFE & Warning Boards
    for (const ns of DEFAULT_NEUTRAL_SECTIONS) {
      const boardPositions: Array<[number, string]> = [
        [ns.startS - 500, 'board_ns_500m.glb'],
        [ns.startS - 250, 'board_ns_250m.glb'],
        [ns.startS - 20, 'board_ns_open_dj.glb'],
        [ns.startS + 10, 'ohe_neutral_section.glb'],
        [ns.endS + 60, 'board_ns_close_dj.glb'],
      ];
      for (const [bs, assetName] of boardPositions) {
        if (bs >= sStart && bs < sEnd) {
          const p = evaluateTrackPose(bs, 'DN_MAIN');
          const m = this.assets.instantiate(assetName);
          m.position.copy(toLocal(p.x, p.y, p.z));
          m.rotation.y = p.yaw;
          group.add(m);
        }
      }
    }

    // Stations & Mega Junction kits: merged vertex-colored InstancedMeshes (~4 DC per station chunk!)
    const simpleBays: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3 }> = [];
    const fullBays: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3 }> = [];
    const allBays: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3 }> = [];
    const seenStations = new Set<string>();
    const boardPosList: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3; st: StationDef }> = [];

    for (const st of STATIONS) {
      if (st.sEnd < sStart || st.sStart > sEnd) continue;
      let biLocal = 0;
      for (let ps = Math.max(sStart, st.sStart); ps < Math.min(sEnd, st.sEnd); ps += 40) {
        const p = evaluateTrackPose(ps + 20, 'DN_MAIN', -7.2);
        const item = { p, lp: toLocal(p.x, p.y, p.z) };
        allBays.push(item);
        if (biLocal % 2 === 0) fullBays.push(item);
        else simpleBays.push(item);
        biLocal++;
      }
      const sMidSt = (st.sStart + st.sEnd) * 0.5;
      for (const bs of [st.sStart + 28, sMidSt, st.sEnd - 28]) {
        if (bs >= sStart && bs < sEnd) {
          const bp = evaluateTrackPose(bs, 'DN_MAIN', -5.4);
          boardPosList.push({ p: bp, lp: toLocal(bp.x, bp.y, bp.z), st });
        }
      }
      if (!seenStations.has(st.id) && sMidSt >= sStart && sMidSt < sEnd) {
        seenStations.add(st.id);
        const fp = evaluateTrackPose(sMidSt + 18, 'DN_MAIN', 0.2);
        const fob = new THREE.Mesh(this.fobGeo, this.vColorMat);
        fob.position.copy(toLocal(fp.x, fp.y, fp.z));
        fob.rotation.y = fp.yaw;
        group.add(fob);
      }
    }

    if (fullBays.length > 0) {
      const instFull = new THREE.InstancedMesh(this.stationBayFullGeo, this.vColorMat, fullBays.length);
      fullBays.forEach(({ p, lp }, i) => {
        dummy.position.copy(lp);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instFull.setMatrixAt(i, dummy.matrix);
      });
      group.add(instFull);
    }
    if (simpleBays.length > 0) {
      const instSimple = new THREE.InstancedMesh(this.stationBaySimpleGeo, this.vColorMat, simpleBays.length);
      simpleBays.forEach(({ p, lp }, i) => {
        dummy.position.copy(lp);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instSimple.setMatrixAt(i, dummy.matrix);
      });
      group.add(instSimple);
    }
    if (allBays.length > 0) {
      const ledStrips = new THREE.InstancedMesh(this.canopyLedGeo, this.canopyLedMat, allBays.length);
      allBays.forEach(({ p, lp }, i) => {
        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);
        dummy.position.set(lp.x + cosY * 2.1, lp.y + 5.08, lp.z - sinY * 2.1);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ledStrips.setMatrixAt(i, dummy.matrix);
      });
      group.add(ledStrips);
    }

    if (boardPosList.length > 0) {
      const frameInst = new THREE.InstancedMesh(this.boardFrameGeo, this.vColorMat, boardPosList.length);
      const planeInst = new THREE.InstancedMesh(
        this.boardPlanesGeo,
        this.getStationBoardMaterial(boardPosList[0].st),
        boardPosList.length,
      );
      boardPosList.forEach(({ p, lp }, idxB) => {
        dummy.position.copy(lp);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        frameInst.setMatrixAt(idxB, dummy.matrix);
        planeInst.setMatrixAt(idxB, dummy.matrix);
      });
      group.add(frameInst, planeInst);
    }

    if (biome === 'RIVER_BRIDGE') {
      const trussGeo = new THREE.BoxGeometry(0.45, 7.2, 48);
      const tCount = Math.ceil((sEnd - sStart) / 50);
      const instTruss = new THREE.InstancedMesh(trussGeo, this.bridgeSteelMat, tCount * 2);
      let ti = 0;
      for (let s = sStart; s < sEnd; s += 50) {
        const p = evaluateTrackPose(s + 25, 'DN_MAIN');
        const lp = toLocal(p.x, p.y, p.z);
        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);
        for (const sx of [-6.8, 3.6]) {
          dummy.position.set(lp.x + cosY * sx, lp.y + 3.2, lp.z - sinY * sx);
          dummy.rotation.set(p.pitch, p.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          instTruss.setMatrixAt(ti++, dummy.matrix);
        }
      }
      group.add(instTruss);
    }

    for (const [ta, tb] of getTunnelSpans()) {
      if (tb < sStart || ta > sEnd) continue;
      const t0 = Math.max(sStart, ta);
      const t1 = Math.min(sEnd, tb);
      const p = evaluateTrackPose((t0 + t1) * 0.5, 'DN_MAIN', -2.35);
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(6.8, 6.8, t1 - t0 + 2, 12, 1, true),
        this.tunnelMat,
      );
      cyl.rotation.x = Math.PI / 2;
      cyl.rotation.z = -p.yaw;
      cyl.position.copy(toLocal(p.x, p.y + 2.6, p.z));
      group.add(cyl);
    }

    if (biome === 'RURAL_FIELDS' || biome === 'MOUNTAIN_GHAT') {
      const count = 24;
      const trees = new THREE.InstancedMesh(this.treeGeo, this.vColorMat, count);
      for (let i = 0; i < count; i++) {
        const ts = sStart + ((i * 73 + idx * 19) % CHUNK_SIZE_M);
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (16 + ((i * 17) % 34));
        const p = evaluateTrackPose(ts, 'DN_MAIN', lat);
        dummy.position.copy(toLocal(p.x, p.y, p.z));
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trees.setMatrixAt(i, dummy.matrix);
      }
      group.add(trees);
    } else if (biome === 'SUBURBS' || biome === 'MEGA_JUNCTION' || biome === 'LOCO_SHED') {
      const count = 14;
      const bGeo = new THREE.BoxGeometry(10, 12, 14);
      const instB = new THREE.InstancedMesh(bGeo, this.buildingMats[idx % this.buildingMats.length], count);
      for (let i = 0; i < count; i++) {
        const bs = sStart + i * 35;
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (22 + ((i * 11) % 24));
        const hScale = biome === 'LOCO_SHED' ? 0.7 : 0.75 + ((i * 3) % 5) * 0.35;
        const p = evaluateTrackPose(bs, 'DN_MAIN', lat);
        const lp = toLocal(p.x, p.y, p.z);
        dummy.position.set(lp.x, lp.y + 6 * hScale - 0.5, lp.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, hScale, 1);
        dummy.updateMatrix();
        instB.setMatrixAt(i, dummy.matrix);
      }
      group.add(instB);
    }

    for (const lc of LEVEL_CROSSINGS) {
      if (lc.s >= sStart && lc.s < sEnd) {
        const p = evaluateTrackPose(lc.s, 'DN_MAIN');
        const g = this.assets.instantiate('lc_gate.glb', true);
        g.position.copy(toLocal(p.x, p.y, p.z));
        g.rotation.y = p.yaw;
        group.add(g);
        this.lcMeshes.set(lc.id, g);
      }
    }

    return { idx, group, worldAnchor: anchor };
  }

  private syncDynamicProps(snap: SimSnapshot): void {
    const nearMin = snap.physics.s - 200;
    const nearMax = snap.physics.s + 950;

    for (const sg of snap.signals) {
      let mesh = this.signalMeshes.get(sg.id);
      if (sg.s < nearMin || sg.s > nearMax) {
        if (mesh) {
          this.parent.remove(mesh);
          this.signalMeshes.delete(sg.id);
        }
        continue;
      }
      if (!mesh) {
        mesh = this.assets.instantiate('signal_macls_4a.glb', true);
        this.parent.add(mesh);
        this.signalMeshes.set(sg.id, mesh);
      }
      const p = evaluateTrackPose(sg.s, sg.trackId, -2.55);
      const gp = this.origin.toGpu(p.x, p.y, p.z);
      mesh.position.set(gp.x, gp.y, gp.z);
      mesh.rotation.y = p.yaw;

      // Hide unlit signal lenses (dark housing/sun hoods remain visible — saves ~7 DC per signal!)
      this.setLensState(mesh, 'Lens_R', sg.aspect === 'RED', 0xff1111, 3.5);
      this.setLensState(mesh, 'Lens_Y1', sg.aspect === 'YELLOW' || sg.aspect === 'DOUBLE_YELLOW', 0xffbb00, 3.2);
      this.setLensState(mesh, 'Lens_Y2', sg.aspect === 'DOUBLE_YELLOW', 0xffbb00, 3.2);
      this.setLensState(mesh, 'Lens_G', sg.aspect === 'GREEN', 0x00e676, 3.5);
      this.setLensState(mesh, 'Lens_C', sg.callingOnLit, 0xfacc15, 3.0);
      const fLeft = sg.feather === 'LEFT';
      const fRight = sg.feather === 'RIGHT';
      this.setLensState(mesh, 'Feather_L1', fLeft, 0xffffff, 2.8);
      this.setLensState(mesh, 'Feather_L2', fLeft, 0xffffff, 2.8);
      this.setLensState(mesh, 'Feather_R1', fRight, 0xffffff, 2.8);
      this.setLensState(mesh, 'Feather_R2', fRight, 0xffffff, 2.8);
    }

    for (const t of snap.turnouts) {
      let mesh = this.turnoutMeshes.get(t.id);
      if (t.s < nearMin || t.s > nearMax) {
        if (mesh) {
          this.parent.remove(mesh);
          this.turnoutMeshes.delete(t.id);
        }
        continue;
      }
      if (!mesh) {
        mesh = this.assets.instantiate(t.ratio === '1:8.5' ? 'turnout_1in85.glb' : 'turnout_1in12.glb');
        this.parent.add(mesh);
        this.turnoutMeshes.set(t.id, mesh);
      }
      const p = evaluateTrackPose(t.s, 'DN_MAIN');
      const gp = this.origin.toGpu(p.x, p.y, p.z);
      mesh.position.set(gp.x, gp.y, gp.z);
      mesh.rotation.y = p.yaw;
      const bladeL = mesh.getObjectByName('Blade_L');
      const bladeR = mesh.getObjectByName('Blade_R');
      if (bladeL) bladeL.rotation.y = t.bladeAnim * 0.05;
      if (bladeR) bladeR.rotation.y = t.bladeAnim * 0.05;
    }

    for (const [lcId, closed] of Object.entries(snap.lcGateClosedRatio)) {
      const g = this.lcMeshes.get(lcId);
      if (!g) continue;
      const angle = (1 - closed) * (Math.PI * 0.44);
      const gl = g.getObjectByName('LC_Gate_L');
      const gr = g.getObjectByName('LC_Gate_R');
      if (gl) gl.rotation.z = angle;
      if (gr) gr.rotation.z = -angle;
      const strobe = g.getObjectByName('Strobe_Lamp');
      if (strobe instanceof THREE.Mesh && strobe.material instanceof THREE.MeshStandardMaterial) {
        const blink = closed > 0.05 && Math.floor(snap.timeSec * 4) % 2 === 0;
        strobe.material.emissive.setHex(blink ? 0xff1111 : 0x260404);
        strobe.material.emissiveIntensity = blink ? 4.5 : 0.2;
      }
    }
  }

  private setLensState(root: THREE.Object3D, name: string, lit: boolean, colorHex: number, intensity: number): void {
    const obj = root.getObjectByName(name);
    if (!obj) return;
    obj.visible = lit;
    if (!lit) return;
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.emissive.setHex(colorHex);
        child.material.emissiveIntensity = intensity;
      }
    });
  }
}
