import { SEASON_IDS } from "@/seasons";

export const BASE_WALLPAPERS = [
  "aurora",
  "darkside",
  "graphite",
  "cobalt",
  "ember",
  "prism",
  "pearl",
] as const;

/**
 * Every value data-wallpaper can take: the base presets (shared with DaveOS)
 * plus the seasonal wallpapers (blog only). Seasons are not picked one by one:
 * the "seasonal" preference shows the one matching the date.
 */
export const WALLPAPERS = [...BASE_WALLPAPERS, ...SEASON_IDS] as const;

export type BaseWallpaper = (typeof BASE_WALLPAPERS)[number];
export type Wallpaper = (typeof WALLPAPERS)[number];
/** What the visitor chose: a wallpaper, or "seasonal" to follow the calendar. */
export type WallpaperPref = BaseWallpaper | "seasonal";
/** What the control center and the hero terminal offer. */
export const WALLPAPER_CHOICES: readonly WallpaperPref[] = ["seasonal", ...BASE_WALLPAPERS];
export type Theme = "dark" | "light";

export const SITE = {
  website: "https://monkeyproof.dev/",
  author: "Davide Maggi",
  profile: "https://github.com/DavideMaggi",
  avatar: {
    src: "/images/avatar.jpeg", // located in the public folder
    alt: "Portrait of Davide Maggi",
  },
  desc: "Software architecture, backend engineering, and technically accurate chaos — from a system architect who has broken enough things to start writing about them.",
  title: "MonkeyProof",
  ogImage: "monkeyproof-og.png", // located in the public folder
  postPerIndex: 6,
  postPerPage: 12,
  scheduledPostMargin: 15 * 60 * 1000, // 15 minutes
  showArchives: true,
  showGalleries: false,
  showGalleriesInIndex: false, // Show galleries in the general paginated list (only if showGalleries is true)
  // Banana Bootcamp: courses made of a landing article plus ordered lessons.
  // The code (examples, exercises, solutions) lives in a separate repo.
  bootcamp: {
    enabled: false, // turn on when the first course is published
    label: "Banana Bootcamp",
    repo: "https://github.com/davidemaggi/MonkeyProof.Bootcamp",
    branch: "main",
  },
  heroTerminalPrompt: {
    prefix: "~", // highlighted part on the left
    path: "/go-bananas", // central prompt text
    suffix: "$", // terminal symbol on the right
  },
  // The sibling "operating system" this blog runs inside.
  // Theme and wallpaper are handed over with ?theme=&wallpaper= in both directions.
  daveos: {
    url: "https://davidemaggi.dev/",
    label: "DaveOS",
  },
  appearance: {
    theme: "dark" as Theme,
    wallpaper: "aurora" as Wallpaper,
  },
  editPost: {
    enabled: false,
    text: "Edit this post",
    url: "https://github.com/davidemaggi/MonkeyProof/edit/main/",
  },
  // Self-hosted Umami (cookieless). Loaded only in production builds, only on `domains`.
  // Setup: docker/umami/README.md. Bump UPDATED in src/pages/privacy.astro when you turn it on.
  analytics: {
    enabled: true,
    scriptUrl: "https://stats.davidemaggi.dev/script.js",
    websiteId: "7084d7ae-ae46-4b84-bb99-386837a28835", // from Umami → Settings → Websites
    domains: ["monkeyproof.dev"],
  },
  dynamicOgImage: true,
  dir: "ltr", // "rtl" | "auto"
  lang: "en", // html lang code. Set this empty and default will be "en"
  timezone: "Europe/Rome", // Default global timezone (IANA format) https://en.wikipedia.org/wiki/List_of_tz_database_time_zones
  introAudio: {
    enabled: false, // show the lofi player in the menu bar and on the home page
    // src: path to file (relative to /public or absolute URL). Example: "/intro.mp3" or "https://example.com/stream"
    src: "https://fluxfm.streamabc.net/flx-chillhop-mp3-128-8581707",
    // src: "/audio/intro-web.mp3",
    isStream: true, // true for radio/live stream URLs
    label: "LOFI", // display label in player
    duration: 30, // duration in seconds (used for local files, ignored on streams)
  },
} as const;
