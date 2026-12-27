const KEYS = ['A', 'B', 'C', 'D', 'E'];
const BURST_SPACING_MS = 280;
const SEQUENCE_GAP_MS = 360;

const $ = (id) => document.getElementById(id);
const els = {
  cards: $('cards'),
  selKey: $('sel-key'),
  selName: $('sel-name'),
  selDirection: $('sel-direction'),
  selEn: $('sel-en'),
  selSummary: $('sel-summary'),
  selCharacter: $('sel-character'),
  playBtn: $('play-btn'),
  playLabel: $('play-label'),
  playIcon: document.querySelector('.play-icon'),
  prevBtn: $('prev-btn'),
  nextBtn: $('next-btn'),
  loopBtn: $('loop-btn'),
  loopState: $('loop-state'),
  burstBtn: $('burst-btn'),
  seqBtn: $('seq-btn'),
  volume: $('volume'),
  volumeOut: $('volume-out'),
  status: $('status'),
  timelineFill: $('timeline-fill'),
  pulse: $('pulse'),
  copyLinkBtn: $('copy-link-btn'),
  copyFeedback: $('copy-feedback'),
};

let manifest = { candidates: [] };
let selected = 0;
let loopEnabled = false;
let volume = 0.84;

let audioCtx = null;
let masterGain = null;
let limiter = null;
const rawBuffers = new Map();
const decodedBuffers = new Map();
const bufferLoads = new Map();

/** Audio playback state: idle | single | loop | burst | sequence */
let playMode = 'idle';
let activeSources = new Set();
let playbackToken = 0;
let playStartedAt = 0;
let pendingTimers = new Set();
let rafId = 0;

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingTimers.delete(entry);
      resolve();
    }, ms);
    const entry = { timer, resolve };
    pendingTimers.add(entry);
  });
}

function currentCandidate() {
  return manifest.candidates[selected];
}

function ensureAudio() {
  if (audioCtx) return audioCtx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) throw new Error('此浏览器不支持 Web Audio');
  audioCtx = new AudioCtx();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = volume;
  // Soft safety net for the intentionally overlapping five-shot burst.
  limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -7;
  limiter.knee.value = 8;
  limiter.ratio.value = 5;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  masterGain.connect(limiter);
  limiter.connect(audioCtx.destination);
  return audioCtx;
}

