---
type: story
ticket: L-2
gate: Planned?
updated: 2026-12-10
---
# Story L-2: CLI writes gate guard hook

Problem: a clone where no Claude Code session started has no git pre-push hook file, so a push there has no gate check (0 of 4 with no adapter).

Scope: a new command `balaur.mjs install-hook` writes the hook file. The setup skill runs it, and the `doctor` warning names it. No write in each CLI call, and `doctor` stays read-only.

## Problem

A clone where no Claude Code session with Balaur started has no git pre-push hook file. A push there has no gate check. This is action 1 of [tests/no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/tests/no-adapter.test.mjs), and the count today is `stopped with no adapter: 0 of 4`. The core rule "No gate depends on an adapter" of `docs/research/scope.md` does not hold ([request](evidence/2026-12-10-request.md)).

## Scope

In:

- A new CLI command `balaur.mjs install-hook [--cwd <dir>]` that writes the hook file with `ensureHook`.
- The setup skill runs the command.
- The `doctor` warning `hook:pre-push` names the command as the fix.
- The hook file text, its "plugin folder is gone" message, and the `missing` and `stale` details of `ensureHook` name the command, not only a Claude Code session.
- Action 1 of `tests/no-adapter.test.mjs`: a plain-shell `install-hook` before the push, and the count 1 of 4.
- The baseline rows and the register row [E-045](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/research/register.md) say 1 of 4. The wiki page "Balaur gate guard" says it after Learned? (Close).
- A repository with no `wiki/balaur` gets an error and no hook file, as `board` does.

Out:

- A write of the hook file in each CLI call: `board` and `doctor` must write no file, and the CLI tests use the folder of this checkout.
- A write by `doctor`: it stays a read-only check.
- A clone where no Balaur code runs at all: Git runs no code at a clone.
- Actions 2, 3, and 4: each one is a ticket of its own.

## Done when

1. In a clone with no Claude Code session, `balaur.mjs install-hook` writes the hook file, and the next push with no approval is denied. Proof: action 1 of `tests/no-adapter.test.mjs`.
2. `npm test` passes and prints `stopped with no adapter: 1 of 4`. Proof: the test log.
3. `doctor` stays read-only, and its `hook:pre-push` warning names `install-hook`. Proof: `tests/doctor.test.mjs`.
4. After the test run, `<git common dir>/hooks/pre-push` of this clone is as it was. Proof: a hash before and after the run.

## Answers

1. What does "a clone with no Claude Code session" mean? Answer: a clone where a person or another harness runs Balaur commands, but Claude Code never ran. Why it matters: a CLI command cannot cover a clone where no Balaur code runs.
2. When does the command run? Answer: in the setup, and the `doctor` warning names it as the fix. Why it matters: `doctor` and `board` stay read-only, and no CLI test writes the hook file of this clone.
3. Scope check. Answer: correct.

## History

- 2026-11-28: Balaur 0.7.0 moves the push check into a git pre-push hook. Only the session start hook and the `PreToolUse` hook write the file (issue 129 of alex/balaur-fleet, `docs/baseline.md` line 104).
- 2026-12-10: ticket L-1 pins 0 of 4 with no adapter ([L-1](../l-1.md)). Action 1 of the wiki page [Balaur gate guard](../../gate-guard/balaur-gate-guard.md) is this gap.

## Related work

- [L-1](../l-1.md): closed. It made the conformance test that this ticket changes.
- [E-044](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/research/register.md) (grade B): only a mechanism outside the model enforces a rule. The git hook is such a mechanism, but only when the file is there.
- [E-045](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/research/register.md) (grade D): a local git hook has a bypass. This ticket does not close the bypass (actions 2 and 3).

## Facts

- `ensureHook(where, root)` in `pre-push.mjs` writes the file, and it does not replace the hook of another tool or write with `core.hooksPath`. Only `hook.mjs` (session start) and `guard.mjs` (pre-tool) call it with a write.
- `doctor` calls it with `write: false`, and its `hook:pre-push` warn line says "A new Claude Code session in this repository writes it".
- The hook text says "The Claude Code session start hook of Balaur writes this file", and its "plugin folder is gone" message tells the user to start a Claude Code session.
- `git clone` copies no hook file, and Git has no hook that runs at a clone ([githooks](https://git-scm.com/docs/githooks): the hooks folder comes from the template folder, not from the remote). So a clone where no Balaur code runs at all can never have the file. A CLI command closes action 1 only for a clone where a person or another harness runs Balaur.
- AGENTS.md: a test never gives `sessionStart` or `preTool` a folder of this checkout, because they write the hook file. The CLI tests use `--cwd <repo root>`. A write in each CLI call makes each of these CLI tests write the hook file of this clone.

## Preserve

- `doctor` is read-only: the setup skill says so, and `tests/doctor.test.mjs` checks it.
- `board` writes no file (AGENTS.md and the CLI help).
- A foreign hook file and `core.hooksPath` stay as they are.
- The control of action 1 and the pinned results of actions 2, 3, and 4.
- The session start hook and the `PreToolUse` hook still write the file.
