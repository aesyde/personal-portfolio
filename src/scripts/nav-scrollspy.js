import { prefersReducedMotion } from './motion.js';

/**
 * Floating pill navbar scrollspy, scroll-progress ribbon, mobile drawer, and UI SFX toggle.
 * @param {object} [options]
 * @param {HTMLElement[]} [options.sections]
 * @param {{ isEnabled: () => boolean, setEnabled: (v: boolean) => void, playClick: () => void }} [options.soundEngine]
 */
export function initNavScrollSpy({ sections, soundEngine } = {}) {
  const primaryNav = document.getElementById('primary-nav');
  const indicatorEl = document.getElementById('nav-pill-indicator');
  const scrollRibbonEl = document.getElementById('scroll-ribbon-progress');
  const soundToggleBtn = document.getElementById('sound-toggle');
  const mobileMenuBtn = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-nav-drawer');

  const sectionEls = (
    Array.isArray(sections) && sections.length > 0
      ? sections
      : Array.from(document.querySelectorAll('main > section[id]'))
  ).filter(Boolean);

  let activeSectionId = sectionEls[0]?.id || 'home';
  let scrollLockUntil = 0;

  function getNavLinks() {
    return Array.from(document.querySelectorAll('[data-nav-link]'));
  }

  function updatePillIndicator(targetId = activeSectionId) {
    if (!primaryNav || !indicatorEl) {
      return;
    }
    const activeLink = primaryNav.querySelector(`[data-nav-link="${targetId}"]`);
    if (!activeLink) {
      return;
    }

    const navRect = primaryNav.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    if (navRect.width === 0 || linkRect.width === 0) {
      indicatorEl.style.opacity = '0';
      return;
    }

    const borderLeft = parseFloat(getComputedStyle(primaryNav).borderLeftWidth) || 0;
    const offsetX = linkRect.left - navRect.left - borderLeft;
    indicatorEl.style.width = `${Math.round(linkRect.width)}px`;
    indicatorEl.style.transform = `translateX(${Math.round(offsetX)}px)`;
    indicatorEl.style.opacity = '1';
  }

  function setActiveSection(nextId) {
    if (!nextId) {
      return;
    }
    activeSectionId = nextId;

    getNavLinks().forEach((link) => {
      const isCurrent = link.dataset.navLink === nextId;
      link.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    updatePillIndicator(nextId);
  }

  function updateScrollProgress() {
    if (!scrollRibbonEl) {
      return;
    }
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    scrollRibbonEl.style.width = `${(progress * 100).toFixed(2)}%`;
  }

  function resolveActiveSectionFromScroll() {
    if (sectionEls.length === 0) {
      return activeSectionId;
    }
    if (window.scrollY < 72) {
      return sectionEls[0].id;
    }
    const scrollBottom = window.scrollY + window.innerHeight;
    if (scrollBottom >= document.documentElement.scrollHeight - 24) {
      return sectionEls[sectionEls.length - 1].id;
    }

    let candidate = sectionEls[0].id;
    const anchorOffset = 150;
    sectionEls.forEach((sec) => {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= anchorOffset) {
        candidate = sec.id;
      }
    });
    return candidate;
  }

  function handleScroll() {
    updateScrollProgress();
    if (performance.now() < scrollLockUntil) {
      return;
    }
    const nextId = resolveActiveSectionFromScroll();
    if (nextId !== activeSectionId) {
      setActiveSection(nextId);
    }
  }

  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('resize', () => {
    updateScrollProgress();
    updatePillIndicator(activeSectionId);
  }, { passive: true });

  if (typeof IntersectionObserver === 'function' && sectionEls.length > 0) {
    const spyObserver = new IntersectionObserver(
      () => {
        if (performance.now() < scrollLockUntil) {
          return;
        }
        const nextId = resolveActiveSectionFromScroll();
        if (nextId !== activeSectionId) {
          setActiveSection(nextId);
        }
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0, 0.25] }
    );
    sectionEls.forEach((sec) => spyObserver.observe(sec));
  }

  if (typeof ResizeObserver === 'function' && primaryNav) {
    const navResizeObserver = new ResizeObserver(() => {
      updatePillIndicator(activeSectionId);
    });
    navResizeObserver.observe(primaryNav);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      updatePillIndicator(activeSectionId);
    }).catch(() => {});
  }

  // Mobile Drawer Controls
  function isDrawerOpen() {
    return Boolean(mobileDrawer && !mobileDrawer.hidden);
  }

  function closeMobileDrawer({ restoreFocus = false } = {}) {
    if (!mobileDrawer || !mobileMenuBtn) {
      return;
    }
    mobileDrawer.hidden = true;
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      mobileMenuBtn.focus({ preventScroll: true });
    }
  }

  function openMobileDrawer() {
    if (!mobileDrawer || !mobileMenuBtn) {
      return;
    }
    mobileDrawer.hidden = false;
    mobileMenuBtn.setAttribute('aria-expanded', 'true');
  }

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener('click', () => {
      soundEngine?.playClick();
      if (isDrawerOpen()) {
        closeMobileDrawer();
      } else {
        openMobileDrawer();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isDrawerOpen()) {
        event.preventDefault();
        closeMobileDrawer({ restoreFocus: true });
      }
    });

    document.addEventListener('click', (event) => {
      if (!isDrawerOpen()) {
        return;
      }
      if (!mobileDrawer.contains(event.target) && !mobileMenuBtn.contains(event.target)) {
        closeMobileDrawer();
      }
    });
  }

  // Navigation Click Handling (Desktop + Mobile)
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-nav-link]');
    if (!link) {
      return;
    }
    const targetId = link.dataset.navLink;
    const targetEl = document.getElementById(targetId);
    if (!targetEl) {
      return;
    }

    event.preventDefault();
    soundEngine?.playClick();
    scrollLockUntil = performance.now() + 450;
    setActiveSection(targetId);
    closeMobileDrawer();

    targetEl.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
    if (history.replaceState) {
      history.replaceState(null, '', `#${targetId}`);
    }
  });

  // UI Sound Effects Toggle (#sound-toggle)
  function syncSoundButton() {
    if (!soundToggleBtn || !soundEngine) {
      return;
    }
    const isOn = soundEngine.isEnabled();
    soundToggleBtn.setAttribute('aria-pressed', String(isOn));
    const labelEl = soundToggleBtn.querySelector('.sound-toggle-label');
    if (labelEl) {
      labelEl.textContent = isOn ? 'On' : 'Off';
    }
  }

  if (soundToggleBtn && soundEngine) {
    syncSoundButton();
    soundToggleBtn.addEventListener('click', () => {
      const nextState = !soundEngine.isEnabled();
      soundEngine.setEnabled(nextState);
      syncSoundButton();
      if (nextState) {
        soundEngine.playClick();
      }
    });
  }

  // Initial sync
  updateScrollProgress();
  setActiveSection(resolveActiveSectionFromScroll());
  requestAnimationFrame(() => updatePillIndicator(activeSectionId));
}
