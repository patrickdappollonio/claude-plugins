# Gathering the Evidence

A simplification pass has two kinds of work with very different token costs: **finding** (which functions exceed the complexity threshold, which pairs share a shape, which comments narrate, who calls what) and **comprehending** (why the code is this way, whether a split preserves behavior, whether two functions are really equivalent). Spend accordingly.

**Ask the user how much parallelism they want before fanning out.** One question, once: how many subagents may run at a time, and which model tiers are available. Parallel agents cost tokens the user is paying for and CPU on a machine they may be using; do not pick a number for them. The provider may allow fewer at once than they gave: a finder that fails at once beside a running one, or with a provider error before any work (a refused or dropped connection, a rate or concurrency limit, an "overloaded" or "already in progress" error), is first too much parallelism, not a failed task. Wait until the running finders report, then start it again alone as a new finder with the same prompt, and the next time two or more are ready, start them side by side once more; if one is refused again the same way, hold the level that many were running at for the rest of the session and tell the user once in one line. A refusal that does not repeat changes nothing; a finder that fails after real work, or for a cause in the task itself, is an ordinary failure.

**Route by task, not by habit:**

| Task | Tier | Reasoning effort | Anthropic harness | OpenAI harness |
|---|---|---|---|---|
| Pattern finding: complexity counts, same-shape candidates, call sites, narrating-comment grep | Cheap | low | Haiku, Sonnet | Luna |
| Bounded reading: summarize one function's branches, list its callers with context | Mid | low | Sonnet | Terra |
| Comprehension and judgment: is this pair equivalent, does this split preserve behavior, what is this fence for | Premium | high | Opus, Fable | Sol, Terra |
| Making and verifying the change | Premium — the model running this skill | the session's own | | |

The split is by relative cost within whatever provider you are running, not by brand; when these names are stale, apply the same rule — the most expensive model takes the judgment seat, the cheaper tiers take the bounded heavy lifting. Cheap models find, premium models decide.

**Set the reasoning effort on every subagent and name it beside the model.** Low, medium, and high map to whatever the harness calls its levels; a level above high is only for a piece that already failed at high. A wrong result is retried one effort level up before a tier up, or a tier up at once when no higher effort exists. Where the harness or the model has no effort setting, say so.

**Keep with the premium model:** deciding which functions are worth splitting or merging, judging whether two functions are equivalent, reading conflicting finder reports and deciding what matters, making the change, running the pinning tests, and writing the user-facing summary.

**Delegate to cheap subagents:** repo-wide searches, complexity inventories, caller lists, same-shape candidate lists, comment red-flag sweeps, and reducing long tool output to the lines that matter. Split independent slices *before* reading everything yourself, and run them in parallel only up to the limit the user gave.

**Write each handoff as if the subagent has no context — it doesn't.** Every delegated prompt states: the repo path and the exact objective; the files or directories in scope and anything explicitly out of scope; the evidence format to return — file paths, line numbers, the command run, the number counted, and any uncertainty; and stop conditions — if the code does not match the prompt, a command fails after one retry, or the task needs out-of-scope files, **stop and report instead of improvising**. A finder that returns "probably around 15" or "looks similar" has returned nothing; ask a new finder for the count and the diff.

**Every subagent is one-shot, commands are monitored by state, destructive commands are pre-validated, and you watch every finder.** Each finder gets one self-contained task, returns its evidence, and ends; end every prompt with "This is a single task. Return your evidence when you are done and end; nobody will send you further instructions. Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left. Run finite commands non-interactively (watch mode off, stdin closed) and never block waiting for a service to exit. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and before any destructive command (`kill`, `rm`, etc.) inspect the exact target first and pass verified literal PIDs or paths only (never inline `$(...)`, unverified `$VAR`, `pkill -f`, or `killall`), stopping and reporting if a command stalls, waits for input, loops, or dies without finishing." A follow-up — a recount, a wider search, the diff it left out — goes to a **new** subagent with the earlier result in its prompt. Never resume, message, or continue one that has reported (`SendMessage` in Claude Code, or the equivalent elsewhere), and never tell one to wait for your next instruction: an idle subagent's prompt cache expires within minutes, so every later message re-reads its whole history at full price. Keep one coarse watchdog check-in armed while finders run (canceled when they finish) and inspect external state if one goes quiet before stopping or replacing it without touching unrelated session services.

**Do not delegate** a task that is tiny, tightly coupled to the change you are making, or one where the validation itself needs judgment — the coordination costs more than it saves.

**If the harness has one model or no subagents,** do the finding programmatically instead of by reading: `grep`/`rg` for branch keywords and comment red flags, `wc -l` for length, the project's complexity tool (`radon`, `gocyclo`, `eslint` `complexity`, `lizard`) for counts, and `grep -rn 'functionName('` for callers. Read a file whole only when the question is about its meaning. Token spend is a cost the user bears; every file read that a search could have answered is waste.

**Verify every finding yourself before acting on it.** A subagent's report is a lead, not a fact — a cheap model cannot reliably tell a true positive from a false one, and it will state both with the same confidence. Before any finding turns into an edit, the model running this skill must:

- Open the reported location and confirm the pattern is there as described
- Recount a reported complexity number, or re-run the tool that produced it
- Re-diff a reported equivalent pair line by line — "they look the same" from a finder is exactly the case that hides a behavioral difference
- Re-run any test or differential check a subagent claims passed, and read the output, not the summary

A finding you have not reproduced is a hypothesis. Report it as one if you report it at all, and never make a change on its strength alone.
