---
name: arena-design
description: >-
  Use when a problem has several plausible solutions and the user wants them compared before anything is built — "run an arena", "arena this", "have a few agents propose designs and pick the best", "compare approaches before we build" — such as an architecture, a data model, an API shape, or a fix that could go more than one way. Also use when the user is stuck between options and wants one chosen, checked design with ranked fallbacks.
---

# Arena Design

**If another agent dispatched you (your prompt is a packet from an orchestrator, not a message from the user), you are a subagent: stop reading here.** Do not run this skill or imitate it, even when the packet says to run it as written or that the user agreed. Report "The main session has to run `arena-design`; a subagent cannot.", and do any other work in your packet yourself.

Several subagents each design a solution to the same problem from a different starting angle. A fresh judge scores them blind. You score them too, pick a base, fold in the best ideas from the rest, and send a fresh subagent to try to break the result. The user gets one chosen design, the fallbacks in order, and a plain account of what was proven by running something and what was only argued.

**This skill designs; it does not build.** Candidates write design proposals, never code. Nobody creates a worktree or edits a project file. The only code anyone runs is a small proof of concept in a scratch directory, never among the project's files. The run ends with the report; whether and how to build is the user's call.

**Cheap is part of the design.** Every subagent loads its harness and the project's instructions before it does any work, so each one costs real tokens. Three candidates is the default, and fewer is better when the problem allows it.

## Before anything else

On first use in a session, in this order, before any other step:

1. **Check whether `use-premium-models-efficiently` is installed** (look in the skills your harness lists). When it is, it decides which model each subagent runs on. Never install it, and never suggest installing it.
2. **Read `model-routing.md` in full only when `use-premium-models-efficiently` is not installed.** When it is installed, do not open `model-routing.md`: it is a shorter copy of the same rules and only fills your context.
3. **Read `prompts.md` in full.** It holds the exact prompts for the candidates, the judge, and the prover. Read it again before each dispatch step. The summaries below remind you of text you have read; they never replace it.

## The flow

```text
1 Frame -> user says go (or said to skip it) -> 2 Fan out -> 3 Judge (blind) + your own scores -> 4 Pick and graft -> 5 Prove -> 6 Report
                                                                                 ^                  |
                                                                                 +-- problem found -+ (back to 4, or to 1)
```

### 1. Frame — and show it before spending anything

Read the code and the context the problem touches, so the frame rests on facts and not on memory. Then write down:

- **The problem**, in two or three plain sentences: what has to be true when it is solved, and for whom.
- **The hard constraints**: what every acceptable design must satisfy (a compatibility promise, a deadline, a dependency that cannot change, a limit on cost or size). A design that breaks one is out. Take them from the user's words and from the code; never invent one.
- **The rubric**: 3 to 6 criteria that tell a good design from a better one, such as "smallest change to existing callers", "easy to undo", "clear ownership of the data". Each criterion is one line and says what a high score looks like. Give a weight only when the user says one criterion matters more. Every need a criterion measures must also be in the problem or the hard constraints: candidates never see the rubric, so a need written only there is one no candidate designs for.
- **The candidates**: how many (3 by default), and the starting angle each one gets (see *Angles* below).

Show the user the problem, the constraints, the rubric, and the number of candidates in one short message. Wait for a go. The user can change any of it: more or fewer candidates, how many run at once, a criterion added or dropped. Apply what they change and start. Nothing is dispatched before the go.

**One exception: a go given in advance.** When the person has said, in their own words and before seeing the frame, to skip this check and just run ("skip the preamble and just go", "don't wait for me, run it"), start without waiting, and show the whole frame, in full, as you begin, so they can stop or change it. The words must be theirs: never infer a go from hurry, from silence, or from an earlier run. Without such words, wait for the go.

**When the problem has one obvious answer**, say so in the same message and recommend skipping the arena. When the harness cannot run subagents at all, say that the arena needs them; offer to write the candidates yourself one after another, and say plainly that they will not be independent.

### 2. Fan out — candidates write proposals, not code

Re-read the candidate prompt in `prompts.md`. Dispatch one subagent per candidate, all at once, in the background where the harness allows.

