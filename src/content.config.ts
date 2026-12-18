import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";
import { SITE } from "@/config";

export const BLOG_PATH = "src/data/blog";
export const GALLERY_PATH = "src/data/galleries";
export const BOOTCAMP_PATH = "src/data/bootcamp";

const blog = defineCollection({
  loader: glob({ pattern: "**/[^_]*.{md,mdx}", base: `./${BLOG_PATH}` }),
  schema: ({ image }) =>
    z.object({
      author: z.string().default(SITE.author),
      pubDatetime: z.date(),
      modDatetime: z.date().optional().nullable(),
      title: z.string(),
      featured: z.boolean().optional(),
      draft: z.boolean().optional(),
      tags: z.array(z.string()).default(["others"]),
      mainImage: image().or(z.string()).optional(),
      mainImageAlt: z.string().optional(),
      mainImageCaption: z.string().optional(),
      mainImageCredit: z.string().optional(),
      // `ogImage` is a metadata fallback and should accept public-folder paths
      // like `/monkeyproof-og.png` or absolute remote URLs without being
      // resolved as a content asset import.
      ogImage: z.string().optional(),
      description: z.string(),
      canonicalURL: z.string().optional(),
      hideEditPost: z.boolean().optional(),
      timezone: z.string().optional(),
    }),
});

const galleries = defineCollection({
  loader: glob({ pattern: "**/index.{md,mdx}", base: `./${GALLERY_PATH}` }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDatetime: z.date(),
      draft: z.boolean().optional(),
      coverImage: image().optional(),
      tags: z.array(z.string()).default([]),
    }),
});

// Banana Bootcamp: one folder per course. `index.md` is the course landing
// article, every other file in the folder is a lesson, ordered by `order`.
// Folders starting with "_" are ignored (handy for templates).
const courses = defineCollection({
  loader: glob({ pattern: "[^_]*/index.{md,mdx}", base: `./${BOOTCAMP_PATH}` }),
  schema: ({ image }) =>
    z.object({
      author: z.string().default(SITE.author),
      pubDatetime: z.date(),
      modDatetime: z.date().optional().nullable(),
      title: z.string(),
      description: z.string(),
      draft: z.boolean().optional(),
      featured: z.boolean().optional(),
      tags: z.array(z.string()).default([]),
      level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
      // "ongoing" while lessons are still being published.
      status: z.enum(["ongoing", "complete"]).default("ongoing"),
      // Folder in the bootcamp repo. Defaults to the course folder name.
      repoPath: z.string().optional(),
      mainImage: image().or(z.string()).optional(),
      mainImageAlt: z.string().optional(),
      mainImageCaption: z.string().optional(),
      mainImageCredit: z.string().optional(),
      ogImage: z.string().optional(),
      canonicalURL: z.string().optional(),
      hideEditPost: z.boolean().optional(),
      timezone: z.string().optional(),
    }),
});

const lessons = defineCollection({
  loader: glob({
    pattern: ["[^_]*/[^_]*.{md,mdx}", "!*/index.{md,mdx}"],
    base: `./${BOOTCAMP_PATH}`,
  }),
  schema: ({ image }) =>
    z.object({
      author: z.string().default(SITE.author),
      pubDatetime: z.date(),
      modDatetime: z.date().optional().nullable(),
      title: z.string(),
      description: z.string(),
      // Position in the course: 1, 2, 3...
      order: z.number().int().positive(),
      draft: z.boolean().optional(),
      tags: z.array(z.string()).default([]),
      // Show the "code for this lesson" box. Turn off for theory-only lessons.
      code: z.boolean().default(true),
      // Folder in the bootcamp repo. Defaults to `<course repoPath>/<lesson file name>`.
      repoPath: z.string().optional(),
      mainImage: image().or(z.string()).optional(),
      mainImageAlt: z.string().optional(),
      mainImageCaption: z.string().optional(),
      mainImageCredit: z.string().optional(),
      ogImage: z.string().optional(),
      canonicalURL: z.string().optional(),
      hideEditPost: z.boolean().optional(),
      timezone: z.string().optional(),
    }),
});

export const collections = { blog, galleries, courses, lessons };
