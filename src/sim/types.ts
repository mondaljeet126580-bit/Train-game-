export type LocoType = 'WAP7' | 'WDG4' | 'EMU';
export type CoachType = 'SL' | '3A' | 'GS' | 'SLR' | 'BOXN';
export type WeatherMode = 'SUNNY' | 'MONSOON' | 'FOG';
export type TimeOfDayPreset = 'DAWN' | 'NOON' | 'DUSK' | 'NIGHT';
export type IncidentFrequency = 'CALM' | 'REALISTIC' | 'HIGH_CHAOS';
export type QualityPreset = 'AUTO' | 'LOW' | 'MEDIUM' | 'HIGH';
export type CameraMode = 'CAB' | 'WALK' | 'EXTERIOR' | 'TRACKSIDE' | 'OVERHEAD';

export type SignalAspect = 'RED' | 'YELLOW' | 'DOUBLE_YELLOW' | 'GREEN';
export type FeatherDir = 'NONE' | 'LEFT' | 'RIGHT';
export type PriorityTier = 1 | 2 | 3 | 4; // 1 Express > 2 Mail > 3 Local > 4 Freight
export type LineTrackId = 'UP_MAIN' | 'DN_MAIN' | 'UP_LOOP' | 'DN_LOOP' | 'UP_FAST' | 'DN_FAST' | 'SHED';

export interface DavisCoeffs {
  a: number; // kgf/t constant rolling
  b: number; // kgf/(t * km/h) flange/bearing
  c: number; // kgf/(t * (km/h)^2) aero drag
}

export interface LocoSpec {
  type: LocoType;
  displayName: string;
  massTonnes: number;
  maxPowerKw: number;
  startTractiveEffortKn: number;
  maxRegenKn: number;
  maxServiceKmh: number;
  maxDesignKmh: number;
  bodyLengthM: number;
  couplerLengthM: number;
  wheelRadiusM: number;
  isElectric: boolean;
  hasNotches: boolean;
  davis: DavisCoeffs;
  defaultPriority: PriorityTier;
}

export interface CoachSpec {
  type: CoachType;
  massTonnes: number;
  lengthM: number;
  davis: DavisCoeffs;
}

export interface CabControls {
  reverser: -1 | 0 | 1; // R / N / F
  throttle: number; // -1.0 (full regen) to +1.0 (full traction)
  a9Position: number; // 0 (release 5.0) .. 1 (full service 3.5) .. 1.5 (emergency 0.0)
  sa9Position: number; // 0..1 loco direct brake
  pantographUp: boolean; // ZPT
  vcbClosed: boolean; // BLDJ
  sanderActive: boolean;
  wipersOn: boolean;
  headlightOn: boolean;
  cabLightOn: boolean;
  doorsOpen: boolean;
  hornHigh: boolean;
  hornLow: boolean;
  vcdAckPressed: boolean;
  hotelLoadOn: boolean;
}

export interface BrakeState {
  bpLoco: number; // kg/cm^2 (5.0 nominal)
  fpLoco: number; // kg/cm^2 (6.0 nominal)
  mrPressure: number; // kg/cm^2 (8.0..10.0)
  bcLoco: number; // kg/cm^2 (0..3.8)
  coachBp: number[];
  coachBc: number[];
  coachAr: number[];
  delayQueue: Array<{ targetBp: number; timeRemaining: number; originCoach: number }>;
  totalRetardationKn: number;
  acpActiveCoach: number | null; // 0..N-1 coach index
  vcdTimerSec: number;
  vcdWarn: boolean;
  vcdBuzzer: boolean;
  vcdPenalty: boolean;
  emergencyActive: boolean;
  hissIntensity: number; // 0..1
}

export type NeutralSectionPhase =
  | 'CLEAR'
  | 'WARN_500'
  | 'WARN_250'
  | 'OPEN_DJ'
  | 'DEAD_ZONE'
  | 'CLOSE_DJ';

export interface OheState {
  lineVoltageKv: number; // 25 nominal, 0 outage / dead zone
  locoVoltageKv: number;
  pantographHeightRatio: number; // 0..1
  wireStaggerX: number; // -0.20..+0.20 m
  neutralPhase: NeutralSectionPhase;
  neutralDistanceM: number;
  vcbTrippedReason: string | null;
  arcFlashIntensity: number; // 0..1
  sparkIntensity: number; // 0..1
  gridPowerOutage: boolean;
}

export interface SignalState {
  id: string;
  stationId: string;
  trackId: LineTrackId;
  s: number; // Float64 arc-length position
  direction: 1 | -1;
  kind: 'HOME' | 'STARTER' | 'ADV_STARTER' | 'DISTANT' | 'AUTO' | 'GATE' | 'SHUNT';
  aspect: SignalAspect;
  feather: FeatherDir;
  callingOnLit: boolean;
  isGateSignal: boolean;
  isAutoSignal: boolean;
  defectiveForcedRed: boolean;
  authorityGranted: boolean; // T/369(3b) written authority active
  protectedTurnoutIds: string[];
  nextBlockId: string;
  speedLimitKmh: number;
}