- **At most 7 run at once.** More candidates than that run in a later wave, and only when the user asked for more than 7. The user can set a lower limit; follow it. A limit below the candidate count, the user's or one another skill passed, never cuts the count: the candidates run in waves of at most that many, and these waves need no ask. The provider may allow fewer at once than that. A subagent that fails at once beside a running one, or with a provider error before any work (a refused or dropped connection, a rate or concurrency limit, an "overloaded" or "already in progress" error, an empty or aborted response), first means less parallelism is needed, not a failed task: do not retry it beside the running ones, send it up a tier, or report it as failed. Wait until the running subagents report, then start it again alone as a new subagent with the same prompt and model tier. The next time two or more are ready, start them side by side once more. If a subagent is refused again the same way, the level is how many were running when it was refused (one, when beside a single running subagent): run waves of that size for the rest of the run, keep it in your notes, and tell the user once in one line ("This provider allows <n> subagents at a time here, so the rest run <n> at a time."); this is not a cut to the candidate count. A refusal that does not repeat changes nothing and is not mentioned. If the provider refuses the solo attempt before work starts, treat it as an availability issue. When retrying a failed task, use a fresh subagent at the next higher available tier that meets every floor. Only the flagship can retry at the same tier. The solo capacity check does not count as a task retry. A subagent that fails after real work, or for a cause in the task itself (a bad prompt, a missing file, a lock held, a failing test), is an ordinary failure, not this case.
- **Each candidate gets the problem, the hard constraints, the relevant files, and its angle.** It never sees the rubric, so it solves the problem instead of writing to the score. It never sees another candidate's work.
- **Each candidate reads the code and writes a proposal.** It changes no file, creates no worktree, and writes no production code. A short sketch of an interface or a data shape inside the proposal is fine.
- **Mixing model families is a bonus.** When the harness offers more than one model family, spread the candidates across eligible families. When it offers one, use one. Variety comes first from the angles.
- **A candidate that returns nothing usable is dropped and noted** (empty, off the problem, or still asking questions). The run goes on with the rest. A comparison needs at least two: with fewer than two left, tell the user what happened and ask whether to run new candidates.

#### Angles

Each candidate gets a different starting angle, one line long. It is a place to start, not a rule to obey: the candidate still has to meet every hard constraint. Pick the angles that fit the problem; for three candidates, the first three are a good default. When the user asks for more candidates than there are fitting angles, write a new one-line angle for each extra candidate, drawn from the problem and different from every other angle in the run (for example, the constraint most likely to be wrong, or the caller most likely to break). When you cannot write one that really differs, run fewer candidates and say so in the frame message: two candidates on the same angle mostly repeat each other.

| Angle | The candidate is told |
|---|---|
| Smallest change | "Find the smallest change to what exists that solves this." |
| Reuse | "Solve this with what the codebase and its current dependencies already have." |
| First principles | "Design this as if you were building it today, from first principles, and say what it would cost to get there from here." |
| Failure first | "Design for the worst day: bad input, a crashed process, a slow dependency." |
| Easy to change | "Design the version that is easiest to change or remove a year from now." |
| Known pattern | "Use the most widely known pattern for this kind of problem in this language or ecosystem." |
| Simplest data | "Start from the simplest data model that could work, and let the code follow it." |

### 3. Judge blind, and score it yourself

Re-read the judge prompt in `prompts.md`. Before the judge sees anything, **anonymize**: shuffle the proposals, label them `A`, `B`, `C`, and so on, and remove anything that names the angle, the model, or the subagent. Keep the mapping to yourself.

- **The judge** is one fresh subagent. It gets the problem, the hard constraints, the rubric, and the anonymized proposals. It checks each proposal against each constraint, scores each criterion from 1 to 5 with a one-line reason, names the strongest idea in each proposal, and ranks them. Use a different model family from the one most candidates used whenever an eligible alternative exists.
- **Your own scores.** While the judge runs, score every proposal yourself, criterion by criterion, with the same scale and a one-line reason each. Finish before you open the judge's result, so its numbers do not steer yours.
- **Compare.** Where you and the judge differ by 2 or more on a criterion, or disagree on a constraint, re-read that part of the proposal and decide. Write down each such difference and your final call; it goes in the report.

