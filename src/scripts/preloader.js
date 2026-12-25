import { prefersReducedMotion } from './motion.js';

/**
 * Retro boot preloader controller.
 * Synchronously dismisses under reduced motion or ?skipIntro=1.
 * @param {object} [options]
 * @param {() => void} [options.onComplete]
 */
export function initPreloader({ onCurtainLift, onComplete } = {}) {
  const preloaderEl = document.getElementById('preloader');
  const percentEl = document.getElementById('preloader-percent');
  const barEl = document.getElementById('preloader-bar');
  const skipBtn = document.getElementById('preloader-skip');

  if (!preloaderEl) {
    onComplete?.();
    return;
  }

  let dismissed = false;
  let rafId = 0;

  function moveFocusSafelyOutOfPreloader() {
    const active = document.activeElement;
    if (!active || !preloaderEl.contains(active)) {
      return;
    }

    const skipLink = document.querySelector('.skip-link');
    const mainEl = document.getElementById('main-content');

    if (skipLink && typeof skipLink.focus === 'function') {
      skipLink.focus({ preventScroll: true });
      return;
    }

    if (mainEl) {
      if (!mainEl.hasAttribute('tabindex')) {
        mainEl.setAttribute('tabindex', '-1');
      }
      mainEl.focus({ preventScroll: true });
    }
  }

  function dismiss({ immediate = false } = {}) {
    if (dismissed) {
      return;
    }
    dismissed = true;

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    if (percentEl) {
      percentEl.textContent = '100%';
    }
    if (barEl) {
      barEl.style.width = '100%';
    }

    document.removeEventListener('keydown', handleKeydown);
    moveFocusSafelyOutOfPreloader();

    const finalize = () => {
      preloaderEl.setAttribute('aria-hidden', 'true');
      preloaderEl.hidden = true;
      preloaderEl.classList.remove('is-dismissing');
      onComplete?.();
    };

    if (immediate || prefersReducedMotion()) {
      onCurtainLift?.();
      finalize();
      return;
    }

    preloaderEl.classList.add('is-dismissing');
    onCurtainLift?.();
    window.setTimeout(finalize, 440);
  }

  function handleKeydown(event) {
    if (event.key === 'Escape' && !dismissed) {
      dismiss({ immediate: true });
    }
  }

  const params = new URLSearchParams(window.location.search);
  const skipRequested = params.get('skipIntro') === '1';

  if (prefersReducedMotion() || skipRequested) {
    dismiss({ immediate: true });
    return;
  }

  if (skipBtn) {
    skipBtn.addEventListener('click', () => {
      dismiss({ immediate: true });
    });
  }
  document.addEventListener('keydown', handleKeydown);

  const durationMs = 640;
  const startTime = performance.now();

  function tick(now) {
    if (dismissed) {
      return;
    }
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    const eased = 1 - Math.pow(1 - progress, 2);
    const pct = Math.round(eased * 100);

    if (percentEl) {
      percentEl.textContent = `${pct}%`;
    }
    if (barEl) {
      barEl.style.width = `${pct}%`;
    }

    if (progress < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      dismiss({ immediate: false });
    }
  }

  rafId = requestAnimationFrame(tick);
}
