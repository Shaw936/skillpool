import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import { areAnyBallsMoving, stepPhysics } from '../src/engine/physics';
import { createSnookerRack } from '../src/rules/snookerRules';
import {
  aimConveyorToward,
  advanceConveyorBeltsAfterTurn,
  clampConveyorCenter,
  collectBeltAssistedPotBeltIds,
  computeConveyorScaleTransitions,
  CONVEYOR_RESTORE_TOTAL_MS,
  CONVEYOR_SHRINK_TOTAL_MS,
  conveyorBeltSizeScale,
  conveyorScaleAnimationKey,
  createConveyorBelt,
  isPointOnConveyor,
  shrinkConveyorBeltsForPots,
  type ConveyorPreviewState,
} from '../src/skills/celeste';
import {
  applyShotSkillUpdate,
  computeShotExecutionParams,
  createInitialSkillState,
  formatCharacterName,
  onShotFiredSkillUpdate,
} from '../src/skills/skillManager';
import type { Ball, BallGroup, ConveyorBeltState } from '../src/types/game';

const { ballRadius } = GAME_CONFIG.physics;
const {
  beltLength,
  beltWidth,
  cooldownShots,
  drive,
  initialSizeScale,
  maxShrinkCount,
  potShrinkFactor,
} = GAME_CONFIG.skills.celeste;
const sizeAtStep = (step: number) => initialSizeScale * potShrinkFactor ** step;
const minSizeScale = sizeAtStep(maxShrinkCount);

function makeBall(
  id: number,
  group: BallGroup,
  x: number,
  y: number,
  extra: Partial<Ball> = {}
): Ball {
  return {
    id,
    group,
    x,
    y,
    vx: 0,
    vy: 0,
    pocketed: false,
    sinkProgress: 0,
    rollPhase: 0,
    rollAngle: 0,
    ...extra,
  };
}

function simulate(
  balls: Ball[],
  belt: ConveyorBeltState | null,
  seconds: number,
  state: {
    entryImpulseGranted?: Map<number, number>;
    cueHitBallIds?: Set<number>;
    beltContactBallIds?: Map<number, Set<number>>;
  } = {}
): {
  entryImpulseGranted: Map<number, number>;
  cueHitBallIds: Set<number>;
  beltContactBallIds: Map<number, Set<number>>;
} {
  const entryImpulseGranted = state.entryImpulseGranted ?? new Map<number, number>();
  const cueHitBallIds = state.cueHitBallIds ?? new Set<number>();
  const beltContactBallIds = state.beltContactBallIds ?? new Map<number, Set<number>>();
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    stepPhysics(
      balls,
      1 / 60,
      undefined,
      TABLE_GEOMETRY,
      0,
      () => 0.5,
      null,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      1,
      belt
        ? { belts: [belt], entryImpulseGranted, cueHitBallIds, beltContactBallIds }
        : undefined
    );
  }
  return { entryImpulseGranted, cueHitBallIds, beltContactBallIds };
}

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('identity and initial state', () => {
  assert.equal(formatCharacterName('celeste', 'zh'), '玛德琳');
  assert.equal(formatCharacterName('celeste', 'en'), 'Madeline');
  const initial = createInitialSkillState('celeste');
  assert.equal(initial.characterId, 'celeste');
  assert.equal(initial.isArmed, false);
  assert.equal(initial.cooldownRemaining, 0);
});

check('cast consumes the skill; casting-turn shots freeze cooldown, later shots tick it', () => {
  const armed = { ...createInitialSkillState('celeste'), isArmed: true };
  const shot = computeShotExecutionParams(armed, 0.42, 0.8);
  assert.equal(shot.triggeredSkill, 'celeste');
  assert.equal(shot.powerMultiplier, 1);
  let state = onShotFiredSkillUpdate(armed, 'eight_ball');
  assert.equal(state.isArmed, false);
  assert.equal(state.cooldownRemaining, cooldownShots);
  // Every shot in the casting turn stays frozen.
  assert.equal(
    onShotFiredSkillUpdate(state, 'eight_ball', true).cooldownRemaining,
    cooldownShots
  );
  assert.equal(
    onShotFiredSkillUpdate(state, 'eight_ball', true).cooldownRemaining,
    cooldownShots
  );
  // From the next turn onward, each fired shot ticks exactly 1, floored at 0.
  state = onShotFiredSkillUpdate(state, 'eight_ball');
  assert.equal(state.cooldownRemaining, cooldownShots - 1);
  state = onShotFiredSkillUpdate(state, 'eight_ball');
  assert.equal(state.cooldownRemaining, 0);
  state = onShotFiredSkillUpdate(state, 'eight_ball');
  assert.equal(state.cooldownRemaining, 0);
  state = onShotFiredSkillUpdate(state, 'eight_ball', true);
  assert.equal(state.cooldownRemaining, 0);
  // Other characters still tick per shot.
  const lawrence = { ...createInitialSkillState('lawrence'), cooldownRemaining: 2 };
  assert.equal(onShotFiredSkillUpdate(lawrence, 'eight_ball').cooldownRemaining, 1);
});

