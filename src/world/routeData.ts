import type { LineTrackId, SignalState, TurnoutState } from '@sim/types';

export type BiomeId =
  | 'MEGA_JUNCTION'
  | 'SUBURBS'
  | 'RURAL_FIELDS'
  | 'RIVER_BRIDGE'
  | 'MOUNTAIN_GHAT'
  | 'LOCO_SHED';

export interface StationDef {
  id: string;
  name: string;
  code: string;
  sStart: number;
  sEnd: number;
  platforms: number;
  lines: number; // 2, 3, or 4 trunk lines
  biome: BiomeId;
  hasLoop: boolean;
  loopStartS: number;
  loopEndS: number;
  defaultStopPlatform: string;
}

export interface LevelCrossingDef {
  id: string;
  name: string;
  s: number;
}

export const STATIONS: StationDef[] = [
  {
    id: 'STN_KYN',
    name: 'Kalyanpur Central',
    code: 'KYN',
    sStart: 120,
    sEnd: 680,
    platforms: 8,
    lines: 4,
    biome: 'MEGA_JUNCTION',
    hasLoop: true,
    loopStartS: 0,
    loopEndS: 920,
    defaultStopPlatform: 'PF 3',
  },
  {
    id: 'STN_DDR',
    name: 'Dadar West Suburban',
    code: 'DDR',
    sStart: 4950,
    sEnd: 5380,
    platforms: 4,
    lines: 4,
    biome: 'SUBURBS',
    hasLoop: true,
    loopStartS: 4680,
    loopEndS: 5640,
    defaultStopPlatform: 'PF 2',
  },
  {
    id: 'STN_KJT',
    name: 'Karjat Valley Junction',
    code: 'KJT',
    sStart: 11520,
    sEnd: 12080,
    platforms: 6,
    lines: 3,
    biome: 'RURAL_FIELDS',
    hasLoop: true,
    loopStartS: 11180,
    loopEndS: 12390,
    defaultStopPlatform: 'PF 4 (Loop)',
  },
  {
    id: 'STN_IND',
    name: 'Indrayani Bridge Cabin',
    code: 'IND',
    sStart: 17520,
    sEnd: 17840,
    platforms: 2,
    lines: 2,
    biome: 'RIVER_BRIDGE',
    hasLoop: false,
    loopStartS: 17520,
    loopEndS: 17840,
    defaultStopPlatform: 'PF 1',
  },
  {
    id: 'STN_LNL',
    name: 'Lonavala Ghat Pass',
    code: 'LNL',
    sStart: 24250,
    sEnd: 24780,
    platforms: 4,
    lines: 2,
    biome: 'MOUNTAIN_GHAT',
    hasLoop: true,
    loopStartS: 23980,
    loopEndS: 25040,
    defaultStopPlatform: 'PF 2 (Loop)',
  },
  {
    id: 'STN_CHW',
    name: 'Chinchwad Loop Halt',
    code: 'CHW',
    sStart: 30950,
    sEnd: 31450,
    platforms: 4,
    lines: 3,
    biome: 'SUBURBS',
    hasLoop: true,
    loopStartS: 30640,
    loopEndS: 31720,
    defaultStopPlatform: 'PF 3 (Loop)',
  },
  {
    id: 'STN_BNJ',
    name: 'Bharat Nagar Junction',
    code: 'BNJ',
    sStart: 37820,
    sEnd: 38360,
    platforms: 7,
    lines: 4,
    biome: 'MEGA_JUNCTION',
    hasLoop: true,
    loopStartS: 37540,
    loopEndS: 38400,
    defaultStopPlatform: 'PF 1',
  },
];

export const LEVEL_CROSSINGS: LevelCrossingDef[] = [
  { id: 'LC_1', name: 'LC-12A Suburban Road', s: 3250 },
  { id: 'LC_2', name: 'LC-19 Village Canal', s: 8650 },
  { id: 'LC_3', name: 'LC-24 Karjat Highway', s: 13150 },
  { id: 'LC_4', name: 'LC-31 River Approach', s: 16250 },
  { id: 'LC_5', name: 'LC-44 Chinchwad Market', s: 29450 },
];

export function getBiomeAtS(s: number): BiomeId {
  if (s >= 720 && s < 1650) return 'LOCO_SHED';
  if (s < 1800 || s >= 36200) return 'MEGA_JUNCTION';
  if (s < 7200 || (s >= 29000 && s < 36200)) return 'SUBURBS';
  if (s < 16300) return 'RURAL_FIELDS';
  if (s < 18850) return 'RIVER_BRIDGE';
  return 'MOUNTAIN_GHAT';
}

export function getLineCountAtS(s: number): number {
  if (s < 7500 || s >= 35200) return 4;
  if (s < 15200 || s >= 28500) return 3;
  return 2;
}

export function getActiveTracksAtS(s: number): LineTrackId[] {
  const count = getLineCountAtS(s);
  const tracks: LineTrackId[] = ['DN_MAIN', 'UP_MAIN'];
  if (count >= 3) tracks.push('DN_FAST');
  if (count >= 4) tracks.push('UP_FAST');
  if (s >= 700 && s <= 1650) tracks.push('SHED');
  for (const st of STATIONS) {
    if (st.hasLoop && s >= st.loopStartS && s <= st.loopEndS) {
      tracks.push('DN_LOOP');
      break;
    }
  }
  return tracks;
}

