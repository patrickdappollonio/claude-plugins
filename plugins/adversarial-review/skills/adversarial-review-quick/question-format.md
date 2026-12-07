# Question Format — how every finding is put to the user

Once the report is delivered, each confirmed finding is a decision only the user can make: apply its validated fix, defer it, dismiss it, or, when the finding is against the agreed design, revise that design or keep it. Every such question — every finding, in every review — has the same shape. The shape matters as much as the content: a reader who has seen one question can read all of them, and a reader who has seen none can still answer, away from the code, in one reading.

## The template

```markdown
### Question <N> of <M> — <the claim, in one plain sentence>

**The situation.** <Where the code comes from, as its own short sentence.
Then what the code does today, what the agreed brief says about it, and why
the choice is the user's, in two or three sentences; the last one says where
it was found, how serious it is, and which reviewer found it.>

**The flow.**

1. <Step one: what the person or system that uses this code does first.>
2. <Step two.>
3. <The last step: the consequence they would notice.>

**The fix.** <The validated fix, in one to three sentences.>

**What changes.** <One sentence: where it is, by the name the user sees,
what it does today, and what it does after the fix.>

**Cost.** <What the fix costs, as a size in units — lines, files, minutes
of downtime, rows touched — plus any migration (a change to the database
structure), dependency, or change someone would notice; or `None`.>

**Your call:** <the question, in a few words>
- <The recommended alternative first, with its consequence on the same line:
  apply, or revise the design on a design finding.>
- <Each other alternative and its consequence: defer, dismiss, or keep the
  design. At most four bullets in all.>
```

In the full template, the five bold labels **The situation.**, **The flow.**, **The fix.**, **What changes.**, and **Cost.** are mandatory, in this order, spelled exactly like this, and are followed by a bold **Your call:** line with its alternatives as a bulleted list under it. A question missing one part is not finished. Every question is numbered in its heading.

**Count the words; do not judge length by feel.** The prose of a question — from its heading to the end of *Cost*, not counting *Your call* — is at most **200 words**; on the rare flow that must run past five steps, each step past the fifth adds 15 words to the limit. Inside that: the heading at most 15 words; the situation two or three sentences, after the short one that says where the code comes from; the flow three to five steps of one line each (one or two when that is the whole story, more than five only when absolutely needed, never past ten); the fix one to three sentences; what changes one sentence; the cost one or two. *Your call* is one sentence plus at most four alternatives of one line each. A fact stated in the situation is not repeated in the fix or the cost. As soon as you finish a question, count the prose words — `wc -w` on the text, or by hand — and write the count in your notes before sending it. Over the limit: cut, starting with anything that describes an alternative outside *Your call*.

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

Never use it once the user has said a question was unclear or asked to be asked again: from then on every question gets the full template. When the reply to a short-form question asks for context or more detail, ask that question again in the full template at once. A question about an unlikely finding still says, in its one or two sentences, what triggers it, who can reach it, and how likely that is. At most 60 words come before **Your call**. Everything else applies unchanged: the numbering, the checks before asking, one question per message, and how replies are read.

## What goes in each part

