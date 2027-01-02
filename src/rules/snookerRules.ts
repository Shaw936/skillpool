import { GAME_CONFIG } from '../config/gameConfig';
import { TRANSLATIONS, type Locale } from '../i18n/translations';
import { isWeaverFirstContactExempt } from '../skills/weaver';
import type {
  Ball,
  BallGroup,
  MatchState,
  PlayerId,
  ShotTelemetry,
  Vec2,
  WeaverLinkState,
} from '../types/game';
import { getOpponent, type ShotEvaluationResult } from './eightBallRules';

/** Snooker color ball IDs in official clearance order (Yellow -> Black) */
export const SNOOKER_COLOR_ORDER = [21, 22, 23, 24, 25, 26] as const;

export const SNOOKER_BAULK_X = 220;
export const SNOOKER_D_RADIUS = 80;

export function getSnookerBallGroup(id: number): BallGroup {
  if (id === 0) return 'cue';
  if (id >= 1 && id <= 15) return 'red';
  return 'color';
}

export function getSnookerBallPoints(id: number): number {
  if (id >= 1 && id <= 15) return 1;
  switch (id) {
    case 21:
      return 2; // Yellow
    case 22:
      return 3; // Green
    case 23:
      return 4; // Brown
    case 24:
      return 5; // Blue
    case 25:
      return 6; // Pink
    case 26:
      return 7; // Black
    default:
      return 0;
  }
}

export function getSnookerColorSpot(id: number): Vec2 {
  const { playWidth: W, playHeight: H } = GAME_CONFIG.table;
  const midY = H / 2;
  switch (id) {
    case 21:
      return { x: SNOOKER_BAULK_X, y: midY + SNOOKER_D_RADIUS }; // Yellow (bottom-D)
    case 22:
      return { x: SNOOKER_BAULK_X, y: midY - SNOOKER_D_RADIUS }; // Green (top-D)
    case 23:
      return { x: SNOOKER_BAULK_X, y: midY }; // Brown (center baulk)
    case 24:
      return { x: W / 2, y: midY }; // Blue (table center)
    case 25:
      return { x: 696, y: midY }; // Pink (just left of red apex)
    case 26:
      return { x: 905, y: midY }; // Black (foot spot)
    default:
      return { x: W / 2, y: midY };
  }
}

export function formatSnookerColorName(id: number, locale: Locale): string {
  if (locale === 'en') {
    switch (id) {
      case 21:
        return 'Yellow (2)';
      case 22:
        return 'Green (3)';
      case 23:
        return 'Brown (4)';
      case 24:
        return 'Blue (5)';
      case 25:
        return 'Pink (6)';
      case 26:
        return 'Black (7)';
      default:
        return 'Color';
    }
  }
  switch (id) {
    case 21:
      return '黄球 (2分)';
    case 22:
      return '绿球 (3分)';
    case 23:
      return '棕球 (4分)';
    case 24:
      return '蓝球 (5分)';
    case 25:
      return '粉球 (6分)';
    case 26:
      return '黑球 (7分)';
    default:
      return '彩球';
  }
}

const SHORT_COLOR_NAMES: Record<Locale, Record<number, string>> = {
  zh: { 21: '黄球', 22: '绿球', 23: '棕球', 24: '蓝球', 25: '粉球', 26: '黑球' },
  en: { 21: 'Yellow', 22: 'Green', 23: 'Brown', 24: 'Blue', 25: 'Pink', 26: 'Black' },
};

/** Colour-only name for the floating event callout (no point value). */
function formatSnookerColorShort(id: number, locale: Locale): string {
  return SHORT_COLOR_NAMES[locale][id] ?? (locale === 'zh' ? '彩球' : 'Color');
}

/** Short "next ball" label for snooker callouts. */
function formatNextTargetLabel(
  phase: 'red' | 'color' | 'endgame',
  colorId: number,
  locale: Locale
): string {
  if (phase === 'red') return locale === 'zh' ? '红球' : 'Red';
  if (phase === 'color') return locale === 'zh' ? '任意彩球' : 'Any Color';
  return formatSnookerColorShort(colorId, locale);
}

/**
 * Creates a full 22-ball Snooker rack (1 Cue Ball + 15 Reds + 6 Colors on official spots).
 */
