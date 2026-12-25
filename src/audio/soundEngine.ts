import type { SimSnapshot } from '@sim/types';

/**
 * Pure Web Audio API procedural soundscape (zero MP3 downloads):
 * - WAP-7 IGBT 3-phase traction inverter harmonic whine
 * - WDG-4 16-cyl EMD diesel chug & turbo
 * - Speed-synced rail-joint clack (da-dum... da-dum)
 * - Turnout frog thump & curve flange squeal
 * - Dual-tone F#4 / A#4 WAP-7 air horn + Doppler AI passby horn
 * - Air brake hiss, ACP continuous leak, VCD buzzer, DJ clunk
 * - Pantograph arc flashover crackle & double Fog Detonator BANG-BANG
 */
export class ProceduralSoundEngine {
  public ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tractionOsc1: OscillatorNode | null = null;
  private tractionOsc2: OscillatorNode | null = null;
  private tractionGain: GainNode | null = null;
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private hissGain: GainNode | null = null;
  private squealGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private buzzerOsc: OscillatorNode | null = null;
  private buzzerGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;

  private clackDistAccum = 0;
  private frogCooldown = 0;
  private muted = false;
  private unlocked = false;

  unlock(): AudioContext | null {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtor();
      this.ctx = ctx;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(ctx.destination);

      // Continuous traction whine / diesel synth
      this.tractionOsc1 = ctx.createOscillator();
      this.tractionOsc2 = ctx.createOscillator();
      this.tractionGain = ctx.createGain();
      this.tractionOsc1.type = 'sawtooth';
      this.tractionOsc2.type = 'triangle';
      const tracFilter = ctx.createBiquadFilter();
      tracFilter.type = 'lowpass';
      tracFilter.frequency.value = 1600;
      this.tractionGain.gain.value = 0;
      this.tractionOsc1.connect(tracFilter);
      this.tractionOsc2.connect(tracFilter);
      tracFilter.connect(this.tractionGain).connect(this.masterGain);
      this.tractionOsc1.start();
      this.tractionOsc2.start();

      // Dual-tone Indian Railways Air Horn (F#4 ~370 Hz + A#4 ~466 Hz)
      this.hornOscA = ctx.createOscillator();
      this.hornOscB = ctx.createOscillator();
      this.hornGain = ctx.createGain();
      this.hornOscA.type = 'sawtooth';
      this.hornOscB.type = 'sawtooth';
      this.hornOscA.frequency.value = 370;
      this.hornOscB.frequency.value = 466;
      const hornLp = ctx.createBiquadFilter();
      hornLp.type = 'lowpass';
      hornLp.frequency.value = 1450;
      this.hornGain.gain.value = 0;
      this.hornOscA.connect(hornLp);
      this.hornOscB.connect(hornLp);
      hornLp.connect(this.hornGain).connect(this.masterGain);
      this.hornOscA.start();
      this.hornOscB.start();

      // Shared white noise buffer for air hiss, rain, flange squeal
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      const hissSrc = ctx.createBufferSource();
      hissSrc.buffer = buf;
      hissSrc.loop = true;
      this.noiseFilter = ctx.createBiquadFilter();
      this.noiseFilter.type = 'bandpass';
      this.noiseFilter.frequency.value = 3200;
      this.hissGain = ctx.createGain();
      this.hissGain.gain.value = 0;
      hissSrc.connect(this.noiseFilter).connect(this.hissGain).connect(this.masterGain);
      hissSrc.start();

      const sqSrc = ctx.createBufferSource();
      sqSrc.buffer = buf;
      sqSrc.loop = true;
      const sqFilter = ctx.createBiquadFilter();
      sqFilter.type = 'bandpass';
      sqFilter.frequency.value = 2800;
      sqFilter.Q.value = 18;
      this.squealGain = ctx.createGain();
      this.squealGain.gain.value = 0;
      sqSrc.connect(sqFilter).connect(this.squealGain).connect(this.masterGain);
      sqSrc.start();

      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 1200;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.masterGain);
      rainSrc.start();

      // VCD Buzzer
      this.buzzerOsc = ctx.createOscillator();
      this.buzzerOsc.type = 'square';
      this.buzzerOsc.frequency.value = 920;
      this.buzzerGain = ctx.createGain();
      this.buzzerGain.gain.value = 0;
      this.buzzerOsc.connect(this.buzzerGain).connect(this.masterGain);
      this.buzzerOsc.start();

