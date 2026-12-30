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

/** Personal totals for one seat in team modes. Stored on MatchState.seatRecap keyed by seat id. */
export interface SeatRecap extends SideRecap {
  shotsTaken: number;
  foulsCommitted: number;
  bestShot?: BestShot;
}

export const EMPTY_SEAT_RECAP: Readonly<SeatRecap> = Object.freeze({
  ...EMPTY_SIDE_RECAP,
  shotsTaken: 0,
  foulsCommitted: 0,
  bestShot: undefined,
});

/**
 * Personal totals for one seat. Until a team has any seatRecap entry (old snapshot),
 * both its cards fall back to the team totals; once it does, a missing teammate entry
 * only means that teammate has not taken a stroke yet.
 */
export function getSeatRecap(match: MatchState, seatId: string, team: PlayerId): SeatRecap {
  const saved = match.seatRecap?.[seatId];
  if (saved) return { ...saved, bestShot: saved.bestShot ? { ...saved.bestShot } : undefined };
  const teamKeyPrefix = team === 1 ? '1' : '2';
  const teamTracked = Boolean(
    match.seatRecap && Object.keys(match.seatRecap).some((key) => key.startsWith(teamKeyPrefix))
  );
  if (teamTracked) return { ...EMPTY_SEAT_RECAP };
  const sideShot = match.bestShots?.[team];
  return {
    ...getSideRecap(match, team),
    shotsTaken: match.players[team].shotsTaken,
    foulsCommitted: match.players[team].foulsCommitted,
    bestShot: sideShot ? { ...sideShot } : undefined,
  };
}

function weight(shot: BestShot): number {
  return 3 * (shot.pots - 1) + 2 * Number(shot.bank) +
    Number(shot.skill) + Math.min(6, shot.combo - 1) + Number(shot.finish);
}

function betterShot(previous: BestShot | undefined, candidate: BestShot): BestShot {
  return previous && weight(previous) > weight(candidate) ? previous : candidate;
}

// Keep one real stroke per side, never combine maxima from different shots.
export function recordBestShot(before: MatchState, after: MatchState, id: PlayerId,
  detail: ShotHighlightDetail, skill: boolean): MatchState['bestShots'] {
  if (!detail.pots || (!skill && !isShotHighlight(detail))) return before.bestShots;
  const shot = { ...detail, number: after.players[id].shotsTaken, skill };
  const previous = before.bestShots?.[id];
  const chosen = betterShot(previous, shot);
  return chosen === previous ? before.bestShots : { ...before.bestShots, [id]: chosen };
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
  /** Explicit break points when the rules reset currentBreak after the stroke (respotted black). */
  breakAfterShot?: number;
}

/** Adds one legal stroke's scoring totals to a private copy `side`. */
function addLegalShot(side: SideRecap, shot: RecapShot): void {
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
      ? shot.breakAfterShot ?? shot.after.snooker?.currentBreak ?? 0
      : shot.after.players[shot.shooterId]?.streakCount ?? 0;
  side.bestBreak = Math.max(side.bestBreak, Math.max(0, Math.floor(breakNow)));

  // shotSettlement is de-duplicated by its caller, so each highlight stroke adds once.
  if (isShotHighlight(shot.detail)) side.highlights += 1;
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
  if (!shot.isFoul) addLegalShot(next[shot.shooterId], shot);
  return next;
}

/**
 * Per-seat settlement for team modes: every stroke counts toward the shooter's own shot
 * total, fouls add only to their foul total, and scoring totals / best shot stay with the
 * seat that actually took the stroke.
 */
export function accumulateSeatRecap(
  prev: MatchState['seatRecap'],
  seatId: string,
  shot: RecapShot,
  skillPot: boolean
): NonNullable<MatchState['seatRecap']> {
  const current = prev?.[seatId] ?? { ...EMPTY_SEAT_RECAP };
  const next: SeatRecap = {
    ...current,
    shotsTaken: current.shotsTaken + 1,
    foulsCommitted: current.foulsCommitted + (shot.isFoul ? 1 : 0),
  };
  if (!shot.isFoul) addLegalShot(next, shot);
  if (shot.detail.pots && (skillPot || isShotHighlight(shot.detail))) {
    next.bestShot = betterShot(current.bestShot, {
      ...shot.detail,
      number: next.shotsTaken,
      skill: skillPot,
    });
  }
  return { ...prev, [seatId]: next };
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
  /** Small grade-score deduction per snooker foul (not applied to eight-ball). */
  perSnookerFoul: 0.5,
  sPlusAt: 32,
  sAt: 23,
  /** Eight-ball high tiers are about half a tier easier than snooker's scale. */
  eightBallSPlusAt: 28,
  eightBallSAt: 20,
  aAt: 15,
  bAt: 8,
} as const;

export type SideGrade = 'S+' | 'S' | 'A' | 'B' | 'C';

function gradeFor(
  r: SideRecap,
  won: boolean,
  snooker: boolean,
  fouls = 0
): SideGrade {
  const t = GRADE_TUNING;
  const score =
    r.pots * t.perPot +
    r.bestBreak *
      (snooker ? t.perSnookerBreakPoint : t.perEightBallBreakBall) +
    Math.max(0, r.maxPots - 1) * t.perExtraMultiPot +
    Math.max(0, r.bestCombo - 1) * t.perExtraCombo +
    r.banks * t.perBank +
    Math.min(Math.max(0, r.skillPots), t.skillPotCap) * t.perSkillPot +
    r.highlights * t.perHighlight +
    (won ? t.winBonus : 0) -
    (snooker ? Math.max(0, fouls) * t.perSnookerFoul : 0);

  const sPlusAt = snooker ? t.sPlusAt : t.eightBallSPlusAt;
  const sAt = snooker ? t.sAt : t.eightBallSAt;
  if (score >= sPlusAt) return 'S+';
  if (score >= sAt) return 'S';
  if (score >= t.aAt) return 'A';
  if (score >= t.bAt) return 'B';
  return 'C';
}

function isSnookerMatch(match: MatchState): boolean {
  return (match.ruleMode ?? (match.snooker ? 'snooker' : 'eight_ball')) === 'snooker';
}

export function getGrade(match: MatchState, id: PlayerId): SideGrade {
  const snooker = isSnookerMatch(match);
  return gradeFor(
    getSideRecap(match, id),
    match.winner === id,
    snooker,
    snooker ? match.players[id].foulsCommitted : 0
  );
}

/** Grade from a seat's own totals; both seats of the winning team receive the win bonus. */
export function getSeatGrade(match: MatchState, seatId: string, team: PlayerId): SideGrade {
  const snooker = isSnookerMatch(match);
  const recap = getSeatRecap(match, seatId, team);
  return gradeFor(
    recap,
    match.winner === team,
    snooker,
    snooker ? recap.foulsCommitted : 0
  );
}
