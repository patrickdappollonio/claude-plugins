#!/usr/bin/env node
/**
 * Fail when the plugin lists drift apart.
 *
 * The Claude Code and Codex marketplaces must list the same plugins in the
 * same order, except the Claude-only `all` bundle. The bundle's dependencies
 * must name every other Claude Code plugin, so a new plugin cannot be left out
 * of "install everything". Each plugin's two manifests must carry the same
 * name, version, description, author, homepage, license, and keywords; the
 * order of keywords and of author keys does not matter. A file that is not
 * valid JSON is reported by path and the checks that do not need it still run.
 *
 * Usage: node scripts/check-marketplaces.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLE = "all";

const errors = [];

// Returns undefined for a file that is not valid JSON, after recording it. A missing file still throws.
const readJSON = (rel) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPO, rel), "utf8"));
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
    errors.push(`${rel} is not valid JSON: ${e.message}`);
  }
};
const names = (rel) => readJSON(rel)?.plugins.map((p) => p.name);

const claude = names(".claude-plugin/marketplace.json");
const codex = names(".agents/plugins/marketplace.json");
const deps = readJSON(`plugins/${BUNDLE}/.claude-plugin/plugin.json`)?.dependencies;
const plugins = claude?.filter((n) => n !== BUNDLE);

if (claude && !claude.includes(BUNDLE)) {
  errors.push(`.claude-plugin/marketplace.json has no "${BUNDLE}" entry`);
}
if (plugins?.length === 0) {
  errors.push(`.claude-plugin/marketplace.json lists no plugin besides "${BUNDLE}", so nothing was checked`);
}
if (codex?.includes(BUNDLE)) {
  errors.push(`.agents/plugins/marketplace.json lists "${BUNDLE}", but Codex has no plugin dependencies, so it would install nothing`);
}
if (plugins && codex && plugins.join("\n") !== codex.join("\n")) {
  errors.push(`the marketplaces differ (ignoring "${BUNDLE}"):\n  Claude Code: ${plugins.join(", ")}\n  Codex:       ${codex.join(", ")}`);
}

if (plugins && deps) {
  const missing = plugins.filter((n) => !deps.includes(n));
  const unknown = deps.filter((n) => !plugins.includes(n));
  if (missing.length) {
    errors.push(`plugins/${BUNDLE}/.claude-plugin/plugin.json does not depend on: ${missing.join(", ")}`);
  }
  if (unknown.length) {
    errors.push(`plugins/${BUNDLE}/.claude-plugin/plugin.json depends on plugins not in the marketplace: ${unknown.join(", ")}`);
  }
}

const canon = (v) =>
  Array.isArray(v) ? v.map(canon) :
  v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const comparable = (field, v) => JSON.stringify(canon(field === "keywords" && Array.isArray(v) ? [...v].sort() : v));

const SHARED = ["name", "version", "description", "author", "homepage", "license", "keywords"];
for (const n of plugins ?? []) {
  const manifests = {};
  for (const dir of [".claude-plugin", ".codex-plugin"]) {
    const rel = `plugins/${n}/${dir}/plugin.json`;
    if (fs.existsSync(path.join(REPO, rel))) manifests[dir] = readJSON(rel);
    else errors.push(`${rel} is missing`);
  }
  const [a, b] = [manifests[".claude-plugin"], manifests[".codex-plugin"]];
  if (!a || !b) continue;
  for (const field of SHARED) {
    if (comparable(field, a[field]) !== comparable(field, b[field])) {
      errors.push(`plugin "${n}": ${field} differs between .claude-plugin/plugin.json and .codex-plugin/plugin.json`);
    }
  }
}

if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`);
  process.exit(1);
}
console.log(`ok: ${plugins.length} plugins in both marketplaces, all listed in the "${BUNDLE}" bundle, manifests agree`);
