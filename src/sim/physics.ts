import { COACH_SPECS, GRAVITY_MS2, LOCO_SPECS } from './locoSpecs';
import type {
  CabControls,
  CoachType,
  LocoType,
  OheState,
  TrainPhysicsState,
  WeatherMode,
} from './types';

export function computeTotalMassTonnes(locoType: LocoType, coaches: CoachType[]): number {
  let mass = LOCO_SPECS[locoType].massTonnes;
  for (const c of coaches) mass += COACH_SPECS[c].massTonnes;
  return mass;
}

export function computeConsistLengthM(locoType: LocoType, coaches: CoachType[]): number {
  let len = LOCO_SPECS[locoType].couplerLengthM;
  for (const c of coaches) len += COACH_SPECS[c].lengthM;
  return len;
}

/** Curtius-Kniffler speed-dependent steel-on-steel adhesion scaled by weather. */
export function computeAdhesionMu(speedKmh: number, weather: WeatherMode, sanding: boolean): number {
  const dryBase = 0.161 + 7.5 / (44 + Math.abs(speedKmh));
  let factor = 1.0;
  if (weather === 'MONSOON') factor = 0.52;
  else if (weather === 'FOG') factor = 0.68;
  const mu = dryBase * factor;
  return sanding ? mu * 1.28 : mu;
}

/** RDSO Davis drag in kN across locomotive + trailing rake. */
export function computeDavisDragKn(
  locoType: LocoType,
  coaches: CoachType[],
  speedKmh: number,
  inTunnel: boolean,
): number {
  const v = Math.abs(speedKmh);
  const loco = LOCO_SPECS[locoType];
  let kgf = loco.massTonnes * (loco.davis.a + loco.davis.b * v + loco.davis.c * v * v);
  for (const c of coaches) {
    const cs = COACH_SPECS[c];
    // Leading coach shields trailing coaches partially on aero c term
    kgf += cs.massTonnes * (cs.davis.a + cs.davis.b * v + cs.davis.c * 0.45 * v * v);
  }
  const tunnelMult = inTunnel ? 1.85 : 1.0;
  return (kgf * GRAVITY_MS2 * tunnelMult) / 1000;
}

/** Curve resistance: RDSO 700 / R (kgf/t). */
export function computeCurveDragKn(totalMassTonnes: number, curveRadiusM: number): number {
  if (!Number.isFinite(curveRadiusM) || curveRadiusM <= 0 || curveRadiusM > 15000) return 0;
  const kgf = totalMassTonnes * (700 / curveRadiusM);
  return (kgf * GRAVITY_MS2) / 1000;
}

export interface PhysicsStepInput {
  state: TrainPhysicsState;
  locoType: LocoType;
  coaches: CoachType[];
  controls: CabControls;
  ohe: OheState;
  weather: WeatherMode;
  brakeRetardationKn: number;
  gradientPermille: number; // +uphill, -downhill (1-in-37 ≈ +27‰)
  curveRadiusM: number;
  inTunnel: boolean;
  dt: number;
}

