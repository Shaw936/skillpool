import { isPointOnConveyor } from '../skills/celeste';
import type { Ball, ConveyorBeltState } from '../types/game';
import { soundEngine } from './soundEngine';

/**
 * Madeline's guide-belt sound and the optional URL-gated candidate lab.
 *
 * Normal matches use the chosen B / "Velvet Glide" clip at 30% volume.
 * Only the cue ball and balls struck by it trigger; the short swish fades out
 * as soon as no qualifying ball is on a belt any more. The candidate panel and
 * A-E switching only appear with `?guideSfx=1` (or a candidate id).
 */

type CandidateId = 'silk-breeze' | 'velvet-glide' | 'lumen-pulse' | 'warm-current' | 'dew-ribbon';
type AuditionChoice = CandidateId | 'off';

interface Candidate {
  id: CandidateId;
  key: string;
  label: string;
  file: string;
}

const CANDIDATES: Candidate[] = [
  { id: 'silk-breeze', key: 'A', label: '柔风', file: 'silk-breeze.wav' },
  { id: 'velvet-glide', key: 'B', label: '丝绒', file: 'velvet-glide.wav' },
  { id: 'lumen-pulse', key: 'C', label: '微光', file: 'lumen-pulse.wav' },
  { id: 'warm-current', key: 'D', label: '暖流', file: 'warm-current.wav' },
  { id: 'dew-ribbon', key: 'E', label: '露珠', file: 'dew-ribbon.wav' },
];

const PRIMARY_ID: CandidateId = 'velvet-glide';
const PRIMARY_VOLUME = 0.3;
const STORAGE_KEY = 'skillpool.guide-audition.candidate';
const EXIT_FADE_SEC = 0.11;

interface AuditionVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

function resolveInitialChoice(): AuditionChoice {
  if (typeof window === 'undefined') return 'silk-breeze';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const storedCandidate = CANDIDATES.find((c) => c.id === stored);
    if (storedCandidate) return storedCandidate.id;
  } catch {
    // Private browsing / embedded browsers can block localStorage; fall back to the chosen B.
  }
  return PRIMARY_ID;
}

function readLabFlag(): { enabled: boolean; requested: string | null } {
  if (typeof window === 'undefined') return { enabled: false, requested: null };
  const query = new URLSearchParams(window.location.search);
  const raw = query.get('guideSfx');
  if (raw === null || ['0', 'false', 'off'].includes(raw.toLowerCase())) {
    return { enabled: false, requested: null };
  }
  return { enabled: true, requested: raw };
}

const labFlag = readLabFlag();
const labEnabled = labFlag.enabled;

let selectedId: AuditionChoice = labEnabled ? resolveInitialChoice() : PRIMARY_ID;
if (labFlag.requested && CANDIDATES.some((c) => c.id === labFlag.requested)) {
  selectedId = labFlag.requested as CandidateId;
}

let panel: HTMLElement | null = null;
let collapseButton: HTMLButtonElement | null = null;
let statusEl: HTMLElement | null = null;
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let limiter: DynamicsCompressorNode | null = null;
let volume = PRIMARY_VOLUME;
let unlocked = false;
let entryToken = 0;
let lastPresence = false;
let presenceVoice: AuditionVoice | null = null;
const activeVoices = new Set<AuditionVoice>();
const buffers = new Map<CandidateId, AudioBuffer>();
const bufferLoads = new Map<CandidateId, Promise<AudioBuffer | null>>();

function assetUrl(candidate: Candidate): string {
  return `${import.meta.env.BASE_URL}audio-audition/${candidate.file}`;
}

function candidateById(id: AuditionChoice): Candidate | null {
  return CANDIDATES.find((c) => c.id === id) ?? null;
}

function ensureAudio(): AudioContext | null {
  if (audioCtx) return audioCtx;
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  audioCtx = new AudioCtor();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = volume;
  limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 8;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;
  masterGain.connect(limiter);
  limiter.connect(audioCtx.destination);
  return audioCtx;
}

function loadBuffer(candidate: Candidate): Promise<AudioBuffer | null> {
  const ready = buffers.get(candidate.id);
  if (ready) return Promise.resolve(ready);
  const existing = bufferLoads.get(candidate.id);
  if (existing) return existing;
  const load = (async () => {
    const ctx = ensureAudio();
    if (!ctx) return null;
    try {
      const response = await fetch(assetUrl(candidate));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(data);
      buffers.set(candidate.id, decoded);
      return decoded;
    } catch (error) {
      console.warn(`[guide-audition] failed to load ${candidate.id}`, error);
      return null;
    } finally {
      bufferLoads.delete(candidate.id);
    }
  })();
  bufferLoads.set(candidate.id, load);
  return load;
}

function preload() {
  for (const candidate of CANDIDATES) {
    void loadBuffer(candidate);
  }
}

function unlockAudio() {
  const ctx = ensureAudio();
  if (!ctx) return;
  if (!unlocked) {
    unlocked = true;
    preload();
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // The next explicit click/pointer gesture will retry resuming.
    });
  }
}

function setStatus(text: string): void {
  if (statusEl) statusEl.textContent = text;
}

