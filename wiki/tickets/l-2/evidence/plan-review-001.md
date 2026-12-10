---
type: evidence
ticket: L-2
date: 2026-12-10
plan-sha256: 409553c7ced0f5493d95364a0bfe34774f5706afec3fa00f4ae1e244ca42f024
mode: attacker
rounds: 1
---
# Plan review L-2 001

## Open blockers

## Concerns

- attacker: the "plugin folder is gone" message cannot name a path that works, because the old folder is gone. Evidence: `plugins/balaur/scripts/lib/pre-push.mjs:293`. Done: step 3 now says "`install-hook` of the installed plugin", and the test patterns need no path.
- attacker: the plan missed texts that say only a session writes the file. Evidence: `README.md:106`, `README.md:112`, `docs/baseline.md:106`, `docs/config.md:121`, `plugins/balaur/scripts/balaur.mjs:143`. Done: added to steps 2 and 6.
- attacker: a session with another plugin copy writes the file again with its own folder. Evidence: `plugins/balaur/scripts/lib/hook.mjs:390`, `plugins/balaur/scripts/lib/guard.mjs:561`. Done: a Risks line.
- attacker: the test that runs `install-hook` is a new path to the hooks folder of this clone. Evidence: `tests/no-adapter.test.mjs:24`. Done: step 4 asserts that the resolved Git folder is below `os.tmpdir()` before the command, in the clean environment of the file.

## Resolved

- attacker: with `--wiki`, `resolve` sets `wiki.exists` for any folder, so the wiki check passes and the hook file of the clone at `--cwd` is written. Evidence: `plugins/balaur/scripts/lib/repo.mjs:75`. Done: `install-hook` refuses `--wiki` (step 2).
- attacker: reuse the `no-wiki` error code of `local-key`, and test `--json`, `core.hooksPath`, and the error exits. Done: step 2 and Details.
- attacker: `doctor --fix` is not rejected in Decisions. Done: one Decisions line.

## Rejected

- attacker: `plugins/balaur/context/balaur.md:38` and `plugins/balaur/skills/ticket/SKILL.md:170` say that only a session writes the file. Rejected: both lines describe the pre-push check and name no writer.
