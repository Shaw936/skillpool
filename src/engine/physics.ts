import {
  GAME_CONFIG,
  ICE_DEFLECT_MAX_DEG,
  ICE_DEFLECT_MIN_DEG,
  TABLE_GEOMETRY,
} from '../config/gameConfig';
import { isPointOnConveyor } from '../skills/celeste';
import { computeWeaverTransfer } from '../skills/weaver';
import type {
  Ball,
  BallCollisionEvent,
  ConveyorBeltState,
  CushionCollisionEvent,
  CushionSegment,
  FrostDomainState,
  GhostPassGroup,
  IceBarrierHitEvent,
  IceSlipEvent,
  MikasaGrappleState,
  PhysicsStepEvents,
  PlayerId,
  RailWarpEvent,
  RezeBombState,
  RezeBombTriggerEvent,
  RezeMissileDetonationEvent,
  ShotMode,
  ShotTelemetry,
  SkillPotCharacter,
  TableGeometry,
  Vec2,
  WeaverLinkTriggerEvent,
  WeaverLinkState,
} from '../types/game';

/**
 * Creates a fresh ShotTelemetry object at the start of each stroke.
 */
export function createEmptyShotTelemetry(): ShotTelemetry {
  return {
    firstContactBallId: null,
    realCueFirstContactBallId: null,
    pocketedBallIds: [],
    cushionHitCount: 0,
    cushionHitAfterContact: false,
    ballCollisions: [],
    cushionCollisions: [],
    maxImpactSpeed: 0,
    rezeBurnedBallIds: [],
    rezeMissileBurnedBallId: null,
    rezeMissileDetonated: false,
    skillInfluencedBallIds: {},
  };
}

/** Records a ball whose motion (or pocket drop) was actually changed by `skill`. */
function markSkillInfluence(
  telemetry: ShotTelemetry | undefined,
  skill: SkillPotCharacter,
  ballId: number,
  owner?: PlayerId
): void {
  if (!telemetry) return;
  if (owner !== undefined && telemetry.shooterId !== undefined && telemetry.shooterId !== owner) return;
  const bySkill = (telemetry.skillInfluencedBallIds ??= {});
  const ids = (bySkill[skill] ??= []);
  if (!ids.includes(ballId)) ids.push(ballId);
}

/**
 * Forward-only attribution propagation on a real ball-ball collision:
 * if a marked ball was moving into the collision, its partner becomes marked for that skill too.
 * A stationary marked ball being struck by an unrelated moving ball does not mark the striker.
 */
function propagateSkillInfluence(
  telemetry: ShotTelemetry | undefined,
  aId: number,
  bId: number,
  aWasMoving: boolean,
  bWasMoving: boolean
): void {
  const bySkill = telemetry?.skillInfluencedBallIds;
  if (!bySkill) return;
  for (const ids of Object.values(bySkill)) {
    if (!ids || ids.length === 0) continue;
    const hasA = ids.includes(aId);
    const hasB = ids.includes(bId);
    if (hasA && !hasB && aWasMoving) ids.push(bId);
    else if (hasB && !hasA && bWasMoving) ids.push(aId);
  }
}

/**
 * Checks whether any active (non-pocketed) ball still has non-zero velocity or is airborne.
 */
export function areAnyBallsMoving(balls: Ball[]): boolean {
  for (const b of balls) {
    if (
      !b.pocketed &&
      (b.vx !== 0 || b.vy !== 0 || (b.z ?? 0) > 0 || (b.vz ?? 0) !== 0)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Maps normalized power (0..1) and optional skill multiplier (e.g. Lawrence 1.5x)
 * into initial cue-ball speed in px/s.
 */
export function computeShotSpeed(normalizedPower: number, powerMultiplier = 1): number {
  const clamped = Math.max(0, Math.min(1, normalizedPower));
  const { minShotSpeed, maxShotSpeed, powerExponent } = GAME_CONFIG.physics;
  const curved = Math.pow(clamped, powerExponent);
  const baseSpeed = minShotSpeed + (maxShotSpeed - minShotSpeed) * curved;
  return baseSpeed * powerMultiplier;
}

/**
 * Computes exact jump/curve launch parameters for deterministic online broadcast.
 */
export function computeShotModeParams(
  normalizedPower: number,
  shotMode: ShotMode
): { jumpVz?: number; curveAccel?: number } {
  const clamped = Math.max(0, Math.min(1, normalizedPower));
  const {
    jumpMinVz,
    jumpMaxVz,
    jumpMinEffectivePower,
    curveMinAccel,
    curveMaxAccel,
  } = GAME_CONFIG.physics;

  if (shotMode === 'jump') {
    // Below minimum effective power threshold, hop stays low and cannot clear a full ball
    const vz =
      clamped < jumpMinEffectivePower
        ? 145 + (clamped / jumpMinEffectivePower) * 105
        : jumpMinVz + (jumpMaxVz - jumpMinVz) * clamped;
    return { jumpVz: vz };
  }

  if (shotMode === 'curve_left' || shotMode === 'curve_right') {
    const sign = shotMode === 'curve_left' ? -1 : 1;
    return {
      curveAccel: sign * (curveMinAccel + (curveMaxAccel - curveMinAccel) * clamped),
    };
  }

  return {};
}

/**
 * Applies an impulse strike to the cue ball, supporting normal, jump (W), and curve (E) shots.
 */
export function strikeCueBall(
  balls: Ball[],
  angleRad: number,
  normalizedPower: number,
  powerMultiplier = 1,
  shotMode: ShotMode = 'normal',
  explicitParams?: { jumpVz?: number; curveAccel?: number }
): number {
  const cueBall = balls.find((b) => b.id === 0);
  if (!cueBall || cueBall.pocketed) return 0;

  const clamped = Math.max(0, Math.min(1, normalizedPower));
  const { jumpHorizontalScale, curveHorizontalScale } = GAME_CONFIG.physics;
  const computed = computeShotModeParams(clamped, shotMode);

  let speed = computeShotSpeed(clamped, powerMultiplier);
  cueBall.z = 0;
  cueBall.vz = 0;
  cueBall.curveAccel = 0;

  if (shotMode === 'jump') {
    speed *= jumpHorizontalScale;
    cueBall.z = 0.5;
    cueBall.vz = explicitParams?.jumpVz ?? computed.jumpVz ?? 0;
  } else if (shotMode === 'curve_left' || shotMode === 'curve_right') {
    speed *= curveHorizontalScale;
    cueBall.curveAccel = explicitParams?.curveAccel ?? computed.curveAccel ?? 0;
  }

  cueBall.vx = Math.cos(angleRad) * speed;
  cueBall.vy = Math.sin(angleRad) * speed;
  return speed;
}

/**
 * Pure deterministic helper returning the left and right lateral spawn coordinates
 * for Rudeus's two clone cue balls (shared by renderer preview & physics launch).
 */
export function computeRudeusClonePositions(
  cuePos: Vec2,
  angleRad: number
): [Vec2, Vec2] {
  const r = GAME_CONFIG.physics.ballRadius;
  const offset = GAME_CONFIG.skills.rudeus.cloneLateralOffset;
  const { playWidth: W, playHeight: H } = GAME_CONFIG.table;
  const perpX = -Math.sin(angleRad);
  const perpY = Math.cos(angleRad);

  const clampPos = (x: number, y: number): Vec2 => ({
    x: Math.max(r + 1.5, Math.min(W - r - 1.5, x)),
    y: Math.max(r + 1.5, Math.min(H - r - 1.5, y)),
  });

  const left = clampPos(cuePos.x - perpX * offset, cuePos.y - perpY * offset);
  const right = clampPos(cuePos.x + perpX * offset, cuePos.y + perpY * offset);
  return [left, right];
}

/**
 * Spawns Rudeus's two phantom clone cue balls (id -1, -2) on both sides of the real cue ball,
 * copying its exact velocity & jump/curve motion parameters. Purely deterministic for online sync.
 */
export function spawnRudeusClones(balls: Ball[], angleRad: number): Ball[] {
  removeCloneBalls(balls);
  const cueBall = balls.find((b) => b.id === 0);
  if (!cueBall || cueBall.pocketed) return [];

  const r = GAME_CONFIG.physics.ballRadius;
  const [leftPos, rightPos] = computeRudeusClonePositions(
    { x: cueBall.x, y: cueBall.y },
    angleRad
  );
  const candidates: Array<{ id: number; pos: Vec2 }> = [
    { id: -1, pos: leftPos },
    { id: -2, pos: rightPos },
  ];

  const spawned: Ball[] = [];
  for (const cand of candidates) {
    // Skip spawning a clone if clamping pushed it into the real cue ball or onto an existing object ball
    const overlapsExisting = balls.some(
      (other) =>
        !other.pocketed &&
        Math.hypot(cand.pos.x - other.x, cand.pos.y - other.y) < r * 1.9
    );
    if (overlapsExisting) {
      continue;
    }
    const clone: Ball = {
      id: cand.id,
      group: 'cue',
      x: cand.pos.x,
      y: cand.pos.y,
      vx: cueBall.vx,
      vy: cueBall.vy,
      z: cueBall.z ?? 0,
      vz: cueBall.vz ?? 0,
      curveAccel: cueBall.curveAccel ?? 0,
      pocketed: false,
      sinkProgress: 0,
      rollPhase: 0,
      rollAngle: angleRad,
      isClone: true,
    };
    balls.push(clone);
    spawned.push(clone);
  }
  return spawned;
}

/**
 * Removes all temporary Rudeus clone cue balls (id < 0 / isClone) from the table in-place.
 */
export function removeCloneBalls(balls: Ball[]): void {
  for (let i = balls.length - 1; i >= 0; i--) {
    if (balls[i].isClone || balls[i].id < 0) {
      balls.splice(i, 1);
    }
  }
}

/**
 * Closest point on line segment AB to point P.
 */
function closestPointOnSegment(px: number, py: number, a: Vec2, b: Vec2): Vec2 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-9) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / lenSq));
  return { x: a.x + abx * t, y: a.y + aby * t };
}

