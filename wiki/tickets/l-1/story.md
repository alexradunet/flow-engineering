---
type: story
ticket: L-1
gate: Planned?
updated: 2026-12-10
---
# Story L-1: Test which gates hold with no Claude Code hook

Problem: The core rule of `scope.md` says that no gate depends on an adapter. No test in `npm test` measures this. A one-time baseline run stopped 0 of 4 risky actions with no Claude Code hook.

Scope: We add one test file that runs the 4 actions in temporary repositories with no hook event, and reports the count. We close no gap.

## Problem

Balaur moves to a harness-neutral core ([scope.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/scope.md), line 25: "No gate depends on an adapter"). The gate guard has 2 layers: a git pre-push hook and a Claude Code `PreToolUse` hook ([map.md](map.md)). Evidence row E-045 says that 3 parts of the guard hold only in Claude Code ([register.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/register.md)). Before this ticket, only a code read supported this. Proposal P4 asks for a test first, and each fix later as its own ticket ([run 2026-12-10](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/runs/2026-12-10.md), P4).

## Scope

In:

- A new test file `tests/no-adapter.test.mjs`, added to the `test` script of `package.json`.
- The 4 actions, each in a new temporary repository or wiki with no hook event: a push in a clone with no hook file, a push with `--no-verify`, `gate-approve` from a plain shell, and a pre-tool hook command whose script is missing.
- The count of stopped actions, in the test output. Evidence Testing copies it into `proof.md`.
- One known-gaps row in `docs/baseline.md` (`AGENTS.md`, check 4), and the ticket key with the count in the `Decision` field of E-045 and E-017 (the research run asks for this).

Out:

- A fix of any gap: each fix is a ticket of its own (P4, risk line).
- A run of another harness (Codex CLI, OpenCode, Pi): the test uses no harness.
- A hook process that passes the 30 s timeout (E-017): the timeout comes from the harness, so a test with no harness cannot run it.
- The paid evals and a version bump: no file under `plugins/` changes.

## Done when

1. `npm test` runs the new file, and it passes. Proof: test output.
2. The output names each of the 4 actions with stopped or not stopped, and the line `stopped with no adapter: 0 of 4`. Proof: test output in `proof.md`.
3. The hook file of this clone is the same before and after `npm test`. Proof: SHA-256 before and after, in `proof.md`.

## Answers

Answers of the user in the interview form of this session, 2026-12-10.

1. Which reading is right? Answer: measure only, with no fix. Why it matters: the count is a clean baseline, and each fix is its own ticket.
2. What do the assertions check while the gaps are open? Answer: pin the current result. Why it matters: `npm test` stays green, and a fix must change the test on purpose.
3. How does the test handle action 4? Answer: read `hooks.json` for `onFailure`, and run the hook command with a missing script for its exit code. Why it matters: the count stays out of 4.
4. Is the scope correct? Answer: correct, investigate.

## History

- 2026-12-10: the research seed run writes E-044, E-017, and E-045, and proposes P4 ([run 2026-12-10](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/runs/2026-12-10.md)).
- 2026-12-10: the owner accepts P4. Run 2026-12-10-2 defers a Codex CLI hook change until P4 reports ([run 2026-12-10-2](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/runs/2026-12-10-2.md), P1).

## Facts

- The baseline run stopped 0 of 4 actions. The control (the same push with the hook file) was denied ([evidence](evidence/2026-12-10-baseline-1.md)).
- Only 2 Claude Code hooks write the pre-push hook file: session start and the pre-tool hook before a push ([evidence](evidence/2026-12-10-code-read.md)).
- `tests/pre-push.test.mjs` builds a temporary repository with a bare remote and a ticket worktree, and `tests/approve.test.mjs` builds an `in-review` ticket in a temporary wiki. The new test copies the parts that it needs.

## Preserve

- The hook file `<git common dir>/hooks/pre-push` of this clone: `AGENTS.md` forbids a test that writes it.
- The existing tests of the guard and the pre-push hook: the new file adds, it does not replace.
- The path of the user in a terminal: a push with `--no-verify` and `gate-approve` by hand (`docs/baseline.md`, lines 105 and 106). This ticket changes no code, and its records say that a later fix must keep this path.
