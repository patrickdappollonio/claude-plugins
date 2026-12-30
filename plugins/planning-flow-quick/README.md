# Planning Flow Quick

A short plan for a small coding change: a renamed title, a corrected message, a one-function bug fix, a small new option. It is the lighter version of the [`planning-flow`](../planning-flow) skill, for changes where a full codebase map, parallel exploration, several reviewers, and an interview tree would cost more than the work.

## What it does

- **Learns the area around the change, not the whole repository.** When a `planning-flow` codebase map exists, it uses the sections that bear on the change and confirms each fact against the current code. Without a map, the planner reads a small area itself. For a larger area, two scoped explorers read the files the change touches, their neighbors, their tests, and the repository's instructions files: one finds the patterns to follow and the closest existing example, the other finds how tests run and which existing tests cover each surface. The new code follows the repository, and every acceptance criterion names the test it extends.
- **Routes work by what it asks the agent to decide.** Fully specified edits and raw output capture use the cheapest tier. Exploration, interpretation, and review start one tier higher. Interpreting or generating images and other non-text material starts one tier below the flagship. A failed task goes to a fresh agent at the next higher available tier that meets the task’s requirements, with same-tier retries available only at the flagship. The skill handles model assignments and reasoning effort internally.
- **Writes one short plan with one ticket** in `.plans/<task>.md` (kept out of the diff by a `.gitignore` of its own inside that folder), with the same section names as a full plan: the ask, a summary, technical context, the ticket, decisions, gotchas, and open questions.
- **Checks unknowns on the spot.** A small change that turns out impossible at implementation time saves nothing, so any unknown that would change the plan is checked when it is found. Local reads and scratch-directory probes just run; anything that reaches the network, your browser, a shared service, or an install asks first. The agent creates the folder each probe writes in (in your harness's scratch directory or, when it has none, in a git-ignored `.agent-scratch/` folder in your work tree; the system temp directory serves only when that folder cannot be written) and deletes it once the answer is in.
- **Asks only what the code cannot answer**, one question per message, in the same fixed shape `planning-flow` uses: the claim, the situation, a numbered flow, the fix, its cost, and your call. A choice with only one workable answer is decided, not asked.
- **Follows your house rules.** It quotes the `House rules` section of the repository's `CLAUDE.md` or `AGENTS.md`, or your own instructions file, in the plan, so the plan's reviewer gets them too.
- **Keeps the files that steer your agents lean, and asks before touching their settings.** The planner never edits them itself. A plan may call for an edit to `CLAUDE.md`, `AGENTS.md`, or a rules folder without asking, only when the edit changes what an agent does, and logs it in the plan's decisions section with how to undo it. An edit to harness settings, hooks, permissions, or installed skills, in the repository or in your own configuration, is quoted in full and listed when the plan is presented, so approving the plan is a yes you gave knowingly. The text is the least that changes what an agent does: a changed line before a new one, detail only some tasks need moved to a supporting document the project already offers, a fact or a rule with no dates, no "the user decided", and no account of how the rule came about. Emphasis does not make a rule hold; a rule that has to hold is proposed as a test or another check that fails when it is broken. The agent's own memory notes stay free to write.
- **Checks the plan once with fresh eyes.** One subagent with no context reads the plan cold, then opens the code and tries to prove it wrong, including any decision made on your behalf that changes what you would notice.
- **Warns when the change is not small.** Lines of code are not the measure; stops are. It warns when the work needs more than one ticket, reaches a second subsystem, touches a sensitive area (a database schema, a stored format, sign-in or permissions, work that runs at the same time, a public API, an outside service), has no pattern to follow, carries many unknowns or decisions, or does not settle after a second check. When `planning-flow` is installed, it recommends switching, and `planning-flow` picks up the quick plan file and runs every step the quick flow skipped. When it is not installed, it keeps going, warns again at each new sign, and lists the signs in the plan's caveats. It never asks you to install anything.
- **Closes with a plain-text offer to implement**, directly or with `implement-plan` when installed, and a one-line `/goal`.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install planning-flow-quick@patrickdappollonio
```

**Codex CLI** (after `codex plugin marketplace add patrickdappollonio/claude-plugins`):

```
codex plugin add planning-flow-quick@patrickdappollonio
```

**Any other agent** — Cursor, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill planning-flow-quick
```

**To update** an `npx skills` install later:

```bash
npx skills update planning-flow-quick -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

## Running it

```
/planning-flow-quick:planning-flow-quick Rename the "Preferences" page title to "Account settings"
```

or ask for a quick plan in your own words.

It works alone. It presents the plan through `visual-canvas` first, then `visual-plan` if available, then plan mode or chat. When `planning-flow`, `adversarial-review-fast`, `implement-plan`, or `effective-communicator` from this marketplace are installed, it uses them where they fit; when they are not, it carries what it needs.
