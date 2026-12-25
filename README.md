# Alvarez Studio: Retro 70s Interactive Personal Portfolio

An interactive, zero-build personal portfolio web application built with semantic HTML5, modular CSS, self-hosted `.woff2` typography, original retro 70s SVG illustrations, and vanilla ES6+ JavaScript modules.

## Local Development & Canonical Serve Command

No Node.js build step or bundler is required. Serve the repository root over HTTP so ES modules and self-hosted fonts load cleanly:

```powershell
python -m http.server 4173 --bind 127.0.0.1 --directory "C:\Users\asus\Downloads\personal-portfolio"
```

Open `http://127.0.0.1:4173/` in your browser. Append `?skipIntro=1` to bypass the brief boot curtain during rapid visual checks.

## Verification

Run the automated headless Chrome browser verification suite:

```powershell
python "C:\Users\asus\Downloads\personal-portfolio\tests\verify_portfolio.py"
```

Pass `--screenshot-dir <path>` to save desktop and mobile evidence screenshots to a chosen directory.

## Customizing Content & Media

All copy, timeline history, projects, toolkit items, credentials, recognition, and contact links live in a single module:

1. **Edit `src/data/portfolio-data.js`**:
   - **`meta` & `owner`**: Replace the starter persona (`Theo Alvarez`), studio brand, headline, cycling roles, bio, and studio pass back-face specs.
   - **`timeline`**: Update `experience` and `education` entries.
   - **`vinylTracks`**: Adjust track titles, tempos (`bpm`), accent colors, and note frequencies (`notes` in Hz) for the Web Audio synth vinyl player.
   - **`projects`**: Update project slugs, categories (`"Interactive Web"`, `"Design Systems"`, `"Motion & SVG"`), tech stacks, links, and `caseStudy` narratives.
   - **`toolkit`, `credentials`, `recognition`**: Edit skills and background cards directly.
   - **`socials` & `contact`**: Swap `mailto:` and social URLs, and customize or clear `guestbookSeedNotes`.
2. **Swap Illustrations in `assets/illustrations/`**:
   - Replace `owner-badge-portrait.svg`, `about-atelier-scene.svg`, or `project-thumb-1.svg` through `project-thumb-4.svg` with your own artwork while keeping matching `viewBox` proportions or updating paths in `src/data/portfolio-data.js`.
3. **Self-Hosted Fonts (`assets/fonts/`)**:
   - `Fraunces`, `Shrikhand`, and `Plus Jakarta Sans` are served locally as `.woff2` files via `@font-face` rules in `src/styles/tokens.css`, avoiding external font CDN requests.

## UX & Animation Adaptation Mapping (`https://vt.tiktok.com/ZStJY3v58/`)

Interactive flows and motion choreography adapted from the TikTok portfolio reference into the retro 70s illustrated design language:

| Reference UX / Animation Pattern | Timestamp | Retro 70s Portfolio Adaptation |
|---|---|---|
| **1. Percentage Boot Preloader (`0% -> 100%`)** | `t=0.0s` | Fast (`~500ms`) charcoal studio curtain with live percentage counter, multi-stripe rainbow bar, and `"Skip Intro"` button. Dismisses synchronously under `prefers-reduced-motion: reduce` or `?skipIntro=1`. |
| **2. Floating Pill Navbar + Sliding Active Pill + Sound Toggle** | `t=4.8s` - `t=52.0s` | Sticky pill navbar (`Home`, `About`, `Work`, `Contact`) with animated active pill indicator driven by `IntersectionObserver`, scroll-progress rainbow ribbon, and a muted-by-default Web Audio UI SFX toggle (`aria-pressed`). Includes `scroll-margin-top: 96px` so section headings never sit under the navbar. |
| **3. Hero Role Typewriter + Interactive Hanging Lanyard Pass** | `t=4.8s`, `t=9.7s`, `t=52.0s` | Left column pairs chunky retro display type with a cycling role typewriter. Right column features a Studio Pass suspended from a 6-stripe SVG Bezier lanyard with 2D spring-pendulum physics, pointer drag-and-throw, `ArrowLeft`/`ArrowRight` keyboard sway, and 3D card flip. |
| **4. Split About + Timeline + Playable Music Widget** | `t=14.5s` - `t=24.2s` | Asymmetric split story with custom studio atelier artwork, two-column Experience and Education cards, and a paused-by-default **"Now Spinning" Retro Vinyl Player** powered by Web Audio API synthesis. |
| **5. Tabbed Showcase + Dedicated Case Study Dialog** | `t=29.0s` - `t=43.5s` | Keyboard-accessible `role="tablist"` (`Projects`, `Toolkit`, `Credentials`, `Recognition`) with category filter pills, live search, honest empty-filter state, and a hash-routed (`#project/<slug>`) Case Study modal with focus trap and Prev/Next navigation. |
| **6. Contact Form + Social Cards + Interactive Guestbook** | `t=48.3s` | Two-column Contact section pairing a validated message form and copy-email action with a `localStorage`-backed Studio Guestbook featuring clear `Sample Note` tags on starter entries and delete controls on visitor notes. |