      this.unlocked = true;
      return ctx;
    } catch {
      return null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  update(snap: SimSnapshot, inCoachWalk: boolean, dt: number): void {
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const speedMs = Math.abs(snap.physics.speedMs);
    const speedKmh = speedMs * 3.6;
    const muffled = inCoachWalk ? 0.55 : snap.physics.inTunnel ? 1.2 : 1.0;

    // 1. WAP-7 IGBT whine vs WDG-4 diesel pulse
    const effort = Math.abs(snap.controls.throttle);
    if (snap.scenario.locoType === 'WDG4') {
      const baseHz = 36 + snap.physics.dieselNotch * 9.5;
      this.tractionOsc1?.frequency.setTargetAtTime(baseHz, now, 0.08);
      this.tractionOsc2?.frequency.setTargetAtTime(baseHz * 2.5, now, 0.08);
      this.tractionGain?.gain.setTargetAtTime((0.05 + effort * 0.08) * muffled, now, 0.1);
    } else {
      // Classic WAP-7 3-phase inverter stepped pitch sweep
      const stepFreq =
        speedKmh < 12 ? 220 + speedKmh * 14 :
        speedKmh < 35 ? 380 + (speedKmh - 12) * 18 :
        speedKmh < 70 ? 640 + (speedKmh - 35) * 14 :
        920 + Math.min(480, (speedKmh - 70) * 6.5);
      const slipBoost = snap.physics.wheelSlipActive ? 1.35 : 1.0;
      const alive = snap.controls.vcbClosed && snap.ohe.locoVoltageKv > 15 ? 1 : 0;
      this.tractionOsc1?.frequency.setTargetAtTime(stepFreq * slipBoost, now, 0.06);
      this.tractionOsc2?.frequency.setTargetAtTime(stepFreq * 1.498 * slipBoost, now, 0.06);
      this.tractionGain?.gain.setTargetAtTime(alive * (effort * 0.06 + (speedKmh > 2 ? 0.015 : 0)) * muffled, now, 0.08);
    }

    // 2. Dual-tone air horn
    const hHigh = snap.controls.hornHigh;
    const hLow = snap.controls.hornLow;
    if (hHigh || hLow) {
      this.hornOscA?.frequency.setTargetAtTime(hHigh ? 370 : 311, now, 0.02);
      this.hornOscB?.frequency.setTargetAtTime(hHigh ? 466 : 392, now, 0.02);
      this.hornGain?.gain.setTargetAtTime(0.14 * (inCoachWalk ? 0.5 : 1), now, 0.03);
    } else {
      this.hornGain?.gain.setTargetAtTime(0, now, 0.05);
    }

    // 3. Brake hiss, flange squeal, rain bed, VCD buzzer
    this.hissGain?.gain.setTargetAtTime(snap.brakes.hissIntensity * 0.16, now, 0.05);
    const curveFactor =
      Number.isFinite(snap.physics.currentCurveRadiusM) && snap.physics.currentCurveRadiusM < 1800 && speedKmh > 25
        ? Math.min(1, (1800 - snap.physics.currentCurveRadiusM) / 1400)
        : 0;
    this.squealGain?.gain.setTargetAtTime(curveFactor * 0.08 * muffled, now, 0.08);
    this.rainGain?.gain.setTargetAtTime(snap.weather === 'MONSOON' ? (inCoachWalk ? 0.03 : 0.08) : 0, now, 0.25);

    const buzzOn = snap.brakes.vcdBuzzer && Math.floor(snap.timeSec * 6) % 2 === 0;
    this.buzzerGain?.gain.setTargetAtTime(buzzOn ? 0.09 : 0, now, 0.01);

    // 4. Speed-synced rail joint clack (da-dum... da-dum every 13m)
    if (speedMs > 1.0) {
      this.clackDistAccum += speedMs * dt;
      if (this.clackDistAccum >= 13.0) {
        this.clackDistAccum -= 13.0;
        this.playClack(speedMs, snap.physics.inTunnel);
      }
    }
    this.frogCooldown = Math.max(0, this.frogCooldown - dt);
    if (snap.activeTurnoutLimitKmh !== null && speedMs > 1.5 && this.frogCooldown <= 0) {
      this.playClack(speedMs * 1.4, true);
      this.frogCooldown = 0.65;
    }
  }

  private playClack(speedMs: number, resonant: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.18, 0.03 + speedMs * 0.004);
    for (const delay of [0, 0.095]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(resonant ? 115 : 145, now + delay);
      osc.frequency.exponentialRampToValueAtTime(42, now + delay + 0.055);
      gain.gain.setValueAtTime(amp, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.065);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.07);
    }
  }

  playFogDetonatorDoubleBang(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const delay of [0, 0.34]) {
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.25), this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.045));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = 0.72;
      src.connect(g).connect(this.masterGain);
      src.start(now + delay);
    }
  }

  playArcFlash(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.35), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * (Math.random() > 0.3 ? 1 : 0.1) * Math.exp(-i / (this.ctx.sampleRate * 0.09));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    const g = this.ctx.createGain();
    g.gain.value = 0.45;
    src.connect(bp).connect(g).connect(this.masterGain);
    src.start(now);
  }
}
