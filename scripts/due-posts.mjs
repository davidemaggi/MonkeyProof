#!/usr/bin/env node
/*
 * Lists the posts that became public in the last WINDOW_HOURS (default 26):
 * not drafts, pubDatetime between now - window and now + 15 minutes (the
 * same margin as SITE.scheduledPostMargin). Used by the scheduled publish
 * workflow to decide whether the site needs a rebuild.
 *
 * Writes "due=true|false" to $GITHUB_OUTPUT when it is set.
 */
import { readdirSync, readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "src/data/blog";
const MARGIN_MS = 15 * 60 * 1000;
const windowMs = Number(process.env.WINDOW_HOURS ?? 26) * 60 * 60 * 1000;
const now = Date.now();

const due = [];
for (const file of readdirSync(DIR).filter(f => /\.mdx?$/.test(f))) {
  const text = readFileSync(join(DIR, file), "utf8");
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
  if (/^draft:\s*true\s*$/m.test(front)) continue;
  const raw = /^pubDatetime:\s*["']?([^"'\n]+)["']?\s*$/m.exec(front)?.[1];
  const time = raw ? Date.parse(raw) : NaN;
  if (Number.isNaN(time)) continue;
  if (time <= now + MARGIN_MS && time > now - windowMs) due.push(`${raw}  ${file}`);
}

console.log(due.length ? `Posts due:\n${due.join("\n")}` : "No posts due.");
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `due=${due.length > 0}\n`);
}
