import assert from 'node:assert/strict';
import { TABLE_GEOMETRY } from '../src/config/gameConfig';
import { createEmptyShotTelemetry, stepPhysics } from '../src/engine/physics';
import { createInitialMatchState, evaluateShot } from '../src/rules/eightBallRules';
import {
  createInitialSnookerMatchState,
  createSnookerRack,
  evaluateSnookerShot,
} from '../src/rules/snookerRules';
import type { AssignedGroup, Ball, BallGroup, MatchState, ShotTelemetry } from '../src/types/game';

function makeBall(
  id: number,
  group: BallGroup,
  x: number,
  y: number,
  vx = 0,
  vy = 0
): Ball {
  return {
    id,
    group,
    x,
    y,
    vx,
    vy,
    pocketed: false,
    sinkProgress: 0,
    rollPhase: 0,
    rollAngle: 0,
  };
}

/** Runs the real engine until every ball stops and returns the telemetry used by rules. */
function rollShot(balls: Ball[], maxSeconds = 10): ShotTelemetry {
  const telemetry = createEmptyShotTelemetry();
  for (let frame = 0; frame < maxSeconds * 60; frame++) {
    const result = stepPhysics(
      balls,
      1 / 60,
      telemetry,
      TABLE_GEOMETRY,
      0,
      () => 0.5,
      null,
      false
    );
    if (result.allBallsStopped) return telemetry;
  }
  throw new Error('shot did not settle');
}

function tableState(
  table: 'open' | 'assigned',
  group: AssignedGroup = null,
  isBreakShot = false
): MatchState {
  const state = createInitialMatchState('P1', 'P2', 'zh');
  state.isBreakShot = isBreakShot;
  state.tableState = table;
  if (table === 'assigned') {
    state.players[1].group = group;
    state.players[2].group = group === 'solid' ? 'stripe' : 'solid';
  }
  return state;
}

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('soft clean hit with no pot and no cushion: telemetry is complete and the existing no-rail rule applies', () => {
  const balls = [makeBall(0, 'cue', 430, 180, 150), makeBall(1, 'solid', 470, 180)];
  const telemetry = rollShot(balls);
  assert.equal(telemetry.firstContactBallId, 1, 'first contact must be recorded');
  assert.equal(telemetry.realCueFirstContactBallId, 1);
  assert.equal(telemetry.cushionHitCount, 0);
  assert.equal(telemetry.cushionHitAfterContact, false);
  assert.deepEqual(telemetry.pocketedBallIds, []);
  const result = evaluateShot(tableState('open'), balls, telemetry);
  assert.equal(result.nextState.lastFoul, 'no_rail_after_contact');
  assert.equal(result.isFoul, true);
  assert.equal(result.nextState.phase, 'ball_in_hand');
});

check('clean hit, no pot, but the object ball reaches a cushion: legal shot, only switches turns', () => {
  const balls = [makeBall(0, 'cue', 650, 140, 520), makeBall(1, 'solid', 680, 140)];
  const telemetry = rollShot(balls);
  assert.equal(telemetry.firstContactBallId, 1);
  assert.equal(telemetry.cushionHitAfterContact, true);
  assert.deepEqual(telemetry.pocketedBallIds, []);
  const state = tableState('open');
  const result = evaluateShot(state, balls, telemetry);
  assert.equal(result.isFoul, false);
  assert.equal(result.nextState.lastFoul, null);
  assert.equal(result.nextState.phase, 'aiming');
  assert.equal(result.nextState.currentPlayer, 2);
  assert.equal(result.turnSwitched, true);
  assert.equal(result.nextState.players[1].foulsCommitted, 0);
  assert.equal(result.nextState.players[1].shotsTaken, 1);
  assert.equal(result.nextState.players[1].group, null, 'a dry open-table shot must not assign a group');
});

