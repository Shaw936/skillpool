import assert from 'node:assert/strict';
import { TABLE_GEOMETRY } from '../src/config/gameConfig';
import { createEmptyShotTelemetry, stepPhysics } from '../src/engine/physics';
import { createInitialMatchState, evaluateShot } from '../src/rules/eightBallRules';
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

console.log(`\nRule checks passed: ${passed}`);
