import assert from 'node:assert/strict';
import { createEmptyShotTelemetry } from '../src/engine/physics';
import { createInitialMatchState, evaluateShot } from '../src/rules/eightBallRules';
import {
  createInitialSnookerMatchState,
  createSnookerRack,
  evaluateSnookerShot,
  type SnookerEvaluationResult,
} from '../src/rules/snookerRules';
import {
  accumulateRecap, accumulateSeatRecap, recordBestShot,
  EMPTY_SEAT_RECAP,
  EMPTY_SIDE_RECAP,
  getGrade,
  getSeatGrade,
  getSeatRecap,
  getSideRecap,
  GRADE_TUNING,
  type RecapShot,
  type SeatRecap,
  type SideRecap,
} from '../src/matchRecap';
import {
  createShotHighlightTracker,
  getLegallyScoredBallIds,
  settleShotHighlights,
  type ShotHighlightTracker,
} from '../src/shotHighlights';
import type {
  Ball,
  BallGroup,
  CharacterId,
  MatchState,
  PlayerId,
  RuleMode,
  ShotTelemetry,
} from '../src/types/game';

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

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

function assigned8BallState(): MatchState {
  const state = createInitialMatchState('P1', 'P2', 'zh');
  state.isBreakShot = false;
  state.tableState = 'assigned';
  state.players[1].group = 'solid';
  state.players[2].group = 'stripe';
  return state;
}

function fullEightBallRack(): Ball[] {
  const balls: Ball[] = [makeBall(0, 'cue', 300, 250)];
  for (let id = 1; id <= 7; id++) balls.push(makeBall(id, 'solid', 400 + id, 250));
  balls.push(makeBall(8, 'eight', 600, 250));
  for (let id = 9; id <= 15; id++) balls.push(makeBall(id, 'stripe', 650 + id, 300));
  return balls;
}

function shotTelemetry(
  pocketed: number[],
  firstHit: number | null,
  bankBallIds: number[] = []
): ShotTelemetry {
  const telemetry = createEmptyShotTelemetry();
  telemetry.pocketedBallIds = pocketed;
  if (firstHit !== null) telemetry.firstContactBallId = firstHit;
  telemetry.realCueFirstContactBallId = firstHit;
  telemetry.cushionHitAfterContact = true;
  telemetry.cushionCollisions = bankBallIds.map((ballId) => ({
    ballId,
    segmentId: 'top-left-rail',
    isJaw: false,
    impactSpeed: 220,
    point: { x: 100, y: 100 },
  }));
  return telemetry;
}

interface PlayShotOptions {
  ruleMode: RuleMode;
  state: MatchState;
  balls: Ball[];
  telemetry: ShotTelemetry;
  tracker: ShotHighlightTracker;
  settlementKey: string;
  character?: CharacterId;
  skillActive?: boolean;
  seatId?: string;
}

/** Mirrors the authoritative settlement path in BilliardsCanvas (minus visuals). */
function playShot(opts: PlayShotOptions) {
  const evaluation =
    opts.ruleMode === 'snooker'
      ? evaluateSnookerShot(opts.state, opts.balls, opts.telemetry)
      : evaluateShot(opts.state, opts.balls, opts.telemetry);
  const shooterId = opts.state.currentPlayer;
  const scoredBallIds = getLegallyScoredBallIds({
    ruleMode: opts.ruleMode,
    before: opts.state,
    after: evaluation.nextState,
    balls: opts.balls,
    telemetry: opts.telemetry,
    isFoul: evaluation.isFoul,
    scoredCount: evaluation.legallyPocketedOwnCount,
  });
  const settlement = settleShotHighlights(opts.tracker, {
    gameKey: 'recap-test',
    settlementKey: opts.settlementKey,
    shooterId,
    isFoul: evaluation.isFoul,
    isGameOver: evaluation.nextState.phase === 'game_over',
    scoredCount: evaluation.legallyPocketedOwnCount,
    scoredBallIds,
    telemetry: opts.telemetry,
  });
  let after = evaluation.nextState;
  if (!settlement.duplicate && settlement.detail) {
    const breakAfterShot =
      'breakAfterShot' in evaluation && typeof evaluation.breakAfterShot === 'number'
        ? evaluation.breakAfterShot
        : undefined;
    const recapShot: RecapShot = {
      ruleMode: opts.ruleMode,
      shooterId,
      before: opts.state,
      after: evaluation.nextState,
      balls: opts.balls,
      character: opts.character ?? 'esdeath',
      skillActive: opts.skillActive ?? false,
      isFoul: evaluation.isFoul,
      scoredCount: evaluation.legallyPocketedOwnCount,
      scoredBallIds,
      telemetry: opts.telemetry,
      detail: settlement.detail,
      ...(breakAfterShot !== undefined ? { breakAfterShot } : {}),
    };
    after = {
      ...after,
      recap: accumulateRecap(opts.state.recap, recapShot),
      ...(opts.seatId
        ? {
            seatRecap: accumulateSeatRecap(
              opts.state.seatRecap,
              opts.seatId,
              recapShot,
              false
            ),
          }
        : {}),
    };
  }
  return { evaluation, scoredBallIds, settlement, after };
}

