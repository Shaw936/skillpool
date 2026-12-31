/** Menu keeps its position; match plays fresh no-repeat rounds. Entering match starts
 * at 0, avoids the previous exit track, and rounds never share a boundary track. Scenes
 * cross-fade over ~1s; switches pause/resume in place; blocked autoplay retries on input. */
export type MusicScene = 'menu' | 'match';
export interface MusicTrack {
  src: string;
  title?: string;
}
export const MUSIC_PLAYLISTS: Record<MusicScene, readonly MusicTrack[]> = {
  menu: [{ src: 'music/skillpool-k.mp3', title: 'Skillpool -K' }],
  match: [
    { src: 'music/b.mp3', title: 'b' },
    { src: 'music/come-together.mp3', title: 'Come Together' },
    { src: 'music/l.mp3', title: 'L' },
    { src: 'music/for-no-one.mp3', title: 'For No One' },
    { src: 'music/who-is-it.mp3', title: 'Who Is It' },
    { src: 'music/woman.mp3', title: 'Woman' },
  ],
};
const DEFAULT_VOLUME = 0.4;
export const MUSIC_CROSSFADE_MS = 1000;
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
  crossfadeMs?: number;
  /** Injectable RNG in [0, 1), so tests stay deterministic. */
  random?: () => number;
  /** Disable window gesture listeners in non-browser environments. */
  attachGestureUnlock?: boolean;
}
function readBaseUrl(): string {
  try {
    return (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  } catch {
    return '/';
  }
}
export class MusicPlayer {
  private readonly playlists: Record<MusicScene, readonly MusicTrack[]>;
  private readonly options: MusicPlayerOptions;
  private readonly baseUrl: string;
  private readonly baseVolume: number;
  private readonly crossfadeMs: number;
  private readonly random: () => number;
  private readonly audios: Record<MusicScene, MusicAudioLike | null> = { menu: null, match: null };
  private readonly loadedUrls: Record<MusicScene, string | null> = { menu: null, match: null };
  private readonly fades: Partial<Record<MusicScene, ReturnType<typeof setInterval>>> = {};
  private scene: MusicScene = 'menu';
  private trackIndex = 0;
  private enabled = false;
  private gestureBound = false;
  private round: number[] = [];
  private roundPos = 0;
  private lastLeftMatchSrc: string | null = null;
  constructor(
    playlists: Record<MusicScene, readonly MusicTrack[]> = MUSIC_PLAYLISTS,
    options: MusicPlayerOptions = {}
  ) {
    this.playlists = playlists;
    this.options = options;
    const base = options.baseUrl ?? readBaseUrl();
    this.baseUrl = base.endsWith('/') ? base : `${base}/`;
    this.baseVolume = options.volume ?? DEFAULT_VOLUME;
    this.crossfadeMs = options.crossfadeMs ?? MUSIC_CROSSFADE_MS;
    this.random = options.random ?? Math.random;
  }
  public get isEnabled(): boolean {
    return this.enabled;
  }
  public get currentScene(): MusicScene {
    return this.scene;
  }
  public get currentTrack(): MusicTrack | null {
    const playlist = this.playlists[this.scene] ?? [];
    return playlist.length > 0 ? (playlist[this.trackIndex] ?? null) : null;
  }
  public setEnabled(next: boolean): void {
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) this.pauseAll();
    else this.syncPlay(this.scene, false);
  }
  public setScene(next: MusicScene): void {
    if (this.scene === next) return;
    const prev = this.scene;
    if (prev === 'match') this.lastLeftMatchSrc = this.currentTrack?.src ?? this.lastLeftMatchSrc;
    this.scene = next;
    this.trackIndex = 0;
    if (next === 'match') {
      this.round = this.shuffledOrder(this.lastLeftMatchSrc);
      this.roundPos = 0;
      this.trackIndex = this.round[0] ?? 0;
      this.loadedUrls.match = null; // always restart a new round from 0
    }
    if (!this.enabled || (this.playlists[next] ?? []).length === 0) {
      this.pauseAll();
      return;
    }
    this.cancelFade(prev);
    this.cancelFade(next);
    const outgoing = this.audios[prev];
    if (outgoing && (outgoing.paused || this.crossfadeMs <= 0)) {
      outgoing.pause();
      outgoing.volume = this.baseVolume;
    } else if (outgoing) this.fade(prev, outgoing, 0, this.crossfadeMs, true);
    this.syncPlay(next, this.crossfadeMs > 0);
  }
  private resolveUrl(src: string): string {
    return /^https?:\/\//.test(src) ? src : `${this.baseUrl}${src.replace(/^\/+/, '')}`;
  }
  /** Fisher-Yates; swap the first two entries if the forbidden track leads. */
  private shuffledOrder(forbiddenSrc: string | null): number[] {
    const playlist = this.playlists.match ?? [];
    const order = playlist.map((_, index) => index);
    for (let i = order.length - 1; i > 0; i--) {
      const roll = Math.max(0, Math.min(0.999999, this.random()));
      const j = Math.floor(roll * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const forbidden = forbiddenSrc ? playlist.findIndex((track) => track.src === forbiddenSrc) : -1;
    if (order.length > 1 && order[0] === forbidden) [order[0], order[1]] = [order[1], order[0]];
    return order;
  }
  private ensureAudio(scene: MusicScene): MusicAudioLike | null {
    const existing = this.audios[scene];
    if (existing) return existing;
    let audio: MusicAudioLike;
    if (this.options.createAudio) audio = this.options.createAudio();
    else if (typeof Audio !== 'undefined') audio = new Audio();
    else return null;
    audio.loop = false;
    audio.preload = 'auto';
    audio.volume = this.baseVolume;
    audio.addEventListener('ended', () => this.handleEnded(scene));
    this.audios[scene] = audio;
    this.attachGestureUnlock();
    return audio;
  }
  private syncPlay(scene: MusicScene, fadeIn: boolean): void {
    const playlist = this.playlists[scene] ?? [];
    if (!this.enabled || this.scene !== scene || playlist.length === 0) {
      this.audios[scene]?.pause();
      return;
    }
    if (this.trackIndex < 0 || this.trackIndex >= playlist.length) this.trackIndex = 0;
    const track = playlist[this.trackIndex];
    const audio = this.audios[scene] ?? this.ensureAudio(scene);
    if (!track || !audio) return;
    const url = this.resolveUrl(track.src);
    const changed = this.loadedUrls[scene] !== url;
    this.cancelFade(scene);
    if (changed) {
      this.loadedUrls[scene] = url;
      audio.src = url;
      audio.currentTime = 0;
    }
    if (!fadeIn) audio.volume = this.baseVolume;
    else if (changed || audio.paused) audio.volume = 0;
    // play() rejects when autoplay is blocked or interrupted; a gesture or the next
    // toggle retries without drawing a new track.
    void Promise.resolve(audio.play()).catch(() => {});
    if (fadeIn) this.fade(scene, audio, this.baseVolume, this.crossfadeMs, false);
  }
  private fade(scene: MusicScene, audio: MusicAudioLike, to: number, ms: number, pauseAtEnd: boolean): void {
    this.cancelFade(scene);
    const from = audio.volume;
    if (ms <= 0) {
      audio.volume = to;
      if (pauseAtEnd) audio.pause();
      return;
    }
    const startedAt = Date.now();
    const step = () => {
      const progress = Math.min(1, (Date.now() - startedAt) / ms);
      audio.volume = from + (to - from) * progress;
      if (progress >= 1) {
        this.cancelFade(scene);
        if (pauseAtEnd) audio.pause();
      }
    };
    this.fades[scene] = setInterval(step, 20);
    step();
  }
  private cancelFade(scene: MusicScene): void {
    const timer = this.fades[scene];
    if (timer === undefined) return;
    clearInterval(timer);
    delete this.fades[scene];
  }
  private pauseAll(): void {
    for (const scene of ['menu', 'match'] as const) {
      this.cancelFade(scene);
      const audio = this.audios[scene];
      if (audio) {
        audio.pause();
        audio.volume = this.baseVolume;
      }
    }
  }
  private handleEnded(scene: MusicScene): void {
    if (!this.enabled || scene !== this.scene) return;
    const playlist = this.playlists[scene] ?? [];
    if (playlist.length === 0) return;
    if (scene === 'match') {
      if (++this.roundPos >= this.round.length) {
        // A fresh round; never open with the track that just ended.
        this.round = this.shuffledOrder(this.currentTrack?.src ?? null);
        this.roundPos = 0;
      }
      this.trackIndex = this.round[this.roundPos] ?? 0;
    } else this.trackIndex = (this.trackIndex + 1) % playlist.length;
    this.loadedUrls[scene] = null;
    this.syncPlay(scene, false);
  }
  private attachGestureUnlock(): void {
    if (this.gestureBound || this.options.attachGestureUnlock === false) return;
    if (typeof window === 'undefined') return;
    this.gestureBound = true;
    const retry = () => {
      if (this.enabled && this.audios[this.scene]?.paused) this.syncPlay(this.scene, false);
    };
    for (const type of ['pointerdown', 'keydown', 'touchstart', 'click']) {
      window.addEventListener(type, retry, true);
    }
  }
}
export const musicPlayer = new MusicPlayer();
