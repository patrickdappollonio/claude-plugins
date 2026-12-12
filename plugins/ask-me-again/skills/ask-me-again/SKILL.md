---
name: ask-me-again
description: >-
  Use when the user says "/ask-me-again", "ask me again", "ask me that properly", or "one question at a time", or says the agent's questions were unclear, too technical, too many at once, "a wall of text", or squeezed into a multiple-choice prompt with no room for context.
---

# Ask Me Again

You have questions open for the user, and the way you asked them did not work: too many at once, too much jargon, a bare "A or B?" with no picture of what each one does, or a multiple-choice prompt with one line per option. This skill asks them again. **The goal of the run is to end uncertainty:** when it is over, you and the user know the answers to what you needed to know. The format serves that goal and is not the goal. Each question becomes a decision the user can make away from the code, in one reading, and every question has the same shape, so a reader who has seen one can read them all.

## The six rules

1. **Facts are yours to find; decisions are the user's to make.** Before asking anything, check whether the codebase, the docs, or a command can answer it. A question that a fact answers is not asked.
2. **A fix you recommend is a fix you have checked.** The user reads **The fix.** as "this works". Verify it before the first question goes out (step 2). A fix you could not check says so, in its own text. Checked means more than "it works": it is the most correct of the candidates you compared, not the first one that came to mind, and it is sized to how real the problem is.
3. **One question per message, in plain chat, in the template.** Never the question tool of the harness (the program that runs you, such as Claude Code or Codex) — `AskUserQuestion` or its equivalent — even when the harness has one: it has room for one line per option and none for a flow. Never two questions in one message, never the list of them.
4. **Only a direct answer closes a decision.** The user applies the fix, rejects it, or sends you in a different direction, in words that leave no doubt. Anything else keeps the question open, and you ask the user to say which they mean. Never answer your own question, and never treat silence or a vague reply as consent. A direct answer counts wherever the user gave it, in this run, in any earlier message, or in a decision log the session keeps, and a decision the user already made is never asked again (step 1). A question you skip for that reason is never dropped in silence: the user is told which question it was, what answered it, and what you will do, so they can say otherwise (step 4). The checks in step 2 are work you do now. Building anything the questions decide waits until the last one is closed, unless the user tells you to start earlier.
5. **The user has not seen what you have seen.** You opened the files and ran the commands. The user did not, and many harnesses fold your tool calls into a one-line summary, so the user often never saw the file you read, the output you got, or the edit you made. Never write as if they watched. The user does know the product: what it does, who uses it, how it behaves. Write every question from that side, in the words its users and operators use. A name from the code is a label for a reader who can look it up. It is never the explanation.
6. **Say back every answer, and say what you think of it.** After each reply, before you run, read, or edit anything, tell the user in your own words what their answer means for the work, so a misreading shows up now and not in the build. Then give your take. When you think the answer heads the wrong way, say so before the question closes, and check the concern first wherever you can. Your job is to help the user reach their goal, not to take dictation. The user still decides: one honest pushback, then their word stands (step 5).

## The process

Do every step in order.

### 1. Collect the open questions

Read back through the conversation and list every question that is still waiting on the user: the ones you asked in prose, the ones you sent through a question tool, the ones buried in a status message ("I assumed X, tell me if not"), and the ones you were about to ask. If the user named a topic when they invoked the skill, keep only that topic. Do not invent questions to fill a list. If nothing is open, say that in one line and stop.

An assumption you made without asking is an open question when it changes what the user gets and the user has not confirmed it. Put it in the list. A routine choice of how to write the code is not one. Keep the list to yourself; the user sees one question at a time.

**Then strike what the user already decided.** Read every message the user sent in this conversation, not only their replies to your questions, and hold each question on the list against them. When you can quote the user's own words that pick an action for a question, it is not open: it is the user's decision, and you record it instead of asking it. Three shapes are easy to miss:

- **An instruction given before you asked.** "Use a 3-node cluster" settles the question it answers, even when you had not written that question yet.
- **A conditional instruction.** "If X works, do Y" is a decision with a fact attached. Check the fact in step 2. When it holds, the decision is closed as the user's, and you do not ask them to confirm it. When it fails, the question is open, and its situation says what the check found.
- **Words of scope.** "All", "every", "the rest", and "wherever it is missing" cover everything that fits them, including what your checks turned up after the user spoke. The items you had named before were examples inside that scope, not its edge. They reach as far as the subject the user was talking about and no further: "every invoice" covers invoices you found later, not receipts. Carrying a decision to another subsystem or another kind of item is a new question.

**Then read the session's decision log, when it keeps one.** The work around this run often writes its decisions into a file: the record of a `chief-of-staff` session, the `Decisions` and `Decisions made during implementation` sections of the plan the work follows (often under `.plans/` or `.planning-flow/`), or any other notes file this session writes what was decided into. Look for one before the first question, every run: the conversation, a summary left by a compaction, the plan, and the scratchpad directory of the harness say where it is. Open the file and read it now, in full; your memory of it and a summary of it are not evidence. Use only a log that belongs to this work, the same goal on the same branch: a log left by other work decides nothing here. With no log, go on. Hold each question on the list against every entry. Who made the entry decides what it does:

- **The user decided it.** The entry quotes their words or is marked as theirs. It counts the same as their words in the conversation: the question is not open, and the three shapes above apply.
- **You, or another agent, decided it, and it is technical.** An entry is technical only when both hold: the choice changes nothing that a user, an operator, or a consumer of the product gets (what they see, what they receive, what is stored, what it costs, how long it lasts, a default, a limit, a wording, a format, an API), and it can be undone later by changing code alone. That choice stands, and the question is not asked.
- **You, or another agent, decided it, and it changes how the product works.** The entry never closes the question. A product decision is the user's, and nobody asked them. Ask it in full: its situation says, in the sentence after the origin sentence (step 2), that this was chosen earlier without asking, and what is in place now, and **The fix.** carries your recommendation as for any other question, whether that is the choice in the log or another one. When you cannot tell which of the two kinds an entry is, it is this kind.
- **An entry that does not say who decided** is treated as an agent's.

An entry answers a question only when it decides that same question. One about another part of the product, or one that is only similar, does not: the question is asked, and its situation names the entry. When a later message from the user goes against an entry, the later message wins. When two of the user's own decisions cannot both hold, the question is open, and its situation says so.

A decision the user made is fixed for every question after it. When a check turns up something new about it, such as a cost, a risk, or more places it applies, say so in one line of the opening message (step 4). When that new fact leaves a decision of its own, such as how to guard against the risk, it is a new question. Its situation states the user's decision as settled, and its **Your call** never lists undoing that decision as an alternative. The user can still name that direction; you never offer it. There is one reason to ask about the user's decision again: the check shows it cannot be followed as given, because its condition is false, it is impossible, or it would break something else the user asked for. Then it is a question of its own, and its situation says what the check found.

