/**
 * Pure timing curves for Vera's silk-thread effects.
 *
 * Keeping these transitions separate from Canvas drawing lets the same numbers be
 * regression-checked in Node and keeps every visual duration in one small file.
 * All times are seconds.
 */
export const WEAVER_THREAD_EXTEND_SEC = 0.15;
export const WEAVER_THREAD_TIGHTEN_START_SEC = 0.075;
export const WEAVER_THREAD_TIGHTEN_SEC = 0.195;
export const WEAVER_THREAD_CONNECT_SEC =
  WEAVER_THREAD_TIGHTEN_START_SEC + WEAVER_THREAD_TIGHTEN_SEC;

export const WEAVER_THREAD_STEADY_WIDTH = 1.35;

/** Reverse-impulse burst: light crosses the thread, then the far-ball halo fades. */
export const WEAVER_THREAD_BURST_TRAVEL_SEC = 0.16;
export const WEAVER_THREAD_BURST_SEC = 0.34;
const WEAVER_THREAD_BURST_TRAVEL_FRACTION =
  WEAVER_THREAD_BURST_TRAVEL_SEC / WEAVER_THREAD_BURST_SEC;

export interface WeaverThreadConnectionFrame {
  /** How much of the thread has reached from the first ball toward the second (0..1). */
  extension: number;
  /** 0 = just leaving the selection state, 1 = taut and settled. */
  tightening: number;
  /** Tiny elastic bow in pixels; zero before setting and again when fully taut. */
  bowOffset: number;
  /** Short highlight at the far endpoint when the extending thread reaches it. */
  completionGlow: number;
  /** Thread width during the tightening transition (settles to STEADY_WIDTH). */
  lineWidth: number;
}

export interface WeaverThreadBurstFrame {
  /** Position of the light head along the thread (0 = hit ball, 1 = far ball). */
  headProgress: number;
  /** Has the light reached the far ball? */
  arrived: boolean;
  /** 0..1 fade progress of the far-ball halo after arrival. */
  haloProgress: number;
  /** Residual dissolving thread opacity. */
  lineAlpha: number;
  /** Brightness of the travelling light packet; fades just after arrival. */
  pulseAlpha: number;
  /** Elastic far-ball halo opacity. */
  haloAlpha: number;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const easeOutCubic = (value: number): number => 1 - Math.pow(1 - value, 3);

export function getWeaverThreadConnectionFrame(
  elapsedSec: number
): WeaverThreadConnectionFrame {
  const elapsed = Math.max(0, elapsedSec);
  const extension = easeOutCubic(
    clamp01(elapsed / WEAVER_THREAD_EXTEND_SEC)
  );
  const tightening = easeOutCubic(
    clamp01(
      (elapsed - WEAVER_THREAD_TIGHTEN_START_SEC) /
        WEAVER_THREAD_TIGHTEN_SEC
    )
  );
  // One gentle overshoot of the curve that settles to a straight, taut thread.
  const bowOffset =
    2.6 * Math.sin(Math.PI * tightening) * (1 - tightening);
  const sinceArrival = elapsed - WEAVER_THREAD_EXTEND_SEC;
  const completionGlow =
    sinceArrival < 0
      ? 0
      : Math.pow(clamp01(1 - sinceArrival / 0.16), 2);
  return {
    extension,
    tightening,
    bowOffset,
    completionGlow,
    lineWidth:
      WEAVER_THREAD_STEADY_WIDTH +
      0.34 * (1 - tightening),
  };
}

export function getWeaverThreadBurstFrame(
  progress: number
): WeaverThreadBurstFrame {
  const t = clamp01(progress);
  const travelRaw = clamp01(t / WEAVER_THREAD_BURST_TRAVEL_FRACTION);
  const arrived = t >= WEAVER_THREAD_BURST_TRAVEL_FRACTION;
  const haloProgress = arrived
    ? clamp01(
        (t - WEAVER_THREAD_BURST_TRAVEL_FRACTION) /
          (1 - WEAVER_THREAD_BURST_TRAVEL_FRACTION)
      )
    : 0;
  const settle = Math.pow(1 - haloProgress, 2);
  return {
    headProgress: travelRaw,
    arrived,
    haloProgress,
    lineAlpha: arrived
      ? 0.52 * settle
      : 0.62 - 0.1 * travelRaw,
    pulseAlpha: arrived ? Math.pow(1 - haloProgress, 3) : 1,
    haloAlpha: arrived ? settle : 0,
  };
}
