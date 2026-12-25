/**
 * Motion preferences, scroll-reveal observer, and lazy Web Audio UI SFX engine.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const motionListeners = new Set();

let mediaQueryList = null;
let revealObserver = null;

function getMediaQueryList() {
  if (!mediaQueryList && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQueryList = window.matchMedia(REDUCED_MOTION_QUERY);
    const handleChange = (event) => {
      const reduced = Boolean(event.matches);
      document.documentElement.classList.toggle('reduced-motion', reduced);
      if (reduced) {
        revealAllImmediately(document);
      }
      motionListeners.forEach((listener) => {
        try {
          listener(reduced);
        } catch {
          // Ignore listener failures so motion state remains consistent.
        }
      });
    };

    if (typeof mediaQueryList.addEventListener === 'function') {
      mediaQueryList.addEventListener('change', handleChange);
    } else if (typeof mediaQueryList.addListener === 'function') {
      mediaQueryList.addListener(handleChange);
    }
  }
  return mediaQueryList;
}

/**
 * Returns true when the user or browser prefers reduced motion.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  const mql = getMediaQueryList();
  return Boolean(mql && mql.matches);
}

/**
 * Registers a callback invoked whenever prefers-reduced-motion changes.
 * @param {(reduced: boolean) => void} callback
 * @returns {() => void} unsubscribe function
 */
export function onReducedMotionChange(callback) {
  getMediaQueryList();
  motionListeners.add(callback);
  return () => motionListeners.delete(callback);
}

function collectRevealTargets(root = document) {
  if (!root) {
    return [];
  }
  const targets = [];
  if (root instanceof Element && root.matches('[data-reveal]')) {
    targets.push(root);
  }
  if (typeof root.querySelectorAll === 'function') {
    root.querySelectorAll('[data-reveal]').forEach((el) => targets.push(el));
  }
  return targets;
}

function revealAllImmediately(root = document) {
  collectRevealTargets(root).forEach((el) => {
    el.classList.add('is-visible');
  });
}

function getRevealObserver() {
  if (revealObserver) {
    return revealObserver;
  }
  if (typeof IntersectionObserver !== 'function') {
    return null;
  }

  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: '0px 0px -32px 0px'
    }
  );
  return revealObserver;
}

/**
 * Observes all [data-reveal] elements within root, immediately revealing
 * elements already in the viewport or when reduced motion is enabled.
 * Safe to call repeatedly after dynamic DOM renders.
 * @param {Document|Element} [root=document]
 */
export function observeReveals(root = document) {
  const targets = collectRevealTargets(root);
  if (targets.length === 0) {
    return;
  }

  if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') {
    revealAllImmediately(root);
    return;
  }

  const observer = getRevealObserver();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 800;

  let viewportStaggerIdx = 0;
  let scrollStaggerIdx = 0;

  targets.forEach((el) => {
    if (el.classList.contains('is-visible')) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const isVisibleInViewport = rect.height > 0 && rect.top < viewportHeight * 1.02 && rect.bottom > 0;
    if (isVisibleInViewport) {
      const delayMs = Math.min(viewportStaggerIdx * 75, 450);
      el.style.setProperty('--reveal-delay', `${delayMs}ms`);
      viewportStaggerIdx += 1;
      requestAnimationFrame(() => {
        el.classList.add('is-visible');
      });
      return;
    }
    const delayMs = Math.min((scrollStaggerIdx % 4) * 70, 280);
    el.style.setProperty('--reveal-delay', `${delayMs}ms`);
    scrollStaggerIdx += 1;
    observer.observe(el);
  });
}

/**
 * Initializes scroll-reveal choreography for the document or given root.
 * @param {Document|Element} [root=document]
 */
export function initScrollReveals(root = document) {
  document.documentElement.classList.toggle('reduced-motion', prefersReducedMotion());
  observeReveals(root);
}

/**
 * Subtle scroll-linked parallax on the hero backdrop SVG (disabled under reduced motion).
 */
