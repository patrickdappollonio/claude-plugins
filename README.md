# patrickdappollonio's AI agent plugins

My collection of AI skills, plugins, MCP servers, and more, with native marketplaces for Claude Code and the Codex CLI and direct plugin installs for Google Antigravity. The same skills also install into 75+ agents with [`npx skills`](https://github.com/vercel-labs/skills). See [Installing](#installing).

## Installing

Install through the Claude Code or Codex marketplace, [directly from GitHub with Antigravity](#google-antigravity), or with the cross-agent skills installer.

### Claude Code

From inside a running Claude Code session, type this as a message:

```text
/plugin marketplace add patrickdappollonio/claude-plugins
```

Or run the equivalent command from your regular shell:

```bash
claude plugin marketplace add patrickdappollonio/claude-plugins
```

That registers this marketplace under the name `patrickdappollonio`. You only do this once. Afterward, install individual plugins either from inside Claude Code with `/plugin install …` or from your shell with `claude plugin install …`, as shown below.

The `all` bundle installs every plugin except [Visual Docs](plugins/visual-docs) and [Deploy to Cloudflare](plugins/deploy-to-cloudflare). It includes [Visual Canvas](plugins/visual-canvas) for visual plans and recaps.

```text
/plugin install all@patrickdappollonio
```

```bash
claude plugin install all@patrickdappollonio
```

Uninstalling the bundle keeps the plugins it installed; use `claude plugin uninstall all --prune` to remove them too. While the bundle is enabled, Claude Code will not disable any one of its plugins, so to leave some out, install the plugins one by one instead. [Read more →](plugins/all)

### Codex CLI

Register this repository as a Codex plugin marketplace from your regular shell:

```bash
codex plugin marketplace add patrickdappollonio/claude-plugins
```

Codex does not currently expose marketplace registration as an in-session slash command. Once the marketplace is registered, you can install plugins in either place:

- Inside a running Codex session, enter `/plugins`, open the `patrickdappollonio` marketplace, and select the plugin.
- From your regular shell, install the plugin directly:

```bash
codex plugin add appropriate-comments-code@patrickdappollonio
```

Replace `appropriate-comments-code` with any plugin name in the table below. Codex installs that plugin's own `skills/` directory, not the rest of this collection. Start a new Codex session before using an installed or updated plugin. Run `codex plugin marketplace upgrade patrickdappollonio` from your shell to fetch updates, then reinstall the plugin to refresh it.

Codex has no plugin dependencies and installs one plugin per command, so there is no `all` bundle for it. To install every plugin, run `codex plugin add` once for each name in the table below, or install every skill with `npx skills add patrickdappollonio/claude-plugins --all -a codex`.

### Google Antigravity

Antigravity CLI (`agy`) automatically converts Claude Code plugins when you install them from GitHub. Run these commands to install Recap and check that it appears in your plugin list.

```bash
agy plugin install https://github.com/patrickdappollonio/claude-plugins/tree/main/plugins/recap
agy plugin list
```

Replace `recap` at the end of the URL with a plugin name from the table below. `agy plugin install` installs all the skills in that plugin. The `all` bundle is specific to Claude Code.

### Any other AI agent — Cursor, Copilot, opencode, Gemini, Windsurf…

Run [`npx skills`](https://github.com/vercel-labs/skills), Vercel's open skills installer, from your regular shell. It supports 75+ agents and reads this repository's marketplace file directly, so nothing extra is needed on your side:

```bash
# pick interactively from the whole collection
npx skills add patrickdappollonio/claude-plugins

# or install specific skills without prompting
npx skills add patrickdappollonio/claude-plugins --skill adversarial-review

# everything, into every agent it detects
npx skills add patrickdappollonio/claude-plugins --all

# everything, into one agent
npx skills add patrickdappollonio/claude-plugins --skill '*' -a cursor
```

Add `-g` to install for your user instead of the current project, and `-a <agent>` to target one agent (`npx skills add … -a cursor`). To update, see [Updating](#updating).

To install several, repeat the flag — `--skill a --skill b`. A comma-separated list matches nothing and silently installs nothing, so don't use one.

Each plugin below maps to one skill of the same name, except `adversarial-review`, which provides three, and `anti-slop` and `visual-docs`, which provide two each. Every skill is self-contained, so installing one without its sibling works fine:

| Plugin | `--skill` name(s) |
|---|---|
| adversarial-review | `adversarial-review`, `adversarial-review-quick`, `adversarial-review-fast` |
| anti-slop | `anti-slop-ui`, `anti-slop-text` |
| appropriate-comments-code | `appropriate-comments-code` |
| arena-design | `arena-design` |
| ask-me-again | `ask-me-again` |
| chief-of-staff | `chief-of-staff` |
| code-simplification | `code-simplification` |
| deploy-to-cloudflare | `deploy-to-cloudflare` |
| effective-communicator | `effective-communicator` |
| effective-go | `effective-go` |
| implement-plan | `implement-plan` |
| planning-flow | `planning-flow` |
| planning-flow-quick | `planning-flow-quick` |
| read-the-docs-first | `read-the-docs-first` |
| recap | `recap` |
| use-claude-limits-efficiently | `use-claude-limits-efficiently` |
| use-premium-models-efficiently | `use-premium-models-efficiently` |
| visual-docs | `visual-plan`, `visual-recap` |
| visual-canvas | `visual-canvas` |

> Skills installed this way run with your agent's full permissions, the same as any other skill. They are plain markdown — read them before you install them.

## Plugins

In each block below, the slash command is a message you type inside Claude Code. Commands beginning with `claude`, `codex`, or `npx` run in your regular shell. Inside Codex, you can use `/plugins` instead of the direct shell command and select the named plugin from the marketplace.

### adversarial-review

A hostile, bias-free review of a change — a PR, the last commit, or your uncommitted work. Most reviews are friendly: the reviewer shares your context and quietly assumes the code works. This one doesn't. It dispatches a panel of 18 independent reviewers, each a fresh sub-agent with no knowledge of your conversation or your rationalizations, and each told one thing: *assume the change is broken and prove it*. Concurrency races, hostile inputs, authorization gaps, resource exhaustion, hollow AI-generated code, unverified factual claims — each angle gets its own attacker.

The reviewers get exactly one piece of context: what the change was **agreed** to do, and what it was agreed *not* to do. That's the difference between a panel that checks whether the right thing was built and one that hunts bugs in a faithful implementation of the wrong design — and it stops every deliberate omission from being reported as a gap. One reviewer does nothing else: it holds the code against the plan or mock you signed off on, element by element, and chases where the data from anything dropped ended up instead.

A standalone false-positive filter re-checks every finding against the actual code before anything reaches you, so the report contains only verified problems, each with a validated fix proposed. And the report is written for someone who never read the code — plain sentences, effect first, in Simplified Technical English. The agents did the grepping; you shouldn't have to open a file to understand what they found. Symbol names appear in one place only: the clickable `file:line` under each finding. After the report, each finding comes to you one at a time as a plain-text question — the situation, the steps to the consequence, the validated fix, its cost, and your call: apply, defer, or dismiss — and nothing in the code changes until the last one is answered. A finding against the design you approved comes first and asks you to revise or keep the design, never to silently apply.

Eighteen reviewers plus two gate agents is a lot of tokens, and most changes don't need all of it — so the plugin also ships a **quick panel** (`adversarial-review-quick`): it proposes the fewest reviewers that fit the change, shows you the full roster so you can add or drop any, and keeps the same verifier and the same fix validator. Ask for *"a smaller adversarial review"* and your agent runs that one instead. It names every reviewer that did not run, so a clean report never reads as a clean bill of health.

For a small change — up to about 500 lines in one area of the code — or to re-check the fixes an earlier review produced, there is a **fast review** (`adversarial-review-fast`): one fresh reviewer attacks the change from two or three angles picked for it, proves each finding and fix against a checklist instead of handing them to separate checkers, and reviews only what changed since the last review. Ask for *"a fast adversarial review"*.

```text
# Claude Code session — type this as a message
/plugin install adversarial-review@patrickdappollonio

# Shell — Claude Code
claude plugin install adversarial-review@patrickdappollonio

# Shell — Codex CLI
codex plugin add adversarial-review@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill adversarial-review --skill adversarial-review-quick --skill adversarial-review-fast
```

Then just ask: *"Give this change an adversarial review."* — or *"a smaller adversarial review"* for the quick panel, or *"a fast adversarial review"* for one reviewer. [Read more →](plugins/adversarial-review)

### anti-slop

Two skills that keep what your agent makes from reading as AI-generated; installing the plugin gets both.

`anti-slop-ui` is design discipline for any UI your agent builds or restyles, based on the article ["10 Tells of a Slop UI"](https://hereticpleb.vercel.app/blog/10-tells-of-slop), the [Hacker News discussion](https://news.ycombinator.com/item?id=49867038) of it, and ["Spot the slop"](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c). One rule: **every color, effect, badge, animation, and line of text on a screen must tell the person using it something they need on that screen.** Ask an agent to make a page "modern and polished" and it reaches for the same defaults every time: gradients on everything, a rainbow of accent colors, a pulsing "Active" badge on a state that can never be inactive, rounded cards with a colored "fingernail" stripe down one edge, emoji as icons, Inter or JetBrains Mono, uppercase labels, chains of middle dots, fade-in on scroll, glassmorphism, and a gray hype subtitle under every heading. It also turns the chat into page text — the client's reasons for the project, or the stack and editor the author mentioned, end up printed on the screen.

The skill follows the project's own design language first. Without one, it sets the palette (60–30–10, status colors only for status), a flat surface, one radius scale, and the font as tokens before any CSS is written; with no font set, it recommends a few that fit and lets you choose. Badges must stand for a state that can change, and animation is only for work in progress or feedback to the user's own action. Every screen gets one primary element, and every data view gets its empty, loading, and error states. It checks alignment by rendering the page when a browser is available. Before finishing, it reviews the result against eighteen tells, each with a search signal and a fix, and reports what it found and changed.

`anti-slop-text` does the same for prose: READMEs, docs, commit messages, PR descriptions, blog posts, emails, and chat replies. It is built on Wikipedia's ["Signs of AI writing"](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and the phrase patterns in Simon Willison's [LLM cliché highlighter](https://tools.simonwillison.net/llm-cliche-highlighter). One rule: **every sentence gives the reader a fact they need, in the plainest words that carry it, and every fact comes from the material the agent was given or something it checked.** The agent lists its facts before writing and asks for a missing reason or number instead of inventing one, since no word list catches invented facts. It writes plain verbs and numbers instead of "stands as a testament" and "plays a pivotal role", says Y instead of "not just X, but Y", drops the rule-of-three rhythm, the ", highlighting …" tails, the "Certainly!" and the closing summary, and in PR descriptions says only what changed. Before handing text over it reviews against a catalog of the words and sentence shapes to search for, and it does not overcorrect: plain constructions, repeated terms, and a real list of three stay.

```text
# Claude Code session — type this as a message
/plugin install anti-slop@patrickdappollonio

# Shell — Claude Code
claude plugin install anti-slop@patrickdappollonio

# Shell — Codex CLI
codex plugin add anti-slop@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill anti-slop-ui --skill anti-slop-text
```

Then just ask: *"Restyle the settings page so it doesn't look AI-generated,"* or *"Rewrite this README so it doesn't read like a chatbot wrote it."* [Read more →](plugins/anti-slop)

### appropriate-comments-code

Comment discipline for the code your agent writes, on one rule: **every comment carries information the code does not, about the code as it is now, in as few lines as that takes.** The audience is a developer months from now who was not in the session, did not read the PR, does not know what was tried first, and cannot ask — and who is skimming, so every line above the function they came for is a toll they pay to reach it.

That rules out five things agents do constantly. Narrating the journey — *"we used to buffer the whole response but it blew up memory, so now we stream it"* — describes an edit, not the code, and rots on the next change; the standing constraint gets stated instead. Restating the line below — *"// Opens the DB connection"* above `connection.open()` — costs the reader time for nothing. Committing identifiers that outlive nothing: finding numbers like `F7`, iteration labels, wave and task IDs, project phase names, agent run labels — those mean something to exactly one person for about a day, and then sit in the file forever. Counting things that live elsewhere — *"the 7 tests that cover this"*, *"the 13 other integration tests"*, *"both fields"* — which is accurate the day it is written and silently wrong after the next addition; the comment names the set instead so it grows with it. And going long: a twenty-line comment can be accurate, present-tense and ticket-free and still be documentation parked above a function, where nobody reads it. One or two lines is the working limit, and the only exemption is a decision table or state machine that prose can't replace. The same limit holds above a statement inside a body, a log line included, and a field added to a struct whose other fields are bare stays bare. Test files are exempt: their comments are the history of what each test protects, and the skill never rewrites or deletes them.

Nothing gets thrown away, it gets routed: a regression is pinned by a test named after the invariant (a comment saying *"don't remove this check"* fails nobody's build), the reasoning goes in the commit message, review findings stay in the review thread. And it's explicit about what *does* earn a comment — external constraints, invariants callers must uphold, units and ownership, upstream-bug workarounds with their exit condition, public API docs. A comment that exists to defend a fix (*"IMPORTANT: must call X before Y, otherwise…"*) is treated as a sign that the code may be a quick fix over a deeper problem: the skill looks for the real fix, and the final message lists each such root-cause candidate with what it defends and how to fix it.

```text
# Claude Code session — type this as a message
/plugin install appropriate-comments-code@patrickdappollonio

# Shell — Claude Code
claude plugin install appropriate-comments-code@patrickdappollonio

# Shell — Codex CLI
codex plugin add appropriate-comments-code@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill appropriate-comments-code
```

Then just write code — it loads itself. [Read more →](plugins/appropriate-comments-code)

### arena-design

For a problem with several plausible solutions, before anything is built. The agent first writes down the problem, the hard constraints, and a short rubric, and shows them to you with the number of candidates; nothing runs until you say go, unless you said up front to skip that check, in which case it starts and shows you the frame in the same message. Then a few subagents (three by default, never more than seven at once) each write a design proposal from a different starting angle, such as the smallest change or a redesign from first principles. They write no code and never see the rubric, so they solve the problem instead of aiming at the score. A fresh judge scores the proposals blind, the main agent scores them too and picks a base, folds in the best ideas from the others, and a last fresh subagent tries to break the result with a small proof of concept that touches none of your project's files. You get one chosen design, the fallbacks in order with when to switch to each, and a plain split between what was proven by running something and what was only argued. It stops there: building is your call. When it is installed, `planning-flow`, `implement-plan`, and `chief-of-staff` offer an arena at the point where one would help, and start it only if you say yes.

```text
# Claude Code session — type this as a message
/plugin install arena-design@patrickdappollonio

# Shell — Claude Code
claude plugin install arena-design@patrickdappollonio

# Shell — Codex CLI
codex plugin add arena-design@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill arena-design
```

Then say: *"Run an arena on this before we build anything."* [Read more →](plugins/arena-design)

### ask-me-again

For when an agent's questions make no sense: four at once, each a line of jargon, or a multiple-choice prompt with one line per option and no picture of what each choice does. Say `/ask-me-again` and the agent collects every question it has open — the assumptions it made without asking included — and first **checks the facts behind each one and that the fix it recommends really works**: the function or flag exists in the installed version, the change fits where it says, a throwaway probe runs when that would settle it. A question that a fact answers is dropped; a part that cannot be checked is marked `Not verified:`.

Then it asks again in plain chat, **one question per message**, never through the multiple-choice question tool that some agent programs offer, each in the same shape: a numbered heading that states the claim, **the situation**, **the flow** (a numbered walk of three to five steps, ending at the consequence someone would notice), **the fix**, its **cost**, and **your call**. The prose is capped at 200 counted words. Only a direct answer closes a question — apply, reject, or a different direction. After a doubtful or vague reply, the agent asks you to say which you mean. A direction of your own is noted and checked once after the last question, so the questions are not interrupted by investigation unless you ask for it. Nothing is built until the last question is closed. It is the same question shape `planning-flow` and `implement-plan` use, as a standalone skill for any conversation. When another skill asks through it, a decision that passes five checks (a subject you already raised, only terms you have used, two ways to go) may come in a three-line short form; when you invoke it yourself, every question is in full.

```text
# Claude Code session — type this as a message
/plugin install ask-me-again@patrickdappollonio

# Shell — Claude Code
claude plugin install ask-me-again@patrickdappollonio

# Shell — Codex CLI
codex plugin add ask-me-again@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill ask-me-again
```

Then, when the questions are a wall of text: *"/ask-me-again"*. [Read more →](plugins/ask-me-again)

### chief-of-staff

For a development session where you want the main agent to lead and stay available while requests keep arriving. Every change to what the code does, every build and long test run, and every proof of concept goes to a **one-shot subagent on the tier the work requires**, briefed with the goal and what was observed and never the lead's own theory, so a subagent can still report what worried it. A subagent never starts another subagent, because each start reloads the harness and project instructions; the lead splits the work first. Executors work test-first, write integration tests as user journeys with real dependencies in containers, and run only the tests for their own change; **full runs go one at a time through the lead**, so the machine stays usable. Pieces that are ready are built side by side by default, each in its own git worktree, waiting only for code they need from an unfinished piece, with at most five subagents running at once and the rest queued in order; the lead merges each piece back into the working branch only after reviewing it. The lead reads every result as if it were wrong and, for a change past a size cutoff, takes a second opinion from a fresh subagent that never sees its verdict.

It decides everything that does not change what a user or consumer gets, settles doubts with a quick proof of concept instead of a question, and asks only about the rest. When a decision is about how something looks, it puts a drawing beside the question: a private artifact, Visual Canvas or Visual Docs when available, or a page served on your machine only. Its record of requests, decisions, and open questions lives in the harness's scratchpad, or in a folder git ignores when there is none, so it survives compaction. **It talks to you in plain conversation**, opening each reply with where it stands, and after a stretch of work it reports in one short list — done, decisions made, pending for you, next — without repeating what the message before already said. When it can work independently, it offers a `/goal` line as it starts the job. It replaces the line only when it starts a revised plan and the old goal no longer fits. It uses `ask-me-again`, `use-premium-models-efficiently`, `appropriate-comments-code`, and `code-simplification` when they are installed, and a short built-in version of each when they are not.

```text
# Claude Code session — type this as a message
/plugin install chief-of-staff@patrickdappollonio

# Shell — Claude Code
claude plugin install chief-of-staff@patrickdappollonio

# Shell — Codex CLI
codex plugin add chief-of-staff@patrickdappollonio

# Shell — Antigravity CLI
agy plugin install https://github.com/patrickdappollonio/claude-plugins/tree/main/plugins/chief-of-staff

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill chief-of-staff
```

Then say: *"Be my chief of staff for this session."* [Read more →](plugins/chief-of-staff)

Antigravity skips the optional [reminder hook](plugins/chief-of-staff#the-hook) for compaction and resume. The skill itself tells the agent to reread the session record after compaction.

### code-simplification

Language-agnostic code simplification that reduces complexity — deep nesting, long functions, high cyclomatic complexity, near-duplicate functions, duplicated logic, dead code, unclear names, narrating comments — while preserving behavior exactly. The goal is not fewer lines; it's code a new team member would understand faster. It blends [Anthropic's code-simplifier](https://github.com/anthropics/claude-plugins-official/blob/main/plugins/code-simplifier/agents/code-simplifier.md), [Addy Osmani's code-simplification skill](https://github.com/addyosmani/agent-skills/blob/main/skills/code-simplification/SKILL.md), and [Happycapy's code-simplification skill](https://happycapy.ai/skills/code-simplification) into one process.

The discipline is the point: it understands code before touching it (Chesterton's Fence), pins behavior with a test *before* each change and proves equivalence by that test still passing after it, asks before adding tests to a repo that has none, proposes function merges instead of doing them by reflex, refuses drive-by refactors outside the requested scope, and if a test fails after a change, it reverts the change — never the test. It also carries a condensed form of the `appropriate-comments-code` rules. The cheapest tier can collect raw evidence. Interpreting or summarizing it starts a tier higher. The main session verifies every subagent finding.

```text
# Claude Code session — type this as a message
/plugin install code-simplification@patrickdappollonio

# Shell — Claude Code
claude plugin install code-simplification@patrickdappollonio

# Shell — Codex CLI
codex plugin add code-simplification@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill code-simplification
```

Then just ask: *"Simplify what we just wrote."* [Read more →](plugins/code-simplification)

### deploy-to-cloudflare

For putting a website on Cloudflare Workers. Point it at any repository with a website. It reads the repository first and reports the framework, whether the site is static or server-rendered, where it is hosted now, and what Cloudflare will cost, and asks only what it cannot find. It takes one of three paths: a new launch, a move from another host such as GitHub Pages, or a conversion from Wrangler to the `cf` CLI. A prefilled link creates the Cloudflare API token with the right permissions, and the token goes straight from Cloudflare to GitHub, never through the chat. GitHub Actions builds and deploys, so the project's own tests run first, and deployments show on GitHub. Each pull request from the repository itself gets a preview, locked behind a Cloudflare login before the first one goes out. A domain switch is planned, with the old DNS rows saved first. **No `cf` command that writes or modifies anything runs without your explicit yes**, one command at a time.

Files are free and unlimited on Cloudflare, and server code has a free allowance. A static site deploys with `cf`, whatever built it. Server-rendered, Astro 7.5 or later, React Router, and Next.js 16 or later work with `cf`; Astro before 7.5 stays on Wrangler for now, or moves to `cf` once Astro is updated; SvelteKit, older Next.js, and OpenNext stay on Wrangler for now; other frameworks follow Cloudflare's current guide. It is not in the `all` bundle, so install it on its own.

```text
# Claude Code session — type this as a message
/plugin install deploy-to-cloudflare@patrickdappollonio

# Shell — Claude Code
claude plugin install deploy-to-cloudflare@patrickdappollonio

# Shell — Codex CLI
codex plugin add deploy-to-cloudflare@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill deploy-to-cloudflare
```

Then say: *"Move this site to Cloudflare."* [Read more →](plugins/deploy-to-cloudflare)

### effective-communicator

Plain language by default, for the reader who **can't see the code you can see.** Agent findings routinely arrive as a wall of file names, function names, and variable names — which shifts the work of understanding onto the one person who can't open the file. This skill makes the agent translate every identifier into what it actually does, lead with the outcome rather than the label, and write in Simplified Technical English (ASD-STE100): short sentences, one idea each, active voice, no unexplained jargon.

It also writes for how attention actually works — the important point lands in the last message of the turn instead of scrolling off behind a pile of tool calls — and it never drops a real finding just to be brief. When a reader answers in code terms, it matches them for that exchange, then resets. It pairs naturally with `adversarial-review` and any audit or debugging pass that produces identifier-heavy output.

```text
# Claude Code session — type this as a message
/plugin install effective-communicator@patrickdappollonio

# Shell — Claude Code
claude plugin install effective-communicator@patrickdappollonio

# Shell — Codex CLI
codex plugin add effective-communicator@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill effective-communicator
```

Then just ask: *"Explain that in plain English."* — or install it and never ask again. [Read more →](plugins/effective-communicator)

### effective-go

Go written the way the Go community writes it — condensing [Effective Go](https://go.dev/doc/effective_go), the [Google Go Style Guide](https://google.github.io/styleguide/go/guide), the [Go Proverbs](https://go-proverbs.github.io/) and the [Gruntwork guide](https://docs.gruntwork.io/guides/style/golang-style-guide/) into one process with a checklist — plus a few house rules that win when the sources disagree. Errors read like sentences (`failed to open config file %q: %w`, never `open %q: %w`), sentinels are noun phrases, `errors.New` when nothing is formatted, `%q` instead of `'%s'`, `errors.Is`/`errors.As` to compare, and every error is handled exactly once — no log-and-return.

Tests are written first and generously — red → green for new code, a pinning test for refactors, and proposed **user-journey tests** for features — appended to the existing `_test.go` rather than sprawled across new files. They are table-driven with `t.Context()` and got-before-want messages, and mocks are hand-written `Fn`-field structs whose unwired methods fail loudly, so a test that forgot to wire a dependency can never pass on a zero value. The agent commits on approval and never pushes without explicit approval for that push. It also folds in Go-flavored versions of `appropriate-comments-code` and `code-simplification` — comments that carry only what the code cannot say, in the present tense, and refactors done one tested change at a time — so one install covers the whole discipline. It pairs with JetBrains' [`modern-go-guidelines`](https://github.com/JetBrains/go-modern-guidelines) plugin: if its `use-modern-go` skill is installed the agent uses it for version-specific idioms newer than its training data, and if not it recommends it once. Nothing is called done until `gofmt`, `go vet`, `go test -race` and the project linter have run and their output is reported.

```text
# Claude Code session — type this as a message
/plugin install effective-go@patrickdappollonio

# Shell — Claude Code
claude plugin install effective-go@patrickdappollonio

# Shell — Codex CLI
codex plugin add effective-go@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill effective-go
```

Then just write Go — it loads itself. [Read more →](plugins/effective-go)

### implement-plan

The "now build it" step after a plan is agreed. The agent splits the plan into independent slices, gives each a git worktree and an executor on the tier the slice requires, and uses TDD with unit tests as the floor, existing tests extended before new ones are added, and every related document updated in the same diff — journey-style integration/E2E tests and real dependencies via testcontainers are recommended, and you size them — then checks every slice **against the plan, item by item** on the premium model, docs included. Once every slice is merged it runs one pass over the merged diff with the `appropriate-comments-code` and `code-simplification` skills when installed, or a distilled version of each when not: comments that narrate the session are rewritten or removed, and the code's shape is simplified without changing behavior. Then it asks which adversarial review you want — fast, quick, full, or none, sized to the change (the `adversarial-review` skills when installed, an on-the-spot panel when not) — runs that one review once, fixes what it finds, and asks before any second review. Technical decisions are logged at the end of the plan in plain language; functional and operational ones are parked for you, never assumed. It estimates capacity before starting, hands you a `/goal` condition so the run is hands-free, merges back into the branch you started on, and never deletes a worktree without asking.

```text
# Claude Code session — type this as a message
/plugin install implement-plan@patrickdappollonio

# Shell — Claude Code
claude plugin install implement-plan@patrickdappollonio

# Shell — Codex CLI
codex plugin add implement-plan@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill implement-plan
```

Then, once a plan is agreed: *"Implement the plan we agreed on."* [Read more →](plugins/implement-plan)

### planning-flow

Build a coding plan that ends as **one plan**, never a story of its revisions. The agent first maps the codebase — structure, features, end-to-end flows, routes and who may call them, the patterns to copy, and an inventory of what each test exercises — into a map that is stamped with its commit and refreshed only where files changed, then explores the change with parallel subagents, drafts to a fixed skeleton in a gitignored `.plans/` file, has a zero-context reviewer on the most capable model hold the draft against your original words, and asks you only what the code cannot answer — each question in one fixed shape (the situation, a numbered flow, the fix, its cost, your call), one per message, never repeating a decision you already made, and never recommending one pull request over several. Work is written as tickets with a what, a why in Simplified Technical English, acceptance criteria, dependencies by title, and a size guessed in lines of code rather than time; unknowns that would change the plan are checked as soon as they appear — local, throwaway checks just run, and anything that reaches the network, your browser, or a shared service asks first, saying exactly what it touches and why. Every decision is logged with its alternative, reason, and drawback. It presents through `visual-canvas`, `visual-plan`, or plan mode in that order of availability, asks the leftover questions until nothing is open, and only then offers one adversarial review of the finished plan — fast, quick, full, or none, sized to what the plan would change once built — folds the findings in, asks before any second review, and closes with the plan, whether it covers the ask, and the gotchas — then asks in plain text whether to start building, naming `implement-plan` when installed.

```text
# Claude Code session — type this as a message
/plugin install planning-flow@patrickdappollonio

# Shell — Claude Code
claude plugin install planning-flow@patrickdappollonio

# Shell — Codex CLI
codex plugin add planning-flow@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill planning-flow
```

Then: `/planning-flow:planning-flow <what you want built, with context>`. [Read more →](plugins/planning-flow)

### planning-flow-quick

A short plan for a small change — a renamed title, a corrected message, a one-function fix — in one file with one ticket. Instead of mapping the whole repository, it reuses a `planning-flow` codebase map when one exists, or sends two cheap explorers to find the patterns and the tests around the change, so the new code follows the repository and every acceptance criterion names the test it extends. Unknowns that would change the plan are checked on the spot, only the decisions the code cannot answer are asked, one per message, and one fresh subagent checks the plan cold and then against the code. When the change stops being small — more than one ticket, a second subsystem, a sensitive area, no pattern to follow, many unknowns or decisions — it warns, and recommends `planning-flow` when that is installed, which picks up the quick plan and runs every step the quick flow skipped.

```text
# Claude Code session — type this as a message
/plugin install planning-flow-quick@patrickdappollonio

# Shell — Claude Code
claude plugin install planning-flow-quick@patrickdappollonio

# Shell — Codex CLI
codex plugin add planning-flow-quick@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill planning-flow-quick
```

Then: `/planning-flow-quick:planning-flow-quick <the small change, with context>`. [Read more →](plugins/planning-flow-quick)

### read-the-docs-first

Docs-first discipline for anything external or fast-moving. Model memory ages — APIs drift, majors ship, defaults change — so this skill makes the agent web-search for current official docs and read primary sources before writing code or answering from memory. It defines concrete triggers (new packages, provider SDKs, auth/billing/webhook flows, API-drift errors, "latest/official" requests), ranks what counts as authoritative, and requires naming the sources consulted. A work-friendly rewrite of the `read-the-damn-docs` skill.

```text
# Claude Code session — type this as a message
/plugin install read-the-docs-first@patrickdappollonio

# Shell — Claude Code
claude plugin install read-the-docs-first@patrickdappollonio

# Shell — Codex CLI
codex plugin add read-the-docs-first@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill read-the-docs-first
```

Then just ask: *"Add Stripe webhooks to this app — check the current docs first."* [Read more →](plugins/read-the-docs-first)

### recap

The end-of-session recap that gives you **the result, not the journey.** Ask an agent "what did we do?" after a long session and you usually get its diary: every file by path, every function by name, the test it edited and reverted, the linter warning it silenced, the unrelated fixture it patched to make the tests pass, the idea it had and dropped. You never opened the code — you ran an agent against a codebase and watched tool calls scroll by — so none of that is information to you.

This skill fixes the recap to six parts, as short as the content allows: an opening window of what was built, why, how it works in plain words, and whether it is done, partly done, or not; what the system now does from your side of it, in behaviors rather than files; **every decision the agent made on your behalf** that is still in the result, with the alternative and the reason, so you can reverse it in one reply; anything changed outside the ask; the decisions only you can make and the risks to watch, each with its consequence and options; and what was actually verified. Two filters cut the rest: anything that describes how a result was reached instead of the result, and anything whose loss costs you nothing you must know, decide, or watch for — so every check that came back fine shares one line, and a session with one open item recaps in three sentences. It is written in Simplified Technical English (ASD-STE100), through `effective-communicator` when that is installed and through a distilled copy of the same rules when it is not.

```text
# Claude Code session — type this as a message
/plugin install recap@patrickdappollonio

# Shell — Claude Code
claude plugin install recap@patrickdappollonio

# Shell — Codex CLI
codex plugin add recap@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill recap
```

Then, at the end of a session: *"Recap this session."* [Read more →](plugins/recap)

### use-claude-limits-efficiently

A budget loop for long-running or parallel agent work under Claude's 5-hour and weekly usage limits — a rewrite of [`stay-within-limits` from @agent-native/skills](https://www.npmjs.com/package/@agent-native/skills). The agent runs work in bounded waves, checks real observed usage between waves (via the host's own usage command, e.g. `claude -p "/usage"`), pauses new work at 95% of either window, and resumes only after confirming the window actually rolled over — comparing block timestamps, never trusting elapsed wall-clock time. Wake prompts are self-contained, and wakeups chain past runtime clamps so overnight pauses work.

```text
# Claude Code session — type this as a message
/plugin install use-claude-limits-efficiently@patrickdappollonio

# Shell — Claude Code
claude plugin install use-claude-limits-efficiently@patrickdappollonio

# Shell — Codex CLI
codex plugin add use-claude-limits-efficiently@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill use-claude-limits-efficiently
```

Then just ask: *"Migrate all 340 handlers overnight, but don't blow through my usage limits."* [Read more →](plugins/use-claude-limits-efficiently)

### use-premium-models-efficiently

Run a premium model for decomposition, architecture, synthesis, and final review. The cheapest tier handles fully specified work such as applying edits and collecting raw output. Work that requires judgment starts one tier higher, and multimodal work starts at the second-highest tier with the flagship as its sole fallback. A failed task goes to a fresh subagent on the next higher available tier that meets the task's minimum, with same-tier retries reserved for the flagship. The skill sets reasoning effort internally where supported, delegates through self-contained packets, and verifies the evidence before reporting completion. Adapted from [`efficient-fable` from @agent-native/skills](https://www.npmjs.com/package/@agent-native/skills).

```text
# Claude Code session — type this as a message
/plugin install use-premium-models-efficiently@patrickdappollonio

# Shell — Claude Code
claude plugin install use-premium-models-efficiently@patrickdappollonio

# Shell — Codex CLI
codex plugin add use-premium-models-efficiently@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill use-premium-models-efficiently
```

Then just ask: *"Find and fix the double-charge bug in this monorepo — delegate the heavy lifting."* [Read more →](plugins/use-premium-models-efficiently)

### visual-docs

**Visual Canvas takes precedence when both plugins are installed**, even for requests that name `visual-plan` or `visual-recap`. Either plugin works on its own.

Fully local visual plans and recaps — a take on [BuilderIO's `/visual-plan` and `/visual-recap` skills](https://github.com/BuilderIO/skills) with no hosted service, no accounts, and nothing leaving your machine. The agent writes a markdown document and serves it on a random localhost port with a bundled zero-dependency Node server: Mermaid and nomnoml diagrams, rich diffs, DB migration cards, API call cards, and a read-only OpenAPI view.

The page live-reloads as the agent edits, and you can pin comments to any section — the agent reads them before revising, closing the feedback loop without leaving your browser.

![The visual-docs viewer rendering a plan with its comments panel open](assets/visual-docs-viewer.png)

```text
# Claude Code session — type this as a message
/plugin install visual-docs@patrickdappollonio

# Shell — Claude Code
claude plugin install visual-docs@patrickdappollonio

# Shell — Codex CLI
codex plugin add visual-docs@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill visual-plan --skill visual-recap
```

Then just ask: *"Give me a visual plan for adding rate limiting to the API"* or *"Visual recap of PR 142."* [Read more →](plugins/visual-docs)

### visual-canvas

Create visual plans, recaps, local HTML documents, fixed canvases, and side-by-side comparisons for browser review. Reviewers pin feedback to pages or the board, and the agent reads and replies to threads as it makes changes. The server binds to localhost by default.

![Visual Canvas showing three pins, the Threads sidebar, and an agent replying to a request for sunlight on the lake](assets/visual-canvas-viewer.png)

```text
/plugin install visual-canvas@patrickdappollonio

# Shell — Claude Code
claude plugin install visual-canvas@patrickdappollonio

# Shell — Codex CLI
codex plugin add visual-canvas@patrickdappollonio

# Shell — npx skills
npx skills add patrickdappollonio/claude-plugins --skill visual-canvas
```

Ask *“Show me these design options side by side for review.”* [Read more →](plugins/visual-canvas)

## Updating

When I push new plugins or new versions, refresh your local copy.

Claude Code session — type this as a message:

```text
/plugin marketplace update patrickdappollonio
```

Or run the equivalent Claude Code command from your shell:

```bash
claude plugin marketplace update patrickdappollonio
```

Claude Code can also update these plugins for you, but auto-update is off by default for any marketplace that is not Anthropic's own. To turn it on, type `/plugin` in a session, open the **Marketplaces** tab, select `patrickdappollonio`, and select **Enable auto-update**. Claude Code then checks for new versions a few minutes after your first message in a session, and the new versions load after `/reload-plugins` or on your next launch. A plugin updates when its version number changes, so each plugin, and each plugin the `all` bundle installed, updates on its own.

Codex CLI — run this from your shell, then reinstall the plugins you want to refresh:

```bash
codex plugin marketplace upgrade patrickdappollonio
```

Antigravity CLI — rerun the [install command](#google-antigravity) with the same GitHub URL to refresh the plugin.

`npx skills` — run this from your shell:

```bash
# every skill you installed with npx skills, from this collection or any other
npx skills update -y

# only the ones you name
npx skills update adversarial-review recap -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

## Contributing / issues

Found a bug or have a request? Open an issue on this repository.
