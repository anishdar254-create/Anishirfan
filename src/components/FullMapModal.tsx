import { useEffect, useRef, useState } from 'react';
import { Globe, Layers, Navigation, X } from 'lucide-react';
import { KASHMIR_LOCATIONS, WORLD_HALF_SIZE, type MinimapEntity, type SeasonKind } from '../game/types';
import { getWorldMapCanvas, type MapRenderMode } from './Minimap';

type FocusView = 'valley' | 'kunzer_tangmarg' | 'north_kashmir' | 'srinagar';

const FOCUS_BOUNDS: Record<FocusView, { label: string; cx: number; cz: number; halfSpan: number }> = {
  valley: { label: 'Full Valley', cx: 0, cz: 0, halfSpan: WORLD_HALF_SIZE },
  kunzer_tangmarg: { label: 'Kunzer–Tangmarg', cx: -272, cz: -146, halfSpan: 138 },
  north_kashmir: { label: 'Baramulla–Sopore', cx: -435, cz: -85, halfSpan: 155 },
  srinagar: { label: 'Srinagar & Dal', cx: -20, cz: 20, halfSpan: 240 },
};

interface FullMapModalProps {
  playerX: number;
  playerZ: number;
  entities: MinimapEntity[];
  mode: MapRenderMode;
  season: SeasonKind;
  onModeChange: (mode: MapRenderMode) => void;
  onFastTravel: (locationId: string) => void;
  onSetGps?: (locationId: string | null) => void;
  onLaunchCinematic?: () => void;
  onClose: () => void;
}

