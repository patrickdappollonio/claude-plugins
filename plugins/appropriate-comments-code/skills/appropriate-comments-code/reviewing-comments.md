# Reviewing and auditing comments

The full procedures for verifying what a comment claims, fixing code before commenting it, reviewing comments in a diff, and auditing comments in bulk. `SKILL.md` carries the summaries; this file is the procedure. Read it before reviewing a diff or sweeping a package.

## Reviewing comments: label, rewrite, or delete

When reviewing a diff — yours or another agent's — treat every added or changed comment as a finding until it passes. A comment in a test file is judged only under the relaxed test-file rules in `SKILL.md`: session-scoped identifiers and restatements are findings, length and history are not. For each one:

1. **Classify** it with one label. Check `defends` first: the comment justifies a guard, a call order, a wait, a special case, or a workaround, and fails the removal test in `SKILL.md` (hide it, and an obvious edit undoes the fix with nothing failing) or covers for a problem caused in code the project owns. A `defends` finding over a problem caused in code the project owns is a root-cause candidate even when an existing test fails without the defended code, handled by `SKILL.md`'s *Defending comments* and not by the labels below: the real fix is made only when it passes the three in-pass conditions, and otherwise the comment stays exactly as it is, with no test, and goes in the candidates list. The other labels: `restates` (fails the cover test), `narrates` (past tense, journey, process), `documents` (true, but too long or about the feature rather than the line), `unverified` (names something you have not confirmed), `counts` (a tally of things that live elsewhere), `enforces` (addressed to a future editor: "never", "always", "do not", "keep in step", "needs review before", with nothing that fails when ignored), `stale` (no longer matches the code beside it). An `enforces` finding is not closed by a shorter comment. It is closed by an assertion in the test that already runs the code (or a type, validation, or lint), the why above that assertion, and one line of fact in the code; a process step goes to CONTRIBUTING or a PR template. Recount any new test function the author wrote for it: if an existing test on the same function performs 60% or more of its setup and action steps (assertions are not steps, and a different argument to the same call is the same step), the assertion moves there and the copy goes. A bulleted or tabular comment is not passed on its shape or on the author's exemption claim: run tenet 1's row test and body-match test yourself and write the counts into the finding. A row glossed after its outcome makes the block prose (`documents`); a table whose every row the body carries is `restates`. The author's ledger entry is a claim to check, never the check.
2. **Rewrite or delete — never keep as-is.** A comment with a label from step 1 has exactly two exits (a comment that only carries a trigger word, and passes, is kept), apart from a `defends` finding whose real fix is too big, which stays untouched until the user chooses. Rewrite when there is one mechanical fact about *these lines* the reader cannot get from the code — most often, why the line differs from its neighbours. Delete when there is not. "Shorten it a bit" is not an option: a trimmed comment on the wrong subject is still on the wrong subject.
3. **Relocate, don't discard.** If the deleted text was accurate documentation, say where it goes (package doc, API doc, PR description) in the review, and put it there if that is in scope.
4. **Report it as a defect**, in the same list as the code findings, with the label and the replacement text. A comment on the wrong subject is not a nit.

## Doing this at scale

Auditing comments across a codebase, or across a large change, has failure modes of its own.

**List whole comments, not the author's lines.** A comment is the contiguous run of comment lines, so a diff that appends a paragraph to an existing block puts the whole run in scope: the lines above the hunk are part of the comment being reviewed, and the review's ledger lists the run once, with its full line count. "Only the new paragraph is in the diff" and "the task only asked for a note" are how a fourteen-line restatement survives with a two-line note under it. A ledger verdict of "deleted" with the lines still in the file is a finding on its own.

**Measure the ratio after the pass.** Run the normal pass on each file in scope, then count that file's comment lines against its code lines as `ratio-and-ledger.md` describes, over the whole file when auditing. A file still at half or more is a document with code in it: report it to the user with what its comments say and ask whether that material moves to a doc, rather than cutting further.

