import { GAME_CONFIG, TABLE_GEOMETRY } from '../config/gameConfig';
import type {
  Ball,
  BallCollisionEvent,
  CushionCollisionEvent,
  CushionSegment,
  PhysicsStepEvents,
  ShotMode,
  ShotTelemetry,
  TableGeometry,
  Vec2,
} from '../types/game';

/**
 * Creates a fresh ShotTelemetry object at the start of each stroke.
 */
export function createEmptyShotTelemetry(): ShotTelemetry {
  return {
    firstContactBallId: null,
    pocketedBallIds: [],
    cushionHitCount: 0,
    cushionHitAfterContact: false,
    ballCollisions: [],
    cushionCollisions: [],
    maxImpactSpeed: 0,
  };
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
  randFn: () => number = Math.random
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

    const restitution = seg.isJaw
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
): BallCollisionEvent | null {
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
    ballAId: a.id,
    ballBId: b.id,
    impactSpeed: Math.abs(velAlongNormal),
    point: contactPoint,
  };
}

export interface ShockwaveTriggerState {
  armed: boolean;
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
  ghostPassGroup: 'solid' | 'stripe' | null = null,
  ghostPassEight = false,
  shockwaveState?: ShockwaveTriggerState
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

  if (maxSpeed === 0 && !anyAirborne) {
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

  // Exponential drag multiplier per sub-step
  const dragFactor = Math.exp(-linearDrag * subDt);
  const airDragFactor = Math.exp(-0.08 * subDt);
  const curveDecayFactor = Math.exp(-GAME_CONFIG.physics.curveSpinDecay * subDt);
  const linearDecel = rollingFriction * subDt;
  const { jumpGravity, jumpBounceRestitution } = GAME_CONFIG.physics;

  // Hard outer clamp bounds (behind pocket jaws) as an absolute anti-escape guard
  const minBoundX = -jawDepth;
  const maxBoundX = playWidth + jawDepth;
  const minBoundY = -jawDepth;
  const maxBoundY = playHeight + jawDepth;

  for (let step = 0; step < subSteps; step++) {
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
    }

    // 2. Pocket capture check (skip balls soaring high above the pocket lip)
    for (const b of balls) {
      if (b.pocketed) continue;
      if ((b.z ?? 0) >= ballRadius * 0.85) continue;
      for (const pocket of geometry.pockets) {
        const dx = b.x - pocket.x;
        const dy = b.y - pocket.y;
        if (dx * dx + dy * dy <= pocket.captureRadius * pocket.captureRadius) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          b.z = 0;
          b.vz = 0;
          b.curveAccel = 0;
          b.sinkProgress = 0;
          b.sinkPocketPos = { x: pocket.x, y: pocket.y };
          newlyPocketedIds.push(b.id);
          if (telemetry) {
            telemetry.pocketedBallIds.push(b.id);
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

          // Yun's Ghost Cue skill: cue ball phases straight through opponent's group balls (and 8-ball before clearing)
          if (ghostPassGroup) {
            const isCueGhostPair =
              (a.id === 0 &&
                (b.group === ghostPassGroup || (ghostPassEight && b.group === 'eight'))) ||
              (b.id === 0 &&
                (a.group === ghostPassGroup || (ghostPassEight && a.group === 'eight')));
            if (isCueGhostPair) {
              continue;
            }
          }

          const col = resolveBallBall(a, b, ballRadius, subDt);
          if (col) {
            // Curve spin dissipates upon solid ball contact
            a.curveAccel = 0;
            b.curveAccel = 0;
            stepBallCollisions.push(col);
            if (telemetry) {
              telemetry.ballCollisions.push(col);
              if (col.impactSpeed > telemetry.maxImpactSpeed) {
                telemetry.maxImpactSpeed = col.impactSpeed;
              }
              // Record first object ball struck by the cue ball
              if (telemetry.firstContactBallId === null) {
                if (col.ballAId === 0) telemetry.firstContactBallId = col.ballBId;
                else if (col.ballBId === 0) telemetry.firstContactBallId = col.ballAId;
              }
            }

            // Lawrence first-contact Shockwave: deterministic radial push on nearby object balls
            if (
              shockwaveState?.armed &&
              (col.ballAId === 0 || col.ballBId === 0)
            ) {
              shockwaveState.armed = false;
              shockwavePoint = { x: col.point.x, y: col.point.y };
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
                }
              }
            }
          }
        }
      }

      // 3b. Ball-cushion & pocket-jaw collisions
      for (const b of balls) {
        if (b.pocketed) continue;
        for (const seg of geometry.cushions) {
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

      b.vx *= dragFactor;
      b.vy *= dragFactor;

      const speed = Math.hypot(b.vx, b.vy);
      if (speed <= stopSpeedThreshold || speed <= linearDecel) {
        b.vx = 0;
        b.vy = 0;
        b.curveAccel = 0;
      } else {
        const nextSpeed = speed - linearDecel;
        const scale = nextSpeed / speed;
        b.vx *= scale;
        b.vy *= scale;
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
  };
}
