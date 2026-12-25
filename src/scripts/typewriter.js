import { onReducedMotionChange, prefersReducedMotion } from './motion.js';

/**
 * Cycles through studio roles inside the hero typewriter element.
 * Stops cleanly and displays roles[0] under prefers-reduced-motion: reduce.
 * @param {object} options
 * @param {HTMLElement|null} options.element
 * @param {string[]} options.roles
 * @returns {{ destroy: () => void }}
 */
export function initTypewriter({ element, roles } = {}) {
  const cleanRoles = Array.isArray(roles)
    ? roles.map((item) => String(item || '').trim()).filter(Boolean)
    : [];

  if (!element || cleanRoles.length === 0) {
    return { destroy() {} };
  }

  let roleIndex = 0;
  let charIndex = cleanRoles[0].length;
  let isDeleting = false;
  let timerId = 0;
  let destroyed = false;

  function clearTimer() {
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  }

  function scheduleNext(delayMs) {
    clearTimer();
    if (destroyed || prefersReducedMotion()) {
      return;
    }
    timerId = window.setTimeout(step, delayMs);
  }

  function step() {
    if (destroyed || prefersReducedMotion()) {
      element.textContent = cleanRoles[0];
      return;
    }

    const currentRole = cleanRoles[roleIndex];

    if (!isDeleting) {
      if (charIndex < currentRole.length) {
        charIndex += 1;
        element.textContent = currentRole.slice(0, charIndex);
        scheduleNext(62);
        return;
      }
      if (cleanRoles.length === 1) {
        return;
      }
      isDeleting = true;
      scheduleNext(1700);
      return;
    }

    if (charIndex > 0) {
      charIndex -= 1;
      element.textContent = currentRole.slice(0, charIndex);
      scheduleNext(34);
      return;
    }

    isDeleting = false;
    roleIndex = (roleIndex + 1) % cleanRoles.length;
    scheduleNext(300);
  }

  element.textContent = cleanRoles[0];

  const unsubscribe = onReducedMotionChange((reduced) => {
    if (destroyed) {
      return;
    }
    if (reduced) {
      clearTimer();
      roleIndex = 0;
      isDeleting = false;
      charIndex = cleanRoles[0].length;
      element.textContent = cleanRoles[0];
    } else if (cleanRoles.length > 1) {
      isDeleting = true;
      charIndex = cleanRoles[0].length;
      scheduleNext(900);
    }
  });

  if (!prefersReducedMotion() && cleanRoles.length > 1) {
    isDeleting = true;
    scheduleNext(1600);
  }

  return {
    destroy() {
      destroyed = true;
      clearTimer();
      unsubscribe();
    }
  };
}
