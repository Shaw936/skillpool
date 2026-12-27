import type { Ball, MatchState, PlayerId, RuleMode } from './types/game';

export const SHOT_HIGHLIGHT_EVENT = 'skillpool:highlight';

export interface ShotHighlightDetail {
  bank: boolean;
  pots: number;
  combo: number;
  finish: boolean;
}

export interface ShotHighlightTracker {
  gameKey: string | number | null;
  comboPlayer: PlayerId | null;
  combo: number;
  lastSettlementKey: string | null;
}

export interface CushionHitLike {
  ballId: number;
  isJaw?: boolean;
  segmentId?: string;
}

export interface ShotHighlightTelemetry {
  cushionCollisions: readonly CushionHitLike[];
  pocketedBallIds: readonly number[];
  firstContactBallId?: number | null;
  realCueFirstContactBallId?: number | null;
  rezeBurnedBallIds?: readonly number[];
  rezeMissileDetonated?: boolean;
}

export function createShotHighlightTracker(
  gameKey: string | number | null = null
): ShotHighlightTracker {
  return resetShotHighlightTracker(gameKey);
}

export function resetShotHighlightTracker(
  gameKey: string | number | null = null
): ShotHighlightTracker {
  return {
    gameKey,
    comboPlayer: null,
    combo: 0,
    lastSettlementKey: null,
  };
}

/** Stable within one match, unique per stroke (shotsTaken changes even when the player keeps the turn). */
export function getShotSettlementKey(
  match: Pick<MatchState, 'turnNumber' | 'players' | 'phase'>
): string {
  return `${match.turnNumber}:${match.players[1].shotsTaken}:${match.players[2].shotsTaken}:${match.phase}`;
}

export function isShotHighlight(
  detail: ShotHighlightDetail | null | undefined
): detail is ShotHighlightDetail {
  if (!detail) return false;
  return Boolean(detail.bank || detail.finish || detail.pots >= 2 || detail.combo >= 2);
}

/** True only when one of this shot's legally scored object balls actually banked off a rail first. */
export function didScoredBallBank(
  scoredBallIds: readonly number[],
  telemetry: ShotHighlightTelemetry
): boolean {
  const pocketed = new Set(telemetry.pocketedBallIds);
  const burned = new Set(telemetry.rezeBurnedBallIds ?? []);
  const scored = new Set(
    scoredBallIds.filter((id) => id > 0 && pocketed.has(id) && !burned.has(id))
  );
  if (scored.size === 0) return false;
  return telemetry.cushionCollisions.some(
    (hit) =>
      scored.has(hit.ballId) &&
      hit.isJaw !== true &&
      !hit.segmentId?.startsWith('frost-seal')
  );
}

export interface ScoredBallIdsInput {
  ruleMode: RuleMode;
  before: MatchState;
  after: MatchState;
  balls: readonly Ball[];
  telemetry: ShotHighlightTelemetry;
  isFoul: boolean;
  scoredCount: number;
  lawrenceSkillActive?: boolean;
}

/**
 * Maps the rules evaluator's legallyPocketedOwnCount back to the exact object-ball IDs
 * so a bank on an unrelated (e.g. opponent) ball cannot celebrate a direct pot.
 */
export function getLegallyScoredBallIds(input: ScoredBallIdsInput): number[] {
  const count = Math.max(0, Math.floor(input.scoredCount));
  if (input.isFoul || count === 0) return [];

  const pocketed = Array.from(new Set(input.telemetry.pocketedBallIds));
  let ids: number[] = [];

  if (input.ruleMode === 'snooker') {
    const target = input.before.snooker;
    if (!target) return [];
    const reds = pocketed.filter((id) => id >= 1 && id <= 15);
    const colors = pocketed.filter((id) => id >= 21 && id <= 26);
    const wasRezeBlast = Boolean(
      input.telemetry.rezeMissileDetonated || input.telemetry.rezeBurnedBallIds?.length
    );
    const firstHit =
      input.telemetry.realCueFirstContactBallId ?? input.telemetry.firstContactBallId;

    if (target.targetPhase === 'red') {
      ids = [...reds, ...(wasRezeBlast ? colors : [])];
    } else if (target.targetPhase === 'color') {
      if (input.lawrenceSkillActive && !wasRezeBlast) {
        const primary =
          firstHit != null && colors.includes(firstHit) ? firstHit : colors[0];
        ids = primary === undefined ? [] : [primary];
      } else {
        ids = [...colors, ...(wasRezeBlast ? reds : [])];
      }
    } else if (input.lawrenceSkillActive && !wasRezeBlast) {
      ids = colors.includes(target.endgameNextColorId)
        ? [target.endgameNextColorId]
        : [];
    } else {
      ids = colors;
    }
    return ids.length === count ? ids : [];
  }

  const pocketedObjects = pocketed.filter((id) => id > 0);
  if (input.before.isBreakShot) {
    ids = pocketedObjects.filter((id) => (id >= 1 && id <= 7) || (id >= 9 && id <= 15));
    return ids.length === count ? ids : [];
  }

  const shooterId = input.before.currentPlayer;
  if (input.before.tableState === 'open') {
    const lockedGroup = input.after.players[shooterId].group;
    if (lockedGroup !== null) {
      ids = pocketed.filter(
        (id) => input.balls.find((ball) => ball.id === id)?.group === lockedGroup
      );
    }
  } else {
    const group = input.before.players[shooterId].group;
    if (group !== null) {
      const ownPocketed = pocketed.filter(
        (id) => input.balls.find((ball) => ball.id === id)?.group === group
      );
      const ownRemaining = input.balls.filter(
        (ball) => ball.group === group && !ball.pocketed
      ).length;
      const wasOnEightBall = ownRemaining + ownPocketed.length === 0;
      ids = wasOnEightBall
        ? pocketed.includes(8)
          ? [8]
          : []
        : ownPocketed;
    }
  }
  return ids.length === count ? ids : [];
}

