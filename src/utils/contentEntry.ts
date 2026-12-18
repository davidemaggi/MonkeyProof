import type { CollectionEntry } from "astro:content";
import { getPath } from "./getPath";
import { getCoursePath, getLessonPath } from "./bootcamp";

export type ContentEntry =
  | CollectionEntry<"blog">
  | CollectionEntry<"galleries">
  | CollectionEntry<"courses">
  | CollectionEntry<"lessons">;

export const getGallerySlug = (id: string) => id.replace(/\/index(?:\.(?:md|mdx))?$/, "");

export const getEntryPath = (
  entry: Pick<ContentEntry, "collection" | "id" | "filePath">
) => {
  switch (entry.collection) {
    case "galleries":
      return `/galleries/${getGallerySlug(entry.id)}`;
    case "courses":
      return getCoursePath(entry);
    case "lessons":
      return getLessonPath(entry);
    default:
      return getPath(entry.id, entry.filePath);
  }
};

export const getEntryPublishedMs = (entry: ContentEntry) => {
  const modDatetime = "modDatetime" in entry.data ? entry.data.modDatetime : null;
  return new Date(modDatetime ?? entry.data.pubDatetime).getTime();
};
