import type { CushionSegment, Pocket, TableGeometry, TrajectoryPreviewOptions } from '../types/game';

/** Esdeath Ice Path deterministic slip deflection angle range (degrees) — tweak here for feel */
export const ICE_DEFLECT_MIN_DEG = 10.0;
export const ICE_DEFLECT_MAX_DEG = 16.0;

/**
 * Centralized game configuration for physics, table geometry, rendering colors,
 * and character skill balance values.
 */
export const GAME_CONFIG = {
  table: {
    /** Playing surface inner dimensions (standard 2:1 ratio) */
    playWidth: 1000,
    playHeight: 500,
    /** Wood rail & cushion border thickness around the playing field */
    railWidth: 68,
    /** Head string (baulk line) X coordinate (1/4 table length) */
    headStringX: 250,
    /** Head spot where cue ball starts */
    headSpot: { x: 250, y: 250 },
    /** Foot spot where apex of the 15-ball triangle rack is placed */
    footSpot: { x: 750, y: 250 },
    /** Pocket mouth half-openings along inner rail lines */
    cornerPocketMouth: 36,
    sidePocketMouth: 28,
    /** Visual pocket circle sizes */
    cornerPocketVisualRadius: 27,
    sidePocketVisualRadius: 24,
    /** Capture radii from pocket center to ball center */
    cornerPocketCaptureRadius: 26,
    sidePocketCaptureRadius: 24,
    /** Offset of pocket centers outside the inner playing rectangle */
    cornerPocketOffset: -4,
    sidePocketOffset: -16,
    /** Length of pocket jaw walls extending behind the cushion line */
    jawDepth: 28,
  },

  physics: {
    /** Standard ball radius in logical table units */
    ballRadius: 14,
    /** Small spacing gap between racked balls to prevent initial overlap numerical noise */
    rackGap: 0.35,
    /** Fixed physics simulation step (60 Hz base tick) */
    fixedDt: 1 / 60,
    /** Minimum sub-steps per physics frame to prevent tunneling */
    minSubSteps: 16,
    /** Upper cap for adaptive sub-stepping */
    maxSubSteps: 64,
    /** Max ball displacement per sub-step as a fraction of ballRadius (guarantees zero tunneling) */
    maxDisplacementPerSubStepRatio: 0.22,
    /** Multi-pass collision iterations inside each sub-step for tight break-rack accuracy */
    collisionSolverIterations: 3,
    /** Elastic restitution between two billiard balls (0..1) */
    ballRestitution: 0.96,
    /** Elastic restitution against main rubber cushions (0..1) */
    cushionRestitution: 0.82,
    /** Elastic restitution against pocket jaws (0..1) */
    jawRestitution: 0.72,
    /** Random angular deviation (±deg) on cushion rebounds during normal shots (0° when Jebson skill is active) */
    normalCushionDeviationDeg: 5,
    /** Constant rolling friction deceleration on felt (px/s^2) */
    rollingFriction: 195,
    /** Velocity-proportional drag factor (1/s) for high-speed slide damping */
    linearDrag: 0.26,
    /** Speed below which a ball snaps to rest (px/s) */
    stopSpeedThreshold: 6,
    /** Shot speed bounds for standard shots (px/s) */
    minShotSpeed: 65,
    maxShotSpeed: 1550,
    /** Power curve exponent (>1 provides finer low-power control) */
    powerExponent: 1.35,
    /** Minimum normalized power required to release a shot (below cancels smoothly) */
    minReleasePower: 0.03,
    /** Maximum drag distance in table coordinates for 100% power */
    maxPullDistance: 170,
    /** Spacebar hold-to-charge rate (normalized power per second; clamps at 1.0) */
    spaceChargeRate: 0.62,
    /**
     * Jump shot (W) physics parameters.
     * Lifting the cue ball off the felt costs power, so a jump keeps only this share of a
     * normal shot's horizontal speed. 0.42 halves the old 0.84: at full power, first-landing
     * distance (935 -> 467 px) and landing speed (1227 -> 614 px/s) both drop ~50%.
     */
    jumpHorizontalScale: 0.42,
    jumpMinVz: 290,
    jumpMaxVz: 610,
    jumpGravity: 1650,
    jumpBounceRestitution: 0.28,
    /** Air drag coefficient (1/s) while a jump ball is airborne */
    jumpAirDrag: 0.08,
    /** Normal-jump landing halo diameter grows with flight distance, capped at +50% (150%) */
    jumpLandingGlowMaxGrowth: 0.5,
    /** Minimum normalized charge power required to clear a full blocking ball */
    jumpMinEffectivePower: 0.32,
    /** Curve / Massé shot (E) physics parameters */
    curveHorizontalScale: 0.88,
    curveMinAccel: 420,
    curveMaxAccel: 920,
    curveSpinDecay: 1.55,
  },

  aim: {
    /** Default aiming guide (non-skill state): cue line, ghost ball & short cue deflection only (no target-ball yellow guide) */
    normalPreview: {
      maxCueBounces: 0,
      maxTargetBounces: 0,
      targetGuideMaxLength: 0,
      cueDeflectionMaxLength: 28,
      limitByPower: false,
    } satisfies TrajectoryPreviewOptions,
    /** Jebson skill preview: multi-cushion full trajectory */
    jebsonPreview: {
      maxCueBounces: 2,
      maxTargetBounces: 1,
      targetGuideMaxLength: 1400,
      cueDeflectionMaxLength: 260,
      limitByPower: true,
      /** Normal shots always preview the reachable length at full power. */
      useFullPower: true,
    } satisfies TrajectoryPreviewOptions,
    /** Yun skill preview: ghost pass-through + 1 rail warp (no target-ball yellow guide) */
    yunPreview: {
      maxCueBounces: 0,
      maxTargetBounces: 0,
      targetGuideMaxLength: 0,
      cueDeflectionMaxLength: 28,
      limitByPower: false,
    } satisfies TrajectoryPreviewOptions,
  },

  skills: {
    lawrence: {
      id: 'lawrence' as const,
      name: 'Lawrence',
      title: '力量型 · 狂暴重击',
      /** 200% shot velocity cap (+100% power, zero angular drift) */
      powerMultiplier: 2.0,
      /** Cooldown in own shots after activation (resets to 0 if own ball legally pocketed) */
      cooldownShots: 2,
      /** Ready at match start */
      initialCooldown: 0,
      /** First-contact shockwave blast radius (~3.85x ball diameter) */
      shockwaveRadius: 108,
      /** Peak radial velocity impulse at blast center (px/s, deterministic distance falloff) */
      shockwaveMaxImpulse: 380,
      /** Shockwave ripple visual animation duration (seconds) */
      shockwaveVisualDuration: 0.36,
      /** Screen shake amplitude on release / shockwave (px) */
      screenShakeIntensity: 7.5,
      /** Max pocket radius multiplier at 100% charge while Power Smash is active (scales linearly from 1.0) */
      pocketScaleMax: 1.25,
    },
    jebson: {
      id: 'jebson' as const,
      name: 'Jebson',
      title: '策略型 · 轨迹洞察',
      /** Cooldown in own shots/turns after activation (8-Ball) */
      cooldownShots: 4,
      /** Ready at match start */
      initialCooldown: 0,
      /** Cue ball cushion bounces shown */
      maxCueBounces: 2,
      /** Struck target ball cushion bounces shown */
      maxTargetBounces: 1,
    },
    yun: {
      id: 'yun' as const,
      name: 'Yun',
      title: '幻影型 · 幽灵母球 · 穿库折跃',
      /** Cooldown in own shots/turns after activation */
      cooldownShots: 2,
      /** Ready from turn 1 (including Open Table) */
      initialCooldown: 0,
      /** Maximum rail warps per empowered shot */
      maxWarpsPerShot: 1,
      /** Velocity retention ratio after warping through a rail (1.0 = full speed) */
      warpSpeedRetention: 1.0,
      /** Safety margin inside the opposite rail upon exit (px, prevents re-collision) */
      warpExitMargin: 1.0,
      /** Entry & exit violet portal ripple animation duration (seconds) */
      warpPortalVisualDuration: 0.45,
    },
    rudeus: {
      id: 'rudeus' as const,
      name: 'Rudeus',
      title: '分身型 · 三重分身',
      /** Cooldown in own shots/turns after activation (each legally potted own ball reduces it by 1) */
      cooldownShots: 2,
      /** Ready at match start */
      initialCooldown: 0,
      /**
       * Lateral perpendicular distance (px) from real cue ball center to each clone center.
       * One ball diameter farther than the old 30px (~2px gap); clones now leave roughly
       * one full ball width of clearance from the real cue ball at spawn.
       */
      cloneLateralOffset: 58,
    },
    esdeath: {
      id: 'esdeath' as const,
      name: 'Esdeath',
      title: '防守控场型 · 冰霜领域',
      /** Cooldown in own shots/turns after activation (3 own shots, no pot refresh) */
      cooldownShots: 3,
      /** Ready at match start */
      initialCooldown: 0,
      /** Friction & drag multiplier while rolling on the ice path (~0.22x normal) */
      iceFrictionMultiplier: 0.22,
      /** Full ice path width as a multiple of ballRadius (2.4x ballRadius) */
      icePathWidthRatio: 2.4,
      /** Minimum cue-ball travel distance (px) between recorded ice path points */
      icePathSampleDist: 12,
      /** Hard cap on ice path polyline vertices to keep snapshots compact */
      icePathMaxPoints: 200,
      /** Minimum ball speed (px/s) required to trigger slip deflection on entering ice */
      iceSlipMinSpeed: 48,
      /** Per-ball cooldown (seconds) between slip deflections after exiting & re-entering ice */
      iceSlipCooldownSec: 0.3,
      /** Elastic restitution of the temporary sealed-pocket ice barrier */
      iceBarrierRestitution: 0.84,
      /** Visual fade-out duration (seconds) when the frost domain melts */
      meltFadeDuration: 0.3,
    },
    reze: {
      id: 'reze' as const,
      name: 'Reze',
      title: '爆破型 · 炸弹导弹与定时炸弹',
      /** Cooldown in own shots/turns after firing Bomb Missile */
      cooldownShots: 4,
      /** Ready at match start */
      initialCooldown: 0,
      /** Massive radial shockwave radius (px) centered on the incinerated first-hit ball */
      missileShockwaveRadius: 230,
      /** Peak radial impulse (px/s) at center of missile detonation */
      missileShockwaveMaxImpulse: 760,
      /** Minimum radial impulse (px/s) near edge of missile detonation */
      missileShockwaveMinImpulse: 180,
      /** Screen shake amplitude (px) on missile explosion */
      missileScreenShake: 12,
      /** Passive table bomb collision/visual radius (px) */
      bombRadius: 15,
      /** Maximum active passive bombs per Reze player on the table simultaneously */
      maxActiveBombsPerPlayer: 2,
      /** Duration (seconds) of the ball burning-to-ash incineration animation */
      incinerationAnimDuration: 1.0,
      /** Speed multiplier when a cue ball, clone, or non-owned ball touches a passive bomb (+20%, same direction) */
      bombSpeedMultiplier: 1.2,
    },
    mikasa: {
      id: 'mikasa' as const,
      name: 'Mikasa',
      title: '机动型 · 立体机动钩索',
      /** Base cooldown in own shots/turns after firing ODM Grapple */
      cooldownShots: 2,
      /** Extra cooldown when the direct airborne pull path crosses another ball */
      airborneCooldownExtraShots: 1,
      /** Ready at match start */
      initialCooldown: 0,
      /** Duration (seconds) for the steel grapple wire to shoot from cue ball to the rail */
      hookFireDuration: 0.085,
      /** Minimum reel-in zip speed (px/s) at low charge */
      reelMinSpeed: 980,
      /** Maximum reel-in zip speed (px/s) at full charge */
      reelMaxSpeed: 1580,
      /** Grab radius multiplier around cue ball (2.35x ballRadius) to drag balls along the path */
      dragGrabRadiusRatio: 2.35,
      /** Extra landing-spot clearance (px) from a ball touching a cushion, beyond the normal 2R + 1.5 px */
      railBlockerExtraClearance: 14,
      /** Inward distance from the cushion over which the extra clearance fades to zero (px) */
      railBlockerFadeDistance: 28,
    },
    celeste: {
      id: 'celeste' as const,
      name: 'Madeline',
      title: '玛德琳',
      /** Cooldown in own shots after placing a conveyor belt (casting turn is frozen) */
      cooldownShots: 2,
      /** Ready at match start */
      initialCooldown: 0,
      /** Conveyor surface length along its travel direction (px) */
      beltLength: 210,
      /** Conveyor surface width across the travel direction (px) */
      beltWidth: 72,
      /**
       * Three belt-force tiers:
       * - cue: the real cue ball gets strong along-arrow drive plus centerline pull.
       * - cueHit: object balls struck by the real cue ball this shot get medium drive.
       * - other: untouched balls get ONLY centerline attraction, never along-arrow
       *   acceleration or an entry kick; they coast on ordinary felt friction.
       * alongAccel (px/s²) builds speed along the arrow up to maxSpeed (px/s), with a
       * one-time entryBoost (px/s) kick when first getting on a belt during a shot.
       * The belt also steers sideways speed toward the centerline every step: farther
       * off-center means a faster pull, up to centerSpeed (px/s) at the belt edge, with
       * lateral acceleration limited by centerAccel (px/s²).
       */
      drive: {
        cue: {
          alongAccel: 1650,
          maxSpeed: 470,
          entryBoost: 120,
          centerAccel: 1650,
          centerSpeed: 260,
        },
        cueHit: {
          alongAccel: 1100,
          maxSpeed: 360,
          entryBoost: 100,
          centerAccel: 1100,
          centerSpeed: 200,
        },
        other: {
          alongAccel: 0,
          maxSpeed: 0,
          entryBoost: 0,
          centerAccel: 480,
          centerSpeed: 120,
        },
      },
      /** Rotation step for optional fine adjustment with mouse wheel / R (degrees) */
      rotateStepDeg: 15,
      /** Pointer must move this far from the belt center before it overrides the aim direction (px) */
      directionMinRadius: 18,
      /** Size multiplier applied to length + width when a belt is first placed */
      initialSizeScale: 0.85,
      /** Size multiplier applied to length + width after each belt-assisted pot */
      potShrinkFactor: 0.9,
      /** Maximum compounded shrink steps; opponent-turn recharge recovers one step at a time */
      maxShrinkCount: 3,
      /** Smooth visual contraction to the new size after a belt-assisted pot */
      shrinkAnimMs: 600,
      /** Opponent-turn recharge animation: center wake-up before extending one step */
      restoreWakeMs: 100,
      /** Opponent-turn recharge animation: smooth extension toward the next larger size */
      restoreExtendMs: 550,
      /** Opponent-turn recharge animation: settle/fade back to normal glow */
      restoreSettleMs: 150,
    },
    weaver: {
      id: 'weaver' as const,
      name: 'Weaver',
      title: '编织者',
      /** Base cooldown in own shots after firing a linked shot */
      cooldownShots: 2,
      /** Ready at match start */
      initialCooldown: 0,
      /** Multiplier on the reversed collision impulse sent to the partner ball (1 = equal, opposite) */
      impulseTransferScale: 1,
      /** Passive: a legal shot potting at least this many target balls immediately refreshes the skill */
      passiveMinTargetPots: 2,
    },
  },

  visuals: {
    /** Standard pool ball colors by ball number (0 = cue ball, 1-15 = object balls) */
    ballColors: {
      0: '#f8fafc', // Cue ball (ivory white)
      1: '#facc15', // Yellow
      2: '#2563eb', // Blue
      3: '#dc2626', // Red
      4: '#7c3aed', // Purple
      5: '#f97316', // Orange
      6: '#16a34a', // Green
      7: '#991b1b', // Maroon / Burgundy
      8: '#111827', // Black 8-ball
      9: '#facc15', // Yellow stripe
      10: '#2563eb', // Blue stripe
      11: '#dc2626', // Red stripe
      12: '#7c3aed', // Purple stripe
      13: '#f97316', // Orange stripe
      14: '#16a34a', // Green stripe
      15: '#991b1b', // Maroon stripe
      // Snooker color balls (IDs 21..26; Reds use 1..15 with group === 'red')
      21: '#facc15', // Yellow (2 pts)
      22: '#16a34a', // Green (3 pts)
      23: '#92400e', // Brown (4 pts)
      24: '#2563eb', // Blue (5 pts)
      25: '#ec4899', // Pink (6 pts)
      26: '#111827', // Black (7 pts)
    } as Record<number, string>,
    feltCenterColor: '#147a57',
    feltEdgeColor: '#0a4d37',
    cushionColor: '#0c6045',
    cushionHighlightColor: '#1fa377',
    railWoodLight: '#6b3a22',
    railWoodMid: '#4c2615',
    railWoodDark: '#2c140a',
    pocketDarkColor: '#05080b',
    pocketRimColor: '#262930',
    /** Duration of visual ball sink into pocket (seconds) */
    sinkAnimDuration: 0.24,
  },
} as const;

