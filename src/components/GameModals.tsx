import { useState } from 'react';
import {
  X,
  Check,
  Car,
  Ship,
  Plane,
  ShieldAlert,
  Store,
  Building2,
  KeyRound,
  BedDouble,
  LogOut,
  Backpack,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_CUSTOMIZATION,
  MISSIONS,
  PAINT_SWATCHES,
  PHERAN_SWATCHES,
  SHOP_CATALOG,
  VEHICLE_SPECS,
  type CharacterCustomization,
  type GraphicsQuality,
  type HeadgearStyle,
  type HotelBookingState,
  type HotelDef,
  type OutfitStyle,
  type SeasonKind,
  type ShadowQuality,
  type ShopItemDef,
  type ShopType,
  type SteeringMode,
  type TargetFps,
  type VehicleKind,
  type WeatherKind,
} from '../game/types';
import { HeroAvatar } from './HeroAvatar';

interface GarageModalProps {
  cash: number;
  ownedVehicles: VehicleKind[];
  activeVehicleName: string | null;
  onSpawnOrBuy: (kind: VehicleKind) => void;
  onSellVehicle: (kind: VehicleKind) => void;
  onRespray: (hex: string) => void;
  onClose: () => void;
}

const GARAGE_LIST: VehicleKind[] = [
  'sumo', 'kashmir_taxi', 'alto', 'wagonr', 'thar', 'bus', 'old_tata_bus', 'truck', 'tata_709', 'bike', 'scooter', 'auto', 'shikara', 'speedboat', 'helicopter',
];

