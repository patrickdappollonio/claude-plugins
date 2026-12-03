# Model routing — who runs each part of the arena

## The rule

The most capable model in the session, usually yours, holds the judgment: the frame, your own scores, the pick, the graft, and the report. Cheaper models do the bounded work: writing a proposal, scoring proposals against a rubric, and building a small proof of concept. Rank the models you can dispatch by price and count tiers down from your own.

| Provider | Premium | Cheaper |
|---|---|---|
| Anthropic | Claude Fable, Claude Opus | Claude Sonnet, Claude Haiku |
| OpenAI | GPT-5.6 Sol | GPT-5.6 Terra, GPT-5.6 Luna |

Names go stale; the ranking within the provider you run is what counts.

## Per role

| Role | Model | Why |
|---|---|---|
| Orchestrator: frame, your scores, pick, graft, fallbacks, report | You, on the premium tier | This is the judgment the run exists for |
| Candidate | One tier below you; spread across model families when the harness offers more than one | Each proposal is bounded by its prompt; variety comes from the angles first and the families second |
| Judge | Another model family than most candidates when offered; otherwise one tier below you, never the cheapest | A different family misses different things; scoring against a rubric needs care |
| Prover | One tier below you | Building a small proof and arguing against a design is bounded, but a weak prover finds nothing |

Never put the pick, the graft, or the report on a cheaper model. The judge's scores and the prover's verdict are leads you check, not the decision.

## The trade to state

Cheaper subagents make more mistakes; that is acceptable only because your own scores and your reading of the proof catch them. When you show the frame, name the models in one line: "Candidates on `<model>`, judge on `<model>`, proof on `<model>`; the pick stays with me."

## If this session is not on a premium model

Say so in that same line, and keep the pick, the graft, and the report with you anyway. Recommend a premium model for the orchestrator next time when the problem is hard.
