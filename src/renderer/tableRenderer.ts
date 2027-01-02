import {
  GAME_CONFIG,
  TABLE_GEOMETRY,
  TOTAL_CANVAS_HEIGHT,
  TOTAL_CANVAS_WIDTH,
} from '../config/gameConfig';
import {
  buildSealedPocketSegment,
  getFrostSealedPocketIds,
} from '../engine/physics';
import {
  computeRudeusClonePreviews,
  type CurvePreview,
  type JumpPreview,
} from '../engine/trajectory';
import {
  CONVEYOR_INITIAL_SIZE_SCALE,
  CONVEYOR_SHRINK_TOTAL_MS,
  conveyorBeltSizeScale,
  conveyorScaleAnimationKey,
  type ConveyorPreviewState,
  type ConveyorScaleAnimation,
} from '../skills/celeste';
import {
  SNOOKER_BAULK_X,
  SNOOKER_COLOR_ORDER,
  SNOOKER_D_RADIUS,
  getSnookerColorSpot,
} from '../rules/snookerRules';
import type {
  AimState,
  Ball,
  BallInHandPreview,
  BurstParticle,
  ConveyorBeltState,
  FrostDomainState,
  GhostPassGroup,
  ImpactFlashRing,
  IncinerationEffect,
  MikasaAnchorState,
  MikasaGrappleState,
  PlayerId,
  RezeBombState,
  RuleMode,
  TableGeometry,
  TrajectoryPreview,
  Vec2,
  WeaverLinkState,
  WeaverThreadBurst,
} from '../types/game';
import {
  getWeaverThreadBurstFrame,
  getWeaverThreadConnectionFrame,
  WEAVER_THREAD_BURST_SEC,
  WEAVER_THREAD_STEADY_WIDTH,
} from './weaverThreadEffect';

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
  /** Jebson Trajectory Insight enhanced path rendering */
  isJebsonInsight?: boolean;
  /** Yun Ghost Cue active (armed while aiming or phasing during shot) */
  isYunGhost?: boolean;
  /** Opponent/non-target ball group currently passable by Yun's ghost cue ball */
  ghostPassGroup?: GhostPassGroup | null;
  /** Whether Yun's ghost cue ball also phases through the 8-ball on this shot */
  ghostPassEight?: boolean;
  /** First target ball ID currently imbued with Yun's Ghost Conduction aura */
  ghostedTargetBallId?: number | null;
  /** Rudeus Triple Split armed while aiming (renders side clone previews) */
  isRudeusArmed?: boolean;
  /** Active Celeste conveyor belts on the felt */
  conveyorBelts?: ConveyorBeltState[];
  /** Local-only scale transition effects (recharge / shrink) keyed by owner + belt id */
  conveyorScaleAnims?: ReadonlyMap<string, ConveyorScaleAnimation>;
  /** Celeste placement-mode belt preview */
  conveyorPreview?: ConveyorPreviewState | null;
  /** Surviving Rudeus clone cue balls preserved until Rudeus's next turn (per player) */
  rudeusSavedClones?: Record<PlayerId, Vec2[]>;
  /** True when Rudeus is actively choosing which of the 3 cue balls becomes the real cue ball */
  isRudeusChoosingCue?: boolean;
  /** Player ID currently choosing among Rudeus's cue balls */
  rudeusChoosingPlayerId?: PlayerId | null;
  /** Active (or melting) Esdeath Frost Domain to render beneath balls */
  frostDomain?: FrostDomainState | null;
  /** Opacity multiplier 0..1 for Frost Domain (used for 300ms melt fade-out) */
  frostDomainAlpha?: number;
  /** True only on the opponent's turn (or meltout) when Esdeath's sealed-pocket ice wall is physically raised */
  isFrostBarrierRaised?: boolean;
  /** True when Esdeath is armed and highlighting all 6 pockets for sealing selection */
  isEsdeathPickingPocket?: boolean;
  /** Pocket currently preview-selected by Esdeath before releasing the shot */
  esdeathPreviewPocketId?: number | null;
  /** Weaver: in-progress ball picks or committed two-ball link (also shown to opponents) */
  weaverLink?: WeaverLinkState | null;
  /** performance.now() timestamp when a two-ball link was newly completed (local-only animation) */
  weaverConnectStartedAt?: number | null;
  /** Short local-only light-travel / dissolving-thread effects after a reverse impulse */
  weaverThreadBursts?: WeaverThreadBurst[];
  /** True while Reze's Bomb Missile is armed (aiming) or flying (before first hit) */
  isRezeMissile?: boolean;
  /** Active passive Reze table bombs on the felt */
  rezeBombs?: RezeBombState[];
  /** Active ball incineration (burning-to-ash) animations */
  incinerations?: IncinerationEffect[];
  /** Cushion anchor preview point while Mikasa's ODM Grapple is armed */
  mikasaPreviewAnchor?: Vec2 | null;
  /** Planted rail anchor marker awaiting 2nd skill press (airborne pull) or normal shot (post-hit surface pull) */
  mikasaAnchor?: MikasaAnchorState | null;
  /** Active ODM Grapple wire & dragged-ball state during Mikasa's skill shot */
  mikasaGrapple?: MikasaGrappleState | null;
  /** Local online player ID (1 | 2) for distinguishing own vs opponent bombs; null in local/spectator */
  viewerPlayerId?: PlayerId | null;
  /** Current UI locale ('zh' | 'en') for concise canvas labels */
  locale?: 'zh' | 'en';
  /** Jump shot (W) airborne clearance & landing preview */
  jumpPreview?: JumpPreview | null;
  /** Curve / Massé shot (E) curved aiming preview */
  curvePreview?: CurvePreview | null;
  /** Brief forward cue lunge right after releasing a shot */
  strikeFollowThrough?: CueStrikeFollowThrough | null;
  /** Active burst VFX particles (e.g. Lawrence power strike & heavy ball impacts) */
  particles?: BurstParticle[];
  /** Expanding collision shockwave rings on strong ball-to-ball impacts */
  impactRings?: ImpactFlashRing[];
  /** Screen shake offset in logical pixels */
  shakeOffset?: Vec2;
  /** Optional multiplier highlight (e.g. Lawrence 2.0x) */
  powerMultiplier?: number;
  /** Dynamic pocket size multiplier (> 1 while Lawrence Power Smash is charging / firing) */
  pocketScale?: number;
  /** Optional debug overlay showing exact physics cushion/jaw segments */
  showPhysicsDebug?: boolean;
  /** Active table rule mode ('eight_ball' or 'snooker') */
  ruleMode?: RuleMode;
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
    isJebsonInsight = false,
    isYunGhost = false,
    ghostPassGroup = null,
    ghostPassEight = false,
    ghostedTargetBallId = null,
    isRudeusArmed = false,
    conveyorBelts = [],
    conveyorScaleAnims,
    conveyorPreview = null,
    rudeusSavedClones,
    isRudeusChoosingCue = false,
    rudeusChoosingPlayerId = null,
    frostDomain = null,
    frostDomainAlpha = 1,
    isFrostBarrierRaised = true,
    isEsdeathPickingPocket = false,
    esdeathPreviewPocketId = null,
    weaverLink = null,
    weaverConnectStartedAt = null,
    weaverThreadBursts = [],
    isRezeMissile = false,
    rezeBombs = [],
    incinerations = [],
    mikasaPreviewAnchor = null,
    mikasaAnchor = null,
    mikasaGrapple = null,
    viewerPlayerId = null,
    locale = 'zh',
    jumpPreview = null,
    curvePreview = null,
    strikeFollowThrough = null,
    particles = [],
    impactRings = [],
    shakeOffset = { x: 0, y: 0 },
    powerMultiplier = 1,
    pocketScale = 1,
    showPhysicsDebug = false,
    ruleMode = 'eight_ball',
    geometry = TABLE_GEOMETRY,
  } = options;

  const { railWidth, playWidth, playHeight } = GAME_CONFIG.table;
  const effectNowMs = performance.now();
  const effectNowSec = effectNowMs / 1000;
  const weaverConnectElapsedSec =
    weaverLink && weaverConnectStartedAt !== null
      ? Math.max(0, (effectNowMs - weaverConnectStartedAt) / 1000)
      : null;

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
  drawFeltSurface(ctx, playWidth, playHeight, ruleMode);

  // 3. Recessed rubber cushions & pocket jaw aprons
  drawCushions(ctx, playWidth, playHeight);

  // 4. Pocket wells (dynamically enlarged while Lawrence Power Smash is active)
  drawPockets(ctx, geometry, pocketScale);

  // 4b. Esdeath Frost Domain (Ice Path & Sealed Pocket Barrier rendered on felt beneath balls)
  if (frostDomain && frostDomainAlpha > 0.01) {
    drawFrostDomain(ctx, frostDomain, frostDomainAlpha, isFrostBarrierRaised);
  }
  if (isEsdeathPickingPocket || esdeathPreviewPocketId !== null) {
    drawEsdeathPocketPicker(
      ctx,
      geometry,
      isEsdeathPickingPocket,
      esdeathPreviewPocketId
    );
  }

  // 4c. Celeste directional conveyor belts (rendered on the felt beneath balls)
  if (conveyorBelts.length > 0 || conveyorPreview) {
    const beltTime = performance.now() / 1000;
    // Belts may overhang any table edge; clip them to the felt so only the on-table part shows.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, playWidth, playHeight);
    ctx.clip();
    for (const belt of conveyorBelts) {
      drawConveyorBelt(
        ctx,
        belt,
        beltTime,
        1,
        conveyorScaleAnims?.get(conveyorScaleAnimationKey(belt.owner, belt.id))
      );
    }
    if (conveyorPreview) {
      drawConveyorPreview(ctx, conveyorPreview, beltTime);
    }
    ctx.restore();
  }

  // 5. Optional physics debug overlay (exact collision segments & capture radii)
  if (showPhysicsDebug) {
    drawPhysicsDebug(ctx, geometry);
  }

  const cueBall = balls.find((b) => b.id === 0);

  // 6a. Lawrence Power Smash fiery cue-ball aura / Rudeus Triple Split side-clone preview when armed
  if (canShoot && !ballInHandPreview && cueBall && !cueBall.pocketed) {
    if (powerMultiplier > 1) {
      drawLawrenceArmedAura(ctx, cueBall);
    } else if (isRudeusArmed) {
      drawRudeusClonePreview(ctx, cueBall, aim.angle, balls);
    }
  }

  // 6b. Trajectory preview (Curve arc, Jump landing zone, or standard straight preview)
  if (canShoot && !ballInHandPreview) {
    if (curvePreview) {
      drawCurvePreview(ctx, curvePreview);
    } else if (jumpPreview) {
      drawJumpPreview(ctx, jumpPreview);
    } else if (trajectory) {
      drawTrajectoryPreview(
        ctx,
        trajectory,
        powerMultiplier > 1,
        isJebsonInsight,
        isYunGhost
      );
    }
  }

  // 6c. Reze passive table bombs on the felt
  if (rezeBombs.length > 0) {
    for (const bomb of rezeBombs) {
      drawRezeTableBomb(ctx, bomb, viewerPlayerId, locale);
    }
  }

  // 6d. Vera's Counterweave thread stays on the felt beneath every ball, so it never
  // covers a ball face or ball number (and other balls naturally interrupt the line).
  if (weaverLink) {
    drawWeaverThread(
      ctx,
      weaverLink,
      balls,
      effectNowSec,
      weaverConnectElapsedSec
    );
  }
  if (weaverThreadBursts.length > 0) {
    drawWeaverThreadBursts(ctx, weaverThreadBursts, balls, effectNowSec);
  }

  // 7. Sinking balls first (receding into pockets), then active balls on felt
  for (const ball of balls) {
    if (ball.pocketed && ball.sinkProgress < 1) {
      drawBall(ctx, ball);
    }
  }
  const cueIsAirborne = Boolean(cueBall && !cueBall.pocketed && (cueBall.z ?? 0) > 0);
  const ghostedTargetBall =
    ghostedTargetBallId !== null
      ? balls.find((b) => b.id === ghostedTargetBallId && !b.pocketed) ?? null
      : null;
  for (const ball of balls) {
    if (!ball.pocketed) {
      // During Ball-in-Hand placement, hide the old cue ball so the cursor ghost is unambiguous
      if (ballInHandPreview && ball.id === 0) continue;
      // Draw ghost/airborne/Reze-missile cue ball and ghost-conducted target ball LAST
      if ((isYunGhost || cueIsAirborne || isRezeMissile) && ball.id === 0) continue;
      if (ghostedTargetBall && ball.id === ghostedTargetBall.id) continue;
      const isPassable = Boolean(
        isYunGhost &&
          ((ghostPassGroup !== null && ball.group === ghostPassGroup) ||
            (ghostPassEight && ball.group === 'eight'))
      );
      drawBall(ctx, ball, false, isPassable);
    }
  }
  if (ghostedTargetBall) {
    drawBall(ctx, ghostedTargetBall, true, false);
  }
  if (isRezeMissile && cueBall && !cueBall.pocketed && !ballInHandPreview) {
    const speed = Math.hypot(cueBall.vx, cueBall.vy);
    const missileAngle = speed > 12 ? Math.atan2(cueBall.vy, cueBall.vx) : aim.angle;
    drawRezeMissileCueBall(ctx, cueBall, missileAngle, speed > 12);
  } else if ((isYunGhost || cueIsAirborne) && cueBall && !cueBall.pocketed && !ballInHandPreview) {
    drawBall(ctx, cueBall, isYunGhost, false);
  }

  // 7a-bis. Vera's ball-pick halos / linked endpoint rings sit above the balls.
  if (weaverLink) {
    drawWeaverLink(ctx, weaverLink, balls, effectNowSec, weaverConnectElapsedSec);
  }
  if (weaverThreadBursts.length > 0) {
    drawWeaverThreadBurstHalos(ctx, weaverThreadBursts, balls);
  }

  // 7a. Celeste: white forward centerline while aiming, kept above balls.
  if (conveyorPreview?.stage === 'direction') {
    drawConveyorAimGuide(ctx, conveyorPreview, performance.now() / 1000, playWidth, playHeight);
  }

  // 7b. Rudeus saved phantom clone cue balls & interactive cue-ball selection rings
  if (rudeusSavedClones) {
    drawRudeusSavedClones(
      ctx,
      rudeusSavedClones,
      cueBall && !cueBall.pocketed ? cueBall : null,
      isRudeusChoosingCue,
      rudeusChoosingPlayerId,
      locale
    );
  }

  // 7b. Mikasa ODM Grapple preview, planted rail anchor & live steel cable
  if (mikasaAnchor && !mikasaGrapple?.active && cueBall && !cueBall.pocketed && !ballInHandPreview) {
    drawMikasaPlantedAnchor(ctx, cueBall, mikasaAnchor);
  } else if (mikasaPreviewAnchor && cueBall && !cueBall.pocketed && !ballInHandPreview) {
    drawMikasaGrapplePreview(ctx, cueBall, mikasaPreviewAnchor);
  }
  if (mikasaGrapple?.active && cueBall && !cueBall.pocketed) {
    drawMikasaActiveGrapple(ctx, cueBall, balls, mikasaGrapple);
  }
  if (incinerations.length > 0) {
    for (const fx of incinerations) {
      drawIncinerationEffect(ctx, fx);
    }
  }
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

