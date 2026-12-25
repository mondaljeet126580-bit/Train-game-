import { clearEmergencyAndRecharge, createInitialBrakeState, resetVcd, stepAirBrakes } from './airBrakes';
import { createInitialAiTrains, stepAiTrains } from './aiTraffic';
import { stepAlpAutoDrive } from './alpAutoDrive';
import { SectionDispatcher } from './dispatcher';
import { IncidentDirector } from './incidentDirector';
import { buildScenario, LOCO_SPECS } from './locoSpecs';
import { createInitialOheState, stepOheSystem } from './ohe';
import { computeConsistLengthM, createInitialPhysicsState, stepTrainPhysics } from './physics';
import {
  checkSpad,
  computePermittedSpeedKmh,
  findNextSignal,
  stepTurnoutAnimations,
} from './signalling';
import type {
  AiTrainSnapshot,
  AuthorityOrder,
  BrakeState,
  CabControls,
  IncidentType,
  OheState,
  RadioMessage,
  ScenarioConfig,
  SignalState,
  SimSnapshot,
  TrainPhysicsState,
  TurnoutState,
  WeatherMode,
} from './types';
import {
  buildInitialSignals,
  buildInitialTurnouts,
  findNextStation,
} from '@world/routeData';
import { evaluateTrackPose, ROUTE_TOTAL_LENGTH_M } from '@world/trackMath';

export interface SimCallbacks {
  onRadio?: (msg: RadioMessage) => void;
  onFogDetonator?: () => void;
  onArcFlash?: () => void;
}

export class RailSimulator {
  public scenario: ScenarioConfig;
  public controls: CabControls;
  public physics: TrainPhysicsState;
  public brakes: BrakeState;
  public ohe: OheState;
  public signals: SignalState[];
  public turnouts: TurnoutState[];
  public aiTrains: AiTrainSnapshot[];
  public dispatcher = new SectionDispatcher();
  public incidentDirector = new IncidentDirector();
  public weather: WeatherMode;
  public alpAutoDrive = false;
  public alpAlertText: string | null = null;
  public authorityOrder: AuthorityOrder | null = null;
  public recentRadio: RadioMessage | null = null;
  public scorePenaltyText: string | null = null;
  public simTimeSec = 0;
  public lcGateClosedRatio: Record<string, number> = {};
  public fogDetonatorTriggered = false;
  public passbyShake = 0;
  public smFlagState: 'NONE' | 'GREEN' | 'RED' = 'NONE';
  public guardAllRight = false;

  private lastPassedSignal: SignalState | null = null;
  private radioSeq = 1;
  private callbacks: SimCallbacks;
  private penaltyTimer = 0;

  constructor(scenario?: ScenarioConfig, callbacks: SimCallbacks = {}) {
    this.callbacks = callbacks;
    this.scenario = scenario ?? buildScenario('rajdhani_wap7', 12);
    this.weather = this.scenario.weather;
    this.controls = this.defaultControls();
    this.physics = createInitialPhysicsState(
      this.scenario.startS,
      this.scenario.startTrack,
      this.scenario.locoType,
      this.scenario.coachTypes,
    );
    this.brakes = createInitialBrakeState(this.scenario.coachTypes.length);
    this.ohe = createInitialOheState();
    this.signals = buildInitialSignals();
    this.turnouts = buildInitialTurnouts();
    this.aiTrains = createInitialAiTrains(this.scenario.priorityTier);
    this.incidentDirector.reset(this.scenario.incidentFrequency);
    this.issueWelcomeOrders();
  }

  private defaultControls(): CabControls {
    return {
      reverser: 1,
      throttle: 0,
      a9Position: 0.25,
      sa9Position: 0,
      pantographUp: true,
      vcbClosed: true,
      sanderActive: false,
      wipersOn: this.scenario?.weather === 'MONSOON',
      headlightOn: this.scenario?.timeOfDay === 'NIGHT' || this.scenario?.timeOfDay === 'DUSK',
      cabLightOn: this.scenario?.timeOfDay === 'NIGHT',
      doorsOpen: false,
      hornHigh: false,
      hornLow: false,
      vcdAckPressed: false,
      hotelLoadOn: true,
    };
  }

