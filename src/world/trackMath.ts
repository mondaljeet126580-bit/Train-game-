import type { LineTrackId } from '@sim/types';

export const TRACK_CENTER_SPACING_M = 4.725;
export const ROUTE_TOTAL_LENGTH_M = 38400; // 38.4 km

export interface TrackPose64 {
  x: number; // Float64 east/lateral
  y: number; // Float64 elevation (top of rail)
  z: number; // Float64 north/corridor (negative forward convention)
  yaw: number; // heading angle in radians around +Y
  pitch: number; // slope pitch angle
  cantRoll: number; // superelevation roll
  gradePermille: number;
  curveRadiusM: number;
  inTunnel: boolean;
}

export const TRACK_LATERAL_OFFSETS: Record<LineTrackId, number> = {
  DN_MAIN: 0.0,
  UP_MAIN: -TRACK_CENTER_SPACING_M,
  DN_FAST: TRACK_CENTER_SPACING_M,
  UP_FAST: -TRACK_CENTER_SPACING_M * 2,
  DN_LOOP: TRACK_CENTER_SPACING_M * 2,
  UP_LOOP: -TRACK_CENTER_SPACING_M * 3,
  SHED: TRACK_CENTER_SPACING_M * 3.1,
};

const TUNNEL_SPANS: Array<[number, number]> = [
  [21600, 22450], // Tunnel #1 (Ghat climb)
  [23100, 23820], // Tunnel #2
  [25400, 26120], // Tunnel #3
];

export function isSInTunnel(s: number): boolean {
  for (const [a, b] of TUNNEL_SPANS) {
    if (s >= a && s <= b) return true;
  }
  return false;
}

export function getTunnelSpans(): ReadonlyArray<[number, number]> {
  return TUNNEL_SPANS;
}

/** Deterministic gentle S-curves across rural & ghat biomes (Float64). */
function centerX64(s: number): number {
  return (
    Math.sin(s * 0.00028) * 185 +
    Math.sin(s * 0.00081 + 0.7) * 62 +
    Math.cos(s * 0.00014) * 90 -
    90
  );
}

/** Realistic elevation profile: flat plains -> Indrayani viaduct -> 1-in-37 Ghat climb -> plateau. */
function centerY64(s: number): number {
  if (s < 16400) return 0;
  if (s < 17000) return ((s - 16400) / 600) * 14; // approach embankment to river bridge
  if (s < 18200) return 14; // Steel River Bridge viaduct level
  if (s < 18800) return 14 - ((s - 18200) / 600) * 6;
  if (s < 20400) return 8;
  if (s < 24500) return 8 + ((s - 20400) / 4100) * 110.8; // ~1-in-37 (+27‰) Ghat climb!
  if (s < 29200) return 118.8 - ((s - 24500) / 4700) * 42; // descent out of Ghat pass
  return 76.8;
}

export function getCenterlinePose(s: number): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  gradePermille: number;
  curveRadiusM: number;
} {
  const ds = 2.0;
  const x0 = centerX64(s - ds);
  const x1 = centerX64(s);
  const x2 = centerX64(s + ds);
  const y0 = centerY64(s - ds);
  const y1 = centerY64(s);
  const y2 = centerY64(s + ds);
  const z1 = -s; // Vehicle forward is -Z

  const dx = (x2 - x0) / (2 * ds);
  const dz = -1.0;
  const ddx = (x2 - 2 * x1 + x0) / (ds * ds);
  const curv = Math.abs(ddx) / Math.pow(1 + dx * dx, 1.5);
  const curveRadiusM = curv > 1e-6 ? 1 / curv : Infinity;

  const dy = (y2 - y0) / (2 * ds);
  const gradePermille = dy * 1000;
  const yaw = Math.atan2(-dx, -dz); // aligned with tangent pointing toward -Z
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));

  return { x: x1, y: y1, z: z1, yaw, pitch, gradePermille, curveRadiusM };
}

/**
 * Evaluates full Float64 pose for a point on a specific track ID.
 * Lateral offset rotates perpendicular to tangent so multi-line tracks stay strictly parallel.
 */
export function evaluateTrackPose(
  s: number,
  trackId: LineTrackId,
  lateralExtra = 0,
): TrackPose64 {
  const c = getCenterlinePose(s);
  const off = (TRACK_LATERAL_OFFSETS[trackId] ?? 0) + lateralExtra;
  const cosY = Math.cos(c.yaw);
  const sinY = Math.sin(c.yaw);
  // Right vector for heading toward -Z rotated by +yaw around +Y is (cosY, 0, -sinY)
  const x = c.x + cosY * off;
  const z = c.z - sinY * off;
  const cantRoll =
    Number.isFinite(c.curveRadiusM) && c.curveRadiusM < 2500
      ? Math.max(-0.045, Math.min(0.045, (1 / c.curveRadiusM) * 45))
      : 0;
  return {
    x,
    y: c.y,
    z,
    yaw: c.yaw,
    pitch: c.pitch,
    cantRoll,
    gradePermille: c.gradePermille,
    curveRadiusM: c.curveRadiusM,
    inTunnel: isSInTunnel(s),
  };
}

/** Solve exact vehicle body pose from front & rear bogie positions on the curve. */
export function evaluateVehiclePose(
  centerS: number,
  bogieCenterM: number,
  trackId: LineTrackId,
  lateralExtra = 0,
): TrackPose64 {
  const f = evaluateTrackPose(centerS + bogieCenterM * 0.5, trackId, lateralExtra);
  const r = evaluateTrackPose(centerS - bogieCenterM * 0.5, trackId, lateralExtra);
  const dx = f.x - r.x;
  const dy = f.y - r.y;
  const dz = f.z - r.z;
  const horiz = Math.hypot(dx, dz);
  return {
    x: (f.x + r.x) * 0.5,
    y: (f.y + r.y) * 0.5,
    z: (f.z + r.z) * 0.5,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.max(0.001, horiz)),
    cantRoll: (f.cantRoll + r.cantRoll) * 0.5,
    gradePermille: f.gradePermille,
    curveRadiusM: Math.min(f.curveRadiusM, r.curveRadiusM),
    inTunnel: f.inTunnel || r.inTunnel,
  };
}
