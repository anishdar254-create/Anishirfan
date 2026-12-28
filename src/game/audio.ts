import type { VehicleDomain, VehicleKind, WeatherKind } from './types';

export class KashmirAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineSubGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private rotorOsc: OscillatorNode | null = null;
  private rotorGain: GainNode | null = null;
  private gondolaOsc: OscillatorNode | null = null;
  private gondolaGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private muted = false;
  private sfxVolume = 1.0;
  private musicVolume = 0.8;
  private initialized = false;
  private sirenPhase = 0;
  private thunderTimer = 7;
  private railClackTimer = 0;

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.35 * this.sfxVolume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Ambient wind/lake noise bed
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.025 * white) / 1.025;
        data[i] = last * 2.4;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      this.windFilter = filter;
      this.noiseBuf = noiseBuf;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;
      noise.connect(filter);
      filter.connect(windGain);
      windGain.connect(master);
      noise.start();
      this.windGain = windGain;

      // Subtle Kashmiri bazaar & street crowd murmur bed
      const crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = noiseBuf;
      crowdSrc.loop = true;
      const crowdFilt = ctx.createBiquadFilter();
      crowdFilt.type = 'bandpass';
      crowdFilt.frequency.value = 460;
      crowdFilt.Q.value = 1.4;
      const crowdGain = ctx.createGain();
      crowdGain.gain.value = 0;
      crowdSrc.connect(crowdFilt);
      crowdFilt.connect(crowdGain);
      crowdGain.connect(master);
      crowdSrc.start();
      this.crowdFilter = crowdFilt;
      this.crowdGain = crowdGain;

      // Engine primary + harmonic sub-oscillator
      const engOsc = ctx.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 55;
      const engSubOsc = ctx.createOscillator();
      engSubOsc.type = 'triangle';
      engSubOsc.frequency.value = 27.5;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 210;
      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      const engSubGain = ctx.createGain();
      engSubGain.gain.value = 0;
      engOsc.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      engSubOsc.connect(engSubGain);
      engSubGain.connect(master);
      engOsc.start();
      engSubOsc.start();
      this.engineOsc = engOsc;
      this.engineSubOsc = engSubOsc;
      this.engineSubGain = engSubGain;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Helicopter rotor pulse
      const rotOsc = ctx.createOscillator();
      rotOsc.type = 'triangle';
      rotOsc.frequency.value = 18;
      const rotGain = ctx.createGain();
      rotGain.gain.value = 0;
      rotOsc.connect(rotGain);
      rotGain.connect(master);
      rotOsc.start();
      this.rotorOsc = rotOsc;
      this.rotorGain = rotGain;

      // Police siren
      const sirOsc = ctx.createOscillator();
      sirOsc.type = 'sine';
      sirOsc.frequency.value = 660;
      const sirGain = ctx.createGain();
      sirGain.gain.value = 0;
      sirOsc.connect(sirGain);
      sirGain.connect(master);
      sirOsc.start();
      this.sirenOsc = sirOsc;
      this.sirenGain = sirGain;

      // Gondola cable pulley mechanical hum
      const gonOsc = ctx.createOscillator();
      gonOsc.type = 'sine';
      gonOsc.frequency.value = 92;
      const gonGain = ctx.createGain();
      gonGain.gain.value = 0;
      gonOsc.connect(gonGain);
      gonGain.connect(master);
      gonOsc.start();
      this.gondolaOsc = gonOsc;
      this.gondolaGain = gonGain;

      this.initialized = true;
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35 * this.sfxVolume, this.ctx.currentTime, 0.08);
    }
  }

  setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(0.35 * this.sfxVolume, this.ctx.currentTime, 0.06);
    }
  }

  setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  update(
    dt: number,
    domain: VehicleDomain | null,
    speedAbs: number,
    wantedLevel: number,
    policeDist: number,
    weather: WeatherKind,
    ridingGondola = false,
    altitudeFactor = 0,
    playerSirenActive = false,
    nearWater = false,
    ridingTrain = false,
    trainSpeedAbs = 0,
    crowdDensity = 0,
    vehicleKind: VehicleKind | null = null,
  ) {
    if (!this.ctx || !this.initialized) return;
    const t = this.ctx.currentTime;

    if (this.windGain) {
      const baseWind = weather === 'snow' ? 0.2 : weather === 'rain' ? 0.24 : weather === 'mist' ? 0.12 : 0.07;
      const waterBoost = nearWater && !ridingGondola ? 0.065 : 0;
      const targetWind =
        (baseWind + waterBoost + (ridingGondola ? 0.1 + altitudeFactor * 0.14 : altitudeFactor * 0.06)) *
        this.musicVolume;
      this.windGain.gain.setTargetAtTime(targetWind, t, 0.4);
    }

    if (this.windFilter) {
      const targetFreq = weather === 'rain' ? 560 : nearWater ? 480 + Math.sin(t * 0.9) * 90 : weather === 'snow' ? 280 : 340;
      this.windFilter.frequency.setTargetAtTime(targetFreq, t, 0.35);
    }

    if (this.crowdGain && this.crowdFilter) {
      const clampedCrowd = Math.max(0, Math.min(1, crowdDensity));
      const targetCrowd = (ridingGondola ? 0 : clampedCrowd * (domain ? 0.022 : 0.045)) * this.musicVolume;
      this.crowdGain.gain.setTargetAtTime(targetCrowd, t, 0.5);
      this.crowdFilter.frequency.setTargetAtTime(430 + Math.sin(t * 1.4) * 55, t, 0.4);
    }

    if (weather === 'rain' && !this.muted) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 11 + Math.random() * 14;
        this.playThunder();
      }
    } else {
      this.thunderTimer = Math.max(this.thunderTimer, 5);
    }

    if (ridingTrain && trainSpeedAbs > 1.2 && !this.muted) {
      const interval = Math.max(0.28, Math.min(1.1, 7.2 / Math.max(trainSpeedAbs, 2)));
      this.railClackTimer -= dt;
      if (this.railClackTimer <= 0) {
        this.railClackTimer = interval;
        this.playRailClack(Math.min(1, trainSpeedAbs / 20));
      }
    } else {
      this.railClackTimer = 0.25;
    }

    if (this.gondolaOsc && this.gondolaGain) {
      if (ridingGondola) {
        this.gondolaOsc.frequency.setTargetAtTime(84 + altitudeFactor * 26 + Math.sin(t * 2.2) * 4, t, 0.15);
        this.gondolaGain.gain.setTargetAtTime(0.055 * this.musicVolume, t, 0.25);
      } else {
        this.gondolaGain.gain.setTargetAtTime(0, t, 0.25);
      }
    }

    if (this.engineOsc && this.engineGain) {
      if (domain === 'land') {
        const isDiesel =
          vehicleKind === 'tata_407' ||
          vehicleKind === 'tata_709' ||
          vehicleKind === 'ashok_leyland' ||
          vehicleKind === 'old_tata_bus' ||
          vehicleKind === 'ashok_leyland_bus' ||
          vehicleKind === 'truck' ||
          vehicleKind === 'bus' ||
          vehicleKind === 'school_bus';

        if (isDiesel) {
          // Low fundamental diesel chug (34..76 Hz) + sub-harmonic rumble
          const freq = 34 + Math.min(46, speedAbs * 2.3);
          this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
          this.engineSubOsc?.frequency.setTargetAtTime(freq * 0.52, t, 0.08);
          if (this.engineFilter) {
            this.engineFilter.frequency.setTargetAtTime(140 + Math.min(180, speedAbs * 6.5), t, 0.08);
          }
          this.engineGain.gain.setTargetAtTime(0.082 + Math.min(0.085, speedAbs * 0.0035), t, 0.1);
          this.engineSubGain?.gain.setTargetAtTime(0.048 + Math.min(0.04, speedAbs * 0.002), t, 0.1);
        } else {
          const freq = 48 + Math.min(140, speedAbs * 3.8);
          this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
          this.engineSubOsc?.frequency.setTargetAtTime(freq * 0.5, t, 0.08);
          if (this.engineFilter) {
            this.engineFilter.frequency.setTargetAtTime(210 + speedAbs * 8.5, t, 0.08);
          }
          this.engineGain.gain.setTargetAtTime(0.065 + Math.min(0.08, speedAbs * 0.0028), t, 0.1);
          this.engineSubGain?.gain.setTargetAtTime(0.032 + Math.min(0.025, speedAbs * 0.0012), t, 0.1);
        }
      } else if (domain === 'water' && speedAbs > 0.5) {
        const freq = 42 + Math.min(95, speedAbs * 2.5);
        this.engineOsc.frequency.setTargetAtTime(freq, t, 0.1);
        if (this.engineFilter) this.engineFilter.frequency.setTargetAtTime(220, t, 0.1);
        this.engineGain.gain.setTargetAtTime(speedAbs > 10 ? 0.06 : 0.025, t, 0.15);
        this.engineSubGain?.gain.setTargetAtTime(0, t, 0.15);
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.15);
        this.engineSubGain?.gain.setTargetAtTime(0, t, 0.15);
      }
    }

    if (this.rotorOsc && this.rotorGain) {
      if (domain === 'air') {
        this.rotorOsc.frequency.setTargetAtTime(16 + Math.min(12, speedAbs * 0.25), t, 0.1);
        this.rotorGain.gain.setTargetAtTime(0.11, t, 0.15);
      } else {
        this.rotorGain.gain.setTargetAtTime(0, t, 0.2);
      }
    }

    if (this.sirenOsc && this.sirenGain) {
      const chaseSiren = wantedLevel > 0 && policeDist < 120;
      if (chaseSiren || playerSirenActive) {
        this.sirenPhase += dt * (playerSirenActive ? 2.8 : 2.4);
        const hiLo = Math.sin(this.sirenPhase * Math.PI) > 0 ? 790 : 565;
        const vol = playerSirenActive ? 0.075 : Math.max(0, 1 - policeDist / 120) * 0.06;
        this.sirenOsc.frequency.setTargetAtTime(hiLo, t, 0.04);
        this.sirenGain.gain.setTargetAtTime(vol, t, 0.09);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.15);
      }
    }
  }

  private playThunder() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(135, t);
      filt.frequency.exponentialRampToValueAtTime(48, t + 2.4);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.28, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start(t);
      src.stop(t + 2.9);
    } catch {
      // Ignore transient Web Audio errors
    }
  }

  playHorn() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.value = 340;
    osc2.frequency.value = 428;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
    gain.gain.setValueAtTime(0.12, t + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.38);
    osc2.stop(t + 0.38);
  }

  playTruckHorn() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      // Authentic dual-tone Indian truck air-horn blast (E4 329.6 Hz + A4 440 Hz + Sub 164.8 Hz)
      [164.81, 329.63, 440.0].forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        filt.type = 'lowpass';
        filt.frequency.value = 1100;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.08 : 0.11, t + 0.05);
        gain.gain.setValueAtTime(idx === 0 ? 0.08 : 0.11, t + 0.42);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    } catch {
      // ignore
    }
  }

  playAirBrakeHiss() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1400, t);
      filt.frequency.exponentialRampToValueAtTime(580, t + 0.35);
      filt.Q.setValueAtTime(2.2, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.4);
    } catch {
      // ignore
    }
  }

  playChime(kind: 'success' | 'heal' | 'enter' | 'alert' = 'success') {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes =
      kind === 'success'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'heal'
          ? [392, 493.88, 587.33]
          : kind === 'alert'
            ? [440, 349.23]
            : [240, 320];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = t + i * 0.09;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  playTrainHorn() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      // Classic Indian Railways dual-tone chord (311 Hz + 392 Hz)
      [311.13, 392.0].forEach((freq) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        filt.type = 'lowpass';
        filt.frequency.value = 920;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.085, t + 0.08);
        gain.gain.setValueAtTime(0.085, t + 0.65);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.95);
      });
    } catch {
      // ignore transient audio error
    }
  }

  playStationChime() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      [659.25, 523.25, 659.25, 783.99].forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const s = t + i * 0.16;
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.exponentialRampToValueAtTime(0.095, s + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, s + 0.42);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(s);
        osc.stop(s + 0.45);
      });
    } catch {
      // ignore
    }
  }

  playDoorLatch(open: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(open ? 190 : 120, t);
      osc.frequency.exponentialRampToValueAtTime(open ? 95 : 58, t + 0.09);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    } catch {
      // ignore
    }
  }

  playAzan(volumeScale = 1) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      // Respectful Hijaz maqam cadence (D4, Eb4, F#4, G4, A4) with soft formant filtering & courtyard echo
      const phrases: Array<[number, number, number]> = [
        [0.0, 293.66, 0.9],   // D4
        [0.95, 369.99, 1.15], // F#4
        [2.15, 392.0, 1.3],   // G4
        [3.5, 369.99, 0.9],   // F#4
        [4.45, 311.13, 1.05], // Eb4
        [5.55, 293.66, 1.5],  // D4
        [7.2, 440.0, 1.2],    // A4
        [8.45, 392.0, 1.0],   // G4
        [9.5, 369.99, 1.1],   // F#4
        [10.65, 311.13, 0.9], // Eb4
        [11.6, 293.66, 1.9],  // D4 rest
      ];
      phrases.forEach(([offset, freq, dur]) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const formant = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t + offset);
        // Gentle expressive vibrato
        osc.frequency.linearRampToValueAtTime(freq * 1.012, t + offset + dur * 0.55);
        osc.frequency.linearRampToValueAtTime(freq, t + offset + dur);
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, t + offset);
        formant.type = 'bandpass';
        formant.frequency.value = 680;
        formant.Q.value = 2.6;
        const peak = 0.085 * Math.max(0.25, Math.min(1.1, volumeScale));
        gain.gain.setValueAtTime(0.001, t + offset);
        gain.gain.exponentialRampToValueAtTime(peak, t + offset + 0.16);
        gain.gain.setValueAtTime(peak * 0.85, t + offset + dur * 0.72);
        gain.gain.exponentialRampToValueAtTime(0.001, t + offset + dur + 0.28);
        osc.connect(formant);
        overtone.connect(formant);
        formant.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t + offset);
        overtone.start(t + offset);
        osc.stop(t + offset + dur + 0.32);
        overtone.stop(t + offset + dur + 0.32);
      });
    } catch {
      // ignore
    }
  }

  private playRailClack(volScale: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      [0, 0.11].forEach((offset) => {
        if (!this.ctx || !this.masterGain || !this.noiseBuf) return;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 185;
        const gain = this.ctx.createGain();
        const s = t + offset;
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.exponentialRampToValueAtTime(0.08 * volScale, s + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, s + 0.085);
        src.connect(filt);
        filt.connect(gain);
        gain.connect(this.masterGain);
        src.start(s);
        src.stop(s + 0.095);
      });
    } catch {
      // ignore
    }
  }

  dispose() {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