export const TOTAL_CANVAS_WIDTH =
  GAME_CONFIG.table.playWidth + GAME_CONFIG.table.railWidth * 2;
export const TOTAL_CANVAS_HEIGHT =
  GAME_CONFIG.table.playHeight + GAME_CONFIG.table.railWidth * 2;

/**
 * Builds the exact pockets and cushion/jaw segments from GAME_CONFIG.table.
 * Shared by the physics engine, trajectory raycaster, and Canvas renderer
 * so visuals and collisions match to the sub-pixel.
 */
export function buildTableGeometry(): TableGeometry {
  const {
    playWidth: W,
    playHeight: H,
    cornerPocketMouth: cm,
    sidePocketMouth: sm,
    cornerPocketVisualRadius: cr,
    sidePocketVisualRadius: sr,
    cornerPocketCaptureRadius: cCap,
    sidePocketCaptureRadius: sCap,
    cornerPocketOffset: cOff,
    sidePocketOffset: sOff,
    jawDepth: jd,
  } = GAME_CONFIG.table;

  const midX = W / 2;

  const pockets: Pocket[] = [
    {
      id: 0,
      name: 'top-left',
      x: cOff,
      y: cOff,
      visualRadius: cr,
      captureRadius: cCap,
      isCorner: true,
    },
    {
      id: 1,
      name: 'top-mid',
      x: midX,
      y: sOff,
      visualRadius: sr,
      captureRadius: sCap,
      isCorner: false,
    },
    {
      id: 2,
      name: 'top-right',
      x: W - cOff,
      y: cOff,
      visualRadius: cr,
      captureRadius: cCap,
      isCorner: true,
    },
    {
      id: 3,
      name: 'bottom-left',
      x: cOff,
      y: H - cOff,
      visualRadius: cr,
      captureRadius: cCap,
      isCorner: true,
    },
    {
      id: 4,
      name: 'bottom-mid',
      x: midX,
      y: H - sOff,
      visualRadius: sr,
      captureRadius: sCap,
      isCorner: false,
    },
    {
      id: 5,
      name: 'bottom-right',
      x: W - cOff,
      y: H - cOff,
      visualRadius: cr,
      captureRadius: cCap,
      isCorner: true,
    },
  ];

  // Angled pocket jaws:
  // Corner jaws extend at 45 degrees behind the corner mouth into the pocket throat.
  // Side jaws taper very slightly inward (4px) over jawDepth for authentic pool-table feel.
  const cJaw = jd * 0.85;
  const sideTaper = 3;

  const cushions: CushionSegment[] = [
    // --- 6 Main Rail Cushions ---
    { id: 'top-left-rail', a: { x: cm, y: 0 }, b: { x: midX - sm, y: 0 }, isJaw: false },
    { id: 'top-right-rail', a: { x: midX + sm, y: 0 }, b: { x: W - cm, y: 0 }, isJaw: false },
    { id: 'bottom-left-rail', a: { x: cm, y: H }, b: { x: midX - sm, y: H }, isJaw: false },
    { id: 'bottom-right-rail', a: { x: midX + sm, y: H }, b: { x: W - cm, y: H }, isJaw: false },
    { id: 'left-rail', a: { x: 0, y: cm }, b: { x: 0, y: H - cm }, isJaw: false },
    { id: 'right-rail', a: { x: W, y: cm }, b: { x: W, y: H - cm }, isJaw: false },

    // --- 12 Angled Pocket Jaws ---
    // Top-left pocket jaws
    { id: 'jaw-tl-top', a: { x: cm, y: 0 }, b: { x: cm - cJaw, y: -cJaw }, isJaw: true },
    { id: 'jaw-tl-left', a: { x: 0, y: cm }, b: { x: -cJaw, y: cm - cJaw }, isJaw: true },
    // Top-mid pocket jaws
    { id: 'jaw-tm-left', a: { x: midX - sm, y: 0 }, b: { x: midX - sm + sideTaper, y: -jd }, isJaw: true },
    { id: 'jaw-tm-right', a: { x: midX + sm, y: 0 }, b: { x: midX + sm - sideTaper, y: -jd }, isJaw: true },
    // Top-right pocket jaws
    { id: 'jaw-tr-top', a: { x: W - cm, y: 0 }, b: { x: W - cm + cJaw, y: -cJaw }, isJaw: true },
    { id: 'jaw-tr-right', a: { x: W, y: cm }, b: { x: W + cJaw, y: cm - cJaw }, isJaw: true },
    // Bottom-left pocket jaws
    { id: 'jaw-bl-bottom', a: { x: cm, y: H }, b: { x: cm - cJaw, y: H + cJaw }, isJaw: true },
    { id: 'jaw-bl-left', a: { x: 0, y: H - cm }, b: { x: -cJaw, y: H - cm + cJaw }, isJaw: true },
    // Bottom-mid pocket jaws
    { id: 'jaw-bm-left', a: { x: midX - sm, y: H }, b: { x: midX - sm + sideTaper, y: H + jd }, isJaw: true },
    { id: 'jaw-bm-right', a: { x: midX + sm, y: H }, b: { x: midX + sm - sideTaper, y: H + jd }, isJaw: true },
    // Bottom-right pocket jaws
    { id: 'jaw-br-bottom', a: { x: W - cm, y: H }, b: { x: W - cm + cJaw, y: H + cJaw }, isJaw: true },
    { id: 'jaw-br-right', a: { x: W, y: H - cm }, b: { x: W + cJaw, y: H - cm + cJaw }, isJaw: true },
  ];

  return { pockets, cushions };
}

export const TABLE_GEOMETRY: TableGeometry = buildTableGeometry();
