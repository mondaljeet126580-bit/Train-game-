import { AIR_BRAKE_WAVE_SPEED_MS, COACH_SPECS } from './locoSpecs';
import type { BrakeState, CabControls, CoachType } from './types';

export const VCD_WARN_SEC = 48;
export const VCD_BUZZER_SEC = 56;
export const VCD_PENALTY_SEC = 60;

export function createInitialBrakeState(coachCount: number): BrakeState {
  return {
    bpLoco: 5.0,
    fpLoco: 6.0,
    mrPressure: 9.2,
    bcLoco: 0.0,
    coachBp: new Array(coachCount).fill(5.0),
    coachBc: new Array(coachCount).fill(0.0),
    coachAr: new Array(coachCount).fill(5.0),
    delayQueue: [],
    totalRetardationKn: 0,
    acpActiveCoach: null,
    vcdTimerSec: 0,
    vcdWarn: false,
    vcdBuzzer: false,
    vcdPenalty: false,
    emergencyActive: false,
    hissIntensity: 0,
  };
}

/** Reset VCD inactivity timer on deliberate cab action. */
export function resetVcd(brakes: BrakeState): void {
  brakes.vcdTimerSec = 0;
  brakes.vcdWarn = false;
  brakes.vcdBuzzer = false;
}

/**
 * Step pneumatic air brake wave (270 m/s), MR compressor, SA9 loco brake,
 * ACP coach venting, and 60s VCD vigilance penalty.
 */
