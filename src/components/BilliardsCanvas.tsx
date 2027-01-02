import { useEffect, useRef, type MutableRefObject } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { accumulateRecap, accumulateSeatRecap, recordBestShot } from '../matchRecap';
import { filterOwnTargetPotIds, findSkillPot } from '../skillPot';
import { drawSkillPot, type SkillPotMark } from '../renderer/skillPotMark';
import { pollGuideAudition } from '../audio/guideAudition';
import {
  GAME_CONFIG,
  TABLE_GEOMETRY,
  TOTAL_CANVAS_HEIGHT,
  TOTAL_CANVAS_WIDTH,
} from '../config/gameConfig';
import {
  areAnyBallsMoving,
  computeMikasaGrappleTarget,
  computeShotModeParams,
  createEmptyShotTelemetry,
  createSeededRandom,
  findRandomRezeBombSpot,
  getFrostSealedPocketIds,
  mikasaAirbornePullCrossesBalls,
  removeCloneBalls,
  seedBallIceStatesForShot,
  spawnRudeusClones,
  stepMikasaGrapple,
  stepPhysics,
  strikeCueBall,
  trimIcePathTailNearCueBall,
  type BallIceTrackState,
  type FrostPhysicsContext,
  type GhostConductionState,
  type RailWarpState,
  type RezePhysicsContext,
  type ShockwaveTriggerState,
} from '../engine/physics';
import {
  createStandardRack,
  findMikasaLandingSpot,
  findNearestValidSpot,
  getBallGroup,
} from '../engine/rack';
import {
  computeCurvePreview,
  computeJumpPreview,
  computeTrajectoryPreview,
} from '../engine/trajectory';
import {
  DEFAULT_PLAYER_NAMES,
  TRANSLATIONS,
  type Locale,
} from '../i18n/translations';
import { realtimeRoom } from '../network/realtimeRoom';
import {
  ALL_TEAM_SEATS,
  fromWireShotMode,
  getTeamSeats,
  toWireShotMode,
  type RealtimeBroadcastMap,
  type SerializedBallState,
  type TeamSeatId,
  type TeamSeatsRoster,
} from '../network/types';
import { BilliardsInputController } from '../renderer/inputController';
import {
  renderBilliardsScene,
  type CueStrikeFollowThrough,
} from '../renderer/tableRenderer';
import { WEAVER_THREAD_BURST_SEC } from '../renderer/weaverThreadEffect';
import {
  clampToPlayArea,
  createInitialMatchState,
  evaluateShot,
  getRemainingBallsForGroup,
  isValidCueBallPlacement,
} from '../rules/eightBallRules';
import {
  createInitialSnookerMatchState,
  createSnookerRack,
  evaluateSnookerShot,
  getSnookerBallGroup,
  getSnookerColorSpot,
} from '../rules/snookerRules';
import {
  createShotHighlightTracker,
  emitShotHighlight,
  getLegallyScoredBallIds,
  getShotSettlementKey,
  resetShotHighlightTracker,
  settleShotHighlights,
  syncShotHighlights,
  type ShotHighlightDetail,
} from '../shotHighlights';
import {
  applyShotSkillUpdate,
  computeShotExecutionParams,
  createInitialSkillState,
  disarmAllSkills,
  getOpponentGroup,
  isRezeBombBurnBall,
  onShotFiredSkillUpdate,
  reduceRudeusCooldown,
  refreshEsdeathCooldown,
  refreshLawrenceCooldown,
  resolveRudeusCueSelection,
  shouldSpawnRezeBomb,
  toggleSkillArmed,
} from '../skills/skillManager';
import {
  aimConveyorToward,
  advanceConveyorBeltsAfterTurn,
  clampConveyorCenter,
  cloneConveyorBelts,
  collectBeltAssistedPotBeltIds,
  computeConveyorScaleTransitions,
  CONVEYOR_RESTORE_TOTAL_MS,
  CONVEYOR_SHRINK_TOTAL_MS,
  conveyorScaleAnimationKey,
  createConveyorBelt,
  normalizeConveyorAngle,
  parseSharedConveyorBelts,
  parseSharedConveyorPreview,
  shrinkConveyorBeltsForPots,
  type ConveyorPlacementStage,
  type ConveyorPreviewState,
  type ConveyorScaleAnimation,
} from '../skills/celeste';
import {
  addWeaverSelection,
  cloneWeaverLink,
  createWeaverLinkDraft,
  getWeaverPickStage,
  isCompleteWeaverLink,
  isWeaverLinkBall,
  parseWeaverLink,
  refreshWeaverCooldown,
  shouldRefreshWeaverCooldown,
} from '../skills/weaver';
import type {
  AimState,
  Ball,
  BallInHandPreview,
  BurstParticle,
  CharacterId,
  ConveyorBeltState,
  FrostDomainState,
  GhostPassGroup,
  ImpactFlashRing,
  IncinerationEffect,
  MatchState,
  MikasaAnchorState,
  MikasaGrappleState,
  PlayerId,
  PlayerSkillState,
  RailWarpEvent,
  RezeBombState,
  RezeBombTriggerEvent,
  RezeMissileDetonationEvent,
  RuleMode,
  ShotMode,
  ShotTelemetry,
  Vec2,
  WeaverLinkState,
  WeaverLinkTriggerEvent,
  WeaverThreadBurst,
} from '../types/game';

const AIM_THROTTLE_MS = 55;

function completeWeaverPairKey(link: WeaverLinkState | null | undefined): string | null {
  return isCompleteWeaverLink(link)
    ? `${link.owner}:${link.firstBallId}:${link.secondBallId}`
    : null;
}

type TurnSettledPayload = RealtimeBroadcastMap['turn_settled'] & {
  highlight?: ShotHighlightDetail | null;
  skillPot?: SkillPotMark;
};

export interface OnlineCanvasSession {
  roomCode: string;
  matchId?: string;
  myPlayerId: PlayerId | null;
  mySeatId?: TeamSeatId | null;
  isSpectator?: boolean;
  isHost: boolean;
  ruleMode?: RuleMode;
  seats?: TeamSeatsRoster;
  activeSeatByTeam?: Record<PlayerId, TeamSeatId>;
  initialBalls: SerializedBallState[];
  /** Present when a spectator joins mid-match via spectator_sync_state */
  initialMatch?: MatchState;
  initialSkills?: Record<PlayerId, PlayerSkillState>;
  initialSeatSkills?: Partial<Record<TeamSeatId, PlayerSkillState>>;
  initialFrostDomain?: FrostDomainState | null;
  initialRezeBombs?: RezeBombState[];
  initialRudeusSavedClones?: Record<PlayerId, Vec2[]>;
  /** Present when a spectator joins mid-match while Celeste guide belts are active */
  initialConveyorBelts?: ConveyorBeltState[];
  /** Present when a spectator joins while the shooter is mid-placement */
  initialConveyorPreview?: ConveyorPreviewState | null;
  /** Present when a spectator joins a turn where Madeline already cast her belt */
  initialCelesteCastThisTurn?: boolean;
  /** Present when a spectator joins while Weaver has an active selection draft or committed link */
  initialWeaverLink?: WeaverLinkState | null;
}

export interface GameHudSnapshot {
  match: MatchState;
  skills: Record<PlayerId, PlayerSkillState>;
  /** Active shooter seat per team in 2-to-4 player online team matches */
  activeSeatByTeam?: Record<PlayerId, TeamSeatId>;
  /** Independent skill state per seated player in online team matches */
  seatSkills?: Partial<Record<TeamSeatId, PlayerSkillState>>;
  aimPower: number;
  isCharging: boolean;
  isPrecisionMode: boolean;
  remainingSolids: number[];
  remainingStripes: number[];
  remainingReds: number;
  eightBallOnTable: boolean;
  lastShotSpeed: number;
  lastSubSteps: number;
  awaitingTurnSync: boolean;
  shotMode: ShotMode;
  /** True when Esdeath is armed and waiting for the player to pick one of the 6 pockets */
  esdeathNeedsPocket: boolean;
  /** Currently preview-selected pocket ID (0..5) when Esdeath is armed */
  esdeathSelectedPocketId: number | null;
  /** True when Rudeus has surviving clones and must tap one of the 3 cue balls to become the real cue ball */
  rudeusNeedsCueChoice: boolean;
  /** Celeste's current placement step, or null when not placing */
  celestePlacementStage: ConveyorPlacementStage | null;
  /** Weaver's next table-click step while choosing two balls (null after both are linked) */
  weaverPickStage: 'first' | 'second' | null;
}

export interface MobilePowerSliderApi {
  setPower: (power: number, isCharging: boolean) => void;
  release: () => void;
  cancel: () => void;
  toggleFineAim: () => void;
}

interface BilliardsCanvasProps {
  /** Incremented to start a brand-new match */
  matchVersion: number;
  /** Active rule mode ('eight_ball' or 'snooker') */
  ruleMode?: RuleMode;
  /** Selected UI locale */
  locale: Locale;
  /** Cue sensitivity multiplier (0.4..2.0, default 1.0) */
  cueSensitivity: number;
  /** When true, canvas uses touch-separated aim rotation & external vertical Power Slider */
  touchSeparatedMode?: boolean;
  /** Fired after a short touch tap that was not consumed by aiming, placing, or a skill action */
  onSurfaceTap?: () => void;
  /** Selected characters for Player 1 and Player 2 */
  characters: Record<PlayerId, CharacterId>;
  /** Custom player display names */
  playerNames: Record<PlayerId, string>;
  /** Non-null when playing in an online Supabase Realtime room */
  onlineSession: OnlineCanvasSession | null;
  /** Optional collision geometry overlay for verification */
  showPhysicsDebug: boolean;
  /** Ref populated with a callback to toggle the current player's skill */
  toggleSkillRef: MutableRefObject<(() => void) | null>;
  /** Ref populated with a callback to reset shot mode back to Normal */
  resetShotModeRef: MutableRefObject<(() => void) | null>;
  /** Ref populated with a callback to toggle Jump Shot (W) */
  toggleJumpRef: MutableRefObject<(() => void) | null>;
  /** Ref populated with a callback to cycle Curve Shot (E): off -> left -> right -> off */
  cycleCurveRef: MutableRefObject<(() => void) | null>;
  /** Ref populated with a callback to surrender the current online match */
  surrenderRef: MutableRefObject<(() => void) | null>;
  /** Ref populated with external power slider & fine-aim controls for mobile play */
  powerSliderApiRef?: MutableRefObject<MobilePowerSliderApi | null>;
  onHudUpdate: (snapshot: GameHudSnapshot) => void;
}

function hydrateBallsFromSerialized(
  serialized: SerializedBallState[],
  ruleMode: RuleMode = 'eight_ball'
): Ball[] {
  return serialized.map((s) => ({
    id: s.id,
    group: ruleMode === 'snooker' ? getSnookerBallGroup(s.id) : getBallGroup(s.id),
    x: s.x,
    y: s.y,
    vx: 0,
    vy: 0,
    pocketed: s.pocketed,
    sinkProgress: s.pocketed ? 1 : 0,
    rollPhase: 0,
    rollAngle: 0,
  }));
}

function serializeBalls(balls: Ball[]): SerializedBallState[] {
  return balls.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    pocketed: b.pocketed,
  }));
}

