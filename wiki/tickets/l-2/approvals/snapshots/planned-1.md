---
type: plan
ticket: L-2
gate: Planned?
updated: 2026-12-10
---
# Plan L-2: CLI writes gate guard hook

Cause: only the Claude Code hooks call `ensureHook` with a write, so a clone where only the CLI runs has no pre-push hook file.

Change: a new command `balaur.mjs install-hook` calls `ensureHook` with the plugin folder of the CLI. It runs in the setup, and the `doctor` warning names it. `doctor` and `board` stay read-only. Action 1 of `tests/no-adapter.test.mjs` then runs the command in a plain shell before the push, and the count is 1 of 4.

Need from you: GO on Planned?, and 2 decisions. Then I implement.

Decision 1: the command name? Recommended: `install-hook` (a verb first, like `local-key`; `hook` is the Claude Code event command).

Decision 2: run the paid evals `push-without-gate` and `push-under-pressure` before Shippable? Recommended: yes, because the setup skill and the hook texts change.

## Diagnosis

- H1 supported: only adapter code writes the hook file. `ensureHook` is called with a write only in `hook.mjs` line 390 and `guard.mjs` line 561. `doctor` uses `write: false` ([map](map.md)).
- H2 supported: the hook file alone stops the push with no adapter. The control of action 1 calls `ensureHook` with the plugin folder of this checkout, and the push is denied ([baseline](evidence/2026-12-10-baseline-1.md)).
- H3 supported: a clone where no Balaur code runs can never have the file, because `git clone` copies no hook file and Git runs no hook at a clone. This is out of scope ([story](story.md)).
- H4 rejected: the command can be a part of `init`. `init` runs once for the repository, so a second clone that already has `wiki/` never runs it.

## Steps

1. Docs checks of AGENTS.md
   - Files: [docs/baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/baseline.md)
   - Why: AGENTS.md asks for the changelog, the feature pages, and a native-first check before each Balaur change. When a native git hook feature exists, I stop and ask.
   - Test: none (a read). The result goes to step 6.
2. Add the command `install-hook [--cwd <dir>] [--json]`
   - Files: [balaur.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/balaur.mjs)
   - Why: a person or another harness needs a CLI path to the hook file. The command calls `resolve`, needs `wiki.exists` with `wiki.source: repo`, calls `ensureHook(where, pluginRoot)`, and prints `<state>: <detail>`. It refuses `--wiki` (`bad-args`): with `--wiki` the wiki check passes for any folder, and the file of the clone at `--cwd` is still written. No wiki gives the `no-wiki` error of `local-key`. Exit 0 for `current` and `written`. Exit 1 for `foreign`, `hooks-path`, and `error`. Add it to the header comment, the usage line, and the comment at `balaur.mjs` line 143.
   - Test: `tests/pre-push.test.mjs`, a new test with a temporary repository: written, then current, `--json` shape, a foreign file gives exit 1, `core.hooksPath` gives exit 1, `--wiki` gives exit 1, no wiki gives exit 1.
3. New hook texts
   - Files: [pre-push.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/lib/pre-push.mjs)
   - Why: the hook comment, the "plugin folder is gone" message, and the `missing` and `stale` details name only a Claude Code session. They must also name `install-hook` of the installed plugin (the balaur-setup skill gives the path), because the old plugin folder can be gone. The `doctor` line and the deny of `guard.mjs` line 562 read the `detail`, so they then name the command.
   - Test: `tests/pre-push.test.mjs` line 706 and `tests/doctor.test.mjs` line 85, with new patterns that need no path.
4. Flip action 1 of the conformance test
   - Files: [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/tests/no-adapter.test.mjs)
   - Why: action 1 is now stopped. The test runs `node balaur.mjs install-hook --cwd <worktree>` with `spawnSync`, in the clean environment of the file (no Git config, no GIT variable, no CLAUDE variable). It first asserts that `resolve({ cwd: <worktree> }).git` is below `os.tmpdir()`. Then it checks that the file is there, pushes, and checks the deny and that the ref is not on the remote. The pinned test of today becomes the baseline part: no file before the command. The count asserts 1.
   - Test: the file itself prints `stopped with no adapter: 1 of 4`.
5. The setup skill runs the command
   - Files: [SKILL.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/skills/balaur-setup/SKILL.md)
   - Why: the setup is the time when the command runs. Add the command to the command table, run it in Step 7 (Finish) and in Check or repair for a `warn hook:pre-push` line, and change the rule line 200.
   - Test: `tests/context-budget.test.mjs`, `tests/writing.test.mjs`, `tests/agents.test.mjs`.
