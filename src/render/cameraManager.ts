import * as THREE from 'three';
import type { CameraMode } from '@sim/types';
import type { WalkController } from '@player/walkController';

/**
 * Manages all 5 camera modes:
 *   CAB        — seated LP inside locomotive cab
 *   WALK       — zero-jitter coach-local FPS walking
 *   EXTERIOR   — touch-orbit chase camera around train
 *   TRACKSIDE  — railfan panning camera ahead of loco
 *   OVERHEAD   — tactical junction / signal / AI bird's-eye view
 */
export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'CAB';
  public orbitYaw = 0.55;
  public orbitPitch = 0.25;
  public orbitDist = 26;

  private readonly tracksideAnchor = new THREE.Vector3();
  private tracksideReady = false;
  private worldParent: THREE.Scene;

  constructor(scene: THREE.Scene, aspect: number) {
    this.worldParent = scene;
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.12, 1800);
    scene.add(this.camera);
  }

  setMode(mode: CameraMode, walkCtrl: WalkController): void {
    this.mode = mode;
    if (mode === 'WALK') {
      walkCtrl.enterWalkModeFromCab();
    } else if (mode === 'CAB') {
      walkCtrl.returnToCab();
    } else if (mode === 'TRACKSIDE') {
      this.tracksideReady = false;
    }
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  update(
    locoGroup: THREE.Group,
    coachGroups: THREE.Group[],
    walkCtrl: WalkController,
    passbyShake: number,
  ): void {
    if (this.mode === 'CAB') {
      if (this.camera.parent !== locoGroup) locoGroup.add(this.camera);
      this.camera.position.set(
        -0.55 + Math.sin(performance.now() * 0.04) * passbyShake * 0.03,
        3.02,
        -8.28,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(-0.08, 0, 0);
      return;
    }

    if (this.mode === 'WALK') {
      walkCtrl.applyToCamera(this.camera, coachGroups, locoGroup);
      return;
    }

    if (this.camera.parent !== this.worldParent) {
      this.worldParent.add(this.camera);
    }

    const locoWorld = new THREE.Vector3();
    locoGroup.getWorldPosition(locoWorld);

    if (this.mode === 'EXTERIOR') {
      const h = Math.sin(this.orbitPitch) * this.orbitDist;
      const r = Math.cos(this.orbitPitch) * this.orbitDist;
      const y = locoGroup.rotation.y + this.orbitYaw;
      this.camera.position.set(
        locoWorld.x + Math.sin(y) * r,
        locoWorld.y + 3.8 + h,
        locoWorld.z + Math.cos(y) * r,
      );
      this.camera.lookAt(locoWorld.x, locoWorld.y + 2.4, locoWorld.z);
    } else if (this.mode === 'TRACKSIDE') {
      const dist = this.tracksideAnchor.distanceTo(locoWorld);
      if (!this.tracksideReady || dist > 150) {
        const fwd = new THREE.Vector3(0, 0, -1).applyEuler(locoGroup.rotation);
        const right = new THREE.Vector3(1, 0, 0).applyEuler(locoGroup.rotation);
        this.tracksideAnchor
          .copy(locoWorld)
          .addScaledVector(fwd, 72)
          .addScaledVector(right, 11);
        this.tracksideAnchor.y += 2.6;
        this.tracksideReady = true;
      }
      this.camera.position.copy(this.tracksideAnchor);
      this.camera.lookAt(locoWorld.x, locoWorld.y + 2.5, locoWorld.z);
    } else if (this.mode === 'OVERHEAD') {
      this.camera.position.set(locoWorld.x + 18, locoWorld.y + 72, locoWorld.z + 42);
      this.camera.lookAt(locoWorld.x, locoWorld.y + 1.0, locoWorld.z - 28);
    }
  }
}
