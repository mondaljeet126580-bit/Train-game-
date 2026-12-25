import { resolveFeather, resolveMaclsAspect } from './signalling';
import type {
  AiTrainSnapshot,
  LineTrackId,
  PriorityTier,
  RadioMessage,
  SignalState,
  TurnoutState,
} from './types';
import { STATIONS } from '@world/routeData';

export interface OvertakeOrder {
  stationId: string;
  overtakingTrainName: string;
  overtakingTrainId: string;
  loopReleased: boolean;
  announcedHold: boolean;
  announcedClear: boolean;
}

/**
 * Deadlock-free AI Section Controller FSM.
 * Priority Tiers: 1 Express > 2 Mail > 3 Local > 4 Freight.
 * Routes lower-priority player/AI into station Loop Line (YELLOW + Feather, Starter RED)
 * while higher-tier Express overtakes cleanly on the Main Line, then clears Starter.
 */
export class SectionDispatcher {
  public activeOvertake: OvertakeOrder | null = null;
  private radioCounter = 1000;

  /** Force-schedule an authentic Express Overtake loop-line hold at a given station. */
  initiateOvertake(
    stationId: string,
    overtakingTrainId: string,
    overtakingTrainName: string,
    turnouts: TurnoutState[],
    signals: SignalState[],
  ): boolean {
    const stn = STATIONS.find((st) => st.id === stationId && st.hasLoop);
    if (!stn) return false;
    this.activeOvertake = {
      stationId: stn.id,
      overtakingTrainId,
      overtakingTrainName,
      loopReleased: false,
      announcedHold: false,
      announcedClear: false,
    };
    const inPt = turnouts.find((t) => t.id === `PT_${stn.code}_IN`);
    const outPt = turnouts.find((t) => t.id === `PT_${stn.code}_OUT`);
    if (inPt) {
      inPt.occupied = false;
      inPt.position = 'REVERSE';
      inPt.bladeAnim = 1;
      inPt.routeLockedByTrainId = 'PLAYER';
    }
    if (outPt) {
      outPt.occupied = false;
      outPt.position = 'NORMAL';
      outPt.routeLockedByTrainId = null;
    }
    const homeSig = signals.find((sg) => sg.id === `SIG_${stn.code}_HOME`);
    const loopStartSig = signals.find((sg) => sg.id === `SIG_${stn.code}_LSTRT`);
    if (homeSig) {
      homeSig.defectiveForcedRed = false;
      homeSig.aspect = 'YELLOW';
      homeSig.feather = inPt ? resolveFeather(inPt) : 'RIGHT';
    }
    if (loopStartSig) {
      loopStartSig.defectiveForcedRed = false;
      loopStartSig.aspect = 'RED';
    }
    return true;
  }

