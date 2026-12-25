import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '@world/floatingOrigin';
import { evaluateTrackPose, ROUTE_TOTAL_LENGTH_M } from '@world/trackMath';

describe('64-bit Floating Origin & Route Precision', () => {
  it('recenters origin past 256m and keeps GPU coords bounded at km 38.4', () => {
    const origin = new FloatingOrigin(256);
    const farPose = evaluateTrackPose(ROUTE_TOTAL_LENGTH_M - 100, 'DN_MAIN');
    const shifted = origin.update(farPose.x, farPose.y, farPose.z);
    expect(shifted).toBe(true);

    const nearby = evaluateTrackPose(ROUTE_TOTAL_LENGTH_M - 60, 'DN_MAIN');
    const gpu = origin.toGpu(nearby.x, nearby.y, nearby.z);
    expect(Math.hypot(gpu.x, gpu.z)).toBeLessThan(100);
    expect(Math.abs(gpu.y)).toBeLessThan(20);
  });

  it('maintains exact 4.725m broad-gauge parallel track spacing across curves', () => {
    const a = evaluateTrackPose(22100, 'DN_MAIN');
    const b = evaluateTrackPose(22100, 'UP_MAIN');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(4.725, 3);
  });
});