async function loadRaw(candidate) {
  if (rawBuffers.has(candidate.id)) return rawBuffers.get(candidate.id);
  if (!bufferLoads.has(candidate.id)) {
    const load = fetch(`./audio-audition/${encodeURIComponent(candidate.file)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`读取 ${candidate.file} 失败 (${res.status})`);
        return res.arrayBuffer();
      })
      .then((data) => {
        rawBuffers.set(candidate.id, data);
        return data;
      })
      .finally(() => bufferLoads.delete(candidate.id));
    bufferLoads.set(candidate.id, load);
  }
  return bufferLoads.get(candidate.id);
}

async function loadDecoded(candidate) {
  const ctx = ensureAudio();
  if (decodedBuffers.has(candidate.id)) return decodedBuffers.get(candidate.id);
  const raw = await loadRaw(candidate);
  const decoded = await ctx.decodeAudioData(raw.slice(0));
  decodedBuffers.set(candidate.id, decoded);
  return decoded;
}

function preloadAll() {
  for (const candidate of manifest.candidates) {
    loadRaw(candidate).catch(() => {});
  }
}

function formatSeconds(value) {
  return `${Number(value).toFixed(2)}s`;
}

function renderCards() {
  els.cards.innerHTML = '';
  manifest.candidates.forEach((candidate, index) => {
    const card = document.createElement('article');
    card.className = 'card';
    card.dataset.index = String(index);
    card.setAttribute('aria-labelledby', `card-title-${candidate.id}`);
    card.innerHTML = `
      <div class="card-top">
        <span class="card-key" aria-hidden="true">${KEYS[index]}</span>
        <span class="card-direction">${escapeHtml(candidate.direction)}</span>
      </div>
      <h3 id="card-title-${candidate.id}">${escapeHtml(candidate.label)}</h3>
      <div class="card-en">${escapeHtml(candidate.enLabel)}</div>
      <p>${escapeHtml(candidate.summary)}<br /><span style="color: var(--dim)">${escapeHtml(candidate.character)}</span></p>
      <div class="card-meta">
        <span>${formatSeconds(candidate.seconds)}</span>
        <span>${candidate.lufs.toFixed(1)} LUFS</span>
        <span>峰值 ${candidate.peakDb.toFixed(1)} dBFS</span>
      </div>
      <div class="card-foot">
        <button class="card-play" type="button" data-play="${index}">
          <span aria-hidden="true">▶</span><span>试听</span>
        </button>
        <a class="card-download" href="./audio-audition/${encodeURIComponent(candidate.file)}" download="${candidate.file}">下载 WAV</a>
      </div>
    `;
    card.querySelector('[data-play]').addEventListener('click', () => {
      selectCandidate(index);
      playFromStart();
    });
    els.cards.appendChild(card);
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function selectCandidate(index) {
  if (!manifest.candidates.length) return;
  selected = (index + manifest.candidates.length) % manifest.candidates.length;
  const candidate = currentCandidate();
  els.selKey.textContent = KEYS[selected];
  els.selName.textContent = candidate.label;
  els.selDirection.textContent = candidate.direction;
  els.selEn.textContent = candidate.enLabel;
  els.selSummary.textContent = candidate.summary;
  els.selCharacter.textContent = candidate.character;
  els.cards.querySelectorAll('.card').forEach((card, i) => {
    const isSelected = i === selected;
    card.classList.toggle('is-selected', isSelected);
    if (isSelected) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
    const btn = card.querySelector('.card-play span:last-child');
    if (btn) btn.textContent = isSelected ? '再听一次' : '试听';
  });
  if (manifest.candidates.length) {
    document.title = `${candidate.label} · 导流带音效试听台`;
  }
}

function syncTransportUI() {
  const idle = playMode === 'idle';
  els.playBtn.disabled = !manifest.candidates.length;
  els.playIcon.textContent = idle ? '▶' : '■';
  els.playLabel.textContent = idle ? '试听' : '停止';
  els.playBtn.setAttribute('aria-label', idle ? '试听当前音效' : '停止当前播放');
  els.pulse.classList.toggle('is-playing', !idle);
  els.loopBtn.setAttribute('aria-pressed', String(loopEnabled));
  els.loopState.textContent = loopEnabled ? '开' : '关';
  if (idle) {
    els.timelineFill.style.width = '0%';
    els.status.textContent = '等待播放';
  }
}

function stopAll() {
  playbackToken++;
  for (const pending of pendingTimers) {
    clearTimeout(pending.timer);
    // Release any sequence/burst await so cancelled flows unwind at their token check.
    pending.resolve();
  }
  pendingTimers.clear();
  for (const source of [...activeSources]) {
    source.onended = null;
    try {
      source.stop();
    } catch {
      // A source that naturally ended can reject stop(); nothing left to clean up.
    }
  }
  activeSources.clear();
  cancelAnimationFrame(rafId);
  playMode = 'idle';
  syncTransportUI();
}

function startSource(buffer, { loop = false, gain = 1 } = {}) {
  const ctx = ensureAudio();
  if (ctx.state === 'suspended') void ctx.resume();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  const gainNode = ctx.createGain();
  gainNode.gain.value = gain;
  source.connect(gainNode);
  gainNode.connect(masterGain);
  source.start();
  activeSources.add(source);
  return source;
}

function updatePlaybackProgress() {
  if (playMode !== 'single' && playMode !== 'loop') return;
  const candidate = currentCandidate();
  const dur = decodedBuffers.get(candidate.id)?.duration || candidate.seconds;
  let elapsed = audioCtx ? audioCtx.currentTime - playStartedAt : 0;
  if (playMode === 'loop') elapsed %= dur;
  els.timelineFill.style.width = `${Math.min(100, Math.max(0, (elapsed / dur) * 100))}%`;
  els.status.textContent =
    playMode === 'loop'
      ? `循环试听 · ${candidate.label}`
      : `正在试听 · ${candidate.label}`;
  rafId = requestAnimationFrame(updatePlaybackProgress);
}

async function playFromStart() {
  if (!manifest.candidates.length) return;
  stopAll();
  const candidate = currentCandidate();
  const token = ++playbackToken;
  try {
    const buffer = await loadDecoded(candidate);
    if (token !== playbackToken) return;
    playMode = loopEnabled ? 'loop' : 'single';
    els.status.textContent = `正在试听 · ${candidate.label}`;
    syncTransportUI();
    const source = startSource(buffer, { loop: playMode === 'loop' });
    playStartedAt = audioCtx.currentTime;
    if (playMode === 'loop') {
      updatePlaybackProgress();
      return;
    }
    source.onended = () => {
      activeSources.delete(source);
      if (token === playbackToken && activeSources.size === 0) {
        cancelAnimationFrame(rafId);
        playMode = 'idle';
        syncTransportUI();
      }
    };
    updatePlaybackProgress();
  } catch (error) {
    if (token === playbackToken) {
      playMode = 'idle';
      syncTransportUI();
      els.status.textContent = `无法播放：${error.message}`;
    }
  }
}

async function startBurst() {
  if (!manifest.candidates.length) return;
  stopAll();
  const candidate = currentCandidate();
  const token = ++playbackToken;
  try {
    const buffer = await loadDecoded(candidate);
    if (token !== playbackToken) return;
    playMode = 'burst';
    syncTransportUI();
    els.status.textContent = `连发 ×5 · ${candidate.label}（叠音试听）`;
    for (let i = 0; i < 5; i++) {
      if (token !== playbackToken) return;
      els.status.textContent = `连发 ×5 · 第 ${i + 1} 次 / 共 5 次 · ${candidate.label}`;
      els.timelineFill.style.width = `${((i + 1) / 5) * 100}%`;
      const source = startSource(buffer, { gain: 0.56 });
      source.onended = () => {
        activeSources.delete(source);
        if (token === playbackToken && i === 4 && activeSources.size === 0) {
          playMode = 'idle';
          syncTransportUI();
        }
      };
      if (i < 4) await sleep(BURST_SPACING_MS);
      if (token !== playbackToken) return;
    }
  } catch (error) {
    if (token === playbackToken) {
      stopAll();
      els.status.textContent = `无法播放：${error.message}`;
    }
  }
}

async function startSequence() {
  if (!manifest.candidates.length) return;
  stopAll();
  const token = ++playbackToken;
  playMode = 'sequence';
  syncTransportUI();
  try {
    for (let i = 0; i < manifest.candidates.length; i++) {
      if (token !== playbackToken) return;
      selectCandidate(i);
      const candidate = currentCandidate();
      const buffer = await loadDecoded(candidate);
      if (token !== playbackToken) return;
      els.status.textContent = `顺序对比 ${i + 1}/5 · ${candidate.label}`;
      startSource(buffer, { gain: 0.9 });
      await sleep(buffer.duration * 1000 + SEQUENCE_GAP_MS);
      if (token !== playbackToken) return;
    }
    if (token === playbackToken) {
      playMode = 'idle';
      syncTransportUI();
    }
  } catch (error) {
    if (token === playbackToken) {
      stopAll();
      els.status.textContent = `无法播放：${error.message}`;
    }
  }
}

function togglePlay() {
  if (playMode !== 'idle') {
    stopAll();
    return;
  }
  playFromStart();
}

function stepCandidate(delta) {
  if (!manifest.candidates.length) return;
  const wasPlaying = playMode !== 'idle';
  selectCandidate(selected + delta);
  if (wasPlaying) playFromStart();
}

els.playBtn.addEventListener('click', togglePlay);
els.prevBtn.addEventListener('click', () => stepCandidate(-1));
els.nextBtn.addEventListener('click', () => stepCandidate(1));
els.loopBtn.addEventListener('click', () => {
  loopEnabled = !loopEnabled;
  syncTransportUI();
  if (playMode === 'single' || playMode === 'loop') playFromStart();
});
els.burstBtn.addEventListener('click', startBurst);
els.seqBtn.addEventListener('click', () => {
  if (playMode === 'sequence') stopAll();
  else startSequence();
});
els.volume.addEventListener('input', () => {
  volume = Number(els.volume.value) / 100;
  els.volumeOut.textContent = `${els.volume.value}%`;
  if (masterGain && audioCtx) {
    masterGain.gain.setTargetAtTime(volume, audioCtx.currentTime, 0.015);
  }
});

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target;
  const tag = target && target.tagName;
  const isTyping = tag === 'INPUT' && target.type !== 'range' || tag === 'TEXTAREA' || target?.isContentEditable;
  if (isTyping) return;
  if (event.code === 'Space') {
    event.preventDefault();
    togglePlay();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    stepCandidate(-1);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    stepCandidate(1);
  } else if (event.key.toLowerCase() === 'l') {
    els.loopBtn.click();
  } else if (event.key.toLowerCase() === 'b') {
    startBurst();
  } else if (/^[1-5]$/.test(event.key)) {
    const index = Number(event.key) - 1;
    if (index < manifest.candidates.length) {
      selectCandidate(index);
      playFromStart();
    }
  }
});

els.copyLinkBtn.addEventListener('click', async () => {
  const link = `${window.location.origin}/?guideSfx=1`;
  try {
    await navigator.clipboard.writeText(link);
    els.copyFeedback.textContent = '已复制，礼貌地粘到浏览器地址栏即可。';
  } catch {
    els.copyFeedback.textContent = '浏览器不允许自动复制，请手动复制地址栏并加上 ?guideSfx=1';
  }
  setTimeout(() => {
    els.copyFeedback.textContent = '';
  }, 3500);
});

async function init() {
  try {
    const response = await fetch('./audio-audition/manifest.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`manifest.json (${response.status})`);
    manifest = await response.json();
    if (!Array.isArray(manifest.candidates) || manifest.candidates.length === 0) {
      throw new Error('没有可试听的候选');
    }
    renderCards();
    selectCandidate(0);
    syncTransportUI();
    preloadAll();
  } catch (error) {
    els.status.textContent = '加载失败，请通过本地开发服务器打开此页';
    els.selName.textContent = '无法载入候选';
    els.selSummary.textContent = String(error.message || error);
  }
}

init();
