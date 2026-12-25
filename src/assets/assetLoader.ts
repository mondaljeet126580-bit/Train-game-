import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { AssetManifest } from './assetManifest';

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
