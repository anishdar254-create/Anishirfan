import {
  KOSHUR_VOICE_PROFILES,
  getLineUrdu,
  type KoshurLine,
  type NpcVoicePersona,
} from './koshurDialogue';

export interface ActiveSpeech {
  npcIdx: number;
  speakerId?: string;
  line: KoshurLine;
  urdu: string;
  persona: NpcVoicePersona;
  speakerName: string;
  speakerRole: string;
  startedAt: number;
  endsAt: number;
  hasAudio: boolean;
  audioActive: boolean;
}

/**
 * Client-side NPC & Reporter voice engine playing Gemini TTS WAV clips from /api/npc/speak,
 * with decoded AudioBuffer caching, transient 429 cooldown, natural Indian-accented
 * browser SpeechSynthesis fallback when needed, 3D distance attenuation, and AnalyserNode lip-sync.
 */
export class NpcVoiceManager {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private inFlight = new Map<string, Promise<AudioBuffer | null>>();
  private muted = false;
  private currentNpcIdx = -1;
  private currentSpeakerId = '';
  private currentEndsAt = 0;
  private currentHasAudio = false;
  private currentSpeechSynthActive = false;
  private apiUnavailable = false;
  private apiCooldownUntil = 0;
  private lastErrorToast: ((msg: string) => void) | null = null;
  private reportedError = false;
  private requestSeq = 0;
  private cachedSynthVoice: SpeechSynthesisVoice | null = null;