export function FullMapModal({
  playerX,
  playerZ,
  entities,
  mode,
  season,
  onModeChange,
  onFastTravel,
  onSetGps,
  onLaunchCinematic,
  onClose,
}: FullMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [focus, setFocus] = useState<FocusView>('valley');
  const view = FOCUS_BOUNDS[focus];

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const base = getWorldMapCanvas(mode, season);
    const baseSize = base.width;
    const pxPerMeter = baseSize / (WORLD_HALF_SIZE * 2);

    const sx = (view.cx - view.halfSpan + WORLD_HALF_SIZE) * pxPerMeter;
    const sy = (view.cz - view.halfSpan + WORLD_HALF_SIZE) * pxPerMeter;
    const sw = view.halfSpan * 2 * pxPerMeter;

    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(base, sx, sy, sw, sw, 0, 0, c.width, c.height);
  }, [mode, season, view.cx, view.cz, view.halfSpan]);

  const toPctX = (wx: number) => ((wx - (view.cx - view.halfSpan)) / (view.halfSpan * 2)) * 100;
  const toPctY = (wz: number) => ((wz - (view.cz - view.halfSpan)) / (view.halfSpan * 2)) * 100;
  const inView = (wx: number, wz: number) => {
    const px = toPctX(wx);
    const py = toPctY(wz);
    return px >= -4 && px <= 104 && py >= -4 && py <= 104;
  };
  const objective = entities.find((e) => e.kind === 'objective');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101821] shadow-2xl lg:flex-row">
        <div className="relative aspect-square w-full max-w-[520px] shrink-0 overflow-hidden bg-[#0b1117]">
          <canvas ref={canvasRef} width={520} height={520} className="h-full w-full" />

          {/* Top-left Satellite / Map Toggle + Focus Views */}
          <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onModeChange(mode === 'satellite' ? 'map' : 'satellite')}
              className="flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#0b1117]/94 px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg transition hover:border-amber-400 hover:text-amber-200"
            >
              <Layers className="h-3.5 w-3.5 text-amber-400" />
              {mode === 'satellite' ? 'Satellite' : 'Map'}
            </button>
            {onLaunchCinematic && (
              <button
                onClick={() => {
                  onClose();
                  onLaunchCinematic();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-950/95 px-2.5 py-1.5 text-xs font-semibold text-emerald-100 shadow-lg transition hover:bg-emerald-600 hover:text-white"
              >
                <Globe className="h-3.5 w-3.5" />
                3D Fly-In
              </button>
            )}
            {(['valley', 'kunzer_tangmarg', 'north_kashmir', 'srinagar'] as FocusView[]).map((key) => (
              <button
                key={key}
                onClick={() => setFocus(key)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium shadow transition ${
                  focus === key
                    ? 'border-amber-400/80 bg-amber-600/90 text-white'
                    : 'border-white/20 bg-[#0b1117]/80 text-slate-200 hover:bg-[#172330]'
                }`}
              >
                {FOCUS_BOUNDS[key].label}
              </button>
            ))}
          </div>

          {/* Interactive Location Markers */}
          {KASHMIR_LOCATIONS.filter((loc) => inView(loc.x, loc.z)).map((loc) => {
            const highlight = loc.id === 'kunzer' || loc.id === 'tangmarg' || loc.id === 'rajbagh';
            const isGondola = loc.id === 'kongdoori' || loc.id === 'apharwat';
            const isPolice = loc.id.startsWith('ps_');
            const isSchool = loc.id.startsWith('school_') || loc.id.startsWith('college_');
            const isStadium = loc.id.startsWith('stadium_');
            const isArmy = loc.id.startsWith('army_');
            const isConst = loc.id.startsWith('const_');
            const isRailway = loc.id === 'nowgam_railway';
            return (
              <button
                key={loc.id}
                onClick={() => {
                  onFastTravel(loc.id);
                  onClose();
                }}
                style={{ left: `${toPctX(loc.x)}%`, top: `${toPctY(loc.z)}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium shadow ring-1 transition hover:bg-amber-600 hover:text-white hover:ring-amber-300 ${
                  isPolice
                    ? 'bg-blue-950/92 text-blue-100 ring-red-400/80'
                    : isRailway
                      ? 'bg-amber-950/92 text-amber-100 ring-amber-400/80'
                      : isGondola
                        ? 'bg-red-950/92 text-red-100 ring-red-400/75'
                        : isSchool
                          ? 'bg-lime-950/92 text-lime-100 ring-lime-400/75'
                          : isStadium
                            ? 'bg-cyan-950/92 text-cyan-100 ring-cyan-400/75'
                            : isArmy
                              ? 'bg-stone-900/94 text-amber-100 ring-lime-500/75'
                              : isConst
                                ? 'bg-orange-950/92 text-orange-100 ring-orange-400/75'
                                : highlight
                                  ? 'bg-emerald-950/90 text-emerald-100 ring-emerald-400/70'
                                  : 'bg-[#0c131c]/90 text-slate-100 ring-white/25'
                }`}
              >
                {isPolice ? `PS ${loc.name.replace(' Police Station', '')}` : loc.name}
              </button>
            );
          })}

          {/* Active Objective Pin */}
          {objective && inView(objective.x, objective.z) && (
            <div
              style={{ left: `${toPctX(objective.x)}%`, top: `${toPctY(objective.z)}%` }}
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0b1117] bg-amber-400 shadow-lg"
            />
          )}

          {/* Player Pin */}
          {inView(playerX, playerZ) && (
            <div
              style={{ left: `${toPctX(playerX)}%`, top: `${toPctY(playerZ)}%` }}
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-400 shadow-lg"
            />
          )}

          {/* Satellite Scale & Mode Caption */}
          <div className="pointer-events-none absolute right-3 bottom-3 rounded bg-[#0b1117]/78 px-2 py-1 text-[10px] font-medium tracking-wide text-slate-200 ring-1 ring-white/15">
            {mode === 'satellite' ? 'Satellite Terrain View · Relief & Roads' : 'Vector Terrain Map'}
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">Kashmir Valley Map</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Switch Satellite / Map or jump straight to Kunzer & Tangmarg
                </p>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close map"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 grid max-h-[320px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-1">
              {KASHMIR_LOCATIONS.map((loc) => {
                const isPolice = loc.id.startsWith('ps_');
                return (
                  <div
                    key={loc.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                      isPolice
                        ? 'border-blue-500/35 bg-blue-950/35'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <button
                      onClick={() => {
                        onFastTravel(loc.id);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left transition hover:text-amber-300"
                    >
                      <div className="truncate text-sm font-medium text-white">{loc.name}</div>
                      <div className="truncate text-[11px] text-slate-400">{loc.subtitle}</div>
                    </button>
                    {onSetGps && (
                      <button
                        onClick={() => {
                          onSetGps(loc.id);
                          onClose();
                        }}
                        title="Set GPS route"
                        className="shrink-0 rounded-md border border-sky-400/45 bg-sky-900/60 px-2 py-1 text-[10px] font-semibold text-sky-100 transition hover:bg-sky-500 hover:text-white"
                      >
                        GPS
                      </button>
                    )}
                    <button
                      onClick={() => {
                        onFastTravel(loc.id);
                        onClose();
                      }}
                      title="Fast travel"
                      className="shrink-0 rounded-md p-1 text-amber-400 hover:bg-white/10"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-3 text-xs text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> You / GPS</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e3a8a] ring-1 ring-[#ef4444]" /> Police PS</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#f97316]" /> Fuel</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rotate-45 bg-[#ef4444] ring-1 ring-[#fef08a]" /> Gondola</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#38bdf8]" /> Garage</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#facc15]" /> Hotel</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" /> Shops</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#e879f9]" /> House</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#34d399]" /> Kahwa</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f472b6]" /> Wazwan</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#a3e635]" /> School</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#22d3ee]" /> Stadium</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#65a30d] ring-1 ring-[#fef08a]" /> Army Camp</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#fb923c]" /> Construction</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e293b] ring-1 ring-[#facc15]" /> Nowgam Rail</span>
          </div>
        </div>
      </div>
    </div>
  );
}