function baseRecapShot(overrides: Partial<RecapShot> = {}): RecapShot {
  const before = assigned8BallState();
  return {
    ruleMode: 'eight_ball',
    shooterId: 1,
    before,
    after: before,
    balls: sampleBalls,
    character: 'esdeath',
    skillActive: false,
    isFoul: false,
    scoredCount: 0,
    scoredBallIds: [],
    telemetry: createEmptyShotTelemetry(),
    detail: { bank: false, pots: 0, combo: 0, finish: false },
    ...overrides,
  };
}

const sampleBalls = fullEightBallRack();
function skillPotsFor(
  overrides: Partial<RecapShot> & { telemetrySetup?: (t: ShotTelemetry) => void }
): number {
  const { telemetrySetup, ...rest } = overrides;
  const shot = baseRecapShot({
    balls: sampleBalls,
    ...rest,
  });
  telemetrySetup?.(shot.telemetry);
  return accumulateRecap(undefined, shot)[1].skillPots;
}

// ---------------------------------------------------------------------------

check('missing recap reads as zeros with the exact public shape and does not expose state', () => {
  const match = createInitialMatchState('P1', 'P2', 'zh');
  assert.equal(match.recap, undefined);
  const r1 = getSideRecap(match, 1);
  assert.deepEqual(r1, {
    pots: 0,
    bestCombo: 0,
    maxPots: 0,
    banks: 0,
    skillPots: 0,
    bestBreak: 0,
    highlights: 0,
  });
  assert.deepEqual(Object.keys(r1).sort(), Object.keys(EMPTY_SIDE_RECAP).sort());
  r1.pots = 99;
  assert.equal(getSideRecap(match, 1).pots, 0);
});

check('authoritative 8-ball shots accumulate pots, combo, banks, highlights and best visit', () => {
  let state = assigned8BallState();
  const tracker = createShotHighlightTracker('recap-test');

  // Shot 1: P1 pots two solids, one of them off a real cushion.
  let balls = fullEightBallRack().map((b) =>
    b.id === 1 || b.id === 3 ? { ...b, pocketed: true } : b
  );
  let shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([1, 3], 1, [1]),
    tracker,
    settlementKey: 'shot-1',
  });
  assert.equal(shot.evaluation.isFoul, false);
  assert.deepEqual(shot.scoredBallIds, [1, 3]);
  state = shot.after;
  assert.deepEqual(getSideRecap(state, 1), {
    pots: 2,
    bestCombo: 1,
    maxPots: 2,
    banks: 1,
    skillPots: 0,
    bestBreak: 2,
    highlights: 1,
  });
  assert.deepEqual(getSideRecap(state, 2), EMPTY_SIDE_RECAP);

  // Shot 2: P1 keeps the turn, pots one more -> combo 2, visit break 3.
  balls = balls.map((b) => (b.id === 5 ? { ...b, pocketed: true } : b));
  shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([5], 5),
    tracker: shot.settlement.tracker,
    settlementKey: 'shot-2',
  });
  assert.equal(shot.evaluation.isFoul, false);
  state = shot.after;
  assert.deepEqual(getSideRecap(state, 1), {
    pots: 3,
    bestCombo: 2,
    maxPots: 2,
    banks: 1,
    skillPots: 0,
    bestBreak: 3,
    highlights: 2,
  });

  // Shot 3: P1 misses -> no stats change, turn passes, best visit retained (3).
  shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([], 2),
    tracker: shot.settlement.tracker,
    settlementKey: 'shot-3',
  });
  assert.equal(shot.evaluation.isFoul, false);
  state = shot.after;
  assert.equal(state.currentPlayer, 2);
  assert.deepEqual(getSideRecap(state, 1), {
    pots: 3,
    bestCombo: 2,
    maxPots: 2,
    banks: 1,
    skillPots: 0,
    bestBreak: 3,
    highlights: 2,
  });

  // Shot 4: P2 pots three stripes -> only side 2 accumulates.
  balls = balls.map((b) =>
    b.id === 9 || b.id === 10 || b.id === 11 ? { ...b, pocketed: true } : b
  );
  shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([9, 10, 11], 9),
    tracker: shot.settlement.tracker,
    settlementKey: 'shot-4',
  });
  assert.equal(shot.evaluation.isFoul, false);
  state = shot.after;
  assert.deepEqual(getSideRecap(state, 2), {
    pots: 3,
    bestCombo: 1,
    maxPots: 3,
    banks: 0,
    skillPots: 0,
    bestBreak: 3,
    highlights: 1,
  });
  assert.equal(getSideRecap(state, 1).pots, 3);
});

