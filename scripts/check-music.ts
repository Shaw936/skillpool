import assert from 'node:assert/strict';
import { open, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  MUSIC_CROSSFADE_MS,
  MUSIC_PLAYLISTS,
  MusicPlayer,
  type MusicAudioLike,
  type MusicTrack,
} from '../src/audio/musicPlayer';

let passed = 0;

class FakeAudio implements MusicAudioLike {
  src = '';
  loop = true;
  preload = '';
  volume = 1;
  paused = true;
  currentTime = 0;
  ended = false;
  blocked = false;
  playCalls = 0;
  pauseCalls = 0;
  private listeners: Array<() => void> = [];

  play(): Promise<void> {
    this.playCalls++;
    if (this.blocked) return Promise.reject(new Error('NotAllowedError'));
    this.ended = false;
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.pauseCalls++;
    this.paused = true;
  }

  addEventListener(_type: 'ended', listener: () => void): void {
    this.listeners.push(listener);
  }

  /** Simulates the track reaching its natural end. */
  finish(): void {
    this.paused = true;
    this.ended = true;
    for (const listener of this.listeners) listener();
  }
}

interface SetupOptions {
  baseUrl?: string;
  crossfadeMs?: number;
  volume?: number;
  random?: () => number;
}

function setup(playlists = MUSIC_PLAYLISTS, options: SetupOptions = {}) {
  const audios: FakeAudio[] = [];
  const player = new MusicPlayer(playlists, {
    createAudio: () => {
      const audio = new FakeAudio();
      audios.push(audio);
      return audio;
    },
    baseUrl: options.baseUrl ?? '/',
    crossfadeMs: options.crossfadeMs ?? 0,
    volume: options.volume,
    random: options.random,
    attachGestureUnlock: false,
  });
  return { player, audios };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const tracks = (prefix: string, count: number): MusicTrack[] =>
  Array.from({ length: count }, (_, i) => ({ src: `music/${prefix}${i + 1}.mp3` }));

async function waitFor(check: () => boolean, label: string, timeoutMs = 1500): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`);
    await sleep(5);
  }
}

async function assertRealMp3(track: MusicTrack): Promise<void> {
  assert.ok(track, 'playlist track exists');
  const assetPath = path.resolve(process.cwd(), 'public', track.src);
  const info = await stat(assetPath);
  assert.ok(info.size > 1_000_000, `${track.src} is a real music file, not a placeholder`);
  const handle = await open(assetPath, 'r');
  try {
    const head = Buffer.alloc(3);
    await handle.read(head, 0, 3, 0);
    const id3 = head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33;
    const frame = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
    assert.ok(id3 || frame, `${track.src} is MP3 (ID3 tag or MPEG frame sync)`);
  } finally {
    await handle.close();
  }
}

// --- 1. Bundled assets and playlists ----------------------------------------
assert.equal(MUSIC_PLAYLISTS.menu.length, 1, 'outside a match, only the main theme is listed');
assert.deepEqual(
  MUSIC_PLAYLISTS.match.map((track) => track.src),
  [
    'music/b.mp3',
    'music/come-together.mp3',
    'music/l.mp3',
    'music/for-no-one.mp3',
    'music/who-is-it.mp3',
    'music/woman.mp3',
  ],
  'match playlist has the three original tracks plus the three new songs'
);
for (const track of [...MUSIC_PLAYLISTS.menu, ...MUSIC_PLAYLISTS.match]) {
  await assertRealMp3(track);
}
assert.equal(MUSIC_CROSSFADE_MS, 1000, 'scene cross-fade defaults to about one second');
passed++;

// --- 2. Disabled by default, then starts on enable -------------------------
{
  const { player, audios } = setup();
  player.setScene('menu');
  assert.equal(audios.length, 0, 'nothing is created or played before music is enabled');
  player.setEnabled(true);
  const audio = audios[0];
  assert.equal(audio.src, '/music/skillpool-k.mp3');
  assert.equal(audio.loop, false, 'loop is handled by the rotation, not native loop');
  assert.equal(audio.paused, false);
  assert.equal(audio.currentTime, 0);
  assert.equal(audio.volume, 0.4);
  assert.equal(audio.playCalls, 1);
  player.setEnabled(true);
  assert.equal(audio.playCalls, 1, 'enabling again while enabled is a no-op');
  passed++;
}

// --- 3. Single-track playlist loops from the top ---------------------------
{
  const { player, audios } = setup({ menu: MUSIC_PLAYLISTS.menu, match: [] });
  player.setEnabled(true);
  const audio = audios[0];
  audio.currentTime = 30.2;
  audio.finish();
  assert.equal(audio.src, '/music/skillpool-k.mp3');
  assert.equal(audio.currentTime, 0, 'restarts from 0 when the single track ends');
  assert.equal(audio.playCalls, 2);
  assert.equal(audio.paused, false);
  passed++;
}

// --- 4. Music switch pauses and resumes in place ---------------------------
{
  const { player, audios } = setup();
  player.setEnabled(true);
  const audio = audios[0];
  audio.currentTime = 12.5;
  player.setEnabled(false);
  assert.equal(audio.paused, true, 'turning music off pauses it');
  assert.equal(audio.currentTime, 12.5, 'position is kept while paused');
  player.setEnabled(true);
  assert.equal(audio.paused, false, 'turning music back on resumes');
  assert.equal(audio.currentTime, 12.5);
  assert.equal(audio.src, '/music/skillpool-k.mp3');
  assert.equal(audio.playCalls, 2);
  passed++;
}

// --- 5. Empty match playlist is silent; returning restores resumed menu ----
{
  const { player, audios } = setup({ menu: MUSIC_PLAYLISTS.menu, match: [] });
  player.setEnabled(true);
  const menuAudio = audios[0];
  menuAudio.currentTime = 41.5;
  const callsBefore = menuAudio.playCalls;
  player.setScene('match');
  assert.equal(player.currentTrack, null);
  assert.equal(menuAudio.paused, true, 'no match music: entering a match silences menu music');
  assert.equal(menuAudio.playCalls, callsBefore, 'empty match playlist must not start any track');
  assert.equal(audios.length, 1, 'empty match playlist creates no extra audio element');
  player.setScene('menu');
  assert.equal(player.currentTrack?.src, 'music/skillpool-k.mp3');
  assert.equal(menuAudio.paused, false, 'returning to the menu resumes the menu theme');
  assert.equal(menuAudio.currentTime, 41.5, 'menu K resumes where it paused');
  passed++;
}

// --- 6. In-match random rounds: no repeats, no repeat across round boundary --
{
  // Entry + three round-boundary shuffles, each consuming five Fisher-Yates rolls.
  const rolls = [
    ...Array(5).fill(0.999),
    ...Array(5).fill(0),
    ...Array(5).fill(0.999),
    ...Array(5).fill(0),
  ];
  let rollIndex = 0;
  let randomCalls = 0;
  const { player, audios } = setup(MUSIC_PLAYLISTS, {
    baseUrl: 'https://example.test/game/',
    random: () => {
      randomCalls++;
      return rolls[rollIndex++ % rolls.length];
    },
  });
  player.setScene('match');
  player.setEnabled(true);
  const audio = audios[0];
  const playlist = MUSIC_PLAYLISTS.match.map((track) => `https://example.test/game/${track.src}`);
  assert.equal(randomCalls, 5, 'entering match draws one Fisher-Yates shuffle (five rolls)');
  const roundOrders: string[][] = [];
  let previousLast: string | null = null;
  for (let round = 0; round < 3; round++) {
    const heardInRound: string[] = [];
    for (let i = 0; i < playlist.length; i++) {
      assert.ok(audio.src.startsWith('https://example.test/game/'), 'base URL is applied');
      if (i === 0 && previousLast) {
        assert.notEqual(audio.src, previousLast, 'no same track across a round boundary');
      }
      heardInRound.push(audio.src);
      assert.equal(audio.currentTime, 0, 'each track starts from the beginning');
      assert.equal(audio.paused, false);
      const callsBefore = audio.playCalls;
      audio.currentTime = 77.7;
      audio.finish();
      assert.ok(audio.playCalls > callsBefore, 'finishing a track immediately plays the next one');
    }
    assert.deepEqual(
      [...new Set(heardInRound)].sort(),
      [...playlist].sort(),
      `round ${round + 1} contains all six tracks exactly once`
    );
    roundOrders.push(heardInRound);
    previousLast = heardInRound[heardInRound.length - 1];
  }
  const expectedOrders = [
    ['b', 'come-together', 'l', 'for-no-one', 'who-is-it', 'woman'],
    ['come-together', 'l', 'for-no-one', 'who-is-it', 'woman', 'b'],
    ['come-together', 'b', 'l', 'for-no-one', 'who-is-it', 'woman'],
  ].map((names) => names.map((name) => `https://example.test/game/music/${name}.mp3`));
  assert.deepEqual(roundOrders, expectedOrders, 'each round follows the injected shuffle');
  assert.notDeepEqual(roundOrders[0], roundOrders[1], 'rounds can play in a different order');
  assert.equal(randomCalls, 20, 'entry plus three round boundaries each consume one five-roll shuffle');
  passed++;
}