**Cut in order of length.** A ten-line block is worth more attention than a three-line one; trimming three lines to two is churn that risks a fact for almost no gain. Sort the work by size and start at the top.

**A shorter comment that lost a rule is a regression, not progress.** The dangerous edit is not the one that keeps too much — it is the one that reads beautifully and quietly drops "callers must hold the lock". When compressing:
- A rule is a caller obligation or a guarantee, as tenet 1 defines it. Rationale, precedent, a comparison with no neighbour in the file, the body restated, and adjectives are not rules (a sibling difference in tenet 4's form stays); cut them first, and cutting them drops nothing.
- Compress the prose *around* a rule; never the rule.
- When several rules share a principle, state the principle once and check that it still implies each of them. Two rules with different principles stay two lines. Do not merge two rules into one sentence that implies only one.
- After the pass, re-read the diff asking only: *what did the old text assert that the new text does not, and does anything depend on it?*

**A doc comment on a published item is reviewed as documentation.** Keep the summary at two lines and the convention sections (Errors, Panics, Args, Returns) that each state a contract; cut rationale, precedent, history, and the body restated from it as from any comment. A doc marker on a private item changes nothing: it is a comment under the limit.

**"Every sentence is a rule" is the claim to distrust most.** Underline the caller obligations in the block. Usually two survive. A prose comment still over four lines after that is not kept under the exemption; it goes to the user with a candidate home, or to the handoff when nobody can be asked.

**"It is a caller obligation" and "it is a real constraint" are the claims to check for a quick fix first.** A step every caller must take that the callee could take itself, a guard for a value the project's own code produces, a fixed wait in the project's own code, whatever causes the delay: each is a quick fix, and the comment that keeps it in place is `defends`. Reworded into a neutral fact, it still defends the same fix. Then check for audience.

**"It is a real constraint, so it stays" is the claim to check for audience.** Read the comment and ask who it is talking to. A caller obligation ("callers must hold mu") stays. An instruction to whoever edits the code next ("never marshal the record directly", "keep both", "restoring this needs privacy review") is `enforces`, whether it is ten lines or two, present-tense or not, and whether or not anything has gone wrong yet. Check the ledger's "enforced by" against the test file: the assertion exists, it sits in the existing test when one performs the steps, and the report does not carry the test as a follow-up. A verdict held back for a pending decision is a finding: the lines leave now and the question goes to the handoff. The exception is a root-cause candidate too big for the pass, which stays as it is; an assertion added to pin its quick fix (a sleep sits between two calls, a function does not normalize) is a finding.

**"It is a decision table" is the claim to distrust next.** Count before agreeing: rows, rows with a gloss after the outcome, rows whose condition and outcome both sit in the body below. Glossed rows make it prose. A full body-match makes it the body restated, however clean the rows are. Both counts go in the ledger next to the verdict, and a table kept without them was kept on shape. For each row the author counted as unmatched, check that the ledger names the schema, config, or other function that carries it; a row called "partially shown" or "reached by an early return" is matched, and a count loosened that way is a finding.

**Do not record why you kept something.** A note explaining that a comment was left long, or which fact forced it, is a comment about the comment. It belongs in the review conversation, not in the file — and not in a `KEPT.md` either.

**Skip test files by default.** A sweep leaves existing test-file comments alone; they are the home of a test's history. Say that you skipped them. Review them only when the user explicitly asks, and then under the relaxed test-file rules in `SKILL.md`: session-scoped identifiers and restatements go, length and history stay.

**Do not touch comments outside the change you are making.** The rule against improving adjacent code applies to comments. The inventory in `SKILL.md` lists only the comments in scope, so it never widens the change; a comment outside it that relies on the same rule as one of your candidates is named in that candidate's entry and left as it is. A cleanup that rewrites a hundred comments nobody asked about buries the change reviewers came to read. If the codebase needs a sweep, make it its own change and say so.

**Verify mechanically, not by reading the report.** If you delegate this work, check the result: that no functional directive was removed (`//nolint`, `//go:build`, `//go:generate`, pragma comments — these are *code*), that no non-comment line changed, and that generated files were regenerated rather than hand-edited.

## Verify what the comment claims

A comment can be confidently, fluently wrong. Before you write or keep one that names something, confirm the something exists:

- **An identifier** — a function, method, type, constant, table, index, env var. Grep for it. A comment naming a method that was renamed, or never existed, is worse than silence: the reader trusts it and goes looking.
- **A file or document path** — does it still resolve?
- **A test** — a comment saying "pinned by TestFoo" is an assertion about the suite. If `TestFoo` is gone, the comment now promises a guarantee nobody has.
- **A numeric claim** — "the ceiling is four attempts" is checkable. Check it. And if the number is a tally of things elsewhere rather than a value in this code, it fails tenet 6 regardless of whether it is currently right.

This is not paranoia; it is the failure mode long comments have. Nobody reads twenty lines closely enough to notice that one names a function that does not exist. Length and inaccuracy are the same problem wearing two hats.

Then count the names. Each identifier a comment carries is one rename away from falsifying it, and nothing checks. Tenet 7 keeps the lock a caller must hold, the neighbour a comment differs from, and things in other files; a comment naming four fields and helpers from its own body is a summary of the body and gets rewritten in words or cut.

## Fix the code before you comment it

A comment is the second-best tool for making code clear. Reach for the first one — a name, a smaller function, a constant — before writing prose.

- **A comment does not excuse unclear code.** `// n is the retry count` above `n := 3` is a request to rename `n` to `retryCount`. `// convert to cents` above `x * 100` is a request for a `toCents` helper or a named constant. If the comment names what the code should have been called, rename instead.
- **If you cannot write a clear comment, the code is the problem.** When you cannot say in two lines why a block exists or what it guarantees, that is not a reason to write ten lines — it is a sign the block needs splitting, renaming, or rethinking. Fix that, then see whether a comment is still needed.
- **A cryptic comment is worse than none.** "Magic, do not touch", "you are not expected to understand this", a bare `// XXX` — these announce confusion without dispelling it. Either state the actual invariant or delete the note.

Two comment kinds the article-style advice gets right and this skill endorses, with the conventions that keep them from rotting:

- **Copied code links its source.** Code lifted from a Stack Overflow answer, a blog post, or another repository carries a one-line comment with the URL. Readers can reach the original context, licence, and later corrections; you cannot reproduce those in prose.
- **Incomplete work is marked, not implied.** A known gap gets a `TODO` in the form the project already uses (grep for `TODO` / `FIXME` first — some repos require a tracker link, some an owner). State *what* is missing in the present tense: `// TODO: handle 429 by honouring Retry-After`, never `// TODO: fix later` or `// TODO from review`.

**Bug fixes and tenet 2, reconciled.** Conventional advice says "add a comment when you fix a bug". This skill says the same thing narrowly: comment the *workaround* for a defect outside the project — the external defect, its link, and its exit condition — because that is a standing constraint. A fix whose cause is in the project's own code gets no comment defending it: the real fix, or a root-cause candidate in the final message. Do not comment the *incident*: what broke, who found it, what you tried. The regression itself is pinned by a test of what a caller sees, after the removal test; a root-cause candidate too big for the pass gets no test that pins its quick fix.

**The test behind an editor-addressed comment is written in the comment pass.** It tests what a caller sees, never how a quick fix works, and a too-big root-cause candidate gets none. It is the verdict, not a separate task, so "the task was the comment review" does not defer it. Add the assertion to the test that already performs the setup and the call; write a new test function only when no existing test on that function does, and say so with the step count. The reasoning the comment carried goes above the assertion, where test files allow length.