check('fouls and illegal early eight-ball add nothing, even with finish/nominal pots', () => {
  // Real rules: P1 pots own ball 1 while scratching the cue ball.
  let state = assigned8BallState();
  const scratchBalls = fullEightBallRack().map((b) =>
    b.id === 1 ? { ...b, pocketed: true } : b
  );
  let shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls: scratchBalls,
    telemetry: shotTelemetry([0, 1], 1, [1]),
    tracker: createShotHighlightTracker('recap-test'),
    settlementKey: 'foul-scratch',
  });
  assert.equal(shot.evaluation.isFoul, true);
  assert.equal(shot.evaluation.nextState.players[1].foulsCommitted, 1);
  state = shot.after;
  assert.deepEqual(getSideRecap(state, 1), EMPTY_SIDE_RECAP);
  assert.deepEqual(getSideRecap(state, 2), EMPTY_SIDE_RECAP);

  // Real rules: P1 pots the 8 early (still has solids) -> immediate loss, nothing counted.
  state = assigned8BallState();
  const earlyEightBalls = fullEightBallRack().map((b) =>
    b.id === 8 ? { ...b, pocketed: true } : b
  );
  shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls: earlyEightBalls,
    telemetry: shotTelemetry([8], 8),
    tracker: createShotHighlightTracker('recap-test'),
    settlementKey: 'early-eight',
  });
  assert.equal(shot.evaluation.isFoul, true);
  assert.equal(shot.evaluation.nextState.phase, 'game_over');
  assert.equal(shot.evaluation.nextState.winner, 2);
  assert.equal(shot.evaluation.nextState.players[1].foulsCommitted, 1,
    'early eight-ball loss counts the same foul on the team and the shooter seat');
  assert.deepEqual(getSideRecap(shot.after, 1), EMPTY_SIDE_RECAP);
  assert.deepEqual(getSideRecap(shot.after, 2), EMPTY_SIDE_RECAP);

  // A foul game-over with a finish highlight payload still cannot add a highlight.
  const foul = accumulateRecap(undefined, baseRecapShot({
    isFoul: true,
    scoredCount: 2,
    scoredBallIds: [1, 3],
    telemetry: shotTelemetry([1, 3], 1, [1]),
    detail: { bank: true, pots: 2, combo: 3, finish: true },
  }));
  assert.deepEqual(foul[1], EMPTY_SIDE_RECAP);
});

check('legal game-winning eight-ball is counted as the final scoring shot', () => {
  let state = assigned8BallState();
  state.players[1].streakCount = 4;
  const balls = fullEightBallRack().map((b) =>
    b.id <= 8 ? { ...b, pocketed: true } : b
  );
  const shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([8], 8),
    tracker: createShotHighlightTracker('recap-test'),
    settlementKey: 'legal-eight',
  });
  assert.equal(shot.evaluation.isFoul, false);
  assert.equal(shot.evaluation.nextState.phase, 'game_over');
  assert.equal(shot.evaluation.nextState.winner, 1);
  assert.deepEqual(shot.scoredBallIds, [8]);
  state = shot.after;
  assert.deepEqual(getSideRecap(state, 1), {
    pots: 1,
    bestCombo: 1,
    maxPots: 1,
    banks: 0,
    skillPots: 0,
    bestBreak: 5,
    highlights: 1,
  });
  assert.deepEqual(getSideRecap(state, 2), EMPTY_SIDE_RECAP);
});

check('snooker counts legal reds/colors, tracks break points, and keeps both sides separate', () => {
  let state = createInitialSnookerMatchState('P1', 'P2', 'zh');
  let balls = createSnookerRack().map((b) =>
    b.id === 1 || b.id === 2 ? { ...b, pocketed: true } : b
  );
  let shot = playShot({
    ruleMode: 'snooker',
    state,
    balls,
    telemetry: shotTelemetry([1, 2], 1),
    tracker: createShotHighlightTracker('recap-test'),
    settlementKey: 'snk-reds',
  });
  assert.equal(shot.evaluation.isFoul, false);
  assert.deepEqual(shot.scoredBallIds, [1, 2]);
  state = shot.after;
  assert.equal(state.snooker?.currentBreak, 2);
  assert.deepEqual(getSideRecap(state, 1), {
    pots: 2,
    bestCombo: 1,
    maxPots: 2,
    banks: 0,
    skillPots: 0,
    bestBreak: 2,
    highlights: 1,
  });

  // Next ball: a color while targetPhase === 'color' -> +2 points, break = 4, combo 2.
  balls = balls.map((b) => (b.id === 21 ? { ...b, pocketed: true } : b));
  shot = playShot({
    ruleMode: 'snooker',
    state,
    balls,
    telemetry: shotTelemetry([21], 21),
    tracker: shot.settlement.tracker,
    settlementKey: 'snk-color',
  });
  assert.equal(shot.evaluation.isFoul, false);
  assert.deepEqual(shot.scoredBallIds, [21]);
  state = shot.after;
  assert.equal(state.snooker?.currentBreak, 4);
  assert.deepEqual(getSideRecap(state, 1), {
    pots: 3,
    bestCombo: 2,
    maxPots: 2,
    banks: 0,
    skillPots: 0,
    bestBreak: 4,
    highlights: 2,
  });
  assert.deepEqual(getSideRecap(state, 2), EMPTY_SIDE_RECAP);
});

