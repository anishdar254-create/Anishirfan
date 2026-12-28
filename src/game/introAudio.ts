/**
 * Original procedural cinematic soundtrack & sound design for the
 * GRAND ROBER AUTO KASHMIR startup sequence and main menu.
 * Uses pure Web Audio API synthesis (zero external assets, instant sync).
 */
export class IntroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private shimmerGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private santoorTimer: number | null = null;
  private muted = false;
  private initialized = false;
  private activeScene = 0;

  unlock(): boolean {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx.state === 'running';
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Deep cinematic sub-bass drone bed (D1 + D2 detuned warmth)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 115;
      droneFilter.Q.value = 1.6;

      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.0;
      droneFilter.connect(droneGain);
      droneGain.connect(master);

      const d1 = ctx.createOscillator();
      d1.type = 'sawtooth';
      d1.frequency.value = 36.71; // D1
      const d2 = ctx.createOscillator();
      d2.type = 'triangle';
      d2.frequency.value = 73.42; // D2
      d2.detune.value = 6;
      d1.connect(droneFilter);
      d2.connect(droneFilter);
      d1.start();
      d2.start();

      this.droneOsc1 = d1;
      this.droneOsc2 = d2;
      this.droneGain = droneGain;

      // Subtle atmospheric valley wind bed
      const bufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        ch[i] = last * 2.2;
      }
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilt = ctx.createBiquadFilter();
      windFilt.type = 'bandpass';
      windFilt.frequency.value = 380;
      windFilt.Q.value = 0.7;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilt);
      windFilt.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windGain = windGain;

      // Shimmer harmonic layer (golden glow cue)
      const shimOsc = ctx.createOscillator();
      shimOsc.type = 'sine';
      shimOsc.frequency.value = 293.66; // D4
      const shimGain = ctx.createGain();
      shimGain.gain.value = 0;
      shimOsc.connect(shimGain);
      shimGain.connect(master);
      shimOsc.start();
      this.shimmerGain = shimGain;

      this.initialized = true;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Trigger audio cues for startup scenes 1..5 */
  setScene(scene: 1 | 2 | 3 | 4 | 5) {
    if (this.activeScene === scene) return;
    this.activeScene = scene;
    this.stopSantoorLoop();
    if (!this.ctx || !this.initialized) return;
    const t = this.ctx.currentTime;

    if (scene === 1) {
      // Scene 1: Deep cinematic bass swell + subtle golden light shimmer
      this.droneGain?.gain.setTargetAtTime(0.45, t, 1.4);
      this.windGain?.gain.setTargetAtTime(0.06, t, 1.2);
      this.shimmerGain?.gain.setTargetAtTime(0.0, t, 0.5);
      // Golden shimmer fades in slowly around 1.2s
      this.shimmerGain?.gain.setValueAtTime(0.0, t + 0.8);
      this.shimmerGain?.gain.linearRampToValueAtTime(0.075, t + 3.6);
      this.playEmblemChime();
    } else if (scene === 2) {
      // Scene 2: Powerful metallic cinematic impact hit
      this.droneGain?.gain.setTargetAtTime(0.55, t, 0.3);
      this.shimmerGain?.gain.setTargetAtTime(0.04, t, 0.6);
      this.windGain?.gain.setTargetAtTime(0.08, t, 0.8);
      this.playLogoImpact();
    } else if (scene === 3) {
      // Scene 3: Kashmir Valley atmospheric drone + delicate santoor motif
      this.droneGain?.gain.setTargetAtTime(0.32, t, 0.9);
      this.shimmerGain?.gain.setTargetAtTime(0.035, t, 1.1);
      this.windGain?.gain.setTargetAtTime(0.14, t, 1.0);
      this.startSantoorLoop(1650);
    } else if (scene === 4) {
      // Scene 4: Deeper pulse building toward main menu
      this.droneGain?.gain.setTargetAtTime(0.38, t, 0.7);
      this.shimmerGain?.gain.setTargetAtTime(0.05, t, 0.8);
      this.windGain?.gain.setTargetAtTime(0.1, t, 0.9);
      this.startSantoorLoop(1280);
    } else if (scene === 5) {
      // Scene 5: Calm evocative looping valley menu soundtrack
      this.droneGain?.gain.setTargetAtTime(0.22, t, 1.5);
      this.shimmerGain?.gain.setTargetAtTime(0.028, t, 1.5);
      this.windGain?.gain.setTargetAtTime(0.1, t, 1.4);
      this.startSantoorLoop(2100);
    }
  }

  private playEmblemChime() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime + 1.1;
    [146.83, 220.0, 293.66].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = t + i * 0.22;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.07, start + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 3.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 3.3);
    });
  }

  private playLogoImpact() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Sub-bass boom drop
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.65);
    subG.gain.setValueAtTime(0.001, t);
    subG.gain.exponentialRampToValueAtTime(0.68, t + 0.025);
    subG.gain.exponentialRampToValueAtTime(0.0008, t + 2.4);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 2.5);

    // 2. Metallic brass fifth chord swell (D + A + D)
    [73.42, 110.0, 146.83, 220.0].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(180, t);
      filt.frequency.exponentialRampToValueAtTime(920, t + 0.14);
      filt.frequency.exponentialRampToValueAtTime(220, t + 2.6);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.exponentialRampToValueAtTime(0.085, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 3.0);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 3.1);
    });
  }

  private startSantoorLoop(intervalMs: number) {
    // Bhairav/Kashmiri modal palette anchored on D
    const scale = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33];
    let step = 0;
    const playNote = () => {
      if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const idx = [0, 2, 4, 3, 5, 4, 2, 1, 0, 4, 7, 5][step % 12];
      step += 1;
      const freq = scale[idx % scale.length];

      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      overtone.type = 'sine';
      overtone.frequency.value = freq * 2.003;
      const og = this.ctx.createGain();
      og.gain.value = 0.25;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.065, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);

      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + 2.3);
      overtone.stop(t + 2.3);
    };
    playNote();
    this.santoorTimer = window.setInterval(playNote, intervalMs);
  }

  private stopSantoorLoop() {
    if (this.santoorTimer !== null) {
      window.clearInterval(this.santoorTimer);
      this.santoorTimer = null;
    }
  }

  fadeOutAndStop(seconds = 1.0) {
    this.stopSantoorLoop();
    if (this.masterGain && this.ctx) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, t);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, t + seconds);
    }
    window.setTimeout(() => this.dispose(), Math.round(seconds * 1000) + 120);
  }

  dispose() {
    this.stopSantoorLoop();
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.ctx?.close();
    } catch {
      // Ignore already closed context
    }
    this.ctx = null;
    this.initialized = false;
  }
}
