---
name: use-premium-models-efficiently
description: Use when running a premium model (Claude Fable, Claude Opus, GPT Sol, or similar) on codebase-heavy or token-heavy work and the user wants it to orchestrate research, coding, and testing while cheaper subagents (Sonnet, Haiku, Terra, Luna, or similar) do bounded heavy lifting.
---

# Use Premium Models Efficiently

The premium model is the orchestrator, architect, synthesizer, and final judge. Give subagents the lowest tier that fits the work, with separate minimum tiers for judgment and multimodal work.

```mermaid
flowchart TB
    input["User goal<br>repo context<br>constraints"] --> premium["Premium model<br>orchestrator + judge<br>plan, tradeoffs, synthesis"]
    premium --> result["Integrated result<br>final review<br>user answer + next action"]
    premium <--> research["Subagents<br>research<br>docs, APIs, repo map"]
    premium <--> coding["Subagents<br>bounded coding<br>patches, refactors"]
    premium <--> testing["Subagents<br>testing<br>test runs, evidence, triage"]
```

## Which Models Are Which

Rank models within their provider from cheapest to flagship.

| Provider | Cheapest | Next tier | Second-highest | Flagship |
|---|---|---|---|---|
| Anthropic | Claude Haiku | Claude Sonnet | Claude Opus | Claude Fable |
| OpenAI | GPT Luna | GPT Terra | GPT Sol | GPT Astra |

Use the same relative tiers when model names change. The main session keeps orchestration and final judgment.

## Model and Reasoning Effort

Pick the model tier by what the agent must do and raise it one tier at a time as needed. If no available tier meets the minimum for a task, report the blocker.

| Work | Starting model tier | Reasoning effort |
|---|---|---|
| Fully specified mechanical work with no judgment, including code edits, running prescribed commands, and capturing raw output | Cheapest | Low for searches, command runs, and raw capture. Medium for bounded edits. |
| Reasoning, interpreting output, triage, summarization, or deciding whether a fix worked | At least the next tier above cheapest | Medium |
| Hard or coupled work, a subtle bug, or a review | Raise from the judgment minimum as needed. An eligible model from another family can give a second opinion. | High |
| Multimodal work, such as producing or inspecting an image, screenshot, audio, or video | Second-highest, with the flagship as the sole fallback | Match the work |

Split mixed work at the point where judgment begins, or route the whole piece at the highest tier any part requires. An agent can run a specified test and return its raw output at the cheapest tier. Interpreting that output or deciding whether it verifies a fix starts above the cheapest tier. Capturing a screenshot and interpreting it both require the multimodal tier, even with exact browser steps.

Choose effort separately by how much the piece must work out for itself. Set it on every subagent where the harness supports it, so an inherited setting or model default does not decide the cost. If effort lives in predefined agent definitions, pick one that fits the required tier and effort. Where the harness or model offers no setting, proceed with its default. Report progress and outcomes without announcing dispatches. Discuss model choices, effort, or recommended session settings when the user asks.

- **Levels are relative.** Low, medium, and high map to the harness's levels. Reserve levels above high for work that already failed at high.
- **The vendor's starting point wins.** Use the documented starting effort when the vendor gives one for the specific model.
- **Retry on the next higher tier.** When a task fails, send it to a fresh subagent on the next higher available tier that meets the task's minimum, and include the earlier report or diagnosis in its packet. Only the flagship can retry on its own tier. An effort change by itself cannot replace a required tier increase. If no eligible retry tier is available, report the blocker. A provider refusal before work starts follows *One model stream at a time*.

## Keep with the Premium Model

- Decomposing ambiguous work into clean parallel slices.
- Architecture, product, and safety tradeoffs.
- Reading conflicting subagent reports and deciding what matters.
- Integrating partial implementations into one coherent result.
- Final review, risk assessment, and user-facing synthesis.

## Route Work to Subagents

1. Spot the heavy lifting — you can't predict token counts, but you can recognize the shapes that always burn them: large repo search, long logs, broad docs, repetitive edits.
2. Split independent work into subagents **before** reading everything yourself.
3. Route evidence collection, bounded edits, analysis, and any visual review by the tiers in *Model and Reasoning Effort*. Give a cheapest-tier agent exact instructions and ask for raw results.
4. Ask subagents for concise evidence such as files, line references, commands run, diffs, and stop conditions they hit. Ask about uncertainties when the packet calls for judgment.
5. Spend premium tokens on the decision layer: compare results, resolve conflicts, choose the implementation path, review the final patch.

Prefer parallel subagents when slices don't depend on each other. Keep blocking or highly coupled work local when the session meets the routing floor.

### One model stream at a time

Some providers allow only one model stream at a time. A provider error before work starts beside a running subagent, such as a rate or concurrency limit, is an availability issue. When the running subagent reports, start a fresh one with the same prompt, tier, and effort, alone. If that works, try the original parallelism again when enough work is ready. If the provider refuses another start beside running work, retry it alone, keep the parallelism that worked for the rest of the session, queue the rest, and tell the user once in one line. Probe higher concurrency only when the user asks. If the provider also refuses an isolated start, honor the task's minimum tier and report the blockage if it prevents completion. If work starts and then fails, follow the task retry rule.

## Handoff Packets

Write every delegated prompt as if the subagent has no useful chat context — because it doesn't. Each packet contains:

- The repo path and exact objective.
- The files, packages, or surfaces in scope, and anything explicitly **out** of scope.
- The evidence format to return: files, line refs, commands, diffs, failures, screenshots, and uncertainty.
- The verification commands or browser flows to run, plus what success should look like when that is knowable.
- Stop conditions: if the code doesn't match the prompt, a command fails after a reasonable retry, or the task needs out-of-scope files — **stop and report instead of improvising**. Stopping ends the run; the subagent does not wait for an answer.