check('assigned-table clean hit on own group with a rail but no pot: legal, switches turns, keeps groups', () => {
  const balls = [makeBall(0, 'cue', 650, 140, 520), makeBall(1, 'solid', 680, 140)];
  const telemetry = rollShot(balls);
  const result = evaluateShot(tableState('assigned', 'solid'), balls, telemetry);
  assert.equal(result.isFoul, false);
  assert.equal(result.nextState.lastFoul, null);
  assert.equal(result.nextState.currentPlayer, 2);
  assert.equal(result.nextState.phase, 'aiming');
  assert.equal(result.nextState.players[1].group, 'solid');
  assert.equal(result.nextState.players[2].group, 'stripe');
  assert.equal(result.nextState.players[1].foulsCommitted, 0);
});

check('wrong first contact remains a foul and gives opponent ball-in-hand', () => {
  const balls = [makeBall(0, 'cue', 430, 180, 150), makeBall(9, 'stripe', 470, 180)];
  const telemetry = rollShot(balls);
  assert.equal(telemetry.realCueFirstContactBallId, 9);
  const result = evaluateShot(tableState('assigned', 'solid'), balls, telemetry);
  assert.equal(result.isFoul, true);
  assert.equal(result.nextState.lastFoul, 'wrong_first_contact');
  assert.equal(result.nextState.phase, 'ball_in_hand');
  assert.equal(result.nextState.currentPlayer, 2);
  assert.equal(result.nextState.players[1].foulsCommitted, 1);
});

check('missing every ball remains a no-hit foul even when cushions were struck before contact', () => {
  const balls = [makeBall(0, 'cue', 120, 180, -500), makeBall(1, 'solid', 800, 400)];
  const telemetry = rollShot(balls);
  assert.equal(telemetry.firstContactBallId, null);
  assert.ok(telemetry.cushionHitCount > 0, 'cue should bounce off a cushion without hitting an object ball');
  const result = evaluateShot(tableState('open'), balls, telemetry);
  assert.equal(result.isFoul, true);
  assert.equal(result.nextState.lastFoul, 'no_hit');
  assert.equal(result.nextState.phase, 'ball_in_hand');
  assert.equal(result.nextState.currentPlayer, 2);
});

check('scratch remains a foul', () => {
  const state = tableState('open');
  const balls = [makeBall(0, 'cue', 100, 100), makeBall(1, 'solid', 300, 200)];
  balls[0].pocketed = true;
  const telemetry = createEmptyShotTelemetry();
  telemetry.pocketedBallIds.push(0);
  const result = evaluateShot(state, balls, telemetry);
  assert.equal(result.isFoul, true);
  assert.equal(result.nextState.lastFoul, 'scratch');
  assert.equal(result.nextState.phase, 'ball_in_hand');
});

/** Snooker telemetry for a shot where Reze's blast removes/pockets the listed balls. */
function snookerBlast(
  pocketed: number[],
  firstHit: number,
  burned: number[],
  activeMissile = false
): ShotTelemetry {
  const telemetry = createEmptyShotTelemetry();
  telemetry.pocketedBallIds = pocketed;
  telemetry.firstContactBallId = firstHit;
  telemetry.realCueFirstContactBallId = firstHit;
  telemetry.cushionHitAfterContact = true;
  telemetry.rezeBurnedBallIds = burned;
  telemetry.rezeMissileDetonated = activeMissile;
  telemetry.rezeMissileBurnedBallId = activeMissile && burned.length === 1 ? burned[0] : null;
  return telemetry;
}

function snookerBallsPocketed(ids: number[]): Ball[] {
  const balls = createSnookerRack();
  for (const id of ids) balls.find((ball) => ball.id === id)!.pocketed = true;
  return balls;
}

