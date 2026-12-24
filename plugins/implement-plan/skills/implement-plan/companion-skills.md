# Companion Skills — what each adds, and how to install it

This skill works alone. Use the local fallback where listed and skip unavailable optional viewers. Never recommend installing another viewer. When a companion **is** installed, use it instead of the distilled version — it is the fuller procedure. When one is not, keep going with the distilled version, and if the user asks how to get the real thing, give them the commands below. Never stop the run to install a skill yourself.

All of them live in the same marketplace, `patrickdappollonio/claude-plugins`. Register it once per harness, then install by plugin name:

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

| Skill (`--skill`) | Plugin (`/plugin install`, `codex plugin add`) | What it adds when installed | Distilled here in |
|---|---|---|---|
| `adversarial-review` | `adversarial-review` | The full 18-reviewer hostile panel with a standalone verifier and fix validator — recommended for large changes; runs once, when the user picks it at G2 | `adversarial-review-fallback.md` |
| `adversarial-review-quick` | `adversarial-review` | The small panel — it proposes the fewest reviewers that fit the change, lets the user add or drop any, and keeps the same verifier and validator — recommended for small changes; runs once, when the user picks it at G2 | `adversarial-review-fallback.md` |
| `adversarial-review-fast` | `adversarial-review` | One fresh reviewer that attacks the change from two or three domains picked for it and checks its own findings and fixes against a checklist; reviews only what changed since the last review — recommended for changes up to about 500 lines and for the second review of the fixes; runs only when the user picks it at G2 | `adversarial-review-fallback.md` |
| `visual-canvas` | `visual-canvas` | First choice for a complete HTML view of the technical plan with pinned feedback and for a visual recap of the diff | optional |
| `visual-plan` | `visual-docs` | Renders the plan in the browser with diagrams and a comment loop; the decisions log appended at the end live-reloads there, and each parked decision's *Your call* line is a `question` fence (`question-format.md`) that collects the user's answer as a comment | optional, see steps 0 and 9 of `SKILL.md` |
| `appropriate-comments-code` | `appropriate-comments-code` | The full comment discipline — seven tenets, the review-a-diff procedure with labels, the ratio check, and the test-file rules — run over the merged diff at step 6 | `appropriate-comments-fallback.md` |
| `code-simplification` | `code-simplification` | The full behavior-preserving simplification procedure — mechanical evidence collection, cyclomatic counting and splitting, the equivalent-functions merge proposal — run over the merged diff at step 6 | `code-simplification-fallback.md` |
| `visual-recap` | `visual-docs` | A browser recap of what changed, grounded in the real diff — useful after step 10 if the user wants to see the result rather than read it | not distilled; optional |
| `arena-design` | `arena-design` | A few subagents each propose a design, a blind judge scores them, and one checked design comes back with ranked fallbacks — offered in the G3 question only when a slice shows the plan's design cannot work and no untried fallback is left; runs only on the user's yes, and is never suggested for install | not distilled; offered in `SKILL.md` step 4 when installed |
| `use-premium-models-efficiently` | `use-premium-models-efficiently` | The general delegation pattern: routing by judgment and modality, tier escalation on retries, handoff packets, and vetting delegated reports | `model-routing.md` |
| `use-claude-limits-efficiently` | `use-claude-limits-efficiently` | The pause-and-resume loop for 5-hour and weekly usage windows, with chained wakeups | `capacity-check.md` |

Installing the `adversarial-review` plugin brings **all three** review skills; with `npx skills`, name each one you want.

## When the user asks

Answer with the exact lines for their harness — nothing more. If you cannot tell which harness they are on, give the Claude Code, Codex, and `npx skills` lines and let them pick. Installed skills take effect on the next session in most harnesses, so say that the current run continues on the distilled version.
