/**
 * Audition-only guide-belt sound candidates for Madeline.
 * Everything is synthesized offline with deterministic seeds so a candidate can be
 * re-rendered and compared byte-for-byte. No runtime audio dependency is added.
 *
 * Run: node scripts/generate-guide-sounds.mjs
 * Output: public/audio-audition/{manifest.json,*.wav}
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 48000;
const TAU = Math.PI * 2;
const TARGET_LUFS = -21;
const PEAK_CEILING = 10 ** (-2 / 20);
const OUT_DIR = fileURLToPath(new URL('../public/audio-audition/', import.meta.url));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (u) => {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function whiteNoise(n, seed) {
  const r = rng(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = r() * 2 - 1;
  return out;
}

function pinkNoise(n, seed) {
  const r = rng(seed);
  const out = new Float64Array(n);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < n; i++) {
    const white = r() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return out;
}

/** Smoothstep-interpolated envelope; all candidates start and finish at exactly zero. */
function envKeys(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const [t0, v0] = keys[i - 1];
        const [t1, v1] = keys[i];
        return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0));
      }
    }
    return keys[keys.length - 1][1];
  };
}

/**
 * Transposed direct-form biquad. Frequency may be a number or a function of time;
 * time-varying coefficients are refreshed every 32 samples to avoid zipper noise.
 */
function biquad(input, type, freqOrFn, q = 0.7071) {
  const out = new Float64Array(input.length);
  const fc = typeof freqOrFn === 'function' ? freqOrFn : () => freqOrFn;
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a1 = 0;
  let a2 = 0;
  let z1 = 0;
  let z2 = 0;
  const setCoeffs = (f) => {
    const w0 = (TAU * clamp(f, 20, SR * 0.45)) / SR;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * q);
    const a0 = 1 + alpha;
    if (type === 'lowpass') {
      b0 = ((1 - cos) / 2) / a0;
      b1 = (1 - cos) / a0;
      b2 = ((1 - cos) / 2) / a0;
    } else if (type === 'highpass') {
      b0 = ((1 + cos) / 2) / a0;
      b1 = -(1 + cos) / a0;
      b2 = ((1 + cos) / 2) / a0;
    } else if (type === 'bandpass') {
      b0 = alpha / a0;
      b1 = 0;
      b2 = -alpha / a0;
    } else {
      throw new Error(`Unsupported biquad type: ${type}`);
    }
    a1 = (-2 * cos) / a0;
    a2 = (1 - alpha) / a0;
  };
  for (let i = 0; i < input.length; i++) {
    if (i % 32 === 0) setCoeffs(fc(i / SR));
    const x = input[i];
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    out[i] = y;
  }
  return out;
}

function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

function panGains(pan) {
  const theta = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4;
  return [Math.cos(theta), Math.sin(theta)];
}

/**
 * Adds a layer at a predictable RMS level before envelope/panning, which keeps the
 * balance between noise, tone and transient-free grains intentional rather than guessed.
 */
function addLayer(mix, samples, targetRms, env, panFn, gain = 1) {
  const src = rms(samples) || 1;
  const scale = (targetRms / src) * gain;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const g = env(t) * scale;
    const [pl, pr] = panGains(panFn(t));
    mix.L[i] += samples[i] * g * pl;
    mix.R[i] += samples[i] * g * pr;
  }
}

function sineTone(n, freqFn, phase = 0) {
  const out = new Float64Array(n);
  let ph = phase;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (TAU * freqFn(t)) / SR;
    out[i] = Math.sin(ph);
  }
  return out;
}

function triangleTone(n, freqFn, phase = 0) {
  const out = new Float64Array(n);
  let ph = phase;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += freqFn(t) / SR;
    const p = ph - Math.floor(ph);
    out[i] = 4 * Math.abs(p - 0.5) - 1;
  }
  return out;
}

function makeMix(seconds) {
  const n = Math.round(seconds * SR);
  return { L: new Float64Array(n), R: new Float64Array(n), n };
}

function softGlideEnvelope(seconds, peakAt = 0.48) {
  return envKeys([
    [0, 0],
    [0.14, 0.42],
    [seconds * peakAt, 0.96],
    [seconds * 0.67, 0.76],
    [seconds * 0.88, 0.28],
    [seconds - 0.04, 0.04],
    [seconds, 0],
  ]);
}

function stereoNoisePair(n, seed, processor) {
  return [processor(whiteNoise(n, seed), 0), processor(whiteNoise(n, seed + 7919), 1)];
}

