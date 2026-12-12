# Question Format — how a decision is put to the user

A question to the user is a decision only they can make, written so they can make it away from the code, in one reading. The user did not see the files you read or the reports your subagents sent.

## Before a question is written

Drop a candidate question when a fact answers it, when trying it answers it, when the user already decided it in any earlier message (quote their words in the record), or when only one option works. For one that survives:

- **Check every fact in it now**, in the source.
- **Work out how real a problem is** before you weigh fixes, from the code, the config, and the installed docs, not the worst case: what has to be true for it to happen, and who can make it happen (anyone, only someone signed in, only staff, or nobody, because a dependency must misbehave by itself). Ordinary use, or anyone at will, is a different thing from a rare stall, a rare coincidence of timing, or a trusted person working against their own interest. Count it where you can, in the data, the logs, or the code's limits: the situation says what triggers it, who can reach it, and how likely that is, with a number from the real system ("the largest list so far has 128 wallets; this matters above 5,000") or "I have not seen this happen". When a count of affected customers or rows would decide it, get it before you ask, or offer "get the count first" as an alternative when you lack the access. A problem that needs an unlikely chain of events says "could", not "does", in its heading. One the code or the platform already prevents is dropped, with one line on what prevents it.
- **Compare at least two fixes** and recommend the most correct, not the first that works or the cheapest; for an unlikely problem, the weighing below decides instead. One candidate is always fixing the problem where it starts, not where it shows; a quicker fix wins only on evidence (code read, a probe run) that it removes the trigger and does not only narrow it. When the product already solves the same problem somewhere else, read that code and consider its way; when you do not recommend it, the situation says in one clause why this case is different.
- **For an unlikely problem, and only then, weigh the fix against one cheap way.** Look first at what the caller gets today when it fails, in the code or by trying it. When that failure already ends, the caller sees it, and the caller can recover (try again, or a clear next step), the cheap way is to leave it as it is, at no cost; "leave it" with nobody having checked that is a warning sign. When it does not (it hangs, nobody sees it, or the caller has no way to recover), the cheap way is the smallest error handling that makes it end, show, and say what to do next. Never "leave it" and "handle it as an error" side by side, and never a third "leave it for now" line. Weigh the code and moving parts the fix adds against what the failure costs the caller on the rare day, and lean toward the simpler system; a smaller fix, another place to handle it, or a way to make the problem impossible may beat both. A problem ordinary use hits is fixed. Rarity never excuses lost or corrupted data, a security or access gap, or a wrong result with no error: recommend the real fix, and say how rare it is.
- **A question near an earlier decision of the user's** quotes their words and says in one clause why it is a different question; when you cannot say why, it is the same question: drop it.
- **Name what the ways to go differ in.** When it is something a person looks at (a screen or its layout, where a thing sits, a chart, a colour, a flow clearer drawn), the question gets a page beside it and is asked in full only once the page is ready, as the *Questions* section of `SKILL.md` sets. How short the options are to say does not decide it.
- **Check that your recommendation works:** what it names exists in the installed version and fits where you say. A part you could not check ends the recommendation with `Not verified: <what>, because <why>.`

**A question dropped because the user already decided it is told to them, never dropped in silence.** The last message of the turn carries one short paragraph for each: `**Not asking: <the question, as one plain sentence>.**`, then `You already decided this:` with their words quoted, then one sentence that starts with "So" and says what you will do. After the last one comes one line: `If any of these should go another way, say so and I will ask it properly.` When the user then says otherwise, their word now is the decision. A decision of your own in the record closes a question only when it is technical: it changes nothing a user, an operator, or a consumer gets, and code alone can undo it. One that changes how the product works is the user's: ask it, and say, right after the origin sentence and any "Waits on ...", that you chose it earlier without asking.

## What this work added is fixed, not asked

