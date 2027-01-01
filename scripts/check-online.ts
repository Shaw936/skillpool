import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import {
  createEmptyShotTelemetry,
  stepPhysics,
  strikeCueBall,
} from '../src/engine/physics';
import {
  cloneConveyorBelts,
  CONVEYOR_INITIAL_SIZE_SCALE,
  CONVEYOR_MIN_SIZE_SCALE,
  createConveyorBelt,
  parseSharedConveyorBelts,
  parseSharedConveyorPreview,
  type ConveyorPreviewState,
} from '../src/skills/celeste';
import type { Ball, BallGroup, ConveyorBeltState } from '../src/types/game';

const { railWidth, playWidth: W, playHeight: H } = GAME_CONFIG.table;

function makeBall(
  id: number,
  group: BallGroup,
  x: number,
  y: number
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
  };
}

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('wire belts normalize direction, clamp the anchor, keep expiry flag and survive JSON', () => {
  const raw = [
    {
      id: 7,
      owner: 1,
      x: 500,
      y: 250,
      dirX: 3,
      dirY: 4,
      sizeScale: 0.5625,
      awaitingOwnerNextTurn: true,
    },
  ];
  const parsed = parseSharedConveyorBelts(JSON.parse(JSON.stringify(raw)));
  assert.ok(parsed);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 7);
  assert.equal(parsed[0].owner, 1);
  assert.equal(parsed[0].x, 500);
  assert.equal(parsed[0].y, 250);
  assert.ok(Math.abs(parsed[0].dirX - 0.6) < 1e-12);
  assert.ok(Math.abs(parsed[0].dirY - 0.8) < 1e-12);
  assert.equal(
    parsed[0].sizeScale,
    CONVEYOR_MIN_SIZE_SCALE,
    'a legacy scale below the new floor normalizes to the capped three-step size'
  );
  assert.equal(parsed[0].awaitingOwnerNextTurn, true);
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)), parsed);

  const overhang = parseSharedConveyorBelts([
    { id: 1, owner: 2, x: -9999, y: H + 9999, dirX: 0, dirY: -2, awaitingOwnerNextTurn: false },
  ]);
  assert.ok(overhang);
  assert.equal(overhang[0].x, -railWidth);
  assert.equal(overhang[0].y, H + railWidth);
  assert.equal(overhang[0].dirY, -1);
  assert.equal(
    overhang[0].sizeScale,
    CONVEYOR_INITIAL_SIZE_SCALE,
    'older wires without a size scale start at the current initial 85% size'
  );
  assert.equal(overhang[0].awaitingOwnerNextTurn, false);
});

check('wire belt parsing keeps one latest belt per owner and rejects malformed entries', () => {
  const raw = [
    null,
    'garbage',
    { id: 1, owner: 0, x: 500, y: 250, dirX: 1, dirY: 0 },
    { id: 2, owner: 1, x: 500, y: 250, dirX: 0, dirY: 0 },
    { id: 3, owner: 1, x: NaN, y: 250, dirX: 1, dirY: 0 },
    { id: 4.5, owner: 1, x: 500, y: 250, dirX: 1, dirY: 0 },
    { id: 5, owner: 1, x: 400, y: 200, dirX: 1, dirY: 0, awaitingOwnerNextTurn: 'yes' },
    { id: 6, owner: 2, x: 700, y: 300, dirX: 0, dirY: 1, awaitingOwnerNextTurn: true },
    {
      id: 8,
      owner: 1,
      x: 450,
      y: 220,
      dirX: -1,
      dirY: 0,
      sizeScale: 0.1,
      awaitingOwnerNextTurn: true,
    },
  ];
  const parsed = parseSharedConveyorBelts(raw);
  assert.ok(parsed);
  assert.equal(parsed.length, 2);
  const p1 = parsed.find((belt) => belt.owner === 1);
  const p2 = parsed.find((belt) => belt.owner === 2);
  assert.equal(p1?.id, 8, 'latest valid belt from the same owner wins');
  assert.equal(p1?.dirX, -1);
  assert.equal(p1?.sizeScale, CONVEYOR_MIN_SIZE_SCALE);
  assert.equal(p1?.awaitingOwnerNextTurn, true);
  assert.equal(p2?.id, 6);
  assert.equal(p2?.awaitingOwnerNextTurn, true);

  assert.equal(parseSharedConveyorBelts(undefined), null, 'missing field from an old client');
  assert.equal(parseSharedConveyorBelts(null), null);
  assert.equal(parseSharedConveyorBelts('bad'), null);
  assert.deepEqual(parseSharedConveyorBelts([]), []);
});

