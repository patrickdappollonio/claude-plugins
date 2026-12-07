# Question Format — how every decision is put to the user

A question to the user is a decision only they can make, written so they can make it away from the code, in one reading. Every such question — in the plan file, in a visual plan, in chat — has the same shape. The shape matters as much as the content: a reader who has seen one question can read all of them, and a reader who has seen none can still answer.

## The template

```markdown
### Question <N> of <M> — <the claim, in one plain sentence>

**The situation.** <For code, where it comes from, as its own short
sentence. Then what exists, what the plan says, what is unsettled, and why
the codebase cannot settle it, in two or three sentences.>

**The flow.**

1. <Step one: what the person or system that uses this code does first.>
2. <Step two.>
3. <The last step: the consequence they would notice.>

**The fix.** <What you recommend, in one to three sentences.>

**What changes.** <One sentence: where it is, by the name the user sees,
what it does today, and what it does after the fix.>

**Cost.** <What the fix costs, as a size in units — lines, files, minutes
of downtime, rows touched — plus any migration (a change to the database
structure), dependency, or change someone would notice; or `None`.>

**Your call:** <the question, in a few words>

- <The fix (recommended): its consequence, on one line. Bullets only when
  the decision is a choice; none when the question is `accept?`.>
- <The next alternative and its consequence. Two to four bullets in all.>
```

In the full template, the five bold labels **The situation.**, **The flow.**, **The fix.**, **What changes.**, and **Cost.** are mandatory, in this order, spelled exactly like this, and are followed by *Your call*: a bold **Your call:** line in chat and in a file nobody is serving, a `question` fence in a file that `visual-plan` is serving (below). A question missing one part is not finished. Every question is numbered in its heading.

