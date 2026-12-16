#!/usr/bin/env node
/**
 * Enforce the CLAUDE.md rules that a script can decide exactly.
 *
 *   subagent-prompts  every "This is a single task/run" prompt carries the
 *                     no-nested-subagents sentence, word for word
 *   versions          a plugin whose shipped files changed raises its version
 *   spelling          Markdown uses US spellings
 *   self-contained    a skill names no path outside its directory, has no symlink
 *   copies            the adversarial-review skills' shared files are identical
 *
 * Usage: node scripts/check-skill-rules.mjs [--base <ref>] [check ...]
 * With no check named, all five run. --base (default origin/main) is the branch
 * the versions check compares against, through the merge base.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIPPED_DIRS = new Set([".git", "node_modules", "vendor"]);
const errors = [];

function fail(check, file, line, message) {
  errors.push({ check, file, line, message });
}

/** Files under dir (repo-relative, forward slashes). Symlinks are listed and never followed. */
function walk(dir, { skip = SKIPPED_DIRS } = {}) {
  const out = [];
  const visit = (rel) => {
    for (const entry of fs.readdirSync(path.join(REPO, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!skip.has(entry.name)) visit(child);
      } else {
        out.push({ rel: child, symlink: entry.isSymbolicLink() });
      }
    }
  };
  if (fs.existsSync(path.join(REPO, dir))) visit(dir === "." ? "" : dir);
  return out.sort((a, b) => (a.rel < b.rel ? -1 : 1));
}

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const markdown = (entries) => entries.filter((e) => !e.symlink && e.rel.endsWith(".md")).map((e) => e.rel);

/** Each skill directory, repo-relative: plugins/<plugin>/skills/<skill>. */
function skillDirs() {
  const out = [];
  for (const plugin of fs.existsSync(path.join(REPO, "plugins")) ? fs.readdirSync(path.join(REPO, "plugins")) : []) {
    const skills = path.join(REPO, "plugins", plugin, "skills");
    if (!fs.existsSync(skills)) continue;
    for (const skill of fs.readdirSync(skills, { withFileTypes: true })) {
      if (skill.isDirectory()) out.push(`plugins/${plugin}/skills/${skill.name}`);
    }
  }
  return out.sort();
}

// ---------------------------------------------------------------- subagent-prompts

const NESTED_TASK =
  "Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left.";
const NESTED_SLICE = NESTED_TASK.replaceAll("task", "slice");

/**
 * Paragraph-like blocks of a file: runs of lines between blank lines, where a
 * blockquote marker is dropped and a code fence holds its blank lines.
 * Each block is its lines joined by a space, with the line each starts on.
 */