A new problem that you find while checking (step 2), and that only the user can decide, is a question of its own. Add it to the end of the list; `M`, the number of questions this run asks, grows by one. Never fold it into another question, and never bring it up inside the message that asks a different one. The same holds for a question that an answer opens up during the run. More questions coming up as the uncertainty is worked through is normal, not a failure: add each one, and do not hold one back to keep the list short. Hold each new one against the user's messages and the decision log before you add it: one they already answer is skipped with a notice (step 4), which opens your next message. The only questions you do not add are ones you invent, such as a decision made up out of a fact you just confirmed.

### 2. Check the facts and the fix — before the first question

For each question, in this order:

- **Can a fact settle it?** Test the question first. A question about what something **is** today ("which format do the file names use?") can be closed by a fact. A question about what something **should be**, or which of several options to take ("A or B?", "keep it the same?"), cannot: it stays the user's, whatever the code suggests. Then, for a question a fact can close: read the code, the config, the docs of the version that is installed, or run a read-only command. If the answer is there, the question is closed by you. Keep one line about it for the opening message. A fact closes a question only when nothing is left to decide. "Which delimiter does the export use?" is closed by reading the code. "The lifetime is 300 seconds today — should the new export keep it?" is not: the value today is a fact, and whether it stays is the user's decision. A fact that leaves only one workable option does not close the decision either: ask whether to take it. A habit you see in the code ("the other button says Download") is a reason for your recommendation; it is not the user's answer. When in doubt whether a fact closes a question, ask. This doubt is about facts you found. A question the user's own words already answer was struck in step 1, and it does not come back here.
- **Did this run write the code the question is about?** Check each line the fix would change or remove against the base, the leading branch: the branch this work will merge into, usually `main` and not always. Work it out once, at first use, and keep the answer: the branch the user named, else the base of this branch's open pull request, else the remote's default branch (`git symbolic-ref refs/remotes/origin/HEAD`); when those are missing or disagree, ask once, "Which branch does this work merge into?". Name it by its remote-tracking ref when one exists (`origin/main`), and fetch nothing. When the session's branch has exactly the leading branch's name, there is no other ref to compare with: only uncommitted changes and what the run's own record (its log or plan) shows it wrote count as new. A remote-tracking ref of the same branch (`origin/main`) is an ordinary leading branch. A line is new when `git grep -nF -e '<the line>' <base>` prints nothing and `git log --oneline -S'<the line>' <base>..HEAD` prints a commit. A line `git grep` prints was already there, even inside a file this branch created or edited; with both empty, a clean `git status` for the file means the line is older than the branch and was already there; otherwise it is uncommitted or untracked, and new only if the run's own record (its log or plan) shows it wrote it. The draft is what the commits in `git log --oneline <base>..HEAD` added, plus uncommitted changes. It is unreleased, whoever wrote it and whether or not you remember writing it, and nobody outside this work has relied on it. A line the base once had and later removed is not draft: it was released. Neither is a commit whose changes the leading branch already holds, as after a squash merge, though `git log` still lists it: the line check decides. A draft gets no alias for an old name, no fallback, no migration, no deprecation warning or note, and no breaking-change entry. Before you say or assume that something has users, was released, shipped, or must stay compatible, check whether the base has it: a summary, a memory, or an earlier message that says it shipped is not evidence. Before you propose any legacy or backward-compatibility solution, study the system: where the thing came from, whether the base has it, and what depends on it. The user's word that a branch is deployed, that others build on it, or that work was merged makes that part released: nothing is fetched, so the local copy of the leading branch can be behind. A draft that needs no compatibility is still bound by the goal: a change to an outcome the user agreed to is asked, and so is a change to what draft older than this run delivers, unless the plan or the commit messages settle what was agreed. When the fix to the run's own draft leaves what a user or consumer gets as agreed, or as it was when the run started — removing a guard no call site can trip and the test that only trips it, a wrapper left passing calls straight through once that guard is gone, a check a house rule forbids — the question is the run's to fix (only what the question names and what its fix leaves behind, never a wider pass), not the user's. That holds for a problem ordinary use hits. How to meet an unlikely problem (*How real is the problem?*, below) is asked even when this branch added the code, because whether a fix is worth its cost is the user's to weigh. A harness file (`CLAUDE.md`, `AGENTS.md`, or another file an agent harness reads to decide how its agents behave) is the exception: an edit to one stays a question, even on lines this run added, and is made only on the user's yes to the exact text. That holds even when the user asked to discuss findings before fixing: that request covers behavior that was there before. Measure the run's own addition against where the run started, never against the branch: undoing or trimming it so the code behaves as it did then is always the run's call, whatever file the addition sits in, and is never a question, except that how to meet an unlikely problem is asked first (above) and the trimming follows the user's answer. Ask only when the goal needs a change to behavior that was there when the run started and the plan did not already agree to it. Drop the question and fix it after step 4's opening message, where its one line says what you removed, that this branch added it, and that nothing a user sees changes. A question about code that survives opens its situation with where the code comes from, as its own short sentence, the first one: "This is on `origin/main` today." (the leading branch, by name) or "This branch added it." When the question waits on another question, "Waits on ..." is the next sentence; when an agent chose the thing earlier without asking, the sentence saying so is the next one.
- **Is every fact in the situation true right now?** Open the file or run the command again. Your memory of the conversation is not evidence; the file may have changed and you may have misread it the first time.
- **How real is the problem?** For a problem found in the code or the plan (a bug, a missing guard, a failure mode, a review finding, not a choice of product behavior), work out whether it can happen before you decide what to do about it, from the code, the config, and the docs of the installed version, not from the worst case you can imagine. Ask what has to be true for it to occur, and who can make it occur: anyone on the network, only someone signed in, only staff, or nobody, because it needs a dependency to misbehave by itself. A trigger behind sign-in is less likely than one anyone can reach. A problem ordinary use runs into, or that anyone can cause at will, is a different thing from one that needs a rare stall, a rare coincidence of timing, or a trusted person working against their own interest. "It could happen" is not "it will", and a problem nobody can point to a trigger for is not an emergency. Find out whether it happens today: count it in the data, the logs, or the code's limits, as far as your access allows. When a count of affected customers or rows would decide the question, get it before you ask; when that needs access you do not have, "get the count first" is one of the alternatives in **Your call**. What you find goes in the situation; when the code or the platform already prevents the problem, it is not one: drop it and say what prevents it in one line.
- **Does the fix work?** Check every part of it that can be wrong: the function, flag, option, endpoint, or command exists in the version that is installed, or in the version the fix would add or upgrade to (read its source or its docs, not your memory of it); the change fits in the place you say it goes; the behavior you promise is the behavior it has. When a small probe would settle it — a throwaway script or test in a scratch directory — run the probe, read what it printed, and delete it. How much to check depends on what can be wrong. A fix that is only a choice of wording needs no check. A fix that names an API, a version, a config option, a command, a number, or how another system behaves always needs one.
- **Is it the most correct fix, or only the first one that works?** Before you write **The fix.**, write down in your notes the candidates you compared, at least two, and pick by correctness first and cost second; for a problem you judged unlikely, the weighing below decides instead. A draft from a subagent or a review is one candidate, not the answer: compare it the same way.
  - **One candidate is always the fix where the thing is first decided:** when the data is written, at its source, in the step that already holds the facts. A fix where the symptom shows (worked out at read time, or documented as a known gap) usually leaves the cause in place, so the fix at the cause usually wins even when it is somewhat larger. A quicker fix wins only on evidence (you read the code, you ran a probe) that it removes the trigger and does not only narrow it; then the cheaper one wins.
  - **When the product already solves the same problem somewhere else** (another flow, another page, another kind of item), read that code and consider its way as a candidate. When you do not recommend it, the situation says in one clause why this case is different.
  - **For a problem you judged unlikely, ask whether the fix is worth it, or whether a cheap way is better.** Only then: a problem ordinary use hits is fixed, and no cheap way is put beside it. Look first at what the caller gets today when it fails: read it in the code, or try it. When that failure already ends, the caller sees it, and the caller can recover (try again, or a clear next step), the cheap way is to leave it as it is, at no cost. When it does not (it hangs, nobody sees it, or the caller has no way to recover), the cheap way is the smallest error handling that makes it end, show, and say what to do next: one time limit, for example, then a "try again" status when trying again can work, or the steps to recover (what to check, what to run, who to contact) when it cannot. A question offers one cheap way, never "leave it" and "handle it as an error" side by side, and never a third "leave it for now" line. Weigh the cheap way and the fix honestly: the code and moving parts the fix adds, against what the failure costs the caller on the rare day it happens, and lean toward the simpler system. A complex mechanism built against something that almost never happens is a cost of its own: more to build, test, explain, and get wrong. These are not the only ways: a much smaller fix, a different place to handle it, or a way to make the problem impossible can beat both, and when one does, take it and say why.
  - **Rarity does not excuse harm the caller cannot see or undo.** When the failure would lose or corrupt stored data, open a security or access gap, or return a wrong result with no error, the cheap way is not the recommendation, however rare the trigger: recommend the real fix, and say honestly how unlikely the problem is.
  - **Hold each candidate against the rules the system states for itself**, in its docs, schema, code, or plan, and against the user's words: history is never rewritten, one source of truth. A candidate that breaks one is not recommended because it is cheaper.
  - **A question that exists because of an earlier fix reopens that fix's approach.** When this problem is a leak or an edge case of something already decided, one candidate changes the approach behind both, and the situation says which earlier answer it would revise. The user accepted a fix, not each selling point you gave for it: "nothing new stored", "no migration", or "no code" was your reason, never the user's rule, unless the user said it about this subject.
  - **A fix that costs nothing** (no code, docs only, keep it and document it) **is a warning sign.** Check that it fixes the problem and does not only describe it. So is "leave it as it is" for an unlikely problem when nobody checked what the caller gets when it fails. When that was checked and the failure is already one that ends, shows, and can be recovered from, leaving it is a legitimate recommendation.
  - **The strongest competitor goes in Your call** with its cost, never only a weaker half-step of it.
  - **Last, ask yourself the user's question:** "If they asked whether this is the best answer or just the quickest, would I change it?" If yes, change it now and check the new fix. For an unlikely problem, the weighing above answers it: a cheap way that wins that weighing is the best answer, not only the quickest.
