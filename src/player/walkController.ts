import * as THREE from 'three';

export interface WalkInput {
  moveX: number; // -1..1 strafe
  moveZ: number; // -1..1 forward/back
  lookYawDelta: number;
  lookPitchDelta: number;
}

/**
 * Zero-jitter coach-local First-Person controller parented directly inside
 * occupied vehicle Group (`-1` = loco cab, `0..N-1` = passenger coaches).
 * Even at 130 km/h across curves and origin shifts, player and coach share
 * the exact same matrixWorld -> zero floating-point jitter or wall clipping.
 */
export class WalkController {
  public occupiedVehicleIdx = -1; // -1 = Loco Cab, 0..N-1 = LHB Coach index
  public localPos = new THREE.Vector3(0, 2.86, -0.3);
  public yaw = 0;
  public pitch = 0;
  public sitting = false;
  public coachLabel = 'WAP-7 Cab';

  private readonly keys = new Set<string>();
  private readonly eyeHeightLhb = 2.94; // 1.32m floor + 1.62m eye
  private readonly eyeHeightCab = 2.82;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
    }
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  enterWalkModeFromCab(): void {
    this.occupiedVehicleIdx = 0; // Start entering Coach #1 front vestibule
    this.localPos.set(0, this.eyeHeightLhb, -10.8);
    this.yaw = Math.PI; // looking down the coach aisle toward +Z
    this.pitch = -0.05;
    this.sitting = false;
    this.updateLabel();
  }

  returnToCab(): void {
    this.occupiedVehicleIdx = -1;
    this.localPos.set(-0.72, this.eyeHeightCab, -0.1);
    this.yaw = 0;
    this.pitch = -0.06;
    this.sitting = false;
    this.coachLabel = 'Loco Cab';
  }

  toggleSitOnBerth(): void {
    this.sitting = !this.sitting;
    if (this.sitting) {
      this.localPos.x = 1.02;
      this.localPos.y = 2.38; // seated eye height looking out window
      this.yaw = -Math.PI / 2;
    } else {
      this.localPos.x = 0.0;
      this.localPos.y = this.eyeHeightLhb;
    }
  }

  step(
    input: WalkInput,
    coachCount: number,
    dt: number,
    onCoachChanged?: (newIdx: number) => void,
  ): void {
    this.yaw -= input.lookYawDelta;
    this.pitch = Math.max(-0.95, Math.min(0.95, this.pitch - input.lookPitchDelta));

    if (this.sitting) {
      if (Math.abs(input.moveZ) > 0.3 || this.keys.has('KeyW') || this.keys.has('KeyS')) {
        this.sitting = false;
        this.localPos.x = 0;
        this.localPos.y = this.eyeHeightLhb;
      } else {
        return;
      }
    }

    let kx = input.moveX;
    let kz = input.moveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;

    const mag = Math.hypot(kx, kz);
    if (mag > 0.01) {
      const norm = Math.min(1, mag) * 2.8 * dt;
      const nx = kx / mag;
      const nz = kz / mag;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      this.localPos.x += (nx * cosY + nz * sinY) * norm;
      this.localPos.z += (-nx * sinY + nz * cosY) * norm;
    }

    // Clamp to aisle width & handle seamless gangway transitions
    this.localPos.x = Math.max(-0.52, Math.min(0.52, this.localPos.x));
    this.localPos.y = this.occupiedVehicleIdx < 0 ? this.eyeHeightCab : this.eyeHeightLhb;

    const halfCoach = 11.77;
    if (this.occupiedVehicleIdx >= 0) {
      if (this.localPos.z < -halfCoach) {
        if (this.occupiedVehicleIdx > 0) {
          this.occupiedVehicleIdx--;
          this.localPos.z = halfCoach - 0.35;
          this.updateLabel();
          onCoachChanged?.(this.occupiedVehicleIdx);
        } else {
          // Walked into the front gangway back to Loco Cab!
          this.returnToCab();
          onCoachChanged?.(-1);
        }
      } else if (this.localPos.z > halfCoach) {
        if (this.occupiedVehicleIdx < coachCount - 1) {
          this.occupiedVehicleIdx++;
          this.localPos.z = -halfCoach + 0.35;
          this.updateLabel();
          onCoachChanged?.(this.occupiedVehicleIdx);
        } else {
          this.localPos.z = halfCoach - 0.18;
        }
      }
    }
  }

  applyToCamera(cam: THREE.PerspectiveCamera, coachGroups: THREE.Group[], locoGroup: THREE.Group): void {
    const host =
      this.occupiedVehicleIdx >= 0 && coachGroups[this.occupiedVehicleIdx]
        ? coachGroups[this.occupiedVehicleIdx]
        : locoGroup;

    if (cam.parent !== host) {
      host.add(cam);
    }
    cam.position.copy(this.localPos);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch, this.yaw, 0);
  }

  private updateLabel(): void {
    this.coachLabel =
      this.occupiedVehicleIdx < 0 ? 'Loco Cab' : `Coach #${this.occupiedVehicleIdx + 1}`;
  }
}
