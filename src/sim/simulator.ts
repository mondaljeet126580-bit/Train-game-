import { clearEmergencyAndRecharge, createInitialBrakeState, resetVcd, stepAirBrakes } from './airBrakes';
import { createInitialAiTrains, stepAiTrains } from './aiTraffic';
import { stepAlpAutoDrive } from './alpAutoDrive';
import { SectionDispatcher } from './dispatcher';
import { IncidentDirector } from './incidentDirector';
import { buildScenario, LOCO_SPECS } from './locoSpecs';
import { createInitialOheState, DEFAULT_NEUTRAL_SECTIONS, stepOheSystem } from './ohe';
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
  IncidentState,
  IncidentType,
  OheState,
  RadioMessage,
  ScenarioConfig,
  ScenarioTestId,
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
  LEVEL_CROSSINGS,
  STATIONS,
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

  triggerIncident(type: IncidentType, subKindOverride?: IncidentState['subKind']): void {
    this.incidentDirector.triggerIncident(type, this.makeIncidentCtx(0), subKindOverride);
  }

  inspectHotAxle(): boolean {
    return this.incidentDirector.playerInspectHotAxle(this.makeIncidentCtx(0));
  }

  /** One-tap deterministic Scenario / Emergency Test Menu launcher. */
  triggerScenarioTest(testId: ScenarioTestId): void {
    const consistLen = computeConsistLengthM(this.scenario.locoType, this.scenario.coachTypes);
    switch (testId) {
      case 'LC_GATE_OPEN': {
        this.incidentDirector.clearActiveType('LC_GATE_HAZARD', this.signals, this.brakes, this.ohe);
        const lc =
          LEVEL_CROSSINGS.find((l) => l.s > this.physics.s + 300) ??
          LEVEL_CROSSINGS[0];
        this.physics.trackId = 'DN_MAIN';
        this.physics.s = lc.s - 470;
        this.physics.speedMs = Math.max(12, Math.min(18, this.physics.speedMs || 16.5));
        this.lastPassedSignal = null;
        this.controls.reverser = 1;
        this.controls.a9Position = 0;
        this.controls.sa9Position = 0;
        this.controls.throttle = 0.25;
        this.brakes.emergencyActive = false;
        this.brakes.bpLoco = 5.0;
        this.lcGateClosedRatio[lc.id] = 0.05;
        this.incidentDirector.triggerIncident('LC_GATE_HAZARD', this.makeIncidentCtx(0), 'TRUCK');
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
        break;
      }
      case 'ACP': {
        this.incidentDirector.clearActiveType('ACP', this.signals, this.brakes, this.ohe);
        this.incidentDirector.triggerIncident('ACP', this.makeIncidentCtx(0));
        break;
      }
      case 'EXPRESS_OVERTAKE': {
        // Drop Tier 1 Rajdhani to Tier 2 Mail so Express Overtake loop-line hold applies realistically
        if (this.scenario.priorityTier === 1) {
          this.scenario = { ...this.scenario, priorityTier: 2 };
          this.emitRadio({
            id: ++this.radioSeq,
            role: 'SCOR',
            sender: 'Section Controller',
            text: `Priority temporarily adjusted to Tier 2 (Mail) for Express Overtake loop-line hold test.`,
            priority: 6,
            timestampSec: this.simTimeSec,
            speak: false,
            durationSec: 4.5,
          });
        }
        this.incidentDirector.clearActiveType('LC_GATE_HAZARD', this.signals, this.brakes, this.ohe);
        this.incidentDirector.clearActiveType('SIGNAL_FAILURE', this.signals, this.brakes, this.ohe);
        const loopStn =
          STATIONS.find((st) => st.hasLoop && st.loopStartS > this.physics.s + 220 && st.sEnd < 34000) ??
          STATIONS[1];
        this.physics.trackId = 'DN_MAIN';
        this.physics.s = loopStn.loopStartS - 520;
        this.physics.speedMs = Math.min(12.5, Math.max(8.3, this.physics.speedMs || 10.5));
        this.lastPassedSignal = null;
        this.controls.reverser = 1;
        this.controls.a9Position = 0;
        this.controls.sa9Position = 0;
        this.controls.throttle = 0;
        this.brakes.emergencyActive = false;
        this.brakes.bpLoco = 5.0;

        const overtakerTrack = loopStn.lines >= 3 ? 'DN_FAST' : 'DN_MAIN';
        let overtaker = this.aiTrains.find((a) => a.id === 'AI_EXP_OVERTAKE');
        if (!overtaker) {
          overtaker = {
            id: 'AI_EXP_OVERTAKE',
            name: '12953 August Kranti Rajdhani',
            tier: 1,
            locoType: 'WAP7',
            trackId: overtakerTrack,
            s: this.physics.s - 340,
            speedMs: 36.1,
            direction: 1,
            lengthM: 260,
            coaches: 11,
            honking: false,
            state: 'OVERTAKING',
          };
          this.aiTrains.push(overtaker);
        } else {
          overtaker.trackId = overtakerTrack;
          overtaker.s = this.physics.s - 340;
          overtaker.speedMs = 36.1;
          overtaker.direction = 1;
          overtaker.state = 'OVERTAKING';
        }
        this.dispatcher.initiateOvertake(
          loopStn.id,
          overtaker.id,
          overtaker.name,
          this.turnouts,
          this.signals,
        );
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
        break;
      }
      case 'NEUTRAL_SECTION': {
        const ns =
          DEFAULT_NEUTRAL_SECTIONS.find((z) => z.startS > this.physics.s + 120) ??
          DEFAULT_NEUTRAL_SECTIONS[0];
        this.physics.trackId = 'DN_MAIN';
        this.physics.s = ns.startS - 360;
        this.physics.speedMs = 25.0; // ~90 km/h into 500m -> 250m -> OPEN DJ -> DEAD ZONE -> CLOSE DJ
        this.lastPassedSignal = null;
        this.ohe.gridPowerOutage = false;
        this.ohe.vcbTrippedReason = null;
        this.ohe.arcFlashIntensity = 0;
        this.ohe.neutralPhase = 'WARN_500';
        this.ohe.neutralDistanceM = 360;
        this.controls.reverser = 1;
        this.controls.pantographUp = true;
        this.controls.vcbClosed = true;
        this.controls.hotelLoadOn = true;
        this.controls.a9Position = 0;
        this.controls.sa9Position = 0;
        this.controls.throttle = 0.65;
        this.brakes.emergencyActive = false;
        this.brakes.bpLoco = 5.0;
        const spec = LOCO_SPECS[this.scenario.locoType];
        this.emitRadio({
          id: ++this.radioSeq,
          role: 'ALP',
          sender: 'ALP',
          text: spec.isElectric
            ? 'Neutral Section 360m ahead! Open DJ (BLDJ) & cut TE before dead zone — or leave closed to test 3D arc flashover!'
            : 'Approaching 25kV Neutral Section (diesel WDG-4 is immune to electric arc flashover).',
          priority: 7,
          timestampSec: this.simTimeSec,
          speak: true,
          durationSec: 6.0,
        });
        break;
      }
      case 'DEFECTIVE_RED': {
        this.incidentDirector.clearActiveType('SIGNAL_FAILURE', this.signals, this.brakes, this.ohe);
        const inc = this.incidentDirector.triggerIncident('SIGNAL_FAILURE', this.makeIncidentCtx(0));
        if (inc.trackId) this.physics.trackId = inc.trackId;
        this.physics.s = inc.s - 135;
        this.physics.speedMs = Math.min(8.3, Math.max(0, this.physics.speedMs));
        this.controls.throttle = 0;
        this.controls.a9Position = 0.4;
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
        break;
      }
      case 'HOT_AXLE_SMOKE': {
        this.incidentDirector.clearActiveType('HOT_AXLE_SMOKE', this.signals, this.brakes, this.ohe);
        this.incidentDirector.triggerIncident('HOT_AXLE_SMOKE', this.makeIncidentCtx(0));
        this.smFlagState = 'RED';
        break;
      }
      case 'CATTLE':
      case 'FALLEN_TREE':
      case 'LANDSLIDE': {
        this.incidentDirector.clearActiveType('TRACK_OBSTRUCTION', this.signals, this.brakes, this.ohe);
        const sub = testId === 'CATTLE' ? 'CATTLE' : testId === 'FALLEN_TREE' ? 'FALLEN_TREE' : 'BOULDER';
        this.incidentDirector.triggerIncident('TRACK_OBSTRUCTION', this.makeIncidentCtx(0), sub);
        break;
      }
      case 'MONSOON_SLIP': {
        this.weather = 'MONSOON';
        this.controls.wipersOn = true;
        this.controls.sanderActive = false;
        this.controls.reverser = 1;
        this.controls.pantographUp = true;
        this.controls.vcbClosed = true;
        this.controls.a9Position = 0;
        this.controls.sa9Position = 0;
        this.controls.throttle = 1.0;
        this.brakes.emergencyActive = false;
        this.brakes.bpLoco = 5.0;
        this.physics.speedMs = Math.max(this.physics.speedMs, 2.5);
        this.emitRadio({
          id: ++this.radioSeq,
          role: 'ALP',
          sender: 'ALP',
          text: 'Heavy monsoon rail! Full TE triggered wheel-slip — engage Sander or notch back throttle!',
          priority: 7,
          timestampSec: this.simTimeSec,
          speak: true,
          durationSec: 5.5,
        });
        break;
      }
      case 'FOG_DETONATORS': {
        this.weather = 'FOG';
        this.controls.headlightOn = true;
        this.fogDetonatorTriggered = false;
        this.incidentDirector.fogDetonatorFiredForSignal.clear();
        this.incidentDirector.clearActiveType('OHE_FAILURE_AND_FOG', this.signals, this.brakes, this.ohe);
        const sig =
          this.signals.find(
            (s) => s.direction === 1 && s.trackId === 'DN_MAIN' && (s.kind === 'HOME' || s.kind === 'GATE') && s.s > this.physics.s + 320,
          ) ??
          this.signals.find((s) => s.direction === 1 && s.trackId === 'DN_MAIN' && s.kind === 'HOME' && s.s > 1000);
        if (sig) {
          this.physics.trackId = 'DN_MAIN';
          this.physics.s = sig.s - 340;
          this.physics.speedMs = 13.9; // 50 km/h — hits double detonator at -270m in ~5s
          this.lastPassedSignal = null;
        }
        this.controls.reverser = 1;
        this.controls.a9Position = 0;
        this.controls.sa9Position = 0;
        this.controls.throttle = 0.2;
        this.brakes.emergencyActive = false;
        this.brakes.bpLoco = 5.0;
        this.incidentDirector.triggerIncident('OHE_FAILURE_AND_FOG', this.makeIncidentCtx(0), 'DENSE_FOG');
        break;
      }
      case 'OHE_OUTAGE': {
        this.incidentDirector.clearActiveType('OHE_FAILURE_AND_FOG', this.signals, this.brakes, this.ohe);
        this.incidentDirector.triggerIncident('OHE_FAILURE_AND_FOG', this.makeIncidentCtx(0), 'OHE_OUTAGE');
        break;
      }
    }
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
      playerTrackId: this.physics.trackId,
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
