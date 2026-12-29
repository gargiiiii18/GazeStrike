"use client";

// Small Web Audio manager: synth SFX, the legacy cannon sample, and a light ambient pad.

type SfxName =
  | "fire"
  | "lock"
  | "lockLost"
  | "hit"
  | "explosion"
  | "hullHit"
  | "wave"
  | "warning"
  | "ui";

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private fireBuffer: AudioBuffer | null = null;
  private musicNodes: OscillatorNode[] = [];
  private musicLfo: OscillatorNode | null = null;
  private enabled: boolean;
  private volume: number;
  private disposed = false;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  /** Must be called after a user gesture. */
  async init(): Promise<void> {
    if (this.ctx || typeof window === "undefined") return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.master);

      // white noise buffer for explosions / hits
      const len = Math.floor(this.ctx.sampleRate * 0.7);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // legacy cannon sample
      try {
        const res = await fetch("/assets/audio/fire.wav");
        if (res.ok) {
          const arr = await res.arrayBuffer();
          this.fireBuffer = await this.ctx.decodeAudioData(arr);
        }
      } catch {
        // sample is optional; the synth fallback is used
      }
      if (this.ctx.state === "suspended") await this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.applyVolume();
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyVolume();
  }

  private applyVolume(): void {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.03);
    }
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, gain: number, filterFreq: number, sweepTo: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, sweepTo), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  play(name: SfxName): void {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === "suspended") void this.ctx.resume();
    switch (name) {
      case "fire":
        if (this.fireBuffer && this.sfxGain) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.fireBuffer;
          src.playbackRate.value = 1.35 + Math.random() * 0.15;
          const g = this.ctx.createGain();
          g.gain.value = 0.34;
          src.connect(g);
          g.connect(this.sfxGain);
          src.start();
        } else {
          this.tone(220, 90, 0.09, "square", 0.12);
        }
        break;
      case "lock":
        this.tone(880, 1320, 0.16, "sine", 0.22);
        this.tone(1320, 1760, 0.1, "sine", 0.1, 0.08);
        break;
      case "lockLost":
        this.tone(330, 150, 0.24, "sawtooth", 0.12);
        break;
      case "hit":
        this.tone(1500, 700, 0.06, "triangle", 0.16);
        this.noise(0.08, 0.12, 3200, 900);
        break;
      case "explosion":
        this.noise(0.55, 0.5, 1400, 110);
        this.tone(120, 40, 0.45, "sawtooth", 0.22);
        break;
      case "hullHit":
        this.noise(0.35, 0.45, 700, 120);
        this.tone(95, 50, 0.3, "square", 0.2);
        break;
      case "wave":
        this.tone(440, 440, 0.12, "sine", 0.16);
        this.tone(660, 660, 0.12, "sine", 0.16, 0.11);
        this.tone(880, 880, 0.2, "sine", 0.18, 0.22);
        break;
      case "warning":
        this.tone(720, 720, 0.1, "square", 0.09);
        this.tone(560, 560, 0.1, "square", 0.09, 0.13);
        break;
      case "ui":
        this.tone(900, 1100, 0.05, "sine", 0.1);
        break;
    }
  }

  /** Low ambient pad for gameplay. Call after init. */
  startMusic(): void {
    if (!this.ctx || !this.musicGain || this.musicNodes.length > 0) return;
    const freqs = [55, 82.5, 110];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      osc.detune.value = (Math.random() - 0.5) * 8;
      const g = this.ctx.createGain();
      g.gain.value = 0.16;
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start();
      this.musicNodes.push(osc);
    }
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.07;
    lfo.connect(lfoGain);
    lfoGain.connect(this.musicGain.gain);
    lfo.start();
    this.musicLfo = lfo;
    this.musicGain.gain.setTargetAtTime(0.5, this.ctx.currentTime, 1.2);
  }

  stopMusic(): void {
    if (!this.ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    const nodes = this.musicNodes;
    const lfo = this.musicLfo;
    this.musicNodes = [];
    this.musicLfo = null;
    window.setTimeout(() => {
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // already stopped
        }
      });
      try {
        lfo?.stop();
      } catch {
        // ignore
      }
    }, 600);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopMusic();
    window.setTimeout(() => {
      try {
        void this.ctx?.close();
      } catch {
        // ignore
      }
      this.ctx = null;
    }, 700);
  }
}
