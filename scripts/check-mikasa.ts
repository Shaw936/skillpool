import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/config/gameConfig';
import {
  computeMikasaGrappleTarget,
  mikasaAirbornePullCrossesBalls,
} from '../src/engine/physics';
import {
  findMikasaLandingSpot,
  findNearestValidSpot,
  mikasaLandingClearance,
} from '../src/engine/rack';
import {
  applyShotSkillUpdate,
  createInitialSkillState,
  onShotFiredSkillUpdate,
} from '../src/skills/skillManager';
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

check('Mikasa airborne pull detects balls crossed along its straight flight path', () => {
  const start = { x: 200, y: 250 };
  const stop = { x: 1000, y: 250 };
  const onPath = makeBall(1, 500, 250);
  const nearPath = makeBall(2, 600, 250 + r * 2 - 1);
  const clearPath = makeBall(3, 600, 250 + r * 2 + 1);
  const behind = makeBall(4, 100, 250);
  const beyond = makeBall(5, 1100, 250);
  const pocketed = { ...onPath, id: 6, pocketed: true };
  const cue = { ...onPath, id: 0 };

  assert.equal(mikasaAirbornePullCrossesBalls(start, stop, []), false);
  assert.equal(mikasaAirbornePullCrossesBalls(start, stop, [onPath]), true);
  assert.equal(mikasaAirbornePullCrossesBalls(start, stop, [nearPath]), true);
  assert.equal(mikasaAirbornePullCrossesBalls(start, stop, [clearPath]), false);
  assert.equal(mikasaAirbornePullCrossesBalls(start, stop, [behind, beyond, pocketed, cue]), false);
  assert.equal(mikasaAirbornePullCrossesBalls(start, stop, [onPath, clearPath]), true);
  assert.equal(
    mikasaAirbornePullCrossesBalls({ x: 0, y: 250 }, { x: 1000, y: 250 }, [makeBall(1, 500, 240)]),
    true,
    'diagonal/nearby paths count when the swept cue footprint overlaps a ball'
  );
});

check('Mikasa airborne pull costs 3 shots only when crossing a ball; auto-release stays 2', () => {
  const base = createInitialSkillState('mikasa');
  assert.equal(GAME_CONFIG.skills.mikasa.cooldownShots, 2);
  assert.equal(GAME_CONFIG.skills.mikasa.airborneCooldownExtraShots, 1);

  const clearPull = onShotFiredSkillUpdate({ ...base, isArmed: true }, 'eight_ball', false, 0);
  assert.equal(clearPull.cooldownRemaining, 2, 'clear direct pull keeps base cooldown');
  const crossingPull = onShotFiredSkillUpdate(
    { ...base, isArmed: true },
    'eight_ball',
    false,
    GAME_CONFIG.skills.mikasa.airborneCooldownExtraShots
  );
  assert.equal(crossingPull.cooldownRemaining, 3, 'direct pull over a ball gets +1 cooldown');
  const autoPull = applyShotSkillUpdate(
    { ...base, isArmed: true },
    'eight_ball',
    false,
    'mikasa'
  );
  assert.equal(autoPull.skill.cooldownRemaining, 2, 'post-shot automatic pull keeps 2-shot cooldown');
});

console.log(`\nMikasa checks passed: ${passed}`);
