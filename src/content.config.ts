import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

/** One file each. The name of the file is its section on the page, so others may link to it: don't change one. */
const notes = defineCollection({
  loader: glob({ pattern: "*.mdx", base: "src/content/notes" }),
  schema: z.object({
    title: z.string(),
    /** When it was first written, if we know. */
    date: z.date().optional(),
    updated: z.date().optional(),
  }),
});

export const collections = { notes };
