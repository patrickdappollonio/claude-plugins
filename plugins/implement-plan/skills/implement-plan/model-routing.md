# Model Routing — who executes, who judges

If the `use-premium-models-efficiently` skill is installed, read it too — it governs the general delegation pattern.

## The rule

The **premium** model (this session, when it is one) is the orchestrator and the judge: it splits the work, writes the packets, does the conformance review, reads reviewer output, resolves conflicts, decides technical direction, and writes the recap. **Cheaper** models execute bounded work: implementing a slice, running reviewers, verifying findings, applying validated fixes.

| Provider | Premium (judge) | Cheaper (executor) |
|---|---|---|
| Anthropic | Claude Fable, Claude Opus | Claude Sonnet, Claude Haiku |
| OpenAI | GPT Sol | GPT Terra, GPT Luna |

Names drift; the rule is relative cost within whatever provider you run.

## The trade you must state

A cheaper executor is cheaper because it makes more mistakes. That is acceptable **only** because the judgment layer catches them: the conformance review, the adversarial review's reading, and the decision about what to fix stay on the premium tier. **Routing both execution and judgment to the cheap tier removes the safety net** — and it is the default drift, because the cheap executor's report reads as if the work were done.

At the split step, say it to the user in one sentence:

> Executing on `<cheap model>` at `<effort>` reasoning effort; conformance review and all decisions stay on `<premium model>`. Cheaper execution means more mistakes, so the review is where the rigor goes.

Then act on it: the executor's report is a lead, never the review.

## Per role

| Role | Tier | Reasoning effort | Why |
|---|---|---|---|
| Split, packets, conformance review, authority decisions, recap | premium | the session's own | judgment |
| Implementing a slice with TDD | cheap | medium; high for a hard or coupled slice | bounded, fully specified by the packet |
| Adversarial reviewers, verifier, validator | cheap | high; an installed review skill runs as written, and where it names no effort, high | narrow charters; fresh context is the value, not the model |
| Applying validated review fixes | cheap | medium | bounded — but the conformance re-check is premium |
| Second opinion on your own decisions (step 9) | a different model family when offered, else cheap | high | another model catches what the author's model shares; one subagent per batch |
| Tiny or tightly coupled work | premium, locally | the session's own | coordination would cost more than delegation saves |

## Reasoning effort

Reasoning effort drives cost alongside the model. Pick it by how much the piece must work out for itself, not by how important it is: low for a search, an inventory, running tests, or reducing logs; medium for a bounded edit the packet fully specifies; high for hard or coupled work, a subtle bug, a review, or a second opinion.

- **Set the reasoning effort on every subagent you start, and name it beside the model.** With nothing set, some harnesses pass your own effort down to the cheap subagent and others fall back to that model's default, so an unset effort is never the cheap choice by accident. Where the harness sets effort on each subagent, set it; where effort lives only in predefined agent definitions, pick the definition that fits or tell the user none does; where the harness has no setting, or the model accepts none, say so in the sentence that names the model.
- **Low, medium, and high are relative**, mapped to whatever the harness calls its levels. A level above high is never a starting point; it is only for a piece that already failed at high. When a vendor's documentation gives a different starting effort for a specific model, start there.
- **A piece that comes back wrong is retried one effort level up** on a new subagent, with the earlier report in its packet. It moves up a model tier only when the higher effort also fails, or at once when the model accepts no effort setting or the piece already ran at the harness's top level. A subagent the provider refused to start beside a running one is not a piece that came back wrong; it is started again alone once the running one reports.
- **Your own effort is advice only.** You cannot change the session's setting; tell the user once, when the work is first split or the first subagent goes out, in one line what effort suits this session and why.

## If this session is not on a premium model

Say so, and keep the judgment steps local anyway — do not delegate the conformance review or the authority decisions downward. Recommend the user run the orchestrator on the premium tier next time for work of this size.
