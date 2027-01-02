import assert from 'node:assert/strict';
import { soundEngine } from '../src/audio/soundEngine';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import { createEmptyShotTelemetry, stepPhysics } from '../src/engine/physics';
import { createInitialMatchState, evaluateShot } from '../src/rules/eightBallRules';
import {
  createInitialSnookerMatchState,
  createSnookerRack,
  evaluateSnookerShot,
} from '../src/rules/snookerRules';
import {
  createShotHighlightTracker,
  didScoredBallBank,
  emitShotHighlight,
  getLegallyScoredBallIds,
  isShotHighlight,
  resetShotHighlightTracker,
  settleShotHighlights,
  syncShotHighlights,
  type SettleShotHighlightInput,
  type ShotHighlightDetail,
  type ShotHighlightTelemetry,
} from '../src/shotHighlights';
import type { Ball, BallGroup, CushionCollisionEvent } from '../src/types/game';

function makeBall(
  id: number,
  group: BallGroup,
  x = 500,
  y = 250,
  pocketed = false
): Ball {
  return {
    id,
    group,
    x,
    y,
    vx: 0,
    vy: 0,
    pocketed,
    sinkProgress: pocketed ? 1 : 0,
    rollPhase: 0,
    rollAngle: 0,
  };
}

function telemetry(
  pocketed: number[] = [],
  cushionBallIds: number[] = []
): ShotHighlightTelemetry {
  return {
    pocketedBallIds: pocketed,
    cushionCollisions: cushionBallIds.map((ballId) => ({
      ballId,
      segmentId: 'top-left-rail',
      isJaw: false,
    })),
  };
}

function settleInput(
  overrides: Partial<SettleShotHighlightInput> = {}
): SettleShotHighlightInput {
  return {
    gameKey: 'match-1',
    settlementKey: 'shot-1',
    shooterId: 1,
    isFoul: false,
    isGameOver: false,
    scoredCount: 0,
    scoredBallIds: [],
    telemetry: telemetry(),
    ...overrides,
  };
}

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

let nextSettlement = 0;
function score(
  tracker: ReturnType<typeof createShotHighlightTracker>,
  overrides: Partial<SettleShotHighlightInput> = {}
) {
  return settleShotHighlights(
    tracker,
    settleInput({
      settlementKey: `shot-${++nextSettlement}`,
      ...overrides,
    })
  );
}

check('ordinary first single pot is not a highlight', () => {
  const result = settleShotHighlights(
    createShotHighlightTracker('match-1'),
    settleInput({
      settlementKey: 'first-pot',
      scoredCount: 1,
      scoredBallIds: [1],
      telemetry: telemetry([1]),
    })
  );
  assert.deepEqual(result.detail, {
    bank: false,
    pots: 1,
    combo: 1,
    finish: false,
  });
  assert.equal(result.isHighlight, false);
  assert.equal(result.duplicate, false);
  assert.equal(isShotHighlight(result.detail), false);
});

check('bank requires the scored target itself to hit a real rail before being pocketed', () => {
  assert.equal(
    didScoredBallBank([1], telemetry([1], [1])),
    true
  );
  assert.equal(
    didScoredBallBank([1], telemetry([1], [0])),
    false,
    'cue-ball cushion contact is not a bank'
  );
  assert.equal(
    didScoredBallBank([1], telemetry([1, 2], [2])),
    false,
    'another object ball hitting a cushion is not the scored target banking'
  );
  assert.equal(
    didScoredBallBank([1], {
      pocketedBallIds: [1],
      cushionCollisions: [
        { ballId: 1, isJaw: true, segmentId: 'jaw-tl-top' },
        { ballId: 1, isJaw: false, segmentId: 'frost-seal-0' },
      ],
    }),
    false,
    'pocket jaws and the temporary frost barrier are not real cushions'
  );
  assert.equal(
    didScoredBallBank([1], {
      pocketedBallIds: [],
      cushionCollisions: [{ ballId: 1, segmentId: 'top-left-rail', isJaw: false }],
    }),
    false,
    'a cushion hit alone is not a banked pot'
  );
  assert.equal(
    didScoredBallBank([1], {
      pocketedBallIds: [1],
      cushionCollisions: [{ ballId: 1, segmentId: 'top-left-rail', isJaw: false }],
      rezeBurnedBallIds: [1],
    }),
    false,
    'a ball incinerated instead of pocketed is not a banked pot'
  );
  const result = settleShotHighlights(
    createShotHighlightTracker('match-1'),
    settleInput({
      settlementKey: 'bank-1',
      scoredCount: 1,
      scoredBallIds: [1],
      telemetry: telemetry([1], [1]),
    })
  );
  assert.deepEqual(result.detail, {
    bank: true,
    pots: 1,
    combo: 1,
    finish: false,
  });
  assert.equal(result.isHighlight, true);
});