export function initScrollParallax() {
  const backdrop = document.getElementById('hero-backdrop');
  if (!backdrop || typeof window === 'undefined') {
    return () => {};
  }

  let ticking = false;
  function update() {
    ticking = false;
    if (prefersReducedMotion()) {
      backdrop.style.transform = '';
      return;
    }
    const y = Math.min(window.scrollY || 0, 900);
    backdrop.style.transform = `translate3d(0, ${(y * 0.14).toFixed(1)}px, 0) scale(1.03)`;
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  const unsub = onReducedMotionChange((reduced) => {
    if (reduced) {
      backdrop.style.transform = '';
    }
  });
  update();

  return () => {
    window.removeEventListener('scroll', onScroll);
    unsub();
  };
}

/**
 * Subtle pointer-tracked 3D tilt on project cards (desktop fine pointers only).
 */
export function initCardTilt() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let activeCard = null;

  function clearTilt(card) {
    if (!card) {
      return;
    }
    card.style.setProperty('--reveal-delay', '0ms');
    card.classList.remove('is-tilting');
    card.style.transform = '';
    if (activeCard === card) {
      activeCard = null;
    }
  }

  function onPointerMove(event) {
    if (prefersReducedMotion() || event.pointerType !== 'mouse') {
      return;
    }
    const card = event.target instanceof Element ? event.target.closest('.project-card') : null;
    if (!card || !card.classList.contains('is-visible')) {
      return;
    }
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    if (activeCard && activeCard !== card) {
      clearTilt(activeCard);
    }
    activeCard = card;
    card.classList.add('is-tilting');
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    const rotY = (px * 7).toFixed(2);
    const rotX = (-py * 7).toFixed(2);
    card.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) translate3d(-3px, -5px, 0)`;
  }

  function onPointerOut(event) {
    const card = event.target instanceof Element ? event.target.closest('.project-card') : null;
    if (!card) {
      return;
    }
    const next = event.relatedTarget;
    if (next instanceof Node && card.contains(next)) {
      return;
    }
    clearTilt(card);
  }

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerout', onPointerOut, { passive: true });
  const unsub = onReducedMotionChange((reduced) => {
    if (reduced && activeCard) {
      clearTilt(activeCard);
    }
  });

  return () => {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerout', onPointerOut);
    unsub();
    if (activeCard) {
      clearTilt(activeCard);
    }
  };
}

/**
 * Lazy Web Audio UI sound effects engine (muted by default).
 * Controls UI SFX independently from the vinyl music player.
 */
function createSoundEngine() {
  let enabled = false;
  let audioCtx = null;

  function ensureContext() {
    if (!enabled || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!audioCtx) {
      try {
        audioCtx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone({
    freqStart,
    freqEnd = freqStart,
    duration = 0.06,
    type = 'triangle',
    gainPeak = 0.055,
    delay = 0
  }) {
    const ctx = ensureContext();
    if (!ctx) {
      return;
    }
    try {
      const startTime = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, startTime);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    } catch {
      // Ignore audio errors in restricted headless environments.
    }
  }

  return {
    isEnabled() {
      return enabled;
    },
    setEnabled(nextValue) {
      enabled = Boolean(nextValue);
    },
    playClick() {
      playTone({ freqStart: 520, freqEnd: 260, duration: 0.045, type: 'triangle', gainPeak: 0.05 });
    },
    playCardFlip() {
      playTone({ freqStart: 240, freqEnd: 380, duration: 0.09, type: 'sine', gainPeak: 0.05 });
    },
    playTabSwitch() {
      playTone({ freqStart: 392, freqEnd: 523.25, duration: 0.075, type: 'triangle', gainPeak: 0.045 });
    },
    playSuccess() {
      playTone({ freqStart: 523.25, duration: 0.09, type: 'triangle', gainPeak: 0.05, delay: 0 });
      playTone({ freqStart: 659.25, duration: 0.09, type: 'triangle', gainPeak: 0.05, delay: 0.06 });
      playTone({ freqStart: 783.99, duration: 0.14, type: 'sine', gainPeak: 0.055, delay: 0.12 });
    }
  };
}

export const soundEngine = createSoundEngine();