export function buildInitialTurnouts(): TurnoutState[] {
  const out: TurnoutState[] = [];
  for (const st of STATIONS) {
    if (!st.hasLoop) continue;
    const isHeavy = st.code === 'KYN' || st.code === 'KJT' || st.code === 'CHW';
    const ratio: '1:8.5' | '1:12' = isHeavy ? '1:12' : '1:8.5';
    const speed: 15 | 30 = isHeavy ? 30 : 15;
    out.push({
      id: `PT_${st.code}_IN`,
      stationId: st.id,
      s: st.loopStartS,
      ratio,
      speedLimitKmh: speed,
      position: 'NORMAL',
      targetTrack: 'DN_LOOP',
      occupied: false,
      approachLocked: false,
      routeLockedByTrainId: null,
      bladeAnim: 0,
    });
    out.push({
      id: `PT_${st.code}_OUT`,
      stationId: st.id,
      s: st.loopEndS,
      ratio,
      speedLimitKmh: speed,
      position: 'NORMAL',
      targetTrack: 'DN_MAIN',
      occupied: false,
      approachLocked: false,
      routeLockedByTrainId: null,
      bladeAnim: 0,
    });
  }
  return out;
}

export function buildInitialSignals(): SignalState[] {
  const sigs: SignalState[] = [];
  for (const st of STATIONS) {
    // Distant -> Home -> Starter -> Advance Starter on DN_MAIN & DN_FAST
    sigs.push({
      id: `SIG_${st.code}_DIST`,
      stationId: st.id,
      trackId: 'DN_MAIN',
      s: Math.max(80, st.loopStartS - 950),
      direction: 1,
      kind: 'DISTANT',
      aspect: 'GREEN',
      feather: 'NONE',
      callingOnLit: false,
      isGateSignal: false,
      isAutoSignal: false,
      defectiveForcedRed: false,
      authorityGranted: false,
      protectedTurnoutIds: [],
      nextBlockId: `BLK_${st.code}_APP`,
      speedLimitKmh: 130,
    });
    sigs.push({
      id: `SIG_${st.code}_HOME`,
      stationId: st.id,
      trackId: 'DN_MAIN',
      s: Math.max(120, st.loopStartS - 180),
      direction: 1,
      kind: 'HOME',
      aspect: 'GREEN',
      feather: 'NONE',
      callingOnLit: false,
      isGateSignal: false,
      isAutoSignal: false,
      defectiveForcedRed: false,
      authorityGranted: false,
      protectedTurnoutIds: st.hasLoop ? [`PT_${st.code}_IN`] : [],
      nextBlockId: `BLK_${st.code}_STN`,
      speedLimitKmh: 130,
    });
    sigs.push({
      id: `SIG_${st.code}_STRT`,
      stationId: st.id,
      trackId: 'DN_MAIN',
      s: st.sEnd + 45,
      direction: 1,
      kind: 'STARTER',
      aspect: 'GREEN',
      feather: 'NONE',
      callingOnLit: false,
      isGateSignal: false,
      isAutoSignal: false,
      defectiveForcedRed: false,
      authorityGranted: false,
      protectedTurnoutIds: st.hasLoop ? [`PT_${st.code}_OUT`] : [],
      nextBlockId: `BLK_${st.code}_DEP`,
      speedLimitKmh: 130,
    });
    // Loop starter
    if (st.hasLoop) {
      sigs.push({
        id: `SIG_${st.code}_LSTRT`,
        stationId: st.id,
        trackId: 'DN_LOOP',
        s: st.sEnd + 35,
        direction: 1,
        kind: 'STARTER',
        aspect: 'RED',
        feather: 'NONE',
        callingOnLit: false,
        isGateSignal: false,
        isAutoSignal: false,
        defectiveForcedRed: false,
        authorityGranted: false,
        protectedTurnoutIds: [`PT_${st.code}_OUT`],
        nextBlockId: `BLK_${st.code}_DEP`,
        speedLimitKmh: 30,
      });
    }
    // Fast line starter where 4-line exists
    if (st.lines >= 3) {
      sigs.push({
        id: `SIG_${st.code}_FAST_STRT`,
        stationId: st.id,
        trackId: 'DN_FAST',
        s: st.sEnd + 45,
        direction: 1,
        kind: 'AUTO',
        aspect: 'GREEN',
        feather: 'NONE',
        callingOnLit: false,
        isGateSignal: false,
        isAutoSignal: true,
        defectiveForcedRed: false,
        authorityGranted: false,
        protectedTurnoutIds: [],
        nextBlockId: `BLK_${st.code}_FAST_DEP`,
        speedLimitKmh: 130,
      });
    }
  }

  // Gate stop signals for all Level Crossings
  for (const lc of LEVEL_CROSSINGS) {
    sigs.push({
      id: `SIG_${lc.id}_G`,
      stationId: lc.id,
      trackId: 'DN_MAIN',
      s: lc.s - 200,
      direction: 1,
      kind: 'GATE',
      aspect: 'GREEN',
      feather: 'NONE',
      callingOnLit: false,
      isGateSignal: true,
      isAutoSignal: false,
      defectiveForcedRed: false,
      authorityGranted: false,
      protectedTurnoutIds: [],
      nextBlockId: `BLK_${lc.id}`,
      speedLimitKmh: 130,
    });
  }

  // Sort strictly ascending along corridor s
  return sigs.sort((a, b) => a.s - b.s);
}

export function findNextStation(s: number): { station: StationDef; distanceM: number } {
  for (const st of STATIONS) {
    if (st.sEnd >= s - 50) {
      return { station: st, distanceM: Math.max(0, st.sStart - s) };
    }
  }
  const last = STATIONS[STATIONS.length - 1];
  return { station: last, distanceM: 0 };
}