## Subagents Are One-Shot

Every subagent gets one self-contained packet, does it, returns its report, and ends. This is a hard rule, not a default:

- **Never resume, message, or continue a subagent that has reported** (`SendMessage` in Claude Code, or the equivalent elsewhere). A follow-up, a correction, a retry, or a second round is a **new** subagent whose packet carries everything it needs, including the earlier report.
- **Never tell a subagent to wait** for your next instruction, for another subagent, or for the user. A question it cannot answer ends its run: it reports the question, and the answer goes to a new subagent.
- **Only the main session dispatches.** A subagent never starts another subagent or agent command-line run (`codex exec`, `claude -p`), so split the work before dispatch. Each start reloads the harness, project instructions, and skill list, and each handoff loses context. A subagent that reads this skill dispatches nothing and does that work itself, with grep and direct reads.
- **End every packet with:** "This is a single task. Return your report when you are done and end; nobody will send you further instructions. Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left. Run finite commands non-interactively (watch mode off, stdin closed); start long-lived services detached and check readiness with a bounded check instead of waiting for them to exit, and never kill an existing service you did not start. Before any destructive command (`kill`, `rm`, `git reset --hard`, `git clean`, etc.), inspect the exact target in a separate read-only check first and execute only with verified literal PIDs or paths — never inline `$(...)`, unverified `$VAR` interpolation, `pkill -f`, or `killall`. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and stop only the verified literal PID(s) and report if it stalls, waits for input, loops, or dies without finishing."

Why: a subagent's prompt cache can expire within minutes while it sits idle, far sooner than the orchestrator's. The next message to it then re-reads its whole history at full price — hundreds of thousands of tokens per turn on a codebase-heavy task. A fresh packet costs a fraction of that, and it carries only what the next step needs.

**Commands are classified, monitored by state, pre-validated before any destructive action, and you watch every in-flight subagent.** Separate **long-lived services** (`npm run dev`, local servers, databases, watchers — meant to stay alive even while idle; start detached with PID and log, verify readiness with a bounded check, never block waiting for them to exit, and never kill or restart one just because it is idle) from **finite commands** (tests, builds, linters, installs, scripts — meant to exit; run non-interactively with stdin closed and watch mode off, such as `< /dev/null`, `CI=true`, `--run`, `--watchAll=false`). Inside its run, a subagent's prompt cache expires about five minutes after its last model request, so any finite command that may run past three minutes starts in the background with its PID recorded and output and exit code going to a log (`( <command>; echo "EXIT=$?" ) > <log> 2>&1 < /dev/null & pid=$!`). The subagent checks it with a foreground loop capped at three minutes (`for i in $(seq 18); do (grep -q '^EXIT=' <log> || ! kill -0 "$pid" 2>/dev/null) && break; sleep 10; done; wc -c < <log>; tail -n 5 <log>`), never a bare `sleep` and never a monitor with no cap. On each check it reasons about the actual state instead of looping forever: keep waiting while the process is alive and making real forward progress (new test output, modules compiling, active CPU/I/O on a known-quiet step like linking), even on a long build; stop it safely and report if it died without writing `EXIT=`, is waiting on an interactive or watch prompt (re-run non-interactively), is looping on the same error, or is frozen with no progress across consecutive checks when that does not fit the command. **Before any destructive or irreversible command** (`kill`, `rm`, `git reset --hard`, `git clean`, `git worktree remove`, `git branch -D`, `docker rm`/`prune`, recursive `chmod`/`chown`), read and inspect the exact target in a separate read-only command first (`ps -o pid=,pgid=,ppid=,args= -p <pid>` and cwd for processes; `realpath` and `ls` for paths; `git status` / `git clean -n` / `docker ps` for state), then execute with the verified literal values only — never inline `$(...)`, unverified `$VAR` interpolation, unverified globs, `pkill -f`, or `killall`, and never `-<pgid>` unless that PGID is verified isolated from the shell, harness, and unrelated processes. As orchestrator, do not accept, review, or merge work until the subagent's final report arrives — but never assume silence means progress: track when each subagent started, arm **one** lightweight periodic check-in for the active batch (native one-shot timer/wakeup with early cancel when available, else an expiring background reminder or bounded `wait` timeout, canceled once the batch finishes), and inspect external state (harness task status/output, worktree activity, log growth, `ps`) rather than relying on messaging a blocked subagent. Leave progressing work running; stop a clearly stuck or looping subagent (pre-validating any cleanup command and never touching collateral session services) and retry once according to *Model and Reasoning Effort*, with the diagnosis in the fresh packet, before escalating; ask the user when long runtime is genuinely ambiguous.

## Vet Delegated Work

Before acting on a high-impact finding, opening a PR, or telling the user the work is done, reopen the important cited files, confirm the relevant line refs or failures, and review the final diff against the task. The premium model makes the final judgment on the evidence.

## Scenario Defaults

Use these examples to identify which part needs judgment and apply the routing rules to each part.

| Work | Mechanical work | Work requiring judgment |
|---|---|---|
| Research | Inventory named files or capture matching passages | Summarize findings or decide what evidence changes the plan |
| Coding | Apply fully specified edits | Design a patch, coordinate shared files, or review the result |
| Testing | Run prescribed commands or browser steps and capture text output | Choose checks, triage failures, decide whether a fix worked, or interpret screenshots at the multimodal tier |
| Debugging | Follow supplied reproduction steps and capture logs | Diagnose the cause or choose a fix |

## When Not to Delegate

Route fully specified mechanical edits to the cheapest tier regardless of size. Keep tightly coupled work requiring judgment or delicate validation with the premium model when the session meets the routing floor. Delegate to an eligible tier when the session falls below that floor.
