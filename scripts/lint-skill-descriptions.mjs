#!/usr/bin/env node
/**
 * Check each skill's description and body against length and character limits.
 *
 * A body (every line after the closing --- of the frontmatter) of MAX_BODY_LINES
 * lines or more is an error because the whole file loads into context on every
 * use. A description over MAX_DESCRIPTION characters or containing angle
 * brackets (< or >) is also an error, because claude.ai rejects XML tags and
 * strips angle brackets in skill descriptions.
 *
 * Usage: node scripts/lint-skill-descriptions.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_DESCRIPTION = 500;
const MAX_BODY_LINES = 500;

const files = fs
  .globSync("plugins/*/skills/*/SKILL.md", { cwd: REPO })
  .sort();

if (files.length === 0) {
  console.log("error: no skill found; expected plugins/*/skills/*/SKILL.md files");
  process.exit(1);
}

let failed = 0;
const reportError = (file, title, message) => {
  failed++;
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::error file=${file},line=1,title=${title}::${message}`);
  } else {
    console.log(`error: ${file}: ${message}`);
  }
};

for (const file of files) {
  const text = fs.readFileSync(path.join(REPO, file), "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---[^\S\n]*(?:\r?\n|$)/.exec(text);

  const body = match ? text.slice(match[0].length) : text;
  const bodyLines = body === "" ? 0 : body.replace(/\r?\n$/, "").split("\n").length;
  if (bodyLines >= MAX_BODY_LINES) {
    reportError(
      file,
      "Skill body too long",
      `body is ${bodyLines} lines; keep it under ${MAX_BODY_LINES} and move detail into a companion file`,
    );
  }

  const description = match ? parse(match[1])?.description : undefined;
  if (typeof description !== "string") continue;

  const length = [...description].length;
  if (length > MAX_DESCRIPTION) {
    reportError(
      file,
      "Skill description too long",
      `description is ${length} characters; keep it at ${MAX_DESCRIPTION} or fewer and keep only when to use the skill`,
    );
  }

  if (/[<>]/.test(description)) {
    reportError(
      file,
      "Skill description contains angle brackets",
      "description contains angle brackets (< or >); remove XML tags and angle brackets",
    );
  }
}

if (failed === 0) {
  console.log(
    `ok: ${files.length} skills, descriptions within ${MAX_DESCRIPTION} characters with no angle brackets, bodies under ${MAX_BODY_LINES} lines`,
  );
} else {
  console.log(`${failed} error${failed === 1 ? "" : "s"} found across ${files.length} skills`);
}
process.exit(failed === 0 ? 0 : 1);