function refreshPanel(): void {
  if (!panel) return;
  const active = candidateById(selectedId);
  panel.dataset.selected = selectedId;
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-choice]')) {
    const isSelected = button.dataset.choice === selectedId;
    button.setAttribute('aria-pressed', String(isSelected));
    button.classList.toggle('is-selected', isSelected);
  }
  setStatus(
    active
      ? `当前 ${active.key} · ${active.label}`
      : '已关闭 · 点 A–E 开启'
  );
}

function persistChoice(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, selectedId);
  } catch {
    // Persistence is a convenience only; the hook remains fully usable without it.
  }
}

function fadeOutVoice(voice: AuditionVoice, fadeSec: number): void {
  const ctx = audioCtx;
  if (!ctx) return;
  const now = ctx.currentTime;
  const current = Math.max(0.0001, voice.gain.gain.value);
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setValueAtTime(current, now);
  voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
  try {
    voice.source.stop(now + fadeSec + 0.02);
  } catch {
    // Already finished.
  }
}

/** Stops every audition voice quickly (used only when switching candidates or closing). */
function stopAllVoices(fadeSec = 0.04): void {
  entryToken++;
  presenceVoice = null;
  for (const voice of activeVoices) fadeOutVoice(voice, fadeSec);
}

function startVoice(candidate: Candidate, asPresence: boolean): void {
  const token = ++entryToken;
  if (soundEngine.isMuted()) return;
  const ctx = ensureAudio();
  if (!ctx || !masterGain) return;
  unlockAudio();
  void loadBuffer(candidate).then((buffer) => {
    if (!buffer || token !== entryToken || selectedId !== candidate.id) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0.95;
    source.connect(voiceGain);
    voiceGain.connect(masterGain!);
    const voice: AuditionVoice = { source, gain: voiceGain };
    activeVoices.add(voice);
    if (asPresence) presenceVoice = voice;
    source.onended = () => {
      activeVoices.delete(voice);
      if (presenceVoice === voice) presenceVoice = null;
      if (token === entryToken && panel) refreshPanel();
    };
    try {
      source.start();
    } catch {
      activeVoices.delete(voice);
      if (presenceVoice === voice) presenceVoice = null;
    }
  });
}

function choose(next: AuditionChoice, testNow: boolean): void {
  selectedId = next;
  persistChoice();
  stopAllVoices();
  refreshPanel();
  if (testNow) {
    const candidate = candidateById(next);
    // If a qualifying ball is currently riding a belt, let the clicked preview
    // also act as the presence voice so it fades out when the ball leaves.
    if (candidate) startVoice(candidate, lastPresence);
  }
}