interface ConveyorPalette {
  glow: string;
  rim: string;
  fillStart: string;
  fillEnd: string;
  chevron: string;
  tip: string;
}

function getConveyorPalette(owner: PlayerId): ConveyorPalette {
  return owner === 1
    ? {
        glow: 'rgba(34, 211, 238, 0.7)',
        rim: '#67e8f9',
        fillStart: '#083344',
        fillEnd: '#0e7490',
        chevron: 'rgba(207, 250, 254, 0.86)',
        tip: '#a5f3fc',
      }
    : {
        glow: 'rgba(232, 121, 249, 0.7)',
        rim: '#f0abfc',
        fillStart: '#4a044e',
        fillEnd: '#a21caf',
        chevron: 'rgba(250, 232, 255, 0.88)',
        tip: '#f5d0fe',
      };
}

function drawConveyorBelt(
  ctx: CanvasRenderingContext2D,
  belt: ConveyorBeltState,
  timeSeconds: number,
  alpha: number,
  scaleAnim?: ConveyorScaleAnimation
): void {
  const {
    beltLength,
    beltWidth,
    restoreWakeMs,
    restoreExtendMs,
    restoreSettleMs,
  } = GAME_CONFIG.skills.celeste;
  const baseScale = conveyorBeltSizeScale(belt);
  const smooth01 = (u: number) => {
    const x = Math.max(0, Math.min(1, u));
    return x * x * (3 - 2 * x);
  };

  // Opponent-turn recharge: 100 ms center wake, 550 ms growth toward both ends, 150 ms settle.
  // Gameplay size is updated immediately; this is visual-only and never blocks input.
  let displayScale = baseScale;
  let extension = 1;
  let chargeGlow = 0;
  if (scaleAnim) {
    const elapsedMs = timeSeconds * 1000 - scaleAnim.startedAt;
    const totalMs = Math.max(1, restoreWakeMs + restoreExtendMs + restoreSettleMs);
    if (scaleAnim.kind === 'shrink') {
      if (elapsedMs >= 0 && elapsedMs < CONVEYOR_SHRINK_TOTAL_MS) {
        const shrinkU = smooth01(elapsedMs / Math.max(1, CONVEYOR_SHRINK_TOTAL_MS));
        displayScale =
          scaleAnim.fromScale + (scaleAnim.toScale - scaleAnim.fromScale) * shrinkU;
      }
    } else if (elapsedMs >= 0 && elapsedMs < totalMs) {
      const wakeU = smooth01(elapsedMs / Math.max(1, restoreWakeMs));
      const extendU = Math.max(
        0,
        Math.min(1, (elapsedMs - restoreWakeMs) / Math.max(1, restoreExtendMs))
      );
      const settleU = Math.max(
        0,
        Math.min(
          1,
          (elapsedMs - restoreWakeMs - restoreExtendMs) / Math.max(1, restoreSettleMs)
        )
      );
      const easedExtend = smooth01(extendU);
      displayScale =
        scaleAnim.fromScale + (scaleAnim.toScale - scaleAnim.fromScale) * easedExtend;
      extension = easedExtend;
      chargeGlow =
        elapsedMs <= restoreWakeMs ? wakeU * 0.9 : (1 - smooth01(settleU)) * 0.9;
    }
  }

  const halfLength = Math.max(1, (beltLength * displayScale) / 2);
  const halfWidth = Math.max(1, (beltWidth * displayScale) / 2);
  const palette = getConveyorPalette(belt.owner);
  const radius = Math.max(1, Math.min(14, halfWidth * 0.72, halfLength * 0.32));

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(belt.x, belt.y);
  ctx.rotate(Math.atan2(belt.dirY, belt.dirX));

  // Belt housing with a soft owner-colored glow
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 14 + chargeGlow * 16;
  const housing = ctx.createLinearGradient(-halfLength, 0, halfLength, 0);
  housing.addColorStop(0, palette.fillStart);
  housing.addColorStop(0.5, '#0f172a');
  housing.addColorStop(1, palette.fillEnd);
  roundRectPath(ctx, -halfLength, -halfWidth, halfLength * 2, halfWidth * 2, radius);
  ctx.fillStyle = housing;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Recharge light: brightens at the center, sweeps outward with the growing belt,
  // then fades naturally during the 150 ms settle phase.
  if (chargeGlow > 0) {
    ctx.save();
    roundRectPath(ctx, -halfLength, -halfWidth, halfLength * 2, halfWidth * 2, radius);
    ctx.clip();
    ctx.globalAlpha = alpha * chargeGlow;
    const reach = Math.max(10, halfLength * (0.22 + 0.78 * extension));
    const centerGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
    centerGlow.addColorStop(0, 'rgba(255,255,255,0.76)');
    centerGlow.addColorStop(0.34, palette.glow);
    centerGlow.addColorStop(0.72, palette.chevron);
    centerGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(-halfLength, -halfWidth, halfLength * 2, halfWidth * 2);
    const barHalf = halfLength * (0.06 + 0.94 * extension);
    const bar = ctx.createLinearGradient(-barHalf, 0, barHalf, 0);
    bar.addColorStop(0, 'rgba(255,255,255,0)');
    bar.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    bar.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bar;
    const barHalfHeight = Math.max(1.2, halfWidth * 0.13);
    ctx.fillRect(-barHalf, -barHalfHeight, barHalf * 2, barHalfHeight * 2);
    ctx.restore();
  }

  ctx.lineWidth = Math.max(1.8, Math.min(3, halfWidth * 0.2));
  ctx.strokeStyle = palette.rim;
  roundRectPath(ctx, -halfLength, -halfWidth, halfLength * 2, halfWidth * 2, radius);
  ctx.stroke();
  if (chargeGlow > 0) {
    ctx.save();
    ctx.globalAlpha = alpha * chargeGlow;
    ctx.lineWidth = Math.max(1.2, Math.min(2.4, halfWidth * 0.15));
    ctx.strokeStyle = palette.rim;
    roundRectPath(ctx, -halfLength, -halfWidth, halfLength * 2, halfWidth * 2, radius);
    ctx.stroke();
    ctx.restore();
  }

  // Moving tread chevrons clipped to the belt surface
  ctx.save();
  const inset = Math.min(2.4, halfWidth * 0.22);
  roundRectPath(
    ctx,
    -halfLength + inset,
    -halfWidth + inset,
    halfLength * 2 - inset * 2,
    halfWidth * 2 - inset * 2,
    Math.max(0.8, radius - inset)
  );
  ctx.clip();
  const railBand = Math.max(1.4, Math.min(5, halfWidth * 0.18));
  ctx.fillStyle = 'rgba(2, 6, 23, 0.46)';
  ctx.fillRect(-halfLength, -halfWidth, halfLength * 2, railBand);
  ctx.fillRect(-halfLength, halfWidth - railBand, halfLength * 2, railBand);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const spacing = Math.max(24, 48 * displayScale);
  const travel = (timeSeconds * 112) % spacing;
  const chevronHalf = Math.max(3, Math.min(14, halfWidth * 0.52));
  const chevronWidth = Math.max(4, Math.min(12, spacing * 0.26));
  for (let x = -halfLength - spacing + travel; x < halfLength + spacing; x += spacing) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fillRect(
      x - chevronWidth * 0.75,
      -halfWidth + railBand + Math.max(1, halfWidth * 0.12),
      Math.max(0.8, 1.5 * displayScale),
      Math.max(1, halfWidth * 2 - railBand * 2 - halfWidth * 0.24)
    );
    ctx.strokeStyle = palette.chevron;
    ctx.lineWidth = Math.max(1.8, 4.5 * displayScale);
    ctx.beginPath();
    ctx.moveTo(x - chevronWidth * 0.45, -chevronHalf);
    ctx.lineTo(x + chevronWidth * 0.38, 0);
    ctx.lineTo(x - chevronWidth * 0.45, chevronHalf);
    ctx.stroke();
  }
  ctx.restore();

  // Prominent arrowhead at the discharge end makes travel direction unambiguous
  const arrowSize = Math.max(4, Math.min(22, halfWidth * 0.72, halfLength * 0.24));
  ctx.fillStyle = palette.tip;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = Math.max(4, 10 * displayScale);
  ctx.beginPath();
  ctx.moveTo(halfLength - arrowSize * 0.62, -arrowSize * 0.66);
  ctx.lineTo(halfLength - Math.max(1.2, arrowSize * 0.12), 0);
  ctx.lineTo(halfLength - arrowSize * 0.62, arrowSize * 0.66);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawConveyorPreview(
  ctx: CanvasRenderingContext2D,
  preview: ConveyorPreviewState,
  timeSeconds: number
): void {
  const beltLength = GAME_CONFIG.skills.celeste.beltLength * CONVEYOR_INITIAL_SIZE_SCALE;
  const beltWidth = GAME_CONFIG.skills.celeste.beltWidth * CONVEYOR_INITIAL_SIZE_SCALE;
  const halfLength = beltLength / 2;
  const halfWidth = beltWidth / 2;
  const palette = getConveyorPalette(1);
  const radius = 16;

  ctx.save();
  ctx.translate(preview.x, preview.y);
  ctx.rotate(preview.angleRad);

  // Stage 1: outline + pivot reticle only. No filled footprint, so the dashed area
  // never hides the felt, balls or aiming line while picking a position.
  if (preview.stage === 'position') {
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -(timeSeconds * 24) % 17;
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.rim;
    roundRectPath(ctx, -halfLength, -halfWidth, beltLength, beltWidth, radius);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-8, 0);
    ctx.moveTo(8, 0);
    ctx.lineTo(20, 0);
    ctx.moveTo(0, -20);
    ctx.lineTo(0, -8);
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 20);
    ctx.stroke();
    ctx.fillStyle = '#ecfeff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Stage 2: live direction belt — moving chevrons and a bright discharge arrowhead.
  const housing = ctx.createLinearGradient(-halfLength, 0, halfLength, 0);
  housing.addColorStop(0, 'rgba(8, 51, 68, 0.55)');
  housing.addColorStop(1, 'rgba(14, 116, 144, 0.38)');
  roundRectPath(ctx, -halfLength, -halfWidth, beltLength, beltWidth, radius);
  ctx.fillStyle = housing;
  ctx.fill();
  ctx.save();
  roundRectPath(ctx, -halfLength + 2, -halfWidth + 2, beltLength - 4, beltWidth - 4, radius - 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(165, 243, 252, 0.82)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const spacing = 52;
  const travel = (timeSeconds * 82) % spacing;
  for (let x = -halfLength - spacing + travel; x < halfLength + spacing; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x - 8, -halfWidth + 18);
    ctx.lineTo(x + 5, 0);
    ctx.lineTo(x - 8, halfWidth - 18);
    ctx.stroke();
  }
  ctx.restore();

  ctx.setLineDash([12, 7]);
  ctx.lineDashOffset = -(timeSeconds * 26) % 19;
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.rim;
  roundRectPath(ctx, -halfLength, -halfWidth, beltLength, beltWidth, radius);
  ctx.stroke();
  ctx.setLineDash([]);

  // Discharge arrowhead
  ctx.fillStyle = '#ecfeff';
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(halfLength - 26, -19);
  ctx.lineTo(halfLength - 5, 0);
  ctx.lineTo(halfLength - 26, 19);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(236, 254, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawConveyorAimGuide(
  ctx: CanvasRenderingContext2D,
  preview: ConveyorPreviewState,
  timeSeconds: number,
  playWidth: number,
  playHeight: number
): void {
  const { beltLength } = GAME_CONFIG.skills.celeste;
  const startX = (beltLength * CONVEYOR_INITIAL_SIZE_SCALE) / 2;
  const rayLength =
    Math.hypot(playWidth, playHeight) + GAME_CONFIG.table.railWidth * 2 + beltLength;
  const dashLength = 10;
  const dashGap = 9;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, playWidth, playHeight);
  ctx.clip();
  ctx.translate(preview.x, preview.y);
  ctx.rotate(preview.angleRad);
  ctx.lineCap = 'round';
  ctx.setLineDash([dashLength, dashGap]);
  ctx.lineDashOffset = -(timeSeconds * 42) % (dashLength + dashGap);

  ctx.beginPath();
  ctx.moveTo(startX, 0);
  ctx.lineTo(startX + rayLength, 0);
  ctx.strokeStyle = GAME_CONFIG.visuals.ballColors[0];
  ctx.lineWidth = 2.4;
  ctx.stroke();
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
  H: number,
  ruleMode: RuleMode = 'eight_ball'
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

  ctx.save();
  if (ruleMode === 'snooker') {
    // Authentic Snooker Baulk Line + D-Zone Semicircle + 6 Color Spots
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(SNOOKER_BAULK_X, 0);
    ctx.lineTo(SNOOKER_BAULK_X, H);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(SNOOKER_BAULK_X, H / 2, SNOOKER_D_RADIUS, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    for (const cid of SNOOKER_COLOR_ORDER) {
      const spot = getSnookerColorSpot(cid);
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Standard 8-Ball Head String, Head Spot & Foot Spot
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(headStringX, 0);
    ctx.lineTo(headStringX, H);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(headSpot.x, headSpot.y, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.arc(footSpot.x, footSpot.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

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

/** Fast deterministic pseudo-random in [0, 1) for stable ice crystal geometry */
function frostHash(seed: number, idx: number): number {
  let h = ((seed >>> 0) ^ Math.imul((idx + 1) | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawFrostDomain(
  ctx: CanvasRenderingContext2D,
  domain: FrostDomainState,
  alpha: number,
  isBarrierRaised = true
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const halfW = r * GAME_CONFIG.skills.esdeath.icePathWidthRatio * 0.5;
  const nowSec = performance.now() * 0.001;
  const seed = domain.iceSeed || 1337;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // 1. Organic Crystalline Frozen Ice Sheets (all accumulated ribbons + current ribbon)
  if (domain.extraPaths) {
    for (let idx = 0; idx < domain.extraPaths.length; idx++) {
      drawSingleIceRibbon(ctx, domain.extraPaths[idx], halfW, seed + (idx + 1) * 997, alpha, nowSec);
    }
  }
  drawSingleIceRibbon(ctx, domain.pathPoints, halfW, seed, alpha, nowSec);

  // 2. Sealed Pocket Crystalline Ice Barriers (all accumulated pockets rise ONLY on opponent's turn; subtle dormant markers on Esdeath's own turn)
  const sealedIds = getFrostSealedPocketIds(domain);
  for (const pid of sealedIds) {
    const seg = buildSealedPocketSegment(pid);
    if (!seg) continue;
    if (isBarrierRaised) {
      drawIceBarrierSegment(ctx, seg.a, seg.b, false);
    } else {
      // Dormant frost rune along the pocket rim showing which pockets will freeze on opponent's turn
      const pulse = 0.45 + 0.35 * Math.sin(nowSec * 4.5);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(125, 211, 252, ${(0.55 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(seg.a.x, seg.a.y);
      ctx.lineTo(seg.b.x, seg.b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawSingleIceRibbon(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  halfW: number,
  seed: number,
  alpha: number,
  nowSec: number
): void {
  if (pts.length < 2) return;
  {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, GAME_CONFIG.table.playWidth, GAME_CONFIG.table.playHeight);
    ctx.clip();

    // Build smooth normals at every vertex & jagged crystalline frost edges
    const leftEdge: Vec2[] = [];
    const rightEdge: Vec2[] = [];
    const normals: Vec2[] = [];

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      normals.push({ x: nx, y: ny });

      // Taper ends slightly and add organic jagged frost-crust variation
      const endTaper =
        i === 0 || i === pts.length - 1
          ? 0.58
          : i === 1 || i === pts.length - 2
            ? 0.86
            : 1.0;
      const jagL = 0.78 + frostHash(seed, i * 3 + 1) * 0.48;
      const jagR = 0.78 + frostHash(seed, i * 3 + 2) * 0.48;
      const wL = halfW * endTaper * jagL;
      const wR = halfW * endTaper * jagR;

      leftEdge.push({ x: pts[i].x + nx * wL, y: pts[i].y + ny * wL });
      rightEdge.push({ x: pts[i].x - nx * wR, y: pts[i].y - ny * wR });
    }

    const traceFrozenPolygon = () => {
      ctx.beginPath();
      ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
      for (let i = 1; i < leftEdge.length; i++) {
        ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
      }
      // Rounded crystalline tip at end
      const endPt = pts[pts.length - 1];
      const endPrev = pts[pts.length - 2];
      const eLen = Math.hypot(endPt.x - endPrev.x, endPt.y - endPrev.y) || 1;
      ctx.lineTo(
        endPt.x + ((endPt.x - endPrev.x) / eLen) * (halfW * 0.65),
        endPt.y + ((endPt.y - endPrev.y) / eLen) * (halfW * 0.65)
      );
      for (let i = rightEdge.length - 1; i >= 0; i--) {
        ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
      }
      // Rounded crystalline cap at start
      const startPt = pts[0];
      const startNext = pts[1];
      const sLen = Math.hypot(startNext.x - startPt.x, startNext.y - startPt.y) || 1;
      ctx.lineTo(
        startPt.x - ((startNext.x - startPt.x) / sLen) * (halfW * 0.65),
        startPt.y - ((startNext.y - startPt.y) / sLen) * (halfW * 0.65)
      );
      ctx.closePath();
    };

    // 1a. Soft icy mist soaking into the green felt around the frozen crust
    ctx.save();
    ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
    ctx.shadowBlur = 18;
    traceFrozenPolygon();
    ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.fill();
    ctx.restore();

    // 1b. Clip inside the frozen ice sheet for glacial gradient, crystal facets & ice cracks
    ctx.save();
    traceFrozenPolygon();
    ctx.clip();

    // Subtle cool glacial tint wash
    const firstP = pts[0];
    const lastP = pts[pts.length - 1];
    const iceGrad = ctx.createLinearGradient(firstP.x, firstP.y, lastP.x, lastP.y);
    iceGrad.addColorStop(0, 'rgba(125, 211, 252, 0.28)');
    iceGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.34)');
    iceGrad.addColorStop(1, 'rgba(56, 189, 248, 0.30)');
    ctx.fillStyle = iceGrad;
    ctx.fillRect(0, 0, GAME_CONFIG.table.playWidth, GAME_CONFIG.table.playHeight);

    // Translucent crystalline ice facets / glacial polygons scattered inside the sheet
    for (let i = 1; i < pts.length - 1; i += 2) {
      const h1 = frostHash(seed + 11, i);
      const h2 = frostHash(seed + 23, i);
      const h3 = frostHash(seed + 37, i);
      const p = pts[i];
      const n = normals[i];
      const lat = (h1 - 0.5) * halfW * 1.1;
      const cx = p.x + n.x * lat;
      const cy = p.y + n.y * lat;
      const size = 6 + h2 * 11;
      const ang = h3 * Math.PI * 2;
      const shimmer = 0.08 + 0.1 * Math.sin(nowSec * 2.1 + i * 0.9);

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * size, cy + Math.sin(ang) * size);
      ctx.lineTo(
        cx + Math.cos(ang + 2.1) * size * 0.72,
        cy + Math.sin(ang + 2.1) * size * 0.72
      );
      ctx.lineTo(
        cx + Math.cos(ang + 4.3) * size * 0.85,
        cy + Math.sin(ang + 4.3) * size * 0.85
      );
      ctx.closePath();
      ctx.fillStyle = `rgba(224, 242, 254, ${shimmer.toFixed(3)})`;
      ctx.fill();
    }

    // Crisp angular ice stress-cracks & frost veins branching inside the sheet
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < pts.length - 1; i += 2) {
      if (frostHash(seed + 53, i) < 0.32) continue;
      const p = pts[i];
      const n = normals[i];
      const startSide = frostHash(seed + 61, i) < 0.5 ? 1 : -1;
      const sx = p.x + n.x * startSide * halfW * (0.25 + frostHash(seed + 67, i) * 0.55);
      const sy = p.y + n.y * startSide * halfW * (0.25 + frostHash(seed + 67, i) * 0.55);
      const crackAngle = frostHash(seed + 71, i) * Math.PI * 2;
      const len1 = 7 + frostHash(seed + 79, i) * 11;
      const mx = sx + Math.cos(crackAngle) * len1;
      const my = sy + Math.sin(crackAngle) * len1;
      const bend = crackAngle + (frostHash(seed + 83, i) - 0.5) * 1.1;
      const len2 = 5 + frostHash(seed + 89, i) * 9;
      const ex = mx + Math.cos(bend) * len2;
      const ey = my + Math.sin(bend) * len2;

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.52)';
      ctx.lineWidth = 1.05;
      ctx.stroke();

      // Tiny fork branch
      if (frostHash(seed + 97, i) > 0.5) {
        const forkAng = bend + (frostHash(seed + 101, i) > 0.5 ? 0.65 : -0.65);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(forkAng) * 6, my + Math.sin(forkAng) * 6);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    ctx.restore();

    // 1c. Delicate frosted crust perimeter rim (gives crisp frozen-edge definition)
    traceFrozenPolygon();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.48)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 1d. Live drifting snowflakes & twinkling frost stars floating gently over the ice sheet
    const flakeCount = Math.min(54, Math.max(16, Math.floor(pts.length * 1.1)));
    for (let k = 0; k < flakeCount; k++) {
      const idxF = frostHash(seed + 211, k) * (pts.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = idxF - i0;
      const baseX = pts[i0].x + (pts[i1].x - pts[i0].x) * frac;
      const baseY = pts[i0].y + (pts[i1].y - pts[i0].y) * frac;

      const speed = 0.28 + frostHash(seed + 223, k) * 0.45;
      const phase = (nowSec * speed + frostHash(seed + 227, k)) % 1;
      const fade = Math.sin(phase * Math.PI); // Smooth fade-in and fade-out
      const spreadX = (frostHash(seed + 229, k) - 0.5) * halfW * 2.4;
      const spreadY = (frostHash(seed + 233, k) - 0.5) * halfW * 2.4;
      const swayX = Math.sin(nowSec * 1.8 + k * 2.3) * 5.5;
      const driftY = (phase - 0.5) * 26;

      const fx = baseX + spreadX + swayX;
      const fy = baseY + spreadY + driftY;
      const radius = 0.9 + frostHash(seed + 239, k) * 2.0;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * fade * 0.92));

      if (k % 5 === 0) {
        // Tiny twinkling 4-point frost glint star
        const arm = radius * 2.1;
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fx - arm, fy);
        ctx.lineTo(fx + arm, fy);
        ctx.moveTo(fx, fy - arm);
        ctx.lineTo(fx, fy + arm);
        ctx.stroke();
      } else {
        // Soft glowing snow dot (matches gentle drifting snowfall feel)
        const sGrad = ctx.createRadialGradient(fx, fy, 0, fx, fy, radius * 2.2);
        sGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        sGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.55)');
        sGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(fx, fy, radius * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}

function drawIceBarrierSegment(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  isPreview: boolean
): void {
  const nowSec = performance.now() * 0.001;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  ctx.save();

  // Build jagged crystalline ice-wall polygon along segment AB
  const thick = isPreview ? 5 : 7.5;
  const steps = 6;
  const topPts: Vec2[] = [];
  const botPts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bx = a.x + dx * t;
    const by = a.y + dy * t;
    const spike = i === 0 || i === steps ? 0.45 : i % 2 === 1 ? 1.25 : 0.85;
    topPts.push({ x: bx + nx * thick * spike, y: by + ny * thick * spike });
    botPts.push({ x: bx - nx * thick * (spike * 0.85), y: by - ny * thick * (spike * 0.85) });
  }

  ctx.beginPath();
  ctx.moveTo(topPts[0].x, topPts[0].y);
  for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i].x, topPts[i].y);
  for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i].x, botPts[i].y);
  ctx.closePath();

  ctx.shadowColor = 'rgba(56, 189, 248, 0.75)';
  ctx.shadowBlur = isPreview ? 10 : 16;
  const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  grad.addColorStop(0, isPreview ? 'rgba(125, 211, 252, 0.55)' : 'rgba(56, 189, 248, 0.78)');
  grad.addColorStop(0.5, isPreview ? 'rgba(224, 242, 254, 0.78)' : 'rgba(224, 242, 254, 0.94)');
  grad.addColorStop(1, isPreview ? 'rgba(125, 211, 252, 0.55)' : 'rgba(56, 189, 248, 0.78)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = isPreview
    ? `rgba(224, 242, 254, ${(0.65 + pulse * 0.3).toFixed(2)})`
    : '#f0f9ff';
  ctx.lineWidth = isPreview ? 1.5 : 1.8;
  ctx.stroke();

  // Internal crystal facet lines across the ice barrier
  if (!isPreview) {
    ctx.beginPath();
    for (let i = 1; i < steps; i++) {
      ctx.moveTo(topPts[i].x, topPts[i].y);
      ctx.lineTo(botPts[Math.min(steps, i + 1)].x, botPts[Math.min(steps, i + 1)].y);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle drifting snow specks around the sealed ice barrier
    for (let k = 0; k < 6; k++) {
      const phase = (nowSec * (0.4 + k * 0.07) + k * 0.19) % 1;
      const fade = Math.sin(phase * Math.PI);
      const t = (k + 0.5) / 6;
      const fx = a.x + dx * t + ux * Math.sin(nowSec * 2 + k) * 4;
      const fy = a.y + dy * t + (phase - 0.5) * 22;
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawEsdeathPocketPicker(
  ctx: CanvasRenderingContext2D,
  geometry: TableGeometry,
  isPicking: boolean,
  selectedPocketId: number | null
): void {
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.007);

  ctx.save();
  if (isPicking) {
    for (const pocket of geometry.pockets) {
      const isSelected = pocket.id === selectedPocketId;
      const ringR = pocket.visualRadius + (isSelected ? 10 : 8 + pulse * 6);
      ctx.beginPath();
      ctx.arc(pocket.x, pocket.y, ringR, 0, Math.PI * 2);
      ctx.fillStyle = isSelected
        ? 'rgba(56, 189, 248, 0.34)'
        : `rgba(56, 189, 248, ${(0.14 + pulse * 0.14).toFixed(2)})`;
      ctx.fill();
      ctx.strokeStyle = isSelected
        ? '#e0f2fe'
        : `rgba(125, 211, 252, ${(0.72 + pulse * 0.25).toFixed(2)})`;
      ctx.lineWidth = isSelected ? 3.2 : 2.2;
      ctx.stroke();
    }
  }

  if (selectedPocketId !== null) {
    const seg = buildSealedPocketSegment(selectedPocketId);
    if (seg) {
      drawIceBarrierSegment(ctx, seg.a, seg.b, true);
    }
  }
  ctx.restore();
}

function drawPockets(
  ctx: CanvasRenderingContext2D,
  geometry: TableGeometry,
  pocketScale = 1
): void {
  const { pocketDarkColor, pocketRimColor } = GAME_CONFIG.visuals;
  const isExpanded = pocketScale > 1.02;
  const expandT = isExpanded ? Math.min(1, (pocketScale - 1) / 0.55) : 0;
  const pulse = isExpanded ? 0.5 + 0.5 * Math.sin(performance.now() * 0.008) : 0;

  ctx.save();
  for (const pocket of geometry.pockets) {
    const r = pocket.visualRadius * pocketScale;

    // Fiery orange-gold expansion aura when Lawrence enlarges the pockets
    if (isExpanded) {
      const auraR = r + 10 + pulse * 4;
      const auraGrad = ctx.createRadialGradient(pocket.x, pocket.y, r * 0.75, pocket.x, pocket.y, auraR);
      auraGrad.addColorStop(0, `rgba(249, 115, 22, ${0.42 * expandT})`);
      auraGrad.addColorStop(0.6, `rgba(251, 146, 60, ${0.24 * expandT})`);
      auraGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(pocket.x, pocket.y, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer leather/rubber pocket rim
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, r + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = isExpanded ? '#7c2d12' : pocketRimColor;
    ctx.fill();

    if (isExpanded) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.35})`;
      ctx.stroke();
    }

    // Inner dark pocket well with subtle depth gradient
    const wellGrad = ctx.createRadialGradient(
      pocket.x - 3,
      pocket.y - 3,
      2,
      pocket.x,
      pocket.y,
      r
    );
    wellGrad.addColorStop(0, '#020406');
    wellGrad.addColorStop(0.75, pocketDarkColor);
    wellGrad.addColorStop(1, isExpanded ? '#2a120a' : '#14191f');

    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, r, 0, Math.PI * 2);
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

function drawRudeusClonePreview(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  angleRad: number,
  balls: Ball[]
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const { playWidth: W, playHeight: H } = GAME_CONFIG.table;
  const guides = computeRudeusClonePreviews(cueBall, angleRad, balls);
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  for (const { position: pos, preview } of guides) {
    // Full normal-style cue guide for this clone, keeping the existing teal color.
    ctx.beginPath();
    for (const seg of preview.cuePath) {
      ctx.moveTo(seg.from.x, seg.from.y);
      ctx.lineTo(seg.to.x, seg.to.y);
    }
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (preview.ghostBall) {
      ctx.beginPath();
      ctx.arc(preview.ghostBall.x, preview.ghostBall.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(45, 212, 191, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.58)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    if (preview.cueDeflectionPath.length > 0) {
      ctx.beginPath();
      for (const seg of preview.cueDeflectionPath) {
        ctx.moveTo(seg.from.x, seg.from.y);
        ctx.lineTo(seg.to.x, seg.to.y);
      }
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.4)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Cyan-teal holographic clone silhouette
    const haloR = r + 7 + pulse * 3;
    const grad = ctx.createRadialGradient(pos.x, pos.y, r * 0.3, pos.x, pos.y, haloR);
    grad.addColorStop(0, 'rgba(45, 212, 191, 0.38)');
    grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(204, 251, 241, 0.42)';
    ctx.fill();
    ctx.strokeStyle = `rgba(94, 234, 212, ${(0.72 + pulse * 0.25).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  ctx.restore();
}

function drawLawrenceArmedAura(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);

  ctx.save();
  const auraR = r + 14 + pulse * 5;
  const grad = ctx.createRadialGradient(
    cueBall.x,
    cueBall.y,
    r * 0.5,
    cueBall.x,
    cueBall.y,
    auraR
  );
  grad.addColorStop(0, 'rgba(249, 115, 22, 0.42)');
  grad.addColorStop(0.6, 'rgba(239, 68, 68, 0.22)');
  grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.beginPath();
  ctx.arc(cueBall.x, cueBall.y, auraR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cueBall.x, cueBall.y, r + 6 + pulse * 2.5, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(251, 146, 60, ${(0.65 + pulse * 0.3).toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawImpactRings(
  ctx: CanvasRenderingContext2D,
  rings: ImpactFlashRing[]
): void {
  ctx.save();
  for (const ring of rings) {
    const t = 1 - Math.max(0, ring.life / ring.maxLife);
    const eased = 1 - (1 - t) * (1 - t);

    if (ring.isShockwave) {
      const radius = 10 + (ring.maxRadius - 10) * eased;
      const fade = Math.max(0, 1 - t);

      // Fiery radial heat wash expanding outward
      const heatGrad = ctx.createRadialGradient(
        ring.x,
        ring.y,
        Math.max(1, radius * 0.35),
        ring.x,
        ring.y,
        radius
      );
      heatGrad.addColorStop(0, 'rgba(251, 146, 60, 0)');
      heatGrad.addColorStop(0.7, `rgba(249, 115, 22, ${(fade * 0.28).toFixed(3)})`);
      heatGrad.addColorStop(1, `rgba(239, 68, 68, ${(fade * 0.48).toFixed(3)})`);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = heatGrad;
      ctx.fill();

      // Primary bright orange-red shockwave crest
      ctx.globalAlpha = Math.min(1, fade * 0.95);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = Math.max(1.5, 5.5 * fade);
      ctx.stroke();

      // Secondary inner golden pressure ripple
      const innerR = Math.max(4, radius * 0.72);
      ctx.globalAlpha = Math.min(1, fade * 0.75);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1, 2.8 * fade);
      ctx.stroke();
      continue;
    }

    if (ring.isPortal) {
      const radius = 8 + (ring.maxRadius - 8) * eased;
      const fade = Math.max(0, 1 - t);

      // Soft violet/fuchsia dimensional rift glow
      const portalGrad = ctx.createRadialGradient(
        ring.x,
        ring.y,
        2,
        ring.x,
        ring.y,
        radius
      );
      portalGrad.addColorStop(0, `rgba(232, 121, 249, ${(fade * 0.55).toFixed(3)})`);
      portalGrad.addColorStop(0.55, `rgba(168, 85, 247, ${(fade * 0.34).toFixed(3)})`);
      portalGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = portalGrad;
      ctx.fill();

      // Outer violet rift ring
      ctx.globalAlpha = Math.min(1, fade * 0.95);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = Math.max(1.2, 4.2 * fade);
      ctx.stroke();

      // Inner bright fuchsia-white core ring
      const innerR = Math.max(3, radius * 0.58);
      ctx.globalAlpha = Math.min(1, fade * 0.85);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = Math.max(1, 2.2 * fade);
      ctx.stroke();
      continue;
    }

    const radius = 5 + (ring.maxRadius - 5) * eased;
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

function drawJumpPreview(
  ctx: CanvasRenderingContext2D,
  preview: JumpPreview
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const {
    origin,
    shortEnd,
    clearanceStart,
    clearanceEnd,
    landing,
    landingGlowScale,
    isLowPower,
    isJebsonEnhanced,
  } = preview;

  ctx.save();

  // Upward jump aura ring around cue ball
  ctx.beginPath();
  ctx.arc(origin.x, origin.y, r + 7, 0, Math.PI * 2);
  ctx.strokeStyle = isLowPower
    ? 'rgba(244, 63, 94, 0.85)'
    : isJebsonEnhanced
      ? 'rgba(56, 189, 248, 0.9)'
      : 'rgba(251, 191, 36, 0.88)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp JUMP badge above cue ball so both player & online spectator see it immediately
  const badgeText = isLowPower ? 'JUMP · LOW' : 'JUMP ▲';
  ctx.font = '800 10px ui-sans-serif, system-ui, -apple-system, sans-serif';
  const bw = ctx.measureText(badgeText).width + 12;
  const bx = origin.x - bw / 2;
  const by = origin.y - r - 26;
  ctx.fillStyle = isLowPower
    ? 'rgba(136, 19, 55, 0.9)'
    : 'rgba(120, 53, 15, 0.9)';
  roundRectPath(ctx, bx, by, bw, 17, 6);
  ctx.fill();
  ctx.strokeStyle = isLowPower
    ? 'rgba(251, 113, 133, 0.85)'
    : 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = isLowPower ? '#fecdd3' : '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, origin.x, by + 9);

  if (isJebsonEnhanced) {
    // Jebson Trajectory Insight synergy: full jump arc + exact clearance zone + fixed pinpoint landing ring
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(landing.x, landing.y);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!isLowPower) {
      ctx.beginPath();
      ctx.moveTo(clearanceStart.x, clearanceStart.y);
      ctx.lineTo(clearanceEnd.x, clearanceEnd.y);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(landing.x, landing.y, r * landingGlowScale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    // Normal Jump Shot (skill-cap): short dashed direction stub + soft fuzzy landing glow (no exact ghost ball!)
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(shortEnd.x, shortEnd.y);
    ctx.strokeStyle = isLowPower
      ? 'rgba(251, 113, 133, 0.65)'
      : 'rgba(251, 191, 36, 0.78)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Soft fuzzy landing halo (gives approximate range feel without giving away exact hit point).
    // Normal jumps grow it with flight distance (capped at 150% diameter); Jebson's ring stays fixed.
    if (!isLowPower) {
      const fuzzyR = r * 2.1 * landingGlowScale;
      const fuzzyGrad = ctx.createRadialGradient(
        landing.x,
        landing.y,
        2,
        landing.x,
        landing.y,
        fuzzyR
      );
      fuzzyGrad.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
      fuzzyGrad.addColorStop(0.6, 'rgba(251, 191, 36, 0.1)');
      fuzzyGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.beginPath();
      ctx.arc(landing.x, landing.y, fuzzyR, 0, Math.PI * 2);
      ctx.fillStyle = fuzzyGrad;
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawCurvePreview(
  ctx: CanvasRenderingContext2D,
  preview: CurvePreview
): void {
  const activePoints = preview.isJebsonEnhanced
    ? preview.points
    : preview.shortPoints;
  if (activePoints.length < 2) return;
  const r = GAME_CONFIG.physics.ballRadius;
  const origin = activePoints[0];

  ctx.save();

  // Glowing magenta ring around cue ball + CURVE L/R badge
  ctx.beginPath();
  ctx.arc(origin.x, origin.y, r + 7, 0, Math.PI * 2);
  ctx.strokeStyle = preview.isJebsonEnhanced
    ? 'rgba(56, 189, 248, 0.85)'
    : 'rgba(244, 114, 182, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const badgeText = preview.direction === 'left' ? 'CURVE L ↺' : 'CURVE R ↻';
  ctx.font = '800 10px ui-sans-serif, system-ui, -apple-system, sans-serif';
  const bw = ctx.measureText(badgeText).width + 12;
  const bx = origin.x - bw / 2;
  const by = origin.y - r - 26;
  ctx.fillStyle = 'rgba(131, 24, 67, 0.9)';
  roundRectPath(ctx, bx, by, bw, 17, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 114, 182, 0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fbcfe8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, origin.x, by + 9);

  // Draw curved path (short trend arrow normally; full exact curve with Jebson Insight)
  ctx.beginPath();
  ctx.moveTo(activePoints[0].x, activePoints[0].y);
  for (let i = 1; i < activePoints.length; i++) {
    ctx.lineTo(activePoints[i].x, activePoints[i].y);
  }
  ctx.strokeStyle = preview.isJebsonEnhanced
    ? 'rgba(56, 189, 248, 0.92)'
    : 'rgba(244, 114, 182, 0.88)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Directional arrowhead at tip of short normal curve preview
  if (!preview.isJebsonEnhanced && activePoints.length >= 2) {
    const tip = activePoints[activePoints.length - 1];
    const prev = activePoints[activePoints.length - 2];
    const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const headLen = 9;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(
      tip.x - headLen * Math.cos(ang - 0.45),
      tip.y - headLen * Math.sin(ang - 0.45)
    );
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(
      tip.x - headLen * Math.cos(ang + 0.45),
      tip.y - headLen * Math.sin(ang + 0.45)
    );
    ctx.strokeStyle = 'rgba(249, 168, 212, 0.95)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Only reveal exact ghost ball impact & target hint when Jebson Trajectory Insight is active!
  if (preview.isJebsonEnhanced && preview.ghostBall) {
    ctx.beginPath();
    ctx.arc(preview.ghostBall.x, preview.ghostBall.y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (preview.targetPath.length > 0) {
      ctx.beginPath();
      for (const seg of preview.targetPath) {
        ctx.moveTo(seg.from.x, seg.from.y);
        ctx.lineTo(seg.to.x, seg.to.y);
      }
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.stroke();
      const tip = preview.targetPath[preview.targetPath.length - 1].to;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.95)';
      ctx.fill();
    }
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

    // Draw violet entry & exit portal markers when Yun's Rail Warp is previewed
    if (preview.railWarp) {
      const { entryPortal, exitPortal } = preview.railWarp;
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.009);
      const drawPortalNode = (pt: Vec2, isExit: boolean) => {
        const haloR = 13 + pulse * 4;
        const pGrad = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, haloR);
        pGrad.addColorStop(0, isExit ? 'rgba(240, 171, 252, 0.95)' : 'rgba(192, 132, 252, 0.95)');
        pGrad.addColorStop(0.55, isExit ? 'rgba(217, 70, 239, 0.45)' : 'rgba(139, 92, 246, 0.45)');
        pGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, haloR, 0, Math.PI * 2);
        ctx.fillStyle = pGrad;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = isExit ? '#f5d0fe' : '#ddd6fe';
        ctx.fill();
        ctx.strokeStyle = isExit ? '#d946ef' : '#a855f7';
        ctx.lineWidth = 2;
        ctx.stroke();
      };
      drawPortalNode(entryPortal, false);
      drawPortalNode(exitPortal, true);
    }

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
  const color =
    ball.group === 'red'
      ? '#dc2626'
      : (GAME_CONFIG.visuals.ballColors[ball.id] ?? '#ffffff');
  const z = ball.pocketed ? 0 : Math.max(0, ball.z ?? 0);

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
  } else {
    if (z > 0) {
      // 2.5D jump elevation: scale ball up and lift visually while felt shadow stays anchored at (ball.x, ball.y)
      const liftFactor = Math.min(0.46, (z / 135) * 0.46);
      radius = baseRadius * (1 + liftFactor);
      y = ball.y - z * 0.42;
    }
    if (isGhostCue) {
      alpha = 0.68;
    } else if (ball.isClone) {
      alpha = 0.8;
    } else if (isPassableTarget) {
      alpha = 0.62;
    }
  }

  ctx.save();
  ctx.globalAlpha = alpha;

  // Spectral halo beneath Yun's ghost cue ball OR cyan-teal holographic halo beneath Rudeus's clone balls
  if ((isGhostCue || ball.isClone) && !ball.pocketed) {
    const halo = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * 1.9);
    if (ball.isClone) {
      halo.addColorStop(0, 'rgba(45, 212, 191, 0.58)');
      halo.addColorStop(0.6, 'rgba(20, 184, 166, 0.26)');
      halo.addColorStop(1, 'rgba(20, 184, 166, 0)');
    } else {
      halo.addColorStop(0, 'rgba(192, 132, 252, 0.55)');
      halo.addColorStop(0.6, 'rgba(139, 92, 246, 0.25)');
      halo.addColorStop(1, 'rgba(139, 92, 246, 0)');
    }
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
  }

  // 1. Contact drop shadow on felt (separates cleanly underneath when airborne!)
  if (!ball.pocketed && !isGhostCue) {
    const { playWidth, playHeight } = GAME_CONFIG.table;
    const shadowOffX = ((ball.x - playWidth * 0.5) / playWidth) * 5 + 2.2 + z * 0.14;
    const shadowOffY = ((ball.y - playHeight * 0.5) / playHeight) * 4 + 3.2 + z * 0.12;
    const shadowR = baseRadius * Math.max(0.62, 1.02 - z / 260);
    const shadowAlpha = Math.max(0.14, 0.34 - z / 320);

    ctx.beginPath();
    ctx.arc(ball.x + shadowOffX, ball.y + shadowOffY, shadowR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha.toFixed(2)})`;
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

  // Number medallion for 8-ball object balls (1..15); Snooker red & color balls are solid unnumbered spheres
  if (ball.id > 0 && ball.group !== 'red' && ball.group !== 'color') {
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
  } else if (ball.isClone) {
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.95)';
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

function drawRezeTableBomb(
  ctx: CanvasRenderingContext2D,
  bomb: RezeBombState,
  viewerPlayerId: PlayerId | null,
  locale: 'zh' | 'en'
): void {
  const { x, y, radius: r } = bomb;
  const now = performance.now() * 0.001;
  const pulse = 0.5 + 0.5 * Math.sin(now * 6.5 + bomb.id);

  // Distinct visual styling for own vs opponent bombs (Online: Mine=Emerald vs Foe=Crimson; Local/Spec: P1=Crimson vs P2=Sky-Cyan)
  const isOnlinePlayerView = viewerPlayerId !== null;
  const isMine = isOnlinePlayerView ? bomb.owner === viewerPlayerId : bomb.owner === 1;
  const ringRgb = isOnlinePlayerView
    ? isMine
      ? '16, 185, 129' // Emerald green for own bomb in online
      : '244, 63, 94' // Crimson red for opponent bomb in online
    : bomb.owner === 1
      ? '244, 63, 94' // Crimson for P1 in local/spectator
      : '56, 189, 248'; // Sky-cyan for P2 in local/spectator
  const accentHex = isOnlinePlayerView
    ? isMine
      ? '#6ee7b7'
      : '#fda4af'
    : bomb.owner === 1
      ? '#fda4af'
      : '#7dd3fc';
  const badgeBg = isOnlinePlayerView
    ? isMine
      ? 'rgba(6, 78, 59, 0.92)'
      : 'rgba(136, 19, 55, 0.92)'
    : bomb.owner === 1
      ? 'rgba(136, 19, 55, 0.92)'
      : 'rgba(12, 74, 110, 0.92)';
  const tagText = isOnlinePlayerView
    ? isMine
      ? locale === 'zh'
        ? '己方'
        : 'MINE'
      : locale === 'zh'
        ? '对手'
        : 'FOE'
    : bomb.owner === 1
      ? 'P1'
      : 'P2';

  ctx.save();

  // Pulsing owner-colored danger zone ring on felt
  ctx.beginPath();
  ctx.arc(x, y, r + 6 + pulse * 4, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${ringRgb}, ${0.42 + pulse * 0.38})`;
  ctx.lineWidth = 2.2;
  ctx.setLineDash(isMine ? [5, 3] : [3, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const aura = ctx.createRadialGradient(x, y, r * 0.4, x, y, r + 11);
  aura.addColorStop(0, `rgba(${ringRgb}, 0.34)`);
  aura.addColorStop(1, `rgba(${ringRgb}, 0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, r + 11, 0, Math.PI * 2);
  ctx.fill();

  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, r * 0.96, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
  ctx.fill();

  // Iron bomb body
  const bodyGrad = ctx.createRadialGradient(
    x - r * 0.32,
    y - r * 0.32,
    r * 0.12,
    x,
    y,
    r
  );
  bodyGrad.addColorStop(0, '#52525b');
  bodyGrad.addColorStop(0.35, '#27272a');
  bodyGrad.addColorStop(0.8, '#09090b');
  bodyGrad.addColorStop(1, '#020203');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = `rgba(${ringRgb}, ${0.7 + pulse * 0.28})`;
  ctx.stroke();

  // Metallic upper sheen
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.34, r * 0.28, r * 0.16, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.fill();

  // Owner core symbol right on the bomb sphere
  ctx.fillStyle = accentHex;
  ctx.font = '900 9px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`P${bomb.owner}`, x, y + 0.5);

  // Metallic fuse cap / neck
  ctx.save();
  ctx.translate(x + r * 0.55, y - r * 0.65);
  ctx.rotate(0.65);
  ctx.fillStyle = '#3f3f46';
  ctx.strokeStyle = '#71717a';
  ctx.lineWidth = 1;
  ctx.fillRect(-3.5, -3, 7, 5);
  ctx.strokeRect(-3.5, -3, 7, 5);
  ctx.restore();

  // Curved burning fuse cord
  const fuseStartX = x + r * 0.72;
  const fuseStartY = y - r * 0.82;
  const fuseTipX = x + r * 1.15;
  const fuseTipY = y - r * 1.32;
  ctx.beginPath();
  ctx.moveTo(fuseStartX, fuseStartY);
  ctx.quadraticCurveTo(x + r * 1.15, y - r * 0.9, fuseTipX, fuseTipY);
  ctx.strokeStyle = '#d6d3d1';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Animated crackling fuse spark star
  const sparkR = 4.2 + pulse * 2.6;
  const sparkGrad = ctx.createRadialGradient(fuseTipX, fuseTipY, 0.5, fuseTipX, fuseTipY, sparkR * 1.6);
  sparkGrad.addColorStop(0, '#ffffff');
  sparkGrad.addColorStop(0.35, '#fde047');
  sparkGrad.addColorStop(0.75, '#f97316');
  sparkGrad.addColorStop(1, `rgba(${ringRgb}, 0)`);
  ctx.fillStyle = sparkGrad;
  ctx.beginPath();
  ctx.arc(fuseTipX, fuseTipY, sparkR * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Sharp spark cross rays
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 4; i++) {
    const a = now * 7 + (i * Math.PI) / 4;
    const len = sparkR * (i % 2 === 0 ? 1.15 : 0.85);
    ctx.beginPath();
    ctx.moveTo(fuseTipX - Math.cos(a) * len, fuseTipY - Math.sin(a) * len);
    ctx.lineTo(fuseTipX + Math.cos(a) * len, fuseTipY + Math.sin(a) * len);
    ctx.stroke();
  }

  // Crisp owner pill tag beneath the bomb
  ctx.font = '800 9px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(tagText).width;
  const pw = Math.max(22, tw + 8);
  const ph = 13;
  const px = x - pw / 2;
  const py = y + r + 4;
  roundRectPath(ctx, px, py, pw, ph, 5);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.strokeStyle = `rgba(${ringRgb}, 0.85)`;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accentHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, x, py + ph / 2 + 0.5);

  ctx.restore();
}

/**
 * Renders the burning-to-ash incineration animation when a ball is destroyed by Reze's
 * Bomb Missile or passive Table Bomb.
 */
function drawIncinerationEffect(
  ctx: CanvasRenderingContext2D,
  fx: IncinerationEffect
): void {
  const progress = Math.max(0, Math.min(1, 1 - fx.life / fx.maxLife));
  const r = GAME_CONFIG.physics.ballRadius;
  const { x, y } = fx;

  ctx.save();

  // 1. Scorched black char mark on the felt that lingers and fades softly
  const scorchAlpha = progress < 0.2 ? progress * 3 : (1 - progress) * 0.65;
  const scorchGrad = ctx.createRadialGradient(x, y, 2, x, y, r * (1.55 + progress * 0.35));
  scorchGrad.addColorStop(0, `rgba(12, 10, 9, ${Math.min(0.75, scorchAlpha)})`);
  scorchGrad.addColorStop(0.55, `rgba(127, 29, 29, ${Math.min(0.42, scorchAlpha * 0.6)})`);
  scorchGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = scorchGrad;
  ctx.beginPath();
  ctx.arc(x, y, r * (1.55 + progress * 0.35), 0, Math.PI * 2);
  ctx.fill();

  // 2. Shrinking, charred & cracked incandescent ball body (0 -> 0.82)
  if (progress < 0.82) {
    const bodyT = progress / 0.82;
    const curR = r * Math.max(0.12, 1 - Math.pow(bodyT, 1.55) * 0.85);
    const alpha = Math.max(0, 1 - Math.pow(bodyT, 2.2));

    ctx.save();
    ctx.globalAlpha = alpha;

    // Charred black sphere with molten orange-crimson inner glow
    const charGrad = ctx.createRadialGradient(x, y, curR * 0.1, x, y, curR);
    charGrad.addColorStop(0, progress < 0.25 ? '#ffffff' : '#f97316');
    charGrad.addColorStop(0.4, progress < 0.25 ? '#fde047' : '#7f1d1d');
    charGrad.addColorStop(0.75, '#1c1917');
    charGrad.addColorStop(1, '#09090b');
    ctx.beginPath();
    ctx.arc(x, y, curR, 0, Math.PI * 2);
    ctx.fillStyle = charGrad;
    ctx.fill();

    // Glowing molten magma cracks splitting across the burning ball
    ctx.strokeStyle = progress < 0.35 ? '#fef08a' : '#fb923c';
    ctx.lineWidth = Math.max(0.8, 2.2 * (1 - bodyT));
    for (let i = 0; i < 6; i++) {
      const baseAngle = (i * Math.PI) / 3 + fx.ballId * 0.7;
      const midA = baseAngle + (i % 2 === 0 ? 0.28 : -0.25);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(midA) * curR * 0.55, y + Math.sin(midA) * curR * 0.55);
      ctx.lineTo(x + Math.cos(baseAngle) * curR * 0.96, y + Math.sin(baseAngle) * curR * 0.96);
      ctx.stroke();
    }

    // Incandescent rim
    ctx.beginPath();
    ctx.arc(x, y, curR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(251, 146, 60, ${0.85 * (1 - bodyT)})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  // 3. Rising licking flame tongues wrapping around the incinerating ball
  if (progress < 0.9) {
    const flameAlpha = Math.sin(Math.min(1, progress / 0.9) * Math.PI);
    const tongues = 5;
    for (let i = 0; i < tongues; i++) {
      const phase = fx.ballId * 1.3 + i * 1.45;
      const spreadX = Math.sin(phase + progress * 5) * r * (0.65 - progress * 0.25);
      const liftY = -progress * 26 - (i % 3) * 6;
      const fw = (5.5 - progress * 3) * (0.8 + 0.3 * Math.sin(phase));
      const fh = (14 + (i % 2) * 8) * (1 - progress * 0.45);
      const bx = x + spreadX;
      const by = y + 4 + liftY * 0.45;

      const fGrad = ctx.createLinearGradient(bx, by, bx, by - fh);
      fGrad.addColorStop(0, `rgba(254, 240, 138, ${0.9 * flameAlpha})`);
      fGrad.addColorStop(0.45, `rgba(249, 115, 22, ${0.82 * flameAlpha})`);
      fGrad.addColorStop(0.85, `rgba(225, 29, 72, ${0.55 * flameAlpha})`);
      fGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');

      ctx.beginPath();
      ctx.moveTo(bx - fw, by);
      ctx.quadraticCurveTo(bx - fw * 0.6, by - fh * 0.6, bx, by - fh);
      ctx.quadraticCurveTo(bx + fw * 0.6, by - fh * 0.6, bx + fw, by);
      ctx.closePath();
      ctx.fillStyle = fGrad;
      ctx.fill();
    }
  }

  // 4. Drifting glowing ember specks + dark ash flakes floating away
  const specks = 9;
  for (let i = 0; i < specks; i++) {
    const a = (i / specks) * Math.PI * 2 + fx.ballId;
    const dist = r * 0.35 + progress * (22 + (i % 3) * 10);
    const ex = x + Math.cos(a) * dist * 0.85;
    const ey = y + Math.sin(a) * dist * 0.55 - progress * (18 + (i % 4) * 7);
    const eAlpha = Math.max(0, 1 - progress * 1.08);
    const isAsh = i % 3 === 0;
    ctx.beginPath();
    ctx.arc(ex, ey, isAsh ? 2.4 : 1.7, 0, Math.PI * 2);
    ctx.fillStyle = isAsh
      ? `rgba(41, 37, 36, ${eAlpha * 0.85})`
      : i % 2 === 0
        ? `rgba(253, 224, 71, ${eAlpha})`
        : `rgba(251, 113, 133, ${eAlpha})`;
    ctx.fill();
  }

  // 5. Initial blinding white-orange flash burst (0 -> 0.22)
  if (progress < 0.22) {
    const flashAlpha = 1 - progress / 0.22;
    const flashR = r * (1.2 + progress * 4.5);
    const flashGrad = ctx.createRadialGradient(x, y, 0, x, y, flashR);
    flashGrad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * flashAlpha})`);
    flashGrad.addColorStop(0.45, `rgba(253, 224, 71, ${0.7 * flashAlpha})`);
    flashGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = flashGrad;
    ctx.beginPath();
    ctx.arc(x, y, flashR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders Reze's Bomb-Devil Missile cue ball — matte-black torpedo/warhead dome
 * with iconic grinning white teeth along the lower jaw, 4 splayed rear fins,
 * and blazing white-to-crimson rocket exhaust jet oriented along velocity/aim.
 */
function drawRezeMissileCueBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  angleRad: number,
  isInFlight: boolean
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const now = performance.now() * 0.001;
  const flicker = 0.5 + 0.5 * Math.sin(now * 32);
  const zHeight = ball.z ?? 0;
  const liftScale = 1 + Math.min(0.32, zHeight / (r * 5));

  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(angleRad);
  ctx.scale(liftScale, liftScale);

  // Subtle crimson heat-distortion aura around warhead
  const heatGlow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.2);
  heatGlow.addColorStop(0, isInFlight ? 'rgba(244, 63, 94, 0.42)' : 'rgba(244, 63, 94, 0.24)');
  heatGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = heatGlow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Drop shadow on felt
  ctx.save();
  ctx.translate(3 + zHeight * 0.2, 4 + zHeight * 0.3);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.35, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fill();
  ctx.restore();

  // 1. Blazing rocket exhaust plume behind tail fins (stronger in flight, idling while armed)
  const flameLen = (isInFlight ? r * 2.45 : r * 1.25) + flicker * (isInFlight ? 10 : 4);
  const flameWidth = isInFlight ? r * 0.85 : r * 0.5;
  const exhaustGrad = ctx.createLinearGradient(-r * 0.75, 0, -r * 0.75 - flameLen, 0);
  exhaustGrad.addColorStop(0, '#ffffff');
  exhaustGrad.addColorStop(0.25, '#fde047');
  exhaustGrad.addColorStop(0.55, '#fb7185');
  exhaustGrad.addColorStop(0.85, 'rgba(225, 29, 72, 0.65)');
  exhaustGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');

  ctx.beginPath();
  ctx.moveTo(-r * 0.75, -flameWidth);
  ctx.quadraticCurveTo(
    -r * 0.75 - flameLen * 0.55,
    -flameWidth * 0.7,
    -r * 0.75 - flameLen,
    0
  );
  ctx.quadraticCurveTo(
    -r * 0.75 - flameLen * 0.55,
    flameWidth * 0.7,
    -r * 0.75,
    flameWidth
  );
  ctx.closePath();
  ctx.fillStyle = exhaustGrad;
  ctx.fill();

  // Bright white inner exhaust core
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, -flameWidth * 0.45);
  ctx.lineTo(-r * 0.78 - flameLen * 0.52, 0);
  ctx.lineTo(-r * 0.78, flameWidth * 0.45);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();

  // 2. Four splayed Bomb-Devil tail fins flaring backward (matching reference silhouette)
  const drawFin = (ySign: number, outerSpread: number, lengthBack: number, width: number) => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, ySign * r * 0.35);
    ctx.lineTo(-r * lengthBack, ySign * r * outerSpread);
    ctx.lineTo(-r * (lengthBack - 0.25), ySign * r * (outerSpread - width));
    ctx.lineTo(-r * 0.78, ySign * r * 0.15);
    ctx.closePath();
    const finGrad = ctx.createLinearGradient(-r * 0.5, 0, -r * lengthBack, ySign * r * outerSpread);
    finGrad.addColorStop(0, '#18181b');
    finGrad.addColorStop(0.55, '#52525b');
    finGrad.addColorStop(1, '#e4e4e7');
    ctx.fillStyle = finGrad;
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  // Outer pair + inner pair of splayed fins
  drawFin(-1, 1.15, 1.55, 0.34);
  drawFin(1, 1.15, 1.55, 0.34);
  drawFin(-1, 0.52, 1.48, 0.28);
  drawFin(1, 0.52, 1.48, 0.28);

  // 3. Matte-black rounded Bomb-Devil warhead helmet/dome body
  ctx.beginPath();
  // Smooth rounded nose at +1.28*r, tapered waist at -0.95*r
  ctx.moveTo(-r * 0.92, -r * 0.58);
  ctx.bezierCurveTo(-r * 0.25, -r * 1.05, r * 0.95, -r * 1.05, r * 1.24, -r * 0.18);
  ctx.quadraticCurveTo(r * 1.32, 0, r * 1.22, r * 0.22);
  // Lower jaw cutout / Bomb-Devil chin profile
  ctx.lineTo(r * 0.52, r * 0.38);
  ctx.lineTo(r * 0.68, r * 0.76);
  ctx.bezierCurveTo(r * 0.1, r * 0.98, -r * 0.55, r * 0.85, -r * 0.92, r * 0.58);
  ctx.closePath();

  const hullGrad = ctx.createLinearGradient(-r * 0.4, -r * 0.95, r * 0.6, r * 0.9);
  hullGrad.addColorStop(0, '#52525b');
  hullGrad.addColorStop(0.22, '#27272a');
  hullGrad.addColorStop(0.55, '#09090b');
  hullGrad.addColorStop(1, '#020203');
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = isInFlight ? '#fb7185' : '#fda4af';
  ctx.stroke();

  // Sharp metallic nose highlight along the upper warhead curve
  ctx.beginPath();
  ctx.moveTo(-r * 0.15, -r * 0.72);
  ctx.quadraticCurveTo(r * 0.55, -r * 0.8, r * 0.92, -r * 0.36);
  ctx.strokeStyle = 'rgba(244, 244, 245, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Bright glowing metallic band near rear collar (matching the bright flare in reference)
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, -r * 0.68);
  ctx.quadraticCurveTo(-r * 0.38, 0, -r * 0.58, r * 0.68);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 4. Iconic jagged white Bomb-Devil grinning teeth nestled in the jaw cutout
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(r * 0.08, r * 0.34);
  ctx.lineTo(r * 0.68, r * 0.34);
  ctx.lineTo(r * 0.58, r * 0.66);
  ctx.lineTo(r * 0.08, r * 0.62);
  ctx.closePath();
  ctx.fillStyle = '#fef2f2';
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Individual teeth vertical dividers + horizontal bite line
  ctx.beginPath();
  ctx.moveTo(r * 0.1, r * 0.49);
  ctx.lineTo(r * 0.63, r * 0.49);
  for (let tx = 0.22; tx <= 0.54; tx += 0.11) {
    ctx.moveTo(r * tx, r * 0.34);
    ctx.lineTo(r * tx, r * 0.64);
  }
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawMikasaPlantedAnchor(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  anchor: MikasaAnchorState
): void {
  const now = performance.now() * 0.001;
  const pulse = 0.5 + 0.5 * Math.sin(now * 6.5);
  const tipX =
    cueBall.x + (anchor.anchorPoint.x - cueBall.x) * Math.min(1, anchor.plantProgress);
  const tipY =
    cueBall.y + (anchor.anchorPoint.y - cueBall.y) * Math.min(1, anchor.plantProgress);
  const angle = Math.atan2(anchor.dir.y, anchor.dir.x);

  ctx.save();

  // Taut silver-emerald tether cable connecting cue ball to the planted rail anchor
  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = `rgba(74, 222, 128, ${0.3 + pulse * 0.22})`;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Pulsing beacon ring around the planted anchor spike on the rail
  ctx.translate(tipX, tipY);
  ctx.beginPath();
  ctx.arc(0, 0, 11 + pulse * 4, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(74, 222, 128, ${0.55 + pulse * 0.35})`;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-6, -8);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ef4444';
  ctx.fill();

  ctx.restore();
}

function drawMikasaGrapplePreview(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  anchor: Vec2
): void {
  const now = performance.now() * 0.001;
  const pulse = 0.5 + 0.5 * Math.sin(now * 7);
  const dx = anchor.x - cueBall.x;
  const dy = anchor.y - cueBall.y;
  const angle = Math.atan2(dy, dx);

  ctx.save();

  // Twin steel-wire preview path
  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(anchor.x, anchor.y);
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(anchor.x, anchor.y);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -now * 36;
  ctx.stroke();
  ctx.setLineDash([]);

  // Target anchor reticle pinned on the cushion edge
  ctx.translate(anchor.x, anchor.y);
  ctx.beginPath();
  ctx.arc(0, 0, 10 + pulse * 3, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(74, 222, 128, ${0.55 + pulse * 0.35})`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Mini 3-prong grapple head icon pointing into the rail
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -6);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-4, 6);
  ctx.closePath();
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

function drawMikasaActiveGrapple(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  balls: Ball[],
  grapple: MikasaGrappleState
): void {
  const tipX =
    grapple.phase === 'firing'
      ? cueBall.x + (grapple.anchorPoint.x - cueBall.x) * grapple.cableProgress
      : grapple.anchorPoint.x;
  const tipY =
    grapple.phase === 'firing'
      ? cueBall.y + (grapple.anchorPoint.y - cueBall.y) * grapple.cableProgress
      : grapple.anchorPoint.y;

  const angle = Math.atan2(grapple.dir.y, grapple.dir.x);
  const px = -Math.sin(angle);
  const py = Math.cos(angle);
  const r = GAME_CONFIG.physics.ballRadius;

  ctx.save();

  // Emerald-silver glow around cue ball & all dragged balls
  const highlightedIds = [0, ...grapple.draggedBallIds];
  for (const id of highlightedIds) {
    const b = balls.find((x) => x.id === id);
    if (!b || b.pocketed) continue;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r + 3.5, 0, Math.PI * 2);
    ctx.strokeStyle = id === 0 ? 'rgba(74, 222, 128, 0.85)' : 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = id === 0 ? 2.4 : 1.8;
    ctx.stroke();
  }

  // Twin taut metallic ODM steel cables
  for (const offset of [-2.2, 2.2]) {
    ctx.beginPath();
    ctx.moveTo(cueBall.x + px * offset, cueBall.y + py * offset);
    ctx.lineTo(tipX + px * (offset * 0.4), tipY + py * (offset * 0.4));
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Subtle green energy shimmer along the centerline of the cable
  ctx.beginPath();
  ctx.moveTo(cueBall.x, cueBall.y);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Metallic 3-prong ODM grapple spike embedded in the rail
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-6, -8);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Crimson scarf-accent flare at the anchor clamp
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ef4444';
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Renders Rudeus's preserved phantom clone cue balls (saved until his next turn)
 * and, when it is Rudeus's turn to choose among the 3 cue balls, highlights all candidates
 * (the main cue ball + surviving clones) with pulsing teal tap rings and clear labels.
 */
function drawRudeusSavedClones(
  ctx: CanvasRenderingContext2D,
  savedClones: Record<PlayerId, Vec2[]>,
  mainCueBall: Ball | null,
  isChoosingCue: boolean,
  choosingPlayerId: PlayerId | null,
  locale: 'zh' | 'en'
): void {
  const r = GAME_CONFIG.physics.ballRadius;
  const nowSec = performance.now() * 0.001;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 6.0);

  const drawPhantomCueBall = (x: number, y: number, isInteractive: boolean) => {
    ctx.save();
    // Soft shadow on felt
    ctx.beginPath();
    ctx.arc(x + 2, y + 3, r * 0.96, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fill();

    // Translucent cyan-teal holographic aura
    const auraR = r * (isInteractive ? 1.85 + pulse * 0.28 : 1.45 + pulse * 0.12);
    const aura = ctx.createRadialGradient(x, y, r * 0.4, x, y, auraR);
    aura.addColorStop(0, isInteractive ? 'rgba(45, 212, 191, 0.55)' : 'rgba(45, 212, 191, 0.30)');
    aura.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.beginPath();
    ctx.arc(x, y, auraR, 0, Math.PI * 2);
    ctx.fillStyle = aura;
    ctx.fill();

    // Translucent pearlescent phantom cue sphere
    ctx.globalAlpha = isInteractive ? 0.88 : 0.58;
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.1, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#ccfbf1');
    grad.addColorStop(1, '#2dd4bf');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.9)';
    ctx.lineWidth = isInteractive ? 2 : 1.4;
    ctx.stroke();
    ctx.restore();
  };

  const drawSelectionRing = (x: number, y: number, label: string) => {
    ctx.save();
    const ringR = r + 7 + pulse * 4;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(45, 212, 191, ${(0.65 + pulse * 0.35).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 4]);
    ctx.lineDashOffset = -nowSec * 22;
    ctx.stroke();
    ctx.setLineDash([]);

    // Compact pill badge below the ball
    ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const padX = 6;
    const pillW = textW + padX * 2;
    const pillH = 16;
    const px = x - pillW / 2;
    const py = y + r + 10;
    roundRectPath(ctx, px, py, pillW, pillH, 8);
    ctx.fillStyle = 'rgba(6, 78, 59, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ccfbf1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, py + pillH / 2 + 0.5);
    ctx.restore();
  };

  const mainLabel = locale === 'zh' ? '本体' : 'MAIN';
  const cloneLabel = locale === 'zh' ? '分身' : 'CLONE';

  for (const pid of [1, 2] as PlayerId[]) {
    const clones = savedClones[pid];
    if (!clones || clones.length === 0) continue;
    const activeForThisPlayer = isChoosingCue && choosingPlayerId === pid;
    for (const c of clones) {
      drawPhantomCueBall(c.x, c.y, activeForThisPlayer);
      if (activeForThisPlayer) {
        drawSelectionRing(c.x, c.y, cloneLabel);
      }
    }
    if (activeForThisPlayer && mainCueBall) {
      drawSelectionRing(mainCueBall.x, mainCueBall.y, mainLabel);
    }
  }
}

/**
 * Vera's silk thread, drawn beneath the balls. A newly completed pair shoots out
 * quickly from the first ball, then settles straight with a barely visible elastic bow.
 * Once taut, only a low-contrast dashed strand drifts along the line.
 */
function drawWeaverThread(
  ctx: CanvasRenderingContext2D,
  link: WeaverLinkState,
  balls: readonly Ball[],
  nowSec: number,
  connectElapsedSec: number | null
): void {
  if (link.firstBallId === null || link.secondBallId === null) return;
  const first = balls.find((ball) => ball.id === link.firstBallId);
  const second = balls.find((ball) => ball.id === link.secondBallId);
  if (!first || !second || first.pocketed || second.pocketed) return;
  if (first.id === second.id) return;

  const connection =
    connectElapsedSec === null
      ? null
      : getWeaverThreadConnectionFrame(connectElapsedSec);
  const extension = connection?.extension ?? 1;
  if (extension <= 0.002) return;
  const lineWidth = connection?.lineWidth ?? WEAVER_THREAD_STEADY_WIDTH;
  const bowOffset = connection?.bowOffset ?? 0;
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;
  const midX = (first.x + second.x) * 0.5;
  const midY = (first.y + second.y) * 0.5;
  const controlX = midX + nx * bowOffset * 2;
  const controlY = midY + ny * bowOffset * 2;

  const traceThread = (upTo: number): void => {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    if (bowOffset < 0.01) {
      ctx.lineTo(first.x + dx * upTo, first.y + dy * upTo);
      return;
    }
    const segments = 24;
    for (let i = 1; i <= segments; i++) {
      const t = upTo * (i / segments);
      const inv = 1 - t;
      ctx.lineTo(
        inv * inv * first.x + 2 * inv * t * controlX + t * t * second.x,
        inv * inv * first.y + 2 * inv * t * controlY + t * t * second.y
      );
    }
  };

  ctx.save();
  ctx.lineCap = 'round';

  // Hairline dark backing gives contrast on the felt without reading as a heavy outline.
  traceThread(extension);
  ctx.strokeStyle = 'rgba(5, 16, 12, 0.16)';
  ctx.lineWidth = lineWidth + 1.1;
  ctx.stroke();

  // Quiet continuous silk core, then a slow low-brightness flowing strand.
  traceThread(extension);
  ctx.strokeStyle = 'rgba(247, 209, 108, 0.17)';
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  traceThread(extension);
  ctx.strokeStyle = 'rgba(252, 224, 148, 0.58)';
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([6, 11]);
  ctx.lineDashOffset = -((nowSec * 10) % 17);
  ctx.stroke();
  ctx.setLineDash([]);

  if (connection && extension < 0.995) {
    // A tiny bright bead leads the growing silk strand until it reaches the second ball.
    const inv = 1 - extension;
    const tipX =
      inv * inv * first.x + 2 * inv * extension * controlX + extension * extension * second.x;
    const tipY =
      inv * inv * first.y + 2 * inv * extension * controlY + extension * extension * second.y;
    const tipAlpha = Math.min(1, extension * 5) * (1 - extension * 0.35);
    // Three tiny flat-alpha discs give a soft falloff without a per-frame gradient shader.
    ctx.fillStyle = `rgba(255, 225, 150, ${(0.14 * tipAlpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 244, 205, ${(0.26 * tipAlpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 250, 233, ${(0.86 * tipAlpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const arrowVisibility = Math.max(0, Math.min(1, (extension - 0.82) / 0.18));
  if (arrowVisibility > 0.01) {
    const drawArrowhead = (
      x: number,
      y: number,
      ax: number,
      ay: number
    ) => {
      const length = 5.6;
      const halfWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x + ax * length, y + ay * length);
      ctx.lineTo(x - ay * halfWidth, y + ax * halfWidth);
      ctx.lineTo(x + ay * halfWidth, y - ax * halfWidth);
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 229, 150, ${(0.72 * arrowVisibility).toFixed(3)})`;
      ctx.fill();
    };
    const centerX = midX + nx * bowOffset;
    const centerY = midY + ny * bowOffset;
    const arrowGap = 1.2;
    drawArrowhead(
      centerX - ux * arrowGap,
      centerY - uy * arrowGap,
      -ux,
      -uy
    );
    drawArrowhead(
      centerX + ux * arrowGap,
      centerY + uy * arrowGap,
      ux,
      uy
    );
  }
  ctx.restore();
}

/**
 * Reverse impulse release: light rushes from the struck linked ball to its partner
 * while the spent thread dissolves behind it. Drawn below the balls like the live thread;
 * the far-ball halo is drawn separately above the ball.
 */
function drawWeaverThreadBursts(
  ctx: CanvasRenderingContext2D,
  bursts: readonly WeaverThreadBurst[],
  balls: readonly Ball[],
  nowSec: number
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const burst of bursts) {
    const life = Math.max(0, Math.min(burst.maxLife, burst.life));
    const total = Math.max(0.01, burst.maxLife || WEAVER_THREAD_BURST_SEC);
    const progress = 1 - life / total;
    if (progress < 0 || progress > 1) continue;
    const phase = getWeaverThreadBurstFrame(progress);
    const hit = balls.find((ball) => ball.id === burst.hitBallId);
    const partner = balls.find((ball) => ball.id === burst.otherBallId);
    if (!hit || !partner || hit.pocketed || partner.pocketed) continue;
    const dx = partner.x - hit.x;
    const dy = partner.y - hit.y;
    if (Math.hypot(dx, dy) < 0.01) continue;

    ctx.save();
    if (phase.lineAlpha > 0.01) {
      ctx.globalAlpha = phase.lineAlpha;
      ctx.beginPath();
      ctx.moveTo(hit.x, hit.y);
      ctx.lineTo(partner.x, partner.y);
      ctx.strokeStyle = 'rgba(252, 224, 148, 0.86)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 9]);
      ctx.lineDashOffset = -((nowSec * 18) % 14);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (phase.pulseAlpha > 0.01 && phase.headProgress > 0.004) {
      const headT = Math.max(0, Math.min(1, phase.headProgress));
      const tailT = Math.max(0, headT - 0.24);
      const tailX = hit.x + dx * tailT;
      const tailY = hit.y + dy * tailT;
      const headX = hit.x + dx * headT;
      const headY = hit.y + dy * headT;
      const pulse = phase.pulseAlpha;
      const lightGrad = ctx.createLinearGradient(tailX, tailY, headX, headY);
      lightGrad.addColorStop(0, 'rgba(255, 223, 144, 0)');
      lightGrad.addColorStop(
        0.62,
        `rgba(255, 228, 160, ${(0.62 * pulse).toFixed(3)})`
      );
      lightGrad.addColorStop(
        1,
        `rgba(255, 250, 231, ${(0.96 * pulse).toFixed(3)})`
      );
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.strokeStyle = lightGrad;
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // Small travelling bead at the head of the light.
      const beadGlow = ctx.createRadialGradient(headX, headY, 0, headX, headY, 7.5);
      beadGlow.addColorStop(
        0,
        `rgba(255, 250, 231, ${(0.52 * pulse).toFixed(3)})`
      );
      beadGlow.addColorStop(1, 'rgba(255, 235, 178, 0)');
      ctx.fillStyle = beadGlow;
      ctx.beginPath();
      ctx.arc(headX, headY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 248, 226, ${(0.94 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(headX, headY, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Small two-ring halo that blooms around the far ball as the light packet arrives. */
function drawWeaverThreadBurstHalos(
  ctx: CanvasRenderingContext2D,
  bursts: readonly WeaverThreadBurst[],
  balls: readonly Ball[]
): void {
  const radius = GAME_CONFIG.physics.ballRadius;
  ctx.save();
  for (const burst of bursts) {
    const life = Math.max(0, Math.min(burst.maxLife, burst.life));
    const total = Math.max(0.01, burst.maxLife || WEAVER_THREAD_BURST_SEC);
    const phase = getWeaverThreadBurstFrame(1 - life / total);
    if (!phase.arrived || phase.haloAlpha <= 0.01) continue;
    const partner = balls.find((ball) => ball.id === burst.otherBallId);
    if (!partner || partner.pocketed) continue;
    const eased = 1 - Math.pow(1 - phase.haloProgress, 2);

    ctx.save();
    ctx.globalAlpha = phase.haloAlpha;
    ctx.beginPath();
    ctx.arc(partner.x, partner.y, radius + 3.4 + eased * 9, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 141, 0.84)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.globalAlpha = phase.haloAlpha * 0.56;
    ctx.beginPath();
    ctx.arc(partner.x, partner.y, radius + 2.1 + eased * 4.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 247, 224, 0.94)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Vera's quiet Counterweave highlights: light pulsing rings while choosing the pair,
 * then a restrained ring around each linked ball. Deliberately no ①② number badges:
 * the balls keep their own printed numbers and the thread sits beneath them.
 */
function drawWeaverLink(
  ctx: CanvasRenderingContext2D,
  link: WeaverLinkState,
  balls: readonly Ball[],
  nowSec: number,
  connectElapsedSec: number | null
): void {
  const first =
    link.firstBallId === null
      ? null
      : balls.find((ball) => ball.id === link.firstBallId) ?? null;
  const second =
    link.secondBallId === null
      ? null
      : balls.find((ball) => ball.id === link.secondBallId) ?? null;

  const complete =
    link.firstBallId !== null &&
    link.secondBallId !== null &&
    first !== null &&
    second !== null &&
    !first.pocketed &&
    !second.pocketed;

  if (!complete) {
    if (link.firstBallId !== null && link.secondBallId !== null) return;
    for (const ball of balls) {
      if (ball.id <= 0 || ball.pocketed || ball.isClone) continue;
      const selected = ball.id === link.firstBallId;
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5 + ball.id * 0.7);
      ctx.save();
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 19.3 + pulse * (selected ? 1.4 : 0.8), 0, Math.PI * 2);
      ctx.strokeStyle = selected
        ? `rgba(255, 224, 138, ${0.54 + pulse * 0.18})`
        : `rgba(245, 196, 81, ${0.16 + pulse * 0.07})`;
      ctx.lineWidth = selected ? 2 : 1.25;
      ctx.setLineDash(selected ? [6, 5] : [3, 6]);
      ctx.lineDashOffset = -nowSec * (selected ? 18 : 10);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  const connection =
    connectElapsedSec === null
      ? null
      : getWeaverThreadConnectionFrame(connectElapsedSec);
  const settleOffset = connection ? (1 - connection.tightening) * 2.4 : 0;
  for (const [ball, phase] of [
    [first, 0],
    [second, Math.PI],
  ] as const) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4 + phase);
    const destinationGlow =
      phase === Math.PI ? connection?.completionGlow ?? 0 : 0;
    ctx.save();
    ctx.beginPath();
    ctx.arc(
      ball.x,
      ball.y,
      19.3 + pulse * 0.8 + settleOffset + destinationGlow * 2.1,
      0,
      Math.PI * 2
    );
    ctx.strokeStyle = `rgba(255, 224, 138, ${(0.42 + pulse * 0.16 + destinationGlow * 0.16).toFixed(3)})`;
    ctx.lineWidth = 1.7 + destinationGlow * 0.25;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = nowSec * (phase === 0 ? 16 : -16);
    ctx.stroke();
    ctx.restore();
  }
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