/**
 * Resolves a single ball against a cushion or pocket jaw segment.
 * Uses exact Time-of-Impact (TOI) rewind + post-bounce remainder integration
 * so cushion bank angles and exit positions match analytical raycast previews
 * to sub-pixel precision.
 */
/**
 * Fast deterministic Mulberry32 PRNG returning values in [0, 1).
 * Used in online matches so normal ±5° cushion rebounds match in real time across peers.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveBallCushion(
  ball: Ball,
  seg: CushionSegment,
  radius: number,
  subDt: number,
  cushionDeviationDeg = 0,
  randFn: () => number = Math.random,
  overrideRestitution?: number
): CushionCollisionEvent | null {
  const closest = closestPointOnSegment(ball.x, ball.y, seg.a, seg.b);
  const dx = ball.x - closest.x;
  const dy = ball.y - closest.y;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) return null;

  const dist = Math.sqrt(distSq);
  let nx: number;
  let ny: number;

  if (dist > 1e-6) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    const sx = seg.b.x - seg.a.x;
    const sy = seg.b.y - seg.a.y;
    const sLen = Math.hypot(sx, sy) || 1;
    nx = -sy / sLen;
    ny = sx / sLen;
    const toCenterX = GAME_CONFIG.table.playWidth * 0.5 - ball.x;
    const toCenterY = GAME_CONFIG.table.playHeight * 0.5 - ball.y;
    if (nx * toCenterX + ny * toCenterY < 0) {
      nx = -nx;
      ny = -ny;
    }
  }

  const penetration = radius - dist;
  const vn = ball.vx * nx + ball.vy * ny;

  if (vn < 0) {
    // Exact TOI rewind time within the current sub-step
    const rawTBack = penetration / -vn;
    const useToi = rawTBack > 0 && rawTBack <= subDt * 1.05;
    const tBack = useToi ? Math.min(rawTBack, subDt) : 0;

    if (useToi) {
      ball.x -= ball.vx * tBack;
      ball.y -= ball.vy * tBack;
    } else {
      ball.x += nx * penetration;
      ball.y += ny * penetration;
    }

    const restitution =
      overrideRestitution !== undefined
        ? overrideRestitution
        : seg.isJaw
          ? GAME_CONFIG.physics.jawRestitution
          : GAME_CONFIG.physics.cushionRestitution;
    const impulse = -(1 + restitution) * vn;
    ball.vx += impulse * nx;
    ball.vy += impulse * ny;

    // Apply random cushion rebound angular deviation on normal shots (±5°);
    // Jebson's Trajectory Insight passes cushionDeviationDeg = 0 for exact trajectory tracking.
    if (cushionDeviationDeg > 0) {
      const offsetRad = ((randFn() * 2 - 1) * cushionDeviationDeg * Math.PI) / 180;
      const cos = Math.cos(offsetRad);
      const sin = Math.sin(offsetRad);
      const rvx = ball.vx * cos - ball.vy * sin;
      const rvy = ball.vx * sin + ball.vy * cos;
      // Only apply if rotated velocity still moves strictly away from the cushion
      if (rvx * nx + rvy * ny > 1) {
        ball.vx = rvx;
        ball.vy = rvy;
      }
    }

    if (useToi) {
      ball.x += ball.vx * tBack;
      ball.y += ball.vy * tBack;
    }

    return {
      ballId: ball.id,
      segmentId: seg.id,
      isJaw: seg.isJaw,
      impactSpeed: Math.abs(vn),
      point: closest,
    };
  }

  // Already moving away: only separate overlap
  ball.x += nx * penetration;
  ball.y += ny * penetration;
  return null;
}

/** Collision event plus the exact velocity delta applied to ball A by the solver. */
interface ResolvedBallCollision {
  event: BallCollisionEvent;
  /** Exact velocity change applied to ball A by the elastic collision. */
  impulseOnA: Vec2;
}

/**
 * Resolves elastic collision between two equal-mass billiard balls.
 * Uses exact Time-of-Impact (TOI) rewind when balls first intersect within a
 * sub-step so thin cut angles match the analytical ghost-ball preview exactly.
 */
function resolveBallBall(
  a: Ball,
  b: Ball,
  radius: number,
  subDt: number
): ResolvedBallCollision | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = radius * 2;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) return null;

  // Relative velocity of B with respect to A
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const relSpeedSq = rvx * rvx + rvy * rvy;

  // Try exact TOI rewind to the moment |B(-t) - A(-t)| == 2R
  let tBack = 0;
  let usedToi = false;
  if (relSpeedSq > 1e-4) {
    // |(dx - rvx*t, dy - rvy*t)|^2 = minDist^2
    // relSpeedSq * t^2 - 2*(dx*rvx + dy*rvy)*t + (distSq - minDist^2) = 0
    const bTerm = dx * rvx + dy * rvy;
    const cTerm = distSq - minDist * minDist; // < 0
    const disc = bTerm * bTerm - relSpeedSq * cTerm;
    if (disc >= 0) {
      const root = (bTerm + Math.sqrt(disc)) / relSpeedSq;
      if (root > 0 && root <= subDt * 1.05) {
        tBack = Math.min(root, subDt);
        a.x -= a.vx * tBack;
        a.y -= a.vy * tBack;
        b.x -= b.vx * tBack;
        b.y -= b.vy * tBack;
        usedToi = true;
      }
    }
  }

  const ndx = b.x - a.x;
  const ndy = b.y - a.y;
  const dist = Math.hypot(ndx, ndy);
  let nx: number;
  let ny: number;

  if (dist > 1e-6) {
    nx = ndx / dist;
    ny = ndy / dist;
  } else {
    nx = 1;
    ny = 0;
  }

  if (!usedToi) {
    const overlap = minDist - dist;
    if (overlap > 0) {
      const halfOverlap = overlap * 0.5 + 1e-4;
      a.x -= nx * halfOverlap;
      a.y -= ny * halfOverlap;
      b.x += nx * halfOverlap;
      b.y += ny * halfOverlap;
    }
  }

  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal >= 0) {
    if (usedToi) {
      a.x += a.vx * tBack;
      a.y += a.vy * tBack;
      b.x += b.vx * tBack;
      b.y += b.vy * tBack;
    }
    return null;
  }

  const contactPoint: Vec2 = {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
  };

  const restitution = GAME_CONFIG.physics.ballRestitution;
  const j = -(1 + restitution) * velAlongNormal * 0.5;
  const ix = j * nx;
  const iy = j * ny;

  a.vx -= ix;
  a.vy -= iy;
  b.vx += ix;
  b.vy += iy;

  if (usedToi) {
    a.x += a.vx * tBack;
    a.y += a.vy * tBack;
    b.x += b.vx * tBack;
    b.y += b.vy * tBack;
  }

  return {
    event: {
      ballAId: a.id,
      ballBId: b.id,
      impactSpeed: Math.abs(velAlongNormal),
      point: contactPoint,
    },
    impulseOnA: { x: -ix, y: -iy },
  };
}

export interface ShockwaveTriggerState {
  armed: boolean;
}

export interface RailWarpState {
  remainingWarps: number;
}

export interface GhostConductionState {
  /** True while Yun's Ghost Cue shot is active */
  active: boolean;
  /** ID of the first object ball struck by the cue ball during this shot (gains ghost pass-through) */
  ghostedTargetBallId: number | null;
}

export interface BallIceTrackState {
  onIce: boolean;
  iceEnterCount: number;
  lastIceDeflectTime: number;
}

export interface FrostPhysicsContext {
  domain: FrostDomainState;
  /** True only during the shot in which Esdeath is actively painting new ice path vertices */
  isLayingIce: boolean;
  /** When false (e.g. Esdeath's own turn/streak), balls are immune to the ice path's slip & low friction */
  applyIcePhysics?: boolean;
  /** Accumulated deterministic simulation time (seconds) for slip cooldown */
  simTime: number;
  /** Per-ball ice entry tracking state (cleared on domain melt / match reset) */
  ballIceStates: Map<number, BallIceTrackState>;
}

export interface ConveyorPhysicsContext {
  /** Active Celeste guide belts; every grounded ball inside is attracted toward its centerline */
  belts: ConveyorBeltState[];
  /** Per-ball entry impulse already granted this shot (px/s); cleared at the start of each shot */
  entryImpulseGranted: Map<number, number>;
  /** Positive ball IDs struck by the real cue ball this shot; they get the stronger cueHit drive */
  cueHitBallIds: Set<number>;
  /** Per-belt ball IDs that grounded through that belt at any point this shot (deterministic replay data) */
  beltContactBallIds?: Map<number, Set<number>>;
}

export interface WeaverPhysicsContext {
  /** Complete link for this shot; cleared immediately when the first linked contact triggers. */
  link: WeaverLinkState | null;
}

/**
 * Returns all deduplicated sealed pocket IDs stored in a FrostDomainState
 * (supports both legacy single `sealedPocketId` and multi-cast `sealedPocketIds`).
 */
export function getFrostSealedPocketIds(domain: FrostDomainState | null | undefined): number[] {
  if (!domain) return [];
  if (domain.sealedPocketIds && domain.sealedPocketIds.length > 0) {
    return domain.sealedPocketIds;
  }
  return domain.sealedPocketId !== null ? [domain.sealedPocketId] : [];
}

/**
 * Constructs the exact temporary ice barrier segment sealing a chosen pocket mouth (0..5),
 * positioned strictly outside the pocket capture circle so no ball can tunnel in.
 * Shared by both `physics.ts` and `tableRenderer.ts`.
 */
