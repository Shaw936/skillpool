import { GAME_CONFIG } from '../config/gameConfig';
import type { ConveyorBeltState, PlayerId, Vec2 } from '../types/game';

export type ConveyorPlacementStage = 'position' | 'direction';

export interface ConveyorPreviewState {
  x: number;
  y: number;
  angleRad: number;
  /** Stage 1 places the footprint; stage 2 aims the belt with pointer/finger movement */
  stage: ConveyorPlacementStage;
}

/** Local-only visual timing for a belt scale transition (never serialized). */
export interface ConveyorScaleAnimation {
  beltId: number;
  kind: 'restore' | 'shrink';
  fromScale: number;
  toScale: number;
  startedAt: number;
}

/** Animation maps use owner + belt id because mirror matches can both allocate id 1. */
export function conveyorScaleAnimationKey(owner: PlayerId, beltId: number): string {
  return `${owner}:${beltId}`;
}

/** Serialized hint so remote clients can replay a recharge from its true pre-recharge size. */
export interface ConveyorRechargeHint {
  beltId: number;
  owner: PlayerId;
  fromScale: number;
}

/** Pure scale change between two snapshots, before a local start timestamp is attached. */
export interface ConveyorScaleTransition {
  beltId: number;
  owner: PlayerId;
  kind: 'restore' | 'shrink';
  fromScale: number;
  toScale: number;
}

/** Total length of the opponent-turn recharge effect in milliseconds. */
export const CONVEYOR_RESTORE_TOTAL_MS =
  GAME_CONFIG.skills.celeste.restoreWakeMs +
  GAME_CONFIG.skills.celeste.restoreExtendMs +
  GAME_CONFIG.skills.celeste.restoreSettleMs;

/** Total length of the pot-triggered contraction animation in milliseconds. */
export const CONVEYOR_SHRINK_TOTAL_MS = GAME_CONFIG.skills.celeste.shrinkAnimMs;

/** Size multiplier for a newly placed belt. */
export const CONVEYOR_INITIAL_SIZE_SCALE = GAME_CONFIG.skills.celeste.initialSizeScale;

function conveyorSizeScaleForStep(step: number): number {
  const { potShrinkFactor } = GAME_CONFIG.skills.celeste;
  return CONVEYOR_INITIAL_SIZE_SCALE * potShrinkFactor ** step;
}

export const CONVEYOR_MIN_SIZE_SCALE = conveyorSizeScaleForStep(
  GAME_CONFIG.skills.celeste.maxShrinkCount
);

/** Belt scales are quantized so the capped shrink steps stay exact across the wire. */
function conveyorShrinkStepForScale(scale: number): number {
  const { potShrinkFactor, maxShrinkCount } = GAME_CONFIG.skills.celeste;
  if (scale >= CONVEYOR_INITIAL_SIZE_SCALE) return 0;
  const rawStep =
    Math.log(Math.max(CONVEYOR_MIN_SIZE_SCALE, scale) / CONVEYOR_INITIAL_SIZE_SCALE) /
    Math.log(potShrinkFactor);
  return Math.min(maxShrinkCount, Math.max(0, Math.round(rawStep)));
}

export function clampConveyorSizeScale(raw: unknown): number {
  const scale =
    typeof raw === 'number' && Number.isFinite(raw) ? raw : CONVEYOR_INITIAL_SIZE_SCALE;
  return conveyorSizeScaleForStep(conveyorShrinkStepForScale(scale));
}

export function conveyorBeltSizeScale(belt: ConveyorBeltState): number {
  return clampConveyorSizeScale(belt.sizeScale);
}

export function normalizeConveyorAngle(angleRad: number): number {
  const tau = Math.PI * 2;
  let a = angleRad % tau;
  if (a > Math.PI) a -= tau;
  if (a <= -Math.PI) a += tau;
  return a;
}

/**
 * Keeps the belt anchor inside the drawn table (felt + wooden rail) so it can always be
 * picked up again. The footprint itself is NOT fitted to the felt: it may overhang any
 * edge, and the renderer clips the overflowing part. Physics already ignores points
 * outside the playing surface, so the off-table part has no effect.
 */
export function clampConveyorCenter(pos: Vec2): Vec2 {
  const { playWidth: W, playHeight: H, railWidth } = GAME_CONFIG.table;
  return {
    x: Math.max(-railWidth, Math.min(W + railWidth, pos.x)),
    y: Math.max(-railWidth, Math.min(H + railWidth, pos.y)),
  };
}

/**
 * Stage 2 direction picking: the belt points from its chosen center toward the pointer.
 * Tiny movements near the pivot keep the previous angle to avoid jitter when clicking
 * or placing a finger on the pivot.
 */
