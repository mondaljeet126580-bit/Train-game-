import type { CoachSpec, CoachType, LocoSpec, LocoType, ScenarioConfig } from './types';

export const GRAVITY_MS2 = 9.80665;
export const AIR_BRAKE_WAVE_SPEED_MS = 270; // 260-280 m/s IR pneumatic wave speed
export const FOG_SPEED_CAP_KMH = 60;
export const CALLING_ON_SPEED_CAP_KMH = 15;
export const TURNOUT_1IN85_KMH = 15;
export const TURNOUT_1IN12_KMH = 30;

export const LOCO_SPECS: Record<LocoType, LocoSpec> = {
  WAP7: {
    type: 'WAP7',
    displayName: 'WAP-7 3-Phase Electric (6350 HP)',
    massTonnes: 123,
    maxPowerKw: 4740,
    startTractiveEffortKn: 322.6,
    maxRegenKn: 180,
    maxServiceKmh: 130,
    maxDesignKmh: 140,
    bodyLengthM: 20.562,
    couplerLengthM: 21.2,
    wheelRadiusM: 0.546,
    isElectric: true,
    hasNotches: false,
    davis: { a: 0.65, b: 0.0085, c: 0.00024 },
    defaultPriority: 1,
  },
  WDG4: {
    type: 'WDG4',
    displayName: 'WDG-4 EMD Diesel-Electric (4500 HP)',
    massTonnes: 126,
    maxPowerKw: 3355,
    startTractiveEffortKn: 520,
    maxRegenKn: 210, // dynamic rheostatic brake
    maxServiceKmh: 100,
    maxDesignKmh: 100,
    bodyLengthM: 21.24,
    couplerLengthM: 22.0,
    wheelRadiusM: 0.546,
    isElectric: false,
    hasNotches: true,
    davis: { a: 0.85, b: 0.011, c: 0.00032 },
    defaultPriority: 4,
  },
  EMU: {
    type: 'EMU',
    displayName: 'EMU / MEMU 3-Phase Local',
    massTonnes: 92, // distributed motor cars represented in rake
    maxPowerKw: 2600,
    startTractiveEffortKn: 265,
    maxRegenKn: 170,
    maxServiceKmh: 100,
    maxDesignKmh: 105,
    bodyLengthM: 20.72,
    couplerLengthM: 21.3,
    wheelRadiusM: 0.476,
    isElectric: true,
    hasNotches: false,
    davis: { a: 0.62, b: 0.008, c: 0.00022 },
    defaultPriority: 3,
  },
};

export const COACH_SPECS: Record<CoachType, CoachSpec> = {
  SL: { type: 'SL', massTonnes: 44.5, lengthM: 24.0, davis: { a: 0.68, b: 0.009, c: 0.00018 } },
  '3A': { type: '3A', massTonnes: 45.2, lengthM: 24.0, davis: { a: 0.68, b: 0.009, c: 0.00018 } },
  GS: { type: 'GS', massTonnes: 46.5, lengthM: 24.0, davis: { a: 0.70, b: 0.0095, c: 0.00019 } },
  SLR: { type: 'SLR', massTonnes: 42.0, lengthM: 24.0, davis: { a: 0.72, b: 0.0095, c: 0.00021 } },
  BOXN: { type: 'BOXN', massTonnes: 81.0, lengthM: 11.5, davis: { a: 1.1, b: 0.015, c: 0.00038 } },
};

export function makeCoachRake(pattern: 'EXPRESS' | 'MAIL' | 'EMU' | 'FREIGHT', count: number): CoachType[] {
  const clamped = Math.max(4, Math.min(24, Math.round(count)));
  const rake: CoachType[] = [];
  if (pattern === 'FREIGHT') {
    for (let i = 0; i < clamped - 1; i++) rake.push('BOXN');
    rake.push('SLR');
    return rake;
  }
  if (pattern === 'EMU') {
    for (let i = 0; i < clamped - 1; i++) rake.push('GS');
    rake.push('SLR');
    return rake;
  }
  // LHB Passenger rake: GS -> SL -> 3A -> SLR Guard van
  const bodyCount = clamped - 1;
  for (let i = 0; i < bodyCount; i++) {
    if (i === 0) rake.push('GS');
    else if (pattern === 'EXPRESS' && i <= Math.ceil(bodyCount * 0.5)) rake.push('3A');
    else if (pattern === 'MAIL' && i % 3 === 0) rake.push('3A');
    else rake.push('SL');
  }
  rake.push('SLR');
  return rake;
}

export function buildScenario(
  id: ScenarioConfig['id'],
  coachCount = 12,
  overrides: Partial<Pick<ScenarioConfig, 'weather' | 'timeOfDay' | 'incidentFrequency' | 'quality'>> = {},
): ScenarioConfig {
  const base = {
    weather: overrides.weather ?? 'SUNNY',
    timeOfDay: overrides.timeOfDay ?? 'NOON',
    incidentFrequency: overrides.incidentFrequency ?? 'REALISTIC',
    quality: overrides.quality ?? 'AUTO',
  };
  switch (id) {
    case 'rajdhani_wap7':
      return {
        id,
        title: '12951 Mumbai–Delhi Rajdhani Express',
        trainNumber: '12951',
        locoType: 'WAP7',
        priorityTier: 1,
        coachTypes: makeCoachRake('EXPRESS', coachCount),
        startTrack: 'DN_FAST',
        startS: 420,
        ...base,
      };
    case 'mail_wap7':
      return {
        id,
        title: '11029 Deccan Mail Express (Loop Overtake)',
        trainNumber: '11029',
        locoType: 'WAP7',
        priorityTier: 2,
        coachTypes: makeCoachRake('MAIL', coachCount),
        startTrack: 'DN_MAIN',
        startS: 420,
        ...base,
      };
    case 'emu_local':
      return {
        id,
        title: '90421 Kalyanpur Suburban EMU Local',
        trainNumber: '90421',
        locoType: 'EMU',
        priorityTier: 3,
        coachTypes: makeCoachRake('EMU', Math.min(12, coachCount)),
        startTrack: 'DN_MAIN',
        startS: 420,
        ...base,
      };
    case 'freight_wdg4':
      return {
        id,
        title: 'BOXN-14 Heavy Coal Freight (WDG-4)',
        trainNumber: 'BOXN-14',
        locoType: 'WDG4',
        priorityTier: 4,
        coachTypes: makeCoachRake('FREIGHT', Math.max(12, coachCount)),
        startTrack: 'DN_MAIN',
        startS: 420,
        ...base,
      };
  }
}
