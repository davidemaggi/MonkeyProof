/**
 * Site chrome behaviour: preferences (theme, wallpaper, focus mode), the
 * control center, the menu bar clock, the cursor glow, and the DaveOS
 * hand-off.
 *
 * The initial attributes are set by src/scripts/appearance-boot.js (inlined in Layout.astro)
 * before first paint; this module only reacts to the user.
 */
import { SITE, WALLPAPERS, type Theme, type Wallpaper, type WallpaperPref } from "@/config";
import { SEASONS, type SeasonId } from "@/seasons";
import { maybeBirthdayConfetti } from "@/scripts/confetti";

declare global {
  interface Window {
    /* Exposed by src/scripts/appearance-boot.js (inlined in Layout.astro). */
    mpAppearance: { apply: (doc: Document) => void; today: () => Date };
  }
}

const root = document.documentElement;
const STORAGE = {
  theme: "mp.theme",
  wallpaper: "mp.wallpaper",
  focus: "mp.focus",
} as const;

const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: preferences live for this page only */
  }
};

export const currentTheme = () => (root.dataset.theme as Theme) ?? SITE.appearance.theme;
export const currentWallpaper = () =>
  (root.dataset.wallpaper as Wallpaper) ?? SITE.appearance.wallpaper;
/** What the visitor picked: a wallpaper, or "seasonal" (follows the calendar). */
export const currentPref = () => (root.dataset.wallpaperPref as WallpaperPref) ?? "seasonal";
/** Seasonal wallpapers exist only here: DaveOS gets the closest preset. */
export const daveosWallpaper = () => {
  const wallpaper = currentWallpaper();
  return SEASONS[wallpaper as SeasonId]?.daveos ?? wallpaper;
};

const syncThemeColor = () => {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue("--wp-base").trim();
};

const reflectControls = () => {
  const theme = currentTheme();
  const pref = currentPref();
  const focus = root.dataset.focus === "true";

  document.querySelectorAll<HTMLButtonElement>("[data-set-theme]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.setTheme === theme));
  });
  document.querySelectorAll<HTMLButtonElement>("[data-set-wallpaper]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.setWallpaper === pref));
  });
  document.querySelectorAll<HTMLElement>("[data-focus-toggle]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(focus));
  });
  syncThemeColor();
};

export const setTheme = (theme: Theme) => {
  root.dataset.theme = theme;
  store(STORAGE.theme, theme);
  reflectControls();
};

export const setWallpaper = (pref: WallpaperPref) => {
  if (pref !== "seasonal" && !WALLPAPERS.includes(pref)) return;
  store(STORAGE.wallpaper, pref);
  setViewDate(null);
  // Re-resolve through the boot script: season, birthday and favicon follow.
  window.mpAppearance.apply(document);
  reflectControls();
  tickClock();
};

const toggleFocus = () => {
  const next = root.dataset.focus !== "true";
  root.dataset.focus = String(next);
  store(STORAGE.focus, String(next));
  reflectControls();
};

/* ---------- Clock easter egg: preview the seasonal theme on another day ---------- */

const VIEW_DATE = "mp.date";
const isoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Stores (or clears) the picked day for this tab; today or empty clears it. */
const setViewDate = (value: string | null) => {
  try {
    if (value && value !== isoDate(window.mpAppearance.today())) {
      sessionStorage.setItem(VIEW_DATE, value);
    } else {
      sessionStorage.removeItem(VIEW_DATE);
    }
  } catch {
    /* storage unavailable: nothing to preview */
  }
};

const openDatePicker = (clock: HTMLElement) => {
  if (currentPref() !== "seasonal") return;
  const input = clock.querySelector<HTMLInputElement>("[data-clock-date]");
  if (!input) return;
  input.value = root.dataset.viewDate ?? isoDate(window.mpAppearance.today());
  try {
    input.showPicker();
  } catch {
    input.focus();
  }
};

document.addEventListener("change", event => {
  const input = (event.target as HTMLElement | null)?.closest<HTMLInputElement>("[data-clock-date]");
  if (!input || currentPref() !== "seasonal") return;
  setViewDate(input.value || null);
  window.mpAppearance.apply(document);
  reflectControls();
  tickClock();
  maybeBirthdayConfetti({ preview: Boolean(root.dataset.viewDate) });
});

/* ---------- Delegated clicks (survive view-transition swaps) ---------- */

document.addEventListener("click", event => {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  const themeBtn = target.closest<HTMLElement>("[data-set-theme]");
  if (themeBtn) {
    setTheme(themeBtn.dataset.setTheme as Theme);
    return;
  }

  const wallpaperBtn = target.closest<HTMLElement>("[data-set-wallpaper]");
  if (wallpaperBtn) {
    setWallpaper(wallpaperBtn.dataset.setWallpaper as WallpaperPref);
    return;
  }

  if (target.closest("[data-focus-toggle]")) {
    toggleFocus();
    return;
  }

  const clock = target.closest<HTMLElement>(".menubar__clock");
  if (clock) {
    openDatePicker(clock);
    return;
  }


  // Hand the current look over to DaveOS so the jump feels like one desktop.
  const daveos = target.closest<HTMLAnchorElement>("a[data-daveos]");
  if (daveos) {
    const url = new URL(daveos.href);
    url.searchParams.set("theme", currentTheme());
    url.searchParams.set("wallpaper", daveosWallpaper());
    daveos.href = url.toString();
  }
});

/* ---------- Menu bar clock ---------- */

let clockTimer = 0;
const tickClock = () => {
  const clock = document.querySelector<HTMLElement>("[data-clock]");
  if (!clock) return;
  const now = new Date();
  const [y, m, d] = (root.dataset.viewDate ?? "").split("-").map(Number);
  const shown = y ? new Date(y, m - 1, d) : now;
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(shown);
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  clock.textContent = `${day}  ${time}`;
};

/* ---------- Cursor glow on the wallpaper (fine pointers only) ---------- */

let glowFrame = 0;
const glowMedia = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
window.addEventListener(
  "pointermove",
  event => {
    if (!glowMedia.matches || glowFrame) return;
    glowFrame = requestAnimationFrame(() => {
      glowFrame = 0;
      const glow = document.querySelector<HTMLElement>(".wallpaper__glow");
      if (glow) glow.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
    });
  },
  { passive: true }
);

/* ---------- Menu bar gets denser once content scrolls under it ---------- */

const syncScrolled = () => {
  root.toggleAttribute("data-scrolled", window.scrollY > 8);
};
window.addEventListener("scroll", syncScrolled, { passive: true });

/* ---------- Page lifecycle ---------- */

const onPageLoad = () => {
  syncScrolled();
  reflectControls();
  tickClock();
  window.clearInterval(clockTimer);
  clockTimer = window.setInterval(tickClock, 20_000);

  // Close any open popover after navigating.
  document.querySelectorAll<HTMLElement>("[popover]").forEach(el => {
    try {
      el.hidePopover();
    } catch {
      /* not open */
    }
  });

  // A previewed birthday must not use up the real yearly burst.
  if (!root.dataset.viewDate) maybeBirthdayConfetti();
};

document.addEventListener("astro:page-load", onPageLoad);
