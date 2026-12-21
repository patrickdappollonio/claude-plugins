# Gathering the Evidence

A simplification pass can collect raw evidence cheaply. Deciding what it means and whether a change would preserve behavior requires judgment.

**Ask the user how much parallelism they want before fanning out.** Ask once and check available models in the harness. The provider may allow fewer at once. If the provider refuses a finder before any work (a refused or dropped connection, a rate or concurrency limit, an "overloaded" or "already in progress" error), wait for the running finders to report, then start a fresh finder alone with the same prompt, tier, and effort. That check does not count as a task retry. If it starts, the next time two or more are ready, start them side by side once more. If a refusal recurs, hold the level that many were running at for the rest of the session and tell the user once in one line. If the provider still refuses to start the finder alone, report the provider blocker. A finder that starts and fails at the task follows the retry rule below.

| Task | Starting tier | Reasoning effort |
|---|---|---|
| Fully specified mechanical work: exact code or text edits, complexity-tool counts, raw call-site lists or comment matches, fixed commands with raw output | Cheapest | Low for searches, command runs, and raw capture. Medium for bounded edits. |
| Reasoning: summarize a function's branches, interpret tool output, classify a comment, determine whether a pair is equivalent, or decide what a test proves | Above cheapest. Raise one tier at a time as the task needs more judgment. | Medium or high |
| Multimodal work: producing or inspecting images, screenshots, audio, or video | Second-highest (Opus or Sol). Only the flagship (Fable or Astra) can take over when the second-highest tier is insufficient or unavailable. | As the work requires |

Use the provider's tier order, ascending from Haiku through Sonnet and Opus to Fable, or from Luna through Terra and Sol to Astra. Use the same relative ordering as names change. Split mechanical work from judgment when the pieces stand on their own or run them together on the highest tier the job needs. If no available tier meets the minimum for a task, report the blocker.

**Retry a failed task with a fresh one-shot agent** carrying the earlier report on the next higher available tier that meets the task's minimum. Only the flagship can retry at the same tier. Increasing effort alone does not count. Report the blocker if no eligible retry tier is available.

**Set reasoning effort internally when supported.** Map low, medium, and high to the harness's settings, or pick a predefined agent with the right model and effort. Use an effort above high only after a run at high failed. Keep user updates focused on progress and findings. Discuss routing or effort when asked.

**Keep the simplification decisions and change with the skill's lead.** The agent running this skill decides what to split or merge, resolves conflicting reports, makes and verifies the simplification, and reports the result. Decisions about whether evidence proves equivalence or tests passed use a tier above the cheapest.

**Delegate evidence collection to the cheapest tier.** Give it fixed searches, complexity commands, caller lists, same-shape candidate searches with a specified pattern, and raw comment matches. If a finder has to choose which lines matter or summarize tool output, give that task to a tier above the cheapest. Split independent slices before reading everything yourself and keep to the user's parallelism limit.

**Write each handoff as if the subagent has no context — it doesn't.** Every delegated prompt states: the repo path and the exact objective; the files or directories in scope and anything explicitly out of scope; the evidence format to return — file paths, line numbers, the command run, the number counted, and any uncertainty; and stop conditions — if the code does not match the prompt, a command fails after one retry, or the task needs out-of-scope files, **stop and report instead of improvising**. A finder that returns "probably around 15" or "looks similar" has returned nothing. Ask a new finder at the retry tier for the count and the diff.

**Every subagent is one-shot, commands are monitored by state, destructive commands are pre-validated, and you watch every finder.** Each finder gets one self-contained task, returns its evidence, and ends; end every prompt with "This is a single task. Return your evidence when you are done and end; nobody will send you further instructions. Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left. Run finite commands non-interactively (watch mode off, stdin closed) and never block waiting for a service to exit. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and before any destructive command (`kill`, `rm`, etc.) inspect the exact target first and pass verified literal PIDs or paths only (never inline `$(...)`, unverified `$VAR`, `pkill -f`, or `killall`), stopping and reporting if a command stalls, waits for input, loops, or dies without finishing." A follow-up — a recount, a wider search, the diff it left out — goes to a **new** subagent with the earlier result in its prompt. Never resume, message, or continue one that has reported (`SendMessage` in Claude Code, or the equivalent elsewhere), and never tell one to wait for your next instruction: an idle subagent's prompt cache expires within minutes, so every later message re-reads its whole history at full price. Keep one coarse watchdog check-in armed while finders run (canceled when they finish) and inspect external state if one goes quiet before stopping or replacing it without touching unrelated session services.

Keep tiny or tightly coupled decisions and validation that requires judgment in the main session if it meets the task's minimum tier. Fully specified mechanical edits start at the cheapest tier regardless of size.

**If the harness has one model or no subagents,** do the finding programmatically instead of by reading: `grep`/`rg` for branch keywords and comment red flags, `wc -l` for length, the project's complexity tool (`radon`, `gocyclo`, `eslint` `complexity`, `lizard`) for counts, and `grep -rn 'functionName('` for callers. Read a file whole only when the question is about its meaning. Token spend is a cost the user bears; every file read that a search could have answered is waste.

**Verify every finding yourself before acting on it.** Treat a subagent's report as a lead until you can reproduce it. Before any finding turns into an edit, the model running this skill must:

- Open the reported location and confirm the pattern is there as described
- Recount a reported complexity number, or re-run the tool that produced it
- Re-diff a reported equivalent pair line by line — "they look the same" from a finder is exactly the case that hides a behavioral difference
- Re-run any test or differential check a subagent claims passed, and read the output, not the summary

A finding you have not reproduced is a hypothesis. Report it as one if you report it at all, and never make a change on its strength alone.
