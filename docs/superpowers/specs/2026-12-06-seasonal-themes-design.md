# Seasonal themes — design

Date: 2026-12-06
Status: approved in conversation, pending spec review

## Goal

MonkeyProof gets special looks tied to the calendar: five seasonal themes and a
birthday touch. A seasonal theme activates by default the first time a visitor
arrives in a new period; visitors can still pick any wallpaper, and the choice
"Seasonal (auto)" follows the date by itself.

## Calendar

Dates use the visitor's local date. Ranges are inclusive.

| Id         | Theme     | Period                       |
| ---------- | --------- | ---------------------------- |
| `spring`   | Spring    | 20/03 – 20/06                |
| `summer`   | Summer    | 21/06 – 22/09                |
| `autumn`   | Autumn    | 23/09 – 20/12                |
| `xmas`     | Christmas | 21/12 – 06/01 (crosses year) |
| `winter`   | Winter    | 07/01 – 19/03                |
| `birthday` | Birthday  | 28/04 (overlay, see below)   |

The original request said winter runs "07/01 – 21/12"; that is a typo, winter
ends on 19/03 so the calendar has no gaps or overlaps.

## Model

Seasons are **wallpapers**, in the same family as the existing presets
(Aurora, Graphite, Cobalt, Ember, Prism, Pearl, Dark Side). Like Dark Side they
also take over the accent colors. Light/dark theme stays an independent axis.