check('2v2 teammates accumulate into one team side by shooter id', () => {
  let state = assigned8BallState();
  state.currentPlayer = 2;
  state.players[2].name = 'Team2 SeatA';
  state.players[1].name = 'Team1 SeatA';
  const tracker = createShotHighlightTracker('recap-test');
  let balls = fullEightBallRack().map((b) =>
    b.id === 9 ? { ...b, pocketed: true } : b
  );
  let shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([9], 9),
    tracker,
    settlementKey: 'team-shot-1',
  });
  assert.equal(shot.evaluation.isFoul, false);
  state = {
    ...shot.after,
    // A different teammate takes over the team's next shot.
    players: {
      ...shot.after.players,
      2: { ...shot.after.players[2], name: 'Team2 SeatB' },
    },
  };
  balls = balls.map((b) => (b.id === 10 ? { ...b, pocketed: true } : b));
  shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry: shotTelemetry([10], 10),
    tracker: shot.settlement.tracker,
    settlementKey: 'team-shot-2',
  });
  assert.equal(shot.evaluation.isFoul, false);
  state = shot.after;
  assert.equal(state.players[2].name, 'Team2 SeatB');
  assert.deepEqual(getSideRecap(state, 2), {
    pots: 2,
    bestCombo: 2,
    maxPots: 1,
    banks: 0,
    skillPots: 0,
    bestBreak: 2,
    highlights: 1,
  });
  assert.deepEqual(getSideRecap(state, 1), EMPTY_SIDE_RECAP);
});

check('the same settlement key is deduplicated and a later key still accumulates', () => {
  let state = assigned8BallState();
  const balls = fullEightBallRack().map((b) =>
    b.id === 1 ? { ...b, pocketed: true } : b
  );
  const telemetry = shotTelemetry([1], 1);
  let shot = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry,
    tracker: createShotHighlightTracker('recap-test'),
    settlementKey: 'dup-key',
  });
  assert.equal(shot.settlement.duplicate, false);
  state = shot.after;
  assert.equal(getSideRecap(state, 1).pots, 1);

  const repeated = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry,
    tracker: shot.settlement.tracker,
    settlementKey: 'dup-key',
  });
  assert.equal(repeated.settlement.duplicate, true);
  assert.equal(repeated.settlement.detail, null);
  assert.equal(repeated.after.recap?.[1].pots, 1, 'duplicate must not double pots');
  assert.equal(repeated.after.recap?.[1].highlights, 0, 'single pot is not a highlight');
  state = repeated.after;

  const fresh = playShot({
    ruleMode: 'eight_ball',
    state,
    balls,
    telemetry,
    tracker: repeated.settlement.tracker,
    settlementKey: 'new-key',
  });
  assert.equal(fresh.settlement.duplicate, false);
  assert.equal(fresh.after.recap?.[1].pots, 2);
  assert.equal(fresh.after.recap?.[1].bestCombo, 2);
  assert.equal(fresh.after.recap?.[1].highlights, 1, 'combo 2 highlight counted once');
});

check('recap travels with match snapshots and a fresh match starts at zero', () => {
  const recap: Record<PlayerId, SideRecap> = {
    1: { pots: 4, bestCombo: 2, maxPots: 2, banks: 1, skillPots: 1, bestBreak: 4, highlights: 2 },
    2: { pots: 1, bestCombo: 1, maxPots: 1, banks: 0, skillPots: 0, bestBreak: 1, highlights: 0 },
  };
  const state: MatchState = {
    ...assigned8BallState(),
    winner: 1,
    recap,
  };
  const broadcastCopy = JSON.parse(JSON.stringify(state)) as MatchState;
  assert.deepEqual(getSideRecap(broadcastCopy, 1), recap[1]);
  assert.deepEqual(getSideRecap(broadcastCopy, 2), recap[2]);

  const spreadCopy = { ...broadcastCopy, bannerText: 'settled' };
  assert.deepEqual(getSideRecap(spreadCopy, 1), recap[1]);

  const fresh = createInitialMatchState('P1', 'P2', 'zh');
  assert.deepEqual(getSideRecap(fresh, 1), EMPTY_SIDE_RECAP);
  assert.deepEqual(getSideRecap(fresh, 2), EMPTY_SIDE_RECAP);
  // Old match is untouched by starting a new one.
  assert.equal(getSideRecap(state, 1).pots, 4);
});

check('skill pots require real recorded influence on own target balls and never credit Esdeath', () => {
  const scoredOne = { scoredCount: 1, scoredBallIds: [1] };
  assert.equal(
    skillPotsFor({
      character: 'lawrence',
      skillActive: false,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { lawrence: [1] };
      },
    }),
    0,
    'inactive Lawrence cannot credit even if influence was recorded'
  );
  assert.equal(
    skillPotsFor({
      character: 'lawrence',
      skillActive: true,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { lawrence: [1] };
      },
    }),
    1
  );
  assert.equal(
    skillPotsFor({
      character: 'lawrence',
      skillActive: true,
      scoredCount: 1,
      scoredBallIds: [1],
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { lawrence: [2] };
      },
    }),
    0,
    'influence on another ball cannot credit the potted ball'
  );
  assert.equal(
    skillPotsFor({
      character: 'esdeath',
      skillActive: true,
      ...scoredOne,
      telemetrySetup: (t) => {
        (t.skillInfluencedBallIds as Record<string, number[]>).esdeath = [1];
      },
    }),
    0
  );
  assert.equal(
    skillPotsFor({
      character: 'reze',
      skillActive: true,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { reze: [1] };
        t.rezeBurnedBallIds = [1];
      },
    }),
    0,
    'a directly burned ball is not a skill pot'
  );
  assert.equal(
    skillPotsFor({
      character: 'reze',
      skillActive: false,
      scoredCount: 2,
      scoredBallIds: [1, 2],
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { reze: [1, 2] };
        t.rezeBurnedBallIds = [1];
      },
    }),
    1,
    'passive Reze blast counts only the genuinely pushed pot'
  );
  assert.equal(
    skillPotsFor({
      character: 'celeste',
      skillActive: false,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { celeste: [1] };
      },
    }),
    1,
    'persistent Celeste belt influence counts without a new cast'
  );
  assert.equal(
    skillPotsFor({
      character: 'celeste',
      skillActive: false,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { celeste: [9] };
      },
    }),
    0,
    'opponent-group ball is filtered by ownership'
  );
  assert.equal(
    skillPotsFor({
      character: 'celeste',
      skillActive: false,
      scoredCount: 2,
      scoredBallIds: [1, 9],
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { celeste: [1, 9] };
      },
    }),
    1,
    'own group ball still counts when an opponent ball is also potted'
  );
  assert.equal(
    skillPotsFor({
      character: 'mikasa',
      skillActive: true,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { mikasa: [1] };
      },
    }),
    1,
    'Mikasa surface grapple knock (actual influence) counts'
  );
  assert.equal(
    skillPotsFor({
      character: 'mikasa',
      skillActive: false,
      ...scoredOne,
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { mikasa: [1] };
      },
    }),
    0
  );
  assert.equal(
    skillPotsFor({
      character: 'celeste',
      skillActive: true,
      scoredCount: 2,
      scoredBallIds: [1, 2],
      telemetrySetup: (t) => {
        t.skillInfluencedBallIds = { celeste: [1, 2] };
      },
    }),
    2,
    'every genuinely influenced legal pot is counted'
  );
});

