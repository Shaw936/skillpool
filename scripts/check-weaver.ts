import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import {
  createEmptyShotTelemetry,
  stepPhysics,
  type WeaverPhysicsContext,
} from '../src/engine/physics';
import {
  addWeaverSelection,
  cloneWeaverLink,
  computeWeaverTransfer,
  createWeaverLinkDraft,
  getWeaverPickStage,
  isCompleteWeaverLink,
  isWeaverFirstContactExempt,
  isWeaverLinkBall,
  parseWeaverLink,
  refreshWeaverCooldown,
  shouldRefreshWeaverCooldown,
} from '../src/skills/weaver';
import {
  applyShotSkillUpdate,
  computeShotExecutionParams,
  createInitialSkillState,
  formatCharacterName,
  onShotFiredSkillUpdate,
} from '../src/skills/skillManager';
import {
  getWeaverThreadBurstFrame,
  getWeaverThreadConnectionFrame,
  WEAVER_THREAD_BURST_SEC,
  WEAVER_THREAD_BURST_TRAVEL_SEC,
  WEAVER_THREAD_CONNECT_SEC,
  WEAVER_THREAD_EXTEND_SEC,
  WEAVER_THREAD_STEADY_WIDTH,
} from '../src/renderer/weaverThreadEffect';
import type { Ball, BallGroup, PlayerSkillState, ShotTelemetry } from '../src/types/game';

const { ballRadius } = GAME_CONFIG.physics;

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

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('identity, 2-shot cooldown and one free cast', () => {
  assert.equal(formatCharacterName('weaver', 'zh'), '维拉');
  assert.equal(formatCharacterName('weaver', 'en'), 'Vera');
  assert.equal(GAME_CONFIG.skills.weaver.cooldownShots, 2);
  const initial = createInitialSkillState('weaver');
  assert.deepEqual(initial, { characterId: 'weaver', isArmed: false, cooldownRemaining: 0 });

  const armed = { ...initial, isArmed: true };
  const shot = computeShotExecutionParams(armed, 0.42, 0.8);
  assert.equal(shot.triggeredSkill, 'weaver');
  assert.equal(shot.powerMultiplier, 1, 'weaver does not change shot speed');
  const fired = onShotFiredSkillUpdate(armed);
  assert.equal(fired.isArmed, false);
  assert.equal(fired.cooldownRemaining, 2);
  assert.equal(onShotFiredSkillUpdate(fired).cooldownRemaining, 1);
  assert.equal(onShotFiredSkillUpdate(onShotFiredSkillUpdate(fired)).cooldownRemaining, 0);

  const update = applyShotSkillUpdate(initial, 'eight_ball', false, null);
  assert.equal(update.skill.cooldownRemaining, 0);
  assert.equal(update.castThisTurn, false);
});

check('first-contact exemption requires an owned complete link and a legal linked partner', () => {
  const link = { owner: 1 as const, firstBallId: 3, secondBallId: 9 };
  const legalTargets = new Set([3]);
  const isLegal = (id: number) => legalTargets.has(id);
  assert.equal(isWeaverFirstContactExempt(link, 1, 9, isLegal), true);
  assert.equal(isWeaverFirstContactExempt(link, 1, 3, isLegal), false, 'the hit ball itself is not the partner');
  assert.equal(isWeaverFirstContactExempt(link, 1, 4, isLegal), false, 'an unrelated first hit is not exempt');
  assert.equal(isWeaverFirstContactExempt(link, 1, null, isLegal), false, 'missing first contact is not exempt');
  assert.equal(isWeaverFirstContactExempt(link, 2, 9, isLegal), false, 'another player cannot use the link');
  assert.equal(
    isWeaverFirstContactExempt({ owner: 1, firstBallId: 3, secondBallId: null }, 1, 9, isLegal),
    false
  );
  assert.equal(
    isWeaverFirstContactExempt(link, 1, 9, () => false),
    false,
    'a partner that is not a legal target gives no exemption'
  );
});