check('snooker: Reze shockwave or passive bomb potting a color on a red shot is a foul', () => {
  for (const activeMissile of [false, true]) {
    const balls = snookerBallsPocketed([1, 26]);
    const telemetry = snookerBlast([1, 26], 1, activeMissile ? [1] : [26], activeMissile);
    const result = evaluateSnookerShot(createInitialSnookerMatchState('P1', 'P2', 'zh'), balls, telemetry);
    assert.equal(result.isFoul, true, `activeMissile=${activeMissile}`);
    assert.equal(result.nextState.currentPlayer, 2);
    assert.equal(result.nextState.players[1].foulsCommitted, 1);
    assert.equal(result.nextState.snooker?.scores[1], 0, 'shooter must not score the blasted color');
    assert.equal(result.nextState.snooker?.scores[2], 7, 'opponent gets the color value as penalty');
    assert.deepEqual(result.respotBallIds, [26], 'the color must be respotted');
  }
});

check('snooker: Reze blast potting a red or extra colors on a color shot is a foul', () => {
  const colorState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  colorState.snooker!.targetPhase = 'color';
  const redResult = evaluateSnookerShot(
    colorState,
    snookerBallsPocketed([5, 26]),
    snookerBlast([5, 26], 26, [5])
  );
  assert.equal(redResult.isFoul, true, 'blasting a red while on a color is a foul');
  assert.equal(redResult.nextState.players[1].foulsCommitted, 1);
  assert.equal(redResult.nextState.snooker?.scores[1], 0);
  assert.equal(redResult.nextState.snooker?.scores[2], 4);
  assert.deepEqual(redResult.respotBallIds, [26], 'potted color respots; red stays down');

  const multiResult = evaluateSnookerShot(
    colorState,
    snookerBallsPocketed([25, 26]),
    snookerBlast([25, 26], 26, [25])
  );
  assert.equal(multiResult.isFoul, true, 'blasting more than one color on a color shot is a foul');
  assert.equal(multiResult.nextState.players[1].foulsCommitted, 1);
  assert.equal(multiResult.nextState.snooker?.scores[1], 0);
  assert.equal(multiResult.nextState.snooker?.scores[2], 7);
  assert.deepEqual(multiResult.respotBallIds, [25, 26]);
});

check('snooker: Reze blast potting a wrong color in endgame is a foul and respots it', () => {
  const state = createInitialSnookerMatchState('P1', 'P2', 'zh');
  state.snooker = {
    targetPhase: 'endgame',
    endgameNextColorId: 21,
    scores: { 1: 0, 2: 0 },
    currentBreak: 0,
  };
  const result = evaluateSnookerShot(
    state,
    snookerBallsPocketed([26]),
    snookerBlast([26], 21, [26])
  );
  assert.equal(result.isFoul, true);
  assert.equal(result.nextState.players[1].foulsCommitted, 1);
  assert.equal(result.nextState.snooker?.scores[1], 0, 'the wrong color must not score');
  assert.equal(result.nextState.snooker?.scores[2], 7, 'penalty equals the blasted black value');
  assert.deepEqual(result.respotBallIds, [26]);
  assert.equal(result.nextState.snooker?.endgameNextColorId, 21, 'endgame stays on yellow');
});

check('snooker: legal Reze burns on the correct color still score and switch turns', () => {
  const red = evaluateSnookerShot(
    createInitialSnookerMatchState('P1', 'P2', 'zh'),
    snookerBallsPocketed([1]),
    snookerBlast([1], 1, [1], true)
  );
  assert.equal(red.isFoul, false);
  assert.equal(red.nextState.snooker?.scores[1], 1);
  assert.equal(red.nextState.currentPlayer, 2);
  assert.equal(red.breakAfterShot, 1);

  const colorState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  colorState.snooker!.targetPhase = 'color';
  const color = evaluateSnookerShot(
    colorState,
    snookerBallsPocketed([26]),
    snookerBlast([26], 26, [26], true)
  );
  assert.equal(color.isFoul, false);
  assert.equal(color.nextState.snooker?.scores[1], 7);
  assert.equal(color.nextState.currentPlayer, 2);
  assert.deepEqual(color.respotBallIds, [26]);
  assert.equal(color.breakAfterShot, 7);

  const endgame = createInitialSnookerMatchState('P1', 'P2', 'zh');
  endgame.snooker = {
    targetPhase: 'endgame',
    endgameNextColorId: 21,
    scores: { 1: 0, 2: 0 },
    currentBreak: 0,
  };
  const yellow = evaluateSnookerShot(
    endgame,
    snookerBallsPocketed([21]),
    snookerBlast([21], 21, [21], true)
  );
  assert.equal(yellow.isFoul, false);
  assert.equal(yellow.nextState.snooker?.scores[1], 2);
  assert.equal(yellow.nextState.currentPlayer, 2);
  assert.deepEqual(yellow.respotBallIds, [], 'endgame colors stay down once legally potted');
  assert.equal(yellow.breakAfterShot, 2);
});

