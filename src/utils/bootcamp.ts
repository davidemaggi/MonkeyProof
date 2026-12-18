import { getCollection, type CollectionEntry } from "astro:content";
import { SITE } from "@/config";
import postFilter from "./postFilter";

export type Course = CollectionEntry<"courses">;
export type Lesson = CollectionEntry<"lessons">;

export const BOOTCAMP_BASE = "/bootcamp";

const normalize = (id: string) => id.replace(/\\/g, "/");

/** "go-from-zero/index" → "go-from-zero" */
export const getCourseSlug = (course: Pick<Course, "id">) =>
  normalize(course.id).replace(/\/index(?:\.(?:md|mdx))?$/, "");

/** "go-from-zero/02-types" → { course: "go-from-zero", lesson: "02-types" } */
export const getLessonSlugs = (lesson: Pick<Lesson, "id">) => {
  const [course, ...rest] = normalize(lesson.id).split("/");
  return { course, lesson: rest.join("/") };
};

export const getCoursePath = (course: Pick<Course, "id">) => `${BOOTCAMP_BASE}/${getCourseSlug(course)}/`;

export const getLessonPath = (lesson: Pick<Lesson, "id">) => {
  const { course, lesson: slug } = getLessonSlugs(lesson);
  return `${BOOTCAMP_BASE}/${course}/${slug}/`;
};

const repoTree = (path: string) =>
  `${SITE.bootcamp.repo.replace(/\/$/, "")}/tree/${SITE.bootcamp.branch}/${path.replace(/^\/|\/$/g, "")}`;

export const getCourseRepoUrl = (course: Course) => repoTree(course.data.repoPath ?? getCourseSlug(course));

export const getLessonRepoUrl = (lesson: Lesson, course: Course) => {
  if (lesson.data.repoPath) return repoTree(lesson.data.repoPath);
  const coursePath = course.data.repoPath ?? getCourseSlug(course);
  return repoTree(`${coursePath}/${getLessonSlugs(lesson).lesson}`);
};

const byOrder = (a: Lesson, b: Lesson) => a.data.order - b.data.order || a.id.localeCompare(b.id);

/** Published courses (drafts and scheduled ones only in dev), newest first. */
export const getCourses = async () => {
  if (!SITE.bootcamp.enabled && !import.meta.env.DEV) return [];
  const courses = await getCollection("courses", postFilter);
  return courses.sort((a, b) => b.data.pubDatetime.getTime() - a.data.pubDatetime.getTime());
};

/**
 * Every course with its lessons. `lessons` are the published ones in order,
 * `upcoming` counts the lessons already written but not out yet.
 */
export const getCoursesWithLessons = async () => {
  const [courses, allLessons] = await Promise.all([getCourses(), getCollection("lessons")]);
  return courses.map(course => {
    const slug = getCourseSlug(course);
    const mine = allLessons.filter(l => getLessonSlugs(l).course === slug).sort(byOrder);
    const lessons = mine.filter(postFilter);
    return { course, slug, lessons, upcoming: mine.length - lessons.length };
  });
};

/** Published lessons of published courses, newest first (for RSS and tags). */
export const getPublishedLessons = async () =>
  (await getCoursesWithLessons())
    .flatMap(({ lessons }) => lessons)
    .sort((a, b) => b.data.pubDatetime.getTime() - a.data.pubDatetime.getTime());

/** A lesson counts as "new" in listings for this many days after it comes out. */
export const NEW_LESSON_DAYS = 14;

const newestLesson = (lessons: Lesson[]) =>
  lessons.reduce<Lesson | undefined>(
    (newest, l) => (!newest || l.data.pubDatetime > newest.data.pubDatetime ? l : newest),
    undefined
  );

/**
 * Courses as they appear in the post list: each one is dated by its newest
 * lesson (through `modDatetime`, which the list sorts on), so a new lesson
 * brings the course landing back to the top.
 */
export const getCoursesForPostList = async (): Promise<Course[]> =>
  (await getCoursesWithLessons()).map(({ course, lessons }) => {
    const latest = newestLesson(lessons);
    const own = course.data.modDatetime ?? course.data.pubDatetime;
    if (!latest || latest.data.pubDatetime <= own) return course;
    return { ...course, data: { ...course.data, modDatetime: latest.data.pubDatetime } };
  });

/** Newest published lesson of a course, and whether it is still "new". */
export const getLatestLesson = async (course: Pick<Course, "id">) => {
  const slug = getCourseSlug(course);
  const entry = (await getCoursesWithLessons()).find(c => c.slug === slug);
  const lesson = entry && newestLesson(entry.lessons);
  if (!entry || !lesson) return null;
  const ageDays = (Date.now() - lesson.data.pubDatetime.getTime()) / 86_400_000;
  return { lesson, count: entry.lessons.length, isNew: ageDays <= NEW_LESSON_DAYS };
};
