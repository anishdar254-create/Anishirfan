import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Hand,
  Lightbulb,
  MessageCircle,
  Move,
  PanelTop,
  RotateCcw,
  Smartphone,
  UserMinus,
  Volume2,
  Zap,
} from 'lucide-react';
import type { VirtualInput } from '../game/KashmirEngine';
import {
  DEFAULT_CONTROL_LAYOUT,
  type CameraMode,
  type IndicatorMode,
  type MobileControlLayout,
  type SteeringMode,
  type VehicleDomain,
} from '../game/types';

interface TouchControlsProps {
  visible: boolean;
  dockOpen?: boolean;
  vehicleDomain: VehicleDomain | null;
  cameraMode: CameraMode;
  steeringMode: SteeringMode;
  reverseGear: boolean;
  isSitting: boolean;
  isCrouching?: boolean;
  doorsOpen?: boolean;
  windowsOpen?: boolean;
  hazardOn?: boolean;
  headlightMode?: 'off' | 'low' | 'high';
  indicatorMode?: IndicatorMode;
  controlLayout?: MobileControlLayout;
  customizeMode?: boolean;
  onInput: (partial: Partial<VirtualInput>) => void;
  onInteract: () => void;
  onEnterVehicle: () => void;
  onAttack: () => void;
  onSitToggle: () => void;
  onToggleCrouch?: () => void;
  onToggleFirstPerson: () => void;
  onToggleReverseGear: () => void;
  onHorn: () => void;
  onToggleDoors?: () => void;
  onToggleWindows?: () => void;
  onToggleHazard?: () => void;
  onToggleHeadlights?: () => void;
  onToggleIndicator?: (side: 'left' | 'right') => void;
  onOpenPhone?: () => void;
  onUpdateLayout?: (next: MobileControlLayout) => void;
  onSaveLayout?: () => void;
  onExitCustomize?: () => void;
}

