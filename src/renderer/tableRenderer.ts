import {
  GAME_CONFIG,
  TABLE_GEOMETRY,
  TOTAL_CANVAS_HEIGHT,
  TOTAL_CANVAS_WIDTH,
} from '../config/gameConfig';
import type {
  AimState,
  Ball,
  BallInHandPreview,
  BurstParticle,
  ImpactFlashRing,
  TableGeometry,
  TrajectoryPreview,
  Vec2,
} from '../types/game';

export interface LawrenceConeVisual {
  angleRad: number;
  maxDeviationDeg: number;
}

export interface CueStrikeFollowThrough {
  origin: Vec2;
  angleRad: number;
  /** 0..1 progress of forward strike lunge & fade */
  progress: number;
  isBoosted: boolean;
}

export interface RenderOptions {
  balls: Ball[];
  aim: AimState;
  canShoot: boolean;
  trajectory: TrajectoryPreview | null;
  /** Active Ball-in-Hand placement cursor state (null when not placing cue ball) */
  ballInHandPreview?: BallInHandPreview | null;
  /** Lawrence skill dynamic red angular deviation cone */
  lawrenceCone?: LawrenceConeVisual | null;
  /** Jebson Trajectory Insight enhanced path rendering */
  isJebsonInsight?: boolean;
  /** Yun Ghost Cue active (armed while aiming or phasing during shot) */
  isYunGhost?: boolean;
  /** Opponent ball group currently passable by Yun's ghost cue ball */
  ghostPassGroup?: 'solid' | 'stripe' | null;
  /** Whether Yun's ghost cue ball also phases through the 8-ball on this shot */
  ghostPassEight?: boolean;
  /** Brief forward cue lunge right after releasing a shot */
  strikeFollowThrough?: CueStrikeFollowThrough | null;
  /** Active burst VFX particles (e.g. Lawrence power strike & heavy ball impacts) */
  particles?: BurstParticle[];
  /** Expanding collision shockwave rings on strong ball-to-ball impacts */
  impactRings?: ImpactFlashRing[];
  /** Screen shake offset in logical pixels */
  shakeOffset?: Vec2;
  /** Optional multiplier highlight (e.g. Lawrence 1.5x) */
  powerMultiplier?: number;
  /** Optional debug overlay showing exact physics cushion/jaw segments */
  showPhysicsDebug?: boolean;
  geometry?: TableGeometry;
}

/**
 * Renders the full 2D pool table, cushions, pockets, balls, aim trajectory,
 * and cue stick onto a Canvas 2D context.
 */