export interface TurnoutState {
  id: string;
  stationId: string;
  s: number;
  ratio: '1:8.5' | '1:12';
  speedLimitKmh: 15 | 30;
  position: 'NORMAL' | 'REVERSE'; // NORMAL = Main, REVERSE = Loop/Branch
  targetTrack: LineTrackId;
  occupied: boolean;
  approachLocked: boolean;
  routeLockedByTrainId: string | null;
  bladeAnim: number; // 0..1 interpolated
}

export type IncidentType =
  | 'LC_GATE_HAZARD'
  | 'ACP'
  | 'SIGNAL_FAILURE'
  | 'TRACK_OBSTRUCTION'
  | 'HOT_AXLE_SMOKE'
  | 'OHE_FAILURE_AND_FOG';

export interface IncidentState {
  id: string;
  type: IncidentType;
  active: boolean;
  stage: 'ALERT' | 'APPROACHING' | 'ACTION_REQUIRED' | 'RESOLVING' | 'CLEARED';
  s: number;
  trackId?: LineTrackId;
  coachIndex: number;
  subKind?: 'CATTLE' | 'FALLEN_TREE' | 'BOULDER' | 'TRUCK' | 'AUTO' | 'OHE_OUTAGE' | 'DENSE_FOG';
  label: string;
  timerSec: number;
  alpDispatched: boolean;
  requiresFullStop: boolean;
  requiresWhistle: boolean;
  whistleAccumSec: number;
  speedCapKmh: number | null;
}

export type ScenarioTestId =
  | 'LC_GATE_OPEN'
  | 'ACP'
  | 'EXPRESS_OVERTAKE'
  | 'NEUTRAL_SECTION'
  | 'DEFECTIVE_RED'
  | 'HOT_AXLE_SMOKE'
  | 'CATTLE'
  | 'FALLEN_TREE'
  | 'LANDSLIDE'
  | 'MONSOON_SLIP'
  | 'FOG_DETONATORS'
  | 'OHE_OUTAGE';

export type RadioRole = 'SM' | 'SCOR' | 'GUARD' | 'ALP' | 'EMERGENCY';

export interface RadioMessage {
  id: number;
  role: RadioRole;
  sender: string;
  text: string;
  priority: number; // higher = more urgent
  timestampSec: number;
  speak: boolean;
  durationSec: number;
}

export interface AuthorityOrder {
  form: 'T/409' | 'T/369(3b)';
  title: string;
  body: string;
  privateNumber: string;
  speedCapKmh: number;
  signalId?: string;
  acknowledged: boolean;
}

export interface AiTrainSnapshot {
  id: string;
  name: string;
  tier: PriorityTier;
  locoType: LocoType;
  trackId: LineTrackId;
  s: number;
  speedMs: number;
  direction: 1 | -1;
  lengthM: number;
  coaches: number;
  honking: boolean;
  state: 'CRUISING' | 'LOOP_HOLD' | 'BRAKING' | 'OVERTAKING' | 'STOPPED';
}

export interface TrainPhysicsState {
  s: number; // Float64 head position along route (meters)
  trackId: LineTrackId;
  speedMs: number;
  accelerationMs2: number;
  tractiveEffortKn: number;
  davisDragKn: number;
  gradientForceKn: number;
  curveDragKn: number;
  dieselNotch: number; // 0..8 smoothed for WDG-4
  adhesionMu: number;
  wheelSlipActive: boolean;
  slipRatio: number;
  sandRemainingKg: number;
  couplerImpulse: number;
  totalMassTonnes: number;
  distanceTravelledM: number;
  inTunnel: boolean;
  currentGradientPermille: number;
  currentCurveRadiusM: number;
  spadCount: number;
  score: number;
  hornActiveSec: number;
}

export interface ScenarioConfig {
  id: 'rajdhani_wap7' | 'mail_wap7' | 'emu_local' | 'freight_wdg4';
  title: string;
  trainNumber: string;
  locoType: LocoType;
  priorityTier: PriorityTier;
  coachTypes: CoachType[];
  weather: WeatherMode;
  timeOfDay: TimeOfDayPreset;
  incidentFrequency: IncidentFrequency;
  quality: QualityPreset;
  startTrack: LineTrackId;
  startS: number;
}

export interface SimSnapshot {
  timeSec: number;
  scenario: ScenarioConfig;
  controls: CabControls;
  physics: TrainPhysicsState;
  brakes: BrakeState;
  ohe: OheState;
  weather: WeatherMode;
  visibilityM: number;
  fogActive: boolean;
  fogDetonatorTriggered: boolean;
  speedLimitKmh: number;
  nextSignal: SignalState | null;
  nextSignalDistM: number;
  nextStationName: string;
  nextStationDistM: number;
  nextStationPlatform: string;
  activeTurnoutLimitKmh: number | null;
  smFlagState: 'NONE' | 'GREEN' | 'RED';
  guardAllRight: boolean;
  alpAutoDrive: boolean;
  alpAlertText: string | null;
  activeIncidents: IncidentState[];
  authorityOrder: AuthorityOrder | null;
  aiTrains: AiTrainSnapshot[];
  signals: SignalState[];
  turnouts: TurnoutState[];
  lcGateClosedRatio: Record<string, number>;
  recentRadio: RadioMessage | null;
  passbyShake: number; // 0..1 when adjacent Express roars past
  scorePenaltyText: string | null;
}
