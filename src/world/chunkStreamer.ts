import * as THREE from 'three';
import type { AssetLoader } from '@assets/assetLoader';
import type { FloatingOrigin } from './floatingOrigin';
import { getActiveTracksAtS, getBiomeAtS, LEVEL_CROSSINGS, STATIONS } from './routeData';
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

/**
 * 500m recyclable chunk streamer covering all 6 biomes across 38.4 km with
 * InstancedMesh sleepers/trees/masts to stay well inside <=150 draw calls.
 */
export class ChunkStreamer {
  private readonly parent: THREE.Group;
  private readonly assets: AssetLoader;
  private readonly origin: FloatingOrigin;
  private readonly chunks = new Map<number, ActiveChunk>();

  // Shared materials (minimizing draw calls & Mali-G57 shader compiles)
  private readonly railMat = new THREE.MeshStandardMaterial({ color: 0x8b939d, metalness: 0.85, roughness: 0.28 });
  private readonly ballastMat = new THREE.MeshStandardMaterial({ color: 0x5c5750, roughness: 0.96, metalness: 0.0 });
  private readonly sleeperMat = new THREE.MeshStandardMaterial({ color: 0x8e8d87, roughness: 0.92, metalness: 0.0 });
  private readonly wireMat = new THREE.MeshBasicMaterial({ color: 0x1a1d22 });
  private readonly tunnelMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.95, side: THREE.BackSide });
  private readonly bridgeSteelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.65, roughness: 0.48 });
  private readonly waterMat = new THREE.MeshStandardMaterial({ color: 0x1d5b79, roughness: 0.18, metalness: 0.35 });
  private readonly treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3622, roughness: 0.9 });
  private readonly treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x2f5e24, roughness: 0.85 });
  private readonly buildingMats = [
    new THREE.MeshStandardMaterial({ color: 0xc2b39b, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0xb98b6d, roughness: 0.9 }),
  ];

  private readonly groundMats = {
    MEGA_JUNCTION: new THREE.MeshStandardMaterial({ color: 0x55524d, roughness: 0.95 }),
    SUBURBS: new THREE.MeshStandardMaterial({ color: 0x626058, roughness: 0.94 }),
    RURAL_FIELDS: new THREE.MeshStandardMaterial({ color: 0x5b7a38, roughness: 0.92 }),
    RIVER_BRIDGE: new THREE.MeshStandardMaterial({ color: 0x3b6070, roughness: 0.86 }),
    MOUNTAIN_GHAT: new THREE.MeshStandardMaterial({ color: 0x4f4c45, roughness: 0.95 }),
    LOCO_SHED: new THREE.MeshStandardMaterial({ color: 0x484b50, roughness: 0.95 }),
  };

  // Dynamic signal / turnout / LC gate handles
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

    // Unload stale chunks cleanly
    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minIdx || idx > maxIdx) {
        this.parent.remove(chunk.group);
        this.chunks.delete(idx);
      }
    }

    // Load missing chunks
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!this.chunks.has(idx)) {
        const chunk = this.buildChunk(idx);
        this.chunks.set(idx, chunk);
        this.parent.add(chunk.group);
      }
    }

    // Re-position active chunks relative to Floating Origin
    for (const chunk of this.chunks.values()) {
      const g = this.origin.toGpu(chunk.worldAnchor.x, chunk.worldAnchor.y, chunk.worldAnchor.z);
      chunk.group.position.set(g.x, g.y, g.z);
    }

    // Animate signals, turnouts, and LC gates live
    this.syncDynamicProps(snap);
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

    // Build tracks, ballast, sleepers & OHE wires (segment step = 25 m for curves)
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

    // Sleepers every 2.0 m visually (saves mobile instances while crisp at speed)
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
        dummy.updateMatrix();
        instBallast.setMatrixAt(bi++, dummy.matrix);

        // Left & Right rails
        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);
        for (const side of [-RAIL_HALF_GAUGE, RAIL_HALF_GAUGE]) {
          dummy.position.set(lp.x + cosY * side, lp.y - 0.08, lp.z - sinY * side);
          dummy.rotation.set(p.pitch, p.yaw, p.cantRoll);
          dummy.updateMatrix();
          instRails.setMatrixAt(ri++, dummy.matrix);
        }

        // OHE Contact & Catenary messenger wires with ±0.20 m zigzag stagger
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
        dummy.updateMatrix();
        instSleepers.setMatrixAt(si++, dummy.matrix);
      }
    }
    group.add(instBallast, instRails, instSleepers, instWires);

    // OHE Masts / Portals every 54 m (InstancedMesh = ~2 draw calls per chunk!)
    const mastPositions: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3 }> = [];
    for (let s = Math.ceil(sStart / 54) * 54; s < sEnd; s += 54) {
      const p = evaluateTrackPose(s, 'DN_MAIN');
      mastPositions.push({ p, lp: toLocal(p.x, p.y, p.z) });
    }
    if (mastPositions.length > 0) {
      const isWide = tracks.length >= 4;
      const colGeo = new THREE.BoxGeometry(isWide ? 0.34 : 0.24, isWide ? 8.2 : 7.6, isWide ? 0.38 : 0.24);
      const colMat = this.railMat;
      if (isWide) {
        const span = 4.725 * 4 + 3.2;
        const legs = new THREE.InstancedMesh(colGeo, colMat, mastPositions.length * 2);
        const booms = new THREE.InstancedMesh(new THREE.BoxGeometry(span + 0.4, 0.56, 0.32), colMat, mastPositions.length);
        mastPositions.forEach(({ p, lp }, mi) => {
          const cosY = Math.cos(p.yaw);
          const sinY = Math.sin(p.yaw);
          for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
            const sx = sideIdx === 0 ? -span / 2 : span / 2;
            dummy.position.set(lp.x + cosY * sx, lp.y + 4.1, lp.z - sinY * sx);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.updateMatrix();
            legs.setMatrixAt(mi * 2 + sideIdx, dummy.matrix);
          }
          dummy.position.set(lp.x, lp.y + 7.65, lp.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.updateMatrix();
          booms.setMatrixAt(mi, dummy.matrix);
        });
        group.add(legs, booms);
      } else {
        const cols = new THREE.InstancedMesh(colGeo, colMat, mastPositions.length);
        const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(2.85, 0.08, 0.08), colMat, mastPositions.length);
        mastPositions.forEach(({ p, lp }, mi) => {
          const cosY = Math.cos(p.yaw);
          const sinY = Math.sin(p.yaw);
          dummy.position.set(lp.x + cosY * -2.65, lp.y + 3.8, lp.z - sinY * -2.65);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.updateMatrix();
          cols.setMatrixAt(mi, dummy.matrix);
          dummy.position.set(lp.x + cosY * -1.22, lp.y + 6.7, lp.z - sinY * -1.22);
          dummy.updateMatrix();
          arms.setMatrixAt(mi, dummy.matrix);
        });
        group.add(cols, arms);
      }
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

    // Stations & Mega Junction kits (InstancedMesh = 3 DC per chunk!)
    const stBays: Array<{ p: ReturnType<typeof evaluateTrackPose>; lp: THREE.Vector3 }> = [];
    for (const st of STATIONS) {
      if (st.sEnd < sStart || st.sStart > sEnd) continue;
      for (let ps = Math.max(sStart, st.sStart); ps < Math.min(sEnd, st.sEnd); ps += 40) {
        const p = evaluateTrackPose(ps + 20, 'DN_MAIN', -7.2);
        stBays.push({ p, lp: toLocal(p.x, p.y, p.z) });
      }
    }
    if (stBays.length > 0) {
      const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(9.2, 0.84, 40), this.sleeperMat, stBays.length);
      const stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.04, 40), new THREE.MeshStandardMaterial({ color: 0xf2c714, roughness: 0.45 }), stBays.length);
      const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(8.8, 0.22, 38), this.railMat, stBays.length);
      stBays.forEach(({ p, lp }, si2) => {
        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);
        dummy.position.set(lp.x, lp.y + 0.42, lp.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slabs.setMatrixAt(si2, dummy.matrix);
        dummy.position.set(lp.x + cosY * 4.25, lp.y + 0.86, lp.z - sinY * 4.25);
        dummy.updateMatrix();
        stripes.setMatrixAt(si2, dummy.matrix);
        dummy.position.set(lp.x, lp.y + 5.32, lp.z);
        dummy.updateMatrix();
        roofs.setMatrixAt(si2, dummy.matrix);
      });
      group.add(slabs, stripes, roofs);
    }

    // Steel River Bridge Pratt trusses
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
          dummy.updateMatrix();
          instTruss.setMatrixAt(ti++, dummy.matrix);
        }
      }
      group.add(instTruss);
    }

    // Ghat Horseshoe Tunnels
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

    // Biome scenery: Trees (Rural/Ghat) or Buildings (Suburbs/Mega Junction/Loco Shed)
    if (biome === 'RURAL_FIELDS' || biome === 'MOUNTAIN_GHAT') {
      const count = 24;
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.38, 4.2, 6);
      const leafGeo = new THREE.ConeGeometry(2.6, 5.2, 7);
      const trunks = new THREE.InstancedMesh(trunkGeo, this.treeTrunkMat, count);
      const leaves = new THREE.InstancedMesh(leafGeo, this.treeLeafMat, count);
      for (let i = 0; i < count; i++) {
        const ts = sStart + ((i * 73 + idx * 19) % CHUNK_SIZE_M);
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (16 + ((i * 17) % 34));
        const p = evaluateTrackPose(ts, 'DN_MAIN', lat);
        const lp = toLocal(p.x, p.y, p.z);
        dummy.position.set(lp.x, lp.y + 2.1, lp.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(lp.x, lp.y + 5.8, lp.z);
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
      }
      group.add(trunks, leaves);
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

    // Level Crossing gates inside chunk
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
    // Place/update MACLS signals near camera
    const nearMin = snap.physics.s - 350;
    const nearMax = snap.physics.s + 1250;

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
      // Left-hand side mounting (-2.4 m from track center)
      const p = evaluateTrackPose(sg.s, sg.trackId, -2.55);
      const gp = this.origin.toGpu(p.x, p.y, p.z);
      mesh.position.set(gp.x, gp.y, gp.z);
      mesh.rotation.y = p.yaw;

      this.setLensEmissive(mesh, 'Lens_R', sg.aspect === 'RED' ? 0xff1111 : 0x110505, sg.aspect === 'RED' ? 3.5 : 0);
      this.setLensEmissive(mesh, 'Lens_Y1', sg.aspect === 'YELLOW' || sg.aspect === 'DOUBLE_YELLOW' ? 0xffbb00 : 0x151002, sg.aspect === 'YELLOW' || sg.aspect === 'DOUBLE_YELLOW' ? 3.2 : 0);
      this.setLensEmissive(mesh, 'Lens_Y2', sg.aspect === 'DOUBLE_YELLOW' ? 0xffbb00 : 0x151002, sg.aspect === 'DOUBLE_YELLOW' ? 3.2 : 0);
      this.setLensEmissive(mesh, 'Lens_G', sg.aspect === 'GREEN' ? 0x00e676 : 0x03180c, sg.aspect === 'GREEN' ? 3.5 : 0);
      this.setLensEmissive(mesh, 'Lens_C', sg.callingOnLit ? 0xfacc15 : 0x101010, sg.callingOnLit ? 3.0 : 0);
      const fLeft = sg.feather === 'LEFT';
      const fRight = sg.feather === 'RIGHT';
      this.setLensEmissive(mesh, 'Feather_L1', fLeft ? 0xffffff : 0x111111, fLeft ? 2.8 : 0);
      this.setLensEmissive(mesh, 'Feather_L2', fLeft ? 0xffffff : 0x111111, fLeft ? 2.8 : 0);
      this.setLensEmissive(mesh, 'Feather_R1', fRight ? 0xffffff : 0x111111, fRight ? 2.8 : 0);
      this.setLensEmissive(mesh, 'Feather_R2', fRight ? 0xffffff : 0x111111, fRight ? 2.8 : 0);
    }

    // Animated switch-blade turnouts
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

    // Animate LC gate booms
    for (const [lcId, closed] of Object.entries(snap.lcGateClosedRatio)) {
      const g = this.lcMeshes.get(lcId);
      if (!g) continue;
      const angle = (1 - closed) * (Math.PI * 0.44);
      const gl = g.getObjectByName('LC_Gate_L');
      const gr = g.getObjectByName('LC_Gate_R');
      if (gl) gl.rotation.z = angle;
      if (gr) gr.rotation.z = -angle;
    }
  }

  private setLensEmissive(root: THREE.Object3D, name: string, colorHex: number, intensity: number): void {
    const obj = root.getObjectByName(name);
    if (!obj) return;
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.emissive.setHex(colorHex);
        child.material.emissiveIntensity = intensity;
      }
    });
  }
}
