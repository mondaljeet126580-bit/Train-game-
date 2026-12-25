import type { RadioMessage } from '@sim/types';

/**
 * VHF Walkie-Talkie Radio Dictation engine.
 * Queues messages by priority, triggers speechSynthesis (preferring en-IN voice)
 * paired with Web Audio squelch open/close chirps and static bed.
 */
export class VhfRadioEngine {
  private audioCtx: AudioContext | null = null;
  private queue: RadioMessage[] = [];
  private activeMsg: RadioMessage | null = null;
  private activeUntilMs = 0;
  private onDisplay: (msg: RadioMessage | null) => void;
  private muted = false;

  constructor(onDisplay: (msg: RadioMessage | null) => void) {
    this.onDisplay = onDisplay;
  }

  setAudioContext(ctx: AudioContext): void {
    this.audioCtx = ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  enqueue(msg: RadioMessage): void {
    // Skip duplicate chatter if same message is already active or queued
    if (this.activeMsg?.text === msg.text || this.queue.some((q) => q.text === msg.text)) {
      return;
    }
    // High-priority EMERGENCY preempts lower priority chatter immediately
    if (this.activeMsg && msg.priority >= 9 && this.activeMsg.priority < 9) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      this.playMsg(msg);
      return;
    }
    this.queue.push(msg);
    this.queue.sort((a, b) => b.priority - a.priority);
    if (this.queue.length > 6) this.queue.length = 6;
    if (!this.activeMsg) {
      this.pump();
    }
  }

  update(nowMs: number): void {
    if (this.activeMsg && nowMs >= this.activeUntilMs) {
      this.playSquelchBeep(620, 0.05);
      this.activeMsg = null;
      this.onDisplay(null);
      this.pump();
    }
  }

  private pump(): void {
    const next = this.queue.shift();
    if (!next) return;
    this.playMsg(next);
  }

  private playMsg(msg: RadioMessage): void {
    this.activeMsg = msg;
    this.activeUntilMs = performance.now() + msg.durationSec * 1000;
    this.onDisplay(msg);
    this.playSquelchBeep(msg.role === 'EMERGENCY' ? 1480 : 1120, 0.09);

    if (this.muted || !msg.speak) return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(msg.text);
        const voices = window.speechSynthesis.getVoices();
        const inVoice =
          voices.find((v) => v.lang.toLowerCase() === 'en-in') ??
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (inVoice) utter.voice = inVoice;
        utter.rate = msg.role === 'EMERGENCY' ? 1.12 : 1.02;
        utter.pitch = msg.role === 'SM' ? 0.94 : msg.role === 'SCOR' ? 0.9 : 1.05;
        utter.onend = () => {
          this.activeUntilMs = Math.min(this.activeUntilMs, performance.now() + 900);
        };
        window.speechSynthesis.speak(utter);
      } catch {
        // Silent fallback: color-coded subtitles remain active
      }
    }
  }

  private playSquelchBeep(freq: number, dur: number): void {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    try {
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain).connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);

      // Tiny VHF static burst
      const buf = this.audioCtx.createBuffer(1, Math.floor(this.audioCtx.sampleRate * 0.07), this.audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.14;
      const noise = this.audioCtx.createBufferSource();
      noise.buffer = buf;
      const bp = this.audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 1.4;
      const ng = this.audioCtx.createGain();
      ng.gain.value = 0.04;
      noise.connect(bp).connect(ng).connect(this.audioCtx.destination);
      noise.start(now);
    } catch {
      // ignore if audio locked
    }
  }
}