export function createSnookerRack(): Ball[] {
  const r = GAME_CONFIG.physics.ballRadius;
  const d = r * 2 + GAME_CONFIG.physics.rackGap;
  const rowDx = (Math.sqrt(3) / 2) * d;
  const midY = GAME_CONFIG.table.playHeight / 2;

  const balls: Ball[] = [
    // Cue ball starting inside the D-zone
    {
      id: 0,
      group: 'cue',
      x: SNOOKER_BAULK_X - 42,
      y: midY + 32,
      vx: 0,
      vy: 0,
      pocketed: false,
      sinkProgress: 0,
      rollPhase: 0,
      rollAngle: 0,
    },
  ];

  // 15 Reds in a crisp 5-row triangle just right of Pink
  const apexX = 728;
  let redId = 1;
  for (let row = 0; row < 5; row++) {
    const x = apexX + row * rowDx;
    for (let col = 0; col <= row; col++) {
      const y = midY + (col - row / 2) * d;
      balls.push({
        id: redId++,
        group: 'red',
        x,
        y,
        vx: 0,
        vy: 0,
        pocketed: false,
        sinkProgress: 0,
        rollPhase: 0,
        rollAngle: 0,
      });
    }
  }

  // 6 Colored balls on their official spots
  for (const colorId of SNOOKER_COLOR_ORDER) {
    const spot = getSnookerColorSpot(colorId);
    balls.push({
      id: colorId,
      group: 'color',
      x: spot.x,
      y: spot.y,
      vx: 0,
      vy: 0,
      pocketed: false,
      sinkProgress: 0,
      rollPhase: 0,
      rollAngle: 0,
    });
  }

  return balls;
}

export function createInitialSnookerMatchState(
  p1Name = '玩家 1',
  p2Name = '玩家 2',
  locale: Locale = 'zh'
): MatchState {
  const b = TRANSLATIONS[locale].banners;
  return {
    ruleMode: 'snooker',
    snooker: {
      targetPhase: 'red',
      endgameNextColorId: 21,
      scores: { 1: 0, 2: 0 },
      currentBreak: 0,
    },
    phase: 'aiming',
    currentPlayer: 1,
    isBreakShot: true,
    tableState: 'assigned',
    players: {
      1: {
        id: 1,
        name: p1Name,
        group: null,
        shotsTaken: 0,
        foulsCommitted: 0,
        streakCount: 0,
      },
      2: {
        id: 2,
        name: p2Name,
        group: null,
        shotsTaken: 0,
        foulsCommitted: 0,
        streakCount: 0,
      },
    },
    turnNumber: 1,
    winner: null,
    winReason: null,
    lastFoul: null,
    bannerText: b.snookerInitialBreak(p1Name),
    bannerTone: 'info',
  };
}

export interface SnookerEvaluationResult extends ShotEvaluationResult {
  /** Colored ball IDs (21..26) that must be respotted onto their spots after this shot */
  respotBallIds: number[];
  /**
   * Break points actually earned on this stroke when a rules-mandated reset hides
   * them from nextState.snooker.currentBreak (respotted black tie or a Reze burn
   * that ends the visit). Used by recap.
   */
  breakAfterShot?: number;
}

export interface EvaluateSnookerOptions {
  /** True when Lawrence fired an empowered Power Smash shot (non-target pots respot with no penalty) */
  lawrenceSkillActive?: boolean;
  /** True when Rudeus fired a Triple Split shot: ignore scratch and wrong-first-contact fouls */
  rudeusSkillActive?: boolean;
  /** Vera's committed Counterweave pair for this skill shot; allows a linked first hit when its partner is legal */
  weaverLink?: WeaverLinkState | null;
}

/**
 * Pure Snooker turn & scoring evaluator once all balls come to rest.
 */