check('Celeste casting turn is frozen; each later shot ticks 1 with no turn-end tick', () => {
  let skill = createInitialSkillState('celeste');
  let castThisTurn = false;
  let update = applyShotSkillUpdate(skill, 'eight_ball', castThisTurn, 'celeste');
  assert.equal(update.skill.isArmed, false);
  assert.equal(update.skill.cooldownRemaining, cooldownShots);
  assert.equal(update.castThisTurn, true);
  skill = update.skill;
  castThisTurn = update.castThisTurn;

  // A multi-shot streak on the casting turn keeps the marker and stays frozen.
  update = applyShotSkillUpdate(skill, 'eight_ball', castThisTurn, null);
  assert.equal(update.skill.cooldownRemaining, cooldownShots);
  assert.equal(update.castThisTurn, true);
  update = applyShotSkillUpdate(update.skill, 'eight_ball', update.castThisTurn, null);
  assert.equal(update.skill.cooldownRemaining, cooldownShots);
  assert.equal(update.castThisTurn, true);
  skill = update.skill;

  // Turn change only clears the freeze marker: no cooldown tick at turn end.
  castThisTurn = false;
  assert.equal(skill.cooldownRemaining, cooldownShots);

  // Next own turn: the first fired shot ticks 2 -> 1, even if it misses or fouls.
  update = applyShotSkillUpdate(skill, 'eight_ball', castThisTurn, null);
  assert.equal(update.skill.cooldownRemaining, 1);
  assert.equal(update.castThisTurn, false);

  // A legal pot keeps her at the table; the next shot fired ticks 1 -> 0.
  const continuationShot = applyShotSkillUpdate(
    update.skill,
    'eight_ball',
    update.castThisTurn,
    null
  );
  assert.equal(continuationShot.skill.cooldownRemaining, 0);
  assert.equal(continuationShot.castThisTurn, false);

  // Further shots clamp at 0 without going negative, and clearing the marker is a no-op.
  const extraShot = applyShotSkillUpdate(continuationShot.skill, 'eight_ball', false, null);
  assert.equal(extraShot.skill.cooldownRemaining, 0);
  castThisTurn = false;
  assert.equal(extraShot.skill.cooldownRemaining, 0);

  // A new cast resets the full cooldown and freezes every shot of that new turn.
  const nextCast = applyShotSkillUpdate(extraShot.skill, 'eight_ball', false, 'celeste');
  assert.equal(nextCast.skill.cooldownRemaining, cooldownShots);
  assert.equal(nextCast.castThisTurn, true);
  const frozenFollowUp = applyShotSkillUpdate(nextCast.skill, 'eight_ball', true, null);
  assert.equal(frozenFollowUp.skill.cooldownRemaining, cooldownShots);
  assert.equal(frozenFollowUp.castThisTurn, true);

  // After that casting turn, a miss and a legal-pot continuation each tick one shot.
  const afterMiss = applyShotSkillUpdate(frozenFollowUp.skill, 'eight_ball', false, null);
  assert.equal(afterMiss.skill.cooldownRemaining, cooldownShots - 1);
  const afterPot = applyShotSkillUpdate(
    afterMiss.skill,
    'eight_ball',
    afterMiss.castThisTurn,
    null
  );
  assert.equal(afterPot.skill.cooldownRemaining, 0);

  const lawrence = applyShotSkillUpdate(
    createInitialSkillState('lawrence'),
    'eight_ball',
    false,
    'lawrence'
  );
  assert.equal(lawrence.skill.cooldownRemaining, GAME_CONFIG.skills.lawrence.cooldownShots);
  assert.equal(lawrence.castThisTurn, false);
  const lawrenceShot = applyShotSkillUpdate(lawrence.skill, 'eight_ball', false, null);
  assert.equal(
    lawrenceShot.skill.cooldownRemaining,
    GAME_CONFIG.skills.lawrence.cooldownShots - 1
  );
});

check('belt may overhang table edges; only its anchor is clamped, and aiming never moves it', () => {
  const { playWidth: W, playHeight: H, railWidth } = GAME_CONFIG.table;
  assert.deepEqual(clampConveyorCenter({ x: -9999, y: -9999 }), { x: -railWidth, y: -railWidth });
  assert.deepEqual(clampConveyorCenter({ x: W + 9999, y: H + 9999 }), {
    x: W + railWidth,
    y: H + railWidth,
  });
  assert.deepEqual(clampConveyorCenter({ x: 300, y: 200 }), { x: 300, y: 200 });
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const belt = createConveyorBelt(1, 1, { x: 1, y: 2 }, rad);
    assert.equal(belt.x, 1);
    assert.equal(belt.y, 2);
  }
  const overhang = createConveyorBelt(1, 1, { x: 2, y: 250 }, 0);
  assert.equal(overhang.x, 2);
  assert.ok(overhang.x - beltLength / 2 < 0, 'belt should cross the left felt edge');
  const onRail = createConveyorBelt(2, 1, { x: -railWidth / 2, y: 250 }, 0);
  assert.equal(onRail.x, -railWidth / 2);
  assert.ok(isPointOnConveyor(10, 250, onRail), 'visible part on the felt still works');
  const aimed = aimConveyorToward(
    { x: overhang.x, y: overhang.y, angleRad: 0, stage: 'direction' },
    { x: overhang.x, y: overhang.y + 200 }
  );
  assert.ok(Math.abs(aimed.angleRad - Math.PI / 2) < 1e-9);
  assert.equal(aimed.x, overhang.x);
  assert.equal(aimed.y, overhang.y);
});

check('belt membership follows the rotated rectangle', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const halfLength = (beltLength * initialSizeScale) / 2;
  const halfWidth = (beltWidth * initialSizeScale) / 2;
  assert.equal(isPointOnConveyor(500, 250, belt), true);
  assert.equal(isPointOnConveyor(500 + halfLength - 1, 250, belt), true);
  assert.equal(isPointOnConveyor(500 + halfLength + 1, 250, belt), false);
  assert.equal(isPointOnConveyor(500, 250 + halfWidth - 1, belt), true);
  assert.equal(isPointOnConveyor(500, 250 + halfWidth + 1, belt), false);
  assert.equal(
    isPointOnConveyor(500 + beltLength / 2 - 1, 250, belt),
    false,
    'a fresh belt no longer covers the old full-size footprint'
  );
  const vertical = createConveyorBelt(2, 1, { x: 500, y: 250 }, Math.PI / 2);
  assert.equal(isPointOnConveyor(500, 250 + halfLength - 1, vertical), true);
  assert.equal(isPointOnConveyor(500, 250 + halfLength + 1, vertical), false);
  assert.equal(isPointOnConveyor(500 + halfWidth + 1, 250, vertical), false);
});

