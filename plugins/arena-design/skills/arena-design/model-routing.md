# Model routing — who runs each part of the arena

## The rule

The most capable model in the session, usually yours, holds the judgment: the frame, your own scores, the pick, the graft, and the report. Cheaper models do the bounded work: writing a proposal, scoring proposals against a rubric, and building a small proof of concept. Rank the models you can dispatch by price and count tiers down from your own.

| Provider | Premium | Cheaper |
|---|---|---|
| Anthropic | Claude Fable, Claude Opus | Claude Sonnet, Claude Haiku |
| OpenAI | GPT Sol | GPT Terra, GPT Luna |

Names go stale; the ranking within the provider you run is what counts.

## Per role

| Role | Model | Reasoning effort | Why |
|---|---|---|---|
| Orchestrator: frame, your scores, pick, graft, fallbacks, report | You, on the premium tier | Your session's own | This is the judgment the run exists for |
| Candidate | One tier below you; spread across model families when the harness offers more than one | High | Each proposal is bounded by its prompt; variety comes from the angles first and the families second |
| Judge | Another model family than most candidates when offered; otherwise one tier below you, never the cheapest | High | A different family misses different things; scoring against a rubric needs care |
| Prover | One tier below you | High | Building a small proof and arguing against a design is bounded, but a weak prover finds nothing |

## Reasoning effort

Reasoning effort drives cost alongside the model. Pick it by how much the piece must work out for itself, not by how important it is: low for a search, an inventory, running tests, or reducing logs; medium for a bounded edit the prompt fully specifies; high for hard or coupled work, a subtle bug, a review, or a second opinion. Every arena role designs, scores, or attacks a design, so each runs at high.

- **Set the reasoning effort on every subagent you start, and name it beside the model.** With nothing set, some harnesses pass your own effort down to the cheap subagent and others fall back to that model's default, so an unset effort is never the cheap choice by accident. Where the harness sets effort on each subagent, set it; where effort lives only in predefined agent definitions, pick the definition that fits or tell the user none does; where the harness has no setting, or the model accepts none, say so in the sentence that names the model.
- **Low, medium, and high are relative**, mapped to whatever the harness calls its levels. A level above high is never a starting point; it is only for a piece that already failed at high. When a vendor's documentation gives a different starting effort for a specific model, start there.
- **A piece that comes back wrong is retried one effort level up** on a new subagent, with the earlier output in its prompt. It moves up a model tier only when the higher effort also fails, or at once when the model accepts no effort setting or the piece already ran at the harness's top level. A subagent the provider refused to start beside a running one is not a piece that came back wrong; it is started again alone once the running one reports.
- **Your own effort is advice only.** You cannot change the session's setting; tell the user once, when the work is first split or the first subagent goes out, in one line what effort suits this session and why.

Never put the pick, the graft, or the report on a cheaper model. The judge's scores and the prover's verdict are leads you check, not the decision.

## The trade to state

Cheaper subagents make more mistakes; that is acceptable only because your own scores and your reading of the proof catch them. When you show the frame, name the models and their reasoning effort in one line: "Candidates on `<model>` at `<effort>` effort, judge on `<model>` at `<effort>`, proof on `<model>` at `<effort>`; the pick stays with me."

## If this session is not on a premium model

Say so in that same line, and keep the pick, the graft, and the report with you anyway. Recommend a premium model for the orchestrator next time when the problem is hard.
