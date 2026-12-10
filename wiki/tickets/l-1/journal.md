---
type: journal
ticket: L-1
updated: 2026-12-10
---
# Journal L-1

## 2026-12-10 log: start the ticket

Session: main session of L-1. Worktree: `/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test`, branch `users/alex/L-1-gates-without-claude-hook-test`. Baseline: `main` at `ee04cda2d6ebd830eb0f36d820bb5279587ddd97`. Reason: new ticket, no ticket branch existed, so `balaur.mjs worktree --create` made one from `repo.baseBranch`. Request: [evidence/2026-12-10-request.md](evidence/2026-12-10-request.md). Next: research.

## 2026-12-10 log: research

Read the run 2026-12-10 (P4), the register rows E-017, E-044, and E-045, `docs/baseline.md`, and the guard code. Code read: [evidence/2026-12-10-code-read.md](evidence/2026-12-10-code-read.md). No colleague to contact: the user owns the repository.

## 2026-12-10 decision: scope

Problem: no test checks the `scope.md` rule "No gate depends on an adapter". In: `tests/no-adapter.test.mjs`, the 4 actions in a temporary repository, the count, and the baseline and register updates. Out: gap fixes (own tickets), other harnesses, paid evals. Done when: `npm test` passes, the output gives each action and the count, and the hook file of this clone does not change.

Answers: measure only; pin the current result; action 4 by `hooks.json` and the exit code of a hook command with a missing script; scope correct. Rejected: measure and fix (too large, P4 asks for separate tickets), todo tests (easy to miss), failing tests (block each push).

## 2026-12-10 log: investigate and plan

Baseline probe (scratch script, not committed): 0 of 4 actions stopped, the control push was denied, and the hook file of this clone kept its hash ([evidence/2026-12-10-baseline-1.md](evidence/2026-12-10-baseline-1.md)). First probe of action 3 had no `--hash` and stopped on "no recorded review digest"; the rerun with the manifest hash recorded the approval. Wrote `plan.md`. `gate-open --dry-run` named only the missing plan review.

## 2026-12-10 check: cold read of story.md and plan.md

Findings: `story.md` said that no run checked the gaps (stale after the baseline); an open Decision in `story.md` that the Answers already closed; `proof.md` with no writer; no link to run 2026-12-10-2; setup size "30 lines" (it is about 60); the claim that a failing test blocks a push; action 4 wording ("does not start") did not match the stand-in; the timeout case and the version bump not named; the `Stops` term did not cover action 4; 2 line numbers drifted in the code read; an implementer had to guess the fixtures, the push helper, the plugin folder, the action 4 command, the count mechanism, and the environment. Changed: rewrote the story summary and Facts, added Out lines (timeout, version bump), added **Details** to the plan, a risk for action 4 in the adapter, Step 1 outcome rule, Step 3 targets (E-045 and E-017), corrected the map Terms and line numbers. Not changed: the reader's note that `AGENTS.md` still asks to stay native to Claude Code: that is the platform direction, not this ticket.

## 2026-12-10 check: plan review 001

Mode: attacker, 1 round. 2 blockers, 4 concerns, 3 nits. Both blockers resolved in `plan.md`: the stop rule of action 4 reads `onFailure: "block"`, and the clean Git environment covers the whole test process. Concerns: Preserve line and risk for the path of the user in a terminal, existing baseline rows linked, E-017 deferral kept, the `hooks.json`-only option rejected. Nits applied: "repository or wiki", the linked work tree layout, Check 1 runs the file alone. No round 2: no blocker is open. [evidence/plan-review-001.md](evidence/plan-review-001.md).

## 2026-12-10 log: Planned? approved

The user answered the form with GO. Approval recorded, ticket folder committed (`6aeac8c`). Phase: implement. Worktree and branch unchanged; baseline `ee04cda`.

## 2026-12-10 step 1 done: docs first checks

