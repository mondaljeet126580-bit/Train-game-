import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetManifest } from './assetManifest';

// Animated, pivoted, or runtime-swapped nodes that must never be merged into static geometry.
// Note: LED_Tube_*, Dial_Face_*, Coach_Board_*, Coach_Num_*, Switch_*, Button_*, Cab_Door_Exit, and
// Marker_G/A are intentionally allowed to merge by material to hit the mobile <=150 DC budget
// while staying swappable by material name (all locked names remain intact inside the .glb files).
const PROTECTED_NAME_RE =
  /^(Wheel_|Bogie_|Panto_|Door_|Fan_|Lever_|Valve_|Needle_|Lamp_VCD|Lamp_DJ|Lamp_LSSlip|Lamp_Panto|Lens_|Feather_L|Feather_R|Blade_|LC_Gate_|ACP_|Tail_Lamp_Mesh|LV_Board|Screen_DDU|Arm_|Flag_|Torch_Mesh|Wiper_|Shell_Upper|Cab_Glass|Cab_Fan|HotAxle_Emitter_|Headlight_Twin_|Marker_L|Marker_R|Flasher_|Station_Board|Crew_|Strobe_Lamp)/;

function hasProtectedAncestor(obj: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== stopAt) {
    if (PROTECTED_NAME_RE.test(cur.name)) return true;
    cur = cur.parent;
  }
  return false;
}

/**
 * Merges static non-animated child Meshes under `container` grouped by material UUID + attribute layout.
 * Slashes draw calls dramatically (e.g., 150 coach/cab/LC meshes -> ~8 draw calls) while
 * leaving every animated/pivoted node completely intact.
 */
function mergeStaticContainer(container: THREE.Object3D, recursive = false): void {
  container.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(container.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const toRemove: THREE.Mesh[] = [];

  container.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (Array.isArray(child.material)) return;
    if (!recursive && child.parent !== container) return;
    if (child === container) return;
    if (PROTECTED_NAME_RE.test(child.name)) return;
    if (hasProtectedAncestor(child, container)) return;

    const geo = child.geometry.clone();
    const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, child.matrixWorld);
    geo.applyMatrix4(relMat);
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    const attrSig = Object.keys(nonIdx.attributes).sort().join(',');
    const key = `${child.material.uuid}|${attrSig}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat: child.material, geos: [] };
      buckets.set(key, bucket);
    }
    bucket.geos.push(nonIdx);
    toRemove.push(child);
  });

  if (toRemove.length <= 1) return;

  const built: THREE.Mesh[] = [];
  let canCommit = true;
  for (const { mat, geos } of buckets.values()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    if (!merged) {
      canCommit = false;
      break;
    }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = `Merged_${mat.name || 'Static'}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    built.push(mesh);
  }
  if (!canCommit) return;

  for (const m of toRemove) {
    m.parent?.remove(m);
  }
  for (const mesh of built) {
    container.add(mesh);
  }
}

export class AssetLoader {
  private readonly loader: GLTFLoader;
  private readonly cache = new Map<string, THREE.Group>();
  private manifest: AssetManifest | null = null;
  private readonly baseUrl = './assets/models/';

  constructor() {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  async loadManifest(): Promise<AssetManifest | null> {
    if (this.manifest) return this.manifest;
    try {
      const res = await fetch(`${this.baseUrl}manifest.json`);
      if (!res.ok) return null;
      this.manifest = (await res.json()) as AssetManifest;
      return this.manifest;
    } catch {
      return null;
    }
  }

  getSourceLabel(): string {
    return this.manifest?.source ?? 'procedural';
  }

  async loadTemplate(filename: string): Promise<THREE.Group> {
    const existing = this.cache.get(filename);
    if (existing) return existing;

    const gltf = await this.loader.loadAsync(`${this.baseUrl}${filename}`);
    const scene = gltf.scene;
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial && mat.transparent) {
            mat.depthWrite = false;
          }
        }
      }
    });
    scene.updateMatrixWorld(true);

    // Safe draw-call batching inside static sub-containers (preserves all animated pivots!)
    const shell = scene.getObjectByName('Shell_Ext');
    const interior = scene.getObjectByName('Interior_Group');
    const body = scene.getObjectByName('Body');
    const cabRoot = scene.getObjectByName('Cab_Root');
    const deskMain = scene.getObjectByName('Desk_Main');
    const root = scene.getObjectByName('Root');

    if (shell) mergeStaticContainer(shell, false);
    if (interior) mergeStaticContainer(interior, false);
    if (body) mergeStaticContainer(body, true);
    if (cabRoot) mergeStaticContainer(cabRoot, false);
    // Merge static switches/dials/bezels/buttons recursively inside Desk_Main (protects Lever/Valve/Needle/Screen/Lamps)
    if (deskMain) mergeStaticContainer(deskMain, true);

    if (root && !shell && !body && !cabRoot && filename !== 'obstacle_pack.glb') {
      mergeStaticContainer(root, true);
    }

    // Collapse static meshes inside articulated pivots (wheelsets, fans, gangways, doors, wipers, crew, LC booms)
    scene.traverse((node) => {
      if (
        /^(Wheel_|Fan_|LowerArm|UpperArm|CollectorHead|Insulators|Bogie_|LC_Gate_|Gangway_|Door_|Cab_Fan|Wiper_|Crew_LP|Crew_ALP)/.test(
          node.name,
        )
      ) {
        mergeStaticContainer(node, false);
      }
    });

    this.cache.set(filename, scene);
    return scene;
  }

  async preloadCore(): Promise<void> {
    const files = [
      'wap7_lod0.glb',
      'wap7_lod1.glb',
      'wap7_lod2.glb',
      'wap7_cab.glb',
      'wdg4_lod0.glb',
      'emu_lod0.glb',
      'lhb_sl.glb',
      'lhb_3a.glb',
      'lhb_gs.glb',
      'lhb_slr.glb',
      'ohe_mast_single.glb',
      'ohe_portal_4line.glb',
      'ohe_neutral_section.glb',
      'board_ns_500m.glb',
      'board_ns_250m.glb',
      'board_ns_open_dj.glb',
      'board_ns_close_dj.glb',
      'turnout_1in85.glb',
      'turnout_1in12.glb',
      'signal_macls_4a.glb',
      'signal_shunt.glb',
      'station_mega_kit.glb',
      'lc_gate.glb',
      'obstacle_pack.glb',
      'staff_sm.glb',
    ];
    await this.loadManifest();
    await Promise.all(files.map((f) => this.loadTemplate(f)));
  }

  instantiate(filename: string, cloneMaterials = false): THREE.Group {
    const template = this.cache.get(filename);
    if (!template) {
      throw new Error(`Asset not preloaded: ${filename}`);
    }
    const clone = template.clone(true);
    if (cloneMaterials) {
      clone.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.material = Array.isArray(obj.material)
            ? obj.material.map((m) => m.clone())
            : obj.material.clone();
        }
      });
    }
    return clone;
  }
}
