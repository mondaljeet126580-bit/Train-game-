import { describe, expect, it } from 'vitest';
import { createInitialOheState, stepOheSystem } from '@sim/ohe';
import { checkSpad, resolveMaclsAspect, tryThrowTurnout } from '@sim/signalling';
import type { CabControls, SignalState, TurnoutState } from '@sim/types';

function ctrl(over: Partial<CabControls> = {}): CabControls {
  return {
    reverser: 1, throttle: 0.5, a9Position: 0, sa9Position: 0,
    pantographUp: true, vcbClosed: true, sanderActive: false, wipersOn: false,
    headlightOn: false, cabLightOn: false, doorsOpen: false, hornHigh: false, hornLow: false,
    vcdAckPressed: false, hotelLoadOn: true,
    ...over,
  };
}

describe('OHE Neutral Section & MACLS Signalling', () => {
  it('trips VCB with arc flash when entering Neutral Section dead zone under load', () => {
    const ohe = createInitialOheState();
    const c = ctrl({ vcbClosed: true });
    const res = stepOheSystem(ohe, c, 14210, 28, 120, 'SUNNY', true, 0.05);
    expect(res.arcFlashTriggered).toBe(true);
    expect(c.vcbClosed).toBe(false);
    expect(ohe.locoVoltageKv).toBe(0);
    expect(ohe.arcFlashIntensity).toBeGreaterThan(0.5);
  });

  it('passes Neutral Section cleanly when DJ is OPEN', () => {
    const ohe = createInitialOheState();
    const c = ctrl({ vcbClosed: false, hotelLoadOn: false });
    const res = stepOheSystem(ohe, c, 14210, 28, 0, 'SUNNY', true, 0.05);
    expect(res.arcFlashTriggered).toBe(false);
  });

  it('cascades 4-aspect MACLS and blocks Point-Lock throw under occupying train', () => {
    expect(resolveMaclsAspect(true, 'GREEN', false, false)).toBe('RED');
    expect(resolveMaclsAspect(false, 'RED', false, false)).toBe('YELLOW');
    expect(resolveMaclsAspect(false, 'YELLOW', false, false)).toBe('DOUBLE_YELLOW');
    expect(resolveMaclsAspect(false, 'DOUBLE_YELLOW', false, false)).toBe('GREEN');
    expect(resolveMaclsAspect(false, 'GREEN', false, true)).toBe('YELLOW');

    const turnout: TurnoutState = {
      id: 'PT_TEST', stationId: 'S1', s: 1000, ratio: '1:12', speedLimitKmh: 30,
      position: 'NORMAL', targetTrack: 'DN_LOOP', occupied: true, approachLocked: false,
      routeLockedByTrainId: 'PLAYER', bladeAnim: 0,
    };
    const res = tryThrowTurnout(turnout, 'REVERSE', 'AI_1');
    expect(res.ok).toBe(false);
    expect(turnout.position).toBe('NORMAL');
  });

  it('detects SPAD when crossing RED signal without Calling-On or T/369(3b)', () => {
    const sig: SignalState = {
      id: 'SIG_1', stationId: 'S1', trackId: 'DN_MAIN', s: 500, direction: 1,
      kind: 'HOME', aspect: 'RED', feather: 'NONE', callingOnLit: false,
      isGateSignal: false, isAutoSignal: false, defectiveForcedRed: false,
      authorityGranted: false, protectedTurnoutIds: [], nextBlockId: 'B1', speedLimitKmh: 130,
    };
    expect(checkSpad(495, 502, [sig], 'DN_MAIN')?.id).toBe('SIG_1');
    sig.callingOnLit = true;
    expect(checkSpad(495, 502, [sig], 'DN_MAIN')).toBeNull();
  });
});