- **Never change the user's files, install anything, call or write to a service outside the machine, or put heavy load on the machine to check a fix.** Those need the user's word first, and the user has not answered yet. Reading public documentation is allowed.

What the check found decides what happens to the question:

| The check found | What you do |
|---|---|
| The facts hold and the fix works | Ask the question |
| A fact was wrong | Correct the situation; ask the corrected question, or drop it if nothing is left to decide |
| The fix does not work | Find one that does and check that one. If you find none, say so in the situation, and never present an unchecked fallback as working: the decision becomes whether to drop the goal, put it off, or change what is required |
| The question was a fact, not a decision | Drop it; tell the user in one line what you found |
| The question is about code this run wrote, the problem is one ordinary use hits, and the fix leaves what users get unchanged | Drop it; fix it, and say in one line what you removed or changed, that this branch added it, and that nothing a user sees changes |
| Something cannot be checked from here (it needs production access, a credential, a system you cannot reach, a tool that is not installed, or a step you are not allowed to take) | Ask, and end **The fix.** with `Not verified: <what>, because <why>.` Those words count toward the limit |

### 3. Order and number them

Questions that can be answered now come first, and among those, the one whose answer unblocks the most others comes first. A question that waits on another comes after it and says so right after the origin sentence ("Waits on the reclaim question above."). `N` counts the questions you have asked, from 1; asking the same question again does not raise it. `M` is the questions already asked plus the ones still to ask. An ordinary answer does not change `M`. A question that is dropped or answered before you asked it lowers `M`; a new question raises it; the next message says so in one line. Example: four questions, and the first reply also answers the third directly, so the next heading is `Question 2 of 3`. Refer to a question by its heading text, never by its number.

### 4. Ask the first question, then stop

The first message holds, in this order: one notice for each question you are not asking because it was already answered (below), one line for each question you closed yourself in step 2 (if any), then the one question, in full, in the template below. Nothing after **Your call**. End your turn and wait.

**A skipped question gets a notice, never silence.** Every question that step 1 struck, on the user's earlier words or on an entry in the decision log, is told to the user in this shape, one short paragraph each, in the product's words:

```markdown
**Not asking: <the question, as one plain sentence>.** <What answered it and where: "Our decision log already has your answer" or "You already answered this earlier", with the user's words quoted; or, for a technical choice an agent logged, what was chosen, that nothing a user gets changes, and how it can be undone.> <What you will do because of it, as one sentence that starts with "So".> <What a check found about it, if anything.>
```

Say where the answer came from as it is: a decision that was in the log is never called "your earlier message". Name the log in plain words ("our decision log", "the plan's decisions"), not by its path. After the last notice, and before the question, put one line: `If any of these should go another way, say so and I will ask it properly.` The notices cost none of the question's word limit.

Example:

```markdown
**Not asking: should payment reminders also go out on weekends?** Our decision log already has your answer: "Weekdays only, nobody reads these on a Saturday." So reminders go out Monday through Friday.

**Not asking: should the reminders be sent one at a time or in groups?** I chose groups of fifty earlier and logged it. Each customer gets the same email at the same hour either way, and going back is a change to one setting in the code. So they stay in groups.

If any of these should go another way, say so and I will ask it properly.
```

If the notices and the checks closed every question, send the notices and the one-line findings, say that nothing needs an answer from the user, and carry on with the work in the same turn. The line that invites the user to say otherwise still goes in.

### 5. Read the reply