export function TouchControls({
  visible,
  dockOpen = true,
  vehicleDomain,
  cameraMode,
  steeringMode,
  reverseGear,
  isSitting,
  isCrouching = false,
  doorsOpen,
  windowsOpen,
  hazardOn,
  headlightMode = 'low',
  indicatorMode = 'off',
  controlLayout = DEFAULT_CONTROL_LAYOUT,
  customizeMode = false,
  onInput,
  onInteract,
  onEnterVehicle,
  onAttack,
  onSitToggle,
  onToggleCrouch,
  onToggleFirstPerson,
  onToggleReverseGear,
  onHorn,
  onToggleDoors,
  onToggleWindows,
  onToggleHazard,
  onToggleHeadlights,
  onToggleIndicator,
  onOpenPhone,
  onUpdateLayout,
  onSaveLayout,
  onExitCustomize,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const padMetricsRef = useRef<{ cx: number; cy: number; maxR: number } | null>(null);
  const activePtr = useRef<number | null>(null);

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelVisualRef = useRef<SVGSVGElement | null>(null);
  const wheelPtr = useRef<{ id: number; startX: number } | null>(null);
  const dragClusterRef = useRef<{ side: 'left' | 'right'; id: number; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const pedalStateRef = useRef({ gas: false, brake: false, left: false, right: false });
  const holdPtrsRef = useRef<Record<string, number | null>>({});
  const [sprintOn, setSprintOn] = useState(false);

  const setKnobTransform = (x: number, y: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  };

  const setWheelAngle = (normX: number) => {
    if (wheelVisualRef.current) {
      const deg = Math.max(-125, Math.min(125, normX * 125));
      wheelVisualRef.current.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }
  };

  const syncPedalsAndSteer = () => {
    const p = pedalStateRef.current;
    const moveY = (p.gas ? 1 : 0) - (p.brake ? 1 : 0);
    const moveX = (p.right ? 1 : 0) - (p.left ? 1 : 0);
    onInputRef.current({ moveX, moveY });
  };

  const resetAllControls = (clearSprint: boolean) => {
    activePtr.current = null;
    padMetricsRef.current = null;
    wheelPtr.current = null;
    pedalStateRef.current = { gas: false, brake: false, left: false, right: false };
    holdPtrsRef.current = {};
    setKnobTransform(0, 0);
    setWheelAngle(0);
    if (clearSprint) setSprintOn(false);
    onInputRef.current({
      moveX: 0,
      moveY: 0,
      ...(clearSprint ? { sprint: false } : {}),
      jump: false,
      handbrake: false,
      heliUp: false,
      heliDown: false,
    });
  };

  useEffect(() => {
    resetAllControls(true);
    // Only reset controls when visibility, vehicle domain, or steering mode actually change.
    // Never depend on `onInput` identity or every HUD tick wipes player movement!
  }, [visible, vehicleDomain, steeringMode]);

  useEffect(() => {
    const handleSafetyReset = () => {
      if (document.hidden || document.activeElement?.tagName === 'INPUT') {
        resetAllControls(false);
      }
    };
    const handleBlur = () => resetAllControls(false);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleSafetyReset);
    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleSafetyReset);
    };
  }, []);

  if (!visible) return null;

  const cachePadMetrics = () => {
    const el = padRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const metrics = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      maxR: rect.width * 0.38,
    };
    padMetricsRef.current = metrics;
    return metrics;
  };

  const updateStick = (clientX: number, clientY: number) => {
    const metrics = padMetricsRef.current ?? cachePadMetrics();
    if (!metrics) return;
    const { cx, cy, maxR } = metrics;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobTransform(dx, dy);
    onInputRef.current({ moveX: dx / maxR, moveY: -dy / maxR });
  };

  const resetStick = (pointerId?: number) => {
    if (pointerId !== undefined && activePtr.current !== null && activePtr.current !== pointerId) return;
    if (activePtr.current === null && pointerId !== undefined) return;
    activePtr.current = null;
    padMetricsRef.current = null;
    setKnobTransform(0, 0);
    onInputRef.current({ moveX: 0, moveY: 0 });
  };

  const updateWheel = (clientX: number) => {
    const wp = wheelPtr.current;
    if (!wp) return;
    const normX = Math.max(-1, Math.min(1, (clientX - wp.startX) / 58));
    setWheelAngle(normX);
    onInputRef.current({ moveX: normX });
  };

  const resetWheel = (pointerId?: number) => {
    if (!wheelPtr.current) return;
    if (pointerId !== undefined && wheelPtr.current.id !== pointerId) return;
    wheelPtr.current = null;
    setWheelAngle(0);
    onInputRef.current({ moveX: 0 });
  };

  const startHold = (key: string, e: React.PointerEvent<HTMLElement>, onChange: (active: boolean) => void) => {
    e.stopPropagation();
    if (holdPtrsRef.current[key] !== undefined && holdPtrsRef.current[key] !== null) return;
    holdPtrsRef.current[key] = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable on this browser
    }
    onChange(true);
  };

  const endHold = (key: string, e: React.PointerEvent<HTMLElement>, onChange: (active: boolean) => void) => {
    if (holdPtrsRef.current[key] !== e.pointerId) return;
    holdPtrsRef.current[key] = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    onChange(false);
  };

  const toggleSprint = () => {
    const next = !sprintOn;
    setSprintOn(next);
    onInputRef.current({ sprint: next });
  };

  const startClusterDrag = (side: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => {
    if (!customizeMode || !onUpdateLayout) {
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    dragClusterRef.current = {
      side,
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: side === 'left' ? controlLayout.leftX : controlLayout.rightX,
      origY: side === 'left' ? controlLayout.leftY : controlLayout.rightY,
    };
  };

  const moveClusterDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragClusterRef.current;
    if (!d || d.id !== e.pointerId || !onUpdateLayout) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.side === 'left') {
      onUpdateLayout({
        ...controlLayout,
        leftX: Math.max(-140, Math.min(160, Math.round(d.origX + dx))),
        leftY: Math.max(-160, Math.min(80, Math.round(d.origY + dy))),
      });
    } else {
      onUpdateLayout({
        ...controlLayout,
        rightX: Math.max(-160, Math.min(140, Math.round(d.origX + dx))),
        rightY: Math.max(-160, Math.min(80, Math.round(d.origY + dy))),
      });
    }
  };

  const endClusterDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && dragClusterRef.current && dragClusterRef.current.id !== e.pointerId) return;
    dragClusterRef.current = null;
  };

  const leftClusterStyle = {
    transform: `translate3d(${controlLayout.leftX}px, ${controlLayout.leftY}px, 0) scale(${controlLayout.scale})`,
    transformOrigin: 'bottom left',
  };
  const rightClusterStyle = {
    transform: `translate3d(${controlLayout.rightX}px, ${controlLayout.rightY}px, 0) scale(${controlLayout.scale})`,
    transformOrigin: 'bottom right',
  };

  const customizeOutline = customizeMode
    ? 'rounded-2xl border-2 border-dashed border-amber-400/90 bg-amber-500/10 p-2 cursor-move'
    : '';

  const customizeBanner = customizeMode && (
    <div className="pointer-events-auto fixed top-14 left-1/2 z-50 flex w-[92vw] max-w-md -translate-x-1/2 flex-col gap-2 rounded-xl border border-amber-400/60 bg-[#0b1117]/95 px-4 py-3 text-slate-100 shadow-2xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
          <Move className="h-4 w-4" />
          <span>Drag left &amp; right controls to reposition</span>
        </div>
        <button
          onClick={() => {
            onSaveLayout?.();
            onExitCustomize?.();
          }}
          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
        >
          <Check className="h-3.5 w-3.5" />
          Save
        </button>
      </div>
      <div className="flex items-center gap-3 text-[11px]">
        <span className="shrink-0 text-slate-300">Size {Math.round(controlLayout.scale * 100)}%</span>
        <input
          type="range"
          min={0.78}
          max={1.25}
          step={0.02}
          value={controlLayout.scale}
          onChange={(e) => onUpdateLayout?.({ ...controlLayout, scale: parseFloat(e.target.value) })}
          className="flex-1 accent-amber-500"
        />
        <button
          onClick={() => onUpdateLayout?.({ ...DEFAULT_CONTROL_LAYOUT })}
          className="rounded-md border border-white/20 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10"
        >
          Reset
        </button>
      </div>
    </div>
  );

  const bottomAnchor = dockOpen ? 'bottom-[74px] sm:bottom-20' : 'bottom-10 sm:bottom-12';
  const camBadge = cameraMode === 'cockpit' ? '3rd' : '1st';

  // =========================================================================
  // DRIVING / BOAT MODE: Indian Bikes Driving 3D Inspired Layout
  // =========================================================================
  if (vehicleDomain === 'land' || vehicleDomain === 'water') {
    const lightLabel = headlightMode === 'high' ? 'HI' : headlightMode === 'low' ? 'LO' : 'OFF';
    return (
      <>
      {customizeBanner}
      <div className={`pointer-events-none fixed inset-x-0 ${bottomAnchor} z-20 flex items-end justify-between px-3 sm:px-6`}>
        {/* Left Side: Steering Buttons OR Smooth Rotary Steering Wheel + Gear/Lights/Indicator Controls */}
        <div
          style={leftClusterStyle}
          onPointerDown={(e) => startClusterDrag('left', e)}
          onPointerMove={moveClusterDrag}
          onPointerUp={endClusterDrag}
          onPointerCancel={endClusterDrag}
          className={`pointer-events-auto flex flex-col items-start gap-2 ${customizeOutline}`}
        >
          <div className={`flex flex-wrap items-center gap-1.5 ${customizeMode ? 'pointer-events-none' : ''}`}>
            {vehicleDomain === 'land' && (
              <button
                onClick={onToggleReverseGear}
                className={`flex h-10 min-w-[50px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-bold shadow-lg transition ${
                  reverseGear
                    ? 'border-rose-400 bg-rose-700/90 text-white'
                    : 'border-white/25 bg-[#0b1117]/82 text-emerald-300'
                }`}
                aria-label="Toggle Reverse Gear"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {reverseGear ? 'REV' : 'DRV'}
              </button>
            )}
            {vehicleDomain === 'land' && onToggleHeadlights && (
              <button
                onClick={onToggleHeadlights}
                className={`flex h-10 min-w-[52px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-bold shadow-md ${
                  headlightMode === 'high'
                    ? 'border-sky-300 bg-sky-600/90 text-white'
                    : headlightMode === 'low'
                      ? 'border-amber-300 bg-amber-600/85 text-white'
                      : 'border-white/25 bg-[#0b1117]/82 text-slate-300'
                }`}
                aria-label="Toggle Headlights"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                {lightLabel}
              </button>
            )}
            {vehicleDomain === 'land' && onToggleIndicator && (
              <>
                <button
                  onClick={() => onToggleIndicator('left')}
                  className={`flex h-10 w-9 touch-none items-center justify-center rounded-xl border shadow-md ${
                    indicatorMode === 'left' || indicatorMode === 'hazard'
                      ? 'border-amber-300 bg-amber-500/95 text-slate-950'
                      : 'border-white/25 bg-[#0b1117]/82 text-slate-200'
                  }`}
                  aria-label="Left Indicator"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onToggleIndicator('right')}
                  className={`flex h-10 w-9 touch-none items-center justify-center rounded-xl border shadow-md ${
                    indicatorMode === 'right' || indicatorMode === 'hazard'
                      ? 'border-amber-300 bg-amber-500/95 text-slate-950'
                      : 'border-white/25 bg-[#0b1117]/82 text-slate-200'
                  }`}
                  aria-label="Right Indicator"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
            {vehicleDomain === 'land' && onToggleHazard && (
              <button
                onClick={onToggleHazard}
                className={`flex h-10 w-10 touch-none items-center justify-center rounded-xl border shadow-md ${
                  hazardOn ? 'border-amber-300 bg-amber-600/90 text-white' : 'border-white/25 bg-[#0b1117]/82 text-slate-100'
                }`}
                aria-label="Toggle Hazards"
              >
                <AlertTriangle className="h-4 w-4" />
              </button>
            )}
            {vehicleDomain === 'land' && onToggleDoors && (
              <button
                onClick={onToggleDoors}
                className={`flex h-10 w-10 touch-none items-center justify-center rounded-xl border shadow-md ${
                  doorsOpen ? 'border-amber-300 bg-amber-600/90 text-white' : 'border-white/25 bg-[#0b1117]/82 text-slate-100'
                }`}
                aria-label="Toggle Doors"
              >
                <DoorOpen className="h-4 w-4" />
              </button>
            )}
            {vehicleDomain === 'land' && onToggleWindows && (
              <button
                onClick={onToggleWindows}
                className={`flex h-10 w-10 touch-none items-center justify-center rounded-xl border shadow-md ${
                  windowsOpen ? 'border-sky-300 bg-sky-600/90 text-white' : 'border-white/25 bg-[#0b1117]/82 text-slate-100'
                }`}
                aria-label="Toggle Windows"
              >
                <PanelTop className="h-4 w-4" />
              </button>
            )}
          </div>

          {steeringMode === 'wheel' ? (
            <div
              ref={wheelRef}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (wheelPtr.current !== null) return;
                wheelPtr.current = { id: e.pointerId, startX: e.clientX };
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
              }}
              onPointerMove={(e) => {
                if (wheelPtr.current?.id === e.pointerId) updateWheel(e.clientX);
              }}
              onPointerUp={(e) => resetWheel(e.pointerId)}
              onPointerCancel={(e) => resetWheel(e.pointerId)}
              onLostPointerCapture={(e) => resetWheel(e.pointerId)}
              className="flex h-32 w-32 touch-none items-center justify-center rounded-full border-2 border-white/25 bg-[#0b1117]/55 shadow-2xl sm:h-36 sm:w-36"
              aria-label="Steering Wheel"
            >
              <svg
                ref={wheelVisualRef}
                viewBox="0 0 100 100"
                className="pointer-events-none h-28 w-28 text-slate-200 transition-transform duration-75 sm:h-32 sm:w-32"
              >
                <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="9" />
                <circle cx="50" cy="50" r="42" fill="none" stroke="#f59e0b" strokeWidth="3" strokeDasharray="16 248" strokeDashoffset="8" />
                <line x1="12" y1="50" x2="88" y2="50" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
                <line x1="50" y1="50" x2="50" y2="88" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
                <circle cx="50" cy="50" r="11" fill="#1e293b" stroke="#f59e0b" strokeWidth="2.5" />
              </svg>
            </div>
          ) : (
            <div className="flex items-center gap-2.5" onContextMenu={(e) => e.preventDefault()}>
              <button
                onPointerDown={(e) =>
                  startHold('left', e, (active) => {
                    pedalStateRef.current.left = active;
                    syncPedalsAndSteer();
                  })
                }
                onPointerUp={(e) =>
                  endHold('left', e, (active) => {
                    pedalStateRef.current.left = active;
                    syncPedalsAndSteer();
                  })
                }
                onPointerCancel={(e) =>
                  endHold('left', e, (active) => {
                    pedalStateRef.current.left = active;
                    syncPedalsAndSteer();
                  })
                }
                onLostPointerCapture={(e) =>
                  endHold('left', e, (active) => {
                    pedalStateRef.current.left = active;
                    syncPedalsAndSteer();
                  })
                }
                className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl border-2 border-white/30 bg-[#0b1117]/75 text-white shadow-xl active:border-amber-300 active:bg-amber-600/85 sm:h-20 sm:w-20"
                aria-label="Steer Left"
              >
                <ArrowLeft className="pointer-events-none h-8 w-8" />
              </button>
              <button
                onPointerDown={(e) =>
                  startHold('right', e, (active) => {
                    pedalStateRef.current.right = active;
                    syncPedalsAndSteer();
                  })
                }
                onPointerUp={(e) =>
                  endHold('right', e, (active) => {
                    pedalStateRef.current.right = active;
                    syncPedalsAndSteer();
                  })
                }
                onPointerCancel={(e) =>
                  endHold('right', e, (active) => {
                    pedalStateRef.current.right = active;
                    syncPedalsAndSteer();
                  })
                }
                onLostPointerCapture={(e) =>
                  endHold('right', e, (active) => {
                    pedalStateRef.current.right = active;
                    syncPedalsAndSteer();
                  })
                }
                className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl border-2 border-white/30 bg-[#0b1117]/75 text-white shadow-xl active:border-amber-300 active:bg-amber-600/85 sm:h-20 sm:w-20"
                aria-label="Steer Right"
              >
                <ArrowRight className="pointer-events-none h-8 w-8" />
              </button>
            </div>
          )}
        </div>

        {/* Right Side: Camera/Phone/Horn/Exit + Handbrake + Brake & Accelerator Pedals */}
        <div
          style={rightClusterStyle}
          onPointerDown={(e) => startClusterDrag('right', e)}
          onPointerMove={moveClusterDrag}
          onPointerUp={endClusterDrag}
          onPointerCancel={endClusterDrag}
          className={`pointer-events-auto flex flex-col items-end gap-2 ${customizeOutline}`}
        >
          <div className={`flex flex-wrap items-center justify-end gap-1.5 ${customizeMode ? 'pointer-events-none' : ''}`}>
            {vehicleDomain === 'land' && (
              <button
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => startHold('handbrake', e, (active) => onInputRef.current({ handbrake: active }))}
                onPointerUp={(e) => endHold('handbrake', e, (active) => onInputRef.current({ handbrake: active }))}
                onPointerCancel={(e) => endHold('handbrake', e, (active) => onInputRef.current({ handbrake: active }))}
                onLostPointerCapture={(e) => endHold('handbrake', e, (active) => onInputRef.current({ handbrake: active }))}
                className="flex h-10 min-w-[50px] touch-none items-center justify-center rounded-xl border border-rose-400/50 bg-rose-950/80 px-2 text-[10px] font-bold text-rose-100 shadow-lg active:bg-rose-600"
                aria-label="Handbrake"
              >
                H-BRK
              </button>
            )}
            <button
              onClick={onHorn}
              className="flex h-10 w-10 touch-none items-center justify-center rounded-xl border border-white/25 bg-[#0b1117]/82 text-slate-100 shadow-lg active:bg-amber-600"
              aria-label="Horn"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            {onOpenPhone && (
              <button
                onClick={onOpenPhone}
                className="flex h-10 w-10 touch-none items-center justify-center rounded-xl border border-emerald-400/50 bg-[#0b1117]/82 text-emerald-300 shadow-lg active:bg-emerald-600 active:text-white"
                aria-label="Open Phone"
              >
                <Smartphone className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={onToggleFirstPerson}
              className="flex h-10 min-w-[46px] touch-none items-center justify-center gap-1 rounded-xl border border-white/25 bg-[#0b1117]/82 px-2 text-[11px] font-bold text-slate-100 shadow-lg active:bg-amber-600"
              aria-label="Switch 1st or 3rd Person Camera"
            >
              <Camera className="h-4 w-4" />
              <span>{camBadge}</span>
            </button>
            <button
              onClick={onEnterVehicle}
              className="flex h-11 min-w-[54px] touch-none items-center justify-center gap-1 rounded-xl border-2 border-amber-300/80 bg-amber-600/95 px-2.5 text-xs font-bold text-white shadow-xl active:bg-amber-500"
              aria-label="Exit Vehicle"
            >
              <Car className="h-4 w-4" />
              <span>Exit</span>
            </button>
          </div>

          {/* Pedals Row: Brake + Accelerator */}
          <div className="flex items-end gap-2.5" onContextMenu={(e) => e.preventDefault()}>
            <button
              onPointerDown={(e) =>
                startHold('brake', e, (active) => {
                  pedalStateRef.current.brake = active;
                  syncPedalsAndSteer();
                })
              }
              onPointerUp={(e) =>
                endHold('brake', e, (active) => {
                  pedalStateRef.current.brake = active;
                  syncPedalsAndSteer();
                })
              }
              onPointerCancel={(e) =>
                endHold('brake', e, (active) => {
                  pedalStateRef.current.brake = active;
                  syncPedalsAndSteer();
                })
              }
              onLostPointerCapture={(e) =>
                endHold('brake', e, (active) => {
                  pedalStateRef.current.brake = active;
                  syncPedalsAndSteer();
                })
              }
              className="flex h-20 w-14 touch-none flex-col items-center justify-center rounded-xl border-2 border-rose-300/60 bg-rose-950/80 text-rose-100 shadow-xl active:bg-rose-600 sm:h-24 sm:w-16"
              aria-label="Brake Pedal"
            >
              <span className="pointer-events-none text-[11px] font-extrabold tracking-wide">BRAKE</span>
            </button>
            <button
              onPointerDown={(e) =>
                startHold('gas', e, (active) => {
                  pedalStateRef.current.gas = active;
                  syncPedalsAndSteer();
                })
              }
              onPointerUp={(e) =>
                endHold('gas', e, (active) => {
                  pedalStateRef.current.gas = active;
                  syncPedalsAndSteer();
                })
              }
              onPointerCancel={(e) =>
                endHold('gas', e, (active) => {
                  pedalStateRef.current.gas = active;
                  syncPedalsAndSteer();
                })
              }
              onLostPointerCapture={(e) =>
                endHold('gas', e, (active) => {
                  pedalStateRef.current.gas = active;
                  syncPedalsAndSteer();
                })
              }
              className={`flex h-24 w-16 touch-none flex-col items-center justify-center rounded-xl border-2 shadow-xl sm:h-28 sm:w-20 ${
                reverseGear
                  ? 'border-amber-300/80 bg-amber-800/85 text-amber-50 active:bg-amber-600'
                  : 'border-emerald-300/80 bg-emerald-800/85 text-emerald-50 active:bg-emerald-600'
              }`}
              aria-label="Accelerator Pedal"
            >
              <ArrowUp className="pointer-events-none h-5 w-5" />
              <span className="pointer-events-none mt-0.5 text-[11px] font-extrabold tracking-wider">{reverseGear ? 'REV' : 'GAS'}</span>
            </button>
          </div>
        </div>
      </div>
      </>
    );
  }

  // =========================================================================
  // ON-FOOT & HELICOPTER MODE: Large Transparent Bottom-Left Joystick + Ergonomic Right Thumb Buttons
  // =========================================================================
  return (
    <>
    {customizeBanner}
    <div className={`pointer-events-none fixed inset-x-0 ${bottomAnchor} z-20 flex items-end justify-between px-3 sm:px-6`}>
      {/* Large Transparent Analog Movement Joystick */}
      <div
        style={leftClusterStyle}
        onPointerDown={(e) => {
          if (customizeMode) startClusterDrag('left', e);
        }}
        onPointerMove={(e) => {
          if (customizeMode) moveClusterDrag(e);
        }}
        onPointerUp={customizeMode ? endClusterDrag : undefined}
        onPointerCancel={customizeMode ? endClusterDrag : undefined}
        className={`pointer-events-auto ${customizeOutline}`}
      >
        <div
          ref={padRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (customizeMode) return;
            e.stopPropagation();
            if (activePtr.current !== null) return;
            activePtr.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore
            }
            cachePadMetrics();
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!customizeMode && activePtr.current === e.pointerId) updateStick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => resetStick(e.pointerId)}
          onPointerCancel={(e) => resetStick(e.pointerId)}
          onLostPointerCapture={(e) => resetStick(e.pointerId)}
          className="relative flex h-32 w-32 touch-none items-center justify-center rounded-full border-2 border-white/30 bg-[#0b1117]/40 shadow-xl sm:h-36 sm:w-36"
          aria-label="Movement Joystick"
        >
          <div className="pointer-events-none h-20 w-20 rounded-full border border-white/20" />
          <div
            ref={knobRef}
            style={{ transform: 'translate3d(0px, 0px, 0)', willChange: 'transform' }}
            className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-amber-200/85 bg-amber-500/80 shadow-lg"
          />
        </div>
      </div>

      {/* Right-Side Clean Non-Overlapping Action Cluster */}
      <div
        style={rightClusterStyle}
        onPointerDown={(e) => startClusterDrag('right', e)}
        onPointerMove={moveClusterDrag}
        onPointerUp={endClusterDrag}
        onPointerCancel={endClusterDrag}
        className={`pointer-events-auto flex flex-col items-end gap-2 ${customizeOutline}`}
      >
        <div className={`flex flex-col items-end gap-2 ${customizeMode ? 'pointer-events-none' : ''}`}>
        {vehicleDomain === 'air' && (
          <div className="flex gap-2" onContextMenu={(e) => e.preventDefault()}>
            <button
              onPointerDown={(e) => startHold('heliUp', e, (active) => onInputRef.current({ heliUp: active }))}
              onPointerUp={(e) => endHold('heliUp', e, (active) => onInputRef.current({ heliUp: active }))}
              onPointerCancel={(e) => endHold('heliUp', e, (active) => onInputRef.current({ heliUp: active }))}
              onLostPointerCapture={(e) => endHold('heliUp', e, (active) => onInputRef.current({ heliUp: active }))}
              className="flex h-12 w-12 touch-none items-center justify-center rounded-full border border-white/30 bg-[#0b1117]/85 text-white active:bg-amber-600"
              aria-label="Ascend"
            >
              <ArrowUp className="pointer-events-none h-5 w-5" />
            </button>
            <button
              onPointerDown={(e) => startHold('heliDown', e, (active) => onInputRef.current({ heliDown: active }))}
              onPointerUp={(e) => endHold('heliDown', e, (active) => onInputRef.current({ heliDown: active }))}
              onPointerCancel={(e) => endHold('heliDown', e, (active) => onInputRef.current({ heliDown: active }))}
              onLostPointerCapture={(e) => endHold('heliDown', e, (active) => onInputRef.current({ heliDown: active }))}
              className="flex h-12 w-12 touch-none items-center justify-center rounded-full border border-white/30 bg-[#0b1117]/85 text-white active:bg-amber-600"
              aria-label="Descend"
            >
              <ArrowDown className="pointer-events-none h-5 w-5" />
            </button>
          </div>
        )}

        {/* Top Row: Sprint, Crouch, Sit/Stand, Phone, 1st/3rd Camera */}
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {!vehicleDomain && (
            <>
              <button
                onClick={toggleSprint}
                className={`flex h-10 min-w-[48px] touch-none items-center justify-center gap-1 rounded-full border px-2 text-[11px] font-semibold shadow-md ${
                  sprintOn ? 'border-amber-300 bg-amber-600/90 text-white' : 'border-white/25 bg-[#0b1117]/82 text-slate-100'
                }`}
                aria-label="Sprint"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Run</span>
              </button>
              {onToggleCrouch && (
                <button
                  onClick={onToggleCrouch}
                  className={`flex h-10 w-10 touch-none items-center justify-center rounded-full border shadow-md ${
                    isCrouching ? 'border-sky-300 bg-sky-600/90 text-white' : 'border-white/25 bg-[#0b1117]/82 text-slate-100'
                  }`}
                  aria-label="Crouch"
                  title="Crouch (Ctrl / B)"
                >
                  <UserMinus className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={onSitToggle}
                className={`flex h-10 w-10 touch-none items-center justify-center rounded-full border shadow-md ${
                  isSitting ? 'border-emerald-300 bg-emerald-600/90 text-white' : 'border-white/25 bg-[#0b1117]/82 text-slate-100'
                }`}
                aria-label="Sit or Stand"
                title="Sit / Stand (X)"
              >
                <Armchair className="h-4 w-4" />
              </button>
            </>
          )}
          {onOpenPhone && (
            <button
              onClick={onOpenPhone}
              className="flex h-10 w-10 touch-none items-center justify-center rounded-full border border-emerald-400/50 bg-[#0b1117]/82 text-emerald-300 shadow-md active:bg-emerald-600 active:text-white"
              aria-label="Open Phone"
              title="Open Phone"
            >
              <Smartphone className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={onToggleFirstPerson}
            className="flex h-10 min-w-[48px] touch-none items-center justify-center gap-1 rounded-full border border-white/25 bg-[#0b1117]/82 px-2 text-[11px] font-semibold text-slate-100 shadow-md active:bg-amber-600"
            aria-label="Switch 1st or 3rd Person Camera"
          >
            <Camera className="h-4 w-4" />
            <span>{camBadge}</span>
          </button>
        </div>

        {/* Bottom Primary Row: Punch, Interact, Jump, Enter Vehicle */}
        <div className="flex items-center gap-2">
          {!vehicleDomain && (
            <button
              onClick={onAttack}
              className="flex h-12 w-12 touch-none flex-col items-center justify-center rounded-full border border-rose-400/60 bg-rose-900/85 text-rose-100 shadow-md active:bg-rose-600"
              aria-label="Punch"
              title="Punch (J)"
            >
              <Hand className="h-4 w-4" />
              <span className="text-[9px] font-bold">Punch</span>
            </button>
          )}
          <button
            onClick={onInteract}
            className="flex h-12 w-12 touch-none flex-col items-center justify-center rounded-full border border-emerald-400/65 bg-emerald-900/85 text-emerald-100 shadow-lg active:bg-emerald-600"
            aria-label="Interact"
            title="Interact (E)"
          >
            <MessageCircle className="h-4 w-4" />
            <span className="text-[9px] font-bold">Use</span>
          </button>
          {!vehicleDomain && (
            <button
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => startHold('jump', e, (active) => onInputRef.current({ jump: active }))}
              onPointerUp={(e) => endHold('jump', e, (active) => onInputRef.current({ jump: active }))}
              onPointerCancel={(e) => endHold('jump', e, (active) => onInputRef.current({ jump: active }))}
              onLostPointerCapture={(e) => endHold('jump', e, (active) => onInputRef.current({ jump: active }))}
              className="flex h-13 min-w-[54px] touch-none flex-col items-center justify-center rounded-full border border-white/30 bg-[#0b1117]/85 px-2.5 text-white shadow-lg active:bg-amber-600"
              aria-label="Jump"
            >
              <ArrowUp className="pointer-events-none h-4 w-4" />
              <span className="pointer-events-none text-[10px] font-bold">Jump</span>
            </button>
          )}
          <button
            onClick={onEnterVehicle}
            className="flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 border-amber-300/85 bg-amber-600/95 text-white shadow-xl active:bg-amber-500"
            aria-label="Enter or Exit Vehicle"
            title="Enter / Exit Vehicle"
          >
            <Car className="h-5 w-5" />
            <span className="text-[9px] font-bold">{vehicleDomain ? 'Exit' : 'Drive'}</span>
          </button>
        </div>
        </div>
      </div>
    </div>
    </>
  );
}
