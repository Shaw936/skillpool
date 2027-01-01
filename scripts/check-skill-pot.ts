import assert from 'node:assert/strict';
import { GAME_CONFIG, TABLE_GEOMETRY } from '../src/config/gameConfig';
import {
  createEmptyShotTelemetry,
  spawnRudeusClones,
  stepMikasaGrapple,
  stepPhysics,
} from '../src/engine/physics';
import { computeRudeusClonePreviews } from '../src/engine/trajectory';
import type {
  ConveyorPhysicsContext,
  GhostConductionState,
  RailWarpState,
  RezePhysicsContext,
  ShockwaveTriggerState,
} from '../src/engine/physics';
import { createConveyorBelt } from '../src/skills/celeste';
import { filterOwnTargetPotIds, findSkillPot } from '../src/skillPot';
import { createInitialMatchState } from '../src/rules/eightBallRules';
import {
  applyShotSkillUpdate,
  createInitialSkillState,
  isRezeBombBurnBall,
  resolveRudeusCueSelection,
  shouldSpawnRezeBomb,
} from '../src/skills/skillManager';
import type {
  Ball,
  BallGroup,
  CharacterId,
  MikasaGrappleState,
  RezeBombState,
  ShotTelemetry,
  SkillPotCharacter,
} from '../src/types/game';

const P = GAME_CONFIG.physics;
const DT = P.fixedDt;
const PK = TABLE_GEOMETRY.pockets; // [0]=top-left, [1]=top-mid, [2]=top-right, [3]=bottom-left, [4]=bottom-mid, [5]=bottom-right

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