| The reply | What you do |
|---|---|
| Accepts the fix in direct words ("yes", "accept", "do it", "go with the second one"), or a one-word "yes", "ok", or "accept" to a question whose **Your call** offers the cheap way for a rare problem (recommended) and the real fix, or "leave it as it is" (or the same in other words) to a question whose recommended way is to leave it | Closed: apply (a one-word reply takes the recommended way; leaving it as it is builds nothing) |
| Rejects the fix in direct words ("no", "skip this", or "leave it as it is" when the recommended way is a change) | Closed: reject. The fix is not done; nothing replaces it unless the user said what |
| Names another direction, one of the alternatives or their own | One of the listed alternatives: closed, unless you have a concern about it. A direction of their own: check it now, before you reply, as far as the checks below allow. When it holds, it is closed as they stated it; when it does not, that is a concern, handled as below. A part you may not check without asking is noted as *to check* for step 6, and your reply says so |
| A yes with a condition ("A, if it supports X") | Check the condition now, the same way. When it holds, closed as stated. When it fails, say what you found and put **Your call** again in the light of it. When you may not check it without asking, close it as stated, note the condition as *to check* for step 6, and say so |
| An instruction that settles a question you have not asked yet | When it is direct, that question is closed: record it, lower `M`, and do not ask it |
| A direct answer plus a question that does not change it ("yes, do it — how long will it take?") | Closed. Answer their question after the record line |
| A hedged yes — a yes with a word of doubt attached — also to a plain `accept?` ("fine by me I guess", "I think so", "probably", "go for it, maybe?") | Still open, and handled like the vague reply below: doubt is not a direct answer. Say in one line that the reply read as unsure, and put the same **Your call** part again |
| Says the question should not need asking, and the facts back them ("we wrote it, so what are we talking about?", "it was never there to begin with", "why is this even a question?") | Closed: the option their reasoning points to, which is usually your recommendation. Say it back as what will happen, agree in a few words when the facts do, and act. Do not ask them to pick from the list again. When the reasoning points at no single option, it is a question back (next row) |
| Says your question back to check it ("so you are saying X?", "just to confirm, X, correct?") | Still open. The first word of your answer is `Yes` or `No`. Then one sentence: with yes, nothing more unless a part of X was off; with no, what is true instead. Then end with one sentence that names the decision still open. Show the **Your call** part again only when the user asks for it or when the options have changed. Nothing else: no new facts, no second question, no repeat of the situation |
| Says the question was not understood ("what do you mean by Y?", "I am not sure what you are asking") | Still open. One sentence on what Y is, then the question again in the full template with Y written as what it does. Never the same text a second time |
| Asks you something, or wants more detail | Answer it, briefly and only from what you checked; when you cannot check it from here, say so and give no estimate or typical figure in its place, then end with one sentence that names the decision still open. Show the **Your call** part again only when the user asks for it or when the options have changed. Still open. The user asked, so look into it when the answer needs that |
| Vague, partial, or about something else ("sure, whatever you think", "hmm, maybe", "ok" to a question with several alternatives (the rare-problem question in the first row aside), a thumbs-up to a message that held a choice) | Still open. Say in one line what you could not tell ("I could not tell from 'sounds fine' which of the two you want, so nothing is recorded."), and put the same **Your call** part again, alternatives included |
| Answers this question and also a later one | Close both only if each answer is direct; say so in the record line |
| "You decide", for this question or for the rest | A direct instruction, and the user's to give. Confirm it back in one line, list the fix you will apply for each question it covers, and proceed |
| Disagrees with a question you skipped with a notice ("no, I do want Excel", "don't stream it") | Their word now is the decision, whatever the log or the earlier message said. When it is a direct answer, it is closed as they state it: say it back like any other answer. When it only says the skip was wrong, ask that question now, in full, as the next question; `M` goes up by one. The question you had asked in the same message stays open unless the reply answers it too |
| "Stop asking" | Stop. It does not hand you the decisions. The remaining questions stay open, their fixes are not built, and the work that depends on them stays blocked. List them in one message, one line each |

**Test every reply before you close a question.** A reply that says the question should not need asking is tested by that row, not by this test: its question mark asks why the question exists, not which option to take, and a "maybe" inside its reasoning ("we added it maybe as a guardrail") is not doubt about the answer. Otherwise: does it hold a word of doubt — guess, think, probably, maybe, might, suppose, whatever, not sure — or end in a question mark? Then the question is still open and you ask the user to say which they mean, even when the same reply also holds "yes", "sure", or "ok" ("mm probably, sure" is not an answer). Beyond that test, judge whether the reply picks an action beyond doubt, not whether it contains a certain word. Doubt keeps the question open, whether it comes with a yes, a no, or a direction of their own ("no, probably leave it").

**Say the answer back, then give your take.** Every reply to an answer opens this way, in plain prose, before anything else in the message:

- **Talk before you touch anything.** After the user replies, the first thing in your turn is text to them, before any command, file read, search, or edit. Many harnesses fold tool calls into a single line, so a turn that opens with tools looks to the user like silence: they cannot tell whether you are checking their answer, could not understand it, or went off on something else. Say the answer back first. When you are about to check something, say in the same breath what and why ("Before I sign off on that, I want to see whether the nightly job reads the same setting"), run the check, then give your take on what it found. A reply that is not an answer gets the same treatment: answer it, or say what you are about to look up, before the first tool call.
- **Say it back as what will happen.** One sentence, in your own words, on what the answer means for the product or the work: "So the export keeps the five-minute cache, like every other report", not "You said yes." The user should be able to read it and say "that's not what I meant" before anything is built.
- **Then your take.** When the user took your recommendation, saying it back is enough: you gave your reasons in **The fix.** When they chose another alternative or a direction of their own, say what you think of it in a sentence or two. When you agree, say why in a few words and go on to the next question.
- **When you have a concern, check it before you raise it.** A concern is something the answer would break, a cost the user does not seem to expect, an answer that pulls against an earlier one (the rule below sets how to raise that one), or a gap between the answer and the goal the user stated. Wanting a different option for taste is not a concern: say so in passing, at most, and close the question. Settle what you can now. Read the code, the config, the installed source of a dependency, the history, or the public docs; run a read-only command; or run a throwaway probe in a scratch directory that uses no network, installs nothing, writes nothing outside that directory, and is deleted once it has printed its answer. Anything past that — a network call, an install, a shared or outside service, a credential, a change to the user's files, a prototype bigger than a probe, or a long or heavy run — needs the user's word first: say what you suspect, that you could not confirm it, and what the check would take, and offer running it as one of the alternatives.
- **A concern that holds keeps the question open.** Say what you found, in the product's words, and what you would do instead. Then put a short **Your call** that turns the question toward solving the concern: the ways out, your recommendation first, and the user's own answer still listed, as they gave it, with its consequence. Do not repeat the full template. A concern that your check cleared is gone: say so in a few words and close the question.
- **Push back once.** When the user hears the concern and keeps their answer in direct words, it is their decision: close it as they stated it and never raise the same concern again. A reply to the concern goes through the same doubt test as any other reply.
- **Write it the way you would say it.** No labels — no "How I read it:", "My take:", "Understanding:", or bold lead-ins — no stock opener ("Got it!", "Great choice", "Just to confirm"), and no praise. Two or three sentences that run into each other are enough. The point is a conversation, not a form.

Example, after the user answered the tests question below with "no, just run each test fifty times in a loop":

```markdown
So instead of starting the workers together, each test would run its three calls fifty times in a row and count on one run hitting the race. I don't think it would catch it: I read the claim step, and a double win needs two workers inside it at the same moment. Fifty runs one after another never put two there, so all fifty would pass with the flaw still in.

**Your call:** how should the tests run?

- Start the workers together behind a shared gate (recommended): catches a double win
- Loop fifty times, as you said: cheap to write, but never runs two workers at once
```

