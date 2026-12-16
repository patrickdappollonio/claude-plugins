#!/usr/bin/env node
/**
 * Check the length of each skill's description and body.
 *
 * A body (every line after the closing --- of the frontmatter) of MAX_BODY_LINES
 * lines or more is an error and the exit code is 1, because the whole file loads
 * into context on every use.
 *
 * The frontmatter schema already fails a description over the 1024-character
 * hard cap. This script covers the range below that: a description over
 * WARN_AT characters gets a warning only, because a long description still
 * works and is sometimes justified.
 *
 * Usage: node scripts/lint-skill-descriptions.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WARN_AT = 600;
const TARGET = 500;
const MAX_BODY_LINES = 500;

const files = fs
  .globSync("plugins/*/skills/*/SKILL.md", { cwd: REPO })
  .sort();

if (files.length === 0) {
  console.log("error: no skill found; expected plugins/*/skills/*/SKILL.md files");
  process.exit(1);
}

let warned = 0;
let failed = 0;
for (const file of files) {
  const text = fs.readFileSync(path.join(REPO, file), "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---[^\S\n]*(?:\r?\n|$)/.exec(text);

  const body = match ? text.slice(match[0].length) : text;
  const bodyLines = body === "" ? 0 : body.replace(/\r?\n$/, "").split("\n").length;
  if (bodyLines >= MAX_BODY_LINES) {
    failed++;
    const message = `body is ${bodyLines} lines; keep it under ${MAX_BODY_LINES} and move detail into a companion file`;
    if (process.env.GITHUB_ACTIONS) {
      console.log(`::error file=${file},line=1,title=Skill body too long::${message}`);
    } else {
      console.log(`error: ${file}: ${message}`);
    }
  }

  const description = match ? parse(match[1])?.description : undefined;
  if (typeof description !== "string") continue;

  const length = [...description].length;
  if (length <= WARN_AT) continue;

  warned++;
  const message = `description is ${length} characters; aim for under ${TARGET} and keep only when to use the skill`;
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::warning file=${file},line=1,title=Long skill description::${message}`);
  } else {
    console.log(`warning: ${file}: ${message}`);
  }
}

console.log(
  warned === 0
    ? `ok: ${files.length} skill descriptions, none over ${WARN_AT} characters`
    : `${warned} of ${files.length} skill descriptions are over ${WARN_AT} characters (warning only)`,
);

if (failed > 0) {
  console.log(`${failed} of ${files.length} skill bodies are ${MAX_BODY_LINES} lines or more`);
}
process.exit(failed === 0 ? 0 : 1);