- **The heading** is the claim: what goes wrong, as one sentence a reader can agree or disagree with. "Two uploads arriving at the same instant can both claim the same name", not "Concurrency in the upload handler". Never a bare topic, never a code identifier alone, never the charter's name. A problem that needs an unlikely chain of events says so: "could", not "does".
- **The situation** opens with where the code comes from, as its own short sentence: "This branch added it." for code the reviewed change added, or "This is on `main` today." (the branch the change merges into, by name) for code it did not. Then it gives the facts the decision rests on: what the code does today, what the brief says about it — it matches the brief, the brief is silent, or the brief specifies it — and why it is the user's to settle rather than yours: it is their code and their design. For a `design_is_wrong` finding, say plainly that the code is faithful and the brief is the problem, so nobody reads it as the implementer having slipped. The last sentence pairs the question with its report entry: where it was found (`path/file.go:142`, the one place a symbol may appear), the severity, and the reviewer — "Found at `internal/media/upload.go:88`, rated serious, by the Data Integrity Prosecutor." Before it, the situation says in plain words what triggers the problem, who can reach it, and how likely that is (*How real it is, and what fix it earns*, below). A claim about the business (what is urgent, what a customer expects, what a vendor's plan includes) says where you read it, in the same sentence, or says it is a guess. A finding near an earlier decision of the user's quotes their words and says in one clause why this is a different question; when you cannot say why, it is the same question, and it is not asked. Write it for a reader who knows the product and has not seen the code. The reviewers opened the files and you read their findings; the user did not, and many harnesses fold your tool calls into a one-line summary, so they often never saw what was read or edited. Say what the product does wrong, in the words its users and operators use. Any other function, file, or flag named here is explained in the same sentence, and the sentence must still make sense with the name taken out. Never point at something only you saw ("the function the reviewer flagged", "as the output above shows").
- **The flow** is a numbered walk, step by step, from the trigger through what the person or system using the code does and hits, ending at the consequence they would notice. It is the part that lets the reader see what the defect does, instead of working it out from a description. **Three to five steps, one line each.** A flow with only one or two real steps is the written exception: write it as it is, and never pad a flow to reach three. Go past five only when it is absolutely needed: removing any step would hide how the consequence comes about. Never go past ten. A flow that needs eleven steps is two questions, or a situation that says too little. Write `**The flow.** N/A` only when no person or system would ever notice the defect. `N/A` is for a flow that does not exist, never for one you did not write.
- **The fix** is the validated fix, in outcome terms: the one path the validator confirmed and why it closes the case. It names no other path; the alternatives live in *Your call*. When no fix survived validation, write "No confirmed fix yet" and, in one sentence, what was tried. For a `design_is_wrong` finding this is the change to the plan — what the design would become — under the same **The fix.** label: the report headed that field *The change to the plan*, but the question keeps the label the template gives it.
- **What changes** is one sentence: where it is (the page, the endpoint, the email, or the job, by the name the user sees), what it does today, and what it does after the fix. "On the wallet list page, a wallet on three contracts shows as three rows today; after the fix it shows as one row with its contracts inside." When the fix touches only part of the product, say which part and name one part it does not touch ("Stellar only; EVM is unchanged"). When the recommendation is to leave the thing as it is, it reads `Nothing changes: <what the caller keeps seeing on the rare day>.`, never "after the fix nothing differs". For a design finding, it says what the product does under the design today and after the revision.
- **Cost** is what the fix costs, and only the fix, as a size in units: lines, files, minutes of downtime, rows touched, plus a new dependency, a new background process, or a behavior someone would notice. "A migration" alone is not a size. For a design finding this is where the size of the change to the plan goes, because it asks the user to revisit a decision rather than approve a patch. Not what the alternative would cost, not what the fix saves. When the fix is the cheap way for a rare finding, the cost states the caveat: what the caller sees on the rare day it happens. `None` is a legitimate value and is written out, never left blank.
- **Your call** is the question itself, in a few words, then the alternatives, each with its consequence on the same line. An ordinary finding offers three: **apply** the validated fix (recommended, unless there is no confirmed fix); **defer** to a follow-up (recorded, nothing changes now); **dismiss** as a non-issue (they say why; the reason is recorded). A `design_is_wrong` finding never offers *apply*, because applying its fix would be you re-deciding a design on the user's behalf: it offers **revise the design** (you write down what the design becomes, they approve or amend it, that becomes the new brief, and the change is then measured against it), **keep the design** (recorded as an accepted trade-off with their reasoning; the finding closes), or **defer**. When the fix is the cheap way for an unlikely finding (below), the alternatives are the cheap way (recommended), the full fix with what it costs, and defer, and a one-word "yes", "ok", or "accept" takes the recommended way, and so does "leave it as it is" (or the same in other words) when the recommended way is to leave it: it accepts that recommendation and is not a dismissal. Dismiss is not listed beside it: it would be a second cheap way, and a question offers one, never "leave it" and "handle it as an error" side by side. A finding ordinary use hits never gets a "leave it" or "let it fail" line. Explaining is not an alternative because it is always available: the user asks in their own words. The user may answer in their own words too; the alternatives are a convenience, not a form.