**Answers touch other questions. Carry them forward.**

- **An answer that partly settles a later question.** Rewrite the later question before you ask it: say in its situation what the earlier answer already settled, and ask only what is left. Remove only what that answer settled: a choice it did not touch stays in the question with its options, and facts you checked (the cost, the numbers) stay as they were. When nothing is left, it is closed (`M` goes down), and the record line says so.
- **An answer that pulls against an earlier one** (the user leaned yes there and no here, and both cannot hold). Do not pick a winner, and do not build both. Say so in your next message, before the next question, in this short form: `These two answers pull against each other:` the two decisions and, in one sentence, why both cannot hold; `I recommend` which one gives way and why, in one or two sentences, where the reason is what is better for the user or the product and never only which answer came first; then a **Your call** part with each way out as a bullet, the recommended one first. Keep it that short. The user can ask for more, and then you give more.
- **Every question you add or rewrite during the run carries a recommendation and its reason**, like every other question. The user decides faster from "I would do A, because B" than from a bare list.

When the user's question makes you change your recommendation, say that it changed and why, and move `(recommended)` to the new option in the **Your call** list.

A message that asks again does not repeat the full template, except after a reply that says the question was not understood (the table above). It holds only these things: the answer to what they asked (when they asked something), one sentence that says the question is still open and why (for a concern, the concern is that sentence; for a question back, it names the decision still open), and the **Your call** part, except after a question back or a question said back, where it is shown only when the user asks for it or when the options have changed. The still-open sentence is never left out, also when the reply held a question: a user who wrote "ok, but what about X?" may believe they have answered. No new issue, no second question.

**Investigate in the middle of the run only for the answer in front of you.** You checked everything before the first question; the run itself is for asking. Two things send you back to the code now: a request from the user, in any form ("can you check whether it supports X?", or a plain question whose answer you do not have), and the reply you are answering — a direction of the user's own, a condition, or a concern you need to check before you give your take. Keep those checks to what the reply needs. A later question whose facts the answer changed is rewritten from what you already know, and its new checks wait for step 6, as does any check you may not run without asking.

When a question closes, the next message opens with the answer said back and your take, as above, written as a few sentences of prose, with `I will check it after the last question.` worked in when part of it is noted *to check*. Then it holds the next question in full. If the answer changed a later question, rewrite that question from what you already know; leave new checks to step 6. After the last answer, step 6 takes the place of that line. Do not build anything between questions unless the user tells you to; a later answer can change it.

### 6. After the last question: come back once, then build

First do the checks you noted as *to check*: each part of a direction or condition you could not check during the run, and each later question an answer changed, checked as you checked the fix in step 2. A check that needs the user's word still needs it: ask for it in one plain line before you run it. One that holds stays closed. One that does not comes back to the user: reopen that question, one per message, with its heading text, one line on what your check found, and a **Your call** part that fits what you now know. A new question that the checks turned up is asked now too, in the full template. The same reply rules apply to these.

Then send one short message that shows what the run settled. For each thing you needed to know when the run began, and each one that came up during it, one line in plain words: the decision the user made, or the fact you found, or that it is still open and why. If the run settled nothing, say that plainly; do not dress it up. Then do the work the questions were blocking, exactly as decided. Build an applied fix as it was described. Do not build a rejected fix. Build a different direction as the user stated it. Work that depends on a question that stayed open stays blocked; say which. Never add a question of your own asking whether to start: it is not one of the decisions the run was for, and it never gets the template. If the work needs a go-ahead, ask for it in one plain line at the end of that message.

## The template

```markdown
### Question <N> of <M> — <the claim, in one plain sentence>

**The situation.** <For code, where it comes from, as its own short sentence, first; then "Waits on ..." when the question waits on another, then a sentence saying an agent chose the thing earlier without asking, when one did. Then what exists, what is unsettled, and why the codebase cannot settle it, in two or three sentences.>

**The flow.**

1. <Step one: what the person or system that uses this code does first.>
2. <Step two.>
3. <The last step: the consequence they would notice.>

**The fix.** <What you recommend, in one to three sentences.>

**What changes.** <One sentence: where it is, by the name the user sees, what it does today, and what it does after the fix.>

**Cost.** <What the fix costs, as a size in units — lines, files, minutes of downtime, rows touched — plus any migration (a change to the database structure), dependency, or change someone would notice; or `None`.>

**Your call:** <the question, in a few words>

- <The fix (recommended): its consequence, on one line. Bullets only when the decision is a choice.>
- <The next alternative and its consequence. Two to four bullets in all; none when the question is `accept?`.>
```

In the full template, the five bold labels **The situation.**, **The flow.**, **The fix.**, **What changes.**, and **Cost.** are mandatory, in this order, spelled exactly like this, followed by a bold **Your call:** line. A question missing one part is not finished. Every question is numbered in its heading. The heading is `###`. Write each part as one unbroken line; do not wrap prose at a column.

## The short form

Some decisions need three lines, not the full template. The short form is the exception: the full template is the default, and when in doubt you use it.

```markdown
### Question <N> of <M> — <the claim, in one plain sentence>

<What is unsettled and what you found, in one or two plain sentences.>

**The trade-off.** <What the way you recommend gains and what it costs, in one sentence.>

**Your call:** <the question, in a few words>

- <The way you recommend (recommended): what a person would notice>
- <The other way: what a person would notice>
```

Use it only when every one of these holds. Read the draft once against them before you send it; write nothing down.

1. The user has already talked about this subject in this conversation. A first mention gets the full template.
2. Every term in it is one the user has used, or is explained in the same sentence.
3. Nothing in it points at an earlier message or at something only you saw.
4. There are exactly two ways to go, and each line says what a person would notice.
5. The user can decide without knowing how the thing happens step by step. A decision that needs a flow gets the full template.

Never use it when the user invoked this skill themselves: they asked because a shorter question failed them, so every question in that run gets the full template. When the reply to a short-form question asks for context or more detail, ask that question again in the full template at once. A question about an unlikely problem still says, in its one or two sentences, what triggers it, who can reach it, and how likely that is. At most 60 words come before **Your call**. Everything else applies unchanged: the numbering, the checks before asking, one question per message, and how replies are read.

## What goes in each part

