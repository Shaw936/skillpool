import {
  getGrade,
  getSeatGrade,
  getSeatRecap,
  getSideRecap,
  type SideGrade,
} from '../matchRecap';
import type { CharacterId, MatchState, PlayerId, RuleMode } from '../types/game';
import { GAME_VERSION } from './gameVersion';
import { getSupabaseClient } from './supabaseClient';
import {
  ALL_TEAM_SEATS,
  seatToTeam,
  type TeamSeatId,
  type TeamSeatsRoster,
} from './types';

export const ONLINE_STATS_TABLE = 'online_matches';
export const ONLINE_STATS_RPC = 'get_online_character_stats';
export const ONLINE_STATS_VERSIONS_RPC = 'get_online_match_versions';

export interface OnlineMatchParticipant {
  seat_id: TeamSeatId;
  team: PlayerId;
  character_id: CharacterId;
  won: boolean;
  pots: number;
  grade: SideGrade;
}

/** Full raw record stored in online_matches.raw_data; participants are a query-friendly summary. */
export interface OnlineMatchRecord {
  schema_version: 1;
  match_id: string;
  game_mode: RuleMode;
  game_version: string;
  duration_seconds: number;
  winner_team: PlayerId;
  seats: TeamSeatsRoster;
  participants: OnlineMatchParticipant[];
  /** Authoritative final MatchState (recap / seatRecap / bestShots / snooker scores etc.). */
  raw_match: MatchState;
}

export interface BuildOnlineMatchRecordInput {
  matchId: string;
  match: MatchState;
  seats?: TeamSeatsRoster;
  characters: Record<PlayerId, CharacterId>;
  ruleMode?: RuleMode;
  durationSeconds: number;
}

export interface OnlineMatchRow {
  match_id: string;
  game_mode: RuleMode;
  game_version: string;
  duration_seconds: number;
  winner_team: PlayerId;
  raw_data: OnlineMatchRecord;
}

export interface OnlineCharacterStatsRow {
  characterId: string;
  usageCount: number;
  pickRate: number;
  winRate: number;
  totalPots: number;
  avgPots: number;
  avgGradePoints: number;
}

export interface OnlineCharacterStatsResult {
  rows: OnlineCharacterStatsRow[];
  totalMatches: number;
}

export interface OnlineVersionOption {
  version: string;
  matchCount: number;
}

export type OnlineStatsErrorCode =
  | 'not_configured'
  | 'not_initialized'
  | 'network'
  | 'unknown';

export class OnlineStatsError extends Error {
  readonly code: OnlineStatsErrorCode;

  constructor(code: OnlineStatsErrorCode, message: string) {
    super(message);
    this.name = 'OnlineStatsError';
    this.code = code;
  }
}

export type OnlineMatchUploadResult =
  | 'uploaded'
  | 'duplicate'
  | 'not_configured'
  | 'unavailable'
  | 'error';

/**
 * Turns a finished online match into a self-contained raw record.
 * Grade/pot attribution mirrors MatchResults: single-player teams use team totals,
 * multi-player teams use each seat's own recap and seat grade.
 */
