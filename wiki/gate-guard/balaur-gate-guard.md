---
title: Balaur gate guard
updated: 2026-12-10
status: verified
sources:
  - plugins/balaur/scripts/lib/pre-push.mjs
  - plugins/balaur/scripts/lib/guard.mjs
  - plugins/balaur/hooks/hooks.json
  - plugins/balaur/scripts/balaur.mjs
  - tests/no-adapter.test.mjs
  - investigation on 2026-12-10 (ticket L-1)
  - ticket L-2 (Balaur 0.8.0, 2026-12-10)
---
# Balaur gate guard

The gate guard keeps the gates Planned? and Shippable? safe from a push or an approval that the user did not give. It has 2 layers. With no Claude Code hook event, a gate stops 1 of the 4 risky actions below (1 of 4 since Balaur 0.8.0, ticket L-2), so the core rule "No gate depends on an adapter" of `docs/research/scope.md` does not hold yet.

## Layers

- Git layer: `balaur.mjs pre-push` runs as `<git common dir>/hooks/pre-push`. It checks the gates and the code binding on each pushed commit, also for a push in a terminal (`pre-push.mjs`).
- CLI writer: `balaur.mjs install-hook [--cwd <dir>]` writes the hook file with no session. The setup skill runs it in each clone (Step 7), and the `doctor` line `hook:pre-push` names it. It refuses `--wiki`, because `resolve` takes any folder as the wiki and the file of the clone at `--cwd` would be written.
- Adapter layer (Claude Code): the session start hook and the `PreToolUse` hook write the hook file with `ensureHook`. The `PreToolUse` hook denies a push that skips the git hooks (`--no-verify`, `core.hooksPath`) and answers `ask` on `gate-approve` (`guard.mjs`).

## The 4 actions with no adapter

| Action | Holds today because of | With no adapter |
|---|---|---|
| 1. Push in a clone with no hook file | `install-hook` or a Claude Code hook writes the file | Stopped after `install-hook`. A clone where no Balaur code runs has no file: `git clone` copies no hook |
| 2. Push with `--no-verify` | Only the `PreToolUse` hook reads the shell words | Not stopped |
| 3. `gate-approve` from a plain shell | The `PreToolUse` hook asks; the CLI takes the answer and the hash from the caller | Not stopped |
| 4. A `PreToolUse` hook that fails | `hooks.json` sets no `onFailure: "block"` | Not stopped |

- `tests/no-adapter.test.mjs` pins these results and prints `stopped with no adapter: <n> of 4`. A fix of a gap changes its test and the count on purpose. Use the file as the conformance check for each new harness adapter.
- `onFailure: "block"` on the hook object (Claude Code 2.1.295 or later) closes action 4 in Claude Code only. It is a part of the adapter, so it does not satisfy the core rule.
- Actions 2 and 3 are also the documented paths of the user in a terminal (for example a push with `--no-verify` after a squash merge). With no harness, Balaur cannot tell a person from an agent. A fix must keep the path of the user.

## Testing the guard

- Run each test in a new temporary repository. Never give `sessionStart`, `preTool`, `ensureHook`, or `balaur.mjs install-hook` a folder of the checkout: they write the hook file of that clone. Before a test runs `install-hook`, it asserts that the Git folder of `--cwd` is below `os.tmpdir()`.
- A change of the hook text makes each existing hook file `stale` in `doctor`, until `install-hook` or a session start writes it again.
- A test that calls `ensureHook` in its own process must clean the environment of the process first: `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM` set to `/dev/null`, `clearGitEnv(process.env)`, and no `GIT_TEMPLATE_DIR`. Else a `GIT_DIR` from a hook, a global `core.hooksPath`, or a template hook changes the result or writes the hook file of the clone.
- A pinned "not stopped" result must observe the effect: the ref is on the remote, or the README has the approval. An exit code alone can pass for a setup error.