## How real it is, and what fix it earns

A finding is put to the user with how real it is, worked out from the code, the config, and the docs of the installed version, not from the worst case one can imagine: what has to be true for it to happen, and who can make it happen (anyone on the network, only someone signed in, only staff, or nobody, because a dependency must misbehave by itself). A problem ordinary use runs into, or that anyone can cause at will, is a different thing from one that needs a rare stall, a rare coincidence of timing, or a trusted person working against their own interest. Find out whether it happens today: count it in the data, the logs, or the code's limits, as far as your access allows, and put the number in the situation ("the largest list so far has 128 wallets; this matters above 5,000"), or "I have not seen this happen" when no case was found. When a count of affected customers or rows would decide the finding, get it before you ask; when that needs access you do not have, "get the count first" is one of the alternatives. How likely it is stays a fact of its own and never changes the severity, which says how bad the consequence is.

The fix at the cause usually beats a patch where the symptom shows, even when it is somewhat larger; a quicker fix wins only on evidence (the code was read, a probe was run) that it removes the trigger and does not only narrow it. When the product already solves the same problem somewhere else, read that code and consider its way; when it is not recommended, the situation says in one clause why this case is different. For a finding judged unlikely, and only then, weigh the full fix against a cheap way, and let that weighing decide. Look first at what the caller gets today when it fails, in the code or by trying it. When that failure already ends, the caller sees it, and the caller can recover (try again, or a clear next step), the cheap way is to leave it as it is, at no cost: checked this way, it is a legitimate recommendation, while "leave it" with nobody having checked what the caller gets is a warning sign. When it does not (it hangs, nobody sees it, or the caller has no way to recover), the cheap way is the smallest error handling that makes it end, show, and say what to do next: try again, or the steps to recover. A deferral is not a cheap way; it decides nothing. Weigh the code and moving parts the full fix adds against what the failure costs the caller on the rare day it happens, and lean toward the simpler system. These are not the only ways: a much smaller fix, a different place to handle it, or a way to make the problem impossible can beat both. Rarity never excuses harm the caller cannot see or undo: when the failure would lose or corrupt stored data, open a security or access gap, or return a wrong result with no error, the full fix is recommended however rare, with an honest word on how unlikely it is.

## Plain words, from a person's screen

The user reads the question away from the code, so it is told in the words of what a person sees. These rules hold for every part of the question, not only the situation:

- **The flow follows a named person.** Each step is what a customer, an operator, the person on call, or the developer who runs the tests next does, sees, or gets. A lock, a worker, a queue, a cache, or a table appears only inside a person's step, as the reason for what that person sees — never as the subject of a step of its own.
- **No internal word without its meaning.** A file, function, table, column, flag, or state name, and any internal term — lock, replica, cursor, token, worker, migration — appears only when the same sentence says in everyday words what it is. The `path:line` in the situation's last sentence is the one exception. The same holds for a name the user has not typed in this conversation: one you coined, one from the brief, a ticket, or a reviewer's report, the title of a pull request, a label you propose for the screen. Write what the thing does ("the second check that asks the network whether an old transaction landed", not "the extra check"); a label you propose comes with what it tells the customer. Never "the brief says" or "the steps above" in place of the content: say the content again.
- **Name what is on screen by its label and its page.** "The Retry button on the Requests page", never "the button": the user cannot see the screen you have in mind.
- **One concrete example.** Use real-looking values — "wallet W, frozen at 9:00:00 and unfrozen at 9:00:02" — rather than a general description of the case.
- **One decision per question.** Context from another branch, a second choice, or a design for something else goes in its own question or nowhere. A situation that lists several items and asks the user to "name the ones to change" holds several decisions: ask each. When your recommendation changed since the user last saw this subject, say so in one line.

## Numbering and order

`Question <N> of <M>`: `N` counts the findings you have asked about, from 1; asking the same one again does not raise it. `M` is the findings already asked about plus the ones still undecided. A decision does not change `M`: after the user answers `Question 1 of 6`, the next heading is `Question 2 of 6`, never `Question 1 of 5`. A finding closed before it is asked (an earlier answer settled it) lowers `M`, and the next message says so in one line. The order is the report's order: `design_is_wrong` findings first, because every other finding is measured against a plan they say was wrong; then conformance findings; then the rest from serious to minor. A finding is referred to by its heading text, never by its number.