check('highlights count a shot once even when it qualifies several ways', () => {
  const multi = accumulateRecap(undefined, baseRecapShot({
    scoredCount: 2,
    scoredBallIds: [1, 3],
    telemetry: shotTelemetry([1, 3], 1, [1]),
    detail: { bank: true, pots: 2, combo: 2, finish: true },
  }));
  assert.equal(multi[1].highlights, 1);
  assert.equal(multi[1].banks, 1);

  const ordinary = accumulateRecap(multi, baseRecapShot({
    scoredCount: 1,
    scoredBallIds: [5],
    telemetry: shotTelemetry([5], 5),
    detail: { bank: false, pots: 1, combo: 1, finish: false },
  }));
  assert.equal(ordinary[1].highlights, 1);
  assert.equal(ordinary[1].pots, 3);
});

check('best shot retains a real stroke and ignores non-scoring finishes', () => {
  const match = createInitialMatchState('P1', 'P2', 'en');
  match.players[1].shotsTaken = 3;
  const bank = {bank:true, pots:2, combo:1, finish:false};
  match.bestShots = recordBestShot(match, match, 1, bank, true);
  match.players[1].shotsTaken++;
  const next = recordBestShot(match, match, 1, {bank:false, pots:1, combo:2, finish:true}, false);
  assert.deepEqual(next?.[1], { ...bank, number:3, skill:true });
  assert.equal(recordBestShot(match, match, 2, {bank:false, pots:0, combo:0, finish:true}, false)?.[2], undefined);
});

check('grading is win-light, skill-optional, mode-aware and covers every grade', () => {
  const empty = createInitialMatchState('P1', 'P2', 'zh');
  assert.equal(getGrade(empty, 1), 'C');

  const make = (recap: SideRecap, winner: PlayerId | null, mode: RuleMode = 'eight_ball') => {
    const base =
      mode === 'snooker'
        ? createInitialSnookerMatchState('P1', 'P2', 'zh')
        : createInitialMatchState('P1', 'P2', 'zh');
    return { ...base, winner, recap: { 1: recap, 2: { ...EMPTY_SIDE_RECAP } } };
  };

  // Same near-threshold stats: tiny win bonus can move C -> B, but only slightly.
  const nearThreshold: SideRecap = {
    pots: 6,
    bestCombo: 1,
    maxPots: 1,
    banks: 0,
    skillPots: 0,
    bestBreak: 0,
    highlights: 1,
  };
  assert.equal(getGrade(make(nearThreshold, null), 1), 'C');
  assert.equal(getGrade(make(nearThreshold, 1), 1), 'B');
  assert.equal(GRADE_TUNING.winBonus, 2);

  // A strong loser outranks a weak winner: win/loss is a small weight.
  // 20.5 points is now S in eight-ball (high tiers lowered ~half a step).
  const strongLoser: SideRecap = {
    pots: 8,
    bestCombo: 3,
    maxPots: 2,
    banks: 2,
    skillPots: 0,
    bestBreak: 5,
    highlights: 3,
  };
  const weakWinner: SideRecap = {
    pots: 1,
    bestCombo: 0,
    maxPots: 1,
    banks: 0,
    skillPots: 0,
    bestBreak: 0,
    highlights: 1,
  };
  assert.equal(getGrade(make(strongLoser, 2), 1), 'S');
  assert.equal(getGrade(make(weakWinner, 1), 1), 'C');

  // S+ is reachable with zero skill pots in both modes.
  const eightBallGreat: SideRecap = {
    pots: 8,
    bestCombo: 6,
    maxPots: 3,
    banks: 3,
    skillPots: 0,
    bestBreak: 8,
    highlights: 6,
  };
  const snookerGreat: SideRecap = {
    pots: 15,
    bestCombo: 5,
    maxPots: 2,
    banks: 1,
    skillPots: 0,
    bestBreak: 80,
    highlights: 5,
  };
  assert.equal(getGrade(make(eightBallGreat, 1), 1), 'S+');
  assert.equal(getGrade(make(snookerGreat, 1, 'snooker'), 1), 'S+');

  // Typical snooker frame line lands on A.
  const snookerSolid: SideRecap = {
    pots: 8,
    bestCombo: 2,
    maxPots: 1,
    banks: 0,
    skillPots: 0,
    bestBreak: 30,
    highlights: 2,
  };
  assert.equal(getGrade(make(snookerSolid, 1, 'snooker'), 1), 'A');

  // Skills alone cannot inflate a grade.
  const skillOnly: SideRecap = {
    pots: 0,
    bestCombo: 0,
    maxPots: 0,
    banks: 0,
    skillPots: 99,
    bestBreak: 0,
    highlights: 0,
  };
  assert.equal(getGrade(make(skillOnly, null), 1), 'C');

  // Remaining reachable buckets S and B.
  const sLine: SideRecap = {
    pots: 8,
    bestCombo: 4,
    maxPots: 2,
    banks: 2,
    skillPots: 0,
    bestBreak: 6,
    highlights: 4,
  };
  assert.equal(getGrade(make(sLine, 1), 1), 'S');
  assert.equal(getGrade(make(nearThreshold, 1), 1), 'B');

  // Eight-ball S+ is reachable at 28 (was 32); snooker thresholds stay unchanged.
  const sPlusLine: SideRecap = {
    pots: 8,
    bestCombo: 5,
    maxPots: 2,
    banks: 3,
    skillPots: 0,
    bestBreak: 7,
    highlights: 4,
  };
  assert.equal(getGrade(make(sPlusLine, 1), 1), 'S+');
  assert.equal(GRADE_TUNING.eightBallSAt, 20);
  assert.equal(GRADE_TUNING.eightBallSPlusAt, 28);
  assert.equal(GRADE_TUNING.sAt, 23);
  assert.equal(GRADE_TUNING.sPlusAt, 32);
});

