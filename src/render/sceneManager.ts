import * as THREE from 'three';
import type { QualityPreset } from '@sim/types';

export interface PerfStats {
  fps: number;
  triangles: number;
  drawCalls: number;
  pixelRatio: number;
}

/**
 * WebGL2 renderer tuned for MediaTek Dimensity 6020 / Mali-G57 MC2 (30-60 FPS).
 * Includes adaptive pixel-ratio scaling to keep frame pacing smooth under load.
 */
export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly worldRoot: THREE.Group;
  public quality: QualityPreset = 'AUTO';

  private frameTimes: number[] = [];
  private activePixelRatio = 1.0;
  private lastAdaptMs = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = false; // Zero shadow-map overhead on Mali-G57 by default

    this.activePixelRatio = Math.min(1.25, window.devicePixelRatio || 1);
    this.resize();
  }

  setQuality(q: QualityPreset): void {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    if (q === 'LOW') this.activePixelRatio = Math.min(0.85, dpr);
    else if (q === 'MEDIUM') this.activePixelRatio = Math.min(1.0, dpr);
    else if (q === 'HIGH') this.activePixelRatio = Math.min(1.5, dpr);
    else this.activePixelRatio = Math.min(1.25, dpr);
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(this.activePixelRatio);
    this.renderer.setSize(w, h, false);
  }

  render(camera: THREE.PerspectiveCamera, dtSec: number): PerfStats {
    this.renderer.render(this.scene, camera);

    this.frameTimes.push(dtSec);
    if (this.frameTimes.length > 45) this.frameTimes.shift();
    const avgDt = this.frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, this.frameTimes.length);
    const fps = avgDt > 0 ? Math.min(120, Math.round(1 / avgDt)) : 60;

    // Adaptive scaler in AUTO mode
    const now = performance.now();
    if (this.quality === 'AUTO' && now - this.lastAdaptMs > 2500 && this.frameTimes.length >= 30) {
      this.lastAdaptMs = now;
      if (fps < 28 && this.activePixelRatio > 0.78) {
        this.activePixelRatio = Math.max(0.75, this.activePixelRatio - 0.12);
        this.resize();
      } else if (fps > 54 && this.activePixelRatio < Math.min(1.25, window.devicePixelRatio || 1)) {
        this.activePixelRatio = Math.min(1.25, this.activePixelRatio + 0.08);
        this.resize();
      }
    }

    return {
      fps,
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      pixelRatio: Number(this.activePixelRatio.toFixed(2)),
    };
  }
}