export function buildOnlineMatchRecord(
  input: BuildOnlineMatchRecordInput
): OnlineMatchRecord | null {
  const { match, matchId, durationSeconds } = input;
  if (
    !matchId ||
    match.phase !== 'game_over' ||
    (match.winner !== 1 && match.winner !== 2)
  ) {
    return null;
  }

  const seats: TeamSeatsRoster = {};
  for (const seatId of ALL_TEAM_SEATS) {
    const info = input.seats?.[seatId];
    if (info) {
      seats[seatId] = { name: info.name, character: info.character };
    }
  }
  if (Object.keys(seats).length === 0) {
    seats['1a'] = {
      name: match.players[1].name,
      character: input.characters[1],
    };
    seats['2a'] = {
      name: match.players[2].name,
      character: input.characters[2],
    };
  }

  const rosterSeats = ALL_TEAM_SEATS.filter((seatId) => Boolean(seats[seatId]));
  const teamSizes: Record<PlayerId, number> = { 1: 0, 2: 0 };
  for (const seatId of rosterSeats) teamSizes[seatToTeam(seatId)] += 1;

  const participants: OnlineMatchParticipant[] = rosterSeats.map((seatId) => {
    const team = seatToTeam(seatId);
    const info = seats[seatId]!;
    const useSeat = teamSizes[team] > 1;
    const recap = useSeat ? getSeatRecap(match, seatId, team) : getSideRecap(match, team);
    const grade = useSeat
      ? getSeatGrade(match, seatId, team)
      : getGrade(match, team);
    return {
      seat_id: seatId,
      team,
      character_id: info.character,
      won: match.winner === team,
      pots: Math.max(0, Math.floor(recap.pots)),
      grade,
    };
  });

  const gameMode: RuleMode =
    match.ruleMode ?? (match.snooker ? 'snooker' : input.ruleMode ?? 'eight_ball');
  const winner = match.winner;

  return {
    schema_version: 1,
    match_id: matchId,
    game_mode: gameMode,
    game_version: GAME_VERSION,
    duration_seconds: Math.max(0, Math.floor(Number.isFinite(durationSeconds) ? durationSeconds : 0)),
    winner_team: winner,
    seats,
    participants,
    raw_match: match,
  };
}

export function toOnlineMatchRow(record: OnlineMatchRecord): OnlineMatchRow {
  return {
    match_id: record.match_id,
    game_mode: record.game_mode,
    game_version: record.game_version,
    duration_seconds: record.duration_seconds,
    winner_team: record.winner_team,
    raw_data: record,
  };
}

function toNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeStatsRow(raw: Record<string, unknown>): OnlineCharacterStatsRow {
  return {
    characterId: String(raw.character_id ?? ''),
    usageCount: toNumber(raw.usage_count),
    pickRate: toNumber(raw.pick_rate),
    winRate: toNumber(raw.win_rate),
    totalPots: toNumber(raw.total_pots),
    avgPots: toNumber(raw.avg_pots),
    avgGradePoints: toNumber(raw.avg_grade_points),
  };
}

export const EMPTY_CHARACTER_STATS: Readonly<OnlineCharacterStatsRow> = Object.freeze({
  characterId: '',
  usageCount: 0,
  pickRate: 0,
  winRate: 0,
  totalPots: 0,
  avgPots: 0,
  avgGradePoints: 0,
});

/**
 * Ensures every selectable character has a row (zeros when never picked) and sorts
 * by usage count descending, preserving the game's canonical roster order for ties.
 */
export function mergeCharacterStatsRows(
  rows: readonly OnlineCharacterStatsRow[],
  rosterIds: readonly string[]
): OnlineCharacterStatsRow[] {
  const byId = new Map<string, OnlineCharacterStatsRow>();
  for (const row of rows) {
    if (row.characterId) byId.set(row.characterId, { ...row });
  }
  const ids = [...rosterIds];
  for (const row of rows) {
    if (row.characterId && !ids.includes(row.characterId)) ids.push(row.characterId);
  }
  const order = new Map(ids.map((id, index) => [id, index]));
  return ids
    .map((id) => byId.get(id) ?? { ...EMPTY_CHARACTER_STATS, characterId: id })
    .sort(
      (a, b) =>
        b.usageCount - a.usageCount ||
        (order.get(a.characterId) ?? 999) - (order.get(b.characterId) ?? 999) ||
        a.characterId.localeCompare(b.characterId)
    );
}

/** Converts the 0..4 continuous average (C=0, B=1, A=2, S=3, S+=4) to nearest letter. */
export function gradeFromAveragePoints(points: number): SideGrade {
  if (points >= 3.5) return 'S+';
  if (points >= 2.5) return 'S';
  if (points >= 1.5) return 'A';
  if (points >= 0.5) return 'B';
  return 'C';
}

