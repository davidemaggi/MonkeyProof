/*
 * Hero logo variants. Drop text-free PNGs in src/assets/logo/seasons/<variant>.png
 * (see scripts/import-seasonal-art.sh); missing variants fall back to the default.
 */
import { existsSync } from "node:fs";
import type { ImageMetadata } from "astro";
import defaultLogo from "@/assets/logo/monkeyproof-logo.png";
import type { Variant } from "@/seasons";

const files = import.meta.glob<{ default: ImageMetadata }>("/src/assets/logo/seasons/*.png", {
  eager: true,
});

export const DEFAULT_LOGO = defaultLogo;

export const logoFor = (variant: Variant): ImageMetadata =>
  files[`/src/assets/logo/seasons/${variant}.png`]?.default ?? defaultLogo;

/** Filesystem path of the source PNG (build time only, for sharp). */
export const logoPath = (variant: Variant): string => {
  const path = `src/assets/logo/seasons/${variant}.png`;
  return existsSync(path) ? path : "src/assets/logo/monkeyproof-logo.png";
};
