import type { SideRecap, BestShot, SeatRecap } from '../matchRecap';

export interface Vec2 {
  x: number;
  y: number;
}

export type RuleMode = 'eight_ball' | 'snooker';

export type BallGroup = 'cue' | 'solid' | 'stripe' | 'eight' | 'red' | 'color';

export type GhostPassGroup = 'solid' | 'stripe' | 'red' | 'color';

export type CharacterId =
  | 'lawrence'
  | 'jebson'
  | 'yun'
  | 'rudeus'
  | 'esdeath'
  | 'reze'
  | 'mikasa'
  | 'celeste'
  | 'weaver';

/** Characters whose skills can be credited for a legally pocketed ball. */
export type SkillPotCharacter = Exclude<CharacterId, 'esdeath'>;

export type ShotMode = 'normal' | 'jump' | 'curve_left' | 'curve_right';

export interface Ball {
  /** 0 = cue ball, 1-7 = solids, 8 = black eight, 9-15 = stripes */
  id: number;
  group: BallGroup;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Vertical height above table felt for Jump Shots (px, 0 = on felt) */
  z?: number;
  /** Vertical velocity for Jump Shots (px/s) */
  vz?: number;
  /** Active lateral curve acceleration magnitude (signed px/s^2) for Curve Shots */
  curveAccel?: number;
  pocketed: boolean;
  /** 0..1 animation progress when sinking into a pocket (visual only) */
  sinkProgress: number;
  sinkPocketPos?: Vec2;
  /** Accumulated roll distance for subtle specular/stripe motion */
  rollPhase: number;
  rollAngle: number;
  /** True for Rudeus's temporary phantom clone cue balls (id < 0, removed once balls settle) */
  isClone?: boolean;
}

export interface Pocket {
  id: number;
  name: string;
  x: number;
  y: number;
  visualRadius: number;
  captureRadius: number;
  isCorner: boolean;
}

export interface CushionSegment {
  id: string;
  a: Vec2;
  b: Vec2;
  isJaw: boolean;
}

export interface TableGeometry {
  pockets: Pocket[];
  cushions: CushionSegment[];
}

export interface BallCollisionEvent {
  ballAId: number;
  ballBId: number;
  impactSpeed: number;
  point: Vec2;
}

export interface CushionCollisionEvent {
  ballId: number;
  segmentId: string;
  isJaw: boolean;
  impactSpeed: number;
  point: Vec2;
}

/**
 * Per-shot telemetry recorded by the physics engine.
 * Used by Stage 2 rules engine (foul detection, rail contact, pocketed order)
 * and Stage 4 audio/VFX feedback.
 */
export interface ShotTelemetry {
  /** Restricts attribution of persistent effects to the shooter's own devices. */
  shooterId?: PlayerId;
  firstContactBallId: number | null;
  /** First object ball (> 0) struck specifically by the real cue ball (id === 0) */
  realCueFirstContactBallId?: number | null;
  pocketedBallIds: number[];
  cushionHitCount: number;
  cushionHitAfterContact: boolean;
  ballCollisions: BallCollisionEvent[];
  cushionCollisions: CushionCollisionEvent[];
  maxImpactSpeed: number;
  /** Object ball IDs incinerated directly by Reze's Bomb Missile or passive Table Bomb */
  rezeBurnedBallIds?: number[];
  /** Specific object ball ID incinerated by Reze's active Bomb Missile (no-streak rule) */
  rezeMissileBurnedBallId?: number | null;
  /** True if Reze's Bomb Missile detonated during this shot */
  rezeMissileDetonated?: boolean;
  /**
   * Per-skill ball IDs whose motion was actually altered by that skill this shot,
   * or that only dropped because a pocket mouth was enlarged.
   * Forward-only propagation: a marked ball that is still moving when it strikes
   * another ball adds that partner at collision time. Jebson candidates are any ball
   * that hit a flat main cushion; the caller's active flag is required to credit them.
   * Passive Reze bomb blasts and Madeline's belts record here even without an active cast.
   */
  skillInfluencedBallIds?: Partial<Record<SkillPotCharacter, number[]>>;
}

export interface RailWarpEvent {
  /** Portal center on the entry rail edge */
  entryPortal: Vec2;
  /** Portal center on the opposite exit rail edge */
  exitPortal: Vec2;
  /** Cue ball center at moment of entry */
  entryBallPos: Vec2;
  /** Cue ball center upon emerging from opposite rail */
  exitBallPos: Vec2;
}

export interface FrostDomainState {
  active: boolean;
  owner: 'p1' | 'p2';
  sealedPocketId: number | null;
  /** All sealed pocket IDs accumulated across multiple Frost Domain casts in the same Esdeath turn */
  sealedPocketIds?: number[];
  pathPoints: Vec2[];
  /** Additional completed ice paths laid by earlier casts within the same Esdeath turn */
  extraPaths?: Vec2[][];
  awaitingOpponentTurnEnd: boolean;
  /** Deterministic seed generated once on shot release for identical online slip deflection */
  iceSeed: number;
}

export interface IceBarrierHitEvent {
  point: Vec2;
  impactSpeed: number;
}

