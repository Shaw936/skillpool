import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/config/gameConfig';
import {
  computeMikasaGrappleTarget,
  computeMikasaGrappleTargetWithOffset,
} from '../src/engine/physics';
import {
  findMikasaLandingSpot,
  findNearestValidSpot,
  mikasaLandingClearance,
} from '../src/engine/rack';
import type { Ball } from '../src/types/game';

const r = GAME_CONFIG.physics.ballRadius;
const { playWidth, playHeight } = GAME_CONFIG.table;
const { railBlockerExtraClearance, railBlockerFadeDistance } = GAME_CONFIG.skills.mikasa;
const baseClearance = r * 2 + 1.5;

function makeBall(id: number, x: number, y: number): Ball {
  return {
    id,
    group: 'solid',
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

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('Mikasa target still aims at the exact cushion intersection', () => {
  const target = computeMikasaGrappleTarget({ x: 200, y: 250 }, 0);
  assert.equal(target.anchorPoint.x, playWidth);
  assert.equal(target.anchorPoint.y, 250);
  assert.equal(target.stopPoint.x, playWidth - r - 1);
  assert.equal(target.stopPoint.y, 250);
  const landing = findMikasaLandingSpot(target.stopPoint, []);
  assert.ok(distance(landing, target.stopPoint) < 6, 'open rail landing stays near the aim point');
  assert.deepEqual(landing, findNearestValidSpot(target.stopPoint, [], 0));
});

check('rail-touching blocker pushes Mikasa landing farther than generic placement', () => {
  const target = computeMikasaGrappleTarget({ x: 200, y: 250 }, 0);
  // Ball rests against the right cushion, covering the preferred landing spot.
  const blocker = makeBall(1, playWidth - r, 250);
  const generic = findNearestValidSpot(target.stopPoint, [blocker], 0);
  const mikasa = findMikasaLandingSpot(target.stopPoint, [blocker]);
  const genericGap = distance(generic, blocker);
  const mikasaGap = distance(mikasa, blocker);
  const expectedMikasaGap = baseClearance + railBlockerExtraClearance;

  assert.ok(genericGap >= baseClearance - 1e-9, `generic gap ${genericGap}`);
  assert.ok(genericGap < baseClearance + 6, `generic landing should stay near normal clearance: ${genericGap}`);
  assert.ok(mikasaGap >= expectedMikasaGap - 1e-9, `Mikasa gap ${mikasaGap}`);
  assert.ok(mikasaGap < expectedMikasaGap + 6, `Mikasa landing should stay near enlarged clearance: ${mikasaGap}`);
  assert.ok(
    mikasaGap - genericGap >= railBlockerExtraClearance - 6,
    `rail blocker should add roughly ${railBlockerExtraClearance}px: generic=${genericGap}, mikasa=${mikasaGap}`
  );
  assert.ok(mikasa.x <= playWidth - r - 2 && mikasa.x >= r + 2);
  assert.ok(mikasa.y >= r + 2 && mikasa.y <= playHeight - r - 2);
  assert.deepEqual(generic, findNearestValidSpot(target.stopPoint, [blocker], 0), 'default placement unchanged');
});

check('extra clearance fades smoothly from touching the rail to the centre of the table', () => {
  const touching = makeBall(1, r, 250);
  const halfway = makeBall(2, r + railBlockerFadeDistance / 2, 250);
  const clear = makeBall(3, r + railBlockerFadeDistance, 250);
  const centre = makeBall(4, playWidth / 2, playHeight / 2);

  assert.ok(Math.abs(mikasaLandingClearance(touching) - (baseClearance + railBlockerExtraClearance)) < 1e-9);
  assert.ok(Math.abs(mikasaLandingClearance(halfway) - (baseClearance + railBlockerExtraClearance / 2)) < 1e-9);
  assert.ok(Math.abs(mikasaLandingClearance(clear) - baseClearance) < 1e-9);
  assert.equal(mikasaLandingClearance(centre), baseClearance);
});

check('multiple or slightly inward rail blockers still keep their enlarged clearance', () => {
  const target = computeMikasaGrappleTarget({ x: 200, y: 250 }, 0).stopPoint;
  const touching = makeBall(1, playWidth - r, 250);
  const inwardByHalfFade = makeBall(2, playWidth - r - railBlockerFadeDistance / 2, 250);
  const landing = findMikasaLandingSpot(target, [touching, inwardByHalfFade]);
  assert.ok(
    distance(landing, touching) >= baseClearance + railBlockerExtraClearance - 1e-9,
    'landing must respect the touching rail blocker'
  );
  assert.ok(
    distance(landing, inwardByHalfFade) >= baseClearance + railBlockerExtraClearance / 2 - 1e-9,
    'landing must respect the partially faded rail blocker'
  );
});

check('Mikasa grapple anchor rolls at most ±6° when planted, never in previews', () => {
  const origin = { x: 200, y: 250 };
  const aimAngle = 0;
  const exact = computeMikasaGrappleTarget(origin, aimAngle);
  const center = computeMikasaGrappleTargetWithOffset(origin, aimAngle, () => 0.5);
  assert.equal(center.appliedDeviationDeg, 0);
  assert.deepEqual(center.anchorPoint, exact.anchorPoint);
  assert.deepEqual(center.stopPoint, exact.stopPoint);
  assert.deepEqual(center.dir, exact.dir);

  const maxDeviation = GAME_CONFIG.skills.mikasa.grappleAngleDeviationDeg;
  assert.equal(maxDeviation, 6);
  const low = computeMikasaGrappleTargetWithOffset(origin, aimAngle, () => 0);
  const high = computeMikasaGrappleTargetWithOffset(origin, aimAngle, () => 1);
  assert.equal(low.appliedDeviationDeg, -maxDeviation);
  assert.equal(high.appliedDeviationDeg, maxDeviation);
  assert.ok(Math.abs(Math.atan2(low.dir.y, low.dir.x) * 180 / Math.PI + maxDeviation) < 1e-9);
  assert.ok(Math.abs(Math.atan2(high.dir.y, high.dir.x) * 180 / Math.PI - maxDeviation) < 1e-9);
  assert.ok(low.anchorPoint.y < exact.anchorPoint.y, 'negative roll lands above the straight aim point');
  assert.ok(high.anchorPoint.y > exact.anchorPoint.y, 'positive roll lands below the straight aim point');

  for (const roll of [0.1, 0.25, 0.75, 0.9]) {
    const target = computeMikasaGrappleTargetWithOffset(origin, aimAngle, () => roll);
    assert.ok(Math.abs(target.appliedDeviationDeg) <= maxDeviation + 1e-9);
    const landedDeg = Math.atan2(target.dir.y, target.dir.x) * 180 / Math.PI;
    assert.ok(Math.abs(landedDeg - target.appliedDeviationDeg) < 1e-9);
  }
});

console.log(`\nMikasa checks passed: ${passed}`);
