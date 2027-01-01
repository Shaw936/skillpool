import { GAME_CONFIG } from '../config/gameConfig';
import type { Locale } from '../i18n/translations';
import type {
  AssignedGroup,
  Ball,
  CharacterId,
  PlayerId,
  PlayerSkillState,
  RuleMode,
  Vec2,
} from '../types/game';

export interface ShotExecutionParams {
  /** Final launch angle in radians (includes Lawrence random angular deviation when active) */
  angleRad: number;
  /** Shot speed multiplier (1.5 when Lawrence skill is active, otherwise 1.0) */
  powerMultiplier: number;
  /** Actual signed deviation applied in degrees (0 unless Lawrence skill triggered) */
  appliedDeviationDeg: number;
  /** Which character skill was triggered on this shot, if any */
  triggeredSkill: CharacterId | null;
}

export function formatCharacterName(id: CharacterId, locale: Locale = 'en'): string {
  if (locale === 'zh') {
    switch (id) {
      case 'lawrence':
        return '劳伦斯';
      case 'jebson':
        return '杰布森';
      case 'yun':
        return '云';
      case 'rudeus':
        return '鲁迪乌斯';
      case 'esdeath':
        return '艾斯德斯';
      case 'reze':
        return '蕾塞';
      case 'mikasa':
        return '三笠';
      case 'celeste':
        return '玛德琳';
      case 'weaver':
        return '编织者';
    }
  }
  switch (id) {
    case 'lawrence':
      return 'Lawrence';
    case 'jebson':
      return 'Jebson';
    case 'yun':
      return 'Yun';
    case 'rudeus':
      return 'Rudeus';
    case 'esdeath':
      return 'Esdeath';
    case 'reze':
      return 'Reze';
    case 'mikasa':
      return 'Mikasa';
    case 'celeste':
      return 'Madeline';
    case 'weaver':
      return 'Weaver';
  }
}

/**
 * Returns the opponent's assigned group for Yun's ghost pass-through mechanic,
 * or null if groups have not been assigned yet (open table).
 */
export function getOpponentGroup(myGroup: AssignedGroup): 'solid' | 'stripe' | null {
  if (myGroup === 'solid') return 'stripe';
  if (myGroup === 'stripe') return 'solid';
  return null;
}

/**
 * Creates the initial match skill state for a chosen character.
 * Lawrence (2-shot CD), Jebson (3-shot CD), and Yun (3-shot CD) all start at 0 cooldown.
 */
export function createInitialSkillState(characterId: CharacterId): PlayerSkillState {
  const initialCooldown = GAME_CONFIG.skills[characterId].initialCooldown;

  return {
    characterId,
    isArmed: false,
    cooldownRemaining: initialCooldown,
  };
}

/**
 * Returns whether the player is currently allowed to activate their skill.
 * Yun can now activate on both Open Table and Assigned Table.
 */
export function canActivateSkill(
  skill: PlayerSkillState,
  _tableState: 'open' | 'assigned' = 'assigned'
): boolean {
  if (skill.cooldownRemaining > 0) return false;
  return true;
}

/**
 * Toggles skill armed state before shooting.
 * Lawrence and Yun can toggle freely before shooting; Jebson's Trajectory Insight
 * locks once activated until the shot is actually fired (prevents free-preview exploits).
 */
export function toggleSkillArmed(
  skill: PlayerSkillState,
  tableState: 'open' | 'assigned' = 'assigned'
): PlayerSkillState {
  if (skill.isArmed) {
    if (skill.characterId === 'jebson') {
      return skill;
    }
    return { ...skill, isArmed: false };
  }
  if (!canActivateSkill(skill, tableState)) {
    return skill;
  }
  return { ...skill, isArmed: true };
}

export function disarmSkill(skill: PlayerSkillState): PlayerSkillState {
  if (!skill.isArmed) return skill;
  return { ...skill, isArmed: false };
}

/**
 * Computes final shot parameters when a player releases a stroke.
 * Lawrence now fires with zero angular drift (+50% power + first-hit shockwave).
 */
export function computeShotExecutionParams(
  skill: PlayerSkillState,
  baseAngleRad: number,
  _normalizedPower: number
): ShotExecutionParams {
  if (!skill.isArmed) {
    return {
      angleRad: baseAngleRad,
      powerMultiplier: 1,
      appliedDeviationDeg: 0,
      triggeredSkill: null,
    };
  }
  return {
    angleRad: baseAngleRad,
    powerMultiplier:
      skill.characterId === 'lawrence'
        ? GAME_CONFIG.skills.lawrence.powerMultiplier
        : 1,
    appliedDeviationDeg: 0,
    triggeredSkill: skill.characterId,
  };
}

/**
 * Immediately resets Lawrence's cooldown to 0 when his empowered shot legally pots an own ball.
 */
export function refreshLawrenceCooldown(skill: PlayerSkillState): PlayerSkillState {
  if (skill.characterId !== 'lawrence') return skill;
  return {
    ...skill,
    cooldownRemaining: 0,
  };
}

/**
 * Reduces Rudeus's cooldown by `amount` (1 per legally pocketed own ball).
 */
export function reduceRudeusCooldown(
  skill: PlayerSkillState,
  amount = 1
): PlayerSkillState {
  if (skill.characterId !== 'rudeus' || skill.cooldownRemaining <= 0) return skill;
  return {
    ...skill,
    cooldownRemaining: Math.max(0, skill.cooldownRemaining - Math.max(1, amount)),
  };
}