check('snooker: potting multiple reds in one shot adds one point per red', () => {
  const state = createInitialSnookerMatchState('P1', 'P2', 'zh');
  state.snooker!.scores = { 1: 10, 2: 20 };
  state.snooker!.currentBreak = 3;
  const telemetry = createEmptyShotTelemetry();
  telemetry.pocketedBallIds = [1, 2, 3];
  telemetry.firstContactBallId = 1;
  telemetry.realCueFirstContactBallId = 1;
  telemetry.cushionHitAfterContact = true;
  const result = evaluateSnookerShot(state, snookerBallsPocketed([1, 2, 3]), telemetry);
  assert.equal(result.isFoul, false, 'three legal reds are not a foul');
  assert.equal(result.legallyPocketedOwnCount, 3);
  assert.equal(result.nextState.snooker?.scores[1], 13, 'shooter gains 3 points');
  assert.equal(result.nextState.snooker?.scores[2], 20, 'opponent score is untouched');
  assert.equal(result.nextState.snooker?.currentBreak, 6, 'all three reds join the break');
  assert.equal(result.nextState.snooker?.targetPhase, 'color');
  assert.equal(result.nextState.currentPlayer, 1, 'shooter keeps the table');
});

check('8-ball: Vera first-contact exemption needs the other linked ball to be a legal target', () => {
  const firstContact = (firstHit: number): ShotTelemetry => {
    const telemetry = createEmptyShotTelemetry();
    telemetry.pocketedBallIds = [];
    telemetry.firstContactBallId = firstHit;
    telemetry.realCueFirstContactBallId = firstHit;
    telemetry.cushionHitAfterContact = true;
    return telemetry;
  };
  const groupBalls = () => [
    makeBall(0, 'cue', 100, 100),
    makeBall(1, 'solid', 300, 200),
    makeBall(8, 'eight', 450, 200),
    makeBall(9, 'stripe', 500, 200),
    makeBall(10, 'stripe', 550, 200),
  ];
  const solidState = tableState('assigned', 'solid');
  const wrongHit = firstContact(9);

  const withoutLink = evaluateShot(solidState, groupBalls(), wrongHit);
  assert.equal(withoutLink.isFoul, true);
  assert.equal(withoutLink.nextState.lastFoul, 'wrong_first_contact');

  const legalPartner = evaluateShot(solidState, groupBalls(), wrongHit, 'zh', {
    weaverLink: { owner: 1, firstBallId: 9, secondBallId: 1 },
  });
  assert.equal(legalPartner.isFoul, false, 'wrong stripe first is waived when its solid partner is legal');
  assert.equal(legalPartner.nextState.lastFoul, null);
  assert.equal(legalPartner.nextState.currentPlayer, 2);
  assert.equal(legalPartner.nextState.players[1].foulsCommitted, 0);

  const illegalPartner = evaluateShot(solidState, groupBalls(), wrongHit, 'zh', {
    weaverLink: { owner: 1, firstBallId: 9, secondBallId: 10 },
  });
  assert.equal(illegalPartner.isFoul, true, 'another wrong-colour partner gives no exemption');
  assert.equal(illegalPartner.nextState.lastFoul, 'wrong_first_contact');

  const unrelatedLink = evaluateShot(solidState, groupBalls(), wrongHit, 'zh', {
    weaverLink: { owner: 1, firstBallId: 1, secondBallId: 10 },
  });
  assert.equal(unrelatedLink.isFoul, true, 'a link not involved in the first hit gives no exemption');

  const foreignLink = evaluateShot(solidState, groupBalls(), wrongHit, 'zh', {
    weaverLink: { owner: 2, firstBallId: 9, secondBallId: 1 },
  });
  assert.equal(foreignLink.isFoul, true, 'another player cannot lend a link for the exemption');

  const noRail = firstContact(9);
  noRail.cushionHitAfterContact = false;
  const noRailResult = evaluateShot(solidState, groupBalls(), noRail, 'zh', {
    weaverLink: { owner: 1, firstBallId: 9, secondBallId: 1 },
  });
  assert.equal(noRailResult.isFoul, true, 'only wrong-first-contact is waived');
  assert.equal(noRailResult.nextState.lastFoul, 'no_rail_after_contact');

  const openState = tableState('open');
  const openHitEight = firstContact(8);
  assert.equal(evaluateShot(openState, groupBalls(), openHitEight).isFoul, true);
  const openLegalPartner = evaluateShot(openState, groupBalls(), openHitEight, 'zh', {
    weaverLink: { owner: 1, firstBallId: 8, secondBallId: 9 },
  });
  assert.equal(openLegalPartner.isFoul, false, 'hitting the linked 8 first is waived while its partner is legal');

  const breakState = tableState('open', null, true);
  assert.equal(evaluateShot(breakState, groupBalls(), openHitEight).isFoul, true);
  const breakLegalPartner = evaluateShot(breakState, groupBalls(), openHitEight, 'zh', {
    weaverLink: { owner: 1, firstBallId: 8, secondBallId: 9 },
  });
  assert.equal(breakLegalPartner.isFoul, false, 'the same linked first-contact rule applies on the break');

  const onEightBalls = [
    makeBall(0, 'cue', 100, 100),
    ...Array.from({ length: 7 }, (_, index) => ({
      ...makeBall(index + 1, 'solid', 300 + index * 25, 100),
      pocketed: true,
    })),
    makeBall(8, 'eight', 450, 200),
    makeBall(9, 'stripe', 500, 200),
    makeBall(10, 'stripe', 550, 200),
  ];
  const onEight = evaluateShot(solidState, onEightBalls, firstContact(9), 'zh', {
    weaverLink: { owner: 1, firstBallId: 9, secondBallId: 8 },
  });
  assert.equal(onEight.isFoul, false, 'when on the 8, the linked 8 is the legal partner');
  const onEightIllegalPartner = evaluateShot(solidState, onEightBalls, firstContact(9), 'zh', {
    weaverLink: { owner: 1, firstBallId: 9, secondBallId: 10 },
  });
  assert.equal(onEightIllegalPartner.isFoul, true, 'when on the 8, a stripe partner is not legal');
});

