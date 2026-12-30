# Implement Plan

Turn an agreed plan into merged, reviewed, tested, documented code — mostly hands-free, and without deciding for you what is yours to decide. Every decision it has for you is written in one fixed shape — the situation, a numbered flow of what you would run into, the fix, its cost, and your call — into the plan file, and asked in chat one at a time, so it works in any agent and can be answered while you are away.

You planned the work (plan mode, a visual plan, a plan file, or a design you agreed in chat). This skill is the "now build it" step: the agent splits the plan into independent slices, gives each one a git worktree and a cheaper executor working under strict TDD, then does the part that usually gets skipped — it checks every slice **against the plan, item by item**, cleans up the merged code, asks which adversarial review you want (fast, quick, full, or none), runs that one review, and fixes what it finds. Technical decisions are the agent's and get logged at the end of the plan in plain language; operational and functional decisions are yours and get parked with a recommendation, never assumed.

## What it does

- **Reviews the plan before building it** — recommends an adversarial review of a visual plan (or offers one for any other plan) so a wrong plan is not built faithfully.
- **Records the starting point** and recommends a branch once; whatever you choose, every slice merges back into that branch, and nothing is pushed.
- **Estimates capacity** with back-of-the-napkin math, reports real usage when the host can show it, warns politely if the work will not fit, and hands you a ready-to-paste `/goal` condition (Claude Code and Codex) so the run is hands-free. The check is informational: it never pauses the run.
- **Every stop is readable on its own.** A stop opens with where the run is and how many slices are merged (as a percentage), and restates everything it needs from you — the one decision it is asking, in full, and each command in full — even if it asked an hour ago; the other open decisions wait in the plan file, counted, and are asked one per stop. Under a goal loop, where the harness may re-prompt several times before you return, a stop with nothing new repeats the same block word for word instead of shrinking into a run of "still blocked" one-liners that bury the message that had the commands.
- **Splits and dispatches** — one worktree and one executor per independent slice, the cheapest tier for fully specified edits and raw output, and stronger models for work that requires judgment.
- **Executors follow TDD with unit tests as the floor — and update the docs in the same diff.** Every document that describes the behavior a slice changes (README, `docs/`, help text, CHANGELOG, specs, docstrings) is found and updated alongside the code; there is no separate documentation pass, and a slice whose docs still describe the old behavior is not done. Before writing any test, executors map the tests that already cover the surface and count the overlap — when an existing test on the same command or function already performs 60% or more of a new test's setup and action steps, the case goes into that test, and the review recounts every new test and sends duplicates back. Journey-style integration/E2E tests (real CLI, real endpoints; mock only what cannot run for real) and real dependencies via testcontainers are recommended, and you decide how much of that is enough. Executors also obey the minimum-sufficient-change discipline (see *Credit*).
- **Reports a simpler path instead of taking it.** Executors walk a ladder before writing anything new — skip it, reuse what the codebase has, use the standard library or the platform, use an installed dependency, recommend a maintained library and stop for your answer rather than hand-write a format or install it, one line, only then the minimum. Every test case an executor adds must name the code change that would fail it alone, and library behavior is read from the docs of the version in use, never memory. When the plan itself prescribes more than that ladder needs, nobody builds either path: the run stops with both paths and their cost, and you choose.
- **Conformance review** in the main session: enumerate the plan's promises, point at the line, the test, and the document for each, grep the docs for stale descriptions, send gaps back.
- **Cleans up before the review.** Once every slice is merged, one code-changing pass runs over the merged diff: the `appropriate-comments-code` skill (or its distilled version) rewrites or deletes every comment that narrates the session, restates its line, cites a finding or slice label, or is documentation in a comment's seat, and a comment that defends a quick fix over a problem in your own code is left as it is and listed under *Pending for you* with the real fix; then the `code-simplification` skill (or its distilled version) flattens nesting, names things, and removes dead code without changing behavior — every existing test must pass unmodified, and a merge of two look-alike functions is proposed to you, never made. Its two reference files are read fresh at that step, not recalled from the start of the run.
- **One adversarial review, at the end, on your say-so.** A panel is the most expensive step in the run, so it never starts on its own. After the cleanup pass, the agent sizes the change, recommends the one-reviewer `adversarial-review-fast` skill for changes up to about 500 lines, the `adversarial-review-quick` skill up to 2000, or the full `adversarial-review` skill for large ones (an on-the-spot panel when the chosen one is not installed), and asks which you want, or none. It runs exactly one and fixes, without asking, every finding that keeps the app doing what the plan agreed, each listed in one line in the recap so you can reverse it. Only a fix that changes how the app behaves, a large fix, or one outside the planned change comes to you as a question. It asks again before any second review, usually recommending a fast review of just the fixes.
- **Keeps the files that steer your agents lean, and asks before touching their settings.** It edits `CLAUDE.md`, `AGENTS.md`, and rules folders without asking, only when the edit changes what an agent does, and logs each edit with how to undo it. Harness settings, hooks, permissions, and installed skills, in the repository or in your own configuration, are edited only after you have seen the file, the exact text, and the reason, and said yes. A plan you approved counts as the yes only when it names the file and states what changes; "update the settings" does not. The text is the least that changes what an agent does: a changed line before a new one, detail only some tasks need moved to a supporting document the project already offers, a fact or a rule with no dates, no "the user decided", and no account of how the rule came about. Emphasis does not make a rule hold; a rule that has to hold is proposed as a test or another check that fails when it is broken. The agent's own memory notes stay free to write.
- **Cleans up what it made, and asks before deleting your work.** The agent creates a scratch folder for each subagent and deletes it when that subagent reports, fails, or is stopped, so build output, package caches, and logs do not pile up. Those folders are in your harness's scratch directory or, when it has none, in a git-ignored `.agent-scratch/` folder in your work tree, which then also holds the slice worktrees (the system temp directory serves only when that folder cannot be written). A slice's worktree is removed as soon as the slice is merged, since its commits are then on your starting branch. Branches, and any worktree that was never merged, are deleted only after you answer the cleanup question, the last step before the recap.
- **Ends with four bullets:** what was done, decisions made, pending for you, what's next.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install implement-plan@patrickdappollonio
```

**Codex CLI** (after `codex plugin marketplace add patrickdappollonio/claude-plugins`):

```
codex plugin add implement-plan@patrickdappollonio
```

**Any other agent** — Cursor, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill implement-plan
```

Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update implement-plan -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

## Running it

Once a plan is agreed:

> *"Implement the plan we agreed on."*

or invoke it explicitly:

```
/implement-plan:implement-plan
```

For visual plans and recaps, it uses `visual-canvas` first, then the corresponding `visual-plan` or `visual-recap` skill when available. It pairs with, but does not require, the `adversarial-review`, `adversarial-review-quick`, `adversarial-review-fast`, `use-premium-models-efficiently`, and `use-claude-limits-efficiently` skills from this marketplace: when they are installed it uses them; when they are not, it carries a distilled version of each so it works standalone — and if you ask, it tells you how to install any of them on Claude Code, Codex, or via `npx skills`. When a slice shows that the plan's design cannot work, it asks you before changing course, recommending the fallback the plan recorded; when the plan records none and the `arena-design` skill is installed, that question also offers an arena, which runs only if you say yes.

## Credit

The executor discipline — minimum sufficient change, the Outcome/Non-goals/Files/Proof mini-plan, the pause-and-confirm list, and "done means" — is adapted from [@voxyz_ai](https://x.com/voxyz_ai).
