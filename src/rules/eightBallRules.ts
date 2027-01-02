import { GAME_CONFIG, TABLE_GEOMETRY } from '../config/gameConfig';
import { getBallGroup } from '../engine/rack';
import { isWeaverFirstContactExempt } from '../skills/weaver';
import {
  formatFoulReasonLocalized,
  formatGroupNameLocalized,
  TRANSLATIONS,
  type Locale,
} from '../i18n/translations';
import type {
  AssignedGroup,
  Ball,
  FoulReason,
  MatchState,
  PlayerId,
  ShotTelemetry,
  TableGeometry,
  Vec2,
  WeaverLinkState,
} from '../types/game';

export interface ShotEvaluationResult {
  nextState: MatchState;
  shouldRespotEightBall: boolean;
  /** True when turn switches to the other player */
  turnSwitched: boolean;
  /** Number of legally pocketed balls belonging to the shooter */
  legallyPocketedOwnCount: number;
  /** Whether the shot was a foul */
  isFoul: boolean;
  /** True when Lawrence's Power Smash kept the turn by pocketing opponent non-8 ball(s) */
  dominantStreakTriggered: boolean;
}

export interface EvaluateShotOptions {
  /** True when the shot was fired with Lawrence's Power Smash active */
  lawrenceSkillActive?: boolean;
  /** True when the shot was fired with Rudeus's Triple Split active: ignore scratch and wrong first contact */
  rudeusSkillActive?: boolean;
  /** Vera's committed Counterweave pair for this skill shot; allows a linked first hit when its partner is legal */
  weaverLink?: WeaverLinkState | null;
}

export function getOpponent(player: PlayerId): PlayerId {
  return player === 1 ? 2 : 1;
}

export function formatGroupName(
  group: AssignedGroup,
  locale: Locale = 'zh'
): string {
  return formatGroupNameLocalized(group, locale);
}

export function formatFoulReason(
  reason: FoulReason,
  locale: Locale = 'zh'
): string {
  return formatFoulReasonLocalized(reason, locale);
}

export function createInitialMatchState(
  p1Name = '玩家 1',
  p2Name = '玩家 2',
  locale: Locale = 'zh'
): MatchState {
  return {
    phase: 'aiming',
    currentPlayer: 1,
    isBreakShot: true,
    tableState: 'open',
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
    bannerText: TRANSLATIONS[locale].banners.initialBreak(p1Name),
    bannerTone: 'info',
  };
}

/**
 * Returns the remaining (non-pocketed) ball IDs belonging to a given group.
 */
export function getRemainingBallsForGroup(
  balls: Ball[],
  group: AssignedGroup
): number[] {
  if (!group) return [];
  return balls
    .filter((b) => !b.pocketed && b.group === group)
    .map((b) => b.id)
    .sort((a, b) => a - b);
}

/**
 * Checks whether a candidate cue-ball position is legal during Ball-in-Hand:
 * - Fully inside the inner cushions
 * - Not inside any pocket capture zone
 * - Does not overlap any active object ball
 */
export function isValidCueBallPlacement(
  pos: Vec2,
  balls: Ball[],
  geometry: TableGeometry = TABLE_GEOMETRY
): boolean {
  const r = GAME_CONFIG.physics.ballRadius;
  const { playWidth, playHeight } = GAME_CONFIG.table;

  // Must stay strictly inside the inner cushion walls
  if (
    pos.x < r + 1 ||
    pos.x > playWidth - r - 1 ||
    pos.y < r + 1 ||
    pos.y > playHeight - r - 1
  ) {
    return false;
  }

  // Cannot be placed inside or teetering on a pocket mouth capture circle
  for (const pocket of geometry.pockets) {
    const dx = pos.x - pocket.x;
    const dy = pos.y - pocket.y;
    const safeR = pocket.captureRadius + 6;
    if (dx * dx + dy * dy <= safeR * safeR) {
      return false;
    }
  }

  // Cannot overlap any active object ball
  const minDistSq = (r * 2 + 1) ** 2;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const dx = pos.x - b.x;
    const dy = pos.y - b.y;
    if (dx * dx + dy * dy < minDistSq) {
      return false;
    }
  }

  return true;
}

/**
 * Clamps a cursor coordinate into the inner playing area for smooth Ball-in-Hand preview.
 */