check('stage 2 aims from the locked pivot toward pointer/finger; stage 1 ignores aim', () => {
  const stage1: ConveyorPreviewState = { x: 500, y: 250, angleRad: 0, stage: 'position' };
  assert.equal(aimConveyorToward(stage1, { x: 500, y: 400 }), stage1);
  const stage2: ConveyorPreviewState = { ...stage1, stage: 'direction' };
  const downward = aimConveyorToward(stage2, { x: 500, y: 400 });
  assert.ok(Math.abs(downward.angleRad - Math.PI / 2) < 1e-9);
  assert.equal(downward.x, 500);
  const rightward = aimConveyorToward(downward, { x: 700, y: 250 });
  assert.ok(Math.abs(rightward.angleRad) < 1e-9);
  assert.equal(rightward.y, 250);
  // Finger/mouse jitter inside the pivot dead zone keeps the previous direction.
  assert.equal(aimConveyorToward(rightward, { x: 505, y: 252 }), rightward);
});

check('every grounded ball type is attracted to the centerline; only the cue also accelerates', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const cases: Array<[number, BallGroup, Partial<Ball>]> = [
    [0, 'cue', {}],
    [-1, 'cue', { isClone: true }],
  ];
  for (let id = 1; id <= 15; id++) {
    cases.push([id, id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe', {}]);
  }
  cases.push([2, 'red', {}]);
  for (let id = 21; id <= 26; id++) {
    cases.push([id, 'color', {}]);
  }
  for (const [id, group, extra] of cases) {
    const ball = makeBall(id, group, 500, 274, extra);
    simulate([ball], belt, 0.2);
    assert.ok(ball.y < 274 - (id === 0 ? 10 : 2), `ball ${id} should be pulled toward the axis, y=${ball.y}`);
    assert.ok(ball.y > 250, `ball ${id} should not overshoot the axis, y=${ball.y}`);
    if (id === 0) {
      assert.ok(ball.x > 510 && ball.vx > 100, `cue should also accelerate along +X, x=${ball.x}`);
    } else {
      assert.equal(ball.x, 500, `ball ${id} must not be accelerated along the arrow`);
      assert.equal(ball.vx, 0, `ball ${id} must have no along-arrow speed`);
    }
  }
});

check('untouched balls only feel centerline pull: no along drive, no entry kick, no free acceleration', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  // Resting exactly on the axis: nothing to attract, so it stays perfectly still.
  const onAxis = makeBall(1, 'solid', 500, 250);
  const onAxisState = simulate([onAxis], belt, 0.4);
  assert.equal(onAxis.x, 500);
  assert.equal(onAxis.y, 250);
  assert.equal(onAxis.vx, 0);
  assert.equal(onAxis.vy, 0);
  assert.equal(onAxisState.entryImpulseGranted.has(1), false);

  // Already rolling along the arrow below the old cap: belt vs no belt is identical friction only.
  const onBelt = makeBall(1, 'solid', 440, 250, { vx: 120 });
  const free = makeBall(1, 'solid', 440, 250, { vx: 120 });
  simulate([onBelt], belt, 0.25);
  simulate([free], null, 0.25);
  assert.equal(onBelt.x, free.x);
  assert.equal(onBelt.vx, free.vx);
  assert.ok(onBelt.vx < 120, 'ordinary friction still applies');
  assert.ok(isPointOnConveyor(onBelt.x, onBelt.y, belt), 'ball stayed on the belt the whole test');

  // Off-center from rest: it drifts inward (sideways only) and never gains forward speed.
  const offCenter = makeBall(3, 'solid', 500, 274);
  simulate([offCenter], belt, 0.35);
  assert.ok(offCenter.y < 268 && offCenter.y > 250, `other ball should drift inward, y=${offCenter.y}`);
  assert.equal(offCenter.x, 500);
  assert.equal(offCenter.vx, 0);
});

check('a ball outside the belt stays at rest, even the cue ball', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const ball = makeBall(0, 'cue', 500, 420);
  simulate([ball], belt, 0.5);
  assert.equal(ball.x, 500);
  assert.equal(ball.y, 420);
  assert.equal(ball.vx, 0);
  assert.equal(ball.vy, 0);
});

check('an airborne ball above the belt is not driven', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const ball = makeBall(0, 'cue', 500, 250, { z: 60, vz: 80 });
  simulate([ball], belt, 1 / 60);
  assert.equal(ball.x, 500);
  assert.equal(ball.vx, 0);
  assert.ok((ball.z ?? 0) > 0);
});

check('untouched ball rolling against the arrow is not accelerated: same as free rolling', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const ball = makeBall(1, 'solid', 560, 250, { vx: -220 });
  const free = makeBall(1, 'solid', 560, 250, { vx: -220 });
  simulate([ball], belt, 0.15);
  simulate([free], null, 0.15);
  assert.equal(ball.vx, free.vx);
  assert.equal(ball.x, free.x);
  assert.ok(ball.vx < -170, `only normal friction should slow it, got ${ball.vx}`);
});