export function renderBilliardsScene(
  ctx: CanvasRenderingContext2D,
  options: RenderOptions
): void {
  const {
    balls,
    aim,
    canShoot,
    trajectory,
    ballInHandPreview = null,
    lawrenceCone = null,
    isJebsonInsight = false,
    isYunGhost = false,
    ghostPassGroup = null,
    ghostPassEight = false,
    strikeFollowThrough = null,
    particles = [],
    impactRings = [],
    shakeOffset = { x: 0, y: 0 },
    powerMultiplier = 1,
    showPhysicsDebug = false,
    geometry = TABLE_GEOMETRY,
  } = options;

  const { railWidth, playWidth, playHeight } = GAME_CONFIG.table;

  ctx.save();
  ctx.clearRect(0, 0, TOTAL_CANVAS_WIDTH, TOTAL_CANVAS_HEIGHT);

  // Apply subtle screen-shake transform when active
  if (shakeOffset.x !== 0 || shakeOffset.y !== 0) {
    ctx.translate(shakeOffset.x, shakeOffset.y);
  }

  // 1. Outer wooden table frame & brass corner fittings
  drawOuterFrame(ctx);

  // Translate into playing-surface coordinate space (0..playWidth, 0..playHeight)
  ctx.save();
  ctx.translate(railWidth, railWidth);

  // 2. Playing surface felt & markings
  drawFeltSurface(ctx, playWidth, playHeight);

  // 3. Recessed rubber cushions & pocket jaw aprons
  drawCushions(ctx, playWidth, playHeight);

  // 4. Pocket wells
  drawPockets(ctx, geometry);

  // 5. Optional physics debug overlay (exact collision segments & capture radii)
  if (showPhysicsDebug) {
    drawPhysicsDebug(ctx, geometry);
  }

  const cueBall = balls.find((b) => b.id === 0);

  // 6a. Lawrence dynamic red error sector (drawn beneath aim line & balls)
  if (canShoot && !ballInHandPreview && lawrenceCone && cueBall && !cueBall.pocketed) {
    drawLawrenceDeviationCone(ctx, cueBall, lawrenceCone, trajectory);
  }

  // 6b. Trajectory preview (drawn under balls so balls stay crisp)
  if (canShoot && !ballInHandPreview && trajectory) {
    drawTrajectoryPreview(
      ctx,
      trajectory,
      powerMultiplier > 1,
      isJebsonInsight,
      isYunGhost
    );
  }

  // 7. Sinking balls first (receding into pockets), then active balls on felt
  for (const ball of balls) {
    if (ball.pocketed && ball.sinkProgress < 1) {
      drawBall(ctx, ball);
    }
  }
  for (const ball of balls) {
    if (!ball.pocketed) {
      // During Ball-in-Hand placement, hide the old cue ball so the cursor ghost is unambiguous
      if (ballInHandPreview && ball.id === 0) continue;
      // Draw opponent passable balls first; draw ghost cue ball last so it visibly phases over them
      if (isYunGhost && ball.id === 0) continue;
      const isPassable = Boolean(
        isYunGhost &&
          ghostPassGroup &&
          (ball.group === ghostPassGroup ||
            (ghostPassEight && ball.group === 'eight'))
      );
      drawBall(ctx, ball, false, isPassable);
    }
  }
  if (isYunGhost && cueBall && !cueBall.pocketed && !ballInHandPreview) {
    drawBall(ctx, cueBall, true, false);
  }

  // 7b. Collision impact flash rings & burst VFX particles
  if (impactRings.length > 0) {
    drawImpactRings(ctx, impactRings);
  }
  if (particles.length > 0) {
    drawBurstParticles(ctx, particles);
  }

  // 7c. Ball-in-Hand placement overlay & cue ball preview
  if (ballInHandPreview) {
    drawBallInHandOverlay(ctx, ballInHandPreview, playWidth, playHeight);
  }

  // 8. Cue stick & charging indicator (or brief strike follow-through lunge)
  if (canShoot && !ballInHandPreview && cueBall && !cueBall.pocketed) {
    drawCueStick(ctx, cueBall, aim, powerMultiplier > 1, isJebsonInsight, isYunGhost);
  } else if (strikeFollowThrough && strikeFollowThrough.progress < 1) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - strikeFollowThrough.progress);
    const lungeOffset = -12 * Math.min(1, strikeFollowThrough.progress * 2.4);
    drawCueStick(
      ctx,
      {
        id: 0,
        group: 'cue',
        x: strikeFollowThrough.origin.x,
        y: strikeFollowThrough.origin.y,
        vx: 0,
        vy: 0,
        pocketed: false,
        sinkProgress: 0,
        rollPhase: 0,
        rollAngle: 0,
      },
      {
        angle: strikeFollowThrough.angleRad,
        isCharging: false,
        power: 0,
        pullDistance: lungeOffset,
        isPrecisionMode: false,
      },
      strikeFollowThrough.isBoosted,
      false
    );
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

function drawOuterFrame(ctx: CanvasRenderingContext2D): void {
  const { railWidth, playWidth, playHeight } = GAME_CONFIG.table;
  const { railWoodLight, railWoodMid, railWoodDark } = GAME_CONFIG.visuals;
  const W = TOTAL_CANVAS_WIDTH;
  const H = TOTAL_CANVAS_HEIGHT;
  const cornerR = 26;

  // Outer wood body with rich bevel gradient
  const woodGrad = ctx.createLinearGradient(0, 0, 0, H);
  woodGrad.addColorStop(0, railWoodLight);
  woodGrad.addColorStop(0.5, railWoodMid);
  woodGrad.addColorStop(1, railWoodDark);

  ctx.save();
  roundRectPath(ctx, 2, 2, W - 4, H - 4, cornerR);
  ctx.fillStyle = woodGrad;
  ctx.fill();

  // Subtle top bevel highlight
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 224, 185, 0.22)';
  ctx.stroke();

  // Inner dark shadow groove around the cushion bay
  roundRectPath(
    ctx,
    railWidth - 22,
    railWidth - 22,
    playWidth + 44,
    playHeight + 44,
    14
  );
  ctx.fillStyle = '#1d0d06';
  ctx.fill();

  // Metallic brass/bronze corner & side pocket plates
  drawBrassPocketPlates(ctx, W, H, railWidth);

  // Ivory diamond sights along the wooden rails
  drawDiamondSights(ctx, railWidth, playWidth, playHeight);

  ctx.restore();
}

