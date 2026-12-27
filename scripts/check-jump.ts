import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import {
  computeShotSpeed,
  createEmptyShotTelemetry,
  stepPhysics,
  strikeCueBall,
} from '../src/engine/physics';
import { computeJumpPreview } from '../src/engine/trajectory';
import type { Ball, BallGroup } from '../src/types/game';

const P = GAME_CONFIG.physics;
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

/** Jump launch horizontal speed, flight time and landing speed for a given charge power. */
function jumpFlight(power: number, multiplier = 1) {
  const vh = computeShotSpeed(power, multiplier) * P.jumpHorizontalScale;
  const vz = P.jumpMinVz + (P.jumpMaxVz - P.jumpMinVz) * power;
  const flightTime = (2 * vz) / P.jumpGravity;
  const landingDist = (vh / P.jumpAirDrag) * (1 - Math.exp(-P.jumpAirDrag * flightTime));
  const landingSpeed = vh * Math.exp(-P.jumpAirDrag * flightTime);
  return { vh, vz, flightTime, landingDist, landingSpeed };
}

const cueAtHead = makeBall(0, 'cue', 20, 250);

check('full-power jump landing distance and landing speed are halved vs the old 0.84 scale', () => {
  const now = jumpFlight(1);
  // What the same shot produced before the nerf (jumpHorizontalScale was 0.84).
  const oldVh = computeShotSpeed(1) * 0.84;
  const oldFlightTime = (2 * P.jumpMaxVz) / P.jumpGravity;
  const oldLandingDist = (oldVh / P.jumpAirDrag) * (1 - Math.exp(-P.jumpAirDrag * oldFlightTime));
  const oldLandingSpeed = oldVh * Math.exp(-P.jumpAirDrag * oldFlightTime);

  assert.ok(Math.abs(now.landingDist / oldLandingDist - 0.5) < 0.01, `landing distance ${now.landingDist.toFixed(1)} vs old ${oldLandingDist.toFixed(1)}`);
  assert.ok(Math.abs(now.landingSpeed / oldLandingSpeed - 0.5) < 0.01, `landing speed ${now.landingSpeed.toFixed(1)} vs old ${oldLandingSpeed.toFixed(1)}`);
});

check('preview landing matches the analytic flight, and the engine lands there at the reduced speed', () => {
  const preview = computeJumpPreview(cueAtHead, 0, 1, 1, false, false);
  const flight = jumpFlight(1);
  const expectedX = cueAtHead.x + flight.landingDist;
  assert.ok(Math.abs(preview.landing.x - expectedX) < 1e-6, `preview x ${preview.landing.x} vs ${expectedX}`);

  const balls = [makeBall(0, 'cue', 20, 250)];
  const launchSpeed = strikeCueBall(balls, 0, 1, 1, 'jump');
  assert.ok(Math.abs(launchSpeed - flight.vh) < 1e-9);
  assert.ok(Math.abs((balls[0].vz ?? 0) - flight.vz) < 1e-9);

  const telemetry = createEmptyShotTelemetry();
  let previousVz = balls[0].vz ?? 0;
  let landing: { x: number; speed: number } | null = null;
  let maxZ = 0;
  for (let frame = 0; frame < 60 * 10; frame++) {
    stepPhysics(balls, 1 / 60, telemetry, TABLE_GEOMETRY, 0, () => 0.5, null, false);
    maxZ = Math.max(maxZ, balls[0].z ?? 0);
    const vz = balls[0].vz ?? 0;
    // Descent (vz < 0) flips back to >= 0 on the first touchdown/bounce.
    if (!landing && previousVz < 0 && vz >= 0) {
      landing = { x: balls[0].x, speed: Math.hypot(balls[0].vx, balls[0].vy) };
    }
    previousVz = vz;
  }

  assert.ok(landing, 'the engine must produce a first landing');
  assert.ok(
    Math.abs(landing.x - preview.landing.x) <= flight.vh / 60 + 1,
    `engine landing x ${landing.x.toFixed(1)} vs preview ${preview.landing.x.toFixed(1)}`
  );
  assert.ok(
    Math.abs(landing.speed / flight.landingSpeed - 1) < 0.02,
    `engine landing speed ${landing.speed.toFixed(1)} vs expected ${flight.landingSpeed.toFixed(1)}`
  );
  assert.ok(maxZ >= 2 * P.ballRadius, 'full-power jump must still clear a full blocking ball');
});