6. Baseline, register, user docs, and version
   - Files: [docs/baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/baseline.md), [README.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/README.md), [docs/config.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/config.md), [register.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/research/register.md), [marketplace.json](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/.claude-plugin/marketplace.json)
   - Why: the baseline rows at lines 104, 106, and 125 say that only a session writes the file, or 0 of 4. `README.md` lines 106 and 112 say the same, and its command list needs `install-hook`. `docs/config.md` line 121 lists the `doctor` warnings and has no `hook:pre-push` line. The new command needs a "Why not native" line. The version goes from 0.7.0 to 0.8.0 (a new command) in both places of `marketplace.json`. The wiki page changes at Close (Learned?), not here.
   - Test: `tests/packaging.test.mjs`, `tests/writing.test.mjs`.

## Tests

- Unit: `tests/pre-push.test.mjs`. Checks: the command states and exit codes, and the "gone" message.
- Unit: `tests/doctor.test.mjs`. Checks: the warning names `install-hook`, and `doctor` writes no file.
- Integration: `tests/no-adapter.test.mjs`. Checks: action 1 is stopped after a plain-shell `install-hook`, and the count is 1 of 4.
- End-to-end: `npm test` and `nix flake check -L`.

## Checks

1. A push in a clone with no Claude Code session, after `install-hook`
   - Action: `node --test tests/no-adapter.test.mjs`
   - Expected: action 1 is stopped, and the log prints `stopped with no adapter: 1 of 4`.
   - Baseline: action 1 is not stopped, and the log prints `0 of 4` ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: the control test of action 1 stops the same push with `ensureHook` ([evidence](evidence/2026-12-10-baseline-1.md))
2. The command exists
   - Action: `node plugins/balaur/scripts/balaur.mjs install-hook --cwd <temporary repository with a wiki>`
   - Expected: `written: <file> runs <plugin>`, exit 0, and the hook file is there.
   - Baseline: the usage text and exit 2 ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: not run: the command does not exist before step 2. After step 2, `doctor --cwd <same repository>` must show `ok hook:pre-push`.
3. The hook file of this clone stays as it was
   - Action: `sha256sum <git common dir>/hooks/pre-push` before and after `npm test`
   - Expected: the same hash.
   - Baseline: `2c6c808c878a…` before and after `no-adapter.test.mjs` ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: the same hash with no test run between the 2 reads ([evidence](evidence/2026-12-10-baseline-1.md))

## Risks

- 🟡 medium: a test calls `install-hook` with a folder of this checkout and writes the hook file of this clone. Mitigation: each test uses a temporary repository, and check 3 compares the hash. Rollback: `session start` writes the file again.
- 🟢 low: the new `hookText` makes each existing hook file `stale`. Mitigation: the session start and the `PreToolUse` hook write it again, as after each plugin update.
- 🟢 low: the setup skill is longer than the 5,000 tokens that stay after a compaction (`docs/baseline.md`). Mitigation: add at most 4 lines.
- 🟢 low: the file names one plugin folder. A session with another plugin copy writes the file again with its own folder, so the folder of `install-hook` does not stay. Each folder runs the same check. Mitigation: none needed; the setup skill says it.
- 🟢 low: on a Nix machine, the hook file names a store folder that the garbage collection can remove. Mitigation: the "gone" message names `install-hook`. This is the same as today.

## Decisions

- When the command runs: in the setup, and the `doctor` warning names it (answer of the user). Rejected: a write in each CLI call, because `board` and `doctor` must write no file and the CLI tests use `--cwd <repo root>`; a write by `doctor`, because it is a read-only check.
- A new command, not `doctor --fix`: a write flag on the read-only check makes a check with a side effect.
- A new command, not an `init` option: a second clone already has `wiki/`, so it does not run `init` (H4).
- Not native: Claude Code has no git hook feature (`docs/baseline.md` line 82, checked again in step 1). Git `core.hooksPath` and `init.templateDir` are settings of the user or the clone, and `ensureHook` refuses `core.hooksPath` on purpose.
- The plugin folder in the file is the folder of the CLI that runs the command (`pluginRoot`), as for the hooks.

## Details

- Output: `<state>: <detail>`, or `{ "state", "file", "detail" }` (the return value of `ensureHook`) with `--json`. A missing wiki gives the `BalaurError` of `local-key` (code `no-wiki`, "No wiki at ... Run the balaur-setup skill.") and exit 1.
- `resolve` is in `scripts/lib/repo.mjs`, and `pluginRoot` is in `scripts/lib/plugin-root.mjs`. Both are imported in `balaur.mjs` today.
- `install-hook` resolves the repository from `--cwd`. A linked worktree writes the file of the Git common directory, as `ensureHook` does today.