check('cue ball strongly accelerates and reverses when rolling against the arrow', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const ball = makeBall(0, 'cue', 560, 250, { vx: -220 });
  simulate([ball], belt, 0.15);
  assert.ok(ball.vx > 60, `cue should be braking then reversing hard, got ${ball.vx}`);
});

check('cue ball is accelerated much harder while untouched balls gain no along-arrow speed', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const cue = makeBall(0, 'cue', 500, 250);
  const plain = makeBall(1, 'solid', 500, 250);
  simulate([cue], belt, 0.28);
  simulate([plain], belt, 0.28);
  assert.ok(cue.x - 500 > 70, `cue should accelerate along the belt, dx=${cue.x - 500}`);
  assert.ok(cue.vx > 400, `cue should reach high speed, vx=${cue.vx}`);
  assert.equal(plain.x, 500);
  assert.equal(plain.vx, 0);
});

check('entry boost is one-time per shot for both the cue and cue-hit tiers; untouched balls get none', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const seconds = 0.28;
  const tiers = [
    { id: 0, tier: drive.cue, hitIds: undefined as Set<number> | undefined },
    { id: 1, tier: drive.cueHit, hitIds: new Set([1]) },
  ];
  for (const { id, tier, hitIds } of tiers) {
    const boosted = makeBall(id, id === 0 ? 'cue' : 'solid', 500, 250);
    const preBoosted = makeBall(id, id === 0 ? 'cue' : 'solid', 500, 250);
    const boostedState = simulate([boosted], belt, seconds, { cueHitBallIds: hitIds });
    simulate([preBoosted], belt, seconds, {
      entryImpulseGranted: new Map([[id, tier.entryBoost]]),
      cueHitBallIds: hitIds,
    });
    const extraDistance = boosted.x - preBoosted.x;
    const expectedExtra = tier.entryBoost * seconds;
    assert.ok(
      extraDistance > expectedExtra * 0.9 && extraDistance < expectedExtra + 0.2,
      `ball ${id}: one-time kick expected ~${expectedExtra}px extra (before drag), got ${extraDistance}`
    );
    assert.equal(boostedState.entryImpulseGranted.get(id), tier.entryBoost);
  }

  const untouched = makeBall(2, 'solid', 500, 250);
  const untouchedState = simulate([untouched], belt, seconds);
  assert.equal(untouched.x, 500);
  assert.equal(untouched.vx, 0);
  assert.equal(untouchedState.entryImpulseGranted.has(2), false);
});

check('cue and cue-hit balls bend onto the arrow; untouched diagonal ball only returns to the axis', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const seconds = 0.08;
  const cue = makeBall(0, 'cue', 450, 250, { vy: 300 });
  const hit = makeBall(2, 'solid', 450, 250, { vy: 300 });
  const other = makeBall(1, 'solid', 450, 250, { vy: 160 });
  simulate([cue], belt, seconds);
  simulate([hit], belt, seconds, { cueHitBallIds: new Set([2]) });
  simulate([other], belt, seconds);
  const cueHeading = Math.atan2(Math.abs(cue.vy), cue.vx);
  const hitHeading = Math.atan2(Math.abs(hit.vy), hit.vx);
  assert.ok(cue.vx > 150 && cue.vy < 200, `cue should bend right, v=(${cue.vx}, ${cue.vy})`);
  assert.ok(cueHeading < 0.75, `cue heading should turn toward arrow, got ${cueHeading}`);
  assert.ok(hit.vx > 100 && hit.vy < 240, `hit ball should accelerate right, v=(${hit.vx}, ${hit.vy})`);
  assert.ok(hitHeading < 1.1, `hit ball heading should turn toward arrow, got ${hitHeading}`);
  assert.ok(cue.vx > hit.vx && cueHeading < hitHeading, 'cue should out-accelerate the cue-hit ball');
  assert.equal(other.x, 450, 'untouched ball must gain no along-arrow displacement');
  assert.equal(other.vx, 0, 'untouched ball must gain no along-arrow velocity');
  assert.ok(other.y > 250 && other.vy < 160, `untouched ball should be pulled back toward the axis, y=${other.y}, vy=${other.vy}`);

  // Let the untouched diagonal ball keep rolling: it settles onto the axis, still with zero forward drive.
  simulate([other], belt, 0.5);
  assert.ok(isPointOnConveyor(other.x, other.y, belt));
  assert.ok(Math.abs(other.y - 250) < 8, `untouched ball should settle near the axis, y=${other.y}`);
  simulate([other], belt, 0.32);
  assert.ok(isPointOnConveyor(other.x, other.y, belt));
  assert.ok(Math.abs(other.y - 250) < 8, `untouched ball should stay near the axis, y=${other.y}`);
  assert.ok(Math.abs(other.vy) < 15, `its sideways oscillation should die out, vy=${other.vy}`);
  assert.equal(other.x, 450);
  assert.equal(other.vx, 0);
});

check('fast cue already above its along-arrow cap still gets continuous steering, without forced slowdown', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const cue = makeBall(0, 'cue', 460, 250, { vx: 560, vy: 120 });
  simulate([cue], belt, 0.12, {
    entryImpulseGranted: new Map([[0, drive.cue.entryBoost]]),
  });
  assert.ok(isPointOnConveyor(cue.x, cue.y, belt), 'cue should still be on the belt for this check');
  assert.ok(Math.abs(cue.vy) < 40, `sideways speed should be steered toward the axis even above the cap, vy=${cue.vy}`);
  assert.ok(cue.vx > drive.cue.maxSpeed, `fast cue must not be slowed to maxSpeed ${drive.cue.maxSpeed}, vx=${cue.vx}`);
});

