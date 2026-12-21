# Use Premium Models Efficiently

Use a premium model where it is worth paying for judgment.

The premium model keeps decomposition, architecture, tradeoffs, synthesis, risk assessment, and final review. It sends fully specified edits, command runs, and raw evidence capture to the cheapest tier, and assigns work that needs interpretation or a decision to a higher tier.

The Anthropic order from cheapest to flagship is Haiku, Sonnet, Opus, and Fable. The OpenAI order is Luna, Terra, Sol, and Astra. The same relative tiers apply as model names change.

```mermaid
flowchart TB
    input["User goal<br>repo context<br>constraints"] --> premium["Premium model<br>orchestrator + judge<br>plan, tradeoffs, synthesis"]
    premium --> result["Integrated result<br>final review<br>user answer + next action"]
    premium <--> research["Subagents<br>research<br>docs, APIs, repo map"]
    premium <--> coding["Subagents<br>bounded coding<br>patches, refactors"]
    premium <--> testing["Subagents<br>testing<br>test runs, evidence, triage"]
```

## What it does

- Splits large work by what each piece requires. Running a prescribed test and capturing its output goes to the cheapest tier. Summarizing the output, diagnosing a failure, or deciding whether a fix worked starts above the cheapest tier. Mixed work can be split or assigned at the highest tier it needs.
- Starts multimodal work, including capturing or inspecting screenshots, on the second-highest tier, Opus or Sol, with the flagship as the sole fallback.
- Requires a **self-contained handoff packet** for every delegation, with the repo path, exact objective, scope, evidence format, verification commands, and stop conditions. The subagent stops and reports when the work falls outside the packet.
- Retries a failed task with a fresh subagent on the next higher available tier that meets the task's minimum. Only the flagship can retry at the same tier. A provider refusal before work starts beside another subagent gets an isolated attempt at the same tier. Reasoning effort is set internally where the harness supports it.
- Requires the premium model to reopen cited files and confirm the evidence before acting on a high-impact finding, opening a PR, or declaring work done.

## When to use it

Use it when the task is too broad for one expensive model pass: unfamiliar repos, long test output, multi-file changes, product/architecture ambiguity, or validation work that can run in parallel.

Even a single fully specified edit starts at the cheapest tier. Keep tightly coupled decisions and delicate debugging in the main session if it meets the task's minimum tier.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install use-premium-models-efficiently@patrickdappollonio
```

**Any other agent** — Cursor, Codex, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill use-premium-models-efficiently
```

Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update use-premium-models-efficiently -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

## Running it

The skill activates on its own when a premium model faces token-heavy work with subagents available, or you can invoke it explicitly:

```
/use-premium-models-efficiently:use-premium-models-efficiently
```

## Inspiration

Adapted from [`efficient-fable` by @agent-native/skills](https://www.npmjs.com/package/@agent-native/skills) for model tiers across providers.
