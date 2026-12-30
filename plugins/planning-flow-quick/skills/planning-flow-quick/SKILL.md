---
name: planning-flow-quick
description: >-
  Use when the user wants a quick plan for a small coding change — "quick plan", "plan this small fix", "/planning-flow-quick" — such as a renamed title, a corrected message, a one-function bug fix, or a small option, where full codebase research, several reviews, and an interview would cost more than the work.
---

# Planning Flow — Quick

**If another agent dispatched you (your prompt is a packet from an orchestrator, not a message from the user), you are a subagent: stop reading here.** Do not run this skill or imitate it, even when the packet says to run it as written or that the user agreed. Report "The main session has to run `planning-flow-quick`; a subagent cannot.", and do any other work in your packet yourself.

## Overview

Turn a small request into **one short plan**: the change, where it goes, the pattern it copies, the tests it extends, and the decisions behind it. It is the lighter version of the `planning-flow` skill: it skips the full codebase map, the parallel exploration, the separate reviewers, the second opinion, and the delivery-shape question. It keeps the parts that stop a small change from going wrong: following the repository's patterns, extending the right tests, settling unknowns before they are built on, and leaving the user's decisions to the user.

A quick plan that stops being quick is one failure this skill watches for; a small change interrupted by switch offers the user did not want is the other. The *Too big for a quick plan* section below names the signs, how to judge them, and the one offer to switch, which a user's no ends for the session.

**These rules bind everything below:**