check('landing halo grows to 150% diameter, while Jebson keeps a fixed precise ring', () => {
  const glowAt = (power: number, multiplier = 1): number =>
    computeJumpPreview(cueAtHead, 0, power, multiplier, false, false).landingGlowScale;
  const jebsonAt = (power: number, multiplier = 1): number =>
    computeJumpPreview(cueAtHead, 0, power, multiplier, true, false).landingGlowScale;
  const cap = 1 + P.jumpLandingGlowMaxGrowth;
  assert.equal(P.jumpLandingGlowMaxGrowth, 0.5, 'normal landing halo should cap at 150%');
  const minimum = glowAt(P.jumpMinEffectivePower);
  assert.ok(minimum > 1 && minimum < 1.1, `minimum-power marker scale ${minimum}`);

  let previous = 0;
  for (const power of [0.15, 0.32, 0.5, 0.65, 0.8, 1]) {
    const scale = glowAt(power);
    assert.ok(scale >= previous - 1e-9, `marker shrank at power ${power}: ${scale} < ${previous}`);
    assert.ok(scale <= cap + 1e-9, `marker exceeded the cap at power ${power}: ${scale}`);
    previous = scale;
  }
  assert.ok(Math.abs(glowAt(1) - cap) < 1e-9, 'full-power jump must show the capped marker');
  assert.ok(glowAt(1, 2) <= cap + 1e-9, 'Lawrence jump marker must respect the cap');
  assert.ok(glowAt(0.5, 2) > glowAt(0.5), 'a longer jump shows a larger marker');
  for (const power of [0.32, 0.6, 1]) {
    assert.equal(jebsonAt(power), 1, `Jebson landing ring must stay fixed at power ${power}`);
  }
  assert.equal(jebsonAt(1, 2), 1, 'Jebson landing ring must stay fixed for Lawrence-length jumps');
});

check('jump still clears a blocking ball and reaches the ball behind it', () => {
  const cue = makeBall(0, 'cue', 200, 250);
  const blocker = makeBall(1, 'solid', 280, 250);
  const target = makeBall(2, 'solid', 480, 250);
  const balls = [cue, blocker, target];
  strikeCueBall(balls, 0, 0.6, 1, 'jump');
  const telemetry = createEmptyShotTelemetry();

  let firstHit: { a: number; b: number } | null = null;
  for (let frame = 0; frame < 60 * 10 && !firstHit; frame++) {
    const result = stepPhysics(balls, 1 / 60, telemetry, TABLE_GEOMETRY, 0, () => 0.5, null, false);
    const first = telemetry.ballCollisions[0];
    if (first) firstHit = { a: first.ballAId, b: first.ballBId };
    if (result.allBallsStopped) break;
  }

  assert.ok(firstHit, 'the jump must hit something');
  assert.ok(
    firstHit.a === 0 || firstHit.b === 0,
    `first contact must involve the cue ball, got ${firstHit.a}->${firstHit.b}`
  );
  assert.ok(
    firstHit.a === 2 || firstHit.b === 2,
    `cue must fly over blocker 1 and hit target 2, got ${firstHit.a}->${firstHit.b}`
  );
  assert.ok(blocker.vx === 0 && blocker.vy === 0 && blocker.x === 280, 'blocker must stay untouched');
});

console.log(`\nJump balance checks passed: ${passed}`);
