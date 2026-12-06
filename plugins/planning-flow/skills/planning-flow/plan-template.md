# Plan Template — the file, the tickets, the decisions, the sizes

The plan is one markdown file. You rewrite the same file on every revision, so it always reads as if you wrote it today. This file gives the skeleton, the ticket format, the decisions format, the size bands, and the timeless-prose rule with examples of what to delete.

## The skeleton

Include every section. When a section has nothing to say, keep the heading and write one line saying so ("No open questions.", "Nothing ruled out."), so the reader knows you considered the section and had nothing to put in it. The order is fixed.

The one exception is *Fallback designs*, under *The solution*: it exists only when an `arena-design` run chose the design (`SKILL.md` step 2), and is left out otherwise. It holds the arena's **Fallbacks**, in the arena's order, each with its *When to switch* condition, so whoever builds the plan knows which design to turn to, and when, if the chosen one fails. Keep the heading text exactly `Fallback designs`: the `implement-plan` skill looks for it by that name.

```markdown
# <Imperative title: what this plan delivers>

## The ask

<One sentence: the task this plan is for — what is to be fixed, built, or
changed. The user's wording when they stated it; yours when the task took
shape across the conversation. Never the request for a plan.>

> <The user's words, verbatim: each message that states the task, a
> constraint, or a non-goal, as its own quote, in order. Not the message
> that asked for the plan.>

House rules:

> <Each standing rule that bears on this task, from the *House rules*
> section of the repository's or the user's CLAUDE.md or AGENTS.md, or
> stated by the user, quoted with its source. Leave this part out when
> there are none.>

## Summary

<Two to four plain sentences: what is wrong or missing, what we will do about
it, and what is true afterwards. No file, function, or symbol names.>

## The problem

<What is wrong today, in plain words, with the real-world effect. Who is hit
and how. Why it matters now. Technical detail is welcome when it explains the
mechanism; every identifier is explained in the same sentence.>

## The solution

<How the plan solves the problem, top-down: the approach first, then the
parts, on the lowest rung of the ladder (see "The ladder" below) that
answers the ask. Write for a technical reader who has never opened this
repository. Explain the behavior, then the mechanism. Diagrams and tables
before code; code only when the reader must see it to judge the plan.>

### Fallback designs

<Only when a design arena ran (see above). Its ranked fallbacks, best first:>

1. **<The design, in a few words>.** <What it is, in two or three plain
   sentences.> **When to switch:** <the condition under which this design
   beats the one in the solution.>

## Technical context

<Everything an implementer needs so they never open a file they were not
told about. See "The technical context contract" below. Facts only, each
grounded in the codebase, each with the exact value rather than a pointer
to where the value lives.>

## Tickets

<One `## <Title>` block per ticket in the format below. Order them so
dependencies come first. Spikes are tickets whose title starts with `Spike:`.>

## Decisions

<One entry per decision, format below. This is the only section that
remembers anything.>

## Gotchas and caveats

<Bullets. What could go wrong, what is deliberately out of scope, what the
plan assumes about the world, what to watch during rollout. Each one a line
or two.>

## Out of scope

<What this plan deliberately does not do, one line each with the reason. The
user ruled it out, or the ask did. Do not add it back to this plan.>

## Open questions

<Every question the user has not yet answered, each in the shape from
`question-format.md`: an `### Question <N> of <M> — <claim>` heading, then
**The situation.**, **The flow.**, **The fix.**, **What changes.**, **Cost.**,
**Your call:**.
Frontier first; a blocked one says what it waits on. Delete each when
answered; its answer becomes a decision. When empty: "No open questions.">

### Not yet specified

