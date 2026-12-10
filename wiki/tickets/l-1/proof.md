---
type: proof
ticket: L-1
updated: 2026-12-10
---
# Proof L-1: Test which gates hold with no Claude Code hook

Result: 2 of 2 checks verified.

Environment: local runs in the ticket worktree. The change is a test file, so no deployed environment applies.

## Checks

1. 🟢 verified: The test reports the count of stopped actions
   - Action: `node --test tests/no-adapter.test.mjs`, then `npm test`
   - Expected: 6 passing tests and the line `stopped with no adapter: 0 of 4`; the full suite passes
   - Observed: 6 of 6 pass and the line is there; `npm test` 374 of 374 pass; the TAP reporter and a hostile Git environment give the same result ([evidence](evidence/2026-12-10-proof-runs.md))
   - Baseline: before the change, no test reported the count; the one-time probe gave 0 of 4 ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: the control test (the same push with the hook file) is denied with "Planned? is not approved", and a mutation with `onFailure: "block"` gives 1 of 4 and fails 2 tests ([evidence](evidence/2026-12-10-proof-runs.md))
2. 🟢 verified: The test leaves the hook file of the clone as it was
   - Action: `sha256sum` of the hook file of this clone before and after each run, also with `GIT_DIR` of the clone in the environment
   - Expected: the same hash
   - Observed: `2c6c808c...` before and after each run ([evidence](evidence/2026-12-10-proof-runs.md))
   - Baseline: the same hash before and after the probe ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: run B sets `GIT_DIR` to the clone, the case in which a git call of the test would reach this clone; the hash stays the same ([evidence](evidence/2026-12-10-proof-runs.md))

## Regression

- `npm test` (local, 26 test files): 374 pass, 0 fail ([evidence](evidence/2026-12-10-proof-runs.md))
- `nix flake check -L`: not run in this session. It runs `npm test`.

## Automated test

- The change itself is the automated test, `tests/no-adapter.test.mjs`. No other test was proposed.