function drawBrassPocketPlates(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  railWidth: number
): void {
  const plateGrad = ctx.createLinearGradient(0, 0, 0, H);
  plateGrad.addColorStop(0, '#c8a15a');
  plateGrad.addColorStop(0.5, '#8f6b2e');
  plateGrad.addColorStop(1, '#5e4319');

  ctx.save();
  ctx.fillStyle = plateGrad;
  ctx.strokeStyle = 'rgba(255, 236, 179, 0.35)';
  ctx.lineWidth = 1.2;

  // Corner L-shaped decorative plates
  const plateLen = 68;
  const plateThick = 16;
  const corners = [
    { x: 4, y: 4, sx: 1, sy: 1 },
    { x: W - 4, y: 4, sx: -1, sy: 1 },
    { x: 4, y: H - 4, sx: 1, sy: -1 },
    { x: W - 4, y: H - 4, sx: -1, sy: -1 },
  ];

  for (const c of corners) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.sx, c.sy);
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(plateLen, 0);
    ctx.lineTo(plateLen, plateThick);
    ctx.lineTo(plateThick, plateThick);
    ctx.lineTo(plateThick, plateLen);
    ctx.lineTo(0, plateLen);
    ctx.lineTo(0, 22);
    ctx.quadraticCurveTo(0, 0, 22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Side pocket center plates (top & bottom)
  const midX = W / 2;
  const sidePlateW = 74;
  const sidePlateH = 14;
  roundRectPath(ctx, midX - sidePlateW / 2, 4, sidePlateW, sidePlateH, 5);
  ctx.fill();
  ctx.stroke();

  roundRectPath(ctx, midX - sidePlateW / 2, H - 4 - sidePlateH, sidePlateW, sidePlateH, 5);
  ctx.fill();
  ctx.stroke();

  // Subtle decorative rail inlay border
  ctx.strokeStyle = 'rgba(218, 178, 108, 0.16)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, railWidth * 0.34, railWidth * 0.34, W - railWidth * 0.68, H - railWidth * 0.68, 18);
  ctx.stroke();

  ctx.restore();
}

function drawDiamondSights(
  ctx: CanvasRenderingContext2D,
  railWidth: number,
  playWidth: number,
  playHeight: number
): void {
  const drawDiamond = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -4.2);
    ctx.lineTo(4.2, 0);
    ctx.lineTo(0, 4.2);
    ctx.lineTo(-4.2, 0);
    ctx.closePath();
    ctx.fillStyle = '#e7dcc8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  };

  const offset = railWidth * 0.48;
  // Top & bottom rails: 3 sights on left half, 3 on right half (1/8 increments skipping center)
  for (let i = 1; i <= 7; i++) {
    if (i === 4) continue; // side pocket location
    const x = railWidth + (playWidth * i) / 8;
    drawDiamond(x, offset);
    drawDiamond(x, railWidth + playHeight + (railWidth - offset));
  }

  // Left & right rails: 3 sights each
  for (let i = 1; i <= 3; i++) {
    const y = railWidth + (playHeight * i) / 4;
    drawDiamond(offset, y);
    drawDiamond(railWidth + playWidth + (railWidth - offset), y);
  }
}

