import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  CloudRain,
  CloudSnow,
  Compass,
  Flag,
  Flower2,
  Gamepad2,
  Globe,
  KeyRound,
  Leaf,
  LogOut,
  Map as MapIcon,
  Maximize,
  Minimize,
  Moon,
  Mountain,
  Settings,
  Shirt,
  Smartphone,
  Snowflake,
  Sprout,
  Star,
  Sun,
  Ticket,
  TrainFront,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { KashmirEngine, type VirtualInput } from './game/KashmirEngine';
import { DEFAULT_CONTROL_LAYOUT, DEFAULT_CUSTOMIZATION, type HudSnapshot, type WeatherKind } from './game/types';
import { Minimap, type MapRenderMode } from './components/Minimap';
import { FullMapModal } from './components/FullMapModal';
import { BagModal, GarageModal, HotelModal, MissionsModal, SettingsModal, ShopModal, WardrobeModal } from './components/GameModals';
import { TouchControls } from './components/TouchControls';
import { SatelliteCinematic } from './components/SatelliteCinematic';
import { INTRO_SEEN_KEY, StartupIntro } from './components/StartupIntro';
import { HeroAvatar } from './components/HeroAvatar';
import { IntroAudioEngine } from './game/introAudio';

const INITIAL_HUD: HudSnapshot = {
  started: false,
  playerX: 12.4,
  playerY: 5.9,
  playerZ: 172.6,
  playerYaw: Math.PI,
  speedKmh: 0,
  health: 100,
  stamina: 100,
  cash: 2500,
  wantedLevel: 0,
  wantedCooldown: 0,
  inWater: false,
  isSitting: false,
  isCrouching: false,
  isAiming: false,
  graphicsQuality: 'high',
  shadowQuality: 'medium',
  targetFps: 60,
  autoQuality: true,
  renderDistance: 820,
  controlSensitivity: 1.0,
  joystickSensitivity: 1.0,
  cameraSensitivity: 1.0,
  soundVolume: 1.0,
  musicVolume: 0.8,
  controlLayout: { ...DEFAULT_CONTROL_LAYOUT },
  steeringMode: 'buttons',
  reverseGear: false,
  npcCount: 150,
  currentLocation: 'Mir Heritage Kashmiri House',
  currentSubtitle: 'Floor 2 · Mir Heritage Home',
  vehicleKind: null,
  vehicleName: null,
  vehicleDomain: null,
  vehicleHealth: 100,
  cameraMode: 'chase',
  timeOfDay: 9.5,
  weather: 'clear',
  season: 'summer',
  autoWeather: true,
  autoTime: true,
  muted: false,
  englishSubtitles: true,
  activeDialogue: null,
  promptText: null,
  promptAction: null,
  promptTargetId: null,
  sirensActive: false,
  gpsTarget: null,
  gondolaRide: null,
  gondolaPhase1Pass: false,
  gondolaPhase2Pass: false,
  trainTicket: null,
  trainRide: null,
  interview: null,
  inventory: {},
  hotelBooking: null,
  insideBuildingName: 'Mir Heritage Kashmiri House',
  activeSport: null,
  activeMission: null,
  completedMissions: [],
  ownedVehicles: ['sumo', 'kashmir_taxi', 'bike', 'auto', 'shikara'],
  toast: null,
  minimapEntities: [],
  hasSavedGame: false,
  customization: DEFAULT_CUSTOMIZATION,
  bustedNotice: false,
};

