import { GAME_CONFIG, TABLE_GEOMETRY } from '../config/gameConfig';
import {
  computeRailWarpMapping,
  computeShotSpeed,
  isFlatMainRailNormal,
} from './physics';
import type {
  Ball,
  CushionSegment,
  GhostPassGroup,
  RailWarpEvent,
  ShotMode,
  TableGeometry,
  TrajectoryPreview,
  TrajectoryPreviewOptions,
  TrajectorySegment,
  Vec2,
} from '../types/game';

export interface JumpPreview {
  origin: Vec2;
  /** Short directional stub endpoint for normal (non-Jebson) jump aiming */
  shortEnd: Vec2;
  /** Segment where cue ball height >= 2 * ballRadius (shown cleanly with Jebson Insight) */
  clearanceStart: Vec2;
  clearanceEnd: Vec2;
  /** Predicted landing position on felt */
  landing: Vec2;
  /**
   * Normal-jump landing marker diameter factor (1 .. 1 + max growth), growing with flight
   * distance. Jebson's precise insight keeps its fixed ring (1).
   */
  landingGlowScale: number;
  /** True when current power is below minimum effective jump threshold */
  isLowPower: boolean;
  /** True when Jebson's Trajectory Insight unlocks full precision preview */
  isJebsonEnhanced: boolean;
}

export interface CurvePreview {
  points: Vec2[];
  /** Truncated short curved trend points (~120px) for normal (non-Jebson) curve aiming */
  shortPoints: Vec2[];
  ghostBall: Vec2 | null;
  /** Optional target ball initial path shown ONLY when Jebson Insight is active */
  targetHint: TrajectorySegment | null;
  direction: 'left' | 'right';
  isJebsonEnhanced: boolean;
}

interface RayHit {
  t: number;
  point: Vec2;
  normal: Vec2;
  kind: 'ball' | 'cushion' | 'pocket';
  ballId?: number;
  isJaw?: boolean;
  segmentId?: string;
}

const EPS = 1e-5;

/**
 * Swept circle (radius R) moving from `origin` along unit vector `dir`
 * against a stationary target circle of radius `targetRadius` at `center`.
 * Returns distance `t >= 0` along `dir` to first contact, or null.
 */
function intersectSweptCircleCircle(
  origin: Vec2,
  dir: Vec2,
  center: Vec2,
  combinedRadius: number
): { t: number; normal: Vec2 } | null {
  const ox = origin.x - center.x;
  const oy = origin.y - center.y;
  const b = ox * dir.x + oy * dir.y;
  // Moving away from target
  if (b >= 0) return null;

  const c = ox * ox + oy * oy - combinedRadius * combinedRadius;
  const disc = b * b - c;
  if (disc < 0) return null;

  const t = -b - Math.sqrt(disc);
  if (t < EPS) return null;

  const hitX = origin.x + dir.x * t;
  const hitY = origin.y + dir.y * t;
  const nx = (hitX - center.x) / combinedRadius;
  const ny = (hitY - center.y) / combinedRadius;
  return { t, normal: { x: nx, y: ny } };
}

/**
 * Swept circle (radius R) moving from `origin` along unit vector `dir`
 * against a cushion line segment (capsule = parallel offset edges + endpoint circles).
 */
function intersectSweptCircleSegment(
  origin: Vec2,
  dir: Vec2,
  seg: CushionSegment,
  radius: number
): { t: number; normal: Vec2 } | null {
  let bestT = Infinity;
  let bestNormal: Vec2 | null = null;

  const abx = seg.b.x - seg.a.x;
  const aby = seg.b.y - seg.a.y;
  const len = Math.hypot(abx, aby);

  if (len > EPS) {
    const ux = abx / len;
    const uy = aby / len;
    // Two unit normals of the segment
    const normals: Vec2[] = [
      { x: -uy, y: ux },
      { x: uy, y: -ux },
    ];

    for (const n of normals) {
      const denom = dir.x * n.x + dir.y * n.y;
      // Only collide when approaching this side of the segment
      if (denom >= -EPS) continue;

      // Signed distance from origin to segment line along n
      const distToLine = (origin.x - seg.a.x) * n.x + (origin.y - seg.a.y) * n.y;
      const t = (radius - distToLine) / denom;
      if (t < EPS || t >= bestT) continue;

      const cx = origin.x + dir.x * t;
      const cy = origin.y + dir.y * t;
      // Project hit center onto segment AB
      const proj = (cx - seg.a.x) * ux + (cy - seg.a.y) * uy;
      if (proj >= 0 && proj <= len) {
        bestT = t;
        bestNormal = n;
      }
    }
  }

  // Also test the two rounded endpoints (jaw knuckles)
  const endpoints: Vec2[] = [seg.a, seg.b];
  for (const ep of endpoints) {
    const hit = intersectSweptCircleCircle(origin, dir, ep, radius);
    if (hit && hit.t < bestT) {
      bestT = hit.t;
      bestNormal = hit.normal;
    }
  }

  if (bestNormal && bestT < Infinity) {
    return { t: bestT, normal: bestNormal };
  }
  return null;
}