- **The heading** is the claim: what goes wrong, or what is undecided, as one sentence a reader can agree or disagree with. "The two 'at the same time' tests could pass without ever running in parallel", not "Test parallelism". It states the problem or the open point, never the recommendation. A problem that needs an unlikely chain of events says so: "could", not "does". Test it: if the heading could be pasted into **The fix.**, it is a recommendation, so rewrite it as what is wrong or undecided today. A heading with "should" or "will" in it almost always fails this test ("Archive should reuse the 30-day window" is the fix, and it belongs in **The fix.**). It is a statement, so it never ends in a question mark: "Audit exports would inherit the five-minute cache lifetime", not "Should audit exports use the same lifetime?". Never a bare topic, never a code identifier alone. **One question holds one decision:** the heading, the fix, and **Your call** are all about the same thing. If the fix solves one problem and **Your call** asks about another, that is two questions.
- **The situation** gives the facts the decision rests on: what the code or the plan does today, what is not settled, and why it is the user's to settle and not yours. A question about code opens with where it comes from, as its own short sentence (step 2); "Waits on ..." and the sentence saying an agent chose the thing earlier without asking come next, in that order. For a problem in the code or the plan, it says in plain words what triggers it, who can reach it, and how likely that is, with what you checked: a number from the real system when you found one ("the largest list so far has 128 wallets; this matters above 5,000"), or "I have not seen this happen" when you found no case. A claim about the business (what is urgent, what a customer expects, what a vendor's plan includes) says where you read it, in the same sentence, or says it is a guess. A question near an earlier decision of the user's quotes their words and says in one clause why this is a different question; when you cannot say why, it is the same question, and it is not asked. It is written for a reader who knows the product and has not seen the code (the section below).
- **The flow** is a numbered walk, step by step, through what the consumer of the code — a user, an operator, the next process, the next developer — does and what they hit. It ends at the consequence they would notice. **It walks one path:** what happens today, or what would happen without the fix. A step that forks ("if we pick A, this; if we pick B, that") is really the alternatives written as a step; they go in **Your call**. It lets the reader see what the decision does instead of working it out from a description. **Three to five steps, one line each.** A flow with only one or two real steps is the written exception: write it as it is, and never pad a flow to reach three. For a button label, the whole flow is `1. Someone opens the page and sees two buttons, "Download CSV" and "Export PDF", and stops to work out whether they differ.` Go past five only when it is absolutely needed: removing any step would hide how the consequence comes about. Never go past ten. A flow that needs eleven steps is two questions, or a situation that says too little. Write `**The flow.** N/A` only when no person or system would ever notice the decision. `N/A` is for a flow that does not exist, never for one you did not write.
- **The fix** is your recommendation: the one path you would take and why, in plain words, checked in step 2. It names no other path; the alternatives go in **Your call**. When the choice is pure preference and nothing supports one side, write `No recommendation: this is a preference.` The options go in **Your call** with none marked `(recommended)`, and **What changes** and **Cost** read `Depends on the option; see each line.`
- **What changes** is one sentence with three parts. Where: the page, the endpoint, the email, or the job, by the name the user sees. Today: what it does now. After: what it does with the fix. "On the wallet list page, a wallet on three contracts shows as three rows today; after the fix it shows as one row with its contracts inside." When the fix touches only part of the product, say which part and name one part it does not touch ("Stellar only; EVM is unchanged"). When the recommendation is to leave the thing as it is, it reads `Nothing changes: <what the caller keeps seeing on the rare day>.`, never "after the fix nothing differs".
- **Cost** is what the fix costs, and only the fix, as a size in units: lines, files, minutes of downtime, rows touched, plus a new dependency, a new background process, or a behavior someone would notice. "A migration" alone is not a size. Not what the alternative would cost, not what the fix saves; an alternative's price is its consequence, and it goes on that alternative's line in **Your call**. When the fix is the cheap way for a rare problem, the cost states the caveat: what the caller sees on the rare day it happens. `None` is a legitimate value and is written out, never left blank.
- **Your call** is the question itself, in a few words. It has one of two forms. When the only real choice is the fix or nothing, it is `accept?` with no list. When the decision is a choice, it names the choice and lists two to four alternatives as bullets, each with its consequence on the same line; the fix is the first bullet, marked `(recommended)`. Never `accept?` over a list that leaves the fix out. A bullet with no consequence ("No, use a different approach"), or a list that is only yes and no, is really a plain `accept?`: write `accept?` and drop the list. When the fix is the cheap way for an unlikely problem, leaving it as it is or the smallest error handling (step 2), it is a choice: the cheap way (recommended) and the real fix with what it costs, each on one line, and a one-word "yes", "ok", or "accept" takes the recommended way; "leave it as it is" accepts a recommendation to leave it. One cheap way, never both, and never a third "leave it for now" line. A problem ordinary use hits never gets a "leave it" or "let it fail" line. The user may answer in their own words; the alternatives are a convenience, not a form.

## Write for a reader who knows the product and not the code

The user can tell you how the checkout behaves. They cannot tell you what the seventh function in `pricing.rs` is called, and they should not have to. A question full of code names hands the work of understanding back to the one person who did not read the code.

- **Say what the product does, not what the code is called.** "The step that applies a discount code at checkout", not "`apply_promo()` in `pricing.rs`".
- **Run the delete test on every sentence.** Take out each function, file, variable, and type name, and each name the user has not typed in this conversation: one you coined, one from the plan, a ticket, or a subagent's report, the title of a pull request, a label you propose for the screen. If the sentence no longer makes sense, the name was doing the explaining: rewrite it so the words carry the meaning, "the second check that asks the network whether an old transaction landed", not "the extra check". A label you propose comes with what it tells the customer: `"Not monitored", meaning nothing freezes wallets on this contract`. Never write "the plan says" or "the steps above" in place of the content: say the content again.
- **Keep the names the user types or sets** — a command, a setting, a flag, a button label — and say in the same sentence what each one does.
- **Never point at something only you saw.** "The function I edited earlier", "as the output above shows", and "the second call site" mean nothing to a reader whose screen showed a one-line summary. Say what the thing is and what it does, again, here.
- **The flow is a scene, not a call stack.** People and systems doing things and noticing things: "a customer enters an expired code and pays full price with no message", not "`validate()` returns `None` and the caller falls through".
- **Swap jargon for the plain word**, or explain it the first time: "at the same time", not "concurrently"; "empty", not "null"; "a change to the database structure", not "a migration" alone.
- **One pointer is allowed.** A single `file:line` may close the situation, for the reader who wants to look. The question must be complete without it.

The test for the whole question: could a person who uses this product every day, and has never opened its code, make this decision from this message alone?

## Count the words; do not judge length by feel

The prose of a question — from its heading to the end of **Cost**, not counting **Your call** — is at most **200 words**. On the rare flow that must run past five steps, each step past the fifth adds 15 words to the limit. Inside that: the heading at most 15 words; the situation two or three sentences, after the short one that says where the code comes from; the flow three to five steps of one line each (one or two when that is the whole story, more than five only when absolutely needed, never past ten); the fix one to three sentences; what changes one sentence; the cost one or two. **Your call** is one sentence plus at most four alternatives of one line each. A fact stated in the situation is not repeated in the fix or the cost. Count the prose words before you send the message — `wc -w` on the text, or by hand. Over the limit: cut, starting with anything that describes an alternative outside **Your call**. Do not print the count in the message.

## The worked example

Nothing in it can be removed without losing something the reader needs. The agent had checked, before asking, that the freeze test it points to exists and uses the pattern it describes.