**Count the words; do not judge length by feel.** The prose of a question — from its heading to the end of *Cost*, not counting *Your call* — is at most **200 words**; on the rare flow that must run past five steps, each step past the fifth adds 15 words to the limit. Inside that: the heading at most 15 words; the situation two or three sentences, after the short one that says where the code comes from; the flow three to five steps of one line each (one or two when that is the whole story, more than five only when absolutely needed, never past ten); the fix one to three sentences; what changes one sentence; the cost one or two. *Your call* is one sentence plus at most four alternatives of one line each, and the arena line when one is offered (*What goes in each part*). A fact stated in the situation is not repeated in the fix or the cost. As soon as you finish a question, count the prose words — `wc -w` on the text, or by hand — and write the count in your notes before starting the next one. Over the limit: cut, starting with anything that describes an alternative outside *Your call* (the delivery-shape question's two neutral lines stay).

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
4. There are exactly two ways to go, and each line says what a person would notice. A line offering an arena is not a way to go and is not counted.
5. The user can decide without knowing how the thing happens step by step. A decision that needs a flow gets the full template.

Never use it once the user has said a question was unclear or asked to be asked again: from then on every question gets the full template. When the reply to a short-form question asks for context or more detail, ask that question again in the full template at once. A question about an unlikely problem still says, in its one or two sentences, what triggers it, who can reach it, and how likely that is. At most 60 words come before **Your call**. Everything else applies unchanged: the numbering, the checks before asking, one question per message, and how replies are read.

## What goes in each part

- **The heading** is the claim: what goes wrong, or what is undecided, as one sentence a reader can agree or disagree with. "The two 'at the same time' tests could pass without ever running in parallel", not "Test parallelism". Never a bare topic, never a code identifier alone. A problem that needs an unlikely chain of events says so: "could", not "does".
- **The situation** gives the facts the decision rests on: what the plan or the code does today, what is not settled, and why it is the user's to settle rather than yours (the table in `SKILL.md` that says which decisions are the user's and which are yours). For a problem in the code or the plan, it says in plain words what triggers it, who can reach it, and how likely that is, with what you checked: a number from the real system when you found one ("the largest list so far has 128 wallets; this matters above 5,000"), or "I have not seen this happen" when you found no case. A question about code opens with where the code comes from, as its own short sentence (*Code this run wrote is the run's to fix*); "Waits on ..." comes next when the question waits on another, then the sentence saying an agent chose the thing earlier without asking, when one did. A claim about the business (what is urgent, what a customer expects, what a vendor's plan includes) says where you read it, in the same sentence, or says it is a guess. A question near an earlier decision of the user's quotes their words and says in one clause why this is a different question; when you cannot say why, it is the same question, and it is not asked. Write it for a reader who knows the product and has not seen the code. You opened the files and ran the commands; the user did not, and many harnesses fold your tool calls into a one-line summary, so they often never saw what you read or edited. Say what the product does, in the words its users and operators use. A function, file, or flag named here is explained in the same sentence, and the sentence must still make sense with the name taken out. Never point at something only you saw ("the function I edited earlier", "as the output above shows").
- **The flow** is a numbered walk, step by step, through what a named person — a customer, an operator, the person on call, the developer who builds on this next — does and what they hit. It ends at the consequence they would notice. It is the part that lets the reader see what the decision does, instead of working it out from a description. **Three to five steps, one line each.** A flow with only one or two real steps is the written exception: write it as it is, and never pad a flow to reach three. Go past five only when it is absolutely needed: removing any step would hide how the consequence comes about. Never go past ten. A flow that needs eleven steps is two questions, or a situation that says too little. Write `**The flow.** N/A` only when no person or system would ever notice the decision. `N/A` is for a flow that does not exist, never for one you did not write.
- **The fix** is your recommendation: the one path you would take and why, in plain words, chosen and checked before it is asked (*Pick the most correct fix, not the first one that works* and *Check the fix before you ask*, below). It names no other path; the alternatives live in *Your call*. For the one question that carries no recommendation — delivery shape, one pull request or several — state both shapes with their trade in one neutral line each and pick neither; *What changes* reads `Depends on the option; see each line.`
- **What changes** is one sentence: where it is (the page, the endpoint, the email, or the job, by the name the user sees), what it does today, and what it does after the fix. "On the wallet list page, a wallet on three contracts shows as three rows today; after the fix it shows as one row with its contracts inside." When the fix touches only part of the product, say which part and name one part it does not touch ("Stellar only; EVM is unchanged"). When the recommendation is to leave the thing as it is, it reads `Nothing changes: <what the caller keeps seeing on the rare day>.`, never "after the fix nothing differs".
- **Cost** is what the fix costs, and only the fix, as a size in units: lines, files, minutes of downtime, rows touched, plus a new dependency, a new background process, or a behavior someone would notice. "A migration" alone is not a size. Not what the alternative would cost, not what the fix saves. When the fix is the cheap way for a rare problem, the cost states the caveat: what the caller sees on the rare day it happens. `None` is a legitimate value and is written out, never left blank.
- **Your call** is the question itself, in a few words: `accept?`, or the alternatives when the decision is a choice — two to four, each with its consequence on the same line. A line offering an arena, when `SKILL.md` step 4 allows one, comes after them: it picks no design, so it does not count toward the four and may follow `accept?`. When the fix is the cheap way for an unlikely problem (*Pick the most correct fix*), it is a choice: the cheap way (recommended) and the real fix with what it costs, and a one-word "yes", "ok", or "accept" takes the recommended way, and so does "leave it as it is" (or the same in other words) when the recommended way is to leave it. One cheap way, never both, and never a third "leave it for now" line. A problem ordinary use hits never gets a "leave it" or "let it fail" line. When a count would decide it and you lack the access to get it, "get the count first" is one of the alternatives. The user may answer in their own words; the alternatives are a convenience, not a form.

## Plain words, from a person's screen

The user reads the question away from the code, so it is told in the words of what a person sees. These rules hold for every part of the question, not only the situation:

- **The flow follows a named person.** Each step is what a customer, an operator, the person on call, or the developer who builds on this next does, sees, or gets. A lock, a worker, a queue, a cache, or a table appears only inside a person's step, as the reason for what that person sees — never as the subject of a step of its own. When no person would ever notice the outcome, the decision is technical: decide it and log it, do not ask it.
- **No internal word without its meaning.** A file, function, table, column, flag, or state name, and any internal term — lock, replica, cursor, token, worker, migration — appears only when the same sentence says in everyday words what it is. The same holds for a name the user has not typed in this conversation: one you coined, one from the plan, a ticket, or a subagent's report, the title of a pull request, a label you propose for the screen. Write what the thing does ("the second check that asks the network whether an old transaction landed", not "the extra check"); a label you propose comes with what it tells the customer. Never "the plan says" or "the steps above" in place of the content: say the content again.
- **Name what is on screen by its label and its page.** "The Retry button on the Requests page", never "the button": the user cannot see the screen you have in mind.
- **One concrete example.** Use real-looking values — "wallet W, frozen at 9:00:00 and unfrozen at 9:00:02" — rather than a general description of the case.
- **One decision per question.** Context from another branch, a second choice, or a design for something else goes in its own question or nowhere. A situation that lists several items and asks the user to "name the ones to change" holds several decisions: ask each. When your recommendation changed since the user last saw this subject, say so in one line.