function blocks(text) {
  const out = [];
  let current = null;
  let inFence = false;
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/^\s*(?:>\s?)*/, "");
    if (/^```|^~~~/.test(line)) inFence = !inFence;
    if (line.trim() === "" && !inFence) {
      current = null;
      return;
    }
    if (!current) out.push((current = { parts: [], starts: [] }));
    current.starts.push({ at: current.parts.join(" ").length + (current.parts.length ? 1 : 0), line: i + 1 });
    current.parts.push(line.trim());
  });
  return out.map((b) => ({ text: b.parts.join(" ").replace(/\s+/g, " "), starts: b.starts }));
}

// Skills made of subagents: a subagent that reads one must stop at its first paragraph.
const STOP_SKILLS = {
  "adversarial-review": "adversarial-review",
  "adversarial-review-quick": "adversarial-review",
  "adversarial-review-fast": "adversarial-review",
  "arena-design": "arena-design",
  "planning-flow": "planning-flow",
  "planning-flow-quick": "planning-flow-quick",
  "implement-plan": "implement-plan",
  "chief-of-staff": "chief-of-staff",
};
const stopLine = (name) =>
  `**If another agent dispatched you (your prompt is a packet from an orchestrator, not a message from the user), you are a subagent: stop reading here.** Do not run this skill or imitate it, even when the packet says to run it as written or that the user agreed. Report "The main session has to run \`${name}\`; a subagent cannot.", and do any other work in your packet yourself.`;

function checkStopLines() {
  for (const [name, plugin] of Object.entries(STOP_SKILLS)) {
    const file = `plugins/${plugin}/skills/${name}/SKILL.md`;
    if (!fs.existsSync(path.join(REPO, file))) {
      // A plugin folder that is absent altogether is a checkout without that plugin.
      if (fs.existsSync(path.join(REPO, "plugins", plugin))) fail("subagent-prompts", file, 1, `${file} is missing, but "${name}" is listed in STOP_SKILLS; if the skill was renamed, moved, or deleted, update STOP_SKILLS in scripts/check-skill-rules.mjs`);
      continue;
    }
    const lines = read(file).split("\n");
    const title = lines.findIndex((l) => l.startsWith("# "));
    const first = title === -1 ? -1 : lines.findIndex((l, i) => i > title && l.trim() !== "");
    const ok = first !== -1 && lines[first] === stopLine(name) && (lines[first + 1] ?? "").trim() === "";
    if (!ok) {
      fail("subagent-prompts", file, (first === -1 ? title : first) + 1 || 1, `a skill made of subagents carries this paragraph, word for word and alone, directly under its "# " title: ${stopLine(name)} Add it there or restore it.`);
    }
  }
}

function checkSubagentPrompts() {
  checkStopLines();
  for (const file of markdown(skillDirs().flatMap((d) => walk(d)))) {
    for (const block of blocks(read(file))) {
      const marks = [...block.text.matchAll(/This is a single (?:task|run)\b/gi)];
      marks.forEach((mark, n) => {
        let end = marks[n + 1]?.index ?? block.text.length;
        // A marker inside double quotes owns only what the quotes hold.
        if (block.text.slice(0, mark.index).split('"').length % 2 === 0) {
          const close = block.text.indexOf('"', mark.index);
          if (close !== -1) end = Math.min(end, close);
        }
        const segment = block.text.slice(mark.index, end);
        if (segment.includes(NESTED_TASK) || segment.includes(NESTED_SLICE)) return;
        const line = [...block.starts].reverse().find((s) => s.at <= mark.index)?.line ?? 1;
        fail("subagent-prompts", file, line, `this prompt ends "${mark[0]}" but does not carry, word for word after it, the sentence "${NESTED_TASK}" (or its "slice" form); add it or restore it`);
      });
    }
  }
}

// ---------------------------------------------------------------- spelling

const IS_SUFFIXES = "(?:e|es|ed|ing|er|ers|ation|ations)";
const ISE_STEMS =
  "organis|realis|recognis|normalis|serialis|optimis|summaris|customis|minimis|maximis|prioritis|synchronis|utilis|sanitis|finalis|authoris|standardis|visualis|capitalis|initialis|generalis|specialis|characteris|categoris|materialis|modernis|centralis|formalis|localis|stabilis|harmonis|criticis|apologis|digitis|emphasis";
const PREFIXES = "re|un|mis|dis|de|over|under|non|pre|co|out";
const SPELLING = new RegExp(
  `\\b(?:${PREFIXES})?(?:` +
    [
      `(?:behaviour|colour|favour|honour|neighbour|labour|humour|flavour|harbour|rumour|vapour|savour|armour|odour|rigour|vigour)\\w*`,
      `(?:${ISE_STEMS})${IS_SUFFIXES}`,
      `analys(?:e|ed|ing)|paralys(?:e|ed|ing)|catalys(?:e|ed|ing)`,
      `(?:cancel|label|model|travel|level|signal|channel|fuel|total|counsel|marshal|tunnel)l(?:ed|ing|er|ers)`,
      `(?:centre|theatre|fibre|litre|metre|calibre)(?:s|d)?|centring`,
      `defence|offence|licenc(?:e|es|ed|ing)|practis(?:e|es|ed|ing)|grey(?:s|ed|ing|ish|scale|er|est)?`,
      `programmes?|artefacts?|aluminium|tyres?|kerb|plough|sceptic\\w*|cheque|maths|learnt|mould|jewellery|manoeuvre\\w*`,
      `enrol|enrolment|fulfil|fulfilment|skilful|wilful|instalment`,
    ].join("|") +
    `)\\b`,
  "gi",
);

/** Markdown files git tracks, plus untracked ones that are not ignored; vendored and node_modules files are left out. */
function spellingFiles() {
  const listed = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"]);
  if (!listed.ok) {
    fail("spelling", ".", 1, `git ls-files failed (${listed.err}), so the Markdown files are unknown; fix the repository and run again`);
    return [];
  }
  const files = new Set(listed.out.split("\0").filter((f) => f && !f.split("/").some((s) => SKIPPED_DIRS.has(s))));
  return [...files].filter((f) => {
    const stat = fs.lstatSync(path.join(REPO, f), { throwIfNoEntry: false }); // a tracked file deleted from the working tree
    return stat && !stat.isSymbolicLink();
  });
}

function checkSpelling() {
  for (const file of spellingFiles()) {
    read(file)
      .split("\n")
      .forEach((line, i) => {
        for (const m of line.matchAll(SPELLING)) {
          const before = line[m.index - 1];
          const after = line.slice(m.index + m[0].length, m.index + m[0].length + 2);
          if (after === "()") continue; // a name an outside system defines, such as GitHub Actions' cancelled()
          if (before === "`" && after[0] === "`" && m[0] === "cancelled") continue; // the conclusion value, alone in a code span
          if (file === "CLAUDE.md" && line.includes("Write US English everywhere") && before === '"' && after[0] === '"') continue; // the rule that quotes the words
          fail("spelling", file, i + 1, `"${m[0]}" is not US English; use the US spelling`);
        }
      });
  }
}

// ---------------------------------------------------------------- self-contained

const isExternal = (target) => /^[a-z][a-z0-9+.-]*:|^\/\/|^#/i.test(target);

function checkSelfContained() {
  for (const dir of skillDirs()) {
    const entries = walk(dir, { skip: new Set([".git", "node_modules"]) });
    for (const e of entries.filter((x) => x.symlink)) {
      fail("self-contained", e.rel, 1, "a symlink inside a skill directory arrives as a plain text file on a Windows checkout; replace it with a real copy");
    }
    const inside = (resolved) => {
      const rel = path.relative(path.join(REPO, dir), resolved);
      return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
    };
    for (const file of markdown(walk(dir))) {
      const seen = new Set();
      const report = (line, target, why) => {
        if (seen.has(`${line} ${target}`)) return;
        seen.add(`${line} ${target}`);
        fail("self-contained", file, line, `${target} ${why}; a skill must work alone, so copy what it needs into ${dir}/`);
      };
      read(file)
        .split("\n")
        .forEach((text, i) => {
          const line = i + 1;
          // A link target leaves the skill whether or not the file is there.
          const targets = [...text.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)/g)].map((m) => m[1]);
          const definition = /^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/.exec(text);
          if (definition) targets.push(definition[1]);
          for (const raw of targets) {
            const target = raw.split(/[#?]/)[0];
            if (!target || isExternal(raw)) continue;
            const resolved = target.startsWith("/") ? target : path.resolve(REPO, path.dirname(file), target);
            if (target.startsWith("/") || !inside(resolved)) report(line, raw, "links outside its skill directory");
          }
          // A path in prose names a file outside the skill only when it is a real one here
          // or in a real skill; a template such as ../<repo>-<slice> is the reader's own machine.
          for (const m of text.matchAll(/(?:^|[\s`'"(\[:])((?:(?:\.\/)*\.\.\/|plugins\/|extras\/)[^\s`'")\]]*)/g)) {
            const token = m[1].replace(/[.,;:!?]+$/, "");
            const resolved = path.resolve(REPO, token.startsWith(".") ? path.dirname(file) : ".", token);
            const inSkill = (d) => resolved === path.join(REPO, d) || resolved.startsWith(path.join(REPO, d) + path.sep);
            // A missing file still counts when it sits in a real skill directory.
            if (!inside(resolved) && (fs.existsSync(resolved) || skillDirs().some(inSkill))) report(line, token, "names a path outside its skill directory");
          }
        });
    }
  }
}

