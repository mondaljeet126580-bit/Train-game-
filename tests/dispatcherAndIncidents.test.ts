import { describe, expect, it } from 'vitest';
import { RailSimulator } from '@sim/simulator';
import { buildScenario } from '@sim/locoSpecs';

describe('AI Section Controller Dispatcher & All 6 Incidents', () => {
  it('diverts slower Tier 3 EMU into station loop with YELLOW+Feather for Tier 1 Express overtake', () => {
    const sim = new RailSimulator(buildScenario('emu_local', 8));
    sim.physics.s = 3800; // ahead of Dadar West Suburban loop
    const overtaker = sim.aiTrains.find((a) => a.id === 'AI_EXP_OVERTAKE');
    expect(overtaker).toBeDefined();
    if (overtaker) overtaker.s = 3100;

    for (let i = 0; i < 60; i++) sim.step(1 / 60);
    expect(sim.dispatcher.activeOvertake).not.toBeNull();
    const stn = sim.dispatcher.activeOvertake!.stationId;
    const home = sim.signals.find((s) => s.stationId === stn && s.kind === 'HOME');
    expect(home?.aspect).toBe('YELLOW');
    expect(home?.feather).not.toBe('NONE');
  });

  it('triggers and resolves all 6 real-life emergency incidents deterministically', () => {
    const sim = new RailSimulator(buildScenario('rajdhani_wap7', 12));

    // 1. LC Gate hazard
    sim.triggerIncident('LC_GATE_HAZARD');
    expect(sim.incidentDirector.forcedLcGateRedStationId).not.toBeNull();

    // 2. ACP + manual reset
    sim.triggerIncident('ACP');
    const acpCoach = sim.brakes.acpActiveCoach;
    expect(acpCoach).not.toBeNull();
    expect(sim.resetAcpManual(acpCoach!)).toBe(true);
    expect(sim.brakes.acpActiveCoach).toBeNull();

    // 3. Signal failure -> dead stop 3s -> T/369(3b) & Calling-On C
    sim.triggerIncident('SIGNAL_FAILURE');
    const failInc = sim.incidentDirector.incidents.find((i) => i.type === 'SIGNAL_FAILURE')!;
    sim.physics.s = failInc.s - 30;
    sim.physics.speedMs = 0;
    for (let i = 0; i < 210; i++) sim.step(1 / 60);
    expect(sim.authorityOrder?.form).toBe('T/369(3b)');

    // 4. Track obstruction
    sim.triggerIncident('TRACK_OBSTRUCTION');
    expect(sim.incidentDirector.incidents.some((i) => i.type === 'TRACK_OBSTRUCTION')).toBe(true);

    // 5. Hot axle smoke -> Red flag SM + ALP dispatch
    sim.triggerIncident('HOT_AXLE_SMOKE');
    sim.step(1 / 60);
    expect(sim.smFlagState).toBe('RED');

    // 6. OHE / Dense Fog + Fog PASS detonators
    sim.weather = 'FOG';
    let bangFired = false;
    const fogSim = new RailSimulator(buildScenario('rajdhani_wap7', 12, { weather: 'FOG' }), {
      onFogDetonator: () => { bangFired = true; },
    });
    const gateOrHome = fogSim.signals.find((s) => s.trackId === 'DN_MAIN' && s.kind === 'HOME' && s.s > 1000)!;
    fogSim.physics.s = gateOrHome.s - 268;
    fogSim.step(1 / 60);
    expect(bangFired).toBe(true);
    expect(fogSim.getSnapshot().speedLimitKmh).toBeLessThanOrEqual(60);
  });
});
