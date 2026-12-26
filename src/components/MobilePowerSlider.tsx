import { useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';

interface MobilePowerSliderProps {
  disabled: boolean;
  power: number;
  isBoosted: boolean;
  pullLabel: string;
  cancelLabel: string;
  onChangePower: (power: number, isCharging: boolean) => void;
  onRelease: () => void;
  onCancel: () => void;
}

/**
 * Dedicated vertical cue pull-back Power Slider for mobile touch-separated play.
 * - Pull downward from the top to charge smoothly (0% -> 100%)
 * - Slide back up to the top (0% cancel zone) and release to cancel safely
 * - Release below the cancel threshold to fire cleanly without shifting aim angle
 */
export function MobilePowerSlider({
  disabled,
  power,
  isBoosted,
  pullLabel,
  cancelLabel,
  onChangePower,
  onRelease,
  onCancel,
}: MobilePowerSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const startYRef = useRef<number>(0);
  const lastPowerRef = useRef<number>(0);
  const [dragging, setDragging] = useState(false);

  const computePowerFromClientY = (clientY: number): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const usableHeight = Math.max(80, rect.height - 36);
    const delta = clientY - startYRef.current;
    // Allow both relative pull-down from touch point OR absolute position inside track
    const absNorm = (clientY - rect.top - 18) / usableHeight;
    const relNorm = delta / (usableHeight * 0.85);
    // Blend naturally: if user started near top, relNorm & absNorm match; if user touched mid-rail, relNorm still starts at 0!
    const norm = Math.max(0, Math.min(1, startYRef.current - rect.top < 44 ? absNorm : relNorm));
    return norm;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (activePointerRef.current !== null) return;
    e.preventDefault();
    activePointerRef.current = e.pointerId;
    startYRef.current = e.clientY;
    lastPowerRef.current = 0;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    onChangePower(0, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    const nextPower = computePowerFromClientY(e.clientY);
    lastPowerRef.current = nextPower;
    onChangePower(nextPower, true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    activePointerRef.current = null;
    setDragging(false);
    const releasePower = lastPowerRef.current;
    lastPowerRef.current = 0;
    if (releasePower < GAME_CONFIG.physics.minReleasePower) {
      onCancel();
    } else {
      onRelease();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    activePointerRef.current = null;
    lastPowerRef.current = 0;
    setDragging(false);
    onCancel();
  };

  const pct = Math.round(power * 100);
  const isCancelZone = dragging && power < GAME_CONFIG.physics.minReleasePower;
  const isFull = pct >= 99;

  return (
    <div className="flex flex-col items-center gap-1.5 select-none touch-none shrink-0 h-full justify-center">
      {/* Live Power Readout */}
      <div
        className={`text-[11px] font-mono font-black px-2 py-0.5 rounded-full border text-center min-w-[54px] transition-colors ${
          isCancelZone
            ? 'bg-slate-800 border-slate-500 text-slate-300'
            : isFull || isBoosted
              ? 'bg-orange-500/25 border-orange-400 text-orange-200'
              : dragging
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-slate-950/65 border-white/10 text-slate-300'
        }`}
      >
        {isCancelZone ? cancelLabel : `${pct}%${isBoosted ? '×2' : ''}`}
      </div>

      {/* Vertical Cue Pull-Back Track (min 56px wide for effortless thumb grab) */}
      <div
        ref={trackRef}
        role="slider"
        aria-label={pullLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className={`relative w-14 flex-1 min-h-[140px] max-h-[320px] rounded-2xl border-2 overflow-hidden touch-none flex flex-col items-center transition-all ${
          disabled
            ? 'bg-slate-950/45 border-white/10 opacity-45 cursor-not-allowed'
            : isFull
              ? 'bg-slate-950/80 border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.6)]'
              : dragging
                ? 'bg-slate-950/80 border-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.4)]'
                : 'bg-slate-900/70 border-white/20 active:border-emerald-400'
        }`}
      >
        {/* Top Cancel Zone Indicator */}
        <div className="w-full py-1 text-center text-[9px] font-bold uppercase tracking-wider text-slate-300 border-b border-white/10 bg-slate-900/55 z-10">
          {dragging ? cancelLabel : pullLabel}
        </div>

        {/* Dynamic Vertical Power Fill (top -> down) */}
        <div
          className={`absolute inset-x-0 top-0 transition-[height] duration-75 ${
            isFull
              ? 'bg-gradient-to-b from-amber-400 via-orange-500 to-rose-600 opacity-85'
              : isBoosted
                ? 'bg-gradient-to-b from-amber-400/75 via-orange-500/80 to-rose-600/90'
                : 'bg-gradient-to-b from-emerald-400/70 via-lime-400/75 to-amber-400/85'
          }`}
          style={{ height: `${pct}%` }}
        />

        {/* Tick Marks */}
        <div className="pointer-events-none absolute inset-x-2 top-8 bottom-3 flex flex-col justify-between opacity-30">
          <div className="h-px bg-white/50" />
          <div className="h-px bg-white/50" />
          <div className="h-px bg-white/50" />
          <div className="h-px bg-white/50" />
        </div>

        {/* Tactile Mini Cue-Stick Handle sliding downward with power */}
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center transition-[top] duration-75"
          style={{ top: `calc(24px + ${Math.min(82, pct * 0.78)}%)` }}
        >
          <div
            className={`w-10 h-6 rounded-xl border-2 flex items-center justify-center shadow-lg ${
              isFull
                ? 'bg-orange-400 border-amber-100 text-slate-950'
                : dragging
                  ? 'bg-emerald-400 border-emerald-100 text-slate-950'
                  : 'bg-slate-200 border-white text-slate-900'
            }`}
          >
            {isFull || isBoosted ? (
              <Flame className="w-3.5 h-3.5 fill-current" />
            ) : (
              <div className="flex flex-col gap-0.5">
                <span className="block w-4 h-0.5 bg-slate-900 rounded-full" />
                <span className="block w-4 h-0.5 bg-slate-900 rounded-full" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