check('multi-ball pots and consecutive scoring shots build combo', () => {
  let result = score(createShotHighlightTracker('match-1'), {
    settlementKey: 'multi-1',
    scoredCount: 2,
    scoredBallIds: [1, 2],
    telemetry: telemetry([1, 2]),
  });
  assert.deepEqual(result.detail, {
    bank: false,
    pots: 2,
    combo: 1,
    finish: false,
  });
  assert.equal(result.isHighlight, true);

  result = score(result.tracker, {
    settlementKey: 'combo-2',
    scoredCount: 1,
    scoredBallIds: [3],
    telemetry: telemetry([3]),
  });
  assert.equal(result.detail?.pots, 1);
  assert.equal(result.detail?.combo, 2);
  assert.equal(result.isHighlight, true);

  result = score(result.tracker, {
    settlementKey: 'combo-3',
    scoredCount: 3,
    scoredBallIds: [4, 5, 6],
    telemetry: telemetry([4, 5, 6]),
  });
  assert.equal(result.detail?.pots, 3);
  assert.equal(result.detail?.combo, 3);
});

check('a miss, foul, or different scorer breaks the combo', () => {
  let result = score(createShotHighlightTracker('match-1'), {
    settlementKey: 'break-1',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  assert.equal(result.detail?.combo, 1);

  result = score(result.tracker, {
    settlementKey: 'break-miss',
    scoredCount: 0,
  });
  assert.deepEqual(result.detail, { bank: false, pots: 0, combo: 0, finish: false });
  assert.equal(result.isHighlight, false);

  result = score(result.tracker, {
    settlementKey: 'break-restart',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  assert.equal(result.detail?.combo, 1);

  result = score(result.tracker, {
    settlementKey: 'break-other',
    shooterId: 2,
    scoredCount: 1,
    scoredBallIds: [9],
    telemetry: telemetry([9]),
  });
  assert.equal(result.detail?.combo, 1);

  result = score(result.tracker, {
    settlementKey: 'break-p2-combo',
    shooterId: 2,
    scoredCount: 1,
    scoredBallIds: [10],
    telemetry: telemetry([10]),
  });
  assert.equal(result.detail?.combo, 2);

  result = score(result.tracker, {
    settlementKey: 'break-p1-returns',
    shooterId: 1,
    scoredCount: 1,
    scoredBallIds: [2],
    telemetry: telemetry([2]),
  });
  assert.equal(result.detail?.combo, 1, 'a player cannot continue a chain after the other player scored');

  result = score(result.tracker, {
    settlementKey: 'break-foul',
    isFoul: true,
    scoredCount: 2,
    scoredBallIds: [2, 3],
    telemetry: telemetry([2, 3], [2]),
  });
  assert.deepEqual(result.detail, { bank: false, pots: 0, combo: 0, finish: false });
  assert.equal(result.isHighlight, false);
});

check('the same settlement is never celebrated twice', () => {
  let result = score(createShotHighlightTracker('match-1'), {
    settlementKey: 'duplicate-shot',
    scoredCount: 2,
    scoredBallIds: [1, 2],
    telemetry: telemetry([1, 2]),
  });
  assert.equal(result.detail?.combo, 1);
  const trackerAfterFirst = result.tracker;

  const duplicate = score(result.tracker, {
    settlementKey: 'duplicate-shot',
    scoredCount: 2,
    scoredBallIds: [1, 2],
    telemetry: telemetry([1, 2]),
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.isHighlight, false);
  assert.equal(duplicate.detail, null);
  assert.equal(duplicate.tracker, trackerAfterFirst, 'duplicate must not advance combo');

  result = score(duplicate.tracker, {
    settlementKey: 'after-duplicate',
    scoredCount: 1,
    scoredBallIds: [3],
    telemetry: telemetry([3]),
  });
  assert.equal(result.detail?.combo, 2);
});

check('a new match resets combo and duplicate tracking', () => {
  let result = score(createShotHighlightTracker('match-1'), {
    gameKey: 'match-1',
    settlementKey: 'carry-1',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  result = score(result.tracker, {
    gameKey: 'match-1',
    settlementKey: 'carry-2',
    scoredCount: 1,
    scoredBallIds: [2],
    telemetry: telemetry([2]),
  });
  assert.equal(result.detail?.combo, 2);

  const reset = resetShotHighlightTracker('match-2');
  assert.equal(reset.combo, 0);
  assert.equal(reset.comboPlayer, null);
  assert.equal(reset.lastSettlementKey, null);

  result = score(reset, {
    gameKey: 'match-2',
    settlementKey: 'carry-2',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  assert.equal(result.duplicate, false);
  assert.equal(result.detail?.combo, 1, 'same key in a new game is a new shot');

  const directReset = score(result.tracker, {
    gameKey: 'match-3',
    settlementKey: 'carry-2',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  assert.equal(directReset.detail?.combo, 1, 'a changed gameKey resets even without calling reset');
});

check('a normal game-ending scoring shot keeps bank/pots/combo and sets finish', () => {
  let result = score(createShotHighlightTracker('match-1'), {
    settlementKey: 'finish-1',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  result = score(result.tracker, {
    settlementKey: 'finish-2',
    scoredCount: 1,
    scoredBallIds: [8],
    telemetry: telemetry([8], [8]),
    isGameOver: true,
  });
  assert.deepEqual(result.detail, {
    bank: true,
    pots: 1,
    combo: 2,
    finish: true,
  });
  assert.equal(result.isHighlight, true);
  assert.equal(result.tracker.combo, 0);
  assert.equal(result.tracker.comboPlayer, null);
});

check('a foul loss sends finish only and cannot celebrate bank/pots/combo', () => {
  let result = score(createShotHighlightTracker('match-1'), {
    settlementKey: 'foul-1',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  result = score(result.tracker, {
    settlementKey: 'foul-loss',
    isFoul: true,
    isGameOver: true,
    scoredCount: 2,
    scoredBallIds: [2, 3],
    telemetry: telemetry([2, 3], [2, 3]),
  });
  assert.deepEqual(result.detail, {
    bank: false,
    pots: 0,
    combo: 0,
    finish: true,
  });
  assert.equal(result.isHighlight, true);
  assert.equal(result.tracker.combo, 0);
  assert.equal(result.tracker.comboPlayer, null);
});

check('online sync mirrors combo, ignores repeated snapshots, and resets across games', () => {
  let local = createShotHighlightTracker('room-1');
  let remote = createShotHighlightTracker('room-1');

  let localResult = score(local, {
    gameKey: 'room-1',
    settlementKey: 'net-1',
    scoredCount: 1,
    scoredBallIds: [1],
    telemetry: telemetry([1]),
  });
  local = localResult.tracker;
  assert.ok(localResult.detail);
  let synced = syncShotHighlights(remote, {
    gameKey: 'room-1',
    settlementKey: 'net-1',
    shooterId: 1,
    detail: localResult.detail,
  });
  assert.equal(synced.accepted, true);
  assert.equal(synced.isHighlight, false);
  remote = synced.tracker;
  assert.equal(remote.comboPlayer, 1);
  assert.equal(remote.combo, 1);

  const repeated = syncShotHighlights(remote, {
    gameKey: 'room-1',
    settlementKey: 'net-1',
    shooterId: 1,
    detail: localResult.detail,
  });
  assert.equal(repeated.accepted, false);
  assert.equal(repeated.isHighlight, false);
  assert.equal(repeated.tracker.combo, 1);

  localResult = score(local, {
    gameKey: 'room-1',
    settlementKey: 'net-2',
    scoredCount: 1,
    scoredBallIds: [2],
    telemetry: telemetry([2], [2]),
  });
  local = localResult.tracker;
  assert.ok(localResult.detail);
  synced = syncShotHighlights(remote, {
    gameKey: 'room-1',
    settlementKey: 'net-2',
    shooterId: 1,
    detail: localResult.detail,
  });
  assert.equal(synced.accepted, true);
  assert.equal(synced.isHighlight, true);
  assert.equal(synced.tracker.combo, 2);
  remote = synced.tracker;

  localResult = score(local, {
    gameKey: 'room-1',
    settlementKey: 'net-miss',
    scoredCount: 0,
  });
  local = localResult.tracker;
  assert.ok(localResult.detail);
  synced = syncShotHighlights(remote, {
    gameKey: 'room-1',
    settlementKey: 'net-miss',
    shooterId: 1,
    detail: localResult.detail,
  });
  assert.equal(synced.accepted, true);
  assert.equal(synced.isHighlight, false);
  assert.equal(synced.tracker.combo, 0);
  assert.equal(synced.tracker.comboPlayer, null);
  remote = synced.tracker;

  const newGameDetail: ShotHighlightDetail = {
    bank: false,
    pots: 1,
    combo: 1,
    finish: false,
  };
  synced = syncShotHighlights(remote, {
    gameKey: 'room-2',
    settlementKey: 'net-miss',
    shooterId: 2,
    detail: newGameDetail,
  });
  assert.equal(synced.accepted, true, 'same key in a new online game is accepted');
  assert.equal(synced.tracker.gameKey, 'room-2');
  assert.equal(synced.tracker.comboPlayer, 2);
  assert.equal(synced.tracker.combo, 1);
});

check('real physics records the object-ball cushion hit consumed by bank detection', () => {
  const balls = [
    makeBall(0, 'cue', 820, 250),
    makeBall(1, 'solid', 880, 250),
  ];
  balls[0].vx = 1000;
  const record = createEmptyShotTelemetry();
  let stopped = false;
  for (let frame = 0; frame < 600 && !stopped; frame++) {
    const step = stepPhysics(
      balls,
      1 / 60,
      record,
      TABLE_GEOMETRY,
      0,
      () => 0.5,
      null,
      false
    );
    stopped = step.allBallsStopped;
  }
  assert.equal(stopped, true, 'test shot should come to rest');
  assert.ok(
    record.cushionCollisions.some((hit) => hit.ballId === 1 && !hit.isJaw),
    'object ball must be the recorded ballId for a main-rail collision'
  );
  const bankedRecord: ShotHighlightTelemetry = {
    pocketedBallIds: [1],
    cushionCollisions: record.cushionCollisions,
  };
  assert.equal(didScoredBallBank([1], bankedRecord), true);
  assert.equal(didScoredBallBank([2], bankedRecord), false);
});

check('8-ball assigned shot only attributes bank to legally scored own-group balls', () => {
  const state = createInitialMatchState('P1', 'P2', 'zh');
  state.isBreakShot = false;
  state.tableState = 'assigned';
  state.players[1].group = 'solid';
  state.players[2].group = 'stripe';
  const balls = [
    makeBall(0, 'cue', 300, 250),
    makeBall(1, 'solid', 500, 250, true),
    makeBall(2, 'solid', 520, 250),
    makeBall(8, 'eight', 750, 250),
    makeBall(9, 'stripe', 600, 250, true),
    makeBall(10, 'stripe', 620, 250),
  ];
  const record = createEmptyShotTelemetry();
  record.firstContactBallId = 1;
  record.realCueFirstContactBallId = 1;
  record.pocketedBallIds = [1, 9];
  record.cushionHitAfterContact = true;
  record.cushionCollisions = [
    {
      ballId: 1,
      segmentId: 'top-left-rail',
      isJaw: false,
      impactSpeed: 320,
      point: { x: 100, y: 0 },
    },
    {
      ballId: 9,
      segmentId: 'top-left-rail',
      isJaw: false,
      impactSpeed: 320,
      point: { x: 100, y: 0 },
    },
  ];
  const evaluation = evaluateShot(state, balls, record);
  assert.equal(evaluation.isFoul, false);
  assert.equal(evaluation.legallyPocketedOwnCount, 1);
  const ids = getLegallyScoredBallIds({
    ruleMode: 'eight_ball',
    before: state,
    after: evaluation.nextState,
    balls,
    telemetry: record,
    isFoul: evaluation.isFoul,
    scoredCount: evaluation.legallyPocketedOwnCount,
  });
  assert.deepEqual(ids, [1]);
  assert.equal(didScoredBallBank(ids, record), true);

  const opponentOnlyBanked: ShotHighlightTelemetry = {
    pocketedBallIds: record.pocketedBallIds,
    cushionCollisions: record.cushionCollisions.filter((hit) => hit.ballId === 9),
  };
  assert.equal(
    didScoredBallBank(ids, opponentOnlyBanked),
    false,
    'an opponent ball banking while the legal own ball drops directly is not a bank'
  );
});

check('8-ball open-table shot uses the locked group for its legal scored IDs', () => {
  const state = createInitialMatchState('P1', 'P2', 'zh');
  state.isBreakShot = false;
  state.tableState = 'open';
  const balls = [
    makeBall(0, 'cue', 300, 250),
    makeBall(1, 'solid', 500, 250, true),
    makeBall(2, 'solid', 520, 250),
    makeBall(8, 'eight', 750, 250),
    makeBall(9, 'stripe', 600, 250, true),
    makeBall(10, 'stripe', 620, 250),
  ];
  const record = createEmptyShotTelemetry();
  record.firstContactBallId = 1;
  record.realCueFirstContactBallId = 1;
  record.pocketedBallIds = [1, 9];
  record.cushionHitAfterContact = true;
  const evaluation = evaluateShot(state, balls, record);
  assert.equal(evaluation.isFoul, false);
  assert.equal(evaluation.nextState.tableState, 'assigned');
  assert.equal(evaluation.nextState.players[1].group, 'solid');
  assert.equal(evaluation.legallyPocketedOwnCount, 1);
  const ids = getLegallyScoredBallIds({
    ruleMode: 'eight_ball',
    before: state,
    after: evaluation.nextState,
    balls,
    telemetry: record,
    isFoul: evaluation.isFoul,
    scoredCount: evaluation.legallyPocketedOwnCount,
  });
  assert.deepEqual(ids, [1]);
});

check('8-ball legal game-winning eight-ball pot resolves to scored ID 8', () => {
  const state = createInitialMatchState('P1', 'P2', 'zh');
  state.isBreakShot = false;
  state.tableState = 'assigned';
  state.players[1].group = 'solid';
  state.players[2].group = 'stripe';
  const balls: Ball[] = [makeBall(0, 'cue', 300, 250)];
  for (let id = 1; id <= 7; id++) balls.push(makeBall(id, 'solid', 500 + id * 2, 250, true));
  balls.push(makeBall(8, 'eight', 750, 250, true));
  for (let id = 9; id <= 15; id++) balls.push(makeBall(id, 'stripe', 600 + id * 2, 300));
  const record = createEmptyShotTelemetry();
  record.firstContactBallId = 8;
  record.realCueFirstContactBallId = 8;
  record.pocketedBallIds = [8];
  record.cushionHitAfterContact = true;
  const evaluation = evaluateShot(state, balls, record);
  assert.equal(evaluation.isFoul, false);
  assert.equal(evaluation.nextState.phase, 'game_over');
  assert.equal(evaluation.nextState.winner, 1);
  assert.equal(evaluation.legallyPocketedOwnCount, 1);
  const ids = getLegallyScoredBallIds({
    ruleMode: 'eight_ball',
    before: state,
    after: evaluation.nextState,
    balls,
    telemetry: record,
    isFoul: evaluation.isFoul,
    scoredCount: evaluation.legallyPocketedOwnCount,
  });
  assert.deepEqual(ids, [8]);
});

check('snooker maps legal reds and Lawrence single-color score to exact target IDs', () => {
  const redState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  const redBalls = createSnookerRack();
  redBalls.find((ball) => ball.id === 1)!.pocketed = true;
  redBalls.find((ball) => ball.id === 2)!.pocketed = true;
  const redRecord = createEmptyShotTelemetry();
  redRecord.firstContactBallId = 1;
  redRecord.realCueFirstContactBallId = 1;
  redRecord.pocketedBallIds = [1, 2];
  redRecord.cushionHitAfterContact = true;
  const redEvaluation = evaluateSnookerShot(redState, redBalls, redRecord);
  assert.equal(redEvaluation.isFoul, false);
  assert.equal(redEvaluation.legallyPocketedOwnCount, 2);
  const redIds = getLegallyScoredBallIds({
    ruleMode: 'snooker',
    before: redState,
    after: redEvaluation.nextState,
    balls: redBalls,
    telemetry: redRecord,
    isFoul: redEvaluation.isFoul,
    scoredCount: redEvaluation.legallyPocketedOwnCount,
  });
  assert.deepEqual(redIds, [1, 2]);

  const colorState = createInitialSnookerMatchState('P1', 'P2', 'zh');
  colorState.snooker!.targetPhase = 'color';
  const colorBalls = createSnookerRack();
  colorBalls.find((ball) => ball.id === 21)!.pocketed = true;
  colorBalls.find((ball) => ball.id === 22)!.pocketed = true;
  const colorRecord = createEmptyShotTelemetry();
  colorRecord.firstContactBallId = 21;
  colorRecord.realCueFirstContactBallId = 21;
  colorRecord.pocketedBallIds = [21, 22];
  colorRecord.cushionHitAfterContact = true;
  const colorEvaluation = evaluateSnookerShot(
    colorState,
    colorBalls,
    colorRecord,
    'zh',
    { lawrenceSkillActive: true }
  );
  assert.equal(colorEvaluation.isFoul, false);
  assert.equal(colorEvaluation.legallyPocketedOwnCount, 1);
  const colorIds = getLegallyScoredBallIds({
    ruleMode: 'snooker',
    before: colorState,
    after: colorEvaluation.nextState,
    balls: colorBalls,
    telemetry: colorRecord,
    isFoul: colorEvaluation.isFoul,
    scoredCount: colorEvaluation.legallyPocketedOwnCount,
    lawrenceSkillActive: true,
  });
  assert.deepEqual(colorIds, [21], 'respotted extra colors must not contribute a bank');
});

class FakeAudioParam {
  values: number[] = [];
  setValueAtTime(value: number): void {
    this.values.push(value);
  }
  exponentialRampToValueAtTime(value: number): void {
    this.values.push(value);
  }
  linearRampToValueAtTime(value: number): void {
    this.values.push(value);
  }
}

class FakeAudioNode {
  connect(target: unknown): unknown {
    return target;
  }
}

class FakeGainNode extends FakeAudioNode {
  gain = new FakeAudioParam();
}

const startedOscillators: FakeOscillatorNode[] = [];
class FakeOscillatorNode extends FakeAudioNode {
  type = 'sine';
  frequency = new FakeAudioParam();
  start(): void {
    startedOscillators.push(this);
  }
  stop(): void {}
}

class FakeBufferSourceNode extends FakeAudioNode {
  buffer: unknown = null;
  playbackRate = new FakeAudioParam();
  start(): void {
    startedBufferSources.push(this);
  }
  stop(): void {}
}
const startedBufferSources: FakeBufferSourceNode[] = [];

class FakeBiquadFilterNode extends FakeAudioNode {
  type = 'lowpass';
  frequency = new FakeAudioParam();
  Q = new FakeAudioParam();
}

class FakeCompressorNode extends FakeAudioNode {
  threshold = new FakeAudioParam();
  knee = new FakeAudioParam();
  ratio = new FakeAudioParam();
  attack = new FakeAudioParam();
  release = new FakeAudioParam();
}

let audioContextsCreated = 0;
class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 48000;
  destination = new FakeAudioNode();
  constructor() {
    audioContextsCreated++;
  }
  createDynamicsCompressor(): FakeCompressorNode {
    return new FakeCompressorNode();
  }
  createStereoPanner() {
    return Object.assign(new FakeAudioNode(), { pan: new FakeAudioParam() });
  }
  createGain(): FakeGainNode {
    return new FakeGainNode();
  }
  createOscillator(): FakeOscillatorNode {
    return new FakeOscillatorNode();
  }
  createBiquadFilter(): FakeBiquadFilterNode {
    return new FakeBiquadFilterNode();
  }
  createBufferSource(): FakeBufferSourceNode {
    return new FakeBufferSourceNode();
  }
  createBuffer(_channels: number, length: number) {
    return {
      sampleRate: this.sampleRate,
      getChannelData: () => new Float32Array(length),
    };
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

class FakeCustomEvent<T> extends Event {
  detail: T;
  constructor(type: string, init?: { detail?: T }) {
    super(type);
    this.detail = init?.detail as T;
  }
}

const originalGlobals = globalThis as unknown as {
  window?: unknown;
  CustomEvent?: unknown;
};
const originalWindow = originalGlobals.window;
const originalCustomEvent = originalGlobals.CustomEvent;
const fakeWindow = Object.assign(new EventTarget(), {
  AudioContext: FakeAudioContext,
});
originalGlobals.window = fakeWindow;
originalGlobals.CustomEvent = FakeCustomEvent;

check('highlight notification dispatches the exact skillpool:highlight detail once', () => {
  const detail: ShotHighlightDetail = {
    bank: true,
    pots: 2,
    combo: 3,
    finish: false,
  };
  const received: ShotHighlightDetail[] = [];
  const listener = (event: Event) => {
    received.push((event as CustomEvent<ShotHighlightDetail>).detail);
  };
  fakeWindow.addEventListener('skillpool:highlight', listener);
  emitShotHighlight(detail);
  fakeWindow.removeEventListener('skillpool:highlight', listener);
  assert.equal(received.length, 1);
  assert.deepEqual(received[0], detail);
  assert.deepEqual(Object.keys(received[0]).sort(), ['bank', 'combo', 'finish', 'pots']);
});

check('highlight SFX shares mute/master gain, raises pitch with combo, and ends with a low heavy hit', () => {
  soundEngine.setMuted(true);
  audioContextsCreated = 0;
  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: false, pots: 1, combo: 2, finish: false });
  assert.equal(audioContextsCreated, 0, 'muted playback must not even create an AudioContext');
  assert.equal(startedOscillators.length, 0, 'muted playback must not schedule nodes');

  soundEngine.setMuted(false);
  assert.equal(audioContextsCreated, 1, 'unmuted playback should use the single shared context');

  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: false, pots: 1, combo: 1, finish: false });
  assert.equal(startedOscillators.length, 0, 'ordinary non-highlight detail must stay silent');

  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: false, pots: 1, combo: 2, finish: false });
  assert.ok(startedOscillators.length > 0, 'combo highlight should synthesize an impact');
  const lowComboPitch = startedOscillators[0].frequency.values[0];

  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: false, pots: 1, combo: 5, finish: false });
  assert.ok(startedOscillators.length > 0);
  const highComboPitch = startedOscillators[0].frequency.values[0];
  assert.ok(
    highComboPitch > lowComboPitch,
    `combo pitch should rise (combo 2=${lowComboPitch}, combo 5=${highComboPitch})`
  );

  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: true, pots: 1, combo: 1, finish: false });
  assert.ok(startedOscillators.length >= 2, 'bank adds a rail-knock layer');
  assert.ok(
    startedOscillators.some((osc) => osc.frequency.values[0] < 150),
    'bank layer uses a low woody knock'
  );

  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: false, pots: 0, combo: 0, finish: true });
  assert.ok(startedOscillators.length >= 2, 'finish layers a heavy terminal hit');
  assert.ok(
    startedOscillators.some((osc) => osc.frequency.values[0] <= 92),
    'finish starts with sub/low-frequency weight'
  );
  assert.ok(
    startedOscillators.some((osc) => Math.min(...osc.frequency.values) < 40),
    'finish drops into a low-frequency thump'
  );

  soundEngine.setMuted(true);
  startedOscillators.length = 0;
  soundEngine.playShotHighlight({ bank: true, pots: 3, combo: 6, finish: true });
  assert.equal(startedOscillators.length, 0, 'mute must silence the already-created context too');
});

check('result cues share mute and S / S+ add distinct layers', () => {
  soundEngine.setMuted(false);
  startedOscillators.length = 0;
  soundEngine.playHonorReveal(true);
  assert.ok(startedOscillators.length > 0);
  const counts = (['A', 'S', 'S+'] as const).map(grade => {
    startedOscillators.length = 0;
    soundEngine.playGradeReveal(grade);
    return startedOscillators.length;
  });
  assert.ok(counts[0] > 0 && counts[0] < counts[1] && counts[1] < counts[2]);
  soundEngine.setMuted(true);
  startedOscillators.length = 0;
  soundEngine.playGradeReveal('S+');
  soundEngine.playResultEntry('win');
  soundEngine.playHonorReveal(false);
  assert.equal(startedOscillators.length, 0);
});

check('Vera uses soft plucked-string buffers for connection and short elastic resonance', () => {
  soundEngine.setMuted(true);
  startedBufferSources.length = 0;
  startedOscillators.length = 0;
  soundEngine.playWeaverConnection();
  soundEngine.playWeaverResonance();
  assert.equal(startedBufferSources.length, 0, 'muted silk cues schedule no sources');

  soundEngine.setMuted(false);
  startedBufferSources.length = 0;
  startedOscillators.length = 0;
  soundEngine.playWeaverConnection();
  assert.equal(startedBufferSources.length, 2, 'connection layers two soft plucks');
  assert.equal(startedOscillators.length, 0, 'silk cues must not fall back to the old toggle beep');
  assert.ok(
    startedBufferSources.every((source) => source.playbackRate.values.length === 0),
    'the connection pluck keeps a stable pitch'
  );

  startedBufferSources.length = 0;
  startedOscillators.length = 0;
  soundEngine.playWeaverResonance();
  assert.equal(startedBufferSources.length, 2, 'resonance layers a short tonic/fifth pair');
  assert.equal(startedOscillators.length, 0, 'resonance is also a plucked-string texture');
  assert.ok(
    startedBufferSources.every(
      (source) =>
        source.playbackRate.values.length >= 2 &&
        source.playbackRate.values[0] < 1 &&
        source.playbackRate.values[source.playbackRate.values.length - 1] === 1
    ),
    'each resonance voice settles upward into pitch for the elastic rebound'
  );
  soundEngine.setMuted(true);
});

if (originalWindow === undefined) {
  delete originalGlobals.window;
} else {
  originalGlobals.window = originalWindow;
}
if (originalCustomEvent === undefined) {
  delete originalGlobals.CustomEvent;
} else {
  originalGlobals.CustomEvent = originalCustomEvent;
}

console.log(`\nHighlight checks passed: ${passed}`);