check('cloneConveyorBelts isolates snapshots from later local mutations', () => {
  const original = [createConveyorBelt(1, 1, { x: 500, y: 250 }, Math.PI / 3)];
  const copy = cloneConveyorBelts(original);
  assert.deepEqual(copy, original);
  assert.notEqual(copy[0], original[0]);
  copy[0].x = 999;
  copy[0].awaitingOwnerNextTurn = true;
  copy[0].sizeScale = 0.25;
  assert.equal(original[0].x, 500);
  assert.equal(original[0].awaitingOwnerNextTurn, false);
  assert.equal(original[0].sizeScale, CONVEYOR_INITIAL_SIZE_SCALE);
});

check('placement preview wire state validates both stages, clamps its anchor and normalizes angle', () => {
  const raw: ConveyorPreviewState = {
    x: -9999,
    y: 0,
    angleRad: Math.PI * 3,
    stage: 'direction',
  };
  const parsed = parseSharedConveyorPreview(JSON.parse(JSON.stringify(raw)));
  assert.ok(parsed);
  assert.equal(parsed.x, -railWidth);
  assert.equal(parsed.y, 0);
  assert.ok(Math.abs(parsed.angleRad - Math.PI) < 1e-12);
  assert.equal(parsed.stage, 'direction');
  assert.deepEqual(parseSharedConveyorPreview(JSON.parse(JSON.stringify(parsed))), parsed);

  const position = parseSharedConveyorPreview({ x: W + 9999, y: H + 9999, angleRad: -Math.PI / 2, stage: 'position' });
  assert.deepEqual(position, { x: W + railWidth, y: H + railWidth, angleRad: -Math.PI / 2, stage: 'position' });
  assert.equal(parseSharedConveyorPreview(null), null);
  assert.equal(parseSharedConveyorPreview(undefined), null);
  assert.equal(parseSharedConveyorPreview({ x: 1, y: 2, angleRad: 0, stage: 'bad' }), null);
  assert.equal(parseSharedConveyorPreview({ x: NaN, y: 2, angleRad: 0, stage: 'position' }), null);
  assert.equal(parseSharedConveyorPreview({ x: 1, y: 2, angleRad: Infinity, stage: 'position' }), null);
});

check('shooter and remote replay the same pre-shot wire snapshot bit-identically through the belt', () => {
  const rawBelts = [
    createConveyorBelt(3, 1, { x: 640, y: 250 }, 0),
    createConveyorBelt(4, 2, { x: 280, y: 150 }, Math.PI / 2),
  ];
  const wire = JSON.parse(JSON.stringify(cloneConveyorBelts(rawBelts))) as unknown;
  const beltsA = parseSharedConveyorBelts(wire);
  const beltsB = parseSharedConveyorBelts(wire);
  assert.ok(beltsA && beltsB);

  const makeWorld = (): Ball[] => [
    makeBall(0, 'cue', 430, 250),
    makeBall(1, 'solid', 730, 250),
    makeBall(2, 'solid', 304, 150),
    makeBall(9, 'stripe', 600, 220),
    makeBall(10, 'stripe', 820, 140),
  ];
  const run = (belts: ConveyorBeltState[]) => {
    const balls = makeWorld();
    const telemetry = createEmptyShotTelemetry();
    const entryImpulseGranted = new Map<number, number>();
    const cueHitBallIds = new Set<number>();
    const speed = strikeCueBall(balls, 0, 0.55);
    assert.ok(speed > 0);
    let frames = 0;
    for (let i = 0; i < 600; i++) {
      const result = stepPhysics(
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
        { belts, entryImpulseGranted, cueHitBallIds }
      );
      frames++;
      if (result.allBallsStopped) break;
      assert.ok(i < 599, 'shot should settle within the test budget');
    }
    return { balls, telemetry, entryImpulseGranted, cueHitBallIds, frames };
  };

  const a = run(beltsA);
  const b = run(beltsB);
  assert.deepEqual(a.balls, b.balls, 'both clients must finish with identical ball state');
  assert.deepEqual(a.telemetry, b.telemetry, 'both clients must see identical contacts and rails');
  assert.deepEqual([...a.entryImpulseGranted], [...b.entryImpulseGranted]);
  assert.deepEqual([...a.cueHitBallIds], [...b.cueHitBallIds]);
  assert.equal(a.frames, b.frames);

  // Make sure the scenario actually exercised Celeste's networked force tiers.
  assert.equal(a.entryImpulseGranted.get(0), GAME_CONFIG.skills.celeste.drive.cue.entryBoost);
  assert.ok(a.cueHitBallIds.size >= 1, 'the real cue ball should strike at least one object ball');
  const offCenterOther = a.balls.find((ball) => ball.id === 2);
  const startOther = makeWorld().find((ball) => ball.id === 2);
  assert.ok(offCenterOther && startOther);
  assert.ok(
    !offCenterOther.pocketed ? Math.abs(offCenterOther.x - 280) < Math.abs(startOther.x - 280) : true,
    'an untouched off-center ball should be centered by the opponent-owned belt'
  );
});

console.log(`\nOnline sync checks passed: ${passed}`);