export function stepTrainPhysics(input: PhysicsStepInput): void {
  const { state, locoType, coaches, controls, ohe, weather, brakeRetardationKn, dt } = input;
  const spec = LOCO_SPECS[locoType];
  state.totalMassTonnes = computeTotalMassTonnes(locoType, coaches);
  state.currentGradientPermille = input.gradientPermille;
  state.currentCurveRadiusM = input.curveRadiusM;
  state.inTunnel = input.inTunnel;

  const speedKmh = state.speedMs * 3.6;
  const absSpeedMs = Math.abs(state.speedMs);
  const absSpeedKmh = Math.abs(speedKmh);

  // Power availability check
  const electricReady =
    !spec.isElectric || (controls.pantographUp && controls.vcbClosed && ohe.locoVoltageKv >= 17.5);

  // Diesel notch lag (WDG-4 governor spool)
  if (spec.hasNotches) {
    const targetNotch = controls.throttle > 0 ? Math.round(controls.throttle * 8) : 0;
    const rate = targetNotch > state.dieselNotch ? 1.8 : 2.6;
    const diff = targetNotch - state.dieselNotch;
    state.dieselNotch += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
  } else {
    state.dieselNotch = Math.max(0, controls.throttle * 8);
  }

  // Sander finite consumption
  const sanding = controls.sanderActive && state.sandRemainingKg > 0 && absSpeedMs > 0.2;
  if (sanding) {
    state.sandRemainingKg = Math.max(0, state.sandRemainingKg - 0.8 * dt);
  }

  // Compute demanded tractive / regenerative effort
  let teKn = 0;
  const effectiveCmd =
    controls.reverser === 0
      ? 0
      : spec.hasNotches && controls.throttle > 0
      ? state.dieselNotch / 8
      : controls.throttle;

  if (electricReady && effectiveCmd > 0.005) {
    const powerLimitedKn =
      absSpeedMs > 1.0 ? spec.maxPowerKw / absSpeedMs : spec.startTractiveEffortKn;
    const envelopeKn = Math.min(spec.startTractiveEffortKn, powerLimitedKn);
    teKn = envelopeKn * effectiveCmd;
  } else if (electricReady && effectiveCmd < -0.005 && absSpeedKmh > 10) {
    // Regenerative/dynamic brake fades out smoothly below 10 km/h
    const fade = Math.min(1, (absSpeedKmh - 10) / 15);
    teKn = spec.maxRegenKn * effectiveCmd * fade;
  }

  // Adhesion & Monsoon Wheel-Slip check
  state.adhesionMu = computeAdhesionMu(absSpeedKmh, weather, sanding);
  const adhesionCapKn = state.adhesionMu * spec.massTonnes * GRAVITY_MS2;
  if (Math.abs(teKn) > adhesionCapKn) {
    state.wheelSlipActive = true;
    state.slipRatio = Math.min(1, (Math.abs(teKn) - adhesionCapKn) / Math.max(1, adhesionCapKn));
    // Wheel slip drops transmitted torque sharply
    teKn = Math.sign(teKn) * adhesionCapKn * 0.68;
  } else {
    state.wheelSlipActive = false;
    state.slipRatio = 0;
  }

  // Apply reverser direction (traction pushes in reverser dir; regen opposes motion)
  let signedTractionKn = 0;
  if (teKn >= 0) {
    signedTractionKn = teKn * controls.reverser;
  } else {
    signedTractionKn = state.speedMs >= 0 ? teKn : -teKn;
  }

  // Resistances
  const davisKn = computeDavisDragKn(locoType, coaches, speedKmh, input.inTunnel);
  const curveKn = computeCurveDragKn(state.totalMassTonnes, input.curveRadiusM);
  const gradeKn = (state.totalMassTonnes * GRAVITY_MS2 * (input.gradientPermille / 1000));

  state.davisDragKn = davisKn;
  state.curveDragKn = curveKn;
  state.gradientForceKn = gradeKn;
  state.tractiveEffortKn = teKn;

  // Dynamic resistive/brake signs oppose velocity (or hold static at rest)
  const motionDir = state.speedMs > 0.01 ? 1 : state.speedMs < -0.01 ? -1 : 0;
  let netKn: number;

  if (motionDir !== 0) {
    netKn =
      signedTractionKn -
      gradeKn -
      motionDir * (davisKn + curveKn + brakeRetardationKn);
  } else {
    const staticPush = signedTractionKn - gradeKn;
    const holdCap = davisKn + brakeRetardationKn;
    if (Math.abs(staticPush) <= holdCap) {
      netKn = 0;
      state.speedMs = 0;
    } else {
      netKn = staticPush - Math.sign(staticPush) * holdCap;
    }
  }

  const prevAccel = state.accelerationMs2;
  // Rotary inertia allowance (+6% effective mass)
  const effMassTonnes = state.totalMassTonnes * 1.06;
  state.accelerationMs2 = netKn / effMassTonnes;
  state.couplerImpulse = Math.max(
    -1,
    Math.min(1, (state.accelerationMs2 - prevAccel) * 0.45 + state.couplerImpulse * 0.88),
  );

  const prevSpeed = state.speedMs;
  state.speedMs += state.accelerationMs2 * dt;

  // Prevent friction/brakes from reversing direction through zero
  if (prevSpeed > 0 && state.speedMs < 0 && Math.abs(signedTractionKn - gradeKn) < brakeRetardationKn + davisKn) {
    state.speedMs = 0;
    state.accelerationMs2 = 0;
  } else if (prevSpeed < 0 && state.speedMs > 0 && Math.abs(signedTractionKn - gradeKn) < brakeRetardationKn + davisKn) {
    state.speedMs = 0;
    state.accelerationMs2 = 0;
  }

  // Clamp absolute design speed
  const maxMs = spec.maxDesignKmh / 3.6;
  if (state.speedMs > maxMs) state.speedMs = maxMs;
  if (state.speedMs < -maxMs * 0.35) state.speedMs = -maxMs * 0.35;

  const ds = state.speedMs * dt;
  state.s += ds;
  state.distanceTravelledM += Math.abs(ds);

  if (controls.hornHigh || controls.hornLow) {
    state.hornActiveSec += dt;
  } else {
    state.hornActiveSec = 0;
  }
}

export function createInitialPhysicsState(startS: number, trackId: TrainPhysicsState['trackId'], locoType: LocoType, coaches: CoachType[]): TrainPhysicsState {
  return {
    s: startS,
    trackId,
    speedMs: 0,
    accelerationMs2: 0,
    tractiveEffortKn: 0,
    davisDragKn: 0,
    gradientForceKn: 0,
    curveDragKn: 0,
    dieselNotch: 0,
    adhesionMu: 0.33,
    wheelSlipActive: false,
    slipRatio: 0,
    sandRemainingKg: 120,
    couplerImpulse: 0,
    totalMassTonnes: computeTotalMassTonnes(locoType, coaches),
    distanceTravelledM: 0,
    inTunnel: false,
    currentGradientPermille: 0,
    currentCurveRadiusM: Infinity,
    spadCount: 0,
    score: 1000,
    hornActiveSec: 0,
  };
}
