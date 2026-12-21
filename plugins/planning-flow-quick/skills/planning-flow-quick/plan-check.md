# Plan Check — one fresh subagent reads the plan cold, then against the code

The full `planning-flow` skill runs a zero-context reviewer, a cold implementer, and a second opinion on the agent's own decisions, each a separate subagent. A quick plan is one ticket, so one subagent does all three jobs in two passes. It still matters: it is what catches "the plan changes the title here, but the same title also appears in two other places".

## When it runs

After the draft is written and every question asked so far is answered, and never while a pending check could change the ticket: wait for the check, or for the user's answer to its permission request, unless the user deferred it.

## Who runs it

One fresh subagent, with no conversation history and no list of what you already checked. The cold read and the check against the code both require judgment. Start at Sonnet or Terra and route higher when warranted under `SKILL.md`, starting at Opus or Sol when the check needs to interpret non-text material. Prefer a **different model family from yours** when it offers the required tier. Set high reasoning effort internally where available and use the task retry rule if the check fails.

It receives exactly: the plan's *The ask* section as written, the path of the plan file, the repository path, and the list of decisions you made on the user's behalf (each with what was chosen and the alternative), with no argument for any of them. It is told to ignore the plan folder, which may hold a codebase map it should not trust.

## The prompt (fill the brackets, keep the rest)

