import { GAME_CONFIG } from '../config/gameConfig';
import type {
  Ball,
  CharacterId,
  PlayerId,
  PlayerSkillState,
  Vec2,
  WeaverLinkState,
} from '../types/game';

/** A fresh selection flow for Weaver: neither ball has been picked yet. */
export function createWeaverLinkDraft(owner: PlayerId): WeaverLinkState {
  return { owner, firstBallId: null, secondBallId: null };
}

/** Only on-table, non-cue object balls can be linked. Clone cue balls are never eligible. */
export function isWeaverLinkBall(ball: Pick<Ball, 'id' | 'pocketed' | 'isClone'>): boolean {
  return ball.id > 0 && !ball.pocketed && !ball.isClone;
}

/**
 * Adds a table-ball selection to a draft. Invalid clicks, the cue ball, pocketed balls,
 * clones, and choosing the first ball twice leave the draft unchanged.
 */
export function addWeaverSelection(
  link: WeaverLinkState,
  ballId: number,
  balls: readonly Pick<Ball, 'id' | 'pocketed' | 'isClone'>[]
): WeaverLinkState {
  const ball = balls.find((candidate) => candidate.id === ballId);
  if (!ball || !isWeaverLinkBall(ball)) return link;
  if (link.firstBallId === null) {
    return { ...link, firstBallId: ballId };
  }
  if (
    link.secondBallId === null &&
    ballId !== link.firstBallId
  ) {
    return { ...link, secondBallId: ballId };
  }
  return link;
}

/** Next step in the selection flow, or null once the pair is complete. */
export function getWeaverPickStage(
  link: WeaverLinkState | null | undefined
): 'first' | 'second' | null {
  if (!link) return null;
  if (link.firstBallId === null) return 'first';
  if (link.secondBallId === null) return 'second';
  return null;
}

/** Both IDs exist, are distinct positive ball IDs, and belong to a valid owner. */
export function isCompleteWeaverLink(
  link: WeaverLinkState | null | undefined
): link is WeaverLinkState & { firstBallId: number; secondBallId: number } {
  return Boolean(
    link &&
      (link.owner === 1 || link.owner === 2) &&
      Number.isInteger(link.firstBallId) &&
      Number.isInteger(link.secondBallId) &&
      link.firstBallId !== null &&
      link.secondBallId !== null &&
      link.firstBallId > 0 &&
      link.secondBallId > 0 &&
      link.firstBallId !== link.secondBallId
  );
}

/** Validates a link received through Realtime (plain JSON and no dangling selections). */
export function parseWeaverLink(raw: unknown): WeaverLinkState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (value.owner !== 1 && value.owner !== 2) return null;
  const first = value.firstBallId;
  const second = value.secondBallId;
  const validBall = (id: unknown): id is number | null =>
    id === null || (typeof id === 'number' && Number.isInteger(id) && id > 0);
  if (!validBall(first) || !validBall(second)) return null;
  if (first === null && second !== null) return null;
  if (first !== null && second !== null && first === second) return null;
  return { owner: value.owner, firstBallId: first, secondBallId: second };
}

/** Clones a link so preview / shot snapshots never retain mutable refs. */
export function cloneWeaverLink(link: WeaverLinkState | null | undefined): WeaverLinkState | null {
  return link ? { ...link } : null;
}

/**
 * Counterweave's first-contact exception: on Vera's skill shot, hitting a linked ball
 * first is not a wrong-ball foul when its partner is a legal target for this shot.
 * Unrelated balls, malformed/foreign links, and illegal partners receive no exemption.
 */
export function isWeaverFirstContactExempt(
  link: WeaverLinkState | null | undefined,
  shooterId: PlayerId,
  firstHitBallId: number | null,
  isLegalTarget: (ballId: number) => boolean
): boolean {
  if (
    firstHitBallId === null ||
    !isCompleteWeaverLink(link) ||
    link.owner !== shooterId
  ) {
    return false;
  }
  const partnerBallId =
    firstHitBallId === link.firstBallId
      ? link.secondBallId
      : firstHitBallId === link.secondBallId
        ? link.firstBallId
        : null;
  return partnerBallId !== null && isLegalTarget(partnerBallId);
}

export interface WeaverTransfer {
  hitBallId: number;
  otherBallId: number;
  impulse: Vec2;
}

/**
 * Given the exact impulse delivered to collision ball A, returns the reversed impulse
 * that belongs to the linked partner. The collision itself has already been resolved
 * normally: the struck linked ball keeps that result, and its partner receives an
 * additional opposite vector (not replacing either ball's existing velocity).
 */
export function computeWeaverTransfer(
  link: WeaverLinkState,
  ballAId: number,
  ballBId: number,
  impulseOnA: Vec2,
  scale = GAME_CONFIG.skills.weaver.impulseTransferScale
): WeaverTransfer | null {
  if (!isCompleteWeaverLink(link)) return null;
  const first = link.firstBallId;
  const second = link.secondBallId;
  let hitBallId: number;
  let otherBallId: number;
  let received: Vec2;
  if (ballAId === first || ballAId === second) {
    hitBallId = ballAId;
    otherBallId = ballAId === first ? second : first;
    received = impulseOnA;
  } else if (ballBId === first || ballBId === second) {
    hitBallId = ballBId;
    otherBallId = ballBId === first ? second : first;
    received = { x: -impulseOnA.x, y: -impulseOnA.y };
  } else {
    return null;
  }
  return {
    hitBallId,
    otherBallId,
    impulse: { x: -received.x * scale, y: -received.y * scale },
  };
}

/** Passive: refresh after a legal shot that legally potted at least two target balls. */
export function shouldRefreshWeaverCooldown(input: {
  characterId: CharacterId;
  isFoul: boolean;
  legallyPocketedOwnCount: number;
  isGameOver: boolean;
}): boolean {
  return (
    input.characterId === 'weaver' &&
    !input.isFoul &&
    input.legallyPocketedOwnCount >= GAME_CONFIG.skills.weaver.passiveMinTargetPots &&
    !input.isGameOver
  );
}

/** Immediately readies Weaver's active skill after the passive condition is met. */
export function refreshWeaverCooldown(skill: PlayerSkillState): PlayerSkillState {
  if (skill.characterId !== 'weaver' || skill.cooldownRemaining === 0) return skill;
  return { ...skill, cooldownRemaining: 0 };
}