function ensurePanel(): void {
  if (panel || typeof document === 'undefined') return;
  const style = document.createElement('style');
  style.textContent = `
    .guide-audition-lab {
      position: fixed;
      left: 14px;
      bottom: 14px;
      z-index: 120;
      width: 382px;
      max-width: calc(100vw - 28px);
      padding: 8px 10px 9px;
      border: 1px solid rgba(126, 231, 203, 0.28);
      border-radius: 14px;
      background: rgba(7, 20, 18, 0.91);
      color: #eef8f5;
      box-shadow: 0 14px 38px rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(14px);
      font-family: ui-sans-serif, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
      line-height: 1.4;
    }
    .guide-audition-lab * { box-sizing: border-box; }
    .gal-head { display: flex; align-items: center; gap: 6px; height: 20px; }
    .gal-title { flex: 0 0 auto; color: #b6ffe9; font-size: 10.5px; font-weight: 750; letter-spacing: 0.04em; white-space: nowrap; }
    .gal-collapse {
      flex: 0 0 auto; width: 20px; height: 20px; padding: 0; border: 1px solid rgba(177,220,210,.18);
      border-radius: 6px; background: rgba(255,255,255,.04); color: #b8d4cc; cursor: pointer;
      font: inherit; font-size: 12px; line-height: 1;
    }
    .guide-audition-lab.is-collapsed .gal-choices { display: none; }
    .gal-choices { display: flex; gap: 3px; margin-top: 6px; }
    .gal-choice {
      flex: 1 1 0; min-width: 0; height: 30px; padding: 0 2px;
      border: 1px solid rgba(177,220,210,.16); border-radius: 8px;
      background: rgba(255,255,255,.035); color: #cfe4de;
      cursor: pointer; font: inherit; font-size: 10.5px; white-space: nowrap;
      transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
    }
    .gal-choice b { margin-right: 2px; color: #8ee8d0; font-size: 9.5px; }
    .gal-choice:hover { border-color: rgba(126,231,203,.55); background: rgba(126,231,203,.1); }
    .gal-choice.is-selected {
      border-color: rgba(126,231,203,.82); background: rgba(126,231,203,.18); color: #f1fffa;
    }
    .gal-choice.is-off { flex: 0 0 30px; color: #9eb7b0; }
    .gal-volume { display: flex; align-items: center; gap: 3px; flex: 0 0 auto; color: #7f9b93; font-size: 9.5px; }
    .gal-volume input { width: 46px; height: 3px; margin: 0; accent-color: #7ee7cb; cursor: pointer; }
    .gal-status {
      flex: 1 1 0; min-width: 0; overflow: hidden; color: #9eb7b0; font-size: 10px;
      text-overflow: ellipsis; white-space: nowrap;
    }
    @media (max-width: 860px) { .guide-audition-lab { display: none; } }
  `;
  document.head.appendChild(style);

  panel = document.createElement('aside');
  panel.className = 'guide-audition-lab';
  panel.setAttribute('aria-label', '导流带音效临时试听');
  panel.innerHTML = `
    <div class="gal-head">
      <div class="gal-title">导流带试听</div>
      <div class="gal-status" role="status" aria-live="polite"></div>
      <label class="gal-volume">音
        <input type="range" min="0" max="100" value="${Math.round(volume * 100)}" aria-label="游戏内试听音量" />
      </label>
      <button class="gal-collapse" type="button" aria-expanded="true" aria-label="收起试听面板" title="收起 / 展开">−</button>
    </div>
    <div class="gal-choices"></div>
  `;
  panel.title = '球第一次进入导流带时，会按当前候选播放一次';
  statusEl = panel.querySelector<HTMLElement>('.gal-status');
  collapseButton = panel.querySelector<HTMLButtonElement>('.gal-collapse');
  const choices = panel.querySelector<HTMLElement>('.gal-choices');
  if (!choices || !collapseButton) return;

  const addChoice = (choice: AuditionChoice, label: string, title: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `gal-choice${choice === 'off' ? ' is-off' : ''}`;
    button.dataset.choice = choice;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.innerHTML = label;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      choose(choice, choice !== 'off');
      // Keep Space/arrow keys flowing to the match, not re-triggering this button.
      button.blur();
    });
    choices.appendChild(button);
  };
  for (const candidate of CANDIDATES) {
    addChoice(candidate.id, `<b>${candidate.key}</b>${candidate.label}`, `${candidate.key} · ${candidate.label}`);
  }
  addChoice('off', '关', '关闭导流带试听音效');
  panel.querySelector<HTMLInputElement>('.gal-volume input')?.addEventListener('input', (event) => {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    volume = Math.max(0, Math.min(1, value / 100));
    if (audioCtx && masterGain) {
      masterGain.gain.setTargetAtTime(volume, audioCtx.currentTime, 0.015);
    }
  });
  collapseButton.addEventListener('click', (event) => {
    event.stopPropagation();
    const collapsed = panel?.classList.toggle('is-collapsed') ?? false;
    collapseButton?.setAttribute('aria-expanded', String(!collapsed));
    collapseButton?.setAttribute('aria-label', collapsed ? '展开试听面板' : '收起试听面板');
    if (collapseButton) collapseButton.textContent = collapsed ? '+' : '−';
    collapseButton?.blur();
  });
  document.body.appendChild(panel);
  refreshPanel();
}

/** Starts listening for the first user gesture so Web Audio can be resumed in time. */
function attachUnlockListeners(): void {
  if (typeof window === 'undefined') return;
  const unlock = () => unlockAudio();
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
}

function setup(): void {
  if (labEnabled) ensurePanel();
  attachUnlockListeners();
  // Normal play only needs the chosen clip; the lab still preloads every candidate.
  window.setTimeout(() => {
    ensureAudio();
    if (labEnabled) {
      preload();
    } else {
      const primary = candidateById(selectedId);
      if (primary) void loadBuffer(primary);
    }
  }, 200);
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', setup, { once: true });
  } else {
    setup();
  }
}

/**
 * Called every rendered frame by the match canvas. A short swish starts when the
 * cue ball or a cue-struck object ball is on an active belt and fades out
 * immediately when no qualifying ball remains on one. A long ride simply lets
 * the short clip finish; it does not loop or stack up with every new ball.
 */
export function pollGuideAudition(
  balls: Ball[],
  belts: ConveyorBeltState[],
  cueHitBallIds: ReadonlySet<number>,
  shooting: boolean
): void {
  if (soundEngine.isMuted()) {
    if (lastPresence || presenceVoice) {
      lastPresence = false;
      stopAllVoices(0.04);
    }
    return;
  }
  let present = false;
  if (shooting && belts.length > 0) {
    for (const ball of balls) {
      if (ball.pocketed || (ball.z ?? 0) > 0) continue;
      // Only the real cue ball and object balls it struck this shot may trigger it.
      if (ball.id !== 0 && !cueHitBallIds.has(ball.id)) continue;
      if (belts.some((belt) => isPointOnConveyor(ball.x, ball.y, belt))) {
        present = true;
        break;
      }
    }
  }
  if (present === lastPresence) return;
  lastPresence = present;
  if (!present) {
    const voice = presenceVoice;
    presenceVoice = null;
    if (voice) fadeOutVoice(voice, EXIT_FADE_SEC);
    else entryToken++; // cancel a not-yet-started voice so it can never outlive the ride
    return;
  }
  if (selectedId === 'off') return;
  const candidate = candidateById(selectedId);
  if (!candidate) return;
  stopAllVoices(0.03); // a ride replaces any preview still ringing; never stack the two
  startVoice(candidate, true);
}