check('selection accepts two distinct on-table non-cue object balls only', () => {
  const balls = [
    makeBall(0, 'cue', 200, 200),
    makeBall(1, 'solid', 300, 200),
    makeBall(2, 'solid', 360, 200),
    makeBall(3, 'solid', 420, 200, { pocketed: true }),
    makeBall(-1, 'cue', 210, 200, { isClone: true }),
  ];
  assert.equal(isWeaverLinkBall(balls[0]), false);
  assert.equal(isWeaverLinkBall(balls[1]), true);
  assert.equal(isWeaverLinkBall(balls[3]), false);
  assert.equal(isWeaverLinkBall(balls[4]), false);

  const empty = createWeaverLinkDraft(1);
  assert.equal(getWeaverPickStage(empty), 'first');
  assert.equal(addWeaverSelection(empty, 0, balls), empty);
  assert.equal(addWeaverSelection(empty, 3, balls), empty);
  assert.equal(addWeaverSelection(empty, -1, balls), empty);
  assert.equal(addWeaverSelection(empty, 99, balls), empty);

  const one = addWeaverSelection(empty, 1, balls);
  assert.equal(one.firstBallId, 1);
  assert.equal(one.secondBallId, null);
  assert.equal(getWeaverPickStage(one), 'second');
  assert.equal(addWeaverSelection(one, 1, balls), one, 'the same ball cannot be picked twice');

  const two = addWeaverSelection(one, 2, balls);
  assert.equal(two.firstBallId, 1);
  assert.equal(two.secondBallId, 2);
  assert.equal(isCompleteWeaverLink(two), true);
  assert.equal(getWeaverPickStage(two), null);
  assert.equal(addWeaverSelection(two, 3, balls), two, 'a completed pair is locked');
});

check('wire parser keeps only valid drafts/links and clone protects snapshots', () => {
  const draft = createWeaverLinkDraft(2);
  assert.deepEqual(parseWeaverLink(draft), draft);
  const complete = { owner: 1 as const, firstBallId: 3, secondBallId: 9 };
  const parsed = parseWeaverLink(complete);
  assert.deepEqual(parsed, complete);
  assert.notEqual(parsed, complete);
  const copy = cloneWeaverLink(parsed);
  assert.deepEqual(copy, parsed);
  assert.notEqual(copy, parsed);
  assert.equal(parseWeaverLink(null), null);
  assert.equal(parseWeaverLink({ owner: 3, firstBallId: 1, secondBallId: 2 }), null);
  assert.equal(parseWeaverLink({ owner: 1, firstBallId: 1, secondBallId: 1 }), null);
  assert.equal(parseWeaverLink({ owner: 1, firstBallId: null, secondBallId: 2 }), null);
  assert.equal(parseWeaverLink({ owner: 1, firstBallId: 0, secondBallId: 2 }), null);
  assert.equal(parseWeaverLink({ owner: 1, firstBallId: 1.5, secondBallId: 2 }), null);
});

check('exact transfer: struck linked ball keeps its result, partner gets opposite impulse', () => {
  const link = { owner: 1 as const, firstBallId: 3, secondBallId: 9 };
  const impulseOnA = { x: 120, y: -30 };

  // A = linked ball 3: its received delta is +120/-30, so partner 9 gets -120/+30.
  assert.deepEqual(computeWeaverTransfer(link, 3, 4, impulseOnA), {
    hitBallId: 3,
    otherBallId: 9,
    impulse: { x: -120, y: 30 },
  });
  // A is unrelated, B = linked ball 3: B received -120/+30, so partner 9 gets +120/-30.
  assert.deepEqual(computeWeaverTransfer(link, 4, 3, impulseOnA), {
    hitBallId: 3,
    otherBallId: 9,
    impulse: { x: 120, y: -30 },
  });
  // Hitting the second linked ball 9 above (B=9) must mirror back to ball 3.
  assert.deepEqual(computeWeaverTransfer(link, 7, 9, impulseOnA), {
    hitBallId: 9,
    otherBallId: 3,
    impulse: { x: 120, y: -30 },
  });
  assert.equal(computeWeaverTransfer(link, 4, 5, impulseOnA), null);
  assert.equal(
    computeWeaverTransfer({ owner: 1, firstBallId: 3, secondBallId: null }, 3, 4, impulseOnA),
    null
  );
  assert.equal(computeWeaverTransfer(link, 3, 4, impulseOnA, 0.5)?.impulse.x, -60);
});

