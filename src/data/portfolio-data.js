/**
 * ============================================================================
 * PORTFOLIO CONFIGURATION (Single Source of Truth)
 * ============================================================================
 * How to customize this portfolio without touching layout or application logic:
 * 1. Update `meta` and `owner` with your name, studio title, bio, and portrait.
 * 2. Replace `timeline`, `projects`, `toolkit`, `credentials`, and `recognition`.
 * 3. Swap SVG or image files in `assets/illustrations/` and update their paths.
 * 4. Update `socials` and `contact.email` with your real links before launch.
 */

export const PORTFOLIO_CONFIG = {
  meta: {
    siteTitle: "Theo Alvarez | Creative Technologist & Product Illustrator",
    description:
      "Interactive portfolio of Theo Alvarez: design systems, tactile web apps, and retro-inspired motion craft.",
    brandShort: "TA Studio",
    brandName: "Alvarez Studio",
    location: "Portland, Oregon",
    availability: "Open for Q2 studio collaborations",
    copyrightYear: "2026"
  },

  owner: {
    name: "Theo Alvarez",
    greeting: "Hello, I am Theo Alvarez",
    heroHeadline: "Crafted Interfaces With Analog Soul",
    roles: [
      "Creative Technologist",
      "Design Systems Engineer",
      "SVG & Motion Illustrator",
      "Frontend Prototyper"
    ],
    heroBio:
      "I design and build tactile web applications, accessible component libraries, and hand-tuned SVG motion from my studio in Portland. Every build pairs warm print-inspired illustration with fast, zero-bloat code.",
    passNumber: "STUDIO PASS #042",
    passRole: "Design + Code",
    passPortrait: "assets/illustrations/owner-badge-portrait.svg",
    passBackSpecs: [
      { label: "Base", value: "Portland, OR" },
      { label: "Focus", value: "Interactive Web & SVG" },
      { label: "Stack", value: "HTML, CSS, Vanilla ES, Canvas" },
      { label: "Status", value: "Accepting Select Projects" }
    ],
    aboutHeading: "Building Tactile Software That Feels Human",
    aboutParagraphs: [
      "Before writing component libraries for product teams, I spent six years screen-printing gig posters and setting lead type in small print shops. That background still shapes how I approach software: crisp ink edges, honest hierarchy, and controls that respond with physical weight.",
      "Today I partner with independent studios, civic organizations, and audio-tool makers to build design systems, interactive editorial atlases, and browser instruments that run smoothly on everyday hardware."
    ],
    aboutIllustration: "assets/illustrations/about-atelier-scene.svg"
  },

  ctas: {
    primaryHero: { label: "Browse Selected Work", target: "#work" },
    secondaryHero: { label: "Start a Conversation", target: "#contact" },
    aboutPrimary: { label: "Jump to Case Studies", target: "#work" },
    aboutSecondary: { label: "Send a Studio Note", target: "#contact" }
  },

  navigation: [
    { id: "home", label: "Home", href: "#home" },
    { id: "about", label: "About", href: "#about" },
    { id: "work", label: "Work", href: "#work" },
    { id: "contact", label: "Contact", href: "#contact" }
  ],

  timeline: {
    experience: [
      {
        period: "2023 - Present",
        role: "Principal Creative Technologist",
        org: "Alvarez Studio, Portland",
        summary:
          "Independent practice building component systems, illustrated web tools, and interactive prototypes for cultural and product teams."
      },
      {
        period: "2020 - 2023",
        role: "Senior Design Systems Engineer",
        org: "Cedar & Loom Software",
        summary:
          "Led token architecture, WCAG AA color auditing, and vanilla Web Component primitives shared across four web applications."
      },
      {
        period: "2018 - 2020",
        role: "Interactive Illustrator & Frontend Developer",
        org: "Northbank Press",
        summary:
          "Designed and coded responsive long-form editorial features, custom SVG data maps, and keyboard-accessible reading tools."
      }
    ],
    education: [
      {
        period: "2014 - 2018",
        degree: "B.S. in Interaction Design & Computing",
        school: "Pacific Northwest Institute of Design",
        summary:
          "Focused on typography, human-computer interaction, and browser graphics programming."
      },
      {
        period: "2017",
        degree: "Summer Certificate in Printmaking & Type",
        school: "Stumptown Letterpress Guild",
        summary:
          "Studied hand-set wood type, ink layering, and grid systems for poster and book composition."
      }
    ]
  },

  vinylTracks: [
    {
      id: "track-1",
      title: "Tape Echo 74",
      artist: "Studio Loop 01",
      durationSec: 24,
      bpm: 84,
      palette: "#F7C948",
      notes: [261.63, 329.63, 392.0, 493.88]
    },
    {
      id: "track-2",
      title: "Warm Rhodes Walk",
      artist: "Studio Loop 02",
      durationSec: 24,
      bpm: 92,
      palette: "#F28C38",
      notes: [293.66, 349.23, 440.0, 523.25]
    },
    {
      id: "track-3",
      title: "Late Night Press",
      artist: "Studio Loop 03",
      durationSec: 24,
      bpm: 78,
      palette: "#9E8CE0",
      notes: [220.0, 261.63, 329.63, 392.0]
    }
  ],

  projects: [
    {
      slug: "dialtone-grid-system",
      title: "Dialtone Grid System",
      category: "Design Systems",
      year: "2025",
      role: "Lead Design Systems Engineer",
      client: "Kestrel Audio Instruments",
      summary:
        "A tactile design token architecture and Web Component kit modeled after 1970s hardware synth faceplates, built for browser-based audio editors.",
      thumb: "assets/illustrations/project-thumb-1.svg",
      accentColor: "#F7C948",
      stack: ["Design Tokens", "Web Components", "CSS Custom Properties", "ARIA Slider Patterns"],
      liveUrl: "https://example.com/dialtone-grid-system",
      repoUrl: "https://github.com/example/dialtone-grid-system",
      caseStudy: {
        overview:
          "Kestrel Audio needed one unified UI kit to link their desktop companion app, documentation portal, and browser patch librarian without losing hardware warmth.",
        challenge:
          "Existing controls relied on tiny mouse-only rotary knobs with low contrast labels that failed keyboard navigation and mobile touch sizing.",
        craft:
          "I authored a three-tier CSS token pipeline, paired high-contrast warm paper panels with crisp ink borders, and built keyboard-operable rotary and stepped fader components supporting Arrow, PageUp, and Home/End keys.",
        outcome:
          "Product teams adopted one shared token sheet across three surfaces, cutting duplicate CSS rules and passing WCAG AA contrast audits across every control state.",
        palette: ["#1E1D1B", "#FAF5E8", "#F7C948", "#F28C38", "#6B4C9A"],
        highlights: [
          "42 documented tokens covering spacing, ink borders, and tactile shadows",
          "Keyboard-first rotary and fader controls with 44px minimum touch targets",
          "Zero external runtime dependencies across the core component bundle"
        ]
      }
    },
    {
      slug: "pacific-herbarium-atlas",
      title: "Pacific Herbarium Atlas",
      category: "Motion & SVG",
      year: "2024",
      role: "SVG Illustrator & Frontend Engineer",
      client: "Cascadia Field Press",
      summary:
        "An interactive botanical specimen atlas combining hand-drawn vector field plates, smooth SVG path reveals, and print-ready species cards.",
      thumb: "assets/illustrations/project-thumb-2.svg",
      accentColor: "#F28C38",
      stack: ["Custom SVG", "IntersectionObserver", "Vanilla ES Modules", "Print CSS"],
      liveUrl: "https://example.com/pacific-herbarium-atlas",
      repoUrl: "https://github.com/example/pacific-herbarium-atlas",
      caseStudy: {
        overview:
          "Cascadia Field Press wanted to publish their regional fern and wildflower archive online with the same care as their bound field guides.",
        challenge:
          "High-resolution raster scans stalled mobile connections, while static PDFs hid relationships between elevation zones and blooming seasons.",
        craft:
          "I illustrated 18 lightweight vector specimen plates, wired an accessible SVG pan-and-inspect loupe, and added reduced-motion fallbacks so animated path strokes render immediately when preferred.",
        outcome:
          "Readers can filter specimens by watershed or season, inspect leaf venation details at any zoom level, and print clean two-sided field cards directly from the browser.",
        palette: ["#1E1D1B", "#F5EFE2", "#F28C38", "#E85D4A", "#9E8CE0"],
        highlights: [
          "Vector specimen plates averaging under 18 KB each",
          "Dedicated @media print stylesheet for field-ready reference sheets",
          "Full keyboard focus navigation across map pins and specimen tabs"
        ]
      }
    },
    {
      slug: "cassette-deck-404",
      title: "Cassette Deck 404",
      category: "Interactive Web",
      year: "2024",
      role: "Creative Technologist",
      client: "Independent Studio Release",
      summary:
        "A playable browser four-track cassette loop instrument using procedural Web Audio synthesis, animated tape reels, and shareable pattern URLs.",
      thumb: "assets/illustrations/project-thumb-3.svg",
      accentColor: "#9E8CE0",
      stack: ["Web Audio API", "HTML5 Canvas", "URL Hash State", "CSS Keyframes"],
      liveUrl: "https://example.com/cassette-deck-404",
      repoUrl: "https://github.com/example/cassette-deck-404",
      caseStudy: {
        overview:
          "Built as a weekend studio experiment, Cassette Deck 404 turns a browser tab into a four-channel lo-fi sketchpad with physical transport buttons.",
        challenge:
          "Browser audio timing drifts under setInterval loops, and audio contexts cannot start without an explicit user gesture.",
        craft:
          "I implemented a look-ahead Web Audio scheduler tied to AudioContext.currentTime, synchronized dual SVG tape reels to playback state, and encoded loop patterns into the URL hash for instant sharing.",
        outcome:
          "Musicians and students can sketch four-bar chord loops with zero downloads, export pattern presets as JSON, and play via keyboard shortcuts.",
        palette: ["#1E1D1B", "#FAF5E8", "#9E8CE0", "#6B4C9A", "#F7C948"],
        highlights: [
          "Sample-accurate Web Audio look-ahead step scheduler",
          "Zero audio autoplay on page load; activates cleanly on user press",
          "Shareable loop presets serialized directly in the URL hash"
        ]
      }
    },
    {
      slug: "willamette-transit-kiosk",
      title: "Willamette Transit Kiosk",
      category: "Interactive Web",
      year: "2023",
      role: "Product Designer & UI Prototyper",
      client: "Metro Corridor Wayfinding Pilot",
      summary:
        "An accessible station route-finder and live transfer board designed for bright outdoor screens, gloved touch input, and screen-reader kiosks.",
      thumb: "assets/illustrations/project-thumb-4.svg",
      accentColor: "#E85D4A",
      stack: ["Semantic HTML", "High-Contrast UI", "Offline Service Worker", "Vanilla JS"],
      liveUrl: "https://example.com/willamette-transit-kiosk",
      repoUrl: "https://github.com/example/willamette-transit-kiosk",
      caseStudy: {
        overview:
          "City transit planners needed a fast, resilient wayfinding interface for neighborhood transfer hubs with unreliable cellular backhaul.",
        challenge:
          "Existing screens packed tiny route tables onto glossy blue backgrounds that washed out in afternoon glare and overwhelmed first-time riders.",
        craft:
          "I replaced nested menus with a direct station search, oversized 56px route badges, and color-plus-shape line identifiers readable under bright sun or monochrome color-vision filters.",
        outcome:
          "Field testing with local commuters confirmed faster transfer lookup and reliable offline fallback when station connectivity dropped.",
        palette: ["#1E1D1B", "#FAF5E8", "#E85D4A", "#F7C948", "#6B4C9A"],
        highlights: [
          "Color-plus-geometry line badges meeting strict outdoor glare contrast",
          "Offline-first schedule cache with honest stale-data timestamp banner",
          "Minimum 56px touch targets across all kiosk route buttons"
        ]
      }
    }
  ],

  toolkit: [
    {
      name: "Semantic HTML & ARIA",
      category: "Core Web",
      level: "Primary",
      note: "Landmark structure, keyboard focus management, and accessible dialogs.",
      iconSymbol: "< />"
    },
    {
      name: "CSS Architecture & Tokens",
      category: "Styling",
      level: "Primary",
      note: "Custom properties, fluid clamp scales, Grid, and reduced-motion rules.",
      iconSymbol: "CSS"
    },
    {
      name: "Vanilla ES6+ Modules",
      category: "Engineering",
      level: "Primary",
      note: "Zero-build modular state, DOM updates, and clean event delegation.",
      iconSymbol: "JS"
    },
    {
      name: "SVG Illustration & Motion",
      category: "Graphics",
      level: "Primary",
      note: "Hand-crafted vector scenes, Bezier physics, and path choreography.",
      iconSymbol: "SVG"
    },
    {
      name: "Web Audio Synthesis",
      category: "Interactive",
      level: "Specialty",
      note: "Procedural synth voices, low-pass filtering, and UI tactile chimes.",
      iconSymbol: "WAV"
    },
    {
      name: "WCAG AA Auditing",
      category: "Quality",
      level: "Primary",
      note: "Contrast verification, screen-reader landmarks, and focus-ring checks.",
      iconSymbol: "A11Y"
    },
    {
      name: "HTML5 Canvas & Physics",
      category: "Graphics",
      level: "Specialty",
      note: "Spring-pendulum motion, interactive particles, and frame-rate budgeting.",
      iconSymbol: "2D"
    },
    {
      name: "Design System Documentation",
      category: "Systems",
      level: "Primary",
      note: "Token tables, usage rules, and maintainable starter kits for teams.",
      iconSymbol: "GRID"
    },
    {
      name: "Figma & Vector Drafting",
      category: "Design",
      level: "Primary",
      note: "Component variants, print-inspired grids, and developer handoff specs.",
      iconSymbol: "FIG"
    },
    {
      name: "Git & Automated Browser QA",
      category: "Workflow",
      level: "Primary",
      note: "Responsive viewport checks, console hygiene, and static asset audits.",
      iconSymbol: "GIT"
    }
  ],

  credentials: [
    {
      title: "Certified Web Accessibility Specialist (WAS)",
      issuer: "International Association of Accessibility Professionals",
      year: "2024",
      focus: "Keyboard patterns, ARIA widgets, and contrast verification"
    },
    {
      title: "Design Systems Architecture Intensive",
      issuer: "Northwest Design Guild",
      year: "2023",
      focus: "Multi-brand design tokens, versioning, and governance"
    },
    {
      title: "Creative Coding & Web Audio Workshop",
      issuer: "Pacific Electronic Arts Lab",
      year: "2022",
      focus: "Real-time oscillator synthesis and interactive SVG timing"
    },
    {
      title: "Letterpress & Editorial Grid Studies",
      issuer: "Stumptown Letterpress Guild",
      year: "2019",
      focus: "Optical alignment, display serif pairing, and ink layering"
    }
  ],

  recognition: [
    {
      title: "Civic Design Showcase Selection",
      context: "Portland Open Design Week",
      year: "2024",
      note: "Featured for the Willamette Transit Kiosk high-contrast wayfinding prototype."
    },
    {
      title: "Indie Web Craft Pick",
      context: "Front-End Almanac Annual",
      year: "2024",
      note: "Highlighted for zero-dependency SVG specimen plates in Pacific Herbarium Atlas."
    },
    {
      title: "Open Audio Tooling Grant",
      context: "Cascadia Creative Tech Fund",
      year: "2023",
      note: "Supported browser-based synthesizer accessibility research for Cassette Deck 404."
    }
  ],

  socials: [
    {
      id: "github",
      label: "GitHub",
      handle: "@alvarez-studio",
      href: "https://github.com/example",
      badgeColor: "#F7C948"
    },
    {
      id: "codepen",
      label: "CodePen",
      handle: "@theoalvarez",
      href: "https://codepen.io/example",
      badgeColor: "#F28C38"
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      handle: "in/theo-alvarez",
      href: "https://linkedin.com/in/example",
      badgeColor: "#9E8CE0"
    },
    {
      id: "email",
      label: "Email",
      handle: "theo@alvarezstudio.example",
      href: "mailto:theo@alvarezstudio.example",
      badgeColor: "#E85D4A"
    }
  ],

  contact: {
    email: "theo@alvarezstudio.example",
    responseNote: "Replies within two studio days.",
    guestbookSeedNotes: [
      {
        id: "seed-1",
        author: "Maya Linnea (Sample Visitor)",
        message: "Tested the hanging pass and cassette loop on mobile, super crisp tactile feel.",
        createdAt: "2026-03-14",
        isSample: true
      },
      {
        id: "seed-2",
        author: "Devon Park (Sample Visitor)",
        message: "Clean token structure and great contrast across the cream paper cards.",
        createdAt: "2026-03-22",
        isSample: true
      }
    ]
  }
};

export default PORTFOLIO_CONFIG;