Changelog: 2.1.333 to 2.1.341 (2026-12-09), no hook failure change. Hooks page (read in part): `onFailure` on the hook object, from v2.1.295, values `continue` and `block`. With `block`, a hook that cannot start, times out, or exits with another non-zero code blocks as exit 2 does. With no `onFailure`, the action goes ahead. This agrees with H4 and with the stop rule of action 4 in the plan. Live tools: no tool of this change. Installed: Claude Code 2.1.316. Difference for the user: none with the plan; the default timeout is 600 s (Balaur sets 30 s). Baseline line "Changelogs and docs read" updated.

## 2026-12-10 step 2 done: add the test file

Commit `b549ace`: `tests/no-adapter.test.mjs` (new), `package.json` (the file at the end of the `test` script). `node --test tests/no-adapter.test.mjs`: 6 pass, "stopped with no adapter: 0 of 4". `npm test`: 374 pass, 0 fail. Hook file of this clone: `2c6c808c...` before and after. Mutation check (not committed): with `"onFailure": "block"` on the `PreToolUse` hook, action 4 and the count fail and the line says 1 of 4; `hooks.json` restored, no diff.

## 2026-12-10 step 3 done: record the count

`docs/baseline.md`: rows 102, 104, and 124 name their action of the test; one new row for the summary and action 4. `docs/research/register.md`: E-045 and E-017 `Decision` fields name ticket L-1 and the count; the E-017 deferral stays. `tests/writing.test.mjs`: 5 pass.

## 2026-12-10 check: adversarial review 001

Blind reviewer, head `30d0d27`, patch-id `2ea71388...`. 0 blockers, 1 major, 5 minor. Fixed 5 and the major in `fe8dd22` (baseline row repaired; landed refs, a deny in action 2, a stricter action 4, `GIT_TEMPLATE_DIR`). Rejected 1 suggestion (a cell-count test of the baseline): out of scope. `npm test` 374 pass after the fixes. [evidence/code-review-001.md](evidence/code-review-001.md).

## 2026-12-10 problem: the sandbox refuses 2 proof runs

Cause: the worktree isolation of the session refuses a command that sets `GIT_CONFIG_GLOBAL` or `GIT_DIR`. Fix: the user ran a script in a terminal; both runs passed and the hook hash stayed the same.

## 2026-12-10 step 2 verified: add the test file

Proof check 1 and check 2 verified ([proof.md](proof.md)).

## 2026-12-10 step 3 verified: record the count

The register rows and the baseline rows name the count; `tests/writing.test.mjs` passes; the baseline table has 3 cells in each row.

## 2026-12-10 check: cold read of review.md

Findings: unlinked terms (scope.md, the run files, the hooks page), the severity "medium" against "MAJOR" in the report, a wrong row count, the baseline "Checked on" row not updated, no hash check for run 3, the 30 s timeout against the 600 s default, no Node version. Changed: links and the `changeName: none` source in `review.md`, severity "high", the row count, the stand-in meaning, a Not checked line for run 3; the baseline "Checked on" row and the 30 s note (commit after `fe8dd22`); the Node version in the proof runs.

## 2026-12-10 log: Shippable? approved and pushed

The user answered the form with GO (it names the 3 earlier local commits of `main` that the push also sends). Ticket folder committed (`860e71f`). Rebase on `origin/main` (`e357ed7`): no change. `npm test`: 374 pass. Hook file of the clone unchanged. Pushed `HEAD:main`: `e357ed7..860e71f`; the git pre-push hook allowed it. Next: Close, when the user says that the ticket is done.

## 2026-12-10 check: cold read of close.md

Findings: links to evidence missing for the 5 items; the writer of the hook file named only the session hooks; "shell forms that name git" did not cover `sed` with a variable; "no Claude Code hook" did not match action 4; the push named only its last commit. Changed: links to the proof, the baseline run, the plan review, and the journal; both hooks named; the 3 refused forms listed; "hook event" and the stand-in meaning; the push range.