## Pick the most correct fix, not the first one that works

*Check the fix before you ask* proves that a fix works; this decides whether it is the right one. Compare the candidates while you research the question, before **The fix.** is written. The comparison stays in your notes, and the question shows its result: the fix you pick, with the strongest competitor in *Your call*.

**First, how real is the problem?** For a problem found in the code or the plan (a bug, a missing guard, a failure mode, a review finding, not a choice of product behavior), work out whether it can happen before you weigh fixes, from the code, the config, and the docs of the installed version, not from the worst case you can imagine. What has to be true for it to occur, and who can make it occur: anyone on the network, only someone signed in, only staff, or nobody, because it needs a dependency to misbehave by itself? A problem ordinary use runs into, or that anyone can cause at will, is a different thing from one that needs a rare stall, a rare coincidence of timing, or a trusted person working against their own interest. "It could happen" is not "it will". Find out whether it happens today: count it in the data, the logs, or the code's limits, as far as your access allows. When a count of affected customers or rows would decide the question, get it before you ask; when that needs access you do not have, "get the count first" is one of the alternatives. What you find goes in the situation; when the code or the platform already prevents the problem, it is not one: drop it and say what prevents it in one line.

- **Write down at least two candidates, and pick by correctness first and cost second;** for a problem you judged unlikely, the weighing below decides instead. A draft from a subagent or a review is one candidate, not the answer: compare it the same way.
- **One candidate is always the fix where the thing is first decided:** when the data is written, at its source, in the step that already holds the facts. A fix where the symptom shows (worked out at read time, or documented as a known gap) usually leaves the cause in place, so the fix at the cause usually wins even when it is somewhat larger. A quicker fix wins only on evidence (you read the code, you ran a probe) that it removes the trigger and does not only narrow it; then the cheaper one wins.
- **When the product already solves the same problem somewhere else** (another flow, another page, another kind of item), read that code and consider its way as a candidate. When you do not recommend it, the situation says in one clause why this case is different.
- **For a problem you judged unlikely, ask whether the fix is worth it, or whether a cheap way is better.** Only then: a problem ordinary use hits is fixed, and no cheap way is put beside it. Look first at what the caller gets today when it fails: read it in the code, or try it. When that failure already ends, the caller sees it, and the caller can recover (try again, or a clear next step), the cheap way is to leave it as it is, at no cost. When it does not (it hangs, nobody sees it, or the caller has no way to recover), the cheap way is the smallest error handling that makes it end, show, and say what to do next: one time limit, for example, then a "try again" status when trying again can work, or the steps to recover (what to check, what to run, who to contact) when it cannot. A question offers one cheap way, never "leave it" and "handle it as an error" side by side, and never a third "leave it for now" line. Weigh the code and moving parts the fix adds against what the failure costs the caller on the rare day it happens, and lean toward the simpler system: a complex mechanism against something that almost never happens is more to build, test, explain, and get wrong. These are not the only ways: a much smaller fix, a different place to handle it, or a way to make the problem impossible can beat both; take it and say why.
- **Rarity does not excuse harm the caller cannot see or undo.** When the failure would lose or corrupt stored data, open a security or access gap, or return a wrong result with no error, recommend the real fix however rare the trigger, and say honestly how unlikely it is.
- **Hold each candidate against the rules the system states for itself**, in its docs, schema, code, or plan, and against the user's words: history is never rewritten, one source of truth. A candidate that breaks one is not recommended because it is cheaper.
- **A question that exists because of an earlier fix reopens that fix's approach.** When this problem is a leak or an edge case of something already decided, one candidate changes the approach behind both, and the situation says which earlier answer it would revise. The user accepted a fix, not each selling point you gave for it: "nothing new stored", "no migration", or "no code" was your reason, never the user's rule, unless the user said it about this subject.
- **A fix that costs nothing** (no code, docs only, keep it and document it) **is a warning sign.** Check that it fixes the problem and does not only describe it. So is "leave it as it is" for an unlikely problem when nobody checked what the caller gets when it fails. When that was checked and the failure is already one that ends, shows, and can be recovered from, leaving it is a legitimate recommendation.
- **The strongest competitor goes in *Your call*** with its cost, never only a weaker half-step of it.
- **Last, ask yourself the user's question:** "If they asked whether this is the best answer or just the quickest, would I change it?" If yes, change it now and check the new fix. For an unlikely problem, the weighing above answers it: a cheap way that wins that weighing is the best answer, not only the quickest.