check('belt pulls balls toward its centerline, strongest for the cue, and cue settles on the axis', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const offCenter = 30;
  const cue = makeBall(0, 'cue', 460, 250 + offCenter);
  const other = makeBall(1, 'solid', 460, 250 + offCenter);
  simulate([cue], belt, 0.2);
  simulate([other], belt, 0.2);
  assert.ok(cue.y < 250 + offCenter - 10, `cue should be sucked toward the axis, y=${cue.y}`);
  assert.ok(other.y < 250 + offCenter - 3, `other ball should also move toward the axis, y=${other.y}`);
  assert.ok(cue.y > 250 && other.y > 250, 'neither should overshoot the axis within 0.2s');
  assert.ok(250 + offCenter - cue.y > (250 + offCenter - other.y) * 1.3, 'cue centering should be stronger');
  assert.ok(cue.vx > 0 && cue.x > 460, 'cue should also accelerate along the arrow');
  assert.equal(other.vx, 0, 'untouched ball gets only the centerline pull');
  assert.equal(other.x, 460);

  // Even from rest with no sideways speed, an off-center ball is pulled inward.
  const resting = makeBall(2, 'solid', 450, 250 - 24);
  simulate([resting], belt, 0.2);
  assert.ok(resting.y > 250 - 24 + 2, `belt should attract an off-center resting ball inward, y=${resting.y}`);
  assert.ok(resting.y <= 250 + 0.5, `resting ball must not be flung through the axis, y=${resting.y}`);
  assert.equal(resting.x, 450);
  assert.equal(resting.vx, 0);

  // Let the cue ride long enough to settle: it should hug the axis instead of oscillating off it.
  const settling = makeBall(0, 'cue', 430, 250 + 30);
  simulate([settling], belt, 0.35);
  assert.ok(isPointOnConveyor(settling.x, settling.y, belt), `cue should still ride the belt, x=${settling.x}`);
  assert.ok(Math.abs(settling.y - 250) < 5, `cue should settle near the centerline, y=${settling.y}`);
  assert.ok(Math.abs(settling.vy) < 30, `cue sideways speed should die out, vy=${settling.vy}`);
  assert.ok(settling.vx > 430, `cue should keep accelerating along the arrow, vx=${settling.vx}`);
});

check('centerline pull works on a vertical belt; untouched ball is not pushed along it', () => {
  const vertical = createConveyorBelt(3, 1, { x: 500, y: 250 }, Math.PI / 2);
  const rightOfAxis = makeBall(1, 'solid', 500 + 26, 250);
  simulate([rightOfAxis], vertical, 0.3);
  assert.ok(rightOfAxis.x < 500 + 26 - 2, `untouched ball right of the axis should drift left, x=${rightOfAxis.x}`);
  assert.ok(rightOfAxis.x >= 500 - 0.5, `ball should approach the axis without overshooting, x=${rightOfAxis.x}`);
  assert.ok(Math.abs(rightOfAxis.y - 250) < 1e-9, 'untouched ball must not travel down the belt');
  assert.ok(Math.abs(rightOfAxis.vy) < 1e-9, 'untouched ball gets no downward acceleration');

  const crossing = makeBall(0, 'cue', 500 + 28, 220, { vy: 320 });
  simulate([crossing], vertical, 0.12);
  assert.ok(crossing.x < 500 + 28 - 9, `cue should be pulled into the axis, x=${crossing.x}`);
  assert.ok(crossing.x > 495, `cue should cross to the axis without shooting past it, x=${crossing.x}`);
  assert.ok(crossing.vy > 260, `cue along-arrow speed should keep growing downward, vy=${crossing.vy}`);
});

check('balls struck by the cue use the stronger entry impulse, along drive and speed cap', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const cue = makeBall(0, 'cue', 430, 250);
  const hit = makeBall(1, 'solid', 430, 250);
  const plain = makeBall(2, 'solid', 430, 250);
  simulate([cue], belt, 0.28);
  simulate([hit], belt, 0.28, { cueHitBallIds: new Set([1]) });
  simulate([plain], belt, 0.28);
  assert.ok(cue.vx > hit.vx, `cue ${cue.vx} should stay strongest over hit ${hit.vx}`);
  assert.ok(hit.vx > 300, `hit ball should use its stronger drive, vx=${hit.vx}`);
  assert.ok(hit.x - 430 > 45, `hit ball should travel far along the arrow, dx=${hit.x - 430}`);
  assert.ok(cue.x > hit.x && hit.x > plain.x + 40);
  assert.equal(plain.x, 430);
  assert.equal(plain.vx, 0);

  const hitEarly = makeBall(1, 'solid', 430, 250);
  simulate([hitEarly], belt, 1 / 60, { cueHitBallIds: new Set([1]) });
  // First frame: entry kick + one frame of along acceleration + a touch of normal friction.
  assert.ok(hitEarly.vx > 105 && hitEarly.vx < 120, `hit ball first-frame speed unexpected: ${hitEarly.vx}`);
  assert.ok(hitEarly.x > 430.8, `hit ball should visibly start along the arrow, dx=${hitEarly.x - 430}`);
});

