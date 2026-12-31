import { GAME_CONFIG } from '../config/gameConfig';
import type { Locale } from '../i18n/translations';
import type {
  AssignedGroup,
  CharacterId,
  PlayerId,
  PlayerSkillState,
  RuleMode,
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
 * - Celeste (Madeline) never ticks on a shot; her cooldown settles at turn end
 *   and on legal scoring shots that keep her turn alive after the casting turn.
 */
export function onShotFiredSkillUpdate(
  skill: PlayerSkillState,
  ruleMode: RuleMode = 'eight_ball'
): PlayerSkillState {
  const maxCooldown =
    skill.characterId === 'jebson' && ruleMode === 'snooker'
      ? GAME_CONFIG.skills.jebson.snookerCooldownShots
      : GAME_CONFIG.skills[skill.characterId].cooldownShots;

  if (skill.isArmed) {
    return {
      ...skill,
      isArmed: false,
      cooldownRemaining: maxCooldown,
    };
  }

  // Madeline's cooldown never ticks from merely taking a shot.
  if (skill.characterId === 'celeste') {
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
 * Applies one shot's skill update and advances Madeline's per-turn cast marker.
 * The marker is supplied by the caller's current turn state; it stays true across
 * every streak shot once she casts and is cleared by the caller on turn change/reset.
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
    skill: onShotFiredSkillUpdate(armedSkill, ruleMode),
    castThisTurn: castThisTurn || skillTriggered === 'celeste',
  };
}

/**
 * After the casting turn, each legal scoring shot that keeps Celeste at the table
 * reduces her cooldown by 1. The casting turn itself remains completely frozen.
 */
export function reduceCelesteCooldown(
  skill: PlayerSkillState,
  castThisTurn: boolean
): PlayerSkillState {
  if (
    skill.characterId !== 'celeste' ||
    castThisTurn ||
    skill.cooldownRemaining <= 0
  ) {
    return skill;
  }
  return {
    ...skill,
    cooldownRemaining: skill.cooldownRemaining - 1,
  };
}

export interface CelesteShotSettlement {
  isFoul: boolean;
  legallyPocketedOwnCount: number;
  continuesTurn: boolean;
  gameOver: boolean;
}

/**
 * Applies Celeste's post-shot cooldown rule: only a non-foul legal own-ball pot that
 * keeps her at the table (and does not end the game) ticks cooldown, never on her cast turn.
 * Turn-end ticks are handled separately by onTurnEndedSkillUpdate.
 */
export function settleCelesteCooldownAfterShot(
  skill: PlayerSkillState,
  castThisTurn: boolean,
  shot: CelesteShotSettlement
): PlayerSkillState {
  if (
    shot.isFoul ||
    shot.legallyPocketedOwnCount <= 0 ||
    !shot.continuesTurn ||
    shot.gameOver
  ) {
    return skill;
  }
  return reduceCelesteCooldown(skill, castThisTurn);
}

/**
 * Settles Celeste's turn-end cooldown tick. The casting turn is frozen; each later
 * own turn that passes control to the opponent reduces the cooldown by exactly 1.
 */
export function onTurnEndedSkillUpdate(
  skill: PlayerSkillState,
  castThisTurn: boolean
): PlayerSkillState {
  if (skill.characterId !== 'celeste' || castThisTurn || skill.cooldownRemaining <= 0) {
    return skill;
  }
  return {
    ...skill,
    cooldownRemaining: skill.cooldownRemaining - 1,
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