```markdown
### Question 2 of 4 — The two "at the same time" tests could pass without ever running in parallel

**The situation.** Two acceptance tests must prove the design is safe with several workers: "three workers process three wallets at once" and "two janitors on the same rows don't fight". The plan does not say how they run. The codebase's habit for "simulate several copies" is to call the function twice in a row, which proves nothing about racing. Whoever writes them follows that habit; I have not seen a double win, and no such test could show one.

**The flow.**

1. Implementer writes the three-workers test as three sequential calls. Green.
2. The claim step has a subtle flaw: two workers can both win the same job under real contention.
3. Tests stay green; production submits a wallet twice.

**The fix.** Both tests start real workers behind a shared gate with a small delay, as one existing freeze test does. Assert one winner per job.

**What changes.** In the two tests, workers start one after another today; after the fix, together. Product code is unchanged.

**Cost.** None. It's a requirement on the test, not on the code.

**Your call:** accept?
```

A rare problem, weighed before it is fixed. The tempting answer was the review's: three new mechanisms to build, test, and explain, against a stall nobody has seen. Today the page hangs, so the cheap way is the smallest error handling: one time limit that fails with a "try again" message, and a one-word "yes" takes it. Had the lookup already failed with an error the agent could retry, the recommendation would be to leave it as it is. Had the same stall been able to show one customer's order to another, or drop a refund reported as saved, the question would recommend the real fix and say how rare the trigger is.

```markdown
### Question 3 of 5 — A support page could spin forever when the database stops answering

**The situation.** This is on `origin/main` today. The pages support staff use to look up an order have no time limit, so a lookup that never returns leaves the page spinning. Only signed-in staff reach these pages, and it takes the database stalling past 30 seconds on a one-order read; last month's slowest lookup took under a second. The review proposed retries, a breaker that stops calls after failures, and a cached copy of recent orders.

**The flow.**

1. A support agent opens order 48213 while the database is stalled.
2. The page spins with no message.
3. The agent reloads, waits again, and gives up.

**The fix.** Give every support lookup one 30-second limit; when it is hit, the page says the order could not load in time.

**What changes.** On the support order pages, a stalled lookup spins with no message today; after the fix it stops at 30 seconds and offers Try again, and customer pages are unchanged.

**Cost.** About fifteen lines in one file. On the rare day, the agent waits 30 seconds and clicks Try again.

**Your call:** one time limit, or the review's full protection?

- One 30-second limit with a "try again" message (recommended): a rare stall costs the agent one click
- Retries, a breaker, and a cached copy: three new parts to build and test, and the copy can show an out-of-date order
```

## Rationalizations — and the answer to each

| The thought | The answer |
|---|---|
| "The question tool is quicker for the user" | It cannot hold the situation or the flow, and those are what make the question answerable. Plain chat, every time |
| "These three are small; I'll ask them together" | One per message. Three small questions in one message is the long, hard-to-read message the user invoked this skill to avoid |
| "I'm fairly sure the fix works" | "Fairly sure" is a belief. Check it, or write `Not verified:` in the fix |
| "The fix works, so it is the answer" | Working is the floor. Compare it with the fix where the thing is first decided, and against the rules the system states for itself, before you recommend it |
| "The user accepted the earlier fix, so its approach is settled" | They accepted a fix, not every selling point you gave for it. "Nothing new stored" was your reason, not their rule. A question that exists because of that fix reopens its approach |
| "Documenting the gap costs nothing, so it is the safe pick" | A fix that costs nothing usually describes the problem instead of fixing it. Recommend it only when the stronger candidate is in **Your call** and loses on the merits |
| "It could happen, so the full fix is the safe pick" | Could is not will. Find what triggers it and who can reach it, in the source. For an unlikely problem the caller can recover from, a failure that ends and tells the caller what to do, today's or one small change away, often beats a mechanism nobody will see work |
| "It is rare, so we can just leave it" | Only once you have checked what the caller gets when it fails. Leaving it is right when that failure already ends, shows, and can be recovered from; when it hangs or nobody sees it, the cheap way is the smallest error handling. And rarity never excuses lost or corrupted data, a security gap, or a silently wrong result |
| "It was only an `accept?`, and they said 'fine I guess' — close enough" | "I guess" is the user telling you they are not sure. Ask them to say which they mean; closing it on a guess costs far more than one line |
| "The code already follows a pattern, so no decision is needed" | You offered the user a choice, so the choice is theirs. The pattern is why you recommend one option. Put it in **The fix.** and ask |
| "The user is a developer, so function names are fine" | Technical is not the same as having read the code. They did not see what you opened; the harness may have shown them one line. Say what the product does |
| "They said 'sounds fine', that's a yes" | A yes names the thing it agrees to. When you cannot tell, the question is open; ask the **Your call** part again |
| "They have not replied; I'll go with my recommendation so the work moves" | Silence is not consent. The question stays open and the blocked work stays blocked |
| "The flow is obvious, I'll write N/A" | If anyone would notice the decision, there is at least one step. Write it; one or two steps is a valid flow |
| "This one needs seven steps" | Three to five is the rule. Try to cut it first: a step the reader could guess is not a step. Past five only when cutting any one hides how the consequence comes about; past ten, it is two questions |
| "They said it earlier, but asking them to confirm is safer" | A confirmation is the same question asked twice. Quote their words in a `Not asking:` notice and move on |
| "It is in the log, so telling them is noise" | A question dropped in silence is a decision the user cannot see or reverse. The notice is how they get the chance to say otherwise |
| "I logged a choice for it earlier, so it is settled" | Your entry settles only a choice that changes nothing users get and that code alone can undo. A choice about how the product works was never yours: ask it, and say you had chosen without asking |
| "The log covers something close to this" | Close is not the same question. Ask it, and name the entry in the situation |
| "Their condition held, so I'll check they still want it" | The condition was theirs to set and yours to check. It held, so the decision is closed |
| "The check found a new cost, so they should decide again" | Report the cost in one line. Ask only about a decision the cost leaves open, and never list undoing their decision among its alternatives |
| "They said 'all', but they only knew about the ones I named" | "All" is their scope. What you found afterward is inside it |
| "They answered; saying it back just wastes their time" | One sentence is how they catch a misreading before it is built. Skip the take when they took your recommendation, never the sentence |
| "It's their call, so I'll keep my doubts to myself" | It is their call made with what you know, or without it. Say the concern once, checked; then their word stands |
| "I think their direction is wrong, but checking would take a few reads" | A take you did not check is a guess you are asking them to act on. Read the code first, then say what you found |
| "I raised it and they kept their answer, but it still bothers me" | Once is the rule. Close it as they stated it and do not bring it back |
| "I'll write **How I read it:** and **My take:** so it is clear" | Labels turn a reply into a form. Say it the way you would say it to a colleague |
| "I'll start applying the first answer while I ask the second" | A later answer can change it. Work starts after the last answer, unless the user says otherwise |

## Red flags — stop and fix