function layerSlowPan(seconds, depth = 0.3, phase = 0) {
  return (t) => depth * Math.sin((TAU * t) / seconds + phase);
}

// A — soft airy flow. Wide, unfiltered-looking white-noise bed shaped into a warm ribbon.
function makeSilkBreeze() {
  const seconds = 2.05;
  const mix = makeMix(seconds);
  const env = softGlideEnvelope(seconds, 0.42);
  const slowPan = layerSlowPan(seconds, 0.26, -0.6);

  const [airL, airR] = stereoNoisePair(mix.n, 101, (raw) => {
    let s = biquad(raw, 'highpass', 170, 0.7);
    s = biquad(
      s,
      'bandpass',
      (t) => 520 + 720 * Math.sin(Math.PI * clamp(t / 1.5, 0, 1)) + 80 * Math.sin((TAU * t) / 0.9),
      0.62
    );
    return biquad(s, 'lowpass', 3400, 0.72);
  });
  addLayer(mix, airL, 0.19, env, (t) => slowPan(t) - 0.32);
  addLayer(mix, airR, 0.19, env, (t) => slowPan(t) + 0.32);

  const [warmL, warmR] = stereoNoisePair(mix.n, 211, (raw) => {
    let s = biquad(raw, 'lowpass', 620, 0.65);
    s = biquad(s, 'highpass', 90, 0.7);
    return s;
  });
  addLayer(mix, warmL, 0.09, env, (t) => slowPan(t) * 0.5 - 0.12);
  addLayer(mix, warmR, 0.09, env, (t) => slowPan(t) * 0.5 + 0.12);

  const toneEnv = envKeys([
    [0, 0],
    [0.22, 0.55],
    [0.7, 0.85],
    [1.3, 0.42],
    [1.85, 0.05],
    [seconds, 0],
  ]);
  const warmTone = sineTone(
    mix.n,
    (t) => 158 + 38 * Math.sin(Math.PI * clamp(t / 1.45, 0, 1)) + 2.2 * Math.sin(TAU * 0.7 * t),
    0.3
  );
  addLayer(mix, warmTone, 0.032, toneEnv, (t) => slowPan(t) * 0.35);
  addLayer(
    mix,
    sineTone(
      mix.n,
      (t) => 2 * (158 + 38 * Math.sin(Math.PI * clamp(t / 1.45, 0, 1))),
      1.2
    ),
    0.009,
    toneEnv,
    (t) => -slowPan(t) * 0.35
  );

  return finalize(mix, 'silk-breeze');
}

// B — granular velvet glide. Many tiny soft-noise grains create a tactile sliding texture.
function makeVelvetGlide() {
  const seconds = 1.9;
  const mix = makeMix(seconds);
  const env = softGlideEnvelope(seconds, 0.4);
  const slowPan = layerSlowPan(seconds, 0.28, 0.25);

  const [bedL, bedR] = stereoNoisePair(mix.n, 307, (raw) => {
    let s = biquad(raw, 'highpass', 220, 0.7);
    s = biquad(
      s,
      'bandpass',
      (t) => 1080 + 390 * Math.sin(Math.PI * clamp(t / 1.35, 0, 1)),
      0.82
    );
    return biquad(s, 'lowpass', 3100, 0.72);
  });
  addLayer(mix, bedL, 0.12, env, (t) => slowPan(t) - 0.25);
  addLayer(mix, bedR, 0.12, env, (t) => slowPan(t) + 0.25);

  // Sparse-feeling grains: each is a short Hann-windowed band-limited noise puff.
  const grainBuf = new Float64Array(mix.n);
  const r = rng(404);
  const grainCount = 380;
  for (let g = 0; g < grainCount; g++) {
    const start = 0.035 + r() * (seconds - 0.32);
    const dur = 0.014 + r() * 0.026;
    const count = Math.max(16, Math.round(dur * SR));
    const startIndex = Math.round(start * SR);
    const center = 850 + r() * 1450;
    const q = 0.9 + r() * 1.4;
    const burst = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const hann = 0.5 - 0.5 * Math.cos(TAU * u);
      burst[i] = (r() * 2 - 1) * hann;
    }
    const shaped = biquad(burst, 'bandpass', center, q);
    const amp = 0.55 + r() * 0.45;
    for (let i = 0; i < count && startIndex + i < mix.n; i++) {
      grainBuf[startIndex + i] += shaped[i] * amp;
    }
  }
  const grains = biquad(biquad(grainBuf, 'highpass', 300, 0.72), 'lowpass', 3000, 0.74);
  addLayer(mix, grains, 0.17, env, (t) => slowPan(t + 0.12) * 0.65);

  const toneEnv = envKeys([
    [0, 0],
    [0.2, 0.45],
    [0.62, 0.9],
    [1.12, 0.55],
    [1.65, 0.08],
    [seconds, 0],
  ]);
  const glassEnv = (t) => 1 + 0.006 * Math.sin(TAU * 4.6 * t);
  addLayer(
    mix,
    sineTone(
      mix.n,
      (t) => (338 + 88 * Math.sin(Math.PI * clamp(t / 1.3, 0, 1))) * glassEnv(t),
      0.9
    ),
    0.037,
    toneEnv,
    (t) => -slowPan(t) * 0.5
  );
  addLayer(
    mix,
    sineTone(
      mix.n,
      (t) => 2.01 * (338 + 88 * Math.sin(Math.PI * clamp(t / 1.3, 0, 1))),
      0.1
    ),
    0.009,
    toneEnv,
    (t) => slowPan(t) * 0.5
  );

  // One tiny mid-low puff adds "contact" without a click.
  const body = sineTone(mix.n, (t) => 112 + 10 * Math.sin(Math.PI * clamp(t / 1.1, 0, 1)), 0);
  addLayer(mix, body, 0.032, env, () => -0.08);

  return finalize(mix, 'velvet-glide');
}

