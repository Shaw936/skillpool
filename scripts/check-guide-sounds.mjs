/**
 * Validates the offline audition candidates:
 * WAV format, equal loudness, soft ends, tame high-frequency content, and
 * genuinely different spectral profiles (so the five are not pitch-shift copies).
 *
 * Run: node scripts/check-guide-sounds.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 48000;
const DIR = fileURLToPath(new URL('../public/audio-audition/', import.meta.url));
const manifest = JSON.parse(await readFile(path.join(DIR, 'manifest.json'), 'utf8'));
const candidates = manifest.candidates;
assert.equal(candidates.length, 5, 'expected five audition candidates');
assert.equal(new Set(candidates.map((c) => c.id)).size, 5, 'candidate ids must be unique');
assert.equal(new Set(candidates.map((c) => c.file)).size, 5, 'candidate files must be unique');

function parseWav(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', 'RIFF header');
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE', 'WAVE header');
  assert.equal(buf.readUInt16LE(20), 1, 'PCM format');
  assert.equal(buf.readUInt16LE(22), 2, 'stereo');
  assert.equal(buf.readUInt32LE(24), SR, '48 kHz sample rate');
  assert.equal(buf.readUInt16LE(34), 16, '16-bit samples');
  const dataSize = buf.readUInt32LE(40);
  assert.equal(dataSize, buf.length - 44, 'data chunk size');
  const frames = dataSize / 4;
  const L = new Float64Array(frames);
  const R = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    L[i] = buf.readInt16LE(44 + i * 4) / 32768;
    R[i] = buf.readInt16LE(46 + i * 4) / 32768;
  }
  return { L, R, frames };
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

function bandpass(input, center, q = 0.7) {
  const w0 = (2 * Math.PI * center) / SR;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return biquadRaw(
    input,
    [alpha / a0, 0, -alpha / a0],
    [1, (-2 * cos) / a0, (1 - alpha) / a0]
  );
}

function highpassRaw(input, cutoff, q = 0.7071) {
  const w0 = (2 * Math.PI * cutoff) / SR;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return biquadRaw(
    input,
    [(1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0],
    [1, (-2 * cos) / a0, (1 - alpha) / a0]
  );
}

function loudness(L, R) {
  const kw = (input) => {
    const shelf = biquadRaw(
      input,
      [1.53512485958697, -2.69169618940638, 1.19839281085285],
      [1, -1.69065929318241, 0.73248077421585]
    );
    return biquadRaw(shelf, [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
  };
  const l = kw(L);
  const r = kw(R);
  const block = Math.round(0.4 * SR);
  const hop = Math.round(0.1 * SR);
  const blocks = [];
  for (let start = 0; start + block <= l.length; start += hop) {
    let sum = 0;
    for (let i = start; i < start + block; i++) sum += l[i] * l[i] + r[i] * r[i];
    blocks.push(sum / block);
  }
  const abs = blocks.filter((z) => -0.691 + 10 * Math.log10(z + 1e-20) > -70);
  const absMean = abs.reduce((a, b) => a + b, 0) / abs.length;
  const relGate = -0.691 + 10 * Math.log10(absMean) - 10;
  const rel = abs.filter((z) => -0.691 + 10 * Math.log10(z + 1e-20) > relGate);
  return -0.691 + 10 * Math.log10(rel.reduce((a, b) => a + b, 0) / rel.length);
}

function rmsRange(samples, start, end) {
  let sum = 0;
  const a = Math.max(0, Math.floor(start * SR));
  const b = Math.min(samples.length, Math.ceil(end * SR));
  for (let i = a; i < b; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, b - a));
}

function rms(samples) {
  return rmsRange(samples, 0, samples.length / SR);
}

const profiles = [];
let checks = 0;
const failures = [];
const check = (condition, message) => {
  checks++;
  if (!condition) failures.push(message);
};

for (const c of candidates) {
  const buf = await readFile(path.join(DIR, c.file));
  const { L, R } = parseWav(buf);
  const mono = new Float64Array(L.length);
  for (let i = 0; i < L.length; i++) mono[i] = (L[i] + R[i]) * 0.5;
  const seconds = L.length / SR;
  const lufs = loudness(L, R);
  let peak = 0;
  let maxStep = 0;
  let previous = 0;
  for (let i = 0; i < L.length; i++) {
    for (const value of [L[i], R[i]]) {
      peak = Math.max(peak, Math.abs(value));
    }
    const current = mono[i];
    maxStep = Math.max(maxStep, Math.abs(current - previous));
    previous = current;
  }
  const peakDb = 20 * Math.log10(peak);
  const high5k = highpassRaw(mono, 5000, 0.7071);
  const high8k = highpassRaw(mono, 8000, 0.7071);
  const high5Share = rms(high5k) / rms(mono);
  const high8Share = rms(high8k) / rms(mono);
  const startRms = rmsRange(mono, 0, 0.012);
  const endRms = rmsRange(mono, seconds - 0.04, seconds);
  console.log(
    `  ${c.id.padEnd(13)} ${seconds.toFixed(2)}s  ${lufs.toFixed(2)} LUFS  ` +
      `peak ${peakDb.toFixed(2)} dB  >5k ${(20 * Math.log10(high5Share + 1e-12)).toFixed(1)} dB  ` +
      `>8k ${(20 * Math.log10(high8Share + 1e-12)).toFixed(1)} dB  ` +
      `start ${(20 * Math.log10(startRms / rms(mono) + 1e-12)).toFixed(1)} dB  ` +
      `end ${(20 * Math.log10(endRms / rms(mono) + 1e-12)).toFixed(1)} dB  ` +
      `step ${(maxStep / peak).toFixed(2)}x peak`
  );

  check(Math.abs(seconds - c.seconds) < 0.002, `${c.id}: manifest duration matches WAV`);
  check(seconds >= 0.6 && seconds <= 1.0, `${c.id}: duration is short ride-length (0.6–1.0 s)`);
  check(Math.abs(lufs - manifest.targetLufs) <= 0.3, `${c.id}: within ±0.3 LU of the shared loudness target`);
  check(peakDb <= -2, `${c.id}: peak stays below −2 dBFS`);
  check(Math.abs(L[0]) < 0.001 && Math.abs(R[0]) < 0.001, `${c.id}: starts at zero`);
  check(Math.abs(L.at(-1)) < 0.001 && Math.abs(R.at(-1)) < 0.001, `${c.id}: ends at zero`);
  check(startRms < rms(mono) * 0.2, `${c.id}: soft 12 ms start, no hard onset`);
  check(endRms < rms(mono) * 0.16, `${c.id}: tail has faded before the file ends`);
  check(maxStep < peak * 0.42, `${c.id}: no full-scale sample-to-sample step`);
  check(high5Share < 0.14, `${c.id}: high-frequency (>5 kHz) share is below −17 dB`);
  check(high8Share < 0.05, `${c.id}: avoids piercing >8 kHz content`);

  // Log bark-band-ish energy profile for distinctness below.
  const bands = [160, 320, 640, 1280, 2560, 5120].map((f) => Math.sqrt(
    (() => {
      const band = bandpass(mono, f, 1.1);
      return rms(band) ** 2;
    })()
  ));
  const norm = Math.hypot(...bands) || 1;
  profiles.push({ id: c.id, vector: bands.map((v) => v / norm), high5Share, high8Share });
}

// Ensure candidates are meaningfully different in spectral profile, not a pitch-shift set.
const distances = [];
for (let i = 0; i < profiles.length; i++) {
  for (let j = i + 1; j < profiles.length; j++) {
    const a = profiles[i].vector;
    const b = profiles[j].vector;
    const distance = Math.sqrt(a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0));
    distances.push(distance);
    check(distance > 0.045, `${profiles[i].id} vs ${profiles[j].id}: distinct spectral profile`);
  }
}

if (failures.length) {
  console.error(`\n${failures.length} of ${checks} checks failed:`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`\n${checks} checks passed · ${candidates.length} candidates · minimum profile distance ${Math.min(...distances).toFixed(3)}`);
}