## Check the fix before you ask

The user reads **The fix.** as "this works". Before a question is written into the file or asked in chat, check it, as far as what can be wrong requires:

- **Every fact in the situation is true right now.** Open the file or run the command again; your memory of an earlier read is not evidence.
- **The fix works.** The function, flag, option, endpoint, or command it names exists in the version that is installed (read its source or its docs, not your memory of it); the change fits in the place you say it goes; the behavior you promise is the behavior it has. When a small probe would settle it — a throwaway script or test in a scratch directory — run it, read what it printed, and delete it. A fix that is a choice of wording needs no check; a fix that names an API, a version, a config option, a command, a number, or how another system behaves always does.
- **Never change the user's files, install anything, call or write to a service outside the machine, or put heavy load on the machine to check a fix.** Reading public documentation is allowed.

If a fact was wrong, correct the situation, or drop the question when nothing is left to decide. If the fix does not work, find one that does and check that one; if you find none, say so in the situation and never present an unchecked fallback as working. If the check shows the question was a fact and not a decision, it is not asked; record what you found where the skill records facts. If a part cannot be checked from here (it needs production access, a credential, a system you cannot reach), end **The fix.** with `Not verified: <what>, because <why>.`; those words count toward the limit.

## Numbering

`Question <N> of <M>`: `M` is the questions answered so far, across every round, plus the ones open right now. `N` is the number answered so far plus this question's position among the open ones, in the order they appear in the file. Answering a question deletes it from the file but still counts it, so an answer does not change `M`: after the user answers `Question 1 of 5`, the next heading is `Question 2 of 5`, never `Question 1 of 4`. A new question raises `M`, and one dropped or settled by another answer before it was asked lowers it; update the headings of every open question when that happens, and say so in one line in the next message. A question is referred to by its heading text, never by its number, because the number can change.

Order the open questions so the ones that can be answered now come first, and among those, put the question that unblocks the most other questions first; a question whose answer waits on another open question comes after it and says so right after the origin sentence ("Waits on the reclaim question above.").

## Heading level

The question's heading sits **one level below the section that holds it**, so the questions read as part of the document instead of breaking its outline. Under a `## Open questions` section, each question is an `###`. Under a `## Decisions made during implementation` section, each question is an `###`. If the document's major sections are `###`, the questions are `####`. In chat, where nothing encloses the question, use the level it has in the file, so the heading needs no change when the text moves between the two.

## Where the questions live, and how many at a time

- **The plan file holds every open question, in full.** They live in the file's open-questions section (or, during an implementation run, the "Decisions made during implementation" section that the run adds at the end of the file), one after another, all of them, in the template. A reader who opens the file sees everything that is waiting on them.
- **A visual plan shows the same file**, so it too shows every open question. **When the `visual-plan` skill is serving the file, the *Your call* line in the file is a `question` fence** — not the bold line — so the answer comes back as a comment. Write it that way the first time; do not write the bold line and convert later. The fence's first line is `Your call:` followed by the question, the alternatives (when any) are its `- ` option lines, and there is no description line — the situation, flow, fix, what changes, and cost stay as ordinary markdown above the fence, because the fence's description renders as one inline line and would flatten a numbered flow into a run-on sentence. A pure "accept?" fence has no options; the viewer's free-text box takes the answer. Never put a heading inside the fence.

  ````markdown
  ### Question 2 of 3 — A crashed worker leaves its wallet claimed forever

  **The situation.** …

  **The flow.**

  1. …

  **The fix.** …

  **What changes.** …

  **Cost.** …

  ```question
  Your call: a janitor that reclaims after ten minutes, or a by-hand command?
  - The janitor (recommended): nobody is paged for a crash
  - A by-hand command: no migration, but every crash is a page
  ```
  ````

- **Chat asks one question per message.** A stop in chat carries exactly one question, in full, in the template, under the stop's opening line (the `Step <n> of <m>; <k> questions open` line in a planning run, the *Where we are* line of the resume block in an implementation run), plus how many more are open and the file's path. Never two, never the whole list. Ask it, stop, wait for the answer, say it back with your take (see *Say the answer back, then give your take*), update the plan file with the answer, and ask the next one in the next message. Rounds are as many as it takes; there is no cap on rounds and no batching inside one. The file is where a reader goes to see them all; the chat is where they answer one at a time without facing a long block of text.
- **The chat question and the file question are the same words**, from the heading to the end of the cost. Write it once, into the file; the chat message repeats it. The one difference is the last part: a fence in the file becomes, in chat, the bold **Your call:** line followed by its alternatives as a bulleted list — a fence in chat is a code block nobody can click.

