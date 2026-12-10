---
type: review
ticket: L-1
gate: Shippable?
updated: 2026-12-10
---
# Review L-1: Test which gates hold with no Claude Code hook

Result: `npm test` now measures the core rule "No gate depends on an adapter" ([scope.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/scope.md), line 25). With no Claude Code hook, a gate stops 0 of 4 risky actions, and the test pins this count.

Risk: 🟢 low: a test file and 2 documents change. No file under `plugins/` changes (`git diff --stat ee04cda..fe8dd22 -- plugins` is empty).

Need from you: GO on Shippable?. The config has `repo.changeName: none` (no change requests), so GO also approves the push to `main`. Then I rebase on `origin/main`, run `npm test` again, and push.

Note: the review fixes (commit `fe8dd22`) and a baseline text fix from the cold read (commit `d5f48f4`) came after the reviewed head `30d0d27`. No second reviewer read them.

## Changes

- Tests: a new conformance test of the gate guard with no adapter, added to the `test` script. Files: [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/tests/no-adapter.test.mjs), [package.json](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/package.json). User impact: `npm test` has 6 more tests and prints the count.
- Baseline: the docs read on 2026-12-10, 3 gap rows that link their action of the test, and one new row for the summary and action 4. Files: [baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/baseline.md). User impact: none.
- Register: E-045 and E-017 name ticket L-1 and the count. The E-017 deferral stays. Files: [register.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/register.md). User impact: P1 of [run 2026-12-10-2](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/runs/2026-12-10-2.md) waited for P4 of [run 2026-12-10](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/runs/2026-12-10.md), so it can now be decided.

## Tests run

- `node --test tests/no-adapter.test.mjs`: 6 pass, "stopped with no adapter: 0 of 4" ([evidence](evidence/2026-12-10-proof-runs.md))
- `npm test`: 374 pass, 0 fail ([evidence](evidence/2026-12-10-proof-runs.md))
- Mutation with `onFailure: "block"`: 1 of 4, 2 tests fail, so the pin catches the fix ([evidence](evidence/2026-12-10-proof-runs.md))
- Hostile Git environment (global `core.hooksPath`, `GIT_DIR` of the clone), run by you: 6 pass, hook file unchanged ([evidence](evidence/2026-12-10-proof-runs.md))

## Findings

Code review: [evidence/code-review-001.md](evidence/code-review-001.md)

- high (major in the report): the edit of `docs/baseline.md` split an existing row, and its workaround cell was lost. Fixed in `fe8dd22`: the cell is back, and each line of the table (header, separator, and 35 rows) has 3 cells.
- low: action 4 could pass with no real failure, and read hooks of other types and matchers. Fixed in `fe8dd22`: it asserts the failure, reads only the Bash command hooks, and counts a process that cannot start.
- low: a pinned push result did not check that the ref landed. Fixed in `fe8dd22`.
- low: action 2 relied on the control test in another repository. Fixed in `fe8dd22`: it shows the deny in its own repository first.
- low: `GIT_TEMPLATE_DIR` could copy a hook file into the test repository; the order of the count test was not stated. Fixed in `fe8dd22`: the variable is cleared, `git init` uses an empty template, and a comment states the order.
- low: the reviewer proposed a test that checks the cell count of each baseline table. Rejected: outside the scope of this ticket; it fits a later change of `tests/writing.test.mjs`.

## Not checked

- `nix flake check -L`: not run in this session. It runs the same `npm test`, and the reviewer read the flake for network and tool needs.
- A real harness with no Claude Code hook (Codex CLI, OpenCode, Pi): out of scope. Action 4 is a stand-in for a hook process that fails in a harness: the test runs the hook command with a missing script.
- The [hooks page](https://code.claude.com/docs/en/hooks.md) was read in part (about 40%), with the sections on hook fields, exit codes, and failure (see the "Changelogs and docs read" row of the baseline).
- The review fixes in `fe8dd22` were not read by a second reviewer.
- Run 3 (TAP reporter) has no hash check of the hook file.
