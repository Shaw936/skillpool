import type {
  Ball,
  CharacterId,
  MatchState,
  PlayerId,
  RuleMode,
  ShotTelemetry,
} from './types/game';
import {
  didScoredBallBank,
  isShotHighlight,
  type ShotHighlightDetail,
} from './shotHighlights';
import { filterOwnTargetPotIds, findSkillPot } from './skillPot';

/** Per-side totals for one match. Stored on MatchState.recap so every snapshot carries it. */
export interface SideRecap {
  pots: number;
  bestCombo: number;
  maxPots: number;
  banks: number;
  skillPots: number;
  bestBreak: number;
  highlights: number;
}

export const EMPTY_SIDE_RECAP: Readonly<SideRecap> = Object.freeze({
  pots: 0,
  bestCombo: 0,
  maxPots: 0,
  banks: 0,
  skillPots: 0,
  bestBreak: 0,
  highlights: 0,
});

/** Missing recap (older snapshots, fresh matches) reads as all zeros. */
export function getSideRecap(match: MatchState, id: PlayerId): SideRecap {
  const recap = match.recap?.[id];
  return recap ? { ...recap } : { ...EMPTY_SIDE_RECAP };
}

export interface BestShot extends ShotHighlightDetail {
  number: number;
  skill: boolean;
}

// Keep one real stroke per side, never combine maxima from different shots.
export function recordBestShot(before: MatchState, after: MatchState, id: PlayerId,
  detail: ShotHighlightDetail, skill: boolean): MatchState['bestShots'] {
  if (!detail.pots || (!skill && !isShotHighlight(detail))) return before.bestShots;
  const shot = { ...detail, number: after.players[id].shotsTaken, skill };
  const previous = before.bestShots?.[id];
  const weight = (s: BestShot) => 3 * (s.pots - 1) + 2 * Number(s.bank) +
    Number(s.skill) + Math.min(6, s.combo - 1) + Number(s.finish);
  if (previous && weight(previous) > weight(shot)) return before.bestShots;
  return { ...before.bestShots, [id]: shot };
}

export interface RecapShot {
  ruleMode: RuleMode;
  shooterId: PlayerId;
  /** Pre-shot authoritative state (own-group filtering, same input as the settlement). */
  before: MatchState;
  /** Post-shot authoritative state from the rules evaluator, before recap is attached. */
  after: MatchState;
  balls: readonly Pick<Ball, 'id' | 'group'>[];
  character: CharacterId;
  /**
   * True when the shooter's skill was actually active on this stroke.
   * Passive skills (Reze/Celeste) are still gated by recorded physical influence in findSkillPot.
   */
  skillActive: boolean;
  isFoul: boolean;
  scoredCount: number;
  scoredBallIds: readonly number[];
  telemetry: ShotTelemetry;
  detail: ShotHighlightDetail;
}

/**
 * Accumulates one authoritative stroke settlement. Fouls (including illegal eight-ball
 * losses and break-shot fouls) add nothing. A legal game-ending eight-ball is a normal
 * scoring shot and is included. Free airborne grapple maneuvers never reach this function
 * because they are not strokes.
 */
export function accumulateRecap(
  prev: MatchState['recap'],
  shot: RecapShot
): Record<PlayerId, SideRecap> {
  const next: Record<PlayerId, SideRecap> = {
    1: prev?.[1] ? { ...prev[1] } : { ...EMPTY_SIDE_RECAP },
    2: prev?.[2] ? { ...prev[2] } : { ...EMPTY_SIDE_RECAP },
  };
  if (shot.isFoul) return next;

  const side = next[shot.shooterId];
  const pots = Math.max(0, Math.floor(shot.scoredCount));
  side.pots += pots;
  side.maxPots = Math.max(side.maxPots, pots);
  side.bestCombo = Math.max(side.bestCombo, Math.max(0, Math.floor(shot.detail.combo)));

  // Each legally scored target that hit a real rail before dropping is one bank.
  side.banks += shot.scoredBallIds.filter((id) =>
    didScoredBallBank([id], shot.telemetry)
  ).length;

  // Only balls this stroke's telemetry attributes to the shooter's skill count.
  const ownTargets = filterOwnTargetPotIds(
    shot.ruleMode,
    shot.before,
    shot.shooterId,
    shot.scoredBallIds,
    shot.balls
  );
  side.skillPots += ownTargets.filter(
    (id) => findSkillPot(shot.character, shot.skillActive, [id], shot.telemetry) === id
  ).length;

  // Snooker: points in the current visit. Eight-ball: own balls potted in the current visit.
  const breakNow =
    shot.ruleMode === 'snooker'
      ? shot.after.snooker?.currentBreak ?? 0
      : shot.after.players[shot.shooterId]?.streakCount ?? 0;
  side.bestBreak = Math.max(side.bestBreak, Math.max(0, Math.floor(breakNow)));

  // shotSettlement is de-duplicated by its caller, so each highlight stroke adds once.
  if (isShotHighlight(shot.detail)) side.highlights += 1;

  return next;
}

/**
 * Simple, tunable grading. Win bonus is deliberately small; skills are optional.
 * Snooker break points are scaled to roughly "pots" (18-ball scale) so both modes grade alike.
 */
export const GRADE_TUNING = {
  perPot: 1,
  perEightBallBreakBall: 1,
  perSnookerBreakPoint: 0.2,
  perExtraMultiPot: 1.5,
  perExtraCombo: 0.75,
  perBank: 1.5,
  perSkillPot: 0.5,
  skillPotCap: 3,
  perHighlight: 0.5,
  winBonus: 2,
  sPlusAt: 32,
  sAt: 23,
  aAt: 15,
  bAt: 8,
} as const;

export type SideGrade = 'S+' | 'S' | 'A' | 'B' | 'C';

export function getGrade(match: MatchState, id: PlayerId): SideGrade {
  const r = getSideRecap(match, id);
  const t = GRADE_TUNING;
  const snooker =
    (match.ruleMode ?? (match.snooker ? 'snooker' : 'eight_ball')) === 'snooker';
  const score =
    r.pots * t.perPot +
    r.bestBreak *
      (snooker ? t.perSnookerBreakPoint : t.perEightBallBreakBall) +
    Math.max(0, r.maxPots - 1) * t.perExtraMultiPot +
    Math.max(0, r.bestCombo - 1) * t.perExtraCombo +
    r.banks * t.perBank +
    Math.min(Math.max(0, r.skillPots), t.skillPotCap) * t.perSkillPot +
    r.highlights * t.perHighlight +
    (match.winner === id ? t.winBonus : 0);

  if (score >= t.sPlusAt) return 'S+';
  if (score >= t.sAt) return 'S';
  if (score >= t.aAt) return 'A';
  if (score >= t.bAt) return 'B';
  return 'C';
}