export function aimConveyorToward(
  preview: ConveyorPreviewState,
  pointer: Vec2
): ConveyorPreviewState {
  if (preview.stage !== 'direction') return preview;
  const dx = pointer.x - preview.x;
  const dy = pointer.y - preview.y;
  if (Math.hypot(dx, dy) < GAME_CONFIG.skills.celeste.directionMinRadius) {
    return preview;
  }
  const angleRad = normalizeConveyorAngle(Math.atan2(dy, dx));
  return { ...preview, angleRad };
}

export function createConveyorBelt(
  id: number,
  owner: PlayerId,
  pos: Vec2,
  angleRad: number
): ConveyorBeltState {
  const angle = normalizeConveyorAngle(angleRad);
  const center = clampConveyorCenter(pos);
  return {
    id,
    owner,
    x: center.x,
    y: center.y,
    dirX: Math.cos(angle),
    dirY: Math.sin(angle),
    sizeScale: CONVEYOR_INITIAL_SIZE_SCALE,
    awaitingOwnerNextTurn: false,
  };
}

/** Copies belts for broadcast/local snapshots so later mutations never alias sent state. */
export function cloneConveyorBelts(belts: ConveyorBeltState[]): ConveyorBeltState[] {
  return belts.map((belt) => ({ ...belt }));
}

/**
 * Validates synced belt state from another client (or a spectator snapshot).
 * Returns null for a missing/malformed payload (old client) so callers can keep
 * their existing valid state; otherwise returns at most one normalized belt per owner.
 */
export function parseSharedConveyorBelts(raw: unknown): ConveyorBeltState[] | null {
  if (!Array.isArray(raw)) return null;
  const byOwner = new Map<PlayerId, ConveyorBeltState>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Partial<ConveyorBeltState>;
    if (b.owner !== 1 && b.owner !== 2) continue;
    if (typeof b.id !== 'number' || !Number.isInteger(b.id)) continue;
    if (
      typeof b.x !== 'number' ||
      typeof b.y !== 'number' ||
      typeof b.dirX !== 'number' ||
      typeof b.dirY !== 'number' ||
      !Number.isFinite(b.x) ||
      !Number.isFinite(b.y) ||
      !Number.isFinite(b.dirX) ||
      !Number.isFinite(b.dirY)
    ) {
      continue;
    }
    const length = Math.hypot(b.dirX, b.dirY);
    if (length < 1e-6) continue;
    const center = clampConveyorCenter({ x: b.x, y: b.y });
    byOwner.set(b.owner, {
      id: b.id,
      owner: b.owner,
      x: center.x,
      y: center.y,
      dirX: b.dirX / length,
      dirY: b.dirY / length,
      sizeScale: clampConveyorSizeScale(b.sizeScale),
      awaitingOwnerNextTurn: b.awaitingOwnerNextTurn === true,
    });
  }
  return [...byOwner.values()];
}

/** Validates a synced placement preview; null means no active preview. */
export function parseSharedConveyorPreview(raw: unknown): ConveyorPreviewState | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<ConveyorPreviewState>;
  if (p.stage !== 'position' && p.stage !== 'direction') return null;
  if (
    typeof p.x !== 'number' ||
    typeof p.y !== 'number' ||
    typeof p.angleRad !== 'number' ||
    !Number.isFinite(p.x) ||
    !Number.isFinite(p.y) ||
    !Number.isFinite(p.angleRad)
  ) {
    return null;
  }
  const center = clampConveyorCenter({ x: p.x, y: p.y });
  return {
    x: center.x,
    y: center.y,
    angleRad: normalizeConveyorAngle(p.angleRad),
    stage: p.stage,
  };
}

/**
 * A grounded ball is driven when its center is inside the belt rectangle.
 * Shared by physics so visuals and forces describe the exact same surface.
 */
export function isPointOnConveyor(
  x: number,
  y: number,
  belt: ConveyorBeltState
): boolean {
  const { beltLength, beltWidth } = GAME_CONFIG.skills.celeste;
  const dx = x - belt.x;
  const dy = y - belt.y;
  const along = dx * belt.dirX + dy * belt.dirY;
  const scale = conveyorBeltSizeScale(belt);
  if (Math.abs(along) > (beltLength * scale) / 2) return false;
  const across = -dx * belt.dirY + dy * belt.dirX;
  return Math.abs(across) <= (beltWidth * scale) / 2;
}

/**
 * Collects one belt id per successful pot that used that belt.
 * A qualifying pot is an object ball that was struck by the real cue ball this stroke,
 * passed through the belt at some point, and was pocketed successfully.
 */
export function collectBeltAssistedPotBeltIds(
  belts: ConveyorBeltState[],
  successfulPottedBallIds: readonly number[],
  cueHitBallIds: ReadonlySet<number>,
  beltContacts: ReadonlyMap<number, ReadonlySet<number>>
): number[] {
  const usedBelts: number[] = [];
  for (const ballId of new Set(successfulPottedBallIds)) {
    if (ballId <= 0 || !cueHitBallIds.has(ballId)) continue;
    for (const belt of belts) {
      if (beltContacts.get(belt.id)?.has(ballId)) usedBelts.push(belt.id);
    }
  }
  return usedBelts;
}

