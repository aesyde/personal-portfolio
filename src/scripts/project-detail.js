const HASH_PREFIX = '#project/';

function parseProjectSlugFromHash(hashValue) {
  if (typeof hashValue !== 'string' || !hashValue.startsWith(HASH_PREFIX)) {
    return null;
  }
  const rawSlug = hashValue.slice(HASH_PREFIX.length).trim();
  if (!rawSlug) {
    return '';
  }
  try {
    return decodeURIComponent(rawSlug);
  } catch {
    return '';
  }
}

function pickReadableInk(hexColor) {
  if (typeof hexColor !== 'string') {
    return '#1E1D1B';
  }
  const clean = hexColor.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '#1E1D1B';
  }
  const channels = [0, 2, 4].map((offset) => {
    const c = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance < 0.34 ? '#FAF5E8' : '#1E1D1B';
}

function getFocusableElements(container) {
  if (!container) {
    return [];
  }
  const selector = [
    'button:not([disabled])',
    'a[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(', ');

  return Array.from(container.querySelectorAll(selector)).filter((el) => {
    if (el.hasAttribute('hidden') || el.closest('[hidden]')) {
      return false;
    }
    return el.offsetParent !== null || el === document.activeElement;
  });
}

/**
 * Initializes the hash-routed `#project/<slug>` Case Study modal dialog.
 *
 * @param {object} options
 * @param {Array<object>} options.projects
 * @param {(slug: string|null) => void} [options.onClose]
 * @param {object} [options.soundEngine]
 */
export function initProjectDetail({ projects, onClose, soundEngine }) {
  const list = Array.isArray(projects) ? projects : [];
  const dialog = document.getElementById('project-detail-dialog');
  const sheet = dialog ? dialog.querySelector('.dialog-sheet') : null;
  const backdrop = dialog ? dialog.querySelector('[data-dialog-close]') : null;
  const backBtn = document.getElementById('detail-back-btn');
  const breadcrumbEl = document.getElementById('detail-breadcrumb');
  const titleEl = document.getElementById('detail-title');
  const contentEl = document.getElementById('detail-content');
  const prevBtn = document.getElementById('detail-prev-btn');
  const nextBtn = document.getElementById('detail-next-btn');

  if (!dialog || !sheet || !contentEl) {
    return {
      openBySlug() {
        return false;
      },
      close() {}
    };
  }

  let currentIndex = -1;
  let currentSlug = null;
  let previousFocusEl = null;

  function clearProjectHash() {
    if (window.location.hash.startsWith(HASH_PREFIX)) {
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', cleanUrl);
    }
  }

  function renderProject(project) {
    if (titleEl) {
      titleEl.textContent = project.title;
    }
    if (breadcrumbEl) {
      breadcrumbEl.textContent = `Work / ${project.category} / ${project.title}`;
    }

    contentEl.textContent = '';

    // Cover illustration
    const coverFigure = document.createElement('figure');
    coverFigure.className = 'detail-cover';
    const coverImg = document.createElement('img');
    coverImg.src = project.thumb;
    coverImg.width = 640;
    coverImg.height = 400;
    coverImg.alt = `${project.title} case study illustration`;
    coverFigure.appendChild(coverImg);
    contentEl.appendChild(coverFigure);

    // Metadata strip
    const metaStrip = document.createElement('div');
    metaStrip.className = 'detail-meta-strip';
    const metaItems = [
      { label: 'Client', value: project.client },
      { label: 'Role', value: project.role },
      { label: 'Category', value: project.category },
      { label: 'Year', value: project.year }
    ];
    metaItems.forEach((item) => {
      const cell = document.createElement('div');
      const lbl = document.createElement('p');
      lbl.className = 'detail-meta-label';
      lbl.textContent = item.label;
      const val = document.createElement('p');
      val.className = 'detail-meta-value';
      val.textContent = item.value;
      cell.append(lbl, val);
      metaStrip.appendChild(cell);
    });
    contentEl.appendChild(metaStrip);

    // Narrative grid
    const caseStudy = project.caseStudy || {};
    const narrativeGrid = document.createElement('div');
    narrativeGrid.className = 'detail-narrative-grid';
    const narrativeSections = [
      { heading: 'Overview', body: caseStudy.overview || project.summary },
      { heading: 'Challenge', body: caseStudy.challenge },
      { heading: 'Craft', body: caseStudy.craft },
      { heading: 'Outcome', body: caseStudy.outcome }
    ];
    narrativeSections.forEach((section) => {
      if (!section.body) {
        return;
      }
      const block = document.createElement('section');
      block.className = 'detail-narrative-block';
      const h3 = document.createElement('h3');
      h3.textContent = section.heading;
      const p = document.createElement('p');
      p.textContent = section.body;
      block.append(h3, p);
      narrativeGrid.appendChild(block);
    });
    contentEl.appendChild(narrativeGrid);

    // Interactive Palette Swatch Inspector
    const palette = Array.isArray(caseStudy.palette) ? caseStudy.palette : [];
    if (palette.length > 0) {
      const paletteBox = document.createElement('section');
      paletteBox.className = 'detail-palette-box';
      paletteBox.setAttribute('aria-label', 'Interactive color palette preview');

      const paletteHeading = document.createElement('h3');
      paletteHeading.textContent = 'Interactive Palette Swatch Inspector';

      const swatchRow = document.createElement('div');
      swatchRow.className = 'detail-swatch-row';

      const previewBanner = document.createElement('div');
      previewBanner.style.padding = '0.85rem 1rem';
      previewBanner.style.border = '2px solid #1E1D1B';
      previewBanner.style.borderRadius = '12px';
      previewBanner.style.fontWeight = '700';
      previewBanner.style.display = 'flex';
      previewBanner.style.flexWrap = 'wrap';
      previewBanner.style.alignItems = 'center';
      previewBanner.style.justifyContent = 'space-between';
      previewBanner.style.gap = '0.5rem';

      const previewTitle = document.createElement('span');
      const previewMeta = document.createElement('span');
      previewBanner.append(previewTitle, previewMeta);

      const swatchButtons = [];

      function selectSwatch(selectedIndex) {
        const hex = palette[selectedIndex] || palette[0];
        const inkColor = pickReadableInk(hex);
        swatchButtons.forEach((btn, idx) => {
          const active = idx === selectedIndex;
          btn.classList.toggle('is-selected', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        previewBanner.style.backgroundColor = hex;
        previewBanner.style.color = inkColor;
        previewTitle.textContent = `Active Token Swatch: ${hex}`;
        previewMeta.textContent = `Paired ink ${inkColor} on ${project.title}`;
      }

      palette.forEach((hex, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `detail-swatch-btn${idx === 0 ? ' is-selected' : ''}`;
        btn.dataset.swatchHex = hex;
        btn.setAttribute('aria-pressed', idx === 0 ? 'true' : 'false');

        const chip = document.createElement('span');
        chip.className = 'detail-swatch-chip';
        chip.style.backgroundColor = hex;
        chip.setAttribute('aria-hidden', 'true');

        const label = document.createElement('span');
        label.textContent = hex;

        btn.append(chip, label);
        btn.addEventListener('click', () => {
          selectSwatch(idx);
          soundEngine?.playClick?.();
        });

        swatchButtons.push(btn);
        swatchRow.appendChild(btn);
      });

      selectSwatch(0);
      paletteBox.append(paletteHeading, swatchRow, previewBanner);
      contentEl.appendChild(paletteBox);
    }

    // Highlights
    const highlights = Array.isArray(caseStudy.highlights) ? caseStudy.highlights : [];
    if (highlights.length > 0) {
      const hlBlock = document.createElement('section');
      hlBlock.className = 'detail-narrative-block';
      const hlHeading = document.createElement('h3');
      hlHeading.textContent = 'Key Engineering Highlights';
      const hlList = document.createElement('ul');
      hlList.className = 'detail-highlights';
      highlights.forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        hlList.appendChild(li);
      });
      hlBlock.append(hlHeading, hlList);
      contentEl.appendChild(hlBlock);
    }

    // Stack chips & external reference links
    const stackBlock = document.createElement('section');
    stackBlock.className = 'detail-narrative-block';
    const stackHeading = document.createElement('h3');
    stackHeading.textContent = 'Stack & References';

    const stackRow = document.createElement('div');
    stackRow.className = 'project-stack-list';
    stackRow.style.marginBottom = '0.85rem';
    (Array.isArray(project.stack) ? project.stack : []).forEach((tech) => {
      const chip = document.createElement('span');
      chip.className = 'stack-chip';
      chip.textContent = tech;
      stackRow.appendChild(chip);
    });

    const linkRow = document.createElement('div');
    linkRow.className = 'project-card-actions';
    if (project.liveUrl) {
      const liveLink = document.createElement('a');
      liveLink.className = 'retro-btn retro-btn--secondary';
      liveLink.href = project.liveUrl;
      liveLink.target = '_blank';
      liveLink.rel = 'noopener noreferrer';
      liveLink.textContent = 'View Project Reference';
      linkRow.appendChild(liveLink);
    }
    if (project.repoUrl) {
      const repoLink = document.createElement('a');
      repoLink.className = 'retro-btn retro-btn--secondary';
      repoLink.href = project.repoUrl;
      repoLink.target = '_blank';
      repoLink.rel = 'noopener noreferrer';
      repoLink.textContent = 'Inspect Source Repo';
      linkRow.appendChild(repoLink);
    }

    stackBlock.append(stackHeading, stackRow, linkRow);
    contentEl.appendChild(stackBlock);

    contentEl.scrollTop = 0;

    if (list.length > 1) {
      const prevIdx = (currentIndex - 1 + list.length) % list.length;
      const nextIdx = (currentIndex + 1) % list.length;
      if (prevBtn) {
        prevBtn.disabled = false;
        prevBtn.setAttribute('aria-label', `Previous case study: ${list[prevIdx].title}`);
      }
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.setAttribute('aria-label', `Next case study: ${list[nextIdx].title}`);
      }
    } else {
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
    }
  }

  function openBySlug(slug, triggerEl = null, { updateHash = true } = {}) {
    const idx = list.findIndex((item) => item.slug === slug);
    if (idx === -1) {
      return false;
    }

    const wasClosed = dialog.hidden;
    if (wasClosed) {
      previousFocusEl = triggerEl || document.activeElement;
    }

    currentIndex = idx;
    currentSlug = list[idx].slug;

    renderProject(list[idx]);

    dialog.hidden = false;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('dialog-open');

    if (updateHash) {
      const targetHash = `${HASH_PREFIX}${encodeURIComponent(currentSlug)}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }

    if (wasClosed && backBtn) {
      backBtn.focus();
    }

    return true;
  }

  function restoreFocus(closedSlug) {
    if (
      previousFocusEl &&
      previousFocusEl instanceof HTMLElement &&
      previousFocusEl.isConnected &&
      !dialog.contains(previousFocusEl)
    ) {
      const rect = previousFocusEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        previousFocusEl.focus();
        previousFocusEl = null;
        return;
      }
    }

    if (closedSlug) {
      const matchingBtn = document.querySelector(`[data-project-slug="${CSS.escape(closedSlug)}"]`);
      if (matchingBtn instanceof HTMLElement && matchingBtn.offsetParent !== null) {
        matchingBtn.focus();
        previousFocusEl = null;
        return;
      }
    }

    const workHeading = document.getElementById('work-heading');
    if (workHeading) {
      if (!workHeading.hasAttribute('tabindex')) {
        workHeading.setAttribute('tabindex', '-1');
      }
      workHeading.focus();
    }
    previousFocusEl = null;
  }

  function close({ updateHash = true } = {}) {
    if (dialog.hidden) {
      return;
    }
    const closedSlug = currentSlug;
    dialog.hidden = true;
    document.body.style.overflow = '';
    document.body.classList.remove('dialog-open');
    currentIndex = -1;
    currentSlug = null;

    if (updateHash) {
      clearProjectHash();
    }

    restoreFocus(closedSlug);
    onClose?.(closedSlug);
  }

  function stepProject(delta) {
    if (list.length <= 1 || currentIndex === -1) {
      return;
    }
    const nextIdx = (currentIndex + delta + list.length) % list.length;
    soundEngine?.playClick?.();
    openBySlug(list[nextIdx].slug, null, { updateHash: true });
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      soundEngine?.playClick?.();
      close({ updateHash: true });
    });
  }

  if (backdrop) {
    backdrop.addEventListener('click', () => {
      close({ updateHash: true });
    });
  }

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || (event.target instanceof Element && !sheet.contains(event.target))) {
      close({ updateHash: true });
    }
  });

  if (prevBtn) {
    prevBtn.addEventListener('click', () => stepProject(-1));
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => stepProject(1));
  }

  document.addEventListener('keydown', (event) => {
    if (dialog.hidden) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      close({ updateHash: true });
      return;
    }

    if (event.key === 'Tab') {
      const focusable = getFocusableElements(sheet);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !sheet.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !sheet.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener('hashchange', () => {
    const slug = parseProjectSlugFromHash(window.location.hash);
    if (slug === null) {
      if (!dialog.hidden) {
        close({ updateHash: false });
      }
      return;
    }
    const opened = openBySlug(slug, null, { updateHash: false });
    if (!opened) {
      clearProjectHash();
      if (!dialog.hidden) {
        close({ updateHash: false });
      }
    }
  });

  // Initial deep-link check
  const initialSlug = parseProjectSlugFromHash(window.location.hash);
  if (initialSlug !== null) {
    const opened = openBySlug(initialSlug, null, { updateHash: false });
    if (!opened) {
      clearProjectHash();
    }
  }

  return {
    openBySlug,
    close
  };
}
