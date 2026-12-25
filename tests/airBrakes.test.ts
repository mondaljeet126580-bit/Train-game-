import { describe, expect, it } from 'vitest';
import { createInitialBrakeState, stepAirBrakes } from '@sim/airBrakes';
import { makeCoachRake } from '@sim/locoSpecs';
import type { CabControls } from '@sim/types';

function baseControls(overrides: Partial<CabControls> = {}): CabControls {
  return {
    reverser: 1, throttle: 0, a9Position: 0, sa9Position: 0,
    pantographUp: true, vcbClosed: true, sanderActive: false, wipersOn: false,
    headlightOn: false, cabLightOn: false, doorsOpen: false, hornHigh: false, hornLow: false,
    vcdAckPressed: false, hotelLoadOn: false,
    ...overrides,
  };
}

describe('Air Brakes & VCD', () => {
  it('propagates A9 BP drop down 24 coaches with realistic wave lag', () => {
    const coaches = makeCoachRake('EXPRESS', 24);
    const brakes = createInitialBrakeState(coaches.length);
    const ctrl = baseControls({ a9Position: 1.0 });

    for (let i = 0; i < 15; i++) {
      stepAirBrakes(brakes, ctrl, coaches, 20, 0.05, false);
    }
    // Front coach should have dropped significantly more than the 24th tail coach
    expect(brakes.coachBp[0]).toBeLessThan(brakes.coachBp[23]);
    expect(brakes.coachBc[0]).toBeGreaterThan(brakes.coachBc[23]);
  });

  it('vents BP toward 2.0 on ACP and triggers VCD emergency at 60s', () => {
    const coaches = makeCoachRake('EXPRESS', 12);
    const brakes = createInitialBrakeState(coaches.length);
    const ctrl = baseControls();
    brakes.acpActiveCoach = 4;

    for (let i = 0; i < 60; i++) {
      stepAirBrakes(brakes, ctrl, coaches, 15, 0.05, false);
    }
    expect(brakes.coachBp[4]).toBeLessThan(2.5);
    expect(brakes.bpLoco).toBeLessThan(4.5);
    expect(brakes.hissIntensity).toBeGreaterThan(0.5);

    const vcdBrakes = createInitialBrakeState(12);
    for (let i = 0; i < 1250; i++) {
      stepAirBrakes(vcdBrakes, baseControls(), coaches, 20, 0.05, false);
    }
    expect(vcdBrakes.vcdWarn).toBe(true);
    expect(vcdBrakes.vcdBuzzer).toBe(true);
    expect(vcdBrakes.vcdPenalty).toBe(true);
    expect(vcdBrakes.emergencyActive).toBe(true);
  });

  it('applies SA9 direct loco brake independently of train BP', () => {
    const coaches = makeCoachRake('EXPRESS', 12);
    const brakes = createInitialBrakeState(coaches.length);
    const ctrl = baseControls({ sa9Position: 1.0, a9Position: 0 });
    for (let i = 0; i < 30; i++) {
      stepAirBrakes(brakes, ctrl, coaches, 5, 0.05, false);
    }
    expect(brakes.bpLoco).toBeCloseTo(5.0, 1);
    expect(brakes.bcLoco).toBeGreaterThan(3.0);
    expect(brakes.coachBc[5]).toBeCloseTo(0.0, 1);
  });
});
