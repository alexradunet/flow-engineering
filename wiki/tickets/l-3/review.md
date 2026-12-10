---
type: review
ticket: L-3
gate: Shippable?
updated: 2026-12-10
---
# Review L-3: Remote wall, soft local gates

Result: GitHub refuses a direct push to main (GH013, "Changes must be made through a pull request"), and this repository ends each ticket in a pull request. The conformance test names actions 2, 3, and 4 "not stopped locally, by design" and prints `stopped with no adapter: 1 of 4`. The docs state the model and its 3 limits.

Risk: 🟡 medium: no plugin file changes, but the ticket flow of this repository changes, and this pull request is its first run.

Need from you: GO on Shippable?, and 1 decision. Then I push the ticket branch, and you open the pull request.

Decision 1: Accept Check 2 as run with the safe probe (an empty commit on `origin/main`), not the plan form (`HEAD:main` from the ticket worktree)? Recommended: yes. Run 1 landed only an empty commit on main; the plan form would have put the ticket on main.

## Changes

- Config: `changeName: PR`. The ticket skill then ends each ticket of this repository in a pull request that the user merges, not in a push to main. Files: [repo.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/balaur/config/repo.md). User impact: you open and merge a pull request for each ticket.
- Test: the names and comments of actions 2, 3, and 4 (a push with `--no-verify`, `gate-approve` from a plain shell, a failed pre-tool hook), and the count message. The assertions do not change. Files: [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/tests/no-adapter.test.mjs). User impact: none.
- Docs: "Core rule" and "Human gates" of `scope.md`, the baseline rows (head, `changeName: none`, the 2 gap rows, click-check 79), and the `Balaur:` lines of E-044 and E-045. They say that the branch rule of the code host is the hard gate, that the user reads the code diff of each pull request, and the 3 limits: the token of the user can merge a pull request through the host API; it can change or delete the rule; branch protection depends on the price plan, and Balaur does not check that the rule is set. Files: [scope.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/scope.md), [baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/baseline.md), [register.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/register.md). User impact: you keep the ruleset active and read the code diff of each pull request.
- Host (by the user, outside the repository): a GitHub ruleset on main that requires a pull request. The user gave no summary of it; the refusal of run 2 names the rule ([run 2](evidence/2026-12-10-check-2-run-2.md)).

## Before and after

- Before: a push to main from the ticket worktree released the ticket, and a push with `--no-verify` reached the remote with no gate check ([baseline](evidence/2026-12-10-baseline-1.md), test 4).
- After: GitHub refuses a direct push to main ([run 2](evidence/2026-12-10-check-2-run-2.md)). Main changes through a merged pull request, or through the 3 limits above.

## Tests run

- Check 1, `tests/no-adapter.test.mjs`: 7 of 7 pass, `stopped with no adapter: 1 of 4` ([evidence](evidence/2026-12-10-check-1.md))
- `npm test` at b99e4dc (the head after the rebase): 376 of 376 pass ([evidence](evidence/2026-12-10-check-1.md))
- `nix flake check -L` at b99e4dc: all checks passed, x86_64-linux ([journal](journal.md))
- Check 2, probe push of an empty commit to main: run 1 landed (e145cb0, now on main), after the user said that the ruleset was set; the user corrected the ruleset; run 2 was refused ([run 1](evidence/2026-12-10-check-2-run-1.md), [run 2](evidence/2026-12-10-check-2-run-2.md), [proof](proof.md))

## Findings

Code review: [evidence/code-review-001.md](evidence/code-review-001.md), at head 21bba95 (before the rebase).

- medium: the wiki page [Balaur gate guard](../../gate-guard/balaur-gate-guard.md) still names the old rule (lines 16, 34, 36). Rejected for now: the plan changes canonical wiki pages at Close (Learned?) ([plan](plan.md), step 3).
- medium: `docs/baseline.md` line 126 and the test head comment quoted the old rule. Fixed in 109c323, which is adc8031 after the rebase.
- medium: the docs did not say that the ticket flow of this repository changes. Fixed in the same commit (baseline version row).
- medium: the docs did not say that the rule can be unset. Fixed in the same commit (`scope.md`: Balaur does not check the rule; a refused push proves it).
- low: the L-3 sentence came first in the `changeName: none` row. Fixed in the same commit.

Code review: [evidence/code-review-002.md](evidence/code-review-002.md), at head b99e4dc (the head of this gate). 0 blockers.

- medium: the wiki page "Balaur gate guard" (lines 16 and 33) keeps the old rule and the "conformance check" line. Rejected for now: Close updates it (see above).
- medium: E-017 in `register.md` (line 241) says "The fix belongs in the core"; L-3 decides the opposite. Rejected for now: Close adds an L-3 note there, with the wiki page. It is a dated decision record of an earlier run.
- medium: `changeName: PR` changes no code path, and `AGENTS.md` says "A push of `main` is a release". Rejected: the docs say that the branch rule is the hard part and that Balaur does not check it. A release is still a change of `main`; it now comes from a merge. Close names this in the wiki page.
- low: the count "1 of 4" is in 4 places and can drift. Rejected: the test fails when the count changes, and a fix ticket then changes the docs.
- low: click-check 79 can never close in this repository. Rejected: it is a check of the `none` flow for other repositories; the note says why this one cannot run it.

## Not checked

- No second code review after the fixes: commit adc8031 changes only docs text and a test comment.
- `nix flake check -L` ran only for x86_64-linux; the other systems were omitted.
- The ruleset settings: the user gave no summary.
- The hook file of this clone changed between test runs (6b7886b1 to 2c6c808c), outside any test run; each test run left it as it was. The cause is not known ([evidence](evidence/2026-12-10-check-1.md)).
- No test covers the ticket flow with `changeName: PR` in this repository; the merge of this pull request is the first run.
- `docs/research/runs/2026-12-10.md` keeps the old rule: it is the record of that research run.