function makeBall(
  id: number,
  x: number,
  y: number,
  vx = 0,
  vy = 0,
  group?: BallGroup
): Ball {
  const g: BallGroup =
    group ?? (id === 0 ? 'cue' : id <= 7 ? 'solid' : id === 8 ? 'eight' : 'stripe');
  return {
    id,
    group: g,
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

function settled(balls: readonly Ball[]): boolean {
  return balls.every(
    (b) =>
      b.pocketed ||
      (b.vx === 0 && b.vy === 0 && (b.z ?? 0) === 0 && (b.vz ?? 0) === 0)
  );
}

interface StepOpts {
  cushionDeviationDeg?: number;
  ghostPassGroup?: 'solid' | 'stripe' | 'red' | 'color' | null;
  ghostPassEight?: boolean;
  shockwaveState?: ShockwaveTriggerState;
  railWarpState?: RailWarpState;
  ghostConductionState?: GhostConductionState;
  rezeCtx?: RezePhysicsContext;
  pocketScale?: number;
  conveyorCtx?: ConveyorPhysicsContext;
}

function stepOnce(balls: Ball[], telemetry: ShotTelemetry, o: StepOpts = {}) {
  return stepPhysics(
    balls,
    DT,
    telemetry,
    TABLE_GEOMETRY,
    o.cushionDeviationDeg ?? 0,
    () => 0.5,
    o.ghostPassGroup ?? null,
    o.ghostPassEight ?? false,
    o.shockwaveState,
    o.railWarpState,
    o.ghostConductionState,
    undefined,
    o.rezeCtx,
    o.pocketScale ?? 1,
    o.conveyorCtx
  );
}

function settle(balls: Ball[], telemetry: ShotTelemetry, o: StepOpts = {}, maxFrames = 900): void {
  for (let f = 0; f < maxFrames; f++) {
    stepOnce(balls, telemetry, o);
    if (settled(balls)) return;
  }
}

function influenced(telemetry: ShotTelemetry, character: SkillPotCharacter): number[] {
  return telemetry.skillInfluencedBallIds?.[character] ?? [];
}

function unitTo(from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  return { x: dx / len, y: dy / len, len };
}

function at(from: { x: number; y: number }, u: { x: number; y: number }, dist: number) {
  return { x: from.x + u.x * dist, y: from.y + u.y * dist };
}

// ---------------------------------------------------------------------------
// Shared gates: active flag alone never attributes, unrelated influence ignored
// ---------------------------------------------------------------------------

check('inactive active-only skills never attribute, even with recorded influence', () => {
  const activeOnly: SkillPotCharacter[] = ['lawrence', 'jebson', 'yun', 'rudeus', 'mikasa', 'weaver'];
  for (const character of activeOnly) {
    const telemetry = createEmptyShotTelemetry();
    telemetry.skillInfluencedBallIds = { [character]: [3] };
    assert.equal(findSkillPot(character, false, [3], telemetry), null, character);
    assert.equal(findSkillPot(character, true, [3], telemetry), 3, character);
  }
});

check('active skill with no real recorded influence cannot attribute a pot', () => {
  const all: CharacterId[] = [
    'lawrence',
    'jebson',
    'yun',
    'rudeus',
    'reze',
    'mikasa',
    'celeste',
    'weaver',
  ];
  for (const character of all) {
    const empty = createEmptyShotTelemetry();
    assert.equal(findSkillPot(character, true, [1, 2], empty), null, `${character} empty`);
    const otherBall = createEmptyShotTelemetry();
    otherBall.skillInfluencedBallIds = { [character]: [9] };
    assert.equal(
      findSkillPot(character, true, [1, 2], otherBall),
      null,
      `${character} unrelated ball`
    );
  }
});

check('esdeath is never attributed; scored order returns the first influenced ball', () => {
  const telemetry = createEmptyShotTelemetry();
  telemetry.skillInfluencedBallIds = { lawrence: [4, 5], reze: [5] };
  (telemetry.skillInfluencedBallIds as Record<string, number[]>).esdeath = [5];
  assert.equal(findSkillPot('esdeath', true, [5], telemetry), null);
  assert.equal(findSkillPot('lawrence', true, [1, 5, 4], telemetry), 5);
  assert.equal(findSkillPot('lawrence', true, [1, 3], telemetry), null);
});

// ---------------------------------------------------------------------------
// Lawrence: powered first contact, shockwave push, enlarged pocket drop
// ---------------------------------------------------------------------------

check('Lawrence first-contact shockwave marks pushed ball and credits the real pot', () => {
  const balls = [makeBall(0, 160, 60, -900, 0), makeBall(1, 60, 60), makeBall(2, 20, 20)];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry, { shockwaveState: { armed: true } });
  const ids = influenced(telemetry, 'lawrence');
  assert.ok(ids.includes(1), `first-contact seed missing: ${ids}`);
  assert.ok(ids.includes(2), `shockwave seed missing: ${ids}`);
  assert.ok(telemetry.pocketedBallIds.includes(2), `ball 2 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(findSkillPot('lawrence', true, [2], telemetry), 2);
  assert.equal(findSkillPot('lawrence', false, [2], telemetry), null);
});

check('Lawrence without armed shockwave neither pushes nor attributes the same rim ball', () => {
  const balls = [makeBall(0, 160, 60, -900, 0), makeBall(1, 60, 60), makeBall(2, 20, 20)];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry);
  assert.ok(!telemetry.pocketedBallIds.includes(2));
  assert.equal(influenced(telemetry, 'lawrence').length, 0);
  assert.equal(findSkillPot('lawrence', true, [2], telemetry), null);
});

check('Lawrence enlarged pocket credits a ball captured only outside the base mouth radius', () => {
  const balls = [makeBall(2, 18, 18, 20, 0)];
  const telemetry = createEmptyShotTelemetry();
  stepOnce(balls, telemetry, { pocketScale: GAME_CONFIG.skills.lawrence.pocketScaleMax });
  assert.ok(balls[0].pocketed, 'scaled capture radius should have potted the rim ball');
  assert.ok(influenced(telemetry, 'lawrence').includes(2));
  assert.equal(findSkillPot('lawrence', true, [2], telemetry), 2);
});

check('the same rim ball without pocket enlargement is not captured or credited', () => {
  const balls = [makeBall(2, 18, 18, 20, 0)];
  const telemetry = createEmptyShotTelemetry();
  for (let i = 0; i < 12; i++) stepOnce(balls, telemetry, { pocketScale: 1 });
  assert.equal(balls[0].pocketed, false);
  assert.equal(influenced(telemetry, 'lawrence').length, 0);
  assert.equal(findSkillPot('lawrence', true, [2], telemetry), null);
});

check('Lawrence full-charge pocket cap 1.25 no longer captures the old 1.35 rim ball', () => {
  const balls = [makeBall(2, 20, 20, 20, 0)];
  const telemetry = createEmptyShotTelemetry();
  stepOnce(balls, telemetry, { pocketScale: GAME_CONFIG.skills.lawrence.pocketScaleMax });
  assert.equal(balls[0].pocketed, false);
  assert.equal(influenced(telemetry, 'lawrence').length, 0);
});

// ---------------------------------------------------------------------------
// Rudeus: only a phantom clone's real contact seeds attribution
// ---------------------------------------------------------------------------

check('Rudeus clone contact seeds the struck ball and credits its real pot', () => {
  const cloneOffset = GAME_CONFIG.skills.rudeus.cloneLateralOffset;
  const cue = makeBall(0, 500 + cloneOffset, 400, 0, -900);
  const balls = [cue];
  spawnRudeusClones(balls, -Math.PI / 2);
  const leftClone = balls.find((b) => b.id === -1);
  assert.ok(leftClone && Math.abs(leftClone.x - 500) < 1e-6);
  balls.push(makeBall(3, 500, 200));
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry);
  const ids = influenced(telemetry, 'rudeus');
  assert.ok(ids.includes(3), `clone contact seed missing: ${ids}`);
  assert.ok(!ids.includes(0), 'real cue ball contact must not seed rudeus');
  assert.ok(telemetry.pocketedBallIds.includes(3), `ball 3 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(findSkillPot('rudeus', true, [3], telemetry), 3);
  assert.equal(findSkillPot('rudeus', false, [3], telemetry), null);
});

check('Rudeus clones spawn one ball farther out and preview full-length guides', () => {
  const r = GAME_CONFIG.physics.ballRadius;
  const offset = GAME_CONFIG.skills.rudeus.cloneLateralOffset;
  assert.ok(
    offset - 2 * r >= 2 * r - 1e-9,
    `clone edge gap ${offset - 2 * r} should be at least one ball diameter ${2 * r}`
  );
  const cue = makeBall(0, 120, 250);
  const guides = computeRudeusClonePreviews(cue, 0, [cue]);
  assert.equal(guides.length, 2, 'both unobstructed clones should preview');
  for (const guide of guides) {
    assert.ok(
      Math.abs(Math.hypot(guide.position.x - cue.x, guide.position.y - cue.y) - offset) < 1e-6,
      'guide clone should sit at the configured lateral spawn offset'
    );
    const first = guide.preview.cuePath[0];
    const last = guide.preview.cuePath[guide.preview.cuePath.length - 1];
    const len = Math.hypot(last.to.x - first.from.x, last.to.y - first.from.y);
    assert.ok(len > 700, `clone guide should extend to the far rail, got ${len.toFixed(1)} px`);
  }

  const rightPos = guides[1].position;
  const target = makeBall(3, 520, rightPos.y);
  const aimed = computeRudeusClonePreviews(cue, 0, [cue, target]);
  assert.equal(aimed.length, 2);
  const ghost = aimed[1].preview.ghostBall;
  assert.ok(ghost && Math.abs(ghost.x - (520 - 2 * r)) < 2, 'clone guide should mark its own contact point');
  assert.equal(aimed[0].preview.hitBallId, null, 'the other clone should not hit the target');
  assert.ok(
    !aimed[0].preview.ghostBall || aimed[0].preview.ghostBall.x > 700,
    'the other clone guide should continue to the far rail'
  );

  const blocked = computeRudeusClonePreviews(cue, 0, [cue, makeBall(4, guides[0].position.x, guides[0].position.y)]);
  assert.equal(blocked.length, 1, 'a clone whose spawn spot is occupied should not be previewed');
  assert.ok(blocked[0].position.x === guides[1].position.x);
});

check('the real cue ball potting the same ball without clones is not a Rudeus skill pot', () => {
  const balls = [makeBall(0, 500, 400, 0, -900), makeBall(3, 500, 200)];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry);
  assert.ok(telemetry.pocketedBallIds.includes(3), `ball 3 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(influenced(telemetry, 'rudeus').length, 0);
  assert.equal(findSkillPot('rudeus', true, [3], telemetry), null);
});

// ---------------------------------------------------------------------------
// Jebson: precise real-cushion bank only (no jaw/ice, no plain pot)
// ---------------------------------------------------------------------------

check('Jebson real-cushion bank that pots is credited only while active', () => {
  // Hits the top-right main rail at ~(600,14), rebounds steeply down-left into the bottom-mid pocket.
  const balls = [makeBall(3, 650, 320, -200, -1224)];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry);
  assert.ok(
    telemetry.cushionCollisions.some((c) => c.ballId === 3 && !c.isJaw && c.segmentId === 'top-right-rail'),
    'expected a real top-right rail hit'
  );
  assert.ok(telemetry.pocketedBallIds.includes(3), `ball 3 should be potted: ${telemetry.pocketedBallIds}`);
  assert.ok(influenced(telemetry, 'jebson').includes(3));
  assert.equal(findSkillPot('jebson', true, [3], telemetry), 3);
  assert.equal(findSkillPot('jebson', false, [3], telemetry), null);
});

check('Jebson active but a plain pot with no real cushion contact is not credited', () => {
  const balls = [makeBall(3, 500, 120, 0, -420)];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry);
  assert.ok(telemetry.pocketedBallIds.includes(3), `ball 3 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(influenced(telemetry, 'jebson').length, 0);
  assert.equal(findSkillPot('jebson', true, [3], telemetry), null);
});

check('Jebson jaw contact alone is not a real cushion bank', () => {
  const balls = [makeBall(3, 470, -20, 60, 0)];
  const telemetry = createEmptyShotTelemetry();
  for (let i = 0; i < 6; i++) stepOnce(balls, telemetry);
  assert.ok(
    telemetry.cushionCollisions.some((c) => c.ballId === 3 && c.isJaw),
    `expected a jaw hit: ${JSON.stringify(telemetry.cushionCollisions)}`
  );
  assert.equal(influenced(telemetry, 'jebson').length, 0);
  assert.equal(findSkillPot('jebson', true, [3], telemetry), null);
});

// ---------------------------------------------------------------------------
// Yun: ghosting needs true spatial overlap; rail warp seeds the real cue
// ---------------------------------------------------------------------------

check('Yun ghost overlap records the real overlap and credits the potted target', () => {
  const cueStart = { x: 300, y: 250 };
  const u = unitTo(cueStart, PK[0]);
  const solid = at(cueStart, u, 100);
  const own = at(cueStart, u, u.len - 45);
  const balls = [
    makeBall(0, cueStart.x, cueStart.y, u.x * 500, u.y * 500),
    makeBall(4, solid.x, solid.y, 0, 0, 'solid'),
    makeBall(5, own.x, own.y, 0, 0, 'stripe'),
  ];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry, { ghostPassGroup: 'solid', ghostPassEight: false });
  const ids = influenced(telemetry, 'yun');
  assert.ok(ids.includes(0), `cue ghost overlap seed missing: ${ids}`);
  assert.ok(!ids.includes(4), 'the phased-through solid ball was never moved');
  assert.ok(ids.includes(5), `collision propagation to the target missing: ${ids}`);
  assert.equal(balls[1].vx, 0, 'solid ball should have been ghosted through');
  assert.ok(telemetry.pocketedBallIds.includes(5), `ball 5 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(findSkillPot('yun', true, [5], telemetry), 5);
  assert.equal(findSkillPot('yun', false, [5], telemetry), null);
});

check('Yun ghost mode on but no real spatial overlap does not credit the same pot', () => {
  const cueStart = { x: 300, y: 250 };
  const u = unitTo(cueStart, PK[0]);
  const own = at(cueStart, u, u.len - 45);
  const balls = [
    makeBall(0, cueStart.x, cueStart.y, u.x * 500, u.y * 500),
    makeBall(4, 300, 100, 0, 0, 'solid'),
    makeBall(5, own.x, own.y, 0, 0, 'stripe'),
  ];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry, { ghostPassGroup: 'solid', ghostPassEight: false });
  assert.ok(telemetry.pocketedBallIds.includes(5), `ball 5 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(influenced(telemetry, 'yun').length, 0);
  assert.equal(findSkillPot('yun', true, [5], telemetry), null);
});

check('Yun rail warp seeds the cue ball and later real collisions propagate forward', () => {
  const balls = [makeBall(0, 700, 250, 800, 0), makeBall(5, 240, 250, 0, 0, 'stripe')];
  const telemetry = createEmptyShotTelemetry();
  const railWarpState: RailWarpState = { remainingWarps: 1 };
  settle(balls, telemetry, { railWarpState });
  const ids = influenced(telemetry, 'yun');
  assert.ok(ids.includes(0), `rail warp seed missing: ${ids}`);
  assert.ok(ids.includes(5), `post-warp real collision should propagate: ${ids}`);
  assert.equal(findSkillPot('yun', true, [5], telemetry), 5);
  assert.equal(findSkillPot('yun', false, [5], telemetry), null);
});

// ---------------------------------------------------------------------------
// Reze: blast impulse counts (including passive bombs), direct burns excluded
// ---------------------------------------------------------------------------

check('Reze missile shockwave credits the pushed pot but never the directly burned ball', () => {
  const blast = { x: 400, y: 250 };
  const toPocket = unitTo(blast, PK[0]);
  const pushed = at(blast, toPocket, 110);
  const balls = [
    makeBall(0, 200, 250, 700, 0),
    makeBall(1, 400, 250),
    makeBall(2, pushed.x, pushed.y),
  ];
  const telemetry = createEmptyShotTelemetry();
  const rezeCtx: RezePhysicsContext = {
    missileArmed: true,
    bombs: [],
    isOwnersBall: () => false,
  };
  settle(balls, telemetry, { rezeCtx });
  const ids = influenced(telemetry, 'reze');
  assert.ok(ids.includes(2), `shockwave seed missing: ${ids}`);
  assert.ok(!ids.includes(1), 'directly burned first ball must not be seeded');
  assert.deepEqual(telemetry.rezeBurnedBallIds, [1]);
  assert.ok(telemetry.pocketedBallIds.includes(2), `pushed ball should pot: ${telemetry.pocketedBallIds}`);
  assert.equal(findSkillPot('reze', true, [1], telemetry), null);
  assert.equal(findSkillPot('reze', true, [2], telemetry), 2);
  assert.equal(findSkillPot('reze', true, [1, 2], telemetry), 2);
});

check('Reze passive bomb keeps direction and only boosts the cue or a non-owned ball', () => {
  const cueBomb: RezeBombState = {
    id: 1,
    owner: 1,
    x: 300,
    y: 250,
    radius: GAME_CONFIG.skills.reze.bombRadius,
  };
  const cue = makeBall(0, 271, 250, 300, 0);
  const neighbor = makeBall(2, 300, 295);
  const cueTelemetry = createEmptyShotTelemetry();
  const cueCtx: RezePhysicsContext = {
    missileArmed: false,
    bombs: [cueBomb],
    isOwnersBall: () => true,
  };
  const cueResult = stepOnce([cue, neighbor], cueTelemetry, { rezeCtx: cueCtx });
  assert.equal(cueCtx.bombs.length, 0, 'bomb is consumed');
  assert.equal(cueResult.rezeBombTriggers?.[0]?.kind, 'boost');
  assert.equal(cueResult.rezeBombTriggers?.[0]?.ballId, 0);
  const cueSpeed = Math.hypot(cue.vx, cue.vy);
  assert.ok(cueSpeed > 300 * 1.18 && cueSpeed < 300 * 1.21, `cue speed ${cueSpeed}`);
  assert.ok(cue.vx > 0 && cue.vy === 0, 'cue direction is unchanged');
  assert.equal(neighbor.vx, 0, 'a nearby ball is not shoved');
  assert.equal(neighbor.vy, 0);
  assert.deepEqual(cueTelemetry.rezeBurnedBallIds ?? [], [], 'cue contact never burns a ball');

  const ballBomb: RezeBombState = { ...cueBomb, x: 400, y: 250 };
  const objectBall = makeBall(2, 371, 250, 250, 0, 'stripe');
  const neighbor2 = makeBall(3, 400, 295);
  const ballTelemetry = createEmptyShotTelemetry();
  const ballCtx: RezePhysicsContext = {
    missileArmed: false,
    bombs: [ballBomb],
    isOwnersBall: () => false,
  };
  const ballResult = stepOnce([objectBall, neighbor2], ballTelemetry, { rezeCtx: ballCtx });
  assert.equal(ballCtx.bombs.length, 0, 'bomb is consumed');
  assert.equal(ballResult.rezeBombTriggers?.[0]?.kind, 'boost');
  assert.equal(ballResult.rezeBombTriggers?.[0]?.ballId, 2);
  const ballSpeed = Math.hypot(objectBall.vx, objectBall.vy);
  assert.ok(ballSpeed > 250 * 1.18 && ballSpeed < 250 * 1.21, `object speed ${ballSpeed}`);
  assert.ok(objectBall.vx > 0 && objectBall.vy === 0, 'object ball keeps its line');
  assert.equal(objectBall.y, 250);
  assert.equal(neighbor2.vx, 0, 'no radial shockwave');
  assert.equal(neighbor2.vy, 0);
  assert.deepEqual(ballTelemetry.rezeBurnedBallIds ?? [], []);
  assert.equal(ballTelemetry.pocketedBallIds.length, 0);
});

check('Reze passive bomb boost credits a ball that pots along the boosted line', () => {
  const bomb: RezeBombState = {
    id: 1,
    owner: 1,
    x: 45,
    y: 45,
    radius: GAME_CONFIG.skills.reze.bombRadius,
  };
  const balls = [makeBall(0, 700, 250), makeBall(2, 80, 80, -250, -250)];
  const telemetry = createEmptyShotTelemetry();
  telemetry.shooterId = 1;
  const rezeCtx: RezePhysicsContext = {
    missileArmed: false,
    bombs: [bomb],
    isOwnersBall: () => false,
  };
  settle(balls, telemetry, { rezeCtx });
  assert.equal(rezeCtx.bombs.length, 0, 'bomb should have been consumed');
  const ids = influenced(telemetry, 'reze');
  assert.ok(ids.includes(2), `passive boost seed missing: ${ids}`);
  assert.ok(telemetry.pocketedBallIds.includes(2), `ball 2 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(findSkillPot('reze', false, [2], telemetry), 2);
});

check('Reze passive own-ball burn is a direct incineration and never attributed', () => {
  const bomb: RezeBombState = {
    id: 1,
    owner: 1,
    x: 70,
    y: 70,
    radius: GAME_CONFIG.skills.reze.bombRadius,
  };
  const balls = [makeBall(0, 700, 250, 30, 0), makeBall(2, 55, 55)];
  const telemetry = createEmptyShotTelemetry();
  const rezeCtx: RezePhysicsContext = {
    missileArmed: false,
    bombs: [bomb],
    isOwnersBall: (ball) => ball.id === 2,
  };
  settle(balls, telemetry, { rezeCtx });
  assert.ok(telemetry.pocketedBallIds.includes(2));
  assert.ok(telemetry.rezeBurnedBallIds?.includes(2));
  assert.equal(
    shouldSpawnRezeBomb({
      characterId: 'reze',
      isFoul: false,
      legallyPocketedOwnCount: 1,
      isGameOver: false,
      burnedBallIds: telemetry.rezeBurnedBallIds,
      activeOwnedBombCount: 0,
    }),
    false,
    'a passive-bomb score must not plant a fresh bomb'
  );
  assert.equal(influenced(telemetry, 'reze').length, 0);
  assert.equal(findSkillPot('reze', true, [2], telemetry), null);
  assert.equal(findSkillPot('reze', false, [2], telemetry), null);
});

check('Reze direct-burn exclusion also wins over recorded influence for both burn fields', () => {
  const telemetry = createEmptyShotTelemetry();
  telemetry.skillInfluencedBallIds = { reze: [1, 2] };
  telemetry.rezeBurnedBallIds = [1];
  assert.equal(findSkillPot('reze', true, [1], telemetry), null);
  assert.equal(findSkillPot('reze', true, [1, 2], telemetry), 2);
  telemetry.rezeMissileBurnedBallId = 2;
  assert.equal(findSkillPot('reze', true, [1, 2], telemetry), null);
});

// ---------------------------------------------------------------------------
// Mikasa: surface grapple pull knocks balls; grace-protected trigger and airborne mode do not
// ---------------------------------------------------------------------------

function makeSurfaceGrapple(overrides: Partial<MikasaGrappleState> = {}): MikasaGrappleState {
  return {
    active: true,
    mode: 'surface',
    phase: 'reeling',
    cableProgress: 1,
    anchorPoint: { x: 77, y: 0 },
    stopPoint: { x: 77, y: 15 },
    startPoint: { x: 77, y: 77 },
    totalDist: 62,
    dir: { x: 0, y: -1 },
    reelSpeed: 1360,
    draggedBallIds: [],
    ...overrides,
  };
}

check('Mikasa surface grapple knock seeds the struck ball and credits its real pot', () => {
  const cue = makeBall(0, 77, 77);
  const target = makeBall(2, 60, 60);
  const balls = [cue, target];
  const telemetry = createEmptyShotTelemetry();
  const grapple = makeSurfaceGrapple();
  let finished = false;
  for (let f = 0; f < 120; f++) {
    const res = stepMikasaGrapple(balls, grapple, DT, telemetry);
    if (res.finished) {
      finished = true;
      break;
    }
  }
  assert.ok(finished, 'grapple should reach its planted anchor');
  settle(balls, telemetry);
  const ids = influenced(telemetry, 'mikasa');
  assert.ok(ids.includes(2), `grapple knock seed missing: ${ids}`);
  assert.ok(target.pocketed, 'knocked ball should be potted');
  assert.ok(telemetry.pocketedBallIds.includes(2));
  assert.equal(findSkillPot('mikasa', true, [2], telemetry), 2);
  assert.equal(findSkillPot('mikasa', false, [2], telemetry), null);
});

check('Mikasa grace-protected trigger ball is not knocked or attributed', () => {
  const balls = [makeBall(0, 77, 77), makeBall(2, 60, 60)];
  const telemetry = createEmptyShotTelemetry();
  const grapple = makeSurfaceGrapple({ triggerBallId: 2, triggerGraceTimer: 0.05 });
  for (let f = 0; f < 120; f++) {
    const res = stepMikasaGrapple(balls, grapple, DT, telemetry);
    if (res.finished) break;
  }
  settle(balls, telemetry);
  assert.equal(balls[1].pocketed, false);
  assert.equal(influenced(telemetry, 'mikasa').length, 0);
  assert.equal(findSkillPot('mikasa', true, [2], telemetry), null);
});

check('Mikasa airborne grapple passes over balls without knocking or attributing', () => {
  const balls = [makeBall(0, 77, 77), makeBall(2, 60, 60)];
  const telemetry = createEmptyShotTelemetry();
  const grapple = makeSurfaceGrapple({ mode: 'airborne' });
  for (let f = 0; f < 120; f++) {
    const res = stepMikasaGrapple(balls, grapple, DT, telemetry);
    if (res.finished) break;
  }
  assert.equal(balls[1].vx, 0);
  assert.equal(balls[1].vy, 0);
  assert.equal(balls[1].pocketed, false);
  assert.equal(influenced(telemetry, 'mikasa').length, 0);
  assert.equal(findSkillPot('mikasa', true, [2], telemetry), null);
});

// ---------------------------------------------------------------------------
// Madeline (celeste): real belt mechanics
// ---------------------------------------------------------------------------

function makeConveyorCtx(
  belt: ReturnType<typeof createConveyorBelt>
): ConveyorPhysicsContext {
  return {
    belts: [belt],
    entryImpulseGranted: new Map(),
    cueHitBallIds: new Set(),
  };
}

check('celeste untouched ball resting on the belt centerline is not accelerated or credited', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const balls = [makeBall(0, 100, 100, 30, 0), makeBall(3, 500, 250)];
  const telemetry = createEmptyShotTelemetry();
  const conveyorCtx = makeConveyorCtx(belt);
  for (let i = 0; i < 12; i++) stepOnce(balls, telemetry, { conveyorCtx });
  assert.equal(balls[1].vx, 0);
  assert.equal(balls[1].vy, 0);
  assert.equal(influenced(telemetry, 'celeste').length, 0);
  assert.equal(findSkillPot('celeste', true, [3], telemetry), null);
  assert.equal(findSkillPot('celeste', false, [3], telemetry), null);
});

check('celeste off-center untouched ball only gets centerline pull and is credited', () => {
  const belt = createConveyorBelt(1, 1, { x: 500, y: 250 }, 0);
  const balls = [makeBall(0, 100, 100, 30, 0), makeBall(3, 500, 270)];
  const telemetry = createEmptyShotTelemetry();
  const conveyorCtx = makeConveyorCtx(belt);
  for (let i = 0; i < 3; i++) stepOnce(balls, telemetry, { conveyorCtx });
  assert.equal(balls[1].vx, 0, 'other tier gets no along-arrow drive');
  assert.ok(balls[1].vy < 0, 'off-center ball should be pulled toward the centerline');
  assert.ok(influenced(telemetry, 'celeste').includes(3));
  assert.equal(findSkillPot('celeste', true, [3], telemetry), 3);
  assert.equal(findSkillPot('celeste', false, [3], telemetry), 3);
});

check('celeste belt drives the cue into its target and credits the real pot', () => {
  const cueStart = { x: 400, y: 200 };
  const u = unitTo(cueStart, PK[0]);
  const belt = createConveyorBelt(1, 1, cueStart, Math.atan2(u.y, u.x));
  const targetStart = at(cueStart, u, 80);
  const balls = [
    makeBall(0, cueStart.x, cueStart.y),
    makeBall(2, targetStart.x, targetStart.y),
  ];
  const telemetry = createEmptyShotTelemetry();
  const conveyorCtx = makeConveyorCtx(belt);
  settle(balls, telemetry, { conveyorCtx }, 1200);
  const ids = influenced(telemetry, 'celeste');
  assert.ok(ids.includes(0), `belt-driven cue seed missing: ${ids}`);
  assert.ok(ids.includes(2), `cue-hit target should be marked via belt/collision: ${ids}`);
  assert.ok(telemetry.pocketedBallIds.includes(2), `ball 2 should be potted: ${telemetry.pocketedBallIds}`);
  assert.equal(findSkillPot('celeste', true, [2], telemetry), 2);
  // Persistent belt: the actual physical influence is credited even on a later shot without a new cast.
  assert.equal(findSkillPot('celeste', false, [2], telemetry), 2);
});

// ---------------------------------------------------------------------------
// Propagation direction rules (forward only, moving source only)
// ---------------------------------------------------------------------------

check('propagation: a moving marked ball marks its real collision partner', () => {
  const balls = [makeBall(2, 500, 250, 400, 0), makeBall(3, 560, 250)];
  const telemetry = createEmptyShotTelemetry();
  telemetry.skillInfluencedBallIds = { lawrence: [2] };
  for (let i = 0; i < 40; i++) stepOnce(balls, telemetry);
  assert.ok(telemetry.ballCollisions.length > 0);
  assert.ok(influenced(telemetry, 'lawrence').includes(3));
});

check('propagation: an unrelated moving ball striking a stationary marked ball is not marked', () => {
  const balls = [makeBall(3, 400, 250, 500, 0), makeBall(2, 500, 250)];
  const telemetry = createEmptyShotTelemetry();
  telemetry.skillInfluencedBallIds = { lawrence: [2] };
  for (let i = 0; i < 40; i++) stepOnce(balls, telemetry);
  assert.ok(telemetry.ballCollisions.length > 0);
  assert.deepEqual(influenced(telemetry, 'lawrence'), [2]);
});

check('propagation never runs backwards to an earlier collision when a ghost seed appears later', () => {
  const balls = [makeBall(0, 300, 250, 300, 0), makeBall(2, 400, 250)];
  const telemetry = createEmptyShotTelemetry();
  settle(balls, telemetry);
  assert.ok(
    telemetry.ballCollisions.some(
      (c) => (c.ballAId === 0 && c.ballBId === 2) || (c.ballAId === 2 && c.ballBId === 0)
    ),
    'cue must really collide with ball 2 before any ghost seed exists'
  );
  // Stage a later ghost overlap: park ball 2 away, send the cue through a solid ball.
  balls[0].x = 300;
  balls[0].y = 250;
  balls[0].vx = 400;
  balls[0].vy = 0;
  balls[1].x = 900;
  balls[1].y = 450;
  balls[1].vx = 0;
  balls[1].vy = 0;
  balls.push(makeBall(4, 350, 250, 0, 0, 'solid'));
  let seeded = false;
  for (let i = 0; i < 60; i++) {
    stepOnce(balls, telemetry, { ghostPassGroup: 'solid' });
    if (influenced(telemetry, 'yun').includes(0)) {
      seeded = true;
      break;
    }
  }
  assert.ok(seeded, 'late ghost overlap should seed the cue ball');
  assert.ok(!influenced(telemetry, 'yun').includes(2), 'earlier collision partner must not be back-filled');
});

check('an opposing bomb boosts an opponent ball along its line without earning BOOM', () => {
  const telemetry = createEmptyShotTelemetry();
  telemetry.shooterId = 2;
  const target = makeBall(2, 371, 250, 200, 0);
  stepOnce([target], telemetry, {
    rezeCtx: {
      missileArmed: false,
      bombs: [{ id: 1, owner: 1, x: 400, y: 250, radius: GAME_CONFIG.skills.reze.bombRadius }],
      isOwnersBall: () => false,
    },
  });
  assert.ok(target.vx > 200, 'opponent ball speeds up');
  assert.equal(target.vy, 0, 'direction is unchanged');
  assert.equal(influenced(telemetry, 'reze').includes(2), false, 'opponent never gets Reze BOOM credit');
  assert.equal(findSkillPot('reze', true, [2], telemetry), null);
});

check('Rudeus and Lawrence balance config: CD 2 and max pocket scale 1.25', () => {
  assert.equal(GAME_CONFIG.skills.rudeus.cooldownShots, 2);
  assert.equal(GAME_CONFIG.skills.lawrence.pocketScaleMax, 1.25);
  const initial = createInitialSkillState('rudeus');
  const fired = applyShotSkillUpdate(initial, 'eight_ball', false, 'rudeus').skill;
  assert.equal(fired.cooldownRemaining, 2, 'firing Triple Split starts a two-shot cooldown');
  const afterOne = applyShotSkillUpdate(fired, 'eight_ball', false, null).skill;
  assert.equal(afterOne.cooldownRemaining, 1);
  const afterTwo = applyShotSkillUpdate(afterOne, 'eight_ball', false, null).skill;
  assert.equal(afterTwo.cooldownRemaining, 0);
});

check('balance config: Reze cap 2 / CD 4, Jebson unified CD 4, Rudeus clone choice keeps other clones', () => {
  assert.equal(GAME_CONFIG.skills.reze.maxActiveBombsPerPlayer, 2);
  assert.equal(GAME_CONFIG.skills.reze.cooldownShots, 4);
  assert.equal(GAME_CONFIG.skills.jebson.cooldownShots, 4);
  for (const mode of ['eight_ball', 'snooker'] as const) {
    const fired = applyShotSkillUpdate(
      { ...createInitialSkillState('jebson'), isArmed: true },
      mode,
      false,
      'jebson'
    ).skill;
    assert.equal(fired.cooldownRemaining, 4, `Jebson ${mode} cooldown`);
  }
  const rezeFired = applyShotSkillUpdate(
    { ...createInitialSkillState('reze'), isArmed: true },
    'eight_ball',
    false,
    'reze'
  ).skill;
  assert.equal(rezeFired.cooldownRemaining, 4, 'Reze missile cooldown');

  const main = { x: 100, y: 100 };
  const clones = [
    { x: 80, y: 100 },
    { x: 120, y: 100 },
  ];
  const picked = resolveRudeusCueSelection(main, clones, { kind: 'clone', index: 0 });
  assert.deepEqual(picked?.cue, clones[0], 'chosen clone becomes the cue ball');
  assert.deepEqual(picked?.remainingClones, [clones[1]], 'the other clone keeps its position');
  assert.deepEqual(picked?.vanished, [main], 'only the old cue ball disappears');

  const pickedAgain = resolveRudeusCueSelection(
    picked!.cue,
    picked!.remainingClones,
    { kind: 'clone', index: 0 }
  );
  assert.deepEqual(pickedAgain?.cue, clones[1]);
  assert.deepEqual(pickedAgain?.remainingClones, []);
  assert.deepEqual(pickedAgain?.vanished, [clones[0]]);

  const keptMain = resolveRudeusCueSelection(main, clones, { kind: 'main' });
  assert.deepEqual(keptMain?.cue, main);
  assert.deepEqual(keptMain?.remainingClones, []);
  assert.deepEqual(keptMain?.vanished, clones);
  assert.equal(
    resolveRudeusCueSelection(main, clones, { kind: 'clone', index: 5 }),
    null,
    'an invalid clone index is rejected'
  );
});

check('Reze passive burn ownership: only Reze turn burns; opponent turn always boosts', () => {
  const base = {
    ruleMode: 'eight_ball' as const,
    currentPlayer: 1 as const,
    owner: 1 as const,
    ownerGroup: 'solid' as const,
    remainingOwnGroupCount: 3,
    ball: makeBall(1, 0, 0),
  };
  assert.equal(isRezeBombBurnBall(base), true, 'own group on own turn burns');
  assert.equal(isRezeBombBurnBall({ ...base, currentPlayer: 2 }), false, 'opponent turn never burns');
  assert.equal(
    isRezeBombBurnBall({ ...base, ball: makeBall(9, 0, 0, 0, 0, 'stripe') }),
    false,
    'opponent group on own turn only boosts'
  );
  assert.equal(
    isRezeBombBurnBall({ ...base, ball: makeBall(8, 0, 0, 0, 0, 'eight'), remainingOwnGroupCount: 0 }),
    true,
    'cleared onto the 8-ball on own turn burns'
  );
  assert.equal(
    isRezeBombBurnBall({ ...base, ball: makeBall(8, 0, 0, 0, 0, 'eight'), remainingOwnGroupCount: 1 }),
    false
  );
  assert.equal(
    isRezeBombBurnBall({
      ...base,
      ruleMode: 'snooker',
      ball: makeBall(1, 0, 0, 0, 0, 'red'),
    }),
    true,
    'snooker own turn burns any object ball'
  );
  assert.equal(
    isRezeBombBurnBall({
      ...base,
      ruleMode: 'snooker',
      currentPlayer: 2,
      ball: makeBall(1, 0, 0, 0, 0, 'red'),
    }),
    false,
    'snooker opponent turn only boosts'
  );
});

check('Reze missile burns and passive-bomb scores do not plant a new passive bomb', () => {
  const base = {
    characterId: 'reze' as const,
    isFoul: false,
    legallyPocketedOwnCount: 1,
    isGameOver: false,
    burnedBallIds: [] as number[],
    activeOwnedBombCount: 0,
  };
  assert.equal(shouldSpawnRezeBomb(base), true, 'normal legal score plants a bomb');
  assert.equal(
    shouldSpawnRezeBomb({ ...base, burnedBallIds: [1] }),
    false,
    'neither an active missile burn nor a passive-bomb burn plants a new bomb'
  );
  assert.equal(
    shouldSpawnRezeBomb({ ...base, burnedBallIds: undefined }),
    true,
    'a normal score with no burn record still plants a bomb'
  );
  assert.equal(
    shouldSpawnRezeBomb({ ...base, activeOwnedBombCount: GAME_CONFIG.skills.reze.maxActiveBombsPerPlayer }),
    false,
    'at the active cap no bomb is planted'
  );
  assert.equal(shouldSpawnRezeBomb({ ...base, isFoul: true }), false);
  assert.equal(shouldSpawnRezeBomb({ ...base, legallyPocketedOwnCount: 0 }), false);
  assert.equal(shouldSpawnRezeBomb({ ...base, characterId: 'lawrence' }), false);
});

check('an opposing conveyor moves the ball without earning BOOST', () => {
  const telemetry = createEmptyShotTelemetry();
  telemetry.shooterId = 2;
  const conveyorCtx = makeConveyorCtx(createConveyorBelt(1, 1, { x: 500, y: 250 }, 0));
  const balls = [makeBall(0, 100, 100, 30, 0), makeBall(3, 500, 270)];
  stepOnce(balls, telemetry, { conveyorCtx });
  assert.ok(balls[1].vy < 0);
  assert.equal(findSkillPot('celeste', true, [3], telemetry), null);
});

check('skill-pot floating text only considers own target balls, never opponent-group pots', () => {
  const base = createInitialMatchState('A', 'B', 'zh');
  base.isBreakShot = false;
  base.tableState = 'assigned';
  base.players[1].group = 'solid';
  base.players[2].group = 'stripe';
  const balls = [
    makeBall(0, 300, 250),
    makeBall(1, 500, 250, 0, 0, 'solid'),
    makeBall(9, 600, 250, 0, 0, 'stripe'),
    makeBall(8, 750, 250, 0, 0, 'eight'),
  ];
  const telemetry = createEmptyShotTelemetry();
  telemetry.skillInfluencedBallIds = { celeste: [9] };

  // Raw potted ids would wrongly attribute the opponent-group ball; the ownership filter must stop it.
  assert.equal(findSkillPot('celeste', true, [9], telemetry), 9);
  assert.deepEqual(filterOwnTargetPotIds('eight_ball', base, 1, [9], balls), []);
  assert.equal(
    findSkillPot('celeste', true, filterOwnTargetPotIds('eight_ball', base, 1, [9], balls), telemetry),
    null
  );

  // When both groups drop, only the shooter's own group remains eligible.
  assert.deepEqual(filterOwnTargetPotIds('eight_ball', base, 1, [9, 1], balls), [1]);
  telemetry.skillInfluencedBallIds = { celeste: [9, 1] };
  assert.equal(
    findSkillPot('celeste', true, filterOwnTargetPotIds('eight_ball', base, 1, [9, 1], balls), telemetry),
    1
  );

  // Shooter 2 (stripes) keeps its own ball and drops ball 1.
  assert.deepEqual(filterOwnTargetPotIds('eight_ball', base, 2, [9, 1], balls), [9]);

  // The 8-ball stays eligible while on it; open-table/break and Snooker have no opponent-group ownership.
  assert.deepEqual(filterOwnTargetPotIds('eight_ball', base, 1, [8], balls), [8]);
  const open = { ...base, tableState: 'open' as const };
  assert.deepEqual(filterOwnTargetPotIds('eight_ball', open, 1, [9], balls), [9]);
  const breakState = { ...base, isBreakShot: true };
  assert.deepEqual(filterOwnTargetPotIds('eight_ball', breakState, 1, [9], balls), [9]);
  assert.deepEqual(filterOwnTargetPotIds('snooker', base, 1, [9], balls), [9]);
});

console.log(`\n${passed} skill-pot checks passed`);
