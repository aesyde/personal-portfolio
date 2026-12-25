import { onReducedMotionChange, prefersReducedMotion } from './motion.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeStripePaths(strapStripeEls) {
  if (!strapStripeEls) {
    return Array.from(document.querySelectorAll('#lanyard-strap-stripes path'));
  }
  if (Array.isArray(strapStripeEls)) {
    return strapStripeEls;
  }
  if (typeof strapStripeEls.length === 'number' && !strapStripeEls.tagName) {
    return Array.from(strapStripeEls);
  }
  if (typeof strapStripeEls.querySelectorAll === 'function') {
    return Array.from(strapStripeEls.querySelectorAll('path'));
  }
  return [];
}

/**
 * Interactive 2D damped spring-pendulum physics + 3D flip for the Hero Studio Pass.
 * @param {object} [options]
 */
export function initLanyardPhysics({
  stageEl = document.getElementById('lanyard-stage'),
  cardEl = document.getElementById('lanyard-card'),
  strapOuterEl = document.getElementById('lanyard-strap-outer'),
  strapStripeEls = document.querySelectorAll('#lanyard-strap-stripes path'),
  flipBtn = document.getElementById('lanyard-flip-btn'),
  soundEngine
} = {}) {
  if (!stageEl || !cardEl) {
    return { destroy() {} };
  }

  const svgEl = document.getElementById('lanyard-svg');
  const claspEl = document.getElementById('lanyard-clasp');
  const stripePaths = normalizeStripePaths(strapStripeEls);
  const stripeOffsets = [-10, -6, -2, 2, 6, 10];

  let theta = 0;
  let omega = 0;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let vx = 0;
  let vy = 0;

  let isDragging = false;
  let activePointerId = null;
  let startPointerX = 0;
  let startPointerY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let lastMoveTime = 0;
  let totalPointerTravel = 0;

  let isFlipped = cardEl.classList.contains('is-flipped');
  let rafId = 0;
  let lastFrameTime = performance.now();
  let destroyed = false;

  function getMaxDragX() {
    const stageWidth = stageEl.clientWidth || 320;
    const cardWidth = cardEl.offsetWidth || 280;
    return stageWidth > cardWidth ? Math.max(12, (stageWidth - cardWidth) * 0.45) : 10;
  }

  function updateStrapGeometry() {
    const svgWidth = (svgEl && svgEl.clientWidth) || 340;
    const svgScale = 340 / svgWidth;
    const dxSvg = dragOffsetX * svgScale;
    const dySvg = dragOffsetY * svgScale;

    const endX = 170 + dxSvg;
    const endY = 120 + dySvg;
    const cp1x = 170 + dxSvg * 0.28 - theta * 44;
    const cp1y = 48 + dySvg * 0.25;
    const cp2x = 170 + dxSvg * 0.78 + theta * 18;
    const cp2y = 86 + dySvg * 0.68;

    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const deg = (theta * 180) / Math.PI;

    if (strapOuterEl) {
      strapOuterEl.setAttribute(
        'd',
        `M 170 10 C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`
      );
    }

    stripePaths.forEach((pathEl, index) => {
      const offset = stripeOffsets[index] ?? 0;
      const sx = 170 + offset;
      const c1 = cp1x + offset * 0.9;
      const c2 = cp2x + offset * cosT;
      const ex = endX + offset * cosT;
      const ey = endY + offset * sinT;
      pathEl.setAttribute(
        'd',
        `M ${sx.toFixed(1)} 10 C ${c1.toFixed(1)} ${cp1y.toFixed(1)}, ${c2.toFixed(1)} ${cp2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`
      );
    });

    if (claspEl) {
      claspEl.setAttribute(
        'transform',
        `translate(${dxSvg.toFixed(1)} ${dySvg.toFixed(1)}) rotate(${deg.toFixed(2)} 170 120)`
      );
    }
  }

  function renderCardTransform() {
    const maxDragX = getMaxDragX();
    dragOffsetX = clamp(dragOffsetX, -maxDragX, maxDragX);
    dragOffsetY = clamp(dragOffsetY, -18, 42);
    theta = clamp(theta, -0.24, 0.24);

    const deg = (theta * 180) / Math.PI;
    cardEl.style.transform = `translate3d(${dragOffsetX.toFixed(2)}px, ${dragOffsetY.toFixed(2)}px, 0) rotate(${deg.toFixed(2)}deg)`;
    updateStrapGeometry();
  }

  function toggleFlip() {
    isFlipped = !isFlipped;
    cardEl.classList.toggle('is-flipped', isFlipped);
    if (flipBtn) {
      flipBtn.setAttribute('aria-pressed', String(isFlipped));
    }
    soundEngine?.playCardFlip();
  }

  function startLoop() {
    if (rafId || destroyed || prefersReducedMotion()) {
      return;
    }
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(stepPhysics);
  }

  function stepPhysics(now) {
    if (destroyed) {
      return;
    }
    const dt = Math.min(0.032, Math.max(0.004, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (!isDragging) {
      // Damped spring-pendulum restoring forces
      const kPos = 58;
      const dampingPos = 9.2;
      const ax = -kPos * dragOffsetX - dampingPos * vx;
      const ay = -kPos * dragOffsetY - dampingPos * vy;

      vx += ax * dt;
      vy += ay * dt;
      dragOffsetX += vx * dt;
      dragOffsetY += vy * dt;

      const kTheta = 44;
      const dampingTheta = 6.2;
      const alpha = -kTheta * theta - dampingTheta * omega - vx * 0.015;
      omega += alpha * dt;
      theta += omega * dt;
    }

    renderCardTransform();

    const settled =
      !isDragging &&
      Math.abs(dragOffsetX) < 0.08 &&
      Math.abs(dragOffsetY) < 0.08 &&
      Math.abs(vx) < 0.25 &&
      Math.abs(vy) < 0.25 &&
      Math.abs(theta) < 0.002 &&
      Math.abs(omega) < 0.01;

    if (settled || prefersReducedMotion()) {
      if (prefersReducedMotion()) {
        renderCardTransform();
      } else {
        dragOffsetX = 0;
        dragOffsetY = 0;
        vx = 0;
        vy = 0;
        theta = 0;
        omega = 0;
        renderCardTransform();
      }
      rafId = 0;
      return;
    }

    rafId = requestAnimationFrame(stepPhysics);
  }

  function onPointerDown(event) {
    if (event.target.closest('button')) {
      return;
    }
    isDragging = true;
    activePointerId = event.pointerId;
    startPointerX = event.clientX;
    startPointerY = event.clientY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    lastMoveTime = performance.now();
    totalPointerTravel = 0;
    vx = 0;
    vy = 0;
    omega = 0;
    cardEl.classList.add('is-dragging');
    try {
      cardEl.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture errors in synthetic test events.
    }
    startLoop();
  }

  function onPointerMove(event) {
    if (!isDragging || event.pointerId !== activePointerId) {
      return;
    }
    const now = performance.now();
    const dt = Math.max(0.008, (now - lastMoveTime) / 1000);
    const dx = event.clientX - lastPointerX;
    const dy = event.clientY - lastPointerY;

    totalPointerTravel += Math.hypot(dx, dy);
    const maxDragX = getMaxDragX();
    dragOffsetX = clamp(dragOffsetX + dx, -maxDragX, maxDragX);
    dragOffsetY = clamp(dragOffsetY + dy * 0.65, -18, 42);
    theta = clamp(-dragOffsetX * 0.0024 + dx * 0.004, -0.22, 0.22);

    vx = clamp(dx / dt, -900, 900);
    vy = clamp(dy / dt, -600, 600);

    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    lastMoveTime = now;
    renderCardTransform();
  }

  function onPointerUp(event) {
    if (!isDragging || event.pointerId !== activePointerId) {
      return;
    }
    isDragging = false;
    activePointerId = null;
    cardEl.classList.remove('is-dragging');
    try {
      if (cardEl.hasPointerCapture?.(event.pointerId)) {
        cardEl.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors.
    }

    const totalDist = Math.hypot(event.clientX - startPointerX, event.clientY - startPointerY);
    if (totalPointerTravel < 6 && totalDist < 6) {
      toggleFlip();
    }

    if (prefersReducedMotion()) {
      dragOffsetX = 0;
      dragOffsetY = 0;
      theta = 0;
      omega = 0;
      vx = 0;
      vy = 0;
      renderCardTransform();
    } else {
      omega = clamp(-vx * 0.005, -2.5, 2.5);
      startLoop();
    }
  }

  function onCardKeydown(event) {
    const maxDragX = getMaxDragX();
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (prefersReducedMotion()) {
        dragOffsetX = clamp(dragOffsetX - 12, -maxDragX, maxDragX);
        theta = clamp(theta - 0.04, -0.2, 0.2);
        renderCardTransform();
      } else {
        dragOffsetX = clamp(dragOffsetX - 8, -maxDragX, maxDragX);
        vx -= 140;
        omega -= 1.6;
        renderCardTransform();
        startLoop();
      }
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (prefersReducedMotion()) {
        dragOffsetX = clamp(dragOffsetX + 12, -maxDragX, maxDragX);
        theta = clamp(theta + 0.04, -0.2, 0.2);
        renderCardTransform();
      } else {
        dragOffsetX = clamp(dragOffsetX + 8, -maxDragX, maxDragX);
        vx += 140;
        omega += 1.6;
        renderCardTransform();
        startLoop();
      }
      return;
    }

    if ((event.key === 'Enter' || event.key === ' ') && event.target === cardEl) {
      event.preventDefault();
      toggleFlip();
    }
  }

  function onFlipBtnClick(event) {
    event.stopPropagation();
    toggleFlip();
  }

  function onWindowResize() {
    renderCardTransform();
  }

  cardEl.addEventListener('pointerdown', onPointerDown);
  cardEl.addEventListener('pointermove', onPointerMove);
  cardEl.addEventListener('pointerup', onPointerUp);
  cardEl.addEventListener('pointercancel', onPointerUp);
  cardEl.addEventListener('keydown', onCardKeydown);
  window.addEventListener('resize', onWindowResize, { passive: true });

  if (flipBtn) {
    flipBtn.setAttribute('aria-pressed', String(isFlipped));
    flipBtn.addEventListener('click', onFlipBtnClick);
  }

  const unsubscribeMotion = onReducedMotionChange((reduced) => {
    if (reduced) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      theta = 0;
      omega = 0;
      vx = 0;
      vy = 0;
      dragOffsetX = 0;
      dragOffsetY = 0;
      renderCardTransform();
    }
  });

  // Gentle initial entrance settle (skipped under reduced motion)
  renderCardTransform();
  if (!prefersReducedMotion()) {
    theta = 0.06;
    omega = -0.35;
    startLoop();
  }

  return {
    nudge(angle = 0.17, velocity = -0.95) {
      if (destroyed || prefersReducedMotion()) {
        return;
      }
      theta = clamp(angle, -0.24, 0.24);
      omega = velocity;
      lastFrameTime = performance.now();
      startLoop();
    },
    destroy() {
      destroyed = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      unsubscribeMotion();
      cardEl.removeEventListener('pointerdown', onPointerDown);
      cardEl.removeEventListener('pointermove', onPointerMove);
      cardEl.removeEventListener('pointerup', onPointerUp);
      cardEl.removeEventListener('pointercancel', onPointerUp);
      cardEl.removeEventListener('keydown', onCardKeydown);
      window.removeEventListener('resize', onWindowResize);
      if (flipBtn) {
        flipBtn.removeEventListener('click', onFlipBtnClick);
      }
    }
  };
}