check('untouched ball on the belt stays unaccelerated until a cue hit upgrades it to the strong tier', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const plainLong = makeBall(1, 'solid', 430, 250);
  const upgradedLong = makeBall(1, 'solid', 430, 250);
  simulate([plainLong], belt, 0.28, { entryImpulseGranted: new Map([[1, 0]]) });
  const upgradedState = simulate([upgradedLong], belt, 0.28, {
    entryImpulseGranted: new Map([[1, 0]]),
    cueHitBallIds: new Set([1]),
  });
  assert.equal(plainLong.x, 430);
  assert.equal(plainLong.vx, 0);
  assert.ok(upgradedLong.vx > 300, `upgraded ball should now accelerate hard, vx=${upgradedLong.vx}`);
  assert.ok(upgradedLong.x - 430 > 45, `upgraded ball should travel along the arrow, dx=${upgradedLong.x - 430}`);
  assert.equal(upgradedState.entryImpulseGranted.get(1), drive.cueHit.entryBoost);

  const plainOneFrame = makeBall(1, 'solid', 430, 250);
  const upgradedOneFrame = makeBall(1, 'solid', 430, 250);
  simulate([plainOneFrame], belt, 1 / 60, { entryImpulseGranted: new Map([[1, 0]]) });
  const oneFrameState = simulate([upgradedOneFrame], belt, 1 / 60, {
    entryImpulseGranted: new Map([[1, 0]]),
    cueHitBallIds: new Set([1]),
  });
  assert.equal(plainOneFrame.vx, 0);
  assert.ok(
    upgradedOneFrame.vx > 105 && upgradedOneFrame.vx < 120,
    `upgrade should grant the full cueHit entry kick and drive, vx=${upgradedOneFrame.vx}`
  );
  assert.equal(oneFrameState.entryImpulseGranted.get(1), drive.cueHit.entryBoost);
  // Later steps must not hand out the entry kick again.
  simulate([upgradedOneFrame], belt, 0.2, {
    entryImpulseGranted: oneFrameState.entryImpulseGranted,
    cueHitBallIds: oneFrameState.cueHitBallIds,
  });
  assert.equal(oneFrameState.entryImpulseGranted.get(1), drive.cueHit.entryBoost);
});

check('only the real cue ball upgrades the balls it strikes this shot', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const cue = makeBall(0, 'cue', 430, 250, { vx: 320 });
  const target = makeBall(1, 'solid', 480, 250);
  const hitState = simulate([cue, target], belt, 0.1);
  assert.ok(hitState.cueHitBallIds.has(1), 'object ball struck by the real cue must be upgraded');
  assert.equal(hitState.cueHitBallIds.has(0), false);
  assert.equal(hitState.entryImpulseGranted.get(1), drive.cueHit.entryBoost);

  const firstObject = makeBall(1, 'solid', 470, 250, { vx: 200 });
  const secondObject = makeBall(2, 'solid', 500, 250);
  const objectState = simulate([firstObject, secondObject], belt, 0.15);
  assert.equal(objectState.cueHitBallIds.size, 0, 'object-to-object hits must not upgrade');

  const clone = makeBall(-1, 'cue', 450, 250, { vx: 300, isClone: true });
  const cloneTarget = makeBall(3, 'solid', 500, 250);
  const cloneState = simulate([clone, cloneTarget], belt, 0.15);
  assert.equal(cloneState.cueHitBallIds.size, 0, 'clone-cue hits must not upgrade');
});

check('direction is selectable: vertical belt strongly accelerates and steers the cue downward', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, Math.PI / 2);
  const ball = makeBall(0, 'cue', 500, 250);
  simulate([ball], belt, 0.3);
  assert.ok(ball.y > 320, `expected strong downward motion, y=${ball.y}`);
  assert.ok(Math.abs(ball.x - 500) < 1e-6);
  assert.ok(ball.vy > 250);
});

check('lifecycle: survives own streak, survives opponent turn, expires on owner return', () => {
  const placed: ConveyorBeltState = {
    ...createConveyorBelt(1, 1, { x: 500, y: 250 }, 0),
  };
  const streak = advanceConveyorBeltsAfterTurn([placed], 1, 1);
  assert.equal(streak.length, 1);
  assert.equal(streak[0].awaitingOwnerNextTurn, false);

  const opponentTurn = advanceConveyorBeltsAfterTurn(streak, 1, 2);
  assert.equal(opponentTurn.length, 1);
  assert.equal(opponentTurn[0].awaitingOwnerNextTurn, true);

  const opponentContinues = advanceConveyorBeltsAfterTurn(opponentTurn, 2, 2);
  assert.equal(opponentContinues.length, 1);
  assert.equal(opponentContinues[0].awaitingOwnerNextTurn, true);

  assert.deepEqual(advanceConveyorBeltsAfterTurn(opponentContinues, 2, 1), []);
  assert.deepEqual(advanceConveyorBeltsAfterTurn(opponentContinues, 2, 1, true), []);
});

check('mirror match: each Celeste keeps only her own belt until her own next turn', () => {
  const a = { ...createConveyorBelt(1, 1, { x: 300, y: 250 }, 0) };
  const b = { ...createConveyorBelt(2, 2, { x: 700, y: 250 }, Math.PI) };
  // A cast and failed to pot: control passes to B while A's belt waits.
  let belts = advanceConveyorBeltsAfterTurn([a], 1, 2);
  assert.equal(belts.length, 1);
  assert.equal(belts[0].owner, 1);
  // B casts and keeps the turn: both belts remain, B's is not awaiting expiry.
  belts = advanceConveyorBeltsAfterTurn([...belts, b], 2, 2);
  assert.equal(belts.length, 2);
  assert.equal(belts.find((x) => x.owner === 1)?.awaitingOwnerNextTurn, true);
  assert.equal(belts.find((x) => x.owner === 2)?.awaitingOwnerNextTurn, false);
  // B finally misses: A's belt expires, B's belt starts waiting for B's next turn.
  belts = advanceConveyorBeltsAfterTurn(belts, 2, 1);
  assert.equal(belts.length, 1);
  assert.equal(belts[0].owner, 2);
  assert.equal(belts[0].awaitingOwnerNextTurn, true);
});