  step(
    playerS: number,
    playerTrack: LineTrackId,
    playerTier: PriorityTier,
    playerLengthM: number,
    aiTrains: AiTrainSnapshot[],
    signals: SignalState[],
    turnouts: TurnoutState[],
    simTimeSec: number,
    emitRadio: (msg: RadioMessage) => void,
    forcedLcGateRedId: string | null,
  ): void {
    // 1. Update turnout occupancy / Point-Lock flags
    for (const t of turnouts) {
      let occ = Math.abs(playerS - t.s) < 35 || (playerS > t.s && playerS - playerLengthM < t.s + 25);
      let lockedBy: string | null = occ ? 'PLAYER' : null;
      if (!occ) {
        for (const ai of aiTrains) {
          if (Math.abs(ai.s - t.s) < 40) {
            occ = true;
            lockedBy = ai.id;
            break;
          }
        }
      }
      t.occupied = occ;
      t.approachLocked =
        playerS < t.s && t.s - playerS < 280 && (playerTrack === 'DN_MAIN' || playerTrack === 'DN_LOOP');
      if (!this.activeOvertake || this.activeOvertake.stationId !== t.stationId) {
        t.routeLockedByTrainId = lockedBy;
      }
    }

    // 2. Detect if a higher-priority trailing AI train needs to overtake player on DN_MAIN
    if (!this.activeOvertake && playerTier >= 2 && playerTrack === 'DN_MAIN') {
      const threat = aiTrains.find(
        (ai) =>
          ai.direction === 1 &&
          ai.tier < playerTier &&
          (ai.trackId === 'DN_MAIN' || ai.trackId === 'DN_FAST') &&
          ai.s < playerS &&
          playerS - ai.s < 2600 &&
          playerS - ai.s > 250,
      );
      if (threat) {
        // Reserve next station ahead with a loop (deadlock check: only 1 active loop hold at a time)
        const loopStn = STATIONS.find((st) => st.hasLoop && st.loopStartS > playerS + 450 && st.loopStartS < playerS + 6500);
        if (loopStn) {
          this.activeOvertake = {
            stationId: loopStn.id,
            overtakingTrainId: threat.id,
            overtakingTrainName: threat.name,
            loopReleased: false,
            announcedHold: false,
            announcedClear: false,
          };
          const inPt = turnouts.find((t) => t.id === `PT_${loopStn.code}_IN`);
          if (inPt && !inPt.occupied) {
            inPt.position = 'REVERSE';
            inPt.routeLockedByTrainId = 'PLAYER';
          }
        }
      }
    }

    // 3. Manage active overtake loop hold -> Express pass -> Starter clear
    if (this.activeOvertake) {
      const stn = STATIONS.find((st) => st.id === this.activeOvertake?.stationId);
      const overtaker = aiTrains.find((a) => a.id === this.activeOvertake?.overtakingTrainId);
      const inPt = stn ? turnouts.find((t) => t.id === `PT_${stn.code}_IN`) : undefined;
      const outPt = stn ? turnouts.find((t) => t.id === `PT_${stn.code}_OUT`) : undefined;

      if (stn && !this.activeOvertake.announcedHold) {
        this.activeOvertake.announcedHold = true;
        emitRadio({
          id: ++this.radioCounter,
          role: 'SCOR',
          sender: 'Section Controller',
          text: `Controller to Train: Divert to ${stn.name} Loop Line (YELLOW + Feather, ${inPt?.speedLimitKmh ?? 15} km/h). Hold Starter RED for ${this.activeOvertake.overtakingTrainName} overtake.`,
          priority: 7,
          timestampSec: simTimeSec,
          speak: true,
          durationSec: 7.5,
        });
      }

      if (stn && overtaker) {
        const loopStartSig = signals.find((sg) => sg.id === `SIG_${stn.code}_LSTRT`);
        const homeSig = signals.find((sg) => sg.id === `SIG_${stn.code}_HOME`);
        const clearedOverlap = overtaker.s - overtaker.lengthM > stn.sEnd + 220;

        if (!clearedOverlap) {
          if (loopStartSig) loopStartSig.aspect = 'RED';
          if (homeSig && inPt) {
            homeSig.feather = resolveFeather(inPt);
            homeSig.aspect = 'YELLOW';
          }
        } else if (!this.activeOvertake.announcedClear) {
          if (inPt && !inPt.occupied) inPt.position = 'NORMAL';
          if (outPt && !outPt.occupied) outPt.position = 'REVERSE';
          const outReady = !outPt || outPt.position === 'REVERSE';
          if (outReady) {
            this.activeOvertake.announcedClear = true;
            this.activeOvertake.loopReleased = true;
            if (loopStartSig) loopStartSig.aspect = 'YELLOW';
            emitRadio({
              id: ++this.radioCounter,
              role: 'SCOR',
              sender: 'Section Controller',
              text: `${this.activeOvertake.overtakingTrainName} cleared Main Line. ${stn.name} Loop Starter cleared — proceed onto Main Line!`,
              priority: 6,
              timestampSec: simTimeSec,
              speak: true,
              durationSec: 6.5,
            });
          } else if (loopStartSig) {
            loopStartSig.aspect = 'RED';
          }
        } else if (playerS > stn.loopEndS + 120) {
          if (outPt && !outPt.occupied) {
            outPt.position = 'NORMAL';
            outPt.routeLockedByTrainId = null;
          }
          if (inPt) inPt.routeLockedByTrainId = null;
          if (loopStartSig) loopStartSig.aspect = 'RED';
          this.activeOvertake = null;
        } else {
          if (inPt && !inPt.occupied && inPt.position !== 'NORMAL') inPt.position = 'NORMAL';
          if (outPt && !outPt.occupied && outPt.position !== 'REVERSE') outPt.position = 'REVERSE';
        }
      }
    }

    // 4. Cascade 4-aspect MACLS backwards along each track
    const dnSignals = signals
      .filter((sg) => sg.direction === 1 && sg.trackId === 'DN_MAIN')
      .sort((a, b) => b.s - a.s);

    let nextAspect: SignalState['aspect'] = 'GREEN';
    for (const sig of dnSignals) {
      const blockEnd = sig.s + 1200;
      const aiAhead = aiTrains.some(
        (ai) => ai.trackId === 'DN_MAIN' && ai.s > sig.s && ai.s - ai.lengthM < blockEnd,
      );
      const forcedGate = sig.isGateSignal && forcedLcGateRedId === sig.stationId;
      const forcedRed = sig.defectiveForcedRed || forcedGate;
      const linkedPt = turnouts.find((t) => sig.protectedTurnoutIds.includes(t.id));
      const diverging = linkedPt?.position === 'REVERSE';

      // Preserve active overtake Home yellow + feather
      const inOvertakeHome =
        this.activeOvertake &&
        sig.stationId === this.activeOvertake.stationId &&
        sig.kind === 'HOME' &&
        !this.activeOvertake.loopReleased;

      if (inOvertakeHome) {
        sig.aspect = 'YELLOW';
        sig.feather = linkedPt ? resolveFeather(linkedPt) : 'RIGHT';
      } else {
        sig.aspect = resolveMaclsAspect(aiAhead, nextAspect, forcedRed, diverging);
        sig.feather = diverging ? resolveFeather(linkedPt) : 'NONE';
      }
      nextAspect = sig.aspect;
    }

    // Keep defective DN_FAST signals at RED until T/369(3b) / Calling-On authority
    const dnFastSignals = signals
      .filter((sg) => sg.direction === 1 && sg.trackId === 'DN_FAST')
      .sort((a, b) => b.s - a.s);
    let nextFastAspect: SignalState['aspect'] = 'GREEN';
    for (const sig of dnFastSignals) {
      const blockEnd = sig.s + 1200;
      const aiAhead = aiTrains.some(
        (ai) => ai.trackId === 'DN_FAST' && ai.s > sig.s && ai.s - ai.lengthM < blockEnd,
      );
      sig.aspect = resolveMaclsAspect(aiAhead, nextFastAspect, sig.defectiveForcedRed, false);
      nextFastAspect = sig.aspect;
    }
  }
}