## The harness question tool is not used for these

A harness question tool (a multiple-choice prompt) has room for one line per option and none for a flow. These questions need the whole template, so they go in the message as markdown, and the user answers in their own words. This holds even when the harness has such a tool.

## Code this run wrote is the run's to fix

Before a question about code is written, find out from git where each line the fix would change or remove came from. The base is the leading branch: the branch this work will merge into, usually `main` and not always. Work it out once, at first use, and keep the answer: the branch the user named, else the base of this branch's open pull request, else the remote's default branch (`git symbolic-ref refs/remotes/origin/HEAD`); when those are missing or disagree, ask once, "Which branch does this work merge into?". Name it by its remote-tracking ref when one exists (`origin/main`), and fetch nothing. A line is new when `git grep -nF -e '<the line>' <leading-branch>` prints nothing and `git log --oneline -S'<the line>' <leading-branch>..HEAD` prints a commit. When the session's branch has exactly the leading branch's name, there is no other ref to compare with: the base is the run's starting commit if it recorded one, and otherwise only uncommitted changes and what the run's own log or plan shows it wrote count as new. A remote-tracking ref of the same branch (`origin/main`) is an ordinary leading branch. A line `git grep` prints was already there, even inside a file this branch created or edited. With both empty, `git status --short -- <path>` says which case it is: a clean file means the line is older than the branch and was already there; otherwise the line is uncommitted or untracked, and it is new only if the run's log or plan shows this run wrote it. The draft is what the commits in `git log --oneline <leading-branch>..HEAD` added, plus uncommitted changes. It is unreleased, whoever wrote it and whether or not you remember writing it, and nobody outside this work has relied on it. A line the leading branch once had and later removed is not draft: it was released. Neither is a commit whose changes the leading branch already holds, as after a squash merge, though `git log` still lists it: the line check decides. A draft gets no alias for an old name, no fallback, no migration, no deprecation warning or note, and no breaking-change entry. Before you say or assume that something has users, was released, shipped, or must stay compatible, check whether the leading branch has it: a summary, a memory, or an earlier message that says it shipped is not evidence. Before you propose any legacy or backwards-compatibility solution, study the system: where the thing came from, whether the leading branch has it, and what depends on it. The user's word that a branch is deployed, that others build on it, or that work was merged makes that part released: nothing is fetched, so the local copy of the leading branch can be behind. A draft that needs no compatibility is still bound by the goal: a change to an outcome the user agreed to is asked, and so is a change to what draft older than this run delivers, unless the plan or the commit messages settle what was agreed.

When the code in question is the run's own draft, the problem is one ordinary use hits, and the fix leaves what a user or consumer gets as agreed, or as it was on the starting commit, it is not a question. How to meet an unlikely problem (*Pick the most correct fix, not the first one that works*) is asked even when this branch added the code, because whether a fix is worth its cost is the user's to weigh. An instruction file (`CLAUDE.md`, `AGENTS.md`, a rules folder) is edited without asking when the edit passes the bar in *Harness Files* in `SKILL.md`; any other file that steers an agent harness (settings, hooks, permissions, installed skills) is the exception: every edit to one waits for the user's yes to the exact text, even on lines this run added. Examples are removing a guard no call site can trip together with the test that only trips it, a wrapper left passing calls straight through once that guard is gone, or a check this run added that a house rule forbids. This covers the code a finding names and what its fix leaves behind. It is not a licence to widen the pass: a helper that names an idea, or code no finding touches, stays as it is. Make the fix, run the tests, and list it in one line of your next message: what you removed or changed, that this branch added it, and that nothing a user sees changes. This holds in every pass that finds it: a house-rules review, a simplification, a second opinion, a review the user asked for after the plan was done. It also holds when the user asked to discuss findings before fixing them. That request covers behavior that was there before this run, not tidying or undoing the run's own unfinished work, and the one-line list is how they still see it.

