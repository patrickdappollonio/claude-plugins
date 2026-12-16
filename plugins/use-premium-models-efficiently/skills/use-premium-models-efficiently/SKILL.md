---
name: use-premium-models-efficiently
description: Use when running a premium model (Claude Fable, Claude Opus, GPT Sol, or similar) on codebase-heavy or token-heavy work and the user wants it to orchestrate research, coding, and testing while cheaper subagents (Sonnet, Haiku, Terra, Luna, or similar) do bounded heavy lifting.
---

# Use Premium Models Efficiently

The premium model is the orchestrator, architect, synthesizer, and final judge. Cheaper subagents do the token-heavy research, coding, testing, and summarization that doesn't require its full judgment.

```mermaid
flowchart TB
    input["User goal<br>repo context<br>constraints"] --> premium["Premium model<br>orchestrator + judge<br>plan, tradeoffs, synthesis"]
    premium --> result["Integrated result<br>final review<br>user answer + next action"]
    premium <--> research["Lighter agents<br>research scans<br>docs, APIs, repo map"]
    premium <--> coding["Lighter agents<br>bounded coding<br>patches, refactors"]
    premium <--> testing["Lighter agents<br>testing passes<br>scripts, browser, logs"]
```

## Which Models Are Which

The split is by relative cost within whatever provider you're running, not by brand:

| Provider | Premium (orchestrator + judge) | Cheaper (subagents) |
|---|---|---|
| Anthropic | Claude Fable, Claude Opus | Claude Sonnet, Claude Haiku |
| OpenAI | GPT Sol | GPT Terra, GPT Luna |

Model families evolve; when these names are stale, apply the same rule — the most expensive available model takes the judgment seat, the cheaper tiers take the bounded heavy lifting.

## Model and Reasoning Effort

Reasoning effort, how long a model thinks before it answers, drives cost alongside the model. Pick both for each piece of work. Choose the effort by how much the piece must work out for itself, not by how important it is:

| Work | Model tier | Reasoning effort |
|---|---|---|
| Search, inventory, running tests, reducing logs | Cheapest tier | Low |
| A bounded edit the packet fully specifies | Cheaper tier | Medium |
| Hard or coupled work, a subtle bug | One tier below the orchestrator | High |
| Review or second opinion | One tier below the orchestrator, or another model family | High |

**Set the reasoning effort on every subagent you start, and name it beside the model when you dispatch** ("Sonnet, medium effort"). Never leave it unset: with nothing set, a harness may pass your own effort down to the cheap subagent or fall back to that model's default, so an unset effort is never the cheap choice by accident. Do what the harness allows:

- **Effort can be set on each subagent you start:** set it, every time.
- **Effort lives only in predefined agent definitions:** pick the definition whose model and effort fit the piece, or tell the user none does.
- **The harness has no setting:** say so in the same sentence that names the model, and do not claim an effort you did not set.

A model that accepts no effort setting runs without one; say so where you name it.

- **Levels are relative.** Low, medium, and high map to whatever the harness calls its levels. Any level above high, whatever its name, is never a starting point: use it only for a piece that already failed at high.
- **The vendor's starting point wins.** When a vendor's documentation gives a different starting effort for a specific model, start there instead of at the table's level.
- **Retry one effort level up before one tier up.** A piece that comes back wrong goes to a new subagent on the same model at the next effort level, with the earlier report in its packet. It moves up a model tier only when the higher effort also fails, or at once when the model accepts no effort setting or the piece already ran at the harness's top level. A subagent the provider refused to start beside a running one is not a piece that came back wrong; it is started again alone once the running one reports (see *One model stream at a time*).
- **Your own effort is advice only.** You cannot change your session's setting, so tell the user once, when the work is first split or the first subagent goes out, in one line, what effort suits this session and why (for example, high, because the work is hard and coupled and every judgment rests on you).

## Keep with the Premium Model

- Decomposing ambiguous work into clean parallel slices.
- Architecture, product, and safety tradeoffs.
- Reading conflicting subagent reports and deciding what matters.
- Integrating partial implementations into one coherent result.
- Final review, risk assessment, and user-facing synthesis.

## Delegate to Cheaper Subagents

1. Spot the heavy lifting — you can't predict token counts, but you can recognize the shapes that always burn them: large repo search, long logs, broad docs, repetitive edits.
2. Split independent work into subagents **before** reading everything yourself.
3. Use cheaper models for research scans, inventory, search summaries, narrow bug hunts, browser/testing passes, test-output reduction, and bounded code edits, each at the tier and reasoning effort *Model and Reasoning Effort* gives.
4. Ask subagents for concise evidence: files, line references, commands run, diffs, uncertainties, and stop conditions they hit.
5. Spend premium tokens on the decision layer: compare results, resolve conflicts, choose the implementation path, review the final patch.

