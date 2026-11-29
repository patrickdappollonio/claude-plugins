---
name: use-premium-models-efficiently
description: Use when running a premium model (Claude Fable, Claude Opus, GPT-5.6 Sol, or similar) on codebase-heavy or token-heavy work and the user wants it to orchestrate research, coding, and testing while cheaper subagents (Sonnet, Haiku, Terra, Luna, or similar) do bounded heavy lifting.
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

The split is by relative cost within whatever provider you're running, not by brand. As of mid-2026:

| Provider | Premium (orchestrator + judge) | Cheaper (subagents) |
|---|---|---|
| Anthropic | Claude Fable, Claude Opus | Claude Sonnet, Claude Haiku |
| OpenAI | GPT-5.6 Sol | GPT-5.6 Terra, GPT-5.6 Luna |

Model families evolve; when these names are stale, apply the same rule — the most expensive available model takes the judgment seat, the cheaper tiers take the bounded heavy lifting.

## Keep with the Premium Model

- Decomposing ambiguous work into clean parallel slices.
- Architecture, product, and safety tradeoffs.
- Reading conflicting subagent reports and deciding what matters.
- Integrating partial implementations into one coherent result.
- Final review, risk assessment, and user-facing synthesis.

## Delegate to Cheaper Subagents

1. Spot the heavy lifting — you can't predict token counts, but you can recognize the shapes that always burn them: large repo search, long logs, broad docs, repetitive edits.
2. Split independent work into subagents **before** reading everything yourself.
3. Use cheaper models for research scans, inventory, search summaries, narrow bug hunts, browser/testing passes, test-output reduction, and bounded code edits.
4. Ask subagents for concise evidence: files, line references, commands run, diffs, uncertainties, and stop conditions they hit.
5. Spend premium tokens on the decision layer: compare results, resolve conflicts, choose the implementation path, review the final patch.

Prefer parallel subagents when slices don't depend on each other. Keep blocking or highly coupled work local.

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
- **End every packet with:** "This is a single task. Return your report when you are done and end; nobody will send you further instructions. Run finite commands non-interactively (watch mode off, stdin closed); start long-lived services detached and check readiness with a bounded check instead of waiting for them to exit, and never kill an existing service you did not start. Before any destructive command (`kill`, `rm`, `git reset --hard`, `git clean`, etc.), inspect the exact target in a separate read-only check first and execute only with verified literal PIDs or paths — never inline `$(...)`, unverified `$VAR` interpolation, `pkill -f`, or `killall`. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and stop only the verified literal PID(s) and report if it stalls, waits for input, loops, or dies without finishing."

Why: a subagent's prompt cache can expire within minutes while it sits idle, far sooner than the orchestrator's. The next message to it then re-reads its whole history at full price — hundreds of thousands of tokens per turn on a codebase-heavy task. A fresh packet costs a fraction of that, and it carries only what the next step needs.

**Commands are classified, monitored by state, pre-validated before any destructive action, and you watch every in-flight subagent.** Separate **long-lived services** (`npm run dev`, local servers, databases, watchers — meant to stay alive even while idle; start detached with PID and log, verify readiness with a bounded check, never block waiting for them to exit, and never kill or restart one just because it is idle) from **finite commands** (tests, builds, linters, installs, scripts — meant to exit; run non-interactively with stdin closed and watch mode off, such as `< /dev/null`, `CI=true`, `--run`, `--watchAll=false`). Inside its run, a subagent's prompt cache expires about five minutes after its last model request, so any finite command that may run past three minutes starts in the background with its PID recorded and output and exit code going to a log (`( <command>; echo "EXIT=$?" ) > <log> 2>&1 < /dev/null & pid=$!`). The subagent checks it with a foreground loop capped at three minutes (`for i in $(seq 18); do (grep -q '^EXIT=' <log> || ! kill -0 "$pid" 2>/dev/null) && break; sleep 10; done; wc -c < <log>; tail -n 5 <log>`), never a bare `sleep` and never a monitor with no cap. On each check it reasons about the actual state instead of looping forever: keep waiting while the process is alive and making real forward progress (new test output, modules compiling, active CPU/I/O on a known-quiet step like linking), even on a long build; stop it safely and report if it died without writing `EXIT=`, is waiting on an interactive or watch prompt (re-run non-interactively), is looping on the same error, or is frozen with no progress across consecutive checks when that does not fit the command. **Before any destructive or irreversible command** (`kill`, `rm`, `git reset --hard`, `git clean`, `git worktree remove`, `git branch -D`, `docker rm`/`prune`, recursive `chmod`/`chown`), read and inspect the exact target in a separate read-only command first (`ps -o pid=,pgid=,ppid=,args= -p <pid>` and cwd for processes; `realpath` and `ls` for paths; `git status` / `git clean -n` / `docker ps` for state), then execute with the verified literal values only — never inline `$(...)`, unverified `$VAR` interpolation, unverified globs, `pkill -f`, or `killall`, and never `-<pgid>` unless that PGID is verified isolated from the shell, harness, and unrelated processes. As orchestrator, do not accept, review, or merge work until the subagent's final report arrives — but never assume silence means progress: track when each subagent started, arm **one** lightweight periodic check-in for the active batch (native one-shot timer/wakeup with early cancel when available, else an expiring background reminder or bounded `wait` timeout, cancelled once the batch finishes), and inspect external state (harness task status/output, worktree activity, log growth, `ps`) rather than relying on messaging a blocked subagent. Leave progressing work running; stop a clearly stuck or looping subagent (pre-validating any cleanup command and never touching collateral session services) and retry once with a fresh subagent carrying the diagnosis before escalating; ask the user when long runtime is genuinely ambiguous.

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
