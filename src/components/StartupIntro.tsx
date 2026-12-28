import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { IntroAudioEngine } from '../game/introAudio';
import type { IntroShotId } from '../game/KashmirEngine';

export const INTRO_SEEN_KEY = 'gra_kashmir_intro_seen_v1';

interface StartupIntroProps {
  onShotChange: (shot: IntroShotId | null) => void;
  onComplete: () => void;
}

interface TimelineShot {
  id: IntroShotId;
  scene: 3 | 4;
  startSec: number;
  endSec: number;
  eyebrow: string;
  title: string;
}

const SHOT_TIMELINE: TimelineShot[] = [
  { id: 'mountains', scene: 3, startSec: 10.0, endSec: 13.8, eyebrow: 'HIMALAYAN PEAKS', title: 'Snow-Crowned Apharwat' },
  { id: 'dal_lake', scene: 3, startSec: 13.8, endSec: 17.6, eyebrow: 'SRINAGAR WATERFRONT', title: 'Dal Lake & Shikaras' },
  { id: 'lal_chowk', scene: 3, startSec: 17.6, endSec: 21.4, eyebrow: 'HEART OF THE CITY', title: 'Lal Chowk · Ghanta Ghar' },
  { id: 'gondola', scene: 3, startSec: 21.4, endSec: 25.2, eyebrow: 'GULMARG CABLEWAY', title: 'Gondola Above the Pines' },
  { id: 'village', scene: 3, startSec: 25.2, endSec: 29.0, eyebrow: 'KASHMIR VALLEY', title: 'Villages, Fields & Morning Mist' },
  { id: 'hero', scene: 4, startSec: 29.0, endSec: 32.8, eyebrow: 'PROTAGONIST', title: 'Black Woollen Pheran · Kani Shawl' },
  { id: 'traffic', scene: 4, startSec: 32.8, endSec: 36.8, eyebrow: 'LIVING OPEN WORLD', title: 'Traffic, Patrols & Locals' },
];

const TOTAL_INTRO_SEC = 37.2;