check('seat recap attributes strokes, fouls and scoring to the shooter only', () => {
  const doublePot = baseRecapShot({
    scoredCount: 2,
    scoredBallIds: [1, 3],
    telemetry: shotTelemetry([1, 3], 1, [1]),
    detail: { bank: true, pots: 2, combo: 2, finish: false },
  });
  const foul = baseRecapShot({
    isFoul: true,
    scoredCount: 0,
    scoredBallIds: [],
    detail: { bank: false, pots: 0, combo: 0, finish: false },
  });
  const single = baseRecapShot({
    scoredCount: 1,
    scoredBallIds: [5],
    telemetry: shotTelemetry([5], 5),
    detail: { bank: false, pots: 1, combo: 1, finish: false },
  });
  const bigFinish = baseRecapShot({
    scoredCount: 3,
    scoredBallIds: [1, 3, 5],
    telemetry: shotTelemetry([1, 3, 5], 1),
    detail: { bank: false, pots: 3, combo: 3, finish: true },
  });

  let seats = accumulateSeatRecap(undefined, '1a', doublePot, false);
  seats = accumulateSeatRecap(seats, '1b', foul, false);
  seats = accumulateSeatRecap(seats, '1a', single, true);
  seats = accumulateSeatRecap(seats, '1a', bigFinish, false);

  assert.equal(seats['1a'].shotsTaken, 3);
  assert.equal(seats['1a'].foulsCommitted, 0);
  assert.equal(seats['1a'].pots, 6);
  assert.equal(seats['1a'].banks, 1);
  assert.equal(seats['1a'].skillPots, 0, 'skill UI flag alone is not a skill pot');
  assert.equal(seats['1a'].highlights, 2);
  assert.equal(seats['1a'].maxPots, 3);
  assert.equal(seats['1a'].bestCombo, 3);
  assert.deepEqual(seats['1a'].bestShot, {
    bank: false, pots: 3, combo: 3, finish: true, number: 3, skill: false,
  });

  assert.equal(seats['1b'].shotsTaken, 1);
  assert.equal(seats['1b'].foulsCommitted, 1);
  assert.equal(seats['1b'].pots, 0);
  assert.equal(seats['1b'].highlights, 0);
  assert.equal(seats['1b'].bestShot, undefined, 'a foul never becomes a best shot');

  // Team totals still accumulate the same strokes on the side, while each seat stays personal.
  let side = accumulateRecap(undefined, doublePot);
  side = accumulateRecap(side, foul);
  side = accumulateRecap(side, single);
  side = accumulateRecap(side, bigFinish);
  assert.equal(side[1].pots, seats['1a'].pots + seats['1b'].pots);
  assert.equal(side[1].highlights, seats['1a'].highlights + seats['1b'].highlights);

  // A lower-weight later stroke never replaces the earlier best shot.
  const kept = accumulateSeatRecap(
    { '1a': seats['1a'] }, '1a', single, false
  )['1a'];
  assert.deepEqual(kept.bestShot, seats['1a'].bestShot);
  assert.equal(kept.shotsTaken, 4);
  assert.equal(kept.bestShot?.number, 3, 'best shot keeps its own stroke number');
});