The birthday is **not** a wallpaper: it is an overlay on top of whatever
wallpaper is active, on 28/04 only (Davide's birthday). No text banner.

## Units

### `src/seasons.ts` — single source of truth

- `SEASONS`: ids, labels, date ranges, DaveOS fallback, glyph path, logo and
  favicon paths.
- `seasonFor(date: Date): SeasonId` — pure.
- `periodKey(date: Date): string` — pure, e.g. `summer-2027`; for `xmas` the
  year is the year the period started (31/12/2026 and 03/01/2027 are both
  `xmas-2026`).
- `isBirthday(date: Date): boolean` — pure.
- Used by the boot script in `Layout.astro` (serialized via `define:vars`),
  `desktop.ts`, `MenuBar.astro`, and the home hero.

`WALLPAPERS` in `config.ts` gains the five season ids; `seasonal` is a new
_preference value_, not a wallpaper (it never appears in `data-wallpaper`).

### Preferences and activation (boot script + `desktop.ts`)

- `mp.wallpaper` may hold any wallpaper id or `seasonal`.
- `mp.period` holds the last period the visitor has seen.
- Before first paint:
  1. Compute the current period. If it differs from `mp.period` (or
     `mp.period` is missing), set `mp.wallpaper = seasonal` and store the new
     `mp.period`.
  2. Resolve: `seasonal` → `data-wallpaper = seasonFor(today)` and
     `data-seasonal = "true"`; anything else → that wallpaper.
  3. If the resolved wallpaper is a season, set `data-season = <id>`.
  4. On 28/04 set `data-birthday = "true"`.
- A visitor who never chose a wallpaper is therefore on `seasonal`.
- If the visitor then picks Cobalt, it sticks until the next period starts.
- A `?wallpaper=` handoff from DaveOS is applied as today, then the period rule
  still runs (first visit in a new period → seasonal).
- The same resolution runs on `astro:before-swap` for ClientRouter navigations.

### Control center (`MenuBar.astro`)

- New "Seasonal (auto)" swatch first in the row, showing the current season's
  colors; then the existing presets; then the five seasonal swatches.
- `aria-pressed` reflects the stored preference (`seasonal` presses the auto
  swatch, not the season it resolves to).

### Theme visuals (`global.css` + `Wallpaper.astro`)

Each season defines `--wp-*` blob colors and accent tokens (`--accent`,
`--accent-2`, `--accent-3`, `--accent-text`, `--link`), with light-theme
contrast overrides like `[data-theme="light"][data-wallpaper="darkside"]`.

| Season    | Palette                                                  | Decoration           |
| --------- | -------------------------------------------------------- | -------------------- |
| Spring    | cherry pink, fresh green, lilac, sky                     | falling petals       |
| Summer    | sea teal, sunset orange, coral, sand; accent = brand orange | fireflies         |
| Autumn    | amber, rust, burgundy, olive (distinct from Ember)       | falling leaves       |
| Christmas | fir green, red, gold, icy white                          | snow + twinkle lights |
| Winter    | ice blue, cyan, indigo, silver                           | gentle snow          |

Decorations are CSS-only layers inside `Wallpaper.astro`
(`.wallpaper__season`), shown via `[data-season]`. Disabled under
`prefers-reduced-motion: reduce` and in Focus mode. All decorative,
`aria-hidden`.

### Birthday overlay

On 28/04:

- Birthday logo in the hero, birthday favicon, 🎂 glyph in the menu bar
  (birthday wins over season, season wins over the default).
- A one-off confetti burst on arrival, once per year (`mp.birthday = <year>`),
  skipped under reduced motion. Small script, no dependency.

### Logo, favicon, menu bar glyph

Resolved from the active state: birthday → season → default.

- **Hero logo** (`index.astro`): all variants are rendered as `<Image>` and
  CSS shows the one matching `data-season` / `data-birthday`, so there is no
  flash and no client-side image swap. Seasonal and birthday variants use
  `loading="lazy"`, so hidden ones are never fetched; the default stays eager
  (it is the LCP image for most of the site's history), accepting one extra
  download while a season is active.
- **Favicon**: the boot script swaps `link[rel=icon]` hrefs to the variant.
  The PWA icon in the manifest stays the default.
- **Menu bar glyph**: `Monkey<glyph>Proof`. Banana by default; Noto emoji SVGs
  (same family as the current `banana.svg`, Apache-2.0) for the seasons:
  🌸 spring, ☀️ summer, 🍂 autumn, 🎄 christmas, ❄️ winter, 🎂 birthday.
  Rendered as stacked images toggled by CSS, like the hero logo.
  The other bananas on the site (404, offline page, list bullets) stay bananas.

### Default Open Graph image (`docker/nginx.conf`)

Crawlers don't run JS, so the default OG is chosen by nginx from the server
date. Layout keeps pointing to `/monkeyproof-og.png`; nginx maps the date
(`$time_iso8601`, server local time; the container's `TZ` is set to
`Europe/Rome`) to `/og/<season>.png`, `/og/birthday.png` on 28/04, with
`no-cache` so crawlers refetch. Dates are written by hand in the nginx `map`
with a comment pointing to `src/seasons.ts`. Posts with their own image are
unaffected. In dev/preview the plain default file is served.

### DaveOS handoff

Seasonal wallpapers exist only on the blog. When handing off to DaveOS, a
season maps to the closest preset: spring → prism, summer → aurora,
autumn → ember, christmas → darkside, winter → cobalt. The handoff from DaveOS
to the blog is unchanged.

## Assets

Davide provides (placeholders = current default assets until they arrive, so
the feature can ship before the art):

- 6 text-free logos, transparent background: 5 seasons + birthday →
  `src/assets/logo/seasons/<id>.png`. Favicons are derived from them.
- 6 OG images, 1200×630: 5 seasons + birthday → `public/og/<id>.png`.

Claude provides: palettes, decorations, the Noto glyph SVGs
(`public/glyphs/<id>.svg`), favicon derivation.

## Testing and preview

- Unit tests for `seasonFor`, `periodKey`, `isBirthday` on boundaries:
  19/03, 20/03, 20/06, 21/06, 22/09, 23/09, 20/12, 21/12, 31/12, 01/01, 06/01,
  07/01, 28/04, 29/04. Runner: `node --test` (no new dependency).
- Dev override: `?season=<id>` and `?date=YYYY-MM-DD` force the resolution
  (dev builds only), to preview each theme without touching the clock.
- Playwright check on a production build, with the date faked through
  Playwright's clock API (`page.clock`): first visit → seasonal; manual pick
  sticks; new period → seasonal again; birthday overlay on 2027-04-28.

## Out of scope

- Seasonal wallpapers in DaveOS.
- Seasonal PWA icon.
- Seasonal illustration backgrounds (images inside the wallpaper).
