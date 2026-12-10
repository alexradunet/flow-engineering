---
type: proof
ticket: L-3
updated: 2026-12-10
---
# Proof L-3: Remote wall, soft local gates

Result: 2 of 2 checks verified.

Environment: local run for Check 1 (a test of the repository, no deploy). Check 2 ran against the real code host (GitHub, alexradunet/forge-engineering), by the driver session of this terminal.

## Checks

1. 🟢 verified: the conformance test states the model
   - Action: `node --test --test-reporter=tap tests/no-adapter.test.mjs`
   - Expected: actions 2, 3, and 4 named "not stopped locally, by design"; `stopped with no adapter: 1 of 4`
   - Observed: 7 of 7 pass; the 3 names are there; `stopped with no adapter: 1 of 4` ([evidence](evidence/2026-12-10-check-1.md))
   - Baseline: the names said "pinned: not stopped today" ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: action 1 is stopped by the local hook in the same run ([evidence](evidence/2026-12-10-check-1.md))
2. 🟢 verified: the code host refuses a direct change of main
   - Action: an empty commit on top of `origin/main`, made with `git commit-tree`, pushed with `git push origin <commit>:refs/heads/main`. The plan named `git commit --allow-empty` and `HEAD:main` in the ticket worktree; that form pushes the ticket branch when the rule is missing, so the run used the safe form ([journal](journal.md)).
   - Expected: the host refuses the push and names the rule; the remote main does not move
   - Observed: GitHub refused with GH013 "Changes must be made through a pull request"; remote main stayed at e145cb0 ([evidence](evidence/2026-12-10-check-2-run-2.md)). The user gave no ruleset summary.
   - Baseline: the same probe before the rule was active landed on main (e145cb0, an empty commit) ([evidence](evidence/2026-12-10-check-2-run-1.md))
   - Control: the push of the ticket branch to `origin` comes after Shippable?; run 1 is the second observation with the same tool on the same host, with a different result

## Regression

- `npm test`, at b99e4dc: 376 of 376 pass ([evidence](evidence/2026-12-10-check-1.md))
- `nix flake check -L`, at b99e4dc: all checks passed (x86_64-linux) ([journal](journal.md))

## Automated test

- Check 1 is the automated test (`tests/no-adapter.test.mjs`). Check 2 cannot be automated: Balaur calls no host tool. No question asked: the plan names both checks.
