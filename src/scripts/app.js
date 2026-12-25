import { PORTFOLIO_CONFIG } from '../data/portfolio-data.js';
import { initCardTilt, initScrollParallax, initScrollReveals, observeReveals, soundEngine } from './motion.js';
import { initPreloader } from './preloader.js';
import { initNavScrollSpy } from './nav-scrollspy.js';
import { initTypewriter } from './typewriter.js';
import { initLanyardPhysics } from './lanyard-physics.js';
import { initVinylPlayer } from './vinyl-player.js';
import { initShowcase } from './showcase.js';
import { initProjectDetail } from './project-detail.js';
import { initContactAndGuestbook } from './contact-guestbook.js';

function setText(el, value) {
  if (el && typeof value === 'string') {
    el.textContent = value;
  }
}

function hydrateNavigationLists(navigation) {
  const items = Array.isArray(navigation) ? navigation : [];
  if (items.length === 0) {
    return;
  }

  const desktopList = document.getElementById('nav-links');
  if (desktopList) {
    desktopList.textContent = '';
    items.forEach((item, idx) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.className = `nav-link${idx === 0 ? ' is-active' : ''}`;
      link.href = item.href;
      link.dataset.navLink = item.id;
      link.textContent = item.label;
      if (idx === 0) {
        link.setAttribute('aria-current', 'page');
      }
      li.appendChild(link);
      desktopList.appendChild(li);
    });
  }

  const mobileList = document.getElementById('mobile-nav-links');
  if (mobileList) {
    mobileList.textContent = '';
    items.forEach((item, idx) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.className = `mobile-nav-link${idx === 0 ? ' is-active' : ''}`;
      link.href = item.href;
      link.dataset.navLink = item.id;
      link.textContent = item.label;
      if (idx === 0) {
        link.setAttribute('aria-current', 'page');
      }
      li.appendChild(link);
      mobileList.appendChild(li);
    });
  }

  const footerLinks = document.getElementById('footer-links');
  if (footerLinks) {
    footerLinks.textContent = '';
    items.forEach((item) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'footer-link';
      link.href = item.href;
      link.textContent = item.label;
      li.appendChild(link);
      footerLinks.appendChild(li);
    });
  }
}

function hydrateCtaRow(container, primaryCta, secondaryCta) {
  if (!container) {
    return;
  }
  container.textContent = '';
  if (primaryCta) {
    const primaryLink = document.createElement('a');
    primaryLink.className = 'retro-btn retro-btn--primary';
    primaryLink.href = primaryCta.target;
    primaryLink.textContent = primaryCta.label;
    container.appendChild(primaryLink);
  }
  if (secondaryCta) {
    const secondaryLink = document.createElement('a');
    secondaryLink.className = 'retro-btn retro-btn--secondary';
    secondaryLink.href = secondaryCta.target;
    secondaryLink.textContent = secondaryCta.label;
    container.appendChild(secondaryLink);
  }
}

function hydrateTimelineList(listEl, entries, { roleKey, orgKey }) {
  if (!listEl || !Array.isArray(entries)) {
    return;
  }
  listEl.textContent = '';
  entries.forEach((entry) => {
    const li = document.createElement('li');
    li.className = 'timeline-item';

    const period = document.createElement('span');
    period.className = 'timeline-period';
    period.textContent = entry.period;

    const role = document.createElement('h4');
    role.className = 'timeline-role';
    role.textContent = entry[roleKey] || '';

    const org = document.createElement('p');
    org.className = 'timeline-org';
    org.textContent = entry[orgKey] || '';

    const summary = document.createElement('p');
    summary.className = 'timeline-summary';
    summary.textContent = entry.summary || '';

    li.append(period, role, org, summary);
    listEl.appendChild(li);
  });
}