// C — gentle sci-fi warp. Mellow triangle/sine triad glides slowly with airy shimmer.
function makeLumenPulse() {
  const seconds = 1.92;
  const mix = makeMix(seconds);
  const env = softGlideEnvelope(seconds, 0.44);
  const slowPan = layerSlowPan(seconds, 0.24, 0.5);

  const glide = (t, a, b, c) => {
    const u = clamp(t / (seconds * 0.72), 0, 1);
    if (u < 0.55) return a * (b / a) ** smooth(u / 0.55);
    return b * (c / b) ** smooth((u - 0.55) / 0.45);
  };
  const shimmer = (t) => 1 + 0.0045 * Math.sin(TAU * 4.2 * t);

  const lead = triangleTone(mix.n, (t) => glide(t, 146.83, 220, 174.61) * shimmer(t), 0);
  let mellowLead = biquad(lead, 'lowpass', 1250, 0.7);
  mellowLead = biquad(mellowLead, 'highpass', 95, 0.7);
  addLayer(mix, mellowLead, 0.11, env, (t) => slowPan(t) * 0.65);

  addLayer(
    mix,
    sineTone(mix.n, (t) => glide(t, 220, 329.63, 293.66) * 0.997, 1.0),
    0.052,
    env,
    (t) => -slowPan(t) * 0.65
  );
  addLayer(
    mix,
    sineTone(mix.n, (t) => glide(t, 73.42, 110, 87.31), 2.1),
    0.06,
    env,
    () => -0.05
  );

  const [shimL, shimR] = stereoNoisePair(mix.n, 509, (raw) => {
    let s = biquad(raw, 'highpass', 380, 0.7);
    s = biquad(
      s,
      'bandpass',
      (t) => 1250 + 900 * Math.sin(Math.PI * clamp(t / 1.45, 0, 1)),
      1.15
    );
    return biquad(s, 'lowpass', 3100, 0.74);
  });
  addLayer(mix, shimL, 0.038, env, (t) => -slowPan(t) - 0.24);
  addLayer(mix, shimR, 0.038, env, (t) => slowPan(t) + 0.24);

  return finalize(mix, 'lumen-pulse');
}

