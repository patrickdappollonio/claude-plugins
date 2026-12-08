# Subagent Watchdog and Recovery

Read this file before inspecting, extending, or stopping a subagent that looks slow, quiet, or stalled. Keep `SKILL.md`'s rule in mind at every step: never accept, review, or merge work until a final report arrives, and never assume silence means progress.

## Services vs. finite work

Before judging whether a running command or subagent is stuck, separate two kinds of processes:

- **Long-lived services** (`npm run dev`, local preview servers, databases, tunnels, file watchers) are meant to stay up indefinitely, often with zero log output while idle. Never wait for one to exit, never treat idleness or age as a hang, and never kill or restart a service that belongs to the session or the user — tearing one down mid-session breaks active operations and creates port races on restart.
- **Finite commands** (tests, builds, linters, installs, migrations, scripts, proofs of concept) are meant to exit. When one runs without ending, reason about its actual state rather than relying on a fixed clock alone.

## Arming the watchdog

Whenever one or more subagents are running, keep **one** check-in mechanism active for the whole batch — never foreground busy-polling (that blocks the chat) and never one timer per subagent:

1. **Harness one-shot timer or wakeup first** (e.g., a scheduled timer that cancels early when a subagent completes, or a wakeup/monitor tool), set to roughly 10–15 minutes (or shorter when every running subagent is a quick check or proof of concept).
2. **Expiring background reminder fallback** when the harness has no native timer: one lightweight background check command that exits after the check-in interval so the harness notifies you, cancelled as soon as the last subagent in the batch reports. Avoid a bare `sleep` where the harness refuses it.
3. **Bounded `wait` timeout** in harnesses where background commands do not wake an ended turn: pass a finite timeout on the wait call itself instead of waiting indefinitely.

Also check the `dispatched_at` timestamps of every other running subagent in `chief-of-staff-record.md` whenever *any* turn fires — another subagent finishing or a message from the user is a free check-in. Cancel the watchdog as soon as no subagent is running.

## Inspecting an in-flight subagent

Do not rely on messaging a slow subagent to ask how it is doing: when a subagent is blocked inside a hung shell command, a message queues behind the blocked tool call and is never read. Inspect external evidence first:

1. **Harness task status and output:** check the harness's non-blocking subagent list, task status, or output/transcript tail to see what tool call is active and when the last model turn or tool event happened. A run of an outside agent command-line tool you started by command (such as OpenCode or the Codex CLI) has no harness task: its status and output are its log and its recorded PID. Check the log's size and last lines, whether it shows `EXIT=`, and whether the PID is still alive (`kill -0 <literal-pid>`, or `ps -o pid=,etime=,args= -p <literal-pid>`). A log with `EXIT=` is a finished run; a PID that is gone with no `EXIT=` line is a run that died, handled as stuck.
2. **Workspace activity:** in the subagent's worktree, check `git status --short`, `git log -1 --oneline`, and recently modified files or command logs (size and last lines).
3. **Process state:** when a command is running inside that worktree, check `ps` for its process tree, CPU activity, and elapsed time.

## Judging the state

Match what you observe against what that specific command is supposed to be doing:

| What you see | Verdict | Action |
|---|---|---|
| Active log growth with *new* progress (tests advancing, crates/modules compiling, image layers pulling), or active CPU/I/O on a known-quiet step like linking or bundling | **Legitimate slow work** | Leave it alone, record `last_checked_at` and what moved, and re-arm the next check-in. |
| Interactive or watch-mode prompt in the log (`Press q to quit`, `[y/N]`, pager), deadlocked test at 0% CPU with unchanged log across check-ins, process died without writing `EXIT=`, or spin loop repeating the same failing edit or error | **Stuck or looping** | Intervene now (*Stopping and recovering*). |
| Running far longer than usual and you cannot tell from the log or process state whether it is making real progress or stuck | **Ambiguous** | Leave it running for now, report to the user what it is running, how long it has been going, and what the log and process state show, and ask whether to keep waiting or stop it. |

## Pre-validating destructive commands

Before running **any** destructive or irreversible command — `kill`, `rm`, `git worktree remove`, `git branch -D`, `git reset --hard`, `git clean`, `docker rm`/`prune`, recursive `chmod`/`chown`, or dropping data — separate target inspection from execution:

