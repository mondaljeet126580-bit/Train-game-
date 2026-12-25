import type {
  CameraMode,
  IncidentFrequency,
  IncidentType,
  QualityPreset,
  RadioMessage,
  ScenarioConfig,
  ScenarioTestId,
  SimSnapshot,
  TimeOfDayPreset,
  WeatherMode,
} from '@sim/types';
import type { PerfStats } from '@render/sceneManager';
import type { WalkController, WalkInput } from '@player/walkController';

export interface HudCallbacks {
  onStartDuty: (opts: {
    scenarioId: ScenarioConfig['id'];
    coachCount: number;
    weather: WeatherMode;
    timeOfDay: TimeOfDayPreset;
    frequency: IncidentFrequency;
    quality: QualityPreset;
  }) => void;
  onControlsChange: (patch: Partial<SimSnapshot['controls']>) => void;
  onEmergencyBrake: () => void;
  onResetEmergency: () => void;
  onAckVcd: () => void;
  onCycleCamera: (mode?: CameraMode) => void;
  onToggleAlpHold: () => void;
  onReturnToCab: () => void;
  onTriggerIncident: (type: IncidentType) => void;
  onScenarioTest: (testId: ScenarioTestId) => void;
  onDispatchAlp: () => void;
  onInspectHotAxle: () => void;
  onResetAcpManual: () => void;
  onToggleSit: () => void;
  onAckAuthority: () => void;
  onToggleMute: () => boolean;
  onWeatherQuick: (w: WeatherMode) => void;
}

const CAM_ORDER: CameraMode[] = ['CAB', 'WALK', 'EXTERIOR', 'TRACKSIDE', 'OVERHEAD'];
const CAM_SHORT: Record<CameraMode, string> = {
  CAB: 'CAB',
  WALK: 'WALK',
  EXTERIOR: 'EXT',
  TRACKSIDE: 'TRK',
  OVERHEAD: 'OVH',
};

/** Vanilla CSS Mobile-First Landscape HUD & Scenario Launcher. */
export class HudApp {
  private readonly root: HTMLElement;
  private readonly cb: HudCallbacks;
  public walkInput: WalkInput = { moveX: 0, moveZ: 0, lookYawDelta: 0, lookPitchDelta: 0 };

  private launcherEl!: HTMLElement;
  private inGameEl!: HTMLElement;
  private speedEl!: HTMLElement;
  private mpsEl!: HTMLElement;
  private distEl!: HTMLElement;
  private kvEl!: HTMLElement;
  private bpEl!: HTMLElement;
  private fpEl!: HTMLElement;
  private mrEl!: HTMLElement;
  private bcEl!: HTMLElement;
  private sigRed!: HTMLElement;
  private sigY1!: HTMLElement;
  private sigY2!: HTMLElement;
  private sigGrn!: HTMLElement;
  private sigFeather!: HTMLElement;
  private sigDist!: HTMLElement;
  private fogPassEl!: HTMLElement;
  private nsBarEl!: HTMLElement;
  private slipBarEl!: HTMLElement;
  private penaltyToastEl!: HTMLElement;
  private radioEl!: HTMLElement;
  private authEl!: HTMLElement;
  private drawerEl!: HTMLElement;
  private perfEl!: HTMLElement;
  private vcdBtn!: HTMLButtonElement;
  private sandBtn!: HTMLButtonElement;
  private alpBtn!: HTMLButtonElement;
  private camBtn!: HTMLButtonElement;
  private vcbDrawerBtn!: HTMLButtonElement;
  private pantoDrawerBtn!: HTMLButtonElement;
  private hotelDrawerBtn!: HTMLButtonElement;
  private inspectAxleBtn!: HTMLButtonElement;
  private walkControlsEl!: HTMLElement;
  private cabControlsLeft!: HTMLElement;
  private cabControlsRight!: HTMLElement;
  private walkCoachChip!: HTMLElement;
  private walkSitBtn!: HTMLButtonElement;
  private walkAcpHint!: HTMLElement;
  private walkPromptEl!: HTMLButtonElement;
  private throttleVal!: HTMLElement;
  private a9Val!: HTMLElement;
  private sa9Val!: HTMLElement;
  private throttleSlider!: HTMLInputElement;
  private a9Slider!: HTMLInputElement;
  private sa9Slider!: HTMLInputElement;

  private activeRadio: RadioMessage | null = null;
  private lastControls: SimSnapshot['controls'] | null = null;
  private muted = false;
  private currentCam: CameraMode = 'CAB';
  private touchOrbitCallback?: (dx: number, dy: number) => void;

  constructor(root: HTMLElement, cb: HudCallbacks, assetSource: string) {
    this.root = root;
    this.cb = cb;
    this.buildDom(assetSource);
  }

  setOrbitHandler(fn: (dx: number, dy: number) => void): void {
    this.touchOrbitCallback = fn;
  }

  setRadioMessage(msg: RadioMessage | null): void {
    this.activeRadio = msg;
    if (!msg) {
      this.radioEl.classList.add('hidden');
      return;
    }
    this.radioEl.className = `radio-subtitle role-${msg.role}`;
    this.radioEl.innerHTML = `<span class="radio-tag">${msg.sender}</span><span>${msg.text}</span>`;
  }

