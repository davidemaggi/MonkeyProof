import type { APIRoute } from "astro";
import { getCoursesWithLessons, type Course } from "@/utils/bootcamp";
import { generateOgImage } from "@/utils/generateOgImages";
import { SITE } from "@/config";

export async function getStaticPaths() {
  if (!SITE.dynamicOgImage) return [];
  return (await getCoursesWithLessons())
    .filter(({ course }) => !course.data.mainImage && !course.data.ogImage)
    .map(({ course, slug }) => ({ params: { course: slug }, props: { course, slug } }));
}

export const GET: APIRoute = async ({ props }) => {
  const { course, slug } = props as { course: Course; slug: string };
  const buffer = await generateOgImage({
    path: `~/bootcamp/${slug}`,
    title: course.data.title,
    footer: `${SITE.bootcamp.label} · by ${course.data.author}`,
  });
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "image/png" } });
};
