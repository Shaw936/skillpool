import type {
  Ball,
  CharacterId,
  MatchState,
  PlayerId,
  RuleMode,
  ShotTelemetry,
} from './types/game';

/**
 * Narrows candidate potted ball ids to the shooter's own target balls.
 * Snooker has no per-player ball ownership; on an 8-ball break or open table
 * no group is owned yet, so every candidate stays eligible there.
 */
export function filterOwnTargetPotIds(
  ruleMode: RuleMode,
  state: Pick<MatchState, 'isBreakShot' | 'tableState' | 'players'>,
  shooterId: PlayerId,
  ids: readonly number[],
  balls: readonly Pick<Ball, 'id' | 'group'>[]
): number[] {
  const group = state.players[shooterId].group;
  if (
    ruleMode !== 'eight_ball' ||
    state.isBreakShot ||
    state.tableState !== 'assigned' ||
    group === null
  ) {
    return [...ids];
  }
  return ids.filter((id) => {
    if (id === 8) return true;
    return balls.find((ball) => ball.id === id)?.group === group;
  });
}

/**
 * Returns the first legally scored ball (in scoredIds order) that this shot's telemetry
 * shows was actually influenced by `character`'s skill, or null.
 *
 * `active` must be true for skills whose effect only exists on a shot that released them
 * (Lawrence, Jebson, Yun, Rudeus, Mikasa, Weaver). Reze's passive table bombs and Madeline's
 * persistent guide belts are credited from their recorded physical influence even when
 * the active cast was not fired on this particular shot. Esdeath is never attributed.
 * Reze balls incinerated directly are excluded even if listed in scoredIds.
 */
export function findSkillPot(
  character: CharacterId,
  active: boolean,
  scoredIds: readonly number[],
  telemetry: ShotTelemetry
): number | null {
  if (character === 'esdeath' || scoredIds.length === 0) return null;

  const hasPassiveEffects = character === 'reze' || character === 'celeste';
  if (!active && !hasPassiveEffects) return null;

  const influenced = telemetry.skillInfluencedBallIds?.[character];
  if (!influenced || influenced.length === 0) return null;

  const influencedIds = new Set(influenced);
  if (character === 'reze') {
    for (const id of telemetry.rezeBurnedBallIds ?? []) influencedIds.delete(id);
    if (telemetry.rezeMissileBurnedBallId != null) {
      influencedIds.delete(telemetry.rezeMissileBurnedBallId);
    }
  }

  for (const id of scoredIds) {
    if (id > 0 && influencedIds.has(id)) return id;
  }
  return null;
}