function stepOne(
  balls: Ball[],
  telemetry: ShotTelemetry,
  ctx?: WeaverPhysicsContext
) {
  return stepPhysics(
    balls,
    1 / 60,
    telemetry,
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
    undefined,
    ctx
  );
}

function runUntilLinkedContact(withWeaver: boolean) {
  const balls = [
    makeBall(1, 'solid', 430, 250, { vx: 620 }),
    makeBall(2, 'solid', 520, 250),
    makeBall(3, 'solid', 520, 420),
  ];
  const link = { owner: 1 as const, firstBallId: 2, secondBallId: 3 };
  const ctx = withWeaver ? { link: { ...link } } : undefined;
  const telemetry = createEmptyShotTelemetry();
  telemetry.shooterId = 1;
  for (let i = 0; i < 30; i++) {
    const result = stepOne(balls, telemetry, ctx);
    if (result.weaverLinkTrigger) return { balls, telemetry, ctx, result, frames: i + 1 };
    assert.ok(!result.allBallsStopped, 'the moving ball should reach the linked pair');
  }
  throw new Error('linked balls never collided');
}

check('physics: linked ball keeps normal collision response; partner receives reversed impulse once', () => {
  const withWeaver = runUntilLinkedContact(true);
  // Advance the control to the same instant as the trigger, not to full rest.
  const controlAtTrigger = [
    makeBall(1, 'solid', 430, 250, { vx: 620 }),
    makeBall(2, 'solid', 520, 250),
    makeBall(3, 'solid', 520, 420),
  ];
  const controlAtTriggerTelemetry = createEmptyShotTelemetry();
  controlAtTriggerTelemetry.shooterId = 1;
  let controlResult = stepOne(controlAtTrigger, controlAtTriggerTelemetry);
  for (let i = 1; i < withWeaver.frames; i++) {
    controlResult = stepOne(controlAtTrigger, controlAtTriggerTelemetry);
  }
  assert.ok(controlResult.ballCollisions.some(
    (c) => (c.ballAId === 1 && c.ballBId === 2) || (c.ballAId === 2 && c.ballBId === 1)
  ));

  const trigger = withWeaver.result.weaverLinkTrigger!;
  assert.equal(trigger.hitBallId, 2);
  assert.equal(trigger.otherBallId, 3);
  assert.ok(trigger.impulse.x < -100, `reversed impulse should point left: ${trigger.impulse.x}`);
  assert.ok(Math.abs(trigger.impulse.y) < 1e-6);
  assert.equal(withWeaver.ctx!.link, null, 'link is consumed on the trigger');

  // The struck linked ball and its striker exactly match the ordinary elastic collision.
  assert.ok(Math.abs(withWeaver.balls[0].vx - controlAtTrigger[0].vx) < 1e-6);
  assert.ok(Math.abs(withWeaver.balls[1].vx - controlAtTrigger[1].vx) < 1e-6);
  assert.ok(Math.abs(withWeaver.balls[1].vy - controlAtTrigger[1].vy) < 1e-6);
  // Its partner (nothing near it) was stationary in the control and now moves left.
  assert.equal(controlAtTrigger[2].vx, 0);
  assert.ok(withWeaver.balls[2].vx < -150, `partner should fire backwards: ${withWeaver.balls[2].vx}`);
  assert.deepEqual(withWeaver.telemetry.skillInfluencedBallIds?.weaver?.sort(), [2, 3]);

  const later = stepOne(withWeaver.balls, withWeaver.telemetry, withWeaver.ctx);
  assert.equal(later.weaverLinkTrigger, null, 'the consumed link cannot trigger a second time');
});