<In-scope unknowns too dim to phrase as a question yet: the area, and the
open answer it waits on. Each line graduates into a question, spike, or
ticket when the answers ahead of it arrive, and is deleted then.>
```

## The ladder

The solution is the least new code that answers the ask, and the plan is the place to decide that, before anyone builds the wrong rung. Walk the rungs in order and stop at the first that holds. Be lazy about the solution, never about reading: the rung is chosen after the code has been read, not instead.

1. **Does this need to exist?** If the ask does not need it, cut it. A "while we're here" is a ticket the user did not ask for.
2. **Does the codebase already have it?** A helper, a pattern, a component, a table. Reuse it, even when a fresh one would be tidier.
3. **Does the standard library or the platform have it?** A date field is the browser's `<input type="date">` before it is a picker component; a retry is the HTTP client's option before it is a retry package.
4. **Does an installed dependency have it?** Use what is already in the lock file before adding a sibling that does the same thing.
5. **Does a maintained library, or a supported extension point, have it?** When the part implements any of a published format, protocol, or standard (a YAML, CSV, or Markdown reader, a URL or date parser, a JWT check, a diff, a crypto primitive), or is a problem maintained open-source libraries exist for, the plan names the library, never a hand-written version of it. "It only needs to handle the shape in the example" is the sentence that precedes a parser that misreads the first real file. A framework's plugin hook, middleware slot, or documented option is the same rung: use it before patching around it. Adding a dependency changes what the project needs at runtime, so this rung is a question for the user, not a decisions entry: the recommended library and one alternative, each with its current version, last release date, license, and open advisories read from the package registry and an advisory database (a figure not read there is written "not checked"), what each costs to integrate and maintain, and what a hand-written version would get wrong.
6. **Is it a one-liner?** Then it is one line, not a function, a class, or a module.
7. **Only then:** the minimum that works today. No layer for a second caller that does not exist, no option nobody asked for, no configuration for a value that never changes.

Every rung you climb past is a decisions entry (rung 5 excepted — it is a question): what the lower rung was, why it does not answer the ask, and what the higher one costs. A reviewer who finds a lower rung that would have worked has found a defect in the plan.

**Never on the chopping block:** validation at a trust boundary, handling that prevents data loss, security, and accessibility. The ladder cuts code volume, never correctness.

### Weighing a failure

A part that exists to prevent a failure is walked like any other, with one more thought first: how real is the failure? `SKILL.md` step 4 has the reasoning. An example to think with, not a template:

A reviewer reports that the export buttons on the account-admin settings page call the billing service with no time limit, so a request can hang forever. Each call is one lookup of the account's plan. How real is it? It needs the billing service to take more than 20 seconds over a single lookup, and only signed-in account admins can press these buttons: very unlikely. The tempting plan adds a background job queue, a retry with back-off for each export, and a progress screen, which is three moving parts to build, test, and explain against something that almost never happens. The plan instead sets one 20-second limit on the lookup; on the rare day it is hit, the export fails with a "try again in a minute" message and the admin presses the button again. The open question recommends that, names the queue design as the other way with its cost, and a one-word yes accepts it. Had the lookup already failed with an error the admin could see and retry, the plan would leave it as it is. The contrast: if the same rare stall could export another account's invoices, or mark an export as sent when it never left, the plan carries the real fix, and the question still asks, recommending it and saying how rare the stall is.

## The technical context contract

The *Technical context* section is written for an implementer who has the plan and nothing else: no conversation, no exploration notes, and no time to explore. The test is a sentence: **an implementer who reads only this plan can start work without opening a file they were not told about, and finds nothing there that the plan did not say.** The cold implementer check in `plan-review.md` measures this, and a plan fails it more often than any other check.

A pointer is not context. "The template defines the shape" is a pointer; the ten heading strings in order are context. Write the value, not where the value lives. The section holds, as bullets grouped by topic:

- **Every exact string the implementation must match.** Heading text, labels, tokens, separators, file names, command names, flag names, output formats, exit codes, error messages the code must print or parse. Quote them.
- **Every file the tickets touch, with what is there today.** The path, what the file does in one line, and the current state of the part that will change: the function's shape, the existing list, the current wording.
- **The convention to copy, with the file that shows it.** The codebase map's *Patterns and conventions* and *Recipes* are the source; copy the rule and its example here, since the implementer never gets the map. When the plan says "follow the existing pattern", name the file, and state the pattern in words: how it parses, how it reports, how it exits, what it imports.
- **The runtime facts.** Language version, module format, dependencies allowed, platform constraints, where a script runs from and what its working directory is.
- **How tests and checks run today.** The exact command, the runner, the workflow file and its trigger paths, the version it runs on, and what is missing when nothing exists yet.
- **The tests that already cover each surface the tickets touch.** For every command, function, endpoint, or type a ticket changes, the test file and test name that exercises it today, and what that test does (its setup, the calls it makes, what it asserts). Research starts from the test inventory in the codebase map and confirms each entry against the code. This is what lets an acceptance criterion name the test it extends.
- **Where each edit goes.** For a change to a document or a config, the section or key that changes and its current text.
- **The rules of the repository that bind this work**, stated as rules, not as "see the instructions file".

What does not belong: history, alternatives (those are decisions), opinions, and counts of things that live elsewhere ("the 24 handlers", "all seven tests") — list them or state the rule that finds them, since the next one added makes the number wrong. If a fact is uncertain, check it now or ask to (`verification.md`); it becomes a spike ticket only when the user defers the check or this session cannot run it.

## The ticket format

Exactly this shape. Headings, bold labels, and order do not vary.

```markdown
## <Title>

