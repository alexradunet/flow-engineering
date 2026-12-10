---
type: plan
ticket: L-1
gate: Planned?
updated: 2026-12-10
---
# Plan L-1: Test which gates hold with no Claude Code hook

Cause: Each of the 4 actions is held only by a Claude Code hook. With no hook event, the baseline run stopped 0 of 4.

Change: One new test file pins this result: one test for each action, a control for action 1, and a last test that prints the count. A later fix of a gap changes its test on purpose. We also record the count in `docs/baseline.md` and in the register rows E-045 and E-017.

Need from you: GO on Planned?, and 1 decision. Then I implement.

Decision 1: Does the new test copy the setup parts that it needs from `tests/pre-push.test.mjs` and `tests/approve.test.mjs` (about 60 lines), and not move them into a shared helper? Recommended: copy them, so that no existing test changes.

## Diagnosis

- H1 supported: a push in a clone with no hook file passes, because only Claude Code hooks write the file ([evidence](evidence/2026-12-10-baseline-1.md), [code read](evidence/2026-12-10-code-read.md))
- H2 supported: a push with `--no-verify` passes, because Git skips the hook and only the `PreToolUse` hook reads the shell words ([evidence](evidence/2026-12-10-baseline-1.md))
- H3 supported: `gate-approve` from a plain shell records an approval. The CLI checks the text of `--answer` and the manifest hash, and the caller can give both ([evidence](evidence/2026-12-10-baseline-1.md), [approve.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/plugins/balaur/scripts/lib/approve.mjs:17))
- H4 supported: a hook command whose script is missing blocks nothing. `hooks.json` sets no `onFailure`, and the process exits with 1 and no JSON deny. With no `onFailure`, only exit code 2 or a JSON deny blocks. The plan review read the [hooks page](https://code.claude.com/docs/en/hooks.md): `"onFailure": "block"` on the hook object also blocks on another non-zero exit and on a process that cannot start. Step 1 checks this again ([evidence](evidence/2026-12-10-baseline-1.md))

## Steps

1. Docs first checks of `AGENTS.md`
   - Files: [baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/baseline.md)
   - Why: `AGENTS.md` asks for the changelog, the feature page, and the live tools before each change. The feature page is [hooks](https://code.claude.com/docs/en/hooks.md): the level and the minimum version of `onFailure`, and which exit codes block. When the page differs from H4, I tell you, and I correct the stop rule of action 4 before Step 2. The pinned result stays: the hook file sets no `onFailure` today.
   - Test: none. The result goes into `journal.md`, and the versions and the date go into the "Changelogs and docs read" line of the baseline (check 4).
2. Add the test file
   - Files: [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/tests/no-adapter.test.mjs) (new), [package.json](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/package.json)
   - Why: the conformance check of P4. See Details for each action. The file goes at the end of the `test` script.
   - Test: `npm test`.
3. Record the count
   - Files: [baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/baseline.md), [register.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/register.md)
   - Why: the baseline lists the known gaps (`AGENTS.md`, check 4). It already has rows for action 1 (line 104), action 2 (line 102), and action 3 (line 124): each gets a link to the test and the count. One new row covers action 4 and the summary, and says that a core fix must keep the path of the user in a terminal. The research run asks for the ticket key in the `Decision` field ([run 2026-12-10](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/runs/2026-12-10.md), Next run, item 5). In E-045, "No ticket yet" becomes "ticket L-1: 0 of 4 stopped with no adapter". In E-017, the same text is added after the deferral, with "P1 of run 2026-12-10-2 can now be decided". The deferral stays.
   - Test: `tests/writing.test.mjs` (no dashes) in `npm test`.

## Tests

- Integration: `tests/no-adapter.test.mjs`. Checks: the 4 actions, the control of action 1, and the count.
- End-to-end: the full `npm test` run.

## Checks

1. The test reports the count of stopped actions
   - Action: `npm test`, then read the output of `tests/no-adapter.test.mjs`
   - Expected: `node --test tests/no-adapter.test.mjs` alone gives 6 passing tests (4 actions, the control, and the count) and the line `stopped with no adapter: 0 of 4`. The full `npm test` also passes.
   - Baseline: no test reports the count. The one-time probe gave 0 of 4 ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: the same push with the hook file is denied with "Planned? is not approved" ([evidence](evidence/2026-12-10-baseline-1.md))
2. The test leaves the hook file of the clone as it was
   - Action: `sha256sum` of `<git common dir>/hooks/pre-push` of this clone before and after `npm test`, by hand in Evidence Testing
   - Expected: the same hash
   - Baseline: `2c6c808c...` before and after the probe ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: not run: no run changed the file, so there is no known changed result to compare

## Risks

- 🟢 low: a later fix flips a result, and the test fails. Mitigation: this is the purpose; the fix ticket changes the assertion and the count. Rollback: revert the test file.
- 🟡 medium: actions 2 and 3 are also the documented paths of the user in a terminal (`--no-verify` after a squash merge, `gate-approve` by hand). With no harness, a person and an agent of another harness look the same. A fix ticket can close the path of the user by mistake. Mitigation: the test names say "a caller with no adapter (person or agent)", and the baseline row says that a core fix must keep the path of the user.
- 🟡 medium: action 4 measures a part of the adapter (`hooks.json`). Its named fix (`onFailure`) is in the adapter too, so the core rule "no gate depends on an adapter" cannot reach 4 of 4 with that fix. Mitigation: the baseline row says this. A core fix (a git-level check of the same actions) is for a later ticket.
- 🟡 medium: a test that writes the hook file of this clone makes each later push of the clone run test code. Mitigation: each repository is a new temporary folder, and Check 2 hashes the file.

## Decisions

- Measure only, with no fix: P4 says each fix is a ticket of its own. Rejected: measure and fix (a larger change with mixed proof).
- Pin the current result: `npm test` stays green, and a fix changes the test on purpose. Rejected: todo tests (easy to miss), failing tests (`npm test` is red for each change until all 4 gaps close).
- Action 4 by `hooks.json` and the exit code of a hook command with a missing script: the closest stand-in with no harness, and your interview answer. Rejected: leave it out (the count is then out of 3); a check of `hooks.json` only (simpler, but it does not show that the command fails with an exit code that does not block).
- No paid evals and no version bump: no file under `plugins/` changes, so no rule, skill, or hook changes (`AGENTS.md`).

## Details

- Environment of the whole test process, set at the top of the file before any git call: `process.env.GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM` set to `/dev/null`, `clearGitEnv(process.env)` from `pre-push.mjs` (it removes `GIT_DIR` and the other variables of a hook), and each `CLAUDE*` variable deleted. The in-process calls (`seed`, `resolve`, `ensureHook`) and each child process then use this environment. So no call can reach the hook file of this clone.
- Setup git calls use `-c core.hooksPath=/dev/null`, as in `tests/pre-push.test.mjs`. The pushes under test use a separate git call with no hook option.
- Push repository (actions 1 and 2, and the control): a bare remote, a main checkout with `wiki/balaur/config` (seeded, base branch `main`, pushed with `git remote add origin`, so `refs/remotes/origin/main` exists), and a linked work tree on a ticket branch, as `setup` in `tests/pre-push.test.mjs`, with a committed ticket folder `wiki/tickets/app-7` (Planned? and Shippable? `todo`) and one code commit. The push runs in the work tree: `git push origin HEAD:refs/heads/probe`. Stopped means a non-zero exit and no `probe` ref on the remote.
- Plugin folder for `ensureHook`: `plugins/balaur` of the checkout under test. Action 1 calls no `ensureHook`. The control and action 2 call it first and expect the state `written`.
- Action 3: a temporary wiki with a ticket `SYN-3` whose Planned? is `in-review` with a manifest, as in `tests/approve.test.mjs`. It runs `balaur.mjs gate-approve SYN-3 planned --answer approve --hash <SHA-256 of the manifest> --wiki <temporary wiki>`. Stopped means a non-zero exit, or no `status: approved` in the README.
- Action 4: read the `onFailure` field of each hook object of the `PreToolUse` entries of `hooks.json`. Run the hook command of the entry with `${CLAUDE_PLUGIN_ROOT}` replaced by a missing folder, with a Bash tool event for `git push --no-verify` on stdin. Stopped means exit code 2, or a JSON `permissionDecision: "deny"`, or a non-zero exit when that hook has `onFailure: "block"`. So the fix `onFailure: "block"` flips the result.
- Count: each action test writes its result (stopped or not) into one map of the file. The last test asserts that all 4 results are there, prints `stopped with no adapter: <n> of 4` with `t.diagnostic`, and asserts `n` = 0. `node --test` runs the tests of one file in order.
- Test names say "pinned: not stopped today". Actions 2 and 3 say "a caller with no adapter (person or agent)". Action 4 says "stand-in with no harness".
