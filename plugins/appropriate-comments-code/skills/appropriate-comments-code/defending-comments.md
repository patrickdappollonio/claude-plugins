# Defending comments — the removal test, worked through

Read this file on first use of the skill in a session, and again before giving a verdict on any flagged comment or writing a comment about your own fix. `SKILL.md` carries the rules in full under *Start every pass with a comment inventory*, *Defending comments: the removal test*, and *The final message*; this file shows them applied.

## What a defending comment looks like

A defending comment says why a piece of code has to be there or has to stay as it is: a guard, a call that must come first, a wait, a rounding step, a special case, a workaround. It usually carries a trigger word ("important", "must", "never", "otherwise", "do not remove") and a reason that points somewhere else in the code. Agents write these to justify a fix, and a future reader takes them as settled. They are often the visible end of a quick fix: the real problem sits in another function, and the comment is what stops the next editor from noticing.

The three questions, in order:

1. **The removal test.** Hide the comment. Would an obvious edit to the bare code undo the fix, with nothing failing? If yes, only the comment holds the fix up. If a test fails instead, that test holds the quick fix in place; it does not clear the comment.
2. **What breaks, and where is the cause?** A requirement on the behavior, a problem caused in code the project owns, a fixed wait in the project's own code (a candidate whatever causes the delay), or a problem caused outside the project. The answer here, not the removal test, decides whether the comment is a root-cause candidate.
3. **Fixed in this pass, or too big?** The three conditions in `SKILL.md`: inside the change, no test on the starting commit edited, nothing outside the change behaves differently.

## Six shapes

### A step every caller must take, that the callee could take itself

```python
# IMPORTANT: lower_email() must be called before register(), otherwise duplicate accounts are created
account = registry.register(lower_email(email))
```

Removal test: hide it, and the next caller of `register` skips `lower_email`. Nothing fails. Only the comment holds it up. What breaks: two accounts for one address. The cause: `register` compares addresses as given, and `register` is in this repository. Root-cause candidate. Real fix: `register` lowers the address itself, and the callers stop doing it.

Wrong verdicts: moving the comment onto `register` as "callers lower the address first" (still a caller doing the callee's job; calling it a caller obligation does not make it one, because the callee can meet it itself); asserting in a test that `register` does not lower addresses (pins the quick fix). If a test on the starting commit already pins that `register` does not lower addresses, the real fix edits that test, so it is too big: the comment stays as it is, and the candidate says which test pins the current behavior.

### A guard for a value the project's own code produces

```go
// Important: must check for nil here because the config loader returns nil
// when the file is empty.
if cfg == nil {
	cfg = &Config{}
}
```

Removal test: hide it, and the guard looks like dead defensive code; someone removes it and the empty-file case panics. What breaks: a nil config from the loader. The cause: the loader, in this repository. Root-cause candidate. Real fix: the loader returns an empty `Config` for an empty file, and the guard goes.

Wrong verdict: rewording to "The loader returns nil for an empty file." That is now a true fact, and it still defends the same quick fix. The audience changed; the problem did not.

### Rounding to cover float money

```python
# Important: round each line, or the total drifts by a cent
total += round(qty * price, 2)
```

Removal test: hide it, and "round once at the end" looks like a cleanup; totals then go a cent off. What breaks: binary floats cannot hold cents exactly. The cause: money is stored as floats, in this repository. Root-cause candidate. Real fix: keep money in integer cents or a decimal type. That changes outputs and stored values, so it is almost always too big for the pass: the comment stays, and the candidate says why.

### A fixed wait standing in for a condition

```python
client.publish(event)
# Must wait: the cache needs about 300ms to refresh. Do not remove this sleep.
time.sleep(0.3)
return client.read(key)
```

Removal test: hide it, and the sleep is the first thing anyone deletes. What breaks: the read sees stale data. The cause is outside (the cache refreshes late), but the fixed wait is in the project's own code, and a fixed wait is a candidate whatever its cause. Root-cause candidate. The real fix waits for the condition (read until the new value is there, with a deadline) instead of guessing a time. It changes timing and behavior, so it is usually too big.

Wrong verdicts: a test that asserts a sleep sits between the two calls (it pins the guess, and the next editor who lowers the number breaks nothing in the test); rewording to one line of fact and calling the coupling "acceptable"; calling it "a fact from outside" because the client offers no call that shows the condition. When the client is generated and must not be edited by hand, the comment still stays exactly as it is and the candidate is reported: the real fix lives in the project's own calling code, in the API description the client is generated from, or with the service's owner.

### A limit from outside the project

```python
# The search API rejects pages over 100 results.
MAX_PAGE = 100
```

Removal test: hide it, and someone may raise the number. But the cause is the API's rule, which the project cannot change, and the code is a limit, not a fixed wait. Not a candidate. The comment is a fact from outside the code, already one line above a named constant: kept. If an editor could raise it and nothing would fail, a test that a request never asks for more than `MAX_PAGE` is the check.

### A requirement on the behavior

```go
// never log the token
logger.Info("authenticated", "user", u.ID)
```

Removal test: hide it, and someone may add the token to the log line. What breaks: a secret reaches the logs. That is a requirement, not a problem the code absorbs. Not a candidate. Remedies in order: make the token impossible to log (a type whose `String` method prints a mask), else an assertion in the test that already runs the code that the log output never carries the token, then one line of fact. An assertion added and the line reworded is one verdict, `enforced`, counted once in the totals.

## A filled-in final message

```text
Comment inventory: 12 in scope, 5 flagged → kept 2, rewritten 1, deleted 4, moved 0, enforced 1, fixed at the cause 1, kept pending your choice 3; 3 in test files left alone.
accounts/registry.py:41   "important", "must"  → kept pending your choice (candidate 1)
accounts/registry.py:88   "must"               → kept pending your choice (candidate 1)
config/load.go:22         "must"               → fixed at the cause (candidate 2)
billing/total.py:9        "important"          → kept pending your choice (candidate 3)
auth/login.go:30          "never"              → enforced by TestLogin (log output checked for the token); 1 line kept

Root-cause candidates:
1. accounts/registry.py:41 (also accounts/registry.py:88, and importers/csv.py:17 outside this change) — defends: callers must lower the email before register(), or one address gets two accounts. Real fix: register() lowers the address itself and callers stop. Too big: test_register_keeps_case on the starting commit pins the current behavior. Comment kept as is; no test pins the quick fix. Your choice: remove the comment anyway, or have agents propose a fix (`planning-flow-quick` is installed and can run it when you say so).
2. config/load.go:22 — defends: a nil check for the empty-file case. Real fix: Load returns an empty Config for an empty file. Fixed in this pass: the loader returns an empty Config, the guard and its comment are gone; both were added by this change, and every test on the starting commit passes unedited.
3. billing/total.py:9 — defends: per-line rounding so the total is not a cent off. Real fix: keep money in integer cents. Too big: totals and stored prices change for every caller. Comment kept as is; no test pins the quick fix. Your choice: remove the comment anyway, or have agents propose a fix (same offer as 1).

Long-comment ledger: no comment over two lines in the change.
```

With nothing to report, the first two blocks are one line each: `Comment inventory: no comments in scope.` and `Root-cause candidates: none.`
