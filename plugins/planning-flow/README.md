# Planning Flow

Turn a request into **one plan** — the current, complete answer to what you asked, with the decisions that shaped it and the caveats that remain — and never a story of how the plan got there.

Two things go wrong when an agent plans with reviews in the loop. The chat becomes a travelogue of every hurdle the reviewers raised and every fix that followed, when all you wanted was the end plan. And the plan itself picks up the same habit: headings like "Implementing X, revisited", or an `Edit: we're actually not doing what the previous paragraph says` appended instead of the paragraph being rewritten, until you are reading a plan in diffs. This skill makes both impossible by rule: the plan is rewritten in place on every revision, the only memory it keeps is a decisions section, and the closing message describes the plan, whether it covers the ask, and the gotchas. Every stop along the way — each question, the presentation, the review offer — opens with where the flow is and carries the one question it asks in full, so the last message on your screen is always enough to answer from, even when a goal loop has re-prompted the agent several times while you were away.

## What it does

- **Maps the codebase first.** Before any plan, parallel subagents map the whole repository into `codebase-map.md` beside the plans: stack and structure, modules and entry points, features, one end-to-end flow per kind of entry point with a file and line at each step, and for a web service every route with its middleware, how callers sign in, and what each one is allowed to do, the patterns and conventions to copy with an example of each, recipes for common additions, how tests run and an inventory of what each test file exercises, CI, the repository's rules, integrations, and fragile areas. The map is stamped with the commit it was made from and reused by every later plan; when files change, only the sections they touch are mapped again. The plan copies what it needs from the map, so whoever implements it never has to go looking, and acceptance criteria extend the tests that already cover a surface instead of adding new ones.
- **Explores in parallel.** Starting from the map, subagents with models suited to the reasoning each take one bounded question about the change and return facts with evidence. The session keeps the synthesis.
- **Drafts to a fixed skeleton** in `.plans/<task>.md` (kept out of the diff by a `.gitignore` of its own inside that folder, never your project's), or in the harness's own plan file when the session started in plan mode.
- **Plans the simplest thing that works, and only plans.** A dedicated step, run on every draft without asking and again on the finished plan, restates the goal in one sentence and tests every part of the plan against it: remove it if the goal survives, otherwise put it on the lowest rung that keeps it — what the codebase has, the standard library or the platform, an installed dependency, a maintained library (asked as a question, since it adds a dependency), one line, and only then new code — with every cut and lowering logged as a decision. The skill leaves only the plan and codebase map in your repository, with no mockup, prototype, or scaffold, however small.
- **Reviews the draft with zero context.** One reviewer on the most capable model available gets only the task and your original words for it, the plan, and the codebase, and tries to prove the plan fails the ask.
- **Asks you only what the code cannot answer.** Questions from the agent and the reviewer are merged, then filtered: anything an earlier decision settles is decided the same way and logged; anything the codebase or a quick check answers is checked; anything technical is decided and logged. What remains is written into the plan in one fixed shape — a numbered heading with the claim, then the situation, a numbered flow of what someone would run into, the fix, its cost, and your call — and asked in chat one question per message, as many rounds as it takes, so you never face a wall of questions. You can pin an answer in Visual Canvas or use the answer box in Visual Docs. A simple change may have none. Questions are told from what a named person sees, in everyday words, one decision each; a choice with only one workable answer is decided, not asked, and wording you will see goes into the plan for you to edit.
- **Follows your house rules.** Standing facts about how your team works — kept in a `House rules` section of the repository's `CLAUDE.md` or `AGENTS.md`, or your own instructions file — are quoted in the plan, so every reviewer gets them and no question goes against them. When you state a new one, it offers once to add it there.
- **Keeps the files that steer your agents lean, and asks before touching their settings.** The planner never edits them itself. A plan may call for an edit to `CLAUDE.md`, `AGENTS.md`, or a rules folder without asking, only when the edit changes what an agent does, and logs it in the plan's decisions section with how to undo it. An edit to harness settings, hooks, permissions, or installed skills, in the repository or in your own configuration, is quoted in full and listed when the plan is presented, so approving the plan is a yes you gave knowingly. The text is the least that changes what an agent does: a changed line before a new one, detail only some tasks need moved to a supporting document the project already offers, a fact or a rule with no dates, no "the user decided", and no account of how the rule came about. Emphasis does not make a rule hold; a rule that has to hold is proposed as a test or another check that fails when it is broken. The agent's own memory notes stay free to write.
- **Never nudges on delivery shape.** One pull request or several is your call; the skill states both trades neutrally and makes no recommendation. Big tickets are legitimate.
- **Writes tickets** in one fixed format: title, what, why (in Simplified Technical English), acceptance criteria, dependencies by title, and a size guessed in lines of code, never time. Spikes are labeled in the title. No ticket numbers, so nothing leaks into code comments.
- **Logs every decision** with who made it, the alternative, the reason, the drawback, and whether it is reversible, so you remember what you chose and why, and can undo it later.
- **Checks unknowns while planning instead of leaving them for later.** When a fact would change the plan, the agent checks it the moment it finds it: reads, scratch-directory probes, and tests that only touch your machine or a disposable local stack just run. The agent creates the folder each probe or checking subagent writes in (in your harness's scratch directory or, when it has none, in a git-ignored `.agent-scratch/` folder in your work tree; the system temp directory serves only when that folder cannot be written) and deletes it once the answer is in, so build output and package caches do not pile up. Anything that reaches the network, drives your browser, touches a shared service, installs something, or works outside the project asks first, and the request names each check, exactly what it reaches, where that target came from, and why the plan needs the answer. Checks you defer are offered again with the plan, and the leftover questions are asked until nothing is open.
- **Offers one adversarial review of the finished plan**, only then, sized by what the plan would change once built, with the cost stated (the `adversarial-review` skills when installed, an on-the-spot panel when not). It runs only if you pick fast, quick, or full, and runs once. Findings whose fix keeps the plan doing what you asked for are folded in without asking and listed in one line each in the closing; only a fix that changes how the product behaves, a large fix, or one outside the ask is asked; a second review after the fixes needs your yes.
- **Presents the plan** through `visual-canvas` first, then `visual-plan` when available, the harness's plan mode otherwise, or in chat, and closes with the path, what the plan does, whether it covers the ask, the gotchas, and the decisions you might want to reverse.
- **Works with the quick version.** When `planning-flow-quick` is installed and the ask is clearly small, it offers the quick skill before mapping anything. When a quick plan outgrows itself and is handed over, it keeps the file, carries the ask and every decision, treats the quick plan's facts as leads to confirm, and runs every step from the map onward.
- **Offers an arena when the design could go more than one way.** When research finds a decision with two or more workable designs and the `arena-design` skill is installed, it offers an arena in one line before writing the plan, and runs it only if you say yes. The chosen design goes into the plan, and the ranked fallbacks are recorded with when to switch to each.
- **Hands off in plain text.** Once approved, it asks whether to start implementing, naming the `implement-plan` skill when installed, so you can answer with any skill or command you have.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install planning-flow@patrickdappollonio
```

**Codex CLI** (after `codex plugin marketplace add patrickdappollonio/claude-plugins`):

```
codex plugin add planning-flow@patrickdappollonio
```

**Any other agent** — Cursor, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill planning-flow
```

Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update planning-flow -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

## Running it

```
/planning-flow:planning-flow Add rate limiting to the public API; we get bursts from two customers and the current retry logic makes it worse
```

or just ask for a plan in your own words.

It pairs with, but does not require, the `adversarial-review`, `adversarial-review-quick`, `adversarial-review-fast`, `effective-communicator`, and `implement-plan` skills from this marketplace: when they are installed it uses them; when they are not, it carries a distilled version of each so it works standalone, and it does not suggest installing them unless you ask. It also offers the `arena-design` skill when that is installed; nothing stands in for it when it is not.

## Credit

The interview model — a design tree of decisions, a frontier of questions whose prerequisites are settled, asked in rounds, with facts found by the agent and only decisions put to the user, plus the fog-of-war and out-of-scope ideas and the rule to refer to work by name rather than by number — is adapted from [Matt Pocock's `grilling` and `wayfinder` skills](https://github.com/mattpocock/skills) (MIT). The codebase map — mappers split by area, a commit-stamped map refreshed only where files changed, flows traced with a file and line at each step, prescriptive patterns with an example, and the closest existing example for each new file — is adapted from the `map-codebase` command and pattern mapper in [GSD (Get Shit Done)](https://github.com/gsd-build/get-shit-done). The plain-language discipline is distilled from this marketplace's own `effective-communicator` skill.
