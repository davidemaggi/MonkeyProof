---
title: "I Made My Blog Change Seasons (and Nginx Reads the Calendar)"
description: "How MonkeyProof switches theme with the seasons on a fully static Astro site: one TypeScript calendar, an inline boot script that runs before first paint, localStorage rules that respect manual choices, and an nginx map that picks the right Open Graph image by date."
pubDatetime: 2026-12-25T06:00:00Z
tags:
  - astro
  - nginx
  - javascript
featured: false
draft: false
mainImage: ../../assets/images/my-blog-changes-seasons.webp
mainImageAlt: "A monkey in a Santa hat flips a wall calendar open at DEC 25, next to a small green server robot labelled nginx reading a pocket calendar, in front of a window showing the four seasons."
mainImageCaption: "The only web server in the building that knows when to put up the tree."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

MonkeyProof now dresses up for the season: spring, summer, autumn, Christmas, winter, plus a birthday variant. The site is fully static, so there's no server deciding anything per request. The calendar lives in one TypeScript file. A tiny inline script in `<head>` reads it, picks the theme before the first paint (no flash of the wrong season), and remembers whether you chose a wallpaper yourself, so it doesn't overrule you. The only thing that can't run in the browser is the social preview image, because crawlers don't execute JavaScript. That one is picked by nginx, with a `map` on the server's date. Yes, nginx now knows when Christmas is.

---

## Why Would Anyone Do This

