import type { CharacterId } from '../types/game';

/**
 * Realistic physically-inspired Web Audio synthesizer for billiards:
 * - Ball-to-ball collisions use fixed-frequency phenolic resin sphere modal
 *   resonances (~2.65kHz, 4.15kHz, 6.2kHz, 8.7kHz) excited by a 1.5ms broadband
 *   impulse click (no electronic pitch sweeps!).
 * - Cue strikes use dry leather-tip / maple-shaft resonant impulse transients.
 * - Cushions use damped rubber thuds; pockets use hollow leather/wood rattles.
 */
class BilliardsSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private lastBallClackMs = 0;
  private lastCushionThudMs = 0;
  private impulseBuffer: AudioBuffer | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private explosionNoiseBuffer: AudioBuffer | null = null;
  private gestureListenersAttached = false;

  constructor() {
    this.attachUnlockListeners();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(next ? 0 : 1.0, this.ctx.currentTime);
    }
    if (!next) {
      this.unlock();
      this.playBallCollision(420);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.getOrCreateContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  private attachUnlockListeners(): void {
    if (this.gestureListenersAttached || typeof window === 'undefined') return;
    this.gestureListenersAttached = true;

    const handleGesture = () => {
      const ctx = this.getOrCreateContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (ctx && ctx.state === 'running') {
        window.removeEventListener('pointerdown', handleGesture, true);
        window.removeEventListener('keydown', handleGesture, true);
        window.removeEventListener('click', handleGesture, true);
        window.removeEventListener('touchstart', handleGesture, true);
      }
    };

    window.addEventListener('pointerdown', handleGesture, true);
    window.addEventListener('keydown', handleGesture, true);
    window.addEventListener('click', handleGesture, true);
    window.addEventListener('touchstart', handleGesture, true);
  }

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(10, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.09, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : 1.0, ctx.currentTime);

      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
    }
    return this.ctx;
  }

  // Relative trims before the shared compressor. Keep physical impacts velocity-sensitive.
  private trim(ctx: AudioContext, master: GainNode, level: number): GainNode {
    const bus = ctx.createGain();
    bus.gain.value = level;
    bus.connect(master);
    return bus;
  }

  private withRunningContext(fn: (ctx: AudioContext, out: GainNode) => void): void {
    if (this.muted) return;
    const ctx = this.getOrCreateContext();
    const out = this.masterGain;
    if (!ctx || !out) return;

    if (ctx.state === 'running') {
      fn(ctx, out);
    } else if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (!this.muted && ctx.state === 'running') {
          fn(ctx, out);
        }
      });
    }
  }

  /**
   * Short 4ms sharply decaying broadband impulse click for crisp physical contact.
   */
  private getImpulseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.impulseBuffer && this.impulseBuffer.sampleRate === ctx.sampleRate) {
      return this.impulseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.012);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp((-i / len) * 9);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    this.impulseBuffer = buffer;
    return buffer;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private getExplosionNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.explosionNoiseBuffer && this.explosionNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.explosionNoiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Slightly brown-weighted dense noise for deep cinematic explosion roar
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.35 * white) / 1.35;
      data[i] = Math.max(-1, Math.min(1, white * 0.62 + last * 1.15));
    }
    this.explosionNoiseBuffer = buffer;
    return buffer;
  }

  /**
   * Dry leather cue-tip & maple-shaft strike against cue ball ("tock").
   */
  public playCueStrike(
    speed: number,
    isLawrencePower = false,
    isYunGhost = false
  ): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, isLawrencePower ? .68 : 1.55);
      const now = ctx.currentTime;
      const norm = Math.max(0.22, Math.min(1, speed / 1450));

      // 1. Dry woody shaft-tip contact impulse (bandpass around 920 Hz)
      const click = ctx.createBufferSource();
      click.buffer = this.getImpulseBuffer(ctx);
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(920 + norm * 260, now);
      bp1.Q.setValueAtTime(2.6, now);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.85 * norm, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      click.connect(bp1);
      bp1.connect(g1);
      g1.connect(out);
      click.start(now);

      // 2. Subtle cue-ball phenolic ping (2.5 kHz, very short 18ms)
      const body = ctx.createOscillator();
      const g2 = ctx.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(2520, now);
      g2.gain.setValueAtTime(0.22 * norm, now);
      g2.gain.exponentialRampToValueAtTime(0.0008, now + 0.018);
      body.connect(g2);
      g2.connect(out);
      body.start(now);
      body.stop(now + 0.022);

      // 3. Low woody thump (165 Hz) for physical strike weight
      const low = ctx.createOscillator();
      const gLow = ctx.createGain();
      low.type = 'sine';
      low.frequency.setValueAtTime(175, now);
      low.frequency.exponentialRampToValueAtTime(88, now + 0.045);
      gLow.gain.setValueAtTime(0.36 * norm, now);
      gLow.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      low.connect(gLow);
      gLow.connect(out);
      low.start(now);
      low.stop(now + 0.055);

      // 4. Lawrence empowered heavy impact punch
      if (isLawrencePower) {
        const punch = ctx.createOscillator();
        const pGain = ctx.createGain();
        punch.type = 'sine';
        punch.frequency.setValueAtTime(135, now);
        punch.frequency.exponentialRampToValueAtTime(44, now + 0.22);
        pGain.gain.setValueAtTime(0.65, now);
        pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        punch.connect(pGain);
        pGain.connect(out);
        punch.start(now);
        punch.stop(now + 0.25);
      }

      // 5. Yun phantom spectral shimmer on ghost strike
      if (isYunGhost) {
        const ghost = ctx.createOscillator();
        const gGain = ctx.createGain();
        ghost.type = 'sine';
        ghost.frequency.setValueAtTime(560, now);
        ghost.frequency.exponentialRampToValueAtTime(1120, now + 0.18);
        gGain.gain.setValueAtTime(0.24, now);
        gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        ghost.connect(gGain);
        gGain.connect(out);
        ghost.start(now);
        ghost.stop(now + 0.21);
      }
    });
  }

  /**
   * Authentic phenolic resin billiard ball-to-ball "CLACK":
   * Broadband 1.5ms contact click + 4 fixed inharmonic solid-sphere modal resonances
   * with rapid natural decay (~14-26ms). No synthetic pitch bending.
   */
  public playBallCollision(impactSpeed: number): void {
    if (impactSpeed < 16) return;
    const nowMs = performance.now();
    // Allow rapid break-rack cascades while preventing exact same-frame clipping
    if (nowMs - this.lastBallClackMs < 14) return;
    this.lastBallClackMs = nowMs;

    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      // Perceptual velocity curve: soft taps stay delicate, hard hits snap sharply
      const intensity = Math.pow(Math.max(0.08, Math.min(1, impactSpeed / 920)), 0.85);
      const jitter = 0.97 + Math.random() * 0.06;

      // 1. Ultra-crisp contact impulse (high-passed noise burst, ~3ms)
      const click = ctx.createBufferSource();
      click.buffer = this.getImpulseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(4800 * jitter, now);
      hp.Q.setValueAtTime(1.1, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.95 * intensity, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.012);
      click.connect(hp);
      hp.connect(cGain);
      cGain.connect(out);
      click.start(now);

      // 2. Phenolic sphere acoustic modal resonances (fixed frequencies, fast decay)
      const modes: Array<{ freq: number; amp: number; decay: number }> = [
        { freq: 2680 * jitter, amp: 0.42, decay: 0.024 },
        { freq: 4180 * jitter, amp: 0.34, decay: 0.019 },
        { freq: 6350 * jitter, amp: 0.22, decay: 0.014 },
        { freq: 8750 * jitter, amp: 0.12, decay: 0.009 },
      ];

      for (const m of modes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(m.freq, now);
        g.gain.setValueAtTime(m.amp * intensity, now);
        g.gain.exponentialRampToValueAtTime(0.0006, now + m.decay);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + m.decay + 0.004);
      }
    });
  }

  /**
   * Muffled rubber cushion rebound thud.
   */
  public playCushionBounce(impactSpeed: number): void {
    if (impactSpeed < 20) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCushionThudMs < 24) return;
    this.lastCushionThudMs = nowMs;

    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, 1.25);
      const now = ctx.currentTime;
      const intensity = Math.max(0.16, Math.min(1, impactSpeed / 850));

      // Muffled low-pass thump
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240 + intensity * 140, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.45 * intensity, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.06);

      // Soft rubber body resonance
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(56, now + 0.065);
      g.gain.setValueAtTime(0.32 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.075);
    });
  }

  /**
   * Realistic hollow pocket drop + leather/rail rattle.
   */
  public playPocketDrop(isCueBall = false): void {
    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      // Two staggered dull woody/leather drop impacts
      const hits = isCueBall ? [0, 0.065] : [0, 0.055, 0.11];
      hits.forEach((delay, idx) => {
        const t = now + delay;
        const amp = 0.42 / (idx + 1);

        const noise = ctx.createBufferSource();
        noise.buffer = this.getImpulseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(isCueBall ? 280 : 420 - idx * 60, t);
        bp.Q.setValueAtTime(2.0, t);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(amp, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        noise.start(t);

        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isCueBall ? 150 : 210 - idx * 25, t);
        osc.frequency.exponentialRampToValueAtTime(75, t + 0.08);
        og.gain.setValueAtTime(amp * 0.75, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        osc.connect(og);
        og.connect(out);
        osc.start(t);
        osc.stop(t + 0.09);
      });
    });
  }

  public playSkillToggle(characterId: CharacterId, armed: boolean): void {
    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (characterId === 'lawrence') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(armed ? 180 : 260, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 340 : 140, now + 0.1);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      } else if (characterId === 'yun') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(armed ? 420 : 640, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 780 : 380, now + 0.16);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      } else if (characterId === 'rudeus') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(armed ? 360 : 540, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 720 : 320, now + 0.13);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      } else if (characterId === 'esdeath') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(armed ? 880 : 1240, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 1480 : 660, now + 0.15);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      } else if (characterId === 'reze') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(armed ? 160 : 320, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 520 : 120, now + 0.13);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      } else if (characterId === 'mikasa') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(armed ? 960 : 1320, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 1680 : 720, now + 0.11);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      } else if (characterId === 'celeste') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(armed ? 210 : 330, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 560 : 140, now + 0.17);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      } else if (characterId === 'weaver') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(armed ? 520 : 760, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 1040 : 390, now + 0.15);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(armed ? 580 : 720, now);
        osc.frequency.exponentialRampToValueAtTime(armed ? 920 : 480, now + 0.11);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      }

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.14);
    });
  }

  /**
   * Short additive plucked-string buffer (Karplus-Strong style) for Vera's silk cues.
   * The soft low-pass excitation and damped loop avoid a hard electronic click.
   */
  private createSilkPluckBuffer(
    ctx: AudioContext,
    frequency: number,
    duration: number,
    damping: number
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const delayLength = Math.max(2, Math.round(sampleRate / frequency));
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    const loop = new Float32Array(delayLength);

    // Softened noise burst: a plucked silk string has less harsh edge than a steel one.
    let filteredNoise = 0;
    let mean = 0;
    for (let i = 0; i < delayLength; i++) {
      const white = Math.random() * 2 - 1;
      filteredNoise += 0.34 * (white - filteredNoise);
      loop[i] = filteredNoise;
      mean += filteredNoise;
    }
    mean /= delayLength;
    for (let i = 0; i < delayLength; i++) loop[i] -= mean;

    // T60 lands at the buffer tail; the final fade guarantees a silent, click-free stop.
    const decayPerPeriod = Math.pow(0.001, 1 / (frequency * duration * 1.12));
    let cursor = 0;
    let peak = 0;
    for (let i = 0; i < frameCount; i++) {
      const current = loop[cursor];
      const next = loop[(cursor + 1) % delayLength];
      data[i] = current;
      peak = Math.max(peak, Math.abs(current));
      loop[cursor] = decayPerPeriod * (current * (1 - damping) + next * damping);
      cursor = (cursor + 1) % delayLength;
    }

    const peakScale = peak > 0 ? 0.86 / peak : 1;
    const fadeInFrames = Math.min(frameCount, Math.floor(sampleRate * 0.003));
    const fadeOutFrames = Math.min(frameCount, Math.floor(sampleRate * 0.028));
    for (let i = 0; i < frameCount; i++) {
      const fadeIn = fadeInFrames > 0 ? Math.min(1, i / fadeInFrames) : 1;
      const fadeOut =
        fadeOutFrames > 0
          ? Math.min(1, (frameCount - 1 - i) / fadeOutFrames)
          : 1;
      data[i] *= peakScale * fadeIn * fadeOut;
    }
    return buffer;
  }

  private playSilkPluck(
    ctx: AudioContext,
    destination: AudioNode,
    frequency: number,
    start: number,
    duration: number,
    level: number,
    damping: number,
    options: { bendFrom?: number; elastic?: boolean } = {}
  ): void {
    const source = ctx.createBufferSource();
    source.buffer = this.createSilkPluckBuffer(ctx, frequency, duration, damping);
    if (options.bendFrom) {
      source.playbackRate.setValueAtTime(options.bendFrom, start);
      source.playbackRate.exponentialRampToValueAtTime(1, start + 0.075);
    }
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.setValueAtTime(Math.min(5200, frequency * 5.2), start);
    soften.Q.setValueAtTime(0.45, start);
    const gain = ctx.createGain();
    if (options.elastic) {
      // A tiny rebound after release makes the resonance feel springy, not struck metal.
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(level, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(level * 0.56, start + 0.055);
      gain.gain.linearRampToValueAtTime(level * 0.84, start + 0.094);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    } else {
      gain.gain.setValueAtTime(level, start);
    }
    source.connect(soften);
    soften.connect(gain);
    gain.connect(destination);
    source.start(start);
    source.stop(start + duration + 0.015);
  }

  /**
   * Vera's connection cue: a light two-string pluck as the silk thread reaches its partner.
   */
  public playWeaverConnection(): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, 0.78);
      const now = ctx.currentTime;
      this.playSilkPluck(ctx, out, 659.25, now, 0.46, 0.35, 0.44);
      this.playSilkPluck(ctx, out, 493.88, now + 0.024, 0.43, 0.18, 0.48);
    });
  }

  /**
   * Vera's reverse-impulse cue: a short, elastic two-note resonance with a springy rebound.
   */
  public playWeaverResonance(): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, 0.9);
      const now = ctx.currentTime;
      this.playSilkPluck(ctx, out, 783.99, now, 0.34, 0.33, 0.4, {
        bendFrom: 0.975,
        elastic: true,
      });
      this.playSilkPluck(ctx, out, 1174.66, now + 0.016, 0.27, 0.17, 0.36, {
        bendFrom: 0.985,
        elastic: true,
      });
    });
  }

  /**
   * Soft, one-second rising-airflow cue for Madeline's conveyor restoring at turn start.
   * It is 80% of the previous level, stretched slower, and has no hard attack.
   */
  public playConveyorRecharge(): void {
    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      const fadeInEnd = now + 0.24;
      const riseEnd = now + 0.68;
      const plateauEnd = now + 0.84;
      const end = now + 1;

      const whoosh = ctx.createBufferSource();
      whoosh.buffer = this.getExplosionNoiseBuffer(ctx);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.setValueAtTime(0.9, now);
      band.frequency.setValueAtTime(320, now);
      band.frequency.exponentialRampToValueAtTime(1450, riseEnd);
      band.frequency.exponentialRampToValueAtTime(1250, end);
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(2400, now);
      lowpass.frequency.exponentialRampToValueAtTime(3600, riseEnd);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);
      airGain.gain.exponentialRampToValueAtTime(0.096, fadeInEnd);
      airGain.gain.setValueAtTime(0.096, plateauEnd);
      airGain.gain.exponentialRampToValueAtTime(0.0001, end);
      whoosh.connect(band);
      band.connect(lowpass);
      lowpass.connect(airGain);
      airGain.connect(out);
      whoosh.start(now);
      whoosh.stop(end + 0.02);

      // A barely-there warm lift gives the airflow a gentle upward arc.
      const lift = ctx.createOscillator();
      lift.type = 'sine';
      lift.frequency.setValueAtTime(196, now);
      lift.frequency.exponentialRampToValueAtTime(293.66, riseEnd);
      const liftGain = ctx.createGain();
      liftGain.gain.setValueAtTime(0.0001, now);
      liftGain.gain.exponentialRampToValueAtTime(0.02, fadeInEnd);
      liftGain.gain.setValueAtTime(0.02, plateauEnd);
      liftGain.gain.exponentialRampToValueAtTime(0.0001, end);
      lift.connect(liftGain);
      liftGain.connect(out);
      lift.start(now);
      lift.stop(end + 0.02);
    });
  }

  /**
   * Crisp crystalline ice-crack impact when a ball rebounds off Esdeath's sealed-pocket barrier.
   */
  public playIceCrack(impactSpeed: number): void {
    if (impactSpeed < 15) return;
    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      const intensity = Math.max(0.18, Math.min(1, impactSpeed / 900));
      const freqs = [1850, 2940, 4420];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.08 + idx * 0.02);
        g.gain.setValueAtTime(0.16 * intensity * (1 - idx * 0.2), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09 + idx * 0.02);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.12 + idx * 0.02);
      });
    });
  }

  /**
   * Short subtle frost-skate glide shimmer when a ball slips upon entering Esdeath's ice path.
   */
  public playIceSlip(): void {
    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getImpulseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3400, now);
      bp.frequency.exponentialRampToValueAtTime(5200, now + 0.08);
      bp.Q.setValueAtTime(2.5, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(bp);
      bp.connect(g);
      g.connect(out);
      noise.start(now);
      noise.stop(now + 0.1);
    });
  }

  /**
   * Cinematic multi-layered explosion SFX for Reze's Bomb Missile detonation & passive bombs.
   */
  public playExplosion(scale: 'large' | 'small' | 'boost' = 'large'): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, scale === 'large' ? .19 : scale === 'small' ? .48 : 1);
      const now = ctx.currentTime;
      if (scale === 'boost') {
        // Sharp rocket ignition whoosh when cue ball gets +20% speed
        const noise = ctx.createBufferSource();
        noise.buffer = this.getExplosionNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(600, now);
        bp.frequency.exponentialRampToValueAtTime(2400, now + 0.18);
        bp.Q.setValueAtTime(1.4, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.32, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        noise.start(now);
        noise.stop(now + 0.24);

        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(780, now + 0.16);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.2);
        return;
      }

      const isLarge = scale === 'large';
      const boomDur = isLarge ? 0.95 : 0.45;
      const subVol = isLarge ? 0.9 : 0.55;
      const roarVol = isLarge ? 0.85 : 0.5;

      // 1. Instantaneous detonation snap / blast crack
      const snap = ctx.createBufferSource();
      snap.buffer = this.getExplosionNoiseBuffer(ctx);
      const snapHp = ctx.createBiquadFilter();
      snapHp.type = 'bandpass';
      snapHp.frequency.setValueAtTime(isLarge ? 1900 : 1500, now);
      snapHp.Q.setValueAtTime(0.8, now);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(isLarge ? 0.95 : 0.58, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + (isLarge ? 0.085 : 0.05));
      snap.connect(snapHp);
      snapHp.connect(snapGain);
      snapGain.connect(out);
      snap.start(now);
      snap.stop(now + 0.1);

      // 2. Heavy sub-bass shockwave thump
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(isLarge ? 148 : 160, now);
      sub.frequency.exponentialRampToValueAtTime(isLarge ? 26 : 36, now + (isLarge ? 0.65 : 0.3));
      subGain.gain.setValueAtTime(subVol, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + (isLarge ? 0.72 : 0.34));
      sub.connect(subGain);
      subGain.connect(out);
      sub.start(now);
      sub.stop(now + (isLarge ? 0.75 : 0.36));

      // 3. Punchy mid-low body punch (triangle harmonic)
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(isLarge ? 95 : 115, now);
      body.frequency.exponentialRampToValueAtTime(24, now + (isLarge ? 0.42 : 0.2));
      bodyGain.gain.setValueAtTime(subVol * 0.65, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + (isLarge ? 0.45 : 0.22));
      body.connect(bodyGain);
      bodyGain.connect(out);
      body.start(now);
      body.stop(now + (isLarge ? 0.48 : 0.24));

      // 4. Full-length roaring fireball / debris rumble tail (1.2s buffer)
      const noise = ctx.createBufferSource();
      noise.buffer = this.getExplosionNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isLarge ? 2400 : 1700, now);
      lp.frequency.exponentialRampToValueAtTime(isLarge ? 140 : 210, now + boomDur);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(roarVol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + boomDur);
      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + boomDur + 0.04);
    });
  }

  /**
   * Realistic Attack-on-Titan ODM grapple SFX:
   * 1. Mechanical spring launch + taut steel wire whizzing out (0..85ms)
   * 2. Solid anchor thunk + bright metallic rail bite (85ms)
   * 3. Pressurized steam/gas burst + high-speed ratchet winch zip (90..420ms)
   */
  public playGrappleZip(): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, .48);
      const now = ctx.currentTime;

      // 1. Mechanical trigger snap & ascending steel wire whiz (0 -> 0.085s)
      const wire = ctx.createOscillator();
      const wireGain = ctx.createGain();
      wire.type = 'sawtooth';
      wire.frequency.setValueAtTime(780, now);
      wire.frequency.exponentialRampToValueAtTime(2400, now + 0.082);
      const wireBp = ctx.createBiquadFilter();
      wireBp.type = 'bandpass';
      wireBp.frequency.setValueAtTime(1600, now);
      wireBp.Q.setValueAtTime(3.2, now);
      wireGain.gain.setValueAtTime(0.18, now);
      wireGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      wire.connect(wireBp);
      wireBp.connect(wireGain);
      wireGain.connect(out);
      wire.start(now);
      wire.stop(now + 0.095);

      // 2. Anchor impact into rail at t = 0.085s (wood/metal thunk + steel ring)
      const latchT = now + 0.085;
      const thunk = ctx.createOscillator();
      const thunkGain = ctx.createGain();
      thunk.type = 'sine';
      thunk.frequency.setValueAtTime(210, latchT);
      thunk.frequency.exponentialRampToValueAtTime(62, latchT + 0.07);
      thunkGain.gain.setValueAtTime(0.42, latchT);
      thunkGain.gain.exponentialRampToValueAtTime(0.001, latchT + 0.08);
      thunk.connect(thunkGain);
      thunkGain.connect(out);
      thunk.start(latchT);
      thunk.stop(latchT + 0.085);

      [2250, 3680].forEach((freq, idx) => {
        const ring = ctx.createOscillator();
        const rg = ctx.createGain();
        ring.type = 'triangle';
        ring.frequency.setValueAtTime(freq, latchT);
        ring.frequency.exponentialRampToValueAtTime(freq * 0.94, latchT + 0.09);
        rg.gain.setValueAtTime(idx === 0 ? 0.2 : 0.12, latchT);
        rg.gain.exponentialRampToValueAtTime(0.001, latchT + 0.1);
        ring.connect(rg);
        rg.connect(out);
        ring.start(latchT);
        ring.stop(latchT + 0.11);
      });

      // 3. Pressurized ODM gas jet burst + taut cable winch zip (0.09s -> 0.44s)
      const reelT = now + 0.09;
      const steam = ctx.createBufferSource();
      steam.buffer = this.getExplosionNoiseBuffer(ctx);
      const steamFilter = ctx.createBiquadFilter();
      steamFilter.type = 'bandpass';
      steamFilter.frequency.setValueAtTime(2600, reelT);
      steamFilter.frequency.exponentialRampToValueAtTime(980, reelT + 0.34);
      steamFilter.Q.setValueAtTime(0.95, reelT);
      const steamGain = ctx.createGain();
      steamGain.gain.setValueAtTime(0.001, reelT);
      steamGain.gain.linearRampToValueAtTime(0.46, reelT + 0.025);
      steamGain.gain.exponentialRampToValueAtTime(0.001, reelT + 0.36);
      steam.connect(steamFilter);
      steamFilter.connect(steamGain);
      steamGain.connect(out);
      steam.start(reelT);
      steam.stop(reelT + 0.38);

      // Subtle high-speed mechanical winch clicks during reel-in
      for (let i = 0; i < 6; i++) {
        const ct = reelT + 0.02 + i * 0.042;
        const click = ctx.createOscillator();
        const cg = ctx.createGain();
        click.type = 'square';
        click.frequency.setValueAtTime(1450 + i * 110, ct);
        cg.gain.setValueAtTime(0.055 * (1 - i * 0.12), ct);
        cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.018);
        click.connect(cg);
        cg.connect(out);
        click.start(ct);
        click.stop(ct + 0.02);
      }
    });
  }

  public playFoul(): void {
    this.withRunningContext((ctx, out) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.setValueAtTime(175, now + 0.1);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  /** Short resonances. A tiny attack avoids a click even on repeated hits. */
  private hit(ctx: AudioContext, out: AudioNode, at: number, from: number, to: number,
    level: number, length: number, type: OscillatorType = 'sine') {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * .55);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + .002);
    env.gain.exponentialRampToValueAtTime(.0001, at + length);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + length);
  }

  private rush(ctx: AudioContext, out: AudioNode, at: number, length: number,
    level: number, pan: number, from: number, to: number) {
    const air = ctx.createBufferSource();
    air.buffer = this.getExplosionNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + length * .54);
    env.gain.exponentialRampToValueAtTime(.0001, at + length);
    const stereo = ctx.createStereoPanner();
    stereo.pan.setValueAtTime(-pan, at);
    stereo.pan.linearRampToValueAtTime(pan, at + length * .82);
    air.connect(filter).connect(env).connect(stereo).connect(out);
    air.start(at, Math.random() * .5);
    air.stop(at + length);
  }

  public playResultEntry(kind: 'win' | 'good' | 'local'): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, kind === 'good' ? .95 : .56);
      const t = ctx.currentTime;
      const soft = kind === 'good';
      this.rush(ctx, out, t, .29, soft ? .15 : .21, .75, 320, 2900);
      this.rush(ctx, out, t + .09, .3, .13, -.65, 470, 1800);
      this.hit(ctx, out, t + .18, soft ? 580 : 255, soft ? 515 : 155, soft ? .105 : .18, .27);
      if (kind === 'win') this.hit(ctx, out, t + .205, 1780, 1720, .066, .41);
    });
  }

  public playGradeReveal(grade: 'S+' | 'S' | 'A' | 'B' | 'C'): void {
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, 1.45);
      const t = ctx.currentTime;
      // Ceramic body and rim, then light scattering off the gold ball.
      this.hit(ctx, out, t, 360, 205, .26, .16);
      this.hit(ctx, out, t, 1430, 1350, .13, .095, 'triangle');
      this.hit(ctx, out, t + .033, 825, 792, .095, .2);
      if (grade !== 'S' && grade !== 'S+') return;
      this.hit(ctx, out, t + .058, 2310, 2360, .071, .42);
      this.hit(ctx, out, t + .097, 3440, 3530, .04, .37);
      if (grade === 'S+') {
        this.rush(ctx, out, t, .32, .095, .55, 820, 5400);
        this.hit(ctx, out, t + .14, 186, 64, .096, .38);
        this.hit(ctx, out, t + .19, 1850, 1820, .038, .54);
      }
    });
  }

  /** A pair of quiet cue-tip taps with a short glass resonance as the title settles. */
  public playHonorReveal(soft: boolean): void {
    this.withRunningContext((ctx, out) => {
      const t = ctx.currentTime;
      const level = soft ? .085 : .115;
      this.hit(ctx, out, t, 695, 590, level, .115, 'triangle');
      this.hit(ctx, out, t + .064, 1060, 1020, level * .8, .22);
      this.hit(ctx, out, t + .068, 2175, 2120, level * .34, .27);
    });
  }

  public playShotHighlight({bank, pots, combo, finish}: {
    bank: boolean; pots: number; combo: number; finish: boolean;
  }): void {
    if (!bank && !finish && pots < 2 && combo < 2) return;
    this.withRunningContext((ctx, master) => {
      const out = this.trim(ctx, master, finish ? .76 : combo >= 4 ? .50 : .66);
      const t = ctx.currentTime;
      if (finish) {
        this.hit(ctx, out, t, 92, 34, .36, .49);
        this.hit(ctx, out, t, 220, 74, .17, .28, 'triangle');
        this.rush(ctx, out, t, .17, .32, .18, 2200, 240);
        return;
      }
      // shot-rush crosses centre at 15% of 1100 ms.
      const level = Math.min(8, Math.max(1, combo));
      const pitch = 280 * Math.pow(1.11, level - 1);
      const impact = t + .155;
      const scale = (bank ? .88 : 1) * (level >= 4 ? .87 : 1);
      this.rush(ctx, out, t, .245, .12 + .022 * level, .76, 350, 3200);
      for (let i = 0; i < Math.min(3, Math.max(1, pots)); i++) {
        const at = impact + i * .056;
        const gain = scale / (1 + i * .28);
        this.hit(ctx, out, at, pitch, pitch * .76, .28 * gain, .155, 'triangle');
        this.hit(ctx, out, at, pitch * 4.63, pitch * 4.55, .12 * gain, .12);
      }
      if (bank) this.hit(ctx, out, impact - .045, 142, 84, .27, .145);
      if (level >= 3) this.hit(ctx, out, impact + .025, pitch * 1.6, pitch * 3.7, .104, .33);
      if (level >= 4) this.hit(ctx, out, impact, 138, 61, .24, .31);
      if (level >= 5) {
        this.rush(ctx, out, impact, .29, .21, .45, 3500, 440);
        this.hit(ctx, out, impact + .095, pitch * 2.7, pitch * 2.61, .085, .42);
      }
    });
  }
}

export const soundEngine = new BilliardsSoundEngine();