export function GarageModal({ cash, ownedVehicles, activeVehicleName, onSpawnOrBuy, onSellVehicle, onRespray, onClose }: GarageModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Kashmir Auto Garage</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Balance <span className="font-mono-num text-amber-300">₹{cash.toLocaleString()}</span> · Buy, drive, respray or sell owned vehicles (60% refund)
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close garage">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          <div className="mb-5">
            <div className="mb-2 text-xs font-medium text-slate-300">
              Respray &amp; repair {activeVehicleName ? activeVehicleName : 'nearby vehicle'}
            </div>
            <div className="flex flex-wrap gap-2">
              {PAINT_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  onClick={() => onRespray(sw.hex)}
                  title={sw.name}
                  className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-amber-400 hover:bg-white/10"
                >
                  <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ backgroundColor: sw.hex }} />
                  {sw.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {GARAGE_LIST.map((kind) => {
              const spec = VEHICLE_SPECS[kind];
              const owned = ownedVehicles.includes(kind) || spec.price === 0;
              const canSell = ownedVehicles.includes(kind) && spec.price > 0 && ownedVehicles.length > 1;
              const sellValue = Math.round(spec.price * 0.6);
              const Icon = spec.domain === 'water' ? Ship : spec.domain === 'air' ? Plane : Car;
              return (
                <div key={kind} className="flex items-center justify-between gap-2.5 rounded-lg border border-white/10 bg-white/5 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Icon className="h-4 w-4 shrink-0 text-amber-400" />
                      <span className="truncate">{spec.name}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">{spec.description}</div>
                    <div className="mt-1 font-mono-num text-[11px] text-slate-400">
                      Top {Math.round(spec.maxSpeed * 3.6)} km/h · {spec.domain === 'air' ? 'Air' : spec.domain === 'water' ? 'Dal Lake' : 'Road'}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <button
                      onClick={() => onSpawnOrBuy(kind)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        owned
                          ? 'bg-amber-600 text-white hover:bg-amber-500'
                          : cash >= spec.price
                            ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                            : 'cursor-not-allowed bg-white/10 text-slate-400'
                      }`}
                    >
                      {owned ? 'Drive' : `Buy ₹${spec.price.toLocaleString()}`}
                    </button>
                    {canSell && (
                      <button
                        onClick={() => onSellVehicle(kind)}
                        className="whitespace-nowrap rounded-lg border border-rose-400/40 bg-rose-950/70 px-2.5 py-1 text-[10px] font-semibold text-rose-200 transition hover:bg-rose-700 hover:text-white"
                      >
                        Sell ₹{sellValue.toLocaleString()}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface WardrobeModalProps {
  customization: CharacterCustomization;
  onApply: (next: CharacterCustomization) => void;
  onClose: () => void;
}

export function WardrobeModal({ customization, onApply, onClose }: WardrobeModalProps) {
  const [draft, setDraft] = useState<CharacterCustomization>({ ...customization });

  const outfits: { id: OutfitStyle; label: string }[] = [
    { id: 'pheran', label: 'Traditional Pheran' },
    { id: 'kurta', label: 'Kashmiri Kurta' },
    { id: 'jacket', label: 'Mountain Jacket' },
  ];

  const headgear: { id: HeadgearStyle; label: string }[] = [
    { id: 'karakul', label: 'Karakul Cap' },
    { id: 'woolen', label: 'Woolen Cap' },
    { id: 'turban', label: 'Turban' },
    { id: 'none', label: 'None' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Pashmina Tailor &amp; Outfit</h2>
            <p className="mt-0.5 text-xs text-slate-400">Customize your character clothing live</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close wardrobe">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-[#0b1117]/80 p-3">
            <HeroAvatar variant="portrait" className="h-28 w-20 shrink-0 rounded-lg border border-amber-400/40 shadow-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-xs font-semibold text-amber-200">Main Character Reference</div>
                <div className="text-[11px] text-slate-400">Charcoal-black wool pheran, Kani shawl, full beard &amp; wavy black hair</div>
              </div>
              <button
                onClick={() => setDraft({ ...DEFAULT_CUSTOMIZATION, name: draft.name || DEFAULT_CUSTOMIZATION.name })}
                className="rounded-lg border border-amber-400/55 bg-amber-600/20 px-3 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-600/35"
              >
                Use Reference Look
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Character Name</label>
            <input
              type="text"
              maxLength={18}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#0b1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Outfit Style</div>
            <div className="grid grid-cols-3 gap-2">
              {outfits.map((o) => (
                <button
                  key={o.id}
                  onClick={() => setDraft({ ...draft, outfitStyle: o.id })}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                    draft.outfitStyle === o.id
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Headgear</div>
            <div className="grid grid-cols-4 gap-2">
              {headgear.map((h) => (
                <button
                  key={h.id}
                  onClick={() => setDraft({ ...draft, headgear: h.id })}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                    draft.headgear === h.id
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Pheran / Coat Fabric</div>
            <div className="flex flex-wrap gap-2">
              {PHERAN_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  onClick={() => setDraft({ ...draft, primaryColor: sw.hex })}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    draft.primaryColor === sw.hex ? 'border-amber-400 bg-white/10 text-white' : 'border-white/15 bg-white/5 text-slate-300'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ backgroundColor: sw.hex }} />
                  {sw.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
            <button onClick={onClose} className="rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10">
              Cancel
            </button>
            <button
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
            >
              Save Outfit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface MissionsModalProps {
  completedMissions: string[];
  activeMissionId: string | null;
  onStartMission: (id: string) => void;
  onCancelMission: () => void;
  onClose: () => void;
}

export function MissionsModal({ completedMissions, activeMissionId, onStartMission, onCancelMission, onClose }: MissionsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Missions &amp; Side Quests</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Completed {completedMissions.length} of {MISSIONS.length}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close missions">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5 overflow-y-auto p-5">
          {MISSIONS.map((m) => {
            const done = completedMissions.includes(m.id);
            const active = activeMissionId === m.id;
            return (
              <div key={m.id} className="flex items-center justify-between gap-4 rounded-lg border border-white/10 bg-white/5 p-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    {done && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                    <span>{m.title}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{m.summary}</p>
                  <div className="mt-1.5 flex items-center gap-2 font-mono-num text-[11px] text-amber-300/90">
                    <span>Reward ₹{m.reward.toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400">{m.timeLimit}s limit</span>
                    {m.recommendedVehicle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-400">Best: {VEHICLE_SPECS[m.recommendedVehicle].name}</span>
                      </>
                    )}
                  </div>
                </div>
                {active ? (
                  <button
                    onClick={onCancelMission}
                    className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-400/50 bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/70"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" /> Cancel
                  </button>
                ) : (
                  <button
                    onClick={() => onStartMission(m.id)}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                  >
                    {done ? 'Replay' : 'Start'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  graphicsQuality: GraphicsQuality;
  shadowQuality: ShadowQuality;
  targetFps: TargetFps;
  autoQuality: boolean;
  renderDistance: number;
  controlSensitivity: number;
  joystickSensitivity: number;
  cameraSensitivity: number;
  soundVolume: number;
  musicVolume: number;
  isFullscreen: boolean;
  steeringMode: SteeringMode;
  season: SeasonKind;
  weather: WeatherKind;
  timeOfDay: number;
  muted: boolean;
  englishSubtitles: boolean;
  npcCount: number;
  hasSavedGame: boolean;
  onSetGraphics: (q: GraphicsQuality) => void;
  onSetShadowQuality: (sq: ShadowQuality) => void;
  onSetTargetFps: (fps: TargetFps) => void;
  onToggleAutoQuality: () => void;
  onSetRenderDistance: (m: number) => void;
  onSetControlSensitivity: (v: number) => void;
  onSetJoystickSensitivity: (v: number) => void;
  onSetCameraSensitivity: (v: number) => void;
  onSetSoundVolume: (v: number) => void;
  onSetMusicVolume: (v: number) => void;
  onToggleFullscreen: () => void;
  onCustomizeButtons: () => void;
  onSaveControls: () => void;
  onSetSteeringMode: (mode: SteeringMode) => void;
  onSetSeason: (s: SeasonKind) => void;
  onSetWeather: (w: WeatherKind) => void;
  onSetTime: (hour: number) => void;
  onToggleMute: () => void;
  onToggleEnglishSubtitles: () => void;
  onSave: () => void;
  onLoad: () => void;
  onClose: () => void;
}

export function SettingsModal({
  graphicsQuality,
  shadowQuality,
  targetFps,
  autoQuality,
  renderDistance,
  joystickSensitivity,
  cameraSensitivity,
  soundVolume,
  musicVolume,
  isFullscreen,
  steeringMode,
  season,
  weather,
  timeOfDay,
  muted,
  englishSubtitles,
  npcCount,
  hasSavedGame,
  onSetGraphics,
  onSetShadowQuality,
  onSetTargetFps,
  onToggleAutoQuality,
  onSetRenderDistance,
  onSetJoystickSensitivity,
  onSetCameraSensitivity,
  onSetSoundVolume,
  onSetMusicVolume,
  onToggleFullscreen,
  onCustomizeButtons,
  onSaveControls,
  onSetSteeringMode,
  onSetSeason,
  onSetWeather,
  onSetTime,
  onToggleMute,
  onToggleEnglishSubtitles,
  onSave,
  onLoad,
  onClose,
}: SettingsModalProps) {
  const qualities: { id: GraphicsQuality; label: string; desc: string }[] = [
    { id: 'low', label: 'Low', desc: '30 FPS · Fast' },
    { id: 'medium', label: 'Medium', desc: '45 FPS · Balanced' },
    { id: 'high', label: 'High', desc: '60 FPS · Detailed' },
    { id: 'ultra', label: 'Ultra', desc: '60 FPS · Max AAA' },
  ];
  const shadows: { id: ShadowQuality; label: string }[] = [
    { id: 'off', label: 'Off' },
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
  ];
  const fpsTargets: TargetFps[] = [30, 45, 60];
  const seasons: SeasonKind[] = ['spring', 'summer', 'autumn', 'winter'];
  const weathers: WeatherKind[] = ['clear', 'mist', 'rain', 'snow'];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-3 sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Game Paused &amp; Settings</h2>
            <p className="mt-0.5 text-xs text-slate-400">Active citizens: {npcCount} · Optimized for Android &amp; PC</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Resume game">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-5">
          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Graphics Quality</div>
            <div className="grid grid-cols-4 gap-1.5">
              {qualities.map((q) => (
                <button
                  key={q.id}
                  onClick={() => onSetGraphics(q.id)}
                  className={`rounded-lg border px-1.5 py-2 text-center transition ${
                    graphicsQuality === q.id
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-semibold">{q.label}</div>
                  <div className="text-[10px] text-slate-400">{q.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Target Frame Rate</span>
              <button
                onClick={onToggleAutoQuality}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                  autoQuality
                    ? 'border-emerald-400/60 bg-emerald-600/20 text-emerald-200'
                    : 'border-white/15 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                Auto-Optimize: {autoQuality ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {fpsTargets.map((fps) => (
                <button
                  key={fps}
                  onClick={() => onSetTargetFps(fps)}
                  className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                    targetFps === fps
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Shadows</div>
            <div className="grid grid-cols-4 gap-1.5">
              {shadows.map((sq) => (
                <button
                  key={sq.id}
                  onClick={() => onSetShadowQuality(sq.id)}
                  className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                    shadowQuality === sq.id
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {sq.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Render Distance</span>
              <span className="font-mono-num text-amber-300">{renderDistance} m</span>
            </div>
            <input
              type="range"
              min={280}
              max={1250}
              step={20}
              value={renderDistance}
              onChange={(e) => onSetRenderDistance(parseInt(e.target.value, 10))}
              className="w-full accent-amber-500"
            />
          </div>

          <div className="space-y-3 rounded-lg border border-white/10 bg-white/5 p-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Joystick Sensitivity</span>
                <span className="font-mono-num text-amber-300">{joystickSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={joystickSensitivity}
                onChange={(e) => onSetJoystickSensitivity(parseFloat(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Camera Sensitivity</span>
                <span className="font-mono-num text-amber-300">{cameraSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={cameraSensitivity}
                onChange={(e) => onSetCameraSensitivity(parseFloat(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-300">Vehicle Steering Layout</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onSetSteeringMode('buttons')}
                  className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                    steeringMode === 'buttons'
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Left / Right Buttons
                </button>
                <button
                  onClick={() => onSetSteeringMode('wheel')}
                  className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                    steeringMode === 'wheel'
                      ? 'border-amber-400 bg-amber-600/25 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Steering Wheel
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                onClick={onCustomizeButtons}
                className="rounded-lg border border-amber-400/50 bg-amber-600/20 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/35"
              >
                Customize Buttons
              </button>
              <button
                onClick={onSaveControls}
                className="rounded-lg border border-emerald-400/50 bg-emerald-600/20 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/35"
              >
                Save Controls
              </button>
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/5 p-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Sound Effects Volume</span>
                <span className="font-mono-num text-amber-300">{Math.round(soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => onSetSoundVolume(parseFloat(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Ambient &amp; Music Volume</span>
                <span className="font-mono-num text-amber-300">{Math.round(musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => onSetMusicVolume(parseFloat(e.target.value))}
                className="w-full accent-sky-500"
              />
            </div>
            <button
              onClick={onToggleFullscreen}
              className="w-full rounded-lg border border-white/15 bg-white/5 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/10"
            >
              {isFullscreen ? 'Exit Full-Screen Mode' : 'Enter Full-Screen Mode'}
            </button>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Season</div>
            <div className="grid grid-cols-4 gap-1.5">
              {seasons.map((s) => (
                <button
                  key={s}
                  onClick={() => onSetSeason(s)}
                  className={`rounded-lg border py-1.5 text-xs font-medium capitalize transition ${
                    season === s
                      ? 'border-emerald-400 bg-emerald-600/25 text-emerald-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">Weather</div>
            <div className="grid grid-cols-4 gap-1.5">
              {weathers.map((w) => (
                <button
                  key={w}
                  onClick={() => onSetWeather(w)}
                  className={`rounded-lg border py-1.5 text-xs font-medium capitalize transition ${
                    weather === w
                      ? 'border-sky-400 bg-sky-600/25 text-sky-100'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Time of Day</span>
              <span className="font-mono-num text-amber-300">
                {String(Math.floor(timeOfDay) % 24).padStart(2, '0')}:{String(Math.floor((timeOfDay % 1) * 60)).padStart(2, '0')}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={23.9}
              step={0.1}
              value={timeOfDay}
              onChange={(e) => onSetTime(parseFloat(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <button onClick={onToggleMute} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10">
              {muted ? 'Unmute Audio' : 'Mute Audio'}
            </button>
            <button onClick={onToggleEnglishSubtitles} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-white/10">
              {englishSubtitles ? 'EN Subtitles: ON' : 'EN Subtitles: OFF'}
            </button>
            <button onClick={onSave} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-white/10">
              Save Game
            </button>
            {hasSavedGame && (
              <button onClick={onLoad} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-sky-300 hover:bg-white/10">
                Load Save
              </button>
            )}
            <button
              onClick={onClose}
              className="ml-auto rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
            >
              Resume
            </button>
          </div>

          <div className="border-t border-white/10 pt-2.5 text-center text-[11px] font-medium tracking-wide text-amber-200/80">
            Created by Anish Irfan Dar
          </div>
        </div>
      </div>
    </div>
  );
}

const SHOP_TYPE_LABELS: Record<ShopType, string> = {
  grocery: 'Kiryana & Grocery Store',
  bakery: 'Traditional Kandur Bakery',
  medical: 'Medicos & Pharmacy',
  clothing: 'Pashmina & Tailor Boutique',
  mobile: 'Mobile & Valley Electronics',
  restaurant: 'Kashmiri Wazwan Kitchen',
  tea_stall: 'Samovar Kahwa & Tea Stall',
};

function findCatalogItem(itemId: string): ShopItemDef | null {
  for (const list of Object.values(SHOP_CATALOG)) {
    const found = list.find((item) => item.id === itemId);
    if (found) return found;
  }
  return null;
}

interface ShopModalProps {
  shopName: string;
  shopType: ShopType;
  cash: number;
  inventory: Record<string, number>;
  onBuy: (shopType: ShopType, itemId: string) => void;
  onUseItem: (itemId: string) => void;
  onOpenWardrobe: () => void;
  onClose: () => void;
}

export function ShopModal({
  shopName,
  shopType,
  cash,
  inventory,
  onBuy,
  onUseItem,
  onOpenWardrobe,
  onClose,
}: ShopModalProps) {
  const items = SHOP_CATALOG[shopType] ?? [];
  const bagEntries = Object.entries(inventory).filter(([, qty]) => qty > 0);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                {SHOP_TYPE_LABELS[shopType]}
              </span>
            </div>
            <h2 className="font-display mt-0.5 truncate text-xl font-semibold text-white">{shopName}</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Balance <span className="font-mono-num text-emerald-400">₹{cash.toLocaleString('en-IN')}</span> · Koshur / Urdu / Hindi counter open
            </p>
          </div>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close shop">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="space-y-2.5">
            {items.map((item) => {
              const affordable = item.price === 0 || cash >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <span className="truncate">{item.name}</span>
                      {item.isStorable && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                          Bag Item
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{item.description}</p>
                  </div>
                  {item.isWardrobeTrigger ? (
                    <button
                      onClick={() => {
                        onOpenWardrobe();
                      }}
                      className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-500"
                    >
                      Try Outfit
                    </button>
                  ) : (
                    <button
                      onClick={() => onBuy(shopType, item.id)}
                      className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                        affordable
                          ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                          : 'cursor-not-allowed bg-white/10 text-slate-400'
                      }`}
                    >
                      {item.isStorable ? 'Buy' : 'Order'} · ₹{item.price}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {bagEntries.length > 0 && (
            <div className="border-t border-white/10 pt-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Backpack className="h-3.5 w-3.5 text-amber-400" />
                Carried in Bag ({bagEntries.reduce((acc, [, q]) => acc + q, 0)} items)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {bagEntries.map(([itemId, qty]) => {
                  const def = findCatalogItem(itemId);
                  if (!def) return null;
                  return (
                    <div
                      key={itemId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0b1117] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {def.name} <span className="font-mono-num text-amber-300">×{qty}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {def.heal ? `+${def.heal} HP ` : ''}
                          {def.stamina ? `+${def.stamina} Stamina` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => onUseItem(itemId)}
                        className="min-h-[34px] shrink-0 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500"
                      >
                        Use
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface BagModalProps {
  inventory: Record<string, number>;
  health: number;
  stamina: number;
  onUseItem: (itemId: string) => void;
  onClose: () => void;
}

export function BagModal({ inventory, health, stamina, onUseItem, onClose }: BagModalProps) {
  const entries = Object.entries(inventory).filter(([, qty]) => qty > 0);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Backpack className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-lg font-semibold text-white">Travel Bag &amp; Provisions</h2>
            </div>
            <p className="mt-0.5 font-mono-num text-xs text-slate-400">
              HP {health}/100 · Stamina {Math.round(stamina)}/100
            </p>
          </div>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close bag">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5 overflow-y-auto p-5">
          {entries.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-white/5 p-5 text-center text-xs text-slate-300">
              Your bag is empty. Visit Kashmiri Kiryana stores, Kandur bakeries, pharmacies, or tea stalls to stock up!
            </div>
          ) : (
            entries.map(([itemId, qty]) => {
              const def = findCatalogItem(itemId);
              if (!def) return null;
              return (
                <div
                  key={itemId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">
                      {def.name} <span className="font-mono-num text-amber-300">×{qty}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{def.description}</p>
                  </div>
                  <button
                    onClick={() => onUseItem(itemId)}
                    className="min-h-[40px] shrink-0 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
                  >
                    Use
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

const HOTEL_TIER_META: Record<HotelDef['tier'], { label: string; colorClass: string }> = {
  luxury: { label: 'Luxury Heritage Hotel', colorClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200' },
  budget: { label: 'Budget City Hotel', colorClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200' },
  guesthouse: { label: 'Alpine Guest House', colorClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' },
  motel: { label: 'Highway Roadside Motel', colorClass: 'border-orange-400/50 bg-orange-500/15 text-orange-200' },
};

interface HotelModalProps {
  hotel: HotelDef;
  cash: number;
  booking: HotelBookingState | null;
  onBook: (hotelId: string) => void;
  onSleep: (hotelId: string) => void;
  onCheckOut: () => void;
  onClose: () => void;
}

export function HotelModal({ hotel, cash, booking, onBook, onSleep, onCheckOut, onClose }: HotelModalProps) {
  const tier = HOTEL_TIER_META[hotel.tier];
  const bookedHere = booking?.hotelId === hotel.id;
  const canAfford = cash >= hotel.roomPrice;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl">
        <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${tier.colorClass}`}>
                <Building2 className="h-3 w-3" />
                {tier.label}
              </span>
              {hotel.hasElevator && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-300/40 bg-amber-600/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  Elevator
                </span>
              )}
            </div>
            <h2 className="font-display mt-1.5 text-xl font-semibold text-white">{hotel.name}</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {hotel.town} · {hotel.floors} {hotel.floors > 1 ? 'Floors' : 'Floor'} · Balance{' '}
              <span className="font-mono-num text-emerald-400">₹{cash.toLocaleString('en-IN')}</span>
            </p>
          </div>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close hotel">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <p className="text-xs leading-relaxed text-slate-300">{hotel.description}</p>

          <div className="grid grid-cols-2 gap-2">
            {hotel.amenities.map((a) => (
              <div key={a} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{a}</span>
              </div>
            ))}
          </div>

          {bookedHere && booking ? (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                  <KeyRound className="h-4 w-4 text-amber-300" />
                  Room {booking.roomNumber} Checked In
                </div>
                <span className="font-mono-num rounded bg-black/50 px-2 py-0.5 text-xs font-bold text-amber-300">
                  Key {booking.keyCode}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">
                Walk to your suite {hotel.floors > 1 ? `upstairs (${hotel.hasElevator ? 'via Elevator or Stairs' : 'via Stairs'})` : 'next to reception'}, or rest now to heal, clear Wanted Level, and save progress.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#0b1117] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-400">Overnight Room Rate</div>
                  <div className="font-mono-num text-lg font-bold text-amber-300">₹{hotel.roomPrice.toLocaleString('en-IN')}</div>
                </div>
                <div className="text-right text-[11px] text-slate-400">
                  Includes Key Card · Bed Save · Attached Bath
                </div>
              </div>
              {booking && (
                <div className="mt-2 rounded border border-amber-400/30 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                  Active booking at {booking.hotelName} (Room {booking.roomNumber}) will be replaced if you book here.
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-4">
            {booking && (
              <button
                onClick={onCheckOut}
                className="mr-auto flex min-h-[42px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60"
              >
                <LogOut className="h-3.5 w-3.5" />
                Check Out
              </button>
            )}
            {!bookedHere ? (
              <button
                onClick={() => onBook(hotel.id)}
                className={`flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  canAfford
                    ? 'bg-amber-600 text-white hover:bg-amber-500'
                    : 'cursor-not-allowed bg-white/10 text-slate-400'
                }`}
              >
                <KeyRound className="h-4 w-4" />
                Book Room · ₹{hotel.roomPrice}
              </button>
            ) : (
              <button
                onClick={() => onSleep(hotel.id)}
                className="flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <BedDouble className="h-4 w-4" />
                Sleep Until Morning &amp; Save
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