/**
 * Casts a swept ball from `origin` in unit direction `dir` and returns the
 * nearest collision among active balls, cushions, and pockets.
 */
function castBallRay(
  origin: Vec2,
  dir: Vec2,
  balls: Ball[],
  ignoreBallIds: Set<number>,
  maxDistance: number,
  geometry: TableGeometry
): RayHit | null {
  const r = GAME_CONFIG.physics.ballRadius;
  let nearest: RayHit | null = null;
  let minT = maxDistance;

  // 1. Check pockets (ball center entering capture radius)
  for (const pocket of geometry.pockets) {
    const hit = intersectSweptCircleCircle(origin, dir, pocket, pocket.captureRadius);
    if (hit && hit.t < minT) {
      minT = hit.t;
      nearest = {
        t: hit.t,
        point: { x: origin.x + dir.x * hit.t, y: origin.y + dir.y * hit.t },
        normal: hit.normal,
        kind: 'pocket',
      };
    }
  }

  // 2. Check object balls (combined radius = 2 * ballRadius)
  for (const b of balls) {
    if (b.pocketed || ignoreBallIds.has(b.id)) continue;
    const hit = intersectSweptCircleCircle(origin, dir, b, r * 2);
    if (hit && hit.t < minT) {
      minT = hit.t;
      nearest = {
        t: hit.t,
        point: { x: origin.x + dir.x * hit.t, y: origin.y + dir.y * hit.t },
        normal: hit.normal,
        kind: 'ball',
        ballId: b.id,
      };
    }
  }

  // 3. Check cushion & pocket jaw segments
  for (const seg of geometry.cushions) {
    const hit = intersectSweptCircleSegment(origin, dir, seg, r);
    if (hit && hit.t < minT) {
      minT = hit.t;
      nearest = {
        t: hit.t,
        point: { x: origin.x + dir.x * hit.t, y: origin.y + dir.y * hit.t },
        normal: hit.normal,
        kind: 'cushion',
        isJaw: seg.isJaw,
        segmentId: seg.id,
      };
    }
  }

  return nearest;
}

/**
 * Exact inelastic cushion reflection matching `resolveBallCushion` in `physics.ts`:
 * tangential velocity is preserved while normal velocity scales by `-restitution`.
 */
function reflectWithRestitution(
  dir: Vec2,
  normal: Vec2,
  restitution: number
): { dir: Vec2; speedScale: number } {
  const vn = dir.x * normal.x + dir.y * normal.y;
  const rx = dir.x - (1 + restitution) * vn * normal.x;
  const ry = dir.y - (1 + restitution) * vn * normal.y;
  const len = Math.hypot(rx, ry) || 1;
  // |reflect| is the fraction of speed kept when dir is a unit velocity vector.
  return { dir: { x: rx / len, y: ry / len }, speedScale: len };
}

/** Rolling distance until the engine's stop threshold (felt deceleration + linear drag). */
export function computeRollingDistance(speed: number): number {
  const { rollingFriction: a, linearDrag: k, stopSpeedThreshold: vStop } = GAME_CONFIG.physics;
  if (speed <= vStop) return 0;
  return (speed - vStop) / k - (a / (k * k)) * Math.log((speed + a / k) / (vStop + a / k));
}

/** Speed left after rolling `distance` on felt, or null if the ball stops before covering it. */
function speedAfterRolling(speed: number, distance: number): number | null {
  if (distance <= 0) return speed;
  const remaining = computeRollingDistance(speed) - distance;
  if (remaining <= 0) return null;
  const vStop = GAME_CONFIG.physics.stopSpeedThreshold;
  let low: number = vStop;
  let high = speed;
  // computeRollingDistance is strictly increasing in speed; bisect its inverse.
  for (let i = 0; i < 28; i++) {
    const mid = (low + high) * 0.5;
    if (computeRollingDistance(mid) < remaining) low = mid;
    else high = mid;
  }
  return (low + high) * 0.5;
}

