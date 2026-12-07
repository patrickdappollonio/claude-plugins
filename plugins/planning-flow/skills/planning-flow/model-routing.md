# Model Routing — who explores, who reviews

If the `use-premium-models-efficiently` skill is installed, read it too — it governs the general delegation pattern.

## The rule

The **premium** model makes every judgment. That is this session, when the session runs on a premium model. It combines what the explorers found, writes the plan, filters the question list, makes the technical decisions, folds in review findings, and writes the closing message. **Cheaper** models do bounded work: mapping one part of the codebase each, exploring one question each, running checks and spikes, running the on-the-spot review panel and its verifier.

The **zero-context reviewer** is the one delegated role that does not run on a cheaper model. It runs on the **most capable tier your harness offers**. Its whole value is judgment against the ask with no context, and a weaker model finds the obvious gaps and misses the expensive ones.

| Provider | Premium (judge, zero-context reviewer) | Cheaper (explorer, check, panel) |
|---|---|---|
| Anthropic | Claude Fable, Claude Opus | Claude Sonnet, Claude Haiku |
| OpenAI | GPT Sol | GPT Terra, GPT Luna |

Model names change over time. The rule is about relative cost inside whichever provider you use.

## Per role

| Role | Tier | Reasoning effort | Why |
|---|---|---|---|
| Synthesis, drafting, question filtering, authority decisions, closing | premium | the session's own | judgment |
| Codebase mappers (step 0, one set of map sections each, in parallel) | cheap | low | each covers a fixed part of the repository and cites `path:line`; you check one cited line per section |
| Exploration subagents (one bounded question each, in parallel) | cheap | low | the question is narrow, and the answer comes back with evidence |
| Zero-context reviewer | most capable available | high | judgment with no context is the whole point |
| Second opinion on your own decisions (step 11) | a different model family when offered, else cheap | high | fresh eyes from another model catch what the author's model shares; one subagent per batch |
| Cold implementer (step 5) | a different model family when offered, else cheap | high | it must not share the author's assumptions about what is obvious |
| Checks and spikes (`verification.md`) | cheap | low; medium for a spike that writes code | one measurable question each, with the exact commands and targets allowed |
| On-the-spot review panel and its verifier | cheap | high | narrow charters; fresh context is the value |
| Installed `adversarial-review` skills | as the skill decides | as the skill decides, else high | run them as written |

## Reasoning effort

Reasoning effort drives cost alongside the model. Pick it by how much the piece must work out for itself, not by how important it is: low for a search, an inventory, running tests, or reducing logs; medium for a bounded edit the packet fully specifies; high for hard or coupled work, a subtle bug, a review, or a second opinion.

- **Set the reasoning effort on every subagent you start, and name it beside the model.** With nothing set, some harnesses pass your own effort down to the cheap subagent and others fall back to that model's default, so an unset effort is never the cheap choice by accident. Where the harness sets effort on each subagent, set it; where effort lives only in predefined agent definitions, pick the definition that fits or tell the user none does; where the harness has no setting, or the model accepts none, say so in the sentence that names the model.
- **Low, medium, and high are relative**, mapped to whatever the harness calls its levels. A level above high is never a starting point; it is only for a piece that already failed at high. When a vendor's documentation gives a different starting effort for a specific model, start there.
- **A piece that comes back wrong is retried one effort level up** on a new subagent, with the earlier report in its packet. It moves up a model tier only when the higher effort also fails, or at once when the model accepts no effort setting or the piece already ran at the harness's top level. A subagent the provider refused to start beside a running one is not a piece that came back wrong; it is started again alone once the running one reports.
- **Your own effort is advice only.** You cannot change the session's setting; tell the user once, when the work is first split or the first subagent goes out, in one line what effort suits this session and why.

## The trade you must state

A cheaper explorer misses things and sometimes reports what it expected rather than what it saw. This is acceptable for two reasons. You read the evidence it returns, paths, lines, and command output, instead of its conclusions. The zero-context reviewer also checks the plan against the code a second time. Never let an explorer's summary stand in for a fact you needed; ask for the line.

## If the harness cannot choose a model

Some harnesses run every subagent on the session model. Then: dispatch the same roles the same way, say once in chat that all roles ran on the session model (and at what reasoning effort, or that none could be set), and keep the judgment steps local. If the session itself is on a cheaper tier, say so and recommend the premium tier for planning work of this size next time.
