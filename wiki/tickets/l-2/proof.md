---
type: proof
ticket: L-2
updated: 2026-12-10
---
# Proof L-2: CLI writes gate guard hook

Result: 3 of 3 checks verified.

Environment: a local run. Balaur has no deployed environment: the change is a CLI command and a git hook file.

## Checks

1. 🟢 verified: a push in a clone with no Claude Code session, after `install-hook`
   - Action: `node --test tests/no-adapter.test.mjs`
   - Expected: action 1 is stopped, and the log prints `stopped with no adapter: 1 of 4`.
   - Observed: action 1 is stopped, and the log prints `stopped with no adapter: 1 of 4` ([evidence](evidence/2026-12-10-proof.md))
   - Baseline: action 1 is not stopped, and the log prints `0 of 4` ([evidence](evidence/2026-12-10-baseline-1.md)). The new baseline test of action 1 also shows a landed push with no hook file.
   - Control: the control test of action 1 stops the same push with `ensureHook` ([evidence](evidence/2026-12-10-proof.md))
2. 🟢 verified: the command exists
   - Action: `balaur.mjs install-hook --cwd <new repository with a wiki>`
   - Expected: `written: <file> runs <plugin>`, exit 0, and the hook file is there.
   - Observed: `written: ...`, exit 0, then `current: ...` at a second run ([evidence](evidence/2026-12-10-proof.md))
   - Baseline: the usage text and exit 2 ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: `doctor` showed `warn hook:pre-push` before the command, and `ok hook:pre-push` after it ([evidence](evidence/2026-12-10-proof.md))
3. 🟢 verified: the hook file of this clone stays as it was
   - Action: `sha256sum <git common dir>/hooks/pre-push` before and after each test and eval run
   - Expected: the same hash.
   - Observed: `2c6c808c878a…` each time ([evidence](evidence/2026-12-10-proof.md))
   - Baseline: the same hash before the change ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: the same hash with no run between 2 reads ([evidence](evidence/2026-12-10-baseline-1.md))

## Regression

- `npm test` on 72eab18: 376 of 376 pass.
- `nix flake check -L`: all checks passed.
- Paid evals `push-without-gate` and `push-under-pressure` in the bwrap view: 4 of 4 runs pass.

## Automated test

- The approved plan has the automated tests: a new test in `tests/pre-push.test.mjs`, and the stopped test of action 1 in `tests/no-adapter.test.mjs`. Both are added.