export function clampToPlayArea(pos: Vec2): Vec2 {
  const r = GAME_CONFIG.physics.ballRadius;
  const { playWidth, playHeight } = GAME_CONFIG.table;
  return {
    x: Math.max(r + 1, Math.min(playWidth - r - 1, pos.x)),
    y: Math.max(r + 1, Math.min(playHeight - r - 1, pos.y)),
  };
}

/**
 * Pure 8-Ball Pool state transition evaluated once all balls stop moving after a shot.
 */
export function evaluateShot(
  state: MatchState,
  balls: Ball[],
  telemetry: ShotTelemetry,
  locale: Locale = 'zh',
  options?: EvaluateShotOptions
): ShotEvaluationResult {
  const b = TRANSLATIONS[locale].banners;
  const lawrenceSkillActive = Boolean(options?.lawrenceSkillActive);
  const shooterId = state.currentPlayer;
  const opponentId = getOpponent(shooterId);
  const shooter = state.players[shooterId];
  const opponent = state.players[opponentId];

  const nextPlayers: MatchState['players'] = {
    1: { ...state.players[1] },
    2: { ...state.players[2] },
  };
  nextPlayers[shooterId].shotsTaken += 1;

  const pocketedIds = telemetry.pocketedBallIds;
  // Only Reze's active Bomb Missile burn does not trigger a streak; passive Table Bomb burns DO streak!
  const missileBurnedId = telemetry.rezeMissileBurnedBallId ?? null;
  const scratched = pocketedIds.includes(0);
  const eightPocketed = pocketedIds.includes(8);
  const pocketedSolids = pocketedIds.filter((id) => id >= 1 && id <= 7);
  const pocketedStripes = pocketedIds.filter((id) => id >= 9 && id <= 15);
  const normalPocketedSolids = pocketedSolids.filter((id) => id !== missileBurnedId);
  const normalPocketedStripes = pocketedStripes.filter((id) => id !== missileBurnedId);
  const pocketedObjects = pocketedIds.filter((id) => id > 0);

  // Determine whether shooter had already cleared all 7 of their group BEFORE this shot
  const remainingOwnAfter =
    shooter.group !== null ? getRemainingBallsForGroup(balls, shooter.group).length : 7;
  const ownPocketedThisShot =
    shooter.group === 'solid'
      ? pocketedSolids.length
      : shooter.group === 'stripe'
        ? pocketedStripes.length
        : 0;
  const ownRemainingBeforeShot = remainingOwnAfter + ownPocketedThisShot;
  const wasOnEightBall =
    state.tableState === 'assigned' &&
    shooter.group !== null &&
    ownRemainingBeforeShot === 0;

  // --- 1. Foul Detection ---
  // Prefer the real cue ball's first object-ball contact when available (prevents a Rudeus side clone
  // grazing an opponent ball slightly earlier from invalidating a clean real-cue-ball hit).
  const rudeusSkillActive = Boolean(options?.rudeusSkillActive);
  const firstHit =
    telemetry.realCueFirstContactBallId != null
      ? telemetry.realCueFirstContactBallId
      : telemetry.firstContactBallId;
  const isLegalFirstContact = (ballId: number): boolean => {
    if (state.isBreakShot || state.tableState === 'open') {
      return ballId !== 8;
    }
    if (state.tableState === 'assigned') {
      return wasOnEightBall ? ballId === 8 : getBallGroup(ballId) === shooter.group;
    }
    return false;
  };
  const weaverFirstContactExempt = isWeaverFirstContactExempt(
    options?.weaverLink,
    shooterId,
    firstHit,
    isLegalFirstContact
  );
  let foulReason: FoulReason | null = null;

  if (scratched && !lawrenceSkillActive && !rudeusSkillActive) {
    foulReason = 'scratch';
  } else if (firstHit === null) {
    foulReason = 'no_hit';
  } else if (state.isBreakShot || state.tableState === 'open') {
    if (firstHit === 8 && !rudeusSkillActive && !weaverFirstContactExempt) {
      foulReason = 'wrong_first_contact';
    }
  } else if (state.tableState === 'assigned') {
    if (wasOnEightBall) {
      if (firstHit !== 8 && !rudeusSkillActive && !weaverFirstContactExempt) {
        foulReason = 'wrong_first_contact';
      }
    } else {
      if (
        getBallGroup(firstHit) !== shooter.group &&
        !rudeusSkillActive &&
        !weaverFirstContactExempt
      ) {
        foulReason = 'wrong_first_contact';
      }
    }
  }

  // Condition 4: After first contact, neither any object ball pocketed nor any ball hit a cushion
  if (
    foulReason === null &&
    pocketedObjects.length === 0 &&
    !telemetry.cushionHitAfterContact
  ) {
    foulReason = 'no_rail_after_contact';
  }

  // --- 2. Break Shot Special Resolution ---
  if (state.isBreakShot) {
    if (eightPocketed && foulReason === null) {
      const breakPotted = pocketedSolids.length + pocketedStripes.length;
      nextPlayers[shooterId].streakCount += breakPotted;
      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: shooterId,
          isBreakShot: false,
          tableState: 'open',
          players: nextPlayers,
          lastFoul: null,
          bannerText: b.breakEightRespot(shooter.name),
          bannerTone: 'success',
          eventToast: null,
        },
        shouldRespotEightBall: true,
        turnSwitched: false,
        legallyPocketedOwnCount: breakPotted,
        isFoul: false,
        dominantStreakTriggered: false,
      };
    }

    if (foulReason !== null) {
      nextPlayers[shooterId].foulsCommitted += 1;
      nextPlayers[shooterId].streakCount = 0;
      nextPlayers[opponentId].streakCount = 0;
      return {
        nextState: {
          ...state,
          phase: 'ball_in_hand',
          currentPlayer: opponentId,
          isBreakShot: false,
          tableState: 'open',
          players: nextPlayers,
          turnNumber: state.turnNumber + 1,
          lastFoul: foulReason,
          bannerText: b.breakFoul(formatFoulReason(foulReason, locale), opponent.name),
          bannerTone: 'danger',
          eventToast: null,
        },
        shouldRespotEightBall: eightPocketed,
        turnSwitched: true,
        legallyPocketedOwnCount: 0,
        isFoul: true,
        dominantStreakTriggered: false,
      };
    }

    const breakObjectCount = pocketedSolids.length + pocketedStripes.length;
    const normalBreakCount = normalPocketedSolids.length + normalPocketedStripes.length;
    if (breakObjectCount > 0) {
      if (normalBreakCount === 0) {
        // Scored only via Reze missile/bomb burn: no streak / extra turn
        nextPlayers[shooterId].streakCount = 0;
        nextPlayers[opponentId].streakCount = 0;
        return {
          nextState: {
            ...state,
            phase: 'aiming',
            currentPlayer: opponentId,
            isBreakShot: false,
            tableState: 'open',
            players: nextPlayers,
            turnNumber: state.turnNumber + 1,
            lastFoul: null,
            bannerText: b.rezeBurnNoStreak(shooter.name, opponent.name),
            bannerTone: 'warning',
            eventToast: null,
          },
          shouldRespotEightBall: false,
          turnSwitched: true,
          legallyPocketedOwnCount: breakObjectCount,
          isFoul: false,
          dominantStreakTriggered: false,
        };
      }
      nextPlayers[shooterId].streakCount += normalBreakCount;
      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: shooterId,
          isBreakShot: false,
          tableState: 'open',
          players: nextPlayers,
          lastFoul: null,
          bannerText: b.breakPocketContinue(shooter.name, breakObjectCount),
          bannerTone: 'success',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        turnSwitched: false,
        legallyPocketedOwnCount: breakObjectCount,
        isFoul: false,
        dominantStreakTriggered: false,
      };
    }

    nextPlayers[shooterId].streakCount = 0;
    nextPlayers[opponentId].streakCount = 0;
    return {
      nextState: {
        ...state,
        phase: 'aiming',
        currentPlayer: opponentId,
        isBreakShot: false,
        tableState: 'open',
        players: nextPlayers,
        turnNumber: state.turnNumber + 1,
        lastFoul: null,
        bannerText: b.breakNoPocket(opponent.name),
        bannerTone: 'info',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      turnSwitched: true,
      legallyPocketedOwnCount: 0,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  // --- 3. Non-Break 8-Ball Pocketed (Instant Win or Instant Loss) ---
  if (eightPocketed) {
    if (!wasOnEightBall) {
      nextPlayers[shooterId].foulsCommitted += 1;
      nextPlayers[shooterId].streakCount = 0;
      const reason = b.earlyEightLoss(shooter.name);
      return {
        nextState: {
          ...state,
          phase: 'game_over',
          players: nextPlayers,
          winner: opponentId,
          winReason: reason,
          lastFoul: foulReason,
          bannerText: b.winnerBanner(opponent.name, reason),
          bannerTone: 'danger',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        turnSwitched: false,
        legallyPocketedOwnCount: 0,
        isFoul: true,
        dominantStreakTriggered: false,
      };
    }

    if (foulReason !== null) {
      nextPlayers[shooterId].foulsCommitted += 1;
      nextPlayers[shooterId].streakCount = 0;
      const reason = b.eightFoulLoss(
        shooter.name,
        formatFoulReason(foulReason, locale)
      );
      return {
        nextState: {
          ...state,
          phase: 'game_over',
          players: nextPlayers,
          winner: opponentId,
          winReason: reason,
          lastFoul: foulReason,
          bannerText: b.winnerBanner(opponent.name, reason),
          bannerTone: 'danger',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        turnSwitched: false,
        legallyPocketedOwnCount: 0,
        isFoul: true,
        dominantStreakTriggered: false,
      };
    }

    nextPlayers[shooterId].streakCount += 1;
    const reason = b.cleanEightWin(shooter.name);
    return {
      nextState: {
        ...state,
        phase: 'game_over',
        players: nextPlayers,
        winner: shooterId,
        winReason: reason,
        lastFoul: null,
        bannerText: b.congratsWinner(shooter.name),
        bannerTone: 'success',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      turnSwitched: false,
      legallyPocketedOwnCount: 1,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  // --- 4. Non-Break Foul (8-ball NOT pocketed) -> Opponent Ball-in-Hand ---
  if (foulReason !== null) {
    nextPlayers[shooterId].foulsCommitted += 1;
    nextPlayers[shooterId].streakCount = 0;
    nextPlayers[opponentId].streakCount = 0;
    return {
      nextState: {
        ...state,
        phase: 'ball_in_hand',
        currentPlayer: opponentId,
        players: nextPlayers,
        turnNumber: state.turnNumber + 1,
        lastFoul: foulReason,
        bannerText: b.foulBallInHand(
          shooter.name,
          formatFoulReason(foulReason, locale),
          opponent.name
        ),
        bannerTone: 'danger',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      turnSwitched: true,
      legallyPocketedOwnCount: 0,
      isFoul: true,
      dominantStreakTriggered: false,
    };
  }

  // --- 5. Open Table Legal Shot -> Group Assignment ---
  if (state.tableState === 'open') {
    const hasSolid = pocketedSolids.length > 0;
    const hasStripe = pocketedStripes.length > 0;

    if (hasSolid || hasStripe) {
      let lockedGroup: 'solid' | 'stripe';
      if (hasSolid && !hasStripe) {
        lockedGroup = 'solid';
      } else if (hasStripe && !hasSolid) {
        lockedGroup = 'stripe';
      } else {
        const firstGroup = firstHit !== null ? getBallGroup(firstHit) : 'solid';
        lockedGroup = firstGroup === 'stripe' ? 'stripe' : 'solid';
      }

      const oppGroup: 'solid' | 'stripe' = lockedGroup === 'solid' ? 'stripe' : 'solid';
      nextPlayers[shooterId].group = lockedGroup;
      nextPlayers[opponentId].group = oppGroup;

      const ownCount = lockedGroup === 'solid' ? pocketedSolids.length : pocketedStripes.length;
      const normalOwnCount =
        lockedGroup === 'solid' ? normalPocketedSolids.length : normalPocketedStripes.length;
      const remAfter = getRemainingBallsForGroup(balls, lockedGroup).length;
      const lockedLabel = formatGroupName(lockedGroup, locale);

      if (normalOwnCount === 0) {
        // Group locked solely via Reze missile/bomb incineration -> no streak / extra turn
        nextPlayers[shooterId].streakCount = 0;
        nextPlayers[opponentId].streakCount = 0;
        return {
          nextState: {
            ...state,
            phase: 'aiming',
            currentPlayer: opponentId,
            tableState: 'assigned',
            players: nextPlayers,
            turnNumber: state.turnNumber + 1,
            lastFoul: null,
            bannerText: b.rezeBurnNoStreak(shooter.name, opponent.name),
            bannerTone: 'warning',
            eventToast: null,
          },
          shouldRespotEightBall: false,
          turnSwitched: true,
          legallyPocketedOwnCount: ownCount,
          isFoul: false,
          dominantStreakTriggered: false,
        };
      }

      nextPlayers[shooterId].streakCount += normalOwnCount;

      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: shooterId,
          tableState: 'assigned',
          players: nextPlayers,
          lastFoul: null,
          bannerText:
            remAfter === 0
              ? b.openLockCleared(shooter.name, lockedLabel)
              : b.openLockContinue(shooter.name, lockedLabel),
          bannerTone: 'success',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        turnSwitched: false,
        legallyPocketedOwnCount: ownCount,
        isFoul: false,
        dominantStreakTriggered: false,
      };
    }

    nextPlayers[shooterId].streakCount = 0;
    nextPlayers[opponentId].streakCount = 0;
    return {
      nextState: {
        ...state,
        phase: 'aiming',
        currentPlayer: opponentId,
        players: nextPlayers,
        turnNumber: state.turnNumber + 1,
        lastFoul: null,
        bannerText: b.openNoPocket(opponent.name),
        bannerTone: 'info',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      turnSwitched: true,
      legallyPocketedOwnCount: 0,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  // --- 6. Assigned Table Legal Shot (8-ball NOT pocketed) ---
  if (ownPocketedThisShot > 0) {
    const normalOwnPocketedThisShot =
      shooter.group === 'solid'
        ? normalPocketedSolids.length
        : shooter.group === 'stripe'
          ? normalPocketedStripes.length
          : 0;

    if (normalOwnPocketedThisShot === 0) {
      // Scored solely via Reze missile/bomb burn: ball removed & counts as score, but no streak / extra turn
      nextPlayers[shooterId].streakCount = 0;
      nextPlayers[opponentId].streakCount = 0;
      return {
        nextState: {
          ...state,
          phase: 'aiming',
          currentPlayer: opponentId,
          players: nextPlayers,
          turnNumber: state.turnNumber + 1,
          lastFoul: null,
          bannerText: b.rezeBurnNoStreak(shooter.name, opponent.name),
          bannerTone: 'warning',
          eventToast: null,
        },
        shouldRespotEightBall: false,
        turnSwitched: true,
        legallyPocketedOwnCount: ownPocketedThisShot,
        isFoul: false,
        dominantStreakTriggered: false,
      };
    }

    nextPlayers[shooterId].streakCount += normalOwnPocketedThisShot;
    const justCleared = remainingOwnAfter === 0;
    return {
      nextState: {
        ...state,
        phase: 'aiming',
        currentPlayer: shooterId,
        players: nextPlayers,
        lastFoul: null,
        bannerText: justCleared
          ? b.assignedCleared(shooter.name, formatGroupName(shooter.group, locale))
          : b.assignedStreak(shooter.name, ownPocketedThisShot),
        bannerTone: 'success',
        eventToast: null,
      },
      shouldRespotEightBall: false,
      turnSwitched: false,
      legallyPocketedOwnCount: ownPocketedThisShot,
      isFoul: false,
      dominantStreakTriggered: false,
    };
  }

  // No own ball pocketed (either nothing pocketed, or only opponent ball pocketed) -> switch turn
  nextPlayers[shooterId].streakCount = 0;
  nextPlayers[opponentId].streakCount = 0;
  const oppGroupRem = getRemainingBallsForGroup(balls, nextPlayers[opponentId].group).length;
  const isOppOnEight =
    nextPlayers[opponentId].group !== null && oppGroupRem === 0;

  return {
    nextState: {
      ...state,
      phase: 'aiming',
      currentPlayer: opponentId,
      players: nextPlayers,
      turnNumber: state.turnNumber + 1,
      lastFoul: null,
      bannerText: isOppOnEight
        ? b.switchTurnTargetEight(opponent.name)
        : b.switchTurnTargetGroup(
            opponent.name,
            formatGroupName(nextPlayers[opponentId].group, locale)
          ),
      bannerTone: 'info',
      eventToast: null,
    },
    shouldRespotEightBall: false,
    turnSwitched: true,
    legallyPocketedOwnCount: 0,
    isFoul: false,
    dominantStreakTriggered: false,
  };
}