## Heading level

In chat, nothing encloses the question, so its heading is an `###`, one level below the `##` sections of the report that preceded it.

## One question per message

- **The report is where the user sees everything.** It already lists every confirmed finding; the questions do not repeat that list.
- **A chat message carries exactly one question**, in full, in the template, followed by one line saying how many more wait after it ("Two more findings wait after this one."). Never two, never the whole list. The message says what it does, never more: if no code is being edited, it does not say a fix is being applied. Ask it, stop, wait for the answer, say it back with your take (see *Say the answer back, then give your take*), record it, and ask the next one in the next message. Rounds are as many as there are findings; there is no cap and no batching.
- **When the answer is a question**, answer it in the same plain register — more of the reasoning, the sequence, the consequence, not a switch into code-speak unless they quote symbols back at you — and then end with one sentence that names the decision still open. Show the *Your call* part again only when the user asks for it or when the options have changed. A reply that says your question back ("so you are saying X?", "just to confirm, X, correct?") gets `Yes` or `No` as the first word, then one sentence (with no, what is true instead), then one sentence that names the decision still open, and nothing else; the same rule for *Your call* holds. A reply that says the question was not understood ("what do you mean by Y?") gets one sentence on what Y is, then the question again in the full template with Y written as what it does; never the same text twice. Any other message that asks again (after a vague or partial reply) does not repeat the full template: it holds the answer to what they asked, if they asked, one line that says the finding is still open and why, and the *Your call* part. Explaining never edits anything.
- **Answers touch other findings. Carry them forward.** An answer that partly settles a later finding: rewrite that question before you ask it, say in its situation what was already settled, and remove only what that answer settled; when nothing is left, it is closed and `M` goes down. Two answers that cannot both hold (the user dismissed a finding whose fix a later accepted fix depends on): do not pick a winner and do not build both. Before the next question, say `These two answers pull against each other:` the two decisions and, in one sentence, why both cannot hold; `I recommend` which one gives way and why, where the reason is what is better for the product and never which answer came first; then a *Your call* part with each way out as a bullet, the recommended one first.
- **An answer in their own words that covers the rest** — "apply all of them", "just do everything", "the rest too" — answers every remaining ordinary question at once: record it and stop asking those. It never answers a `design_is_wrong` question. Those are asked one by one regardless, because "all of them" is an answer about the fixes they were offered, not approval of a design they have not been shown.
- **An instruction the user gave before the questions began** — when they asked for the review, or earlier in the conversation ("fix every missing test", "leave the logging alone") — answers the ordinary findings it covers in the same way. Before the first question, read every message the user sent. When you can quote their words that pick an action for a finding, record it and do not ask it. A conditional instruction ("if the fix is small, apply it") whose condition you checked and found true counts; words of scope ("all", "every") cover findings they had not seen yet. It never answers a `design_is_wrong` question, for the same reason as above. A finding you do not ask for this reason is told to the user, never dropped in silence. The message that holds the first question opens with one short paragraph for each: `**Not asking: <the finding's claim>.**`, then `You already decided this:` with their words quoted, then one sentence that starts with "So" and says what happens to the finding. After the last one comes one line: `If any of these should go another way, say so and I will ask it properly.` When the user then says otherwise, their word now is the decision.
- **After the last answer, one short message before any code changes.** One line per finding, in plain words: applied, left as it is as recommended, deferred, dismissed with the user's reason, design revised or kept; then anything still open and why. If the run settled nothing, say that plainly. Only then does code change, and only the accepted fixes and approved design changes.

## The harness question tool is not used for these

A harness question tool (`AskUserQuestion` in Claude Code, or a multiple-choice prompt elsewhere) has room for one line per option and none for a flow. These questions need the whole template, so they go in the message as markdown, and the user answers in their own words. This holds even when the harness has such a tool.

