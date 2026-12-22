import { GAME_CONFIG, TABLE_GEOMETRY } from '../config/gameConfig';
import type {
  Ball,
  CushionSegment,
  TableGeometry,
  TrajectoryPreview,
  TrajectoryPreviewOptions,
  TrajectorySegment,
  Vec2,
} from '../types/game';

interface RayHit {
  t: number;
  point: Vec2;
  normal: Vec2;
  kind: 'ball' | 'cushion' | 'pocket';
  ballId?: number;
  isJaw?: boolean;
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
): Vec2 {
  const vn = dir.x * normal.x + dir.y * normal.y;
  const rx = dir.x - (1 + restitution) * vn * normal.x;
  const ry = dir.y - (1 + restitution) * vn * normal.y;
  const len = Math.hypot(rx, ry) || 1;
  return { x: rx / len, y: ry / len };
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
  ghostPassGroup: 'solid' | 'stripe' | null = null,
  ghostPassEight = false
): TrajectoryPreview {
  const cuePath: TrajectorySegment[] = [];
  const targetPath: TrajectorySegment[] = [];
  const cueDeflectionPath: TrajectorySegment[] = [];

  if (cueBall.pocketed) {
    return {
      cuePath,
      ghostBall: null,
      hitBallId: null,
      targetPath,
      cueDeflectionPath,
    };
  }

  const maxRayDist = 1800;
  const ignoreCue = new Set<number>([cueBall.id]);
  if (ghostPassGroup) {
    for (const b of balls) {
      if (b.group === ghostPassGroup || (ghostPassEight && b.group === 'eight')) {
        ignoreCue.add(b.id);
      }
    }
  }

  let currOrigin: Vec2 = { x: cueBall.x, y: cueBall.y };
  let currDir: Vec2 = { x: Math.cos(angleRad), y: Math.sin(angleRad) };

  let ghostBall: Vec2 | null = null;
  let hitBallId: number | null = null;
  let hitTargetBall: Ball | null = null;
  let impactDir: Vec2 = currDir;

  // Trace cue ball path (up to maxCueBounces cushion reflections before hitting a ball or pocket)
  for (let bounce = 0; bounce <= options.maxCueBounces; bounce++) {
    const hit = castBallRay(currOrigin, currDir, balls, ignoreCue, maxRayDist, geometry);
    if (!hit) {
      cuePath.push({
        from: currOrigin,
        to: {
          x: currOrigin.x + currDir.x * maxRayDist,
          y: currOrigin.y + currDir.y * maxRayDist,
        },
      });
      break;
    }

    cuePath.push({ from: currOrigin, to: hit.point });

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

    // Cushion hit
    if (bounce === options.maxCueBounces) {
      ghostBall = hit.point;
      break;
    }

    // Reflect off cushion using exact physics restitution and nudge slightly off the normal
    const bounceRestitution = hit.isJaw
      ? GAME_CONFIG.physics.jawRestitution
      : GAME_CONFIG.physics.cushionRestitution;
    currDir = reflectWithRestitution(currDir, hit.normal, bounceRestitution);
    currOrigin = {
      x: hit.point.x + hit.normal.x * 0.05,
      y: hit.point.y + hit.normal.y * 0.05,
    };
  }

  // If the cue ball strikes a target ball, compute target-ball trajectory and cue-ball separation path
  if (hitTargetBall && ghostBall) {
    // Line of centers from ghost cue ball to target ball = exact elastic impulse direction
    const tdx = hitTargetBall.x - ghostBall.x;
    const tdy = hitTargetBall.y - ghostBall.y;
    const tLen = Math.hypot(tdx, tdy) || 1;
    const targetDir: Vec2 = { x: tdx / tLen, y: tdy / tLen };

    // Trace target ball path (supports up to maxTargetBounces cushion bounces)
    let tOrigin: Vec2 = { x: hitTargetBall.x, y: hitTargetBall.y };
    let tDir: Vec2 = targetDir;
    let remainingLen = options.targetGuideMaxLength;
    const ignoreTarget = new Set<number>([cueBall.id, hitTargetBall.id]);

    for (let bounce = 0; bounce <= options.maxTargetBounces && remainingLen > 1; bounce++) {
      const tHit = castBallRay(tOrigin, tDir, balls, ignoreTarget, remainingLen, geometry);
      if (!tHit) {
        targetPath.push({
          from: tOrigin,
          to: {
            x: tOrigin.x + tDir.x * remainingLen,
            y: tOrigin.y + tDir.y * remainingLen,
          },
        });
        break;
      }

      targetPath.push({ from: tOrigin, to: tHit.point });
      remainingLen -= tHit.t;

      if (tHit.kind !== 'cushion' || bounce === options.maxTargetBounces) {
        break;
      }

      const tBounceRestitution = tHit.isJaw
        ? GAME_CONFIG.physics.jawRestitution
        : GAME_CONFIG.physics.cushionRestitution;
      tDir = reflectWithRestitution(tDir, tHit.normal, tBounceRestitution);
      tOrigin = {
        x: tHit.point.x + tHit.normal.x * 0.05,
        y: tHit.point.y + tHit.normal.y * 0.05,
      };
    }

    // Cue ball post-impact deflection direction using exact physics ballRestitution:
    // v_cue_after = v_in - 0.5 * (1 + e_ball) * (v_in · targetDir) * targetDir
    const dot = impactDir.x * targetDir.x + impactDir.y * targetDir.y;
    const transfer = 0.5 * (1 + GAME_CONFIG.physics.ballRestitution);
    const defX = impactDir.x - transfer * dot * targetDir.x;
    const defY = impactDir.y - transfer * dot * targetDir.y;
    const defMag = Math.hypot(defX, defY);

    // Only draw deflection guide if not a dead-straight full-ball stun hit
    if (defMag > 0.04 && options.cueDeflectionMaxLength > 0) {
      const defDir: Vec2 = { x: defX / defMag, y: defY / defMag };
      // Scale stub length smoothly by tangent magnitude (longer on thin cuts, shorter on thick hits)
      const defDist = Math.min(
        options.cueDeflectionMaxLength,
        options.cueDeflectionMaxLength * Math.min(1, defMag * 1.4)
      );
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

  return {
    cuePath,
    ghostBall,
    hitBallId,
    targetPath,
    cueDeflectionPath,
  };
}