check('seat recap travels with snapshots and legacy matches fall back to team totals', () => {
  const side: SideRecap = {
    pots: 4, bestCombo: 2, maxPots: 2, banks: 1, skillPots: 1, bestBreak: 4, highlights: 2,
  };
  const base = assigned8BallState();
  const seatA: SeatRecap = {
    ...side, shotsTaken: 5, foulsCommitted: 1,
    bestShot: { bank: true, pots: 2, combo: 2, finish: false, number: 3, skill: true },
  };
  const match: MatchState = {
    ...base,
    winner: 1,
    recap: { 1: side, 2: { ...EMPTY_SIDE_RECAP } },
    bestShots: { 1: seatA.bestShot },
    seatRecap: { '1a': seatA },
  };
  match.players[1].shotsTaken = 5;
  match.players[1].foulsCommitted = 1;

  const broadcastCopy = JSON.parse(JSON.stringify(match)) as MatchState;
  assert.deepEqual(getSeatRecap(broadcastCopy, '1a', 1), seatA);
  // Teammate has not shot yet: empty, never the team's totals.
  assert.deepEqual(getSeatRecap(broadcastCopy, '1b', 1), EMPTY_SEAT_RECAP);
  // The other team already has personal records: this team still falls back to its own totals.
  const otherTeamOnly: MatchState = {
    ...match,
    seatRecap: { '2a': { ...EMPTY_SEAT_RECAP, shotsTaken: 2 } },
  };
  assert.equal(getSeatRecap(otherTeamOnly, '1b', 1).pots, side.pots);
  assert.equal(getSeatRecap(otherTeamOnly, '2b', 2).pots, 0);
  const exposed = getSeatRecap(broadcastCopy, '1a', 1);
  exposed.pots = 99;
  exposed.bestShot!.pots = 99;
  assert.equal(getSeatRecap(broadcastCopy, '1a', 1).pots, 4);
  assert.equal(getSeatRecap(broadcastCopy, '1a', 1).bestShot?.pots, 2);

  // Snapshot from before seat tracking: each card shows the team totals instead of zeros.
  const legacy: MatchState = { ...broadcastCopy };
  delete legacy.seatRecap;
  const legacySeat = getSeatRecap(legacy, '1a', 1);
  assert.equal(legacySeat.pots, side.pots);
  assert.equal(legacySeat.shotsTaken, 5);
  assert.equal(legacySeat.foulsCommitted, 1);
  assert.deepEqual(legacySeat.bestShot, seatA.bestShot);

  const fresh = createInitialMatchState('P1', 'P2', 'zh');
  assert.equal(fresh.seatRecap, undefined);
  assert.deepEqual(getSeatRecap(fresh, '1a', 1), EMPTY_SEAT_RECAP);
});

check('seat grade uses personal totals and both winning teammates get the win bonus', () => {
  const nearThreshold: SideRecap = {
    pots: 6, bestCombo: 1, maxPots: 1, banks: 0, skillPots: 0, bestBreak: 0, highlights: 1,
  };
  const quiet: SeatRecap = { ...EMPTY_SEAT_RECAP, shotsTaken: 1 };
  const base = assigned8BallState();
  base.winner = 1;
  const match: MatchState = {
    ...base,
    recap: { 1: { ...EMPTY_SIDE_RECAP }, 2: { ...EMPTY_SIDE_RECAP } },
    seatRecap: {
      '1a': { ...nearThreshold, shotsTaken: 3, foulsCommitted: 0 },
      '1b': { ...nearThreshold, shotsTaken: 2, foulsCommitted: 1 },
      '2a': { ...nearThreshold, shotsTaken: 4, foulsCommitted: 0 },
      '2b': { ...quiet },
    },
  };
  // nearThreshold alone is C; the win bonus moves only the winning seats to B.
  assert.equal(getSeatGrade(match, '1a', 1), 'B');
  assert.equal(getSeatGrade(match, '1b', 1), 'B');
  assert.equal(getSeatGrade(match, '2a', 2), 'C');
  assert.equal(getSeatGrade(match, '2b', 2), 'C');
  // Team recap (empty) does not affect personal grades, and team grade stays independently computed.
  assert.equal(getGrade(match, 1), 'C');

  const legacy: MatchState = { ...match, seatRecap: undefined };
  assert.equal(getSeatGrade(legacy, '1a', 1), getGrade(legacy, 1));
  assert.equal(getSeatGrade(legacy, '2a', 2), getGrade(legacy, 2));
});

check('snooker respotted-black tie keeps the full potting break in team and seat recaps', () => {
  let state = createInitialSnookerMatchState('P1', 'P2', 'zh');
  state = {
    ...state,
    snooker: {
      targetPhase: 'endgame',
      endgameNextColorId: 26,
      scores: { 1: 40, 2: 47 },
      currentBreak: 15,
    },
  };
  state.players[1].streakCount = 5;
  const balls = [makeBall(0, 'cue', 300, 250), makeBall(26, 'color', 500, 250, true)];
  const shot = playShot({
    ruleMode: 'snooker',
    state,
    balls,
    telemetry: shotTelemetry([26], 26),
    tracker: createShotHighlightTracker('recap-test'),
    settlementKey: 'respotted-black',
    seatId: '1a',
  });
  assert.equal(shot.evaluation.isFoul, false);
  const evaluation = shot.evaluation as SnookerEvaluationResult;
  assert.deepEqual(evaluation.respotBallIds, [26]);
  assert.equal(evaluation.breakAfterShot, 22, '15 + black 7 before the respotted-black reset');
  const next = shot.after;
  assert.equal(next.snooker?.currentBreak, 0, 'next visit starts a new break');
  assert.equal(next.snooker?.scores[1], 47);
  assert.equal(next.snooker?.scores[2], 47);
  assert.equal(getSideRecap(next, 1).bestBreak, 22);
  assert.equal(getSideRecap(next, 2).bestBreak, 0);
  assert.equal(getSeatRecap(next, '1a', 1).bestBreak, 22);
  assert.equal(getSeatRecap(next, '1a', 1).pots, 1);
});

