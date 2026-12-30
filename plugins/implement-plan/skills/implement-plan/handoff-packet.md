# Handoff Packet

The prompt every executor receives. Executors have **no chat context**: nothing you know reaches them unless it is in the packet. Write it as if to a capable contractor who has never seen the project or the conversation.

**Every executor is one-shot.** It runs the packet, returns its evidence, and ends. Nobody replies to it: a pause is the end of its run, not a wait. When the slice needs more — a gap from conformance, the user's answer to a pause, a fix after the review — a **new** executor gets a new packet with that gap or answer in it, plus the slice branch and the commits already on it. Never resume, message, or continue a finished executor (`SendMessage` in Claude Code, or the equivalent elsewhere): its prompt cache expires within minutes of going idle, so every message to it re-reads its whole history at full price. The same expiry hits an executor that sits silent on a slow command inside its run, which is why the discipline block carries the long-command heartbeat. An executor never starts another subagent or agent command-line run: it does the whole slice itself, and a slice too big for one run is split before dispatch.

## What goes in, in this order

1. **Repo path and branch.** The worktree path and the slice branch ("Work only inside this directory"), or, when the harness provisions the executor's own working copy at dispatch time, the starting commit to verify (`git log -1 --oneline`), the slice branch to work on, and an instruction to report its checkout path and branch back. Then the scratch folder you made for this executor (rule 8 in `SKILL.md`), by its full path: you create it before the dispatch and remove it when the executor reports, fails, or is stopped.
2. **The plan section, verbatim.** Copy the slice's part of the plan word for word — never paraphrase, a paraphrase is where requirements drift. Include the plan's non-goals and any item marked *undecided by the user*, with the instruction: **do not decide undecided items; leave them out and report them.**
3. **Scope.** Files and surfaces in scope; files explicitly out of scope (other slices' files, shared config the orchestrator owns).
4. **Announced deviations** already agreed with the user, if any.
5. **Earlier work on this slice**, when this is not the first executor on it: the commits already on the slice branch, and the conformance gap list or the user's answer that sends this run out, quoted.
6. **Testing and documentation rules** (below), plus the repo's actual test command, layout, any integration/E2E convention you found, and where its documentation lives (README, `docs/`, help text, CHANGELOG, specs).
7. **The executor discipline** (below), verbatim.
8. **Evidence to return** (below).
9. **Stop conditions** (below).

Parallel slices should not share files. When two slices must touch the same file (a dispatch table, a router, a `switch` in the CLI entry point), either serialize them or name the shared file in both packets as *append-only in your own section* and own the merge yourself — the conflict is the orchestrator's, never an executor's to resolve by editing the other slice.

## Testing and documentation rules

The floor is fixed and has these parts — TDD, a map of the existing tests before any new one, and documentation in the same diff; the tiers above it are whatever the user chose at G1. Include every floor block verbatim, then only the tiers that apply:

> **TDD is mandatory.** For every behavior: write a unit test, run it and watch it fail for the right reason, write the minimum code to pass, run it green, refactor with tests green. Tests written after the code do not count — if you notice code without a failing test behind it, delete the code and start that step over.
>
> Do not add test infrastructure for this task alone. Test the behavior this slice changes; do not backfill unrelated coverage.
>
> **A test must be able to disagree with the code, and only about behavior.** Write every expected value down as a literal you worked out from the plan on a small input. Never produce it with the code's own formula, a production helper, or an imported constant: both sides then move together and the test passes whatever the code does. This holds when the plan says to reuse existing wording or logic — reuse it in the code, and state the expected result in the test as a literal. Assert what the plan fixes and a caller can observe: results, errors, effects on collaborators, the facts a message must carry. Do not assert which helper ran, call order the plan does not require, a constant against its own value, every word of an output when the plan fixes only some of it, or a repo sample file someone will edit. Before keeping an assertion, name a rewrite with the same behavior that would turn it red; if you can, loosen it.
>
> **Never write a test that a removal took effect.** A test that asserts a deleted function, flag, file, or module is gone, or absent from its old path, can never fail again: removed code does not change. The same holds for a test of the platform (a `<button>` renders, a stdlib call works), of what the type system already guarantees, or of what a mock of the unit under test returns. If no edit to the code could turn a test red, do not write it. A removal's proof is the suite: delete the removed behavior's own tests and any production code that existed only for them, then run the remaining tests green. TDD for a removal is that run, not a new test.
>
> **Assert a count only when someone outside the code is promised that number.** How many times a query, subquery, helper, mock, or file read runs is how the code works, not what a caller gets: one harmless extra query turns the test red, the next person bumps the number, and the test guards nothing. That holds when the plan names the count as its method ("fetch them in one joined query"); a call count on a collaborator is not an effect on it. Only the plan, a documented API, or an upstream dependency's contract makes a promise; a test name or a feature the code happens to have does not. A cache is asserted by what it returns: change what the source would return between two calls and assert the second call still gets the first value. Assert the result instead: the rows, the returned value, the error. A count stays only when it is the contract: a consumer is promised it (the card is charged once, one email goes out), or an upstream dependency fixes it (the gateway accepts at most three submissions per transaction, so the test asserts three attempts and no fourth). When the plan's goal is to stop work growing with input (a query per row), assert that it does not grow: run the same call on one row and on many, and assert the two counts are equal, never a literal count.
>
> **A bug fix does not automatically earn a new test.** First find what let the bug through. It is one of two things:
>
> - **An existing assertion already exercises that input and expects the wrong value.** Correct that assertion in place. It is your failing test: run it, watch it fail, fix the code. Add no second test on the same input; that is a duplicate. If the correction makes the test's name or description untrue of what it now checks, rename or reword it in the same edit; never move the assertion elsewhere to keep the old name.
> - **Nothing exercised the behavior.** That is a genuine gap, and it gets one case. Where the case goes is decided by the test map below, like any other new case: into the existing test when the share is 60% or more, a new test otherwise.
>
> **Name every test for the behavior it checks, never for the ticket.** No ticket ID, issue number, or the word "regression" in a test name, a case name, or a test comment. Before you report, grep the test lines you added for the ticket IDs in your task and for `regress`, and expect no hits. A ticket that asks for coverage so the bug stays fixed is asking for the corrected assertion or the filled gap, and gets nothing more.
>
> **Do not add a gate.** A coverage threshold, a new required CI job, a lint rule raised to an error, a pre-commit or release check: none is added unless the plan section asks for one. Name the gate you would add in your report and leave it out. For every case you keep, be able to name the one change to this slice's code that would make it fail while every other case stays green; that sentence goes in your report.

> **Map the existing tests before writing one, and count the overlap.** Before the mini-plan, find every test that already exercises the surface this slice changes. The surface is the command, function, endpoint, or type the code change lands in — never the feature. Grep the test directories for those names and for the fixture and helper names their tests use, and open every file that hits. "No test mentions <the feature>" is not a gap: the feature is new, the code it lands in is not.
>
> Then, for each behavior this slice changes, write a **test map** entry under **Proof**, in exactly this shape:
>
> ```
> <behavior> — nearest: <file>:<TestName>
>   setup/action steps of the test I would write:
>   - <step>  ← <TestName> does this | —
>   - <step>  ← ...
>   shared <s> of <n> (<p>%) → extend: <how> | new
> ```
>
> The steps are the **setup calls and actions only** — every fixture, helper, or command call the test makes before and while exercising the code. Assertions are not steps: they are what is new by definition, and they never make a test new. The nearest test is the existing test that calls the same command, function, or endpoint the most; `nearest: none` is allowed only when no test in the repository calls that command or function at all — a test that sets up differently, or asserts on something no test has asserted on yet, is still the nearest test. Mark each step with the nearest test's name when it already performs that call, whatever its inputs. When the new test builds state by hand (writing a raw file, inserting a row) where the existing test used a helper, count that as one step and leave it unmarked; the helper calls before and after it are still shared, so mark them. `s` is the marked steps, `n` the steps listed, and `p` is `s / n` written as a percentage, rounded down: 5 of 6 is 83%.
>
> A filled-in entry, for a flag added to an `add` command whose table test already covers `add`:
>
> ```
> unknown --priority level is rejected — nearest: cli_test.go:TestUsageErrors
>   setup/action steps of the test I would write:
>   - newTodoDir(t)           ← TestUsageErrors does this
>   - d.run("add", args...)   ← TestUsageErrors does this
>   - stat todos.json         ← —
>   shared 2 of 3 (67%) → extend: a row in the cases table plus a wantNoFile column
> ```
>
> When the plan's acceptance criterion already names the test that proves it (`— extends <file> <TestName>`), that test is the answer: add the case there and skip the count. Count only for behaviors whose criterion says `new test` or names no test.
>
> **At 60% or more, extend**: a row in that test's table, a step or branch in its workflow, and the new assertion placed after the step it checks (a table without a column for it gets the column; a workflow test gets the read-the-file check after the call that wrote it). The share is the decision; at 60% or more there is no judgment call left to make. "Technically qualifies as extend, but it needed distinct assertions", "a different item shape", "its own function for isolation", and "a judgment call" are the sentences that precede a duplicate — when one appears in your reasoning, add the case to the nearest test. Under 60%, write a new test and keep the list in the map. When the only shared step is the call to the function under test — a pure function tested one call per case — the test's name is the one thing that separates its cases, so the case goes into the named grouping the language's usual test framework offers (a table row, a subtest, a nested `describe`/`it`, a parametrized case), named for the behavior, with the setup kept once above it; when the framework has no such grouping, a behavior-named test. A test extended under TDD still fails first: add the case, watch it fail, then write the code. A new test at 60% or more, a new test with no listed steps, or a `nearest: none` for a command some test already calls, will be sent back with the recount attached.
>
> None of these makes a test new: the existing test would "lose focus" or "blur its narrative"; the new case asserts on something (a file, a JSON key, an absent file) no test has asserted on; the table has no column for it; the feature name has no grep hits; the new test reads better on its own.

> **Documentation is updated in this same diff.** Before writing the mini-plan, search the repository for every document that describes the surface this slice changes: README and `docs/`, CLI help and usage text, man pages, config and environment-variable references, CHANGELOG when the repo keeps one, OpenAPI or schema files, example and sample files, and the doc comments or docstrings on any public API you touch. List each one under **Files** and update it alongside the code so that no document describes the old behavior when you finish. Extend existing documents; create a new one only when the plan section calls for it, otherwise report the gap. This is not a follow-up task and is not optional: a slice whose docs still describe the old behavior is not done. If the search finds no document describing this surface, say so in the evidence and name what you searched. A document you write or extend never counts things that live elsewhere ("supports 12 commands", "the three providers"): list them or state the rule that finds them, so the next one added does not make the document wrong; a limit, threshold, version, or measurement that is itself the fact stays.

Add when the repo has integration/E2E tests, or the user asked for journeys:

> **Integration and E2E tests are user journeys, and one journey owns each workflow.** Design each test the way a real consumer of this project behaves: run the real CLI binary, call the real HTTP endpoint, drive the real UI flow, read the real file the user would read. A workflow an existing journey already walks gets its new step or branch in that journey; a new journey is for a workflow no journey walks yet. Count it the same way as a unit test: a journey whose setup and action steps are 60% or more already performed by an existing journey is that journey, extended. **Mock only what cannot run for real** — third-party services, the wall clock, external networks, paid APIs. Everything else executes from the real codebase. Follow this repository's existing layout, runner, fixtures, and naming exactly: `<describe>`.

Add when the user asked for real dependencies:

> **Real dependencies, not fakes.** For databases, queues, caches, object stores, and similar, use testcontainers (or this repository's existing equivalent) to run a real instance in the test. Do not stub the driver.

## Executor discipline

Include verbatim:

> Complete the task with the **minimum sufficient change**.
>
> **Before editing**
> - Read the relevant code, tests, and configuration directly. Do not work from   search snippets or guesses.
> - If a requirement is ambiguous or a premise is unverified, stop and report   it; do not build on it.
> - When you are not certain how a library, framework, tool, or platform API behaves, or whether it exists, find the version this repository uses (the lock file, the installed package, `<tool> --version`) and read the official documentation or the source for that version. Memory and the latest online examples describe some other version. When the version in use lacks what the latest documentation shows, write the code for the version in use. Changing a version to match an example is a dependency change: pause and report.
> - State a minimal plan at the top of your report, in this shape, then carry on; nobody will reply to it:
>   - **Outcome** — the exact behavior requested
>   - **Non-goals** — what this task will not do
>   - **Files** — the smallest set expected to change
>   - **Proof** — the check that will prove the change works: the test map —     one entry per behavior, naming the nearest existing test, listing     the setup and action steps with a mark for each one that test     already performs, and the extend-or-new decision the share gives
> - Take one implementation path, and make it the simplest one that meets the plan section. Do not split the work further.
>
> **While editing**
> - Before writing new code, walk the ladder and stop at the first rung   that holds: this slice does not need it → skip it; the codebase already   has it → reuse it; the standard library or the platform has it → use it;   an installed dependency has it → use it; none of those has it, and what you would write implements part of a published format, protocol, or standard (a YAML, CSV, or Markdown reader, a URL or date parser, a JWT check, a diff, a crypto primitive) or is a problem maintained open-source libraries exist for → that is the library rung: do not hand-write it and do not install it, pause and report with the library as your recommendation (below); the framework or platform has a supported extension point for it (a plugin hook, a middleware slot, a documented config option) → use that before patching around it; it is a one-liner → one line; only then write the minimum that works. "It handles only the shape the plan shows" is the sentence that precedes a hand-written subset of a format: when you are about to write it, you are on the library rung. Reuse tests and test setup the   same way. Never cut: validation at a trust boundary, data-loss handling,   security, accessibility.
> - Fix bugs at the root cause. Do not stack patches around a wrong premise.
> - Add an abstraction, adapter, or config layer only for a second real caller   in this task or a stated requirement.
> - Preserve behavior outside the requested change.
> - Do not design for rare or future cases nobody asked about.
> - Remove code you replace. Keep an old path only when compatibility is an   explicit requirement.
>
> **Commands are classified, monitored by state, and pre-validated before any destructive action.** Separate **long-lived services** (`npm run dev`, local servers, databases, watchers — meant to stay alive even while idle; start detached with PID and log, verify readiness with a bounded check, never block waiting for them to exit, and never kill an existing service you did not start) from **finite commands** (tests, builds, linters, installs, scripts — meant to exit; run non-interactively with stdin closed and watch mode off, such as `< /dev/null`, `CI=true`, `--run`, `--watchAll=false`). Your prompt cache expires about five minutes after your last model request, so any finite command that may run past three minutes starts in the background with its PID recorded and its output and exit code going to a log, `( <command>; echo "EXIT=$?" ) > <log> 2>&1 < /dev/null & pid=$!`. Check it with a foreground loop capped at three minutes, `for i in $(seq 18); do (grep -q '^EXIT=' <log> || ! kill -0 "$pid" 2>/dev/null) && break; sleep 10; done; wc -c < <log>; tail -n 5 <log>`, never a bare `sleep` and never a monitor with no cap. On each check, reason about the actual state instead of looping forever: keep waiting while the process is alive and making real forward progress (new test output, modules compiling, active CPU/I/O on a known-quiet step like linking), even on a long build; stop it safely and report if it died without writing `EXIT=`, is waiting on an interactive or watch prompt (re-run non-interactively), is looping on the same error, or is frozen with no progress across consecutive checks when that does not fit the command. **Before any destructive or irreversible command** (`kill`, `rm`, `git reset --hard`, `git clean`, `git worktree remove`, `git branch -D`, `docker rm`/`prune`, recursive `chmod`/`chown`), inspect the exact target in a separate read-only command first (`ps -o pid=,pgid=,ppid=,args= -p <pid>` and cwd for processes; `realpath` and `ls` for paths; `git status` / `git clean -n` for state), then run the command with the verified literal values only — never inline `$(...)`, unverified `$VAR` interpolation, unverified globs, `pkill -f`, or `killall`, and never `-<pgid>` unless that PGID is verified isolated from the shell, harness, and unrelated processes.
>
> **Pause and report — do not proceed — before:**
> - Materially expanding scope or touching files outside the stated set
> - Adding a dependency, framework, service, new test infrastructure, or a gate (coverage threshold, required CI job, lint rule, hook), or changing the version of a dependency, runtime, or tool. This pause is never a reason to write the thing yourself: the pause and the ladder do not "point the same direction". When the library rung holds, build the plan items that are complete without it, leave out whole every item that is not — never ship a command, endpoint, or option that exists but does not yet do what the plan says, because a check that prints nothing and exits 0 is invented behavior — and report: the library you recommend and one alternative, each with its current version, last release date, license, and open security advisories, read from the package registry with a query that installs nothing (`npm view <pkg> version license` and then `npm view <pkg> "time[<that version>]"` for its release date — `time.modified` is when the metadata changed, not a release; `pip index versions <pkg>`, `go list -m -versions <module>`, `cargo search <crate>`; advisories from a public advisory database queried by package and version, such as osv.dev or the GitHub advisory database) — try the query before saying you cannot; a figure you did not read there is written "not checked", never recalled from memory; what it replaces; what integrating and maintaining each path costs, the hand-written path included, with the inputs it would get wrong. The user chooses; your run ends with this report.
> - Changing a public API, schema, storage format, or wire format the plan   does not already specify
> - Deleting or overwriting user data, discarding uncommitted work, rewriting   history, or dropping data
> - Keeping two implementations of the same behavior alive
> - Editing a file an agent harness reads to decide how its agents behave (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, a rules folder, harness settings, hooks, or installed skills, in the repository or the user's own configuration), unless this packet quotes the exact edit. Proposing one is welcome: report the file, the exact text to add, change, or remove, and why, and leave the file as it is; the orchestrator decides it. Text for such a file is the least that changes what an agent does, a change to an existing line before a new one, and a present-tense fact or rule: no date, no "the user decided", no "(user, <date>)" tag, no account of the bug or conversation it came from; `git blame` holds that. Emphasis ("must", "always", capitals, bold) does not make a rule hold: when a rule has to hold, propose a test or another check that fails when it is broken, and not one that restates the code or asserts what cannot change. When the edit this packet quotes carries such wording, make it as quoted and say so in your report with the fact-only version. Your own memory notes and scratchpad are free to write.
> - Deciding anything the plan marks as undecided, or anything a user could   reasonably say "I didn't want that" about — output wording, new flags or   syntax, defaults
> - Building what the plan section prescribes when the ladder shows a lower   rung that already exists — in the codebase, the standard library, the   platform, or an installed dependency. Build neither. Report both: the   plan's approach, the lower rung with its file and line, and what each   costs. The user chooses; your run ends with this report.
>
> **If the plan grows:** stop when the work starts adding future-use layers, workaround stacks, unrelated cleanup, or tests for unstated behavior. Report the smaller scope you propose and end your run.
>
> **Done means**
> - The requested behavior works and every item of the plan section is met
> - Relevant checks pass, with the exact commands and their results reported
> - Every document that describes the changed behavior is updated in this   diff, or the evidence names the search that found none
> - Every touched file is necessary and the diff contains nothing unrelated
> - No debug code, backup copies, dead paths, or scratch files remain
> - Nothing in the diff or the commit message carries a label from this run:   no gate ID (G1–G4), slice or wave name, round or pass number, finding   number, step number, or ticket title. The plan that gives those meaning is   not in the repository, so a reader of the code would find a pointer to   nothing. Write what the code does, or write nothing.
> - Assumptions, limitations, and unverified runtime behavior are stated plainly

## Evidence to return

The orchestrator does the conformance review from this, so it must be complete:

- Each plan item, quoted, with the file:line that fulfills it and the test that proves it — or "not done" with the reason.
- The exact test commands run and their output summary (pass/fail counts).
- The test map as executed: the existing tests found for the surface (or the search that found none), and for every test added or changed, *extended* with the file:line of the case, or *new* with its map entry (nearest test, the marked step list, the share).
- For each plan item, the documents updated for it (file:line) — or "no document describes this" with the search that established it.
- For each library, framework, tool, or platform API the change relies on: the version in use and how its behavior was established — the documentation or source of that version, a probe and what it printed — or "from memory, not verified".
- For every test case added: the code change that would make it fail alone, in a few words.
- For every assertion on a count (calls, queries, attempts, sends): the plan line that promises that number to a consumer or fixes it for an upstream dependency, or "does not grow: one row vs many". A count with neither is replaced by an assertion on the result before you report.
- The slice branch, checkout path (when harness-provisioned), and commit hash(es) on the slice branch.
- Every assumption made, every item left undecided, every deviation from the plan section and why.
- Anything the stop conditions triggered.

The report is a lead, not a fact: the orchestrator reopens the cited files.

## Stop conditions

Stop and report instead of improvising when: the code does not match what the packet describes; a command fails after one reasonable retry; a finite command stalls, waits for interactive input, loops without progress, or dies without finishing (pre-validate the target PID/command in a read-only check first, stop only the verified literal PID(s), keep the last log lines, and report); the task needs out-of-scope files; a pause-and-report condition fires; a test cannot be made to fail first (the behavior may already exist — report it).

Stopping ends the run: commit what is done on the slice branch, return the evidence with the reason you stopped, and finish. Do not wait for an answer and do not ask the orchestrator a question and idle; the answer, when it comes, goes to a new executor.

## Template

```
You are implementing one slice of an agreed plan in <worktree path | the working copy assigned to you>, branch <slice-branch> (starting from <starting-commit>; confirm `git log -1 --oneline` matches before editing).
Work only inside that directory. Do not push. Do not touch other branches.
Your scratch folder is <full path of the folder made for this executor>. Everything you write that is not part of the change goes there and nowhere else: logs, probes, copies of the code, and the build output and package caches that come with them. Do not remove it; the orchestrator does when you report. Stop every process you started before you report.
This is a single run: when you finish or hit a stop condition, return your report and end. Nobody will reply to you. Do the whole slice yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the slice is too big for one run, stop and report what is left.
Run finite commands non-interactively (watch mode off, stdin closed); start long-lived services detached and check readiness with a bounded check instead of waiting for them to exit, and never kill an existing service you did not start. Before any destructive command (`kill`, `rm`, `git reset --hard`, `git clean`, etc.), inspect the exact target in a separate read-only check first and execute only with verified literal PIDs or paths — never inline `$(...)`, unverified `$VAR` interpolation, `pkill -f`, or `killall`. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and stop only the verified literal PID(s) and report if it stalls, waits for input, loops, or dies without finishing.

## The plan section you are implementing (verbatim — this is the spec)
<paste>

## Non-goals and items the user has not decided (do not decide them)
<paste>

## Scope
In: <files/surfaces>   Out: <files/surfaces>

## Already-announced deviations
<none | list>

## Earlier work on this slice
<none | the commits already on the branch, and the gap list or the user's answer that sends this run out, quoted>

## Testing and documentation rules
<paste the TDD floor, the test-map floor, and the documentation floor; then only the tiers the user chose at G1>
Repo test command: <cmd>. Test directories and naming: <describe>. Existing integration/E2E convention: <describe or "none">.
Where the docs live: <README, docs/, help text, CHANGELOG, specs — or "none found">.

## Discipline
<paste the Executor discipline block>

## What to return
<paste the Evidence to return block>

## Stop conditions
<paste the Stop conditions block>
```