// --- 7. Autoplay rejection is survived and retried on user gesture ---------
{
  const audios: FakeAudio[] = [];
  const handlers = new Map<string, () => void>();
  (globalThis as { window?: unknown }).window = {
    addEventListener: (type: string, fn: () => void) => handlers.set(type, fn),
  };
  try {
    const player = new MusicPlayer(MUSIC_PLAYLISTS, {
      createAudio: () => {
        const audio = new FakeAudio();
        audio.blocked = true;
        audios.push(audio);
        return audio;
      },
      baseUrl: '/',
    });
    player.setEnabled(true);
    await flush();
    const audio = audios[0];
    assert.equal(audio.playCalls, 1);
    assert.equal(audio.paused, true, 'blocked autoplay leaves the track paused');
    for (const type of ['pointerdown', 'keydown', 'touchstart', 'click']) {
      assert.ok(handlers.has(type), `retry listener registered for ${type}`);
    }
    audio.blocked = false;
    handlers.get('pointerdown')?.();
    await flush();
    assert.equal(audio.playCalls, 2, 'first gesture retries playback');
    assert.equal(audio.paused, false);
    handlers.get('click')?.();
    assert.equal(audio.playCalls, 2, 'gestures do nothing once music is playing');
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
  passed++;
}

// --- 8. Disabled music never starts from a gesture -------------------------
{
  const audios: FakeAudio[] = [];
  const handlers = new Map<string, () => void>();
  (globalThis as { window?: unknown }).window = {
    addEventListener: (type: string, fn: () => void) => handlers.set(type, fn),
  };
  try {
    const player = new MusicPlayer(MUSIC_PLAYLISTS, {
      createAudio: () => {
        const audio = new FakeAudio();
        audios.push(audio);
        return audio;
      },
    });
    player.setEnabled(true);
    player.setEnabled(false);
    const audio = audios[0];
    audio.playCalls = 0;
    audio.paused = true;
    handlers.get('pointerdown')?.();
    assert.equal(audio.playCalls, 0, 'gesture must not restart music after the switch was turned off');
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
  passed++;
}

// --- 9. Match entry: random start at 0, never the previous exit track ------
{
  let randomCalls = 0;
  const { player, audios } = setup(MUSIC_PLAYLISTS, {
    random: () => {
      randomCalls++;
      return 0.999;
    },
  });
  player.setEnabled(true);
  player.setScene('match');
  const menuAudio = audios[0];
  const matchAudio = audios[1];
  assert.equal(player.currentTrack?.src, 'music/b.mp3');
  matchAudio.currentTime = 19.4;
  player.setScene('menu');
  assert.equal(menuAudio.currentTime, 0);
  const callsBeforeReentry = randomCalls;
  player.setScene('match');
  // Raw shuffle would again lead with b, but b was the track playing on exit.
  assert.equal(player.currentTrack?.src, 'music/come-together.mp3', 'entry avoids the previous exit track');
  assert.equal(matchAudio.currentTime, 0, 'a new match round starts from the beginning');
  assert.equal(matchAudio.paused, false);
  assert.equal(randomCalls, callsBeforeReentry + 5, 'entering match performs a fresh shuffle');
  passed++;
}

// --- 10. Scene cross-fade and independent menu/match positions -------------
{
  const { player, audios } = setup(MUSIC_PLAYLISTS, {
    crossfadeMs: 300,
    random: () => 0.999,
  });
  player.setEnabled(true);
  const menuAudio = audios[0];
  menuAudio.currentTime = 42.5;
  player.setScene('match');
  const matchAudio = audios[1];
  assert.equal(matchAudio.paused, false, 'incoming match audio starts immediately');
  assert.equal(matchAudio.currentTime, 0);
  assert.equal(menuAudio.paused, false, 'outgoing menu audio keeps playing while fading');
  assert.ok(matchAudio.volume < 0.4, 'incoming track starts below full volume');
  await waitFor(
    () => matchAudio.volume > 0 && matchAudio.volume < 0.4 && menuAudio.volume > 0 && menuAudio.volume < 0.4,
    'both sides of the cross-fade to be audible mid-ramp',
    250
  );
  await waitFor(() => menuAudio.paused && matchAudio.volume === 0.4, 'match cross-fade to settle');
  assert.equal(menuAudio.volume, 0);
  assert.equal(menuAudio.currentTime, 42.5, 'menu position is untouched while match plays');
  assert.equal(matchAudio.paused, false);

  matchAudio.currentTime = 7.5;
  player.setScene('menu');
  await waitFor(() => matchAudio.paused && menuAudio.volume === 0.4, 'menu cross-fade to settle');
  assert.equal(menuAudio.paused, false);
  assert.equal(menuAudio.currentTime, 42.5, 'menu K resumes from its saved position');
  assert.equal(matchAudio.volume, 0);
  passed++;
}

// --- 11. Rapid scene switches settle on only the active scene --------------
{
  let randomCalls = 0;
  const { player, audios } = setup(MUSIC_PLAYLISTS, {
    crossfadeMs: 60,
    random: () => {
      randomCalls++;
      return 0.999;
    },
  });
  player.setEnabled(true);
  const menuAudio = audios[0];
  menuAudio.currentTime = 11;
  player.setScene('match');
  for (let i = 0; i < 4; i++) {
    player.setScene('menu');
    player.setScene('match');
  }
  assert.equal(player.currentScene, 'match');
  await waitFor(
    () => menuAudio.paused && !audios[1].paused && menuAudio.volume === 0 && audios[1].volume === 0.4,
    'rapid switches to settle with only match playing'
  );
  assert.equal(menuAudio.paused, true, 'cancelled fades never leave the menu playing');
  assert.equal(audios[1].paused, false, 'active match audio is playing');
  assert.equal(audios[1].volume, 0.4);
  assert.equal(menuAudio.volume, 0);
  assert.equal(audios.length, 2, 'repeated switches reuse one element per scene');
  assert.equal(randomCalls, 25, 'only real match entries shuffle (five entries)');
  assert.equal(audios[1].currentTime, 0, 'the last re-entry started its track from the beginning');
  passed++;
}

// --- 12. Music switch does not redraw or reorder match music ---------------
{
  let randomCalls = 0;
  const { player, audios } = setup(MUSIC_PLAYLISTS, {
    random: () => {
      randomCalls++;
      return 0;
    },
  });
  player.setEnabled(true);
  player.setScene('match');
  const matchAudio = audios[1];
  const before = player.currentTrack?.src;
  const callsAfterEntry = randomCalls;
  matchAudio.currentTime = 33.3;
  const playCallsBefore = matchAudio.playCalls;
  player.setEnabled(false);
  assert.equal(matchAudio.paused, true);
  assert.equal(matchAudio.currentTime, 33.3);
  player.setEnabled(true);
  assert.equal(player.currentTrack?.src, before, 'toggling back on keeps the same track');
  assert.equal(matchAudio.src, `/${before}`, 'the same audio URL resumes');
  assert.equal(matchAudio.currentTime, 33.3, 'playback resumes at the paused position');
  assert.equal(matchAudio.paused, false);
  assert.equal(matchAudio.playCalls, playCallsBefore + 1);
  assert.equal(randomCalls, callsAfterEntry, 'pause/resume never draws a new random order');
  passed++;
}

{
  const { player } = setup(MUSIC_PLAYLISTS, { random: () => 0 });
  player.setScene('match');
  assert.equal(player.currentTrack?.src, 'music/come-together.mp3');
  player.setScene('menu');
  assert.equal(player.currentTrack?.src, 'music/skillpool-k.mp3', 'muted scene changes restore the menu index');
  passed++;
}

console.log(`check-music: ${passed} groups passed`);