check('snooker Reze no-streak scores keep their break in team and seat recaps', () => {
  const cases: Array<{
    label: string;
    targetPhase: 'red' | 'color' | 'endgame';
    burnedId: number;
    balls: Ball[];
    startBreak: number;
    expectedBreak: number;
  }> = [
    {
      label: 'red',
      targetPhase: 'red',
      burnedId: 1,
      balls: [makeBall(0, 'cue', 300, 250), makeBall(1, 'red', 500, 250, true)],
      startBreak: 15,
      expectedBreak: 16,
    },
    {
      label: 'color',
      targetPhase: 'color',
      burnedId: 26,
      balls: [makeBall(0, 'cue', 300, 250), makeBall(26, 'color', 500, 250, true)],
      startBreak: 15,
      expectedBreak: 22,
    },
    {
      label: 'endgame',
      targetPhase: 'endgame',
      burnedId: 21,
      balls: [
        makeBall(0, 'cue', 300, 250),
        makeBall(21, 'color', 500, 250, true),
        makeBall(26, 'color', 700, 250),
      ],
      startBreak: 15,
      expectedBreak: 17,
    },
  ];
  for (const c of cases) {
    const base = createInitialSnookerMatchState('P1', 'P2', 'zh');
    const state: MatchState = {
      ...base,
      snooker: {
        targetPhase: c.targetPhase,
        endgameNextColorId: 21,
        scores: { 1: 10, 2: 20 },
        currentBreak: c.startBreak,
      },
    };
    const telemetry = shotTelemetry([c.burnedId], c.burnedId);
    telemetry.rezeMissileDetonated = true;
    telemetry.rezeMissileBurnedBallId = c.burnedId;
    const shot = playShot({
      ruleMode: 'snooker',
      state,
      balls: c.balls,
      telemetry,
      tracker: createShotHighlightTracker('recap-test'),
      settlementKey: `reze-no-streak-${c.label}`,
      character: 'reze',
      skillActive: true,
      seatId: '1a',
    });
    assert.equal(shot.evaluation.isFoul, false, `${c.label} burn is legal`);
    assert.equal(shot.evaluation.nextState.snooker?.currentBreak, 0, `${c.label} resets visit`);
    assert.equal(
      (shot.evaluation as SnookerEvaluationResult).breakAfterShot,
      c.expectedBreak,
      `${c.label} break override`
    );
    assert.equal(getSideRecap(shot.after, 1).bestBreak, c.expectedBreak);
    assert.equal(getSeatRecap(shot.after, '1a', 1).bestBreak, c.expectedBreak);
  }
});

check('snooker fouls lightly reduce grades; personal fouls drive seat grades', () => {
  const baseRecap: SideRecap = {
    pots: 7,
    bestCombo: 2,
    maxPots: 1,
    banks: 0,
    skillPots: 0,
    bestBreak: 4,
    highlights: 2,
  };
  assert.equal(GRADE_TUNING.perSnookerFoul, 0.5);

  const makeSnooker = (fouls: number, winner: PlayerId | null = null): MatchState => {
    const base = createInitialSnookerMatchState('P1', 'P2', 'zh');
    return {
      ...base,
      winner,
      players: {
        ...base.players,
        1: { ...base.players[1], foulsCommitted: fouls },
      },
      recap: { 1: { ...baseRecap }, 2: { ...EMPTY_SIDE_RECAP } },
    };
  };
  // Base score 7 + 0.8 + 0.75 + 1 = 9.55: B. Two fouls cost 1 point; four cost 2.
  assert.equal(getGrade(makeSnooker(0), 1), 'B');
  assert.equal(getGrade(makeSnooker(2), 1), 'B');
  assert.equal(getGrade(makeSnooker(4), 1), 'C');
  // The same fouls are ignored in eight-ball.
  const eightBall = { ...makeSnooker(4), ruleMode: 'eight_ball' as const };
  assert.equal(getGrade(eightBall, 1), 'B');

  const seat = (fouls: number): SeatRecap => ({
    ...baseRecap,
    shotsTaken: 3,
    foulsCommitted: fouls,
  });
  const seatMatch: MatchState = {
    ...createInitialSnookerMatchState('P1', 'P2', 'zh'),
    recap: { 1: { ...baseRecap }, 2: { ...EMPTY_SIDE_RECAP } },
    seatRecap: { '1a': seat(0), '1b': seat(4) },
  };
  assert.equal(getSeatGrade(seatMatch, '1a', 1), 'B');
  assert.equal(getSeatGrade(seatMatch, '1b', 1), 'C');
});

console.log(`\n${passed} recap checks passed`);