function drawFeltSurface(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number
): void {
  const { feltCenterColor, feltEdgeColor } = GAME_CONFIG.visuals;
  const { headStringX, headSpot, footSpot } = GAME_CONFIG.table;

  // Base felt including under-cushion apron
  const pad = 20;
  const feltGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, 60, W * 0.5, H * 0.5, W * 0.62);
  feltGrad.addColorStop(0, feltCenterColor);
  feltGrad.addColorStop(1, feltEdgeColor);

  ctx.fillStyle = feltGrad;
  ctx.fillRect(-pad, -pad, W + pad * 2, H + pad * 2);

  // Subtle overhead lamp specular sheen in the middle
  const sheen = ctx.createRadialGradient(W * 0.5, H * 0.45, 10, W * 0.5, H * 0.5, W * 0.42);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.055)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Head string (baulk line)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(headStringX, 0);
  ctx.lineTo(headStringX, H);
  ctx.stroke();

  // Head spot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.arc(headSpot.x, headSpot.y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Foot spot (rack apex marker)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.arc(footSpot.x, footSpot.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Subtle inner rail drop shadow onto the felt
  const shadowSize = 14;
  const topShadow = ctx.createLinearGradient(0, 0, 0, shadowSize);
  topShadow.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
  topShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, W, shadowSize);

  const botShadow = ctx.createLinearGradient(0, H, 0, H - shadowSize);
  botShadow.addColorStop(0, 'rgba(0, 0, 0, 0.30)');
  botShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = botShadow;
  ctx.fillRect(0, H - shadowSize, W, shadowSize);

  const leftShadow = ctx.createLinearGradient(0, 0, shadowSize, 0);
  leftShadow.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
  leftShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = leftShadow;
  ctx.fillRect(0, 0, shadowSize, H);

  const rightShadow = ctx.createLinearGradient(W, 0, W - shadowSize, 0);
  rightShadow.addColorStop(0, 'rgba(0, 0, 0, 0.30)');
  rightShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightShadow;
  ctx.fillRect(W - shadowSize, 0, shadowSize, H);

  ctx.restore();
}

function drawCushions(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const { cornerPocketMouth: cm, sidePocketMouth: sm } = GAME_CONFIG.table;
  const { cushionColor, cushionHighlightColor } = GAME_CONFIG.visuals;
  const midX = W / 2;
  const cDepth = 18;
  const cBevel = 15;
  const sBevel = 2;

  const drawTrapezoid = (pts: Array<[number, number]>, highlightIdxA: number, highlightIdxB: number) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = cushionColor;
    ctx.fill();

    // Dark outer bevel
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crisp inner playing-edge cushion highlight
    ctx.beginPath();
    ctx.moveTo(pts[highlightIdxA][0], pts[highlightIdxA][1]);
    ctx.lineTo(pts[highlightIdxB][0], pts[highlightIdxB][1]);
    ctx.strokeStyle = cushionHighlightColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  ctx.save();
  // Top-left cushion
  drawTrapezoid(
    [
      [cm - cBevel, -cDepth],
      [midX - sm + sBevel, -cDepth],
      [midX - sm, 0],
      [cm, 0],
    ],
    2,
    3
  );
  // Top-right cushion
  drawTrapezoid(
    [
      [midX + sm - sBevel, -cDepth],
      [W - cm + cBevel, -cDepth],
      [W - cm, 0],
      [midX + sm, 0],
    ],
    2,
    3
  );
  // Bottom-left cushion
  drawTrapezoid(
    [
      [cm, H],
      [midX - sm, H],
      [midX - sm + sBevel, H + cDepth],
      [cm - cBevel, H + cDepth],
    ],
    0,
    1
  );
  // Bottom-right cushion
  drawTrapezoid(
    [
      [midX + sm, H],
      [W - cm, H],
      [W - cm + cBevel, H + cDepth],
      [midX + sm - sBevel, H + cDepth],
    ],
    0,
    1
  );
  // Left cushion
  drawTrapezoid(
    [
      [-cDepth, cm - cBevel],
      [0, cm],
      [0, H - cm],
      [-cDepth, H - cm + cBevel],
    ],
    1,
    2
  );
  // Right cushion
  drawTrapezoid(
    [
      [W, cm],
      [W + cDepth, cm - cBevel],
      [W + cDepth, H - cm + cBevel],
      [W, H - cm],
    ],
    0,
    3
  );
  ctx.restore();
}

function drawPockets(ctx: CanvasRenderingContext2D, geometry: TableGeometry): void {
  const { pocketDarkColor, pocketRimColor } = GAME_CONFIG.visuals;

  ctx.save();
  for (const pocket of geometry.pockets) {
    // Outer leather/rubber pocket rim
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.visualRadius + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = pocketRimColor;
    ctx.fill();

    // Inner dark pocket well with subtle depth gradient
    const wellGrad = ctx.createRadialGradient(
      pocket.x - 3,
      pocket.y - 3,
      2,
      pocket.x,
      pocket.y,
      pocket.visualRadius
    );
    wellGrad.addColorStop(0, '#020406');
    wellGrad.addColorStop(0.75, pocketDarkColor);
    wellGrad.addColorStop(1, '#14191f');

    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.visualRadius, 0, Math.PI * 2);
    ctx.fillStyle = wellGrad;
    ctx.fill();
  }
  ctx.restore();
}

