import type { APIRoute, GetStaticPaths } from "astro";
import sharp from "sharp";
import { VARIANTS, type Variant } from "@/seasons";
import { logoPath } from "@/utils/seasonalLogos";

export const getStaticPaths: GetStaticPaths = () =>
  VARIANTS.map(variant => ({ params: { variant } }));

/* 64px tab icons for each seasonal variant, rebuilt from the logo PNGs. */
export const GET: APIRoute = async ({ params }) => {
  const png = await sharp(logoPath(params.variant as Variant))
    .resize(64, 64, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
