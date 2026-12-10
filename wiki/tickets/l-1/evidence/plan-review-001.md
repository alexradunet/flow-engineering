---
type: evidence
ticket: L-1
date: 2026-12-10
plan-sha256: bf785df0ff0fd8eef03c93373e3150594e3669f74e30b038ad4615004e3b26e2
mode: attacker
rounds: 1
---
# Plan review L-1 001

## Open blockers

## Concerns

- Attacker: the hooks page was read only in part (the first 100,000 characters). Evidence: Step 1. Done: Step 1 reads the full page before the test is written.
- Attacker: 3 assumptions need a run: the count line prints under `npm test` with several files and with no terminal; the control passes on a machine with a global `core.hooksPath`; the hook file of this clone stays the same with `GIT_DIR` in the environment. Evidence: plan.md Details. Done: I run all 3 in Evidence Testing.

## Resolved

- Attacker, blocker: action 4 stayed "not stopped" after its own fix, because the stop rule did not read `onFailure: "block"`. Evidence: plan.md Details, action 4; hooks page, `onFailure`. Done: the stop rule now includes a non-zero exit with `onFailure: "block"` on the hook object, and H4 states the rule with and without `onFailure`.
- Attacker, blocker: the clean environment reached only the child processes, and `ensureHook` runs in the test process. A global `core.hooksPath` or a `GIT_DIR` from a hook could break the control or write the hook file of this clone. Evidence: `pre-push.mjs` `ensureHook`; `tests/pre-push.test.mjs` lines 17 to 18. Done: Details sets the environment of the whole process at the top of the file, with `clearGitEnv`.
- Attacker, concern: actions 2 and 3 are also the documented paths of the user in a terminal. Evidence: `docs/baseline.md` lines 105 and 106. Done: new risk, a Preserve line in `story.md`, and test names "a caller with no adapter (person or agent)".
- Attacker, concern: the baseline already has rows for actions 1 to 3. Evidence: `docs/baseline.md` lines 102, 104, 124. Done: Step 3 links those rows and adds one row for action 4 and the summary; Step 1 updates the "Changelogs and docs read" line.
- Attacker, concern: the E-017 `Decision` field holds a deferral. Evidence: `register.md`, E-017. Done: Step 3 adds the result after the deferral and keeps it.
- Attacker, concern: a `hooks.json`-only check for action 4 was not rejected. Done: rejected in Decisions with its reason.

## Rejected