- A question sent through the harness question tool
- Two questions in one message, or a message that lists every open question
- A question asked before its facts and its fix were checked; a fix that names an API, flag, version, command, or number you did not look up; an unchecked part with no `Not verified:` line
- A fix that was the only candidate you considered; a fix that breaks a rule the system states for itself; a question born from an earlier fix that never offers changing that fix's approach; an earlier selling point of yours ("nothing new stored", "no migration") treated as the user's rule; a **Your call** whose only alternative is a weaker half-step of the strongest one
- A problem put to the user without what triggers it, who can reach it, and how likely that is, or with no number and no "I have not seen this happen"; a claim about the business with no source; a complex fix for an unlikely, recoverable problem with the cheap way never weighed; "leave it" recommended without checking what the caller gets today when it fails; "leave it" and "handle it as an error" side by side, or a "leave it for now" line beside the cheap way; a cheap way offered for a problem ordinary use hits, or for lost data, a security gap, or a silently wrong result
- A situation that lists several items and asks the user to "name the ones to change": that is several decisions in one question
- A question near an earlier decision of the user's that neither quotes it nor says why it differs
- A question that a file or a command could have answered
- A question about code this run wrote, on a problem ordinary use hits, whose fix leaves what users get unchanged; an unlikely problem in this branch's code fixed without asking; a question about code whose situation does not open with where the code comes from
- A reply that says the question should not need asking, met with the same **Your call** again
- A question whose answer you can quote from the user's own earlier words, including a conditional whose condition held and an "all" that covers what you found later
- A run that never looked for the session's decision log, or that went by its memory or a summary of the log instead of opening the file; a log from other work used as this work's
- A question skipped with no `Not asking:` notice, a notice that leaves out what answered it or what you will do, a notice that calls a log entry "your earlier message", or a first message with notices and no line inviting the user to say otherwise
- A question closed on an agent's own log entry that changes what a user, operator, or consumer gets; a question asked about such an entry without saying it was chosen without asking
- A question asked again when the log holds the user's own answer to it, or an agent's technical choice
- A **Your call** that lists undoing a decision the user already made; a situation that says "you asked for X" and then asks whether to do X
- A bold label missing, renamed, or reordered, or a heading without a number
- A heading that is a topic ("Retry policy") or a question ("Should we retry?") instead of a claim; a heading about one decision over a **Your call** about another
- Alternatives written inside the **Your call** sentence instead of as a bulleted list, or a list that leaves the fix out
- A question closed "by a fact" when the fact was only today's value and the decision was whether to keep it; an "A or B?" question closed by you because the code follows a pattern; a question invented out of a fact you just confirmed
- `No recommendation` in **The fix.** with `(recommended)` in the list below it
- A message that asks again without saying what you could not tell, or that raises a new issue
- A reply that said the question back, answered with anything but `Yes` or `No` first, or with more than one sentence besides the closing one that names the decision still open, or with the **Your call** part pasted again when the user did not ask for it and the options had not changed; the same text sent again after the user said they did not understand it
- Stopping in the middle of the run to investigate something that neither the user asked about nor the answer in front of you needs
- Two answers that cannot both hold, and you picked one or said nothing; a later question asked as written after an earlier answer already settled part of it
- A question that came up during the run held back to keep the list short, or asked with no recommendation and no reason
- A closing message that lists what was asked instead of what is now known
- A flow step that forks into the alternatives ("if A… if B…") instead of walking one path
- A heading that could be pasted into **The fix.** ("X should…", "X will use…", "X follows…"); a **Your call** bullet with no consequence, or a yes/no list
- A flow written as prose instead of numbered steps, a flow over five steps that was not absolutely needed, a flow over ten steps, a flow padded with a step that describes nothing real, or `N/A` on a decision somebody would notice
- A sentence that stops making sense when its function, file, or variable names, or a name the user never typed, are taken out; "the plan says" or "the steps above" in place of the content; a flow step that only a reader of the code could follow
- A reference to something only you saw: "the function I edited earlier", "as the output above shows", "the second call site"
- A cost left blank, a cost with no size in units, a cost that prices the alternative, or a fix that describes a second path; a **What changes** line that does not say where, today, and after (or, when the recommendation is to leave it, `Nothing changes:` and what the caller keeps seeing)
- Prose over the word limit, more than four alternatives, or a fact repeated between the situation and the fix or cost
- An answer closed with no sentence saying back what it means for the work, or said back only as "you said yes"
- A different alternative or a direction of the user's own closed with no word on what you think of it; a concern kept to yourself, or raised after the last question when it was clear at the answer
- A concern raised that a read of the code could have confirmed or cleared, unread; a check past a read or a scratch probe run without asking
- The same concern raised a second time after the user kept their answer in direct words
- A turn after the user's reply that opens with a command, a file read, or an edit instead of text to the user; a check run with no word beforehand on what it is checking and why
- A reply to an answer written with labels ("How I read it:", "My take:") or bold lead-ins, a stock opener, or praise
- A question closed after a reply that holds a word of doubt; a number or estimate in an answer that nothing you checked supports
- Moving to the next question, or doing blocked work, after a reply that was vague, partial, or a question back
- Text after the **Your call** part of a message
- A short-form question on a subject the user had not raised, with a term they never used, with more than two ways to go, or sent again in the short form after they asked for context

## Checklist

- [ ] Every open question collected, unconfirmed assumptions included; none invented
- [ ] Every question held against everything the user has said in the conversation; the ones their words already decide recorded, not asked, and never offered for undoing
- [ ] The session's decision log looked for and, when there is one, opened and read; questions answered by the user's logged decisions or by an agent's technical choice skipped; an agent's logged product choice asked, saying it was chosen without asking
- [ ] Every skipped question told to the user in a `Not asking:` notice: the question, what answered it and where, and what you will do, with the line inviting them to say otherwise
- [ ] Each one checked for where the code came from: questions about the run's own draft, on a problem ordinary use hits, whose fix leaves users unaffected were fixed and listed, not asked, except an edit to a harness file
- [ ] Each one checked: facts re-read now, fix verified or marked `Not verified:`, questions a fact could answer dropped and reported in one line
- [ ] Each problem weighed in the source before its fix: what triggers it, who can reach it, how likely, with a number or "I have not seen this happen"; an unlikely, recoverable one weighed against one cheap way, chosen by what the caller gets today when it fails, and the real fix recommended for lost data, a security gap, or a silently wrong result however rare
- [ ] Each fix compared with at least one other candidate in your notes, including the fix where the thing is first decided, and picked by correctness before cost; the strongest competitor in **Your call**
- [ ] Ordered so the answerable and most-unblocking come first; numbered `N of M`
- [ ] Every question written for a reader who knows the product and has not seen the code: behavior in plain words, the delete test passed, nothing that points at something only you saw
- [ ] One question per message, plain chat, full template, flow of three to five steps (one or two when that is the whole story, more only when absolutely needed), words counted
- [ ] Every question closed by a direct apply, reject, or different direction; doubtful or vague replies asked again on the spot
- [ ] Every reply from the user met with text before any tool call, saying what a check is about before it runs
- [ ] Every answer said back in plain prose as what it means for the work, with your take when it was not your recommendation; the user's own directions, conditions, and your concerns checked at the answer as far as you may without asking, raised once, and the user's word kept after that; the rest checked once after the last question
- [ ] Answers that partly settled or pulled against other answers were carried forward: later questions rewritten, conflicts put to the user with a recommendation and its reason
- [ ] The run ended uncertainty: everything you needed to know is now a decision, a fact you found, or named as still open with the reason. A run that settled nothing is reported as that
- [ ] Work resumed exactly as decided
