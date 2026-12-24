# Companion Skills — what each adds, and how to install it when asked

This skill works alone. Use the local fallback where listed and skip unavailable optional viewers. Never recommend installing another viewer. When a companion **is** installed, use it instead of the distilled version, because it is the fuller procedure. When one is not, keep going with the distilled version.

**Never suggest installing a companion skill.** Do not say the result would be better with one, do not list what is missing. The user chose what to install. Give the install lines below only when the user asks how to get one.

Check what is installed by looking at the skill list your harness gives you.

| Skill (`--skill`) | Plugin | What it adds when installed | Distilled here in |
|---|---|---|---|
| `visual-canvas` | `visual-canvas` | First choice for a complete HTML view of the technical plan with pinned feedback | optional |
| `visual-plan` | `visual-docs` | Renders the plan in the browser with diagrams, a comment loop, and `question` fences that collect answers as comments — under this skill, one fence per open question, holding only its *Your call* line (`question-format.md`). Under this skill the audience is **technical**: its write-for-a-non-developer rule and the linter's warnings about code symbols in prose do not apply; everything else, including its own rewrite-in-place rule, does. | `SKILL.md` step 9 |
| `adversarial-review-quick` | `adversarial-review` | A small hostile panel — the fewest reviewers that fit the plan, with the user able to add or drop any — with a separate reviewer that discards false findings and another that checks each fix — the review for plans inside one subsystem | `plan-review.md` |
| `adversarial-review-fast` | `adversarial-review` | One fresh reviewer that attacks the plan from two or three angles picked for it and checks its own findings — the review for a small plan inside one subsystem, and for a second look after the fixes | `plan-review.md` |
| `adversarial-review` | `adversarial-review` | The full 18-reviewer panel with the same two checking reviewers — the review for plans that touch the database schema, sign-in and permissions, work that runs at the same time, outside services, or more than one subsystem | `plan-review.md` |
| `planning-flow-quick` | `planning-flow-quick` | A short plan with one ticket for a small change: the patterns and tests around the change instead of a full map, one fresh check of the plan, and a warning when the change outgrows it. Offered before step 0 for a clearly small ask; a quick plan it hands over is picked up as `SKILL.md` § *Picking up a quick plan* says | not distilled; offered in `SKILL.md` *When to Use* when installed |
| `arena-design` | `arena-design` | For one decision with two or more workable designs that would build different things: a few subagents each propose a design, a blind judge scores them, and one checked design comes back with ranked fallbacks and a split of what was proven from what was only argued. Offered in one line at the end of step 2, and run only on the user's yes; its pick goes into *The solution* and its fallbacks under *Fallback designs* (`plan-template.md`) | not distilled; offered in `SKILL.md` step 2 when installed |
| `implement-plan` | `implement-plan` | Builds the approved plan without further input from the user. It works in a separate copy of the repository, has executors write the tests before the code, checks each ticket against the plan, asks which hostile review to run on the finished code (fast, quick, full, or none) and runs that one, and appends its decisions to this same plan file. It reads the `.plans/` file directly and treats the decisions section as already decided. | not distilled; named in the closing when installed |
| `effective-communicator` | `effective-communicator` | The full plain-language discipline for every message | `communication.md` |
| `use-premium-models-efficiently` | `use-premium-models-efficiently` | The general delegation pattern: routing by judgment and modality, effort settings, and tier escalation on retries | `model-routing.md` |

## Presenting the plan

Use `visual-canvas` first. Give the user the URL, fold pinned answers into the markdown plan as decisions, remove answered questions and refresh the same HTML view. Keep asking one question at a time in chat.

Only when Canvas is unavailable and `visual-plan` is installed, use `visual-plan` to write the plan file where this skill decided (the `.plans/` file is the source of truth, so serve that directory rather than a temp directory), serve it, hand over the URL, and read its comments back into the file. State to yourself, before its lint step, that this document is for a technical audience; keep its other lint findings and fix them. Every open question in the file keeps its prose parts as markdown and turns its **Your call** line into a `question` fence, as `question-format.md` shows; the chat still asks one question at a time. An answer that arrives as a comment on a fence becomes a decision in the file, and the question is deleted.

## Using `implement-plan` after approval

When it is installed, the closing message names it as the recommended next step and says it will pick up the plan file. Do not invoke it yourself; the user starts it, in plain text, so they can also choose any other skill or command they have.

## When the user asks how to install one

All of them live in the same marketplace, `patrickdappollonio/claude-plugins`. Answer with the exact lines for their harness, nothing more. If you cannot tell which harness they are on, give all three and let them pick. In most harnesses a newly installed skill only takes effect in the next session. Tell the user that this run continues with the version described here.

```text
# Claude Code — type inside a session
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install <plugin>@patrickdappollonio

# Claude Code — from a shell
claude plugin install <plugin>@patrickdappollonio

# Codex CLI — from a shell
codex plugin marketplace add patrickdappollonio/claude-plugins
codex plugin add <plugin>@patrickdappollonio

# Any other agent (Cursor, Copilot, opencode, Gemini, …) — one skill at a time
npx skills add patrickdappollonio/claude-plugins --skill <skill>
```

Claude Code and Codex install a whole **plugin** (every skill in it). `npx skills` installs one **skill** directory. Repeat `--skill` to install several; a comma-separated list installs nothing.
