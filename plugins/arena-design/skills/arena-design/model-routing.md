# Model routing

The main session keeps the frame, its own scores, the pick, the graft, the fallbacks, and the report.

## Choose the tier by the work

| Provider | Cheapest | Next | Second-highest | Flagship |
|---|---|---|---|---|
| Anthropic | Claude Haiku | Claude Sonnet | Claude Opus | Claude Fable |
| OpenAI | GPT Luna | GPT Terra | GPT Sol | GPT Astra |

Use the equivalent tiers for other providers. **Start at the cheapest tier for fully specified, mechanical work** such as exact code edits, collecting raw evidence, and running named commands with their output returned verbatim. **Use the least capable suitable tier above cheapest for any reasoning** such as choosing a fix, interpreting tests, triaging failures, or summarizing findings. Split raw collection from interpretation when useful. Route a mixed task that stays together at the highest tier its work requires.

**Start multimodal work at the second-highest tier** (Claude Opus or GPT Sol) for work that uses images, screenshots, audio, or video. Use the flagship if more capability is needed or the second-highest is unavailable.

## Effort and retries

Set reasoning effort internally where supported, using an agent definition with suitable settings when the harness relies on definitions. Start low for raw collection, medium for exact edits or bounded reasoning, and high for difficult judgment and review. Map effort to the harness settings and use the model's supported defaults where necessary. Discuss routing choices or effort only when the user asks.

**When retrying failed work, start a fresh subagent at the next higher available tier that meets every floor**, carrying the diagnosis and earlier result when available. Repeat the tier increase for each retry. Only the flagship can retry at the same tier. Changing effort alone does not substitute for a tier increase. The same-tier solo check after a pre-work provider refusal is a separate capacity check and does not count as a task retry.

If the harness cannot choose a model, use the session model for a role only when it meets the role's floor. If no qualifying model or required retry tier is available, report the blocked part of the task.

## Roles

| Role | Routing | Effort |
|---|---|---|
| Frame, scores, pick, graft, fallbacks, report | Main session with a model suited to the judgment | Session setting |
| Candidate | Above cheapest, spreading eligible models across families when offered | High |
| Judge | Above cheapest, use a different family from most candidates when eligible alternatives exist | High |
| Prover | Above cheapest for designing and judging the proof, at least second-highest if it uses multimodal evidence | High |
