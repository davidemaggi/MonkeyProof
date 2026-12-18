import type { APIRoute } from "astro";
import { getCoursesWithLessons, getLessonSlugs, type Course, type Lesson } from "@/utils/bootcamp";
import { generateOgImage } from "@/utils/generateOgImages";
import { SITE } from "@/config";

export async function getStaticPaths() {
  if (!SITE.dynamicOgImage) return [];
  return (await getCoursesWithLessons()).flatMap(({ course, lessons }) =>
    lessons
      .filter(lesson => !lesson.data.mainImage && !lesson.data.ogImage)
      .map(lesson => ({ params: getLessonSlugs(lesson), props: { course, lesson } }))
  );
}

export const GET: APIRoute = async ({ props }) => {
  const { course, lesson } = props as { course: Course; lesson: Lesson };
  const { course: c, lesson: l } = getLessonSlugs(lesson);
  const buffer = await generateOgImage({
    path: `~/bootcamp/${c}/${l}.md`,
    title: lesson.data.title,
    footer: `${course.data.title} · lesson ${lesson.data.order}`,
  });
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "image/png" } });
};
