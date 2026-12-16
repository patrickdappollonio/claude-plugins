# Adversarial Review

A **hostile, bias-free review** of a code change — a PR, the last commit, or your uncommitted work — that reports only the findings which survive verification.

Most reviews are friendly: the reviewer shares your context and quietly assumes the code works. This one doesn't. It dispatches a panel of **independent reviewers, each a fresh sub-agent with no knowledge of your conversation or your rationalizations.** Every reviewer is told one thing: *assume the change is broken and prove it.* A change that "looks fine" to the person who wrote it (or to the assistant that helped write it) gets attacked from every direction at once.

This plugin ships **three skills** — the same method at three sizes. Pick by how much the change is worth:

| Skill | For |
|---|---|
| [Full panel](#the-full-panel) | Substantial work no full review has seen yet — over 2000 changed lines, more than one subsystem, or a database schema, sign-in, concurrency, or outside-service change |
| [Quick panel](#the-quick-panel) | About 500 to 2000 changed lines in one subsystem, when you want to pick the reviewers |
| [Fast review](#the-fast-review) | Up to about 500 changed lines in one subsystem, a test change, a small behavior change, and re-checking the fixes an earlier review produced |

## The full panel

**`adversarial-review`** — the **17 standing reviewers**, plus the verifier and the fix validator. The Karpathy Minimalist, an 18th, runs only when you ask for it. Everything below describes this one.

> [!WARNING]
> **This is token-intensive.** Nineteen agents each read the diff and the code around it, in parallel. That breadth is the value, but it is not free, and most changes don't need it. For a cheaper pass, run [the quick panel](#the-quick-panel) instead — it runs only the reviewers that fit the change and keeps both verification gates.

## The quick panel

**`adversarial-review-quick`** — **as few reviewers as the change strictly needs**, same brief, same scope rule, same standalone False-Positive Filter and Solution Validator (charters in `gate-charters.md`). Ask for *"a smaller adversarial review"* and your agent picks this one.

It starts from an empty roster and adds a reviewer only when it can point at that reviewer's trigger in the diff or the brief: a test was added, an error is swallowed, a query changed, an existing caller's contract moved. The Premise Auditor is always proposed, because a design can be wrong with or without a brief. Then, **before anything runs, it shows you the proposal and the full roster of 18**, each left-off reviewer with the reason it is off, and you add or drop whatever you like. It runs exactly what you confirm.

> [!NOTE]
> **It is narrower, and it says so.** A four-reviewer run examines four angles, and the report's close names every reviewer that did not run — so a clean quick report only means those angles found nothing — it is not proof the change is safe. When a change deserves breadth, run [the full panel](#the-full-panel) instead; the quick skill offers that at the end too.

## The fast review

**`adversarial-review-fast`** — **one fresh reviewer**, with none of your session's reasoning, told to prove the change wrong. Ask for *"a fast adversarial review"*.

Instead of the 18 named reviewers, the agent picks two or three **domains** from what the change touches — what the user sees, calls across a boundary, stored data, tests, and so on. The first domain is always the same: is this what was asked, was what was asked right, and is every claim the change makes true. Instead of a separate verifier and fix validator, the reviewer proves each finding and each fix against a checklist: the exact lines, the steps from trigger to consequence, where it looked for a guard that would already prevent it, and where every name in the fix is defined. A finding it cannot prove, it drops.

Every review — full, quick, or fast — records a hidden git snapshot of the state it looked at, without touching your files, your staging area, or the stash. The fast review compares against that snapshot and reviews **only what changed since the last review**, which makes it the natural second look after you apply fixes. Ask for the whole change and it reviews that instead.

It never starts a review on its own: when the agent thinks a change deserves one, it offers it and you decide. The one exception is a **sanity check** — mid-task, when the agent is about to rely on its own understanding of how some code behaves, it may send one agent to try to disprove that one claim before building on it.

> [!NOTE]
> **One reviewer checks its own work, and the report says so.** It costs one agent instead of a roster plus two checkers, and it is built for small changes. On a bigger change it tells you the quick panel covers more, then runs anyway if you asked for fast.

## What the reviewers are — and aren't — told

Reviewers get exactly one piece of context: **the brief** — what the change was agreed to do, and what it was agreed *not* to do (the approved plan or mock, the ticket, the declared non-goals). They never get anyone's opinion that the code is fine.

That line matters in both directions. Without the brief, nobody on the panel is checking whether the right thing was built, and every deliberate omission gets reported as a gap — burying the real findings in noise. With anyone's reassurance, a reviewer is handed the answer before it looks.

This comes from a real miss: three reviewers hunted bugs well on a piece of UI work and all three passed it. The build had silently dropped a column the approved mock had, and a value ended up rendered in the wrong place. **A correct implementation of the wrong design has no bugs in it** — so a bug-hunting charter will pass it every time.

## House rules

Some facts about how your team works hold for every change: you take the service down to deploy, you roll forward instead of back, you measure before adding a limit. Write them in a section headed `House rules` in your repository's `CLAUDE.md` or `AGENTS.md`, or in your own instructions file, and every review quotes them in the brief. Reviewers then stop filing findings that only matter if a rule were false, such as a rollback path for a team that never rolls back. A house rule can also name the findings to fix without asking; the review then asks only about the rest.

```markdown
## House rules

- We deploy with full downtime; old and new versions never run side by side.
- We roll forward, never back.
- Add a limit, cap, or index only for a volume we have measured.
- Fix docs, tests, and naming findings from a review without asking.
```

`planning-flow` and `planning-flow-quick` read the same section and quote it in the plan, so the plan's reviewers get it too.

## The brief bounds scope. It never establishes correctness.

There's a mirror image of that miss, and the panel is built to catch it too. Once a plan is written down and handed to reviewers, it starts to read as settled: a reviewer sees something wrong, checks the brief, finds the behavior was agreed, and quietly files it under *out of scope* rather than *bug*. That's how a defect survives round after round while everybody works honestly — and it happens the same way every time, so re-running the review doesn't help.

So the brief is allowed to tell reviewers what's in bounds, and never allowed to tell them what's correct. **"It was in the plan" is never a reason to withhold a defect.** Agreement moves the fault from the implementer to the design; it doesn't make the fault disappear. Two questions get answered separately, every run: *does this match what was agreed*, and *was what was agreed right*.

## The reviewer panel

Each reviewer attacks from one narrow angle. The full panel runs all of them except the Karpathy Minimalist, which runs only when you ask for it; the quick panel proposes the ones the change triggers and lets you edit the list.

| Reviewer | Attacks |
|---|---|
| **Spec Conformance Auditor** | was the *approved* thing actually built? Dropped elements, silent deviations, and where the missing element's data ended up instead |
| **Premise Auditor** | was the approved thing *worth* building? A perfect implementation of this design — what still goes wrong? |
| **Test Skeptic** | the bug the tests would quietly let through |
| **Assumption Hunter** | unstated invariants that nothing enforces |
| **Observability Auditor** | silent failures, useless logs, missing signals |
| **Incomplete-Fix Prosecutor** | symptomatic patches; the same bug left unfixed elsewhere (doing *too little*) |
| **Data Integrity Prosecutor** | wrong queries, lost records, broken transactions |
| **API Contract Pedant** | where the promise and the implementation diverge |
| **Failure Injection Adversary** | every dependency times out or returns garbage |
| **Rollback & Change-Safety Adversary** | can we kill this in five minutes? |
| **Concurrency & State Saboteur** | races, deadlocks, lost updates, ordering bugs |
| **Input Attacker** | malformed, oversized, injection, and boundary inputs |
| **Authorization Attacker** | what a valid-but-unauthorized user can reach |
| **Resource Exhaustion Adversary** | unbounded growth, leaks, quadratic blowups |
| **Maintainability Cynic** | what the next reader will misread |
| **Karpathy Minimalist** (opt-in) | speculative complexity, scope creep (doing *too much*), and hand-written copies of what the standard library, a declared dependency, or a repo helper already provides |
| **AI Anti-Slop Critic** | plausible-but-hollow generated code, hallucinated APIs; a `CLAUDE.md` or `AGENTS.md` left telling stories (dates, who decided what) or grown too big to be read whole (200 lines for `CLAUDE.md`, 500 for the others, 32 KiB for any), or given a rule that a test or lint rule could enforce |
| **Fact-Checker** | every factual claim verified against primary sources via web search |

A standalone **False-Positive Filter** runs last and gates everything before it reaches you — in the full and quick panels; the fast review's reviewer proves its own findings against a checklist instead.

## The report is written for you, not for the panel

A pile of agents just grepped and read their way across the codebase. You didn't. So the report is a plain re-telling, not a dump of what they found: short sentences, one idea each, active voice, effect first — Simplified Technical English (ASD-STE100). Every finding says what breaks and what you'd lose, in words that still mean something to someone who never opened the file.

Symbol names appear in exactly one place: a clickable `file:line` pointer under each finding. Never in the explanation. *"The change to `fooBar()` conflicts with `barbaz()`"* names three things you've never seen and tells you nothing — so instead you get *"two requests arriving at the same instant can both claim the same name, and the second silently overwrites the first."* Asking for more depth gets you more of the story, not a switch into code-speak. If you have [`effective-communicator`](../effective-communicator) installed, it governs the wording.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install adversarial-review@patrickdappollonio
```

That installs **all three skills** — your agent picks the size from how you ask.

**Any other agent** — Cursor, Codex, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills), which installs one skill at a time, so name the ones you want:

```bash
npx skills add patrickdappollonio/claude-plugins --skill adversarial-review --skill adversarial-review-quick --skill adversarial-review-fast
```

Each skill is self-contained, so either one works installed on its own. Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update adversarial-review adversarial-review-fast adversarial-review-quick -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

## Running it

Just ask your agent for an adversarial review when you have a change to stress-test:

```
Give this change an adversarial review using the adversarial review skill.
```

Ask for a smaller one and you get the quick panel:

```
Run a smaller adversarial review on this change.
```

Or invoke one explicitly with its slash command:

```
/adversarial-review:adversarial-review
/adversarial-review:adversarial-review-quick
/adversarial-review:adversarial-review-fast
```

All three work on uncommitted changes, the current branch's PR (via the `gh` CLI), or whatever you point it at. If both local changes and an open PR exist, it asks which you mean rather than guessing.

If you approved a plan or a mock, point at it — *"review this against the plan we agreed"* — and the panel measures the implementation against it. If it can't find one, it asks what was agreed and what was deliberately left out; if there genuinely is no agreed scope, it runs anyway and tells you in the report that design drift went unchecked.

## Notes

- **It reports, it doesn't rewrite.** Every finding is verified and every proposed fix is validated by a separate agent, and then it stops and puts each finding to you one at a time — the situation, the steps to the consequence, the validated fix, its cost, and your call: apply, defer, or dismiss. Ask for more on any of them; nothing changes until the last one is decided. When `implement-plan` or `planning-flow` runs the review as part of its own work, the findings go back to that skill instead, which fixes what its goal already requires and asks you about the rest.
- **A problem with the plan is never fixed silently.** When the finding is that the agreed design was wrong, the fix necessarily changes what you approved — so it comes to you first, as a decision with its cost attached, and *apply* is not on offer: you revise the design or keep it. Deciding to live with it is a valid answer too.
- **Token-heavy by design.** It runs many agents in parallel. In Claude Code each reviewer uses the cheaper `sonnet` model at high reasoning effort to keep cost sane — the value is in the panel's breadth, not any single agent's horsepower. The quick panel runs only the reviewers the change triggers, plus any you add; it never trades away the two verification gates, which is where the trust comes from.
- **The Fact-Checker needs web access** (web search / fetch) to ground claims against real documentation. The quick panel only needs the network when the Fact-Checker is on its roster.
- **`gh` CLI is optional** — it's only needed to review GitHub PRs directly; local diffs work without it.