## Say the answer back, then give your take

Every reply to an answer opens this way, in plain prose, before the next question and before the answer is recorded:

- **Talk before you touch anything.** After the user replies, the first thing in your turn is text to them, before any command, file read, search, or edit. Many harnesses fold tool calls into a single line, so a turn that opens with tools looks to the user like silence: they cannot tell whether you are checking their answer, could not understand it, or went off on something else. Say the answer back first. When you are about to check something, say in the same breath what and why ("Before I sign off on that, I want to see whether the nightly job reads the same setting"), run the check, then give your take on what it found. A reply that is not an answer gets the same treatment: answer it, or say what you are about to look up, before the first tool call.
- **Say it back as what will happen.** One sentence, in your own words, on what the answer means for the product or the work: "So uploads stay pending until storage confirms the copy", not "You said yes." The user should be able to read it and say "that's not what I meant" before anything is built.
- **Then your take.** When the user took your recommendation, saying it back is enough: you gave your reasons in **The fix.** When they chose another alternative or a direction of their own, say what you think of it in a sentence or two. When you agree, say why in a few words and go on. A dismissal or a deferral is a direction of their own too: when its reason is something the code can confirm or refute ("that path is never reached", "nobody calls this yet"), check it before you take it.
- **When you have a concern, check it before you raise it.** A concern is something the answer would break, a cost the user does not seem to expect, an answer that pulls against an earlier one, or a gap between the answer and the goal the user stated. Wanting a different option for taste is not a concern: say so in passing, at most. Settle what you can at once: read the code, the config, the installed source of a dependency, the history, or the public docs, run a read-only command, or run a throwaway probe in a scratch directory that uses no network, installs nothing, writes nothing outside that directory, and is deleted once it has printed its answer. Anything past that — a network call, an install, a shared or outside service, a credential, a change to the user's files, a prototype bigger than a probe, a long or heavy run — needs the user's word first: say what you suspect, that you could not confirm it, and what the check would take, and offer running it as one of the alternatives.
- **A concern that holds keeps the question open.** Say what you found, in the product's words, and what you would do instead. Then put a short *Your call* that turns the question toward solving the concern: the ways out, your recommendation first, and the user's own answer still listed, as they gave it, with its consequence. Do not repeat the full template. A concern your check cleared is gone: say so in a few words and close the question.
- **Push back once.** When the user hears the concern and keeps their answer in direct words, it is their decision: close it as they stated it and never raise the same concern again. Their reply goes through the same doubt test as any other.
- **Write it the way you would say it.** No labels — no "How I read it:", "My take:", or bold lead-ins — no stock opener ("Got it!", "Great choice"), and no praise. Two or three sentences that run into each other are enough. The point is a conversation, not a form.

## Never answer your own question

A question put to the user is answered by the user. Do not fill in a likely answer and proceed, do not treat silence as consent, do not apply the fix because it is small or because the user is away. Only a direct answer closes a question: the user applies, defers, or dismisses the fix — or, on a design finding, revises, keeps, or defers the design — in words that leave no doubt. A vague, partial, or hedged reply ("sure, whatever you think", "fine I guess", "ok" to a question with several alternatives, unless it recommends the cheap way for a rare finding) does not: say in one line what you could not tell, and put the same *Your call* part again, alternatives included. A "leave it as it is" (or the same in other words) to a question whose recommended way is to leave it accepts that recommendation. A reply in which the user asks something back does not close the question either: answer it, then end with one sentence that names the decision still open (*One question per message*). **Test every reply before you record it.** Does it hold a word of doubt — guess, think, probably, maybe, might, suppose, whatever, not sure — or end in a question mark? Then the finding is still open and you ask the user to say which they mean, even when the same reply also holds "yes", "sure", or "ok" ("fine I guess, apply it?" is not an answer). Beyond that test, judge whether the reply picks an action beyond doubt, not whether it contains a certain word. An unanswered finding stays undecided and nothing is applied; every message says how many are open.

## The worked example

Nothing in it can be removed without losing something the reader needs.