Measure against the starting commit, never against the branch. Undoing or trimming something this run added, so the code behaves as it did on the starting commit, is always the run's call, whatever file the addition sits in, and is never a question, except that how to meet an unlikely problem is asked first (*Pick the most correct fix, not the first one that works*) and the trimming follows the user's answer: never undo your own addition and then ask whether to keep it undone. A review tool's "needs a design decision" flag on a fix to the run's own code is settled the same way; write the call and its reason in the decisions log, so nothing is left open. Ask only when reaching the goal needs a change to behavior that was on the starting commit and the plan did not already agree to it. When you do ask about code, **The situation.** opens with where the code comes from, as its own short sentence: "This is on `origin/main` today." (the leading branch, by name) or "This branch added it." "Waits on ..." and the sentence saying an agent chose the thing earlier without asking follow it.

## A typo guard is not a question

When a decision's worst case is someone typing a value nobody would set on purpose (a 20-digit setting, a negative count, a date centuries away), it does not get this template. Fix it with a plain ceiling or floor well above any real value, falling back to the existing default, choose the number yourself, and state it in one line ("Ceilings: 600 minutes, 100 reports; anything above uses the default."). Several such numbers share that one line. It becomes a question only when the bound would refuse a value someone might really use. This is the one exception to asking how to meet an unlikely problem: a value nobody would set on purpose is bounded without asking.

## A choice with one workable answer is not a question

Before a question is written, list its alternatives in your notes. When every alternative but one fails the ask, or the only other one is not building what was asked, there is nothing to choose: decide it, log it as a decision that follows from the ask, and do not ask it. A question whose *Your call* could only be `accept?` with no real alternative behind it is never asked. Wording the user will see — labels, messages, help text — goes into the plan as written, where the user can edit it during review, not into a question.

## Permission to go on is not a question

Asking whether to start, continue, or move to the next phase never uses this template. It has no trade-off and no alternative worth a flow, so it never gets a `Question <N> of <M>` heading, the five labels, or a *Your call*, and it never counts toward the open questions. Ask it as one plain line at the end of the message.

## Never ask what the user already decided

Before a question is written, read every message the user sent in this conversation, not only their replies to your questions, and the decisions section. When you can quote the user's own words that pick an action for the question, it is not a question: record it as their decision and do not ask it. Four shapes are easy to miss:

- **An instruction given before you asked.** "Use a 3-node cluster" settles the question it answers, even when you had not written that question yet.
- **A conditional instruction.** "If X works, do Y" is a decision with a fact attached. Check the fact. When it holds, the decision is the user's and closed, and you do not ask them to confirm it. When it fails, ask, and say in the situation what the check found.
- **The same principle in another place.** A decision rests on a principle ("we ship without the button", "nothing new is stored"). Before asking, look for a decision of the user's that rests on the same principle in the same feature, and when one fits, apply it and log it as "follows your decision on <subject>". Carrying it to another subsystem or another kind of item is still a new question, but its situation names the earlier decision and the fix recommends following it.
- **Words of scope.** "All", "every", "the rest", and "wherever it is missing" cover everything that fits them, including what your checks turned up after the user spoke. The items you had named before were examples inside that scope, not its edge. They reach as far as the subject the user was talking about and no further: "every invoice" covers invoices you found later, not receipts. Carrying a decision to another subsystem or another kind of item is a new question.

A decision the user made is fixed for every question after it. A cost, a risk, or more places it applies, found later, is one line in your next message, not a reason to ask again. When the new fact leaves a decision of its own, such as how to guard against the risk, that is a new question: its situation states the user's decision as settled, and its *Your call* never lists undoing that decision as an alternative. The user can still name that direction; you never offer it. Ask about the user's decision again only when a check shows it cannot be followed as given, because its condition is false, it is impossible, or it would break something else the user asked for.

**A question you skip is never dropped in silence.** For each question that the user's words or the decisions section already answered, your next message to the user carries one short paragraph, before any question it asks: `**Not asking: <the question, as one plain sentence>.**`, then what answered it and where ("The plan's decisions already have your answer" or "You already answered this earlier", with their words quoted), then what you will do because of it, as one sentence that starts with "So". After the last one comes one line: `If any of these should go another way, say so and I will ask it properly.` An answer that came from the decisions section is never called "your earlier message". When the user's reply goes against a skipped question, their word now is the decision, and when it only says the skip was wrong, ask that question in full.

**An entry in the decisions section that an agent made is not the user's answer.** It closes a question, with the same notice, only when it is technical: it changes nothing a user, an operator, or a consumer of the product gets, and code alone can undo it. The notice then says what was chosen, that nothing a user gets changes, and how it can be undone. An agent's entry that changes how the product works never closes the question: ask it, and say in its situation, right after the origin sentence, that it was chosen earlier without asking. When you cannot tell which kind an entry is, or the entry does not say who decided, ask.