Before a question about a file or a behaviour is written, find out from git, never from memory, whether each line the fix would change or remove is in this work's draft. The leading branch is the branch this work will merge into, named in the record. The draft is what the commits `git log --oneline <leading branch>..HEAD` lists added, plus uncommitted changes, whoever wrote them and whether or not you remember them. A listed commit whose changes the leading branch already holds, as after a squash merge or a cherry-pick, is not draft; when in doubt, the check below decides. The draft is unreleased, so it never needs an alias, a fallback, a migration, or a deprecation note. Only when the record's `Branch:` and `Leading branch:` lines hold the same name, use the record's starting commit in place of the leading branch below; `main` with `origin/main` is an ordinary leading branch. For each line:

- `git grep -nF -e '<the line>' <leading branch>` prints every place the line already is on the leading branch; nothing printed means it is not there.
- `git log --oneline -S'<the line>' <leading branch>..HEAD` prints the commit on this branch that added it.
- The line is new only when the first prints nothing and the second prints a commit. A line the first prints was already there, even inside a file this branch created or edited. With both empty, `git status --short -- <path>` decides: when it lists the file, the line is uncommitted or untracked, and it is new only if the record shows this session wrote it; when it prints nothing, the line is older than the branch (the leading branch had it and later dropped it) and counts as already there.

When every line the fix touches is new, the problem is one ordinary use hits, and the fix keeps the outcome the user agreed to, it is not a question. How to meet an unlikely problem is asked even when this branch added the code, because whether a fix is worth its cost is the user's to weigh. Examples of what is not a question: a template whose content is wrong, a message with the wrong wording, a check the work added that nothing can trip. Fix only what is wrong and what the fix leaves behind, never a wider pass. Make it as any other edit is made: one with no logic yourself, one with logic through a fixer. Keep the rest of the work moving, and record it like any decision, with one line in the last message: what changed, that this branch added it, that what the user agreed on is unchanged, and how to reverse it. Measure against the leading branch, never memory: undoing or trimming the work's own addition is yours to decide while the agreed outcome still holds, except that how to meet an unlikely problem is asked first, and trimming follows the answer. An instruction file (`CLAUDE.md`, `AGENTS.md`, rules) is edited without asking when the edit passes the bar in `SKILL.md`, *Harness files*; any other harness file (settings, hooks, permissions, installed skills) is the exception: every edit to one waits for the user's yes to the exact text, whoever added it. Ask when the goal needs a change to behaviour that the leading branch has, a change to the agreed outcome, an edit to such a harness file, or how to meet an unlikely problem; then **The situation.** opens with where the thing comes from, as its own short sentence: "This is on `origin/main` today." (the leading branch, by name) or "This branch added it.", followed, when they apply, by "Waits on ..." and then by the sentence saying you chose it earlier without asking.

## The full form

```markdown
### Question <N> of <M> — <the claim, as one plain sentence>

**The situation.** <For code, where it comes from, as its own short sentence, then "Waits on ..." when it applies, then the sentence that you chose it earlier without asking when you did. Then what exists, what is unsettled, and why the code cannot settle it, in two or three sentences.>

**The flow.**

1. <What a named person does first: a customer, an operator, a developer who uses this.>
2. <The next step.>
3. <The consequence they would notice.>

**The fix.** <The one path you recommend, and why. One to three sentences.>

**What changes.** <One sentence: where it is, what it does today, what it does after the fix.>

**Cost.** <What the fix costs or risks, as a size in units, or `None`.>

**Your call:** <the question, in a few words>

- <The fix (recommended): its consequence, on one line>
- <The strongest alternative: its consequence, on one line>
```