function formatClock(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KashmirEngine | null>(null);
  const handleVirtualInput = useCallback((p: Partial<VirtualInput>) => {
    engineRef.current?.setVirtualInput(p);
  }, []);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [modal, setModal] = useState<'garage' | 'wardrobe' | 'map' | 'missions' | 'settings' | 'shop' | 'hotel' | 'bag' | 'phone' | null>(null);
  const [customizeControls, setCustomizeControls] = useState(false);
  const [mapMode, setMapMode] = useState<MapRenderMode>('satellite');
  const [showCinematic, setShowCinematic] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [showTouch, setShowTouch] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return localStorage.getItem(INTRO_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [menuExited, setMenuExited] = useState(false);
  const [menuMuted, setMenuMuted] = useState(false);
  const menuAudioRef = useRef<IntroAudioEngine | null>(null);

  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
        const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        orient?.lock?.('landscape')?.catch(() => {});
      } else {
        const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> };
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      }
    } catch {
      // Gracefully keep edge-to-edge viewport mode when fullscreen is restricted by iframe
    }
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new KashmirEngine(
      el,
      (snap) => setHud(snap),
      (m) => setModal(m),
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(showCinematic || modal === 'settings');
  }, [showCinematic, modal]);

  // Atmospheric valley music loop on Scene 5 Main Menu (stops smoothly when PLAY starts)
  useEffect(() => {
    if (!showIntro && !hud.started && !menuExited) {
      engineRef.current?.setIntroShot('menu_bg');
      const mAudio = new IntroAudioEngine();
      menuAudioRef.current = mAudio;
      mAudio.setMuted(menuMuted);
      if (mAudio.unlock()) mAudio.setScene(5);
      return () => {
        mAudio.dispose();
        menuAudioRef.current = null;
      };
    }
  }, [showIntro, hud.started, menuExited]);

  const handleStartPlay = (loadSaved = false) => {
    menuAudioRef.current?.fadeOutAndStop(0.7);
    menuAudioRef.current = null;
    engineRef.current?.setIntroShot(null);
    engineRef.current?.startGame(loadSaved);
  };

  const handleToggleMenuAudio = () => {
    const next = !menuMuted;
    setMenuMuted(next);
    if (!menuAudioRef.current) {
      const mAudio = new IntroAudioEngine();
      menuAudioRef.current = mAudio;
      mAudio.unlock();
      mAudio.setScene(5);
    } else {
      menuAudioRef.current.unlock();
      menuAudioRef.current.setScene(5);
    }
    menuAudioRef.current.setMuted(next);
  };

  const cycleWeather = () => {
    const order: WeatherKind[] = ['clear', 'mist', 'rain', 'snow'];
    const idx = order.indexOf(hud.weather);
    engineRef.current?.setWeather(order[(idx + 1) % order.length]);
  };

  const WeatherIcon =
    hud.weather === 'snow' ? CloudSnow : hud.weather === 'rain' ? CloudRain : hud.weather === 'mist' ? Wind : Sun;

  const SeasonIcon =
    hud.season === 'spring'
      ? Sprout
      : hud.season === 'summer'
        ? Flower2
        : hud.season === 'winter'
          ? Snowflake
          : Leaf;

  return (
    <div className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#0b1117]">
      {/* Dedicated Isolated Full-Screen Edge-to-Edge WebGL Viewport */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* SCENES 1–4: AAA ROCKSTAR-INSPIRED STARTUP ANIMATION */}
      {showIntro && !hud.started && (
        <StartupIntro
          onShotChange={(shot) => engineRef.current?.setIntroShot(shot)}
          onComplete={() => setShowIntro(false)}
        />
      )}

      {/* EXIT STANDBY SCREEN (graceful iframe-safe exit) */}
      {menuExited && !hud.started && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black px-6 text-center">
          <div className="font-display text-2xl font-bold tracking-[0.26em] text-amber-200 uppercase sm:text-4xl">
            Grand Rober Auto Kashmir
          </div>
          <p className="mt-2 text-xs tracking-[0.24em] text-slate-500 uppercase">
            Created by Anish Irfan Dar
          </p>
          <button
            onClick={() => setMenuExited(false)}
            className="mt-8 rounded border border-amber-400/55 bg-amber-600/20 px-8 py-3 text-xs font-semibold tracking-[0.28em] text-amber-100 uppercase transition hover:bg-amber-600 hover:text-white"
          >
            Return to Menu
          </button>
        </div>
      )}

      {/* SCENE 5 — FULL-SCREEN AAA MAIN MENU OVER LIVE SNOWY KASHMIR VALLEY */}
      {!showIntro && !hud.started && !menuExited && (
        <div
          className="fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-r from-[#04070c]/82 via-[#04070c]/32 to-transparent p-6 sm:p-12"
          onPointerDown={() => {
            if (menuAudioRef.current && !menuMuted) {
              menuAudioRef.current.unlock();
              menuAudioRef.current.setScene(5);
            }
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.28em] text-amber-200/90 uppercase drop-shadow">
              Srinagar · Dal Lake · Gulmarg · Baramulla
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleMenuAudio}
                className="flex items-center gap-1.5 rounded border border-white/20 bg-black/75 px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-slate-200 uppercase transition hover:border-amber-300 hover:text-amber-200"
                title="Toggle menu soundtrack"
              >
                {menuMuted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300" />}
                <span className="hidden sm:inline">{menuMuted ? 'Muted' : 'Music'}</span>
              </button>
              <button
                onClick={toggleFullscreen}
                className="flex items-center gap-1.5 rounded border border-white/20 bg-black/75 px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-slate-200 uppercase transition hover:border-amber-300 hover:text-amber-200"
                title="Toggle True Full-Screen"
              >
                {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Full Screen'}</span>
              </button>
            </div>
          </div>

          <div className="max-w-lg">
            <div
              className="font-display text-sm font-bold tracking-[0.36em] uppercase sm:text-lg"
              style={{
                background: 'linear-gradient(180deg, #f8fafc 0%, #cbd5e1 55%, #94a3b8 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              GRAND ROBER AUTO
            </div>
            <h1
              className="font-display mt-0.5 text-5xl font-black tracking-[0.14em] uppercase sm:text-7xl"
              style={{
                background: 'linear-gradient(180deg, #fef9c3 0%, #f5c65b 30%, #b47719 56%, #fde68a 78%, #925e10 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 3px 0 #4a2d05) drop-shadow(0 12px 24px rgba(0,0,0,0.85))',
              }}
            >
              KASHMIR
            </h1>
            <p className="mt-1.5 text-[11px] font-semibold tracking-[0.22em] text-amber-300/95 uppercase drop-shadow">
              Created by Anish Irfan Dar
            </p>

            {/* Exact 5 AAA Main Menu Actions */}
            <nav className="mt-8 flex w-60 flex-col gap-2">
              <button
                onClick={() => handleStartPlay(hud.hasSavedGame)}
                className="group flex items-center justify-between rounded border border-amber-300/80 bg-gradient-to-r from-amber-600/90 to-amber-700/80 px-5 py-3 text-left text-sm font-bold tracking-[0.26em] text-white uppercase shadow-xl transition hover:from-amber-500 hover:to-amber-600 active:scale-[0.98]"
              >
                <span>PLAY</span>
                <span className="text-xs opacity-75 transition group-hover:translate-x-0.5">→</span>
              </button>
              <button
                onClick={() => setModal('settings')}
                className="rounded border border-white/15 bg-black/75 px-5 py-2.5 text-left text-xs font-semibold tracking-[0.26em] text-slate-100 uppercase transition hover:border-amber-400/70 hover:bg-white/10 hover:text-amber-200"
              >
                SETTINGS
              </button>
              <button
                onClick={() => setModal('garage')}
                className="rounded border border-white/15 bg-black/75 px-5 py-2.5 text-left text-xs font-semibold tracking-[0.26em] text-slate-100 uppercase transition hover:border-amber-400/70 hover:bg-white/10 hover:text-amber-200"
              >
                GARAGE
              </button>
              <button
                onClick={() => setModal('map')}
                className="rounded border border-white/15 bg-black/75 px-5 py-2.5 text-left text-xs font-semibold tracking-[0.26em] text-slate-100 uppercase transition hover:border-amber-400/70 hover:bg-white/10 hover:text-amber-200"
              >
                MAP
              </button>
              <button
                onClick={() => {
                  menuAudioRef.current?.fadeOutAndStop(0.5);
                  setMenuExited(true);
                }}
                className="rounded border border-white/12 bg-black/70 px-5 py-2.5 text-left text-xs font-semibold tracking-[0.26em] text-slate-300 uppercase transition hover:border-red-400/60 hover:bg-red-950/60 hover:text-red-200"
              >
                EXIT
              </button>
            </nav>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-[10px] font-medium tracking-[0.2em] text-slate-300/80 uppercase">
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem(INTRO_SEEN_KEY);
                  } catch {
                    // ignore
                  }
                  menuAudioRef.current?.fadeOutAndStop(0.3);
                  setShowIntro(true);
                }}
                className="underline decoration-amber-400/45 underline-offset-4 transition hover:text-amber-200"
              >
                Replay Intro
              </button>
              <button
                onClick={() => setShowCinematic(true)}
                className="underline decoration-emerald-400/45 underline-offset-4 transition hover:text-emerald-200"
              >
                3D Valley Fly-In
              </button>
              {hud.hasSavedGame && (
                <button
                  onClick={() => handleStartPlay(false)}
                  className="underline decoration-white/30 underline-offset-4 transition hover:text-white"
                >
                  New Game
                </button>
              )}
            </div>
            <span className="text-[10px] tracking-[0.24em] text-slate-400/75 uppercase">
              Open World Edition
            </span>
          </div>
        </div>
      )}

      {/* ACTIVE MOBILE OPEN-WORLD HUD */}
      {hud.started && (
        <>
          {/* TOP-LEFT: Circular GPS Minimap + Health & Stamina Bars */}
          <div className="fixed top-3 left-3 z-20 flex flex-col items-center gap-1.5 sm:top-4 sm:left-4">
            <Minimap
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              playerYaw={hud.playerYaw}
              entities={hud.minimapEntities}
              mode={mapMode}
              season={hud.season}
              onClick={() => setModal('map')}
            />
            <div className="flex w-[124px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b1117]/88 p-1 shadow-lg sm:w-[152px]">
              <button
                onClick={() => setModal('wardrobe')}
                className="shrink-0 overflow-hidden rounded-full ring-1 ring-amber-400/70 transition hover:ring-amber-300"
                title="Main Character & Outfit"
                aria-label="Open character wardrobe"
              >
                <HeroAvatar variant="face" className="h-8 w-8 rounded-full sm:h-9 sm:w-9" />
              </button>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="relative h-2.5 overflow-hidden rounded-full bg-[#0b1117]/95 ring-1 ring-white/20">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${hud.health}%` }} />
                  <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold text-white drop-shadow">
                    HP {hud.health}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#0b1117]/95 ring-1 ring-white/15">
                  <div className="h-full bg-sky-400 transition-all" style={{ width: `${hud.stamina}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* TOP-CENTER: Location Name, Real-Time Clock & Season Display */}
          <div className="pointer-events-none fixed top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-4">
            <div className="flex flex-col items-center rounded-xl border border-white/20 bg-[#0b1117]/82 px-4 py-1.5 shadow-xl">
              <div className="flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-display text-xs font-semibold tracking-wider text-white sm:text-sm">
                  {hud.currentLocation}
                </span>
              </div>
              {hud.insideBuildingName && (
                <div className="mt-0.5 max-w-[230px] truncate text-[10px] font-semibold text-emerald-300">
                  Inside: {hud.insideBuildingName}
                </div>
              )}
              <div className="mt-0.5 flex items-center gap-2 font-mono-num text-[10px] text-slate-200">
                <span>{formatClock(hud.timeOfDay)}</span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="flex items-center gap-1 capitalize text-amber-200">
                  <SeasonIcon className="h-3 w-3" />
                  {hud.season}
                </span>
              </div>
            </div>

            {hud.gpsTarget && !modal && (
              <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-sky-400/60 bg-[#0b1117]/94 px-3 py-1 text-[11px] font-semibold text-sky-100 shadow-lg">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                <span>GPS: {hud.gpsTarget.label}</span>
                <span className="font-mono text-sky-300">{hud.gpsTarget.distance} m</span>
                <button
                  onClick={() => engineRef.current?.setGpsTarget(null)}
                  className="ml-0.5 rounded px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Clear GPS waypoint"
                >
                  ✕
                </button>
              </div>
            )}

            {hud.activeMission && (
              <div className="pointer-events-auto max-w-[260px] rounded-lg border border-amber-400/50 bg-[#0b1117]/88 px-3 py-1.5 text-center shadow-lg">
                <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-amber-300">
                  <span className="truncate">{hud.activeMission.title}</span>
                  {hud.activeMission.timeLeft >= 0 && (
                    <span className="font-mono-num text-white">{hud.activeMission.timeLeft}s</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-200">
                  {hud.activeMission.stepLabel} ({hud.activeMission.distance}m)
                </div>
              </div>
            )}

            {hud.bustedNotice && (
              <div className="rounded-lg border border-red-400/60 bg-red-950/90 px-4 py-1.5 text-xs font-semibold tracking-wider text-red-100 shadow-xl">
                Busted · Fine Paid
              </div>
            )}
            {hud.toast && (
              <div
                className={`max-w-[280px] rounded-lg border px-3.5 py-1.5 text-center text-[11px] font-medium shadow-lg ${
                  hud.toast.tone === 'success'
                    ? 'border-emerald-400/50 bg-[#0d1f19]/92 text-emerald-100'
                    : hud.toast.tone === 'warning'
                      ? 'border-amber-400/60 bg-[#25180c]/92 text-amber-100'
                      : 'border-white/15 bg-[#0b1117]/90 text-slate-100'
                }`}
              >
                {hud.toast.text}
              </div>
            )}
          </div>

          {/* TOP-RIGHT: ₹ Cash Counter, Wanted Stars & Settings/Pause Button */}
          <div className="fixed top-3 right-3 z-20 flex flex-col items-end gap-1.5 sm:top-4 sm:right-4">
            <div className="flex items-center gap-2">
              <div className="pointer-events-none rounded-lg border border-white/20 bg-[#0b1117]/84 px-3 py-1.5 shadow-lg">
                <span className="font-mono-num text-sm font-bold text-emerald-400 sm:text-base">
                  ₹{hud.cash.toLocaleString('en-IN')}
                </span>
              </div>
              <button
                onClick={toggleFullscreen}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0b1117]/85 text-slate-200 shadow-lg transition hover:border-amber-400 hover:text-amber-300"
                aria-label="Toggle Full Screen"
                title={isFullscreen ? 'Exit Full Screen' : 'True Full Screen'}
              >
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </button>
              <button
                onClick={() => setModal('settings')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0b1117]/85 text-slate-200 shadow-lg transition hover:border-amber-400 hover:text-amber-300"
                aria-label="Settings and Pause"
                title="Settings & Pause"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>

            <div className="pointer-events-none flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#0b1117]/82 px-2 py-1 shadow-md">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                    s <= hud.wantedLevel ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                  }`}
                />
              ))}
            </div>

            {hud.hotelBooking && (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-[#0b1117]/84 px-2.5 py-1 text-[10px] font-semibold text-amber-200 shadow-md">
                <KeyRound className="h-3 w-3 text-amber-400" />
                <span>Rm {hud.hotelBooking.roomNumber}</span>
                <span className="font-mono-num text-emerald-300">{hud.hotelBooking.keyCode}</span>
              </div>
            )}

            {/* Subtle speed readout badge when driving or moving */}
            {(hud.vehicleName || hud.speedKmh > 0) && (
              <div className="pointer-events-none rounded-lg border border-white/15 bg-[#0b1117]/82 px-2.5 py-1 text-right shadow-md">
                <div className="flex items-baseline justify-end gap-1">
                  <span className="font-mono-num text-lg font-bold text-white">{hud.speedKmh}</span>
                  <span className="text-[9px] text-slate-400">km/h</span>
                </div>
                <div className="text-[10px] font-medium text-amber-300">
                  {hud.vehicleName
                    ? `${hud.vehicleName}${hud.vehicleDomain === 'air' ? ` · ${Math.round(hud.playerY)}m` : ''}`
                    : hud.inWater
                      ? 'Swimming'
                      : hud.customization.name}
                </div>
              </div>
            )}
          </div>

          {/* Aim Reticle when Aim Mode is Active */}
          {hud.isAiming && !hud.vehicleName && !modal && (
            <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
              <div className="relative h-6 w-6">
                <span className="absolute top-1/2 left-0 h-0.5 w-2 -translate-y-1/2 bg-white/90" />
                <span className="absolute top-1/2 right-0 h-0.5 w-2 -translate-y-1/2 bg-white/90" />
                <span className="absolute top-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-white/90" />
                <span className="absolute bottom-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-white/90" />
              </div>
            </div>
          )}

          {/* Gulmarg Gondola Live Ride Telemetry Card */}
          {hud.gondolaRide && !modal && (
            <div className="fixed bottom-20 left-1/2 z-20 w-[min(92vw,370px)] -translate-x-1/2 rounded-xl border border-white/20 bg-[#0b1117]/95 p-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      hud.gondolaRide.cabinColor === 'red' ? 'bg-red-500 ring-2 ring-red-300/40' : 'bg-yellow-400 ring-2 ring-yellow-200/40'
                    }`}
                  />
                  <span className="font-display text-xs font-semibold tracking-wide text-white">
                    Phase {hud.gondolaRide.phase} · {hud.gondolaRide.originName} → {hud.gondolaRide.destinationName}
                  </span>
                </div>
                <span className="font-mono-num flex items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[11px] font-bold text-sky-200">
                  <Mountain className="h-3 w-3" />
                  {hud.gondolaRide.altitudeM.toLocaleString('en-IN')} m
                </span>
              </div>

              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-sky-300 transition-all"
                  style={{ width: `${Math.round(hud.gondolaRide.progress * 100)}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-300">
                <div className="flex items-center gap-3 font-mono-num">
                  <span>{hud.gondolaRide.speedMs.toFixed(1)} m/s</span>
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3 text-slate-400" />
                    {hud.gondolaRide.passengerCount} aboard
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => engineRef.current?.cycleCameraMode()}
                    className="flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-white/20"
                  >
                    <Camera className="h-3 w-3" />
                    View
                  </button>
                  <button
                    onClick={() => engineRef.current?.exitGondola()}
                    className="flex items-center gap-1 rounded-md border border-red-400/50 bg-red-600/80 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-red-500"
                  >
                    <LogOut className="h-3 w-3" />
                    Exit
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Nowgam Railway Live Train Ride Telemetry Card */}
          {hud.trainRide && !modal && (
            <div className="fixed bottom-20 left-1/2 z-20 w-[min(94vw,410px)] -translate-x-1/2 rounded-xl border border-amber-400/55 bg-[#0b1117]/95 p-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <TrainFront className="h-4 w-4 shrink-0 text-amber-400" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-xs font-semibold tracking-wide text-white">
                      {hud.trainRide.trainName}
                    </div>
                    <div className="truncate text-[10px] text-amber-200/90">
                      {hud.trainRide.routeLabel} · Platform {hud.trainRide.platform} · Coach {hud.trainRide.coachNumber}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num shrink-0 rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                  {hud.trainRide.speedKmh} km/h
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-300">
                <span className="truncate text-emerald-300">{hud.trainRide.statusText}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => engineRef.current?.cycleCameraMode()}
                    className="flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-white/20"
                  >
                    <Camera className="h-3 w-3" />
                    View (C)
                  </button>
                  <button
                    onClick={() => engineRef.current?.exitTrain()}
                    className="flex items-center gap-1 rounded-md border border-red-400/50 bg-red-600/80 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-red-500"
                  >
                    <LogOut className="h-3 w-3" />
                    Exit Train (E)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live Sports Match Scoreboard Bar (Football, Cricket, Basketball) */}
          {hud.activeSport && !hud.gondolaRide && !hud.trainRide && !modal && (
            <div className="fixed bottom-20 left-1/2 z-20 flex w-[min(94vw,460px)] -translate-x-1/2 flex-col gap-2 rounded-xl border border-cyan-400/60 bg-[#0b1117]/95 p-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-cyan-200">{hud.activeSport.venueName}</span>
                <span className="font-mono-num rounded bg-cyan-500/20 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                  {hud.activeSport.timeOrBallsLeft}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-xl font-bold text-white">
                    {hud.activeSport.playerScore}
                  </span>
                  <span className="text-xs text-slate-400">
                    {hud.activeSport.sport === 'cricket'
                      ? `/ Target ${hud.activeSport.opponentScore}`
                      : `vs ${hud.activeSport.opponentScore}`}
                  </span>
                </div>
                <span className="truncate text-[11px] text-amber-200">{hud.activeSport.statusText}</span>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => engineRef.current?.triggerSportAction()}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow transition hover:bg-emerald-500"
                >
                  {hud.activeSport.actionHint} (J / E)
                </button>
                <button
                  onClick={() => engineRef.current?.stopSportMatch()}
                  className="rounded-lg border border-red-400/50 bg-red-600/80 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-red-500"
                >
                  Exit Match
                </button>
              </div>
            </div>
          )}

          {/* Gulmarg Gondola Station Ticket & Boarding Bar */}
          {!hud.gondolaRide && hud.promptAction === 'gondola' && hud.promptTargetId && !modal && (
            <div className="fixed bottom-20 left-1/2 z-20 flex w-[min(94vw,430px)] -translate-x-1/2 flex-col gap-2 rounded-xl border border-amber-400/60 bg-[#0b1117]/96 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-200">
                <span className="flex items-center gap-1.5">
                  <Ticket className="h-3.5 w-3.5 text-amber-400" />
                  {hud.promptTargetId === 'gondola_base'
                    ? 'Gulmarg Gondola Base (2,650 m)'
                    : hud.promptTargetId === 'gondola_kongdoori'
                      ? 'Kongdoori Mid-Station (3,080 m)'
                      : 'Apharwat Peak Summit (3,980 m)'}
                </span>
                <span className="text-[10px] font-medium text-emerald-300">
                  {hud.gondolaPhase1Pass && hud.gondolaPhase2Pass
                    ? 'Full Pass'
                    : hud.gondolaPhase1Pass
                      ? 'Phase 1 Pass'
                      : hud.gondolaPhase2Pass
                        ? 'Phase 2 Pass'
                        : 'No Ticket'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {hud.promptTargetId === 'gondola_base' && (
                  <>
                    {!hud.gondolaPhase1Pass && (
                      <button
                        onClick={() => engineRef.current?.buyGondolaTicket(1)}
                        className="rounded-lg border border-amber-400/50 bg-amber-600/85 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-amber-500"
                      >
                        Buy Phase 1 · ₹740
                      </button>
                    )}
                    {(!hud.gondolaPhase1Pass || !hud.gondolaPhase2Pass) && (
                      <button
                        onClick={() => engineRef.current?.buyGondolaTicket('combo')}
                        className="rounded-lg border border-sky-400/50 bg-sky-700/85 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-sky-600"
                      >
                        Full Summit Pass · ₹{((hud.gondolaPhase1Pass ? 0 : 740) + (hud.gondolaPhase2Pass ? 0 : 950)).toLocaleString('en-IN')}
                      </button>
                    )}
                    {hud.gondolaPhase1Pass && (
                      <button
                        onClick={() => engineRef.current?.boardGondola(1, 'up')}
                        className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow transition hover:bg-emerald-500"
                      >
                        Board Cabin → Kongdoori
                      </button>
                    )}
                  </>
                )}
                {hud.promptTargetId === 'gondola_kongdoori' && (
                  <>
                    <button
                      onClick={() => engineRef.current?.boardGondola(1, 'down')}
                      className="rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
                    >
                      Ride Down → Gulmarg
                    </button>
                    {!hud.gondolaPhase2Pass ? (
                      <button
                        onClick={() => engineRef.current?.buyGondolaTicket(2)}
                        className="rounded-lg border border-amber-400/50 bg-amber-600/85 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-amber-500"
                      >
                        Buy Phase 2 · ₹950
                      </button>
                    ) : (
                      <button
                        onClick={() => engineRef.current?.boardGondola(2, 'up')}
                        className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow transition hover:bg-emerald-500"
                      >
                        Board Phase 2 → Apharwat Peak
                      </button>
                    )}
                  </>
                )}
                {hud.promptTargetId === 'gondola_apharwat' && (
                  <button
                    onClick={() => engineRef.current?.boardGondola(2, 'down')}
                    className="rounded-lg bg-emerald-600 px-4 py-1.5 text-[11px] font-semibold text-white shadow transition hover:bg-emerald-500"
                  >
                    Board Down → Kongdoori
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Nowgam Railway Station Ticket Counter Quick Bar */}
          {!hud.trainRide && !hud.gondolaRide && hud.promptAction === 'ticket' && !modal && (
            <div className="fixed bottom-20 left-1/2 z-20 flex w-[min(94vw,430px)] -translate-x-1/2 flex-col gap-2 rounded-xl border border-amber-400/60 bg-[#0b1117]/95 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-200">
                <span className="flex items-center gap-1.5">
                  <TrainFront className="h-3.5 w-3.5 text-amber-400" />
                  Nowgam Railway Ticket Counter
                </span>
                <span className="text-[10px] font-medium text-emerald-300">
                  {hud.trainTicket ? `Ticket: ${hud.trainTicket}` : 'Select Destination'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  onClick={() => engineRef.current?.buyTrainTicket('Budgam', 40)}
                  className="rounded-lg border border-amber-400/50 bg-amber-600/85 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-amber-500"
                >
                  Budgam · ₹40
                </button>
                <button
                  onClick={() => engineRef.current?.buyTrainTicket('Baramulla', 90)}
                  className="rounded-lg border border-sky-400/50 bg-sky-700/85 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-sky-600"
                >
                  Baramulla · ₹90
                </button>
                <button
                  onClick={() => engineRef.current?.buyTrainTicket('Banihal', 120)}
                  className="rounded-lg border border-emerald-400/50 bg-emerald-700/85 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-600"
                >
                  Banihal · ₹120
                </button>
              </div>
            </div>
          )}

          {/* Quick Police Siren Toggle inside any J&K Police Vehicle */}
          {hud.vehicleKind && hud.vehicleKind.startsWith('police') && !modal && (
            <button
              onClick={() => engineRef.current?.triggerHorn()}
              className={`fixed right-4 top-28 z-20 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold shadow-lg transition ${
                hud.sirensActive
                  ? 'animate-pulse border-red-400 bg-gradient-to-r from-red-700/90 to-blue-700/90 text-white'
                  : 'border-white/25 bg-[#0b1117]/90 text-slate-200 hover:bg-white/10'
              }`}
            >
              {hud.sirensActive ? 'SIREN ON (H)' : 'SIREN OFF (H)'}
            </button>
          )}

          {/* Kashmiri / Urdu / Hindi Live NPC Dialogue Subtitle Card */}
          {hud.activeDialogue && !modal && (
            <div className="fixed bottom-32 left-1/2 z-20 w-[min(92vw,420px)] -translate-x-1/2 rounded-xl border border-amber-400/45 bg-[#0b1117]/95 px-4 py-2.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
                    <span className={`w-0.5 rounded-full bg-amber-400 ${hud.activeDialogue.audioActive ? 'h-3 animate-pulse' : 'h-1.5'}`} />
                    <span className={`w-0.5 rounded-full bg-amber-300 ${hud.activeDialogue.audioActive ? 'h-2 animate-pulse' : 'h-2.5'}`} />
                    <span className={`w-0.5 rounded-full bg-amber-400 ${hud.activeDialogue.audioActive ? 'h-3 animate-pulse' : 'h-1'}`} />
                  </span>
                  <span className="truncate text-[11px] font-semibold tracking-wide text-amber-300">
                    {hud.activeDialogue.speakerName}
                  </span>
                  <span className="shrink-0 text-[10px] text-slate-400">
                    · {hud.activeDialogue.speakerRole}
                  </span>
                  {hud.activeDialogue.language && (
                    <span className="shrink-0 rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200">
                      {hud.activeDialogue.language}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => engineRef.current?.toggleEnglishSubtitles()}
                  title="Toggle English subtitles"
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider transition ${
                    hud.englishSubtitles
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-slate-400 hover:text-white'
                  }`}
                >
                  EN {hud.englishSubtitles ? 'ON' : 'OFF'}
                </button>
              </div>
              <p className="mt-1 text-sm font-semibold text-white">
                &ldquo;{hud.activeDialogue.koshur}&rdquo;
              </p>
              {hud.englishSubtitles && (
                <p className="mt-0.5 text-[11px] text-slate-300 italic">
                  {hud.activeDialogue.english}
                </p>
              )}
            </div>
          )}

          {/* Contextual Interaction Prompt */}
          {hud.promptText && !hud.gondolaRide && !hud.trainRide && hud.promptAction !== 'gondola' && hud.promptAction !== 'ticket' && !modal && (
            <button
              onClick={() => engineRef.current?.triggerInteract()}
              className={`fixed ${showTouch ? (dockOpen ? 'bottom-[205px] sm:bottom-24' : 'bottom-[175px] sm:bottom-16') : 'bottom-20'} left-1/2 z-20 max-w-[88vw] -translate-x-1/2 truncate rounded-lg border border-amber-400/75 bg-[#0b1117]/92 px-4 py-2 text-xs font-semibold text-amber-200 shadow-xl transition hover:bg-amber-600 hover:text-white`}
            >
              {hud.promptText}
            </button>
          )}

          {/* Compact Collapsible Bottom Quick-Dock */}
          <div className="fixed bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
            <button
              onClick={() => setDockOpen((v) => !v)}
              className="mb-1 flex items-center gap-1 rounded-md border border-white/15 bg-[#0b1117]/85 px-2.5 py-0.5 text-[9px] font-medium text-slate-300 hover:text-white"
            >
              {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              {dockOpen ? 'Hide' : 'Menu'}
            </button>

            {dockOpen && (
              <div className="flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/15 bg-[#0b1117]/88 p-1 shadow-2xl">
                <button onClick={() => setModal('phone')} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-white/10" title="Mobile Phone">
                  <Smartphone className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Phone</span>
                </button>
                <button onClick={() => setModal('map')} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10" title="Map (M)">
                  <MapIcon className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Map</span>
                </button>
                <button onClick={() => setModal('missions')} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10" title="Missions">
                  <Flag className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Missions</span>
                </button>
                <button onClick={() => setModal('garage')} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10" title="Garage (G)">
                  <Car className="h-3.5 w-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Garage</span>
                </button>
                <button onClick={() => setModal('wardrobe')} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10" title="Shop & Outfit (P)">
                  <Shirt className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Outfit</span>
                </button>
                <button onClick={() => setModal('bag')} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10" title="Travel Bag & Items">
                  <Backpack className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden sm:inline">Bag</span>
                  {Object.values(hud.inventory).reduce((a, b) => a + b, 0) > 0 && (
                    <span className="font-mono-num rounded bg-amber-600/80 px-1 text-[9px] font-bold text-white">
                      {Object.values(hud.inventory).reduce((a, b) => a + b, 0)}
                    </span>
                  )}
                </button>
                <button onClick={() => engineRef.current?.cycleCameraMode()} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10" title="Camera (C)">
                  <Camera className="h-3.5 w-3.5 text-slate-300" />
                </button>
                <button onClick={() => engineRef.current?.setTimeOfDay((hud.timeOfDay + 5) % 24)} className="flex items-center rounded-lg px-2 py-1.5 text-slate-200 hover:bg-white/10" title="Cycle Time">
                  {hud.timeOfDay >= 6 && hud.timeOfDay < 18.5 ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-indigo-300" />}
                </button>
                <button onClick={cycleWeather} className="flex items-center rounded-lg px-2 py-1.5 text-slate-200 hover:bg-white/10" title="Weather">
                  <WeatherIcon className="h-3.5 w-3.5 text-sky-300" />
                </button>
                <button onClick={() => engineRef.current?.cycleSeason()} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] capitalize text-slate-200 hover:bg-white/10" title="Cycle 4 Seasons">
                  <SeasonIcon className="h-3.5 w-3.5 text-emerald-300" />
                </button>
                <button onClick={() => setShowCinematic(true)} className="flex items-center rounded-lg px-2 py-1.5 text-emerald-300 hover:bg-white/10" title="Kunzer–Tangmarg Fly-In">
                  <Globe className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => engineRef.current?.toggleMute()} className="flex items-center rounded-lg px-2 py-1.5 text-slate-200 hover:bg-white/10" aria-label="Toggle audio">
                  {hud.muted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5 text-slate-300" />}
                </button>
                <button
                  onClick={() => setShowTouch((v) => !v)}
                  className={`flex items-center rounded-lg px-2 py-1.5 hover:bg-white/10 ${showTouch ? 'text-amber-300' : 'text-slate-300'}`}
                  title="Toggle Mobile Joystick & Buttons"
                  aria-label="Toggle touch controls"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Mobile Touch Joystick & Indian Bikes Driving 3D Action Buttons */}
          <TouchControls
            visible={showTouch && !modal}
            dockOpen={dockOpen}
            vehicleDomain={hud.vehicleDomain}
            cameraMode={hud.cameraMode}
            steeringMode={hud.steeringMode ?? 'buttons'}
            reverseGear={hud.reverseGear ?? false}
            isSitting={hud.isSitting}
            isCrouching={hud.isCrouching}
            doorsOpen={hud.doorsOpen}
            windowsOpen={hud.windowsOpen}
            hazardOn={hud.hazardOn}
            headlightMode={hud.headlightMode}
            indicatorMode={hud.indicatorMode}
            controlLayout={hud.controlLayout}
            customizeMode={customizeControls}
            onInput={handleVirtualInput}
            onInteract={() => engineRef.current?.triggerInteract()}
            onEnterVehicle={() => engineRef.current?.triggerEnterExit()}
            onAttack={() => engineRef.current?.triggerAttack()}
            onSitToggle={() => engineRef.current?.toggleSit()}
            onToggleCrouch={() => engineRef.current?.toggleCrouch()}
            onToggleFirstPerson={() => engineRef.current?.toggleFirstPersonCamera()}
            onToggleReverseGear={() => engineRef.current?.toggleReverseGear()}
            onHorn={() => engineRef.current?.triggerHorn()}
            onToggleDoors={() => engineRef.current?.toggleVehicleDoors()}
            onToggleWindows={() => engineRef.current?.toggleVehicleWindows()}
            onToggleHazard={() => engineRef.current?.toggleVehicleHazard()}
            onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
            onToggleIndicator={(side) => engineRef.current?.toggleIndicator(side)}
            onOpenPhone={() => setModal('phone')}
            onUpdateLayout={(layout) => engineRef.current?.setControlLayout(layout)}
            onSaveLayout={() => engineRef.current?.saveControlSettings()}
            onExitCustomize={() => setCustomizeControls(false)}
          />
        </>
      )}

      {/* Modals */}
      {modal === 'map' && (
        <FullMapModal
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          entities={hud.minimapEntities}
          mode={mapMode}
          season={hud.season}
          onModeChange={setMapMode}
          onFastTravel={(id) => engineRef.current?.fastTravel(id)}
          onSetGps={(id) => engineRef.current?.setGpsTarget(id)}
          onLaunchCinematic={() => setShowCinematic(true)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'phone' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4" onClick={() => setModal(null)}>
          <div
            className="w-full max-w-[300px] overflow-hidden rounded-[2rem] border-[3px] border-slate-700 bg-[#0b1117] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 pt-4 pb-2.5 text-[11px] font-mono-num text-slate-300">
              <span>{formatClock(hud.timeOfDay)}</span>
              <div className="h-1.5 w-12 rounded-full bg-slate-700" />
              <span className="text-amber-300">₹{hud.cash.toLocaleString()}</span>
            </div>
            <div className="px-4 pt-3 pb-2">
              <div className="text-xs font-semibold text-white">{hud.currentLocation}</div>
              <div className="text-[11px] capitalize text-slate-400">{hud.season} · {hud.weather}</div>
            </div>
            <div className="grid grid-cols-3 gap-2.5 px-4 py-3">
              {[
                { label: 'Map', icon: MapIcon, color: 'text-amber-400', action: () => setModal('map') },
                { label: 'Missions', icon: Flag, color: 'text-rose-400', action: () => setModal('missions') },
                { label: 'Garage', icon: Car, color: 'text-sky-400', action: () => setModal('garage') },
                { label: 'Clothes', icon: Shirt, color: 'text-emerald-400', action: () => setModal('wardrobe') },
                { label: 'Bag', icon: Backpack, color: 'text-amber-300', action: () => setModal('bag') },
                { label: 'Settings', icon: Settings, color: 'text-slate-200', action: () => setModal('settings') },
                {
                  label: hud.cameraMode === 'cockpit' ? '3rd Cam' : '1st Cam',
                  icon: Camera,
                  color: 'text-indigo-300',
                  action: () => {
                    engineRef.current?.toggleFirstPersonCamera();
                    setModal(null);
                  },
                },
                {
                  label: isFullscreen ? 'Exit Full' : 'Full Scrn',
                  icon: isFullscreen ? Minimize : Maximize,
                  color: 'text-teal-300',
                  action: () => {
                    void toggleFullscreen();
                    setModal(null);
                  },
                },
                {
                  label: 'Buttons',
                  icon: Gamepad2,
                  color: 'text-orange-300',
                  action: () => {
                    setShowTouch(true);
                    setCustomizeControls(true);
                    setModal(null);
                  },
                },
              ].map((app) => {
                const Icon = app.icon;
                return (
                  <button
                    key={app.label}
                    onClick={app.action}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 py-3 transition hover:border-amber-400/50 hover:bg-white/10 active:scale-95"
                  >
                    <Icon className={`h-5 w-5 ${app.color}`} />
                    <span className="text-[10px] font-semibold text-slate-200">{app.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-center border-t border-white/10 py-3">
              <button
                onClick={() => setModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close phone"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {modal === 'garage' && (
        <GarageModal
          cash={hud.cash}
          ownedVehicles={hud.ownedVehicles}
          activeVehicleName={hud.vehicleName}
          onSpawnOrBuy={(kind) => engineRef.current?.buyOrSpawnVehicle(kind)}
          onSellVehicle={(kind) => engineRef.current?.sellVehicle(kind)}
          onRespray={(hex) => engineRef.current?.resprayVehicle(hex)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'wardrobe' && (
        <WardrobeModal
          customization={hud.customization}
          onApply={(c) => engineRef.current?.applyCustomization(c)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'missions' && (
        <MissionsModal
          completedMissions={hud.completedMissions}
          activeMissionId={hud.activeMission?.id ?? null}
          onStartMission={(id) => engineRef.current?.startMission(id)}
          onCancelMission={() => engineRef.current?.cancelMission()}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'settings' && (
        <SettingsModal
          graphicsQuality={hud.graphicsQuality}
          shadowQuality={hud.shadowQuality}
          targetFps={hud.targetFps ?? 60}
          autoQuality={hud.autoQuality ?? true}
          renderDistance={hud.renderDistance}
          controlSensitivity={hud.controlSensitivity ?? 1.0}
          joystickSensitivity={hud.joystickSensitivity ?? 1.0}
          cameraSensitivity={hud.cameraSensitivity ?? 1.0}
          soundVolume={hud.soundVolume ?? 1.0}
          musicVolume={hud.musicVolume ?? 0.8}
          isFullscreen={isFullscreen}
          steeringMode={hud.steeringMode ?? 'buttons'}
          season={hud.season}
          weather={hud.weather}
          timeOfDay={hud.timeOfDay}
          muted={hud.muted}
          englishSubtitles={hud.englishSubtitles}
          npcCount={hud.npcCount}
          hasSavedGame={hud.hasSavedGame}
          onSetGraphics={(q) => engineRef.current?.setGraphicsQuality(q)}
          onSetShadowQuality={(q) => engineRef.current?.setShadowQuality(q)}
          onSetTargetFps={(fps) => engineRef.current?.setTargetFps(fps)}
          onToggleAutoQuality={() => engineRef.current?.toggleAutoQuality()}
          onSetRenderDistance={(d) => engineRef.current?.setRenderDistance(d)}
          onSetControlSensitivity={(v) => engineRef.current?.setControlSensitivity(v)}
          onSetJoystickSensitivity={(v) => engineRef.current?.setJoystickSensitivity(v)}
          onSetCameraSensitivity={(v) => engineRef.current?.setCameraSensitivity(v)}
          onSetSoundVolume={(v) => engineRef.current?.setSoundVolume(v)}
          onSetMusicVolume={(v) => engineRef.current?.setMusicVolume(v)}
          onToggleFullscreen={() => void toggleFullscreen()}
          onCustomizeButtons={() => {
            setShowTouch(true);
            setCustomizeControls(true);
            setModal(null);
          }}
          onSaveControls={() => engineRef.current?.saveControlSettings()}
          onSetSteeringMode={(m) => engineRef.current?.setSteeringMode(m)}
          onSetSeason={(s) => engineRef.current?.setSeason(s)}
          onSetWeather={(w) => engineRef.current?.setWeather(w)}
          onSetTime={(t) => engineRef.current?.setTimeOfDay(t)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleEnglishSubtitles={() => engineRef.current?.toggleEnglishSubtitles()}
          onSave={() => engineRef.current?.saveGame(false)}
          onLoad={() => {
            engineRef.current?.loadGame();
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'shop' && (() => {
        const shopMeta = engineRef.current?.getActiveShopMeta();
        if (!shopMeta) return null;
        return (
          <ShopModal
            shopName={shopMeta.name}
            shopType={shopMeta.shopType}
            cash={hud.cash}
            inventory={hud.inventory}
            onBuy={(shopType, itemId) => engineRef.current?.buyShopItem(shopType, itemId)}
            onUseItem={(itemId) => engineRef.current?.useInventoryItem(itemId)}
            onOpenWardrobe={() => setModal('wardrobe')}
            onClose={() => setModal(null)}
          />
        );
      })()}
      {modal === 'hotel' && (() => {
        const hotelDef = engineRef.current?.getActiveHotelDef();
        if (!hotelDef) return null;
        return (
          <HotelModal
            hotel={hotelDef}
            cash={hud.cash}
            booking={hud.hotelBooking}
            onBook={(id) => engineRef.current?.bookHotelRoom(id)}
            onSleep={(id) => engineRef.current?.sleepInHotelRoom(id)}
            onCheckOut={() => engineRef.current?.checkOutHotel()}
            onClose={() => setModal(null)}
          />
        );
      })()}
      {modal === 'bag' && (
        <BagModal
          inventory={hud.inventory}
          health={hud.health}
          stamina={hud.stamina}
          onUseItem={(itemId) => engineRef.current?.useInventoryItem(itemId)}
          onClose={() => setModal(null)}
        />
      )}
      {showCinematic && (
        <SatelliteCinematic
          onClose={() => setShowCinematic(false)}
          onEnterTown={(locationId) => {
            setShowCinematic(false);
            if (!hud.started) engineRef.current?.startGame(false);
            engineRef.current?.fastTravel(locationId);
          }}
        />
      )}
    </div>
  );
}
