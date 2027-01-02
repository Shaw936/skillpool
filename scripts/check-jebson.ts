import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import {
  computeShotSpeed,
  createEmptyShotTelemetry,
  stepPhysics,
  strikeCueBall,
} from '../src/engine/physics';
import {
  computeCurvePreview,
  computeRollingDistance,
  computeTrajectoryPreview,
  NORMAL_CURVE_GUIDE_LENGTH,
} from '../src/engine/trajectory';
import type { Ball, BallGroup, TrajectorySegment } from '../src/types/game';

const P = GAME_CONFIG.physics;
const JEB = GAME_CONFIG.aim.jebsonPreview;
/** Same guide with the old power-sensitive truncation, for physics-cut checks. */
const POWERED_JEB = { ...JEB, useFullPower: false };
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

function pointPathLength(points: Array<{ x: number; y: number }>): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y
    );
  }
  return length;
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
    POWERED_JEB,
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
    POWERED_JEB,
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
    POWERED_JEB,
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
    POWERED_JEB,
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
    POWERED_JEB,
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
    POWERED_JEB,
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

check('production Jebson normal guide always shows full-power reach', () => {
  assert.equal(JEB.useFullPower, true);
  const cue = makeBall(0, 'cue', 100, 250);
  const farTarget = makeBall(1, 'solid', 800, 250);
  const atWeakCharge = computeTrajectoryPreview(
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
  const atFullPower = computeTrajectoryPreview(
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
  assert.deepEqual(atWeakCharge, atFullPower, 'charge must not shorten the normal guide');
  assert.equal(atWeakCharge.hitBallId, 1, 'weak charge still shows the full-power hit');
  assert.ok(atWeakCharge.targetPath.length > 0);
  const weakPowered = computeTrajectoryPreview(
    cue,
    0,
    [cue, farTarget],
    POWERED_JEB,
    TABLE_GEOMETRY,
    null,
    false,
    0,
    0.18,
    1
  );
  assert.equal(weakPowered.hitBallId, null, 'power-limited mode still stops before the far target');
});

check('Jebson curve preview target path matches the real physics engine', () => {
  const cue = makeBall(0, 'cue', 180, 250);
  const emptyPreview = computeCurvePreview(
    cue,
    0,
    0.45,
    1,
    'curve_left',
    [cue],
    null,
    false,
    true
  );
  assert.ok(emptyPreview.points.length > 10, 'curve preview should trace the arc');

  // Place a target across the curved path, 2R after a mid-arc contact point.
  let arc = 0;
  let sampleIndex = 1;
  const targetArc = 170;
  for (let i = 1; i < emptyPreview.points.length; i++) {
    const prev = emptyPreview.points[i - 1];
    const cur = emptyPreview.points[i];
    arc += Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (arc >= targetArc) {
      sampleIndex = i;
      break;
    }
  }
  const sample = emptyPreview.points[sampleIndex];
  const before = emptyPreview.points[Math.max(0, sampleIndex - 1)];
  const tangentLen = Math.hypot(sample.x - before.x, sample.y - before.y) || 1;
  const tx = (sample.x - before.x) / tangentLen;
  const ty = (sample.y - before.y) / tangentLen;
  const r = P.ballRadius;

  for (const cutOffset of [0, 8]) {
    const target = makeBall(
      1,
      'solid',
      sample.x + tx * r * 2 - ty * cutOffset,
      sample.y + ty * r * 2 + tx * cutOffset
    );
    const balls = [cue, target];
    const preview = computeCurvePreview(
      cue,
      0,
      0.45,
      1,
      'curve_left',
      balls,
      null,
      false,
      true
    );
    assert.ok(preview.ghostBall, `curve should hit target (cut ${cutOffset})`);
    assert.ok(preview.targetPath.length > 0, `target guide must exist (cut ${cutOffset})`);
    const guideEnd = preview.targetPath[preview.targetPath.length - 1].to;
    const guideLength = pathLength(preview.targetPath);
    assert.ok(
      guideLength > 190,
      `target guide must show its real rolling length, got ${guideLength.toFixed(1)}`
    );

    const engineBalls = [makeBall(0, 'cue', cue.x, cue.y), makeBall(1, 'solid', target.x, target.y)];
    strikeCueBall(engineBalls, 0, 0.45, 1, 'curve_left');
    settle(engineBalls);
    const actual = engineBalls.find((b) => b.id === 1)!;
    const error = Math.hypot(actual.x - guideEnd.x, actual.y - guideEnd.y);
    assert.ok(
      error < 12,
      `cut ${cutOffset}: engine target ends at (${actual.x.toFixed(1)}, ${actual.y.toFixed(1)}), guide at (${guideEnd.x.toFixed(1)}, ${guideEnd.y.toFixed(1)}), error ${error.toFixed(1)}px`
    );
  }
});

check('Jebson low-power curve preview matches an actual 8% shot', () => {
  const cue = makeBall(0, 'cue', 180, 250);
  const r = P.ballRadius;
  for (const cutOffset of [0, -6]) {
    const target = makeBall(1, 'solid', cue.x + r * 2 + 12, cue.y + cutOffset);
    const preview = computeCurvePreview(
      cue,
      0,
      0.08,
      1,
      'curve_left',
      [cue, target],
      null,
      false,
      true
    );
    assert.ok(preview.ghostBall, `low-power curve should hit target (cut ${cutOffset})`);
    assert.ok(preview.targetPath.length > 0);
    const guideEnd = preview.targetPath[preview.targetPath.length - 1].to;
    const engineBalls = [
      makeBall(0, 'cue', cue.x, cue.y),
      makeBall(1, 'solid', target.x, target.y),
    ];
    strikeCueBall(engineBalls, 0, 0.08, 1, 'curve_left');
    settle(engineBalls);
    const actual = engineBalls.find((b) => b.id === 1)!;
    const error = Math.hypot(actual.x - guideEnd.x, actual.y - guideEnd.y);
    assert.ok(
      error < 5,
      `8% curve cut ${cutOffset}: guide (${guideEnd.x.toFixed(1)}, ${guideEnd.y.toFixed(1)}) vs engine (${actual.x.toFixed(1)}, ${actual.y.toFixed(1)}), error ${error.toFixed(1)}px`
    );
  }
});

check('normal curve-shot guide is about twice as long and still follows the real arc', () => {
  assert.equal(NORMAL_CURVE_GUIDE_LENGTH, 244, 'ordinary curve aiming shows ~2x the old 122px');
  const cue = makeBall(0, 'cue', 180, 250);
  const normal = computeCurvePreview(
    cue,
    0,
    0.75,
    1,
    'curve_left',
    [cue],
    null,
    false,
    false
  );
  const enhanced = computeCurvePreview(
    cue,
    0,
    0.75,
    1,
    'curve_left',
    [cue],
    null,
    false,
    true
  );
  const normalLength = pointPathLength(normal.shortPoints);
  const fullPreviewLength = pointPathLength(enhanced.points);
  assert.ok(
    normalLength >= 238 && normalLength <= 258,
    `ordinary guide should draw ~244px of arc, got ${normalLength.toFixed(1)}`
  );
  assert.ok(
    normalLength > 122 * 1.9 && normalLength < 122 * 2.1,
    `ordinary guide must be about twice the old 122px, got ${normalLength.toFixed(1)}`
  );
  assert.ok(
    fullPreviewLength > normalLength * 1.5,
    'Jebson full curve preview remains longer than the ordinary guide'
  );
  // The extra length is the same physically integrated curve, not a straight extension.
  assert.ok(normal.shortPoints.length > 20);
  const bendy = computeCurvePreview(
    cue,
    0,
    0.35,
    1,
    'curve_left',
    [cue],
    null,
    false,
    false
  );
  const bendyLength = pointPathLength(bendy.shortPoints);
  const first = bendy.shortPoints[0];
  const last = bendy.shortPoints[bendy.shortPoints.length - 1];
  assert.ok(
    Math.hypot(last.x - first.x, last.y - first.y) < bendyLength * 0.96,
    'displayed guide bends to reflect lateral curve spin'
  );
});

console.log(`\nJebson preview checks passed: ${passed}`);