function drawPhysicsDebug(ctx: CanvasRenderingContext2D, geometry: TableGeometry): void {
  ctx.save();
  // Draw exact collision cushion & jaw segments
  for (const seg of geometry.cushions) {
    ctx.beginPath();
    ctx.moveTo(seg.a.x, seg.a.y);
    ctx.lineTo(seg.b.x, seg.b.y);
    ctx.strokeStyle = seg.isJaw ? '#f59e0b' : '#22d3ee';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Draw pocket capture radii
  for (const p of geometry.pockets) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.captureRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawLawrenceDeviationCone(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  cone: LawrenceConeVisual,
  trajectory: TrajectoryPreview | null
): void {
  const halfRad = (cone.maxDeviationDeg * Math.PI) / 180;
  // Span up to first contact distance (clamped between 220px and 520px for clear readability)
  let coneLen = 360;
  if (trajectory && trajectory.cuePath.length > 0) {
    const first = trajectory.cuePath[0];
    const dist = Math.hypot(first.to.x - first.from.x, first.to.y - first.from.y);
    coneLen = Math.max(180, Math.min(540, dist + 28));
  }

  const startAngle = cone.angleRad - halfRad;
  const endAngle = cone.angleRad + halfRad;

  ctx.save();
  // Clip to playable felt so cone never spills over wooden rails
  ctx.beginPath();
  ctx.rect(0, 0, GAME_CONFIG.table.playWidth, GAME_CONFIG.table.playHeight);
  ctx.clip();

  // Translucent red radial gradient sector
  const grad = ctx.createRadialGradient(
    cueBall.x,
    cueBall.y,
    GAME_CONFIG.physics.ballRadius,
    cueBall.x,
    cueBall.y,
    coneLen
  );
  grad.addColorStop(0, 'rgba(239, 68, 68, 0.38)');
  grad.addColorStop(0.65, 'rgba(239, 68, 68, 0.18)');
  grad.addColorStop(1, 'rgba(239, 68, 68, 0.03)');

  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.arc(cueBall.x, cueBall.y, coneLen, startAngle, endAngle);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Outer boundary rays of the error cone
  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(
    cueBall.x + Math.cos(startAngle) * coneLen,
    cueBall.y + Math.sin(startAngle) * coneLen
  );
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(
    cueBall.x + Math.cos(endAngle) * coneLen,
    cueBall.y + Math.sin(endAngle) * coneLen
  );
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.78)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle arc cap at mid-distance + live ±deg badge
  const labelDist = Math.min(coneLen * 0.58, 175);
  const labelAngle = cone.angleRad - halfRad - 0.12;
  const lx = cueBall.x + Math.cos(labelAngle) * labelDist;
  const ly = cueBall.y + Math.sin(labelAngle) * labelDist;

  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const text = `±${cone.maxDeviationDeg.toFixed(1)}°`;
  const textW = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
  roundRectPath(ctx, lx - textW / 2, ly - 9, textW, 18, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#fecaca';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, lx, ly + 0.5);

  ctx.restore();
}

function drawImpactRings(
  ctx: CanvasRenderingContext2D,
  rings: ImpactFlashRing[]
): void {
  ctx.save();
  for (const ring of rings) {
    const t = 1 - Math.max(0, ring.life / ring.maxLife);
    const radius = 5 + (ring.maxRadius - 5) * (1 - (1 - t) * (1 - t));
    const alpha = Math.max(0, (1 - t) * 0.85);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = Math.max(1, 3 * (1 - t));
    ctx.stroke();
  }
  ctx.restore();
}

function drawBurstParticles(
  ctx: CanvasRenderingContext2D,
  particles: BurstParticle[]
): void {
  ctx.save();
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.restore();
}

function drawTrajectoryPreview(
  ctx: CanvasRenderingContext2D,
  preview: TrajectoryPreview,
  isBoosted: boolean,
  isJebsonInsight: boolean,
  isYunGhost = false
): void {
  const r = GAME_CONFIG.physics.ballRadius;

  ctx.save();

  // 1. Cue ball primary aiming line (multi-bounce when Jebson Insight is active)
  if (preview.cuePath.length > 0) {
    ctx.beginPath();
    for (const seg of preview.cuePath) {
      ctx.moveTo(seg.from.x, seg.from.y);
      ctx.lineTo(seg.to.x, seg.to.y);
    }
    ctx.strokeStyle = isYunGhost
      ? 'rgba(192, 132, 252, 0.92)'
      : isJebsonInsight
        ? 'rgba(56, 189, 248, 0.92)'
        : isBoosted
          ? 'rgba(251, 146, 60, 0.86)'
          : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = isJebsonInsight || isYunGhost ? 2.2 : 1.8;
    ctx.setLineDash(isJebsonInsight ? [9, 5] : [7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw cushion bounce node markers for Jebson's multi-bounce cue path
    if (isJebsonInsight && preview.cuePath.length > 1) {
      for (let i = 0; i < preview.cuePath.length - 1; i++) {
        const bouncePt = preview.cuePath[i].to;
        ctx.beginPath();
        ctx.arc(bouncePt.x, bouncePt.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.95)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bouncePt.x, bouncePt.y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }

  // 2. Ghost ball indicator at first contact point
  if (preview.ghostBall) {
    ctx.beginPath();
    ctx.arc(preview.ghostBall.x, preview.ghostBall.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isYunGhost
      ? 'rgba(192, 132, 252, 0.2)'
      : isJebsonInsight
        ? 'rgba(56, 189, 248, 0.16)'
        : isBoosted
          ? 'rgba(251, 146, 60, 0.14)'
          : 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = isYunGhost
      ? 'rgba(216, 180, 254, 0.92)'
      : isJebsonInsight
        ? 'rgba(125, 211, 252, 0.9)'
        : isBoosted
          ? 'rgba(251, 146, 60, 0.76)'
          : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = isJebsonInsight || isYunGhost ? 1.8 : 1.5;
    ctx.stroke();
  }

  // 3. Target ball post-impact path (short stub normally; full + 1 bounce for Jebson)
  if (preview.targetPath.length > 0) {
    ctx.beginPath();
    for (const seg of preview.targetPath) {
      ctx.moveTo(seg.from.x, seg.from.y);
      ctx.lineTo(seg.to.x, seg.to.y);
    }
    ctx.strokeStyle = isJebsonInsight
      ? 'rgba(250, 204, 21, 0.95)'
      : 'rgba(250, 204, 21, 0.88)';
    ctx.lineWidth = isJebsonInsight ? 2.6 : 2.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Cushion bounce node on target ball path (Jebson 1-bounce preview)
    if (isJebsonInsight && preview.targetPath.length > 1) {
      for (let i = 0; i < preview.targetPath.length - 1; i++) {
        const bp = preview.targetPath[i].to;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Small directional tip dot or arrowhead on target guide
    const lastSeg = preview.targetPath[preview.targetPath.length - 1];
    ctx.beginPath();
    ctx.arc(lastSeg.to.x, lastSeg.to.y, isJebsonInsight ? 4 : 2.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.98)';
    ctx.fill();
  }

  // 4. Cue ball post-impact deflection path
  if (preview.cueDeflectionPath.length > 0) {
    ctx.beginPath();
    for (const seg of preview.cueDeflectionPath) {
      ctx.moveTo(seg.from.x, seg.from.y);
      ctx.lineTo(seg.to.x, seg.to.y);
    }
    ctx.strokeStyle = isJebsonInsight
      ? 'rgba(186, 230, 253, 0.88)'
      : 'rgba(186, 230, 253, 0.65)';
    ctx.lineWidth = isJebsonInsight ? 2 : 1.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  isGhostCue = false,
  isPassableTarget = false
): void {
  const baseRadius = GAME_CONFIG.physics.ballRadius;
  const color = GAME_CONFIG.visuals.ballColors[ball.id] ?? '#ffffff';

  let x = ball.x;
  let y = ball.y;
  let radius = baseRadius;
  let alpha = 1;

  if (ball.pocketed) {
    const p = Math.min(1, Math.max(0, ball.sinkProgress));
    if (ball.sinkPocketPos) {
      x = ball.x + (ball.sinkPocketPos.x - ball.x) * p;
      y = ball.y + (ball.sinkPocketPos.y - ball.y) * p;
    }
    radius = baseRadius * (1 - p * 0.62);
    alpha = 1 - p;
    if (alpha <= 0.02) return;
  } else if (isGhostCue) {
    alpha = 0.68;
  } else if (isPassableTarget) {
    alpha = 0.62;
  }

  ctx.save();
  ctx.globalAlpha = alpha;

  // Spectral halo beneath Yun's ghost cue ball
  if (isGhostCue && !ball.pocketed) {
    const halo = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * 1.9);
    halo.addColorStop(0, 'rgba(192, 132, 252, 0.55)');
    halo.addColorStop(0.6, 'rgba(139, 92, 246, 0.25)');
    halo.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
  }

  // 1. Contact drop shadow on felt (skip when deep in pocket or ghostly)
  if (!ball.pocketed && !isGhostCue) {
    const { playWidth, playHeight } = GAME_CONFIG.table;
    const shadowOffX = ((x - playWidth * 0.5) / playWidth) * 5 + 2.2;
    const shadowOffY = ((y - playHeight * 0.5) / playHeight) * 4 + 3.2;

    ctx.beginPath();
    ctx.arc(x + shadowOffX, y + shadowOffY, radius * 1.02, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fill();
  }

  // Clip sphere interior
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  if (ball.group === 'stripe') {
    // Ivory base + colored equatorial band
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ball.rollAngle);
    ctx.fillStyle = color;
    ctx.fillRect(-radius * 1.2, -radius * 0.54, radius * 2.4, radius * 1.08);
    ctx.restore();
  } else {
    // Solid, 8-ball, or cue ball base
    ctx.fillStyle = color;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Cue ball subtle red spin dot (moves gently with rollPhase)
  if (ball.group === 'cue') {
    const dotOffset = Math.sin(ball.rollPhase) * radius * 0.42;
    const dotX = x + Math.cos(ball.rollAngle) * dotOffset;
    const dotY = y + Math.sin(ball.rollAngle) * dotOffset;
    ctx.beginPath();
    ctx.arc(dotX, dotY, radius * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
    ctx.fill();
  }

  // Number medallion for object balls (1..15)
  if (ball.id > 0) {
    const badgeR = radius * 0.47;
    ctx.beginPath();
    ctx.arc(x, y, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${Math.round(radius * 0.66)}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(ball.id), x, y + 0.6);
  }

  // 3D sphere shading (rim darkening + ambient shadow)
  const shadeGrad = ctx.createRadialGradient(
    x - radius * 0.32,
    y - radius * 0.34,
    radius * 0.12,
    x,
    y,
    radius * 1.05
  );
  shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  shadeGrad.addColorStop(0.58, 'rgba(0, 0, 0, 0)');
  shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.44)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  // Glossy specular highlight dot
  ctx.beginPath();
  ctx.ellipse(
    x - radius * 0.34,
    y - radius * 0.36,
    radius * 0.26,
    radius * 0.16,
    -Math.PI / 4,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.fill();

  ctx.restore();

  // Crisp subtle silhouette outline (or spectral violet rim for Yun ghost cue / passable balls)
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  if (isGhostCue) {
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.95)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else if (isPassableTarget) {
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.restore();
}

function drawCueStick(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  aim: AimState,
  isBoosted: boolean,
  isJebsonInsight = false,
  isYunGhost = false
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const stickLen = 310;
  const tipGap = r + 10 + aim.pullDistance;

  ctx.save();
  ctx.translate(cueBall.x, cueBall.y);

  // Subtle charging aura ring around cue ball when pulling back or skill armed
  if (aim.isCharging && aim.power > 0.01) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 5 + aim.power * 4, 0, Math.PI * 2);
    ctx.strokeStyle = isYunGhost
      ? `rgba(192, 132, 252, ${0.45 + aim.power * 0.5})`
      : isBoosted
        ? `rgba(239, 68, 68, ${0.45 + aim.power * 0.5})`
        : isJebsonInsight
          ? `rgba(56, 189, 248, ${0.4 + aim.power * 0.55})`
          : `rgba(52, 211, 153, ${0.3 + aim.power * 0.55})`;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Rotate so negative X points behind the cue ball (where the stick sits)
  ctx.rotate(aim.angle);

  // Drop shadow of cue stick
  ctx.save();
  ctx.translate(3, 7);
  ctx.beginPath();
  ctx.moveTo(-tipGap, -2.5);
  ctx.lineTo(-tipGap - stickLen, -5.8);
  ctx.lineTo(-tipGap - stickLen, 5.8);
  ctx.lineTo(-tipGap, 2.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fill();
  ctx.restore();

  // Blue chalked leather tip
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-tipGap - 5, -2.6, 5, 5.2);

  // Ivory ferrule
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-tipGap - 13, -2.8, 8, 5.6);

  // Tapered maple front shaft
  const shaftLen = 175;
  const shaftGrad = ctx.createLinearGradient(0, -4, 0, 4);
  shaftGrad.addColorStop(0, '#f3dcb3');
  shaftGrad.addColorStop(0.5, '#e3be84');
  shaftGrad.addColorStop(1, '#b88c52');
  ctx.beginPath();
  ctx.moveTo(-tipGap - 13, -2.8);
  ctx.lineTo(-tipGap - 13 - shaftLen, -4.5);
  ctx.lineTo(-tipGap - 13 - shaftLen, 4.5);
  ctx.lineTo(-tipGap - 13, 2.8);
  ctx.closePath();
  ctx.fillStyle = shaftGrad;
  ctx.fill();

  // Decorative joint ring
  ctx.fillStyle = isBoosted ? '#f97316' : '#eab308';
  ctx.fillRect(-tipGap - 13 - shaftLen - 6, -4.6, 6, 9.2);

  // Dark hardwood butt & grip wrap
  const buttStart = -tipGap - 13 - shaftLen - 6;
  const buttLen = stickLen - 19 - shaftLen;
  const buttGrad = ctx.createLinearGradient(0, -6, 0, 6);
  buttGrad.addColorStop(0, '#475569');
  buttGrad.addColorStop(0.35, '#1e293b');
  buttGrad.addColorStop(1, '#0f172a');
  ctx.beginPath();
  ctx.moveTo(buttStart, -4.6);
  ctx.lineTo(buttStart - buttLen, -6.2);
  ctx.lineTo(buttStart - buttLen, 6.2);
  ctx.lineTo(buttStart, 4.6);
  ctx.closePath();
  ctx.fillStyle = buttGrad;
  ctx.fill();

  // Rubber bumper cap
  ctx.fillStyle = '#090d16';
  ctx.fillRect(buttStart - buttLen - 5, -5.8, 5, 11.6);

  ctx.restore();
}

function drawBallInHandOverlay(
  ctx: CanvasRenderingContext2D,
  preview: BallInHandPreview,
  W: number,
  H: number
): void {
  const r = GAME_CONFIG.physics.ballRadius;

  ctx.save();

  // Subtle dashed highlight along the inner table perimeter signaling full-table Ball-in-Hand
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.strokeRect(r, r, W - r * 2, H - r * 2);
  ctx.setLineDash([]);

  const { x, y, isValid } = preview;

  // Outer placement ring
  ctx.beginPath();
  ctx.arc(x, y, r + 6, 0, Math.PI * 2);
  ctx.fillStyle = isValid ? 'rgba(16, 185, 129, 0.22)' : 'rgba(244, 63, 94, 0.24)';
  ctx.fill();
  ctx.strokeStyle = isValid ? 'rgba(52, 211, 153, 0.95)' : 'rgba(251, 113, 133, 0.95)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Translucent ghost cue ball
  ctx.save();
  ctx.globalAlpha = isValid ? 0.88 : 0.48;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = isValid ? '#f8fafc' : '#fecdd3';
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Small red cue dot on ghost ball
  ctx.beginPath();
  ctx.arc(x, y, r * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
  ctx.fill();
  ctx.restore();

  // Invalid X mark when overlapping a ball, rail, or pocket
  if (!isValid) {
    const cross = r * 0.48;
    ctx.beginPath();
    ctx.moveTo(x - cross, y - cross);
    ctx.lineTo(x + cross, y + cross);
    ctx.moveTo(x + cross, y - cross);
    ctx.lineTo(x - cross, y + cross);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