export function evaluateSnookerShot(
  state: MatchState,
  balls: Ball[],
  telemetry: ShotTelemetry,
  locale: Locale = 'zh',
  options?: EvaluateSnookerOptions
): SnookerEvaluationResult {
  const lawrenceSkillActive = options?.lawrenceSkillActive ?? false;
  const rudeusSkillActive = options?.rudeusSkillActive ?? false;
  const b = TRANSLATIONS[locale].banners;
  const snooker = state.snooker ?? {
    targetPhase: 'red' as const,
    endgameNextColorId: 21,
    scores: { 1: 0, 2: 0 },
    currentBreak: 0,
  };

  const shooterId = state.currentPlayer;
  const opponentId = getOpponent(shooterId);
  const shooter = state.players[shooterId];
  const opponent = state.players[opponentId];

  const nextPlayers: MatchState['players'] = {
    1: { ...state.players[1] },
    2: { ...state.players[2] },
  };
  nextPlayers[shooterId].shotsTaken += 1;

  const nextScores: Record<PlayerId, number> = {
    1: snooker.scores[1],
    2: snooker.scores[2],
  };

  const pocketedIds = telemetry.pocketedBallIds;
  const burnedIds = telemetry.rezeBurnedBallIds ?? [];
  // Only Reze's active Bomb Missile burn does not trigger a streak; passive Table Bomb burns DO streak!
  const missileBurnedId = telemetry.rezeMissileBurnedBallId ?? null;
  const scratched = pocketedIds.includes(0);
  const pocketedReds = pocketedIds.filter((id) => id >= 1 && id <= 15);
  const pocketedColors = pocketedIds.filter((id) => id >= 21 && id <= 26);
  const normalPocketedReds = pocketedReds.filter((id) => id !== missileBurnedId);
  const normalPocketedColors = pocketedColors.filter((id) => id !== missileBurnedId);
  const firstHit =
    telemetry.realCueFirstContactBallId != null
      ? telemetry.realCueFirstContactBallId
      : telemetry.firstContactBallId;
  const isLegalSnookerFirstContact = (ballId: number): boolean => {
    if (snooker.targetPhase === 'red') return ballId >= 1 && ballId <= 15;
    if (snooker.targetPhase === 'color') return ballId >= 21 && ballId <= 26;
    return ballId === snooker.endgameNextColorId;
  };
  const weaverFirstContactExempt = isWeaverFirstContactExempt(
    options?.weaverLink,
    shooterId,
    firstHit,
    isLegalSnookerFirstContact
  );

  const remainingRedsCount = balls.filter((ball) => !ball.pocketed && ball.group === 'red').length;

  // --- 1. Determine Snooker Foul & Penalty Points (min 4, max 7) ---
  let isFoul = false;
  let foulPenalty = 4;
  let foulDesc = '';

  const considerPenalty = (ballId: number | null) => {
    if (ballId !== null) {
      foulPenalty = Math.max(foulPenalty, getSnookerBallPoints(ballId));
    }
  };

  if (snooker.targetPhase === 'endgame') {
    considerPenalty(snooker.endgameNextColorId);
  }

  if (scratched && !lawrenceSkillActive && !rudeusSkillActive) {
    isFoul = true;
    foulDesc = locale === 'zh' ? '母球洗袋' : 'Cue ball scratch';
    considerPenalty(firstHit);
    for (const cid of pocketedColors) considerPenalty(cid);
  } else if (firstHit === null && burnedIds.length === 0) {
    isFoul = true;
    foulDesc = locale === 'zh' ? '空杆未击中目标球' : 'Missed all balls';
  } else if (snooker.targetPhase === 'red') {
    // Reze's explosion may pot extra balls, but it never waives snooker's wrong-color fouls.
    if (
      firstHit !== null &&
      !rudeusSkillActive &&
      !weaverFirstContactExempt &&
      !(firstHit >= 1 && firstHit <= 15)
    ) {
      isFoul = true;
      considerPenalty(firstHit);
      foulDesc = locale === 'zh' ? '首撞非红球' : 'Wrong first contact (not Red)';
    } else if (!lawrenceSkillActive && pocketedColors.length > 0) {
      isFoul = true;
      for (const cid of pocketedColors) considerPenalty(cid);
      foulDesc = locale === 'zh' ? '击红阶段误进彩球' : 'Pocketed Color on Red shot';
    }
  } else if (snooker.targetPhase === 'color') {
    if (
      firstHit !== null &&
      !rudeusSkillActive &&
      !weaverFirstContactExempt &&
      !(firstHit >= 21 && firstHit <= 26)
    ) {
      isFoul = true;
      considerPenalty(firstHit);
      foulDesc = locale === 'zh' ? '击彩阶段首撞非彩球' : 'Wrong first contact (not Color)';
    } else if (!lawrenceSkillActive && pocketedReds.length > 0) {
      isFoul = true;
      foulDesc = locale === 'zh' ? '击彩阶段误进红球' : 'Pocketed Red on Color shot';
    } else if (!lawrenceSkillActive && pocketedColors.length > 1) {
      isFoul = true;
      for (const cid of pocketedColors) considerPenalty(cid);
      foulDesc = locale === 'zh' ? '同时击进多颗彩球' : 'Multiple Colors pocketed';
    }
  } else {
    // Endgame: must hit & pot endgameNextColorId in strict order 21..26
    if (
      firstHit !== null &&
      !rudeusSkillActive &&
      !weaverFirstContactExempt &&
      firstHit !== snooker.endgameNextColorId
    ) {
      isFoul = true;
      considerPenalty(firstHit);
      foulDesc =
        locale === 'zh'
          ? `首撞非目标球（应击打${formatSnookerColorName(snooker.endgameNextColorId, locale)}）`
          : `Wrong first contact (must hit ${formatSnookerColorName(snooker.endgameNextColorId, locale)})`;
    } else if (
      !lawrenceSkillActive &&
      pocketedColors.some((cid) => cid !== snooker.endgameNextColorId)
    ) {
      isFoul = true;
      for (const cid of pocketedColors) considerPenalty(cid);
      foulDesc = locale === 'zh' ? '误进非目标彩球' : 'Wrong Color pocketed';
    }
  }

  // --- 2. Handle Foul ---
  if (isFoul) {
    nextPlayers[shooterId].foulsCommitted += 1;
    nextPlayers[shooterId].streakCount = 0;
    nextPlayers[opponentId].streakCount = 0;
    nextScores[opponentId] += foulPenalty;

    const nextTargetPhase: 'red' | 'endgame' = remainingRedsCount > 0 ? 'red' : 'endgame';
    const nextEndgameColor =
      nextTargetPhase === 'endgame'
        ? findNextRemainingColorId(balls, pocketedColors, snooker.endgameNextColorId)
        : 21;
    const nextTargetLabel = formatNextTargetLabel(nextTargetPhase, nextEndgameColor, locale);

    return {
      nextState: {
        ...state,
        phase: scratched ? 'ball_in_hand' : 'aiming',
        currentPlayer: opponentId,
        isBreakShot: false,
        players: nextPlayers,
        turnNumber: state.turnNumber + 1,
        lastFoul: scratched ? 'scratch' : firstHit === null ? 'no_hit' : 'wrong_first_contact',
        snooker: {
          targetPhase: nextTargetPhase,
          endgameNextColorId: nextEndgameColor,
          scores: nextScores,
          currentBreak: 0,
        },
        bannerText: b.snookerFoul(
          shooter.name,
          foulDesc,
          opponent.name,
          foulPenalty,
          scratched,
          nextTargetLabel
        ),
        bannerTone: 'danger',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      respotBallIds: [...pocketedColors],
      turnSwitched: true,
      legallyPocketedOwnCount: 0,
      isFoul: true,
      dominantStreakTriggered: false,
    };
  }

  // --- 3. Legal Scoring Shot ---
  const sumColorPts = (cids: number[]) =>
    cids.reduce((acc, cid) => acc + getSnookerBallPoints(cid), 0);

  if (snooker.targetPhase === 'red' && pocketedReds.length > 0) {
    const pts = pocketedReds.length;
    const totalCount = pocketedReds.length;
    nextScores[shooterId] += pts;
    const nextBreak = snooker.currentBreak + pts;

    // Scoring ONLY via Reze's Bomb Missile burn adds points cleanly, but does NOT grant streak/extra turn;
    // passive Table Bomb burns DO grant streak!
    const hasStreakScore = normalPocketedReds.length > 0;
    if (!hasStreakScore) {
      nextPlayers[shooterId].streakCount = 0;
      nextPlayers[opponentId].streakCount = 0;
      const oppPhase: 'red' | 'endgame' = remainingRedsCount > 0 ? 'red' : 'endgame';
      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: opponentId,
          isBreakShot: false,
          players: nextPlayers,
          turnNumber: state.turnNumber + 1,
          lastFoul: null,
          snooker: {
            targetPhase: oppPhase,
            endgameNextColorId: 21,
            scores: nextScores,
            currentBreak: 0,
          },
          bannerText: b.snookerRezeBurnNoStreak(
            shooter.name,
            pts,
            opponent.name,
            formatNextTargetLabel(oppPhase, 21, locale)
          ),
          bannerTone: 'warning',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        respotBallIds: [...pocketedColors],
        turnSwitched: true,
        legallyPocketedOwnCount: totalCount,
        isFoul: false,
        dominantStreakTriggered: false,
        breakAfterShot: nextBreak,
      };
    }

    nextPlayers[shooterId].streakCount += normalPocketedReds.length;

    const nextTargetPhase: 'red' | 'color' | 'endgame' =
      pocketedReds.length > 0 ? 'color' : remainingRedsCount > 0 ? 'red' : 'endgame';
    const nextTargetLabel = formatNextTargetLabel(nextTargetPhase, 21, locale);

    return {
      nextState: {
        ...state,
        phase: 'aiming',
        currentPlayer: shooterId,
        isBreakShot: false,
        players: nextPlayers,
        lastFoul: null,
        snooker: {
          targetPhase: nextTargetPhase,
          endgameNextColorId: 21,
          scores: nextScores,
          currentBreak: nextBreak,
        },
        bannerText: b.snookerPotRed(shooter.name, pts, nextBreak, nextTargetLabel),
        bannerTone: 'success',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      respotBallIds: [...pocketedColors],
      turnSwitched: false,
      legallyPocketedOwnCount: totalCount,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  if (snooker.targetPhase === 'color' && pocketedColors.length >= 1) {
    const primaryCid =
      firstHit !== null && pocketedColors.includes(firstHit)
        ? firstHit
        : pocketedColors[0];
    // During Lawrence's skill, non-target reds & extra colors are respotted with no penalty and do not score
    const pts = lawrenceSkillActive
      ? primaryCid !== undefined
        ? getSnookerBallPoints(primaryCid)
        : 0
      : sumColorPts(pocketedColors);
    const totalCount =
      lawrenceSkillActive
        ? primaryCid !== undefined
          ? 1
          : 0
        : pocketedColors.length;
    const respotRedsForLawrence = lawrenceSkillActive ? pocketedReds : [];
    const effectiveRemainingReds = remainingRedsCount + respotRedsForLawrence.length;
    nextScores[shooterId] += pts;
    const nextTargetPhase: 'red' | 'endgame' = effectiveRemainingReds > 0 ? 'red' : 'endgame';
    const nextBreak = snooker.currentBreak + pts;

    // Scoring ONLY via Reze's Bomb Missile burn adds points cleanly, but does NOT grant streak/extra turn;
    // passive Table Bomb burns DO grant streak!
    const hasColorStreakScore = normalPocketedColors.length > 0;
    if (!hasColorStreakScore) {
      nextPlayers[shooterId].streakCount = 0;
      nextPlayers[opponentId].streakCount = 0;
      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: opponentId,
          isBreakShot: false,
          players: nextPlayers,
          turnNumber: state.turnNumber + 1,
          lastFoul: null,
          snooker: {
            targetPhase: nextTargetPhase,
            endgameNextColorId: 21,
            scores: nextScores,
            currentBreak: 0,
          },
          bannerText: b.snookerRezeBurnNoStreak(
            shooter.name,
            pts,
            opponent.name,
            formatNextTargetLabel(nextTargetPhase, 21, locale)
          ),
          bannerTone: 'warning',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        respotBallIds: [...pocketedColors, ...respotRedsForLawrence],
        turnSwitched: true,
        legallyPocketedOwnCount: totalCount,
        isFoul: false,
        dominantStreakTriggered: false,
        breakAfterShot: nextBreak,
      };
    }

    nextPlayers[shooterId].streakCount += normalPocketedColors.length;
    const nextTargetLabel = formatNextTargetLabel(nextTargetPhase, 21, locale);

    return {
      nextState: {
        ...state,
        phase: 'aiming',
        currentPlayer: shooterId,
        isBreakShot: false,
        players: nextPlayers,
        lastFoul: null,
        snooker: {
          targetPhase: nextTargetPhase,
          endgameNextColorId: 21,
          scores: nextScores,
          currentBreak: nextBreak,
        },
        bannerText:
          primaryCid !== undefined
            ? b.snookerPotColor(
                shooter.name,
                formatSnookerColorName(primaryCid, locale),
                pts,
                nextBreak,
                nextTargetPhase === 'endgame',
                nextTargetLabel
              )
            : b.snookerPotRed(shooter.name, pts, nextBreak, nextTargetLabel),
        bannerTone: 'success',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      // Colored balls (plus any Lawrence non-target Reds) respot cleanly!
      respotBallIds: [...pocketedColors, ...respotRedsForLawrence],
      turnSwitched: false,
      legallyPocketedOwnCount: totalCount,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  if (
    snooker.targetPhase === 'endgame' &&
    pocketedColors.length >= 1 &&
    pocketedColors.includes(snooker.endgameNextColorId)
  ) {
    const nonTargetEndgameColors =
      lawrenceSkillActive
        ? pocketedColors.filter((cid) => cid !== snooker.endgameNextColorId)
        : [];
    const pts =
      lawrenceSkillActive
        ? getSnookerBallPoints(snooker.endgameNextColorId)
        : sumColorPts(pocketedColors);
    nextScores[shooterId] += pts;
    const nextBreak = snooker.currentBreak + pts;
    nextPlayers[shooterId].streakCount += lawrenceSkillActive ? 1 : pocketedColors.length;

    const nonTargetRespotSet = new Set(nonTargetEndgameColors);
    const remainingColorsAfter = SNOOKER_COLOR_ORDER.filter((cid) => {
      const ball = balls.find((bl) => bl.id === cid);
      return ball && (!ball.pocketed || nonTargetRespotSet.has(cid));
    });
    const isFinalBlack = remainingColorsAfter.length === 0 || (pocketedColors.includes(26) && !nonTargetRespotSet.has(26));
    const cid = pocketedColors.includes(snooker.endgameNextColorId)
      ? snooker.endgameNextColorId
      : pocketedColors[0];

    if (isFinalBlack && remainingColorsAfter.length === 0) {
      // Tie on final black -> Sudden-death Re-spotted Black!
      if (nextScores[1] === nextScores[2]) {
        return {
          nextState: {
            ...state,
            phase: 'aiming',
            currentPlayer: opponentId,
            isBreakShot: false,
            players: nextPlayers,
            turnNumber: state.turnNumber + 1,
            lastFoul: null,
            snooker: {
              targetPhase: 'endgame',
              endgameNextColorId: 26,
              scores: nextScores,
              currentBreak: 0,
            },
            bannerText: b.snookerRespottedBlack(nextScores[1]),
            bannerTone: 'warning',
            eventToast: null,
          },
          shouldRespotEightBall: false,
          respotBallIds: [26],
          turnSwitched: true,
          legallyPocketedOwnCount: pocketedColors.length,
          isFoul: false,
          dominantStreakTriggered: false,
          breakAfterShot: nextBreak,
        };
      }

      const winnerId: PlayerId = nextScores[1] > nextScores[2] ? 1 : 2;
      const winnerName = nextPlayers[winnerId].name;
      const winReason = b.snookerFrameWin(
        winnerName,
        nextScores[1],
        nextScores[2]
      );
      return {
        nextState: {
          ...state,
          phase: 'game_over',
          currentPlayer: shooterId,
          isBreakShot: false,
          players: nextPlayers,
          winner: winnerId,
          winReason,
          lastFoul: null,
          snooker: {
            targetPhase: 'endgame',
            endgameNextColorId: 26,
            scores: nextScores,
            currentBreak: nextBreak,
          },
          bannerText: b.congratsWinner(winnerName),
          bannerTone: 'success',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        respotBallIds: [],
        turnSwitched: false,
        legallyPocketedOwnCount: pocketedColors.length,
        isFoul: false,
        dominantStreakTriggered: false,
      };
    }

    // If black was accidentally blasted early while lower colors remain, respot black so endgame continues cleanly
    const respotEndgameExtras = Array.from(
      new Set([
        ...nonTargetEndgameColors,
        ...(pocketedColors.includes(26) && remainingColorsAfter.length > 0 ? [26] : []),
      ])
    );
    const nextColorId = remainingColorsAfter[0] ?? 26;

    // Scoring ONLY via Reze burn in endgame adds points but does NOT grant streak/extra turn
    if (normalPocketedColors.length === 0) {
      nextPlayers[shooterId].streakCount = 0;
      nextPlayers[opponentId].streakCount = 0;
      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: opponentId,
          isBreakShot: false,
          players: nextPlayers,
          turnNumber: state.turnNumber + 1,
          lastFoul: null,
          snooker: {
            targetPhase: 'endgame',
            endgameNextColorId: nextColorId,
            scores: nextScores,
            currentBreak: 0,
          },
          bannerText: b.snookerRezeBurnNoStreak(
            shooter.name,
            pts,
            opponent.name,
            formatSnookerColorShort(nextColorId, locale)
          ),
          bannerTone: 'warning',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        respotBallIds: respotEndgameExtras,
        turnSwitched: true,
        legallyPocketedOwnCount: pocketedColors.length,
        isFoul: false,
        dominantStreakTriggered: false,
        breakAfterShot: nextBreak,
      };
    }

    return {
      nextState: {
        ...state,
        phase: 'aiming',
        currentPlayer: shooterId,
        isBreakShot: false,
        players: nextPlayers,
        lastFoul: null,
        snooker: {
          targetPhase: 'endgame',
          endgameNextColorId: nextColorId,
          scores: nextScores,
          currentBreak: nextBreak,
        },
        bannerText: b.snookerEndgamePot(
          shooter.name,
          formatSnookerColorShort(cid, locale),
          formatSnookerColorShort(nextColorId, locale),
          nextBreak
        ),
        bannerTone: 'success',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      respotBallIds: respotEndgameExtras,
      turnSwitched: false,
      legallyPocketedOwnCount: lawrenceSkillActive ? 1 : pocketedColors.length,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  // --- 4. Clean Miss (no target pot, no foul) -> Switch Turn ---
  // During Lawrence's skill, any accidentally potted non-target balls are respotted cleanly without penalty
  const missRespotIds = lawrenceSkillActive
    ? [...pocketedReds, ...pocketedColors]
    : [];
  const effectiveRedsAfterMiss =
    remainingRedsCount + (lawrenceSkillActive ? pocketedReds.length : 0);
  nextPlayers[shooterId].streakCount = 0;
  nextPlayers[opponentId].streakCount = 0;
  const nextTargetPhase: 'red' | 'endgame' = effectiveRedsAfterMiss > 0 ? 'red' : 'endgame';
  const nextColorId =
    nextTargetPhase === 'endgame'
      ? findNextRemainingColorId(balls, missRespotIds, snooker.endgameNextColorId)
      : 21;

  return {
    nextState: {
      ...state,
      phase: 'aiming',
      currentPlayer: opponentId,
      isBreakShot: false,
      players: nextPlayers,
      turnNumber: state.turnNumber + 1,
      lastFoul: null,
      snooker: {
        targetPhase: nextTargetPhase,
        endgameNextColorId: nextColorId,
        scores: nextScores,
        currentBreak: 0,
      },
      bannerText: b.snookerSwitchTurn(
        opponent.name,
        formatNextTargetLabel(nextTargetPhase, nextColorId, locale)
      ),
      bannerTone: 'info',
      eventToast: null,
    },
    shouldRespotEightBall: false,
    respotBallIds: missRespotIds,
    turnSwitched: true,
    legallyPocketedOwnCount: 0,
    isFoul: false,
    dominantStreakTriggered: false,
  };
}

function findNextRemainingColorId(
  balls: Ball[],
  willRespotIds: number[],
  fallback: number
): number {
  const respotSet = new Set(willRespotIds);
  for (const cid of SNOOKER_COLOR_ORDER) {
    const ball = balls.find((b) => b.id === cid);
    if (ball && (!ball.pocketed || respotSet.has(cid))) {
      return cid;
    }
  }
  return fallback;
}