export function buildSealedPocketSegment(pocketId: number): CushionSegment | null {
  const { playWidth: W, playHeight: H, cornerPocketMouth: cm, sidePocketMouth: sm } =
    GAME_CONFIG.table;
  const midX = W / 2;

  switch (pocketId) {
    case 0: // top-left
      return { id: 'frost-seal-0', a: { x: cm, y: 0 }, b: { x: 0, y: cm }, isJaw: false };
    case 1: // top-mid
      return { id: 'frost-seal-1', a: { x: midX - sm, y: 0 }, b: { x: midX + sm, y: 0 }, isJaw: false };
    case 2: // top-right
      return { id: 'frost-seal-2', a: { x: W - cm, y: 0 }, b: { x: W, y: cm }, isJaw: false };
    case 3: // bottom-left
      return { id: 'frost-seal-3', a: { x: 0, y: H - cm }, b: { x: cm, y: H }, isJaw: false };
    case 4: // bottom-mid
      return { id: 'frost-seal-4', a: { x: midX - sm, y: H }, b: { x: midX + sm, y: H }, isJaw: false };
    case 5: // bottom-right
      return { id: 'frost-seal-5', a: { x: W, y: H - cm }, b: { x: W - cm, y: H }, isJaw: false };
    default:
      return null;
  }
}

/**
 * Pure deterministic hash computing the signed ice-slip deflection angle (in degrees)
 * from (iceSeed, ballId, enterCount). Zero Math.random() so online peers match bit-for-bit.
 */
export function deterministicIceDeflectionDeg(
  iceSeed: number,
  ballId: number,
  enterCount: number
): number {
  let h =
    ((iceSeed >>> 0) ^
      Math.imul((ballId + 17) | 0, 0x9e3779b1) ^
      Math.imul((enterCount + 31) | 0, 0x85ebca6b)) >>>
    0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  const sign = (h & 1) === 0 ? 1 : -1;
  const u = ((h >>> 1) & 0xffff) / 0xffff;
  const mag = ICE_DEFLECT_MIN_DEG + u * (ICE_DEFLECT_MAX_DEG - ICE_DEFLECT_MIN_DEG);
  return sign * mag;
}

function isPointOnIcePath(
  px: number,
  py: number,
  points: Vec2[],
  maxSegCount: number,
  halfWidthSq: number
): boolean {
  if (maxSegCount <= 0 || points.length < 2) return false;
  const limit = Math.min(maxSegCount, points.length - 1);
  for (let i = 0; i < limit; i++) {
    const a = points[i];
    const b = points[i + 1];
    const c = closestPointOnSegment(px, py, a, b);
    const dx = px - c.x;
    const dy = py - c.y;
    if (dx * dx + dy * dy <= halfWidthSq) {
      return true;
    }
  }
  return false;
}

/**
 * Trims the trailing vertices of Esdeath's ice path within `clearRadius` of the cue ball's
 * final resting spot so the opponent's cue ball starts on normal felt and doesn't slip in every direction.
 */
export function trimIcePathTailNearCueBall(
  pathPoints: Vec2[],
  cueBallPos: Vec2
): void {
  const clearR = GAME_CONFIG.physics.ballRadius * (GAME_CONFIG.skills.esdeath.icePathWidthRatio * 0.5 + 1.15);
  const clearRSq = clearR * clearR;
  while (pathPoints.length > 0) {
    const last = pathPoints[pathPoints.length - 1];
    const dx = last.x - cueBallPos.x;
    const dy = last.y - cueBallPos.y;
    if (dx * dx + dy * dy <= clearRSq) {
      pathPoints.pop();
    } else {
      break;
    }
  }
}

/**
 * Checks whether point (x, y) lies on ANY ice ribbon in `domain` (all earlier `extraPaths`
 * accumulated during Esdeath's turn, plus the current `pathPoints` ribbon).
 */
export function isPointOnFrostDomain(
  x: number,
  y: number,
  domain: FrostDomainState,
  halfWidthSq: number,
  excludeCurrentTailSegs = 0
): boolean {
  if (domain.extraPaths) {
    for (const ep of domain.extraPaths) {
      if (ep.length >= 2 && isPointOnIcePath(x, y, ep, ep.length - 1, halfWidthSq)) {
        return true;
      }
    }
  }
  const segCount = Math.max(0, domain.pathPoints.length - 1 - excludeCurrentTailSegs);
  if (segCount > 0 && isPointOnIcePath(x, y, domain.pathPoints, segCount, halfWidthSq)) {
    return true;
  }
  return false;
}

/**
 * Seeds per-ball `onIce` state at the start of a shot so balls ALREADY resting on any ice path
 * do not falsely trigger an "entering ice" slip deflection on frame 1 of the shot.
 */
export function seedBallIceStatesForShot(
  balls: Ball[],
  domain: FrostDomainState,
  ballIceStates: Map<number, BallIceTrackState>
): void {
  const halfWidthSq =
    (GAME_CONFIG.physics.ballRadius * GAME_CONFIG.skills.esdeath.icePathWidthRatio * 0.5) ** 2;
  for (const b of balls) {
    if (b.pocketed) continue;
    const currentlyOnIce = isPointOnFrostDomain(b.x, b.y, domain, halfWidthSq, 0);
    const existing = ballIceStates.get(b.id);
    if (existing) {
      existing.onIce = currentlyOnIce;
    } else {
      ballIceStates.set(b.id, {
        onIce: currentlyOnIce,
        iceEnterCount: 0,
        lastIceDeflectTime: -999,
      });
    }
  }
}

/**
 * Pure deterministic rail-warp coordinate mapping shared by BOTH `physics.ts`
 * and `trajectory.ts` so aiming previews and actual shots match to sub-pixel precision.
 * Only main flat rails trigger warp (pocket jaws return null).
 */
export function computeRailWarpMapping(
  entryBallPos: Vec2,
  segmentId: string
): RailWarpEvent | null {
  const { playWidth: W, playHeight: H } = GAME_CONFIG.table;
  const r = GAME_CONFIG.physics.ballRadius;
  const margin = GAME_CONFIG.skills.yun.warpExitMargin;
  const minX = r + margin;
  const maxX = W - r - margin;
  const minY = r + margin;
  const maxY = H - r - margin;

  if (segmentId === 'top-left-rail' || segmentId === 'top-right-rail') {
    const x = Math.max(minX, Math.min(maxX, entryBallPos.x));
    return {
      entryPortal: { x, y: 0 },
      exitPortal: { x, y: H },
      entryBallPos: { x, y: r },
      exitBallPos: { x, y: maxY },
    };
  }
  if (segmentId === 'bottom-left-rail' || segmentId === 'bottom-right-rail') {
    const x = Math.max(minX, Math.min(maxX, entryBallPos.x));
    return {
      entryPortal: { x, y: H },
      exitPortal: { x, y: 0 },
      entryBallPos: { x, y: H - r },
      exitBallPos: { x, y: minY },
    };
  }
  if (segmentId === 'left-rail') {
    const y = Math.max(minY, Math.min(maxY, entryBallPos.y));
    return {
      entryPortal: { x: 0, y },
      exitPortal: { x: W, y },
      entryBallPos: { x: r, y },
      exitBallPos: { x: maxX, y },
    };
  }
  if (segmentId === 'right-rail') {
    const y = Math.max(minY, Math.min(maxY, entryBallPos.y));
    return {
      entryPortal: { x: W, y },
      exitPortal: { x: 0, y },
      entryBallPos: { x: W - r, y },
      exitBallPos: { x: minX, y },
    };
  }
  return null;
}

/**
 * Checks whether a main-rail collision normal is aligned with the flat rail face
 * (excluding pocket corner knuckles so balls heading into pockets scratch normally).
 */
export function isFlatMainRailNormal(segmentId: string, normal: Vec2): boolean {
  if (
    segmentId === 'top-left-rail' ||
    segmentId === 'top-right-rail' ||
    segmentId === 'bottom-left-rail' ||
    segmentId === 'bottom-right-rail'
  ) {
    return Math.abs(normal.y) > 0.85;
  }
  if (segmentId === 'left-rail' || segmentId === 'right-rail') {
    return Math.abs(normal.x) > 0.85;
  }
  return false;
}

/**
 * Attempts to trigger Yun's Rail Warp when the cue ball contacts a flat main rail.
 * Returns the RailWarpEvent if warped, or null to fall back to normal cushion bounce.
 */
function tryTriggerRailWarp(
  ball: Ball,
  seg: CushionSegment,
  radius: number,
  subDt: number,
  railWarpState: RailWarpState
): RailWarpEvent | null {
  if (ball.id !== 0 || seg.isJaw || railWarpState.remainingWarps <= 0) return null;

  const closest = closestPointOnSegment(ball.x, ball.y, seg.a, seg.b);
  const dx = ball.x - closest.x;
  const dy = ball.y - closest.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= radius * radius) return null;

  const dist = Math.sqrt(distSq);
  let nx: number;
  let ny: number;
  if (dist > 1e-6) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    const sx = seg.b.x - seg.a.x;
    const sy = seg.b.y - seg.a.y;
    const sLen = Math.hypot(sx, sy) || 1;
    nx = -sy / sLen;
    ny = sx / sLen;
    const toCenterX = GAME_CONFIG.table.playWidth * 0.5 - ball.x;
    const toCenterY = GAME_CONFIG.table.playHeight * 0.5 - ball.y;
    if (nx * toCenterX + ny * toCenterY < 0) {
      nx = -nx;
      ny = -ny;
    }
  }

  if (!isFlatMainRailNormal(seg.id, { x: nx, y: ny })) return null;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return null;

  const penetration = radius - dist;
  const rawTBack = penetration / -vn;
  const useToi = rawTBack > 0 && rawTBack <= subDt * 1.05;
  const tBack = useToi ? Math.min(rawTBack, subDt) : 0;

  const entryBallPos: Vec2 = useToi
    ? { x: ball.x - ball.vx * tBack, y: ball.y - ball.vy * tBack }
    : { x: ball.x + nx * penetration, y: ball.y + ny * penetration };

  const mapping = computeRailWarpMapping(entryBallPos, seg.id);
  if (!mapping) return null;

  const retention = GAME_CONFIG.skills.yun.warpSpeedRetention;
  ball.vx *= retention;
  ball.vy *= retention;
  ball.curveAccel = 0;

  // Emerge cleanly inside the opposite rail and advance by the remainder of the sub-step
  ball.x = mapping.exitBallPos.x + ball.vx * tBack;
  ball.y = mapping.exitBallPos.y + ball.vy * tBack;

  railWarpState.remainingWarps -= 1;
  return mapping;
}