// D — soft energy current. A warm major chord sits inside two moving formant-noise bands.
function makeWarmCurrent() {
  const seconds = 2.1;
  const mix = makeMix(seconds);
  const env = softGlideEnvelope(seconds, 0.48);
  const slowPan = layerSlowPan(seconds, 0.34, -0.2);

  const chord = [
    { f: 146.83, rms: 0.055, pan: -0.32, phase: 0.2 },
    { f: 220.0, rms: 0.05, pan: 0.34, phase: 1.1 },
    { f: 293.66, rms: 0.036, pan: 0.12, phase: 2.0 },
    { f: 369.99, rms: 0.018, pan: -0.15, phase: 2.8 },
  ];
  const chordEnv = envKeys([
    [0, 0],
    [0.24, 0.36],
    [0.72, 0.95],
    [1.2, 0.8],
    [1.72, 0.25],
    [seconds, 0],
  ]);
  for (const [i, note] of chord.entries()) {
    const voice = sineTone(
      mix.n,
      (t) => {
        const arc = 1 - 0.048 * (1 - Math.sin(Math.PI * clamp(t / 1.7, 0, 1)));
        return note.f * arc * (1 + 0.0025 * Math.sin(TAU * (0.42 + i * 0.05) * t + i));
      },
      note.phase
    );
    addLayer(mix, voice, note.rms, chordEnv, (t) => note.pan + slowPan(t) * 0.42);
  }

  const [lowFormL, lowFormR] = stereoNoisePair(mix.n, 613, (raw) => {
    let s = biquad(raw, 'highpass', 130, 0.7);
    s = biquad(
      s,
      'bandpass',
      (t) => 360 + 380 * Math.sin(Math.PI * clamp(t / 1.65, 0, 1)),
      1.1
    );
    return biquad(s, 'lowpass', 1600, 0.72);
  });
  addLayer(mix, lowFormL, 0.1, env, (t) => slowPan(t) - 0.34);
  addLayer(mix, lowFormR, 0.1, env, (t) => slowPan(t) + 0.34);

  const [highFormL, highFormR] = stereoNoisePair(mix.n, 719, (raw) => {
    let s = biquad(raw, 'highpass', 480, 0.7);
    s = biquad(
      s,
      'bandpass',
      (t) => 1020 + 650 * Math.sin(Math.PI * clamp(t / 1.55, 0, 1)),
      1.55
    );
    return biquad(s, 'lowpass', 3300, 0.74);
  });
  addLayer(mix, highFormL, 0.068, env, (t) => -slowPan(t) - 0.22);
  addLayer(mix, highFormR, 0.068, env, (t) => -slowPan(t) + 0.22);

  const pulse = (t) => 1 + 0.1 * Math.sin(TAU * 2.45 * t);
  const lowWash = biquad(pinkNoise(mix.n, 823), 'lowpass', 520, 0.7);
  addLayer(mix, lowWash, 0.065, (t) => env(t) * pulse(t), (t) => slowPan(t) * 0.25);

  return finalize(mix, 'warm-current');
}

// E — dew ribbon. Soft droplets drift through a smooth liquid-air bed; no bright plips.
function makeDewRibbon() {
  const seconds = 2.15;
  const mix = makeMix(seconds);
  const env = softGlideEnvelope(seconds, 0.46);
  const slowPan = layerSlowPan(seconds, 0.3, 0.4);

  const [washL, washR] = stereoNoisePair(mix.n, 907, (raw) => {
    let s = biquad(raw, 'highpass', 150, 0.7);
    s = biquad(
      s,
      'bandpass',
      (t) => 530 + 440 * Math.sin(Math.PI * clamp(t / 1.65, 0, 1)),
      0.78
    );
    return biquad(s, 'lowpass', 2800, 0.72);
  });
  addLayer(mix, washL, 0.16, env, (t) => slowPan(t) - 0.3);
  addLayer(mix, washR, 0.16, env, (t) => slowPan(t) + 0.3);

  // Droplets are deliberately sparse and low: rounded pitch bends, long soft attacks.
  const dropBuf = new Float64Array(mix.n);
  const r = rng(1009);
  const drops = [
    [0.34, 318, 1.22, 0.1, -0.35],
    [0.56, 392, 1.16, 0.075, 0.25],
    [0.79, 286, 1.3, 0.095, 0.38],
    [0.94, 446, 1.12, 0.055, -0.3],
    [1.17, 352, 1.21, 0.085, -0.12],
    [1.34, 308, 1.25, 0.07, 0.32],
    [1.52, 415, 1.14, 0.052, 0.1],
    [1.68, 276, 1.27, 0.056, -0.25],
  ];
  for (const [start, base, ratio, peak, pan] of drops) {
    const dur = 0.2 + r() * 0.1;
    const startIndex = Math.round(start * SR);
    const count = Math.round(dur * SR);
    const voice = new Float64Array(count);
    let ph = r() * TAU;
    for (let i = 0; i < count; i++) {
      const u = i / count;
      // Raised-cosine attack (no click) then a warm bubble-like rise.
      const attack = smooth(u / 0.24);
      const decay = Math.exp(-u * 4.6) * (1 - smooth((u - 0.82) / 0.18));
      const shape = attack * decay;
      const f = base * ratio ** smooth(u / 0.8);
      ph += (TAU * f) / SR;
      voice[i] = (Math.sin(ph) + 0.07 * Math.sin(2 * ph)) * shape * peak;
    }
    const [pl, pr] = panGains(pan + slowPan(start));
    for (let i = 0; i < count && startIndex + i < mix.n; i++) {
      const t = (startIndex + i) / SR;
      dropBuf[startIndex + i] += voice[i] * env(t) * (0.72 + 0.28 * Math.sin(Math.PI * clamp(t / 1.8, 0, 1))) * (pl + pr) * 0.7071;
    }
  }
  // Stereo droplets: write a decorrelated copy so their pan actually opens up.
  const dropL = new Float64Array(dropBuf);
  const dropR = biquad(dropBuf, 'lowpass', 2200, 0.74);
  for (let i = 0; i < dropR.length; i++) dropR[i] = dropBuf[i] * 0.94 + (dropR[i] - dropBuf[i]) * 0.15;
  addLayer(mix, dropL, 0.075, () => 1, () => -0.28);
  addLayer(mix, dropR, 0.075, () => 1, () => 0.28);

  const glideEnv = envKeys([
    [0, 0],
    [0.22, 0.4],
    [0.8, 0.9],
    [1.4, 0.5],
    [1.9, 0.08],
    [seconds, 0],
  ]);
  addLayer(
    mix,
    sineTone(
      mix.n,
      (t) => 196 + 55 * Math.sin(Math.PI * clamp(t / 1.55, 0, 1)) + 1.4 * Math.sin(TAU * 0.55 * t),
      0.4
    ),
    0.03,
    glideEnv,
    (t) => slowPan(t) * 0.35
  );

  return finalize(mix, 'dew-ribbon');
}