Fair question. The honest answer: the blog shares its look with [davidemaggi.dev](https://davidemaggi.dev), my desktop-in-the-browser, and once you have wallpapers, a menu bar and a clock, it feels wrong that it's always the same day. Also I had a monkey logo, and a monkey logo with a Santa hat is objectively better than a monkey logo without one. Science.

The less scientific answer: I like easter eggs. The kind of thing nobody asked for, most people never find, and the few who do get a small "wait, what?" moment. The home page already has one (that `~/go-bananas $` prompt is not a decoration, click it and type `help`). Seasons felt like the natural next one: a site that quietly notices it's December is an easter egg that finds *you*.

<figure>
  <img
    src="/images/seasonal-logos-strip.webp"
    alt="Five round MonkeyProof logos in a row: the monkey in sunglasses wearing a straw hat and green scarf among cherry blossoms, a straw hat and Hawaiian shirt by the sea, a straw hat and striped scarf among falling leaves, a Santa hat and red snowflake scarf, and a blue wool beanie in the snow. A banana sits at the bottom of every logo."
  />
  <figcaption>Spring, summer, autumn, Christmas, winter. Same monkey, same sunglasses, very different wardrobe budget.</figcaption>
</figure>

The constraint that made it interesting: MonkeyProof is a static Astro site served by nginx from a Docker image. No SSR, no edge functions, no database. Whatever decides "it's autumn" has to run either in the browser or in nginx config. Both turned out to be enough.

---

## One Calendar to Rule Them All

Everything starts from a single file, `src/seasons.ts`:

```ts file=src/seasons.ts
export const SEASON_IDS = ["spring", "summer", "autumn", "xmas", "winter"] as const;

/** Inclusive "MM-DD" ranges. A range with from > to wraps across New Year. */
export const SEASON_RANGES: { id: SeasonId; from: string; to: string }[] = [
  { id: "winter", from: "01-07", to: "03-19" },
  { id: "spring", from: "03-20", to: "06-20" },
  { id: "summer", from: "06-21", to: "09-22" },
  { id: "autumn", from: "09-23", to: "12-20" },
  { id: "xmas", from: "12-21", to: "01-06" },
];

export const BIRTHDAY = "04-28";
```

Two decisions hide in there.

First, dates are `"MM-DD"` strings, not `Date` objects. Zero-padded month-day strings sort correctly as plain strings, so "is today in this range?" becomes a string comparison. No timezone math, no date library, no 40 KB dependency to answer "is it December yet".

Second, Christmas crosses New Year. The `xmas` range goes from `12-21` to `01-06` (Epiphany, because I'm Italian and the season isn't over until the Befana says so). A range where `from > to` wraps around:

```js file=src/scripts/appearance-boot.js
function inRange(md, range) {
  return range.from <= range.to
    ? md >= range.from && md <= range.to
    : md >= range.from || md <= range.to;
}
```

That `||` is the entire New Year bug, fixed in one character. The file has no imports, which matters later: the unit tests load it straight into Node.

---

## Beating the Flash

The classic problem with client-side theming is the flash: the page renders with the default look, then JavaScript wakes up and repaints it. For a dark/light toggle it's annoying. For a full wallpaper and palette swap, it's a strobe light.

The fix is old and boring, which is how I like my fixes: an inline, render-blocking script in `<head>`, before any content. It sets a few `data-*` attributes on `<html>` and CSS does the rest.

In Astro, the boot script lives in its own file and gets inlined at build time with a `?raw` import, together with the calendar serialized as JSON:

```astro file=src/layouts/Layout.astro
---
import { SEASON_IDS, SEASON_RANGES, BIRTHDAY } from "@/seasons";
import appearanceBootScript from "@/scripts/appearance-boot.js?raw";

const appearanceBoot = {
  wallpapers: BASE_WALLPAPERS,
  seasonIds: SEASON_IDS,
  seasons: SEASON_RANGES,
  birthday: BIRTHDAY,
  dev: import.meta.env.DEV,
};
const appearanceBootCode = `globalThis.__mpBoot = ${JSON.stringify(appearanceBoot)};\n${appearanceBootScript}`;
---

<script is:inline set:html={appearanceBootCode} />
```

So the calendar has one source of truth in TypeScript, and the browser gets a copy baked into every page. Change a date, rebuild, done.

The script then writes something like this on `<html>`:

```html
<html data-wallpaper="xmas" data-season="xmas" data-wallpaper-pref="seasonal">
```

and the seasonal CSS hangs off those attributes: palette, wallpaper gradients, logo, favicon. There's one more catch with Astro's `ClientRouter`: on a client-side navigation, the new page arrives without the attributes. The script listens for `astro:before-swap` and applies the theme to the *incoming* document before it's swapped in, so navigating doesn't flash either.

---

## Respecting the Human

The trickiest part wasn't dates. It was manners.

The site has a wallpaper picker. If you pick "cobalt" because you hate pink, and three days later spring starts, should the site switch you to the spring theme? My answer: not in the middle of a season, you made a choice. But when a *new* season starts, yes, show it once, because otherwise most people would never see it.

That logic fits in one function, which is the part I'm proudest of (low bar, I know):

```js file=src/scripts/appearance-boot.js
function resolve(pref, period, storedPeriod, date, forcedSeason, viewDate) {
  var known = pref === "seasonal" || cfg.wallpapers.indexOf(pref) !== -1;
  var nextPref = storedPeriod !== period || !known ? "seasonal" : pref;
  var seasonal = nextPref === "seasonal";
  var shown = seasonal && viewDate ? viewDate : date;
  var wallpaper = seasonal ? forcedSeason || seasonFor(shown) : nextPref;
  return {
    pref: nextPref,
    wallpaper: wallpaper,
    season: isSeason(wallpaper) ? wallpaper : null,
    birthday: isBirthday(shown),
  };
}
```

The `period` is a key like `"autumn-2026"`, stored in `localStorage`. If the stored period differs from today's, a new season started since your last visit, and you get the seasonal theme again. If the stored preference is something the site doesn't know anymore (an old wallpaper I removed, or garbage), you also fall back to seasonal, instead of a broken page.

One detail took me longer than I'd like to admit: the period key for Christmas. January 3rd 2027 is still part of the Christmas that started in December 2026. If the key were `"xmas-2027"`, everyone would get "a new season!" on January 1st, in the middle of the same one. So the year is the year the period *started*:

```js file=src/scripts/appearance-boot.js
function periodKey(date) {
  var range = rangeFor(date);
  var year = date.getFullYear();
  if (range.from > range.to && mmdd(date) <= range.to) year -= 1;
  return range.id + "-" + year;
}
```

And because `resolve` is a pure function with no DOM, it's easy to test. The tests load the script into a `node:vm` context and hammer every boundary (March 19th vs 20th, December 31st vs January 1st, January 6th vs 7th, the birthday). Running them is `npm test`, no browser, no Playwright. It's twelve tests for a theme switcher, which is either diligence or a cry for help.

And yes, the seasons have their own easter egg. Hard-coded test dates are fine for `npm test`, but I wanted to see Christmas in July without opening the dev tools. So the clock in the menu bar isn't only a clock: while you're following the seasons, click it and a calendar opens. Pick any day and the site dresses up for that date, for this tab only. Try April 28th. You're welcome.

---

## The Part JavaScript Can't Do: Social Cards

Everything so far happens in the browser, which is great right up until someone shares a link. Picture the Christmas theme in all its glory, and the LinkedIn preview showing... the regular image. Because crawlers that build link previews fetch your HTML and your `og:image`, and they don't run your JavaScript. The seasonal theme simply doesn't exist for them.

Posts with their own image are fine. The problem is the default Open Graph image used by the home page and the other pages. I wanted it seasonal too, without rebuilding the site on every season change.

The server is nginx, and nginx has a variable with the current time, `$time_iso8601`. Two `map` blocks turn it into a season:

```nginx file=docker/nginx.conf
# Keep in sync with SEASON_RANGES in src/seasons.ts.
map $time_iso8601 $mp_mmdd {
  "~^\d{4}-(?<md>\d{2}-\d{2})" $md;
}

map $mp_mmdd $mp_og_variant {
  default                         spring;
  "04-28"                         birthday;
  "~^12-(2[1-9]|3[01])$"          xmas;
  "~^01-0[1-6]$"                  xmas;
  "~^01-(0[7-9]|[1-3][0-9])$"     winter;
  "~^02-"                         winter;
  "~^03-(0[1-9]|1[0-9])$"         winter;
  "~^03-(2[0-9]|3[01])$"          spring;
  "~^0[45]-"                      spring;
  "~^06-(0[1-9]|1[0-9]|20)$"      spring;
  "~^06-(2[1-9]|30)$"             summer;
  "~^0[78]-"                      summer;
  "~^09-(0[1-9]|1[0-9]|2[0-2])$"  summer;
  "~^09-(2[3-9]|30)$"             autumn;
  "~^1[01]-"                      autumn;
  "~^12-(0[1-9]|1[0-9]|20)$"      autumn;
}
```

Then the default image URL serves a different file depending on the variant:

```nginx file=docker/nginx.conf
location = /monkeyproof-og.png {
  add_header Cache-Control "no-cache, must-revalidate";
  try_files /og/$mp_og_variant.png /monkeyproof-og.png =404;
}
```

Same URL in the HTML all year, different picture behind it. If a seasonal file is missing, `try_files` falls back to the plain one.

A few things I learned the hard way:

- **`$time_iso8601` is local time.** The container runs with `TZ=Europe/Rome`, otherwise Christmas would start at 1 AM for my readers. Okay, nobody would notice. I would notice.
- **Regex ranges for dates are ugly.** `"~^09-(2[3-9]|30)$"` means "September 23rd to 30th". It works, it's fast, and I'll never pretend it's readable. The comment pointing back to `seasons.ts` is mandatory, because these two must agree and nothing checks that automatically.
- **Order matters in a `map` with regexes.** nginx checks exact strings first, then regexes in order. That's why `"04-28"` (exact) beats the spring regex for the birthday.
- **Crawlers cache aggressively.** `no-cache` helps for fresh fetches, but platforms keep their own copy of your preview for a while. The seasonal image shows up for new shares, not retroactively on old ones.

---

## Lessons Learned

- Keep the calendar in one place and generate everything else from it. The one copy I couldn't generate (the nginx map) is the one I'm most likely to break.
- `"MM-DD"` strings are a perfectly good date type when you only care about the calendar, not about instants. String comparison is the cheapest date library there is.
- Anything that wraps around New Year needs its own tests. Every seasonal bug I had was on December 31st or January 1st.
- For no-flash theming on a static site, an inline script in `<head>` plus `data-*` attributes is still the answer. With client-side routing, remember the page swap too.
- Automatic is nice, but respect manual choices. Show the new season once, then get out of the way.
- Crawlers don't run JavaScript. Anything that must be visible in a link preview has to be decided on the server, even on a "static" site.

---

## Conclusion

The whole feature is a TypeScript file, a 200-line classic script, some CSS, and two nginx maps. No server-side rendering, no cron jobs, no rebuild when the season changes: the static files already contain every season, and the visitor's clock (or nginx's clock, for crawlers) picks one.

Next experiment: making the nginx map generated from `seasons.ts` at build time, so there's truly one source of truth. It's the kind of fix I'll do right after it breaks for the first time.

---

## Further Reading

- [nginx `map` module](https://nginx.org/en/docs/http/ngx_http_map_module.html)
- [nginx embedded variables (`$time_iso8601`)](https://nginx.org/en/docs/http/ngx_http_core_module.html#variables)
- [Astro: view transitions and lifecycle events](https://docs.astro.build/en/guides/view-transitions/#lifecycle-events)
- [The Open Graph protocol](https://ogp.me/)

## Practical Next Steps

1. If your site has a theme toggle, check whether it flashes on hard reload and on client-side navigation. Fix both.
2. Pull theme logic out of the DOM code into a pure function you can test in Node.
3. Share one of your pages on a platform with link previews and look at what the crawler sees, not what your browser sees.