## Say the answer back, then give your take

Every reply to an answer opens this way, in plain prose, before the next question and before the answer is written into the decisions log:

- **Talk before you touch anything.** After the user replies, the first thing in your turn is text to them, before any command, file read, search, or edit. Many harnesses fold tool calls into a single line, so a turn that opens with tools looks to the user like silence: they cannot tell whether you are checking their answer, could not understand it, or went off on something else. Say the answer back first. When you are about to check something, say in the same breath what and why ("Before I sign off on that, I want to see whether the nightly job reads the same setting"), run the check, then give your take on what it found. A reply that is not an answer gets the same treatment: answer it, or say what you are about to look up, before the first tool call.
- **Say it back as what will happen.** One sentence, in your own words, on what the answer means for the product or the work: "So uploads stay pending until storage confirms the copy", not "You said yes." The user should be able to read it and say "that's not what I meant" before anything is built.
- **Then your take.** When the user took your recommendation, saying it back is enough: you gave your reasons in **The fix.** When they chose another alternative or a direction of their own, say what you think of it in a sentence or two. When you agree, say why in a few words and go on.
- **When you have a concern, check it before you raise it.** A concern is something the answer would break, a cost the user does not seem to expect, an answer that pulls against an earlier one, or a gap between the answer and the goal the user stated. Wanting a different option for taste is not a concern: say so in passing, at most. Settle what you can at once: read the code, the config, the installed source of a dependency, the history, or the public docs, run a read-only command, or run a throwaway probe in a scratch directory that uses no network, installs nothing, writes nothing outside that directory, and is deleted once it has printed its answer. Anything past that — a network call, an install, a shared or outside service, a credential, a change to the user's files, a prototype bigger than a probe, a long or heavy run — needs the user's word first: say what you suspect, that you could not confirm it, and what the check would take, and offer running it as one of the alternatives.
- **A concern that holds keeps the question open.** Say what you found, in the product's words, and what you would do instead. Then put a short *Your call* that turns the question toward solving the concern: the ways out, your recommendation first, and the user's own answer still listed, as they gave it, with its consequence. Do not repeat the full template. A concern your check cleared is gone: say so in a few words and close the question.
- **Push back once.** When the user hears the concern and keeps their answer in direct words, it is their decision: close it as they stated it and never raise the same concern again. Their reply goes through the same doubt test as any other.
- **Write it the way you would say it.** No labels — no "How I read it:", "My take:", or bold lead-ins — no stock opener ("Got it!", "Great choice"), and no praise. Two or three sentences that run into each other are enough. The point is a conversation, not a form.

## Never answer your own question

A question put to the user is answered by the user. Do not fill in a likely answer and proceed, do not treat silence as consent, do not pick the fix because the user is away. Only a direct answer closes a question: the user accepts the fix, rejects it, or names a different direction, in words that leave no doubt. A vague, partial, or hedged reply ("sure, whatever you think", "fine I guess", "ok" to a question with several alternatives, unless it recommends the cheap way for a rare problem) does not: say in one line what you could not tell, and put the same *Your call* part again, alternatives included. A "leave it as it is" (or the same in other words) to a question whose recommended way is to leave it accepts that recommendation. A reply in which the user asks something back does not close the question either: answer it, then end with one sentence that names the decision still open. A reply that says your question back ("so you are saying X?", "just to confirm, X, correct?") gets `Yes` or `No` as the first word, then one sentence (with no, what is true instead), then one sentence that names the decision still open, and nothing else. After a question back or a question said back, show the *Your call* part again only when the user asks for it or when the options have changed. A reply that says the question was not understood ("what do you mean by Y?") gets one sentence on what Y is, then the question again in the full template with Y written as what it does; never the same text twice. If a question is unanswered, it stays open in the file, and every stop says how many are open.

## The worked example

Nothing in it can be removed without losing something the reader needs.

```markdown
### Question 24 of 31 — The two "at the same time" tests could pass without ever running in parallel

**The situation.** Two acceptance tests must prove the design is safe with
several workers: "three workers process three wallets at once" and "two
janitors on the same rows don't fight". The plan does not say how they run.
The codebase's habit for "simulate several copies" is to call the function
twice in a row, which proves nothing about racing. Whoever writes them follows
that habit; I have not seen a double win, and no such test could show one.

**The flow.**

1. Implementer writes the three-workers test as three sequential calls. Green.
2. The claim step has a subtle flaw: two workers can both win the same job
   under real contention.
3. Tests stay green; production submits a wallet twice.

**The fix.** Both tests start real workers behind a shared gate with a small
delay, as one existing freeze test does. Assert one winner per job.

**What changes.** In the two tests, workers start one after another today;
after the fix, together. Product code is unchanged.

**Cost.** None. It's a requirement on the test, not on the code.

**Your call:** accept?
```