/**
 * Pure trajectory preview function shared by:
 * - Normal aiming (0 bounces, short target/deflection stub)
 * - Jebson's "Trajectory Insight" skill (up to 2 cue-ball cushion bounces +
 *   target-ball full trajectory with 1 cushion bounce + cue-ball deflection path)
 */
export function computeTrajectoryPreview(
  cueBall: Ball,
  angleRad: number,
  balls: Ball[],
  options: TrajectoryPreviewOptions = GAME_CONFIG.aim.normalPreview,
  geometry: TableGeometry = TABLE_GEOMETRY,
  ghostPassGroup: GhostPassGroup | null = null,
  ghostPassEight = false,
  railWarpCount = 0,
  normalizedPower = 1,
  powerMultiplier = 1
): TrajectoryPreview {
  const cuePath: TrajectorySegment[] = [];
  const targetPath: TrajectorySegment[] = [];
  const cueDeflectionPath: TrajectorySegment[] = [];
  let railWarp: RailWarpEvent | null = null;

  if (cueBall.pocketed) {
    return {
      cuePath,
      ghostBall: null,
      hitBallId: null,
      targetPath,
      cueDeflectionPath,
      railWarp: null,
    };
  }

  const maxRayDist = 1800;
  const ignoreCue = new Set<number>([cueBall.id]);
  if (ghostPassGroup || ghostPassEight) {
    for (const b of balls) {
      if (
        (ghostPassGroup !== null && b.group === ghostPassGroup) ||
        (ghostPassEight && b.group === 'eight')
      ) {
        ignoreCue.add(b.id);
      }
    }
  }

  let currOrigin: Vec2 = { x: cueBall.x, y: cueBall.y };
  let currDir: Vec2 = { x: Math.cos(angleRad), y: Math.sin(angleRad) };
  let remainingWarps = railWarpCount;
  const limitByPower = options.limitByPower === true;
  let cueSpeed = computeShotSpeed(normalizedPower, powerMultiplier);

  let ghostBall: Vec2 | null = null;
  let hitBallId: number | null = null;
  let hitTargetBall: Ball | null = null;
  let impactDir: Vec2 = currDir;

  // Trace cue ball path (supports Yun's Rail Warp + Jebson's multi-cushion reflections)
  let bounce = 0;
  let safetyIters = 0;
  while (bounce <= options.maxCueBounces && safetyIters < 8) {
    safetyIters++;
    const travelLeft = limitByPower
      ? Math.min(maxRayDist, computeRollingDistance(cueSpeed))
      : maxRayDist;
    if (travelLeft <= 0.5) break;
    const hit = castBallRay(currOrigin, currDir, balls, ignoreCue, travelLeft, geometry);
    if (!hit) {
      cuePath.push({
        from: currOrigin,
        to: {
          x: currOrigin.x + currDir.x * travelLeft,
          y: currOrigin.y + currDir.y * travelLeft,
        },
      });
      break;
    }

    cuePath.push({ from: currOrigin, to: hit.point });
    if (limitByPower) {
      const speedAtHit = speedAfterRolling(cueSpeed, hit.t);
      if (speedAtHit === null) break;
      cueSpeed = speedAtHit;
    }

    if (hit.kind === 'ball' && hit.ballId !== undefined) {
      ghostBall = hit.point;
      hitBallId = hit.ballId;
      hitTargetBall = balls.find((b) => b.id === hit.ballId) ?? null;
      impactDir = currDir;
      break;
    }

    if (hit.kind === 'pocket') {
      ghostBall = hit.point;
      break;
    }

    // Yun Rail Warp: hitting a flat main rail warps to the opposite rail along the same direction
    if (
      hit.kind === 'cushion' &&
      !hit.isJaw &&
      hit.segmentId &&
      remainingWarps > 0 &&
      isFlatMainRailNormal(hit.segmentId, hit.normal)
    ) {
      const mapping = computeRailWarpMapping(hit.point, hit.segmentId);
      if (mapping) {
        railWarp = mapping;
        remainingWarps -= 1;
        currOrigin = mapping.exitBallPos;
        continue;
      }
    }

    // Normal cushion hit
    if (bounce === options.maxCueBounces) {
      ghostBall = hit.point;
      break;
    }

    // Reflect off cushion using exact physics restitution and nudge slightly off the normal
    const bounceRestitution = hit.isJaw
      ? GAME_CONFIG.physics.jawRestitution
      : GAME_CONFIG.physics.cushionRestitution;
    const reflected = reflectWithRestitution(currDir, hit.normal, bounceRestitution);
    currDir = reflected.dir;
    if (limitByPower) cueSpeed *= reflected.speedScale;
    currOrigin = {
      x: hit.point.x + hit.normal.x * 0.05,
      y: hit.point.y + hit.normal.y * 0.05,
    };
    bounce++;
  }

  // If the cue ball strikes a target ball, compute target-ball trajectory and cue-ball separation path
  if (hitTargetBall && ghostBall) {
    // Line of centers from ghost cue ball to target ball = exact elastic impulse direction
    const tdx = hitTargetBall.x - ghostBall.x;
    const tdy = hitTargetBall.y - ghostBall.y;
    const tLen = Math.hypot(tdx, tdy) || 1;
    const targetDir: Vec2 = { x: tdx / tLen, y: tdy / tLen };

    // Target ball impulse from the real equal-mass collision:
    // v_target = v_cue * (1 + e) / 2 * cos(cut angle). Cut shots therefore get less speed.
    const dot = impactDir.x * targetDir.x + impactDir.y * targetDir.y;
    const transfer = 0.5 * (1 + GAME_CONFIG.physics.ballRestitution);
    let targetSpeed = cueSpeed * transfer * Math.max(0, dot);

    // Trace target ball path (supports up to maxTargetBounces cushion bounces + Yun Ghost Conduction)
    let tOrigin: Vec2 = { x: hitTargetBall.x, y: hitTargetBall.y };
    let tDir: Vec2 = targetDir;
    let remainingLen = options.targetGuideMaxLength;
    const ignoreTarget = new Set<number>([cueBall.id, hitTargetBall.id]);
    if (ghostPassGroup || ghostPassEight) {
      for (const b of balls) {
        if (
          (ghostPassGroup !== null && b.group === ghostPassGroup) ||
          (ghostPassEight && b.group === 'eight')
        ) {
          ignoreTarget.add(b.id);
        }
      }
    }

    for (let bounce = 0; bounce <= options.maxTargetBounces && remainingLen > 1; bounce++) {
      const segmentLimit = limitByPower
        ? Math.min(remainingLen, computeRollingDistance(targetSpeed))
        : remainingLen;
      if (segmentLimit <= 1) break;
      const tHit = castBallRay(tOrigin, tDir, balls, ignoreTarget, segmentLimit, geometry);
      if (!tHit) {
        targetPath.push({
          from: tOrigin,
          to: {
            x: tOrigin.x + tDir.x * segmentLimit,
            y: tOrigin.y + tDir.y * segmentLimit,
          },
        });
        break;
      }

      targetPath.push({ from: tOrigin, to: tHit.point });
      remainingLen -= tHit.t;
      if (limitByPower) {
        const speedAtHit = speedAfterRolling(targetSpeed, tHit.t);
        if (speedAtHit === null) break;
        targetSpeed = speedAtHit;
      }

      if (tHit.kind !== 'cushion' || bounce === options.maxTargetBounces) {
        break;
      }

      const tBounceRestitution = tHit.isJaw
        ? GAME_CONFIG.physics.jawRestitution
        : GAME_CONFIG.physics.cushionRestitution;
      const reflected = reflectWithRestitution(tDir, tHit.normal, tBounceRestitution);
      tDir = reflected.dir;
      if (limitByPower) targetSpeed *= reflected.speedScale;
      tOrigin = {
        x: tHit.point.x + tHit.normal.x * 0.05,
        y: tHit.point.y + tHit.normal.y * 0.05,
      };
    }

    // Cue ball post-impact deflection direction using exact physics ballRestitution:
    // v_cue_after = v_in - 0.5 * (1 + e_ball) * (v_in · targetDir) * targetDir
    const defX = impactDir.x - transfer * dot * targetDir.x;
    const defY = impactDir.y - transfer * dot * targetDir.y;
    const defMag = Math.hypot(defX, defY);

    // Only draw deflection guide if not a dead-straight full-ball stun hit
    if (defMag > 0.04 && options.cueDeflectionMaxLength > 0) {
      const defDir: Vec2 = { x: defX / defMag, y: defY / defMag };
      // Scale stub length smoothly by tangent magnitude (longer on thin cuts, shorter on thick hits)
      let defDist = Math.min(
        options.cueDeflectionMaxLength,
        options.cueDeflectionMaxLength * Math.min(1, defMag * 1.4)
      );
      if (limitByPower) {
        defDist = Math.min(defDist, computeRollingDistance(cueSpeed * defMag));
      }
      if (defDist > 0.5) {
        const ignoreForDeflection = new Set<number>([cueBall.id, hitTargetBall.id]);
        const defHit = castBallRay(ghostBall, defDir, balls, ignoreForDeflection, defDist, geometry);
        const defEnd = defHit
          ? defHit.point
          : {
              x: ghostBall.x + defDir.x * defDist,
              y: ghostBall.y + defDir.y * defDist,
            };
        cueDeflectionPath.push({ from: ghostBall, to: defEnd });
      }
    }
  }

  return {
    cuePath,
    ghostBall,
    hitBallId,
    targetPath,
    cueDeflectionPath,
    railWarp,
  };
}