check('snooker: Vera first-contact exemption follows the current target and keeps other fouls', () => {
  const firstContact = (firstHit: number): ShotTelemetry => {
    const telemetry = createEmptyShotTelemetry();
    telemetry.firstContactBallId = firstHit;
    telemetry.realCueFirstContactBallId = firstHit;
    telemetry.cushionHitAfterContact = true;
    return telemetry;
  };
  const redState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  const redHitBlack = firstContact(26);
  const redNormal = evaluateSnookerShot(redState, createSnookerRack(), redHitBlack);
  assert.equal(redNormal.isFoul, true);
  assert.equal(redNormal.nextState.snooker?.scores[2], 7);
  const redExempt = evaluateSnookerShot(redState, createSnookerRack(), redHitBlack, 'zh', {
    weaverLink: { owner: 1, firstBallId: 26, secondBallId: 1 },
  });
  assert.equal(redExempt.isFoul, false, 'a black-first hit is waived when the other linked ball is a red');
  assert.equal(redExempt.nextState.players[1].foulsCommitted, 0);
  assert.equal(redExempt.nextState.snooker?.scores[2], 0);
  const redIllegalPartner = evaluateSnookerShot(redState, createSnookerRack(), redHitBlack, 'zh', {
    weaverLink: { owner: 1, firstBallId: 26, secondBallId: 25 },
  });
  assert.equal(redIllegalPartner.isFoul, true, 'when on reds, a linked colour is not a legal partner');
  assert.equal(redIllegalPartner.nextState.snooker?.scores[2], 7);

  const colorState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  colorState.snooker!.targetPhase = 'color';
  const colorHitRed = firstContact(5);
  const colorNormal = evaluateSnookerShot(colorState, createSnookerRack(), colorHitRed);
  assert.equal(colorNormal.isFoul, true);
  assert.equal(colorNormal.nextState.snooker?.scores[2], 4);
  const colorExempt = evaluateSnookerShot(colorState, createSnookerRack(), colorHitRed, 'zh', {
    weaverLink: { owner: 1, firstBallId: 5, secondBallId: 26 },
  });
  assert.equal(colorExempt.isFoul, false, 'a red-first hit is waived when the other linked ball is a colour');
  assert.equal(colorExempt.nextState.snooker?.scores[2], 0);
  const colorIllegalPartner = evaluateSnookerShot(colorState, createSnookerRack(), colorHitRed, 'zh', {
    weaverLink: { owner: 1, firstBallId: 5, secondBallId: 4 },
  });
  assert.equal(colorIllegalPartner.isFoul, true, 'when on a colour, a linked red is not a legal partner');
  assert.equal(colorIllegalPartner.nextState.snooker?.scores[2], 4);

  const colorPottedRed = firstContact(5);
  colorPottedRed.pocketedBallIds = [5];
  const colorPottedBalls = snookerBallsPocketed([5]);
  const colorPotted = evaluateSnookerShot(colorState, colorPottedBalls, colorPottedRed, 'zh', {
    weaverLink: { owner: 1, firstBallId: 5, secondBallId: 26 },
  });
  assert.equal(colorPotted.isFoul, true, 'potting a red on a colour shot stays a separate foul');
  assert.equal(colorPotted.nextState.players[1].foulsCommitted, 1);

  const endgameState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  endgameState.snooker = {
    targetPhase: 'endgame',
    endgameNextColorId: 21,
    scores: { 1: 0, 2: 0 },
    currentBreak: 0,
  };
  const endgameHitBlack = firstContact(26);
  const endgameNormal = evaluateSnookerShot(endgameState, createSnookerRack(), endgameHitBlack);
  assert.equal(endgameNormal.isFoul, true);
  const endgameExempt = evaluateSnookerShot(endgameState, createSnookerRack(), endgameHitBlack, 'zh', {
    weaverLink: { owner: 1, firstBallId: 26, secondBallId: 21 },
  });
  assert.equal(endgameExempt.isFoul, false, 'in the colour clearance, yellow is legal for a linked black first hit');
  const endgameIllegalPartner = evaluateSnookerShot(
    endgameState,
    createSnookerRack(),
    endgameHitBlack,
    'zh',
    { weaverLink: { owner: 1, firstBallId: 26, secondBallId: 22 } }
  );
  assert.equal(endgameIllegalPartner.isFoul, true, 'only the exact next clearance colour is a legal partner');
});

