---
type: evidence
ticket: L-2
date: 2026-12-10
head: 5dc44c579e924898e530801a757258b7fd827b88
patch-id: 52199abce059df7b7a653837ebe264f4432e91d7
reviewer: claude-sonnet-5-5
---
Review of 2f3ff29..5dc44c5 (L-2, `install-hook`). I read the diff and the code and ran nothing. I could not read the full diffs of README.md, docs/baseline.md and docs/research/register.md: tool output was truncated.

**Blockers:** none found.

**Concerns**

1. Paid evals are not recorded. AGENTS.md says to run the evals before Shippable? for a change of a rule, skill or hook. This change edits `plugins/balaur/skills/balaur-setup/SKILL.md` (Step 7 now runs `install-hook`, plus a new table row and a new Notes text). It also changes the hook file text and the `doctor` text. `git diff --stat` shows no change to `docs/evaluation.md`. Either ask the user and run the cases the change can affect, or write down why none apply. The code binding of Shippable? denies the push if you add a commit later.

2. `install-hook` writes `pluginRoot` of the script that runs it (`plugins/balaur/scripts/balaur.mjs` around line 363, `ensureHook(where, pluginRoot)`). Run from a dev checkout, or from a versioned Claude Code plugin cache folder, it pins a path that a later update can remove. The hook then fails every push with the "plugin folder is gone" message.
   - The text and the docs do tell the user how to recover. The Step 7 skill text has no warning to run it from the installed plugin, not from a dev checkout.
   - A gap, not a bug.

3. `tests/pre-push.test.mjs`, new `installHook` helper (about line 712). It clears the Git hook variables and `CLAUDE*`, and the file already sets `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM`. It does not delete `GIT_TEMPLATE_DIR`; `tests/no-adapter.test.mjs` does. If the developer exports `GIT_TEMPLATE_DIR` with a pre-push file, `setup()`'s `git init` copies it into the test repo. The test then gets `foreign` and fails. This is a local flake only: it cannot write this clone's hook file.

**Checked and fine**

- Safety for this clone's `.git/hooks/pre-push`:
  - Both new tests run with `--cwd` of a temporary repository. The Git variables and `CLAUDE*` are cleared.
  - The test in `tests/pre-push.test.mjs` asserts `where.git.startsWith(os.tmpdir())` before it runs the command. The `tests/no-adapter.test.mjs` test asserts the same.
  - The no-wiki case uses `mkdtemp`, plus `git init --template=`.
  - The child `install-hook` process resolves its repo from `--cwd`, so a stray `GIT_DIR` is cleared first.
- Argument parsing:
  - `--wiki` with no value gives `args.wiki === ''`. That is `!== undefined`, so it is refused with a usage error. This is correct.
  - `--wiki x` is refused.
  - An extra positional argument is refused through `_.length !== 1`.
  - `--cwd` with no value gives `''`, and `args.cwd ?? process.cwd()` keeps `''`. This is an edge case from before the change, and it only touches whatever `resolve` does with an empty `cwd`.
  - Exit codes: `current` and `written` return 0. `foreign`, `hooks-path` and `error` return 1. A usage error or no wiki returns 1 through the catch (the tests assert this). An unknown command returns 2.
  - `--cwd` in a subfolder or a linked worktree goes through `resolve`, which uses `git rev-parse --show-toplevel --git-common-dir`. That returns the common dir, so the file lands in the shared `hooks/`.
  - A bare repository throws `unsupported-layout`, an error, so nothing is written. No test covers it (nit).
- Shell safety of the new `hookText` echo (the text is inside double quotes in `/bin/sh`): it has no `$`, no backtick, no `"` and no `!`. Parentheses and colons inside double quotes are fine. The backticks are only in the `#` comment line.
- Old hook files of 0.7.0 become `stale` because the text changed. This is expected, and the baseline says so.
- Two places for the version: `.claude-plugin/marketplace.json` has 0.8.0 in both. No other 0.7.0 string needs a change. README's "Upgrade to 0.7.0" heading and text stay true.
- Dashes: no em dash or en dash in README.md, docs/baseline.md, docs/config.md or `plugins/balaur/skills/balaur-setup/SKILL.md`. I did not run `tests/writing.test.mjs`.
- Missed places: I found no stale text saying only a session writes the hook file, apart from the README 0.7.0 historical paragraph (accurate for 0.7.0). The usage line, the command comment, the `doctor` text, the `doctor` test, `docs/config.md` and the setup skill's Steps and Notes are all updated. `wiki/gate-guard/balaur-gate-guard.md` line 19 lists only the adapter writers; it is not wrong, but it does not name the CLI path (nit).
- `tests/no-adapter.test.mjs` count test:
  - It now expects 1 of 4.
  - It depends on the 4 action tests in the same run, as before (the file comment says so).
  - The old "pinned" action 1 test is now a baseline test that records nothing. The new "stopped" test records `1 -> true`, so the key set is still `[1,2,3,4]`.
  - The new test fails without the command, so it is not a pass without the fix.

**Nits**
- `tests/pre-push.test.mjs` has no case for a linked-worktree `--cwd` or a subfolder `--cwd`. Both are covered by the shared `resolve`, but not asserted.
- The no-adapter comment line (about line 17) is long and mixes the L-2 note with the "Actions 2 and 3" sentence.