**What.** <May span paragraphs. Technical detail is welcome. Every file,
function, or symbol is explained in the same sentence in plain words.>

**Why.** <Simplified Technical English. Short sentences. Active voice. One
idea per sentence. What is wrong today, what is true when this is done, and
who benefits.>

### Acceptance Criteria
* <An observable check a reviewer can run.> — extends `<test file>` `<TestName>`
* <Another.> — new test: <why no existing test on this surface performs 60% or more of the new test's setup and action steps>

**Depends on.** <Titles of other tickets, or "nothing".>

**Size.** <XS | S | M | L | XL | XXL>
```

### Rules

- **Title.** A plain imperative phrase: "Add a per-supplier switch for the drop-off check". **No ticket numbers, codes, or identifiers**: not "#4", not "PF-12", not "Ticket 3". A quantity that is part of the work, such as "batches of 500", is fine. Tickets are referenced by title in *Depends on* and in the decisions section. A numbered ticket ends up in the code as a `// ticket 4` comment, which explains a past decision instead of the line under it.
- **Spikes.** A ticket for a check that was not run during planning, because the user deferred or declined it or this session cannot run it (`verification.md`). Title starts with `Spike:`. Its acceptance criteria are the questions it must answer. Size it by the code the investigation touches, usually XS. When a spike is resolved it is **deleted**: the answer becomes a decisions entry, and the tickets the answer affects are rewritten. A resolved spike never stays as a ticket.
- **What.** Written for a technical reader who has not seen the code. A name may appear, but the sentence must survive with the name removed. Bad: "Extend `IsValidSource` to cover all providers." Good: "The check that decides which suppliers are switched on (a function named `IsValidSource`) currently lists two by hand; extend it to read the full supplier list."
- **Why.** ASD-STE100 rules: sentences under twenty words, active voice, present tense, common words ("check", not "invariant"; "at the same time", not "concurrently"; "empty", not "nil"). Say the effect on a person: money, time, data, safety, confusion.
- **Acceptance criteria.** Observable and checkable. "The command exits with an error when the file is missing", not "handles errors well". **Each criterion ends with the test that will prove it**: `— extends <file> <TestName>` naming an existing test on that surface (found during research, listed in *Technical context*), or `— new test: <reason>` only when no existing test on the surface performs 60% or more of the new test's setup and action steps (assertions do not count). The implementer adds the case to the named test and does not run its own count for that criterion; the plan already decided. A criterion with no proof clause is a research gap.
- **Depends on.** Titles only, separated by semicolons, each one exactly matching a ticket heading in this file. "nothing" when independent.
- **Size.** A guess at **lines of code touched** (added, changed, removed, tests and docs included). Never time. Bands:

