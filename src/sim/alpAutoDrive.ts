import type {
  BrakeState,
  CabControls,
  IncidentState,
  OheState,
  SignalState,
} from './types';

export interface AlpStepResult {
  alertText: string | null;
}

/**
 * Assistant Loco Pilot (ALP) Auto-Drive Hold.
 * Safely drives while the player walks passenger coaches, obeying signals,
 * Neutral Sections (OPEN DJ / CLOSE DJ), VCD, and speed limits.
 * Raises urgent VHF/HUD alerts whenever an emergency requires LP intervention.
 */
export function stepAlpAutoDrive(
  controls: CabControls,
  brakes: BrakeState,
  ohe: OheState,
  speedMs: number,
  speedLimitKmh: number,
  nextSignal: SignalState | null,
  nextSignalDistM: number,
  activeIncidents: IncidentState[],
  dt: number,
): AlpStepResult {
  // Always keep VCD acknowledged in ALP Hold mode
  controls.vcdAckPressed = brakes.vcdTimerSec > 35;

  // Check urgent incidents requiring LP return to cab
  const critical = activeIncidents.find(
    (inc) =>
      inc.active &&
      inc.stage !== 'CLEARED' &&
      (inc.type === 'LC_GATE_HAZARD' ||
        inc.type === 'TRACK_OBSTRUCTION' ||
        inc.type === 'HOT_AXLE_SMOKE' ||
        inc.type === 'ACP' ||
        inc.type === 'SIGNAL_FAILURE'),
  );

  if (critical) {
    // ALP applies protective braking safely and calls LP on radio
    controls.throttle = 0;
    controls.a9Position = Math.min(1.0, controls.a9Position + 1.2 * dt);
    if (critical.requiresWhistle && critical.s - 0 > 0) {
      controls.hornHigh = true;
    }
    return {
      alertText: `ALP Alert: ${critical.label} — Return to Cab!`,
    };
  }

  controls.hornHigh = false;
  controls.hornLow = false;

  // Automatic Neutral Section handling — coast cleanly with DJ open
  if (ohe.neutralPhase === 'OPEN_DJ' || ohe.neutralPhase === 'DEAD_ZONE') {
    controls.throttle = 0;
    controls.vcbClosed = false;
    controls.a9Position = Math.max(0, controls.a9Position - 1.5 * dt);
    return {
      alertText: ohe.neutralPhase === 'OPEN_DJ' ? 'ALP: Neutral Section — DJ Opened' : 'ALP: Coasting through Dead Zone',
    };
  } else if (ohe.neutralPhase === 'CLOSE_DJ' || ohe.neutralPhase === 'CLEAR') {
    if (!controls.vcbClosed && ohe.lineVoltageKv >= 17.5 && !brakes.vcdPenalty) {
      controls.vcbClosed = true;
    }
  }

  // Target speed selection respecting Red/Yellow signals
  const speedKmh = speedMs * 3.6;
  let targetKmh = Math.max(0, speedLimitKmh - 5);
  if (nextSignal) {
    if (nextSignal.aspect === 'RED' && !nextSignal.callingOnLit && !nextSignal.authorityGranted) {
      if (nextSignalDistM < 650) targetKmh = Math.min(targetKmh, Math.max(0, (nextSignalDistM - 25) * 0.08));
      if (nextSignalDistM < 45) targetKmh = 0;
    } else if (nextSignal.aspect === 'YELLOW') {
      targetKmh = Math.min(targetKmh, 42);
    } else if (nextSignal.aspect === 'DOUBLE_YELLOW') {
      targetKmh = Math.min(targetKmh, 72);
    }
  }

  if (controls.reverser === 0) controls.reverser = 1;
  if (controls.doorsOpen && targetKmh > 0) {
    controls.throttle = 0;
    controls.a9Position = 0.5;
    return { alertText: 'ALP: Doors open — holding brakes until closed.' };
  }

  const err = targetKmh - speedKmh;
  if (brakes.acpActiveCoach !== null || brakes.emergencyActive) {
    controls.throttle = 0;
    return { alertText: 'ALP: Emergency brake active!' };
  }

  if (err > 4) {
    controls.a9Position = 0;
    controls.sa9Position = 0;
    const desiredThrottle = Math.min(0.85, err / 25);
    controls.throttle += (desiredThrottle - controls.throttle) * Math.min(1, 2.0 * dt);
  } else if (err < -3) {
    controls.throttle = Math.max(-0.6, Math.min(0, err / 20));
    if (err < -12) {
      controls.a9Position = Math.min(0.85, Math.abs(err) / 38);
    }
  } else {
    if (targetKmh <= 0.5 && speedKmh < 3) {
      // Hold train firmly at Red signal / station stop even on steep Ghat gradients
      controls.throttle = 0;
      controls.a9Position = Math.max(controls.a9Position, 0.55);
    } else {
      controls.a9Position = Math.max(0, controls.a9Position - 1.5 * dt);
      controls.throttle *= 1 - Math.min(1, dt * 1.2);
    }
  }

  return { alertText: null };
}
