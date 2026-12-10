---
type: evidence
ticket: L-1
date: 2026-12-10
head: 30d0d27606d76caa6464cb0bb5a977e4238d908a
patch-id: 2ea7138887772e0e76b0d01714459be1355fca75
reviewer: claude-opus-5-5 (general-purpose subagent, blind; no other model family available in this session)
---
## Review of ee04cda..30d0d27 (ticket L-1)

I found no blockers, one major issue, and five minor ones.

**What I checked:**
- I ran `node --test tests/no-adapter.test.mjs` with Node v24.22.3. All 6 tests passed, and the output had the line `stopped with no adapter: 0 of 4`.
- The clone's hook file `/home/alex/Projects/forge-engineering/.git/hooks/pre-push` was the same before and after the run: sha256 `2c6c808c878a1a31149043e8e0fdad796d9e448d98ef41baa3b5e9a8388cf37b`, mtime 1796911430, mode 755.
- The 4 changed non-ticket files (`tests/no-adapter.test.mjs`, `docs/baseline.md`, `docs/research/register.md`, `package.json`) have no BOM and no CR, end with a newline, and have no en or em dash.
- The new file is at the end of the `test` script. `flake.nix` runs `npm test`, so it needs no other change. No test reads the list of test files in `package.json`.

### MAJOR

**1. `docs/baseline.md` lines 124 and 125: the known-gaps table is broken.**
- **Evidence:** the table header (line 94) has 3 columns: `Issue | Gap | Balaur workaround`. The edit added text to the end of the "The agent can write the README..." row and closed that row with `|` too soon. The new L-1 row then sits between that row's Gap cell and its old workaround cell.
  - Line 124 now has 2 cells: its workaround cell is gone.
  - Line 125 now has 4 cells: `... | The written rules. A core fix must keep the path of the user in a terminal. Each fix is a ticket of its own. | \`lint\` warns with \`code-branch-cleared\` ... "Balaur gate guard". |`
  - Cell counts I measured: every other row from 95 to 130 has 3 cells. Line 124 has 2 and line 125 has 4.
- **Effect:** GFM drops the extra cell, so the old `lint` / `code-branch-cleared` workaround no longer shows anywhere. The row of action 3 now shows an empty workaround. The diff shows this damage to an existing row in the baseline that `AGENTS.md` check 4 relies on.
- **Fix:** move the trailing cell `| \`lint\` warns with \`code-branch-cleared\` when Shippable? is approved, ... See the wiki page "Balaur gate guard". |` from the end of line 125 back to the end of line 124. Line 125 then ends after "Each fix is a ticket of its own. |".
- **Also worth adding:** a writing or packaging test that checks every row of each `docs/baseline.md` table has the same cell count as its header. It would have caught this.

### MINOR

**2. `tests/no-adapter.test.mjs` lines 135 to 143 (action 4): the "not stopped" result can pass vacuously.**
- **Evidence:** the result counts as stopped only if `status === 2`, or there is a deny in the JSON, or the exit is non-zero and `onFailure === 'block'`.
  - If the spawn fails to start (`status === null`, for example a future non-`node` `command` string that is not on PATH), the action reads as not stopped. The pinned assertion then passes.
  - That case is exactly the one that `onFailure` "cannot start" covers, and the test would miss it.
  - The assertion message says "the failed command exits with 1", but nothing asserts this.
- **Edge case:** a hook object of another `type` (an `http` or `prompt` hook) makes `spawnSync(undefined, ...)` throw.
- **Fix:**
  - Inside `some`, assert `result.error === undefined` and `result.status === 1`, or at least that `status` is a non-zero number other than 2. Also assert that stderr matches `/Cannot find module/`.
  - Filter to `hook.type === 'command'`.
  - Treat `status === null` as "could not start", and count it as stopped when `onFailure === 'block'`.