check('physics: an unrelated ball impact does not trigger the link', () => {
  const balls = [
    makeBall(1, 'solid', 430, 250, { vx: 620 }),
    makeBall(2, 'solid', 520, 250),
    makeBall(3, 'solid', 300, 80),
    makeBall(4, 'solid', 360, 80),
  ];
  const ctx: WeaverPhysicsContext = {
    link: { owner: 1, firstBallId: 3, secondBallId: 4 },
  };
  const telemetry = createEmptyShotTelemetry();
  telemetry.shooterId = 1;
  let hitUnlinked = false;
  for (let i = 0; i < 20; i++) {
    const result = stepOne(balls, telemetry, ctx);
    if (result.ballCollisions.length > 0) hitUnlinked = true;
    assert.equal(result.weaverLinkTrigger, null);
  }
  assert.equal(hitUnlinked, true);
  assert.deepEqual(ctx.link, { owner: 1, firstBallId: 3, secondBallId: 4 });
  assert.equal(telemetry.skillInfluencedBallIds?.weaver, undefined);
});

check('online replay: the same authoritative link gives identical ball and telemetry results', () => {
  const run = (withLink: boolean) => {
    const balls = [
      makeBall(1, 'solid', 430, 250, { vx: 620 }),
      makeBall(2, 'solid', 520, 250),
      makeBall(3, 'solid', 520, 420),
    ];
    const telemetry = createEmptyShotTelemetry();
    telemetry.shooterId = 1;
    const ctx: WeaverPhysicsContext | undefined = withLink
      ? { link: { owner: 1, firstBallId: 2, secondBallId: 3 } }
      : undefined;
    let triggered = false;
    for (let i = 0; i < 600; i++) {
      const result = stepOne(balls, telemetry, ctx);
      triggered ||= Boolean(result.weaverLinkTrigger);
      if (result.allBallsStopped) break;
    }
    return { balls, telemetry, triggered, remainingLink: ctx?.link ?? null };
  };
  const firstClient = run(true);
  const secondClient = run(true);
  const missingLinkClient = run(false);
  assert.equal(firstClient.triggered, true);
  assert.deepEqual(firstClient.balls, secondClient.balls);
  assert.deepEqual(firstClient.telemetry, secondClient.telemetry);
  assert.equal(firstClient.remainingLink, null);
  assert.equal(secondClient.remainingLink, null);
  assert.notDeepEqual(firstClient.balls, missingLinkClient.balls);
});

check('passive refreshes on a legal shot potting at least two target balls', () => {
  const base = {
    characterId: 'weaver' as const,
    isFoul: false,
    legallyPocketedOwnCount: 2,
    isGameOver: false,
  };
  assert.equal(shouldRefreshWeaverCooldown(base), true);
  assert.equal(shouldRefreshWeaverCooldown({ ...base, legallyPocketedOwnCount: 3 }), true);
  assert.equal(shouldRefreshWeaverCooldown({ ...base, legallyPocketedOwnCount: 1 }), false);
  assert.equal(shouldRefreshWeaverCooldown({ ...base, isFoul: true }), false);
  assert.equal(shouldRefreshWeaverCooldown({ ...base, isGameOver: true }), false);
  assert.equal(
    shouldRefreshWeaverCooldown({ ...base, characterId: 'lawrence' }),
    false
  );
  assert.equal(GAME_CONFIG.skills.weaver.passiveMinTargetPots, 2);

  const cooling: PlayerSkillState = {
    characterId: 'weaver',
    isArmed: false,
    cooldownRemaining: 2,
  };
  assert.equal(refreshWeaverCooldown(cooling).cooldownRemaining, 0);
  const other: PlayerSkillState = { characterId: 'yun', isArmed: false, cooldownRemaining: 2 };
  assert.equal(refreshWeaverCooldown(other), other);
  // The active cast first costs 2 shots; a double legal pot then refreshes it to ready.
  const armed = { ...cooling, isArmed: true };
  const afterCast = onShotFiredSkillUpdate(armed);
  assert.equal(afterCast.cooldownRemaining, 2);
  assert.equal(refreshWeaverCooldown(afterCast).cooldownRemaining, 0);
});