function isMissingStatsSchema(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? '';
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    /online_matches|get_online_character_stats|get_online_match_versions|schema cache/i.test(
      error.message ?? ''
    )
  );
}

function mapStatsError(error: { code?: string; message?: string } | null): OnlineStatsError {
  if (isMissingStatsSchema(error ?? {})) {
    return new OnlineStatsError(
      'not_initialized',
      error?.message ?? 'Online stats schema is not initialized.'
    );
  }
  return new OnlineStatsError('unknown', error?.message ?? 'Online stats request failed.');
}

export async function fetchOnlineCharacterStats(filter?: {
  mode?: RuleMode | null;
  version?: string | null;
}): Promise<OnlineCharacterStatsResult> {
  const client = getSupabaseClient();
  if (!client) {
    throw new OnlineStatsError('not_configured', 'Supabase credentials are not configured.');
  }
  let data: unknown;
  let error: { code?: string; message?: string } | null = null;
  try {
    const result = await client.rpc(ONLINE_STATS_RPC, {
      p_game_mode: filter?.mode ?? null,
      p_game_version: filter?.version ?? null,
    });
    data = result.data;
    error = result.error;
  } catch (err) {
    throw new OnlineStatsError(
      'network',
      err instanceof Error ? err.message : 'Online stats request failed.'
    );
  }
  if (error) throw mapStatsError(error);
  const rawRows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  return {
    rows: rawRows.map(normalizeStatsRow),
    totalMatches: rawRows.length > 0 ? toNumber(rawRows[0].total_matches) : 0,
  };
}

export async function fetchOnlineVersions(): Promise<OnlineVersionOption[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new OnlineStatsError('not_configured', 'Supabase credentials are not configured.');
  }
  let data: unknown;
  let error: { code?: string; message?: string } | null = null;
  try {
    const result = await client.rpc(ONLINE_STATS_VERSIONS_RPC);
    data = result.data;
    error = result.error;
  } catch (err) {
    throw new OnlineStatsError(
      'network',
      err instanceof Error ? err.message : 'Online stats request failed.'
    );
  }
  if (error) throw mapStatsError(error);
  const rawRows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  return rawRows
    .map((row) => ({
      version: String(row.game_version ?? ''),
      matchCount: toNumber(row.match_count),
    }))
    .filter((row) => row.version.length > 0);
}

const uploadCache = new Map<string, Promise<OnlineMatchUploadResult>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function uploadRecord(record: OnlineMatchRecord): Promise<OnlineMatchUploadResult> {
  const client = getSupabaseClient();
  if (!client) return 'not_configured';
  const row = toOnlineMatchRow(record);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await client.from(ONLINE_STATS_TABLE).insert(row);
      if (!error) return 'uploaded';
      if (error.code === '23505') return 'duplicate';
      if (isMissingStatsSchema(error)) {
        console.warn('[online-stats] 数据库尚未初始化，请执行 supabase/online_stats.sql');
        return 'unavailable';
      }
      if (attempt === 0) {
        await sleep(1200);
        continue;
      }
      console.warn('[online-stats] 对局结果上传失败', error.message);
      return 'error';
    } catch (err) {
      if (attempt === 0) {
        await sleep(1200);
        continue;
      }
      console.warn(
        '[online-stats] 对局结果上传失败',
        err instanceof Error ? err.message : err
      );
      return 'error';
    }
  }
  return 'error';
}

/**
 * Uploads once per match_id per browser session. The database primary key is the
 * authority across clients: a second client's insert gets 23505 and is treated as success.
 */
export function uploadOnlineMatch(record: OnlineMatchRecord): Promise<OnlineMatchUploadResult> {
  const existing = uploadCache.get(record.match_id);
  if (existing) return existing;
  const pending = uploadRecord(record);
  uploadCache.set(record.match_id, pending);
  return pending;
}