export function StartupIntro({ onShotChange, onComplete }: StartupIntroProps) {
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const [audioStarted, setAudioStarted] = useState(false);
  const audioRef = useRef<IntroAudioEngine | null>(null);
  const lastShotRef = useRef<IntroShotId | null>(null);
  const finishedRef = useRef(false);

  const finishIntro = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      localStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore restricted storage
    }
    audioRef.current?.fadeOutAndStop(0.6);
    onShotChange('menu_bg');
    onComplete();
  };

  useEffect(() => {
    const audio = new IntroAudioEngine();
    audioRef.current = audio;
    const unlocked = audio.unlock();
    if (unlocked) {
      setAudioStarted(true);
      audio.setScene(1);
    }

    const startTime = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      if (finishedRef.current) return;
      const t = (now - startTime) / 1000;
      setElapsed(t);

      // Keep audio scene cues synchronized
      if (t < 4.8) audio.setScene(1);
      else if (t < 10.0) audio.setScene(2);
      else if (t < 29.0) audio.setScene(3);
      else audio.setScene(4);

      // Sync 3D camera director shots cleanly
      let nextShot: IntroShotId | null = 'dal_lake';
      if (t >= 10.0) {
        const hit = SHOT_TIMELINE.find((s) => t >= s.startSec && t < s.endSec);
        nextShot = hit ? hit.id : 'menu_bg';
      }
      if (nextShot !== lastShotRef.current) {
        lastShotRef.current = nextShot;
        onShotChange(nextShot);
      }

      if (t >= TOTAL_INTRO_SEC) {
        finishIntro();
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      audio.dispose();
    };
  }, []);

  const handleUnlockAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    setAudioStarted(true);
    audio.setScene(elapsed < 4.8 ? 1 : elapsed < 10 ? 2 : elapsed < 29 ? 3 : 4);
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
    setAudioStarted(true);
  };

  // Derive smooth scene opacities
  const scene1Opacity =
    elapsed < 4.2 ? 1 : Math.max(0, 1 - (elapsed - 4.2) / 0.65);
  const emblemOpacity =
    elapsed < 1.1
      ? 0
      : elapsed < 2.6
        ? (elapsed - 1.1) / 1.5
        : elapsed < 4.1
          ? 1
          : Math.max(0, 1 - (elapsed - 4.1) / 0.65);

  const scene2Opacity =
    elapsed < 4.7
      ? 0
      : elapsed < 5.5
        ? (elapsed - 4.7) / 0.8
        : elapsed < 9.1
          ? 1
          : Math.max(0, 1 - (elapsed - 9.1) / 0.9);
  const logoZoom = 0.91 + Math.min(1, Math.max(0, (elapsed - 4.7) / 5.2)) * 0.17;
  const flashOpacity =
    elapsed >= 4.85 && elapsed < 5.75
      ? Math.max(0, 1 - (elapsed - 4.85) / 0.9) * 0.55
      : 0;

  const activeShot = SHOT_TIMELINE.find((s) => elapsed >= s.startSec && elapsed < s.endSec) ?? null;
  const shotFade = activeShot
    ? Math.min(
        1,
        Math.min((elapsed - activeShot.startSec) / 0.55, (activeShot.endSec - elapsed) / 0.55),
      )
    : 0;
  const letterboxAlpha = elapsed >= 9.6 && elapsed < 36.8 ? 1 : 0;
  const worldBlackVeil =
    elapsed < 9.4
      ? 1
      : elapsed < 10.2
        ? Math.max(0, 1 - (elapsed - 9.4) / 0.8)
        : elapsed > 36.2
          ? Math.min(1, (elapsed - 36.2) / 0.9) * 0.72
          : 0;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden select-none"
      onPointerDown={() => {
        if (!audioStarted) handleUnlockAudio();
      }}
    >
      {/* Dynamic dark fade veil seamlessly bridging black scenes into the live 3D Kashmir world */}
      <div
        className="pointer-events-none fixed inset-0 bg-black transition-opacity duration-300"
        style={{ opacity: worldBlackVeil }}
      />

      {/* Cinematic Widescreen Letterbox Bars (Scenes 3 & 4) */}
      <div
        className="pointer-events-none fixed top-0 right-0 left-0 bg-black transition-all duration-700"
        style={{ height: letterboxAlpha ? '7.5dvh' : '0dvh' }}
      />
      <div
        className="pointer-events-none fixed right-0 bottom-0 left-0 bg-black transition-all duration-700"
        style={{ height: letterboxAlpha ? '7.5dvh' : '0dvh' }}
      />

      {/* SCENE 1 — BLACK SCREEN & MYSTERIOUS GOLDEN STUDIO EMBLEM */}
      {elapsed < 5.0 && (
        <div
          className="pointer-events-none fixed inset-0 flex flex-col items-center justify-center bg-black"
          style={{ opacity: scene1Opacity }}
        >
          {/* Expanding subtle golden volumetric light */}
          <div
            className="absolute h-[520px] w-[520px] rounded-full blur-3xl transition-transform"
            style={{
              background:
                'radial-gradient(circle, rgba(217,164,65,0.28) 0%, rgba(168,112,24,0.12) 42%, rgba(0,0,0,0) 72%)',
              transform: `scale(${0.45 + Math.min(1.1, elapsed / 4.2)})`,
              opacity: Math.min(1, elapsed / 1.8),
            }}
          />

          <div
            className="relative flex flex-col items-center"
            style={{ opacity: emblemOpacity, transform: `scale(${0.94 + emblemOpacity * 0.06})` }}
          >
            {/* Original Chinar-Mountain Geometric Studio Emblem */}
            <svg width="112" height="112" viewBox="0 0 120 120" fill="none" className="drop-shadow-[0_0_24px_rgba(217,164,65,0.45)]">
              <defs>
                <linearGradient id="studioGold" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef3c7" />
                  <stop offset="38%" stopColor="#d9a441" />
                  <stop offset="72%" stopColor="#92641a" />
                  <stop offset="100%" stopColor="#fde68a" />
                </linearGradient>
              </defs>
              <polygon points="60,8 108,60 60,112 12,60" stroke="url(#studioGold)" strokeWidth="2.4" fill="rgba(16,12,6,0.9)" />
              <polygon points="60,18 98,60 60,102 22,60" stroke="url(#studioGold)" strokeWidth="0.9" opacity="0.65" />
              {/* Stylized Himalayan peaks inside crest */}
              <path d="M28 74 L47 46 L59 63 L73 41 L92 74 Z" stroke="url(#studioGold)" strokeWidth="2" fill="rgba(217,164,65,0.12)" />
              <path d="M47 46 L51 54 L43 54 Z" fill="url(#studioGold)" opacity="0.85" />
              <path d="M73 41 L78 51 L68 51 Z" fill="url(#studioGold)" opacity="0.85" />
              {/* Star / Chinar crown accent */}
              <circle cx="60" cy="27" r="2.6" fill="url(#studioGold)" />
              <line x1="36" y1="81" x2="84" y2="81" stroke="url(#studioGold)" strokeWidth="1.2" opacity="0.7" />
            </svg>
            <div className="mt-5 text-[11px] font-semibold tracking-[0.42em] text-amber-200/85 uppercase">
              Anish Irfan Dar Studios
            </div>
            <div className="mt-1.5 text-[9px] font-medium tracking-[0.34em] text-slate-500 uppercase">
              Presents
            </div>
          </div>
        </div>
      )}

      {/* SCENE 2 — METALLIC 3D LOGO REVEAL WITH CAMERA PUSH-IN */}
      {elapsed >= 4.5 && elapsed < 10.2 && (
        <div
          className="pointer-events-none fixed inset-0 flex items-center justify-center bg-[#040609]"
          style={{ opacity: scene2Opacity }}
        >
          {/* Ambient golden backlight */}
          <div
            className="absolute h-[480px] w-[820px] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(ellipse, rgba(217,164,65,0.22) 0%, rgba(120,76,18,0.08) 48%, rgba(0,0,0,0) 76%)',
            }}
          />

          {/* Metallic Impact Bloom Flash */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              opacity: flashOpacity,
              background:
                'radial-gradient(circle, rgba(255,244,204,0.95) 0%, rgba(217,164,65,0.35) 35%, rgba(0,0,0,0) 70%)',
            }}
          />

          <div
            className="relative flex flex-col items-center px-6 text-center"
            style={{
              transform: `perspective(900px) scale(${logoZoom}) rotateX(${(1 - Math.min(1, (elapsed - 4.7) / 4.5)) * 7}deg)`,
            }}
          >
            <div className="mb-3 h-[1px] w-32 bg-gradient-to-r from-transparent via-amber-400/75 to-transparent" />
            <div
              className="font-display text-lg font-bold tracking-[0.34em] uppercase sm:text-2xl md:text-3xl"
              style={{
                background: 'linear-gradient(180deg, #f8fafc 0%, #cbd5e1 44%, #64748b 54%, #e2e8f0 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 4px 14px rgba(0,0,0,0.9))',
              }}
            >
              GRAND ROBER AUTO
            </div>
            <h1
              className="font-display mt-1 text-5xl font-black tracking-[0.16em] uppercase sm:text-7xl md:text-8xl"
              style={{
                background:
                  'linear-gradient(180deg, #fef9c3 0%, #f5c65b 26%, #b47719 52%, #fde68a 74%, #925e10 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter:
                  'drop-shadow(0 2px 0 #5c3906) drop-shadow(0 5px 0 #3a2203) drop-shadow(0 16px 32px rgba(0,0,0,0.92))',
              }}
            >
              KASHMIR
            </h1>
            <div className="mt-3 h-[1px] w-48 bg-gradient-to-r from-transparent via-amber-300/80 to-transparent" />
            <div className="mt-3 text-[10px] font-medium tracking-[0.42em] text-amber-100/65 uppercase">
              The Open World Valley Experience
            </div>
          </div>
        </div>
      )}

      {/* SCENES 3 & 4 — MINIMAL GOLDEN CINEMATIC TITLE PLATE */}
      {activeShot && (
        <div
          className="pointer-events-none fixed bottom-[11dvh] left-6 z-10 sm:left-12"
          style={{ opacity: shotFade, transform: `translateY(${(1 - shotFade) * 10}px)` }}
        >
          <div className="text-[10px] font-semibold tracking-[0.34em] text-amber-300/90 uppercase drop-shadow">
            {activeShot.eyebrow}
          </div>
          <div className="font-display mt-1 text-xl font-bold tracking-[0.1em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] sm:text-3xl">
            {activeShot.title}
          </div>
          <div className="mt-2 h-[2px] w-16 bg-gradient-to-r from-amber-400 to-transparent" />
        </div>
      )}

      {/* TOP-RIGHT SOUND TOGGLE */}
      <button
        onClick={toggleMute}
        className="fixed top-4 right-4 z-20 flex items-center gap-1.5 rounded border border-white/20 bg-black/78 px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-slate-200 uppercase transition hover:border-amber-400/70 hover:text-amber-200"
        title="Toggle intro soundtrack"
      >
        {muted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300" />}
        <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
      </button>

      {/* BOTTOM-RIGHT SKIP INTRO BUTTON (always accessible) */}
      <button
        onClick={finishIntro}
        className="fixed right-5 bottom-4 z-20 rounded border border-amber-300/45 bg-black/85 px-4 py-2 text-[11px] font-semibold tracking-[0.22em] text-amber-100 uppercase transition hover:border-amber-300 hover:bg-amber-600/90 hover:text-white"
      >
        Skip Intro
      </button>
    </div>
  );
}