export interface IceSlipEvent {
  point: Vec2;
  ballId: number;
  angleDeg: number;
}

/** Reze passive table bomb (at most 1 active bomb per Reze player at a time) */
export interface RezeBombState {
  id: number;
  owner: PlayerId;
  x: number;
  y: number;
  radius: number;
}

export interface RezeMissileDetonationEvent {
  point: Vec2;
  /** Incinerated ball ID, or null if the hit ball was the 8-ball (immune to missile incineration) */
  incineratedBallId: number | null;
}

export interface RezeBombTriggerEvent {
  point: Vec2;
  kind: 'boost' | 'own_burn';
  ballId: number;
  owner: PlayerId;
}

/**
 * Celeste's directional acceleration guide belt on the felt.
 * It attracts every grounded ball on it toward the centerline, and accelerates the cue ball
 * plus balls struck by it along the arrow until the owner's next turn starts. It shrinks
 * with belt-assisted pots and recharges one step when the opponent's turn begins.
 */
export interface ConveyorBeltState {
  id: number;
  owner: PlayerId;
  x: number;
  y: number;
  /** Unit travel direction along the belt */
  dirX: number;
  dirY: number;
  /** Length + width multiplier; starts at 85%, shrinks with belt-assisted pots and recovers one step at opponent turn start */
  sizeScale: number;
  /** True once control has passed to the opponent; the belt expires when it returns to owner */
  awaitingOwnerNextTurn: boolean;
}

/**
 * Weaver's two-ball link. While aiming, null fields are the in-progress selection;
 * once both IDs exist the link is committed and travels with the active shot.
 */
export interface WeaverLinkState {
  owner: PlayerId;
  firstBallId: number | null;
  secondBallId: number | null;
}

/** The first ball-ball impact involving either linked ball; consumes the link immediately. */
export interface WeaverLinkTriggerEvent {
  /** Contact point of the impact involving a linked ball. */
  point: Vec2;
  /** The linked ball that was struck. */
  hitBallId: number;
  /** Its partner, which receives the reversed impulse. */
  otherBallId: number;
  /** Impulse applied to the partner (px/s; equal-mass velocity delta). */
  impulse: Vec2;
}

/** Short local-only visual trail after Counterweave releases its reversed impulse. */
export interface WeaverThreadBurst {
  hitBallId: number;
  otherBallId: number;
  life: number;
  maxLife: number;
}

/** Planted rail anchor marker placed by Mikasa's 1st skill press */
export interface MikasaAnchorState {
  owner: PlayerId;
  anchorPoint: Vec2;
  stopPoint: Vec2;
  dir: Vec2;
  /** 0..1 animation progress of initial rope shooting out to plant the anchor */
  plantProgress: number;
}

/** Active state for Mikasa's ODM Grapple Hook pull (either airborne or surface-plane) */
export interface MikasaGrappleState {
  active: boolean;
  /** 'airborne' = 2nd skill press (soars over balls, free maneuver); 'surface' = post-first-hit ground pull (knocks path balls) */
  mode: 'airborne' | 'surface';
  /** 'firing' = cable shoots out to rail; 'reeling' = cue ball zips to rail */
  phase: 'firing' | 'reeling';
  /** 0..1 progress of cable extending from cue ball to rail anchor */
  cableProgress: number;
  /** Exact point on the cushion wall where the grapple hook latches */
  anchorPoint: Vec2;
  /** Launch origin of the cue ball (used for smooth airborne vertical arc) */
  startPoint?: Vec2;
  /** Total horizontal travel distance from startPoint to stopPoint */
  totalDist?: number;
  /** Safe stop point for the cue ball center right beside the cushion (no bounce) */
  stopPoint: Vec2;
  /** Unit direction from launch cue position to stopPoint */
  dir: Vec2;
  /** Reel speed (px/s) */
  reelSpeed: number;
  /** Ball ID that triggered surface pull (briefly spared from re-knock so aimed pot stays true) */
  triggerBallId?: number | null;
  /** Grace timer (s) during which triggerBallId is not re-knocked */
  triggerGraceTimer?: number;
  /** Legacy/unused list kept for compatibility */
  draggedBallIds: number[];
}

export interface PhysicsStepEvents {
  ballCollisions: BallCollisionEvent[];
  cushionCollisions: CushionCollisionEvent[];
  newlyPocketedIds: number[];
  allBallsStopped: boolean;
  subStepsUsed: number;
  /** Non-null on the exact step Lawrence's first-contact shockwave detonates */
  shockwavePoint?: Vec2 | null;
  /** Non-null on the exact step Yun's Ghost Cue warps through a rail */
  railWarpEvent?: RailWarpEvent | null;
  /** Impacts against Esdeath's temporary sealed-pocket ice barrier */
  iceBarrierHits?: IceBarrierHitEvent[];
  /** Deterministic slip deflections when balls enter Esdeath's ice path */
  iceSlipEvents?: IceSlipEvent[];
  /** Detonation when Reze's missile cue ball hits its first object ball */
  rezeMissileDetonation?: RezeMissileDetonationEvent | null;
  /** Detonations when any ball touches a passive Reze bomb on the felt */
  rezeBombTriggers?: RezeBombTriggerEvent[];
  /** Weaver's link triggering on the first ball-ball impact involving either linked ball */
  weaverLinkTrigger?: WeaverLinkTriggerEvent | null;
}