check('size starts at 85%, counts one shrink per successful pot, compounds at 90% and caps at three steps', () => {
  const full = createConveyorBelt(11, 1, { x: 500, y: 250 }, 0);
  assert.equal(full.sizeScale, initialSizeScale);
  assert.equal(initialSizeScale, 0.85);
  assert.equal(potShrinkFactor, 0.9);
  const otherBelt = createConveyorBelt(12, 2, { x: 700, y: 250 }, Math.PI);
  const unused = createConveyorBelt(13, 1, { x: 300, y: 250 }, 0);
  const contacts = new Map<number, Set<number>>([
    [11, new Set([5, 6, 99])],
    [12, new Set([6])],
  ]);
  // Ball 6 was potted once even if its id is repeated; ball 0 (cue) and ball 7
  // have no qualifying contact and must not count; ball 99 was never struck by the cue.
  const used = collectBeltAssistedPotBeltIds(
    [full, otherBelt, unused],
    [5, 6, 6, 7, 0],
    new Set([5, 6, 7, 99]),
    contacts
  );
  assert.deepEqual(used, [11, 11, 12]);
  const shrunk = shrinkConveyorBeltsForPots([full, otherBelt, unused], used);
  assert.ok(Math.abs(shrunk[0].sizeScale - sizeAtStep(2)) < 1e-12);
  assert.ok(Math.abs(shrunk[1].sizeScale - sizeAtStep(1)) < 1e-12);
  assert.equal(shrunk[2], unused, 'a belt that did not assist a pot keeps its object and size');
  assert.equal(shrunk[2].sizeScale, initialSizeScale);

  const floor = shrinkConveyorBeltsForPots(
    [full],
    [11, 11, 11, 11, 11, 11, 11, 11]
  )[0];
  assert.equal(floor.sizeScale, minSizeScale);
  assert.ok(Math.abs(floor.sizeScale - 0.61965) < 1e-12);
  assert.equal(
    shrinkConveyorBeltsForPots([floor], [11])[0],
    floor,
    'a fourth qualifying pot is a no-op while the belt is still capped'
  );
  assert.equal(conveyorBeltSizeScale({ ...full, sizeScale: -5 }), minSizeScale);
  assert.equal(conveyorBeltSizeScale({ ...full, sizeScale: 9 }), initialSizeScale);
  assert.equal(
    conveyorBeltSizeScale({ ...full, sizeScale: 0.75 }),
    sizeAtStep(1),
    'an intermediate value snaps to the nearest new size step'
  );
  assert.equal(
    conveyorBeltSizeScale({ ...full, sizeScale: 0.5625 }),
    minSizeScale,
    'legacy scales below the new floor clamp to the capped 90% steps'
  );
});

check('shrink animation lasts 600 ms and opponent-turn recharge lasts 800 ms', () => {
  assert.equal(CONVEYOR_SHRINK_TOTAL_MS, 600);
  assert.equal(CONVEYOR_RESTORE_TOTAL_MS, 800);
});

check('belt membership uses the shrunk length and width in both axes', () => {
  const full = createConveyorBelt(21, 1, { x: 500, y: 250 }, 0);
  const small = shrinkConveyorBeltsForPots([full], [21])[0];
  const afterOnePot = sizeAtStep(1);
  assert.equal(isPointOnConveyor(500 + (beltLength * afterOnePot) / 2 - 1, 250, small), true);
  assert.equal(isPointOnConveyor(500 + (beltLength * afterOnePot) / 2 + 1, 250, small), false);
  assert.equal(isPointOnConveyor(500, 250 + (beltWidth * afterOnePot) / 2 - 1, small), true);
  assert.equal(isPointOnConveyor(500, 250 + (beltWidth * afterOnePot) / 2 + 1, small), false);

  const vertical = shrinkConveyorBeltsForPots(
    [createConveyorBelt(22, 1, { x: 500, y: 250 }, Math.PI / 2)],
    [22]
  )[0];
  assert.equal(isPointOnConveyor(500, 250 + (beltLength * afterOnePot) / 2 - 1, vertical), true);
  assert.equal(isPointOnConveyor(500, 250 + (beltLength * afterOnePot) / 2 + 1, vertical), false);
  assert.equal(isPointOnConveyor(500 + (beltWidth * afterOnePot) / 2 + 1, 250, vertical), false);
});

check('opponent-turn start recharges a shrunken belt one step, then it persists until expiring', () => {
  const full = createConveyorBelt(31, 1, { x: 500, y: 250 }, 0);
  for (const pots of [0, 1, 2, 3]) {
    const shrunk = shrinkConveyorBeltsForPots(
      [full],
      Array.from({ length: pots }, () => 31)
    )[0];
    const expected = sizeAtStep(Math.max(0, pots - 1));
    const opponentTurn = advanceConveyorBeltsAfterTurn([shrunk], 1, 2);
    assert.equal(opponentTurn.length, 1);
    assert.equal(opponentTurn[0].awaitingOwnerNextTurn, true);
    assert.ok(
      Math.abs(opponentTurn[0].sizeScale - expected) < 1e-12,
      `${pots} pots: expected ${expected}, got ${opponentTurn[0].sizeScale}`
    );
    assert.equal(opponentTurn[0].owner, 1);

    // The recharge happens once: opponent's entire streak keeps that size, and a
    // stale owner->opponent pass cannot recharge the already-waiting belt again.
    const opponentContinues = advanceConveyorBeltsAfterTurn(opponentTurn, 2, 2);
    assert.equal(opponentContinues[0].sizeScale, expected);
    const staleRepeat = advanceConveyorBeltsAfterTurn(opponentTurn, 1, 2);
    assert.equal(staleRepeat[0].sizeScale, expected);
    assert.deepEqual(advanceConveyorBeltsAfterTurn(opponentContinues, 2, 1), []);
  }

  // Owner's continuing streak never recharges the belt.
  const twice = shrinkConveyorBeltsForPots([full], [31, 31])[0];
  const ownerStreak = advanceConveyorBeltsAfterTurn([twice], 1, 1)[0];
  assert.equal(ownerStreak.awaitingOwnerNextTurn, false);
  assert.ok(Math.abs(ownerStreak.sizeScale - sizeAtStep(2)) < 1e-12);

  // Fresh belts stay at the initial 85% when the turn passes (no-op recharge).
  const fullPass = advanceConveyorBeltsAfterTurn([full], 1, 2)[0];
  assert.equal(fullPass.sizeScale, initialSizeScale);
  assert.equal(fullPass.awaitingOwnerNextTurn, true);
});