// Apply a gentle broadband smoothing, guarantee zero ends, then loudness-match.
function finalize(mix, id) {
  // Shared gentle top-end roll-off keeps all candidates warm and takes the last
  // edge off filtered-noise tails without making different directions sound alike.
  for (let pass = 0; pass < 2; pass++) {
    mix.L = biquad(mix.L, 'lowpass', 3800, 0.61);
    mix.R = biquad(mix.R, 'lowpass', 3800, 0.61);
  }
  for (const ch of [mix.L, mix.R]) {
    for (let i = 0; i < ch.length; i++) {
      // Raised-cosine 12 ms fade-in / 40 ms fade-out, in addition to the envelopes.
      const t = i / SR;
      const fadeIn = smooth(t / 0.012);
      const fadeOut = smooth((mix.n - 1 - i) / SR / 0.04);
      ch[i] *= fadeIn * fadeOut;
    }
    ch[ch.length - 1] = 0;
    ch[0] = 0;
  }
  let lufs = measureLufs(mix.L, mix.R);
  let gain = 10 ** ((TARGET_LUFS - lufs) / 20);
  let peak = Math.max(peakAbs(mix.L), peakAbs(mix.R)) * gain;
  if (peak > PEAK_CEILING) {
    gain *= PEAK_CEILING / peak;
  }
  for (const ch of [mix.L, mix.R]) {
    for (let i = 0; i < ch.length; i++) ch[i] *= gain;
  }
  lufs = measureLufs(mix.L, mix.R);
  peak = Math.max(peakAbs(mix.L), peakAbs(mix.R));
  return { id, seconds: mix.n / SR, L: mix.L, R: mix.R, lufs, peakDb: 20 * Math.log10(peak || 1e-9) };
}

function peakAbs(samples) {
  let p = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > p) p = a;
  }
  return p;
}

function kWeight(samples) {
  // ITU-R BS.1770 K-weighting coefficients at 48 kHz.
  const shelf = biquadRaw(samples, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]);
  return biquadRaw(shelf, [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
}

function biquadRaw(input, b, a) {
  const out = new Float64Array(input.length);
  let z1 = 0;
  let z2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = (b[0] / a[0]) * x + z1;
    z1 = (b[1] / a[0]) * x - (a[1] / a[0]) * y + z2;
    z2 = (b[2] / a[0]) * x - (a[2] / a[0]) * y;
    out[i] = y;
  }
  return out;
}