/**
 * Computes the airborne clearance segment and predicted landing position for a Jump Shot (W).
 */
export function computeJumpPreview(
  cueBall: Ball,
  angleRad: number,
  normalizedPower: number,
  powerMultiplier = 1,
  isJebsonEnhanced = false,
  isCharging = false
): JumpPreview {
  const rawPower = Math.max(0, Math.min(1, normalizedPower));
  const {
    ballRadius,
    jumpHorizontalScale,
    jumpMinVz,
    jumpMaxVz,
    jumpGravity,
    jumpAirDrag,
    jumpMinEffectivePower,
    jumpLandingGlowMaxGrowth,
  } = GAME_CONFIG.physics;
  const { playWidth, playHeight } = GAME_CONFIG.table;

  const isLowPower = isCharging && rawPower > 0.01 && rawPower < jumpMinEffectivePower;
  const p = Math.max(0.15, rawPower);
  const hSpeed = computeShotSpeed(p, powerMultiplier) * jumpHorizontalScale;
  const vz0 =
    p < jumpMinEffectivePower
      ? 145 + (p / jumpMinEffectivePower) * 105
      : jumpMinVz + (jumpMaxVz - jumpMinVz) * p;
  const totalTime = (2 * vz0) / jumpGravity;
  const fullPowerDistance =
    ((computeShotSpeed(1) * jumpHorizontalScale) / jumpAirDrag) *
    (1 - Math.exp(-jumpAirDrag * ((2 * jumpMaxVz) / jumpGravity)));
  const flightDistance =
    (hSpeed / jumpAirDrag) * (1 - Math.exp(-jumpAirDrag * totalTime));
  const landingGlowScale = isJebsonEnhanced
    ? 1
    : 1 + jumpLandingGlowMaxGrowth * Math.min(1, flightDistance / fullPowerDistance);
  const clearZ = ballRadius * 2;
  const disc = vz0 * vz0 - 2 * jumpGravity * clearZ;

  let tClearStart = totalTime * 0.25;
  let tClearEnd = totalTime * 0.75;
  if (disc > 0) {
    const s = Math.sqrt(disc);
    tClearStart = Math.max(0, (vz0 - s) / jumpGravity);
    tClearEnd = Math.min(totalTime, (vz0 + s) / jumpGravity);
  } else {
    tClearStart = totalTime * 0.5;
    tClearEnd = totalTime * 0.5;
  }

  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);

  const clampPt = (px: number, py: number): Vec2 => ({
    x: Math.max(ballRadius, Math.min(playWidth - ballRadius, px)),
    y: Math.max(ballRadius, Math.min(playHeight - ballRadius, py)),
  });

  const posAt = (t: number): Vec2 => {
    const dist = (hSpeed / jumpAirDrag) * (1 - Math.exp(-jumpAirDrag * t));
    return clampPt(cueBall.x + dx * dist, cueBall.y + dy * dist);
  };

  return {
    origin: { x: cueBall.x, y: cueBall.y },
    shortEnd: clampPt(cueBall.x + dx * 96, cueBall.y + dy * 96),
    clearanceStart: posAt(tClearStart),
    clearanceEnd: posAt(tClearEnd),
    landing: posAt(totalTime),
    landingGlowScale,
    isLowPower,
    isJebsonEnhanced,
  };
}