export interface RezePhysicsContext {
  /** True while Reze's active Bomb Missile has not yet detonated on its first object ball */
  missileArmed: boolean;
  /** Mutable array of active passive table bombs (spliced out on contact) */
  bombs: RezeBombState[];
  /** Returns true if an object ball (id > 0) belongs to the given bomb owner */
  isOwnersBall: (ball: Ball, owner: PlayerId) => boolean;
}

/**
 * Finds a clean random position on the felt for Reze's passive table bomb,
 * strictly avoiding all active balls, pockets, rails, and existing bombs.
 */
export function findRandomRezeBombSpot(
  balls: Ball[],
  existingBombs: RezeBombState[] = [],
  geometry: TableGeometry = TABLE_GEOMETRY
): Vec2 | null {
  const { playWidth, playHeight } = GAME_CONFIG.table;
  const ballR = GAME_CONFIG.physics.ballRadius;
  const bombR = GAME_CONFIG.skills.reze.bombRadius;
  const margin = Math.max(ballR * 3.2, 46);
  const minBallDist = ballR + bombR + 18;
  const minPocketDist = 52;
  const minBombDist = bombR * 3 + 20;

  const isSpotClear = (x: number, y: number): boolean => {
    for (const b of balls) {
      if (b.pocketed) continue;
      if (Math.hypot(x - b.x, y - b.y) < minBallDist) return false;
    }
    for (const p of geometry.pockets) {
      if (Math.hypot(x - p.x, y - p.y) < p.captureRadius + minPocketDist) return false;
    }
    for (const eb of existingBombs) {
      if (Math.hypot(x - eb.x, y - eb.y) < minBombDist) return false;
    }
    return true;
  };

  for (let attempt = 0; attempt < 90; attempt++) {
    const x = margin + Math.random() * (playWidth - margin * 2);
    const y = margin + Math.random() * (playHeight - margin * 2);
    if (isSpotClear(x, y)) {
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    }
  }

  // Deterministic grid fallback if table is crowded
  for (let gy = margin; gy <= playHeight - margin; gy += 28) {
    for (let gx = margin; gx <= playWidth - margin; gx += 28) {
      if (isSpotClear(gx, gy)) {
        return { x: gx, y: gy };
      }
    }
  }
  return null;
}

/**
 * Advances the entire 2D billiards physics simulation by `dt` seconds using
 * adaptive high-precision sub-stepping to strictly prevent tunneling even at
 * 1.5x+ Lawrence power-shot speeds.
 */
