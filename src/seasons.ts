/*
 * Seasonal themes calendar. Single source of truth for the boot script
 * (serialized into Layout.astro), the control center, and the hero logo.
 * Keep the nginx OG map in docker/nginx.conf in sync with SEASON_RANGES, and
 * DaveOS (davidemaggi.dev, src/desktop-shell/utils/seasons.ts) in sync with
 * SEASON_RANGES and BIRTHDAY.
 * No imports: unit tests load this file directly with Node.
 */
export const SEASON_IDS = ["spring", "summer", "autumn", "xmas", "winter"] as const;
export type SeasonId = (typeof SEASON_IDS)[number];

export const VARIANTS = [...SEASON_IDS, "birthday"] as const;
export type Variant = (typeof VARIANTS)[number];

/** Inclusive "MM-DD" ranges. A range with from > to wraps across New Year. */
export const SEASON_RANGES: { id: SeasonId; from: string; to: string }[] = [
  { id: "winter", from: "01-07", to: "03-19" },
  { id: "spring", from: "03-20", to: "06-20" },
  { id: "summer", from: "06-21", to: "09-22" },
  { id: "autumn", from: "09-23", to: "12-20" },
  { id: "xmas", from: "12-21", to: "01-06" },
];

export const BIRTHDAY = "04-28";

export const SEASONS: Record<SeasonId, { label: string; glyph: string }> = {
  spring: { label: "Spring", glyph: "/glyphs/spring.svg" },
  summer: { label: "Summer", glyph: "/glyphs/summer.svg" },
  autumn: { label: "Autumn", glyph: "/glyphs/autumn.svg" },
  xmas: { label: "Christmas", glyph: "/glyphs/xmas.svg" },
  winter: { label: "Winter", glyph: "/glyphs/winter.svg" },
};

export const BIRTHDAY_GLYPH = "/glyphs/birthday.svg";