check('thread connection extends quickly, then tightens elastically to the quiet steady line', () => {
  const start = getWeaverThreadConnectionFrame(0);
  assert.equal(start.extension, 0, 'nothing is drawn before the second pick completes the pair');
  assert.equal(start.tightening, 0);
  assert.ok(start.lineWidth > WEAVER_THREAD_STEADY_WIDTH);

  const early = getWeaverThreadConnectionFrame(WEAVER_THREAD_EXTEND_SEC * 0.4);
  assert.ok(early.extension > 0.75, 'the thread shoots out fast in the first frames');
  assert.ok(
    getWeaverThreadConnectionFrame(WEAVER_THREAD_EXTEND_SEC).extension === 1,
    'extension reaches the far ball within the quick phase'
  );
  assert.ok(
    WEAVER_THREAD_CONNECT_SEC >= 0.24 && WEAVER_THREAD_CONNECT_SEC <= 0.32,
    'the whole extend-and-tighten gesture stays short'
  );

  let maxBow = 0;
  let previousExtension = 0;
  for (let i = 0; i <= 80; i++) {
    const frame = getWeaverThreadConnectionFrame((WEAVER_THREAD_CONNECT_SEC * i) / 80);
    assert.ok(frame.extension >= previousExtension, 'extension never retracts');
    previousExtension = frame.extension;
    maxBow = Math.max(maxBow, frame.bowOffset);
  }
  assert.ok(maxBow > 0.25 && maxBow < 3.5, `subtle tightening bow, got ${maxBow}`);
  assert.ok(
    getWeaverThreadConnectionFrame(WEAVER_THREAD_EXTEND_SEC).completionGlow > 0.5,
    'the far endpoint glints as the thread arrives'
  );

  const settled = getWeaverThreadConnectionFrame(WEAVER_THREAD_CONNECT_SEC + 1);
  assert.equal(settled.extension, 1);
  assert.equal(settled.tightening, 1);
  assert.equal(settled.bowOffset, 0, 'the thread is straight once tightened');
  assert.equal(settled.completionGlow, 0, 'the completion glint fully fades');
  assert.equal(settled.lineWidth, WEAVER_THREAD_STEADY_WIDTH);
});

check('reverse-impulse light crosses the thread, blooms a small halo, then both fade', () => {
  assert.ok(
    WEAVER_THREAD_BURST_TRAVEL_SEC > 0.08 &&
      WEAVER_THREAD_BURST_TRAVEL_SEC < WEAVER_THREAD_BURST_SEC,
    'light travel is quick but still readable'
  );
  assert.ok(WEAVER_THREAD_BURST_SEC <= 0.4, 'the whole burst is brief');
  const arrivalProgress = WEAVER_THREAD_BURST_TRAVEL_SEC / WEAVER_THREAD_BURST_SEC;
  const start = getWeaverThreadBurstFrame(0);
  assert.equal(start.headProgress, 0);
  assert.equal(start.arrived, false);
  assert.equal(start.haloAlpha, 0);
  assert.ok(start.lineAlpha > 0, 'the live thread is still visible as the light starts');

  const midway = getWeaverThreadBurstFrame(arrivalProgress * 0.5);
  assert.ok(midway.headProgress > 0 && midway.headProgress < 1);
  assert.equal(midway.arrived, false);
  assert.equal(midway.haloAlpha, 0, 'no halo before the light reaches the far ball');

  const arrival = getWeaverThreadBurstFrame(arrivalProgress);
  assert.equal(arrival.arrived, true);
  assert.equal(arrival.headProgress, 1);
  assert.equal(arrival.haloProgress, 0);
  assert.equal(arrival.haloAlpha, 1, 'the small halo blooms at the far ball on arrival');
  assert.ok(arrival.lineAlpha > 0, 'the thread starts dissolving only after arrival');

  const fading = getWeaverThreadBurstFrame((arrivalProgress + 1) * 0.5);
  assert.ok(fading.haloAlpha > 0 && fading.haloAlpha < arrival.haloAlpha);
  assert.ok(fading.lineAlpha < arrival.lineAlpha);

  const ended = getWeaverThreadBurstFrame(1);
  assert.equal(ended.haloAlpha, 0);
  assert.equal(ended.lineAlpha, 0);
  assert.equal(ended.pulseAlpha, 0);
  let previousHead = 0;
  for (let i = 0; i <= 20; i++) {
    const head = getWeaverThreadBurstFrame((arrivalProgress * i) / 20).headProgress;
    assert.ok(head >= previousHead, 'light only travels toward the far ball');
    previousHead = head;
  }
});

console.log(`\nWeaver checks passed: ${passed}`);