/** Applies one compounding size step per belt-assisted pot, capped at the configured step count. */
export function shrinkConveyorBeltsForPots(
  belts: ConveyorBeltState[],
  usedBeltIds: readonly number[]
): ConveyorBeltState[] {
  if (usedBeltIds.length === 0) return belts;
  const counts = new Map<number, number>();
  for (const beltId of usedBeltIds) {
    counts.set(beltId, (counts.get(beltId) ?? 0) + 1);
  }
  const factor = GAME_CONFIG.skills.celeste.potShrinkFactor;
  const maxSteps = GAME_CONFIG.skills.celeste.maxShrinkCount;
  return belts.map((belt) => {
    const count = counts.get(belt.id) ?? 0;
    if (count === 0) return belt;
    const currentScale = conveyorBeltSizeScale(belt);
    const currentStep = conveyorShrinkStepForScale(currentScale);
    const nextStep = Math.min(maxSteps, currentStep + count);
    if (nextStep === currentStep) return belt;
    return {
      ...belt,
      sizeScale: CONVEYOR_INITIAL_SIZE_SCALE * factor ** nextStep,
    };
  });
}

/**
 * Computes visual scale transitions between two belt snapshots.
 * New snapshots carry explicit recharge hints because a pot followed by recharge can
 * end at the same size the receiver last saw. Old snapshots fall back to comparing by
 * both owner and belt id so mirror matches cannot mistake the opponent's belt for ours.
 */
export function computeConveyorScaleTransitions(
  previousBelts: readonly ConveyorBeltState[],
  currentBelts: readonly ConveyorBeltState[],
  rechargeHints?: readonly ConveyorRechargeHint[]
): ConveyorScaleTransition[] {
  const transitions: ConveyorScaleTransition[] = [];
  const restoredKeys = new Set<string>();
  if (Array.isArray(rechargeHints)) {
    for (const hint of rechargeHints) {
      if (
        !hint ||
        (hint.owner !== 1 && hint.owner !== 2) ||
        typeof hint.beltId !== 'number' ||
        !Number.isInteger(hint.beltId) ||
        typeof hint.fromScale !== 'number' ||
        !Number.isFinite(hint.fromScale) ||
        hint.fromScale <= 0 ||
        hint.fromScale > 1
      ) {
        continue;
      }
      const belt = currentBelts.find(
        (item) => item.id === hint.beltId && item.owner === hint.owner
      );
      if (!belt || belt.sizeScale <= hint.fromScale) continue;
      const key = `${belt.owner}:${belt.id}`;
      if (restoredKeys.has(key)) continue;
      restoredKeys.add(key);
      transitions.push({
        beltId: belt.id,
        owner: belt.owner,
        kind: 'restore',
        fromScale: hint.fromScale,
        toScale: belt.sizeScale,
      });
    }
  }
  for (const belt of currentBelts) {
    const key = `${belt.owner}:${belt.id}`;
    if (restoredKeys.has(key)) continue;
    const previous = previousBelts.find(
      (item) => item.id === belt.id && item.owner === belt.owner
    );
    if (!previous || previous.sizeScale === belt.sizeScale) continue;
    transitions.push({
      beltId: belt.id,
      owner: belt.owner,
      kind: belt.sizeScale > previous.sizeScale ? 'restore' : 'shrink',
      fromScale: previous.sizeScale,
      toScale: belt.sizeScale,
    });
  }
  return transitions;
}

/**
 * Advances belt ownership after an authoritative turn settles.
 * A belt survives its owner's whole streak and the opponent's whole turn, then expires
 * when control returns to its owner. When control first passes from the owner to the
 * opponent, the belt plays one recharge step (for example 68.85% -> 76.5%, 76.5% -> 85%).
 */
export function advanceConveyorBeltsAfterTurn(
  belts: ConveyorBeltState[],
  shooterId: PlayerId,
  nextPlayerId: PlayerId,
  gameOver = false
): ConveyorBeltState[] {
  if (gameOver) return [];
  const surviving: ConveyorBeltState[] = [];
  for (const belt of belts) {
    if (belt.owner === nextPlayerId) {
      if (!belt.awaitingOwnerNextTurn) surviving.push(belt);
    } else if (belt.owner === shooterId) {
      const shouldRecharge = !belt.awaitingOwnerNextTurn;
      const currentStep = conveyorShrinkStepForScale(belt.sizeScale);
      const nextStep = shouldRecharge ? Math.max(0, currentStep - 1) : currentStep;
      surviving.push({
        ...belt,
        sizeScale:
          nextStep === currentStep
            ? belt.sizeScale
            : CONVEYOR_INITIAL_SIZE_SCALE *
              GAME_CONFIG.skills.celeste.potShrinkFactor ** nextStep,
        awaitingOwnerNextTurn: true,
      });
    } else {
      surviving.push(belt);
    }
  }
  return surviving;
}
