import { GAME_CONFIG } from '../config/gameConfig';
import type {
  AssignedGroup,
  CharacterId,
  PlayerId,
  PlayerSkillState,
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

export function formatCharacterName(id: CharacterId): string {
  switch (id) {
    case 'lawrence':
      return 'Lawrence';
    case 'jebson':
      return 'Jebson';
    case 'yun':
      return 'Yun';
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
  const initialCooldown =
    characterId === 'lawrence'
      ? GAME_CONFIG.skills.lawrence.initialCooldown
      : characterId === 'jebson'
        ? GAME_CONFIG.skills.jebson.initialCooldown
        : GAME_CONFIG.skills.yun.initialCooldown;

  return {
    characterId,
    isArmed: false,
    cooldownRemaining: initialCooldown,
  };
}

/**
 * Returns whether the player is currently allowed to activate their skill.
 * Yun cannot activate Ghost Cue while the table is still Open (`tableState === 'open'`).
 */
export function canActivateSkill(
  skill: PlayerSkillState,
  tableState: 'open' | 'assigned' = 'assigned'
): boolean {
  if (skill.cooldownRemaining > 0) return false;
  if (skill.characterId === 'yun' && tableState !== 'assigned') return false;
  return true;
}

/**
 * Toggles skill armed state before shooting (free to toggle on/off with no cost until shot fires).
 */
export function toggleSkillArmed(
  skill: PlayerSkillState,
  tableState: 'open' | 'assigned' = 'assigned'
): PlayerSkillState {
  if (skill.isArmed) {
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
 * Returns Lawrence's fixed maximum angular deviation (degrees).
 */
export function getLawrenceMaxDeviationDeg(): number {
  return GAME_CONFIG.skills.lawrence.fixedDeviationDeg;
}

/**
 * Computes final shot parameters when a player releases a stroke.
 * Accepts an optional `randomValue` in [0, 1) for deterministic testing.
 */
export function computeShotExecutionParams(
  skill: PlayerSkillState,
  baseAngleRad: number,
  _normalizedPower: number,
  randomValue = Math.random()
): ShotExecutionParams {
  if (skill.characterId === 'lawrence' && skill.isArmed) {
    const maxDeg = getLawrenceMaxDeviationDeg();
    // Uniform random in [-maxDeg, +maxDeg]
    const signedDeg = (randomValue * 2 - 1) * maxDeg;
    const offsetRad = (signedDeg * Math.PI) / 180;
    return {
      angleRad: baseAngleRad + offsetRad,
      powerMultiplier: GAME_CONFIG.skills.lawrence.powerMultiplier,
      appliedDeviationDeg: signedDeg,
      triggeredSkill: 'lawrence',
    };
  }

  if (skill.characterId === 'jebson' && skill.isArmed) {
    return {
      angleRad: baseAngleRad,
      powerMultiplier: 1,
      appliedDeviationDeg: 0,
      triggeredSkill: 'jebson',
    };
  }

  if (skill.characterId === 'yun' && skill.isArmed) {
    return {
      angleRad: baseAngleRad,
      powerMultiplier: 1,
      appliedDeviationDeg: 0,
      triggeredSkill: 'yun',
    };
  }

  return {
    angleRad: baseAngleRad,
    powerMultiplier: 1,
    appliedDeviationDeg: 0,
    triggeredSkill: null,
  };
}

/**
 * Updates cooldown at the exact moment a shot is fired:
 * - If armed: disarms and enters character's cooldown (Lawrence: 2, Jebson: 3, Yun: 3).
 * - If not armed (normal shot): decrements remaining cooldown by 1 down to 0.
 */
export function onShotFiredSkillUpdate(skill: PlayerSkillState): PlayerSkillState {
  const maxCooldown =
    skill.characterId === 'lawrence'
      ? GAME_CONFIG.skills.lawrence.cooldownShots
      : skill.characterId === 'jebson'
        ? GAME_CONFIG.skills.jebson.cooldownShots
        : GAME_CONFIG.skills.yun.cooldownShots;

  if (skill.isArmed) {
    return {
      ...skill,
      isArmed: false,
      cooldownRemaining: maxCooldown,
    };
  }

  return {
    ...skill,
    cooldownRemaining: Math.max(0, skill.cooldownRemaining - 1),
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