export function stepPhysics(
  balls: Ball[],
  dt: number,
  telemetry?: ShotTelemetry,
  geometry: TableGeometry = TABLE_GEOMETRY,
  cushionDeviationDeg = 0,
  randFn: () => number = Math.random,
  ghostPassGroup: GhostPassGroup | null = null,
  ghostPassEight = false,
  shockwaveState?: ShockwaveTriggerState,
  railWarpState?: RailWarpState,
  ghostConductionState?: GhostConductionState,
  frostCtx?: FrostPhysicsContext,
  rezeCtx?: RezePhysicsContext,
  pocketScale = 1,
  conveyorCtx?: ConveyorPhysicsContext,
  weaverCtx?: WeaverPhysicsContext
): PhysicsStepEvents {
  const {
    ballRadius,
    minSubSteps,
    maxSubSteps,
    maxDisplacementPerSubStepRatio,
    collisionSolverIterations,
    rollingFriction,
    linearDrag,
    stopSpeedThreshold,
  } = GAME_CONFIG.physics;
  const { playWidth, playHeight, jawDepth } = GAME_CONFIG.table;

  const stepBallCollisions: BallCollisionEvent[] = [];
  const stepCushionCollisions: CushionCollisionEvent[] = [];
  const newlyPocketedIds: number[] = [];
  let shockwavePoint: Vec2 | null = null;
  let railWarpEvent: RailWarpEvent | null = null;
  const iceBarrierHits: IceBarrierHitEvent[] = [];
  const iceSlipEvents: IceSlipEvent[] = [];
  let rezeMissileDetonation: RezeMissileDetonationEvent | null = null;
  const rezeBombTriggers: RezeBombTriggerEvent[] = [];
  let weaverLinkTrigger: WeaverLinkTriggerEvent | null = null;

  // Advance sink animations for already-pocketed balls
  const sinkRate = dt / GAME_CONFIG.visuals.sinkAnimDuration;
  for (const ball of balls) {
    if (ball.pocketed && ball.sinkProgress < 1) {
      ball.sinkProgress = Math.min(1, ball.sinkProgress + sinkRate);
    }
  }

  // Compute adaptive sub-steps based on current maximum ball speed
  let maxSpeed = 0;
  let anyAirborne = false;
  for (const b of balls) {
    if (b.pocketed) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > maxSpeed) maxSpeed = sp;
    if ((b.z ?? 0) > 0 || (b.vz ?? 0) !== 0) anyAirborne = true;
  }

  const activeConveyors = conveyorCtx?.belts ?? [];
  const isDrivenByConveyor = (b: Ball): boolean =>
    activeConveyors.length > 0 &&
    !b.pocketed &&
    (b.z ?? 0) <= 0 &&
    activeConveyors.some((belt) => isPointOnConveyor(b.x, b.y, belt));
  // A stationary ball resting on a belt must wake up even though every velocity is zero.
  const hasDrivenBall = activeConveyors.length > 0 && balls.some(isDrivenByConveyor);

  if (maxSpeed === 0 && !anyAirborne && !hasDrivenBall) {
    return {
      ballCollisions: stepBallCollisions,
      cushionCollisions: stepCushionCollisions,
      newlyPocketedIds,
      allBallsStopped: true,
      subStepsUsed: 0,
    };
  }

  const maxAllowedDisp = ballRadius * maxDisplacementPerSubStepRatio;
  const neededSteps = Math.ceil((maxSpeed * dt) / maxAllowedDisp);
  const subSteps = Math.max(minSubSteps, Math.min(maxSubSteps, neededSteps));
  const subDt = dt / subSteps;

  const { jumpGravity, jumpBounceRestitution, jumpAirDrag } = GAME_CONFIG.physics;
  // Exponential drag multiplier per sub-step
  const dragFactor = Math.exp(-linearDrag * subDt);
  const airDragFactor = Math.exp(-jumpAirDrag * subDt);
  const curveDecayFactor = Math.exp(-GAME_CONFIG.physics.curveSpinDecay * subDt);
  const linearDecel = rollingFriction * subDt;
  const {
    iceFrictionMultiplier,
    icePathWidthRatio,
    icePathSampleDist,
    icePathMaxPoints,
    iceSlipMinSpeed,
    iceSlipCooldownSec,
    iceBarrierRestitution,
  } = GAME_CONFIG.skills.esdeath;
  const iceDragFactor = Math.exp(-linearDrag * iceFrictionMultiplier * subDt);
  const iceLinearDecel = rollingFriction * iceFrictionMultiplier * subDt;
  const iceHalfWidthSq = (ballRadius * icePathWidthRatio * 0.5) ** 2;
  const iceSampleDistSq = icePathSampleDist * icePathSampleDist;
  const { drive: celesteDrive, beltWidth } = GAME_CONFIG.skills.celeste;
  const celesteHalfWidth = beltWidth / 2;
  const activeFrostDomain = frostCtx?.domain.active ? frostCtx.domain : null;
  // Esdeath's sealed-pocket ice walls ONLY rise during the opponent's turn (never block her own shots/streaks)
  const isFrostBarrierRaised = frostCtx ? frostCtx.applyIcePhysics !== false : false;
  const sealedPocketIds =
    activeFrostDomain && isFrostBarrierRaised ? getFrostSealedPocketIds(activeFrostDomain) : [];
  const sealedPocketSet = sealedPocketIds.length > 0 ? new Set(sealedPocketIds) : null;
  const sealedBarrierSegs = sealedPocketIds
    .map((pid) => buildSealedPocketSegment(pid))
    .filter((seg): seg is CushionSegment => seg !== null);

  // Hard outer clamp bounds (behind pocket jaws) as an absolute anti-escape guard
  const minBoundX = -jawDepth;
  const maxBoundX = playWidth + jawDepth;
  const minBoundY = -jawDepth;
  const maxBoundY = playHeight + jawDepth;

  for (let step = 0; step < subSteps; step++) {
    if (frostCtx) {
      frostCtx.simTime += subDt;
    }

    // 1. Integrate positions, vertical jump arc, lateral curve spin & rolling phase
    for (const b of balls) {
      if (b.pocketed) continue;

      // Vertical jump integration
      if ((b.z ?? 0) > 0 || (b.vz ?? 0) !== 0) {
        let vz = (b.vz ?? 0) - jumpGravity * subDt;
        let z = (b.z ?? 0) + vz * subDt;
        if (z <= 0) {
          z = 0;
          if (Math.abs(vz) > 95) {
            vz = -vz * jumpBounceRestitution;
          } else {
            vz = 0;
          }
        }
        b.z = z;
        b.vz = vz;
      }

      // Celeste guide belt: every grounded ball on it gets a centering pull toward its axis.
      // Only the real cue ball and object balls struck by it this shot also get along-arrow
      // drive (and its one-time entry kick); untouched balls coast on ordinary friction.
      // Sideways speed is steered (centerAccel-limited) toward a target that points at the
      // centerline and grows with distance from it, so off-center balls settle onto the axis.
      if (conveyorCtx && activeConveyors.length > 0) {
        const drivenNow = isDrivenByConveyor(b);
        if (drivenNow) {
          const params =
            b.id === 0
              ? celesteDrive.cue
              : conveyorCtx.cueHitBallIds.has(b.id)
                ? celesteDrive.cueHit
                : celesteDrive.other;
          // Entry impulse is granted once per shot. If an untouched ball is upgraded by a
          // cue hit while already riding a belt, it receives the missing kick on the next step.
          const boosted = conveyorCtx.entryImpulseGranted.get(b.id) ?? 0;
          const boostDelta = params.entryBoost > boosted ? params.entryBoost - boosted : 0;
          if (boostDelta > 0) {
            conveyorCtx.entryImpulseGranted.set(b.id, params.entryBoost);
          }
          const maxAlongDelta = params.alongAccel * subDt;
          const maxCenterDelta = params.centerAccel * subDt;
          for (const belt of activeConveyors) {
            if (!isPointOnConveyor(b.x, b.y, belt)) continue;
            if (conveyorCtx.beltContactBallIds) {
              let contacted = conveyorCtx.beltContactBallIds.get(belt.id);
              if (!contacted) {
                contacted = new Set<number>();
                conveyorCtx.beltContactBallIds.set(belt.id, contacted);
              }
              contacted.add(b.id);
            }
            if (boostDelta > 0) {
              b.vx += belt.dirX * boostDelta;
              b.vy += belt.dirY * boostDelta;
              markSkillInfluence(telemetry, 'celeste', b.id, belt.owner);
            }
            const alongSpeed = b.vx * belt.dirX + b.vy * belt.dirY;
            if (params.alongAccel > 0 && alongSpeed < params.maxSpeed) {
              const dv = Math.min(maxAlongDelta, params.maxSpeed - alongSpeed);
              b.vx += belt.dirX * dv;
              b.vy += belt.dirY * dv;
              if (dv !== 0) markSkillInfluence(telemetry, 'celeste', b.id, belt.owner);
            }
            // Lateral axis uses the right-hand normal n = (-dirY, dirX):
            // acrossOffset > 0 means the ball sits on the n side of the centerline.
            const acrossOffset = -(b.x - belt.x) * belt.dirY + (b.y - belt.y) * belt.dirX;
            const acrossSpeed = -b.vx * belt.dirY + b.vy * belt.dirX;
            const centerFactor = Math.max(-1, Math.min(1, acrossOffset / celesteHalfWidth));
            const targetAcrossSpeed = -centerFactor * params.centerSpeed;
            const acrossDelta = targetAcrossSpeed - acrossSpeed;
            if (acrossDelta !== 0) {
              const dv = Math.sign(acrossDelta) * Math.min(Math.abs(acrossDelta), maxCenterDelta);
              // Change the n-component of velocity by dv (no effect on along-arrow speed).
              b.vx -= belt.dirY * dv;
              b.vy += belt.dirX * dv;
              if (dv !== 0) markSkillInfluence(telemetry, 'celeste', b.id, belt.owner);
            }
          }
        }
      }

      if (b.vx === 0 && b.vy === 0) continue;

      // Lateral curve (massé) spin acceleration while rolling on felt
      if ((b.curveAccel ?? 0) !== 0 && (b.z ?? 0) === 0) {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > stopSpeedThreshold) {
          const ux = b.vx / sp;
          const uy = b.vy / sp;
          const dv = (b.curveAccel ?? 0) * subDt;
          // Perpendicular right-hand normal (-uy, ux)
          b.vx += -uy * dv;
          b.vy += ux * dv;
          b.curveAccel = (b.curveAccel ?? 0) * curveDecayFactor;
          if (Math.abs(b.curveAccel) < 12) b.curveAccel = 0;
        } else {
          b.curveAccel = 0;
        }
      }

      const dx = b.vx * subDt;
      const dy = b.vy * subDt;
      b.x += dx;
      b.y += dy;

      const distMoved = Math.hypot(dx, dy);
      if (distMoved > 1e-4) {
        b.rollPhase = (b.rollPhase + distMoved / ballRadius) % (Math.PI * 2);
        b.rollAngle = Math.atan2(dy, dx);
      }

      // Esdeath Ice Path generation: sample cue ball position every ~12px while laying ice
      if (
        frostCtx?.isLayingIce &&
        activeFrostDomain &&
        b.id === 0 &&
        (b.z ?? 0) === 0 &&
        activeFrostDomain.pathPoints.length < icePathMaxPoints
      ) {
        const pts = activeFrostDomain.pathPoints;
        if (pts.length === 0) {
          pts.push({ x: b.x, y: b.y });
        } else {
          const last = pts[pts.length - 1];
          const sdx = b.x - last.x;
          const sdy = b.y - last.y;
          if (sdx * sdx + sdy * sdy >= iceSampleDistSq) {
            pts.push({ x: b.x, y: b.y });
          }
        }
      }
    }

    // 2. Pocket capture check (skip balls soaring high above the pocket lip or hitting a frost-sealed pocket)
    for (const b of balls) {
      if (b.pocketed) continue;
      if ((b.z ?? 0) >= ballRadius * 0.85) continue;
      for (const pocket of geometry.pockets) {
        if (sealedPocketSet?.has(pocket.id)) continue;
        const dx = b.x - pocket.x;
        const dy = b.y - pocket.y;
        const effCaptureR = pocket.captureRadius * pocketScale;
        if (dx * dx + dy * dy <= effCaptureR * effCaptureR) {
          // Recording only: captured outside the base mouth radius solely because Lawrence widened it.
          if (dx * dx + dy * dy > pocket.captureRadius * pocket.captureRadius) {
            markSkillInfluence(telemetry, 'lawrence', b.id);
          }
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          b.z = 0;
          b.vz = 0;
          b.curveAccel = 0;
          b.sinkProgress = 0;
          b.sinkPocketPos = { x: pocket.x, y: pocket.y };
          // Temporary clone cue balls vanish cleanly into pockets without counting as a cue-ball scratch foul
          if (!b.isClone && b.id >= 0) {
            newlyPocketedIds.push(b.id);
            if (telemetry) {
              telemetry.pocketedBallIds.push(b.id);
            }
          }
          break;
        }
      }
    }

    // 3. Multi-pass collision resolution (balls + cushions) for break-rack stability
    for (let iter = 0; iter < collisionSolverIterations; iter++) {
      // 3a. Ball-ball collisions
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (b.pocketed) continue;

          // Rudeus's real cue ball (0) and phantom clone cue balls (< 0) never collide with each other
          if (a.id <= 0 && b.id <= 0) {
            continue;
          }

          // 3D sphere vertical clearance for Jump Shots: if |z_a - z_b| clears the sphere, fly over!
          const dz = (a.z ?? 0) - (b.z ?? 0);
          if (dz !== 0) {
            const dx3 = b.x - a.x;
            const dy3 = b.y - a.y;
            const minD = ballRadius * 2;
            if (dx3 * dx3 + dy3 * dy3 + dz * dz >= minD * minD) {
              continue;
            }
          }

          // Yun's Ghost Cue + Ghost Conduction: cue ball AND first-struck target ball phase straight
          // through opponent's group balls and/or 8-ball (before clearing, including Open Table)
          if (ghostPassGroup || ghostPassEight) {
            const conductedId = ghostConductionState?.active
              ? ghostConductionState.ghostedTargetBallId
              : null;
            const aIsGhost = a.id === 0 || (conductedId !== null && a.id === conductedId);
            const bIsGhost = b.id === 0 || (conductedId !== null && b.id === conductedId);
            const aIsPhasable =
              (ghostPassGroup !== null && a.group === ghostPassGroup) ||
              (ghostPassEight && a.group === 'eight');
            const bIsPhasable =
              (ghostPassGroup !== null && b.group === ghostPassGroup) ||
              (ghostPassEight && b.group === 'eight');

            if ((aIsGhost && bIsPhasable) || (bIsGhost && aIsPhasable)) {
              // Recording only: credit Yun's ghosting only when the spheres really overlap in space.
              const gdx = b.x - a.x;
              const gdy = b.y - a.y;
              const gdz = (b.z ?? 0) - (a.z ?? 0);
              const minGhostDist = ballRadius * 2;
              if (gdx * gdx + gdy * gdy + gdz * gdz < minGhostDist * minGhostDist) {
                if (aIsGhost) markSkillInfluence(telemetry, 'yun', a.id);
                if (bIsGhost) markSkillInfluence(telemetry, 'yun', b.id);
              }
              continue;
            }
          }

          const aWasMoving = a.vx !== 0 || a.vy !== 0;
          const bWasMoving = b.vx !== 0 || b.vy !== 0;
          const resolvedCollision = resolveBallBall(a, b, ballRadius, subDt);
          if (resolvedCollision) {
            const { event: col, impulseOnA } = resolvedCollision;
            // Celeste: remember which object balls the REAL cue ball struck this shot.
            // Mutates shared shot state so later belt contact uses the stronger cueHit tier.
            if (conveyorCtx && activeConveyors.length > 0) {
              if (col.ballAId === 0 && col.ballBId > 0) conveyorCtx.cueHitBallIds.add(col.ballBId);
              else if (col.ballBId === 0 && col.ballAId > 0) conveyorCtx.cueHitBallIds.add(col.ballAId);
            }
            // Curve spin dissipates upon solid ball contact
            a.curveAccel = 0;
            b.curveAccel = 0;
            stepBallCollisions.push(col);
            if (telemetry) {
              telemetry.ballCollisions.push(col);
              if (col.impactSpeed > telemetry.maxImpactSpeed) {
                telemetry.maxImpactSpeed = col.impactSpeed;
              }
              // Record first object ball (> 0) struck by the cue ball OR any Rudeus clone cue ball (<= 0)
              if (telemetry.firstContactBallId === null) {
                if (col.ballAId <= 0 && col.ballBId > 0) telemetry.firstContactBallId = col.ballBId;
                else if (col.ballBId <= 0 && col.ballAId > 0) telemetry.firstContactBallId = col.ballAId;
              }
              // Also track the real cue ball's own first object-ball contact separately so a clone
              // grazing an opponent ball cannot override a legal real-cue-ball hit.
              if (telemetry.realCueFirstContactBallId == null) {
                if (col.ballAId === 0 && col.ballBId > 0) telemetry.realCueFirstContactBallId = col.ballBId;
                else if (col.ballBId === 0 && col.ballAId > 0) telemetry.realCueFirstContactBallId = col.ballAId;
              }
            }

            // Recording only: Rudeus's phantom clone striking an object ball.
            if (
              (col.ballAId < 0 && col.ballBId > 0) ||
              (col.ballBId < 0 && col.ballAId > 0)
            ) {
              markSkillInfluence(
                telemetry,
                'rudeus',
                col.ballAId < 0 ? col.ballBId : col.ballAId
              );
            }

            // Yun Ghost Conduction: first object ball struck by cue ball enters Ghost state for this shot
            if (
              ghostConductionState?.active &&
              ghostConductionState.ghostedTargetBallId === null &&
              (col.ballAId === 0 || col.ballBId === 0)
            ) {
              ghostConductionState.ghostedTargetBallId =
                col.ballAId === 0 ? col.ballBId : col.ballAId;
            }

            // Lawrence first-contact Shockwave: deterministic radial push on nearby object balls
            if (
              shockwaveState?.armed &&
              (col.ballAId === 0 || col.ballBId === 0)
            ) {
              shockwaveState.armed = false;
              shockwavePoint = { x: col.point.x, y: col.point.y };
              markSkillInfluence(
                telemetry,
                'lawrence',
                col.ballAId === 0 ? col.ballBId : col.ballAId
              );
              const { shockwaveRadius, shockwaveMaxImpulse } = GAME_CONFIG.skills.lawrence;
              for (const other of balls) {
                if (other.id === 0 || other.pocketed) continue;
                const sdx = other.x - col.point.x;
                const sdy = other.y - col.point.y;
                const sDist = Math.hypot(sdx, sdy);
                if (sDist > 1e-4 && sDist < shockwaveRadius) {
                  const falloff = Math.pow(1 - sDist / shockwaveRadius, 1.15);
                  const push = shockwaveMaxImpulse * falloff;
                  other.vx += (sdx / sDist) * push;
                  other.vy += (sdy / sDist) * push;
                  markSkillInfluence(telemetry, 'lawrence', other.id);
                }
              }
            }

            // Reze Bomb Missile first-contact incineration + massive deterministic shockwave
            if (
              rezeCtx?.missileArmed &&
              ((col.ballAId === 0 && col.ballBId > 0) ||
                (col.ballBId === 0 && col.ballAId > 0))
            ) {
              const hitBall = col.ballAId === 0 ? b : a;
              rezeCtx.missileArmed = false;
              const blastCenter = { x: hitBall.x, y: hitBall.y };
              // In 8-Ball mode, the Bomb Missile cannot incinerate the 8-ball (still detonates shockwave)
              const canIncinerate = hitBall.group !== 'eight';

              if (canIncinerate) {
                // Incinerate the first struck object ball immediately
                hitBall.pocketed = true;
                hitBall.sinkProgress = 1;
                hitBall.sinkPocketPos = undefined;
                hitBall.vx = 0;
                hitBall.vy = 0;
                hitBall.curveAccel = 0;
                if (!newlyPocketedIds.includes(hitBall.id)) {
                  newlyPocketedIds.push(hitBall.id);
                }
                if (telemetry) {
                  if (!telemetry.pocketedBallIds.includes(hitBall.id)) {
                    telemetry.pocketedBallIds.push(hitBall.id);
                  }
                  telemetry.rezeBurnedBallIds = telemetry.rezeBurnedBallIds ?? [];
                  if (!telemetry.rezeBurnedBallIds.includes(hitBall.id)) {
                    telemetry.rezeBurnedBallIds.push(hitBall.id);
                  }
                  telemetry.rezeMissileBurnedBallId = hitBall.id;
                  telemetry.cushionHitAfterContact = true;
                }
              }
              if (telemetry) {
                telemetry.rezeMissileDetonated = true;
              }

              // Massive deterministic radial shockwave blasting all nearby balls outward
              const {
                missileShockwaveRadius,
                missileShockwaveMaxImpulse,
                missileShockwaveMinImpulse,
              } = GAME_CONFIG.skills.reze;
              for (const other of balls) {
                if (other.id === hitBall.id || other.id === 0 || other.isClone || other.pocketed) {
                  continue;
                }
                const sdx = other.x - blastCenter.x;
                const sdy = other.y - blastCenter.y;
                const sDist = Math.hypot(sdx, sdy);
                if (sDist > 1e-4 && sDist < missileShockwaveRadius) {
                  const falloff = Math.pow(1 - sDist / missileShockwaveRadius, 1.05);
                  const push =
                    missileShockwaveMinImpulse +
                    (missileShockwaveMaxImpulse - missileShockwaveMinImpulse) * falloff;
                  other.vx += (sdx / sDist) * push;
                  other.vy += (sdy / sDist) * push;
                  markSkillInfluence(telemetry, 'reze', other.id);
                }
              }

              rezeMissileDetonation = {
                point: blastCenter,
                incineratedBallId: canIncinerate ? hitBall.id : null,
              };
            }
            // Weaver: the linked ball keeps its normal collision result. Its partner receives
            // the reversed collision impulse as an extra velocity change; the first linked
            // contact consumes the link immediately.
            if (weaverCtx?.link) {
              const transfer = computeWeaverTransfer(
                weaverCtx.link,
                col.ballAId,
                col.ballBId,
                impulseOnA
              );
              if (transfer) {
                const owner = weaverCtx.link.owner;
                weaverCtx.link = null;
                markSkillInfluence(telemetry, 'weaver', transfer.hitBallId, owner);
                markSkillInfluence(telemetry, 'weaver', transfer.otherBallId, owner);
                const partner = balls.find(
                  (candidate) => candidate.id === transfer.otherBallId
                );
                if (partner && !partner.pocketed) {
                  partner.vx += transfer.impulse.x;
                  partner.vy += transfer.impulse.y;
                }
                weaverLinkTrigger = {
                  point: { x: col.point.x, y: col.point.y },
                  hitBallId: transfer.hitBallId,
                  otherBallId: transfer.otherBallId,
                  impulse: { ...transfer.impulse },
                };
              }
            }
            // Forward-only propagation across every skill set after this collision's direct seeds.
            propagateSkillInfluence(telemetry, col.ballAId, col.ballBId, aWasMoving, bWasMoving);
          }
        }
      }

      // 3a-bis. Reze Passive Table Bombs contact detection
      if (rezeCtx && rezeCtx.bombs.length > 0) {
        const { bombSpeedMultiplier } = GAME_CONFIG.skills.reze;

        for (let bi = rezeCtx.bombs.length - 1; bi >= 0; bi--) {
          const bomb = rezeCtx.bombs[bi];
          const touchDist = ballRadius + bomb.radius;
          const touchDistSq = touchDist * touchDist;
          let triggeredBall: Ball | null = null;
          for (const b of balls) {
            if (b.pocketed) continue;
            if ((b.z ?? 0) > ballRadius * 0.85) continue;
            const dx = b.x - bomb.x;
            const dy = b.y - bomb.y;
            if (dx * dx + dy * dy <= touchDistSq) {
              triggeredBall = b;
              break;
            }
          }

          if (!triggeredBall) continue;
          // Bomb is consumed immediately upon contact
          rezeCtx.bombs.splice(bi, 1);
          const blastPoint = { x: bomb.x, y: bomb.y };

          if (
            triggeredBall.id === 0 ||
            triggeredBall.isClone ||
            !rezeCtx.isOwnersBall(triggeredBall, bomb.owner)
          ) {
            // Cue balls and non-owned balls keep their direction and only speed up,
            // so opponents can deliberately use Reze's bombs as boost pads.
            triggeredBall.vx *= bombSpeedMultiplier;
            triggeredBall.vy *= bombSpeedMultiplier;
            if (triggeredBall.vx !== 0 || triggeredBall.vy !== 0) {
              markSkillInfluence(telemetry, 'reze', triggeredBall.id, bomb.owner);
            }
            rezeBombTriggers.push({
              point: blastPoint,
              kind: 'boost',
              ballId: triggeredBall.id,
              owner: bomb.owner,
            });
          } else {
            // Reze's own ball touching bomb: incinerated directly (counts as scored/pocketed)
            triggeredBall.pocketed = true;
            triggeredBall.sinkProgress = 1;
            triggeredBall.sinkPocketPos = undefined;
            triggeredBall.vx = 0;
            triggeredBall.vy = 0;
            triggeredBall.curveAccel = 0;
            if (!newlyPocketedIds.includes(triggeredBall.id)) {
              newlyPocketedIds.push(triggeredBall.id);
            }
            if (telemetry) {
              if (!telemetry.pocketedBallIds.includes(triggeredBall.id)) {
                telemetry.pocketedBallIds.push(triggeredBall.id);
              }
              telemetry.rezeBurnedBallIds = telemetry.rezeBurnedBallIds ?? [];
              if (!telemetry.rezeBurnedBallIds.includes(triggeredBall.id)) {
                telemetry.rezeBurnedBallIds.push(triggeredBall.id);
              }
              telemetry.cushionHitAfterContact = true;
            }
            rezeBombTriggers.push({
              point: blastPoint,
              kind: 'own_burn',
              ballId: triggeredBall.id,
              owner: bomb.owner,
            });
          }
        }
      }

      // 3b. Ball-cushion, pocket-jaw & Esdeath sealed-pocket ice barrier collisions
      for (const b of balls) {
        if (b.pocketed) continue;

        for (const sealedBarrierSeg of sealedBarrierSegs) {
          const iceCol = resolveBallCushion(
            b,
            sealedBarrierSeg,
            ballRadius,
            subDt,
            0,
            randFn,
            iceBarrierRestitution
          );
          if (iceCol) {
            b.curveAccel = 0;
            stepCushionCollisions.push(iceCol);
            iceBarrierHits.push({
              point: iceCol.point,
              impactSpeed: iceCol.impactSpeed,
            });
            if (telemetry) {
              telemetry.cushionCollisions.push(iceCol);
              telemetry.cushionHitCount++;
              if (telemetry.firstContactBallId !== null) {
                telemetry.cushionHitAfterContact = true;
              }
              if (iceCol.impactSpeed > telemetry.maxImpactSpeed) {
                telemetry.maxImpactSpeed = iceCol.impactSpeed;
              }
            }
          }
        }

        for (const seg of geometry.cushions) {
          // When Lawrence enlarges pockets, allow balls inside the widened mouth to bypass narrow jaws cleanly
          if (pocketScale > 1.01 && seg.isJaw) {
            let nearExpandedPocket = false;
            for (const pk of geometry.pockets) {
              if (sealedPocketSet?.has(pk.id)) continue;
              const clearR = pk.captureRadius * pocketScale + ballRadius * 0.55;
              const pdx = b.x - pk.x;
              const pdy = b.y - pk.y;
              if (pdx * pdx + pdy * pdy <= clearR * clearR) {
                nearExpandedPocket = true;
                break;
              }
            }
            if (nearExpandedPocket) continue;
          }

          // Yun's Rail Warp: first contact with a main rail teleports cue ball to the opposite rail
          if (b.id === 0 && railWarpState && railWarpState.remainingWarps > 0 && !seg.isJaw) {
            const warped = tryTriggerRailWarp(b, seg, ballRadius, subDt, railWarpState);
            if (warped) {
              railWarpEvent = warped;
              markSkillInfluence(telemetry, 'yun', b.id);
              if (telemetry) {
                telemetry.cushionHitCount++;
                if (telemetry.firstContactBallId !== null) {
                  telemetry.cushionHitAfterContact = true;
                }
              }
              break;
            }
          }

          const cCol = resolveBallCushion(
            b,
            seg,
            ballRadius,
            subDt,
            cushionDeviationDeg,
            randFn
          );
          if (cCol) {
            b.curveAccel = 0;
            stepCushionCollisions.push(cCol);
            // Jebson candidates: only flat main cushions count as "real" banks (jaws/ice excluded).
            if (!seg.isJaw) markSkillInfluence(telemetry, 'jebson', b.id);
            if (telemetry) {
              telemetry.cushionCollisions.push(cCol);
              telemetry.cushionHitCount++;
              if (telemetry.firstContactBallId !== null) {
                telemetry.cushionHitAfterContact = true;
              }
              if (cCol.impactSpeed > telemetry.maxImpactSpeed) {
                telemetry.maxImpactSpeed = cCol.impactSpeed;
              }
            }
          }
        }

        // Safety clamp behind pocket jaws
        if (b.x < minBoundX) {
          b.x = minBoundX;
          b.vx = Math.abs(b.vx) * 0.5;
        } else if (b.x > maxBoundX) {
          b.x = maxBoundX;
          b.vx = -Math.abs(b.vx) * 0.5;
        }
        if (b.y < minBoundY) {
          b.y = minBoundY;
          b.vy = Math.abs(b.vy) * 0.5;
        } else if (b.y > maxBoundY) {
          b.y = maxBoundY;
          b.vy = -Math.abs(b.vy) * 0.5;
        }
      }
    }

    // 4. Friction & stop threshold (airborne balls only experience minimal air drag)
    for (const b of balls) {
      if (b.pocketed) continue;
      if (b.vx === 0 && b.vy === 0) continue;

      if ((b.z ?? 0) > 0) {
        b.vx *= airDragFactor;
        b.vy *= airDragFactor;
        continue;
      }

      // Esdeath Ice Path: deterministic entry slip deflection + low-friction gliding
      // (skipped when applyIcePhysics === false so Esdeath is immune to her own ice path)
      let ballOnIce = false;
      const hasAnyIceRibbon =
        activeFrostDomain !== null &&
        (activeFrostDomain.pathPoints.length >= 2 ||
          Boolean(activeFrostDomain.extraPaths?.some((ep) => ep.length >= 2)));
      if (
        activeFrostDomain &&
        frostCtx &&
        frostCtx.applyIcePhysics !== false &&
        hasAnyIceRibbon
      ) {
        // Prevent self-interference while the cue ball is actively laying fresh ice behind itself
        const excludeTail = frostCtx.isLayingIce && b.id === 0 ? 4 : 0;
        ballOnIce = isPointOnFrostDomain(
          b.x,
          b.y,
          activeFrostDomain,
          iceHalfWidthSq,
          excludeTail
        );

        let track = frostCtx.ballIceStates.get(b.id);
        if (!track) {
          track = { onIce: false, iceEnterCount: 0, lastIceDeflectTime: -999 };
          frostCtx.ballIceStates.set(b.id, track);
        }

        if (!track.onIce && ballOnIce) {
          const curSpeed = Math.hypot(b.vx, b.vy);
          if (
            curSpeed > iceSlipMinSpeed &&
            frostCtx.simTime - track.lastIceDeflectTime >= iceSlipCooldownSec
          ) {
            const deflectDeg = deterministicIceDeflectionDeg(
              activeFrostDomain.iceSeed,
              b.id,
              track.iceEnterCount
            );
            const rad = (deflectDeg * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const nvx = b.vx * cos - b.vy * sin;
            const nvy = b.vx * sin + b.vy * cos;
            b.vx = nvx;
            b.vy = nvy;
            track.iceEnterCount += 1;
            track.lastIceDeflectTime = frostCtx.simTime;
            iceSlipEvents.push({
              point: { x: b.x, y: b.y },
              ballId: b.id,
              angleDeg: deflectDeg,
            });
          }
        }
        track.onIce = ballOnIce;
      }

      const activeDrag = ballOnIce ? iceDragFactor : dragFactor;
      const activeDecel = ballOnIce ? iceLinearDecel : linearDecel;
      const drivenByConveyor = isDrivenByConveyor(b);

      b.vx *= activeDrag;
      b.vy *= activeDrag;

      const speed = Math.hypot(b.vx, b.vy);
      // A driven ball starts each substep from rest, so its tiny first-step speed must
      // survive the normal stop threshold; it still gets ordinary felt drag each step.
      if ((!drivenByConveyor && speed <= stopSpeedThreshold) || speed <= activeDecel) {
        b.vx = 0;
        b.vy = 0;
        b.curveAccel = 0;
      } else {
        const nextSpeed = speed - activeDecel;
        const scale = nextSpeed / speed;
        b.vx *= scale;
        b.vy *= scale;
      }
    }
  }

  // A packed rack resting on a belt can trade collisions and centerline steering
  // forever at sub-pixel speeds (every ball stays just above the normal stop test).
  // Once all non-belt motion has stopped, absorb that remaining micro-jitter so the
  // stroke can settle; 0.75 px/s moves less than 0.02 px over several frames.
  if (conveyorCtx && activeConveyors.length > 0) {
    const microJitterBalls: Ball[] = [];
    let otherMotionRemains = false;
    for (const b of balls) {
      if (b.pocketed) continue;
      if ((b.z ?? 0) > 0 || (b.vz ?? 0) !== 0) {
        otherMotionRemains = true;
        break;
      }
      const speed = Math.hypot(b.vx, b.vy);
      if (speed === 0) continue;
      if (isDrivenByConveyor(b) && speed <= 0.75) {
        microJitterBalls.push(b);
      } else {
        otherMotionRemains = true;
        break;
      }
    }
    if (!otherMotionRemains) {
      for (const b of microJitterBalls) {
        b.vx = 0;
        b.vy = 0;
        b.curveAccel = 0;
      }
    }
  }

  return {
    ballCollisions: stepBallCollisions,
    cushionCollisions: stepCushionCollisions,
    newlyPocketedIds,
    allBallsStopped: !areAnyBallsMoving(balls),
    subStepsUsed: subSteps,
    shockwavePoint,
    railWarpEvent,
    iceBarrierHits: iceBarrierHits.length > 0 ? iceBarrierHits : undefined,
    iceSlipEvents: iceSlipEvents.length > 0 ? iceSlipEvents : undefined,
    rezeMissileDetonation,
    rezeBombTriggers: rezeBombTriggers.length > 0 ? rezeBombTriggers : undefined,
    weaverLinkTrigger,
  };
}

