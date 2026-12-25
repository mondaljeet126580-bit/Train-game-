import { describe, expect, it } from 'vitest';
import { RailSimulator } from '@sim/simulator';
import { buildScenario } from '@sim/locoSpecs';
import { createInitialOheState, DEFAULT_NEUTRAL_SECTIONS, stepOheSystem } from '@sim/ohe';
import { stepAlpAutoDrive } from '@sim/alpAutoDrive';
import { createInitialBrakeState } from '@sim/airBrakes';
import { WalkController } from '@player/walkController';
import { STATIONS } from '@world/routeData';
import type { CabControls, SignalState } from '@sim/types';

function makeCtrl(over: Partial<CabControls> = {}): CabControls {
  return {
    reverser: 1,
    throttle: 0.6,
    a9Position: 0,
    sa9Position: 0,
    pantographUp: true,
    vcbClosed: true,
    sanderActive: false,
    wipersOn: false,
    headlightOn: false,
    cabLightOn: false,
    doorsOpen: false,
    hornHigh: false,
    hornLow: false,
    vcdAckPressed: false,
    hotelLoadOn: true,
    ...over,
  };
}

describe('Step 2 Gameplay Polish: Overtake, Neutral Section, Walk & Scenario Tests', () => {
  it('runs Express Overtake end-to-end: divert -> Starter RED -> Express clears -> Starter YELLOW -> exit to Main Line', () => {
    const sim = new RailSimulator(buildScenario('rajdhani_wap7', 12));
    expect(sim.scenario.priorityTier).toBe(1);

    // One-tap trigger even from Tier 1 Rajdhani
    sim.triggerScenarioTest('EXPRESS_OVERTAKE');
    expect(sim.scenario.priorityTier).toBe(2);
    expect(sim.dispatcher.activeOvertake).not.toBeNull();

    const stnId = sim.dispatcher.activeOvertake!.stationId;
    const stn = STATIONS.find((s) => s.id === stnId)!;
    const homeSig = sim.signals.find((s) => s.id === `SIG_${stn.code}_HOME`)!;
    const loopStarter = sim.signals.find((s) => s.id === `SIG_${stn.code}_LSTRT`)!;
    const inPt = sim.turnouts.find((t) => t.id === `PT_${stn.code}_IN`)!;
    const outPt = sim.turnouts.find((t) => t.id === `PT_${stn.code}_OUT`)!;
    const overtaker = sim.aiTrains.find((a) => a.id === 'AI_EXP_OVERTAKE')!;

    // 1. Approach shows Home YELLOW + RIGHT Feather, turnout reversed to Loop, Loop Starter RED
    expect(homeSig.aspect).toBe('YELLOW');
    expect(homeSig.feather).toBe('RIGHT');
    expect(inPt.position).toBe('REVERSE');
    expect(loopStarter.aspect).toBe('RED');

    // 2. Drive player across entry turnout into DN_LOOP
    sim.physics.s = inPt.s - 2;
    sim.physics.speedMs = 6.0;
    sim.controls.a9Position = 0;
    sim.controls.throttle = 0.2;
    for (let i = 0; i < 40; i++) sim.step(1 / 60);
    expect(sim.physics.trackId).toBe('DN_LOOP');
    expect(loopStarter.aspect).toBe('RED');

    // 3. Express roars past and clears station overlap; wait if another AI train occupies PT_DDR_OUT (Point-Lock!)
    overtaker.s = stn.sEnd + 220 + overtaker.lengthM + 40;
    for (let i = 0; i < 240 && !sim.dispatcher.activeOvertake?.loopReleased; i++) {
      // Keep overtaker safely ahead of overlap while testing Point-Lock release
      overtaker.s = Math.max(overtaker.s, stn.sEnd + 220 + overtaker.lengthM + 40);
      sim.step(1 / 60);
    }
    expect(sim.dispatcher.activeOvertake?.loopReleased).toBe(true);
    expect(loopStarter.aspect).toBe('YELLOW');
    expect(outPt.position).toBe('REVERSE');

    // 4. Player crosses exit turnout back onto DN_MAIN and clears station -> overtake completes & LSTRT resets RED
    sim.physics.s = outPt.s - 2;
    sim.physics.speedMs = 6.0;
    for (let i = 0; i < 60; i++) sim.step(1 / 60);
    expect(sim.physics.trackId).toBe('DN_MAIN');
    sim.physics.s = stn.loopEndS + 160;
    sim.step(1 / 60);
    expect(sim.dispatcher.activeOvertake).toBeNull();
    expect(loopStarter.aspect).toBe('RED');
  });

  it('steps full Neutral Section warning sequence (500m -> 250m -> OPEN DJ -> DEAD_ZONE -> CLOSE DJ) with flashover & clean pass', () => {
    const ns = DEFAULT_NEUTRAL_SECTIONS[0];

    // Flashover path: leave DJ closed under load
    const oheArc = createInitialOheState();
    const cArc = makeCtrl({ vcbClosed: true, hotelLoadOn: true });
    expect(stepOheSystem(oheArc, cArc, ns.startS - 450, 25, 100, 'SUNNY', true, 0.05).enteredPhase).toBe('WARN_500');
    expect(stepOheSystem(oheArc, cArc, ns.startS - 200, 25, 100, 'SUNNY', true, 0.05).enteredPhase).toBe('WARN_250');
    expect(stepOheSystem(oheArc, cArc, ns.startS - 12, 25, 100, 'SUNNY', true, 0.05).enteredPhase).toBe('OPEN_DJ');
    const deadRes = stepOheSystem(oheArc, cArc, ns.startS + 10, 25, 100, 'SUNNY', true, 0.05);
    expect(deadRes.enteredPhase).toBe('DEAD_ZONE');
    expect(deadRes.arcFlashTriggered).toBe(true);
    expect(cArc.vcbClosed).toBe(false);
    expect(oheArc.arcFlashIntensity).toBeGreaterThan(0.5);
    expect(oheArc.vcbTrippedReason).toContain('Neutral Section');

    // Clean pass path: open DJ before dead zone, close after CLOSE DJ board
    const oheClean = createInitialOheState();
    const cClean = makeCtrl({ vcbClosed: true, hotelLoadOn: true });
    expect(stepOheSystem(oheClean, cClean, ns.startS - 400, 25, 80, 'SUNNY', true, 0.05).enteredPhase).toBe('WARN_500');
    expect(stepOheSystem(oheClean, cClean, ns.startS - 200, 25, 80, 'SUNNY', true, 0.05).enteredPhase).toBe('WARN_250');
    expect(stepOheSystem(oheClean, cClean, ns.startS - 15, 25, 0, 'SUNNY', true, 0.05).enteredPhase).toBe('OPEN_DJ');
    cClean.vcbClosed = false;
    cClean.hotelLoadOn = false;
    const cleanDead = stepOheSystem(oheClean, cClean, ns.startS + 20, 25, 0, 'SUNNY', true, 0.05);
    expect(cleanDead.enteredPhase).toBe('DEAD_ZONE');
    expect(cleanDead.arcFlashTriggered).toBe(false);
    expect(oheClean.locoVoltageKv).toBe(0);
    expect(stepOheSystem(oheClean, cClean, ns.endS + 25, 25, 0, 'SUNNY', true, 0.05).enteredPhase).toBe('CLOSE_DJ');
    cClean.vcbClosed = true;
    stepOheSystem(oheClean, cClean, ns.endS + 100, 25, 0, 'SUNNY', true, 0.05);
    expect(oheClean.neutralPhase).toBe('CLEAR');
    expect(oheClean.locoVoltageKv).toBe(25);
  });

  it('traverses seamlessly Cab -> Coach 1 -> Coach 2 -> Guard Van SLR -> back to Cab with labels & berth sit', () => {
    const walk = new WalkController();
    const rake: Array<'GS' | '3A' | 'SL' | 'SLR'> = ['GS', '3A', 'SL', 'SLR'];
    const events: number[] = [];
    const onChanged = (idx: number) => events.push(idx);

    walk.enterWalkModeFromCab(rake);
    expect(walk.occupiedVehicleIdx).toBe(0);
    expect(walk.coachLabel).toBe('Coach #1 · GS');
    expect(walk.compactLabel).toBe('Walk: #1 GS');
    expect(walk.yaw).toBeCloseTo(Math.PI, 4);

    // Test berth sit & auto-stand on forward move
    walk.localPos.z = 11.2;
    walk.toggleSitOnBerth();
    expect(walk.sitting).toBe(true);
    expect(walk.localPos.z).toBeLessThanOrEqual(9.0); // clamped away from vestibule
    walk.step({ moveX: 0, moveZ: -0.8, lookYawDelta: 0, lookPitchDelta: 0 }, rake.length, 0.05, onChanged, rake);
    expect(walk.sitting).toBe(false);

    // Walk toward rear (+Z when yaw = PI and moveZ = -1) through Coach 1 -> 2 -> 3 -> SLR
    const walkStep = { moveX: 0, moveZ: -1, lookYawDelta: 0, lookPitchDelta: 0 };
    for (let i = 0; i < 650; i++) {
      walk.step(walkStep, rake.length, 0.05, onChanged, rake);
    }
    expect(walk.occupiedVehicleIdx).toBe(3);
    expect(walk.coachLabel).toBe('Coach #4 · Guard SLR');
    expect(walk.compactLabel).toBe('Walk: SLR');
    // Rear bulkhead clamp keeps player safely inside SLR before LV board
    expect(walk.localPos.z).toBeLessThanOrEqual(11.0);

    // Turn 180 deg toward cab (-Z) and walk all the way back to Loco Cab
    walk.yaw = 0;
    for (let i = 0; i < 800 && walk.occupiedVehicleIdx >= 0; i++) {
      walk.step(walkStep, rake.length, 0.05, onChanged, rake);
    }
    expect(walk.occupiedVehicleIdx).toBe(-1);
    expect(walk.coachLabel).toBe('Loco Cab');
    expect(events).toEqual([1, 2, 3, 2, 1, 0, -1]);
    walk.dispose();
  });

  it('triggers every Scenario / Emergency Test Menu item deterministically', () => {
    // 1. LC Gate Open -> forced red gate signal + open booms
    const simLc = new RailSimulator(buildScenario('rajdhani_wap7', 12));
    simLc.triggerScenarioTest('LC_GATE_OPEN');
    expect(simLc.incidentDirector.forcedLcGateRedStationId).not.toBeNull();
    const lcId = simLc.incidentDirector.forcedLcGateRedStationId!;
    const gateSig = simLc.signals.find((s) => s.isGateSignal && s.stationId === lcId);
    expect(gateSig?.aspect).toBe('RED');
    expect(simLc.lcGateClosedRatio[lcId]).toBeLessThan(0.2);

    // 2. ACP -> BP drops -> manual reset -> recharge when A9 released
    const simAcp = new RailSimulator(buildScenario('mail_wap7', 10));
    simAcp.triggerScenarioTest('ACP');
    const acpIdx = simAcp.brakes.acpActiveCoach;
    expect(acpIdx).not.toBeNull();
    for (let i = 0; i < 40; i++) simAcp.step(1 / 60);
    expect(simAcp.brakes.coachBp[acpIdx!]).toBeLessThan(4.5);
    expect(simAcp.resetAcpManual(acpIdx!)).toBe(true);
    simAcp.acknowledgeEmergencyReset();
    for (let i = 0; i < 600; i++) simAcp.step(1 / 60);
    expect(simAcp.brakes.bpLoco).toBeCloseTo(5.0, 1);

    // 3. Neutral Section jump + arc flash if DJ left closed
    let flashed = false;
    const simNs = new RailSimulator(buildScenario('rajdhani_wap7', 12), {
      onArcFlash: () => { flashed = true; },
    });
    simNs.triggerScenarioTest('NEUTRAL_SECTION');
    expect(simNs.ohe.neutralPhase).toBe('WARN_500');
    for (let i = 0; i < 1200; i++) simNs.step(1 / 60);
    expect(flashed).toBe(true);
    expect(simNs.controls.vcbClosed).toBe(false);

    // 4. Defective Red on Rajdhani DN_FAST -> dead stop -> T/369(3b)
    const simDef = new RailSimulator(buildScenario('rajdhani_wap7', 12));
    simDef.triggerScenarioTest('DEFECTIVE_RED');
    expect(simDef.getSnapshot().nextSignal?.aspect).toBe('RED');
    simDef.physics.speedMs = 0;
    for (let i = 0; i < 210; i++) simDef.step(1 / 60);
    expect(simDef.authorityOrder?.form).toBe('T/369(3b)');

    // 5. Hot Axle Smoke -> SM Red Flag + inspect -> T/409
    const simAxle = new RailSimulator(buildScenario('mail_wap7', 10));
    simAxle.triggerScenarioTest('HOT_AXLE_SMOKE');
    expect(simAxle.smFlagState).toBe('RED');
    expect(simAxle.inspectHotAxle()).toBe(true);
    expect(simAxle.authorityOrder?.form).toBe('T/409');

    // 6. Cattle scatter on horn vs Fallen Tree / Ghat Landslide dead stop
    const simCat = new RailSimulator(buildScenario('mail_wap7', 10));
    simCat.triggerScenarioTest('CATTLE');
    expect(simCat.incidentDirector.incidents.find((i) => i.active)?.subKind).toBe('CATTLE');
    simCat.controls.hornHigh = true;
    for (let i = 0; i < 120; i++) simCat.step(1 / 60);
    expect(simCat.incidentDirector.incidents.some((i) => i.active && i.type === 'TRACK_OBSTRUCTION')).toBe(false);

    simCat.triggerScenarioTest('FALLEN_TREE');
    expect(simCat.incidentDirector.incidents.find((i) => i.active)?.subKind).toBe('FALLEN_TREE');
    simCat.triggerScenarioTest('LANDSLIDE');
    expect(simCat.incidentDirector.incidents.find((i) => i.active)?.subKind).toBe('BOULDER');

    // 7. Monsoon Wheel-Slip -> Sander boosts adhesion
    const simSlip = new RailSimulator(buildScenario('rajdhani_wap7', 12));
    simSlip.triggerScenarioTest('MONSOON_SLIP');
    simSlip.step(1 / 60);
    expect(simSlip.weather).toBe('MONSOON');
    expect(simSlip.physics.wheelSlipActive).toBe(true);
    const muNoSand = simSlip.physics.adhesionMu;
    simSlip.controls.sanderActive = true;
    simSlip.step(1 / 60);
    expect(simSlip.physics.adhesionMu).toBeGreaterThan(muNoSand * 1.2);

    // 8. Winter Fog + Detonators fire automatically ahead of FSS
    let detonatorFired = false;
    const simFog = new RailSimulator(buildScenario('rajdhani_wap7', 12), {
      onFogDetonator: () => { detonatorFired = true; },
    });
    simFog.triggerScenarioTest('FOG_DETONATORS');
    expect(simFog.weather).toBe('FOG');
    for (let i = 0; i < 420; i++) simFog.step(1 / 60);
    expect(detonatorFired).toBe(true);
    expect(simFog.getSnapshot().speedLimitKmh).toBeLessThanOrEqual(60);

    // 9. OHE Grid Outage
    const simOhe = new RailSimulator(buildScenario('rajdhani_wap7', 12));
    simOhe.triggerScenarioTest('OHE_OUTAGE');
    simOhe.step(1 / 60);
    expect(simOhe.ohe.gridPowerOutage).toBe(true);
    expect(simOhe.ohe.lineVoltageKv).toBe(0);
  });

  it('ALP Auto-Drive holds brakes firmly at Red signal and opens DJ at Neutral Section', () => {
    const ctrl = makeCtrl({ throttle: 0.6, a9Position: 0, vcbClosed: true });
    const brakes = createInitialBrakeState(12);
    const ohe = createInitialOheState();
    const redSig: SignalState = {
      id: 'SIG_TEST',
      stationId: 'S1',
      trackId: 'DN_MAIN',
      s: 1000,
      direction: 1,
      kind: 'HOME',
      aspect: 'RED',
      feather: 'NONE',
      callingOnLit: false,
      isGateSignal: false,
      isAutoSignal: false,
      defectiveForcedRed: false,
      authorityGranted: false,
      protectedTurnoutIds: [],
      nextBlockId: 'B1',
      speedLimitKmh: 130,
    };

    // Dead stop at Red signal holds brakes instead of releasing on gradient
    stepAlpAutoDrive(ctrl, brakes, ohe, 0.2, 130, redSig, 20, [], 1 / 60);
    expect(ctrl.throttle).toBe(0);
    expect(ctrl.a9Position).toBeGreaterThanOrEqual(0.55);

    // Approaching OPEN_DJ cuts throttle & opens VCB automatically
    ohe.neutralPhase = 'OPEN_DJ';
    ctrl.vcbClosed = true;
    ctrl.throttle = 0.7;
    stepAlpAutoDrive(ctrl, brakes, ohe, 25, 130, null, 9999, [], 1 / 60);
    expect(ctrl.throttle).toBe(0);
    expect(ctrl.vcbClosed).toBe(false);
  });
});