/**
 * Computes the curved cue-ball trajectory preview for a Curve / Massé Shot (E).
 * Normal mode only displays `shortPoints` (a short directional bend trend);
 * Jebson's Trajectory Insight unlocks the full `points`, `ghostBall`, and `targetHint`.
 */
export function computeCurvePreview(
  cueBall: Ball,
  angleRad: number,
  normalizedPower: number,
  powerMultiplier: number,
  shotMode: Extract<ShotMode, 'curve_left' | 'curve_right'>,
  balls: Ball[],
  ghostPassGroup: GhostPassGroup | null = null,
  ghostPassEight = false,
  isJebsonEnhanced = false
): CurvePreview {
  const p = Math.max(0.18, Math.min(1, normalizedPower));
  const {
    ballRadius,
    curveHorizontalScale,
    curveMinAccel,
    curveMaxAccel,
    curveSpinDecay,
    rollingFriction,
    linearDrag,
    stopSpeedThreshold,
  } = GAME_CONFIG.physics;
  const { playWidth, playHeight } = GAME_CONFIG.table;

  const speed0 = computeShotSpeed(p, powerMultiplier) * curveHorizontalScale;
  const sign = shotMode === 'curve_left' ? -1 : 1;
  let x = cueBall.x;
  let y = cueBall.y;
  let vx = Math.cos(angleRad) * speed0;
  let vy = Math.sin(angleRad) * speed0;
  let curveAccel = sign * (curveMinAccel + (curveMaxAccel - curveMinAccel) * p);

  const points: Vec2[] = [{ x, y }];
  const shortPoints: Vec2[] = [{ x, y }];
  let shortAccumLen = 0;
  const shortMaxLen = 122;
  let ghostBall: Vec2 | null = null;
  let targetHint: TrajectorySegment | null = null;

  const dt = 0.012;
  const dragFactor = Math.exp(-linearDrag * dt);
  const curveDecay = Math.exp(-curveSpinDecay * dt);
  const minBallDistSq = (ballRadius * 2) ** 2;

  for (let step = 0; step < 68; step++) {
    const sp = Math.hypot(vx, vy);
    if (sp <= stopSpeedThreshold) break;

    if (Math.abs(curveAccel) >= 12) {
      const ux = vx / sp;
      const uy = vy / sp;
      const dv = curveAccel * dt;
      vx += -uy * dv;
      vy += ux * dv;
      curveAccel *= curveDecay;
    }

    const prevX = x;
    const prevY = y;
    x += vx * dt;
    y += vy * dt;

    // Friction
    vx *= dragFactor;
    vy *= dragFactor;
    const nextSp = Math.hypot(vx, vy);
    if (nextSp <= rollingFriction * dt) break;
    const scale = (nextSp - rollingFriction * dt) / nextSp;
    vx *= scale;
    vy *= scale;

    // Stop at rail cushions
    if (
      x <= ballRadius ||
      x >= playWidth - ballRadius ||
      y <= ballRadius ||
      y >= playHeight - ballRadius
    ) {
      const cx = Math.max(ballRadius, Math.min(playWidth - ballRadius, x));
      const cy = Math.max(ballRadius, Math.min(playHeight - ballRadius, y));
      points.push({ x: cx, y: cy });
      if (shortAccumLen < shortMaxLen) {
        shortPoints.push({ x: cx, y: cy });
      }
      ghostBall = { x: cx, y: cy };
      break;
    }

    // Stop at first solid object ball
    let hitBall: Ball | null = null;
    for (const b of balls) {
      if (b.id === 0 || b.pocketed) continue;
      if (
        (ghostPassGroup !== null && b.group === ghostPassGroup) ||
        (ghostPassEight && b.group === 'eight')
      ) {
        continue;
      }
      const dx = x - b.x;
      const dy = y - b.y;
      if (dx * dx + dy * dy <= minBallDistSq) {
        hitBall = b;
        ghostBall = { x, y };
        break;
      }
    }

    points.push({ x, y });
    if (shortAccumLen < shortMaxLen) {
      shortAccumLen += Math.hypot(x - prevX, y - prevY);
      shortPoints.push({ x, y });
    }

    if (hitBall) {
      if (isJebsonEnhanced) {
        const tdx = hitBall.x - x;
        const tdy = hitBall.y - y;
        const tLen = Math.hypot(tdx, tdy) || 1;
        targetHint = {
          from: { x: hitBall.x, y: hitBall.y },
          to: {
            x: hitBall.x + (tdx / tLen) * 180,
            y: hitBall.y + (tdy / tLen) * 180,
          },
        };
      }
      break;
    }
  }

  return {
    points,
    shortPoints,
    ghostBall,
    targetHint,
    direction: shotMode === 'curve_left' ? 'left' : 'right',
    isJebsonEnhanced,
  };
}
