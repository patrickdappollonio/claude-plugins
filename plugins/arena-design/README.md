# arena-design

A skill for a problem that has several plausible solutions. Instead of building the first idea that comes to mind, the agent has a few subagents each design a solution, compares them, and hands you **one chosen, checked design plus ranked fallbacks**, before anything is built.

## The problem

Ask an agent how to build something with more than one reasonable answer, such as a data model, an API shape, or a fix that touches several parts, and it picks one path and runs with it. You never see the alternatives, so you cannot tell whether the path it took was the best one or just the first one. And once code exists, changing course costs far more than comparing designs would have.

## What the skill does

1. **Frames the problem.** The agent reads the code and writes down the problem, the hard constraints every design must meet, and a rubric of 3 to 6 criteria that tell a good design from a better one. It shows you the frame and the number of candidates and waits for your go before it spends anything. If you say up front to skip that check and just run, it shows you the frame as it begins, so you can stop or change it.
2. **Fans out.** Three subagents by default, each starting from a different angle: the smallest change, reuse what already exists, redesign from first principles, and others. They write design proposals, not code. They never see the rubric, so they solve the problem instead of writing to the score. You decide how many run and how many at once; at most seven run at the same time, and fewer is cheaper.
3. **Judges blind.** A fresh subagent scores the proposals against the rubric without knowing who wrote which, using a different family from most candidates whenever an eligible alternative exists. The main agent scores them too, before reading the judge's scores, and settles any place where the two disagree.
4. **Picks and grafts.** The main agent picks the best proposal as the base and folds in the best one or two ideas from the others. When the proposals agree, that shared shape is the answer. When they disagree so widely that the problem was framed wrong, it says so and reframes.
5. **Tries to break it.** Another fresh subagent attacks the chosen design: it runs a small proof of concept against your real code where it can, and argues against each constraint where it cannot. The proof runs in a scratch directory that the agent creates and deletes when the proof is done: in your harness's scratch area or, when it has none, in a git-ignored `.agent-scratch/` folder in your work tree (the system temp directory serves only when that folder cannot be written). No project file is written.
6. **Reports.** The chosen design, the fallbacks in order with when to switch to each, and a plain split between what was proven by running something and what was only argued. Nothing is called formally verified.

Then it stops. It writes no production code; building is your call.

Other skills in this marketplace (`planning-flow`, `implement-plan`, `chief-of-staff`) offer an arena when one would help and this skill is installed, and start it only if you say yes. It then runs exactly as above, frame check included, and its report uses fixed part names (**Chosen design**, **Why it won**, **Fallbacks**, **Proven and argued**, **What the run left out**) so the calling skill can find each part.

It uses models above the cheapest tier for designing, judging, and interpreting proofs. Proofs that use screenshots, audio, or video start on the second-highest tier. It follows `use-premium-models-efficiently` when installed and ships a routing guide for standalone use.

## Install

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install arena-design@patrickdappollonio
```

**Codex CLI:**

```
codex plugin add arena-design@patrickdappollonio
```

**Any other agent** — Cursor, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill arena-design
```

Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update arena-design -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

Then, when a problem could go several ways: *"Run an arena on this before we build anything."*

## License

MIT.