> You are checking a short plan for a small coding change. You have the request, the plan, and read access to the repository at `<path>`. You have no other context, and that is deliberate. Ignore the `<plan folder>` folder except for the plan file itself. Do not edit anything.
>
> The request (the task, then the requester's own words):
> > <ask>
>
> The plan is at `<plan path>`.
>
> Pass 1, from the plan only, before opening any other file: (a) Restate the change in two sentences. (b) List every concrete thing you would still have to go and find before you could build it: exact strings, paths, the pattern to follow, commands, which existing test each acceptance criterion extends, where each edit goes.
>
> Pass 2, now open the repository. Assume the plan fails the request and prove it:
> 1. Every claim the plan makes about the code that is not true, with the file and line.
> 2. Every place the same thing appears that the plan does not cover (the same string, value, or behavior elsewhere).
> 3. Where the plan does not follow the pattern the surrounding code uses, and the example it should follow.
> 4. Every acceptance criterion whose named test does not exercise that surface, or that adds a new test where an existing one already performs most of its setup and actions.
> 5. Cases the plan does not handle: empty input, first run, existing data, an error from something it calls.
> 6. Anything the plan builds that the codebase, the standard library, or an installed dependency already provides.
> 7. Signs the change is bigger than one small ticket, judged by what it changes, never by what code it sits near: it removes or changes a field, endpoint, or format another system reads; changes data already stored; changes the rules that decide who is allowed in; adds work that runs at the same time where there was none; needs tickets that must land in order; or has no existing example to follow. An optional field added, a new call through a client the project already uses, or code that runs before or after a permission check without changing it is not a sign.
> 8. For each of these decisions made on the requester's behalf, whether it fits the request and whether it changes anything a user or another system would notice: <decisions, each with the alternative>.
>
> Return: the pass-1 list; then the pass-2 findings, however rare the failure, each with what is wrong, what must be true for it to happen and who can make it happen (anyone, only signed-in users, only staff, or nobody, because it needs a dependency to misbehave by itself), stated as facts, the evidence (file and line, or the plan's sentence), and whether fixing it changes what a user or another system would notice. Return empty lists if the plan holds; do not invent problems.
>
> This is a single task. Return your result when you are done and end; nobody will send you further instructions. Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left. Run finite commands non-interactively (watch mode off, stdin closed) and never block waiting for a service to exit. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and before any destructive command (`kill`, `rm`, etc.) inspect the exact target first and pass verified literal PIDs or paths only (never inline `$(...)`, unverified `$VAR`, `pkill -f`, or `killall`), stopping and reporting if a command stalls, waits for input, loops, or dies without finishing.

## Folding it in

Sort the pass-1 list. A **build-changing gap** is a fact that decides what gets built: an exact string, a path, a pattern, a command, a place where an edit goes, a test to extend. Fill each with the exact value in *Technical context*. The surrounding text of a file the implementer opens anyway to make the edit is not a gap.

For each pass-2 finding:

- A failure: first weigh it, as `SKILL.md` step 3 weighs a part that guards against one, checking its trigger in the code yourself. One the code or the platform already prevents is dropped, with the reason logged. One that needs a rare stall or a rare coincidence, and that the caller can recover from, is planned the cheap way, with the fuller fix on the question list and the cheap way recommended: leave it as it is when what the caller gets today already ends, shows, and lets them recover; otherwise the smallest error handling that makes the failure end, show, and say what to do next. One cheap way, never both. One that would lose or corrupt data, open a security or access gap, or return a wrong result with no error gets the real fix, and is still asked, with how rare it is. One ordinary use hits goes on through the bullets below.
- A correction, or a fix that keeps the plan doing what the ask wants (making the asked-for behavior actually happen counts): rewrite the plan and log it as your decision with the reason.
- A fix that changes what a user or another system would notice beyond the ask, or a decision of yours the check shows changes such behavior: it goes on the question list, in the `question-format.md` shape, with the suggested fix as the recommendation.
- A sign from item 7: judge it as *Too big for a quick plan* in `SKILL.md` says. When the user has already declined the full flow, it goes under *Gotchas and caveats*, never into another offer.

Never write "the check found" anywhere in the plan.

When a gap was filled or a fact corrected, run the check **once more** with a **new** subagent given the rewritten plan. Route the check of the rewritten plan as a new task so a reader sees it cold. If the second check still lists a build-changing gap, that is the *The plan does not converge* sign. No third check: warn, fill what you can, and list what remains under *Gotchas and caveats*.

## The fast plan review (only when the user picks it)

At presentation, offer one review of the finished plan in one plain line: **fast or none**, with your recommendation. Run it only on a yes, and only once.

- **`adversarial-review-fast` installed:** run it as written, with the plan file as the change under review and the plan's *The ask* section as the brief (the standard the plan must meet). A plan is sized by the code its ticket would touch, not by its own lines. Its last step, putting every finding to the user, does not run here: take its findings and fold them in as above.
- **Not installed:** dispatch one fresh subagent using the same review tier and effort rules as the plan check above, with the ask (marked as the brief), the plan file, the repository path, the scope rule and output format below, and two charters: *Ask conformance* ("List every requirement in the brief before reading the plan, then check each: addressed, missing, different, or added unasked — including a plan that carries a decision past the subject it was about.") and *Premise* ("Assume the plan does exactly what the brief asks; show the concrete case where it still goes wrong: the empty or first-run case, existing data that does not fit, a false assumption about the code. A fix that would add something the brief never named is beyond the ask, low severity, not a design error; a behavior the brief shows the user chose is wrong only with a concrete harm the choice did not weigh.").

**Scope rule (verbatim):**

> The brief is the request this plan must satisfy. Something the brief lists as a non-goal is not a finding. A decision in the brief covers the subject it was made about: a plan that carries it to another subsystem or another kind of item is work nobody agreed to — report it. The brief bounds scope; it never establishes correctness: if the plan does exactly what the request asks and the result would still be wrong, report it and set `design_is_wrong: true`. House rules quoted in the brief are facts about how the team builds and ships: a finding whose only harm needs one to be false (a rollback path when the team only rolls forward) is not a finding. A limit, cap, timeout, or index needs a load the brief, the code, or a measurement states; without one, rate it low and title it `Watch after launch:`, the one case where a missing trigger lowers the rating. A time limit that only makes a stuck wait end, so the caller is told it failed, is error handling rather than a limit sized for load, and this rule does not hold it back. Assume the plan is broken and prove it; return `[]` if you cannot.

**Output format (verbatim):** a JSON array of `{title, location "section or path:line", severity "high|medium|low", what_is_wrong, what_could_go_wrong, trigger, evidence, suggested_change, changes_user_visible_behavior, design_is_wrong}`, where `trigger` is what must be true for the failure to happen and who can make it happen (anyone, only signed-in users, only staff, or nobody, because it needs a dependency to misbehave by itself), stated as facts; `severity` is how bad the consequence is, never how likely; and `evidence` is the exact sentence quoted from the plan, the code it was checked against, and the numbered steps to the failure. Report a failure however rare it is.

The prompt ends: "Before a finding goes in, fill its evidence; a finding you cannot fill, you drop. This is a single task. Return your result when you are done and end; nobody will send you further instructions. Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left. Run finite commands non-interactively (watch mode off, stdin closed) and never block waiting for a service to exit. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and before any destructive command (`kill`, `rm`, etc.) inspect the exact target first and pass verified literal PIDs or paths only (never inline `$(...)`, unverified `$VAR`, `pkill -f`, or `killall`), stopping and reporting if a command stalls, waits for input, loops, or dies without finishing."

Check only that each quoted sentence is in the plan, then fold the findings in as above. No second review.