export interface SettleShotHighlightInput {
  gameKey: string | number;
  settlementKey: string;
  shooterId: PlayerId;
  isFoul: boolean;
  isGameOver: boolean;
  scoredCount: number;
  scoredBallIds?: readonly number[];
  telemetry: ShotHighlightTelemetry;
}

export interface ShotHighlightResult {
  tracker: ShotHighlightTracker;
  detail: ShotHighlightDetail | null;
  isHighlight: boolean;
  duplicate: boolean;
}

/** Authoritative settlement: updates combo/anti-duplicate state and returns the exact event payload. */
export function settleShotHighlights(
  tracker: ShotHighlightTracker,
  shot: SettleShotHighlightInput
): ShotHighlightResult {
  const gameChanged = tracker.gameKey !== shot.gameKey;
  const lastKey = gameChanged ? null : tracker.lastSettlementKey;
  if (lastKey === shot.settlementKey) {
    return { tracker, detail: null, isHighlight: false, duplicate: true };
  }

  const comboPlayer = gameChanged ? null : tracker.comboPlayer;
  const previousCombo = gameChanged ? 0 : tracker.combo;
  const pots = shot.isFoul ? 0 : Math.max(0, Math.floor(shot.scoredCount));
  const scoring = pots > 0;
  const combo = scoring
    ? comboPlayer === shot.shooterId
      ? previousCombo + 1
      : 1
    : 0;
  const detail: ShotHighlightDetail = {
    bank: scoring && didScoredBallBank(shot.scoredBallIds ?? [], shot.telemetry),
    pots: scoring ? pots : 0,
    combo: scoring ? combo : 0,
    finish: Boolean(shot.isGameOver),
  };
  const nextTracker: ShotHighlightTracker = {
    gameKey: shot.gameKey,
    comboPlayer: scoring && !shot.isGameOver ? shot.shooterId : null,
    combo: scoring && !shot.isGameOver ? combo : 0,
    lastSettlementKey: shot.settlementKey,
  };
  return {
    tracker: nextTracker,
    detail,
    isHighlight: isShotHighlight(detail),
    duplicate: false,
  };
}

export interface SyncShotHighlightInput {
  gameKey: string | number;
  settlementKey: string;
  shooterId: PlayerId;
  detail: ShotHighlightDetail;
}

/** Non-authoritative (online opponent/spectator): mirrors combo state from the resolved shot. */
export function syncShotHighlights(
  tracker: ShotHighlightTracker,
  shot: SyncShotHighlightInput
): { tracker: ShotHighlightTracker; accepted: boolean; isHighlight: boolean } {
  const base =
    tracker.gameKey === shot.gameKey ? tracker : resetShotHighlightTracker(shot.gameKey);
  if (base.lastSettlementKey === shot.settlementKey) {
    return { tracker: base, accepted: false, isHighlight: false };
  }
  const scoring = shot.detail.pots > 0 && shot.detail.combo > 0;
  return {
    tracker: {
      gameKey: shot.gameKey,
      comboPlayer: scoring && !shot.detail.finish ? shot.shooterId : null,
      combo: scoring && !shot.detail.finish ? shot.detail.combo : 0,
      lastSettlementKey: shot.settlementKey,
    },
    accepted: true,
    isHighlight: isShotHighlight(shot.detail),
  };
}

export function emitShotHighlight(detail: ShotHighlightDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ShotHighlightDetail>(SHOT_HIGHLIGHT_EVENT, {
      detail: {
        bank: detail.bank,
        pots: detail.pots,
        combo: detail.combo,
        finish: detail.finish,
      },
    })
  );
}