## Red flags — the question is not in shape

- Permission to start or continue written as a numbered question, with a situation, fix, cost, or `accept?`
- A bold label missing, renamed, reordered, or a heading without a number
- A heading that is a topic ("Retry policy") instead of a claim
- A sentence that stops making sense when its code names, or a name the user never typed, are taken out; "the plan says" or "the steps above" in place of the content; a flow step that only a reader of the code could follow, or a reference to something only you saw
- A flow step whose subject is a lock, a worker, a table, or another process instead of what a person does or sees; an internal term with no everyday meaning in the same sentence; a screen element named without its label and its page
- Two decisions in one question, or another branch's design carried into it; a situation that lists several items and asks the user to "name the ones to change"
- A question about code this run wrote, on a problem ordinary use hits, whose fix leaves what users get unchanged; an unlikely problem in this branch's code fixed without asking; an addition of the run's own undone and then put to the user as a question; a question about code whose situation does not open with where the code comes from
- A question with one workable answer, or whose only alternative is not building what was asked; wording the user will see asked as a question instead of written into the plan
- A question about a feature where the user already decided the same principle, asked without naming that decision; a question near an earlier decision of the user's that neither quotes it nor says why it differs
- A question skipped with no `Not asking:` paragraph in the next message, or one that leaves out what answered it or what you will do; a question closed on an agent's own entry in the decisions section that changes what users get
- A flow written as prose instead of numbered steps, a flow padded with a step that describes nothing real, a flow over five steps that was not absolutely needed, a flow over ten steps, or `N/A` on a decision that has a consumer who would notice it
- A question asked before its facts and its fix were checked; a fix that names an API, flag, version, command, or number you did not look up; an unchecked part with no `Not verified:` line
- A fix that was the only candidate you considered; a fix that breaks a rule the system states for itself; a question born from an earlier fix that never offers changing that fix's approach; an earlier selling point of yours ("nothing new stored", "no migration") treated as the user's rule; a *Your call* whose only alternative is a weaker half-step of the strongest one
- A problem asked without what triggers it, who can reach it, and how likely that is, or with no number and no "I have not seen this happen"; a claim about the business with no source; a complex fix for an unlikely, recoverable problem with the cheap way never weighed; "leave it" recommended without checking what the caller gets today when it fails; "leave it" and "handle it as an error" side by side, or a "leave it for now" line beside the cheap way; a cheap way offered for a problem ordinary use hits, or for lost data, a security gap, or a silently wrong result
- A question treated as answered after a reply that was vague, partial, or a question back; a reply that said the question back answered with anything but `Yes` or `No` first, or with more than one sentence besides the closing one that names the decision still open, or with the *Your call* part pasted again when the user did not ask for it and the options had not changed; the same text sent again after the user said they did not understand it
- A question whose answer you can quote from the user's own earlier words; a *Your call* that lists undoing a decision the user already made
- A cost left blank, a cost with no size in units, a cost that prices the alternative, a *What changes* line that does not say where, today, and after (or, when the recommendation is to leave it, `Nothing changes:` and what the caller keeps seeing), or a fix that describes a second path (except the delivery-shape question)
- Two questions in one chat message, or a chat message that lists every open question
- A question in chat whose heading, situation, flow, fix, what changes, or cost differs by a word from the file's
- A question asked through the harness question tool
- A question written without its word count noted, or a fact repeated between the situation and the fix or cost
- A bold *Your call* line in a file that `visual-plan` is serving; the situation, flow, fix, what changes, or cost inside a `question` fence; a heading inside one; a fence pasted into chat
- A question whose prose runs over its word limit, or whose *Your call* has more than four alternatives
- An answer recorded with no sentence saying back what it means, or a different alternative or direction of the user's own recorded with no take on it
- A concern kept to yourself, raised unchecked when a read could have settled it, or raised a second time after the user kept their answer
- A turn after the user's reply that opens with a command, a file read, or an edit instead of text to the user
- A reply to an answer written with labels ("How I read it:", "My take:"), a stock opener, or praise
- A short-form question on a subject the user had not raised, with a term they never used, with more than two ways to go, or sent again in the short form after they asked for context
