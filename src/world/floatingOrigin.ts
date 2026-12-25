export interface OriginVec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * 64-bit floating-origin manager.
 * Keeps GPU Float32 vertex coordinates tightly bounded around (0,0,0) even at
 * 38.4+ km so rails, sleepers, cab needles, and coaches exhibit zero float jitter.
 */
export class FloatingOrigin {
  public origin: OriginVec3 = { x: 0, y: 0, z: 0 };
  public readonly thresholdM: number;
  public recenterCount = 0;

  constructor(thresholdM = 256) {
    this.thresholdM = thresholdM;
  }

  /** Returns true if origin shifted (caller updates scene-relative root offsets). */
  update(camWorldX: number, camWorldY: number, camWorldZ: number): boolean {
    const dx = camWorldX - this.origin.x;
    const dy = camWorldY - this.origin.y;
    const dz = camWorldZ - this.origin.z;
    if (Math.hypot(dx, dz) > this.thresholdM || Math.abs(dy) > 128) {
      this.origin.x = camWorldX;
      this.origin.y = camWorldY;
      this.origin.z = camWorldZ;
      this.recenterCount++;
      return true;
    }
    return false;
  }

  toGpu(worldX: number, worldY: number, worldZ: number, out?: OriginVec3): OriginVec3 {
    const rx = worldX - this.origin.x;
    const ry = worldY - this.origin.y;
    const rz = worldZ - this.origin.z;
    if (out) {
      out.x = rx;
      out.y = ry;
      out.z = rz;
      return out;
    }
    return { x: rx, y: ry, z: rz };
  }

  reset(x = 0, y = 0, z = 0): void {
    this.origin.x = x;
    this.origin.y = y;
    this.origin.z = z;
  }
}
