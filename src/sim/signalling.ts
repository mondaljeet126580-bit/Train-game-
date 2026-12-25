import { CALLING_ON_SPEED_CAP_KMH, FOG_SPEED_CAP_KMH } from './locoSpecs';
import type { FeatherDir, SignalAspect, SignalState, TurnoutState, WeatherMode } from './types';

/**
 * 4-Aspect MACLS aspect cascade:
 *   blockOccupied or forcedRed -> RED
 *   next aspect RED            -> YELLOW
 *   next aspect YELLOW         -> DOUBLE_YELLOW
 *   otherwise                  -> GREEN
 */
export function resolveMaclsAspect(
  blockOccupied: boolean,
  nextAspect: SignalAspect,
  forcedRed: boolean,
  divergingRoute: boolean,
): SignalAspect {
  if (forcedRed || blockOccupied) return 'RED';
  if (divergingRoute) return 'YELLOW';
  if (nextAspect === 'RED') return 'YELLOW';
  if (nextAspect === 'YELLOW') return 'DOUBLE_YELLOW';
  return 'GREEN';
}

export function resolveFeather(turnout: TurnoutState | undefined): FeatherDir {
  if (!turnout || turnout.position === 'NORMAL') return 'NONE';
  return turnout.targetTrack.includes('UP') ? 'LEFT' : 'RIGHT';
}

/**
 * Point-Lock Interlocking: refuses to throw switch blades under an occupying train,
 * approach-locked signal overlap, or route locked by another active train.
 */
export function tryThrowTurnout(
  turnout: TurnoutState,
  newPosition: 'NORMAL' | 'REVERSE',
  requesterTrainId: string,
): { ok: boolean; reason?: string } {
  if (turnout.occupied) {
    return { ok: false, reason: `Turnout ${turnout.id} track-circuit occupied (Point-Lock active).` };
  }
  if (turnout.approachLocked && turnout.routeLockedByTrainId !== requesterTrainId) {
    return { ok: false, reason: `Turnout ${turnout.id} approach-locked by oncoming train.` };
  }
  if (turnout.routeLockedByTrainId && turnout.routeLockedByTrainId !== requesterTrainId) {
    return { ok: false, reason: `Turnout ${turnout.id} route-locked by ${turnout.routeLockedByTrainId}.` };
  }
  turnout.position = newPosition;
  return { ok: true };
}

export function stepTurnoutAnimations(turnouts: TurnoutState[], dt: number): void {
  for (const t of turnouts) {
    const target = t.position === 'REVERSE' ? 1 : 0;
    t.bladeAnim += Math.sign(target - t.bladeAnim) * Math.min(Math.abs(target - t.bladeAnim), 0.7 * dt);
  }
}

export function computePermittedSpeedKmh(
  baseLineMpsKmh: number,
  activeTurnout: TurnoutState | null,
  weather: WeatherMode,
  lastPassedSignal: SignalState | null,
  incidentSpeedCapKmh: number | null,
): number {
  let limit = baseLineMpsKmh;
  if (activeTurnout && activeTurnout.position === 'REVERSE') {
    limit = Math.min(limit, activeTurnout.speedLimitKmh);
  }
  if (weather === 'FOG') {
    limit = Math.min(limit, FOG_SPEED_CAP_KMH);
  }
  if (lastPassedSignal && (lastPassedSignal.callingOnLit || lastPassedSignal.authorityGranted)) {
    limit = Math.min(limit, CALLING_ON_SPEED_CAP_KMH);
  }
  if (incidentSpeedCapKmh !== null) {
    limit = Math.min(limit, incidentSpeedCapKmh);
  }
  return limit;
}

/**
 * Check Signal Passed At Danger (SPAD): crossing a RED signal without Calling-On 'C'
 * or written T/369(3b) authority.
 */
export function checkSpad(
  prevS: number,
  currS: number,
  signals: SignalState[],
  playerTrackId: string,
): SignalState | null {
  for (const sig of signals) {
    if (sig.direction !== 1) continue;
    if (sig.trackId !== playerTrackId) continue;
    if (prevS < sig.s && currS >= sig.s) {
      if (sig.aspect === 'RED' && !sig.callingOnLit && !sig.authorityGranted) {
        return sig;
      }
    }
  }
  return null;
}

export function findNextSignal(
  s: number,
  trackId: string,
  signals: SignalState[],
): { signal: SignalState | null; distanceM: number } {
  let best: SignalState | null = null;
  let bestDist = Infinity;
  for (const sig of signals) {
    if (sig.direction !== 1) continue;
    // Match current track or main corridor view
    if (sig.trackId !== trackId && !(trackId.includes('LOOP') && sig.trackId === 'DN_MAIN')) continue;
    const d = sig.s - s;
    if (d > -2 && d < bestDist) {
      best = sig;
      bestDist = d;
    }
  }
  return { signal: best, distanceM: Math.max(0, bestDist) };
}
