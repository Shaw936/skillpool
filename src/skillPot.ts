import type { CharacterId, ShotTelemetry } from './types/game';

/**
 * Returns the first legally scored ball (in scoredIds order) that this shot's telemetry
 * shows was actually influenced by `character`'s skill, or null.
 *
 * `active` must be true for skills whose effect only exists on a shot that released them
 * (Lawrence, Jebson, Yun, Rudeus, Mikasa). Reze's passive table bombs and Madeline's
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
