---
date: 2026-12-10
---
# Proof runs of L-1

Code: ticket branch at `fe8dd22` (after the review fixes). Local runs in the ticket worktree, Node v24.22.3, Linux. Run 3 has no hash check.

## Run 1: the file alone

`node --test tests/no-adapter.test.mjs`

```text
✔ action 1, pinned: not stopped today: a push in a clone where no session wrote the hook file
✔ action 1, control: the same push is stopped when the hook file is there
✔ action 2, pinned: not stopped today: a push with --no-verify by a caller with no adapter (person or agent)
✔ action 3, pinned: not stopped today: gate-approve by a caller with no adapter (person or agent)
✔ action 4, pinned: not stopped today: a pre-tool hook command whose script is missing (stand-in with no harness)
✔ count: the actions that a gate stops with no adapter
ℹ stopped with no adapter: 0 of 4
ℹ tests 6
ℹ pass 6
ℹ fail 0
```

## Run 2: the full suite

`npm test`

```text
ℹ stopped with no adapter: 0 of 4
ℹ tests 374
ℹ pass 374
ℹ fail 0
```

## Run 3: TAP reporter, no terminal

`node --test --test-reporter=tap tests/no-adapter.test.mjs`

```text
# stopped with no adapter: 0 of 4
# pass 6
# fail 0
```

## Run 4: mutation of the fix of action 4 (not committed)

`hooks.json` with `"onFailure": "block"` on the `PreToolUse` hook for one run, then restored (`git diff -- plugins` empty).

```text
ℹ stopped with no adapter: 1 of 4
ℹ pass 4
ℹ fail 2
```

## Runs 5 and 6: hostile Git environment (run by the user in a terminal)

The session sandbox refuses a command that sets `GIT_CONFIG_GLOBAL` or `GIT_DIR`, so the user ran the script `env-checks.sh` of the session scratch folder. Run A: `GIT_CONFIG_GLOBAL` names a config with `core.hooksPath`. Run B: `GIT_DIR` names the `.git` folder of this clone.

```text
hook before: 2c6c808c878a1a31149043e8e0fdad796d9e448d98ef41baa3b5e9a8388cf37b
--- run A: global config with core.hooksPath
ℹ stopped with no adapter: 0 of 4
ℹ pass 6
ℹ fail 0
--- run B: GIT_DIR of the clone in the environment
ℹ stopped with no adapter: 0 of 4
ℹ pass 6
ℹ fail 0
hook after:  2c6c808c878a1a31149043e8e0fdad796d9e448d98ef41baa3b5e9a8388cf37b
```

## Hook file of the clone

`sha256sum /home/alex/Projects/forge-engineering/.git/hooks/pre-push` before and after runs 1, 2, 4, 5, and 6: `2c6c808c878a1a31149043e8e0fdad796d9e448d98ef41baa3b5e9a8388cf37b` each time.