1. **Never combine target discovery with execution.** Never run `kill $(...)`, `rm -rf $(...)`, `rm -rf "$VAR/..."`, `kill -$pid` where the variable is read or computed inline, `pkill -f`, `killall`, `xargs rm`, or unverified globs. An empty or wrong `$pid` in `kill -$pid` can target `-0` (your own process group) or `-1` (every process owned by the user); an empty `$dir` in `rm -rf "$dir/"` targets `/`.
2. **Inspect first in a read-only command:**
   - **Processes (`kill`):** read the recorded PID and run `ps -o pid=,pgid=,ppid=,args= -p <literal-pid>` (and inspect its working directory via `/proc/<pid>/cwd` or `lsof` where available). Confirm the PID is a strictly positive integer `> 1`, matches the exact command and worktree the subagent launched, and is not a user/session service. In non-interactive shells `&` inherits the caller's PGID unless started in its own session (such as `setsid`), so **never** pass `-<pgid>` unless you verified that PGID is isolated from your shell, the harness, and unrelated processes; otherwise target only the individually verified literal child PID(s).
   - **Paths (`rm`, destructive `mv`, recursive `chmod`/`chown`):** run `realpath` and `ls -la` (or a shallow `find`) on the path first; confirm it is non-empty, not `/` or `$HOME` or the repository root, and sits inside the expected worktree or scratch directory.
   - **Git / containers / data:** run the read-only preview first (`git status`, `git worktree list`, `git clean -n`, `docker ps`) so you see the exact items affected.
3. **Execute with verified literals only:** paste the verified literal numeric PID(s), resolved path, branch, or container ID directly into the command, with no variable expansion or command substitution, preferring the gentler form first (`kill -TERM` before `kill -KILL`, targeted `rm` over `rm -rf`).

## Stopping and recovering

A subagent that failed at once while another was running, or with a provider error before it did any work (a refused or dropped connection, a rate or concurrency limit, an "overloaded" or "already in progress" error, an empty or aborted response), is not stuck: first read it as too much parallelism. Do not retry it beside the running ones or send it up a tier. Wait until the running subagents report, then start it again alone as a new subagent with the same packet; the next time two or more pieces are ready, start them side by side once more. If a subagent is refused again the same way, the level is how many were running when it was refused (one, when beside a single running subagent): keep to it for the rest of the session and write it in the record. A refusal that does not repeat changes nothing. If it fails alone too, it is a real failure and the steps below apply; the run made as the check is not the one retry. A subagent that fails after real work, or for a cause in the task itself (a bad prompt, a missing file, a lock held, a failing test), is an ordinary failure, not this case.

When a subagent is confirmed stuck or looping:

1. **Stop the subagent** with the harness's stop/kill tool. For a run of an outside agent command-line tool, stop its recorded PID: inspect that exact target first as *Pre-validating destructive commands* says, confirm it is the tool's command in the expected working copy, then `kill -TERM` the verified literal PID.
2. **Clean up only its own verified leftovers:** follow *Pre-validating destructive commands* above before stopping any orphaned process or removing any stale `.git/index.lock` in its worktree. Its scratch folder is removed after step 3, as *Scratch folders* in `SKILL.md` sets. Never kill processes you did not verify belong to that subagent — especially any running dev server, database, or session service.
3. **Salvage and diagnose before re-dispatching:** read the last log lines, tool output, and `git status` / `git diff` / `git log` in its worktree so you keep any valid commits or partial progress and identify *why* it hung (watch mode, missing non-interactive flag, stdin wait, port conflict, deadlocked test, environment failure).
4. **Retry at most once with the diagnosis:** send a **new** one-shot subagent (never resume the stopped one) whose packet carries the worktree's current commits, the exact cause of the hang, and the concrete adjustment (such as `--run`, `CI=true`, `< /dev/null`, or a narrower test filter). For an outside agent command-line tool, the replacement is a new run of the tool, started in the log-and-`EXIT=` form with a full packet carrying the same diagnosis, never a continued session of the stopped run.
5. **Escalate on repeat or environment failure:** if the same command hangs a second time, or the cause is outside the task (broken local runtime, missing service, permissions), stop retrying and report the blocker to the user with the command, elapsed time, and the tail of the log.