// ---------------------------------------------------------------- copies

const SHARED_PLUGIN = "adversarial-review";
const THREE = ["adversarial-review", "adversarial-review-quick", "adversarial-review-fast"];
// Files every listed skill must carry; any other same-named files are compared too.
const REQUIRED = { "question-format.md": THREE, "review-snapshot.md": THREE, "gate-charters.md": THREE.slice(0, 2) };

function checkCopies() {
  if (!fs.existsSync(path.join(REPO, "plugins", SHARED_PLUGIN))) return;
  for (const [name, skills] of Object.entries(REQUIRED)) {
    for (const skill of skills) {
      const file = `plugins/${SHARED_PLUGIN}/skills/${skill}/${name}`;
      if (!fs.existsSync(path.join(REPO, file))) fail("copies", file, 1, `${name} is missing; every ${skills.join(", ")} skill must carry it, identical, so copy it from another`);
    }
  }
  const byName = new Map();
  for (const dir of skillDirs().filter((d) => d.startsWith(`plugins/${SHARED_PLUGIN}/`))) {
    for (const entry of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
      if (!entry.isFile() || entry.name === "SKILL.md") continue;
      byName.set(entry.name, [...(byName.get(entry.name) ?? []), `${dir}/${entry.name}`]);
    }
  }
  for (const [name, files] of byName) {
    const [first, ...rest] = files;
    for (const file of rest) {
      if (!fs.readFileSync(path.join(REPO, first)).equals(fs.readFileSync(path.join(REPO, file)))) {
        fail("copies", file, 1, `${name} must be identical in every ${SHARED_PLUGIN} skill but differs from ${first}; edit one and copy it over the others`);
      }
    }
  }
}

