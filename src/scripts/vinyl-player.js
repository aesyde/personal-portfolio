import { prefersReducedMotion } from './motion.js';

function formatSeconds(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function buildDiscBackground(labelColor) {
  const color = labelColor || '#F7C948';
  return `radial-gradient(circle at center, var(--surface-paper) 0 8px, var(--ink-primary) 8px 10px, ${color} 10px 23px, var(--ink-primary) 23px 26px, #2F2D29 26px 32px, #1E1D1B 32px 34px, #2F2D29 34px 39px)`;
}

/**
 * Initializes the retro vinyl loop player inside `#vinyl-player`.
 * Paused by default; runs Web Audio electric-piano synthesis independently of UI SFX,
 * while keeping the visual progress timer running even when AudioContext is suspended.
 *
 * @param {object} options
 * @param {HTMLElement|null} options.container
 * @param {Array<object>} options.tracks
 * @param {object} [options.soundEngine]
 */
export function initVinylPlayer({ container, tracks, soundEngine }) {
  if (!container || !Array.isArray(tracks) || tracks.length === 0) {
    return { destroy() {} };
  }

  let currentIndex = 0;
  let isPlaying = false;
  let elapsedSec = 0;
  let rafId = null;
  let fallbackIntervalId = null;
  let lastTickMs = 0;
  let lastSynthStep = -1;

  let audioCtx = null;
  let lowpassFilter = null;
  let masterGain = null;

  container.textContent = '';

  const shell = document.createElement('div');
  shell.className = 'vinyl-player';

  // Header row: spinning disc + active track readout
  const header = document.createElement('div');
  header.className = 'vinyl-header';

  const discWrap = document.createElement('div');
  discWrap.className = 'vinyl-disc-wrap';

  const discEl = document.createElement('div');
  discEl.id = 'vinyl-disc';
  discEl.className = 'vinyl-disc';
  discEl.setAttribute('aria-hidden', 'true');

  const spindleEl = document.createElement('span');
  spindleEl.className = 'vinyl-disc-spindle';
  spindleEl.setAttribute('aria-hidden', 'true');
  discEl.appendChild(spindleEl);
  discWrap.appendChild(discEl);

  const metaEl = document.createElement('div');
  metaEl.className = 'vinyl-meta';

  const kickerEl = document.createElement('p');
  kickerEl.className = 'vinyl-kicker';
  kickerEl.textContent = 'Now Spinning';

  const nowPlayingEl = document.createElement('p');
  nowPlayingEl.id = 'vinyl-now-playing';
  nowPlayingEl.className = 'vinyl-now-playing';

  const artistEl = document.createElement('p');
  artistEl.className = 'vinyl-artist';

  metaEl.append(kickerEl, nowPlayingEl, artistEl);
  header.append(discWrap, metaEl);

  // Controls row: play/pause button + progress bar + MM:SS readout
  const controlsRow = document.createElement('div');
  controlsRow.className = 'vinyl-controls-row';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.id = 'vinyl-play-btn';
  playBtn.className = 'vinyl-play-btn';
  playBtn.setAttribute('aria-pressed', 'false');
  playBtn.textContent = 'Play Studio Tape';

  const progressWrap = document.createElement('div');
  progressWrap.className = 'vinyl-progress-wrap';

  const progressTrack = document.createElement('div');
  progressTrack.className = 'vinyl-progress-track';
  progressTrack.setAttribute('role', 'progressbar');
  progressTrack.setAttribute('aria-label', 'Tape loop progress');
  progressTrack.setAttribute('aria-valuemin', '0');
  progressTrack.setAttribute('aria-valuemax', '100');
  progressTrack.setAttribute('aria-valuenow', '0');

  const progressFill = document.createElement('div');
  progressFill.id = 'vinyl-progress-fill';
  progressFill.className = 'vinyl-progress-fill';
  progressTrack.appendChild(progressFill);

  const timeReadout = document.createElement('span');
  timeReadout.id = 'vinyl-time-readout';
  timeReadout.className = 'vinyl-time-readout';

  progressWrap.append(progressTrack, timeReadout);
  controlsRow.append(playBtn, progressWrap);

  // Track selector list
  const trackListEl = document.createElement('div');
  trackListEl.id = 'vinyl-track-list';
  trackListEl.className = 'vinyl-track-list';
  trackListEl.setAttribute('role', 'group');
  trackListEl.setAttribute('aria-label', 'Studio loop tracks');

  const trackButtons = tracks.map((track, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vinyl-track-btn';
    btn.dataset.trackId = track.id;
    btn.dataset.trackIndex = String(idx);
    btn.setAttribute('aria-pressed', idx === 0 ? 'true' : 'false');

    const titleSpan = document.createElement('span');
    titleSpan.textContent = track.title;

    const metaSpan = document.createElement('span');
    metaSpan.className = 'vinyl-track-meta';
    metaSpan.textContent = `${track.artist} (${track.bpm} BPM)`;

    btn.append(titleSpan, metaSpan);
    btn.addEventListener('click', () => {
      if (idx === currentIndex) {
        return;
      }
      selectTrack(idx);
      soundEngine?.playClick?.();
    });

    trackListEl.appendChild(btn);
    return btn;
  });

  shell.append(header, controlsRow, trackListEl);
  container.appendChild(shell);

  function getActiveTrack() {
    return tracks[currentIndex] || tracks[0];
  }

  function ensureAudioChain() {
    if (typeof window === 'undefined') {
      return null;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    try {
      if (!audioCtx) {
        audioCtx = new AudioCtx();
        lowpassFilter = audioCtx.createBiquadFilter();
        lowpassFilter.type = 'lowpass';
        lowpassFilter.frequency.setValueAtTime(1150, audioCtx.currentTime);
        lowpassFilter.Q.setValueAtTime(1.1, audioCtx.currentTime);

        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(0.18, audioCtx.currentTime);

        lowpassFilter.connect(masterGain);
        masterGain.connect(audioCtx.destination);
      }
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        Promise.resolve(audioCtx.resume()).catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function triggerRhodesChord(track, stepIndex) {
    if (!audioCtx || audioCtx.state !== 'running' || !lowpassFilter) {
      return;
    }
    const notes = Array.isArray(track.notes) && track.notes.length > 0
      ? track.notes
      : [261.63, 329.63, 392.0, 493.88];

    const root = notes[stepIndex % notes.length];
    const third = notes[(stepIndex + 1) % notes.length];
    const seventh = notes[(stepIndex + 3) % notes.length];
    const voicing = [root, third, seventh];

    const stepDuration = 60 / Math.max(60, track.bpm || 84);
    const now = audioCtx.currentTime;

    try {
      voicing.forEach((freq, voiceIdx) => {
        const oscWarm = audioCtx.createOscillator();
        const oscTine = audioCtx.createOscillator();
        const voiceGain = audioCtx.createGain();

        oscWarm.type = 'triangle';
        oscWarm.frequency.setValueAtTime(freq, now);
        oscWarm.detune.setValueAtTime(voiceIdx === 1 ? -4 : voiceIdx === 2 ? 5 : 0, now);

        oscTine.type = 'sine';
        oscTine.frequency.setValueAtTime(freq * 2, now);

        const tineGain = audioCtx.createGain();
        tineGain.gain.setValueAtTime(0.18, now);

        const peak = 0.14 / voicing.length;
        voiceGain.gain.setValueAtTime(0.0001, now);
        voiceGain.gain.linearRampToValueAtTime(peak, now + 0.025);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.35, stepDuration * 1.45));

        oscWarm.connect(voiceGain);
        oscTine.connect(tineGain);
        tineGain.connect(voiceGain);
        voiceGain.connect(lowpassFilter);

        oscWarm.start(now);
        oscTine.start(now);
        oscWarm.stop(now + Math.max(0.4, stepDuration * 1.55));
        oscTine.stop(now + Math.max(0.4, stepDuration * 1.55));
      });
    } catch {
      // Ignore Web Audio scheduling errors so visual playback remains intact.
    }
  }

  function renderState() {
    const track = getActiveTrack();
    const duration = Math.max(1, Number(track.durationSec) || 24);
    const pct = Math.min(100, Math.max(0, (elapsedSec / duration) * 100));

    nowPlayingEl.textContent = isPlaying ? `Playing: ${track.title}` : `Paused: ${track.title}`;
    artistEl.textContent = `${track.artist} | ${track.bpm} BPM`;

    discEl.style.background = buildDiscBackground(track.palette);
    discEl.classList.toggle('is-spinning', isPlaying && !prefersReducedMotion());
    container.classList.toggle('is-playing', isPlaying);

    playBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
    playBtn.textContent = isPlaying ? 'Pause Studio Tape' : 'Play Studio Tape';

    progressFill.style.width = `${pct.toFixed(2)}%`;
    progressTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    timeReadout.textContent = `${formatSeconds(elapsedSec)} / ${formatSeconds(duration)}`;

    trackButtons.forEach((btn, idx) => {
      const active = idx === currentIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function advancePlayback(nowMs) {
    if (!isPlaying) {
      return;
    }
    const track = getActiveTrack();
    const duration = Math.max(1, Number(track.durationSec) || 24);
    const deltaSec = Math.max(0, (nowMs - lastTickMs) / 1000);
    lastTickMs = nowMs;

    elapsedSec = (elapsedSec + deltaSec) % duration;

    const beatSec = 60 / Math.max(60, track.bpm || 84);
    const currentStep = Math.floor(elapsedSec / beatSec);
    if (currentStep !== lastSynthStep) {
      lastSynthStep = currentStep;
      triggerRhodesChord(track, currentStep);
    }

    renderState();
  }

  function loopFrame(nowMs) {
    if (!isPlaying) {
      rafId = null;
      return;
    }
    advancePlayback(nowMs);
    rafId = window.requestAnimationFrame(loopFrame);
  }

  function startLoops() {
    stopLoops();
    lastTickMs = performance.now();
    lastSynthStep = -1;
    advancePlayback(lastTickMs);
    rafId = window.requestAnimationFrame(loopFrame);
    // Backup interval keeps readout moving smoothly even in throttled headless tabs
    fallbackIntervalId = window.setInterval(() => {
      if (isPlaying) {
        advancePlayback(performance.now());
      }
    }, 150);
  }

  function stopLoops() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (fallbackIntervalId !== null) {
      window.clearInterval(fallbackIntervalId);
      fallbackIntervalId = null;
    }
  }

  function play() {
    if (isPlaying) {
      return;
    }
    isPlaying = true;
    ensureAudioChain();
    startLoops();
    renderState();
  }

  function pause() {
    if (!isPlaying) {
      return;
    }
    isPlaying = false;
    stopLoops();
    if (audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
      Promise.resolve(audioCtx.suspend()).catch(() => {});
    }
    renderState();
  }

  function selectTrack(nextIndex) {
    if (nextIndex < 0 || nextIndex >= tracks.length) {
      return;
    }
    currentIndex = nextIndex;
    elapsedSec = 0;
    lastSynthStep = -1;
    lastTickMs = performance.now();
    if (isPlaying) {
      ensureAudioChain();
      triggerRhodesChord(getActiveTrack(), 0);
      lastSynthStep = 0;
    }
    renderState();
  }

  playBtn.addEventListener('click', () => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  });

  renderState();

  return {
    play,
    pause,
    selectTrack,
    destroy() {
      pause();
      if (audioCtx && typeof audioCtx.close === 'function') {
        Promise.resolve(audioCtx.close()).catch(() => {});
      }
    }
  };
}
