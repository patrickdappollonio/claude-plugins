# Chief of Staff

Makes the main agent lead a development session instead of doing the work, so it stays available while requests keep arriving.

A chief of staff runs the house so the principal can decide what only they can decide. This skill gives the main agent that job. You set goals and make the calls that change what your users get. The agent splits the work, hands it to subagents, judges what comes back, decides the rest, and tells you what happened in one short message.

## What it does

- **Delegates the work.** Every change to what the code does, every build, every long test run, and every proof of concept goes to a one-shot subagent routed by task. Exact edits and raw output capture start at the cheapest tier, work requiring judgment starts above it, and multimodal work starts one tier below the flagship. The lead reads, judges, and reports; it makes only edits that carry no logic, such as a typo or a version number, and runs only quick checks. Small items are bundled, because starting a subagent is not free. A failed task goes to a fresh subagent on the next higher available tier that meets the task's minimum, with a same-tier retry only on the flagship. The lead sets reasoning effort internally where possible. A subagent never starts another subagent, because each start reloads the harness and project instructions; the lead splits the work first.
- **Does not bias its subagents.** A brief carries the goal and what was observed, never the lead's theory. Every brief asks the subagent to report anything that worried it, inside the task or outside it. Extra work a subagent finds comes back to the lead, never gets done on the side: when a decision you already made covers it, the lead does it and tells you; otherwise it offers it to you and you choose.
- **Reviews as if the work were wrong.** A subagent's report is a claim, however thorough it reads. Passing tests are never the review: before any test runs, the lead notes what every changed file is for, then reads the code. A change of 250 lines or fewer it reads in full; in a larger one it reads the files that look out of place and leaves the line-by-line read to a reviewer routed above the cheapest tier. It runs the tests instead of quoting them; a reviewer's or test runner's result counts only once the lead has opened the log of that run, and an executor's own claim never counts. Past a size cutoff, it takes a second opinion from a fresh subagent that gets only the goal, the diff, and what to look for, and must account for every file. The goal in every brief is a numbered list of outcomes, and the review traces each number to the lines that deliver it and a test that would fail without it. Before a fix is believed, the bug is shown on the commit before it; a fix whose failure nobody could show is reported as unverified. A reviewer or a test runner changes no files, and the lead checks that with git before and after. A piece whose whole change, fixes included, is 250 changed lines or fewer and holds only values, styles, text, configuration, renames, or moved code, or 150 or fewer when it adds or changes logic, is reviewed by the lead alone, because a reviewer subagent would cost more than the read, and so is a correction of 250 or fewer to a piece that owes no second opinion or has had one; past those sizes the work gets a fresh reviewer.
- **Keeps the adversarial-review skills for big work.** It never runs them as its own review. When the session's work passes 4,000 changed lines, measured with git, and one of them is installed, it recommends the one that fits how complex the change is. Below that it does not bring them up.
- **Keeps sight of the goal.** It says back what it understood from each request and each decision of yours, in its own words, so a misreading shows up before anything is built. When something learned along the way would change the outcome you asked for, even slightly, it checks in with you first, with the trade-off, as a plain confirmation and not as bad news.
- **Plans first when you are planning.** "That works" approves an idea, not a start. It builds once you pick a design or accept the plan, or on a direct go; when it cannot tell, it asks in one plain line. After that it does not come back for permission at each step.
- **Decides instead of asking.** A decision that changes nothing a user or consumer gets is made, recorded with how to reverse it, and reported. A doubt that can be settled by trying it is settled with a quick proof of concept. Only a decision that changes behavior comes to you, with a recommendation and its caveat. When git, not memory, shows that the session's branch added something the leading branch does not have, and fixing it keeps the outcome you agreed to, it fixes it and reports it like any other decision instead of asking; a file that steers your agents still waits for your yes.
- **Treats unmerged work as a draft.** The leading branch is the branch this work will merge into, usually `main`. Everything on the session's branch that the leading branch does not have, committed or not, is an unreleased draft that nobody else has received. The agent changes it freely and never adds compatibility for it: no old name kept as an alias, no fallback, no migration, no deprecation or breaking-change note. Before it claims that something shipped or must stay compatible, it checks the leading branch, and it trusts git over a compaction summary that says something shipped. The draft still has to deliver what you agreed to, and when you say a branch is deployed or others build on it, that part counts as released.
- **Draws what you have to look at.** When a decision is about something you look at or how it is arranged, such as two screen layouts, a chart type, or a flow, it builds a page first and asks the question once the page is ready, even when the options are short to say ("bars or a line"): a private artifact when your harness has one (a Claude artifact, for example), the visual-docs renderer when that is installed and the page is only diagrams or tables, or one HTML file served on your machine at `127.0.0.1`. The harness's own page comes first because it sits behind the harness's access controls and your account. A screen is drawn either as a plain wireframe that says it is one, or from the product's own styles, never as something close to the real thing but not exact. The page is a whiteboard that only shows the options; the question is still asked in full in the chat, and answered there. It never makes a page public, and opens a local page to another network, such as Tailscale, only when you ask.
- **Keeps the files that steer your agents lean, and asks before touching their settings.** It edits `CLAUDE.md`, `AGENTS.md`, and rules folders without asking, only when the edit changes what an agent does, and reports each edit with how to undo it. It prefers changing or removing a line to adding one, and writes the least that lets an agent act: a fact or a rule, with no dates, no "the user decided", and no account of how the rule came about. Strong wording does not make a rule hold, so a rule that has to hold is proposed as a test that can really fail. Harness settings, hooks, permissions, and installed skills, in the repository or in your own configuration, are edited only after you have seen the file, the exact text, and the reason, and said yes. The agent's own memory notes stay free to write.
- **Commits freely, pushes never on its own.** Local commits need no permission. A push or a pull request happens only after you have seen what would go out and accepted it.
- **Builds in parallel, within a ceiling.** Side by side is the default: a piece that is ready starts while a slot is free, in its own git worktree when another executor is already working (a busy checkout is never a reason to wait), and waits only for code it needs from an unfinished piece. Changing the same files as another piece is not a reason to wait; the merge settles it. More executors never means more test runs: each runs only the tests for its own change, and the lead alone orders the full run. At most five subagents run at once, of any kind, a run of an outside agent tool such as the Codex CLI included, unless you set another number; anything beyond that waits in a queue and starts in order. The lead merges a piece into the working branch only after reviewing it, settles a small conflict itself, hands a large one to a merge subagent, and re-checks that merge before it lands.
- **Protects your machine.** Executors run only the tests for their own change. Full runs go one at a time, through one subagent, when a batch is integrated. A batch is all the agreed, planned work until the lead reports it done, and its full run counts only on code that holds all of it. A fix after that run gets its own tests and the ones that failed, and another full run comes only once the changes since the last one pass 250 lines in total. A test that cannot run on your machine is never mocked into a pass: the work is reported as unverified and waits on you. At most three of the five subagents build or test at once, an outside agent tool's run included, and that limit is what protects your machine: a ready piece is never held back for machine load while a slot is free.
- **Cleans up after its subagents.** It creates a scratch folder for each subagent, tells the subagent to write there and nowhere else outside the repository, and deletes the folder itself once the subagent reports, fails, or is stopped. Build output, package caches, and logs do not pile up in your temp directory, and a dropped piece's worktree is removed too.
- **Builds the way you would ask for.** Executors work test-first, report a test that was already failing before they started instead of fixing it, and write integration tests as user journeys, mocking only what cannot run for real anywhere, never a service or credential that is only missing on your machine, with real dependencies in containers.
- **Keeps quality cheap.** Comments are written well the first time by each executor. Simplification is one occasional pass over an integrated batch.
- **Keeps a record outside the work tree,** in the scratchpad, so a compaction does not lose your requests, its decisions, or open questions. It starts the record before its first reply after the skill is loaded ends, even when that first turn is only talk. The record names the branch, the leading branch, and the commit where its notes start; when the agent cannot tell which branch the work merges into, it asks you once. After a compaction it reads the whole skill again, then the record, then checks with git how much of the branch is draft, before doing anything else, and checks what the record says is running against the live state before acting on it. Installed as a plugin, a hook brings that rule back by itself (*The hook*). It keeps the record as the session's current state, edited in place and organized by subject, with finished work summarized to one line, never a growing log. The record is its own working file: it does not announce it, and gives you the path only when you ask.
- **Talks to you, and reports only when there is something to report.** When you say or ask something, it answers in plain sentences and opens with where it stands. After a stretch of work it sends a short list: what changed for you, the decisions it made with how to reverse each, what needs you, and one line on what is next, with empty parts left out and nothing repeated from the message before. A question carries a line of context every time it appears, so you can answer it without scrolling back, or comes back as a one-line name; while one is open, the message is mostly the question. Anything that matters is in the last message of the turn or counts as never said. When agreed work goes to subagents, it adds a `/goal` line you can paste to keep it running, and a new one when the goal changes; under a goal it pauses through your harness's question tool only when nothing can move without your answer.