// ---------------------------------------------------------------- versions

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Negative, zero, or positive as a is below, equal to, or above b; both must parse. */
function compareSemver(a, b) {
  const [pa, pb] = [SEMVER.exec(a), SEMVER.exec(b)];
  for (let i = 1; i <= 3; i++) if (pa[i] !== pb[i]) return Number(pa[i]) - Number(pb[i]);
  if (pa[4] === pb[4]) return 0;
  if (pa[4] === undefined) return 1;
  if (pb[4] === undefined) return -1;
  const [ia, ib] = [pa[4].split("."), pb[4].split(".")];
  for (let i = 0; i < Math.min(ia.length, ib.length); i++) {
    if (ia[i] === ib[i]) continue;
    const [na, nb] = [/^\d+$/.test(ia[i]), /^\d+$/.test(ib[i])];
    if (na && nb) return Number(ia[i]) - Number(ib[i]);
    if (na !== nb) return na ? -1 : 1;
    return ia[i] < ib[i] ? -1 : 1;
  }
  return ia.length - ib.length;
}

function git(args) {
  const r = spawnSync("git", args, { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
  return { ok: r.status === 0, out: r.stdout ?? "", err: (r.stderr || r.error?.message || "").trim() };
}

function checkVersions(base) {
  const mergeBase = git(["merge-base", base, "HEAD"]);
  if (!mergeBase.ok) {
    fail("versions", ".", 1, `cannot find the merge base with ${base}; fetch the base branch (git fetch origin main, and in CI check out with fetch-depth: 0) or name another with --base`);
    return;
  }
  const from = mergeBase.out.trim();
  const listings = [
    ["diff", "--name-only", "-z", "--no-renames", from, "--", "plugins"],
    ["ls-files", "-z", "--others", "--exclude-standard", "--", "plugins"],
  ].map(git);
  const broken = listings.findIndex((l) => !l.ok);
  if (broken !== -1) {
    fail("versions", ".", 1, `git ${broken === 0 ? "diff" : "ls-files"} failed (${listings[broken].err}), so the changed plugins are unknown; fix the repository and run again`);
    return;
  }
  const changed = listings.flatMap((l) => l.out.split("\0")).filter(Boolean);
  const shipped = new Map();
  for (const file of changed) {
    const m = /^plugins\/([^/]+)\/(?:skills|hooks|commands|agents)\//.exec(file);
    if (m) shipped.set(m[1], [...(shipped.get(m[1]) ?? []), file]);
  }
  for (const [plugin, files] of shipped) {
    const manifest = `plugins/${plugin}/.claude-plugin/plugin.json`;
    const before = git(["show", `${from}:${manifest}`]);
    if (!before.ok || !fs.existsSync(path.join(REPO, manifest))) continue; // a new or a removed plugin
    const parse = (text, where) => {
      try {
        return JSON.parse(text).version;
      } catch (e) {
        fail("versions", manifest, 1, `${manifest} ${where} is not valid JSON (${e.message}); fix it so the version can be compared`);
        return null;
      }
    };
    const [was, now] = [parse(before.out, `on ${base}`), parse(read(manifest), "in this checkout")];
    if (was === null || now === null) continue;
    const line = read(manifest).split("\n").findIndex((l) => l.includes('"version"')) + 1 || 1;
    const what = `${files[0]}${files.length > 1 ? ` and ${files.length - 1} more` : ""}`;
    if (typeof now !== "string" || !SEMVER.test(now) || typeof was !== "string" || !SEMVER.test(was)) {
      fail("versions", manifest, line, `version ${JSON.stringify(now)} (was ${JSON.stringify(was)} on ${base}) is not a semver x.y.z; ${what} changed, so raise it`);
    } else if (compareSemver(now, was) <= 0) {
      fail("versions", manifest, line, `version ${now} is not above ${was} on ${base}, but ${what} changed; raise it (patch for a fix, minor for new capability, major for a breaking change)`);
    }
  }
}

// ---------------------------------------------------------------- main

const CHECKS = {
  "subagent-prompts": checkSubagentPrompts,
  versions: () => checkVersions(base),
  spelling: checkSpelling,
  "self-contained": checkSelfContained,
  copies: checkCopies,
};

const args = process.argv.slice(2);
let base = "origin/main";
const names = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--base") {
    base = args[++i];
    if (base === undefined) {
      console.error("--base needs a value, such as --base origin/main");
      process.exit(2);
    }
  } else names.push(args[i]);
}
const unknown = names.filter((n) => !(n in CHECKS));
if (unknown.length > 0) {
  console.error(`unknown check ${unknown.join(", ")}; the checks are ${Object.keys(CHECKS).join(", ")}`);
  process.exit(2);
}

const run = names.length > 0 ? names : Object.keys(CHECKS);
if (skillDirs().length === 0) fail("skills", ".", 1, "no skill found under plugins/*/skills/, so the checks had nothing to look at; run this from a checkout that holds the skills");
for (const name of run) CHECKS[name]();

for (const { check, file, line, message } of errors) {
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=${file},line=${line},title=${check}::${message}`);
  else console.log(`error: ${file}:${line}: [${check}] ${message}`);
}
console.log(errors.length === 0 ? `ok: ${run.join(", ")}` : `${errors.length} problem${errors.length === 1 ? "" : "s"} in ${run.join(", ")}`);
process.exit(errors.length === 0 ? 0 : 1);
