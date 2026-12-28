/**
 * Background music with per-scene playlists.
 *
 * - `menu`: the AI-generated main theme. Plays on the roster/lobby screens.
 * - `match`: in-match rotation. Intentionally empty for now — an empty playlist
 *   is silent. Add tracks to `MUSIC_PLAYLISTS.match` and the player rotates
 *   through them in order, wrapping from the last track to the first.
 *
 * Uses a plain HTMLAudioElement (native MP3 playback, no decoding in JS).
 * Browsers block audio until a user gesture, so playback is retried on the
 * first pointer/key/touch interaction. Toggling the music switch off pauses
 * and keeps the current position; toggling it back on resumes.
 */

export type MusicScene = 'menu' | 'match';

export interface MusicTrack {
  /** Path under the app base URL, e.g. `music/skillpool-k.mp3`. */
  src: string;
  title?: string;
}

export const MUSIC_PLAYLISTS: Record<MusicScene, readonly MusicTrack[]> = {
  menu: [{ src: 'music/skillpool-k.mp3', title: 'Skillpool -K' }],
  // No in-match music yet. Adding entries here is the only change needed to
  // turn on in-match rotation; the player logic below already handles it.
  match: [],
};

const DEFAULT_VOLUME = 0.4;

/** The subset of HTMLAudioElement the player uses; lets checks inject a fake. */
export interface MusicAudioLike {
  src: string;
  loop: boolean;
  preload: string;
  volume: number;
  readonly paused: boolean;
  currentTime: number;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: 'ended', listener: () => void): void;
}

interface MusicPlayerOptions {
  createAudio?: () => MusicAudioLike;
  baseUrl?: string;
  volume?: number;
  /** Disable window gesture listeners in non-browser environments. */
  attachGestureUnlock?: boolean;
}

function readBaseUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
    return env?.BASE_URL ?? '/';
  } catch {
    return '/';
  }
}

export class MusicPlayer {
  private readonly playlists: Record<MusicScene, readonly MusicTrack[]>;
  private readonly options: MusicPlayerOptions;
  private readonly baseUrl: string;
  private audio: MusicAudioLike | null = null;
  private scene: MusicScene = 'menu';
  private trackIndex = 0;
  private enabled = false;
  private loadedUrl: string | null = null;
  private gestureBound = false;

  constructor(
    playlists: Record<MusicScene, readonly MusicTrack[]> = MUSIC_PLAYLISTS,
    options: MusicPlayerOptions = {}
  ) {
    this.playlists = playlists;
    this.options = options;
    const base = options.baseUrl ?? readBaseUrl();
    this.baseUrl = base.endsWith('/') ? base : `${base}/`;
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public get currentScene(): MusicScene {
    return this.scene;
  }

  public get currentTrack(): MusicTrack | null {
    const playlist = this.playlists[this.scene] ?? [];
    return playlist.length > 0 ? playlist[this.trackIndex] ?? null : null;
  }

  public setEnabled(next: boolean): void {
    if (this.enabled === next) return;
    this.enabled = next;
    if (next) {
      this.syncPlay();
    } else {
      this.audio?.pause();
    }
  }

  public setScene(next: MusicScene): void {
    if (this.scene === next) return;
    this.scene = next;
    this.trackIndex = 0;
    if (this.enabled) {
      this.syncPlay();
    } else {
      this.audio?.pause();
    }
  }

  private resolveUrl(src: string): string {
    if (/^https?:\/\//.test(src)) return src;
    return `${this.baseUrl}${src.replace(/^\/+/, '')}`;
  }

  private ensureAudio(): MusicAudioLike | null {
    if (this.audio) return this.audio;
    let audio: MusicAudioLike;
    if (this.options.createAudio) {
      audio = this.options.createAudio();
    } else if (typeof Audio !== 'undefined') {
      audio = new Audio();
    } else {
      return null;
    }
    audio.loop = false;
    audio.preload = 'auto';
    audio.volume = this.options.volume ?? DEFAULT_VOLUME;
    audio.addEventListener('ended', this.handleEnded);
    this.audio = audio;
    this.attachGestureUnlock();
    return audio;
  }

  private syncPlay(): void {
    const playlist = this.playlists[this.scene] ?? [];
    if (!this.enabled || playlist.length === 0) {
      this.audio?.pause();
      return;
    }
    if (this.trackIndex >= playlist.length) this.trackIndex = 0;
    const track = playlist[this.trackIndex];
    const audio = this.audio ?? this.ensureAudio();
    if (!audio) return;
    const url = this.resolveUrl(track.src);
    if (this.loadedUrl !== url) {
      this.loadedUrl = url;
      audio.src = url;
      audio.currentTime = 0;
    }
    // play() rejects when autoplay is blocked or interrupted; the gesture
    // listener (or the next ended/toggle) will start it again.
    void Promise.resolve(audio.play()).catch(() => {});
  }

  private readonly handleEnded = (): void => {
    const playlist = this.playlists[this.scene] ?? [];
    if (!this.enabled || playlist.length === 0) return;
    this.trackIndex = (this.trackIndex + 1) % playlist.length;
    // Force a fresh start even when the next track is the same single track.
    this.loadedUrl = null;
    this.syncPlay();
  };

  private attachGestureUnlock(): void {
    if (this.gestureBound || this.options.attachGestureUnlock === false) return;
    if (typeof window === 'undefined') return;
    this.gestureBound = true;
    const retry = () => {
      if (!this.enabled) return;
      const audio = this.audio;
      if (audio && audio.paused) this.syncPlay();
    };
    for (const type of ['pointerdown', 'keydown', 'touchstart', 'click']) {
      window.addEventListener(type, retry, true);
    }
  }
}

export const musicPlayer = new MusicPlayer();