/**
 * Casts a deterministic ray from the cue ball along `angleRad` to find:
 * - `anchorPoint`: exact point on the cushion wall where Mikasa's ODM grapple hook latches
 * - `stopPoint`: safe ball-center resting spot flush against that cushion (no rail bounce)
 */
export function computeMikasaGrappleTarget(
  origin: Vec2,
  angleRad: number
): { anchorPoint: Vec2; stopPoint: Vec2; dir: Vec2 } {
  const { playWidth, playHeight } = GAME_CONFIG.table;
  const r = GAME_CONFIG.physics.ballRadius;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);

  const rayToRect = (minX: number, maxX: number, minY: number, maxY: number): Vec2 => {
    let tMin = Infinity;
    if (dx > 1e-6) tMin = Math.min(tMin, (maxX - origin.x) / dx);
    else if (dx < -1e-6) tMin = Math.min(tMin, (minX - origin.x) / dx);
    if (dy > 1e-6) tMin = Math.min(tMin, (maxY - origin.y) / dy);
    else if (dy < -1e-6) tMin = Math.min(tMin, (minY - origin.y) / dy);
    if (!Number.isFinite(tMin) || tMin < 0) tMin = 0;
    return {
      x: Math.max(minX, Math.min(maxX, origin.x + dx * tMin)),
      y: Math.max(minY, Math.min(maxY, origin.y + dy * tMin)),
    };
  };

  const anchorPoint = rayToRect(0, playWidth, 0, playHeight);
  const stopPoint = rayToRect(r + 1, playWidth - r - 1, r + 1, playHeight - r - 1);
  return { anchorPoint, stopPoint, dir: { x: dx, y: dy } };
}