function hydrateContentFromConfig(config) {
  const { meta, owner, ctas, navigation, timeline, socials } = config;

  if (meta?.siteTitle) {
    document.title = meta.siteTitle;
  }
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && meta?.description) {
    metaDesc.setAttribute('content', meta.description);
  }

  setText(document.getElementById('brand-name'), meta?.brandName);
  setText(document.querySelector('.preloader-title'), meta?.brandName);
  hydrateNavigationLists(navigation);

  // Hero Copy
  setText(document.getElementById('hero-availability'), meta?.availability);
  setText(document.getElementById('hero-greeting'), owner?.greeting);
  setText(document.getElementById('hero-headline'), owner?.heroHeadline);
  setText(document.getElementById('hero-bio'), owner?.heroBio);
  hydrateCtaRow(document.getElementById('hero-ctas'), ctas?.primaryHero, ctas?.secondaryHero);

  const heroSocialsEl = document.getElementById('hero-socials');
  if (heroSocialsEl && Array.isArray(socials)) {
    heroSocialsEl.textContent = '';
    socials.forEach((social) => {
      const chip = document.createElement('a');
      chip.className = 'hero-social-chip';
      chip.href = social.href;
      chip.textContent = social.label;
      if (typeof social.href === 'string' && /^https?:\/\//i.test(social.href)) {
        chip.target = '_blank';
        chip.rel = 'noopener noreferrer';
      }
      heroSocialsEl.appendChild(chip);
    });
  }

  // Lanyard Studio Pass
  setText(document.getElementById('lanyard-pass-number'), owner?.passNumber);
  setText(document.getElementById('lanyard-pass-role'), owner?.passRole);
  setText(document.querySelector('.lanyard-owner-name'), owner?.name);
  setText(document.querySelector('.lanyard-back-title'), meta?.brandName);

  const portraitImg = document.getElementById('lanyard-portrait');
  if (portraitImg && owner?.passPortrait) {
    portraitImg.src = owner.passPortrait;
    portraitImg.alt = `Illustrated portrait of ${owner.name || 'studio owner'}`;
  }

  const specsList = document.getElementById('lanyard-specs');
  if (specsList && Array.isArray(owner?.passBackSpecs)) {
    specsList.textContent = '';
    owner.passBackSpecs.forEach((row) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'lanyard-spec-row';

      const dt = document.createElement('dt');
      dt.textContent = row.label;

      const dd = document.createElement('dd');
      dd.textContent = row.value;

      rowEl.append(dt, dd);
      specsList.appendChild(rowEl);
    });
  }

  // About & Timeline
  setText(document.getElementById('about-heading'), owner?.aboutHeading);
  const aboutParagraphsEl = document.getElementById('about-paragraphs');
  if (aboutParagraphsEl && Array.isArray(owner?.aboutParagraphs)) {
    aboutParagraphsEl.textContent = '';
    owner.aboutParagraphs.forEach((copy) => {
      const p = document.createElement('p');
      p.textContent = copy;
      aboutParagraphsEl.appendChild(p);
    });
  }
  hydrateCtaRow(document.getElementById('about-ctas'), ctas?.aboutPrimary, ctas?.aboutSecondary);

  const aboutImg = document.getElementById('about-illustration');
  if (aboutImg && owner?.aboutIllustration) {
    aboutImg.src = owner.aboutIllustration;
  }

  hydrateTimelineList(document.getElementById('timeline-experience'), timeline?.experience, {
    roleKey: 'role',
    orgKey: 'org'
  });
  hydrateTimelineList(document.getElementById('timeline-education'), timeline?.education, {
    roleKey: 'degree',
    orgKey: 'school'
  });

  // Footer
  setText(document.querySelector('.footer-brand-name'), meta?.brandName);
  setText(document.querySelector('.footer-brand-sub'), meta?.location);
  const footerCopyEl = document.getElementById('footer-copy');
  if (footerCopyEl) {
    const year = meta?.copyrightYear || '2026';
    const ownerName = owner?.name || 'Theo Alvarez';
    const location = meta?.location || 'Portland, Oregon';
    footerCopyEl.textContent = `© ${year} ${ownerName}. ${location}.`;
  }
}

function bootstrapPortfolio() {
  hydrateContentFromConfig(PORTFOLIO_CONFIG);

  const lanyardController = initLanyardPhysics({
    stageEl: document.getElementById('lanyard-stage'),
    cardEl: document.getElementById('lanyard-card'),
    strapOuterEl: document.getElementById('lanyard-strap-outer'),
    strapStripeEls: document.querySelectorAll('#lanyard-strap-stripes path'),
    flipBtn: document.getElementById('lanyard-flip-btn'),
    soundEngine
  });

  let heroRevealed = false;
  function revealHeroChoreography() {
    if (heroRevealed) {
      observeReveals(document);
      return;
    }
    heroRevealed = true;
    initScrollReveals(document);
    lanyardController?.nudge?.(0.18, -1.05);
  }

  initPreloader({
    onCurtainLift: revealHeroChoreography,
    onComplete: revealHeroChoreography
  });

  initNavScrollSpy({
    sections: Array.from(document.querySelectorAll('main > section[id]')),
    soundEngine
  });

  initTypewriter({
    element: document.getElementById('typewriter-role'),
    roles: PORTFOLIO_CONFIG.owner.roles
  });

  initVinylPlayer({
    container: document.getElementById('vinyl-player'),
    tracks: PORTFOLIO_CONFIG.vinylTracks,
    soundEngine
  });

  const detailController = initProjectDetail({
    projects: PORTFOLIO_CONFIG.projects,
    onClose: () => {},
    soundEngine
  });

  initShowcase({
    config: PORTFOLIO_CONFIG,
    onOpenProject: (slug, triggerEl) => {
      detailController.openBySlug(slug, triggerEl);
    },
    soundEngine
  });

  initContactAndGuestbook({
    config: PORTFOLIO_CONFIG,
    soundEngine
  });

  initScrollParallax();
  initCardTilt();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapPortfolio);
} else {
  bootstrapPortfolio();
}