check('scale transitions use owner+id, explicit recharge hints, and old-client fallback', () => {
  const aFull = createConveyorBelt(1, 1, { x: 300, y: 250 }, 0);
  const bFull = createConveyorBelt(1, 2, { x: 700, y: 250 }, Math.PI);
  const aSmall = shrinkConveyorBeltsForPots([aFull], [1])[0];
  const bSmall = shrinkConveyorBeltsForPots([bFull], [1, 1])[0];
  const bRestored = advanceConveyorBeltsAfterTurn([bSmall], 2, 1)[0];
  assert.ok(Math.abs(aSmall.sizeScale - sizeAtStep(1)) < 1e-12);
  assert.ok(Math.abs(bRestored.sizeScale - sizeAtStep(1)) < 1e-12);

  // Old client fallback: both belts share id=1, but owner must keep them separate.
  const fallback = computeConveyorScaleTransitions([aFull, bSmall], [aSmall, bRestored]);
  assert.equal(fallback.length, 2);
  assert.deepEqual(
    fallback.map((t) => [t.owner, t.kind, t.fromScale, t.toScale]),
    [
      [1, 'shrink', initialSizeScale, aSmall.sizeScale],
      [2, 'restore', bSmall.sizeScale, bRestored.sizeScale],
    ]
  );

  // New client hint: a pot + recharge can end at the same size the receiver last saw.
  const hinted = computeConveyorScaleTransitions([aFull], [aFull], [
    { beltId: 1, owner: 1, fromScale: aSmall.sizeScale },
  ]);
  assert.equal(hinted.length, 1);
  assert.equal(hinted[0].kind, 'restore');
  assert.equal(hinted[0].fromScale, aSmall.sizeScale);
  assert.equal(hinted[0].toScale, initialSizeScale);

  // A hint only applies to the matching owner's belt, never a same-id mirror belt.
  const otherOwnerHint = computeConveyorScaleTransitions([aFull, bFull], [aFull, bFull], [
    { beltId: 1, owner: 2, fromScale: aSmall.sizeScale },
  ]);
  assert.equal(otherOwnerHint.length, 1);
  assert.equal(otherOwnerHint[0].owner, 2);
  assert.equal(otherOwnerHint[0].kind, 'restore');
  assert.notEqual(
    conveyorScaleAnimationKey(1, 1),
    conveyorScaleAnimationKey(2, 1),
    'mirror belts with the same id must not share an animation cache key'
  );
});

check('physics records belt contact only for grounded balls, enabling cue-hit pot attribution', () => {
  const belt = createConveyorBelt(41, 1, { x: 500, y: 250 }, 0);
  const cue = makeBall(0, 'cue', 455, 250, { vx: 350 });
  const target = makeBall(1, 'solid', 490, 250);
  const contactState = simulate([cue, target], belt, 0.1);
  const contacted = contactState.beltContactBallIds.get(41);
  assert.ok(contacted?.has(0), 'the real cue ball is recorded while grounded on the belt');
  assert.ok(contacted?.has(1), 'a grounded target ball is recorded even before it is hit');
  assert.ok(contactState.cueHitBallIds.has(1));
  assert.deepEqual(
    collectBeltAssistedPotBeltIds(
      [belt],
      [1],
      contactState.cueHitBallIds,
      contactState.beltContactBallIds
    ),
    [41]
  );
  assert.deepEqual(
    collectBeltAssistedPotBeltIds(
      [belt],
      [0],
      contactState.cueHitBallIds,
      contactState.beltContactBallIds
    ),
    [],
    'the cue ball itself never shrinks the belt'
  );

  const airborne = makeBall(1, 'solid', 500, 250, { z: 60, vz: 80 });
  const airborneState = simulate([airborne], belt, 1 / 60);
  assert.equal(airborneState.beltContactBallIds.has(41), false);
});

check('a packed rack resting on a belt settles instead of micro-jittering forever', () => {
  const balls = createSnookerRack();
  const belt = createConveyorBelt(51, 1, { x: 770, y: 250 }, 0);
  const entryImpulseGranted = new Map<number, number>();
  const cueHitBallIds = new Set<number>();
  let settledFrame = -1;
  for (let frame = 0; frame < 60 * 8; frame++) {
    stepPhysics(
      balls,
      1 / 60,
      undefined,
      TABLE_GEOMETRY,
      0,
      () => 0.5,
      null,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      1,
      { belts: [belt], entryImpulseGranted, cueHitBallIds }
    );
    if (!areAnyBallsMoving(balls)) {
      settledFrame = frame;
      break;
    }
  }
  assert.ok(settledFrame >= 0 && settledFrame < 60 * 8, `rack should settle, got frame ${settledFrame}`);
});

console.log(`\nCeleste checks passed: ${passed}`);
