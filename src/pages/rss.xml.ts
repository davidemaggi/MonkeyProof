import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getEntryPath } from "@/utils/contentEntry";
import getSortedPosts from "@/utils/getSortedPosts";
import { getCourses, getPublishedLessons } from "@/utils/bootcamp";
import { SITE } from "@/config";

export async function GET() {
  const site = import.meta.env.SITE ?? SITE.website;

  const [blogPosts, galleryPosts, courses, lessons] = await Promise.all([
    getCollection("blog"),
    SITE.showGalleries && SITE.showGalleriesInIndex
      ? getCollection("galleries")
      : Promise.resolve([]),
    getCourses(),
    getPublishedLessons(),
  ]);
  const sortedPosts = getSortedPosts([...blogPosts, ...galleryPosts, ...courses, ...lessons]);
  return rss({
    title: SITE.title,
    description: SITE.desc,
    site,
    items: sortedPosts.map(entry => ({
      link: getEntryPath(entry),
      title: entry.data.title,
      description: entry.data.description,
      pubDate: new Date(
        "modDatetime" in entry.data && entry.data.modDatetime
          ? entry.data.modDatetime
          : entry.data.pubDatetime
      ),
    })),
  });
}
