import { observeReveals } from './motion.js';

/**
 * Initializes the WAI-ARIA tabbed showcase (`Projects`, `Toolkit`, `Credentials`, `Recognition`)
 * along with live category/keyword filtering and dynamic reveal observation.
 *
 * @param {object} options
 * @param {object} options.config
 * @param {(slug: string, triggerEl?: HTMLElement) => void} options.onOpenProject
 * @param {object} [options.soundEngine]
 */
export function initShowcase({ config, onOpenProject, soundEngine }) {
  if (!config) {
    return { activateTab() {} };
  }

  const tablist = document.getElementById('showcase-tabs');
  const tabIndicator = document.getElementById('tab-indicator');
  const tabs = tablist ? Array.from(tablist.querySelectorAll('[role="tab"]')) : [];
  const panels = {
    projects: document.getElementById('panel-projects'),
    toolkit: document.getElementById('panel-toolkit'),
    credentials: document.getElementById('panel-credentials'),
    recognition: document.getElementById('panel-recognition')
  };

  const projects = Array.isArray(config.projects) ? config.projects : [];
  const toolkit = Array.isArray(config.toolkit) ? config.toolkit : [];
  const credentials = Array.isArray(config.credentials) ? config.credentials : [];
  const recognition = Array.isArray(config.recognition) ? config.recognition : [];

  const counts = {
    projects: projects.length,
    toolkit: toolkit.length,
    credentials: credentials.length,
    recognition: recognition.length
  };

  // Append computed item count badges directly from PORTFOLIO_CONFIG lengths
  tabs.forEach((tab) => {
    const key = tab.dataset.tab;
    if (!key || !(key in counts)) {
      return;
    }
    let badge = tab.querySelector('.tab-count');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'tab-count';
      badge.setAttribute('aria-hidden', 'true');
      tab.appendChild(badge);
    }
    badge.textContent = String(counts[key]);
  });

  function updateTabIndicator(activeTab) {
    if (!tabIndicator || !activeTab) {
      return;
    }
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = activeTab;
    if (offsetWidth === 0 || offsetHeight === 0) {
      return;
    }
    tabIndicator.style.top = '0px';
    tabIndicator.style.left = '0px';
    tabIndicator.style.width = `${offsetWidth}px`;
    tabIndicator.style.height = `${offsetHeight}px`;
    tabIndicator.style.transform = `translate3d(${offsetLeft}px, ${offsetTop}px, 0)`;
    tabIndicator.style.opacity = '1';
  }

  function activateTab(tabKey, { focus = false, playSound = false } = {}) {
    const nextTab = tabs.find((tab) => tab.dataset.tab === tabKey) || tabs[0];
    if (!nextTab) {
      return;
    }
    const nextKey = nextTab.dataset.tab;
    const wasSelected = nextTab.getAttribute('aria-selected') === 'true';

    tabs.forEach((tab) => {
      const selected = tab === nextTab;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.setAttribute('tabindex', selected ? '0' : '-1');
    });

    Object.entries(panels).forEach(([key, panel]) => {
      if (!panel) {
        return;
      }
      const isVisible = key === nextKey;
      panel.hidden = !isVisible;
      if (isVisible) {
        observeReveals(panel);
      }
    });

    updateTabIndicator(nextTab);

    if (focus) {
      nextTab.focus();
    }
    if (playSound && !wasSelected) {
      soundEngine?.playTabSwitch?.();
    }
  }

  if (tablist && tabs.length > 0) {
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        activateTab(tab.dataset.tab, { focus: false, playSound: true });
      });
    });

    tablist.addEventListener('keydown', (event) => {
      const currentIdx = tabs.indexOf(document.activeElement);
      if (currentIdx === -1) {
        return;
      }

      let targetIdx = null;
      if (event.key === 'ArrowRight') {
        targetIdx = (currentIdx + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        targetIdx = (currentIdx - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        targetIdx = 0;
      } else if (event.key === 'End') {
        targetIdx = tabs.length - 1;
      }

      if (targetIdx !== null) {
        event.preventDefault();
        activateTab(tabs[targetIdx].dataset.tab, { focus: true, playSound: true });
      }
    });

    const syncActiveIndicator = () => {
      const activeTab = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0];
      updateTabIndicator(activeTab);
    };

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(syncActiveIndicator);
      ro.observe(tablist);
    }
    window.addEventListener('resize', syncActiveIndicator, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(syncActiveIndicator).catch(() => {});
    }
  }

  // Projects Filtering & Rendering
  const filtersContainer = document.getElementById('project-filters');
  const searchInput = document.getElementById('project-search');
  const projectsGrid = document.getElementById('projects-grid');
  const projectsEmpty = document.getElementById('projects-empty');
  const resetBtn = document.getElementById('projects-reset-btn');

  let activeCategory = 'All';
  let searchQuery = '';

  const categories = ['All'];
  projects.forEach((project) => {
    if (project.category && !categories.includes(project.category)) {
      categories.push(project.category);
    }
  });

  function renderFilterPills() {
    if (!filtersContainer) {
      return;
    }
    filtersContainer.textContent = '';
    categories.forEach((category) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = category === activeCategory;
      btn.className = `filter-pill${isActive ? ' is-active' : ''}`;
      btn.dataset.filter = category;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      btn.textContent = category;

      btn.addEventListener('click', () => {
        if (activeCategory === category) {
          return;
        }
        activeCategory = category;
        renderFilterPills();
        renderProjects();
        soundEngine?.playClick?.();
      });

      filtersContainer.appendChild(btn);
    });
  }

  function matchesProject(project) {
    const categoryMatch = activeCategory === 'All' || project.category === activeCategory;
    if (!categoryMatch) {
      return false;
    }
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return true;
    }
    const haystack = [
      project.title,
      project.category,
      project.client,
      project.role,
      project.summary,
      ...(Array.isArray(project.stack) ? project.stack : [])
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  }

  function renderProjects() {
    if (!projectsGrid) {
      return;
    }
    const filtered = projects.filter(matchesProject);
    projectsGrid.textContent = '';

    if (filtered.length === 0) {
      projectsGrid.hidden = true;
      if (projectsEmpty) {
        projectsEmpty.hidden = false;
      }
      return;
    }

    projectsGrid.hidden = false;
    if (projectsEmpty) {
      projectsEmpty.hidden = true;
    }

    filtered.forEach((project) => {
      const card = document.createElement('article');
      card.className = 'project-card';
      card.setAttribute('data-reveal', '');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'project-thumb-wrap';

      const thumbImg = document.createElement('img');
      thumbImg.className = 'project-thumb';
      thumbImg.src = project.thumb;
      thumbImg.width = 640;
      thumbImg.height = 400;
      thumbImg.loading = 'lazy';
      thumbImg.alt = `${project.title} illustration`;
      thumbWrap.appendChild(thumbImg);

      const body = document.createElement('div');
      body.className = 'project-card-body';

      const metaRow = document.createElement('div');
      metaRow.className = 'project-meta-row';

      const badge = document.createElement('span');
      badge.className = 'project-category-badge';
      badge.textContent = project.category;

      const year = document.createElement('span');
      year.className = 'project-year';
      year.textContent = project.year;

      metaRow.append(badge, year);

      const title = document.createElement('h3');
      title.className = 'project-title';
      title.textContent = project.title;

      const summary = document.createElement('p');
      summary.className = 'project-summary';
      summary.textContent = project.summary;

      const stackList = document.createElement('div');
      stackList.className = 'project-stack-list';
      (Array.isArray(project.stack) ? project.stack : []).forEach((tech) => {
        const chip = document.createElement('span');
        chip.className = 'stack-chip';
        chip.textContent = tech;
        stackList.appendChild(chip);
      });

      const actions = document.createElement('div');
      actions.className = 'project-card-actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'retro-btn retro-btn--primary';
      openBtn.dataset.projectSlug = project.slug;
      openBtn.textContent = 'Open Case Study';
      openBtn.addEventListener('click', () => {
        soundEngine?.playClick?.();
        onOpenProject?.(project.slug, openBtn);
      });

      actions.appendChild(openBtn);
      body.append(metaRow, title, summary, stackList, actions);
      card.append(thumbWrap, body);
      projectsGrid.appendChild(card);
    });

    observeReveals(projectsGrid);
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value || '';
      renderProjects();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      activeCategory = 'All';
      searchQuery = '';
      if (searchInput) {
        searchInput.value = '';
      }
      renderFilterPills();
      renderProjects();
      soundEngine?.playClick?.();
      if (searchInput) {
        searchInput.focus();
      }
    });
  }

  // Render Toolkit Panel
  function renderToolkit() {
    const panel = panels.toolkit;
    if (!panel) {
      return;
    }
    panel.textContent = '';
    const grid = document.createElement('div');
    grid.className = 'toolkit-grid';

    toolkit.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'toolkit-card';
      card.setAttribute('data-reveal', '');

      const head = document.createElement('div');
      head.className = 'toolkit-header';

      const symbol = document.createElement('span');
      symbol.className = 'toolkit-symbol';
      symbol.setAttribute('aria-hidden', 'true');
      symbol.textContent = item.iconSymbol || 'TOOL';

      const level = document.createElement('span');
      level.className = 'toolkit-level';
      level.textContent = item.level;

      head.append(symbol, level);

      const name = document.createElement('h3');
      name.className = 'toolkit-name';
      name.textContent = item.name;

      const category = document.createElement('p');
      category.className = 'toolkit-category';
      category.textContent = item.category;

      const note = document.createElement('p');
      note.className = 'toolkit-note';
      note.textContent = item.note;

      card.append(head, name, category, note);
      grid.appendChild(card);
    });

    panel.appendChild(grid);
    observeReveals(panel);
  }

  // Render Credentials Panel
  function renderCredentials() {
    const panel = panels.credentials;
    if (!panel) {
      return;
    }
    panel.textContent = '';
    const grid = document.createElement('div');
    grid.className = 'credentials-grid';

    credentials.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'credential-card';
      card.setAttribute('data-reveal', '');

      const year = document.createElement('span');
      year.className = 'credential-year';
      year.textContent = item.year;

      const title = document.createElement('h3');
      title.className = 'credential-title';
      title.textContent = item.title;

      const issuer = document.createElement('p');
      issuer.className = 'credential-issuer';
      issuer.textContent = item.issuer;

      const focus = document.createElement('p');
      focus.className = 'credential-focus';
      focus.textContent = item.focus;

      card.append(year, title, issuer, focus);
      grid.appendChild(card);
    });

    panel.appendChild(grid);
    observeReveals(panel);
  }

  // Render Recognition Panel
  function renderRecognition() {
    const panel = panels.recognition;
    if (!panel) {
      return;
    }
    panel.textContent = '';
    const grid = document.createElement('div');
    grid.className = 'recognition-grid';

    recognition.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'recognition-card';
      card.setAttribute('data-reveal', '');

      const year = document.createElement('span');
      year.className = 'recognition-year';
      year.textContent = item.year;

      const title = document.createElement('h3');
      title.className = 'recognition-title';
      title.textContent = item.title;

      const context = document.createElement('p');
      context.className = 'recognition-context';
      context.textContent = item.context;

      const note = document.createElement('p');
      note.className = 'recognition-note';
      note.textContent = item.note;

      card.append(year, title, context, note);
      grid.appendChild(card);
    });

    panel.appendChild(grid);
    observeReveals(panel);
  }

  renderFilterPills();
  renderProjects();
  renderToolkit();
  renderCredentials();
  renderRecognition();
  activateTab('projects', { focus: false, playSound: false });

  return {
    activateTab
  };
}
