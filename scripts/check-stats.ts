import assert from 'node:assert/strict';
import { EMPTY_SEAT_RECAP, EMPTY_SIDE_RECAP, getGrade, getSeatGrade } from '../src/matchRecap';
import { createInitialMatchState } from '../src/rules/eightBallRules';
import { GAME_VERSION } from '../src/network/gameVersion';
import {
  buildOnlineMatchRecord,
  gradeFromAveragePoints,
  mergeCharacterStatsRows,
  toOnlineMatchRow,
  type OnlineCharacterStatsRow,
} from '../src/network/onlineStats';
import { createMatchId, type TeamSeatsRoster } from '../src/network/types';
import type { CharacterId, MatchState } from '../src/types/game';

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

const ROSTER: CharacterId[] = ['lawrence', 'jebson', 'yun', 'rudeus', 'esdeath', 'reze', 'mikasa', 'celeste', 'weaver'];

function finishedState(): MatchState {
  const state = createInitialMatchState('Team 1', 'Team 2', 'zh');
  return {
    ...state,
    phase: 'game_over',
    winner: 1,
    ruleMode: 'eight_ball',
    recap: {
      1: { ...EMPTY_SIDE_RECAP, pots: 7 },
      2: { ...EMPTY_SIDE_RECAP, pots: 2 },
    },
    seatRecap: {
      '1a': { ...EMPTY_SEAT_RECAP, shotsTaken: 6, pots: 4, bestBreak: 4 },
      '1b': { ...EMPTY_SEAT_RECAP, shotsTaken: 5, pots: 3, bestBreak: 2 },
      '2a': { ...EMPTY_SEAT_RECAP, shotsTaken: 5, pots: 2, bestBreak: 1 },
      '2b': { ...EMPTY_SEAT_RECAP, shotsTaken: 4, pots: 0 },
    },
  };
}

const SEATS: TeamSeatsRoster = {
  '1a': { name: 'A', character: 'rudeus' },
  '1b': { name: 'B', character: 'lawrence' },
  '2a': { name: 'C', character: 'jebson' },
  '2b': { name: 'D', character: 'yun' },
};

check('2v2 record keeps all four seats with personal pots and seat grades', () => {
  const match = finishedState();
  const record = buildOnlineMatchRecord({
    matchId: 'match-2v2-test',
    match,
    seats: SEATS,
    characters: { 1: 'rudeus', 2: 'jebson' },
    ruleMode: 'eight_ball',
    durationSeconds: 123.9,
  });
  assert.ok(record);
  assert.equal(record.schema_version, 1);
  assert.equal(record.match_id, 'match-2v2-test');
  assert.equal(record.game_mode, 'eight_ball');
  assert.equal(record.game_version, GAME_VERSION);
  assert.equal(record.duration_seconds, 123);
  assert.equal(record.winner_team, 1);
  assert.equal(record.raw_match, match, 'full authoritative final match state is stored');
  assert.deepEqual(Object.keys(record.seats), ['1a', '2a', '1b', '2b']);
  assert.deepEqual(record.participants, [
    {
      seat_id: '1a', team: 1, character_id: 'rudeus', won: true, pots: 4,
      grade: getSeatGrade(match, '1a', 1),
    },
    {
      seat_id: '2a', team: 2, character_id: 'jebson', won: false, pots: 2,
      grade: getSeatGrade(match, '2a', 2),
    },
    {
      seat_id: '1b', team: 1, character_id: 'lawrence', won: true, pots: 3,
      grade: getSeatGrade(match, '1b', 1),
    },
    {
      seat_id: '2b', team: 2, character_id: 'yun', won: false, pots: 0,
      grade: getSeatGrade(match, '2b', 2),
    },
  ]);
  const row = toOnlineMatchRow(record);
  assert.equal(row.match_id, record.match_id);
  assert.equal(row.game_version, GAME_VERSION);
  assert.equal(row.raw_data.raw_match.phase, 'game_over');
  const roundTrip = JSON.parse(JSON.stringify(record)) as typeof record;
  assert.equal(roundTrip.match_id, record.match_id);
  assert.equal(roundTrip.raw_match.phase, 'game_over');
  assert.deepEqual(roundTrip.participants, record.participants);
});