export interface TrajectorySegment {
  from: Vec2;
  to: Vec2;
}

export interface TrajectoryPreviewOptions {
  /** Maximum cushion bounces for the cue ball before hitting a target ball (0 for normal aim, 2 for Jebson) */
  maxCueBounces: number;
  /** Maximum cushion bounces for the first struck target ball (0 for normal aim, 1 for Jebson) */
  maxTargetBounces: number;
  /** Max length of target ball guide when not in full-preview mode */
  targetGuideMaxLength: number;
  /** Max length of cue ball deflection guide after impact */
  cueDeflectionMaxLength: number;
  /**
   * Truncate guides where the cue / struck ball would actually stop, using the current
   * shot power, felt friction, cut-angle energy transfer and cushion restitution.
   */
  limitByPower?: boolean;
  /** Preview the guide at full shot power regardless of the current charge. */
  useFullPower?: boolean;
}

export interface TrajectoryPreview {
  cuePath: TrajectorySegment[];
  ghostBall: Vec2 | null;
  hitBallId: number | null;
  targetPath: TrajectorySegment[];
  cueDeflectionPath: TrajectorySegment[];
  /** Non-null when Yun's Rail Warp previews a portal jump across opposite cushions */
  railWarp?: RailWarpEvent | null;
}

export interface AimState {
  /** Radians: direction cue ball will travel */
  angle: number;
  /** Whether player is currently pulling back / charging a shot */
  isCharging: boolean;
  /** Normalized power 0..1 */
  power: number;
  /** Visual cue pull-back distance in table coordinates */
  pullDistance: number;
  /** Fine-aim modifier active (Shift held) */
  isPrecisionMode: boolean;
}

export type PlayerId = 1 | 2;

export type AssignedGroup = 'solid' | 'stripe' | null;

export type TurnPhase = 'aiming' | 'shooting' | 'ball_in_hand' | 'game_over';

export type FoulReason =
  | 'scratch'
  | 'no_hit'
  | 'wrong_first_contact'
  | 'no_rail_after_contact';

export interface BallInHandPreview {
  x: number;
  y: number;
  isValid: boolean;
}

export interface PlayerMatchState {
  id: PlayerId;
  name: string;
  group: AssignedGroup;
  shotsTaken: number;
  foulsCommitted: number;
  /** Consecutive legally pocketed balls in the current active streak */
  streakCount: number;
}

export interface SnookerMatchState {
  /** 'red' = must pot red; 'color' = free choice of any color; 'endgame' = clear colors 21..26 in order */
  targetPhase: 'red' | 'color' | 'endgame';
  /** Next required color ball ID in endgame (21=Yellow .. 26=Black) */
  endgameNextColorId: number;
  /** Current frame points for P1 and P2 */
  scores: Record<PlayerId, number>;
  /** Current uninterrupted break score for the active shooter */
  currentBreak: number;
}

export interface MatchState {
  ruleMode?: RuleMode;
  snooker?: SnookerMatchState;
  phase: TurnPhase;
  currentPlayer: PlayerId;
  isBreakShot: boolean;
  tableState: 'open' | 'assigned';
  players: Record<PlayerId, PlayerMatchState>;
  turnNumber: number;
  winner: PlayerId | null;
  winReason: string | null;
  lastFoul: FoulReason | null;
  bannerText: string;
  bannerTone: 'info' | 'success' | 'warning' | 'danger';
  /** Per-side settlement totals accumulated on the authoritative match and synced with it */
  recap?: Record<PlayerId, SideRecap>;
  bestShots?: Partial<Record<PlayerId, BestShot>>;
  /** Per-seat personal totals in team modes, keyed by seat id ('1a' | '1b' | '2a' | '2b') */
  seatRecap?: Record<string, SeatRecap>;
  /** Short-lived highlight toast synced across online peers */
  eventToast?:
    | 'dominant_streak'
    | 'cooldown_refresh'
    | 'rudeus_refresh'
    | 'esdeath_refresh'
    | 'mikasa_refresh'
    | 'weaver_refresh'
    | null;
  eventToastId?: number;
}

export interface PlayerSkillState {
  characterId: CharacterId;
  /** Whether the skill is currently toggled active for the upcoming shot */
  isArmed: boolean;
  /** Remaining own shots/turns before skill is ready again (0 = ready) */
  cooldownRemaining: number;
}

export interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
  color: string;
}

export interface ImpactFlashRing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
  color: string;
  /** True for Lawrence's first-contact radial shockwave ripple */
  isShockwave?: boolean;
  /** True for Yun's Rail Warp violet portal rift animation */
  isPortal?: boolean;
}

/** Visual burning-to-ash animation played at the exact spot a ball is incinerated by Reze */
export interface IncinerationEffect {
  ballId: number;
  group: BallGroup;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}