/**
 * Whether Mikasa's airborne straight-line pull flies over at least one
 * unpocketed object ball. Uses the swept cue-ball footprint (2R clearance).
 */
export function mikasaAirbornePullCrossesBalls(
  start: Vec2,
  stop: Vec2,
  balls: readonly Pick<Ball, 'id' | 'x' | 'y' | 'pocketed'>[]
): boolean {
  const dx = stop.x - start.x;
  const dy = stop.y - start.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return false;
  const clearance = GAME_CONFIG.physics.ballRadius * 2;

  return balls.some((ball) => {
    if (ball.id <= 0 || ball.pocketed) return false;
    const t = Math.max(
      0,
      Math.min(1, ((ball.x - start.x) * dx + (ball.y - start.y) * dy) / lenSq)
    );
    const closestX = start.x + dx * t;
    const closestY = start.y + dy * t;
    return Math.hypot(ball.x - closestX, ball.y - closestY) < clearance;
  });
}

export interface MikasaGrappleStepResult {
  latchedThisStep: boolean;
  finished: boolean;
  newlyPocketedIds: number[];
  maxBallImpact: number;
}

/**
 * Deterministic physics stepper for Mikasa's ODM Grapple Hook maneuver:
 * - mode === 'airborne': launches cue ball into a smooth vertical arc over all balls, landing cleanly at the rail.
 * - mode === 'surface': triggered on first object-ball contact during a normal shot; reels the cue ball
 *   along the felt plane straight to the planted rail anchor, knocking away any balls in its path while
 *   simulating all moving object balls (pockets, cushions, collisions & friction).
 */