  showLauncher(): void {
    this.launcherEl.classList.remove('hidden');
    this.inGameEl.classList.add('hidden');
  }

  private buildDom(assetSource: string): void {
    this.root.innerHTML = `
      <section class="launcher-overlay" id="launcher-overlay">
        <div class="launcher-panel">
          <div class="launcher-brand">
            <div>
              <div class="brand-mark">
                <div class="brand-crest">IR</div>
                <div>
                  <h1>Bharat Rail Sim 3D</h1>
                  <p class="launcher-subtitle">Mobile-First 3D Indian Railways Simulator · Dimensity 6020 / Mali-G57 Tuned</p>
                </div>
              </div>
              <div class="route-summary" style="margin-top:12px;">
                <strong>38.4 km Multi-Track Trunk Corridor (6 Biomes):</strong><br/>
                Kalyanpur Central (8-PF Mega Jn) &rarr; Loco Shed &rarr; Dadar Suburbs &rarr; Karjat Valley (3-Line Loops) &rarr; Indrayani Steel River Viaduct &rarr; Lonavala Ghat (1:37 + 3 Tunnels) &rarr; Bharat Nagar Jn.<br/><br/>
                <strong>Features:</strong> 25kV Neutral Sections &middot; 270 m/s Air Brake Wave &middot; Zero-Jitter Walkable LHB Coaches &middot; AI Express Overtake Loop Dispatcher &middot; VHF Radio &amp; 6 Real-Life Emergency Incidents.
              </div>
            </div>
            <div class="asset-source-note">Assets: <code>${assetSource}</code> GLB contract &middot; Plain-HTTP Preview Ready</div>
          </div>
          <form class="launcher-form" id="launcher-form">
            <div class="field">
              <label for="sel-scenario">Train / Locomotive</label>
              <select id="sel-scenario">
                <option value="rajdhani_wap7">12951 Rajdhani Express (WAP-7 · Tier 1)</option>
                <option value="mail_wap7">11029 Deccan Mail (WAP-7 · Loop Overtake)</option>
                <option value="emu_local">90421 Suburban EMU Local (Tier 3)</option>
                <option value="freight_wdg4">BOXN-14 Heavy Coal Freight (WDG-4)</option>
              </select>
            </div>
            <div class="field-row">
              <div class="field">
                <label for="sel-weather">Weather</label>
                <select id="sel-weather">
                  <option value="SUNNY">Sunny Clear</option>
                  <option value="MONSOON">Monsoon Rain (Slip)</option>
                  <option value="FOG">Winter Fog (&lt;180m VTO)</option>
                </select>
              </div>
              <div class="field">
                <label for="sel-time">Time of Day</label>
                <select id="sel-time">
                  <option value="NOON">Midday</option>
                  <option value="DAWN">Golden Dawn</option>
                  <option value="DUSK">Dusk</option>
                  <option value="NIGHT">Night (Headlight/Torch)</option>
                </select>
              </div>
            </div>
            <div class="field-row">
              <div class="field">
                <label for="sel-incidents">Incident Frequency</label>
                <select id="sel-incidents">
                  <option value="REALISTIC">Realistic</option>
                  <option value="CALM">Calm (Low)</option>
                  <option value="HIGH_CHAOS">High-Chaos (Training)</option>
                </select>
              </div>
              <div class="field">
                <label for="sel-quality">Graphics Budget</label>
                <select id="sel-quality">
                  <option value="AUTO">Auto (30-60 FPS)</option>
                  <option value="LOW">Low (&le;50k tris)</option>
                  <option value="MEDIUM">Medium (&le;85k tris)</option>
                  <option value="HIGH">High (&le;120k tris)</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="rng-coaches">Coach Count: <span id="lbl-coaches" class="tabular">12</span></label>
              <input id="rng-coaches" type="range" min="6" max="24" step="2" value="12" />
            </div>
            <div class="launcher-actions">
              <button id="btn-start-duty" type="submit" class="btn-primary">Start Duty</button>
              <span class="asset-source-note">Landscape WebGL2</span>
            </div>
          </form>
        </div>
      </section>

      <div id="ingame-hud" class="hidden">
        <header class="hud-topbar">
          <div class="telemetry-group">
            <div class="hud-chip speed-readout">
              <span id="hud-speed" class="speed-val tabular">0</span>
              <span class="speed-unit">km/h</span>
              <span id="hud-mps" class="mps-limit tabular">MPS 130</span>
            </div>
            <div class="hud-chip mini-macls">
              <div class="signal-housing">
                <span id="sig-y2" class="sig-dot"></span>
                <span id="sig-g" class="sig-dot"></span>
                <span id="sig-y1" class="sig-dot"></span>
                <span id="sig-r" class="sig-dot"></span>
              </div>
              <span id="sig-feather" class="tabular" style="font-size:0.65rem;color:#f8fafc;"></span>
              <span id="sig-dist" class="tabular" style="font-size:0.68rem;">--m</span>
            </div>
            <div class="hud-chip pressure-strip tabular">
              <span>OHE <strong id="hud-kv">25.0</strong>kV</span>
              <span>BP <strong id="hud-bp">5.0</strong></span>
              <span>FP <strong id="hud-fp">6.0</strong></span>
              <span>MR <strong id="hud-mr">9.2</strong></span>
              <span>BC <strong id="hud-bc">0.0</strong></span>
            </div>
          </div>
          <div class="telemetry-group">
            <div class="hud-chip" id="hud-dist" style="font-size:0.66rem;">KYN --</div>
            <button id="btn-alp" class="hud-btn" type="button">ALP Hold</button>
            <button id="btn-cam" class="hud-btn" type="button">Cam: CAB</button>
            <button id="btn-drawer" class="hud-btn amber" type="button">Ops</button>
          </div>
        </header>

        <div class="top-alerts-stack">
          <div id="fogpass-bar" class="fogpass-bar hidden tabular">FOG PASS ACTIVE (&le;60 km/h)</div>
          <div id="ns-bar" class="ns-bar hidden tabular">NEUTRAL SECTION</div>
          <div id="slip-bar" class="slip-bar hidden tabular">WHEEL SLIP — ENGAGE SANDER</div>
          <div id="penalty-toast" class="penalty-toast hidden tabular"></div>
          <div id="radio-subtitle" class="radio-subtitle hidden"></div>
        </div>
        <div id="authority-card" class="authority-card hidden"></div>

        <!-- Scenario / Emergency Test Menu (scrollable Ops Drawer) -->
        <aside id="hud-drawer" class="hud-drawer hidden" aria-label="Scenario and Emergency Test Menu">
          <div class="drawer-header">
            <h3>Scenario / Emergency Tests</h3>
            <button id="btn-close-drawer" class="drawer-close" type="button" aria-label="Close Ops menu">&times;</button>
          </div>
          <div class="drawer-scroll">
            <div class="drawer-section-label">On-Demand Real-Life Scenarios</div>
            <div class="drawer-grid">
              <button class="hud-btn danger drawer-btn" type="button" data-test="LC_GATE_OPEN">LC Gate Open<small>Stalled truck &amp; Red</small></button>
              <button class="hud-btn danger drawer-btn" type="button" data-test="ACP">ACP Chain Pull<small>Coach BP drop</small></button>
              <button class="hud-btn amber drawer-btn" type="button" data-test="EXPRESS_OVERTAKE">Express Overtake<small>Loop hold &rarr; Pass</small></button>
              <button class="hud-btn amber drawer-btn" type="button" data-test="NEUTRAL_SECTION">Neutral Section<small>500m / OPEN DJ / Arc</small></button>
              <button class="hud-btn amber drawer-btn" type="button" data-test="DEFECTIVE_RED">Defective Red<small>Calling-On &amp; T/369</small></button>
              <button class="hud-btn danger drawer-btn" type="button" data-test="HOT_AXLE_SMOKE">Hot Axle Smoke<small>SM Red Flag stop</small></button>
              <button class="hud-btn amber drawer-btn" type="button" data-test="CATTLE">Cattle on Track<small>Whistle to scatter</small></button>
              <button class="hud-btn danger drawer-btn" type="button" data-test="FALLEN_TREE">Fallen Tree<small>Dead stop clears</small></button>
              <button class="hud-btn danger drawer-btn" type="button" data-test="LANDSLIDE">Ghat Landslide<small>Boulder debris</small></button>
              <button class="hud-btn drawer-btn" type="button" data-test="MONSOON_SLIP">Monsoon Slip<small>Wheel-slip + Sand</small></button>
              <button class="hud-btn drawer-btn" type="button" data-test="FOG_DETONATORS">Fog + Detonators<small>&lt;180m BANG-BANG</small></button>
              <button class="hud-btn drawer-btn" type="button" data-test="OHE_OUTAGE">OHE Grid Outage<small>25kV coast test</small></button>
            </div>
            <div class="drawer-section-label">Crew &amp; Loco Systems</div>
            <div class="drawer-grid">
              <button class="hud-btn" type="button" id="btn-dispatch-alp">Dispatch ALP</button>
              <button class="hud-btn" type="button" id="btn-inspect-axle">Inspect Hot Axle</button>
              <button class="hud-btn" type="button" id="btn-reset-emg">Release Emg</button>
              <button class="hud-btn" type="button" id="btn-toggle-vcb">BLDJ/VCB: ON</button>
              <button class="hud-btn" type="button" id="btn-toggle-panto">ZPT Panto: UP</button>
              <button class="hud-btn" type="button" id="btn-toggle-hotel">Hotel Load: ON</button>
            </div>
            <div class="drawer-section-label">Weather &amp; Audio</div>
            <div class="drawer-grid drawer-grid-3">
              <button class="hud-btn" type="button" id="btn-weather-sun">Sunny</button>
              <button class="hud-btn" type="button" id="btn-weather-rain">Monsoon</button>
              <button class="hud-btn" type="button" id="btn-weather-fog">Fog</button>
            </div>
            <div class="drawer-grid" style="margin-top:4px;">
              <button class="hud-btn" type="button" id="btn-mute">Audio: ON</button>
              <button class="btn-secondary drawer-menu-btn" type="button" id="btn-menu">Change Scenario</button>
            </div>
          </div>
        </aside>

        <!-- Cab Left Thumb Zone -->
        <div id="cab-left" class="thumb-left">
          <div class="reverser-pill">
            <button class="hud-btn" data-rev="1">F</button>
            <button class="hud-btn" data-rev="0">N</button>
            <button class="hud-btn" data-rev="-1">R</button>
          </div>
          <div class="lever-card">
            <span class="lever-label">TE/BE</span>
            <div class="vertical-slider-wrap">
              <input id="sld-throttle" class="vertical-slider" type="range" min="-100" max="100" value="0" />
            </div>
            <span id="val-throttle" class="lever-val tabular">0%</span>
          </div>
          <div class="lever-card">
            <span class="lever-label">A9</span>
            <div class="vertical-slider-wrap">
              <input id="sld-a9" class="vertical-slider brake" type="range" min="0" max="100" value="25" />
            </div>
            <span id="val-a9" class="lever-val tabular">25%</span>
          </div>
          <div class="lever-card">
            <span class="lever-label">SA9</span>
            <div class="vertical-slider-wrap">
              <input id="sld-sa9" class="vertical-slider brake" type="range" min="0" max="100" value="0" />
            </div>
            <span id="val-sa9" class="lever-val tabular">0%</span>
          </div>
        </div>

        <!-- Cab Right Thumb Zone -->
        <div id="cab-right" class="thumb-right">
          <div class="right-btn-grid">
            <button id="btn-horn-h" class="hud-btn amber" type="button">Horn H</button>
            <button id="btn-horn-l" class="hud-btn amber" type="button">Horn L</button>
            <button id="btn-vcd" class="hud-btn" type="button">VCD</button>
            <button id="btn-sand" class="hud-btn" type="button">Sand</button>
            <button id="btn-wiper" class="hud-btn" type="button">Wiper</button>
            <button id="btn-headlight" class="hud-btn" type="button">Light</button>
            <button id="btn-doors" class="hud-btn" type="button">Doors</button>
            <button id="btn-panto-q" class="hud-btn" type="button">ZPT</button>
            <button id="btn-vcb-q" class="hud-btn" type="button">BLDJ</button>
          </div>
          <button id="btn-emergency" class="emergency-btn" type="button">Emergency Brake</button>
        </div>

        <!-- Walk Mode Touch Controls -->
        <div id="walk-ui" class="hidden">
          <div class="walk-crosshair"></div>
          <div id="walk-joystick" class="walk-joystick-zone"><div id="walk-knob" class="walk-joystick-knob"></div></div>
          <div class="walk-bar" id="walk-bar">
            <span id="walk-coach-chip" class="walk-coach-chip tabular">Coach #1 · GS</span>
            <button id="walk-sit-btn" class="hud-btn" type="button">Sit Berth</button>
            <span id="walk-acp-hint" class="walk-acp-hint hidden tabular"></span>
            <button id="walk-prompt" class="walk-prompt" type="button">Return Cab</button>
          </div>
        </div>

        <div id="perf-pill" class="perf-pill tabular">FPS -- · Tris -- · DC --</div>
      </div>
    `;

    this.launcherEl = this.root.querySelector('#launcher-overlay')!;
    this.inGameEl = this.root.querySelector('#ingame-hud')!;
    this.speedEl = this.root.querySelector('#hud-speed')!;
    this.mpsEl = this.root.querySelector('#hud-mps')!;
    this.distEl = this.root.querySelector('#hud-dist')!;
    this.kvEl = this.root.querySelector('#hud-kv')!;
    this.bpEl = this.root.querySelector('#hud-bp')!;
    this.fpEl = this.root.querySelector('#hud-fp')!;
    this.mrEl = this.root.querySelector('#hud-mr')!;
    this.bcEl = this.root.querySelector('#hud-bc')!;
    this.sigRed = this.root.querySelector('#sig-r')!;
    this.sigY1 = this.root.querySelector('#sig-y1')!;
    this.sigY2 = this.root.querySelector('#sig-y2')!;
    this.sigGrn = this.root.querySelector('#sig-g')!;
    this.sigFeather = this.root.querySelector('#sig-feather')!;
    this.sigDist = this.root.querySelector('#sig-dist')!;
    this.fogPassEl = this.root.querySelector('#fogpass-bar')!;
    this.nsBarEl = this.root.querySelector('#ns-bar')!;
    this.slipBarEl = this.root.querySelector('#slip-bar')!;
    this.penaltyToastEl = this.root.querySelector('#penalty-toast')!;
    this.radioEl = this.root.querySelector('#radio-subtitle')!;
    this.authEl = this.root.querySelector('#authority-card')!;
    this.drawerEl = this.root.querySelector('#hud-drawer')!;
    this.perfEl = this.root.querySelector('#perf-pill')!;
    this.vcdBtn = this.root.querySelector('#btn-vcd')!;
    this.sandBtn = this.root.querySelector('#btn-sand')!;
    this.alpBtn = this.root.querySelector('#btn-alp')!;
    this.camBtn = this.root.querySelector('#btn-cam')!;
    this.vcbDrawerBtn = this.root.querySelector('#btn-toggle-vcb')!;
    this.pantoDrawerBtn = this.root.querySelector('#btn-toggle-panto')!;
    this.hotelDrawerBtn = this.root.querySelector('#btn-toggle-hotel')!;
    this.inspectAxleBtn = this.root.querySelector('#btn-inspect-axle')!;
    this.walkControlsEl = this.root.querySelector('#walk-ui')!;
    this.cabControlsLeft = this.root.querySelector('#cab-left')!;
    this.cabControlsRight = this.root.querySelector('#cab-right')!;
    this.walkCoachChip = this.root.querySelector('#walk-coach-chip')!;
    this.walkSitBtn = this.root.querySelector('#walk-sit-btn')!;
    this.walkAcpHint = this.root.querySelector('#walk-acp-hint')!;
    this.walkPromptEl = this.root.querySelector('#walk-prompt')!;
    this.throttleVal = this.root.querySelector('#val-throttle')!;
    this.a9Val = this.root.querySelector('#val-a9')!;
    this.sa9Val = this.root.querySelector('#val-sa9')!;
    this.throttleSlider = this.root.querySelector('#sld-throttle')!;
    this.a9Slider = this.root.querySelector('#sld-a9')!;
    this.sa9Slider = this.root.querySelector('#sld-sa9')!;

    this.bindEvents();
  }