function spawnLawrenceBurst(origin: Vec2, angleRad: number): BurstParticle[] {
  const colors = ['#f97316', '#ef4444', '#facc15', '#fb923c', '#fef08a'];
  const particles: BurstParticle[] = [];

  for (let i = 0; i < 28; i++) {
    const spread = i < 16 ? (Math.random() - 0.5) * 1.15 : Math.random() * Math.PI * 2;
    const dir = i < 16 ? angleRad + spread : spread;
    const speed = 120 + Math.random() * 340;
    const maxLife = 0.24 + Math.random() * 0.26;
    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      life: maxLife,
      maxLife,
      radius: 2.2 + Math.random() * 3.4,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return particles;
}

function spawnImpactSparks(origin: Vec2, intensity: number): BurstParticle[] {
  const count = Math.round(6 + intensity * 10);
  const colors = ['#ffffff', '#fef08a', '#fde047', '#fed7aa'];
  const particles: BurstParticle[] = [];
  for (let i = 0; i < count; i++) {
    const dir = Math.random() * Math.PI * 2;
    const speed = 70 + Math.random() * (140 + intensity * 160);
    const maxLife = 0.12 + Math.random() * 0.14;
    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      life: maxLife,
      maxLife,
      radius: 1.5 + Math.random() * 2.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return particles;
}

function spawnPortalBurst(origin: Vec2): BurstParticle[] {
  const colors = ['#e879f9', '#c084fc', '#a855f7', '#f5d0fe', '#818cf8'];
  const particles: BurstParticle[] = [];
  for (let i = 0; i < 18; i++) {
    const dir = Math.random() * Math.PI * 2;
    const speed = 55 + Math.random() * 175;
    const maxLife = 0.24 + Math.random() * 0.22;
    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      life: maxLife,
      maxLife,
      radius: 2.0 + Math.random() * 2.6,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return particles;
}

function spawnCloneBurst(origin: Vec2): BurstParticle[] {
  const colors = ['#2dd4bf', '#5eead4', '#22d3ee', '#99f6e4', '#ccfbf1'];
  const particles: BurstParticle[] = [];
  for (let i = 0; i < 14; i++) {
    const dir = Math.random() * Math.PI * 2;
    const speed = 50 + Math.random() * 140;
    const maxLife = 0.2 + Math.random() * 0.2;
    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      life: maxLife,
      maxLife,
      radius: 1.8 + Math.random() * 2.4,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return particles;
}

function spawnIceSparks(origin: Vec2, count = 12): BurstParticle[] {
  const colors = ['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#ffffff'];
  const particles: BurstParticle[] = [];
  for (let i = 0; i < count; i++) {
    const dir = Math.random() * Math.PI * 2;
    const speed = 45 + Math.random() * 145;
    const maxLife = 0.18 + Math.random() * 0.2;
    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      life: maxLife,
      maxLife,
      radius: 1.6 + Math.random() * 2.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return particles;
}

function spawnRezeExplosion(origin: Vec2, large: boolean): BurstParticle[] {
  const colors = ['#ffffff', '#fde047', '#fb923c', '#f43f5e', '#e11d48', '#27272a'];
  const count = large ? 42 : 18;
  const particles: BurstParticle[] = [];
  for (let i = 0; i < count; i++) {
    const dir = Math.random() * Math.PI * 2;
    const speed = large ? 90 + Math.random() * 340 : 60 + Math.random() * 190;
    const maxLife = large ? 0.28 + Math.random() * 0.34 : 0.2 + Math.random() * 0.22;
    particles.push({
      x: origin.x + (Math.random() - 0.5) * 6,
      y: origin.y + (Math.random() - 0.5) * 6,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      life: maxLife,
      maxLife,
      radius: large ? 2.4 + Math.random() * 4.4 : 1.8 + Math.random() * 2.8,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return particles;
}

export function BilliardsCanvas({
  matchVersion,
  ruleMode = 'eight_ball',
  locale,
  cueSensitivity,
  touchSeparatedMode = false,
  onSurfaceTap,
  characters,
  playerNames,
  onlineSession,
  showPhysicsDebug,
  toggleSkillRef,
  resetShotModeRef,
  toggleJumpRef,
  cycleCurveRef,
  surrenderRef,
  powerSliderApiRef,
  onHudUpdate,
}: BilliardsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectiveRuleMode: RuleMode = onlineSession?.ruleMode ?? ruleMode;
  const ruleModeRef = useRef<RuleMode>(effectiveRuleMode);
  ruleModeRef.current = effectiveRuleMode;
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;
  const cueSensitivityRef = useRef<number>(cueSensitivity);
  cueSensitivityRef.current = cueSensitivity;
  const touchModeRef = useRef<boolean>(touchSeparatedMode);
  touchModeRef.current = touchSeparatedMode;
  const onlineRef = useRef<OnlineCanvasSession | null>(onlineSession);
  onlineRef.current = onlineSession;
  const onSurfaceTapRef = useRef(onSurfaceTap);
  onSurfaceTapRef.current = onSurfaceTap;

  const ballsRef = useRef<Ball[]>(
    onlineSession
      ? hydrateBallsFromSerialized(onlineSession.initialBalls, effectiveRuleMode)
      : effectiveRuleMode === 'snooker'
        ? createSnookerRack()
        : createStandardRack()
  );
  const matchRef = useRef<MatchState>(
    effectiveRuleMode === 'snooker'
      ? createInitialSnookerMatchState(playerNames[1], playerNames[2], locale)
      : createInitialMatchState(playerNames[1], playerNames[2], locale)
  );
  const skillsRef = useRef<Record<PlayerId, PlayerSkillState>>({
    1: createInitialSkillState(characters[1]),
    2: createInitialSkillState(characters[2]),
  });
  const ballInHandRef = useRef<BallInHandPreview | null>(null);
  const bihConfirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const bihConfirmPointerRef = useRef<number | null>(null);
  const confirmBihPlacementRef = useRef<(() => void) | null>(null);
  const followThroughRef = useRef<CueStrikeFollowThrough | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const impactRingsRef = useRef<ImpactFlashRing[]>([]);
  const shakeTimerRef = useRef(0);
  const shakeDurationRef = useRef(0.22);
  const shakeAmplitudeRef = useRef(0);
  const hitstopTimerRef = useRef(0);
  const hitstopUsedThisShotRef = useRef(false);
  /** True during a shot fired with Jebson's Trajectory Insight (0° cushion deviation) */
  const isJebsonPrecisionShotRef = useRef(false);
  /** True during a shot fired with Lawrence's Power Smash (shockwave + dominant streak + own-ball CD refresh) */
  const isLawrenceShotRef = useRef(false);
  /** Locked pocket size multiplier for the active Lawrence shot (1.0 .. pocketScaleMax) */
  const activePocketScaleRef = useRef(1);
  /** Mutable one-shot trigger state for Lawrence's first-contact radial shockwave */
  const lawrenceShockwaveRef = useRef<ShockwaveTriggerState>({ armed: false });
  /** True during a shot fired with Yun's Ghost Cue · Rail Warp */
  const isYunShotRef = useRef(false);
  /** True during a shot fired with Rudeus's Triple Split */
  const isRudeusShotRef = useRef(false);
  /** Surviving Rudeus clone cue-ball resting spots preserved until Rudeus's next turn (per player) */
  const rudeusSavedClonesRef = useRef<Record<PlayerId, Vec2[]>>({ 1: [], 2: [] });
  /** True after Rudeus has made his one cue-ball choice for the current turn. */
  const rudeusChoiceResolvedRef = useRef<Record<PlayerId, boolean>>({ 1: false, 2: false });
  /** Esdeath preview-selected pocket ID (0..5) before releasing an armed Frost Domain shot */
  const esdeathSelectedPocketRef = useRef<number | null>(null);
  /** Active Esdeath Frost Domain state (persists until opponent's next turn ends) */
  const frostDomainRef = useRef<FrostDomainState | null>(null);
  /** True only during the shot in which Esdeath is laying down new ice path points */
  const isLayingIceRef = useRef(false);
  /** Per-ball deterministic ice slip tracking state */
  const ballIceStatesRef = useRef<Map<number, BallIceTrackState>>(new Map());
  /** Accumulated deterministic physics sim time (seconds) for ice slip cooldowns */
  const frostSimTimeRef = useRef(0);
  /** Short 300ms visual melt fade-out snapshot when Frost Domain expires */
  const meltingFrostRef = useRef<{ domain: FrostDomainState; life: number; maxLife: number } | null>(null);
  /** True while Reze's Bomb Missile is flying and has not yet detonated on its first object ball */
  const rezeMissileArmedRef = useRef(false);
  /** Active passive Reze table bombs (up to maxActiveBombsPerPlayer per Reze player) */
  const rezeBombsRef = useRef<RezeBombState[]>([]);
  const rezeBombNextIdRef = useRef(1);
  /** Active burning-to-ash ball incineration animations */
  const incinerationsRef = useRef<IncinerationEffect[]>([]);
  /** Active ODM Grapple Hook state during Mikasa's skill shot */
  const mikasaGrappleRef = useRef<MikasaGrappleState | null>(null);
  /** Planted rail anchor waiting for either 2nd skill press (airborne pull) or normal shot (post-hit surface pull) */
  const mikasaAnchorRef = useRef<MikasaAnchorState | null>(null);
  /** Anchor carried into an active normal shot to trigger surface-plane pull on first object-ball contact */
  const mikasaPendingSurfaceAnchorRef = useRef<{ anchorPoint: Vec2; stopPoint: Vec2 } | null>(null);
  /** True while the current motion is Mikasa's free airborne ODM Grapple maneuver (does not count as a stroke) */
  const isMikasaGrappleShotRef = useRef(false);
  /** Celeste conveyor belts currently active on the felt (at most one per owner) */
  const celesteBeltsRef = useRef<ConveyorBeltState[]>([]);
  /** Preview while Celeste is in placement mode */
  const celestePreviewRef = useRef<ConveyorPreviewState | null>(null);
  const celestePlacingRef = useRef(false);
  const celesteNextBeltIdRef = useRef(1);
  /** Per-ball entry impulse already granted for this shot: speeds up untouched balls hit by the cue */
  const celesteEntryImpulseRef = useRef<Map<number, number>>(new Map());
  /** Positive ball IDs struck by the real cue ball during this shot (stronger belt drive) */
  const celesteCueHitIdsRef = useRef<Set<number>>(new Set());
  /** Per-belt grounded ball IDs that passed through that belt during this shot */
  const celesteBeltContactsRef = useRef<Map<number, Set<number>>>(new Map());
  /** Local-only recharge / shrink animations keyed by belt id (never serialized) */
  const celesteBeltAnimsRef = useRef<Map<string, ConveyorScaleAnimation>>(new Map());
  /** True if Celeste deployed her belt during the current player's ongoing turn (so cooldown starts after this turn ends) */
  const celesteCastThisTurnRef = useRef(false);
  /** Weaver selection draft (0/1 chosen balls) or committed two-ball link for the current stroke */
  const weaverLinkRef = useRef<WeaverLinkState | null>(null);
  /** True for the stroke fired with Weaver's active skill, even after the link has triggered */
  const isWeaverShotRef = useRef(false);
  /**
   * The committed pair for the shot being resolved. Unlike weaverLinkRef, this survives
   * the first linked impact so settlement can apply the linked-first-contact exception.
   */
  const weaverShotLinkRef = useRef<WeaverLinkState | null>(null);
  /** Local performance.now() when a pair first becomes complete (visual connection animation). */
  const weaverConnectStartedAtRef = useRef<number | null>(null);
  /** Short local light-travel trails released by a reverse-impulse trigger. */
  const weaverThreadBurstsRef = useRef<WeaverThreadBurst[]>([]);
  /** Mutable remaining rail-warp counter for Yun's active shot (1 per shot) */
  const yunRailWarpRef = useRef<RailWarpState>({ remainingWarps: 0 });
  /** Mutable ghost conduction state tracking the first object ball struck by Yun's ghost cue */
  const yunGhostConductionRef = useRef<GhostConductionState>({
    active: false,
    ghostedTargetBallId: null,
  });
  /** Ball group bypassed by Yun's Ghost Cue during the active shot */
  const ghostPassGroupRef = useRef<GhostPassGroup | null>(null);
  /** Whether Yun's Ghost Cue also bypasses the 8-ball during the active shot */
  const ghostPassEightRef = useRef(false);
  /** Deterministic PRNG for normal ±5° cushion rebounds during online shots */
  const shotRandRef = useRef<() => number>(Math.random);
  /** True when spectator's local balls stopped before authoritative turn_settled arrived */
  const awaitingTurnSyncRef = useRef(false);
  const lastAimBroadcastRef = useRef(0);
  const lastCelesteBroadcastRef = useRef(0);
  const lastBihBroadcastRef = useRef(0);
  const shotModeRef = useRef<ShotMode>('normal');

  const aimRef = useRef<AimState>({
    angle: 0,
    isCharging: false,
    power: 0,
    pullDistance: 0,
    isPrecisionMode: false,
  });
  const telemetryRef = useRef<ShotTelemetry>(createEmptyShotTelemetry());
  const highlightGameKeyRef = useRef(
    `${matchVersion}:${onlineSession?.roomCode ?? 'local'}:${effectiveRuleMode}`
  );
  const shotHighlightRef = useRef(
    createShotHighlightTracker(highlightGameKeyRef.current)
  );
  const lastEmittedHighlightKeyRef = useRef<string | null>(null);
  const skillMarkRef = useRef<(SkillPotMark & { start: number }) | null>(null);
  const showPhysicsDebugRef = useRef(showPhysicsDebug);
  const onHudUpdateRef = useRef(onHudUpdate);
  const lastShotSpeedRef = useRef(0);
  const lastSubStepsRef = useRef(0);
  const inputControllerRef = useRef<BilliardsInputController | null>(null);
  /** Active shooter seat per team (used for 1v2 / 2v1 / 2v2 turn rotation) */
  const activeSeatByTeamRef = useRef<Record<PlayerId, TeamSeatId>>({ 1: '1a', 2: '2a' });
  /** Per-seat independent skill state & cooldowns for online team matches */
  const seatSkillsRef = useRef<Partial<Record<TeamSeatId, PlayerSkillState>>>({});

  const cloneSeatSkills = (): Partial<Record<TeamSeatId, PlayerSkillState>> => {
    const out: Partial<Record<TeamSeatId, PlayerSkillState>> = {};
    for (const seat of ALL_TEAM_SEATS) {
      const sk = seatSkillsRef.current[seat];
      if (sk) out[seat] = { ...sk };
    }
    return out;
  };

  showPhysicsDebugRef.current = showPhysicsDebug;
  onHudUpdateRef.current = onHudUpdate;

  const isLocalTurn = () => {
    const sess = onlineRef.current;
    if (!sess) return true;
    if (sess.isSpectator) return false;
    if (sess.seats && sess.mySeatId) {
      return activeSeatByTeamRef.current[matchRef.current.currentPlayer] === sess.mySeatId;
    }
    return matchRef.current.currentPlayer === sess.myPlayerId;
  };

  /** Shared local/remote cue: a newly completed pair gets one pluck and one extending thread. */
  const startWeaverConnectionFx = () => {
    weaverConnectStartedAtRef.current = performance.now();
    soundEngine.playWeaverConnection();
  };

  /**
   * True only when it is Rudeus's OWN turn (never a teammate's turn in 2v2 / 1v2)
   * and Rudeus has surviving clones waiting for cue-ball selection.
   */
  const isRudeusChoicePendingForCurrentTurn = () => {
    const cur = matchRef.current.currentPlayer;
    return (
      matchRef.current.phase === 'aiming' &&
      skillsRef.current[cur].characterId === 'rudeus' &&
      rudeusSavedClonesRef.current[cur].length > 0 &&
      !rudeusChoiceResolvedRef.current[cur]
    );
  };

  const pushHudSnapshot = () => {
    const balls = ballsRef.current;
    const curSkill = skillsRef.current[matchRef.current.currentPlayer];
    const esdeathArmed =
      matchRef.current.phase === 'aiming' &&
      curSkill.characterId === 'esdeath' &&
      curSkill.isArmed;
    onHudUpdateRef.current({
      match: matchRef.current,
      skills: {
        1: { ...skillsRef.current[1] },
        2: { ...skillsRef.current[2] },
      },
      activeSeatByTeam: onlineRef.current?.seats
        ? { ...activeSeatByTeamRef.current }
        : undefined,
      seatSkills: onlineRef.current?.seats ? cloneSeatSkills() : undefined,
      aimPower: aimRef.current.power,
      isCharging: aimRef.current.isCharging,
      isPrecisionMode: aimRef.current.isPrecisionMode,
      remainingSolids: getRemainingBallsForGroup(balls, 'solid'),
      remainingStripes: getRemainingBallsForGroup(balls, 'stripe'),
      remainingReds: balls.filter((b) => !b.pocketed && b.group === 'red').length,
      eightBallOnTable: !balls.find((b) => b.id === 8)?.pocketed,
      lastShotSpeed: lastShotSpeedRef.current,
      lastSubSteps: lastSubStepsRef.current,
      awaitingTurnSync: awaitingTurnSyncRef.current,
      shotMode: shotModeRef.current,
      esdeathNeedsPocket: esdeathArmed && esdeathSelectedPocketRef.current === null,
      esdeathSelectedPocketId: esdeathArmed ? esdeathSelectedPocketRef.current : null,
      rudeusNeedsCueChoice: isRudeusChoicePendingForCurrentTurn(),
      celestePlacementStage: celestePlacingRef.current
        ? celestePreviewRef.current?.stage ?? null
        : null,
      weaverPickStage:
        curSkill.characterId === 'weaver' && curSkill.isArmed
          ? getWeaverPickStage(weaverLinkRef.current)
          : null,
    });
  };

  /**
   * Current aiming/placement wire state. Sent on aim changes and on every Celeste
   * preview/commit/cancel change so the opponent and spectators see the same belt.
   */
  const getAimWirePayload = (playerId: PlayerId): RealtimeBroadcastMap['aim_update'] => {
    const wire = toWireShotMode(shotModeRef.current);
    return {
      playerId,
      angle: aimRef.current.angle,
      power: aimRef.current.power,
      pullDistance: aimRef.current.pullDistance,
      isCharging: aimRef.current.isCharging,
      skillArmed: skillsRef.current[playerId].isArmed,
      shotMode: wire.shotMode,
      curveDirection: wire.curveDirection,
      sealedPocketId: esdeathSelectedPocketRef.current,
      conveyorBelts: cloneConveyorBelts(celesteBeltsRef.current),
      conveyorPreview:
        matchRef.current.phase === 'aiming' &&
        matchRef.current.currentPlayer === playerId &&
        celestePlacingRef.current &&
        celestePreviewRef.current
          ? { ...celestePreviewRef.current }
          : null,
      weaverLink: cloneWeaverLink(weaverLinkRef.current),
    };
  };

  const broadcastAimNow = () => {
    if (!onlineRef.current) return;
    const cur = matchRef.current.currentPlayer;
    void realtimeRoom.broadcast('aim_update', getAimWirePayload(cur));
  };

  /** Hover previews can move rapidly; throttle the extra wire traffic but flush on commit/cancel. */
  const broadcastCelestePreview = () => {
    if (!onlineRef.current) return;
    const now = performance.now();
    if (now - lastCelesteBroadcastRef.current < AIM_THROTTLE_MS) return;
    lastCelesteBroadcastRef.current = now;
    broadcastAimNow();
  };

  const updateCelestePreview = (pos: Vec2) => {
    const preview = celestePreviewRef.current;
    if (!preview || !celestePlacingRef.current) return;
    if (preview.stage === 'position') {
      const center = clampConveyorCenter(pos);
      celestePreviewRef.current = { ...preview, x: center.x, y: center.y };
    } else {
      celestePreviewRef.current = aimConveyorToward(preview, pos);
    }
    broadcastCelestePreview();
  };

  const rotateCelestePreview = (deltaRad: number) => {
    const preview = celestePreviewRef.current;
    if (!preview || !celestePlacingRef.current || preview.stage !== 'direction') return;
    const angleRad = normalizeConveyorAngle(preview.angleRad + deltaRad);
    celestePreviewRef.current = { ...preview, angleRad };
    broadcastAimNow();
  };

  const cancelCelestePlacement = () => {
    if (!celestePlacingRef.current) return;
    const cur = matchRef.current.currentPlayer;
    celestePlacingRef.current = false;
    celestePreviewRef.current = null;
    const skill = skillsRef.current[cur];
    if (skill.characterId === 'celeste' && skill.isArmed) {
      skillsRef.current = {
        ...skillsRef.current,
        [cur]: { ...skill, isArmed: false },
      };
    }
    soundEngine.playSkillToggle('celeste', false);
    matchRef.current = {
      ...matchRef.current,
      bannerText: TRANSLATIONS[localeRef.current].banners.celesteCancelled,
      bannerTone: 'info',
    };
    broadcastAimNow();
    pushHudSnapshot();
  };

  const confirmCelesteAt = (pos: Vec2) => {
    if (!celestePlacingRef.current) return;
    if (matchRef.current.phase !== 'aiming' || !isLocalTurn()) return;
    const cur = matchRef.current.currentPlayer;
    const skill = skillsRef.current[cur];
    const preview = celestePreviewRef.current;
    if (skill.characterId !== 'celeste' || !skill.isArmed || !preview) return;

    // Stage 1 -> 2: lock the footprint position, then aim the arrow from that pivot.
    if (preview.stage === 'position') {
      const center = clampConveyorCenter(pos);
      celestePreviewRef.current = { ...preview, x: center.x, y: center.y, stage: 'direction' };
      matchRef.current = {
        ...matchRef.current,
        bannerText: touchModeRef.current
          ? TRANSLATIONS[localeRef.current].mobile.celestePickDirectionPrompt
          : TRANSLATIONS[localeRef.current].hud.celestePickDirectionPrompt,
        bannerTone: 'info',
      };
      broadcastAimNow();
      pushHudSnapshot();
      return;
    }

    const belt = createConveyorBelt(
      celesteNextBeltIdRef.current++,
      cur,
      { x: preview.x, y: preview.y },
      preview.angleRad
    );
    celesteBeltsRef.current = [
      ...celesteBeltsRef.current.filter((existing) => existing.owner !== cur),
      belt,
    ];
    celestePlacingRef.current = false;
    celestePreviewRef.current = null;
    // isArmed stays true until this stroke is released: the shot then consumes the skill
    // and starts the 2-shot cooldown, just like every other armed character skill.
    soundEngine.playSkillToggle('celeste', true);
    matchRef.current = {
      ...matchRef.current,
      bannerText: TRANSLATIONS[localeRef.current].banners.celestePlaced(
        matchRef.current.players[cur].name
      ),
      bannerTone: 'success',
    };
    broadcastAimNow();
    pushHudSnapshot();
  };

  /**
   * Immediately settles the current online match when either player surrenders.
   */
  const applySurrender = (surrenderingPlayerId: PlayerId) => {
    if (matchRef.current.phase === 'game_over') return;
    const winnerId: PlayerId = surrenderingPlayerId === 1 ? 2 : 1;
    const surrendererName = matchRef.current.players[surrenderingPlayerId].name;
    const winnerName = matchRef.current.players[winnerId].name;
    const b = TRANSLATIONS[localeRef.current].banners;
    const reason = b.surrenderWinReason(surrendererName, winnerName);

    // Halt any balls in flight cleanly
    for (const ball of ballsRef.current) {
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      ball.curveAccel = 0;
    }

    isLawrenceShotRef.current = false;
    activePocketScaleRef.current = 1;
    lawrenceShockwaveRef.current = { armed: false };
    isYunShotRef.current = false;
    isRudeusShotRef.current = false;
    rudeusSavedClonesRef.current = { 1: [], 2: [] };
    rudeusChoiceResolvedRef.current = { 1: false, 2: false };
    esdeathSelectedPocketRef.current = null;
    isLayingIceRef.current = false;
    frostDomainRef.current = null;
    meltingFrostRef.current = null;
    ballIceStatesRef.current.clear();
    rezeMissileArmedRef.current = false;
    rezeBombsRef.current = [];
    incinerationsRef.current = [];
    mikasaGrappleRef.current = null;
    mikasaAnchorRef.current = null;
    mikasaPendingSurfaceAnchorRef.current = null;
    isMikasaGrappleShotRef.current = false;
    celesteBeltsRef.current = [];
    celestePreviewRef.current = null;
    celestePlacingRef.current = false;
    celesteCastThisTurnRef.current = false;
    celesteEntryImpulseRef.current.clear();
    celesteCueHitIdsRef.current.clear();
    celesteBeltContactsRef.current.clear();
    celesteBeltAnimsRef.current.clear();
    weaverLinkRef.current = null;
    isWeaverShotRef.current = false;
    weaverShotLinkRef.current = null;
    weaverConnectStartedAtRef.current = null;
    weaverThreadBurstsRef.current = [];
    removeCloneBalls(ballsRef.current);
    yunRailWarpRef.current = { remainingWarps: 0 };
    yunGhostConductionRef.current = { active: false, ghostedTargetBallId: null };
    ghostPassGroupRef.current = null;
    ghostPassEightRef.current = false;
    shotModeRef.current = 'normal';
    ballInHandRef.current = null;
    awaitingTurnSyncRef.current = false;
    skillsRef.current = disarmAllSkills(skillsRef.current);
    inputControllerRef.current?.resetCharge();

    matchRef.current = {
      ...matchRef.current,
      phase: 'game_over',
      winner: winnerId,
      winReason: reason,
      lastFoul: null,
      eventToast: null,
      bannerText: b.winnerBanner(winnerName, reason),
      bannerTone: 'warning',
    };

    pushHudSnapshot();
  };

  /**
   * Shared deterministic shot executor invoked by BOTH:
   * - Local active shooter (immediately upon release)
   * - Remote spectator (immediately upon receiving `shot_execute` broadcast)
   */
  const executeShotLocally = (params: {
    shooterId: PlayerId;
    finalAngle: number;
    power: number;
    powerMultiplier: number;
    skillTriggered: CharacterId | null;
    appliedDeviationDeg: number;
    cueBallPos?: Vec2;
    cushionSeed?: number;
    shotMode?: ShotMode;
    jumpVz?: number;
    curveAccel?: number;
    sealedPocketId?: number | null;
    iceSeed?: number;
    mikasaAnchor?: { anchorPoint: Vec2; stopPoint: Vec2 } | null;
    /** Celeste: authoritative belts carried by shot_execute (also used for local snapshots) */
    conveyorBelts?: ConveyorBeltState[];
    /** Weaver: authoritative two-ball link for this shot */
    weaverLink?: WeaverLinkState | null;
  }) => {
    const {
      shooterId,
      finalAngle,
      power,
      powerMultiplier,
      skillTriggered,
      cueBallPos,
      cushionSeed,
      shotMode = 'normal',
      jumpVz,
      curveAccel,
      sealedPocketId = null,
      iceSeed,
      mikasaAnchor = null,
      conveyorBelts,
      weaverLink = null,
    } = params;

    const cueBall = ballsRef.current.find((b) => b.id === 0);
    if (cueBall && cueBallPos) {
      cueBall.x = cueBallPos.x;
      cueBall.y = cueBallPos.y;
      cueBall.pocketed = false;
      cueBall.sinkProgress = 0;
    }

    telemetryRef.current = createEmptyShotTelemetry();
    telemetryRef.current.shooterId = shooterId;
    const previousWeaverKey = completeWeaverPairKey(weaverLinkRef.current);
    const validWeaverLink =
      skillTriggered === 'weaver' &&
      isCompleteWeaverLink(weaverLink) &&
      weaverLink.owner === shooterId
        ? cloneWeaverLink(weaverLink)
        : null;
    weaverLinkRef.current = validWeaverLink;
    weaverShotLinkRef.current = validWeaverLink ? { ...validWeaverLink } : null;
    isWeaverShotRef.current = skillTriggered === 'weaver';
    const validWeaverKey = completeWeaverPairKey(validWeaverLink);
    if (validWeaverKey !== null && validWeaverKey !== previousWeaverKey) {
      // The shooter already animated when picking; a slightly late remote shot broadcast
      // still gets the same light extension/pluck if its aim preview arrived earlier or was missed.
      startWeaverConnectionFx();
    } else if (validWeaverKey === null) {
      weaverConnectStartedAtRef.current = null;
    }
    if (conveyorBelts !== undefined) {
      celesteBeltsRef.current = cloneConveyorBelts(conveyorBelts);
    }
    celestePreviewRef.current = null;
    celestePlacingRef.current = false;
    celesteEntryImpulseRef.current.clear();
    celesteCueHitIdsRef.current.clear();
    celesteBeltContactsRef.current.clear();
    shotRandRef.current =
      cushionSeed !== undefined ? createSeededRandom(cushionSeed) : Math.random;
    awaitingTurnSyncRef.current = false;

    const strikeOrigin = cueBall ? { x: cueBall.x, y: cueBall.y } : null;
    mikasaGrappleRef.current = null;
    mikasaAnchorRef.current = null;
    isMikasaGrappleShotRef.current = false;
    mikasaPendingSurfaceAnchorRef.current =
      skillTriggered === 'mikasa' && mikasaAnchor ? mikasaAnchor : null;

    const speed = strikeCueBall(
      ballsRef.current,
      finalAngle,
      power,
      powerMultiplier,
      shotMode,
      { jumpVz, curveAccel }
    );
    if (speed <= 0) return;

    // Reset shotMode back to normal after firing so next shot defaults cleanly
    shotModeRef.current = 'normal';

    lastShotSpeedRef.current = Math.round(speed);

    // Reset visible charge state cleanly
    aimRef.current = {
      ...aimRef.current,
      angle: finalAngle,
      isCharging: false,
      power: 0,
      pullDistance: 0,
    };

    soundEngine.playCueStrike(
      speed,
      skillTriggered === 'lawrence',
      skillTriggered === 'yun'
    );
    if (strikeOrigin) {
      followThroughRef.current = {
        origin: strikeOrigin,
        angleRad: finalAngle,
        progress: 0,
        isBoosted: skillTriggered === 'lawrence',
      };
    }

    // Consume skill / update cooldown for the shooting player
    const shotSkillUpdate = applyShotSkillUpdate(
      skillsRef.current[shooterId],
      matchRef.current.ruleMode ?? 'eight_ball',
      celesteCastThisTurnRef.current,
      skillTriggered
    );
    skillsRef.current = {
      ...skillsRef.current,
      [shooterId]: shotSkillUpdate.skill,
    };
    celesteCastThisTurnRef.current = shotSkillUpdate.castThisTurn;

    // Reset per-shot hitstop gate & mark Lawrence / Jebson / Yun / Rudeus active shot effects
    hitstopUsedThisShotRef.current = false;
    isLawrenceShotRef.current = skillTriggered === 'lawrence';
    activePocketScaleRef.current =
      skillTriggered === 'lawrence'
        ? 1 + (GAME_CONFIG.skills.lawrence.pocketScaleMax - 1) * Math.max(0, Math.min(1, power))
        : 1;
    lawrenceShockwaveRef.current = { armed: skillTriggered === 'lawrence' };
    isJebsonPrecisionShotRef.current = skillTriggered === 'jebson';
    isYunShotRef.current = skillTriggered === 'yun';
    isRudeusShotRef.current = skillTriggered === 'rudeus';
    rezeMissileArmedRef.current = skillTriggered === 'reze';
    yunRailWarpRef.current = {
      remainingWarps:
        skillTriggered === 'yun' ? GAME_CONFIG.skills.yun.maxWarpsPerShot : 0,
    };
    yunGhostConductionRef.current = {
      active: skillTriggered === 'yun',
      ghostedTargetBallId: null,
    };
    if (skillTriggered === 'esdeath' && sealedPocketId !== null) {
      const startPt = strikeOrigin ?? { x: 250, y: 250 };
      const ownerKey: 'p1' | 'p2' = shooterId === 1 ? 'p1' : 'p2';
      const prev = frostDomainRef.current;
      // Preserve all previous ice paths & sealed pockets laid earlier in this same Esdeath turn!
      const preservedPaths: Vec2[][] = [];
      const preservedPocketIds: number[] = [];
      if (prev?.active && prev.owner === ownerKey && !prev.awaitingOpponentTurnEnd) {
        for (const pid of getFrostSealedPocketIds(prev)) {
          if (!preservedPocketIds.includes(pid)) preservedPocketIds.push(pid);
        }
        if (prev.extraPaths) {
          for (const ep of prev.extraPaths) {
            if (ep.length >= 2) preservedPaths.push([...ep]);
          }
        }
        if (prev.pathPoints.length >= 2) {
          preservedPaths.push([...prev.pathPoints]);
        }
      }
      if (!preservedPocketIds.includes(sealedPocketId)) {
        preservedPocketIds.push(sealedPocketId);
      }
      frostDomainRef.current = {
        active: true,
        owner: ownerKey,
        sealedPocketId,
        sealedPocketIds: preservedPocketIds,
        pathPoints: [{ x: startPt.x, y: startPt.y }],
        extraPaths: preservedPaths.length > 0 ? preservedPaths : undefined,
        awaitingOpponentTurnEnd: false,
        iceSeed: iceSeed ?? ((Math.random() * 0xffffffff) >>> 0),
      };
      isLayingIceRef.current = true;
      ballIceStatesRef.current.clear();
      frostSimTimeRef.current = 0;
      meltingFrostRef.current = null;
      esdeathSelectedPocketRef.current = null;
      const pocketObj = TABLE_GEOMETRY.pockets.find((p) => p.id === sealedPocketId);
      if (pocketObj) {
        particlesRef.current.push(...spawnIceSparks({ x: pocketObj.x, y: pocketObj.y }, 18));
      }
      soundEngine.playSkillToggle('esdeath', true);
    } else {
      isLayingIceRef.current = false;
      esdeathSelectedPocketRef.current = null;
      // Seed initial onIce state so any ball already resting on the ice path doesn't falsely slip on frame 1
      if (frostDomainRef.current?.active) {
        seedBallIceStatesForShot(
          ballsRef.current,
          frostDomainRef.current,
          ballIceStatesRef.current
        );
      }
    }

    if (skillTriggered === 'rudeus') {
      const clones = spawnRudeusClones(ballsRef.current, finalAngle);
      for (const cl of clones) {
        particlesRef.current.push(...spawnCloneBurst({ x: cl.x, y: cl.y }));
        impactRingsRef.current.push({
          x: cl.x,
          y: cl.y,
          life: 0.26,
          maxLife: 0.26,
          maxRadius: 34,
          color: '#2dd4bf',
        });
      }
      soundEngine.playSkillToggle('rudeus', true);
    }
    if (skillTriggered === 'yun') {
      if (matchRef.current.ruleMode === 'snooker') {
        const targetPhase = matchRef.current.snooker?.targetPhase ?? 'red';
        ghostPassGroupRef.current = targetPhase === 'red' ? 'color' : 'red';
        ghostPassEightRef.current = false;
      } else {
        const shooterGroup = matchRef.current.players[shooterId].group;
        ghostPassGroupRef.current = getOpponentGroup(shooterGroup);
        ghostPassEightRef.current =
          matchRef.current.tableState === 'open' ||
          getRemainingBallsForGroup(ballsRef.current, shooterGroup).length > 0;
      }
    } else {
      ghostPassGroupRef.current = null;
      ghostPassEightRef.current = false;
    }

    // Lawrence VFX: burst sparks + heavy screen shake on strike
    if (skillTriggered === 'lawrence' && strikeOrigin) {
      particlesRef.current.push(
        ...spawnLawrenceBurst(strikeOrigin, finalAngle)
      );
      shakeDurationRef.current = 0.26;
      shakeTimerRef.current = 0.26;
      shakeAmplitudeRef.current = GAME_CONFIG.skills.lawrence.screenShakeIntensity;
    } else if (power >= 0.85) {
      shakeDurationRef.current = 0.14;
      shakeTimerRef.current = 0.14;
      shakeAmplitudeRef.current = 2.6 * power;
    }

    const b = TRANSLATIONS[localeRef.current].banners;
    matchRef.current = {
      ...matchRef.current,
      phase: 'shooting',
      eventToast: null,
      bannerText:
        skillTriggered === 'lawrence'
          ? b.lawrenceFired(Math.round(speed))
          : skillTriggered === 'jebson'
            ? b.jebsonFired
            : skillTriggered === 'yun'
              ? b.yunFired
              : skillTriggered === 'rudeus'
                ? b.rudeusFired
                : skillTriggered === 'esdeath'
                  ? b.esdeathFired
                  : skillTriggered === 'reze'
                    ? b.rezeFired
                    : skillTriggered === 'mikasa'
                      ? b.mikasaFired
                      : skillTriggered === 'celeste'
                        ? b.celesteFired
                        : skillTriggered === 'weaver'
                          ? b.weaverFired
                        : matchRef.current.bannerText,
      bannerTone:
        skillTriggered === 'lawrence'
          ? 'warning'
          : skillTriggered === 'reze'
            ? 'danger'
            : skillTriggered === 'mikasa'
              ? 'success'
              : skillTriggered === 'weaver'
                ? 'success'
              : matchRef.current.bannerTone,
    };
    pushHudSnapshot();
  };

  // Live-update cue sensitivity & touch-separated mode without resetting the active match
  useEffect(() => {
    inputControllerRef.current?.setSensitivity(cueSensitivity);
  }, [cueSensitivity]);

  useEffect(() => {
    inputControllerRef.current?.setTouchSeparatedMode(touchSeparatedMode);
  }, [touchSeparatedMode]);

  // Expose Q (skill), W (jump shot), E (curve shot cycle), and Esc (reset to normal) handlers
  useEffect(() => {
    /** Launches Mikasa's free airborne grapple pull to a planted rail anchor (2nd skill press) */
    const triggerMikasaAirbornePull = (
      shooterId: PlayerId,
      anchor: { anchorPoint: Vec2; stopPoint: Vec2; dir: Vec2 },
      cueBallPos?: Vec2,
      knownPassesOverBall?: boolean
    ) => {
      const cueBall = ballsRef.current.find((b) => b.id === 0);
      if (!cueBall || cueBall.pocketed) return;
      if (cueBallPos) {
        cueBall.x = cueBallPos.x;
        cueBall.y = cueBallPos.y;
      }
      const safeLanding = findMikasaLandingSpot(anchor.stopPoint, ballsRef.current);
      const passesOverBall =
        knownPassesOverBall ??
        mikasaAirbornePullCrossesBalls(
          { x: cueBall.x, y: cueBall.y },
          safeLanding,
          ballsRef.current
        );
      const dx = safeLanding.x - cueBall.x;
      const dy = safeLanding.y - cueBall.y;
      const dist = Math.max(1, Math.hypot(dx, dy));

      mikasaAnchorRef.current = null;
      mikasaPendingSurfaceAnchorRef.current = null;
      telemetryRef.current = createEmptyShotTelemetry();
      cueBall.vx = 0;
      cueBall.vy = 0;
      cueBall.z = 0;
      cueBall.vz = 0;
      cueBall.curveAccel = 0;

      skillsRef.current = {
        ...skillsRef.current,
        [shooterId]: onShotFiredSkillUpdate(
          { ...skillsRef.current[shooterId], isArmed: true },
          matchRef.current.ruleMode ?? 'eight_ball',
          false,
          passesOverBall ? GAME_CONFIG.skills.mikasa.airborneCooldownExtraShots : 0
        ),
      };

      mikasaGrappleRef.current = {
        active: true,
        mode: 'airborne',
        phase: 'reeling',
        cableProgress: 1,
        startPoint: { x: cueBall.x, y: cueBall.y },
        totalDist: dist,
        anchorPoint: anchor.anchorPoint,
        stopPoint: safeLanding,
        dir: { x: dx / dist, y: dy / dist },
        reelSpeed: 1380,
        draggedBallIds: [],
      };
      isMikasaGrappleShotRef.current = true;
      soundEngine.playGrappleZip();

      const b = TRANSLATIONS[localeRef.current].banners;
      matchRef.current = {
        ...matchRef.current,
        phase: 'shooting',
        eventToast: null,
        bannerText: b.mikasaFired,
        bannerTone: 'success',
      };
      pushHudSnapshot();
    };

    const cancelWeaverLink = () => {
      if (!weaverLinkRef.current || !isLocalTurn()) return;
      const cur = matchRef.current.currentPlayer;
      const skill = skillsRef.current[cur];
      weaverLinkRef.current = null;
      weaverConnectStartedAtRef.current = null;
      if (skill.characterId === 'weaver' && skill.isArmed) {
        skillsRef.current = {
          ...skillsRef.current,
          [cur]: { ...skill, isArmed: false },
        };
      }
      inputControllerRef.current?.resetCharge();
      soundEngine.playSkillToggle('weaver', false);
      matchRef.current = {
        ...matchRef.current,
        bannerText: TRANSLATIONS[localeRef.current].banners.weaverCancelled,
        bannerTone: 'info',
      };
      broadcastAimNow();
      pushHudSnapshot();
    };

    const handleToggleSkill = () => {
      if (matchRef.current.phase !== 'aiming') return;
      if (!isLocalTurn()) return;

      const cur = matchRef.current.currentPlayer;
      const currentSkill = skillsRef.current[cur];

      // Weaver: first Q enters two-ball selection, then table clicks choose the pair.
      // A second Q (or Esc) before shooting cancels the selection/link for free.
      if (currentSkill.characterId === 'weaver') {
        if (weaverLinkRef.current) {
          cancelWeaverLink();
          return;
        }
        if (currentSkill.cooldownRemaining > 0) return;
        if (ballsRef.current.filter(isWeaverLinkBall).length < 2) {
          matchRef.current = {
            ...matchRef.current,
            bannerText: TRANSLATIONS[localeRef.current].banners.weaverNoTargets,
            bannerTone: 'warning',
          };
          pushHudSnapshot();
          return;
        }
        weaverLinkRef.current = createWeaverLinkDraft(cur);
        weaverConnectStartedAtRef.current = null;
        skillsRef.current = {
          ...skillsRef.current,
          [cur]: { ...currentSkill, isArmed: true },
        };
        inputControllerRef.current?.resetCharge();
        soundEngine.playSkillToggle('weaver', true);
        matchRef.current = {
          ...matchRef.current,
          bannerText: TRANSLATIONS[localeRef.current].banners.weaverFirstPick,
          bannerTone: 'info',
        };
        broadcastAimNow();
        pushHudSnapshot();
        return;
      }

      // Mikasa 2-Stage ODM Anchor:
      // 1st press: plant rope marker on the aimed rail (stays in aiming phase)
      // 2nd press: launch airborne pull to the planted rail anchor (free maneuver)
      if (currentSkill.characterId === 'mikasa') {
        const cueBall = ballsRef.current.find((b) => b.id === 0);
        if (!cueBall || cueBall.pocketed) return;

        if (!mikasaAnchorRef.current) {
          if (currentSkill.cooldownRemaining > 0) return;
          const target = computeMikasaGrappleTarget(
            { x: cueBall.x, y: cueBall.y },
            aimRef.current.angle
          );
          const safeLanding = findMikasaLandingSpot(target.stopPoint, ballsRef.current);
          mikasaAnchorRef.current = {
            owner: cur,
            anchorPoint: target.anchorPoint,
            stopPoint: safeLanding,
            dir: target.dir,
            plantProgress: 0,
          };
          skillsRef.current = {
            ...skillsRef.current,
            [cur]: { ...currentSkill, isArmed: true },
          };
          impactRingsRef.current.push({
            x: target.anchorPoint.x,
            y: target.anchorPoint.y,
            life: 0.28,
            maxLife: 0.28,
            maxRadius: 34,
            color: '#4ade80',
          });
          particlesRef.current.push(...spawnIceSparks(target.anchorPoint, 8));
          soundEngine.playSkillToggle('mikasa', true);

          const b = TRANSLATIONS[localeRef.current].banners;
          matchRef.current = {
            ...matchRef.current,
            bannerText: touchModeRef.current
              ? TRANSLATIONS[localeRef.current].mobile.mikasaAnchorHint(
                  matchRef.current.players[cur].name
                )
              : b.mikasaAnchorPlanted(matchRef.current.players[cur].name),
            bannerTone: 'info',
          };
          if (onlineRef.current) {
            void realtimeRoom.broadcast('mikasa_anchor_action', {
              playerId: cur,
              action: 'plant',
              anchorPoint: target.anchorPoint,
              stopPoint: safeLanding,
              dir: target.dir,
              cueBallPos: { x: cueBall.x, y: cueBall.y },
            });
          }
          pushHudSnapshot();
        } else {
          const anchor = mikasaAnchorRef.current;
          const safeLanding = findMikasaLandingSpot(anchor.stopPoint, ballsRef.current);
          const passesOverBall = mikasaAirbornePullCrossesBalls(
            { x: cueBall.x, y: cueBall.y },
            safeLanding,
            ballsRef.current
          );
          if (onlineRef.current) {
            void realtimeRoom.broadcast('mikasa_anchor_action', {
              playerId: cur,
              action: 'pull_airborne',
              anchorPoint: anchor.anchorPoint,
              stopPoint: anchor.stopPoint,
              dir: anchor.dir,
              cueBallPos: { x: cueBall.x, y: cueBall.y },
              passesOverBall,
            });
          }
          triggerMikasaAirbornePull(cur, anchor, undefined, passesOverBall);
        }
        return;
      }

      // Celeste: Q enters placement; confirming commits the belt and locks the skill
      // until this stroke is released. Q before confirmation cancels for free.
      // Previews/commits/cancels go through aim_update; shot/turn/spectator packets carry belts.
      if (currentSkill.characterId === 'celeste') {
        if (currentSkill.isArmed) {
          if (celestePlacingRef.current) cancelCelestePlacement();
          return;
        }
        if (currentSkill.cooldownRemaining > 0) return;
        const lastPos = inputControllerRef.current?.getLastTablePoint() ?? {
          x: GAME_CONFIG.table.playWidth / 2,
          y: GAME_CONFIG.table.playHeight / 2,
        };
        const angleRad = normalizeConveyorAngle(aimRef.current.angle);
        const center = clampConveyorCenter(lastPos);
        celestePreviewRef.current = {
          x: center.x,
          y: center.y,
          angleRad,
          stage: 'position',
        };
        celestePlacingRef.current = true;
        skillsRef.current = {
          ...skillsRef.current,
          [cur]: { ...currentSkill, isArmed: true },
        };
        inputControllerRef.current?.resetCharge();
        soundEngine.playSkillToggle('celeste', true);
        matchRef.current = {
          ...matchRef.current,
          bannerText: touchModeRef.current
            ? TRANSLATIONS[localeRef.current].mobile.celestePickPositionPrompt
            : TRANSLATIONS[localeRef.current].hud.celestePickPositionPrompt,
          bannerTone: 'info',
        };
        broadcastAimNow();
        pushHudSnapshot();
        return;
      }

      const nextSkill = toggleSkillArmed(currentSkill, matchRef.current.tableState);
      if (nextSkill !== currentSkill) {
        if (nextSkill.characterId === 'esdeath' && !nextSkill.isArmed) {
          esdeathSelectedPocketRef.current = null;
        }
        skillsRef.current = {
          ...skillsRef.current,
          [cur]: nextSkill,
        };
        soundEngine.playSkillToggle(nextSkill.characterId, nextSkill.isArmed);
        broadcastAimNow();
        pushHudSnapshot();
      }
    };

    const handleResetShotMode = () => {
      if (matchRef.current.phase !== 'aiming') return;
      if (!isLocalTurn()) return;
      if (shotModeRef.current === 'normal') return;
      shotModeRef.current = 'normal';
      broadcastAimNow();
      pushHudSnapshot();
    };

    const handleToggleJump = () => {
      if (matchRef.current.phase !== 'aiming') return;
      if (!isLocalTurn()) return;
      shotModeRef.current = shotModeRef.current === 'jump' ? 'normal' : 'jump';
      broadcastAimNow();
      pushHudSnapshot();
    };

    const handleCycleCurve = () => {
      if (matchRef.current.phase !== 'aiming') return;
      if (!isLocalTurn()) return;
      if (shotModeRef.current === 'curve_left') {
        shotModeRef.current = 'curve_right';
      } else if (shotModeRef.current === 'curve_right') {
        shotModeRef.current = 'normal';
      } else {
        shotModeRef.current = 'curve_left';
      }
      broadcastAimNow();
      pushHudSnapshot();
    };

    toggleSkillRef.current = handleToggleSkill;
    resetShotModeRef.current = handleResetShotMode;
    toggleJumpRef.current = handleToggleJump;
    cycleCurveRef.current = handleCycleCurve;
    surrenderRef.current = () => {
      const sess = onlineRef.current;
      if (!sess || sess.myPlayerId === null || matchRef.current.phase === 'game_over') return;
      void realtimeRoom.broadcast('surrender', { playerId: sess.myPlayerId });
      applySurrender(sess.myPlayerId);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (
        celestePlacingRef.current &&
        celestePreviewRef.current?.stage === 'direction' &&
        (e.key === 'r' || e.key === 'R')
      ) {
        e.preventDefault();
        const step = (GAME_CONFIG.skills.celeste.rotateStepDeg * Math.PI) / 180;
        rotateCelestePreview(e.shiftKey ? -step : step);
      } else if (e.key === 'q' || e.key === 'Q') {
        handleToggleSkill();
      } else if (e.key === 'w' || e.key === 'W') {
        handleToggleJump();
      } else if (e.key === 'e' || e.key === 'E') {
        handleCycleCurve();
      } else if (e.key === 'Escape' && celestePlacingRef.current) {
        e.preventDefault();
        cancelCelestePlacement();
      } else if (e.key === 'Escape' && weaverLinkRef.current) {
        e.preventDefault();
        cancelWeaverLink();
      } else if (e.key === 'Escape' && !aimRef.current.isCharging) {
        handleResetShotMode();
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      toggleSkillRef.current = null;
      resetShotModeRef.current = null;
      toggleJumpRef.current = null;
      cycleCurveRef.current = null;
      surrenderRef.current = null;
      window.removeEventListener('keydown', handleKey);
    };
  }, [toggleSkillRef, resetShotModeRef, toggleJumpRef, cycleCurveRef, surrenderRef]);

  // Subscribe to incoming Supabase Realtime Broadcast events during online play
  useEffect(() => {
    if (!onlineSession) return;
    const myId = onlineSession.myPlayerId;

    const unsubAim = realtimeRoom.onBroadcast('aim_update', (payload) => {
      if (payload.playerId === myId) return;
      if (matchRef.current.phase !== 'aiming') return;

      aimRef.current = {
        ...aimRef.current,
        angle: payload.angle,
        power: payload.power,
        pullDistance: payload.pullDistance,
        isCharging: payload.isCharging,
      };
      const prevSkill = skillsRef.current[payload.playerId];
      if (prevSkill && prevSkill.isArmed !== payload.skillArmed) {
        skillsRef.current = {
          ...skillsRef.current,
          [payload.playerId]: { ...prevSkill, isArmed: payload.skillArmed },
        };
      }
      if (payload.shotMode !== undefined) {
        shotModeRef.current = fromWireShotMode(
          payload.shotMode,
          payload.curveDirection
        );
      }
      if (payload.sealedPocketId !== undefined) {
        esdeathSelectedPocketRef.current = payload.sealedPocketId;
      }
      if (payload.playerId === matchRef.current.currentPlayer) {
        if (payload.conveyorBelts !== undefined) {
          const sharedBelts = parseSharedConveyorBelts(payload.conveyorBelts);
          if (sharedBelts) celesteBeltsRef.current = sharedBelts;
        }
        if (payload.conveyorPreview !== undefined) {
          celestePreviewRef.current = parseSharedConveyorPreview(payload.conveyorPreview);
        }
        if (payload.weaverLink !== undefined) {
          const previousLinkKey = completeWeaverPairKey(weaverLinkRef.current);
          const sharedLink =
            payload.weaverLink === null ? null : parseWeaverLink(payload.weaverLink);
          const nextLink =
            sharedLink && sharedLink.owner === payload.playerId ? sharedLink : null;
          weaverLinkRef.current = nextLink;
          const nextLinkKey = completeWeaverPairKey(nextLink);
          if (nextLinkKey !== null && nextLinkKey !== previousLinkKey) {
            startWeaverConnectionFx();
          } else if (nextLinkKey === null) {
            weaverConnectStartedAtRef.current = null;
          }
        }
      }
      pushHudSnapshot();
    });

    const unsubBih = realtimeRoom.onBroadcast('ball_in_hand_update', (payload) => {
      if (payload.playerId === myId) return;
      if (matchRef.current.phase !== 'ball_in_hand') return;

      if (payload.placed) {
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (cue) {
          cue.x = payload.x;
          cue.y = payload.y;
          cue.vx = 0;
          cue.vy = 0;
          cue.pocketed = false;
          cue.sinkProgress = 0;
          cue.sinkPocketPos = undefined;
        }
        ballInHandRef.current = null;
        const curPlayer = matchRef.current.players[matchRef.current.currentPlayer];
        matchRef.current = {
          ...matchRef.current,
          phase: 'aiming',
          bannerText: TRANSLATIONS[localeRef.current].banners.cueBallPlaced(
            curPlayer.name
          ),
          bannerTone: 'info',
        };
        pushHudSnapshot();
      } else {
        ballInHandRef.current = {
          x: payload.x,
          y: payload.y,
          isValid: payload.isValid,
        };
      }
    });

    const unsubShot = realtimeRoom.onBroadcast('shot_execute', (payload) => {
      if (payload.playerId === myId) return;
      const sharedBelts =
        payload.conveyorBelts !== undefined
          ? parseSharedConveyorBelts(payload.conveyorBelts)
          : null;
      executeShotLocally({
        shooterId: payload.playerId,
        finalAngle: payload.finalAngle,
        power: payload.power,
        powerMultiplier: payload.powerMultiplier,
        skillTriggered: payload.skillTriggered,
        appliedDeviationDeg: payload.appliedDeviationDeg,
        cueBallPos: payload.cueBallPos,
        cushionSeed: payload.cushionSeed,
        shotMode: fromWireShotMode(payload.shotMode, payload.curveDirection),
        jumpVz: payload.jumpVz,
        curveAccel: payload.curveAccel,
        sealedPocketId: payload.sealedPocketId,
        iceSeed: payload.iceSeed,
        mikasaAnchor: payload.mikasaAnchor ?? null,
        conveyorBelts: sharedBelts ?? undefined,
        weaverLink: payload.weaverLink ?? null,
      });
    });

    const unsubMikasaAction = realtimeRoom.onBroadcast('mikasa_anchor_action', (payload) => {
      if (payload.playerId === myId) return;
      if (payload.action === 'plant') {
        mikasaAnchorRef.current = {
          owner: payload.playerId,
          anchorPoint: payload.anchorPoint,
          stopPoint: payload.stopPoint,
          dir: payload.dir,
          plantProgress: 0,
        };
        skillsRef.current = {
          ...skillsRef.current,
          [payload.playerId]: { ...skillsRef.current[payload.playerId], isArmed: true },
        };
        impactRingsRef.current.push({
          x: payload.anchorPoint.x,
          y: payload.anchorPoint.y,
          life: 0.28,
          maxLife: 0.28,
          maxRadius: 34,
          color: '#4ade80',
        });
        soundEngine.playSkillToggle('mikasa', true);
        pushHudSnapshot();
      } else {
        const cueBall = ballsRef.current.find((b) => b.id === 0);
        if (!cueBall || cueBall.pocketed) return;
        cueBall.x = payload.cueBallPos.x;
        cueBall.y = payload.cueBallPos.y;
        const safeLanding = findMikasaLandingSpot(payload.stopPoint, ballsRef.current);
        const passesOverBall =
          payload.passesOverBall ??
          mikasaAirbornePullCrossesBalls(
            { x: cueBall.x, y: cueBall.y },
            safeLanding,
            ballsRef.current
          );
        const dx = safeLanding.x - cueBall.x;
        const dy = safeLanding.y - cueBall.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        mikasaAnchorRef.current = null;
        mikasaPendingSurfaceAnchorRef.current = null;
        telemetryRef.current = createEmptyShotTelemetry();
        cueBall.vx = 0;
        cueBall.vy = 0;
        cueBall.z = 0;
        cueBall.vz = 0;
        skillsRef.current = {
          ...skillsRef.current,
          [payload.playerId]: onShotFiredSkillUpdate(
            { ...skillsRef.current[payload.playerId], isArmed: true },
            matchRef.current.ruleMode ?? 'eight_ball',
            false,
            passesOverBall ? GAME_CONFIG.skills.mikasa.airborneCooldownExtraShots : 0
          ),
        };
        mikasaGrappleRef.current = {
          active: true,
          mode: 'airborne',
          phase: 'reeling',
          cableProgress: 1,
          startPoint: { x: cueBall.x, y: cueBall.y },
          totalDist: dist,
          anchorPoint: payload.anchorPoint,
          stopPoint: safeLanding,
          dir: { x: dx / dist, y: dy / dist },
          reelSpeed: 1380,
          draggedBallIds: [],
        };
        isMikasaGrappleShotRef.current = true;
        soundEngine.playGrappleZip();
        matchRef.current = {
          ...matchRef.current,
          phase: 'shooting',
          eventToast: null,
          bannerText: TRANSLATIONS[localeRef.current].banners.mikasaFired,
          bannerTone: 'success',
        };
        pushHudSnapshot();
      }
    });

    const unsubSettled = realtimeRoom.onBroadcast('turn_settled', (payload) => {
      // Authoritative state calibration from the player who took the shot
      removeCloneBalls(ballsRef.current);
      const byId = new Map(payload.balls.map((sb) => [sb.id, sb]));
      for (const b of ballsRef.current) {
        const auth = byId.get(b.id);
        if (!auth) continue;
        b.x = auth.x;
        b.y = auth.y;
        b.vx = 0;
        b.vy = 0;
        b.pocketed = auth.pocketed;
        b.sinkProgress = auth.pocketed ? 1 : 0;
        if (!auth.pocketed) {
          b.sinkPocketPos = undefined;
        }
      }

      const prevPhase = matchRef.current.phase;
      const previousPlayer = matchRef.current.currentPlayer;
      const previousBelts = celesteBeltsRef.current;
      matchRef.current = payload.match;
      skillsRef.current = payload.skills;
      const syncedHighlight = (payload as TurnSettledPayload).highlight;
      const skillPot = (payload as TurnSettledPayload).skillPot;
      if (prevPhase === 'shooting' && skillPot && Number.isFinite(skillPot.x) && Number.isFinite(skillPot.y)) {
        skillMarkRef.current = { ...skillPot, start: performance.now() };
      }
      let highlightToEmit: ShotHighlightDetail | null = null;
      if (syncedHighlight) {
        const synced = syncShotHighlights(shotHighlightRef.current, {
          gameKey: highlightGameKeyRef.current,
          settlementKey: getShotSettlementKey(payload.match),
          shooterId: previousPlayer,
          detail: syncedHighlight,
        });
        shotHighlightRef.current = synced.tracker;
        if (synced.accepted && synced.isHighlight && prevPhase === 'shooting') {
          highlightToEmit = syncedHighlight;
        }
      }
      if (payload.activeSeatByTeam) {
        activeSeatByTeamRef.current = { ...payload.activeSeatByTeam };
      }
      if (payload.seatSkills) {
        const syncedSeatSkills: Partial<Record<TeamSeatId, PlayerSkillState>> = {};
        for (const seat of ALL_TEAM_SEATS) {
          const sk = payload.seatSkills[seat];
          if (sk) syncedSeatSkills[seat] = { ...sk };
        }
        seatSkillsRef.current = syncedSeatSkills;
      }
      isLawrenceShotRef.current = false;
      activePocketScaleRef.current = 1;
      lawrenceShockwaveRef.current = { armed: false };
      isYunShotRef.current = false;
      isRudeusShotRef.current = false;
      isLayingIceRef.current = false;
      esdeathSelectedPocketRef.current = null;
      if (payload.frostDomain !== undefined) {
        if (frostDomainRef.current?.active && !payload.frostDomain) {
          const meltDur = GAME_CONFIG.skills.esdeath.meltFadeDuration;
          meltingFrostRef.current = {
            domain: {
              ...frostDomainRef.current,
              sealedPocketIds: frostDomainRef.current.sealedPocketIds
                ? [...frostDomainRef.current.sealedPocketIds]
                : undefined,
              pathPoints: [...frostDomainRef.current.pathPoints],
              extraPaths: frostDomainRef.current.extraPaths?.map((ep) => [...ep]),
            },
            life: meltDur,
            maxLife: meltDur,
          };
          ballIceStatesRef.current.clear();
        }
        frostDomainRef.current = payload.frostDomain ?? null;
      }
      if (payload.rudeusSavedClones !== undefined) {
        rudeusSavedClonesRef.current = {
          1: (payload.rudeusSavedClones[1] ?? []).map((p) => ({ ...p })),
          2: (payload.rudeusSavedClones[2] ?? []).map((p) => ({ ...p })),
        };
      }
      rudeusChoiceResolvedRef.current = { 1: false, 2: false };
      rezeMissileArmedRef.current = false;
      mikasaGrappleRef.current = null;
      mikasaAnchorRef.current = null;
      mikasaPendingSurfaceAnchorRef.current = null;
      isMikasaGrappleShotRef.current = false;
      if (payload.rezeBombs !== undefined) {
        rezeBombsRef.current = payload.rezeBombs.map((bm) => ({ ...bm }));
      }
      if (payload.conveyorBelts !== undefined) {
        const sharedBelts = parseSharedConveyorBelts(payload.conveyorBelts);
        if (sharedBelts) celesteBeltsRef.current = sharedBelts;
      }
      const turnStarted =
        payload.match.currentPlayer !== previousPlayer &&
        payload.match.phase !== 'game_over';
      if (turnStarted) {
        celesteCastThisTurnRef.current = false;
        rudeusChoiceResolvedRef.current = {
          ...rudeusChoiceResolvedRef.current,
          [payload.match.currentPlayer]: false,
        };
      }

      const scaleTransitions = computeConveyorScaleTransitions(
        previousBelts,
        celesteBeltsRef.current,
        Array.isArray(payload.conveyorRecharge) ? payload.conveyorRecharge : undefined
      );
      const startedAt = performance.now();
      let playedRechargeSound = false;
      for (const transition of scaleTransitions) {
        celesteBeltAnimsRef.current.set(
          conveyorScaleAnimationKey(transition.owner, transition.beltId),
          {
            beltId: transition.beltId,
            kind: transition.kind,
            fromScale: transition.fromScale,
            toScale: transition.toScale,
            startedAt,
          }
        );
        if (transition.kind === 'restore') playedRechargeSound = true;
      }
      if (playedRechargeSound) {
        soundEngine.playConveyorRecharge();
      }
      celestePreviewRef.current = null;
      celestePlacingRef.current = false;
      celesteEntryImpulseRef.current.clear();
      celesteCueHitIdsRef.current.clear();
      celesteBeltContactsRef.current.clear();
      weaverLinkRef.current = null;
      isWeaverShotRef.current = false;
      weaverShotLinkRef.current = null;
      weaverConnectStartedAtRef.current = null;
      yunRailWarpRef.current = { remainingWarps: 0 };
      yunGhostConductionRef.current = { active: false, ghostedTargetBallId: null };
      ghostPassGroupRef.current = null;
      ghostPassEightRef.current = false;
      shotModeRef.current = 'normal';
      awaitingTurnSyncRef.current = false;

      if (payload.match.phase !== 'game_over' && payload.match.lastFoul !== null && !highlightToEmit?.finish) {
        soundEngine.playFoul();
      }
      if (highlightToEmit) {
        const emitKey = `${highlightGameKeyRef.current}|${getShotSettlementKey(payload.match)}`;
        if (lastEmittedHighlightKeyRef.current !== emitKey) {
          lastEmittedHighlightKeyRef.current = emitKey;
          emitShotHighlight(highlightToEmit);
          soundEngine.playShotHighlight(highlightToEmit);
        }
      }

      if (payload.match.phase === 'ball_in_hand') {
        const cue = ballsRef.current.find((b) => b.id === 0);
        const preferred =
          cue && !cue.pocketed ? { x: cue.x, y: cue.y } : GAME_CONFIG.table.headSpot;
        const safeSpot = findNearestValidSpot(preferred, ballsRef.current, 0);
        ballInHandRef.current = {
          x: safeSpot.x,
          y: safeSpot.y,
          isValid: isValidCueBallPlacement(safeSpot, ballsRef.current),
        };
      } else {
        ballInHandRef.current = null;
      }

      inputControllerRef.current?.resetCharge();
      pushHudSnapshot();
    });

    const unsubRudeusSelect = realtimeRoom.onBroadcast('rudeus_select_cue', (payload) => {
      const cue = ballsRef.current.find((b) => b.id === 0);
      const saved = rudeusSavedClonesRef.current[payload.playerId] ?? [];
      const vanishPoints: Vec2[] = [];
      const choseClone = payload.choseClone === true;
      if (cue && !cue.pocketed && Math.hypot(cue.x - payload.x, cue.y - payload.y) > 4) {
        vanishPoints.push({ x: cue.x, y: cue.y });
      }
      // Choosing a clone keeps the unchosen clones in place. Choosing the original
      // (or receiving a legacy payload without choseClone) clears every clone.
      if (!choseClone) {
        for (const c of saved) {
          if (Math.hypot(c.x - payload.x, c.y - payload.y) > 4) {
            vanishPoints.push(c);
          }
        }
      }
      if (cue && !cue.pocketed) {
        cue.x = payload.x;
        cue.y = payload.y;
        cue.vx = 0;
        cue.vy = 0;
      }
      for (const vp of vanishPoints) {
        particlesRef.current.push(...spawnCloneBurst(vp));
        impactRingsRef.current.push({
          x: vp.x,
          y: vp.y,
          life: 0.3,
          maxLife: 0.3,
          maxRadius: 34,
          color: '#2dd4bf',
        });
      }
      impactRingsRef.current.push({
        x: payload.x,
        y: payload.y,
        life: 0.36,
        maxLife: 0.36,
        maxRadius: 42,
        color: '#5eead4',
      });
      rudeusSavedClonesRef.current = {
        ...rudeusSavedClonesRef.current,
        [payload.playerId]:
          choseClone
            ? (payload.remainingClones ??
                saved.filter(
                  (c) => Math.hypot(c.x - payload.x, c.y - payload.y) > 4
                )).map((p) => ({ ...p }))
            : [],
      };
      rudeusChoiceResolvedRef.current = {
        ...rudeusChoiceResolvedRef.current,
        [payload.playerId]: true,
      };
      soundEngine.playSkillToggle('rudeus', true);
      pushHudSnapshot();
    });

    const unsubSurrender = realtimeRoom.onBroadcast('surrender', (payload) => {
      applySurrender(payload.playerId);
    });

    const unsubSpecReq = realtimeRoom.onBroadcast('spectator_sync_request', (payload) => {
      const sess = onlineRef.current;
      if (!sess || !sess.isHost) return;
      const serializedBalls: SerializedBallState[] = ballsRef.current
        .filter((b) => !b.isClone)
        .map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          pocketed: b.pocketed,
        }));
      void realtimeRoom.broadcast('spectator_sync_state', {
        targetClientId: payload.requesterClientId,
        matchId: sess.matchId,
        ruleMode: matchRef.current.ruleMode ?? sess.ruleMode ?? 'eight_ball',
        characters: {
          1: skillsRef.current[1].characterId,
          2: skillsRef.current[2].characterId,
        },
        names: {
          1: matchRef.current.players[1].name,
          2: matchRef.current.players[2].name,
        },
        balls: serializedBalls,
        match: matchRef.current,
        skills: {
          1: { ...skillsRef.current[1] },
          2: { ...skillsRef.current[2] },
        },
        seats: sess.seats,
        seatSkills: sess.seats ? cloneSeatSkills() : undefined,
        activeSeatByTeam: sess.seats ? { ...activeSeatByTeamRef.current } : undefined,
        frostDomain: frostDomainRef.current,
        rezeBombs: rezeBombsRef.current.map((bm) => ({ ...bm })),
        rudeusSavedClones: {
          1: rudeusSavedClonesRef.current[1].map((p) => ({ ...p })),
          2: rudeusSavedClonesRef.current[2].map((p) => ({ ...p })),
        },
        conveyorBelts: cloneConveyorBelts(celesteBeltsRef.current),
        conveyorPreview: celestePreviewRef.current ? { ...celestePreviewRef.current } : null,
        celesteCastThisTurn: celesteCastThisTurnRef.current,
        weaverLink: cloneWeaverLink(weaverLinkRef.current),
      });
    });

    return () => {
      unsubAim();
      unsubBih();
      unsubShot();
      unsubMikasaAction();
      unsubSettled();
      unsubRudeusSelect();
      unsubSurrender();
      unsubSpecReq();
    };
  }, [onlineSession?.roomCode, onlineSession?.myPlayerId]);

  // Start / restart a clean 8-ball match whenever matchVersion or characters change
  useEffect(() => {
    const loc = localeRef.current;
    const p1Label = playerNames[1].trim() || DEFAULT_PLAYER_NAMES[loc][1];
    const p2Label = playerNames[2].trim() || DEFAULT_PLAYER_NAMES[loc][2];

    ballsRef.current = onlineSession
      ? hydrateBallsFromSerialized(onlineSession.initialBalls, effectiveRuleMode)
      : effectiveRuleMode === 'snooker'
        ? createSnookerRack()
        : createStandardRack();
    matchRef.current = onlineSession?.initialMatch
      ? onlineSession.initialMatch
      : effectiveRuleMode === 'snooker'
        ? createInitialSnookerMatchState(p1Label, p2Label, loc)
        : createInitialMatchState(p1Label, p2Label, loc);
    skillsRef.current = onlineSession?.initialSkills
      ? {
          1: { ...onlineSession.initialSkills[1] },
          2: { ...onlineSession.initialSkills[2] },
        }
      : {
          1: createInitialSkillState(characters[1]),
          2: createInitialSkillState(characters[2]),
        };
    if (onlineSession?.seats) {
      const t1Seat =
        onlineSession.activeSeatByTeam?.[1] ??
        getTeamSeats(1).find((s) => Boolean(onlineSession.seats?.[s])) ??
        '1a';
      const t2Seat =
        onlineSession.activeSeatByTeam?.[2] ??
        getTeamSeats(2).find((s) => Boolean(onlineSession.seats?.[s])) ??
        '2a';
      activeSeatByTeamRef.current = { 1: t1Seat, 2: t2Seat };
      const initSeatSkills: Partial<Record<TeamSeatId, PlayerSkillState>> = {};
      for (const seat of ALL_TEAM_SEATS) {
        const participant = onlineSession.seats[seat];
        if (!participant) continue;
        initSeatSkills[seat] = onlineSession.initialSeatSkills?.[seat]
          ? { ...onlineSession.initialSeatSkills[seat]! }
          : createInitialSkillState(participant.character);
      }
      seatSkillsRef.current = initSeatSkills;
      if (initSeatSkills[t1Seat] && initSeatSkills[t2Seat] && !onlineSession.initialSkills) {
        skillsRef.current = {
          1: { ...initSeatSkills[t1Seat]! },
          2: { ...initSeatSkills[t2Seat]! },
        };
      }
    } else {
      activeSeatByTeamRef.current = { 1: '1a', 2: '2a' };
      seatSkillsRef.current = {};
    }
    ballInHandRef.current = null;
    followThroughRef.current = null;
    particlesRef.current = [];
    impactRingsRef.current = [];
    shakeTimerRef.current = 0;
    shakeAmplitudeRef.current = 0;
    hitstopTimerRef.current = 0;
    hitstopUsedThisShotRef.current = false;
    isLawrenceShotRef.current = false;
    activePocketScaleRef.current = 1;
    lawrenceShockwaveRef.current = { armed: false };
    isYunShotRef.current = false;
    isRudeusShotRef.current = false;
    rudeusSavedClonesRef.current = onlineSession?.initialRudeusSavedClones
      ? {
          1: (onlineSession.initialRudeusSavedClones[1] ?? []).map((p) => ({ ...p })),
          2: (onlineSession.initialRudeusSavedClones[2] ?? []).map((p) => ({ ...p })),
        }
      : { 1: [], 2: [] };
    rudeusChoiceResolvedRef.current = { 1: false, 2: false };
    esdeathSelectedPocketRef.current = null;
    isLayingIceRef.current = false;
    frostDomainRef.current = onlineSession?.initialFrostDomain ?? null;
    meltingFrostRef.current = null;
    ballIceStatesRef.current.clear();
    frostSimTimeRef.current = 0;
    rezeMissileArmedRef.current = false;
    rezeBombsRef.current = onlineSession?.initialRezeBombs
      ? onlineSession.initialRezeBombs.map((bm) => ({ ...bm }))
      : [];
    incinerationsRef.current = [];
    mikasaGrappleRef.current = null;
    mikasaAnchorRef.current = null;
    mikasaPendingSurfaceAnchorRef.current = null;
    isMikasaGrappleShotRef.current = false;
    celesteBeltsRef.current = parseSharedConveyorBelts(onlineSession?.initialConveyorBelts) ?? [];
    celestePreviewRef.current = parseSharedConveyorPreview(
      onlineSession?.initialConveyorPreview ?? null
    );
    celestePlacingRef.current = false;
    celesteCastThisTurnRef.current = onlineSession?.initialCelesteCastThisTurn === true;
    weaverLinkRef.current = parseWeaverLink(onlineSession?.initialWeaverLink ?? null);
    isWeaverShotRef.current = false;
    weaverShotLinkRef.current = null;
    weaverConnectStartedAtRef.current = null;
    weaverThreadBurstsRef.current = [];
    celesteEntryImpulseRef.current.clear();
    celesteCueHitIdsRef.current.clear();
    celesteBeltContactsRef.current.clear();
    celesteBeltAnimsRef.current.clear();
    celesteNextBeltIdRef.current = 1;
    yunRailWarpRef.current = { remainingWarps: 0 };
    yunGhostConductionRef.current = { active: false, ghostedTargetBallId: null };
    isJebsonPrecisionShotRef.current = false;
    ghostPassGroupRef.current = null;
    ghostPassEightRef.current = false;
    shotModeRef.current = 'normal';
    awaitingTurnSyncRef.current = false;
    shotRandRef.current = Math.random;
    telemetryRef.current = createEmptyShotTelemetry();
    const highlightGameKey = `${matchVersion}:${onlineSession?.roomCode ?? 'local'}:${effectiveRuleMode}`;
    highlightGameKeyRef.current = highlightGameKey;
    shotHighlightRef.current = resetShotHighlightTracker(highlightGameKey);
    lastEmittedHighlightKeyRef.current = null;
    skillMarkRef.current = null;
    lastShotSpeedRef.current = 0;
    lastSubStepsRef.current = 0;
    inputControllerRef.current?.resetCharge();
    pushHudSnapshot();
  }, [
    matchVersion,
    effectiveRuleMode,
    characters[1],
    characters[2],
    playerNames[1],
    playerNames[2],
    onlineSession?.roomCode,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = TOTAL_CANVAS_WIDTH * dpr;
    canvas.height = TOTAL_CANVAS_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const commitBallInHandPlacement = (rawPos: Vec2) => {
      if (matchRef.current.phase !== 'ball_in_hand' || !isLocalTurn()) return;
      const clamped = clampToPlayArea(rawPos);
      if (!isValidCueBallPlacement(clamped, ballsRef.current)) {
        ballInHandRef.current = { x: clamped.x, y: clamped.y, isValid: false };
        return;
      }

      const cue = ballsRef.current.find((b) => b.id === 0);
      if (cue) {
        cue.x = clamped.x;
        cue.y = clamped.y;
        cue.vx = 0;
        cue.vy = 0;
        cue.pocketed = false;
        cue.sinkProgress = 0;
        cue.sinkPocketPos = undefined;
      }

      ballInHandRef.current = null;
      const curPlayer = matchRef.current.players[matchRef.current.currentPlayer];
      matchRef.current = {
        ...matchRef.current,
        phase: 'aiming',
        bannerText: TRANSLATIONS[localeRef.current].banners.cueBallPlaced(
          curPlayer.name
        ),
        bannerTone: 'info',
      };

      if (onlineRef.current && onlineRef.current.myPlayerId !== null) {
        void realtimeRoom.broadcast('ball_in_hand_update', {
          playerId: onlineRef.current.myPlayerId,
          x: clamped.x,
          y: clamped.y,
          isValid: true,
          placed: true,
        });
      }

      pushHudSnapshot();
    };
    confirmBihPlacementRef.current = () => {
      const preview = ballInHandRef.current;
      if (!preview || !preview.isValid) return;
      commitBallInHandPlacement(preview);
    };

    const controller = new BilliardsInputController(
      canvas,
      {
        getCueBallPosition: () => {
          const cue = ballsRef.current.find((b) => b.id === 0);
          return cue && !cue.pocketed ? { x: cue.x, y: cue.y } : null;
        },
        canShoot: () => {
          if (matchRef.current.phase !== 'aiming' || !isLocalTurn()) return false;
          if (celestePlacingRef.current) return false;
          const cur = matchRef.current.currentPlayer;
          // Block aiming/shooting while Rudeus himself is choosing which of the 3 cue balls becomes the main cue ball
          if (isRudeusChoicePendingForCurrentTurn()) {
            return false;
          }
          const curSkill = skillsRef.current[cur];
          // Block aiming/shooting while Esdeath is armed until a pocket to seal is chosen
          if (
            curSkill.characterId === 'esdeath' &&
            curSkill.isArmed &&
            esdeathSelectedPocketRef.current === null
          ) {
            return false;
          }
          // Weaver may only shoot after both linked balls have been selected.
          if (
            curSkill.characterId === 'weaver' &&
            curSkill.isArmed &&
            !isCompleteWeaverLink(weaverLinkRef.current)
          ) {
            return false;
          }
          return true;
        },
        isBallInHand: () =>
          matchRef.current.phase === 'ball_in_hand' && isLocalTurn(),
        onTableTap: (pt) => {
          if (matchRef.current.phase !== 'aiming' || !isLocalTurn()) return false;
          const cur = matchRef.current.currentPlayer;

          // Rudeus Next-Turn Cue Ball Selection (only Rudeus himself, never a teammate in 2v2 / 1v2)
          if (isRudeusChoicePendingForCurrentTurn()) {
            const savedClones = rudeusSavedClonesRef.current[cur];
            const cue = ballsRef.current.find((b) => b.id === 0);
            const candidates: Array<{
              x: number;
              y: number;
              isMain: boolean;
              cloneIndex?: number;
            }> = [];
            if (cue && !cue.pocketed) {
              candidates.push({ x: cue.x, y: cue.y, isMain: true });
            }
            savedClones.forEach((c, cloneIndex) => {
              candidates.push({ x: c.x, y: c.y, isMain: false, cloneIndex });
            });

            let chosen: (typeof candidates)[number] | null = null;
            let bestDist = 48; // Generous ≥44px touch radius
            for (const cand of candidates) {
              const d = Math.hypot(pt.x - cand.x, pt.y - cand.y);
              if (d <= bestDist) {
                bestDist = d;
                chosen = cand;
              }
            }

            if (chosen && cue && !cue.pocketed) {
              // Ensure chosen spot doesn't overlap any object ball moved during opponent's turn
              const minD = GAME_CONFIG.physics.ballRadius * 2;
              const overlaps =
                !chosen.isMain &&
                ballsRef.current.some(
                  (other) =>
                    other.id > 0 &&
                    !other.pocketed &&
                    Math.hypot(chosen!.x - other.x, chosen!.y - other.y) < minD - 0.1
                );
              const finalPos = overlaps
                ? findNearestValidSpot({ x: chosen.x, y: chosen.y }, ballsRef.current, 0)
                : { x: chosen.x, y: chosen.y };
              const selection = resolveRudeusCueSelection(
                { x: cue.x, y: cue.y },
                savedClones,
                chosen.isMain
                  ? { kind: 'main' }
                  : { kind: 'clone', index: chosen.cloneIndex ?? -1 }
              );
              if (!selection) return true;

              // Choosing a clone removes only the old cue ball; other clones stay put.
              for (const vp of selection.vanished) {
                particlesRef.current.push(...spawnCloneBurst(vp));
                impactRingsRef.current.push({
                  x: vp.x,
                  y: vp.y,
                  life: 0.3,
                  maxLife: 0.3,
                  maxRadius: 34,
                  color: '#2dd4bf',
                });
              }

              cue.x = finalPos.x;
              cue.y = finalPos.y;
              cue.vx = 0;
              cue.vy = 0;
              impactRingsRef.current.push({
                x: finalPos.x,
                y: finalPos.y,
                life: 0.38,
                maxLife: 0.38,
                maxRadius: 44,
                color: '#5eead4',
              });
              rudeusSavedClonesRef.current = {
                ...rudeusSavedClonesRef.current,
                [cur]: selection.remainingClones,
              };
              rudeusChoiceResolvedRef.current = {
                ...rudeusChoiceResolvedRef.current,
                [cur]: true,
              };
              const b = TRANSLATIONS[localeRef.current].banners;
              matchRef.current = {
                ...matchRef.current,
                bannerText: b.rudeusCueSelected(matchRef.current.players[cur].name, !chosen.isMain),
                bannerTone: 'info',
              };
              soundEngine.playSkillToggle('rudeus', true);
              if (onlineRef.current) {
                void realtimeRoom.broadcast('rudeus_select_cue', {
                  playerId: cur,
                  x: finalPos.x,
                  y: finalPos.y,
                  choseClone: !chosen.isMain,
                  remainingClones: selection.remainingClones,
                });
              }
              pushHudSnapshot();
            }
            // Consume tap while choosing so dragging/aiming never misfires
            return true;
          }

          const curSkill = skillsRef.current[cur];
          if (
            curSkill.characterId === 'weaver' &&
            curSkill.isArmed &&
            weaverLinkRef.current &&
            getWeaverPickStage(weaverLinkRef.current) !== null
          ) {
            let pickedId: number | null = null;
            let bestDist = 48;
            for (const ball of ballsRef.current) {
              if (!isWeaverLinkBall(ball)) continue;
              const d = Math.hypot(pt.x - ball.x, pt.y - ball.y);
              if (d <= bestDist) {
                bestDist = d;
                pickedId = ball.id;
              }
            }
            if (pickedId !== null) {
              const currentLink = weaverLinkRef.current;
              const nextLink = addWeaverSelection(
                currentLink,
                pickedId,
                ballsRef.current
              );
              if (nextLink !== currentLink) {
                weaverLinkRef.current = nextLink;
                const stageAfter = getWeaverPickStage(nextLink);
                const b = TRANSLATIONS[localeRef.current].banners;
                matchRef.current = {
                  ...matchRef.current,
                  bannerText:
                    stageAfter === 'second'
                      ? b.weaverSecondPick
                      : isCompleteWeaverLink(nextLink)
                        ? b.weaverLinked(
                            matchRef.current.players[cur].name,
                            nextLink.firstBallId,
                            nextLink.secondBallId
                          )
                        : b.weaverFirstPick,
                  bannerTone: stageAfter === 'second' ? 'info' : 'success',
                };
                const pickedBall = ballsRef.current.find((ball) => ball.id === pickedId);
                // The first pick gets a small confirmation ripple; the second pick uses the
                // dedicated silk-thread extension instead of layering a heavier generic ring.
                if (pickedBall && !isCompleteWeaverLink(nextLink)) {
                  impactRingsRef.current.push({
                    x: pickedBall.x,
                    y: pickedBall.y,
                    life: 0.24,
                    maxLife: 0.24,
                    maxRadius: 33,
                    color: '#f5c451',
                  });
                }
                if (isCompleteWeaverLink(nextLink)) {
                  startWeaverConnectionFx();
                } else {
                  soundEngine.playSkillToggle('weaver', true);
                }
                broadcastAimNow();
                pushHudSnapshot();
              }
            }
            // While choosing, consume every table tap so a click cannot start aiming or charging.
            return true;
          }

          if (curSkill.characterId !== 'esdeath' || !curSkill.isArmed) return false;

          // Generous touch hit radius (54px logical >= 44x44px on mobile) around each of the 6 pockets
          let closestPocketId: number | null = null;
          let bestDist = 54;
          for (const pocket of TABLE_GEOMETRY.pockets) {
            const d = Math.hypot(pt.x - pocket.x, pt.y - pocket.y);
            if (d <= bestDist) {
              bestDist = d;
              closestPocketId = pocket.id;
            }
          }

          if (closestPocketId !== null) {
            esdeathSelectedPocketRef.current = closestPocketId;
            soundEngine.playSkillToggle('esdeath', true);
            if (onlineRef.current) {
              void realtimeRoom.broadcast('aim_update', getAimWirePayload(cur));
            }
            pushHudSnapshot();
            return true;
          }

          // While no pocket has been picked yet, consume stray taps so aiming/shooting stays locked
          return esdeathSelectedPocketRef.current === null;
        },
        onSurfaceTap: () => onSurfaceTapRef.current?.(),
        isPlacingConveyor: () => celestePlacingRef.current,
        onConveyorHover: updateCelestePreview,
        onConveyorConfirm: confirmCelesteAt,
        onConveyorCancel: cancelCelestePlacement,
        onConveyorRotate: rotateCelestePreview,
        onBallInHandHover: (rawPos) => {
          if (matchRef.current.phase !== 'ball_in_hand' || !isLocalTurn()) return;
          const clamped = clampToPlayArea(rawPos);
          const isValid = isValidCueBallPlacement(clamped, ballsRef.current);
          ballInHandRef.current = { x: clamped.x, y: clamped.y, isValid };

          if (onlineRef.current && onlineRef.current.myPlayerId !== null) {
            const now = performance.now();
            if (now - lastBihBroadcastRef.current >= AIM_THROTTLE_MS) {
              lastBihBroadcastRef.current = now;
              void realtimeRoom.broadcast('ball_in_hand_update', {
                playerId: onlineRef.current.myPlayerId,
                x: clamped.x,
                y: clamped.y,
                isValid,
                placed: false,
              });
            }
          }
        },
        onBallInHandPlace: commitBallInHandPlacement,
        onAimChange: (nextAim) => {
          if (!isLocalTurn()) return;
          const prevCharging = aimRef.current.isCharging;
          aimRef.current = nextAim;

          if (onlineRef.current && matchRef.current.phase === 'aiming') {
            const now = performance.now();
            const forceSend = prevCharging !== nextAim.isCharging;
            if (forceSend || now - lastAimBroadcastRef.current >= AIM_THROTTLE_MS) {
              lastAimBroadcastRef.current = now;
              const cur = matchRef.current.currentPlayer;
              void realtimeRoom.broadcast('aim_update', getAimWirePayload(cur));
            }
          }
          pushHudSnapshot();
        },
        onShoot: (angleRad, normalizedPower) => {
          if (matchRef.current.phase !== 'aiming' || !isLocalTurn()) return;

          const shooterId = matchRef.current.currentPlayer;
          const activeSkill = skillsRef.current[shooterId];
          const execParams = computeShotExecutionParams(
            activeSkill,
            angleRad,
            normalizedPower
          );
          const cueBall = ballsRef.current.find((b) => b.id === 0);
          const cushionSeed = (Math.random() * 0xffffffff) >>> 0;
          const iceSeed =
            execParams.triggeredSkill === 'esdeath'
              ? (Math.random() * 0xffffffff) >>> 0
              : undefined;
          const chosenPocketId =
            execParams.triggeredSkill === 'esdeath'
              ? esdeathSelectedPocketRef.current
              : null;
          const activeShotMode = shotModeRef.current;
          const modeParams = computeShotModeParams(normalizedPower, activeShotMode);
          const wire = toWireShotMode(activeShotMode);
          const sharedBelts = cloneConveyorBelts(celesteBeltsRef.current);
          const plantedMikasaAnchor =
            execParams.triggeredSkill === 'mikasa' && mikasaAnchorRef.current
              ? {
                  anchorPoint: mikasaAnchorRef.current.anchorPoint,
                  stopPoint: mikasaAnchorRef.current.stopPoint,
                }
              : null;
          const weaverLinkForShot =
            execParams.triggeredSkill === 'weaver'
              ? cloneWeaverLink(weaverLinkRef.current)
              : null;

          // Broadcast exact pre-computed shot parameters before local physics ticks
          if (onlineRef.current && cueBall) {
            void realtimeRoom.broadcast('shot_execute', {
              playerId: shooterId,
              finalAngle: execParams.angleRad,
              power: normalizedPower,
              powerMultiplier: execParams.powerMultiplier,
              skillTriggered: execParams.triggeredSkill,
              appliedDeviationDeg: execParams.appliedDeviationDeg,
              cueBallPos: { x: cueBall.x, y: cueBall.y },
              cushionSeed,
              shotMode: wire.shotMode,
              curveDirection: wire.curveDirection,
              jumpVz: modeParams.jumpVz,
              curveAccel: modeParams.curveAccel,
              sealedPocketId: chosenPocketId,
              iceSeed,
              mikasaAnchor: plantedMikasaAnchor,
              conveyorBelts: sharedBelts,
              weaverLink: weaverLinkForShot,
            });
          }

          executeShotLocally({
            shooterId,
            finalAngle: execParams.angleRad,
            power: normalizedPower,
            powerMultiplier: execParams.powerMultiplier,
            skillTriggered: execParams.triggeredSkill,
            appliedDeviationDeg: execParams.appliedDeviationDeg,
            cushionSeed,
            shotMode: activeShotMode,
            jumpVz: modeParams.jumpVz,
            curveAccel: modeParams.curveAccel,
            sealedPocketId: chosenPocketId,
            iceSeed,
            mikasaAnchor: plantedMikasaAnchor,
            conveyorBelts: sharedBelts,
            weaverLink: weaverLinkForShot,
          });
        },
      },
      cueSensitivityRef.current,
      touchModeRef.current
    );
    inputControllerRef.current = controller;
    if (powerSliderApiRef) {
      powerSliderApiRef.current = {
        setPower: (p, charging) => controller.setExternalPower(p, charging),
        release: () => controller.releaseExternalPower(),
        cancel: () => controller.resetCharge(),
        toggleFineAim: () => controller.togglePrecisionMode(),
      };
    }

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    const fixedDt = GAME_CONFIG.physics.fixedDt;

    const updateBihConfirmButton = () => {
      const button = bihConfirmButtonRef.current;
      if (!button) return;
      const preview = ballInHandRef.current;
      const visible =
        touchModeRef.current &&
        matchRef.current.phase === 'ball_in_hand' &&
        isLocalTurn() &&
        preview !== null &&
        preview.isValid;
      if (!visible) {
        if (button.style.display !== 'none') button.style.display = 'none';
        return;
      }

      const host = canvas.parentElement;
      if (!host) return;
      const canvasRect = canvas.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      const scaleX = canvasRect.width / TOTAL_CANVAS_WIDTH;
      const scaleY = canvasRect.height / TOTAL_CANVAS_HEIGHT;
      const offsetX = canvasRect.left - hostRect.left;
      const offsetY = canvasRect.top - hostRect.top;
      const rail = GAME_CONFIG.table.railWidth;
      const radius = GAME_CONFIG.physics.ballRadius;

      // Use table-space coordinates so the confirm control tracks the ghost ball
      // even when the canvas is letterboxed or the screen rotates.
      const ballX = offsetX + (preview.x + rail) * scaleX;
      const ballY = offsetY + (preview.y + rail) * scaleY;
      const ballRadiusPx = radius * Math.min(scaleX, scaleY);

      button.style.display = 'flex';
      const buttonWidth = button.offsetWidth;
      const buttonHeight = button.offsetHeight;
      const pad = 8;
      const gap = 12;
      const canvasBottom = offsetY + canvasRect.height;

      // Prefer directly below the ghost ball; flip above when the bottom edge is tight.
      let top = ballY + ballRadiusPx + gap;
      if (top + buttonHeight > canvasBottom - pad) {
        top = ballY - ballRadiusPx - gap - buttonHeight;
      }
      top = Math.max(
        offsetY + pad,
        Math.min(top, canvasBottom - buttonHeight - pad)
      );

      let left = ballX - buttonWidth / 2;
      const minLeft = offsetX + rail * scaleX + pad;
      const maxLeft = offsetX + canvasRect.width - rail * scaleX - buttonWidth - pad;
      if (maxLeft >= minLeft) {
        left = Math.max(minLeft, Math.min(left, maxLeft));
      } else {
        left = Math.max(
          offsetX + pad,
          Math.min(left, offsetX + canvasRect.width - buttonWidth - pad)
        );
      }

      button.style.left = `${left}px`;
      button.style.top = `${top}px`;
    };

    const tick = (now: number) => {
      const frameDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      controller.update(frameDt);

      if (celesteBeltAnimsRef.current.size > 0) {
        const nowMs = performance.now();
        for (const [animationKey, anim] of celesteBeltAnimsRef.current) {
          const totalMs =
            anim.kind === 'restore' ? CONVEYOR_RESTORE_TOTAL_MS : CONVEYOR_SHRINK_TOTAL_MS;
          if (
            nowMs - anim.startedAt >= totalMs ||
            !celesteBeltsRef.current.some(
              (belt) =>
                conveyorScaleAnimationKey(belt.owner, belt.id) === animationKey &&
                belt.sizeScale === anim.toScale
            )
          ) {
            celesteBeltAnimsRef.current.delete(animationKey);
          }
        }
      }

      pollGuideAudition(
        ballsRef.current,
        celesteBeltsRef.current,
        celesteCueHitIdsRef.current,
        matchRef.current.phase === 'shooting'
      );

      // Advance cue follow-through lunge animation
      if (followThroughRef.current) {
        followThroughRef.current.progress += frameDt / 0.13;
        if (followThroughRef.current.progress >= 1) {
          followThroughRef.current = null;
        }
      }

      // Update VFX burst particles
      if (particlesRef.current.length > 0) {
        const nextParticles: BurstParticle[] = [];
        for (const p of particlesRef.current) {
          p.life -= frameDt;
          if (p.life > 0) {
            p.x += p.vx * frameDt;
            p.y += p.vy * frameDt;
            p.vx *= Math.exp(-4.5 * frameDt);
            p.vy *= Math.exp(-4.5 * frameDt);
            nextParticles.push(p);
          }
        }
        particlesRef.current = nextParticles;
      }

      // Advance Vera's local light-travel threads (consumed links become short bursts).
      if (weaverThreadBurstsRef.current.length > 0) {
        const nextBursts: WeaverThreadBurst[] = [];
        for (const burst of weaverThreadBurstsRef.current) {
          burst.life -= frameDt;
          if (burst.life > 0) nextBursts.push(burst);
        }
        weaverThreadBurstsRef.current = nextBursts;
      }

      // Advance Esdeath Frost Domain 300ms melt fade-out animation
      if (meltingFrostRef.current) {
        meltingFrostRef.current.life -= frameDt;
        if (meltingFrostRef.current.life <= 0) {
          meltingFrostRef.current = null;
        }
      }

      // Advance Mikasa's planted anchor rope shoot-out animation
      if (mikasaAnchorRef.current && mikasaAnchorRef.current.plantProgress < 1) {
        mikasaAnchorRef.current.plantProgress = Math.min(
          1,
          mikasaAnchorRef.current.plantProgress +
            frameDt / Math.max(0.02, GAME_CONFIG.skills.mikasa.hookFireDuration)
        );
      }

      // Advance active incineration (burning-to-ash) animations
      if (incinerationsRef.current.length > 0) {
        const aliveBurns: IncinerationEffect[] = [];
        for (const fx of incinerationsRef.current) {
          fx.life -= frameDt;
          if (fx.life > 0) {
            aliveBurns.push(fx);
          }
        }
        incinerationsRef.current = aliveBurns;
      }

      // Update collision impact shockwave rings
      if (impactRingsRef.current.length > 0) {
        const nextRings: ImpactFlashRing[] = [];
        for (const ring of impactRingsRef.current) {
          ring.life -= frameDt;
          if (ring.life > 0) nextRings.push(ring);
        }
        impactRingsRef.current = nextRings;
      }

      // Update damped screen shake
      let shakeOffset: Vec2 = { x: 0, y: 0 };
      if (shakeTimerRef.current > 0) {
        shakeTimerRef.current = Math.max(0, shakeTimerRef.current - frameDt);
        const progress =
          shakeDurationRef.current > 0
            ? shakeTimerRef.current / shakeDurationRef.current
            : 0;
        const amp = shakeAmplitudeRef.current * progress * progress;
        shakeOffset = {
          x: (Math.random() * 2 - 1) * amp,
          y: (Math.random() * 2 - 1) * amp,
        };
      }

      // Brief tactile hitstop freeze-frame on explosive high-speed first impact
      const isHitstopped = hitstopTimerRef.current > 0;
      if (isHitstopped) {
        hitstopTimerRef.current = Math.max(0, hitstopTimerRef.current - frameDt);
      }

      if (!isHitstopped) {
        accumulator += frameDt;
      }
      let maxSubStepsThisFrame = 0;
      let maxBallImpact = 0;
      let strongestImpactPoint: Vec2 | null = null;
      let maxCushionImpact = 0;
      let shockwavePointThisFrame: Vec2 | null = null;
      let railWarpThisFrame: RailWarpEvent | null = null;
      let maxIceBarrierImpact = 0;
      const iceBarrierHitPts: Vec2[] = [];
      const iceSlipPts: Vec2[] = [];
      let rezeMissileDetonationThisFrame: RezeMissileDetonationEvent | null = null;
      const rezeBombTriggersThisFrame: RezeBombTriggerEvent[] = [];
      let weaverLinkTriggerThisFrame: WeaverLinkTriggerEvent | null = null;
      const pocketedThisFrame: number[] = [];

      const activeCushionDeviation = isJebsonPrecisionShotRef.current
        ? 0
        : GAME_CONFIG.physics.normalCushionDeviationDeg;
      const activeGhostGroup = ghostPassGroupRef.current;
      const activeGhostEight = ghostPassEightRef.current;
      const frostOwnerPid: PlayerId | null = frostDomainRef.current?.active
        ? frostDomainRef.current.owner === 'p1'
          ? 1
          : 2
        : null;
      const frostCtx: FrostPhysicsContext | undefined = frostDomainRef.current?.active
        ? {
            domain: frostDomainRef.current,
            isLayingIce: isLayingIceRef.current,
            // Esdeath is immune to her own ice path during both the casting shot and her streak turns
            applyIcePhysics: matchRef.current.currentPlayer !== frostOwnerPid,
            simTime: frostSimTimeRef.current,
            ballIceStates: ballIceStatesRef.current,
          }
        : undefined;

      const rezeCtx: RezePhysicsContext | undefined =
        rezeMissileArmedRef.current || rezeBombsRef.current.length > 0
          ? {
              missileArmed: rezeMissileArmedRef.current,
              bombs: rezeBombsRef.current,
              isOwnersBall: (ball, owner) => {
                const ownerGroup = matchRef.current.players[owner].group;
                return isRezeBombBurnBall({
                  ruleMode: ruleModeRef.current,
                  currentPlayer: matchRef.current.currentPlayer,
                  owner,
                  ownerGroup,
                  remainingOwnGroupCount: ownerGroup
                    ? getRemainingBallsForGroup(ballsRef.current, ownerGroup).length
                    : 0,
                  ball,
                });
              },
            }
          : undefined;

      while (!isHitstopped && accumulator >= fixedDt) {
        if (mikasaGrappleRef.current?.active) {
          // ponytail: Mikasa's custom grapple stepper does not run conveyor forces;
          // feed belts into stepMikasaGrapple too if that specific matchup needs it.
          const gRes = stepMikasaGrapple(
            ballsRef.current,
            mikasaGrappleRef.current,
            fixedDt,
            telemetryRef.current,
            undefined,
            frostDomainRef.current?.active && matchRef.current.currentPlayer !== frostOwnerPid
              ? getFrostSealedPocketIds(frostDomainRef.current)
              : []
          );
          if (gRes.latchedThisStep) {
            const ap = mikasaGrappleRef.current.anchorPoint;
            impactRingsRef.current.push({
              x: ap.x,
              y: ap.y,
              life: 0.24,
              maxLife: 0.24,
              maxRadius: 34,
              color: '#4ade80',
            });
            particlesRef.current.push(...spawnIceSparks(ap, 8));
          }
          if (gRes.maxBallImpact > maxBallImpact) {
            maxBallImpact = gRes.maxBallImpact;
          }
          if (gRes.newlyPocketedIds.length > 0) {
            pocketedThisFrame.push(...gRes.newlyPocketedIds);
          }
          if (gRes.finished) {
            const cueLand = ballsRef.current.find((b) => b.id === 0);
            if (cueLand && !cueLand.pocketed) {
              impactRingsRef.current.push({
                x: cueLand.x,
                y: cueLand.y,
                life: 0.24,
                maxLife: 0.24,
                maxRadius: 32,
                color: '#e2e8f0',
              });
            }
            mikasaGrappleRef.current = null;
          }
          accumulator -= fixedDt;
          continue;
        }

        const stepRes = stepPhysics(
          ballsRef.current,
          fixedDt,
          telemetryRef.current,
          undefined,
          activeCushionDeviation,
          shotRandRef.current,
          activeGhostGroup,
          activeGhostEight,
          lawrenceShockwaveRef.current,
          yunRailWarpRef.current,
          yunGhostConductionRef.current,
          frostCtx,
          rezeCtx,
          activePocketScaleRef.current,
          matchRef.current.phase === 'shooting' && celesteBeltsRef.current.length > 0
            ? {
                belts: celesteBeltsRef.current,
                entryImpulseGranted: celesteEntryImpulseRef.current,
                cueHitBallIds: celesteCueHitIdsRef.current,
                beltContactBallIds: celesteBeltContactsRef.current,
              }
            : undefined,
          matchRef.current.phase === 'shooting' &&
          isWeaverShotRef.current &&
          isCompleteWeaverLink(weaverLinkRef.current)
            ? { link: cloneWeaverLink(weaverLinkRef.current) }
            : undefined
        );
        if (frostCtx) {
          frostSimTimeRef.current = frostCtx.simTime;
        }
        if (rezeCtx) {
          rezeMissileArmedRef.current = rezeCtx.missileArmed;
        }
        if (stepRes.subStepsUsed > maxSubStepsThisFrame) {
          maxSubStepsThisFrame = stepRes.subStepsUsed;
        }
        if (stepRes.shockwavePoint) {
          shockwavePointThisFrame = stepRes.shockwavePoint;
        }
        if (stepRes.railWarpEvent) {
          railWarpThisFrame = stepRes.railWarpEvent;
        }
        if (stepRes.rezeMissileDetonation) {
          rezeMissileDetonationThisFrame = stepRes.rezeMissileDetonation;
        }
        if (stepRes.rezeBombTriggers) {
          rezeBombTriggersThisFrame.push(...stepRes.rezeBombTriggers);
        }
        if (stepRes.weaverLinkTrigger) {
          // Consume the local link in the same physics step so it can never fire twice.
          // Keep weaverShotLinkRef until settlement for Vera's linked-first-contact rule.
          weaverLinkRef.current = null;
          weaverConnectStartedAtRef.current = null;
          weaverLinkTriggerThisFrame = stepRes.weaverLinkTrigger;
        }
        if (stepRes.iceBarrierHits) {
          for (const ih of stepRes.iceBarrierHits) {
            if (ih.impactSpeed > maxIceBarrierImpact) maxIceBarrierImpact = ih.impactSpeed;
            iceBarrierHitPts.push(ih.point);
          }
        }
        if (stepRes.iceSlipEvents) {
          for (const sl of stepRes.iceSlipEvents) {
            iceSlipPts.push(sl.point);
          }
        }
        for (const bc of stepRes.ballCollisions) {
          if (bc.impactSpeed > maxBallImpact) {
            maxBallImpact = bc.impactSpeed;
            strongestImpactPoint = bc.point;
          }
          // Mikasa Option B: normal shot with planted rail anchor -> upon hitting the FIRST object ball,
          // snap cue ball along the felt surface straight toward the anchor, knocking aside path balls!
          if (
            mikasaPendingSurfaceAnchorRef.current &&
            ((bc.ballAId === 0 && bc.ballBId > 0) || (bc.ballBId === 0 && bc.ballAId > 0))
          ) {
            const cueNow = ballsRef.current.find((b) => b.id === 0);
            if (cueNow && !cueNow.pocketed) {
              const firstHitId = bc.ballAId === 0 ? bc.ballBId : bc.ballAId;
              const pending = mikasaPendingSurfaceAnchorRef.current;
              mikasaPendingSurfaceAnchorRef.current = null;
              const dx = pending.stopPoint.x - cueNow.x;
              const dy = pending.stopPoint.y - cueNow.y;
              const dist = Math.max(1, Math.hypot(dx, dy));
              mikasaGrappleRef.current = {
                active: true,
                mode: 'surface',
                phase: 'reeling',
                cableProgress: 1,
                anchorPoint: pending.anchorPoint,
                stopPoint: pending.stopPoint,
                dir: { x: dx / dist, y: dy / dist },
                reelSpeed: 1360,
                triggerBallId: firstHitId,
                triggerGraceTimer: 0.04,
                draggedBallIds: [],
              };
              soundEngine.playGrappleZip();
            }
          }
        }
        for (const cc of stepRes.cushionCollisions) {
          if (cc.impactSpeed > maxCushionImpact) maxCushionImpact = cc.impactSpeed;
        }
        if (stepRes.newlyPocketedIds.length > 0) {
          pocketedThisFrame.push(...stepRes.newlyPocketedIds);
        }
        accumulator -= fixedDt;
      }

      // Lawrence First-Contact Shockwave VFX + heavy impact feedback (fires identically on both online peers)
      if (shockwavePointThisFrame) {
        const swDur = GAME_CONFIG.skills.lawrence.shockwaveVisualDuration;
        impactRingsRef.current.push({
          x: shockwavePointThisFrame.x,
          y: shockwavePointThisFrame.y,
          life: swDur,
          maxLife: swDur,
          maxRadius: GAME_CONFIG.skills.lawrence.shockwaveRadius,
          color: '#f97316',
          isShockwave: true,
        });
        particlesRef.current.push(
          ...spawnLawrenceBurst(shockwavePointThisFrame, aimRef.current.angle)
        );
        shakeDurationRef.current = 0.28;
        shakeTimerRef.current = 0.28;
        shakeAmplitudeRef.current = Math.max(
          shakeAmplitudeRef.current,
          GAME_CONFIG.skills.lawrence.screenShakeIntensity * 1.15
        );
        soundEngine.playBallCollision(2200);
      }

      // Yun Rail Warp VFX: synchronized violet portal rifts at entry & exit rails
      if (railWarpThisFrame) {
        const portalDur = GAME_CONFIG.skills.yun.warpPortalVisualDuration;
        impactRingsRef.current.push(
          {
            x: railWarpThisFrame.entryPortal.x,
            y: railWarpThisFrame.entryPortal.y,
            life: portalDur,
            maxLife: portalDur,
            maxRadius: 48,
            color: '#c084fc',
            isPortal: true,
          },
          {
            x: railWarpThisFrame.exitPortal.x,
            y: railWarpThisFrame.exitPortal.y,
            life: portalDur,
            maxLife: portalDur,
            maxRadius: 48,
            color: '#e879f9',
            isPortal: true,
          }
        );
        particlesRef.current.push(
          ...spawnPortalBurst(railWarpThisFrame.entryPortal),
          ...spawnPortalBurst(railWarpThisFrame.exitPortal)
        );
        soundEngine.playSkillToggle('yun', true);
      }

      // Reze Bomb Missile Detonation VFX: burning-to-ash ball animation (if incinerated) + massive explosion rings + sparks + heavy shake
      if (rezeMissileDetonationThisFrame) {
        const pt = rezeMissileDetonationThisFrame.point;
        if (rezeMissileDetonationThisFrame.incineratedBallId !== null) {
          const burnedBall = ballsRef.current.find(
            (b) => b.id === rezeMissileDetonationThisFrame!.incineratedBallId
          );
          const burnDur = GAME_CONFIG.skills.reze.incinerationAnimDuration;
          incinerationsRef.current.push({
            ballId: rezeMissileDetonationThisFrame.incineratedBallId,
            group: burnedBall?.group ?? 'solid',
            x: pt.x,
            y: pt.y,
            life: burnDur,
            maxLife: burnDur,
          });
        }
        impactRingsRef.current.push(
          {
            x: pt.x,
            y: pt.y,
            life: 0.48,
            maxLife: 0.48,
            maxRadius: GAME_CONFIG.skills.reze.missileShockwaveRadius,
            color: '#f43f5e',
            isShockwave: true,
          },
          {
            x: pt.x,
            y: pt.y,
            life: 0.28,
            maxLife: 0.28,
            maxRadius: GAME_CONFIG.skills.reze.missileShockwaveRadius * 0.55,
            color: '#fde047',
            isShockwave: true,
          }
        );
        particlesRef.current.push(...spawnRezeExplosion(pt, true));
        shakeDurationRef.current = 0.36;
        shakeTimerRef.current = 0.36;
        shakeAmplitudeRef.current = Math.max(
          shakeAmplitudeRef.current,
          GAME_CONFIG.skills.reze.missileScreenShake
        );
        soundEngine.playExplosion('large');
      }

      // Reze Passive Table Bomb trigger VFX
      for (const trig of rezeBombTriggersThisFrame) {
        if (trig.kind === 'boost') {
          impactRingsRef.current.push({
            x: trig.point.x,
            y: trig.point.y,
            life: 0.26,
            maxLife: 0.26,
            maxRadius: 56,
            color: '#fde047',
            isShockwave: true,
          });
          particlesRef.current.push(...spawnRezeExplosion(trig.point, false));
          soundEngine.playExplosion('boost');
        } else {
          const burnedBall = ballsRef.current.find((b) => b.id === trig.ballId);
          const burnDur = GAME_CONFIG.skills.reze.incinerationAnimDuration;
          incinerationsRef.current.push({
            ballId: trig.ballId,
            group: burnedBall?.group ?? 'solid',
            x: burnedBall?.x ?? trig.point.x,
            y: burnedBall?.y ?? trig.point.y,
            life: burnDur,
            maxLife: burnDur,
          });
          impactRingsRef.current.push({
            x: trig.point.x,
            y: trig.point.y,
            life: 0.32,
            maxLife: 0.32,
            maxRadius: 68,
            color: '#f43f5e',
            isShockwave: true,
          });
          particlesRef.current.push(...spawnRezeExplosion(trig.point, false));
          soundEngine.playExplosion('small');
        }
      }

      if (weaverLinkTriggerThisFrame) {
        const { hitBallId, otherBallId } = weaverLinkTriggerThisFrame;
        weaverThreadBurstsRef.current.push({
          hitBallId,
          otherBallId,
          life: WEAVER_THREAD_BURST_SEC,
          maxLife: WEAVER_THREAD_BURST_SEC,
        });
        soundEngine.playWeaverResonance();
      }

      if (maxBallImpact > 0) {
        soundEngine.playBallCollision(maxBallImpact);

        if (strongestImpactPoint && maxBallImpact >= 420) {
          const normHit = Math.min(1, (maxBallImpact - 420) / 1100);
          impactRingsRef.current.push({
            x: strongestImpactPoint.x,
            y: strongestImpactPoint.y,
            life: 0.16,
            maxLife: 0.16,
            maxRadius: 22 + normHit * 24,
            color: maxBallImpact >= 1050 ? '#fde047' : 'rgba(255, 255, 255, 0.9)',
          });

          if (maxBallImpact >= 650) {
            const hitShakeAmp = 2.0 + normHit * 4.2;
            if (
              hitShakeAmp >= shakeAmplitudeRef.current * 0.6 ||
              shakeTimerRef.current <= 0
            ) {
              shakeDurationRef.current = 0.16;
              shakeTimerRef.current = 0.16;
              shakeAmplitudeRef.current = hitShakeAmp;
            }
          }

          if (maxBallImpact >= 880) {
            particlesRef.current.push(
              ...spawnImpactSparks(strongestImpactPoint, normHit)
            );
          }

          if (maxBallImpact >= 1150 && !hitstopUsedThisShotRef.current) {
            hitstopUsedThisShotRef.current = true;
            hitstopTimerRef.current = 0.026;
          }
        }
      }
      if (maxIceBarrierImpact > 0) {
        soundEngine.playIceCrack(maxIceBarrierImpact);
        for (const pt of iceBarrierHitPts) {
          particlesRef.current.push(...spawnIceSparks(pt, 12));
          impactRingsRef.current.push({
            x: pt.x,
            y: pt.y,
            life: 0.22,
            maxLife: 0.22,
            maxRadius: 28,
            color: '#7dd3fc',
          });
        }
      }
      if (iceSlipPts.length > 0) {
        soundEngine.playIceSlip();
        for (const pt of iceSlipPts) {
          particlesRef.current.push(...spawnIceSparks(pt, 8));
        }
      }
      if (maxCushionImpact > 0 && maxIceBarrierImpact === 0) {
        soundEngine.playCushionBounce(maxCushionImpact);
      }
      for (const id of pocketedThisFrame) {
        soundEngine.playPocketDrop(id === 0);
      }

      if (maxSubStepsThisFrame > 0) {
        lastSubStepsRef.current = maxSubStepsThisFrame;
      }

      // Emit pressurized ODM gas puffs & crimson scarf streaks while Mikasa is reeling to the rail
      if (
        mikasaGrappleRef.current?.active &&
        mikasaGrappleRef.current.phase === 'reeling' &&
        matchRef.current.phase === 'shooting'
      ) {
        const movingCue = ballsRef.current.find((b) => b.id === 0);
        if (movingCue && !movingCue.pocketed) {
          const ux = mikasaGrappleRef.current.dir.x;
          const uy = mikasaGrappleRef.current.dir.y;
          const px = -uy;
          const py = ux;
          for (let i = 0; i < 3; i++) {
            const isScarf = i === 0 && Math.random() < 0.45;
            const maxLife = 0.18 + Math.random() * 0.18;
            particlesRef.current.push({
              x: movingCue.x - ux * 10 + px * (Math.random() - 0.5) * 14,
              y: movingCue.y - uy * 10 + py * (Math.random() - 0.5) * 14,
              vx: -ux * (45 + Math.random() * 95) + px * (Math.random() - 0.5) * 40,
              vy: -uy * (45 + Math.random() * 95) + py * (Math.random() - 0.5) * 40,
              life: maxLife,
              maxLife,
              radius: isScarf ? 2.4 + Math.random() * 1.8 : 3.4 + Math.random() * 3.0,
              color: isScarf ? '#ef4444' : i === 1 ? '#f8fafc' : '#cbd5e1',
            });
          }
        }
      }

      // Emit fiery crimson-white rocket exhaust & smoke trail behind Reze's flying Bomb Missile
      if (rezeMissileArmedRef.current && matchRef.current.phase === 'shooting') {
        const movingCue = ballsRef.current.find((b) => b.id === 0);
        if (movingCue && !movingCue.pocketed) {
          const speed = Math.hypot(movingCue.vx, movingCue.vy);
          if (speed > 45) {
            const ux = movingCue.vx / speed;
            const uy = movingCue.vy / speed;
            const px = -uy;
            const py = ux;
            const trailColors = ['#ffffff', '#fde047', '#fb7185', '#f43f5e', '#d4d4d8'];
            for (let i = 0; i < 4; i++) {
              const lateral = (Math.random() - 0.5) * 14;
              const backOff = 14 + Math.random() * 10;
              const maxLife = 0.2 + Math.random() * 0.22;
              particlesRef.current.push({
                x: movingCue.x - ux * backOff + px * lateral,
                y: movingCue.y - uy * backOff + py * lateral,
                vx: -ux * (40 + Math.random() * 110) + px * (Math.random() - 0.5) * 55,
                vy: -uy * (40 + Math.random() * 110) + py * (Math.random() - 0.5) * 55,
                life: maxLife,
                maxLife,
                radius: i === 0 ? 4.5 + Math.random() * 3.5 : 2.8 + Math.random() * 3.2,
                color: trailColors[Math.floor(Math.random() * trailColors.length)],
              });
            }
          }
        }
      }

      // Emit fiery red flame trail behind cue ball while Lawrence's Power Smash shot is moving
      if (isLawrenceShotRef.current && matchRef.current.phase === 'shooting') {
        const movingCue = ballsRef.current.find((b) => b.id === 0);
        if (movingCue && !movingCue.pocketed) {
          const speed = Math.hypot(movingCue.vx, movingCue.vy);
          if (speed > 60) {
            const ux = movingCue.vx / speed;
            const uy = movingCue.vy / speed;
            const px = -uy;
            const py = ux;
            const intensity = Math.min(1, speed / 1400);
            const count = speed > 500 ? 4 : 2;
            const flameColors = ['#dc2626', '#ef4444', '#f97316', '#fb923c', '#facc15'];
            for (let i = 0; i < count; i++) {
              const lateral = (Math.random() - 0.5) * 14 * (0.5 + 0.5 * intensity);
              const backOff = 4 + Math.random() * 10;
              const isCore = i === 0 && Math.random() < 0.55;
              const maxLife = 0.16 + Math.random() * 0.16;
              particlesRef.current.push({
                x: movingCue.x - ux * backOff + px * lateral,
                y: movingCue.y - uy * backOff + py * lateral,
                vx: -ux * (35 + Math.random() * 90) + px * (Math.random() - 0.5) * 45,
                vy: -uy * (35 + Math.random() * 90) + py * (Math.random() - 0.5) * 45,
                life: maxLife,
                maxLife,
                radius: isCore ? 4.2 + Math.random() * 3.0 : 3.0 + Math.random() * 3.6,
                color: isCore
                  ? '#facc15'
                  : flameColors[Math.floor(Math.random() * (flameColors.length - 1))],
              });
            }
          }
        }
      }

      // Emit cyan-teal holographic trail wisps behind Rudeus's moving clone cue balls
      if (isRudeusShotRef.current && matchRef.current.phase === 'shooting') {
        for (const cl of ballsRef.current) {
          if (
            cl.isClone &&
            !cl.pocketed &&
            Math.hypot(cl.vx, cl.vy) > 55 &&
            Math.random() < 0.6
          ) {
            particlesRef.current.push({
              x: cl.x + (Math.random() - 0.5) * 9,
              y: cl.y + (Math.random() - 0.5) * 9,
              vx: -cl.vx * 0.05 + (Math.random() - 0.5) * 16,
              vy: -cl.vy * 0.05 + (Math.random() - 0.5) * 16,
              life: 0.2,
              maxLife: 0.2,
              radius: 2.2 + Math.random() * 2.0,
              color: Math.random() < 0.5 ? '#2dd4bf' : '#5eead4',
            });
          }
        }
      }

      // Emit subtle violet phantom trail particles while Yun's ghost cue or ghost-conducted target ball is moving
      if (isYunShotRef.current && matchRef.current.phase === 'shooting') {
        const ghostIds = [0];
        if (yunGhostConductionRef.current.ghostedTargetBallId !== null) {
          ghostIds.push(yunGhostConductionRef.current.ghostedTargetBallId);
        }
        for (const gid of ghostIds) {
          const movingBall = ballsRef.current.find((b) => b.id === gid);
          if (
            movingBall &&
            !movingBall.pocketed &&
            Math.hypot(movingBall.vx, movingBall.vy) > 45 &&
            Math.random() < 0.6
          ) {
            particlesRef.current.push({
              x: movingBall.x + (Math.random() - 0.5) * 10,
              y: movingBall.y + (Math.random() - 0.5) * 10,
              vx: -movingBall.vx * 0.06 + (Math.random() - 0.5) * 18,
              vy: -movingBall.vy * 0.06 + (Math.random() - 0.5) * 18,
              life: 0.24,
              maxLife: 0.24,
              radius: 2.8 + Math.random() * 2.2,
              color: Math.random() < 0.5 ? '#c084fc' : '#a78bfa',
            });
          }
        }
      }

      // Emit subtle curve spin trail wisps while cue ball is curving
      if (matchRef.current.phase === 'shooting') {
        const movingCue = ballsRef.current.find((b) => b.id === 0);
        if (
          movingCue &&
          !movingCue.pocketed &&
          Math.abs(movingCue.curveAccel ?? 0) > 40 &&
          Math.random() < 0.65
        ) {
          particlesRef.current.push({
            x: movingCue.x + (Math.random() - 0.5) * 8,
            y: movingCue.y + (Math.random() - 0.5) * 8,
            vx: -movingCue.vx * 0.05 + (Math.random() - 0.5) * 16,
            vy: -movingCue.vy * 0.05 + (Math.random() - 0.5) * 16,
            life: 0.22,
            maxLife: 0.22,
            radius: 2.2 + Math.random() * 2.0,
            color: Math.random() < 0.5 ? '#f472b6' : '#fbcfe8',
          });
        }
      }

      // Evaluate rules once all balls have stopped (and Mikasa grapple is finished)
      if (
        matchRef.current.phase === 'shooting' &&
        !mikasaGrappleRef.current?.active &&
        !areAnyBallsMoving(ballsRef.current)
      ) {
        const wasGhostShot = isYunShotRef.current;
        const conductedTargetId = yunGhostConductionRef.current.ghostedTargetBallId;
        const wasLawrenceShot = isLawrenceShotRef.current;
        const wasRudeusShot = isRudeusShotRef.current;
        const wasMikasaGrapple = isMikasaGrappleShotRef.current;
        const wasWeaverShot = isWeaverShotRef.current;
        const weaverLinkForEvaluation = cloneWeaverLink(weaverShotLinkRef.current);
        isLawrenceShotRef.current = false;
        activePocketScaleRef.current = 1;
        lawrenceShockwaveRef.current = { armed: false };
        const wasLayingIce = isLayingIceRef.current;
        isYunShotRef.current = false;
        isRudeusShotRef.current = false;
        isLayingIceRef.current = false;
        isMikasaGrappleShotRef.current = false;
        isWeaverShotRef.current = false;
        weaverShotLinkRef.current = null;
        // A link never survives the stroke, whether it triggered or missed every linked ball.
        weaverLinkRef.current = null;
        weaverConnectStartedAtRef.current = null;
        yunRailWarpRef.current = { remainingWarps: 0 };

        // Trim the very end of the newly laid ice path around the cue ball's final resting position
        // so the opponent's cue ball starts on normal felt and doesn't slip in every direction.
        if (wasLayingIce && frostDomainRef.current?.active) {
          const stoppedCue = ballsRef.current.find((b) => b.id === 0);
          if (stoppedCue && !stoppedCue.pocketed) {
            trimIcePathTailNearCueBall(frostDomainRef.current.pathPoints, {
              x: stoppedCue.x,
              y: stoppedCue.y,
            });
          }
        }
        yunGhostConductionRef.current = { active: false, ghostedTargetBallId: null };
        ghostPassGroupRef.current = null;
        ghostPassEightRef.current = false;
        // Preserve surviving unpocketed Rudeus clone cue balls until Rudeus's next turn, then remove them from physics balls[]
        const rudeusShooterId = matchRef.current.currentPlayer;
        if (wasRudeusShot) {
          const survivingClones = ballsRef.current
            .filter((b) => b.isClone && !b.pocketed)
            .map((b) => ({ x: b.x, y: b.y }));
          rudeusSavedClonesRef.current = {
            ...rudeusSavedClonesRef.current,
            [rudeusShooterId]: survivingClones,
          };
          rudeusChoiceResolvedRef.current = {
            ...rudeusChoiceResolvedRef.current,
            [rudeusShooterId]: false,
          };
        }
        // Remove temporary Rudeus clone cue balls cleanly before rule evaluation & online snapshot sync
        removeCloneBalls(ballsRef.current);

        const sess = onlineRef.current;
        const isAuthoritativeShooter = !sess || isLocalTurn();

        if (isAuthoritativeShooter) {
          // Safety guard: if ghost cue ball or ghost-conducted target ball came to rest overlapping another ball,
          // gently nudge it to the nearest non-overlapping valid spot.
          if (wasGhostShot) {
            const idsToCheck = conductedTargetId !== null ? [0, conductedTargetId] : [0];
            const minD = GAME_CONFIG.physics.ballRadius * 2;
            for (const checkId of idsToCheck) {
              const target = ballsRef.current.find((b) => b.id === checkId);
              if (target && !target.pocketed) {
                const overlaps = ballsRef.current.some(
                  (other) =>
                    other.id !== checkId &&
                    !other.pocketed &&
                    Math.hypot(target.x - other.x, target.y - other.y) < minD - 0.1
                );
                if (overlaps) {
                  const safe = findNearestValidSpot(
                    { x: target.x, y: target.y },
                    ballsRef.current,
                    checkId
                  );
                  target.x = safe.x;
                  target.y = safe.y;
                }
              }
            }
          }

          const prevShooterId = matchRef.current.currentPlayer;
          const character = skillsRef.current[prevShooterId].characterId;
          // Capture the pocket before snooker colors are respotted or the turn changes.
          const skillActive = character !== 'esdeath' && {
              lawrence: wasLawrenceShot,
              jebson: isJebsonPrecisionShotRef.current,
              yun: wasGhostShot,
              rudeus: wasRudeusShot,
              mikasa: wasMikasaGrapple || Boolean(telemetryRef.current.skillInfluencedBallIds?.mikasa?.length),
              reze: !!telemetryRef.current.rezeMissileDetonated,
              celeste: celesteBeltsRef.current.some(belt => belt.owner === prevShooterId),
              weaver: wasWeaverShot,
            }[character];
          const showSkillPot = (ids: readonly number[]): SkillPotMark | undefined => {
            if (!ids.length || character === 'esdeath') return;
            const ownIds = filterOwnTargetPotIds(
              ruleModeRef.current,
              matchRef.current,
              prevShooterId,
              ids,
              ballsRef.current
            );
            const id = findSkillPot(character, skillActive, ownIds, telemetryRef.current);
            if (id === null) return;
            const pocket = ballsRef.current.find(ball => ball.id === id)?.sinkPocketPos;
            if (!pocket) return;
            const mark = { character, x: pocket.x, y: pocket.y };
            skillMarkRef.current = { ...mark, start: now };
            return mark;
          };
          rezeMissileArmedRef.current = false;
          mikasaPendingSurfaceAnchorRef.current = null;

          // Mikasa ODM Grapple is a free repositioning/drag maneuver: does NOT count as a stroke;
          // control immediately returns to Mikasa in aiming phase to take her actual shot!
          if (wasMikasaGrapple) {
            const skillPot = showSkillPot(telemetryRef.current.pocketedBallIds.filter(
              id => id > 0 && (ruleModeRef.current === 'snooker' || id !== 8)
            ));
            // Respot 8-ball if accidentally dragged into a pocket during the free maneuver
            if (ruleModeRef.current !== 'snooker' && telemetryRef.current.pocketedBallIds.includes(8)) {
              const eight = ballsRef.current.find((b) => b.id === 8);
              if (eight) {
                const spot = findNearestValidSpot(GAME_CONFIG.table.footSpot, ballsRef.current, 8);
                eight.x = spot.x;
                eight.y = spot.y;
                eight.vx = 0;
                eight.vy = 0;
                eight.pocketed = false;
                eight.sinkProgress = 0;
                eight.sinkPocketPos = undefined;
              }
            }
            skillsRef.current = disarmAllSkills(skillsRef.current);
            const b = TRANSLATIONS[localeRef.current].banners;
            matchRef.current = {
              ...matchRef.current,
              phase: 'aiming',
              lastFoul: null,
              eventToast: null,
              bannerText: b.mikasaGrappleDone(matchRef.current.players[prevShooterId].name),
              bannerTone: 'info',
            };
            ballInHandRef.current = null;
            if (sess) {
              const grapplePayload: TurnSettledPayload = {
                skillPot,
                balls: serializeBalls(ballsRef.current),
                match: matchRef.current,
                skills: {
                  1: { ...skillsRef.current[1] },
                  2: { ...skillsRef.current[2] },
                },
                frostDomain: frostDomainRef.current
                  ? {
                      ...frostDomainRef.current,
                      sealedPocketIds: frostDomainRef.current.sealedPocketIds
                        ? [...frostDomainRef.current.sealedPocketIds]
                        : undefined,
                      pathPoints: [...frostDomainRef.current.pathPoints],
                      extraPaths: frostDomainRef.current.extraPaths?.map((ep) => [...ep]),
                    }
                  : null,
                rezeBombs: rezeBombsRef.current.map((bm) => ({ ...bm })),
                rudeusSavedClones: {
                  1: rudeusSavedClonesRef.current[1].map((p) => ({ ...p })),
                  2: rudeusSavedClonesRef.current[2].map((p) => ({ ...p })),
                },
                conveyorBelts: cloneConveyorBelts(celesteBeltsRef.current),
              };
              void realtimeRoom.broadcast('turn_settled', grapplePayload);
            }
            pushHudSnapshot();
          } else {
            const isSnooker = ruleModeRef.current === 'snooker';
          const evaluation = isSnooker
            ? evaluateSnookerShot(
                matchRef.current,
                ballsRef.current,
                telemetryRef.current,
                localeRef.current,
                {
                  lawrenceSkillActive: wasLawrenceShot,
                  rudeusSkillActive: wasRudeusShot,
                  weaverLink: wasWeaverShot ? weaverLinkForEvaluation : null,
                }
              )
            : evaluateShot(
                matchRef.current,
                ballsRef.current,
                telemetryRef.current,
                localeRef.current,
                {
                  lawrenceSkillActive: wasLawrenceShot,
                  rudeusSkillActive: wasRudeusShot,
                  weaverLink: wasWeaverShot ? weaverLinkForEvaluation : null,
                }
              );

          const settlementKey = getShotSettlementKey(evaluation.nextState);
          const scoredBallIds = getLegallyScoredBallIds({
            ruleMode: ruleModeRef.current,
            before: matchRef.current,
            after: evaluation.nextState,
            balls: ballsRef.current,
            telemetry: telemetryRef.current,
            isFoul: evaluation.isFoul,
            scoredCount: evaluation.legallyPocketedOwnCount,
            lawrenceSkillActive: wasLawrenceShot,
          });
          const skillPot = showSkillPot(scoredBallIds);
          const shotSettlement = settleShotHighlights(shotHighlightRef.current, {
            gameKey: highlightGameKeyRef.current,
            settlementKey,
            shooterId: prevShooterId,
            isFoul: evaluation.isFoul,
            isGameOver: evaluation.nextState.phase === 'game_over',
            scoredCount: evaluation.legallyPocketedOwnCount,
            scoredBallIds,
            telemetry: telemetryRef.current,
          });
          shotHighlightRef.current = shotSettlement.tracker;
          const shotHighlight = shotSettlement.isHighlight
            ? shotSettlement.detail
            : null;

          // Accumulate settlement totals onto the authoritative next state (synced with match).
          // Duplicate settlements and the free airborne Mikasa grapple never reach here.
          if (!shotSettlement.duplicate && shotSettlement.detail) {
            const breakAfterShot =
              'breakAfterShot' in evaluation &&
              typeof evaluation.breakAfterShot === 'number'
                ? evaluation.breakAfterShot
                : undefined;
            const recapShot = {
              ruleMode: ruleModeRef.current,
              shooterId: prevShooterId,
              before: matchRef.current,
              after: evaluation.nextState,
              balls: ballsRef.current,
              character,
              skillActive,
              isFoul: evaluation.isFoul,
              scoredCount: evaluation.legallyPocketedOwnCount,
              scoredBallIds,
              telemetry: telemetryRef.current,
              detail: shotSettlement.detail,
              ...(breakAfterShot !== undefined ? { breakAfterShot } : {}),
            };
            // 2v2: remember which seat actually took this stroke before the turn rotates below.
            const shooterSeat = sess?.seats ? activeSeatByTeamRef.current[prevShooterId] : null;
            evaluation.nextState = {
              ...evaluation.nextState,
              bestShots: recordBestShot(matchRef.current, evaluation.nextState, prevShooterId,
                shotSettlement.detail, Boolean(skillPot)),
              recap: accumulateRecap(matchRef.current.recap, recapShot),
              ...(shooterSeat ? {
                seatRecap: accumulateSeatRecap(matchRef.current.seatRecap, shooterSeat, recapShot, Boolean(skillPot)),
              } : {}),
            };
          }

          // Belt-assisted pots shrink the belt(s) the successfully potted cue-hit ball
          // actually passed through this stroke. Fouls and the respotted break 8-ball
          // are not "successful" pots and do not shrink it.
          if (!evaluation.isFoul && celesteBeltsRef.current.length > 0) {
            const successfulPottedBallIds = telemetryRef.current.pocketedBallIds.filter(
              (id) => id > 0 && !(evaluation.shouldRespotEightBall && id === 8)
            );
            const usedBeltIds = collectBeltAssistedPotBeltIds(
              celesteBeltsRef.current,
              successfulPottedBallIds,
              celesteCueHitIdsRef.current,
              celesteBeltContactsRef.current
            );
            if (usedBeltIds.length > 0) {
              const scalesBeforeShrink = new Map(
                celesteBeltsRef.current.map((belt) => [belt.id, belt.sizeScale])
              );
              const shrunkBelts = shrinkConveyorBeltsForPots(
                celesteBeltsRef.current,
                usedBeltIds
              );
              const startedAt = performance.now();
              for (const belt of shrunkBelts) {
                const fromScale = scalesBeforeShrink.get(belt.id) ?? belt.sizeScale;
                if (fromScale <= belt.sizeScale) continue;
                celesteBeltAnimsRef.current.set(
                  conveyorScaleAnimationKey(belt.owner, belt.id),
                  {
                    beltId: belt.id,
                    kind: 'shrink',
                    fromScale,
                    toScale: belt.sizeScale,
                    startedAt,
                  }
                );
              }
              celesteBeltsRef.current = shrunkBelts;
            }
          }

          if (
            'respotBallIds' in evaluation &&
            Array.isArray(evaluation.respotBallIds) &&
            evaluation.respotBallIds.length > 0
          ) {
            for (const respotId of evaluation.respotBallIds as number[]) {
              const targetBall = ballsRef.current.find((b) => b.id === respotId);
              if (targetBall) {
                const preferredSpot =
                  respotId >= 21 && respotId <= 26
                    ? getSnookerColorSpot(respotId)
                    : GAME_CONFIG.table.footSpot;
                const spot = findNearestValidSpot(
                  preferredSpot,
                  ballsRef.current,
                  respotId
                );
                targetBall.x = spot.x;
                targetBall.y = spot.y;
                targetBall.vx = 0;
                targetBall.vy = 0;
                targetBall.pocketed = false;
                targetBall.sinkProgress = 0;
                targetBall.sinkPocketPos = undefined;
              }
            }
          }

          if (evaluation.shouldRespotEightBall) {
            const eight = ballsRef.current.find((b) => b.id === 8);
            if (eight) {
              const spot = findNearestValidSpot(
                GAME_CONFIG.table.footSpot,
                ballsRef.current,
                8
              );
              eight.x = spot.x;
              eight.y = spot.y;
              eight.vx = 0;
              eight.vy = 0;
              eight.pocketed = false;
              eight.sinkProgress = 0;
              eight.sinkPocketPos = undefined;
            }
          }

          // Lawrence Power Smash / Rudeus Triple Split scratch immunity: if the real cue ball was
          // pocketed without leaving ball-in-hand, respawn it beside the pocket it entered.
          if (
            (wasLawrenceShot || wasRudeusShot) &&
            evaluation.nextState.phase !== 'ball_in_hand' &&
            evaluation.nextState.phase !== 'game_over'
          ) {
            const cue = ballsRef.current.find((b) => b.id === 0);
            if (cue && cue.pocketed) {
              const pkPos = cue.sinkPocketPos ?? GAME_CONFIG.table.headSpot;
              const centerX = GAME_CONFIG.table.playWidth / 2;
              const centerY = GAME_CONFIG.table.playHeight / 2;
              const toCenterX = centerX - pkPos.x;
              const toCenterY = centerY - pkPos.y;
              const toCenterDist = Math.hypot(toCenterX, toCenterY) || 1;
              const offsetDist =
                GAME_CONFIG.table.cornerPocketCaptureRadius +
                GAME_CONFIG.physics.ballRadius +
                16;
              const preferred = clampToPlayArea({
                x: pkPos.x + (toCenterX / toCenterDist) * offsetDist,
                y: pkPos.y + (toCenterY / toCenterDist) * offsetDist,
              });
              const safeSpot = findNearestValidSpot(preferred, ballsRef.current, 0);
              cue.x = safeSpot.x;
              cue.y = safeSpot.y;
              cue.vx = 0;
              cue.vy = 0;
              cue.pocketed = false;
              cue.sinkProgress = 0;
              cue.sinkPocketPos = undefined;
              impactRingsRef.current.push({
                x: safeSpot.x,
                y: safeSpot.y,
                life: 0.34,
                maxLife: 0.34,
                maxRadius: 36,
                color: '#fb923c',
              });
            }
          }

          if (evaluation.nextState.phase !== 'game_over' && evaluation.isFoul) {
            soundEngine.playFoul();
          }

          skillsRef.current = disarmAllSkills(skillsRef.current);
          let nextMatchState = evaluation.nextState;

          // Lawrence / Esdeath Own-Ball Cooldown Refresh: pocketing an own target ball cleanly resets cooldown to 0
          if (
            (wasLawrenceShot || wasLayingIce) &&
            !evaluation.isFoul &&
            evaluation.legallyPocketedOwnCount > 0 &&
            nextMatchState.phase !== 'game_over'
          ) {
            const shooterId = nextMatchState.currentPlayer;
            skillsRef.current = {
              ...skillsRef.current,
              [shooterId]: wasLawrenceShot
                ? refreshLawrenceCooldown(skillsRef.current[shooterId])
                : refreshEsdeathCooldown(skillsRef.current[shooterId]),
            };
            const b = TRANSLATIONS[localeRef.current].banners;
            nextMatchState = {
              ...nextMatchState,
              bannerText: `${nextMatchState.bannerText} ${
                wasLawrenceShot ? b.lawrenceCooldownRefreshed : b.esdeathCooldownRefreshed
              }`,
              bannerTone: wasLawrenceShot ? 'warning' : 'success',
              eventToast: wasLawrenceShot ? 'cooldown_refresh' : 'esdeath_refresh',
              eventToastId: Date.now(),
            };
          }

          matchRef.current = nextMatchState;

          // Weaver Passive: two or more legally potted target balls in this same shot
          // immediately clear the cooldown, including the 2-shot cost of this active cast.
          if (
            shouldRefreshWeaverCooldown({
              characterId: skillsRef.current[prevShooterId].characterId,
              isFoul: evaluation.isFoul,
              legallyPocketedOwnCount: evaluation.legallyPocketedOwnCount,
              isGameOver: nextMatchState.phase === 'game_over',
            }) &&
            skillsRef.current[prevShooterId].cooldownRemaining > 0
          ) {
            const refreshedSkill = refreshWeaverCooldown(
              skillsRef.current[prevShooterId]
            );
            skillsRef.current = {
              ...skillsRef.current,
              [prevShooterId]: refreshedSkill,
            };
            const b = TRANSLATIONS[localeRef.current].banners;
            matchRef.current = {
              ...matchRef.current,
              bannerText: `${matchRef.current.bannerText} ${b.weaverCooldownRefreshed}`,
              bannerTone: 'success',
              eventToast: 'weaver_refresh',
              eventToastId: Date.now(),
            };
          }

          // Rudeus Passive: legally pocketing own ball(s) reduces cooldown by 1 turn per ball
          if (
            skillsRef.current[prevShooterId].characterId === 'rudeus' &&
            !evaluation.isFoul &&
            evaluation.legallyPocketedOwnCount > 0 &&
            nextMatchState.phase !== 'game_over'
          ) {
            const prevCd = skillsRef.current[prevShooterId].cooldownRemaining;
            if (prevCd > 0) {
              const updatedSkill = reduceRudeusCooldown(
                skillsRef.current[prevShooterId],
                evaluation.legallyPocketedOwnCount
              );
              const reducedBy = prevCd - updatedSkill.cooldownRemaining;
              skillsRef.current = {
                ...skillsRef.current,
                [prevShooterId]: updatedSkill,
              };
              const b = TRANSLATIONS[localeRef.current].banners;
              matchRef.current = {
                ...matchRef.current,
                bannerText: `${matchRef.current.bannerText} ${
                  updatedSkill.cooldownRemaining === 0
                    ? b.rudeusCooldownRefreshed
                    : b.rudeusCooldownReduced(reducedBy)
                }`,
                ...(updatedSkill.cooldownRemaining === 0
                  ? { eventToast: 'rudeus_refresh' as const, eventToastId: Date.now() }
                  : {}),
              };
            }
          }

          // Reze Passive: after legally scoring, spawn 1 bomb at a random clear spot
          // (max 2 active bombs per Reze). A shot that scored through an active missile
          // burn or a passive table-bomb burn does not plant a fresh bomb.
          if (
            shouldSpawnRezeBomb({
              characterId: skillsRef.current[prevShooterId].characterId,
              isFoul: evaluation.isFoul,
              legallyPocketedOwnCount: evaluation.legallyPocketedOwnCount,
              isGameOver: nextMatchState.phase === 'game_over',
              burnedBallIds: telemetryRef.current.rezeBurnedBallIds,
              activeOwnedBombCount: rezeBombsRef.current.filter(
                (bm) => bm.owner === prevShooterId
              ).length,
            })
          ) {
            const spot = findRandomRezeBombSpot(ballsRef.current, rezeBombsRef.current);
            if (spot) {
              rezeBombsRef.current.push({
                id: rezeBombNextIdRef.current++,
                owner: prevShooterId,
                x: spot.x,
                y: spot.y,
                radius: GAME_CONFIG.skills.reze.bombRadius,
              });
              impactRingsRef.current.push({
                x: spot.x,
                y: spot.y,
                life: 0.34,
                maxLife: 0.34,
                maxRadius: 42,
                color: '#fb7185',
              });
            }
          }

          // Celeste Conveyor lifecycle: active through the casting streak and the whole
          // opponent turn. When control first passes to the opponent it recharges one
          // shrink step (e.g. 61.965% -> 68.85%, 76.5% -> 85%) with an 800 ms visual restore.
          const conveyorRecharge: Array<{
            beltId: number;
            owner: PlayerId;
            fromScale: number;
          }> = [];
          if (celesteBeltsRef.current.length > 0) {
            const beltsBeforeTurnEnd = celesteBeltsRef.current;
            const beltsAfterTurnEnd = advanceConveyorBeltsAfterTurn(
              beltsBeforeTurnEnd,
              prevShooterId,
              matchRef.current.currentPlayer,
              matchRef.current.phase === 'game_over'
            );
            celesteBeltsRef.current = beltsAfterTurnEnd;
            const scaleTransitions = computeConveyorScaleTransitions(
              beltsBeforeTurnEnd,
              beltsAfterTurnEnd
            );
            const startedAt = performance.now();
            for (const transition of scaleTransitions) {
              if (transition.kind !== 'restore') continue;
              celesteBeltAnimsRef.current.set(
                conveyorScaleAnimationKey(transition.owner, transition.beltId),
                {
                  beltId: transition.beltId,
                  kind: transition.kind,
                  fromScale: transition.fromScale,
                  toScale: transition.toScale,
                  startedAt,
                }
              );
              conveyorRecharge.push({
                beltId: transition.beltId,
                owner: transition.owner,
                fromScale: transition.fromScale,
              });
            }
            if (conveyorRecharge.length > 0) {
              soundEngine.playConveyorRecharge();
            }
          }
          // The casting turn's freeze flag stays set across every streak shot and clears
          // only when control actually passes to the opponent.
          if (
            matchRef.current.currentPlayer !== prevShooterId &&
            matchRef.current.phase !== 'game_over'
          ) {
            celesteCastThisTurnRef.current = false;
            rudeusChoiceResolvedRef.current = {
              ...rudeusChoiceResolvedRef.current,
              [matchRef.current.currentPlayer]: false,
            };
          }

          // Esdeath Frost Domain lifecycle: persists through Esdeath's streak AND opponent's entire turn,
          // then melts cleanly once opponent finishes their turn and control returns to Esdeath.
          if (frostDomainRef.current?.active) {
            const ownerPid: PlayerId = frostDomainRef.current.owner === 'p1' ? 1 : 2;
            const nextPlayer = matchRef.current.currentPlayer;
            if (nextPlayer !== ownerPid) {
              const wasRaised = frostDomainRef.current.awaitingOpponentTurnEnd;
              frostDomainRef.current = {
                ...frostDomainRef.current,
                awaitingOpponentTurnEnd: true,
              };
              if (!wasRaised) {
                const raisedIds = getFrostSealedPocketIds(frostDomainRef.current);
                for (const pid of raisedIds) {
                  const pocket = TABLE_GEOMETRY.pockets[pid];
                  if (pocket) {
                    impactRingsRef.current.push({
                      x: pocket.x,
                      y: pocket.y,
                      life: 0.36,
                      maxLife: 0.36,
                      maxRadius: 46,
                      color: '#38bdf8',
                    });
                    particlesRef.current.push(...spawnIceSparks({ x: pocket.x, y: pocket.y }, 10));
                  }
                }
                if (raisedIds.length > 0) {
                  soundEngine.playIceCrack(620);
                }
              }
            } else if (
              frostDomainRef.current.awaitingOpponentTurnEnd ||
              matchRef.current.phase === 'game_over'
            ) {
              const meltDur = GAME_CONFIG.skills.esdeath.meltFadeDuration;
              meltingFrostRef.current = {
                domain: {
                  ...frostDomainRef.current,
                  sealedPocketIds: frostDomainRef.current.sealedPocketIds
                    ? [...frostDomainRef.current.sealedPocketIds]
                    : undefined,
                  pathPoints: [...frostDomainRef.current.pathPoints],
                  extraPaths: frostDomainRef.current.extraPaths?.map((ep) => [...ep]),
                },
                life: meltDur,
                maxLife: meltDur,
              };
              frostDomainRef.current = null;
              ballIceStatesRef.current.clear();
            }
          }

          if (matchRef.current.phase === 'ball_in_hand') {
            // Ball-in-Hand already lets Rudeus place the cue ball anywhere, so clear pending clones only if it's Rudeus's turn
            const bihTeam = matchRef.current.currentPlayer;
            if (skillsRef.current[bihTeam].characterId === 'rudeus') {
              rudeusSavedClonesRef.current = {
                ...rudeusSavedClonesRef.current,
                [bihTeam]: [],
              };
            }
            const cue = ballsRef.current.find((b) => b.id === 0);
            const preferred =
              cue && !cue.pocketed
                ? { x: cue.x, y: cue.y }
                : GAME_CONFIG.table.headSpot;
            const safeSpot = findNearestValidSpot(preferred, ballsRef.current, 0);
            ballInHandRef.current = {
              x: safeSpot.x,
              y: safeSpot.y,
              isValid: isValidCueBallPlacement(safeSpot, ballsRef.current),
            };
          } else {
            ballInHandRef.current = null;
          }

          // Team Multiplayer Turn Rotation ("按回合轮换"):
          // 1) Persist the shooting seat's updated skill/cooldown back to seatSkillsRef.
          // 2) If control switched to the OTHER team, rotate the team that just finished to its teammate
          //    for the next time play returns to that team (streak shots stay with the same shooter!).
          if (sess?.seats) {
            const finishedSeat = activeSeatByTeamRef.current[prevShooterId];
            if (finishedSeat) {
              seatSkillsRef.current = {
                ...seatSkillsRef.current,
                [finishedSeat]: { ...skillsRef.current[prevShooterId] },
              };
            }
            if (
              matchRef.current.currentPlayer !== prevShooterId &&
              matchRef.current.phase !== 'game_over'
            ) {
              const teamSeats = getTeamSeats(prevShooterId).filter((s) =>
                Boolean(sess.seats?.[s])
              );
              if (teamSeats.length > 1) {
                const nextSeat = teamSeats.find((s) => s !== finishedSeat) ?? finishedSeat;
                activeSeatByTeamRef.current = {
                  ...activeSeatByTeamRef.current,
                  [prevShooterId]: nextSeat,
                };
                const nextSeatSkill = seatSkillsRef.current[nextSeat];
                if (nextSeatSkill) {
                  skillsRef.current = {
                    ...skillsRef.current,
                    [prevShooterId]: { ...nextSeatSkill },
                  };
                }
                const nextParticipant = sess.seats[nextSeat];
                if (nextParticipant) {
                  matchRef.current = {
                    ...matchRef.current,
                    players: {
                      ...matchRef.current.players,
                      [prevShooterId]: {
                        ...matchRef.current.players[prevShooterId],
                        name: nextParticipant.name,
                      },
                    },
                  };
                }
              }
            }
          }
          const emitHighlightKey = `${highlightGameKeyRef.current}|${settlementKey}`;
          if (
            shotHighlight &&
            lastEmittedHighlightKeyRef.current !== emitHighlightKey
          ) {
            lastEmittedHighlightKeyRef.current = emitHighlightKey;
            emitShotHighlight(shotHighlight);
            soundEngine.playShotHighlight(shotHighlight);
          }

          // Broadcast authoritative turn_settled calibration snapshot to opponent
          if (sess) {
            const settledPayload: TurnSettledPayload = {
              balls: serializeBalls(ballsRef.current),
              match: matchRef.current,
              skills: {
                1: { ...skillsRef.current[1] },
                2: { ...skillsRef.current[2] },
              },
              seatSkills: sess.seats ? cloneSeatSkills() : undefined,
              activeSeatByTeam: sess.seats ? { ...activeSeatByTeamRef.current } : undefined,
              frostDomain: frostDomainRef.current
                ? {
                    ...frostDomainRef.current,
                    sealedPocketIds: frostDomainRef.current.sealedPocketIds
                      ? [...frostDomainRef.current.sealedPocketIds]
                      : undefined,
                    pathPoints: [...frostDomainRef.current.pathPoints],
                    extraPaths: frostDomainRef.current.extraPaths?.map((ep) => [...ep]),
                  }
                : null,
              rezeBombs: rezeBombsRef.current.map((bm) => ({ ...bm })),
              rudeusSavedClones: {
                1: rudeusSavedClonesRef.current[1].map((p) => ({ ...p })),
                2: rudeusSavedClonesRef.current[2].map((p) => ({ ...p })),
              },
              conveyorBelts: cloneConveyorBelts(celesteBeltsRef.current),
              conveyorRecharge,
              highlight: shotSettlement.detail,
              skillPot,
            };
            void realtimeRoom.broadcast('turn_settled', settledPayload);
          }

            pushHudSnapshot();
          }
        } else if (!awaitingTurnSyncRef.current) {
          // Spectator's balls settled first; wait cleanly for shooter's authoritative turn_settled
          awaitingTurnSyncRef.current = true;
          pushHudSnapshot();
        }
      }

      // Render cue stick & aiming preview for BOTH local active player and spectating remote aim
      const showAimOverlay = matchRef.current.phase === 'aiming';
      const activeSkill = skillsRef.current[matchRef.current.currentPlayer];
      const isLawrenceArmed =
        showAimOverlay &&
        activeSkill.characterId === 'lawrence' &&
        activeSkill.isArmed;
      const isJebsonArmed =
        showAimOverlay &&
        activeSkill.characterId === 'jebson' &&
        activeSkill.isArmed;
      const isYunArmed =
        showAimOverlay &&
        activeSkill.characterId === 'yun' &&
        activeSkill.isArmed;
      const isRudeusArmed =
        showAimOverlay &&
        activeSkill.characterId === 'rudeus' &&
        activeSkill.isArmed;
      const isEsdeathArmed =
        showAimOverlay &&
        activeSkill.characterId === 'esdeath' &&
        activeSkill.isArmed;
      const isRezeArmed =
        showAimOverlay &&
        activeSkill.characterId === 'reze' &&
        activeSkill.isArmed;
      const isMikasaArmed =
        showAimOverlay &&
        activeSkill.characterId === 'mikasa' &&
        activeSkill.isArmed;
      const isWeaverArmed =
        showAimOverlay &&
        activeSkill.characterId === 'weaver' &&
        activeSkill.isArmed;
      const isWeaverSelecting =
        isWeaverArmed && !isCompleteWeaverLink(weaverLinkRef.current);
      const hasConveyorPreview = celestePreviewRef.current !== null;
      const isEsdeathPickingPocket = isEsdeathArmed;
      const esdeathPreviewPocketId = isEsdeathArmed
        ? esdeathSelectedPocketRef.current
        : null;
      const isRudeusChoosingCue = isRudeusChoicePendingForCurrentTurn();
      const canShowAimGuide =
        showAimOverlay &&
        !isRudeusChoosingCue &&
        !hasConveyorPreview &&
        !isWeaverSelecting &&
        !(isEsdeathArmed && esdeathSelectedPocketRef.current === null);
      const activePlayerGroup =
        matchRef.current.players[matchRef.current.currentPlayer].group;
      const aimGhostGroup: GhostPassGroup | null = isYunArmed
        ? matchRef.current.ruleMode === 'snooker'
          ? (matchRef.current.snooker?.targetPhase ?? 'red') === 'red'
            ? 'color'
            : 'red'
          : getOpponentGroup(activePlayerGroup)
        : null;
      const aimGhostEight =
        isYunArmed &&
        matchRef.current.ruleMode !== 'snooker' &&
        (matchRef.current.tableState === 'open' ||
          getRemainingBallsForGroup(ballsRef.current, activePlayerGroup).length > 0);
      const renderGhostGroup = ghostPassGroupRef.current ?? aimGhostGroup;
      const renderGhostEight = isYunShotRef.current
        ? ghostPassEightRef.current
        : aimGhostEight;
      const isYunGhostVisual = isYunArmed || isYunShotRef.current;

      const cueBall = ballsRef.current.find((b) => b.id === 0);
      const currentShotMode = shotModeRef.current;
      const previewPower = aimRef.current.isCharging ? aimRef.current.power : 0.6;
      const previewPowerMult = isLawrenceArmed
        ? GAME_CONFIG.skills.lawrence.powerMultiplier
        : 1;

      const jumpPreview =
        showAimOverlay && cueBall && !cueBall.pocketed && currentShotMode === 'jump'
          ? computeJumpPreview(
              cueBall,
              aimRef.current.angle,
              aimRef.current.isCharging ? aimRef.current.power : 0.6,
              previewPowerMult,
              isJebsonArmed,
              aimRef.current.isCharging
            )
          : null;

      const curvePreview =
        showAimOverlay &&
        cueBall &&
        !cueBall.pocketed &&
        (currentShotMode === 'curve_left' || currentShotMode === 'curve_right')
          ? computeCurvePreview(
              cueBall,
              aimRef.current.angle,
              previewPower,
              previewPowerMult,
              currentShotMode,
              ballsRef.current,
              aimGhostGroup,
              aimGhostEight,
              isJebsonArmed
            )
          : null;

      const trajectory =
        showAimOverlay &&
        cueBall &&
        !cueBall.pocketed &&
        currentShotMode === 'normal'
          ? computeTrajectoryPreview(
              cueBall,
              aimRef.current.angle,
              ballsRef.current,
              isJebsonArmed
                ? GAME_CONFIG.aim.jebsonPreview
                : isYunArmed
                  ? GAME_CONFIG.aim.yunPreview
                  : GAME_CONFIG.aim.normalPreview,
              undefined,
              aimGhostGroup,
              aimGhostEight,
              isYunArmed ? GAME_CONFIG.skills.yun.maxWarpsPerShot : 0,
              previewPower,
              previewPowerMult
            )
          : null;

      const renderFrostDomain =
        frostDomainRef.current?.active
          ? frostDomainRef.current
          : meltingFrostRef.current?.domain ?? null;
      const renderFrostAlpha = frostDomainRef.current?.active
        ? 1
        : meltingFrostRef.current
          ? Math.max(0, meltingFrostRef.current.life / meltingFrostRef.current.maxLife)
          : 0;
      const renderFrostOwnerPid: PlayerId | null = frostDomainRef.current?.active
        ? frostDomainRef.current.owner === 'p1'
          ? 1
          : 2
        : null;
      const isFrostBarrierRaised = frostDomainRef.current?.active
        ? matchRef.current.currentPlayer !== renderFrostOwnerPid
        : Boolean(meltingFrostRef.current);

      const mikasaPreviewAnchor =
        isMikasaArmed && !mikasaAnchorRef.current && cueBall && !cueBall.pocketed && canShowAimGuide
          ? computeMikasaGrappleTarget({ x: cueBall.x, y: cueBall.y }, aimRef.current.angle)
              .anchorPoint
          : null;
      const activeMikasaAnchor: MikasaAnchorState | null =
        mikasaAnchorRef.current ??
        (mikasaPendingSurfaceAnchorRef.current
          ? {
              owner: matchRef.current.currentPlayer,
              anchorPoint: mikasaPendingSurfaceAnchorRef.current.anchorPoint,
              stopPoint: mikasaPendingSurfaceAnchorRef.current.stopPoint,
              dir: { x: 1, y: 0 },
              plantProgress: 1,
            }
          : null);

      renderBilliardsScene(ctx, {
        balls: ballsRef.current,
        aim: aimRef.current,
        canShoot: canShowAimGuide,
        trajectory: canShowAimGuide ? trajectory : null,
        ballInHandPreview: ballInHandRef.current,
        isJebsonInsight: isJebsonArmed,
        isYunGhost: isYunGhostVisual,
        ghostPassGroup: renderGhostGroup,
        ghostPassEight: renderGhostEight,
        ghostedTargetBallId: yunGhostConductionRef.current.ghostedTargetBallId,
        isRudeusArmed,
        conveyorBelts: celesteBeltsRef.current,
        conveyorScaleAnims: celesteBeltAnimsRef.current,
        conveyorPreview: celestePreviewRef.current,
        rudeusSavedClones: rudeusSavedClonesRef.current,
        isRudeusChoosingCue,
        rudeusChoosingPlayerId: isRudeusChoosingCue ? matchRef.current.currentPlayer : null,
        frostDomain: renderFrostDomain,
        frostDomainAlpha: renderFrostAlpha,
        isFrostBarrierRaised,
        isEsdeathPickingPocket,
        esdeathPreviewPocketId,
        weaverLink: activeSkill.characterId === 'weaver' ? weaverLinkRef.current : null,
        weaverConnectStartedAt: weaverConnectStartedAtRef.current,
        weaverThreadBursts: weaverThreadBurstsRef.current,
        isRezeMissile: isRezeArmed || rezeMissileArmedRef.current,
        rezeBombs: rezeBombsRef.current,
        incinerations: incinerationsRef.current,
        mikasaPreviewAnchor,
        mikasaAnchor: activeMikasaAnchor,
        mikasaGrapple: mikasaGrappleRef.current,
        viewerPlayerId: onlineRef.current?.myPlayerId ?? null,
        locale: localeRef.current,
        jumpPreview: canShowAimGuide ? jumpPreview : null,
        curvePreview: canShowAimGuide ? curvePreview : null,
        strikeFollowThrough: followThroughRef.current,
        particles: particlesRef.current,
        impactRings: impactRingsRef.current,
        shakeOffset,
        powerMultiplier: isLawrenceArmed
          ? GAME_CONFIG.skills.lawrence.powerMultiplier
          : 1,
        pocketScale: isLawrenceArmed
          ? 1 + (GAME_CONFIG.skills.lawrence.pocketScaleMax - 1) * aimRef.current.power
          : matchRef.current.phase === 'shooting'
            ? activePocketScaleRef.current
            : 1,
        showPhysicsDebug: showPhysicsDebugRef.current,
        ruleMode: ruleModeRef.current,
      });

      const mark = skillMarkRef.current;
      if (mark) {
        if (now - mark.start >= 980) skillMarkRef.current = null;
        else drawSkillPot(ctx, mark, now - mark.start, reducedMotion.matches);
      }
      updateBihConfirmButton();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      controller.destroy();
      inputControllerRef.current = null;
      confirmBihPlacementRef.current = null;
      if (powerSliderApiRef) {
        powerSliderApiRef.current = null;
      }
    };
  }, []);

  const isPlacing =
    matchRef.current.phase === 'ball_in_hand' && isLocalTurn();
  const isSpectating = Boolean(onlineSession && !isLocalTurn());

  return (
    <div
      className={
        touchSeparatedMode
          ? 'relative w-full h-full min-h-0 overflow-hidden flex items-center justify-center touch-none select-none'
          : 'relative w-full max-w-[1140px] mx-auto flex items-center justify-center touch-none select-none'
      }
    >
      <canvas
        ref={canvasRef}
        style={
          touchSeparatedMode
            ? {
                aspectRatio: `${TOTAL_CANVAS_WIDTH} / ${TOTAL_CANVAS_HEIGHT}`,
              }
            : {
                aspectRatio: `${TOTAL_CANVAS_WIDTH} / ${TOTAL_CANVAS_HEIGHT}`,
                width: `min(100%, calc(max(260px, 100dvh - 260px) * ${TOTAL_CANVAS_WIDTH} / ${TOTAL_CANVAS_HEIGHT}))`,
              }
        }
        className={`${
          touchSeparatedMode
            ? 'max-w-full max-h-full w-auto h-auto'
            : 'h-auto'
        } block rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.75)] touch-none ${
          isSpectating
            ? 'cursor-not-allowed'
            : isPlacing
              ? 'cursor-grab'
              : 'cursor-crosshair'
        }`}
      />
      {touchSeparatedMode && (
        <button
          ref={bihConfirmButtonRef}
          type="button"
          onClick={() => confirmBihPlacementRef.current?.()}
          onPointerDown={(e) => {
            bihConfirmPointerRef.current = e.pointerId;
          }}
          onPointerUp={(e) => {
            if (bihConfirmPointerRef.current !== e.pointerId) return;
            bihConfirmPointerRef.current = null;
            confirmBihPlacementRef.current?.();
          }}
          onPointerCancel={() => {
            bihConfirmPointerRef.current = null;
          }}
          className="pointer-events-auto absolute z-20 hidden min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-emerald-100/90 bg-emerald-500/90 px-3.5 text-xs font-black text-slate-950 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md active:bg-emerald-400"
        >
          <span aria-hidden="true" className="text-sm leading-none">
            ✓
          </span>
          <span>{TRANSLATIONS[locale].mobile.touchBihConfirm}</span>
        </button>
      )}
    </div>
  );
}