  setErrorHandler(cb: (msg: string) => void) {
    this.lastErrorToast = cb;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.92;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      gain.connect(analyser);
      analyser.connect(ctx.destination);
      this.ctx = ctx;
      this.gainNode = gain;
      this.analyser = analyser;
      this.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } catch {
      // Ignore restricted AudioContext environments
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
      this.currentSpeechSynthActive = false;
    }
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(muted ? 0 : 0.92, this.ctx.currentTime, 0.06);
    }
  }

  stop() {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.currentHasAudio = false;
    this.currentSpeechSynthActive = false;
  }

  updateDistanceGain(distanceMeters: number) {
    if (!this.gainNode || !this.ctx) return;
    if (this.muted) {
      this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const vol = Math.max(0.08, Math.min(1.0, 1 - Math.max(0, distanceMeters - 3.5) / 22)) * 0.95;
    this.gainNode.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.08);
  }

  /** Returns normalized mouth openness 0..1 synced to the active voice waveform */
  getMouthLevel(nowSec: number): number {
    if (nowSec >= this.currentEndsAt) return 0;
    if (this.currentHasAudio && this.analyser && this.dataArray && !this.muted) {
      this.analyser.getByteTimeDomainData(this.dataArray);
      let sum = 0;
      for (let i = 0; i < this.dataArray.length; i++) {
        const v = (this.dataArray[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / this.dataArray.length);
      return Math.min(1, Math.max(0, (rms - 0.014) * 8.8));
    }
    // Natural syllable cadence while audio buffers, speechSynthesis plays, or muted
    const amp = this.currentSpeechSynthActive ? 0.72 : 0.56;
    return Math.max(0, Math.sin(nowSec * 14.5) * amp + Math.sin(nowSec * 9.1) * 0.28 + 0.16);
  }

  getActiveNpcIdx(): number {
    return this.currentNpcIdx;
  }

  getActiveSpeakerId(): string {
    return this.currentSpeakerId;
  }

  isSpeaking(nowSec: number): boolean {
    return nowSec < this.currentEndsAt;
  }

  private pickNativeVoice(persona: NpcVoicePersona): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return this.cachedSynthVoice;
    const wantsFemale =
      persona === 'woman' || persona === 'reporter_female' || persona === 'family';
    const matchesFemale = (v: SpeechSynthesisVoice) =>
      /female|lekha|kalpana|heera|veena|aditi|saira|uzma|raveena/i.test(v.name);
    const preferred =
      voices.find((v) => /ur|hi/i.test(v.lang) && (wantsFemale ? matchesFemale(v) : !matchesFemale(v))) ||
      voices.find((v) => /ur|hi/i.test(v.lang)) ||
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => v.default) ||
      voices[0];
    this.cachedSynthVoice = preferred ?? null;
    return this.cachedSynthVoice;
  }

  private speakFallbackSynth(
    text: string,
    persona: NpcVoicePersona,
    playbackJitter: number,
    distanceMeters: number,
    seq: number,
  ) {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (seq !== this.requestSeq || this.currentHasAudio) return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      const voice = this.pickNativeVoice(persona);
      if (voice) utt.voice = voice;
      utt.lang = voice?.lang || 'ur-IN';
      const isFemale = persona === 'woman' || persona === 'reporter_female' || persona === 'family';
      const isElder = persona === 'elder';
      const isChild = persona === 'child' || persona === 'student';
      const basePitch = isFemale ? 1.14 : isChild ? 1.24 : isElder ? 0.84 : 0.96;
      utt.pitch = Math.max(0.75, Math.min(1.4, basePitch + playbackJitter * 0.45));
      utt.rate = Math.max(0.84, Math.min(1.16, KOSHUR_VOICE_PROFILES[persona].playbackRateBase + playbackJitter));
      utt.volume = Math.max(0.15, Math.min(0.92, 1 - Math.max(0, distanceMeters - 3) / 22));
      utt.onstart = () => {
        if (seq === this.requestSeq) this.currentSpeechSynthActive = true;
      };
      utt.onend = () => {
        if (seq === this.requestSeq) this.currentSpeechSynthActive = false;
      };
      utt.onerror = () => {
        if (seq === this.requestSeq) this.currentSpeechSynthActive = false;
      };
      this.currentSpeechSynthActive = true;
      window.speechSynthesis.speak(utt);
    } catch {
      this.currentSpeechSynthActive = false;
    }
  }

  async speakLine(
    npcIdx: number,
    line: KoshurLine,
    persona: NpcVoicePersona,
    speakerName: string,
    playbackJitter: number,
    nowSec: number,
    opts?: { speakerId?: string; distanceMeters?: number },
  ): Promise<ActiveSpeech> {
    this.unlock();
    const profile = KOSHUR_VOICE_PROFILES[persona];
    const estimatedDur = Math.max(2.7, Math.min(6.4, 1.5 + line.koshur.length * 0.086));
    const seq = ++this.requestSeq;
    const distanceMeters = opts?.distanceMeters ?? 5;
    const speakerId = opts?.speakerId ?? `npc_${npcIdx}`;

    this.stop();
    this.currentNpcIdx = npcIdx;
    this.currentSpeakerId = speakerId;
    this.currentEndsAt = nowSec + estimatedDur;
    this.currentHasAudio = false;

    const speech: ActiveSpeech = {
      npcIdx,
      speakerId,
      line,
      urdu: getLineUrdu(line),
      persona,
      speakerName,
      speakerRole: profile.label,
      startedAt: nowSec,
      endsAt: this.currentEndsAt,
      hasAudio: false,
      audioActive: false,
    };

    if (this.muted) {
      return speech;
    }

    const spokenText = line.spoken || line.koshur;
    const key = `${profile.geminiVoice}|${persona}|${spokenText}`;

    const playDecoded = (buf: AudioBuffer) => {
      if (seq !== this.requestSeq || !this.ctx || !this.gainNode || this.muted) return;
      this.stop();
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const rate = Math.max(0.84, Math.min(1.22, profile.playbackRateBase + playbackJitter));
      src.playbackRate.value = rate;
      src.connect(this.gainNode);
      const actualDur = buf.duration / rate;
      this.currentEndsAt = Math.max(this.currentEndsAt, nowSec + actualDur + 0.15);
      speech.endsAt = this.currentEndsAt;
      speech.hasAudio = true;
      speech.audioActive = true;
      this.currentHasAudio = true;
      this.activeSource = src;
      src.onended = () => {
        if (this.activeSource === src) {
          this.activeSource = null;
          this.currentHasAudio = false;
        }
      };
      src.start();
    };

    const cached = this.bufferCache.get(key);
    if (cached && this.ctx && this.gainNode) {
      playDecoded(cached);
      return speech;
    }

    const nowMs = Date.now();
    if (this.apiUnavailable || nowMs < this.apiCooldownUntil || !this.ctx || !this.gainNode) {
      speech.audioActive = true;
      this.speakFallbackSynth(spokenText, persona, playbackJitter, distanceMeters, seq);
      return speech;
    }

    // Fetch synthesized Kashmiri WAV from server-side Gemini 3.8 TTS route
    const fetchPromise =
      this.inFlight.get(key) ??
      (async () => {
        try {
          const resp = await fetch('/api/npc/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              koshur: spokenText,
              voice: profile.geminiVoice,
              style: profile.style,
            }),
          });
          if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            const errMsg = typeof errJson?.error === 'string' ? errJson.error : `Voice error ${resp.status}`;
            if (resp.status === 503 || resp.status === 403) {
              this.apiUnavailable = true;
            } else if (resp.status === 429) {
              this.apiCooldownUntil = Date.now() + 20000;
            }
            if (!this.reportedError && this.lastErrorToast) {
              this.reportedError = true;
              this.lastErrorToast(`Using local Kashmir voice fallback (${errMsg}).`);
            }
            return null;
          }
          const data = await resp.json();
          if (!data?.audioBase64 || !this.ctx) return null;
          const bin = atob(data.audioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const decoded = await this.ctx.decodeAudioData(bytes.buffer.slice(0));
          if (this.bufferCache.size > 72) {
            const first = this.bufferCache.keys().next().value;
            if (first) this.bufferCache.delete(first);
          }
          this.bufferCache.set(key, decoded);
          return decoded;
        } catch {
          return null;
        } finally {
          this.inFlight.delete(key);
        }
      })();

    this.inFlight.set(key, fetchPromise);
    fetchPromise.then((buf) => {
      if (seq !== this.requestSeq) return;
      if (buf) {
        playDecoded(buf);
      } else {
        speech.audioActive = true;
        this.speakFallbackSynth(spokenText, persona, playbackJitter, distanceMeters, seq);
      }
    });

    return speech;
  }

  dispose() {
    this.stop();
    try {
      this.ctx?.close();
    } catch {
      // Ignore close errors
    }
    this.ctx = null;
    this.gainNode = null;
    this.analyser = null;
    this.bufferCache.clear();
  }
}