- **All five bold labels, in this order**, then *Your call* with two to four alternatives, or `accept?` with none. A line offering an arena (`SKILL.md`, *Questions*) comes after them: it picks no design, so it does not count toward the four alternatives. When the fix is the cheap way for an unlikely problem, *Your call* offers it (recommended) and the real fix with what it costs, the cost says what the caller sees on the rare day, and a one-word "yes", "ok", or "accept" takes the recommended way, as does "leave it as it is" when the recommended way is to leave it. A problem ordinary use hits gets no "leave it" or "let it fail" line. `M` counts the questions answered so far plus those open.
- **What changes is one sentence:** where, by the name the user sees, what it does today, and what it does after the fix ("On the wallet list page, a wallet on three contracts shows as three rows today; after the fix it shows as one row"). When the fix touches only part of the product, say which part and one part it does not touch. When the recommendation is to leave the thing as it is, it reads `Nothing changes: <what the caller keeps seeing on the rare day>.`
- **Cost gives a size in units:** lines, files, minutes of downtime, rows touched. "A migration" alone is not a size.
- **At most 200 words** from the heading to the end of the cost. Count them.
- **Plain words.** A file, function, flag, or internal term appears only when the same sentence says what it is. So does a name the user has not typed: one you coined, one from the plan, a ticket, or a subagent's report, a pull request's title, a label you propose for the screen (with what it tells the customer). Never "the plan says" or "the steps above" in place of the content. A claim about the business (what is urgent, what a customer expects, what a vendor's plan includes) says where you read it, or that it is a guess. Name what is on screen by its label and its page. Use one concrete example.
- **The flow follows a person**, never a lock, a queue, or a table: three to five steps of one line each, or one or two when that is the whole story.
- **One decision per question**, and never through the harness's multiple-choice question tool, except to pause an active goal (`SKILL.md`, *The last message*). A list of items with "name the ones to change" is several decisions: ask each.
- **A changed goal** is asked the same way, in neutral words: the situation says what the user asked for and what was learned since.

## The short form

A decision takes three lines instead whenever every one of these holds; read the draft once against them, and write nothing down. One that fails a check takes the full form.

1. Someone who has read nothing else in the conversation could answer it.
2. Every term in it is one the user has used, or is explained in the same sentence.
3. Nothing in it points at an earlier message or at something only you saw.
4. There are exactly two ways to go, and each line says what a person would notice. A line offering an arena is not a way to go and is not counted.
5. The user can decide without knowing how the thing happens step by step.

```markdown
### Question <N> of <M> — <the claim, as one plain sentence>

<The context line, two sentences at most: what the thing is and where a person meets it, and why it is asked now, including, for a question about code or behaviour, whether it is new on this branch or was already there; a question about a changed goal or a preference says why it is asked now and leaves that out.>

**The trade-off.** <What the way you recommend gains and what it costs, in one sentence.>

**Your call:** <the question, in a few words>

- <The way you recommend (recommended): what a person would notice>
- <The other way: what a person would notice>
```

A question about an unlikely problem still says, in its context line, what triggers it, who can reach it, and how likely that is. At most 60 words come before *Your call*. Never use it once the user has said a question was unclear or asked to be asked again. When the reply asks for context or more detail, ask that question again in the full form at once.

## Where it goes

- **One question asked in full per message** (the full form or the short form), at the end of the last message above the goal line when there is one, under *Pending for you*. With it open the message is mostly the question: **Done** and **Next** shrink to one line each, while each decision made this turn (one line with its reversal), anything unverified or failing, and the question never shrink away.
- **Every appearance of a question can be answered by someone who has read nothing else in the conversation.** An open question is in every last message until the user answers it, whole or as a name. Whole is the context line (two sentences at most: what the thing is and where a person meets it, and why it is asked now, including, for a question about code or behaviour, whether it is new on this branch or was already there) with the options. A name is one line with no options ("Still with you: what a new contract copies"). The option block never appears alone.
- **An open question blocks only the work that depends on it.**
- Asking whether to continue, or whether to start building, is not a question in this format. It is one plain line, with no number, no recap, and no options.

## After the answer

- **Speak first.** Before any tool call, say back in one sentence what the answer means for the product.
- **Give your take** when the user chose something other than your recommendation. Check a concern in the source or with a proof of concept before you raise it, raise it once, and when the user keeps their answer it is decided.
- **Only a direct answer closes a question:** accept, reject, or a different direction, in words that leave no doubt. After a vague reply, say what you could not tell and ask it again whole. Never answer your own question, and never treat silence as a yes.
- **A reply that asks something back or says your question back** ("so you are saying X?") is answered in prose, with `Yes` or `No` as the first word when it says the question back, and ends with one sentence that names the decision still open. The options appear again only when the user asks for them or they have changed.
- **A reply that says the question was not understood** gets one sentence on what the unclear thing is, then the question again in the full form with that thing written as what it does; never the same text twice.