Prefer parallel subagents when slices don't depend on each other. Keep blocking or highly coupled work local.

### One model stream at a time

Some providers allow only one model stream at a time, so an error from opening a second subagent while one is running is read first as needing less parallelism, not as a failure. When a subagent started beside a running one fails at once, or fails with a provider error before doing any work (refused connection, rate or concurrency limit, "overloaded", "already in progress", empty or aborted response): do not count it as a failed piece, do not retry it beside the running one, do not send it up an effort level or a model tier, and do not escalate. Wait until the running one reports, then start the failed piece again as a new subagent with the same prompt, alone. If it runs alone, the provider does not support that much parallelism: run at the level that worked for the rest of the session, queue the rest, note it, tell the user once in one line, and do not probe higher unless the user asks. If it fails alone too, it is a real failure, handled as any other; this check does not count as a retry.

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

**Commands are classified, monitored by state, pre-validated before any destructive action, and you watch every in-flight subagent.** Separate **long-lived services** (`npm run dev`, local servers, databases, watchers — meant to stay alive even while idle; start detached with PID and log, verify readiness with a bounded check, never block waiting for them to exit, and never kill or restart one just because it is idle) from **finite commands** (tests, builds, linters, installs, scripts — meant to exit; run non-interactively with stdin closed and watch mode off, such as `< /dev/null`, `CI=true`, `--run`, `--watchAll=false`). Inside its run, a subagent's prompt cache expires about five minutes after its last model request, so any finite command that may run past three minutes starts in the background with its PID recorded and output and exit code going to a log (`( <command>; echo "EXIT=$?" ) > <log> 2>&1 < /dev/null & pid=$!`). The subagent checks it with a foreground loop capped at three minutes (`for i in $(seq 18); do (grep -q '^EXIT=' <log> || ! kill -0 "$pid" 2>/dev/null) && break; sleep 10; done; wc -c < <log>; tail -n 5 <log>`), never a bare `sleep` and never a monitor with no cap. On each check it reasons about the actual state instead of looping forever: keep waiting while the process is alive and making real forward progress (new test output, modules compiling, active CPU/I/O on a known-quiet step like linking), even on a long build; stop it safely and report if it died without writing `EXIT=`, is waiting on an interactive or watch prompt (re-run non-interactively), is looping on the same error, or is frozen with no progress across consecutive checks when that does not fit the command. **Before any destructive or irreversible command** (`kill`, `rm`, `git reset --hard`, `git clean`, `git worktree remove`, `git branch -D`, `docker rm`/`prune`, recursive `chmod`/`chown`), read and inspect the exact target in a separate read-only command first (`ps -o pid=,pgid=,ppid=,args= -p <pid>` and cwd for processes; `realpath` and `ls` for paths; `git status` / `git clean -n` / `docker ps` for state), then execute with the verified literal values only — never inline `$(...)`, unverified `$VAR` interpolation, unverified globs, `pkill -f`, or `killall`, and never `-<pgid>` unless that PGID is verified isolated from the shell, harness, and unrelated processes. As orchestrator, do not accept, review, or merge work until the subagent's final report arrives — but never assume silence means progress: track when each subagent started, arm **one** lightweight periodic check-in for the active batch (native one-shot timer/wakeup with early cancel when available, else an expiring background reminder or bounded `wait` timeout, canceled once the batch finishes), and inspect external state (harness task status/output, worktree activity, log growth, `ps`) rather than relying on messaging a blocked subagent. Leave progressing work running; stop a clearly stuck or looping subagent (pre-validating any cleanup command and never touching collateral session services) and retry once with a fresh subagent carrying the diagnosis before escalating; ask the user when long runtime is genuinely ambiguous.

## Vet Delegated Work

Treat subagent reports as leads, not facts. Before acting on a high-impact finding, opening a PR, or telling the user the work is done, reopen the important cited files, confirm the relevant line refs or failures, and review the final diff against the task. Lighter agents gather signal; truth-judgment stays with the premium model.

## Scenario Defaults

Soft defaults, not rigid rules:

| Work | Lighter agents do | Premium model does |
|---|---|---|
| Research | Scan docs, prior art, APIs, repo surfaces | Decide what evidence changes the plan |
| Coding | Bounded edits, candidate patches | Shared-file coordination, integration, final review |
| Testing | Run targeted tests, browser flows, screenshots; reduce logs; report exact commands, failures, and whether failures look flaky, environmental, or real | Choose the validation direction and the checks that matter; judge the signal |
| Debugging | Cluster logs, reproduce issues, try small fixes | Decide which diagnosis is most trustworthy |

## When Not to Delegate

If a task is tiny, highly coupled, or the validation itself needs delicate judgment, keep it with the premium model — delegating would cost more in coordination than it saves.
