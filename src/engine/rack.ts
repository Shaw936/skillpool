import { GAME_CONFIG } from '../config/gameConfig';
import type { Ball, BallGroup, Vec2 } from '../types/game';

export function getBallGroup(id: number): BallGroup {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  if (id >= 1 && id <= 7) return 'solid';
  return 'stripe';
}

function createBall(id: number, x: number, y: number): Ball {
  return {
    id,
    group: getBallGroup(id),
    x,
    y,
    vx: 0,
    vy: 0,
    pocketed: false,
    sinkProgress: 0,
    rollPhase: 0,
    rollAngle: 0,
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a standard 8-ball triangle rack:
 * - Cue ball (0) at head spot
 * - 15 object balls in 5 rows starting at foot spot
 * - 8-ball fixed in the center of row 3 (index 4 of 0..14)
 * - Back corners (indices 10 and 14) guaranteed to be one Solid and one Stripe
 */
export function createStandardRack(): Ball[] {
  const { ballRadius, rackGap } = GAME_CONFIG.physics;
  const { headSpot, footSpot } = GAME_CONFIG.table;

  const spacing = ballRadius * 2 + rackGap;
  const rowDx = spacing * Math.cos(Math.PI / 6); // sqrt(3)/2 * spacing

  const solids = shuffle([1, 2, 3, 4, 5, 6, 7]);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15]);

  // Reserve one solid and one stripe for the two back corners (randomly swap sides)
  const cornerSolid = solids.pop()!;
  const cornerStripe = stripes.pop()!;
  const swapCorners = Math.random() < 0.5;
  const backTopCorner = swapCorners ? cornerSolid : cornerStripe;
  const backBottomCorner = swapCorners ? cornerStripe : cornerSolid;

  const remaining = shuffle([...solids, ...stripes]);

  // 15 triangle slots indexed row by row:
  // row 0: [0]
  // row 1: [1, 2]
  // row 2: [3, 4(8-ball), 5]
  // row 3: [6, 7, 8, 9]
  // row 4: [10(corner), 11, 12, 13, 14(corner)]
  const slotIds: number[] = new Array(15);
  slotIds[4] = 8;
  slotIds[10] = backTopCorner;
  slotIds[14] = backBottomCorner;

  let remIdx = 0;
  for (let i = 0; i < 15; i++) {
    if (slotIds[i] === undefined) {
      slotIds[i] = remaining[remIdx++];
    }
  }

  const balls: Ball[] = [createBall(0, headSpot.x, headSpot.y)];

  let slot = 0;
  for (let row = 0; row < 5; row++) {
    const x = footSpot.x + row * rowDx;
    const startY = footSpot.y - (row * spacing) / 2;
    for (let col = 0; col <= row; col++) {
      const y = startY + col * spacing;
      balls.push(createBall(slotIds[slot++], x, y));
    }
  }

  return balls;
}

/**
 * Finds a legal non-overlapping position near a preferred spot (e.g. respawning
 * cue ball on head spot or 8-ball on foot spot).
 */
export function findNearestValidSpot(
  preferred: Vec2,
  balls: Ball[],
  ignoreBallId: number,
  clearanceForBall?: (ball: Ball) => number
): Vec2 {
  const r = GAME_CONFIG.physics.ballRadius;
  const { playWidth, playHeight } = GAME_CONFIG.table;
  const defaultClearance = r * 2 + 1.5;

  const isFree = (x: number, y: number): boolean => {
    if (x < r + 2 || x > playWidth - r - 2 || y < r + 2 || y > playHeight - r - 2) {
      return false;
    }
    for (const b of balls) {
      if (b.pocketed || b.id === ignoreBallId) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      const clearance = clearanceForBall ? clearanceForBall(b) : defaultClearance;
      if (dx * dx + dy * dy < clearance * clearance) return false;
    }
    return true;
  };

  if (isFree(preferred.x, preferred.y)) {
    return { x: preferred.x, y: preferred.y };
  }

  // Spiral search around preferred point
  for (let radius = 4; radius < 400; radius += 4) {
    const steps = Math.max(12, Math.floor((2 * Math.PI * radius) / 6));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const cx = preferred.x + Math.cos(angle) * radius;
      const cy = preferred.y + Math.sin(angle) * radius;
      if (isFree(cx, cy)) {
        return { x: cx, y: cy };
      }
    }
  }

  return { x: preferred.x, y: preferred.y };
}

/**
 * Center-to-center clearance Mikasa keeps from a ball when avoiding it at a rail landing.
 * Balls touching or near a cushion create a progressively larger exclusion zone, making
 * rail-side blockers push her landing spot farther from the intended anchor.
 */
export function mikasaLandingClearance(ball: Ball): number {
  const r = GAME_CONFIG.physics.ballRadius;
  const { playWidth, playHeight } = GAME_CONFIG.table;
  const { railBlockerExtraClearance, railBlockerFadeDistance } = GAME_CONFIG.skills.mikasa;
  const distanceToCushion = Math.min(
    ball.x,
    playWidth - ball.x,
    ball.y,
    playHeight - ball.y
  );
  const railGap = Math.max(0, distanceToCushion - r);
  const railFactor = Math.max(
    0,
    1 - railGap / Math.max(1, railBlockerFadeDistance)
  );
  return r * 2 + 1.5 + railBlockerExtraClearance * railFactor;
}

/** Finds the closest legal landing spot to Mikasa's preferred rail anchor spot. */
export function findMikasaLandingSpot(preferred: Vec2, balls: Ball[]): Vec2 {
  return findNearestValidSpot(preferred, balls, 0, mikasaLandingClearance);
}