### 4. Pick and graft

- **Pick a base**: the proposal with the best final scores that breaks no hard constraint. On a tie, take the one that is easiest to extend, then the one with the cleaner boundary between parts, then the one with the smaller surface (fewer new files, types, settings, and moving parts).
- **Graft**: fold in the best one or two ideas from each losing proposal, only where they fit the base without changing its shape. An idea that needs the base to be rebuilt is not a graft; it is a reason the other proposal might be the better base, so check the pick again.
- **When the proposals converge**, the shared shape is the answer. Say so: agreement between independent candidates is evidence.
- **When every proposal breaks a hard constraint**, there is no base: never pick the least broken one. When they all break the same constraint, that constraint may be impossible to meet or wrongly stated; say so to the user, and ask whether it really holds before any new fan-out.
- **When they diverge so widely that the frame looks wrong** (they solved different problems, or each broke a different constraint, including the case above), stop. Write a new frame, tell the user in plain words what was wrong with the first one, and show the new frame before any new fan-out.
- **Rank the fallbacks**: the other proposals that break no hard constraint, best first. For each, write when to switch to it: the condition under which its trade-off beats the chosen design ("if the old clients can be dropped", "if the write rate grows past what one table handles").

### 5. Prove — a fresh subagent tries to break it

Re-read the prover prompt in `prompts.md`. Dispatch one fresh subagent with the chosen design (graft included), the problem, the hard constraints, the rubric, the path of a scratch directory you made, the code state to test against, and any limits on the proof named in the frame. Never give it your reasons for picking the design or your view that it works.

- **You make the scratch directory, and you remove it.** Create a new empty directory for this prover alone, in the scratch area your harness gives you. When it gives none, it goes in `.agent-scratch/` at the root of the work tree (in the current working directory outside a git repository): first write `.agent-scratch/.gitignore` with the single line `*`, so git never lists it. Only when that folder cannot be written, or is a symbolic link or holds files git tracks (the repository put it there), does the system temp directory serve. Put it nowhere else in the work tree. A copy of code in `.agent-scratch/` with no `.git` of its own is inside the checkout, so a git command run in it acts on the checkout. Write its full path into the prompt and keep it: it is how you check on the prover while it runs. When the prover reports, fails, or is stopped, read what you need from the directory, check its path with `realpath` and `ls`, and remove it by its literal path, before the next proof or the report. The prover never removes it: one that fails or is stopped would leave the copy of the code, its build output, and its package caches on disk. Each new proof gets a new directory. Remove only what this run created, never the user's own package or build caches. At the run's end, remove `.agent-scratch/` too if only its `.gitignore` is left.
- **You name the code state.** A design that touches uncommitted work is tested against the working tree with those changes copied in. A clone holds committed files only, so use one only when the design is about committed code. The prover reports the commit (`git rev-parse HEAD`) and what `git status --short` showed, and the report says which state each proven result ran against.

- **Where the design can be tried, it runs a small proof of concept** against the real code in the scratch directory you made. It copies what it needs there (the files from the code state you named, or a local clone when that state is committed), installs nothing outside that directory, and writes nothing in the work tree outside it.
- **Where it cannot be tried, it argues** against each hard constraint and each rubric criterion in turn, and looks for the input, the load, or the caller that would break the design.
- **It labels every result** as proven by running (with the command and what it printed), argued (with the reasoning), or broken (with the evidence).