| Size | Lines touched |
|---|---|
| XS | under 200 |
| S | 200 to 750 |
| M | 750 to 1500 |
| L | 1500 to 4500 |
| XL | 4500 to 6000 |
| XXL | over 6000 |

Every band is legitimate. A large ticket is not a defect. Do not split a ticket because it is big; split only when the user asks, or when two parts have no shared files and the user chose several pull requests.

### Example

```markdown
## Add a per-supplier switch for the drop-off check

**What.** The importer keeps a list of suppliers it knows about, and a
separate check that decides which of them are "switched on" for the
drop-off comparison — the pass that notices when a supplier stops carrying a
product. That check (a function named `IsValidSource` in the importer
package) lists two suppliers by hand. Replace the hand-written list with a
lookup against the supplier table, so a supplier is switched on when its row
carries the new `dropoff_enabled` flag. Add the flag to the table with a
migration that defaults it to true for the two suppliers already listed and
false for the rest, so nothing changes on the day it ships.

**Why.** Today only two of five suppliers get the drop-off check. For the
other three, a product the supplier stopped selling stays listed as
available. Customers order it and the order fails. After this ticket, an
operator can switch the check on for any supplier from the database, with
no code change.

### Acceptance Criteria
* A supplier with the flag set to true is included in the drop-off comparison. — extends `importer/dropoff_test.go` `TestDropoff_IncludesEnabledSuppliers`
* A supplier with the flag set to false is skipped, and the skip is logged once per run. — extends `importer/dropoff_test.go` `TestDropoff_IncludesEnabledSuppliers` (a switched-off supplier row and a log assertion)
* The migration leaves the two existing suppliers switched on and the rest off. — new test: no existing test applies a migration to seeded supplier rows; nearest is `db/migrate_test.go` `TestMigrate_Up`, which already performs 2 of the 6 setup and action steps

**Depends on.** nothing

**Size.** S
```

## The decisions format

The decisions section is the plan's only memory. One entry per decision, newest last. Both the user's decisions and yours go here, marked.

```markdown
- **<Short statement of what was decided>** (<user> | <agent>, <YYYY-MM-DD>).
  <One or two sentences: the alternative that was not chosen and why.>
  <For agent decisions: the drawback, if any.> <"Reversible: yes/no/with
  cost", one clause.>
```

Examples:

```markdown
- **The flag defaults to off for suppliers not already checked** (user,
  2026-09-02). The alternative was on-for-all, which would start checking
  three suppliers nobody has validated. Reversible: yes, one row per supplier.
- **The switch lives in the supplier table, not a config file** (agent,
  2026-09-02). Follows the user's earlier choice to keep supplier settings in
  the database. A config file would need a deploy to change. Drawback: a
  migration is required. Reversible: with cost, the migration would need a
  counterpart.
- **The vendor endpoint accepts batch requests up to 500 items** (agent,
  2026-09-02). Measured with one request against the sandbox; this closed
  the spike that asked it. The import ticket sends batches of 500.
  Reversible: yes, the batch size is one constant.
```

A decision made because an earlier user decision implies it says so ("Follows the user's choice to…"). A decision that reverses an earlier one replaces the earlier entry; it does not sit beside it.

## The timeless-prose rule

Every sentence must read the same to someone opening the plan for the first time, with no earlier draft in their head. Delete, on every revision:

| Delete | Because |
|---|---|
| "revisited", "updated", "revised", "corrected", "now", "previously", "as clarified", "as discussed", "after the review", "the reviewer noted" | They describe the edit, not the plan |
| "Edit:", "Update:", "Note: we are no longer…", "instead of what the previous section says" | The previous section should have been rewritten |
| `~~struck text~~`, a paragraph kept "for context", a superseded option left in place | The reader has no earlier draft to contrast it with |
| A heading such as "Implementing X, revisited" or "Revision 3" | There is one plan |
| A ticket marked "done" or "resolved" | A resolved spike or a dropped ticket is deleted; its outcome is a decision |

The test: read the changed section. Delete any word that only makes sense to someone who saw an earlier draft. Rewrite the sentence as a statement of what the plan is.
