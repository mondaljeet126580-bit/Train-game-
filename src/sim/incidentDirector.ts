import type {
  AuthorityOrder,
  BrakeState,
  CabControls,
  IncidentFrequency,
  IncidentState,
  IncidentType,
  LineTrackId,
  OheState,
  RadioMessage,
  SignalState,
  WeatherMode,
} from './types';
import { LEVEL_CROSSINGS } from '@world/routeData';

const FREQUENCY_INTERVAL_SEC: Record<IncidentFrequency, number> = {
  CALM: 220,
  REALISTIC: 95,
  HIGH_CHAOS: 38,
};

export interface IncidentTickContext {
  dt: number;
  simTimeSec: number;
  playerS: number;
  playerTrackId?: LineTrackId;
  speedMs: number;
  coachCount: number;
  controls: CabControls;
  brakes: BrakeState;
  ohe: OheState;
  signals: SignalState[];
  weather: WeatherMode;
  setWeather: (w: WeatherMode) => void;
  setAuthority: (auth: AuthorityOrder | null) => void;
  emitRadio: (msg: RadioMessage) => void;
  onFogDetonatorBang: () => void;
  onPenalty: (pts: number, reason: string) => void;
}

export class IncidentDirector {
  public frequency: IncidentFrequency = 'REALISTIC';
  public incidents: IncidentState[] = [];
  public forcedLcGateRedStationId: string | null = null;
  public fogDetonatorFiredForSignal = new Set<string>();
  private nextId = 1;
  private radioId = 5000;
  private cooldownSec = 32;
  private rngState = 1337;

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0xffffffff;
  }

  reset(frequency: IncidentFrequency): void {
    this.frequency = frequency;
    this.incidents = [];
    this.forcedLcGateRedStationId = null;
    this.fogDetonatorFiredForSignal.clear();
    this.cooldownSec = FREQUENCY_INTERVAL_SEC[frequency] * 0.55;
  }

  /** Clear any currently active incident of a given type (used for repeatable scenario tests). */
  clearActiveType(type: IncidentType, signals?: SignalState[], brakes?: BrakeState, ohe?: OheState): void {
    for (const inc of this.incidents) {
      if (inc.type === type && inc.active) {
        inc.active = false;
        inc.stage = 'CLEARED';
        if (type === 'LC_GATE_HAZARD') {
          this.forcedLcGateRedStationId = null;
        } else if (type === 'ACP' && brakes && brakes.acpActiveCoach === inc.coachIndex) {
          brakes.acpActiveCoach = null;
        } else if (type === 'SIGNAL_FAILURE' && signals) {
          const sig = signals.find((sg) => Math.abs(sg.s - inc.s) < 5);
          if (sig) {
            sig.defectiveForcedRed = false;
            sig.callingOnLit = false;
            sig.authorityGranted = false;
          }
        } else if (type === 'OHE_FAILURE_AND_FOG' && inc.subKind === 'OHE_OUTAGE' && ohe) {
          ohe.gridPowerOutage = false;
        }
      }
    }
  }

  /** Deterministically or randomly trigger one of the 6 core IR incidents (optional subKind override). */
  triggerIncident(
    type: IncidentType,
    ctx: IncidentTickContext,
    subKindOverride?: IncidentState['subKind'],
  ): IncidentState {
    // Prevent duplicates of the same active type
    const existing = this.incidents.find((i) => i.type === type && i.active);
    if (existing) return existing;

    const id = `INC_${this.nextId++}`;
    const trackId: LineTrackId = ctx.playerTrackId ?? 'DN_MAIN';
    let inc: IncidentState;

    switch (type) {
      case 'LC_GATE_HAZARD': {
        const lc =
          LEVEL_CROSSINGS.find((l) => l.s > ctx.playerS + 260) ??
          { id: 'LC_1', name: 'LC-12A', s: ctx.playerS + 420 };
        const sub: 'TRUCK' | 'AUTO' =
          subKindOverride === 'TRUCK' || subKindOverride === 'AUTO'
            ? subKindOverride
            : this.rand() > 0.5
            ? 'TRUCK'
            : 'AUTO';
        this.forcedLcGateRedStationId = lc.id;
        inc = {
          id, type, active: true, stage: 'ACTION_REQUIRED',
          s: lc.s, trackId, coachIndex: 0, subKind: sub,
          label: `${lc.name} Open / ${sub === 'TRUCK' ? 'Stalled Truck' : 'Auto'} on Track`,
          timerSec: 0, alpDispatched: false,
          requiresFullStop: true, requiresWhistle: true, whistleAccumSec: 0, speedCapKmh: 15,
        };
        this.say(ctx, 'EMERGENCY', 'Gatekeeper VHF',
          `EMERGENCY! ${lc.name} barrier stuck open — ${sub === 'TRUCK' ? 'truck stalled' : 'auto stalled'} on track! Apply Emergency Brake and sound continuous whistle!`, 10);
        break;
      }
      case 'ACP': {
        const coachIdx = Math.max(0, Math.min(ctx.coachCount - 2, Math.floor(this.rand() * Math.max(1, ctx.coachCount - 1))));
        ctx.brakes.acpActiveCoach = coachIdx;
        inc = {
          id, type, active: true, stage: 'ACTION_REQUIRED',
          s: ctx.playerS, trackId, coachIndex: coachIdx,
          label: `Alarm Chain Pulling — Coach #${coachIdx + 1}`,
          timerSec: 0, alpDispatched: false,
          requiresFullStop: true, requiresWhistle: false, whistleAccumSec: 0, speedCapKmh: null,
        };
        this.say(ctx, 'GUARD', `Guard (SLR)`,
          `Alarm Chain Pulled in Coach #${coachIdx + 1}! BP dropping rapidly. Stop safely and walk back or dispatch ALP to reset the ACP valve.`, 9);
        break;
      }
      case 'SIGNAL_FAILURE': {
        const sig =
          ctx.signals.find((sg) => sg.direction === 1 && sg.trackId === trackId && sg.s > ctx.playerS + 100) ??
          ctx.signals.find((sg) => sg.direction === 1 && sg.trackId === 'DN_MAIN' && sg.s > ctx.playerS + 100);
        if (sig) {
          sig.defectiveForcedRed = true;
          sig.aspect = 'RED';
        }
        inc = {
          id, type, active: true, stage: 'ACTION_REQUIRED',
          s: sig ? sig.s : ctx.playerS + 300,
          trackId: sig ? sig.trackId : trackId,
          coachIndex: 0,
          label: `Defective Red Signal (${sig?.id ?? 'HOME'})`,
          timerSec: 0, alpDispatched: false,
          requiresFullStop: true, requiresWhistle: false, whistleAccumSec: 0, speedCapKmh: 15,
        };
        this.say(ctx, 'SM', 'Station Master',
          `Signal ${sig?.id ?? 'ahead'} failed at RED. Come to a dead stop for 3 seconds to receive T/369(3b) written authority or Calling-On (C) at 15 km/h.`, 8);
        break;
      }
      case 'TRACK_OBSTRUCTION': {
        const r = this.rand();
        const sub: 'CATTLE' | 'FALLEN_TREE' | 'BOULDER' =
          subKindOverride === 'CATTLE' || subKindOverride === 'FALLEN_TREE' || subKindOverride === 'BOULDER'
            ? subKindOverride
            : r < 0.45
            ? 'CATTLE'
            : r < 0.78
            ? 'FALLEN_TREE'
            : 'BOULDER';
        const dist = 340;
        const label =
          sub === 'CATTLE'
            ? 'Cattle Herd on Track (Whistle to scatter!)'
            : sub === 'FALLEN_TREE'
            ? 'Monsoon Fallen Banyan Tree on Track'
            : 'Ghat Landslide Boulder Debris on Track';
        inc = {
          id, type, active: true, stage: 'ACTION_REQUIRED',
          s: ctx.playerS + dist, trackId, coachIndex: 0, subKind: sub, label,
          timerSec: 0, alpDispatched: false,
          requiresFullStop: sub !== 'CATTLE', requiresWhistle: true, whistleAccumSec: 0, speedCapKmh: sub === 'CATTLE' ? 40 : 0,
        };
        this.say(ctx, 'EMERGENCY', 'Station Master',
          `CAUTION! ${label} reported ${Math.round(dist)}m ahead! Whistle continuously and brake immediately!`, 10);
        break;
      }
      case 'HOT_AXLE_SMOKE': {
        const coachIdx = Math.max(0, Math.min(ctx.coachCount - 1, Math.floor(this.rand() * ctx.coachCount)));
        inc = {
          id, type, active: true, stage: 'ACTION_REQUIRED',
          s: ctx.playerS, trackId, coachIndex: coachIdx,
          label: `Hot Axle / Smoke under Coach #${coachIdx + 1}`,
          timerSec: 0, alpDispatched: false,
          requiresFullStop: true, requiresWhistle: false, whistleAccumSec: 0, speedCapKmh: 40,
        };
        this.say(ctx, 'EMERGENCY', 'Passing Station Master',
          `EMERGENCY STOP! Showing RED FLAG! Heavy smoke and hot axle spotted under Coach #${coachIdx + 1}! Halt and inspect immediately!`, 10);
        break;
      }
      case 'OHE_FAILURE_AND_FOG': {
        const isFog =
          subKindOverride === 'DENSE_FOG'
            ? true
            : subKindOverride === 'OHE_OUTAGE'
            ? false
            : ctx.weather !== 'FOG' && this.rand() > 0.45;
        if (isFog) {
          ctx.setWeather('FOG');
          inc = {
            id, type, active: true, stage: 'APPROACHING',
            s: ctx.playerS, trackId, coachIndex: 0, subKind: 'DENSE_FOG',
            label: 'Dense Winter Fog (<180m VTO) — Fog PASS Active (<=60 km/h)',
            timerSec: 55, alpDispatched: false,
            requiresFullStop: false, requiresWhistle: false, whistleAccumSec: 0, speedCapKmh: 60,
          };
          this.say(ctx, 'SCOR', 'Section Controller',
            'Dense fog alert! Visibility below 180m. Fog PASS active and detonators placed 270m before First Stop Signal. Restrict speed to 60 km/h.', 8);
        } else {
          ctx.ohe.gridPowerOutage = true;
          inc = {
            id, type, active: true, stage: 'RESOLVING',
            s: ctx.playerS, trackId, coachIndex: 0, subKind: 'OHE_OUTAGE',
            label: '25kV OHE Grid Power Outage — Coasting until restore',
            timerSec: 18, alpDispatched: false,
            requiresFullStop: false, requiresWhistle: false, whistleAccumSec: 0, speedCapKmh: null,
          };
          this.say(ctx, 'SCOR', 'Traction Power Controller',
            'OHE substation tripped! 25kV supply lost temporarily. Coast safely and re-close BLDJ once supply restores.', 8);
        }
        break;
      }
    }

    this.incidents.push(inc);
    return inc;
  }

  dispatchAlpForIncident(type: IncidentType, ctx: IncidentTickContext): void {
    const inc = this.incidents.find((i) => i.type === type && i.active);
    if (!inc || inc.alpDispatched) return;
    inc.alpDispatched = true;
    inc.stage = 'RESOLVING';
    inc.timerSec = type === 'ACP' ? 20 : 12;
    this.say(ctx, 'ALP', 'ALP', `Roger boss, moving to Coach #${inc.coachIndex + 1} to inspect and reset ${inc.type === 'ACP' ? 'ACP valve' : 'axle box'}. ETA ${inc.timerSec}s.`, 6);
  }

  playerResetAcpManual(coachIndex: number, ctx: IncidentTickContext): boolean {
    const inc = this.incidents.find((i) => i.type === 'ACP' && i.active);
    if (!inc || inc.coachIndex !== coachIndex) return false;
    ctx.brakes.acpActiveCoach = null;
    inc.active = false;
    inc.stage = 'CLEARED';
    this.say(ctx, 'GUARD', 'Guard (SLR)', `ACP valve in Coach #${coachIndex + 1} reset manually! Recharge BP to 5.0 kg/cm2 and proceed.`, 7);
    return true;
  }

  playerInspectHotAxle(ctx: IncidentTickContext): boolean {
    const inc = this.incidents.find((i) => i.type === 'HOT_AXLE_SMOKE' && i.active);
    if (!inc) return false;
    inc.active = false;
    inc.stage = 'CLEARED';
    this.say(ctx, 'SM', 'Station Master', `Hot axle isolated and cooled. Proceed with T/409 caution at 40 km/h to next shed.`, 7);
    ctx.setAuthority({
      form: 'T/409',
      title: 'Caution Order (Form T/409)',
      body: `Hot axle isolated under Coach #${inc.coachIndex + 1}. Observe temporary speed restriction of 40 km/h.`,
      privateNumber: String(10 + Math.floor(this.rand() * 89)),
      speedCapKmh: 40,
      acknowledged: false,
    });
    return true;
  }

  step(ctx: IncidentTickContext): { smFlag: 'NONE' | 'GREEN' | 'RED'; speedCapKmh: number | null; fogDetonatorJustFired: boolean } {
    const { dt } = ctx;
    const playerTrack: LineTrackId = ctx.playerTrackId ?? 'DN_MAIN';
    let smFlag: 'NONE' | 'GREEN' | 'RED' = 'NONE';
    let speedCapKmh: number | null = null;
    let fogDetonatorJustFired = false;

    // Periodic random incident generation
    this.cooldownSec -= dt;
    if (this.cooldownSec <= 0 && Math.abs(ctx.speedMs) > 2 && this.incidents.filter((i) => i.active).length === 0) {
      const pool: IncidentType[] = [
        'LC_GATE_HAZARD',
        'ACP',
        'SIGNAL_FAILURE',
        'TRACK_OBSTRUCTION',
        'HOT_AXLE_SMOKE',
        'OHE_FAILURE_AND_FOG',
      ];
      const chosen = pool[Math.floor(this.rand() * pool.length)];
      this.triggerIncident(chosen, ctx);
      this.cooldownSec = FREQUENCY_INTERVAL_SEC[this.frequency] * (0.75 + this.rand() * 0.5);
    }

    // Fog Detonator bangs (270 m before First Stop Signal / approach stop signal in dense fog!)
    if (ctx.weather === 'FOG') {
      for (const sig of ctx.signals) {
        if (sig.direction !== 1) continue;
        const onMain = sig.trackId === 'DN_MAIN' && (sig.kind === 'HOME' || sig.kind === 'GATE');
        const onPlayerTrack = sig.trackId === playerTrack && (sig.kind === 'HOME' || sig.kind === 'GATE' || sig.kind === 'AUTO');
        if (!onMain && !onPlayerTrack) continue;
        const detS = sig.s - 270;
        if (!this.fogDetonatorFiredForSignal.has(sig.id) && ctx.playerS >= detS && ctx.playerS < detS + 35) {
          this.fogDetonatorFiredForSignal.add(sig.id);
          fogDetonatorJustFired = true;
          ctx.onFogDetonatorBang();
          this.say(ctx, 'ALP', 'ALP', `DOUBLE FOG DETONATOR! Signal ${sig.id} is 270 meters ahead — control speed!`, 8);
        }
      }
    }

    const stopped = Math.abs(ctx.speedMs) < 0.25;
    const whistling = ctx.controls.hornHigh || ctx.controls.hornLow;

    for (const inc of this.incidents) {
      if (!inc.active) continue;
      if (inc.speedCapKmh !== null) {
        speedCapKmh = speedCapKmh === null ? inc.speedCapKmh : Math.min(speedCapKmh, inc.speedCapKmh);
      }

      if (inc.type === 'HOT_AXLE_SMOKE') smFlag = 'RED';

      if (whistling) inc.whistleAccumSec += dt;

      if (inc.type === 'TRACK_OBSTRUCTION') {
        if (inc.subKind === 'CATTLE' && inc.whistleAccumSec >= 1.8) {
          inc.active = false;
          inc.stage = 'CLEARED';
          this.say(ctx, 'ALP', 'ALP', 'Cattle scattered clear of the track after continuous whistle!', 6);
        } else if (stopped && ctx.playerS < inc.s - 5) {
          inc.timerSec += dt;
          if (inc.timerSec >= 8) {
            inc.active = false;
            inc.stage = 'CLEARED';
            this.say(ctx, 'SM', 'Station Master', 'Track gang cleared the obstruction. Line safe — proceed.', 7);
          }
        } else if (ctx.playerS >= inc.s - 2 && Math.abs(ctx.speedMs) > 2) {
          ctx.onPenalty(200, 'Hit track obstruction!');
          ctx.brakes.emergencyActive = true;
          inc.active = false;
          inc.stage = 'CLEARED';
        }
      } else if (inc.type === 'LC_GATE_HAZARD') {
        if (stopped && ctx.playerS < inc.s - 5) {
          inc.timerSec += dt;
          if (inc.timerSec >= 6) {
            this.forcedLcGateRedStationId = null;
            inc.active = false;
            inc.stage = 'CLEARED';
            this.say(ctx, 'SM', 'Gatekeeper VHF', 'Stalled vehicle towed off crossing and booms locked closed. Gate signal cleared!', 7);
          }
        } else if (ctx.playerS >= inc.s - 2 && Math.abs(ctx.speedMs) > 2) {
          ctx.onPenalty(250, 'Passed open LC gate hazard!');
          ctx.brakes.emergencyActive = true;
          this.forcedLcGateRedStationId = null;
          inc.active = false;
          inc.stage = 'CLEARED';
        }
      } else if (inc.type === 'ACP') {
        if (inc.alpDispatched && stopped) {
          inc.timerSec -= dt;
          if (inc.timerSec <= 0) {
            ctx.brakes.acpActiveCoach = null;
            inc.active = false;
            inc.stage = 'CLEARED';
            this.say(ctx, 'ALP', 'ALP', `ACP valve reset in Coach #${inc.coachIndex + 1}! Release brakes and recharge BP to 5.0.`, 7);
          }
        }
      } else if (inc.type === 'SIGNAL_FAILURE') {
        const sig = ctx.signals.find((sg) => Math.abs(sg.s - inc.s) < 5);
        if (stopped && sig && ctx.playerS < sig.s + 5 && sig.s - ctx.playerS < 180) {
          inc.timerSec += dt;
          if (inc.timerSec >= 3.0) {
            sig.callingOnLit = true;
            sig.authorityGranted = true;
            inc.active = false;
            inc.stage = 'CLEARED';
            const pn = String(11 + Math.floor(this.rand() * 88));
            ctx.setAuthority({
              form: 'T/369(3b)',
              title: 'Authority to Pass Defective Stop Signal',
              body: `Signal ${sig.id} defective at ON. Calling-On (C) illuminated. Pass cautiously at <= 15 km/h after checking points.`,
              privateNumber: pn,
              speedCapKmh: 15,
              signalId: sig.id,
              acknowledged: false,
            });
            this.say(ctx, 'SM', 'Station Master', `Written authority T/369(3b) issued for ${sig.id}. Private Number ${pn}. Pass at maximum 15 km/h.`, 8);
          }
        }
      } else if (inc.type === 'HOT_AXLE_SMOKE') {
        if (inc.alpDispatched && stopped) {
          inc.timerSec -= dt;
          if (inc.timerSec <= 0) {
            this.playerInspectHotAxle(ctx);
          }
        }
      } else if (inc.type === 'OHE_FAILURE_AND_FOG') {
        inc.timerSec -= dt;
        if (inc.timerSec <= 0) {
          if (inc.subKind === 'OHE_OUTAGE') {
            ctx.ohe.gridPowerOutage = false;
            this.say(ctx, 'SCOR', 'Traction Power Controller', '25kV OHE power restored! Close BLDJ VCB and resume traction.', 7);
          }
          inc.active = false;
          inc.stage = 'CLEARED';
        }
      }
    }

    return { smFlag, speedCapKmh, fogDetonatorJustFired };
  }

  private say(
    ctx: IncidentTickContext,
    role: RadioMessage['role'],
    sender: string,
    text: string,
    priority: number,
  ): void {
    ctx.emitRadio({
      id: ++this.radioId,
      role,
      sender,
      text,
      priority,
      timestampSec: ctx.simTimeSec,
      speak: true,
      durationSec: 7.0,
    });
  }
}