/** Integrated loudness per ITU-R BS.1770-4 with 400 ms blocks and 75% overlap. */
function measureLufs(left, right) {
  const l = kWeight(left);
  const r = kWeight(right);
  const block = Math.round(0.4 * SR);
  const hop = Math.round(0.1 * SR);
  const powers = [];
  for (let start = 0; start + block <= l.length; start += hop) {
    let sum = 0;
    for (let i = start; i < start + block; i++) sum += l[i] * l[i] + r[i] * r[i];
    const z = sum / block;
    powers.push(z);
  }
  const absGated = powers.filter((z) => -0.691 + 10 * Math.log10(z + 1e-20) > -70);
  if (!absGated.length) return -70;
  const meanAbs = absGated.reduce((a, b) => a + b, 0) / absGated.length;
  const relGate = -0.691 + 10 * Math.log10(meanAbs) - 10;
  const relGated = absGated.filter((z) => -0.691 + 10 * Math.log10(z + 1e-20) > relGate);
  const mean = relGated.reduce((a, b) => a + b, 0) / Math.max(1, relGated.length);
  return -0.691 + 10 * Math.log10(mean + 1e-20);
}

function encodeWav(left, right) {
  const frames = left.length;
  const dataSize = frames * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < frames; i++) {
    buf.writeInt16LE(Math.round(clamp(left[i], -1, 1) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(clamp(right[i], -1, 1) * 32767), 46 + i * 4);
  }
  return buf;
}

const candidates = [
  {
    id: 'silk-breeze',
    label: '柔风绸带',
    enLabel: 'Silk Breeze',
    direction: '柔和气流',
    summary: '宽而轻的气流，像球滑过一层柔软的绸面。',
    character: '起音最轻，空间感最大；长时间连续听也不容易累。',
    render: makeSilkBreeze,
  },
  {
    id: 'velvet-glide',
    label: '丝绒滑轨',
    enLabel: 'Velvet Glide',
    direction: '细腻滑动',
    summary: '细密柔软颗粒组成的摩擦声，强调“贴着带面滑行”。',
    character: '质感最具体，有轻微丝绸或细刷的触感；情绪最克制。',
    render: makeVelvetGlide,
  },
  {
    id: 'lumen-pulse',
    label: '微光脉冲',
    enLabel: 'Lumen Pulse',
    direction: '轻科幻滑行',
    summary: '温暖的三音在滑行中缓慢升高再回落，像柔和的能量护膜。',
    character: '辨识度最高，但只到柔和三角波；不会变成尖锐电子音。',
    render: makeLumenPulse,
  },
  {
    id: 'warm-current',
    label: '暖能流',
    enLabel: 'Warm Current',
    direction: '能量流动',
    summary: '低频暖风和流动的共鸣腔托着一段轻和弦，像连续推进的能量流。',
    character: '厚度最好，有“被推一把”的方向感；适合更有存在感的方案。',
    render: makeWarmCurrent,
  },
  {
    id: 'dew-ribbon',
    label: '露珠涟漪',
    enLabel: 'Dew Ribbon',
    direction: '清润水感',
    summary: '低而软的露珠音点缀在流动水气中，像一条清亮的丝带。',
    character: '最灵动、最清润；气泡音只保留圆润的低频段，不会发脆。',
    render: makeDewRibbon,
  },
];

await mkdir(OUT_DIR, { recursive: true });
const manifest = [];
for (const c of candidates) {
  const rendered = c.render();
  await writeFile(path.join(OUT_DIR, `${c.id}.wav`), encodeWav(rendered.L, rendered.R));
  manifest.push({
    id: c.id,
    label: c.label,
    enLabel: c.enLabel,
    direction: c.direction,
    summary: c.summary,
    character: c.character,
    file: `${c.id}.wav`,
    seconds: Number(rendered.seconds.toFixed(3)),
    lufs: Number(rendered.lufs.toFixed(2)),
    peakDb: Number(rendered.peakDb.toFixed(2)),
    targetLufs: TARGET_LUFS,
  });
  console.log(
    `${c.id.padEnd(14)} ${rendered.seconds.toFixed(2)}s  ${rendered.lufs.toFixed(2)} LUFS  peak ${rendered.peakDb.toFixed(2)} dBFS`
  );
}
await writeFile(
  path.join(OUT_DIR, 'manifest.json'),
  `${JSON.stringify({ version: 1, targetLufs: TARGET_LUFS, candidates: manifest }, null, 2)}\n`
);
console.log(`Wrote ${manifest.length} candidates to ${OUT_DIR}`);
