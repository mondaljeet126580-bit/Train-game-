import type {
  CameraMode,
  IncidentFrequency,
  IncidentType,
  QualityPreset,
  RadioMessage,
  ScenarioConfig,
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
  onDispatchAlp: () => void;
  onResetAcpManual: () => void;
  onToggleSit: () => void;
  onAckAuthority: () => void;
  onToggleMute: () => boolean;
  onWeatherQuick: (w: WeatherMode) => void;
}

const CAM_ORDER: CameraMode[] = ['CAB', 'WALK', 'EXTERIOR', 'TRACKSIDE', 'OVERHEAD'];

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
  private radioEl!: HTMLElement;
  private authEl!: HTMLElement;
  private drawerEl!: HTMLElement;
  private perfEl!: HTMLElement;
  private vcdBtn!: HTMLButtonElement;
  private alpBtn!: HTMLButtonElement;
  private camBtn!: HTMLButtonElement;
  private walkControlsEl!: HTMLElement;
  private cabControlsLeft!: HTMLElement;
  private cabControlsRight!: HTMLElement;
  private walkPromptEl!: HTMLButtonElement;
  private throttleVal!: HTMLElement;
  private a9Val!: HTMLElement;
  private sa9Val!: HTMLElement;
  private throttleSlider!: HTMLInputElement;
  private a9Slider!: HTMLInputElement;
  private sa9Slider!: HTMLInputElement;

  private activeRadio: RadioMessage | null = null;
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
          <div id="radio-subtitle" class="radio-subtitle hidden"></div>
        </div>
        <div id="authority-card" class="authority-card hidden"></div>

        <!-- Ops / Incident Trigger Drawer -->
        <aside id="hud-drawer" class="hud-drawer hidden">
          <h3>Real-Life Incident Director</h3>
          <div class="drawer-grid">
            <button class="hud-btn danger" data-inc="LC_GATE_HAZARD">LC Gate Open</button>
            <button class="hud-btn danger" data-inc="ACP">Pull ACP Chain</button>
            <button class="hud-btn amber" data-inc="SIGNAL_FAILURE">Defective Red</button>
            <button class="hud-btn amber" data-inc="TRACK_OBSTRUCTION">Obstruction</button>
            <button class="hud-btn danger" data-inc="HOT_AXLE_SMOKE">Hot Axle Smoke</button>
            <button class="hud-btn" data-inc="OHE_FAILURE_AND_FOG">OHE / Dense Fog</button>
          </div>
          <div class="drawer-grid" style="margin-top:4px;">
            <button class="hud-btn" id="btn-dispatch-alp">Dispatch ALP</button>
            <button class="hud-btn" id="btn-reset-emg">Release Emg</button>
            <button class="hud-btn" id="btn-toggle-vcb">Toggle BLDJ/VCB</button>
            <button class="hud-btn" id="btn-toggle-panto">Toggle ZPT Panto</button>
            <button class="hud-btn" id="btn-weather-sun">Sunny</button>
            <button class="hud-btn" id="btn-weather-rain">Monsoon</button>
            <button class="hud-btn" id="btn-weather-fog">Fog</button>
            <button class="hud-btn" id="btn-mute">Audio: ON</button>
          </div>
          <button class="btn-secondary" id="btn-menu" style="margin-top:4px;width:100%;">Change Scenario</button>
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
          <button id="walk-prompt" class="walk-prompt" type="button">Return to Cab</button>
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
    this.radioEl = this.root.querySelector('#radio-subtitle')!;
    this.authEl = this.root.querySelector('#authority-card')!;
    this.drawerEl = this.root.querySelector('#hud-drawer')!;
    this.perfEl = this.root.querySelector('#perf-pill')!;
    this.vcdBtn = this.root.querySelector('#btn-vcd')!;
    this.alpBtn = this.root.querySelector('#btn-alp')!;
    this.camBtn = this.root.querySelector('#btn-cam')!;
    this.walkControlsEl = this.root.querySelector('#walk-ui')!;
    this.cabControlsLeft = this.root.querySelector('#cab-left')!;
    this.cabControlsRight = this.root.querySelector('#cab-right')!;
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
    this.root.querySelector('#btn-emergency')!.addEventListener('click', () => this.cb.onEmergencyBrake());
    this.root.querySelector('#btn-reset-emg')!.addEventListener('click', () => this.cb.onResetEmergency());
    this.root.querySelector('#btn-dispatch-alp')!.addEventListener('click', () => this.cb.onDispatchAlp());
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

    this.root.querySelectorAll<HTMLButtonElement>('[data-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onTriggerIncident(btn.dataset.inc as IncidentType);
        this.drawerEl.classList.add('hidden');
      });
    });

    // Quick state toggles wired via dataset callbacks
    const toggleFlag = (sel: string, key: keyof SimSnapshot['controls']) => {
      this.root.querySelector(sel)!.addEventListener('click', () => {
        const cur = (this.root.querySelector(sel) as HTMLElement).classList.contains('active');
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

    this.walkPromptEl.addEventListener('click', () => {
      if (this.walkPromptEl.dataset.action === 'acp') this.cb.onResetAcpManual();
      else this.cb.onReturnToCab();
    });

    // Touch virtual joystick for Walk mode
    const joy = this.root.querySelector<HTMLElement>('#walk-joystick')!;
    const knob = this.root.querySelector<HTMLElement>('#walk-knob')!;
    let joyPid: number | null = null;
    const updateJoy = (e: PointerEvent) => {
      const r = joy.getBoundingClientRect();
      const dx = Math.max(-36, Math.min(36, e.clientX - (r.left + r.width / 2)));
      const dy = Math.max(-36, Math.min(36, e.clientY - (r.top + r.height / 2)));
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.walkInput.moveX = dx / 36;
      this.walkInput.moveZ = dy / 36;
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

    this.root.querySelector('#btn-sand')!.classList.toggle('active', snap.controls.sanderActive);
    this.root.querySelector('#btn-wiper')!.classList.toggle('active', snap.controls.wipersOn);
    this.root.querySelector('#btn-headlight')!.classList.toggle('active', snap.controls.headlightOn);
    this.root.querySelector('#btn-doors')!.classList.toggle('active', snap.controls.doorsOpen);
    this.root.querySelector('#btn-panto-q')!.classList.toggle('active', snap.controls.pantographUp);
    this.root.querySelector('#btn-vcb-q')!.classList.toggle('active', snap.controls.vcbClosed);
    this.vcdBtn.classList.toggle('pulse', snap.brakes.vcdWarn || snap.brakes.vcdBuzzer);
    this.alpBtn.classList.toggle('active', snap.alpAutoDrive);
    this.camBtn.textContent = camMode === 'WALK' ? walkCtrl.coachLabel : `Cam: ${camMode}`;

    // Toggle Walk UI vs Cab Thumb Zones
    const isWalk = camMode === 'WALK';
    this.walkControlsEl.classList.toggle('hidden', !isWalk);
    this.cabControlsLeft.classList.toggle('hidden', isWalk);
    this.cabControlsRight.classList.toggle('hidden', isWalk);
    if (isWalk) {
      const acpHere = snap.brakes.acpActiveCoach === walkCtrl.occupiedVehicleIdx;
      this.walkPromptEl.dataset.action = acpHere ? 'acp' : 'cab';
      this.walkPromptEl.textContent = acpHere
        ? `Reset ACP Valve (Coach #${walkCtrl.occupiedVehicleIdx + 1})`
        : snap.alpAlertText
        ? `${snap.alpAlertText} [Return]`
        : `Return to Cab (${walkCtrl.coachLabel})`;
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

    // Performance Pill
    const trisK = (perf.triangles / 1000).toFixed(1);
    const alertTag = snap.scorePenaltyText ? ` · ${snap.scorePenaltyText}` : this.activeRadio ? '' : '';
    this.perfEl.textContent = `FPS ${perf.fps} · ${trisK}k tris · ${perf.drawCalls} DC · DPR ${perf.pixelRatio}${alertTag}`;
  }
}
