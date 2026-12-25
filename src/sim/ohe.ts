import type { CabControls, NeutralSectionPhase, OheState, WeatherMode } from './types';

export interface NeutralSectionZone {
  id: string;
  startS: number; // PTFE dead zone start
  endS: number; // PTFE dead zone end (+41 m)
}

export const DEFAULT_NEUTRAL_SECTIONS: NeutralSectionZone[] = [
  { id: 'NS_1', startS: 14200, endS: 14241 },
  { id: 'NS_2', startS: 27800, endS: 27841 },
];

export function createInitialOheState(): OheState {
  return {
    lineVoltageKv: 25.0,
    locoVoltageKv: 25.0,
    pantographHeightRatio: 1.0,
    wireStaggerX: 0.0,
    neutralPhase: 'CLEAR',
    neutralDistanceM: Infinity,
    vcbTrippedReason: null,
    arcFlashIntensity: 0,
    sparkIntensity: 0,
    gridPowerOutage: false,
  };
}

/** OHE contact wire lateral zigzag stagger (±0.20 m triangle wave every 54 m mast span). */
export function getWireStaggerAt(s: number): number {
  const span = 54;
  const phase = ((s % (span * 2)) + span * 2) % (span * 2);
  const t = phase < span ? phase / span : 2 - phase / span;
  return (t * 2 - 1) * 0.2;
}

export interface OheStepResult {
  arcFlashTriggered: boolean;
  enteredPhase: NeutralSectionPhase | null;
}

export function stepOheSystem(
  ohe: OheState,
  controls: CabControls,
  s: number,
  speedMs: number,
  tractiveEffortKn: number,
  weather: WeatherMode,
  isElectric: boolean,
  dt: number,
  zones: NeutralSectionZone[] = DEFAULT_NEUTRAL_SECTIONS,
): OheStepResult {
  ohe.wireStaggerX = getWireStaggerAt(s);
  const prevPhase = ohe.neutralPhase;

  // Smooth pantograph raising/lowering
  const targetH = controls.pantographUp ? 1.0 : 0.0;
  ohe.pantographHeightRatio += Math.sign(targetH - ohe.pantographHeightRatio) * Math.min(Math.abs(targetH - ohe.pantographHeightRatio), 0.35 * dt);

  // Neutral section phase detection (assuming UP/DN positive travel direction)
  let bestPhase: NeutralSectionPhase = 'CLEAR';
  let bestDist = Infinity;
  let inDeadZone = false;

  for (const z of zones) {
    const dToStart = z.startS - s;
    const dPastEnd = s - z.endS;
    if (s >= z.startS && s <= z.endS) {
      bestPhase = 'DEAD_ZONE';
      bestDist = 0;
      inDeadZone = true;
      break;
    } else if (dToStart > 0 && dToStart <= 20) {
      bestPhase = 'OPEN_DJ';
      bestDist = dToStart;
    } else if (dToStart > 20 && dToStart <= 250) {
      bestPhase = 'WARN_250';
      bestDist = dToStart;
    } else if (dToStart > 250 && dToStart <= 500) {
      bestPhase = 'WARN_500';
      bestDist = dToStart;
    } else if (dPastEnd > 0 && dPastEnd <= 70) {
      bestPhase = 'CLOSE_DJ';
      bestDist = -dPastEnd;
    }
  }

  ohe.neutralPhase = bestPhase;
  ohe.neutralDistanceM = bestDist;

  // Line supply voltage
  ohe.lineVoltageKv = inDeadZone || ohe.gridPowerOutage ? 0.0 : 25.0;

  let arcFlashTriggered = false;

  // Entering PTFE dead zone under load with VCB closed triggers arc flashover & trips VCB!
  if (
    isElectric &&
    inDeadZone &&
    controls.pantographUp &&
    controls.vcbClosed &&
    (Math.abs(tractiveEffortKn) > 15 || controls.hotelLoadOn)
  ) {
    controls.vcbClosed = false;
    ohe.vcbTrippedReason = 'VCB tripped: Neutral Section entered with DJ CLOSED under load!';
    ohe.arcFlashIntensity = 1.0;
    arcFlashTriggered = true;
  }

  // Loco busbar voltage
  if (!isElectric) {
    ohe.locoVoltageKv = 0;
  } else if (controls.pantographUp && ohe.pantographHeightRatio > 0.92 && controls.vcbClosed) {
    ohe.locoVoltageKv = ohe.lineVoltageKv;
  } else {
    ohe.locoVoltageKv = 0;
  }

  // Decay arc flash & generate high-speed/rain micro-sparks
  ohe.arcFlashIntensity = Math.max(0, ohe.arcFlashIntensity - 1.8 * dt);
  const absKmh = Math.abs(speedMs) * 3.6;
  const sparkBase =
    isElectric && controls.pantographUp && ohe.lineVoltageKv > 0 && absKmh > 55
      ? Math.min(1, ((absKmh - 55) / 80) * (weather === 'MONSOON' ? 1.0 : 0.25))
      : 0;
  ohe.sparkIntensity = sparkBase * (Math.abs(Math.sin(s * 0.37)) > 0.78 ? 1.0 : 0.15);

  return {
    arcFlashTriggered,
    enteredPhase: bestPhase !== prevPhase ? bestPhase : null,
  };
}