**3. `tests/no-adapter.test.mjs` line 129: action 4 runs every `PreToolUse` group, whatever its matcher.**
- **Evidence:** `.hooks.PreToolUse.flatMap((group) => group.hooks)` ignores `group.matcher`. A future group that matches only `Write|Edit` and has `onFailure: "block"` would count as stopping a Bash `git push --no-verify` event. That flips the count for the wrong reason.
- **Fix:** keep only the groups whose `matcher` is missing or matches `Bash`, for example `new RegExp(\`^(${matcher})$\`).test('Bash')`.

**4. `tests/no-adapter.test.mjs` lines 77 to 81, 89 and 104: the pinned "not stopped" result does not check that the push landed.**
- **Evidence:** `stopped = status !== 0 && !landed`. A pinned `false` holds if the push exits 0 or if the ref is on the remote. It does not show both.
- **Fix:** return `landed` too, and in actions 1 and 2 also run `assert.equal(result.landed, true)`. The test then observes the probe ref on the remote, which its name claims.

**5. `tests/no-adapter.test.mjs` lines 85 to 105: action 2 depends on a separate repository to show that the hook would deny.**
- **Evidence:** action 2 writes the hook and pushes with `--no-verify`. It never shows that the hook in this same repository denies a plain push. Suppose a later change made the hook allow this push, and the control test were skipped (for example with `--test-name-pattern=action 2`). Action 2 would then still pass, but not because `--no-verify` bypassed the hook.
- **Fix:** in action 2, first run `push(s)` and assert `stopped === true` and the deny text. Then run `push(s, '--no-verify')`. This is cheap, and it makes the test stand alone.

**6. `tests/no-adapter.test.mjs` lines 21 to 24, 31 and 146 to 151: order and environment assumptions.**
- **Count test:** it needs all 4 action tests to run before it in the same process. That holds for the default `node --test` (one process per file, top-level tests run in order). With `--test-name-pattern=count` or `--test-only`, the count test fails with "Each action test ran". That failure is acceptable, but the file should say so in a comment.
- **Environment changes at module load:** with `--test-isolation=none` (Node 22.8 and later, one process for all files), these changes would leak into the other test files: `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM` set to `/dev/null`, the `CLAUDE*` variables deleted, and the `GIT_*` variables cleared. `npm test` does not use that flag, so the current risk is low.
- **Template variable:** `clearGitEnv` does not remove `GIT_TEMPLATE_DIR`.
  - On a machine whose template folder holds a `pre-push` file, `git init` copies it.
  - Action 1 then fails at line 87, and the control gets `foreign` from `ensureHook`.
  - This is a false failure, not a vacuous pass.
  - **Fix:** pass `--template=` (empty) to the `git init` calls at lines 60 and 61, or delete `GIT_TEMPLATE_DIR` at the top of the file.

### Checked, no problem found
- **Clone hook file:** no call can write the clone's `pre-push` file.
  - `ensureHook` runs only on `resolve({cwd: s.worktree})` of a `mkdtemp` repository, after `git init` succeeded (the `git()` helper asserts that).
  - Action 3 uses `--cwd <checkout>`, as `tests/approve.test.mjs` does. `gate-approve` only resolves that folder and writes in the temporary wiki: no `ensureHook` and no write of the state counter.
- **Hook path:** `hookFile` (`app/.git/hooks/pre-push`) is the common folder of the linked work tree, so the path is right.
- **Control test:** it matches the exact deny text, so it cannot pass vacuously.
- **Action 3:** a setup error (wrong hash or wrong manifest) makes the CLI exit with a non-zero code. That reads as stopped, and the test fails rather than passing vacuously.
- **Nix check:** `cp -r ${./.}` copies the files that git tracks, and HOME is set. `gitMinimal` and `nodejs` are in `nativeBuildInputs`, and the hook's `node` comes from PATH. The pushes go to a local bare repository, so they need no network.
- **`register.md`:** both changes there match the plan. The E-017 deferral stays, and in E-045 "No ticket yet" is replaced.