check('1v1 fallback uses team totals/grades and duration/snooker mode', () => {
  const base = createInitialMatchState('P1', 'P2', 'zh');
  const match: MatchState = {
    ...base,
    phase: 'game_over',
    winner: 2,
    recap: {
      1: { ...EMPTY_SIDE_RECAP, pots: 3 },
      2: { ...EMPTY_SIDE_RECAP, pots: 8 },
    },
  };
  const record = buildOnlineMatchRecord({
    matchId: 'match-1v1-test',
    match,
    characters: { 1: 'reze', 2: 'esdeath' },
    ruleMode: 'snooker',
    durationSeconds: -10,
  });
  assert.ok(record);
  assert.equal(record.game_mode, 'snooker');
  assert.equal(record.duration_seconds, 0);
  assert.deepEqual(record.seats, {
    '1a': { name: 'P1', character: 'reze' },
    '2a': { name: 'P2', character: 'esdeath' },
  });
  assert.equal(record.participants.length, 2);
  assert.deepEqual(record.participants[0], {
    seat_id: '1a', team: 1, character_id: 'reze', won: false, pots: 3,
    grade: getGrade(match, 1),
  });
  assert.deepEqual(record.participants[1], {
    seat_id: '2a', team: 2, character_id: 'esdeath', won: true, pots: 8,
    grade: getGrade(match, 2),
  });
});

check('mixed 1v2 record uses team totals for the lone seat and seat totals for teammates', () => {
  const match = finishedState();
  const record = buildOnlineMatchRecord({
    matchId: 'match-1v2-test',
    match,
    seats: {
      '1a': { name: 'Solo', character: 'mikasa' },
      '2a': SEATS['2a']!,
      '2b': SEATS['2b']!,
    },
    characters: { 1: 'mikasa', 2: 'jebson' },
    durationSeconds: 60,
  });
  assert.ok(record);
  const solo = record.participants.find((p) => p.seat_id === '1a')!;
  const mate = record.participants.find((p) => p.seat_id === '2b')!;
  assert.equal(solo.pots, 7, 'lone player uses team recap pots, matching results UI');
  assert.equal(solo.grade, getGrade(match, 1));
  assert.equal(mate.pots, 0);
  assert.equal(mate.grade, getSeatGrade(match, '2b', 2));
});

check('record builder rejects non-finished or unidentified matches', () => {
  const base = finishedState();
  assert.equal(
    buildOnlineMatchRecord({
      matchId: 'x', match: { ...base, phase: 'aiming' },
      characters: { 1: 'reze', 2: 'esdeath' }, durationSeconds: 1,
    }),
    null
  );
  assert.equal(
    buildOnlineMatchRecord({
      matchId: '', match: base,
      characters: { 1: 'reze', 2: 'esdeath' }, durationSeconds: 1,
    }),
    null
  );
  assert.equal(
    buildOnlineMatchRecord({
      matchId: 'match-no-winner', match: { ...base, winner: null },
      characters: { 1: 'reze', 2: 'esdeath' }, durationSeconds: 1,
    }),
    null
  );
});

check('match ids are unique for separate matches and rematches', () => {
  const ids = new Set(Array.from({ length: 200 }, () => createMatchId()));
  assert.equal(ids.size, 200);
});

check('stats rows fill all characters, sort by usage, and average grades are mapped', () => {
  const rows: OnlineCharacterStatsRow[] = [
    {
      characterId: 'yun', usageCount: 2, pickRate: 0.4, winRate: 0.5,
      totalPots: 4, avgPots: 2, avgGradePoints: 2.5,
    },
    {
      characterId: 'rudeus', usageCount: 2, pickRate: 0.4, winRate: 1,
      totalPots: 8, avgPots: 4, avgGradePoints: 3.5,
    },
    {
      characterId: 'jebson', usageCount: 1, pickRate: 0.2, winRate: 0,
      totalPots: 1, avgPots: 1, avgGradePoints: 1.1,
    },
  ];
  const merged = mergeCharacterStatsRows(rows, ROSTER);
  assert.equal(merged.length, ROSTER.length);
  assert.deepEqual(merged.map((row) => row.characterId), [
    'yun', 'rudeus', 'jebson', 'lawrence', 'esdeath', 'reze', 'mikasa', 'celeste', 'weaver',
  ]);
  const lawrence = merged.find((row) => row.characterId === 'lawrence')!;
  assert.deepEqual(lawrence, {
    characterId: 'lawrence', usageCount: 0, pickRate: 0, winRate: 0,
    totalPots: 0, avgPots: 0, avgGradePoints: 0,
  });

  assert.equal(gradeFromAveragePoints(0), 'C');
  assert.equal(gradeFromAveragePoints(0.49), 'C');
  assert.equal(gradeFromAveragePoints(0.5), 'B');
  assert.equal(gradeFromAveragePoints(1.49), 'B');
  assert.equal(gradeFromAveragePoints(1.5), 'A');
  assert.equal(gradeFromAveragePoints(2.49), 'A');
  assert.equal(gradeFromAveragePoints(2.5), 'S');
  assert.equal(gradeFromAveragePoints(3.49), 'S');
  assert.equal(gradeFromAveragePoints(3.5), 'S+');
  assert.equal(gradeFromAveragePoints(4), 'S+');
});

console.log(`\n${passed} online stats checks passed`);