  loadScenario(scenario: ScenarioConfig): void {
    this.scenario = scenario;
    this.weather = scenario.weather;
    this.controls = this.defaultControls();
    this.physics = createInitialPhysicsState(
      scenario.startS,
      scenario.startTrack,
      scenario.locoType,
      scenario.coachTypes,
    );
    this.brakes = createInitialBrakeState(scenario.coachTypes.length);
    this.ohe = createInitialOheState();
    this.signals = buildInitialSignals();
    this.turnouts = buildInitialTurnouts();
    this.aiTrains = createInitialAiTrains(scenario.priorityTier);
    this.dispatcher = new SectionDispatcher();
    this.incidentDirector.reset(scenario.incidentFrequency);
    this.authorityOrder = null;
    this.lastPassedSignal = null;
    this.alpAutoDrive = false;
    this.alpAlertText = null;
    this.simTimeSec = 0;
    this.fogDetonatorTriggered = false;
    this.issueWelcomeOrders();
  }

  private issueWelcomeOrders(): void {
    this.emitRadio({
      id: ++this.radioSeq,
      role: 'SM',
      sender: 'Kalyanpur Central SM',
      text: `${this.scenario.trainNumber} All-Right! Release A9 brakes to 5.0 kg/cm2, notch up TE, and depart PF 3.`,
      priority: 5,
      timestampSec: 0,
      speak: true,
      durationSec: 6.5,
    });
  }

  emitRadio(msg: RadioMessage): void {
    this.recentRadio = msg;
    this.callbacks.onRadio?.(msg);
  }

  applyPenalty(pts: number, reason: string): void {
    this.physics.score = Math.max(0, this.physics.score - pts);
    this.scorePenaltyText = `-${pts}: ${reason}`;
    this.penaltyTimer = 4.5;
  }

  triggerIncident(type: IncidentType): void {
    this.incidentDirector.triggerIncident(type, this.makeIncidentCtx(0));
  }

  acknowledgeEmergencyReset(): void {
    clearEmergencyAndRecharge(this.brakes, this.controls);
  }

  acknowledgeVcd(): void {
    resetVcd(this.brakes);
    this.controls.vcdAckPressed = true;
  }

  acknowledgeAuthority(): void {
    if (this.authorityOrder) this.authorityOrder.acknowledged = true;
  }

  dispatchAlpToActiveIncident(): void {
    const active = this.incidentDirector.incidents.find(
      (i) => i.active && (i.type === 'ACP' || i.type === 'HOT_AXLE_SMOKE'),
    );
    if (active) {
      this.incidentDirector.dispatchAlpForIncident(active.type, this.makeIncidentCtx(0));
    }
  }

  resetAcpManual(coachIndex: number): boolean {
    return this.incidentDirector.playerResetAcpManual(coachIndex, this.makeIncidentCtx(0));
  }

  private makeIncidentCtx(dt: number) {
    return {
      dt,
      simTimeSec: this.simTimeSec,
      playerS: this.physics.s,
      speedMs: this.physics.speedMs,
      coachCount: this.scenario.coachTypes.length,
      controls: this.controls,
      brakes: this.brakes,
      ohe: this.ohe,
      signals: this.signals,
      weather: this.weather,
      setWeather: (w: WeatherMode) => { this.weather = w; },
      setAuthority: (auth: AuthorityOrder | null) => { this.authorityOrder = auth; },
      emitRadio: (msg: RadioMessage) => this.emitRadio(msg),
      onFogDetonatorBang: () => {
        this.fogDetonatorTriggered = true;
        this.callbacks.onFogDetonator?.();
      },
      onPenalty: (pts: number, reason: string) => this.applyPenalty(pts, reason),
    };
  }

