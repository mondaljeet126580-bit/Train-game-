import { describe, expect, it } from 'vitest';
import { computeAdhesionMu, computeDavisDragKn, createInitialPhysicsState, stepTrainPhysics } from '@sim/physics';
import { makeCoachRake } from '@sim/locoSpecs';
import { createInitialOheState } from '@sim/ohe';
import type { CabControls } from '@sim/types';

function makeControls(overrides: Partial<CabControls> = {}): CabControls {
  return {
    reverser: 1, throttle: 1, a9Position: 0, sa9Position: 0,
    pantographUp: true, vcbClosed: true, sanderActive: false, wipersOn: false,
    headlightOn: false, cabLightOn: false, doorsOpen: false, hornHigh: false, hornLow: false,
    vcdAckPressed: false, hotelLoadOn: false,
    ...overrides,
  };
}

describe('RDSO Physics Engine', () => {
  it('accelerates WAP-7 + 24 LHB rake smoothly matching real IR envelope', () => {
    const coaches = makeCoachRake('EXPRESS', 24);
    const st = createInitialPhysicsState(0, 'DN_MAIN', 'WAP7', coaches);
    const ohe = createInitialOheState();
    const ctrl = makeControls({ throttle: 1.0 });

    let t = 0;
    while (t < 420 && st.speedMs * 3.6 < 110) {
      stepTrainPhysics({
        state: st, locoType: 'WAP7', coaches, controls: ctrl, ohe,
        weather: 'SUNNY', brakeRetardationKn: 0, gradientPermille: 0,
        curveRadiusM: Infinity, inTunnel: false, dt: 0.1,
      });
      t += 0.1;
    }
    // Authentic WAP-7 24-coach haul reaches 110 km/h in roughly 160-320 s depending on load
    expect(st.speedMs * 3.6).toBeGreaterThanOrEqual(110);
    expect(t).toBeGreaterThan(100);
    expect(t).toBeLessThan(360);
  });

  it('increases Davis drag inside tunnels and at higher speeds', () => {
    const coaches = makeCoachRake('EXPRESS', 12);
    const dLow = computeDavisDragKn('WAP7', coaches, 40, false);
    const dHigh = computeDavisDragKn('WAP7', coaches, 120, false);
    const dTunnel = computeDavisDragKn('WAP7', coaches, 120, true);
    expect(dHigh).toBeGreaterThan(dLow * 2);
    expect(dTunnel).toBeGreaterThan(dHigh * 1.5);
  });

  it('triggers monsoon wheel-slip at full traction and recovers adhesion with Sander', () => {
    const muDry = computeAdhesionMu(20, 'SUNNY', false);
    const muWet = computeAdhesionMu(20, 'MONSOON', false);
    const muSand = computeAdhesionMu(20, 'MONSOON', true);
    expect(muWet).toBeLessThan(muDry * 0.6);
    expect(muSand).toBeGreaterThan(muWet * 1.25);

    const coaches = makeCoachRake('EXPRESS', 18);
    const st = createInitialPhysicsState(0, 'DN_MAIN', 'WAP7', coaches);
    const ohe = createInitialOheState();
    stepTrainPhysics({
      state: st, locoType: 'WAP7', coaches, controls: makeControls({ throttle: 1 }), ohe,
      weather: 'MONSOON', brakeRetardationKn: 0, gradientPermille: 0,
      curveRadiusM: Infinity, inTunnel: false, dt: 0.05,
    });
    expect(st.wheelSlipActive).toBe(true);
  });
});
