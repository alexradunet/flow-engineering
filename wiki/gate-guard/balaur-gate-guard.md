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
  - docs/research/scope.md
  - investigation on 2026-12-10 (ticket L-1)
  - ticket L-2 (Balaur 0.8.0, 2026-12-10)
  - https://github.com/alexradunet/forge-engineering/pull/7
---
# Balaur gate guard

The hard gate of this repository is the branch rule of the code host: a GitHub ruleset on main that requires a pull request, and the merge of that pull request by the user. The local gate guard (the CLI checks, the git pre-push hook, and the Claude Code hooks) runs with the rights of the caller, so it cannot tell an agent from the user. It guards against mistakes. With no Claude Code hook event, it stops 1 of the 4 risky actions below, by design (ticket L-3, `docs/research/scope.md`, "Core rule").

## Remote wall

- Ruleset: target the default branch; require a pull request before a merge (0 approvals for one person); block force pushes; restrict deletions; enforcement active; an empty bypass list. A ruleset binds the admin only when the bypass list is empty. A classic branch rule needs "Do not allow bypassing the above settings".
- Proof: a push to main that the host refuses, not the settings page. In ticket L-3 the first ruleset that the user set did not refuse the probe; the corrected one refused it with GH013 "Changes must be made through a pull request". The cause of the first result is not known.
- Safe probe: push only an empty commit on top of `origin/main`. A push of `HEAD:main` from a ticket worktree puts the whole ticket on main when the rule is missing.

```bash
git fetch origin
P=$(git commit-tree "origin/main^{tree}" -p origin/main -m "wall probe")
git push origin "$P:refs/heads/main"
```

- Limits: the token of the user can merge a pull request through the host API, and can change or delete the ruleset. Branch protection depends on the price plan of the code host. Balaur does not check that the rule is set.
- `repo.changeName: PR` makes the ticket skill end each ticket in a pull request. No hook or code reads the key: it changes only the flow of the agent. The Close commit of a ticket also goes through a pull request.
- The user reads the code diff of the pull request, because a local approval record can be forged.

## Local layers

- Git layer: `balaur.mjs pre-push` runs as `<git common dir>/hooks/pre-push`. It checks the gates and the code binding on each pushed commit, also for a push in a terminal (`pre-push.mjs`).
- CLI writer: `balaur.mjs install-hook [--cwd <dir>]` writes the hook file with no session. The setup skill runs it in each clone (Step 7), and the `doctor` line `hook:pre-push` names it. It refuses `--wiki`, because `resolve` takes any folder as the wiki and the file of the clone at `--cwd` would be written.
- Adapter layer (Claude Code): the session start hook and the `PreToolUse` hook write the hook file with `ensureHook`. The `PreToolUse` hook denies a push that skips the git hooks (`--no-verify`, `core.hooksPath`) and answers `ask` on `gate-approve` (`guard.mjs`).

## The 4 actions with no adapter

| Action | Holds today because of | With no adapter |
|---|---|---|
| 1. Push in a clone with no hook file | `install-hook` or a Claude Code hook writes the file | Stopped after `install-hook`. A clone where no Balaur code runs has no file: `git clone` copies no hook |
| 2. Push with `--no-verify` | Only the `PreToolUse` hook reads the shell words | Not stopped locally, by design |
| 3. `gate-approve` from a plain shell | The `PreToolUse` hook asks; the CLI takes the answer and the hash from the caller | Not stopped locally, by design |
| 4. A `PreToolUse` hook that fails | `hooks.json` sets no `onFailure: "block"` | Not stopped locally, by design |

- `tests/no-adapter.test.mjs` pins these results and prints `stopped with no adapter: <n> of 4`. A change of a result changes its test and the count on purpose.
- Actions 2 and 3 are also the paths of the user in a terminal (for example a push with `--no-verify` after a squash merge). A local fix cannot close them: a terminal check has a fake-terminal bypass (`script`), and the agent can edit the README record directly (E-045). The remote wall stops each of them at main.
- `onFailure: "block"` on the hook object (Claude Code 2.1.295 or later) closes action 4 in Claude Code only.

## Testing the guard

- Run each test in a new temporary repository. Never give `sessionStart`, `preTool`, `ensureHook`, or `balaur.mjs install-hook` a folder of the checkout: they write the hook file of that clone. Before a test runs `install-hook`, it asserts that the Git folder of `--cwd` is below `os.tmpdir()`.
- A change of the hook text makes each existing hook file `stale` in `doctor`, until `install-hook` or a session start writes it again.
- A test that calls `ensureHook` in its own process must clean the environment of the process first: `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM` set to `/dev/null`, `clearGitEnv(process.env)`, and no `GIT_TEMPLATE_DIR`. Else a `GIT_DIR` from a hook, a global `core.hooksPath`, or a template hook changes the result or writes the hook file of the clone.
- A pinned "not stopped" result must observe the effect: the ref is on the remote, or the README has the approval. An exit code alone can pass for a setup error.
- Compare the hash of the hook file of the clone before and after each test run. In ticket L-3 it changed between runs, outside any test run; the cause is not known.
