import { GAME_CONFIG } from '../config/gameConfig';
import type { CharacterId, Vec2 } from '../types/game';

const styles = {
  lawrence: ['SMASH!', '#ff7440'],
  jebson: ['PRECISION!', '#64eeff'],
  yun: ['PHASE!', '#c28aff'],
  rudeus: ['TRIPLE!', '#72fbdc'],
  reze: ['BOOM!', '#ff526d'],
  mikasa: ['GRAPPLE!', '#ff879b'],
  celeste: ['BOOST!', '#ffd361'],
  weaver: ['WEAVE!', '#f5c451'],
} as const;

export interface SkillPotMark extends Vec2 {
  character: Exclude<CharacterId, 'esdeath'>;
}

export function drawSkillPot(ctx: CanvasRenderingContext2D, mark: SkillPotMark, elapsed: number, reduced: boolean) {
  if (elapsed >= 980 || !Object.hasOwn(styles, mark.character)) return;
  const [label, color] = styles[mark.character];
  const { railWidth, playWidth, playHeight } = GAME_CONFIG.table;
  const t = reduced ? .45 : Math.max(0, elapsed / 980);
  const entry = Math.pow(Math.max(0, 1 - t / .21), 3);
  const exit = Math.pow(Math.max(0, (t - .74) / .26), 2);
  const burst = Math.min(1, t * 2.5);
  const impact = Math.sin(Math.min(1, t * 4) * Math.PI);
  const heavy = mark.character === 'lawrence' || mark.character === 'reze';
  const side = mark.y < playHeight / 2 ? 1 : -1;
  ctx.save();
  ctx.translate(railWidth, railWidth);
  ctx.font = 'italic 1000 40px "Arial Black", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const half = Math.min(116, ctx.measureText(label).width / 2);
  const x = Math.max(half + 18, Math.min(playWidth - half - 18, mark.x));
  const y = side === 1 ? 61 : playHeight - 57;
  const dx = -58 * entry + 48 * exit + 14 * (t - .5);
  const dy = side * (22 * t - 26 * entry) - 18 * exit;
  ctx.globalAlpha = (1 - exit) * (1 - entry);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  if (burst < 1) {
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.globalAlpha *= 1 - burst;
    for (let i = 0; i < (heavy ? 12 : 6); i++) {
      ctx.rotate(Math.PI / (heavy ? 6 : 3));
      ctx.beginPath();
      ctx.moveTo(9 + burst * 39, 0);
      ctx.lineTo(22 + burst * (i % 2 ? 69 : 53), 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (mark.character === 'mikasa') {
    ctx.beginPath();
    ctx.moveTo(mark.x, mark.y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }
  ctx.translate(x + dx, y + dy);
  ctx.rotate(-.095);
  ctx.scale(1 + impact * (heavy ? .24 : .1) + exit * .22, 1 + impact * .14 - exit * .28);
  ctx.fillStyle = color;
  if (mark.character === 'rudeus' || mark.character === 'yun') {
    ctx.save();
    ctx.globalAlpha *= .32 * (1 - burst);
    for (const i of [1, 2]) ctx.fillText(label, -i * 23, i * 6, 232);
    ctx.restore();
  }
  if (mark.character === 'jebson') {
    ctx.beginPath();
    ctx.arc(-half - 13, 0, 9, 0, Math.PI * 2);
    ctx.moveTo(-half - 27, 0);
    ctx.lineTo(-half, 0);
    ctx.moveTo(-half - 13, -14);
    ctx.lineTo(-half - 13, 14);
    ctx.stroke();
  }
  const lines = mark.character === 'celeste' ? 3 : 1;
  for (let i = 0; i < lines; i++) {
    const bottom = 20 + i * 6;
    ctx.beginPath();
    ctx.moveTo(-half - i * 13 - entry * 40, bottom);
    ctx.lineTo(half - i * 17, bottom - 4);
    ctx.lineTo(half - 12 - i * 17, bottom + 1);
    ctx.fill();
  }
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#081221';
  ctx.strokeText(label, 0, 2, 232);
  ctx.fillText(label, 0, 3, 232);
  const gradient = ctx.createLinearGradient(0, -11, 0, 14);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(1, color);
  ctx.fillStyle = gradient;
  ctx.fillText(label, 0, 0, 232);
  ctx.restore();
}