```markdown
### Question 1 of 6 — A failed upload leaves a record marked ready with no file behind it

**The situation.** This branch added it. The upload handler saves the record
as "ready" first and then copies the file to storage. The agreed brief says
nothing about the order, so this is a defect in how the work was done, and
only you can weigh the fix against your release. Any user can hit it when
storage fails; I have not seen that happen. Found at
`internal/media/upload.go:88`, rated serious, by the Data Integrity
Prosecutor.

**The flow.**

1. A user uploads a file. The record is saved as "ready".
2. The copy to storage fails halfway. Nothing is logged.
3. Anyone opening the record later gets an error with no explanation.

**The fix.** Mark the record ready only after storage confirms the copy, and
log the failure with the record's ID. The validator confirmed it.

**What changes.** On the upload page, a failed copy today leaves a record
marked ready that errors when opened; after the fix it never shows as ready,
and successful uploads are unchanged.

**Cost.** About ten lines in one file. No migration, no new dependency.

**Your call:** apply, defer, or dismiss?
- Apply (recommended): the fix lands with the other accepted fixes
- Defer to a follow-up: recorded, nothing changes now
- Dismiss as a non-issue: say why; the reason is recorded
```

## Red flags — the question is not in shape

- A bold label missing, renamed, reordered, or a heading without a number — including **The fix.** renamed to *The change to the plan* on a design finding
- A question sent without the line saying how many more wait after it
- A heading that is a topic ("Retry policy"), a charter name, or a code identifier instead of a claim
- A sentence that stops making sense when its code names, or a name the user never typed, are taken out; "the brief says" or "the steps above" in place of the content; a flow step that only a reader of the code could follow, or a reference to something only you saw
- A flow step whose subject is a lock, a worker, a table, or another process instead of what a person does or sees; an internal term with no everyday meaning in the same sentence; a screen element named without its label and its page
- Two decisions in one question, or another branch's design carried into it; a situation that lists several items and asks the user to "name the ones to change"; a situation that does not open with where the code comes from
- A flow written as prose instead of numbered steps, a flow padded with a step that describes nothing real, a flow over five steps that was not absolutely needed, a flow over ten steps, or `N/A` on a defect that someone would notice
- A question treated as answered after a reply that was vague, partial, hedged with a word of doubt, or a question back; a reply that said the question back answered with anything but `Yes` or `No` first, or with more than one sentence besides the closing one that names the decision still open, or with the *Your call* part pasted again when the user did not ask for it and the options had not changed; the same text sent again after the user said they did not understand it
- Two answers that cannot both hold, resolved by you instead of put back to the user
- A finding asked without what triggers it, who can reach it, and how likely that is, or with no number and no "I have not seen this happen", or with how likely it is folded into its severity; a claim about the business with no source; a complex fix for an unlikely, recoverable finding with the cheap way never weighed; "leave it" recommended without checking what the caller gets today when it fails; dismiss listed beside a cheap way, or "leave it" and "handle it as an error" side by side; a cheap way offered for a problem ordinary use hits, or for lost data, a security gap, or a silently wrong result
- A cost left blank, a cost with no size in units, a cost that prices the alternative, a *What changes* line that does not say where, today, and after (or, when the recommendation is to leave it, `Nothing changes:` and what the caller keeps seeing), or a fix that describes a second path
- Two questions in one chat message, or a chat message that lists every open finding
- A `design_is_wrong` question that offers *apply*, or one answered by a blanket "all of them"
- A question asked through `AskUserQuestion` or any harness question tool
- A question written without its word count noted, or a fact repeated between the situation and the fix or cost
- A question whose prose runs over its word limit, or whose *Your call* has more than four alternatives
- Code edited before the last question is answered
- An answer recorded with no sentence saying back what it means, or a different alternative or direction of the user's own recorded with no take on it
- A concern kept to yourself, raised unchecked when a read could have settled it, or raised a second time after the user kept their answer
- A turn after the user's reply that opens with a command, a file read, or an edit instead of text to the user
- A reply to an answer written with labels ("How I read it:", "My take:"), a stock opener, or praise
- A short-form question on a subject the user had not raised, with a term they never used, with more than two ways to go, or sent again in the short form after they asked for context