export function stepAirBrakes(
  brakes: BrakeState,
  controls: CabControls,
  coaches: CoachType[],
  speedMs: number,
  dt: number,
  isEmu: boolean,
): void {
  // VCD only arms above 5 km/h (1.4 m/s)
  if (Math.abs(speedMs) > 1.4 && !brakes.vcdPenalty) {
    if (controls.vcdAckPressed || controls.hornHigh || controls.hornLow) {
      resetVcd(brakes);
    } else {
      brakes.vcdTimerSec += dt;
      brakes.vcdWarn = brakes.vcdTimerSec >= VCD_WARN_SEC;
      brakes.vcdBuzzer = brakes.vcdTimerSec >= VCD_BUZZER_SEC;
      if (brakes.vcdTimerSec >= VCD_PENALTY_SEC) {
        brakes.vcdPenalty = true;
        brakes.emergencyActive = true;
      }
    }
  } else if (Math.abs(speedMs) <= 0.1 && controls.vcdAckPressed) {
    brakes.vcdPenalty = false;
    resetVcd(brakes);
  }

  // Determine commanded equalizing reservoir / BP target
  let targetBp = 5.0;
  if (controls.a9Position >= 1.25 || brakes.emergencyActive || brakes.vcdPenalty) {
    targetBp = 0.0;
    brakes.emergencyActive = true;
  } else if (controls.a9Position > 0.02) {
    // 0 -> 5.0, 0.1 -> 4.5 (min reduction), 1.0 -> 3.5 (full service)
    targetBp = controls.a9Position <= 0.1
      ? 5.0 - controls.a9Position * 5.0
      : 4.5 - ((controls.a9Position - 0.1) / 0.9) * 1.0;
  }

  // If ACP is pulled in a passenger coach, BP vents toward ~2.0 kg/cm^2 continuously
  if (brakes.acpActiveCoach !== null) {
    const idx = Math.max(0, Math.min(coaches.length - 1, brakes.acpActiveCoach));
    brakes.coachBp[idx] = Math.max(1.8, brakes.coachBp[idx] - 1.8 * dt);
    targetBp = Math.min(targetBp, 2.2);
  }

  // Propagate loco BP change at realistic 270 m/s wave speed across coach array
  const prevLocoBp = brakes.bpLoco;
  const ventRate = targetBp < brakes.bpLoco ? (brakes.emergencyActive ? 2.4 : 0.85) : 0.42;
  const delta = targetBp - brakes.bpLoco;
  brakes.bpLoco += Math.sign(delta) * Math.min(Math.abs(delta), ventRate * dt);

  // Per-coach wave lag (~24 m / 270 m/s ≈ 0.089 s per coach, ~2.1s across 24 coaches)
  let cumDistM = 0;
  const waveSpeed = isEmu ? 900 : AIR_BRAKE_WAVE_SPEED_MS; // EMU electro-pneumatic response
  for (let i = 0; i < coaches.length; i++) {
    cumDistM += COACH_SPECS[coaches[i]].lengthM;
    const tau = Math.max(0.05, cumDistM / waveSpeed);
    const localTarget =
      brakes.acpActiveCoach === i ? 1.8 : brakes.bpLoco;
    const cDelta = localTarget - brakes.coachBp[i];
    // Wave lag scales transfer coefficient smoothly
    const alpha = Math.min(1, dt / (tau + (cDelta > 0 ? 0.65 : 0.25)));
    brakes.coachBp[i] += cDelta * alpha;

    // Triple valve fills Brake Cylinder (BC) inversely proportional to BP drop
    const desiredBc = Math.min(3.8, Math.max(0, (5.0 - brakes.coachBp[i]) * 2.5));
    const bcRate = desiredBc > brakes.coachBc[i] ? (isEmu ? 3.5 : 2.1) : 1.1;
    const bcDiff = desiredBc - brakes.coachBc[i];
    brakes.coachBc[i] += Math.sign(bcDiff) * Math.min(Math.abs(bcDiff), bcRate * dt);
  }

  // If ACP is active, back-propagate pressure drop cleanly to loco too
  if (brakes.acpActiveCoach !== null) {
    const avgCoachBp =
      brakes.coachBp.reduce((sum, v) => sum + v, 0) / Math.max(1, brakes.coachBp.length);
    brakes.bpLoco = Math.min(brakes.bpLoco, avgCoachBp + 0.35);
  }

  // Loco direct SA9 brake + blended A9 BC
  const locoAutoBc = Math.min(3.8, Math.max(0, (5.0 - brakes.bpLoco) * 2.5));
  const sa9Bc = controls.sa9Position * 3.5;
  const locoTargetBc = Math.max(locoAutoBc, sa9Bc);
  brakes.bcLoco += Math.sign(locoTargetBc - brakes.bcLoco) * Math.min(Math.abs(locoTargetBc - brakes.bcLoco), 3.2 * dt);

  // Main Reservoir & Feed Pipe compressor recharge
  const airDraw = Math.abs(brakes.bpLoco - prevLocoBp) * 1.4 + (brakes.acpActiveCoach !== null ? 0.18 : 0);
  brakes.mrPressure -= airDraw * dt;
  if (brakes.mrPressure < 8.4) {
    brakes.mrPressure = Math.min(10.0, brakes.mrPressure + 0.32 * dt);
  }
  brakes.mrPressure = Math.max(6.2, Math.min(10.0, brakes.mrPressure));
  brakes.fpLoco = Math.min(6.0, Math.max(4.8, brakes.mrPressure * 0.65));

  // Total brake retardation force (kN)
  let totalKn = (brakes.bcLoco / 3.8) * 145; // Loco braking
  for (let i = 0; i < coaches.length; i++) {
    const maxCoachKn = coaches[i] === 'BOXN' ? 58 : 42;
    totalKn += (brakes.coachBc[i] / 3.8) * maxCoachKn;
  }
  brakes.totalRetardationKn = totalKn;

  // Audible air hiss proportional to venting rate or ACP leak
  const venting = Math.max(0, prevLocoBp - brakes.bpLoco) / Math.max(0.001, dt);
  brakes.hissIntensity = Math.min(
    1,
    Math.max(venting * 0.45, brakes.acpActiveCoach !== null ? 0.72 : 0),
  );
}

export function clearEmergencyAndRecharge(brakes: BrakeState, controls: CabControls): void {
  if (brakes.acpActiveCoach !== null) return; // Must reset ACP valve first
  brakes.emergencyActive = false;
  brakes.vcdPenalty = false;
  resetVcd(brakes);
  controls.a9Position = 0;
}
