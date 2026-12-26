import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/config/gameConfig';
import { computeTrajectoryPreview } from '../src/engine/trajectory';
import type { Ball } from '../src/types/game';

function ball(id: number, x: number, y: number): Ball {
  return {
    id,
    group: id === 0 ? 'cue' : 'solid',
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

const cue = ball(0, 200, 250);
const target = ball(1, 400, 250);
const balls = [cue, target];

const desktop = computeTrajectoryPreview(
  cue,
  0,
  balls,
  GAME_CONFIG.aim.normalPreview
);
assert.equal(desktop.targetPath.length, 0, 'desktop normal aim keeps target guide hidden');
assert.ok(desktop.cuePath.length > 0, 'desktop normal aim still shows the cue path');

const mobile = computeTrajectoryPreview(
  cue,
  0,
  balls,
  GAME_CONFIG.aim.mobileNormalPreview
);
assert.equal(mobile.targetPath.length, 1, 'mobile normal aim adds the target direction line');
assert.equal(mobile.targetPath[0].from.x, target.x, 'mobile target guide starts at the struck ball');
assert.equal(
  mobile.targetPath[0].to.x - mobile.targetPath[0].from.x,
  GAME_CONFIG.aim.mobileNormalPreview.targetGuideMaxLength,
  'mobile target guide stops at the configured short length'
);
assert.ok(mobile.targetPath[0].to.x < target.x + 200, 'mobile target guide is shorter than two ball diameters');

const jebson = computeTrajectoryPreview(
  cue,
  0,
  balls,
  GAME_CONFIG.aim.jebsonPreview
);
const jebsonLength = jebson.targetPath.reduce(
  (sum, seg) => sum + Math.hypot(seg.to.x - seg.from.x, seg.to.y - seg.from.y),
  0
);
assert.ok(jebsonLength > 1000, 'Jebson full target trajectory remains much longer');

console.log('check-aim-guide: 6 assertions passed');
