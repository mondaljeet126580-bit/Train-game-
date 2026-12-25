import type { AiTrainSnapshot, PriorityTier } from './types';
import { ROUTE_TOTAL_LENGTH_M } from '@world/trackMath';

export function createInitialAiTrains(playerTier: PriorityTier): AiTrainSnapshot[] {
  const fleet: AiTrainSnapshot[] = [
    {
      id: 'AI_VB_UP',
      name: '22224 Vande Bharat Express',
      tier: 1,
      locoType: 'EMU',
      trackId: 'UP_MAIN',
      s: 4200,
      speedMs: 34.5, // ~124 km/h opposite crossing!
      direction: -1,
      lengthM: 170,
      coaches: 8,
      honking: false,
      state: 'CRUISING',
    },
    {
      id: 'AI_RAJ_UP',
      name: '12952 Tejas Rajdhani',
      tier: 1,
      locoType: 'WAP7',
      trackId: 'UP_FAST',
      s: 12800,
      speedMs: 36.0, // ~130 km/h
      direction: -1,
      lengthM: 280,
      coaches: 12,
      honking: false,
      state: 'CRUISING',
    },
    {
      id: 'AI_EMU_UP',
      name: '90418 Suburban Local',
      tier: 3,
      locoType: 'EMU',
      trackId: 'UP_MAIN',
      s: 19500,
      speedMs: 24.0,
      direction: -1,
      lengthM: 165,
      coaches: 8,
      honking: false,
      state: 'CRUISING',
    },
    {
      id: 'AI_FRT_UP',
      name: 'BOXN-09 Coal Freight',
      tier: 4,
      locoType: 'WDG4',
      trackId: 'UP_FAST',
      s: 29400,
      speedMs: 17.5,
      direction: -1,
      lengthM: 260,
      coaches: 18,
      honking: false,
      state: 'CRUISING',
    },
    {
      id: 'AI_EMU_DN_AHEAD',
      name: '90425 Fast Local EMU',
      tier: 3,
      locoType: 'EMU',
      trackId: 'DN_MAIN',
      s: 5600,
      speedMs: 23.0,
      direction: 1,
      lengthM: 160,
      coaches: 8,
      honking: false,
      state: 'CRUISING',
    },
  ];

  // When player drives a slower Mail / Local / Freight, spawn a Tier 1 Express trailing behind to overtake!
  if (playerTier >= 2) {
    fleet.push({
      id: 'AI_EXP_OVERTAKE',
      name: '12953 August Kranti Rajdhani',
      tier: 1,
      locoType: 'WAP7',
      trackId: 'DN_FAST',
      s: -1450,
      speedMs: 36.1, // 130 km/h
      direction: 1,
      lengthM: 260,
      coaches: 11,
      honking: false,
      state: 'OVERTAKING',
    });
  } else {
    fleet.push({
      id: 'AI_MAIL_DN',
      name: '11020 Konark Mail Express',
      tier: 2,
      locoType: 'WAP7',
      trackId: 'DN_MAIN',
      s: 8800,
      speedMs: 28.0,
      direction: 1,
      lengthM: 260,
      coaches: 11,
      honking: false,
      state: 'CRUISING',
    });
  }

  return fleet;
}

export function stepAiTrains(
  aiTrains: AiTrainSnapshot[],
  playerS: number,
  playerSpeedMs: number,
  dt: number,
): number {
  let maxPassbyShake = 0;

  for (const ai of aiTrains) {
    ai.s += ai.direction * ai.speedMs * dt;
    // Wrap traffic seamlessly along trunk corridor
    if (ai.direction === -1 && ai.s < -600) ai.s = ROUTE_TOTAL_LENGTH_M + 400;
    if (ai.direction === 1 && ai.s > ROUTE_TOTAL_LENGTH_M + 600) ai.s = -1800;

    // Trigger Doppler horn approaching player train (within 180 m)
    const dist = Math.abs(ai.s - playerS);
    ai.honking = dist > 35 && dist < 190;

    // Slipstream lateral shake when high-speed AI train roars alongside player cab
    if (dist < 42) {
      const relSpeedMs = Math.abs(ai.speedMs - ai.direction * playerSpeedMs);
      const strength = Math.min(1, (1 - dist / 42) * (relSpeedMs / 45));
      if (strength > maxPassbyShake) maxPassbyShake = strength;
    }
  }

  return maxPassbyShake;
}
