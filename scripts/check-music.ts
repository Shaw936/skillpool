import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {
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

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const tracks = (prefix: string, count: number): MusicTrack[] =>
  Array.from({ length: count }, (_, i) => ({ src: `music/${prefix}${i + 1}.mp3` }));

function setup(playlists = MUSIC_PLAYLISTS, options: { baseUrl?: string } = {}) {
  const audio = new FakeAudio();
  const player = new MusicPlayer(playlists, {
    createAudio: () => audio,
    baseUrl: options.baseUrl ?? '/',
    attachGestureUnlock: false,
  });
  return { audio, player };
}

// --- 1. Bundled asset and playlists ----------------------------------------
const menuTrack = MUSIC_PLAYLISTS.menu[0];
assert.ok(menuTrack, 'menu playlist must contain the AI-generated theme');
// Bundled checks run from a temp directory, so resolve assets from the repo cwd.
const assetPath = path.resolve(process.cwd(), 'public', menuTrack.src);
const assetStat = await stat(assetPath);
assert.ok(assetStat.size > 1_000_000, 'menu track is a real music file, not a placeholder');
const head = (await readFile(assetPath)).subarray(0, 3);
const isMp3 =
  (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) ||
  (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
assert.ok(isMp3, 'menu track is MP3 (ID3 tag or MPEG frame sync)');
assert.equal(MUSIC_PLAYLISTS.match.length, 0, 'no in-match music yet: the match playlist is empty');
passed++;

// --- 2. Disabled by default, then starts on enable -------------------------
{
  const audio = new FakeAudio();
  const player = new MusicPlayer(MUSIC_PLAYLISTS, {
    createAudio: () => audio,
    baseUrl: '/',
    attachGestureUnlock: false,
  });
  player.setScene('menu');
  assert.equal(audio.playCalls, 0, 'nothing plays before music is enabled');
  player.setEnabled(true);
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
  const { audio, player } = setup();
  player.setEnabled(true);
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
  const { audio, player } = setup();
  player.setEnabled(true);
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

// --- 5. Empty match playlist is silent; returning restores menu music ------
{
  const { audio, player } = setup();
  player.setEnabled(true);
  const callsBefore = audio.playCalls;
  player.setScene('match');
  assert.equal(player.currentTrack, null);
  assert.equal(audio.paused, true, 'no in-match music yet: entering a match silences menu music');
  assert.equal(audio.playCalls, callsBefore, 'empty match playlist must not start any track');
  player.setScene('menu');
  assert.equal(player.currentTrack?.src, 'music/skillpool-k.mp3');
  assert.equal(audio.paused, false, 'returning to the menu resumes the menu theme');
  passed++;
}

// --- 6. In-match rotation: ordered, wraps after the last track -------------
{
  const playlists = { menu: tracks('menu', 1), match: tracks('match', 3) };
  const { audio, player } = setup(playlists, { baseUrl: 'https://example.test/game/' });
  player.setScene('match');
  player.setEnabled(true);
  assert.equal(audio.src, 'https://example.test/game/music/match1.mp3');
  for (const expected of [2, 3, 1, 2]) {
    audio.currentTime = 77.7;
    audio.finish();
    assert.equal(audio.src, `https://example.test/game/music/match${expected}.mp3`);
    assert.equal(audio.currentTime, 0, 'each rotated track starts from the beginning');
    assert.equal(audio.paused, false);
  }
  const callsBefore = audio.playCalls;
  player.setScene('menu');
  assert.equal(audio.src, 'https://example.test/game/music/menu1.mp3', 'scene switch picks that scene playlist');
  assert.equal(audio.playCalls, callsBefore + 1);
  passed++;
}

// --- 7. Autoplay rejection is survived and retried on user gesture ---------
{
  const audio = new FakeAudio();
  audio.blocked = true;
  const handlers = new Map<string, () => void>();
  (globalThis as { window?: unknown }).window = {
    addEventListener: (type: string, fn: () => void) => handlers.set(type, fn),
  };
  try {
    const player = new MusicPlayer(MUSIC_PLAYLISTS, {
      createAudio: () => audio,
      baseUrl: '/',
    });
    player.setEnabled(true);
    await flush();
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
  const audio = new FakeAudio();
  const handlers = new Map<string, () => void>();
  (globalThis as { window?: unknown }).window = {
    addEventListener: (type: string, fn: () => void) => handlers.set(type, fn),
  };
  try {
    const player = new MusicPlayer(MUSIC_PLAYLISTS, { createAudio: () => audio });
    player.setEnabled(true);
    player.setEnabled(false);
    audio.playCalls = 0;
    audio.paused = true;
    handlers.get('pointerdown')?.();
    assert.equal(audio.playCalls, 0, 'gesture must not restart music after the switch was turned off');
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
  passed++;
}

console.log(`check-music: ${passed} groups passed`);
