#!/usr/bin/env node
// Codex has no bundles. Both marketplaces offer the plugins left out of it as separate installs.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLE = "all";
const STANDALONE = ["visual-docs", "deploy-to-cloudflare"];
const MAX_DESCRIPTION = 500;

const errors = [];
const jsonCache = new Map();

// Returns undefined for a file that is not valid JSON, after recording it. A missing file still throws.
const readJSON = (rel) => {
  if (jsonCache.has(rel)) return jsonCache.get(rel);
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(REPO, rel), "utf8"));
    jsonCache.set(rel, parsed);
    return parsed;
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
    errors.push(`${rel} is not valid JSON: ${e.message}`);
    jsonCache.set(rel, undefined);
  }
};

const checkDescription = (label, description) => {
  if (typeof description !== "string") return;
  const length = [...description].length;
  if (length > MAX_DESCRIPTION) {
    errors.push(`${label}: description is ${length} characters; keep it at ${MAX_DESCRIPTION} or fewer`);
  }
};

const claudeManifest = readJSON(".claude-plugin/marketplace.json");
const codexManifest = readJSON(".agents/plugins/marketplace.json");
const claude = claudeManifest?.plugins.map((p) => p.name);
const codex = codexManifest?.plugins.map((p) => p.name);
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

if (!Array.isArray(deps)) {
  errors.push(`plugins/${BUNDLE}/.claude-plugin/plugin.json must list dependencies as an array`);
} else if (plugins) {
  const forbidden = deps.filter((n) => STANDALONE.includes(n));
  if (forbidden.length) {
    errors.push(`plugins/${BUNDLE}/.claude-plugin/plugin.json must not depend on: ${forbidden.join(", ")}`);
  }
  const missing = plugins.filter((n) => !STANDALONE.includes(n) && !deps.includes(n));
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

for (const [rel, manifest] of [
  [".claude-plugin/marketplace.json", claudeManifest],
  [".agents/plugins/marketplace.json", codexManifest],
]) {
  for (const entry of manifest?.plugins ?? []) {
    checkDescription(`${rel} (plugin "${entry?.name ?? "unknown"}")`, entry?.description);
  }
}

const pluginManifests = [
  ...fs.globSync("plugins/*/.claude-plugin/plugin.json", { cwd: REPO }),
  ...fs.globSync("plugins/*/.codex-plugin/plugin.json", { cwd: REPO }),
].sort();
for (const rel of pluginManifests) {
  checkDescription(rel, readJSON(rel)?.description);
}

if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`);
  process.exit(1);
}
console.log(`ok: ${plugins.length} plugins in both marketplaces, ${deps.length} dependencies in the "${BUNDLE}" bundle, manifests agree`);
