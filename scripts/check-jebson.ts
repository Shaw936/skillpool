import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import {
  computeShotSpeed,
  createEmptyShotTelemetry,
  stepPhysics,
  strikeCueBall,
} from '../src/engine/physics';
import { computeRollingDistance, computeTrajectoryPreview } from '../src/engine/trajectory';
import type { Ball, BallGroup, TrajectorySegment } from '../src/types/game';

const P = GAME_CONFIG.physics;
const JEB = GAME_CONFIG.aim.jebsonPreview;
let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

function makeBall(id: number, group: BallGroup, x: number, y: number): Ball {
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
  };
}

function pathLength(path: TrajectorySegment[]): number {
  return path.reduce(
    (sum, seg) => sum + Math.hypot(seg.to.x - seg.from.x, seg.to.y - seg.from.y),
    0
  );
}

function settle(balls: Ball[]): void {
  const telemetry = createEmptyShotTelemetry();
  for (let frame = 0; frame < 60 * 20; frame++) {
    const result = stepPhysics(balls, 1 / 60, telemetry, TABLE_GEOMETRY, 0, () => 0.5, null, false);
    if (result.allBallsStopped) return;
  }
  throw new Error('shot did not settle');
}

check('Jebson target guide stops where a 50%-power full hit actually stops', () => {
  const cue = makeBall(0, 'cue', 100, 250);
  const target = makeBall(1, 'solid', 300, 250);
  const preview = computeTrajectoryPreview(
    cue,
    0,
    [cue, target],
    JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.5,
    1
  );
  assert.ok(preview.targetPath.length > 0, 'target guide must exist');
  const guideEnd = preview.targetPath[preview.targetPath.length - 1].to;
  const guideLength = pathLength(preview.targetPath);
  assert.ok(
    guideLength > 100 && guideLength < JEB.targetGuideMaxLength,
    `guide should be cut to real rolling distance, got ${guideLength.toFixed(1)}`
  );

  const balls = [makeBall(0, 'cue', 100, 250), makeBall(1, 'solid', 300, 250)];
  strikeCueBall(balls, 0, 0.5, 1, 'normal');
  settle(balls);
  assert.ok(
    Math.abs(balls[1].x - guideEnd.x) < 10,
    `engine target stops at x=${balls[1].x.toFixed(1)}, guide ends at x=${guideEnd.x.toFixed(1)}`
  );
});

check('cut shots get a shorter target guide than full hits at the same power', () => {
  const fullCue = makeBall(0, 'cue', 100, 250);
  const fullTarget = makeBall(1, 'solid', 300, 250);
  const cutCue = makeBall(0, 'cue', 100, 250);
  const cutTarget = makeBall(1, 'solid', 300, 262);
  const full = computeTrajectoryPreview(
    fullCue,
    0,
    [fullCue, fullTarget],
    JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.4,
    1
  );
  const cut = computeTrajectoryPreview(
    cutCue,
    0,
    [cutCue, cutTarget],
    JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.4,
    1
  );
  const fullLength = pathLength(full.targetPath);
  const cutLength = pathLength(cut.targetPath);
  assert.ok(fullLength > 100, 'full hit should still show a useful target guide');
  assert.ok(cut.targetPath.length > 0, 'cut shot still shows a target guide');
  assert.ok(
    cutLength < fullLength * 0.95,
    `cut guide (${cutLength.toFixed(1)}) should be shorter than full guide (${fullLength.toFixed(1)})`
  );
});

check('Jebson cue guide stops at the cue ball rolling limit when the shot is too weak', () => {
  const cue = makeBall(0, 'cue', 100, 250);
  const farTarget = makeBall(1, 'solid', 800, 250);
  const weak = computeTrajectoryPreview(
    cue,
    0,
    [cue, farTarget],
    JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.18,
    1
  );
  const weakTravel = computeRollingDistance(computeShotSpeed(0.18));
  assert.equal(weak.hitBallId, null, 'weak cue ball must not reach a far target');
  assert.equal(weak.ghostBall, null);
  assert.equal(weak.targetPath.length, 0);
  assert.equal(weak.cuePath.length, 1);
  assert.ok(
    Math.abs(weak.cuePath[0].to.x - (100 + weakTravel)) < 1,
    `weak cue guide should end at x=${(100 + weakTravel).toFixed(1)}, got ${weak.cuePath[0].to.x.toFixed(1)}`
  );
  assert.ok(weak.cuePath[0].to.x < 300);

  const strong = computeTrajectoryPreview(
    cue,
    0,
    [cue, farTarget],
    JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    1,
    1
  );
  assert.equal(strong.hitBallId, 1, 'full power should reach the far target');
  assert.ok(strong.targetPath.length > 0);

  // The plain aiming line is aim guidance, not Jebson's power-accurate forecast.
  const normal = computeTrajectoryPreview(
    cue,
    0,
    [cue, farTarget],
    GAME_CONFIG.aim.normalPreview,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.18,
    1
  );
  assert.equal(normal.hitBallId, 1, 'plain aiming line should still point at the far target');
});

check('struck-ball guide loses speed on a cushion bounce and still stops before the length cap', () => {
  const cue = makeBall(0, 'cue', 700, 250);
  const target = makeBall(1, 'solid', 900, 250);
  const preview = computeTrajectoryPreview(
    cue,
    0,
    [cue, target],
    JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.5,
    1
  );
  assert.equal(preview.targetPath.length, 2, 'near-rail target should show one cushion bounce');
  const [first, second] = preview.targetPath;
  assert.ok(first.to.x > 980, `first segment should reach the right cushion, got x=${first.to.x}`);
  assert.ok(second.to.x < first.to.x, 'second segment should travel back after the bounce');
  assert.ok(
    pathLength(preview.targetPath) < JEB.targetGuideMaxLength,
    'bounced guide must still stop where the ball loses its speed'
  );
});

console.log(`\nJebson preview checks passed: ${passed}`);