## The hook

The plugin ships one hook. When a session is compacted or resumed, it looks for a chief-of-staff record, and when it finds one it adds one line to the agent's context: read the whole skill, then the record, before anything else. When the record names its branch and leading branch and git agrees, the same line also says how many commits the branch has that the leading branch does not, whether there are uncommitted changes, and that all of it is an unreleased draft that needs no compatibility. It never fetches from the network. With no record it prints nothing, so a session that never used the skill is not touched. It runs a short Node script and changes no files.

The hook is a safety net, not a requirement. The same rule is written inside the skill, so a harness without hooks, an `npx skills` install, or a hook that did not run behaves as it did before.

- **Claude Code** runs it with no setup, after `/compact`, after an automatic compaction, and on `--resume`.
- **Codex** runs a plugin's hook only after you approve it: start Codex, run `/hooks`, and trust the hook. Codex drops the approval whenever any file of the plugin changes, so it asks again after every update of the plugin. Codex shows a "Hooks need review" screen at start-up when a hook is new or changed; the skill itself does not remind you.
- **`npx skills`** installs the skill alone, without the hook.

## Companion skills

It works alone. When any of these is installed it is used as written; when it is not, a short version built into this skill takes its place, and the agent checks which is which before reading anything: `ask-me-again`, `use-premium-models-efficiently`, `appropriate-comments-code`, `code-simplification`. The visual-docs skills (`visual-recap`, `visual-plan`) are optional in the same way: their renderer draws the page beside a visual decision when one is installed, and is never brought up when it is not. The `arena-design` skill is optional too: when it is installed and a decision of yours has several workable designs, the question may offer an arena as one way to settle it, and it runs only if you say yes, counted within the subagents allowed to run at once.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install chief-of-staff@patrickdappollonio
```

**Codex CLI:**

```
codex plugin add chief-of-staff@patrickdappollonio
```

**Any other agent** — Cursor, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill chief-of-staff
```

Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update chief-of-staff -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

Then say: *"Be my chief of staff for this session."* The mode stays on until you tell it to stop.

## License

MIT.