check('8-ball: Rudeus Triple Split ignores scratch and wrong first contact only on the skill shot', () => {
  const ballsForScratch = [makeBall(0, 'cue', 100, 100), makeBall(1, 'solid', 300, 200)];
  ballsForScratch[0].pocketed = true;
  const scratchTelemetry = createEmptyShotTelemetry();
  scratchTelemetry.pocketedBallIds = [0];
  scratchTelemetry.firstContactBallId = 1;
  scratchTelemetry.realCueFirstContactBallId = 1;
  scratchTelemetry.cushionHitAfterContact = true;
  const normalScratch = evaluateShot(
    tableState('assigned', 'solid'),
    ballsForScratch,
    scratchTelemetry
  );
  assert.equal(normalScratch.isFoul, true);
  assert.equal(normalScratch.nextState.lastFoul, 'scratch');

  const cloneScratch = evaluateShot(
    tableState('assigned', 'solid'),
    ballsForScratch,
    scratchTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(cloneScratch.isFoul, false, 'skill-shot scratch is forgiven');
  assert.equal(cloneScratch.nextState.phase, 'aiming');
  assert.equal(cloneScratch.nextState.lastFoul, null);
  assert.equal(cloneScratch.nextState.players[1].foulsCommitted, 0);

  const ballsForWrongHit = [
    makeBall(0, 'cue', 100, 100),
    { ...makeBall(1, 'solid', 300, 200), pocketed: true },
    makeBall(9, 'stripe', 500, 200),
  ];
  const wrongTelemetry = createEmptyShotTelemetry();
  wrongTelemetry.pocketedBallIds = [1];
  wrongTelemetry.firstContactBallId = 9;
  wrongTelemetry.realCueFirstContactBallId = 9;
  wrongTelemetry.cushionHitAfterContact = true;
  const normalWrong = evaluateShot(
    tableState('assigned', 'solid'),
    ballsForWrongHit,
    wrongTelemetry
  );
  assert.equal(normalWrong.isFoul, true);
  assert.equal(normalWrong.nextState.lastFoul, 'wrong_first_contact');

  const cloneWrong = evaluateShot(
    tableState('assigned', 'solid'),
    ballsForWrongHit,
    wrongTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(cloneWrong.isFoul, false, 'wrong first contact is forgiven');
  assert.equal(cloneWrong.nextState.currentPlayer, 1, 'a legally potted own ball keeps the turn');
  assert.equal(cloneWrong.nextState.players[1].foulsCommitted, 0);
  assert.equal(cloneWrong.legallyPocketedOwnCount, 1);

  const openBalls = [
    makeBall(0, 'cue', 100, 100),
    { ...makeBall(1, 'solid', 300, 200), pocketed: true },
  ];
  const openTelemetry = createEmptyShotTelemetry();
  openTelemetry.pocketedBallIds = [1];
  openTelemetry.firstContactBallId = 8;
  openTelemetry.realCueFirstContactBallId = 8;
  openTelemetry.cushionHitAfterContact = true;
  const openWrong = evaluateShot(tableState('open'), openBalls, openTelemetry);
  assert.equal(openWrong.isFoul, true, 'hitting the 8 first on an open table is still a foul normally');
  const openClone = evaluateShot(tableState('open'), openBalls, openTelemetry, 'zh', {
    rudeusSkillActive: true,
  });
  assert.equal(openClone.isFoul, false);
  assert.equal(openClone.nextState.players[1].group, 'solid');

  const missTelemetry = createEmptyShotTelemetry();
  const miss = evaluateShot(
    tableState('assigned', 'solid'),
    [makeBall(0, 'cue', 100, 100), makeBall(1, 'solid', 300, 200)],
    missTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(miss.isFoul, true, 'missing every ball is still a foul');
  assert.equal(miss.nextState.lastFoul, 'no_hit');
});

check('snooker: Rudeus Triple Split ignores scratch and wrong first contact without waiving wrong-color fouls', () => {
  const scratchState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  const scratchTelemetry = createEmptyShotTelemetry();
  scratchTelemetry.pocketedBallIds = [0, 1];
  scratchTelemetry.firstContactBallId = 1;
  scratchTelemetry.realCueFirstContactBallId = 1;
  scratchTelemetry.cushionHitAfterContact = true;
  const normalScratch = evaluateSnookerShot(
    scratchState,
    snookerBallsPocketed([0, 1]),
    scratchTelemetry
  );
  assert.equal(normalScratch.isFoul, true);
  assert.equal(normalScratch.nextState.snooker?.scores[2], 4);
  const cloneScratch = evaluateSnookerShot(
    scratchState,
    snookerBallsPocketed([0, 1]),
    scratchTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(cloneScratch.isFoul, false, 'skill-shot scratch is forgiven');
  assert.equal(cloneScratch.nextState.snooker?.scores[1], 1);
  assert.equal(cloneScratch.nextState.snooker?.scores[2], 0);
  assert.equal(cloneScratch.nextState.players[1].foulsCommitted, 0);
  assert.equal(cloneScratch.nextState.currentPlayer, 1);
  assert.equal(cloneScratch.nextState.snooker?.targetPhase, 'color');

  const redWrongTelemetry = createEmptyShotTelemetry();
  redWrongTelemetry.pocketedBallIds = [1];
  redWrongTelemetry.firstContactBallId = 26;
  redWrongTelemetry.realCueFirstContactBallId = 26;
  redWrongTelemetry.cushionHitAfterContact = true;
  const redWrong = evaluateSnookerShot(
    scratchState,
    snookerBallsPocketed([1]),
    redWrongTelemetry
  );
  assert.equal(redWrong.isFoul, true);
  assert.equal(redWrong.nextState.snooker?.scores[2], 7);
  const redClone = evaluateSnookerShot(
    scratchState,
    snookerBallsPocketed([1]),
    redWrongTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(redClone.isFoul, false);
  assert.equal(redClone.nextState.snooker?.scores[1], 1);
  assert.equal(redClone.nextState.currentPlayer, 1);

  const colorState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  colorState.snooker!.targetPhase = 'color';
  const colorWrongTelemetry = createEmptyShotTelemetry();
  colorWrongTelemetry.pocketedBallIds = [26];
  colorWrongTelemetry.firstContactBallId = 5;
  colorWrongTelemetry.realCueFirstContactBallId = 5;
  colorWrongTelemetry.cushionHitAfterContact = true;
  const colorClone = evaluateSnookerShot(
    colorState,
    snookerBallsPocketed([26]),
    colorWrongTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(colorClone.isFoul, false);
  assert.equal(colorClone.nextState.snooker?.scores[1], 7);
  assert.equal(colorClone.nextState.snooker?.targetPhase, 'red');

  const endgameState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  endgameState.snooker = {
    targetPhase: 'endgame',
    endgameNextColorId: 21,
    scores: { 1: 0, 2: 0 },
    currentBreak: 0,
  };
  const endgameTelemetry = createEmptyShotTelemetry();
  endgameTelemetry.pocketedBallIds = [21];
  endgameTelemetry.firstContactBallId = 26;
  endgameTelemetry.realCueFirstContactBallId = 26;
  endgameTelemetry.cushionHitAfterContact = true;
  const endgameClone = evaluateSnookerShot(
    endgameState,
    snookerBallsPocketed([21]),
    endgameTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(endgameClone.isFoul, false);
  assert.equal(endgameClone.nextState.snooker?.scores[1], 2);
  assert.equal(endgameClone.nextState.snooker?.endgameNextColorId, 22);

  const wrongColorTelemetry = createEmptyShotTelemetry();
  wrongColorTelemetry.pocketedBallIds = [26];
  wrongColorTelemetry.firstContactBallId = 21;
  wrongColorTelemetry.realCueFirstContactBallId = 21;
  wrongColorTelemetry.cushionHitAfterContact = true;
  const wrongColor = evaluateSnookerShot(
    endgameState,
    snookerBallsPocketed([26]),
    wrongColorTelemetry,
    'zh',
    { rudeusSkillActive: true }
  );
  assert.equal(
    wrongColor.isFoul,
    true,
    'Triple Split does not waive the separate foul for potting the wrong colour'
  );
  assert.equal(wrongColor.nextState.snooker?.scores[2], 7);
});

console.log(`\nRule checks passed: ${passed}`);