When the prover finds a problem the pick missed: go back to step 4 when a different graft or the next fallback fixes it, or to step 1 when a constraint or the problem itself was wrong. Each new proof is a new subagent. **After two proofs that both find a problem, stop** and report to the user instead of a third round: what keeps failing (the constraint or criterion, the prover's evidence from each round, and what you changed between rounds), and what the user can decide (a different fallback, a changed constraint, or building with the risk stated).

**A change you make to the design after the last proof ran is neither proven nor argued by the prover.** The report labels it as changed after the last proof and not checked, in *What the run left out*, however small it is.

**The user may waive the proof** ("no more agents", "skip the proof"). Only the user's words waive it; never skip it on your own reading. When waived, dispatch no prover. The report then says the proof was waived and that nothing was proven by running; the proven list is empty, and what you checked by reading goes under argued.

### 6. Report — then stop

One message, in plain words, in this order. Each part opens with its name in bold, exactly as written here, so a reader or another skill can find it by name:

1. **Chosen design**: in a few sentences, what it is, how it meets the problem, and which grafted ideas came from which other proposal.
2. **Why it won**: a short table of the final scores per criterion, and any place where you overruled the judge, with the reason.
3. **Fallbacks**: in order, best first, each with one line that starts `When to switch:` and gives the condition.
4. **Proven and argued**: two separate lists, **Proven** and **Argued**, with the code state the proof ran against (the commit, and whether uncommitted changes were included). Proven means a command ran and its output showed it. Argued means reasoning only. If the user waived the proof, say so here. Never call the result formally verified, and never let an argued point read as a proven one.
5. **What the run left out**: dropped candidates and why, a constraint you could not check, a risk nobody tested, any change made after the last proof.

Then stop. Do not start building, do not write production code, and do not ask whether to build in a way that assumes the answer. One plain line saying the design is ready for them to decide on is enough.

**A run that ends with no design says so by name.** It ends that way when the user agrees to skip it (step 1), declines new candidates (step 2), keeps a hard constraint that every proposal breaks (step 4), picks none of the options at the proof stop (step 5), or stops the run. Its last message opens with **No design chosen**, in bold, exactly as written, then says in plain words why (for a skipped run, the obvious answer itself), what the run found that still holds (the constraint no proposal met, the prover's evidence), and each proposal that breaks no hard constraint, with a `When to switch:` line. When the user chooses at the proof stop to build despite the problem, a design was chosen: write the report above, with each problem the prover found listed under **What the run left out** as not fixed.

## Handed a problem by another skill

Another skill may start an arena in the middle of its own work, after the user said yes to one. From that skill you need five things: **the problem**, **the hard constraints** (the user's words and what that work has already settled), **where to look** (the files and the facts it found), **the limit on how many agents run at once**, and **the limits on the proof** (what it may not reach, such as the network or an install). When one is missing, find it in the code and the conversation, or ask the user in the frame message. The frame names the limits on the proof, and the prover's prompt carries them: a check that needs more than they allow is argued instead, and the report names it under **What the run left out**.

Everything in this skill still holds. You read the code yourself and build the frame from it: a constraint the code contradicts is raised in the frame, not taken on trust. The frame is shown to the user and waits for their go; a yes to running an arena is not a go on the frame, unless the user said in their own words to skip that check. The candidate count, the limit of 7 at once (lower when the caller passed a lower limit, in waves as step 2 says), the one-shot and watchdog rules, and the ban on production code are unchanged. The run ends with the report under the part names in step 6, or with a message that opens with **No design chosen**, exactly as written, so the other skill can tell which ending it got. The arena ends with the report; what happens next is decided by the other skill's rules and the user, not by this one.

## Subagents are one-shot

Every subagent (candidate, judge, prover) gets one self-contained prompt, does it, returns its result, and ends. This is a hard rule.

- **Never resume, message, or continue a subagent that has reported** (`SendMessage` in Claude Code, or the equivalent elsewhere). A re-check, a second proof, a follow-up question, or a retry is a **new** subagent whose prompt carries everything it needs, including the earlier result (or the diagnosis, for a replacement), in the place `prompts.md` gives for it.
- **Never tell a subagent to wait** for you, for another subagent, or for the user. A question it cannot answer ends its run: it reports the question, and the answer goes into a new prompt.
- **Only the main session dispatches.** A subagent never starts another subagent or agent command-line run (`codex exec`, `claude -p`), so split the work before dispatch. Each start reloads the harness, project instructions, and skill list, and each handoff loses context.
- **Every prompt ends with the closing line** written at the end of each template in `prompts.md`.

Why: a subagent's prompt cache expires within minutes of going idle, so a later message to it re-reads its whole history at full price. A fresh prompt costs a fraction of that.

**Commands are classified, monitored by state, and pre-validated before any destructive action.** Separate **long-lived services** (`npm run dev`, local servers, databases, watchers — meant to stay alive even while idle; start detached with a PID and a log, verify readiness with a bounded check, never block waiting for them to exit, and never kill or restart one just because it is idle) from **finite commands** (tests, builds, linters, installs, scripts — meant to exit; run non-interactively with stdin closed and watch mode off, such as `< /dev/null`, `CI=true`, `--run`, `--watchAll=false`). Any finite command that may run past three minutes starts in the background with its PID recorded and its output and exit code going to a log, `( <command>; echo "EXIT=$?" ) > <log> 2>&1 < /dev/null & pid=$!`, because a silent wait past five minutes expires the subagent's prompt cache. The subagent checks it with a foreground loop capped at three minutes, `for i in $(seq 18); do (grep -q '^EXIT=' <log> || ! kill -0 "$pid" 2>/dev/null) && break; sleep 10; done; wc -c < <log>; tail -n 5 <log>`, never a bare `sleep` and never a monitor or notification with no cap. On each check it reasons about the command's actual state instead of looping until `EXIT=`: keep waiting while the process is alive and making real forward progress (new output, modules compiling, active CPU or disk work on a step known to be quiet), even on a long build; stop it safely and report if it died without writing `EXIT=`, is waiting on an interactive or watch prompt (re-run it non-interactively), is looping on the same error, or is frozen with no progress across consecutive checks when that does not fit the command. **Before any destructive or irreversible command** (`kill`, `rm`, `git reset --hard`, `git clean`, `git worktree remove`, `git branch -D`, `docker rm`/`prune`, recursive `chmod`/`chown`), inspect the exact target in a separate read-only command first (`ps -o pid=,pgid=,ppid=,args= -p <pid>` and its working directory for processes; `realpath` and `ls` for paths; `git status`, `git clean -n`, or `docker ps` for state), then run the destructive command with the verified literal values only — never inline `$(...)`, unverified `$VAR` interpolation, unverified globs, `pkill -f`, or `killall`, and never `-<pgid>` unless that PGID is verified isolated from the shell, the harness, and unrelated processes. This covers the prover's scratch directory too: check it with `realpath` and `ls` before removing it.

**Watch your in-flight subagents.** Do not score, pick, or report on a subagent's work until its final result arrives, and never assume silence means progress. Record when each subagent starts, arm **one** lightweight periodic check-in for the active wave (the harness's one-shot timer or wakeup with early cancel when there is one, otherwise an expiring background reminder or a bounded `wait` timeout, canceled once the wave finishes — never a foreground polling loop), and check elapsed times on every incoming turn. On a check-in, inspect external state (the harness's task status and output, the growth of the log files in the scratch directory path you gave the prover, `ps`) instead of messaging a subagent that may be blocked. Leave work that is progressing alone. Stop a subagent that is clearly stuck or looping (pre-validating any cleanup command, and never touching services the session started for other work), then send at most one fresh replacement at the retry tier in *Model choice* with the diagnosis, or drop the candidate and note it. Ask the user when a long run is genuinely unclear.

## Model choice

When `use-premium-models-efficiently` is installed, follow it. Otherwise follow `model-routing.md`. Keep the frame, your own scores, the pick, the graft, and the report. Use the cheapest tier for fully specified edits or raw evidence capture. Candidates, the judge, and the prover reason, so use the least capable suitable tier above cheapest. Split mechanical work from judgment when useful or use the tier required by the most demanding part. For work using images, audio, or video, start at the second-highest tier (Claude Opus or GPT Sol) and use only the flagship above it. Set effort internally, using high for design, judging, and proof where supported. Discuss model or effort only when asked. When retrying failed work, dispatch a fresh subagent with the diagnosis at the next higher available tier that meets every floor. Only the flagship can retry at the same tier. Changing effort alone never substitutes for moving up. A pre-work provider refusal uses the solo capacity check in step 2.

## The pull you will feel

| The pull | The reality |
|---|---|
| "The user will want more candidates; I'll run five." | Three is the default. More only when the user asks. Each one costs a full harness load. |
| "I'll give the candidates the rubric so they aim at what matters." | A candidate that sees the rubric writes to the score. They get the problem and the constraints only. |
| "Proposal B is obviously the angle-3 one; the judge can know." | The judge scores blind. Strip angles, models, and names before it sees anything. |
| "The judge already scored them; I'll just take its ranking." | You score every candidate yourself, before reading the judge, and you make the call. |
| "The proof is a small change away from being real code; I'll put it in the repo." | The proof lives in a scratch directory and stays there. This skill writes no production code. |
| "The prover argued it holds, so it is verified." | Argued is not proven. The report keeps the two apart and never says formally verified. |
| "The user agreed with the design, so I'll start building." | The report is the end of the run. Building is the user's call, asked separately. |

## Red flags — stop and correct

- A subagent dispatched before the user saw the frame and said go, unless they had said in advance to skip the check; a go inferred from hurry, silence, or an earlier run; a run started on a go given in advance without the full frame shown in the same message.
- More than 3 candidates without the user asking, more than 7 at once, or a second wave the user did not ask for (a wave the provider's settled level forces is not one).
- A candidate given the rubric, another candidate's proposal, or a worktree; a candidate that wrote code or changed a file.
- The judge shown an angle, a model name, or which subagent wrote which proposal.
- Your own scores written after reading the judge's, or not written at all.
- A base picked that breaks a hard constraint, or the least-broken proposal picked when all of them break one; a graft that rebuilds the base.
- A proof that wrote in the work tree outside its scratch directory, a scratch directory removed without checking its path first, one still on disk after its prover reported or was stopped, or one left to the prover to create or remove.
- A third proof round instead of a report; a proof skipped without the user's word; a report that mixes proven and argued, calls anything formally verified, or presents a change made after the last proof as proven or argued; a proof run against committed files for a design about uncommitted work, with no note of it.
- Production code written, or building started, after the report; a report part renamed, merged, or left out, so a calling skill cannot find it by name.
- A rubric criterion that measures a need the problem and the hard constraints do not state.
- A run that ended with no design and no **No design chosen** at the start of its last message.
- When another skill handed you the problem: the frame skipped because the user said yes to an arena, more agents at once than the limit it passed, candidates cut to fit that limit, or a proof that went past the limits it passed.
- A reasoning role on the cheapest tier, a multimodal task below the second-highest tier, or a failed task retried outside the tier rule in *Model choice*.
- A subagent that failed at once beside a running one, or with a provider error before any work, retried beside it, sent up a tier, or reported as failed instead of run again alone once the others reported
- A subagent resumed or messaged after it reported, told to wait, or told to start another subagent or agent command-line run; an in-flight subagent left unchecked with no start time or check-in armed.
- `prompts.md` not read this session; `model-routing.md` opened when `use-premium-models-efficiently` is installed.

## Checklist

- [ ] Checked whether `use-premium-models-efficiently` is installed; `model-routing.md` read only if it is not; `prompts.md` read in full
- [ ] Frame written from the code: problem, hard constraints, 3 to 6 criteria (each need they measure also in the problem or the constraints), candidate count and angles
- [ ] Frame shown to the user and a go received before any dispatch (or, when the person said in advance to skip the check, the full frame shown at the start)
- [ ] Candidates dispatched (3 by default, at most 7 at once), each with a different angle, no rubric, no code, closing line last
- [ ] Empty candidates dropped and noted; at least two left
- [ ] Candidates, judge, and prover routed at or above the applicable floors, with effort set internally and any failed task retried under the tier rule
- [ ] Proposals anonymized and shuffled before the judge saw them
- [ ] Your own scores written before reading the judge's; differences of 2 or more resolved and noted
- [ ] Base picked by score and the tie-break order; best ideas grafted; fallbacks ranked with when to switch
- [ ] Fresh prover dispatched without your reasons, with a scratch directory you made and a code state; that directory removed once the prover reported or was stopped; proof run where possible, writing no project file; or the user waived the proof and the report says so
- [ ] Report under the part names in step 6: **Chosen design**, **Why it won**, **Fallbacks** (each with `When to switch:`), **Proven and argued** with the code state, **What the run left out** (including any change after the last proof); nothing called formally verified; or, when no design was chosen, a last message that opens with **No design chosen**
- [ ] Stopped after the report; no production code written