  private bindEvents(): void {
    const coachRng = this.root.querySelector<HTMLInputElement>('#rng-coaches')!;
    const coachLbl = this.root.querySelector('#lbl-coaches')!;
    coachRng.addEventListener('input', () => { coachLbl.textContent = coachRng.value; });

    this.root.querySelector('#launcher-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      this.launcherEl.classList.add('hidden');
      this.inGameEl.classList.remove('hidden');
      this.cb.onStartDuty({
        scenarioId: (this.root.querySelector('#sel-scenario') as HTMLSelectElement).value as ScenarioConfig['id'],
        coachCount: Number(coachRng.value),
        weather: (this.root.querySelector('#sel-weather') as HTMLSelectElement).value as WeatherMode,
        timeOfDay: (this.root.querySelector('#sel-time') as HTMLSelectElement).value as TimeOfDayPreset,
        frequency: (this.root.querySelector('#sel-incidents') as HTMLSelectElement).value as IncidentFrequency,
        quality: (this.root.querySelector('#sel-quality') as HTMLSelectElement).value as QualityPreset,
      });
    });

    this.throttleSlider.addEventListener('input', () => {
      const v = Number(this.throttleSlider.value) / 100;
      this.cb.onControlsChange({ throttle: v });
    });
    this.a9Slider.addEventListener('input', () => {
      const v = Number(this.a9Slider.value) / 100;
      this.cb.onControlsChange({ a9Position: v });
    });
    this.sa9Slider.addEventListener('input', () => {
      const v = Number(this.sa9Slider.value) / 100;
      this.cb.onControlsChange({ sa9Position: v });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-rev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onControlsChange({ reverser: Number(btn.dataset.rev) as -1 | 0 | 1 });
      });
    });

    const bindHold = (sel: string, patchOn: Partial<SimSnapshot['controls']>, patchOff: Partial<SimSnapshot['controls']>) => {
      const el = this.root.querySelector(sel)!;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.cb.onControlsChange(patchOn); });
      const off = () => this.cb.onControlsChange(patchOff);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    };
    bindHold('#btn-horn-h', { hornHigh: true }, { hornHigh: false });
    bindHold('#btn-horn-l', { hornLow: true }, { hornLow: false });

    this.vcdBtn.addEventListener('click', () => this.cb.onAckVcd());
    this.alpBtn.addEventListener('click', () => this.cb.onToggleAlpHold());
    this.camBtn.addEventListener('click', () => {
      const next = CAM_ORDER[(CAM_ORDER.indexOf(this.currentCam) + 1) % CAM_ORDER.length];
      this.cb.onCycleCamera(next);
    });

    this.root.querySelector('#btn-drawer')!.addEventListener('click', () => {
      this.drawerEl.classList.toggle('hidden');
    });
    this.root.querySelector('#btn-close-drawer')!.addEventListener('click', () => {
      this.drawerEl.classList.add('hidden');
    });
    this.root.querySelector('#btn-emergency')!.addEventListener('click', () => this.cb.onEmergencyBrake());
    this.root.querySelector('#btn-reset-emg')!.addEventListener('click', () => this.cb.onResetEmergency());
    this.root.querySelector('#btn-dispatch-alp')!.addEventListener('click', () => {
      this.cb.onDispatchAlp();
      this.drawerEl.classList.add('hidden');
    });
    this.inspectAxleBtn.addEventListener('click', () => {
      this.cb.onInspectHotAxle();
      this.drawerEl.classList.add('hidden');
    });
    this.root.querySelector('#btn-menu')!.addEventListener('click', () => {
      this.drawerEl.classList.add('hidden');
      this.showLauncher();
    });
    this.root.querySelector('#btn-weather-sun')!.addEventListener('click', () => this.cb.onWeatherQuick('SUNNY'));
    this.root.querySelector('#btn-weather-rain')!.addEventListener('click', () => this.cb.onWeatherQuick('MONSOON'));
    this.root.querySelector('#btn-weather-fog')!.addEventListener('click', () => this.cb.onWeatherQuick('FOG'));

    const muteBtn = this.root.querySelector('#btn-mute')!;
    muteBtn.addEventListener('click', () => {
      this.muted = this.cb.onToggleMute();
      muteBtn.textContent = this.muted ? 'Audio: OFF' : 'Audio: ON';
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-test]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onScenarioTest(btn.dataset.test as ScenarioTestId);
        this.drawerEl.classList.add('hidden');
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onTriggerIncident(btn.dataset.inc as IncidentType);
        this.drawerEl.classList.add('hidden');
      });
    });

    // Quick state toggles reading true sim control state (prevents stale drawer toggle bugs)
    const toggleFlag = (sel: string, key: keyof SimSnapshot['controls']) => {
      this.root.querySelector(sel)!.addEventListener('click', () => {
        const cur = this.lastControls
          ? Boolean(this.lastControls[key])
          : (this.root.querySelector(sel) as HTMLElement).classList.contains('active');
        this.cb.onControlsChange({ [key]: !cur } as Partial<SimSnapshot['controls']>);
      });
    };
    toggleFlag('#btn-sand', 'sanderActive');
    toggleFlag('#btn-wiper', 'wipersOn');
    toggleFlag('#btn-headlight', 'headlightOn');
    toggleFlag('#btn-doors', 'doorsOpen');
    toggleFlag('#btn-panto-q', 'pantographUp');
    toggleFlag('#btn-vcb-q', 'vcbClosed');
    toggleFlag('#btn-toggle-vcb', 'vcbClosed');
    toggleFlag('#btn-toggle-panto', 'pantographUp');
    toggleFlag('#btn-toggle-hotel', 'hotelLoadOn');

    this.walkSitBtn.addEventListener('click', () => this.cb.onToggleSit());
    this.walkPromptEl.addEventListener('click', () => {
      if (this.walkPromptEl.dataset.action === 'acp') this.cb.onResetAcpManual();
      else if (this.walkPromptEl.dataset.action === 'axle') this.cb.onInspectHotAxle();
      else this.cb.onReturnToCab();
    });

    // Touch virtual joystick for Walk mode
    const joy = this.root.querySelector<HTMLElement>('#walk-joystick')!;
    const knob = this.root.querySelector<HTMLElement>('#walk-knob')!;
    let joyPid: number | null = null;
    const updateJoy = (e: PointerEvent) => {
      const r = joy.getBoundingClientRect();
      const maxR = Math.max(28, r.width * 0.34);
      const dx = Math.max(-maxR, Math.min(maxR, e.clientX - (r.left + r.width / 2)));
      const dy = Math.max(-maxR, Math.min(maxR, e.clientY - (r.top + r.height / 2)));
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.walkInput.moveX = dx / maxR;
      this.walkInput.moveZ = dy / maxR;
    };
    joy.addEventListener('pointerdown', (e) => { joyPid = e.pointerId; joy.setPointerCapture(e.pointerId); updateJoy(e); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyPid) updateJoy(e); });
    const endJoy = () => { joyPid = null; knob.style.transform = ''; this.walkInput.moveX = 0; this.walkInput.moveZ = 0; };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);

    // Canvas drag look (Walk mode) or Orbit (Exterior mode)
    const canvas = document.getElementById('sim-canvas')!;
    let dragX = 0;
    let dragY = 0;
    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      dragX = e.clientX;
      dragY = e.clientY;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragX;
      const dy = e.clientY - dragY;
      dragX = e.clientX;
      dragY = e.clientY;
      if (this.currentCam === 'WALK') {
        this.walkInput.lookYawDelta += dx * 0.0045;
        this.walkInput.lookPitchDelta += dy * 0.0038;
      } else if (this.currentCam === 'EXTERIOR') {
        this.touchOrbitCallback?.(dx * 0.006, dy * 0.005);
      }
    });
    const endDrag = () => { dragging = false; };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  update(snap: SimSnapshot, camMode: CameraMode, walkCtrl: WalkController, perf: PerfStats): void {
    this.currentCam = camMode;
    this.lastControls = snap.controls;
    const speedKmh = Math.abs(snap.physics.speedMs) * 3.6;
    this.speedEl.textContent = String(Math.round(speedKmh));
    this.mpsEl.textContent = `MPS ${snap.speedLimitKmh}`;
    this.mpsEl.classList.toggle('overspeed', speedKmh > snap.speedLimitKmh + 2);
    this.distEl.textContent = `${snap.nextStationName.split(' ')[0]} ${(snap.nextStationDistM / 1000).toFixed(1)}km`;

    this.kvEl.textContent = snap.ohe.locoVoltageKv.toFixed(1);
    this.bpEl.textContent = snap.brakes.bpLoco.toFixed(1);
    this.fpEl.textContent = snap.brakes.fpLoco.toFixed(1);
    this.mrEl.textContent = snap.brakes.mrPressure.toFixed(1);
    this.bcEl.textContent = snap.brakes.bcLoco.toFixed(1);

    // Mini MACLS aspect icon
    const a = snap.nextSignal?.aspect ?? 'GREEN';
    this.sigRed.className = `sig-dot ${a === 'RED' ? 'on-red' : ''}`;
    this.sigY1.className = `sig-dot ${a === 'YELLOW' || a === 'DOUBLE_YELLOW' ? 'on-yellow' : ''}`;
    this.sigY2.className = `sig-dot ${a === 'DOUBLE_YELLOW' ? 'on-yellow' : ''}`;
    this.sigGrn.className = `sig-dot ${a === 'GREEN' ? 'on-green' : ''}`;
    this.sigFeather.textContent = snap.nextSignal?.feather === 'LEFT' ? '↖' : snap.nextSignal?.feather === 'RIGHT' ? '↗' : '';
    this.sigDist.textContent = snap.nextSignal ? `${Math.round(snap.nextSignalDistM)}m` : '--m';

    // Fog PASS alert strip
    if (snap.fogActive) {
      this.fogPassEl.classList.remove('hidden');
      this.fogPassEl.textContent = `FOG PASS · ${snap.nextSignal?.id ?? 'SIG'} in ${Math.round(snap.nextSignalDistM)}m · Cap 60 km/h`;
    } else {
      this.fogPassEl.classList.add('hidden');
    }

    // Neutral Section alert strip
    const ns = snap.ohe.neutralPhase;
    if (ns !== 'CLEAR') {
      this.nsBarEl.classList.remove('hidden');
      this.nsBarEl.classList.toggle('urgent', ns === 'OPEN_DJ' || ns === 'DEAD_ZONE');
      this.nsBarEl.classList.toggle('ok', ns === 'CLOSE_DJ');
      if (ns === 'WARN_500' || ns === 'WARN_250') {
        this.nsBarEl.textContent = `NS ${Math.round(snap.ohe.neutralDistanceM)}m · Prep OPEN DJ (BLDJ)`;
      } else if (ns === 'OPEN_DJ') {
        this.nsBarEl.textContent = snap.controls.vcbClosed
          ? 'OPEN DJ (BLDJ) NOW! Dead zone ahead!'
          : 'DJ OPEN — Coasting into Neutral Section';
      } else if (ns === 'DEAD_ZONE') {
        this.nsBarEl.textContent = 'NEUTRAL DEAD ZONE (0 kV) — Keep DJ OPEN';
      } else {
        this.nsBarEl.textContent = 'CLEAR — CLOSE DJ (BLDJ) NOW';
      }
    } else {
      this.nsBarEl.classList.add('hidden');
    }

    // Monsoon wheel-slip alert strip
    if (snap.physics.wheelSlipActive) {
      this.slipBarEl.classList.remove('hidden');
      this.slipBarEl.textContent = snap.controls.sanderActive
        ? `WHEEL SLIP (${Math.round(snap.physics.slipRatio * 100)}%) · Sander ON — ease TE`
        : `WHEEL SLIP (${Math.round(snap.physics.slipRatio * 100)}%) — Press SAND!`;
    } else {
      this.slipBarEl.classList.add('hidden');
    }

    // Active controls sync (important when ALP Auto-Drive moves sliders!)
    if (snap.alpAutoDrive || document.activeElement !== this.throttleSlider) {
      this.throttleSlider.value = String(Math.round(snap.controls.throttle * 100));
    }
    this.throttleVal.textContent = `${Math.round(snap.controls.throttle * 100)}%`;
    if (snap.alpAutoDrive || document.activeElement !== this.a9Slider) {
      this.a9Slider.value = String(Math.round(Math.min(1, snap.controls.a9Position) * 100));
    }
    this.a9Val.textContent = snap.brakes.emergencyActive ? 'EMG' : `${Math.round(Math.min(1, snap.controls.a9Position) * 100)}%`;
    this.sa9Val.textContent = `${Math.round(snap.controls.sa9Position * 100)}%`;

    this.sandBtn.classList.toggle('active', snap.controls.sanderActive);
    this.sandBtn.classList.toggle('pulse', snap.physics.wheelSlipActive && !snap.controls.sanderActive);
    this.root.querySelector('#btn-wiper')!.classList.toggle('active', snap.controls.wipersOn);
    this.root.querySelector('#btn-headlight')!.classList.toggle('active', snap.controls.headlightOn);
    this.root.querySelector('#btn-doors')!.classList.toggle('active', snap.controls.doorsOpen);
    this.root.querySelector('#btn-panto-q')!.classList.toggle('active', snap.controls.pantographUp);
    this.root.querySelector('#btn-vcb-q')!.classList.toggle('active', snap.controls.vcbClosed);
    this.vcbDrawerBtn.classList.toggle('active', snap.controls.vcbClosed);
    this.vcbDrawerBtn.textContent = `BLDJ/VCB: ${snap.controls.vcbClosed ? 'ON' : 'OFF'}`;
    this.pantoDrawerBtn.classList.toggle('active', snap.controls.pantographUp);
    this.pantoDrawerBtn.textContent = `ZPT Panto: ${snap.controls.pantographUp ? 'UP' : 'DN'}`;
    this.hotelDrawerBtn.classList.toggle('active', snap.controls.hotelLoadOn);
    this.hotelDrawerBtn.textContent = `Hotel Load: ${snap.controls.hotelLoadOn ? 'ON' : 'OFF'}`;
    this.root.querySelector('#btn-weather-sun')!.classList.toggle('active', snap.weather === 'SUNNY');
    this.root.querySelector('#btn-weather-rain')!.classList.toggle('active', snap.weather === 'MONSOON');
    this.root.querySelector('#btn-weather-fog')!.classList.toggle('active', snap.weather === 'FOG');
    this.inspectAxleBtn.classList.toggle(
      'amber',
      snap.activeIncidents.some((i) => i.type === 'HOT_AXLE_SMOKE'),
    );

    this.vcdBtn.classList.toggle('pulse', snap.brakes.vcdWarn || snap.brakes.vcdBuzzer);
    this.alpBtn.classList.toggle('active', snap.alpAutoDrive);
    this.camBtn.textContent = camMode === 'WALK' ? walkCtrl.compactLabel : `Cam: ${CAM_SHORT[camMode]}`;

    // Toggle Walk UI vs Cab Thumb Zones
    const isWalk = camMode === 'WALK';
    this.walkControlsEl.classList.toggle('hidden', !isWalk);
    this.cabControlsLeft.classList.toggle('hidden', isWalk);
    this.cabControlsRight.classList.toggle('hidden', isWalk);
    if (isWalk) {
      this.walkCoachChip.textContent = walkCtrl.coachLabel;
      const curType = snap.scenario.coachTypes[walkCtrl.occupiedVehicleIdx];
      this.walkSitBtn.classList.toggle('hidden', curType === 'BOXN' || walkCtrl.occupiedVehicleIdx < 0);
      this.walkSitBtn.classList.toggle('active', walkCtrl.sitting);
      this.walkSitBtn.textContent = walkCtrl.sitting ? 'Stand' : 'Sit Berth';

      const acpCoach = snap.brakes.acpActiveCoach;
      const acpHere = acpCoach !== null && acpCoach === walkCtrl.occupiedVehicleIdx;
      const hotAxleInc = snap.activeIncidents.find((i) => i.type === 'HOT_AXLE_SMOKE');
      const hotAxleHere = hotAxleInc !== undefined && hotAxleInc.coachIndex === walkCtrl.occupiedVehicleIdx;

      if (acpCoach !== null && !acpHere) {
        const dir = acpCoach > walkCtrl.occupiedVehicleIdx ? '↓' : '↑';
        this.walkAcpHint.classList.remove('hidden');
        this.walkAcpHint.textContent = `ACP #${acpCoach + 1} ${dir}`;
      } else if (hotAxleInc && !hotAxleHere) {
        const dir = hotAxleInc.coachIndex > walkCtrl.occupiedVehicleIdx ? '↓' : '↑';
        this.walkAcpHint.classList.remove('hidden');
        this.walkAcpHint.textContent = `Hot Axle #${hotAxleInc.coachIndex + 1} ${dir}`;
      } else {
        this.walkAcpHint.classList.add('hidden');
      }

      if (acpHere) {
        this.walkPromptEl.dataset.action = 'acp';
        this.walkPromptEl.className = 'walk-prompt urgent';
        this.walkPromptEl.textContent = `Reset ACP (#${walkCtrl.occupiedVehicleIdx + 1})`;
      } else if (hotAxleHere) {
        this.walkPromptEl.dataset.action = 'axle';
        this.walkPromptEl.className = 'walk-prompt urgent';
        this.walkPromptEl.textContent = `Inspect Axle (#${walkCtrl.occupiedVehicleIdx + 1})`;
      } else {
        this.walkPromptEl.dataset.action = 'cab';
        this.walkPromptEl.className = 'walk-prompt';
        this.walkPromptEl.textContent = snap.alpAlertText ? 'ALP Alert · Cab' : 'Return Cab';
      }
    }

    // Authority card (T/409 or T/369(3b))
    if (snap.authorityOrder && !snap.authorityOrder.acknowledged) {
      this.authEl.classList.remove('hidden');
      this.authEl.innerHTML = `
        <h4>${snap.authorityOrder.title}</h4>
        <p>${snap.authorityOrder.body}</p>
        <p>Private Number: <span class="authority-pn">${snap.authorityOrder.privateNumber}</span></p>
        <button id="btn-ack-auth" class="btn-primary" style="margin-top:8px;width:100%;">Acknowledge &amp; Copy</button>
      `;
      this.authEl.querySelector('#btn-ack-auth')?.addEventListener('click', () => this.cb.onAckAuthority());
    } else {
      this.authEl.classList.add('hidden');
    }

    // Consume look deltas each frame
    this.walkInput.lookYawDelta = 0;
    this.walkInput.lookPitchDelta = 0;

    // Score / Penalty Toast (separated from perf pill so it never widens into Emergency Brake)
    if (snap.scorePenaltyText) {
      this.penaltyToastEl.classList.remove('hidden');
      this.penaltyToastEl.textContent = snap.scorePenaltyText;
    } else {
      this.penaltyToastEl.classList.add('hidden');
    }

    // Performance Pill
    const trisK = (perf.triangles / 1000).toFixed(1);
    this.perfEl.textContent = `FPS ${perf.fps} · ${trisK}k tris · ${perf.drawCalls} DC · DPR ${perf.pixelRatio}`;
    void this.activeRadio;
  }
}