export function stepMikasaGrapple(
  balls: Ball[],
  grapple: MikasaGrappleState,
  dt: number,
  telemetry?: ShotTelemetry,
  geometry: TableGeometry = TABLE_GEOMETRY,
  sealedPocketIds: number[] = []
): MikasaGrappleStepResult {
  const newlyPocketedIds: number[] = [];
  let maxBallImpact = 0;
  if (!grapple.active) {
    return { latchedThisStep: false, finished: true, newlyPocketedIds, maxBallImpact };
  }

  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) {
    grapple.active = false;
    return { latchedThisStep: false, finished: true, newlyPocketedIds, maxBallImpact };
  }

  // Advance sink animations for any already-pocketed balls
  const sinkRate = dt / GAME_CONFIG.visuals.sinkAnimDuration;
  for (const ball of balls) {
    if (ball.pocketed && ball.sinkProgress < 1) {
      ball.sinkProgress = Math.min(1, ball.sinkProgress + sinkRate);
    }
  }

  // Phase 1: Steel cable shoots out to the cushion anchor
  if (grapple.phase === 'firing') {
    const dur = Math.max(0.02, GAME_CONFIG.skills.mikasa.hookFireDuration);
    grapple.cableProgress = Math.min(1, grapple.cableProgress + dt / dur);
    cue.vx = 0;
    cue.vy = 0;
    cue.z = 0;
    cue.vz = 0;
    if (grapple.cableProgress >= 1) {
      grapple.phase = 'reeling';
      if (!grapple.startPoint) {
        grapple.startPoint = { x: cue.x, y: cue.y };
      }
      if (!grapple.totalDist) {
        grapple.totalDist = Math.max(
          1,
          Math.hypot(grapple.stopPoint.x - cue.x, grapple.stopPoint.y - cue.y)
        );
      }
      return { latchedThisStep: true, finished: false, newlyPocketedIds, maxBallImpact };
    }
    return { latchedThisStep: false, finished: false, newlyPocketedIds, maxBallImpact };
  }

  // Phase 2: High-speed reel-in (airborne OR surface-plane)
  const { playWidth, playHeight } = GAME_CONFIG.table;
  const { ballRadius: r, rollingFriction, linearDrag, stopSpeedThreshold } = GAME_CONFIG.physics;
  const minSep = r * 2;
  const isAirborne = grapple.mode === 'airborne';
  const totalDist =
    grapple.totalDist ??
    Math.max(1, Math.hypot(grapple.stopPoint.x - cue.x, grapple.stopPoint.y - cue.y));
  const arcPeak = Math.max(42, Math.min(82, totalDist * 0.22));
  const subSteps = 6;
  const subDt = dt / subSteps;
  const dragFactor = Math.exp(-linearDrag * subDt);
  const linearDecel = rollingFriction * subDt;

  let finished = false;

  for (let s = 0; s < subSteps; s++) {
    if (grapple.triggerGraceTimer && grapple.triggerGraceTimer > 0) {
      grapple.triggerGraceTimer = Math.max(0, grapple.triggerGraceTimer - subDt);
    }

    const toStopX = grapple.stopPoint.x - cue.x;
    const toStopY = grapple.stopPoint.y - cue.y;
    const remDist = Math.hypot(toStopX, toStopY);
    const stepMove = grapple.reelSpeed * subDt;

    let reachedRail = false;
    if (remDist <= stepMove + 0.5) {
      cue.x = grapple.stopPoint.x;
      cue.y = grapple.stopPoint.y;
      cue.vx = 0;
      cue.vy = 0;
      cue.z = 0;
      cue.vz = 0;
      reachedRail = true;
    } else {
      const ux = toStopX / remDist;
      const uy = toStopY / remDist;
      cue.x += ux * stepMove;
      cue.y += uy * stepMove;
      cue.vx = ux * grapple.reelSpeed;
      cue.vy = uy * grapple.reelSpeed;
      if (isAirborne) {
        const progress = Math.max(0, Math.min(1, 1 - (remDist - stepMove) / totalDist));
        cue.z = Math.sin(progress * Math.PI) * arcPeak;
      } else {
        cue.z = 0;
      }
      cue.vz = 0;
      cue.rollPhase = (cue.rollPhase + stepMove / r) % (Math.PI * 2);
      cue.rollAngle = Math.atan2(uy, ux);
    }

    // Surface-plane pull: knock aside any object balls along the path & simulate all moving object balls
    if (!isAirborne) {
      for (const b of balls) {
        if (b.id <= 0 || b.pocketed) continue;
        if (
          grapple.triggerBallId === b.id &&
          (grapple.triggerGraceTimer ?? 0) > 0
        ) {
          continue;
        }
        const dx = b.x - cue.x;
        const dy = b.y - cue.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minSep) {
          let nx: number;
          let ny: number;
          if (dist > 1e-4) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            nx = -grapple.dir.y;
            ny = grapple.dir.x;
          }
          const cross = grapple.dir.x * ny - grapple.dir.y * nx;
          const dotForward = grapple.dir.x * nx + grapple.dir.y * ny;
          if (Math.abs(cross) < 0.22 && dotForward > 0.7) {
            const sideSign = cross >= 0 ? 1 : -1;
            const sideX = -grapple.dir.y * sideSign;
            const sideY = grapple.dir.x * sideSign;
            const bx = nx * 0.78 + sideX * 0.62;
            const by = ny * 0.78 + sideY * 0.62;
            const bLen = Math.hypot(bx, by) || 1;
            nx = bx / bLen;
            ny = by / bLen;
          }
          const overlap = minSep - dist + 0.5;
          b.x = Math.max(r + 1, Math.min(playWidth - r - 1, b.x + nx * overlap));
          b.y = Math.max(r + 1, Math.min(playHeight - r - 1, b.y + ny * overlap));

          const knockSpeed = Math.max(460, grapple.reelSpeed * 0.72);
          const relAlongNormal = (b.vx - cue.vx) * nx + (b.vy - cue.vy) * ny;
          const impulse =
            relAlongNormal < 0 ? Math.max(knockSpeed, -relAlongNormal * 0.92) : knockSpeed * 0.55;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
          markSkillInfluence(telemetry, 'mikasa', b.id);
          if (impulse > maxBallImpact) maxBallImpact = impulse;
        }
      }

      // Integrate all moving object balls (including the first-struck ball + knocked-aside balls)
      for (const b of balls) {
        if (b.id <= 0 || b.pocketed) continue;
        if (b.vx === 0 && b.vy === 0) continue;
        const moveX = b.vx * subDt;
        const moveY = b.vy * subDt;
        b.x += moveX;
        b.y += moveY;
        const dm = Math.hypot(moveX, moveY);
        if (dm > 1e-4) {
          b.rollPhase = (b.rollPhase + dm / r) % (Math.PI * 2);
          b.rollAngle = Math.atan2(moveY, moveX);
        }

        let potted = false;
        for (const pocket of geometry.pockets) {
          if (sealedPocketIds.includes(pocket.id)) continue;
          const pdx = b.x - pocket.x;
          const pdy = b.y - pocket.y;
          if (pdx * pdx + pdy * pdy <= pocket.captureRadius * pocket.captureRadius) {
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            b.sinkProgress = 0;
            b.sinkPocketPos = { x: pocket.x, y: pocket.y };
            newlyPocketedIds.push(b.id);
            if (telemetry && !telemetry.pocketedBallIds.includes(b.id)) {
              telemetry.pocketedBallIds.push(b.id);
            }
            potted = true;
            break;
          }
        }
        if (potted) continue;

        for (const seg of geometry.cushions) {
          const cCol = resolveBallCushion(b, seg, r, subDt, 0, Math.random);
          if (cCol && telemetry) {
            telemetry.cushionHitCount++;
            if (telemetry.firstContactBallId !== null) {
              telemetry.cushionHitAfterContact = true;
            }
          }
        }

        b.vx *= dragFactor;
        b.vy *= dragFactor;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp <= stopSpeedThreshold || sp <= linearDecel) {
          b.vx = 0;
          b.vy = 0;
        } else {
          const sc = (sp - linearDecel) / sp;
          b.vx *= sc;
          b.vy *= sc;
        }
      }

      // Object-to-object ball collisions while surface-pulling
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.id <= 0 || a.pocketed) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (b.id <= 0 || b.pocketed) continue;
          const aWasMoving = a.vx !== 0 || a.vy !== 0;
          const bWasMoving = b.vx !== 0 || b.vy !== 0;
          const resolvedCollision = resolveBallBall(a, b, r, subDt);
          if (resolvedCollision) {
            const { event: col } = resolvedCollision;
            propagateSkillInfluence(telemetry, col.ballAId, col.ballBId, aWasMoving, bWasMoving);
            if (col.impactSpeed > maxBallImpact) {
              maxBallImpact = col.impactSpeed;
            }
          }
        }
      }
    }

    if (reachedRail) {
      cue.vx = 0;
      cue.vy = 0;
      cue.z = 0;
      cue.vz = 0;
      if (telemetry) {
        telemetry.cushionHitCount++;
        if (telemetry.firstContactBallId !== null) {
          telemetry.cushionHitAfterContact = true;
        }
      }
      grapple.active = false;
      finished = true;
      break;
    }
  }

  return { latchedThisStep: false, finished, newlyPocketedIds, maxBallImpact };
}