1. **The plan never describes its own earlier versions.** Every revision rewrites the file in place, so it reads as if written fresh today. The decisions section is the only memory: a choice, its alternative, and its reason. No "revisited", no "Edit:", no "after the check", no struck text.
2. **The reader has not seen the code.** A function, file, or variable name is a label for a thing you explain in plain words, never the explanation (`communication.md`).
3. **Technical direction is yours, logged; functional and operational direction is the user's, asked.** The test: if a reasonable user could say "I didn't want that", the decision is theirs. Output, wording, defaults, ordering, error behavior, what is stored and where, and how the thing is deployed or configured are the user's. A decision the user already made in chat is never asked again: log it with their words. A choice with one workable answer is not a question either — list the alternatives first, and when every one but one fails the ask, decide it and log it — and a principle the user settled in this feature is followed, not asked again (`question-format.md`).
4. **Facts are yours to find; decisions are the user's to make.** Ask only what the codebase cannot answer, in the one shape in `question-format.md`, one question per chat message. Never answer a question you put to the user. A change may have no questions; do not invent them.
5. **The new code looks like the code around it.** The plan names the pattern the change follows and the closest existing example, and every acceptance criterion names the test it extends. A small change that ignores the repository's conventions is not small; someone pays for it in review.
6. **An unknown a check can settle is settled now, or you ask to settle it now.** If an answer would change the plan, run the check at once or ask permission at once (`verification.md`). Never write that something "could be tested" and move on. A quick plan that turns out impossible at implementation time saves nothing. **You create the folder a probe or a check subagent writes in** (in your harness's scratch directory, else in a git-ignored `.agent-scratch/`), **and you remove it** as soon as its answer is in: a subagent left to clean up after itself leaves build output and package caches behind when it fails or is stopped (`verification.md`).
7. **The plan is a document, and it plans the simplest thing that works.** The deliverable is markdown. Probes are encouraged while planning and deleted before the plan is shown. Reuse what the codebase, the standard library, the platform, or an installed dependency has before planning new code. Never cut validation at a trust boundary, data-loss handling, security, or accessibility.
8. **Nothing an agent writes counts things that live elsewhere.** No "the 24 handlers", no "all seven tests": list them or state the rule that finds them. A number stays only when it is the fact: a limit the code enforces, a version, a size band.
9. **Every subagent is one-shot; more work is a new subagent.** Each subagent gets one self-contained prompt, returns its result, and ends. It never waits for a reply, for the user, or for your next instruction, and you never resume, message, or continue it (`SendMessage` in Claude Code, or the equivalent). A follow-up goes to a **new** subagent with everything it needs, the earlier result included. An idle subagent loses its prompt cache within minutes, so the next message re-reads its whole history at full price. Only the main session dispatches: a subagent never starts another subagent or agent command-line run (`codex exec`, `claude -p`), so split the work before dispatch. Each start reloads the harness, project instructions, and skill list, and each handoff loses context.
10. **Commands are monitored by state, destructive commands are pre-validated, and you watch every in-flight subagent.** Separate **long-lived services** (`npm run dev`, local servers, databases, watchers — meant to stay alive even while idle; start detached with PID and log, verify readiness with a bounded check, never block waiting for them to exit, and never kill or restart one just because it is idle) from **finite commands** (tests, builds, linters, probes, scripts — meant to exit; run non-interactively with stdin closed and watch mode off, such as `< /dev/null`, `CI=true`, `--run`, `--watchAll=false`). Any finite command that may run past three minutes starts in the background with its PID recorded and output and exit code going to a log (`( <command>; echo "EXIT=$?" ) > <log> 2>&1 < /dev/null & pid=$!`), checked with a foreground loop capped at three minutes (`for i in $(seq 18); do (grep -q '^EXIT=' <log> || ! kill -0 "$pid" 2>/dev/null) && break; sleep 10; done; wc -c < <log>; tail -n 5 <log>`), never a bare `sleep` and never a monitor with no cap. On each check, reason about the actual state instead of looping forever: keep waiting while alive and making real progress, and stop it safely and report if it stalls, waits for input, loops, or dies without finishing. **Before any destructive or irreversible command** (`kill`, `rm`, `git reset --hard`, `git clean`, `git worktree remove`, `git branch -D`, `docker rm`/`prune`, recursive `chmod`/`chown`), inspect the exact target in a separate read-only command first (`ps -o pid=,pgid=,ppid=,args= -p <pid>` and cwd for processes; `realpath` and `ls` for paths; `git status` / `git clean -n` for state), then execute with verified literal values only — never inline `$(...)`, unverified `$VAR` interpolation, unverified globs, `pkill -f`, or `killall`, and never `-<pgid>` unless that PGID is verified isolated. Every prompt template in this skill ends with a line that says so. Never foreground-poll for a subagent's report (the harness notifies you on completion), and do not use a result before its final report arrives — but keep **one** coarse watchdog reminder armed while subagents are running (native one-shot timer/wakeup with early cancel when available, else an expiring background reminder or bounded `wait` timeout, canceled once the batch finishes) and inspect external state if one goes quiet before stopping or replacing it without touching unrelated session services.

11. **Route by the judgment the task needs.** In ascending order, the tiers are Claude Haiku, Sonnet, Opus, Fable and GPT Luna, Terra, Sol, Astra. Use the cheapest tier for fully specified mechanical work, including exact code edits and raw output capture. Start work that requires judgment (interpreting output, deciding whether a fix worked, triaging findings, or summarizing evidence) at Sonnet or Terra and use higher tiers only as needed. Split mixed work when practical, or use the highest tier the parts require. Work that needs to interpret or produce images, audio, video, or other non-text material starts at Opus or Sol and can move only to Fable or Astra, respectively. If the harness cannot select a model, use the session only when its model meets the task's tier requirement.
12. **Retry a failed task with a fresh subagent at the next higher available tier that meets the task's requirements.** Give it the earlier report and what failed. Only the flagship may retry on the same tier. If no tier qualifies, the retry is blocked. A provider refusal before work begins does not count as a failed task. For a refused second stream, follow step 2. A refusal when running alone blocks dispatch until the provider is available. Set reasoning effort internally where the harness allows it. Keep assignments and effort settings internal unless the user asks. Report dispatch logistics only when asked or when step 2 requires a notice.

## Read the Companion Files First

`SKILL.md` carries the rules and a summary of each step; the files beside it carry the full procedures:

- `area-map.md` — how to learn the patterns and tests around the change without mapping the whole repository: reusing a `planning-flow` codebase map, the two scoped explorers and their prompts, and where to stop reading
- `plan-template.md` — the short plan's skeleton, the one-ticket format, the decisions format, the lowest-rung ladder, and the timeless-prose rule
- `question-format.md` — the one shape every question takes, how to check its facts and its fix before asking, and one question per message
- `verification.md` — the three lanes for checks (run, run with a note, ask first), the permission request, probes, and spikes
- `plan-check.md` — the one check subagent that reads the plan cold and then against the code, and the fast review of the plan when the user picks it
- `communication.md` — writing for a reader who has not seen the code

**The first time you use this skill in a session, read every file in that list before doing anything else** — before exploring, before drafting, before answering a question about the ask. The summaries here remind a reader who has seen the full text; they are not a substitute. Re-read the named file at the step that names it. If a file is missing, say so and work from the summary.

Every other skill is optional. This skill works alone. When a companion skill is installed (`planning-flow`, `visual-canvas`, `visual-plan`, `adversarial-review-fast`, `implement-plan`, `effective-communicator`), use it where a step names it. When it is not, keep going with what is here, and **never suggest installing anything** unless the user asks.

## When to Use

- The user asks for a quick plan, or invokes `/planning-flow-quick`, or asks for a plan for a change that fits one ticket: a renamed title, a corrected message, a small bug fix, a small new option, a test gap.

**When NOT to use:** the user asked for a full plan, or the ask itself has clearly outgrown a quick plan by the judgment in *Too big for a quick plan* (and the user has not said they want it quick) — say so in one line and recommend `planning-flow` if installed (below). A plan already exists and the user wants it built: that is implementation. The user asked a question, not for a plan: answer it.

## Too big for a quick plan

Lines of code are **not** a sign. An agent writes five hundred lines it understands quickly; what makes a change slow and risky is how often the work must stop to decide or find out something, and how much of what others rely on it changes. **Judge each sign by what the change alters, never by what code it sits near.**

**The signs:**

- **It changes what others rely on.** It removes, renames, or changes the meaning or type of a field, an endpoint, a flag, or a message another system or person reads; it changes a stored file format or the shape of data already stored (anything that needs a migration or a read of two shapes); or it changes the rules that decide who is allowed in (who can sign in, what a role may do, which requests are refused).
- **New concurrency.** It adds work that runs at the same time as other work, in an area that had none.
- **Tickets that must land in order.** The work splits into parts where one must ship before another, or into parts in different subsystems that need separate review.
- **No pattern to follow.** The codebase has no example of this kind of thing, so the plan must invent a shape: a new kind of module, a new layer, a new way to configure or test something.
- **Many unknowns.** More than two unknowns that each need a check to settle, or one check whose answer would change the approach, not only a detail.
- **Many decisions.** More than three questions only the user can answer, or one answer that opens new questions of its own.
- **The plan does not converge.** The second plan check still finds a gap that would change what gets built.

**Not a sign:** the line count; the number of files that change in the same way; code that runs before or after a sign-in or permission check without changing it; an optional field added to a response, with nothing removed or changed; a new call through a client the project already uses for that service; one more caller of an existing mechanism, used the way an existing caller already uses it; a second small ticket that can ship on its own; a small piece in another repository that follows that repository's own pattern. A small, well-known dependency (an ID generator, a small parsing library) is a question for the user (`plan-template.md`, *The ladder*), and it counts toward the decisions; a framework, or a replacement for something the project already uses, is the *No pattern to follow* sign.

**When to check.** After exploration (step 2), check only what the request and the code already fix; a sign that comes from a design you picked before the user weighed in waits until their answers settle the design. Check again after the questions are answered (step 4) and after the plan check (step 5).

**A sign is evidence; your verdict decides.** When a sign shows, judge whether the change has outgrown a quick plan. It has when a sign changes what others rely on, or when two or more signs show together; even then, once the user has said no (next paragraph), the verdict goes under caveats and is never an offer. When you judge that it still fits, say so in one line with the reason ("This adds an optional field to the response and removes nothing, so the quick plan still fits.") and list the sign under *Gotchas and caveats*. Offer the switch only when you believe in it; a switch recommended for a change you yourself call small is a contradiction the user has to untangle.

**The user's no lasts for the session.** The user has declined the full flow when they said no to an offer, or when, before any offer, they said they want the quick flow and not the full one ("keep this quick", "don't use the full flow", "no switching"). Invoking `/planning-flow-quick` alone is not a no. After a no, **never offer the switch again in this session**, whatever new sign shows and however serious it looks: log the no as the user's decision with their words, list every later sign under *Gotchas and caveats*, and when a sign changes the plan, say so in one line of status. Never as a question, never as "this is a new sign".

**The offer, when you make one** (at most once per session, and never after a no):

- **`planning-flow` installed** (it is in your harness's skill list): save the plan file as it stands and send the offer as its own message, opening with the `Step <n> of 7; <k> questions open` line like any stop: one plain line naming the sign and why it outgrows a quick plan, then a yes-or-no. The plan file carries over, so nothing done so far is lost. Nothing else goes in that message; the next open question waits for the answer. On a yes, load the `planning-flow` skill and tell it the path of the quick plan file; it picks up from there and runs every step the quick flow did not. On a no, log it and ask the next open question.
- **`planning-flow` not installed:** never a stop. Say in one line in the next message you send that the change has outgrown a quick plan and why, and keep going. Never suggest installing it, and never wait for it.

Either way, every sign that showed is listed under *Gotchas and caveats* in the plan and in the closing, so the user knows where the quick plan is thinnest. The offer never becomes a numbered question: switching is not a trade-off in the plan, it is a choice of tool.

## Harness Files

**An instruction file is edited without asking when the edit passes the bar below; any other harness file waits for the user's yes to that exact edit.** A harness file is any file an agent harness reads to decide how its agents behave, wherever it sits: the repository at any depth, or the user's own configuration. A harness not named here falls under the same test, and the source of a skill or plugin the repository publishes is project code. Instruction files are `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, and the like, and rules folders such as `.claude/rules/`; an edit to one is reported as a decision in the plan's decisions section: the file, what changed in one line, and how to reverse it. Settings, hooks, and permissions (`.claude/settings.json`, Codex's `config.toml`), and the skills, commands, and agent definitions installed for a harness, are edited only on a yes: the user sees the file, the exact text to add, change, or remove, and why. The yes covers that text and nothing else: another wording is a new question. It is the user's answer to that question, an instruction of theirs that names the file and says what to change, or a plan they approved that names the file and states what changes in it; a plan that only says "update the settings", a go on the work, a review finding, or a rule you drew from the conversation is not.

- **It must change what an agent does.** A line an agent would act the same without is left out: every line loads into every later session.
- **Edit before you add.** Change or replace the wrong sentence, remove what is no longer true, and add a line only when no existing line can carry it.
- **Short, with the detail elsewhere.** The file holds only what every session needs; what only some tasks need goes into a supporting document the project or a skill already offers (a docs page, a companion file read on demand), and the file keeps at most one line saying when to read it. No document is invented just to hold it.
- **No storytelling.** A fact or a rule in the present tense: no date, no who decided, no account of how it came up, no quote of the user as proof; `git blame` holds the rest. `- **One driver at a time.** The user's rules for it, in their words (2026-11-20): "It's an all or nothing situation"` is written `- **One driver at a time.** A row is driven by one session, with all of its tabs and terminals.` A story already beside the edit is not copied: the plan states its fact-only rewrite under the same bar, and never tells an executor to write "in the file's style".
- **No oversharing.** The least that lets an agent act: leave out what it can see in the code, derive from the rule beside it, or would do anyway; a reason stays only when the reader needs it to apply the rule.
- **Words guarantee nothing; a test can.** "Must", "always", "never", "guaranteed", capitals, bold, or a repeated warning do not make a rule hold, so none is added for that. When a rule has to hold, the plan calls for a unit test or another check that fails when the rule is broken, never a tautological one that restates the code or asserts what cannot change.
- **Think of memory first.** What you learn about how this user works belongs in the agent's memory, when the harness has one, not in a file every later session obeys. The agent's own memory notes and scratchpad are not harness files.
- **In a plan:** this skill writes the plan file and never a harness file. When the work needs an instruction-file edit (a new house rule), the ticket's *What* names the file and states the change, held to the bar, and the decisions section logs it. When it needs any other harness-file edit (a hook, a setting), the ticket's *What* names the file and quotes the exact text with the reason, and the message that presents the plan lists each such edit on its own line, so that approving the plan is a yes the user gave knowingly. The plan's decisions section records who decided what and when; the text for a harness file never does. Never fold one into "update the docs". Something learned about the user while planning goes to memory or the decisions section.

## Where the Plan Lives

One markdown file, the single source of truth. The first line of the file is `<!-- planning-flow-quick -->`, so `planning-flow` and `implement-plan` can tell a quick plan from a full one.

- **The session started in plan mode:** the harness plan file is the plan. Write nothing else.
- **Inside a git repository:** `.plans/<task-name>.md` under the repo root. If `.plans/` holds files that are not plans, or files git tracks, use `.planning-flow/`. Keep the folder out of the diff by first writing a `.gitignore` inside it with the single line `*`. Never touch the project's `.gitignore` or anything in `.git`.
- **Not a git repository:** the scratch directory your harness gives you, or `.plans/` in the current working directory when it gives none; tell the user the path.

Name the file after the task in short kebab-case: "fix the title on the settings page" becomes `fix-settings-page-title.md`. Start fresh for every new ask.

## The Process

Do every step in order. Between steps, keep chat to one-line status notes. Every stop that asks the user something opens with `Step <n> of 7; <k> questions open` (when it follows an answer, the sentence saying the answer back comes right after that line) and carries its one question in full, never a pointer to an earlier message. Under a goal loop (the user said so, or the conversation holds `A session-scoped Stop hook is now active`, `Stop hook feedback:`, `Goal check-in:`, or a Codex `<objective>` block), every stop is the last message the user reads; a re-prompt with nothing changed gets the same message again, word for word.

### 1. Capture the ask

Write the plan's *The ask* section: the task in one sentence (what is to be fixed, built, or changed, and for whom), then each message of the user's that states the task, a constraint, or a non-goal, quoted verbatim, then the house rules that bear on the task, each quoted with its source: read a section headed *House rules* in the repository's `CLAUDE.md` or `AGENTS.md` or in the user's own instructions file, and take any standing rule the user stated here (how the team deploys, rolls back, tests, or sizes a limit). They reach every reviewer through *The ask*, and a question against one is never asked. Never the request for a plan ("plan this", the command that loaded the skill). If you cannot tell what "this" points at, ask in one plain line before exploring.

### 2. Learn the area around the change

Read `area-map.md`. Look for a codebase map from `planning-flow` (`codebase-map.md` in `.plans/` or `.planning-flow/`). When one exists, use its sections for the area the change touches, and confirm every fact you copy against the current code; never build or refresh the map yourself. When none exists, do not map the repository. **When the area is small** — the files the change touches, their neighbors, their tests, and the instructions files come to about ten files you can read in a few calls — read them yourself and answer the two questions below; two subagents cost more than the reading. **Otherwise** dispatch **two scoped explorers** in one message, starting at Sonnet or Terra because finding patterns and matching tests to surfaces require judgment. Apply rule 11 if the work needs a higher tier. If the provider refuses the second stream (an explorer started beside a running one fails at once, or with a provider error before any work), that is first a need for less parallelism, not a failed task: wait until the other explorer reports, then run the refused one again alone as a new subagent at the same tier with the same prompt; the next time two explorers are ready, start them side by side once more. If one is refused again the same way, run explorers one after another for the rest of the session, keep it in your notes, and tell the user once in one line ("This provider allows one subagent at a time here, so the rest run one after another."). A refusal that does not repeat changes nothing and is not mentioned. If the provider refuses the explorer alone before work begins, treat dispatch as blocked under rule 12. An agent that fails after starting real work or due to a cause in the task itself (a bad prompt, a missing file, a lock held, a failing test) uses the task retry rule.

- **Patterns.** Where the change goes, the closest existing example of each thing it creates or modifies, the conventions in that area (naming, error handling, how strings and messages are written, how it is wired in), and the repository's own rules from its instructions files.
- **Tests.** How tests run (exact commands), which existing tests exercise each surface the change touches, what each does (setup, action, assertion), and where a new case would go.

Each explorer reads the files the change touches, their neighbors in the same directory or module, their tests, and the repository's instructions files, and stops there unless a fact sends it further. Each returns facts with `path:line` evidence. You read the evidence, not the conclusions. Then check the signs in *Too big for a quick plan*.

### 3. Draft the plan

Read `plan-template.md`. Write the short skeleton: the ask, summary, technical context, one ticket, decisions, gotchas and caveats, open questions. *Technical context* holds the values the implementer needs (exact strings, the pattern with its example, the tests to extend, the commands), never a pointer to where they live. Every acceptance criterion ends with `— extends <test file> <TestName>`, or `— new test: <reason>` only when no existing test on that surface performs 60% or more of the new test's setup and action steps. Log each decision as you make it.

**Then hold every edit against the rules.** *Technical context* lists the repository's rules and the conventions that bind each file the ticket touches. Check every edit in the ticket's *What* against that list, one by one. An edit that would break a rule is rewritten to follow it. An edit that touches a line already breaking a rule (a hard-coded string where the rules say strings live in one place) follows the rule in its new form, or the plan says why it cannot.

Every unknown goes through rule 6 as you write it: read `verification.md`, then run the check or put a permission request on the question list. A fully specified command can go to the cheapest tier for raw output. Start at Sonnet or Terra when the check must decide what the output means, or Opus or Sol when it needs to interpret non-text material. When a check settles something, the plan states the result and the decisions section says how it was measured. A spike ticket exists only when the user defers or declines a check, or this session cannot run it.

Then walk the plan once with the ladder in `plan-template.md`: for each part, would the goal still be met without it? If yes, cut it; if no, put it on the lowest rung that holds. Log every cut.

**Weigh a failure before a part grows to prevent it.** A guard (a time limit, a retry, a lock, a fallback) is worth what the failure is worth, so first work out from the code, the config, and the installed version's docs what has to be true for the failure to happen and who can make it happen: anyone, only signed-in users, only staff, or nobody, because it needs a dependency to misbehave by itself. A failure the code or the platform already prevents is not one: say so in a line and cut the part. One ordinary use hits gets the best real fix, usually at the cause. One that needs a rare stall or a rare coincidence often has a cheap way that keeps the system simple; a mechanism built against what almost never happens is more to build, test, and get wrong. Look first at what the caller gets today when it fails: when that failure already ends, shows, and lets the caller recover (try again, or a clear next step), the cheap way is to leave it as it is, at no cost; when it hangs, stays unseen, or leaves the caller stuck, it is the smallest error handling that makes it end, show, and say what to do next. One cheap way, never both, and never a third "leave it for now". Plan the cheap way and ask the fuller fix as the other way, recommending the cheap way. Rarity never excuses harm the caller cannot see or undo — lost or corrupted data, a security or access gap, a wrong result with no error: plan the real fix and still ask, saying how rare it is. A smaller fix, or a design that makes the failure impossible, beats both when you find one. `plan-template.md` has an example.

### 4. Ask what only the user can answer

Read `question-format.md`. Remove from the question list anything the user's own messages already answer (decide it their way and log it), anything the code or a check can answer (it is a fact; find it), and anything technical (decide it and log it), except how to meet an unlikely failure, which step 3 asks. If nothing remains, say so in one line and go on.

Write every remaining question into the plan's *Open questions* section in the one shape: `### Question <N> of <M> — <the claim>`, **The situation.**, **The flow.** (numbered steps to the consequence someone would notice), **The fix.**, **What changes.**, **Cost.**, *Your call*, prose at most 200 words. Check each question's facts and fix before asking. Before writing **The fix.**, compare at least two candidates in your notes — always including the fix where the thing is first decided, held against the rules the system states for itself — and recommend the most correct, not the first that works; the strongest competitor goes in *Your call*. Ask **in chat, one per message**, word for word from the file, never through the harness's question tool, and never two at once. Open your reply to each answer by saying back, in one plain sentence, what it means for the plan, then your take when it was not your recommendation; say it before any command, file read, or edit, and say what a check is about before you run it, because harnesses fold tool calls into one line and a turn that opens with tools looks like silence. A concern is checked first, as far as `verification.md` allows without a yes; when it holds, it keeps the question open with a short *Your call* aimed at solving it. Raise it once; after that the user's word stands. No labels such as "My take:". Then fold the answer in as a decision (theirs), rewrite the sections it touches, delete the question, and check the signs again before asking the next one. Only a direct accept, reject, or different direction closes a question.

### 5. Check the plan with one fresh subagent

Read `plan-check.md`. **No check runs while a pending check could change the ticket**: wait for it, or for the user's answer to its permission request. Then dispatch **one** fresh subagent at the tier the review requires under rule 11, preferring a different model family when the harness offers one at that tier. Set high reasoning effort internally where available. Send only *The ask* section, the plan file, the repository path, and the decisions you made on the user's behalf (each with its alternative, and no argument for it). Tell it to ignore the plan folder. It reads the plan cold first (could it start building from the text alone, and what would it still have to go and find?), then opens the repository and tries to prove the plan wrong: false claims about the code, missing cases, a pattern the plan does not follow, a test it should extend, and any decision you logged that changes what a user would notice.

Fold the result in. Weigh each finding about a failure first, as step 3 weighs a part: one that cannot happen is dropped with the reason logged, and an unlikely one is handled as step 3 sets, asked and never fixed in full or dropped in silence. For the rest, a fix that keeps the plan doing what the ask wants is yours: rewrite it in and log it. A finding that changes what a user or consumer would notice goes on the question list (step 4). A gap that would change what gets built is filled with the exact value. When a gap was filled or a fact corrected, run the check **once more** with a new subagent given the rewritten plan. Route that check as a new task. If that second check still finds a gap that would change what gets built, the plan does not converge: that is a sign (*Too big for a quick plan*).

### 6. Present the plan

If writes are limited to the harness plan file, stay in plan mode. Otherwise use `visual-canvas` first, counting namespaced skills too. Serve the entire technical plan as temporary HTML in a scratch folder (`verification.md` says where it goes), never among the project's files, rendering any special fences and showing each open question with a bold **Your call** line. Fold pinned answers into the markdown file and refresh the view after edits. If Canvas is unavailable, use `visual-plan` when installed (tell it the audience is technical, so its write-for-a-non-developer rule and its warnings about code names in prose do not apply), the harness's plan mode otherwise, or the path and the closing in chat. The file stays the source of truth. Never mention missing viewers.

In the same message, list any check the user deferred and ask whether to run it now. Offer **one** plan review in one plain line: **fast or none**, with your recommendation (none, unless a decision you made on the user's behalf changes behavior they might not expect). Run it only on a yes, as `plan-check.md` describes: the installed `adversarial-review-fast` skill, or the one-reviewer version when it is not installed. Fold its findings in as step 5 does. No second review.

### 7. Close

When nothing is open, send the closing. Asking for approval is not a question: no numbered heading, no situation, no *Your call*.

## Closing

Exactly this shape, short:

- **Where the plan is** — the path (and the URL when served).
- **What it does** — two or three plain sentences: the problem, and the change that fixes it.
- **Does it cover the ask** — one line, measured against *The ask*.
- **Gotchas and caveats** — the ones that survived, each a line, including every sign from *Too big for a quick plan* that showed.
- **Decisions you should know about** — the ones you made on the user's behalf that they might want to reverse, each in one line, and every manual step only they can do, written out in full.

Never: how many revisions there were, what the check said, what changed since the draft.

Then ask, in plain text in the same message, whether to start implementing: one line. The change is one ticket, so it can be made directly in this session; name `implement-plan` as the other option when it is installed. Under that line, give a one-line `/goal` with the plan's real path:

```text
/goal Implement .plans/<file>.md; done when the ticket's acceptance criteria pass.
```

Add `with implement-plan` after the path only when it is installed. The goal names the file and the finish line and nothing more: never the ticket's content, test names, a commit count, or a pull request.

## Rationalizations — Observed, and Wrong

| Excuse | Reality |
|---|---|
| "This rule will help the next session, so I'll add it to `CLAUDE.md`" | Every later session loads it. The plan calls for it only when an agent would act differently with it and no existing line can carry it; otherwise it belongs in memory, a supporting document, or a test |
| "It's a one-line change, I don't need to look at patterns" | A one-line change in the wrong style, or with no test, is a review comment and a second round. The scoped explorers cost two cheap subagents. |
| "The skill says explorers, so I'll send them for a five-file area" | A small area is read directly; explorers are for an area too big to read in a few calls. |
| "No map exists, so I'll map the repository first" | That is `planning-flow`'s step 0. Read the area the change touches, its neighbors, its tests, and the repository's rules; stop there. |
| "The map exists, so I'll trust it" | Use it as a starting point. Every fact copied into the plan is confirmed against the current code. |
| "The fix works, so it is the one I recommend" | Working is the floor. Compare it with the fix where the thing is first decided and against the rules the system states for itself. An earlier fix the user accepted settles that fix, not the selling points you gave for it ("nothing new stored" was your reason, not their rule). |
| "The change is small, so the unknown can wait for implementation" | Implementation finds out after the plan was built on the guess. Run the check, or ask to, now. |
| "It's 400 lines, so it's too big for a quick plan" | Lines are not a sign. Stops are: tickets, subsystems, sensitive areas, unknowns, decisions, a missing pattern. |
| "It needs a new dependency, so it's a big change" | A small, well-known dependency is one question for the user. A framework, or a replacement for one the project uses, is a second subsystem. |
| "A sign showed, so I have to recommend switching" | A sign is evidence, not a verdict. When the change still fits, say so in one line with the reason, list the sign under caveats, and keep going. Offer the switch only when you believe in it. |
| "It's small, but the skill makes me recommend switching" | Then do not recommend it. Say why it still fits; the caveats carry the sign. |
| "It runs right before the auth check / touches the API / calls Etherscan, so it's a sensitive area" | Judge what it changes. Who is allowed in, a field others read, the shape of stored data: those count. Sitting near them, adding an optional field, or one more call through an existing client does not. |
| "A sign showed, but switching feels like overkill" when it changes what others rely on | Offer the switch, once, in its own message. If the user has already said no, it goes under caveats instead. |
| "I'll keep drafting while the user decides whether to switch" | With `planning-flow` installed, the offer waits for its answer; the plan file carries over either way. |
| "I'll poll until the explorers report" | Never foreground-poll for a subagent: the harness notifies you when it finishes. Keep one coarse watchdog reminder armed for the batch so a stuck subagent is still caught, and save the three-minute loop for slow finite commands. |
| "`planning-flow` isn't installed, so I'll suggest installing it" | Never. Warn, keep going, and list the signs under caveats. |
| "The user said no, but this is a new sign" | Their no covers the whole session. The new sign goes under caveats and, if it changes the plan, into one line of status. Never another offer. |
| "The user asked for quick up front, but they haven't seen this sign yet" | Saying they want it quick is a no. Respect it; list the sign under caveats. |
| "This sign is serious enough to override their no" | The user owns the choice of tool. Make the risk plain in the caveats and the closing; do not ask again. |
| "The check is cheap, I'll message the same subagent with the fixes" | A re-check is a new subagent with the rewritten plan. The old one has read the old text and its cache has expired. |
| "Three questions in one message is faster" | One per message. The file holds them all; the chat asks one, waits, asks the next. |
| "The user is away, so I'll take my recommendation" | A question put to the user is answered by the user. |
| "A fast review is cheap, I'll run it without asking" | Offer fast or none in one line; run it only on a yes. |
| "I remember this skill, no need to open the companion files" | The summaries are reminders. Read the files. |
| "The check found the request can hang, so I'll plan a limit for each kind of call" | First find what triggers it and who can reach it. A rare stall only staff can reach gets one time limit and a "try again" answer, recommended in a question with the bigger design as the other way. Lost data, an access gap, or a silent wrong result gets the real fix, still asked |

## Red Flags — Stop and Re-read the Step

- A harness file (`CLAUDE.md`, `AGENTS.md`, a rules folder, harness settings or hooks) edited by this skill; a ticket that edits an instruction file without naming it and stating the change, or with a change that fails the bar (a line an agent would act the same without, detail only some tasks need, emphasis added to make a rule hold, a date, a "(user, <date>)" tag, who decided it, or the story of how the rule came about); a ticket that edits any other harness file without naming it and quoting the exact text and the reason, or a plan presented without listing each such edit
- A question with one workable answer, a question on wording users will see, or a question on a principle the user already decided in the same feature; *The ask* written without reading the *House rules* sections
- A plan with no named pattern or closest example for the code it changes, or an acceptance criterion with no test clause
- A full repository map built or refreshed by this skill, or explorers reading past the area of the change with no fact that sent them there
- A ticket edit that writes or keeps something the repository's rules forbid, such as a user-facing string typed inline where the rules keep strings in one place
- *Technical context* that says "see the map" or "follow the existing pattern" without stating the pattern and its example
- A sentence saying something "could be tested" or "is worth checking", with no result and no permission request
- A network call, browser action, shared-service call, install, or read outside the working directory made without a yes
- A sign from *Too big for a quick plan* that showed and is missing from *Gotchas and caveats*, a message that suggested installing `planning-flow`, or a flow that stopped to wait for an install
- A switch offered after the user said no or said they want it quick, in any words, or a second offer in the same session
- A switch recommended for a change you called small in the same message
- A sign counted because the code sits near sign-in, an API, or an outside service, not because the change alters what others rely on
- A switch offer in the same message as a plan question, or an offer turned into a numbered question
- A line count used as a sign
- Tickets that must land in order in a plan still being called quick, with no verdict given
- Two questions in one chat message, a question through the harness question tool, or a question the agent answered itself
- A reply to an answer that opens with a command or a file read, or records the answer with no sentence saying back what it means
- A question the user's earlier words already answer
- An explorer that failed at once beside a running one, or with a provider error before any work, retried beside it or reported as failed instead of run again alone once the other returned
- A subagent resumed, messaged, or continued after it returned, or told to start another subagent or agent command-line run; a prompt template without the one-shot, bounded-command, and state-checking heartbeat line; an in-flight subagent left unchecked with no watchdog; a running session service killed just for being idle
- A plan review run without the user choosing it, or a second one
- A heading or sentence that describes an earlier draft ("revised", "updated", "after the check")
- A file other than the plan left behind: a probe, a mockup, a scaffold; or a probe folder, a check subagent's folder, or a throwaway worktree still on disk after its answer came in
- A guard or a fix against a failure with no trigger worked out; an unlikely, recoverable failure guarded in full or dropped without a question; harm the caller cannot see or undo left to the cheap way alone; "leave it" planned with nobody having checked what the caller gets today when it fails
- A plan file whose first line is not `<!-- planning-flow-quick -->`
- Reaching the closing without having read the companion files this session

## Checklist

Create a todo per item.

- [ ] Read every companion file (first use in this session)
- [ ] No harness file edited; every instruction-file edit the plan calls for names the file, states the change, passes the bar, and is in the decisions section; every other harness-file edit names the file, quotes the exact text and the reason, and is listed when the plan is presented
- [ ] *The ask* holds the task in one sentence and the user's words, verbatim; the request for a plan is nowhere in it
- [ ] Area learned: an existing codebase map used and its facts confirmed against the code, a small area read directly, or the two scoped explorers run in one message (one after another once the provider has refused a second stream twice); pattern, closest example, and covering tests found for every surface the change touches
- [ ] Signs from *Too big for a quick plan* judged by what the change alters, after exploration (request and code only), after the questions, and after the plan check; each one either judged to fit (one line with the reason) or offered as a switch, at most once per session and never after the user's no; every sign listed under *Gotchas and caveats*
- [ ] Draft written to the short skeleton, first line `<!-- planning-flow-quick -->`; every acceptance criterion names the test it extends or says why it needs a new one
- [ ] Every unknown that would change the plan checked when found, or asked for in the `verification.md` shape; every probe or check folder created by me and removed by me once its answer was in; nothing left behind but the plan
- [ ] Ladder walked once over the draft; every cut logged; every guard and every finding about a failure weighed by its trigger, an unlikely one planned the cheap way (leave it when today's failure is already a clean error, otherwise the smallest error handling) with the fuller fix asked
- [ ] Questions filtered, written in the `question-format.md` shape with each fix the most correct of the candidates compared, and asked one per message until none is open
- [ ] One fresh plan check run with the ask, the plan, and the repository; findings folded in; at most one re-check, by a new subagent
- [ ] Each task routed for its judgment and media requirements, failed tasks retried on fresh agents at the next higher available qualifying tier (same tier only at flagship), and assignments and effort settings handled internally
- [ ] Every subagent one-shot and never dispatching, every prompt ending with the single-task, bounded-command, and state-checking heartbeat line; one batch watchdog armed while subagents run without touching unrelated session services
- [ ] Plan presented; deferred checks offered; fast-or-none review offered in one line and run only on a yes
- [ ] Closing sent in the five-bullet shape, ending with one plain line asking whether to implement and a one-line `/goal`
