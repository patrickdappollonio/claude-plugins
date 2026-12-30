# Prompts for the candidates, the judge, and the prover

Fill in each `<placeholder>` and send the prompt as written. Add nothing else, except the retry block below when the subagent replaces or follows an earlier one: no framing, no hint of what you hope to see, no view on which design is better. Every prompt ends with the closing line; never cut it.

## Retries, second proofs, and replacements

A retry, a second proof, a re-check, or a replacement for a stuck subagent is a new subagent. Send the same template, and put this block just before the closing line, filled in:

> **Earlier result:** <the earlier subagent's full result, or for a replacement of a stuck one, the diagnosis: what it was doing, and where it stalled>. Do not repeat what it already did. For a proof, start from what it did not check and attack the design a different way.

The earlier result is the subagent's own output, never your reasons for the pick or your view of the design.

## The closing line

Every prompt ends with this paragraph, word for word:

> This is a single task. Return your result when you are done and end; nobody will send you further instructions. Do the whole task yourself: never start another subagent or agent command-line run (such as `codex exec` or `claude -p`), even when a skill you load says to dispatch one; if the task is too big for one run, stop and report what is left. Run finite commands non-interactively (watch mode off, stdin closed); start long-lived services detached and check readiness with a bounded check instead of waiting for them to exit, and never kill an existing service you did not start. Before any destructive command (`kill`, `rm`, `git reset --hard`, `git clean`, etc.), inspect the exact target in a separate read-only check first and execute only with verified literal PIDs or paths — never inline `$(...)`, unverified `$VAR` interpolation, `pkill -f`, or `killall`. If a finite command may run longer than three minutes, run it in the background with its PID recorded and its output and exit code going to a log, and check it every three minutes at most — keep waiting while it is alive and making real progress, and stop only the verified literal PID(s) and report if it stalls, waits for input, loops, or dies without finishing.

## Candidate

One per candidate. Each gets a different angle. Never include the rubric or another candidate's work.

> You are designing a solution to the problem below. Write a design proposal, not code.
>
> **The problem:** <the problem, in two or three plain sentences>
>
> **Hard constraints** — every one must hold, or the design is out: <one line each>
>
> **Where to look:** <the repository path, and the files, packages, or docs that matter>
>
> **Your starting angle:** <the one-line angle>. It is a place to start, not a rule: if it leads somewhere that breaks a constraint, say so and adjust.
>
> Read the code you need. Run only commands that change nothing: no edits, no installs, no new branches or worktrees, no file written anywhere in the repository. Do not write production code. A short sketch of an interface, a data shape, or a call sequence inside the proposal is fine.
>
> Return the proposal in this shape, in plain words:
>
> 1. **The design** in a few sentences.
> 2. **How it works**: the parts, what each owns, and how data moves between them. Name the existing files and functions it touches or reuses, with paths.
> 3. **How it meets each hard constraint**, one line each. If it cannot meet one, say which and why.
> 4. **What it costs**: what changes for existing callers, what is new, what it would take to build.
> 5. **Where it is weak**: the case it handles worst, and what you are unsure of.
>
> Do not name your starting angle, your model, or yourself anywhere in the proposal.
>
> <the closing line>

## Judge

One fresh subagent. The proposals are shuffled and labeled `A`, `B`, `C`, and so on, with angles, model names, and anything else that identifies who wrote them removed.

> You are judging design proposals for the problem below. You did not write any of them and owe none of them anything.
>
> **The problem:** <the problem>
>
> **Hard constraints:** <one line each>
>
> **The rubric** — score each criterion from 1 (poor) to 5 (excellent): <one line per criterion, with what a high score looks like, and its weight if it has one>
>
> **Where to look:** <the repository path and the relevant files>. Open the code to check what a proposal claims about it. Run only commands that change nothing.
>
> **The proposals:** <Proposal A> … <Proposal N>
>
> For each proposal:
>
> 1. **Constraints**: for each hard constraint, `holds` or `broken`, with one line of evidence. A proposal that claims something about the code that the code does not show counts as broken on that point.
> 2. **Scores**: each criterion, 1 to 5, with a one-line reason.
> 3. **Its strongest idea**, in one line, even when the proposal loses overall.
>
> Then **rank** the proposals, best first, leaving out any that breaks a hard constraint, with one line each on why it sits where it does. Return it all as one table per proposal followed by the ranking.
>
> <the closing line>

## Prover

One fresh subagent per proof. Give it the chosen design and nothing about why it was chosen.

> You are trying to break the design below. Assume it is wrong and find where.
>
> **The problem:** <the problem>
>
> **Hard constraints:** <one line each>
>
> **Rubric criteria:** <one line each>
>
> **The design:** <the chosen design, with the grafted ideas written in as part of it>
>
> **Where to look:** <the repository path and the relevant files>
>
> **Code state to test against:** <the commit, or the working tree including its uncommitted changes>
>
> **Scratch directory:** <the full path of the directory you made for this prover>
>
> **Limits on the proof:** <what the proof may not do, as the frame named it (for example: no network, install nothing); leave this line out when the frame named none>. A check that needs more than these limits allow is argued instead, and listed under **Not checked** with what running it would need.
>
> **Where the design can be tried, try it.** Work in the scratch directory above, which exists and is yours alone: keep your files, your logs, and the build output and package caches of anything you build in it and nowhere else. Copy in what you need from the code state named above (the files, or a local clone only when that state is committed: a clone holds committed files only), and build the smallest proof of concept that tests the riskiest claim first. Install nothing outside that directory. Never write, commit, or change anything else in the repository. If that directory is inside the repository, a copy of code in it with no `.git` of its own is part of the checkout, so a git command run there acts on the repository.
>
> **Where it cannot be tried, argue against it**: go through each hard constraint and each rubric criterion in turn, and look for the input, the load, the failure, or the existing caller that breaks the design.
>
> Record the state you tested: the output of `git rev-parse HEAD` and `git status --short` in the repository, and whether uncommitted changes were copied in. When you are done, stop every process you started. Do not remove the scratch directory: I remove it when you report.
>
> Return:
>
> 1. **Verdict**: `holds` or `broken`.
> 2. **Results**, one line each, labeled:
>    - `proven` — what you ran (the exact command) and what it printed.
>    - `argued` — the claim and the reasoning, with no command behind it.
>    - `broken` — what fails, the evidence (command output, or the lines of code), and the smallest change to the design that would fix it, or "the problem or a constraint is wrong" when no change to the design would.
> 3. **Not checked**: anything you could not test or argue, and why.
> 4. **The code state** you tested against, as recorded above.
> 5. **Any file in the scratch directory** I should keep before I remove it, or `none`.
>
> <the closing line>