export type RudeusCueChoice =
  | { kind: 'main' }
  | { kind: 'clone'; index: number };

export interface RudeusCueSelectionResult {
  cue: Vec2;
  remainingClones: Vec2[];
  vanished: Vec2[];
}

/**
 * Resolves the second-stage cue-ball choice. Choosing a clone promotes it to the
 * real cue ball, removes the old cue ball, and keeps every other clone in place.
 * Choosing the original cue ball clears all remaining clones.
 */
export function resolveRudeusCueSelection(
  mainPos: Vec2,
  savedClones: Vec2[],
  choice: RudeusCueChoice
): RudeusCueSelectionResult | null {
  if (choice.kind === 'main') {
    return {
      cue: { ...mainPos },
      remainingClones: [],
      vanished: savedClones.map((p) => ({ ...p })),
    };
  }
  const chosen = savedClones[choice.index];
  if (!chosen) return null;
  return {
    cue: { ...chosen },
    remainingClones: savedClones
      .filter((_, index) => index !== choice.index)
      .map((p) => ({ ...p })),
    vanished: [{ ...mainPos }],
  };
}

/**
 * Reze leaves a passive bomb after legal scoring, but never on a shot that scored through
 * a burn: either the active missile or a passive table bomb incinerated an object ball.
 */
export function shouldSpawnRezeBomb(input: {
  characterId: CharacterId;
  isFoul: boolean;
  legallyPocketedOwnCount: number;
  isGameOver: boolean;
  /** Object balls incinerated by Reze's missile or passive bomb during this shot. */
  burnedBallIds: readonly number[] | undefined;
  activeOwnedBombCount: number;
}): boolean {
  return (
    input.characterId === 'reze' &&
    !input.isFoul &&
    input.legallyPocketedOwnCount > 0 &&
    !input.isGameOver &&
    !input.burnedBallIds?.length &&
    input.activeOwnedBombCount < GAME_CONFIG.skills.reze.maxActiveBombsPerPlayer
  );
}

/** Only Reze's own turn can burn balls on a passive bomb; the opponent always gets a same-direction boost. */
export function isRezeBombBurnBall(input: {
  ruleMode: RuleMode;
  currentPlayer: PlayerId;
  owner: PlayerId;
  ownerGroup: AssignedGroup;
  remainingOwnGroupCount: number;
  ball: Pick<Ball, 'id' | 'group'>;
}): boolean {
  if (input.currentPlayer !== input.owner) return false;
  if (input.ruleMode === 'snooker') return input.ball.id > 0;
  if (input.ownerGroup !== null) {
    if (input.ball.group === input.ownerGroup) return true;
    return input.ball.group === 'eight' && input.remainingOwnGroupCount === 0;
  }
  return input.ball.group !== 'eight';
}

/**
 * Immediately resets Esdeath's cooldown to 0 when her Frost Domain shot legally pots an own ball.
 */
export function refreshEsdeathCooldown(skill: PlayerSkillState): PlayerSkillState {
  if (skill.characterId !== 'esdeath') return skill;
  return {
    ...skill,
    cooldownRemaining: 0,
  };
}

/**
 * Updates cooldown at the exact moment a shot is fired:
 * - If armed: disarms and enters character's cooldown.
 * - If not armed (normal shot): decrements remaining cooldown by 1 down to 0.
 * - Celeste (Madeline) never ticks on any shot during her casting turn; from
 *   later turns onward every fired shot decrements her cooldown by 1 down to 0.
 */
export function onShotFiredSkillUpdate(
  skill: PlayerSkillState,
  _ruleMode: RuleMode = 'eight_ball',
  castThisTurn = false,
  extraCooldownShots = 0
): PlayerSkillState {
  const maxCooldown =
    GAME_CONFIG.skills[skill.characterId].cooldownShots + Math.max(0, extraCooldownShots);

  if (skill.isArmed) {
    return {
      ...skill,
      isArmed: false,
      cooldownRemaining: maxCooldown,
    };
  }

  // Madeline's casting turn stays frozen, including continuation shots.
  if (skill.characterId === 'celeste' && castThisTurn) {
    return skill;
  }

  return {
    ...skill,
    cooldownRemaining: Math.max(0, skill.cooldownRemaining - 1),
  };
}

export interface ShotSkillUpdate {
  skill: PlayerSkillState;
  castThisTurn: boolean;
}

/**
 * Applies one shot's skill update and records whether Madeline cast during the
 * current turn. The marker keeps every remaining shot of the casting turn frozen
 * and is cleared by the caller when the turn changes or the match resets.
 */
export function applyShotSkillUpdate(
  skill: PlayerSkillState,
  ruleMode: RuleMode,
  castThisTurn: boolean,
  skillTriggered: CharacterId | null
): ShotSkillUpdate {
  const armedSkill =
    skillTriggered !== null ? { ...skill, isArmed: true } : { ...skill, isArmed: false };
  return {
    skill: onShotFiredSkillUpdate(armedSkill, ruleMode, castThisTurn),
    castThisTurn: castThisTurn || skillTriggered === 'celeste',
  };
}

/**
 * Ensures both players' skills are disarmed after a shot resolves.
 */
export function disarmAllSkills(
  skills: Record<PlayerId, PlayerSkillState>
): Record<PlayerId, PlayerSkillState> {
  return {
    1: disarmSkill(skills[1]),
    2: disarmSkill(skills[2]),
  };
}