  step(dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0.0001, dt));
    this.simTimeSec += clampedDt;
    if (this.penaltyTimer > 0) {
      this.penaltyTimer -= clampedDt;
      if (this.penaltyTimer <= 0) this.scorePenaltyText = null;
    }

    const spec = LOCO_SPECS[this.scenario.locoType];
    const consistLen = computeConsistLengthM(this.scenario.locoType, this.scenario.coachTypes);
    const prevS = this.physics.s;

    // 1. Update AI fleet & Section Controller FSM (MACLS + Loop Overtakes)
    this.passbyShake = stepAiTrains(this.aiTrains, this.physics.s, this.physics.speedMs, clampedDt);
    this.dispatcher.step(
      this.physics.s,
      this.physics.trackId,
      this.scenario.priorityTier,
      consistLen,
      this.aiTrains,
      this.signals,
      this.turnouts,
      this.simTimeSec,
      (m) => this.emitRadio(m),
      this.incidentDirector.forcedLcGateRedStationId,
    );
    stepTurnoutAnimations(this.turnouts, clampedDt);

    // 2. Smooth LC boom barriers
    for (const sig of this.signals) {
      if (!sig.isGateSignal) continue;
      const hazardOpen = this.incidentDirector.forcedLcGateRedStationId === sig.stationId;
      const targetClosed = hazardOpen ? 0.0 : 1.0;
      const curr = this.lcGateClosedRatio[sig.stationId] ?? 1.0;
      this.lcGateClosedRatio[sig.stationId] = curr + (targetClosed - curr) * Math.min(1, clampedDt * 2.0);
    }

    // 3. Incidents & Fog detonators
    const incOut = this.incidentDirector.step(this.makeIncidentCtx(clampedDt));
    const nextSigInfo = findNextSignal(this.physics.s, this.physics.trackId, this.signals);
    const activeTurnout = this.turnouts.find((t) => Math.abs(t.s - this.physics.s) < 60) ?? null;

    const speedLimitKmh = computePermittedSpeedKmh(
      spec.maxServiceKmh,
      activeTurnout,
      this.weather,
      this.lastPassedSignal,
      incOut.speedCapKmh,
    );

    // 4. ALP Auto-Drive Hold (when walking coaches)
    if (this.alpAutoDrive) {
      const alp = stepAlpAutoDrive(
        this.controls,
        this.brakes,
        this.ohe,
        this.physics.speedMs,
        speedLimitKmh,
        nextSigInfo.signal,
        nextSigInfo.distanceM,
        this.incidentDirector.incidents,
        clampedDt,
      );
      this.alpAlertText = alp.alertText;
    } else {
      this.alpAlertText = null;
    }

    // 5. OHE + Neutral Section check
    const oheRes = stepOheSystem(
      this.ohe,
      this.controls,
      this.physics.s,
      this.physics.speedMs,
      this.physics.tractiveEffortKn,
      this.weather,
      spec.isElectric,
      clampedDt,
    );
    if (oheRes.arcFlashTriggered) {
      this.callbacks.onArcFlash?.();
      this.applyPenalty(100, 'Neutral Section flashover — VCB tripped!');
      this.emitRadio({
        id: ++this.radioSeq,
        role: 'ALP',
        sender: 'ALP',
        text: 'Arc flashover! Entered Neutral Section with DJ CLOSED! Cut throttle to 0 and re-close BLDJ after CLOSE DJ board.',
        priority: 9,
        timestampSec: this.simTimeSec,
        speak: true,
        durationSec: 6.0,
      });
    } else if (oheRes.enteredPhase === 'WARN_250') {
      this.emitRadio({
        id: ++this.radioSeq,
        role: 'ALP',
        sender: 'ALP',
        text: 'Neutral Section 250 meters ahead! Prepare to OPEN DJ (VCB)!',
        priority: 6,
        timestampSec: this.simTimeSec,
        speak: true,
        durationSec: 4.5,
      });
    } else if (oheRes.enteredPhase === 'CLOSE_DJ') {
      this.emitRadio({
        id: ++this.radioSeq,
        role: 'ALP',
        sender: 'ALP',
        text: 'Clear of Neutral Section — CLOSE DJ now!',
        priority: 6,
        timestampSec: this.simTimeSec,
        speak: true,
        durationSec: 4.0,
      });
    }

    // 6. Air brakes (270 m/s wave) & physics
    stepAirBrakes(
      this.brakes,
      this.controls,
      this.scenario.coachTypes,
      this.physics.speedMs,
      clampedDt,
      this.scenario.locoType === 'EMU',
    );
    const pose = evaluateTrackPose(this.physics.s, this.physics.trackId);
    stepTrainPhysics({
      state: this.physics,
      locoType: this.scenario.locoType,
      coaches: this.scenario.coachTypes,
      controls: this.controls,
      ohe: this.ohe,
      weather: this.weather,
      brakeRetardationKn: this.brakes.totalRetardationKn,
      gradientPermille: pose.gradePermille,
      curveRadiusM: pose.curveRadiusM,
      inTunnel: pose.inTunnel,
      dt: clampedDt,
    });

    // Clamp route ends cleanly
    if (this.physics.s > ROUTE_TOTAL_LENGTH_M - 80) {
      this.physics.s = ROUTE_TOTAL_LENGTH_M - 80;
      this.physics.speedMs = 0;
    } else if (this.physics.s < 80) {
      this.physics.s = 80;
      this.physics.speedMs = 0;
    }

    // 7. SPAD check & track switching across turnout into loop
    const spadSig = checkSpad(prevS, this.physics.s, this.signals, this.physics.trackId);
    if (spadSig) {
      this.physics.spadCount++;
      this.brakes.emergencyActive = true;
      this.applyPenalty(300, `SPAD at ${spadSig.id}!`);
      this.emitRadio({
        id: ++this.radioSeq,
        role: 'EMERGENCY',
        sender: 'Section Controller',
        text: `SIGNAL PASSED AT DANGER (${spadSig.id})! Emergency brake applied!`,
        priority: 10,
        timestampSec: this.simTimeSec,
        speak: true,
        durationSec: 6.5,
      });
    }
    for (const sig of this.signals) {
      if (sig.direction === 1 && sig.trackId === this.physics.trackId && prevS < sig.s && this.physics.s >= sig.s) {
        this.lastPassedSignal = sig;
      }
    }
    // Turnout line routing
    for (const t of this.turnouts) {
      if (prevS < t.s && this.physics.s >= t.s && t.position === 'REVERSE') {
        this.physics.trackId = t.targetTrack;
      }
    }

    // SM Green / Red flag & Guard All-Right
    const nextStn = findNextStation(this.physics.s);
    this.smFlagState =
      incOut.smFlag === 'RED'
        ? 'RED'
        : nextStn.distanceM < 220
        ? 'GREEN'
        : 'NONE';
    this.guardAllRight = this.physics.speedMs > 0.5 && this.physics.speedMs < 9.0 && !this.controls.doorsOpen;
    this.controls.vcdAckPressed = false;
  }

  getSnapshot(): SimSnapshot {
    const spec = LOCO_SPECS[this.scenario.locoType];
    const nextSig = findNextSignal(this.physics.s, this.physics.trackId, this.signals);
    const nextStn = findNextStation(this.physics.s);
    const activeTurnout = this.turnouts.find((t) => Math.abs(t.s - this.physics.s) < 60) ?? null;
    const incSpeed = this.incidentDirector.incidents
      .filter((i) => i.active && i.speedCapKmh !== null)
      .reduce<number | null>((acc, i) => (acc === null ? i.speedCapKmh : Math.min(acc, i.speedCapKmh!)), null);

    return {
      timeSec: this.simTimeSec,
      scenario: this.scenario,
      controls: { ...this.controls },
      physics: { ...this.physics },
      brakes: {
        ...this.brakes,
        coachBp: this.brakes.coachBp.slice(),
        coachBc: this.brakes.coachBc.slice(),
      },
      ohe: { ...this.ohe },
      weather: this.weather,
      visibilityM: this.weather === 'FOG' ? 165 : this.weather === 'MONSOON' ? 680 : 1900,
      fogActive: this.weather === 'FOG',
      fogDetonatorTriggered: this.fogDetonatorTriggered,
      speedLimitKmh: computePermittedSpeedKmh(
        spec.maxServiceKmh,
        activeTurnout,
        this.weather,
        this.lastPassedSignal,
        incSpeed,
      ),
      nextSignal: nextSig.signal,
      nextSignalDistM: nextSig.distanceM,
      nextStationName: nextStn.station.name,
      nextStationDistM: nextStn.distanceM,
      nextStationPlatform: nextStn.station.defaultStopPlatform,
      activeTurnoutLimitKmh: activeTurnout?.position === 'REVERSE' ? activeTurnout.speedLimitKmh : null,
      smFlagState: this.smFlagState,
      guardAllRight: this.guardAllRight,
      alpAutoDrive: this.alpAutoDrive,
      alpAlertText: this.alpAlertText,
      activeIncidents: this.incidentDirector.incidents.filter((i) => i.active).map((i) => ({ ...i })),
      authorityOrder: this.authorityOrder ? { ...this.authorityOrder } : null,
      aiTrains: this.aiTrains.map((a) => ({ ...a })),
      signals: this.signals.map((s) => ({ ...s })),
      turnouts: this.turnouts.map((t) => ({ ...t })),
      lcGateClosedRatio: { ...this.lcGateClosedRatio },
      recentRadio: this.recentRadio,
      passbyShake: this.passbyShake,
      scorePenaltyText: this.scorePenaltyText,
    };
  }
}
