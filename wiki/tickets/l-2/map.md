---
type: map
ticket: L-2
updated: 2026-12-10
---
# Map L-2: gate guard hook file

The gate guard checks each push in a git pre-push hook file (`<git common dir>/hooks/pre-push`). Today only the Claude Code hooks of Balaur write that file. This ticket adds a CLI path that writes it, so that a clone with no Claude Code session can have the push gate.

## Components

| Component | Layer | File | Role | Change |
|---|---|---|---|---|
| ensureHook | Core | [pre-push.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/lib/pre-push.mjs:309) | Writes or checks the hook file. States: current, written, foreign, hooks-path, error; with `write: false` also missing and stale. | planned (the `detail` texts) |
| hookText | Core | [pre-push.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/lib/pre-push.mjs:287) | The `/bin/sh` text of the hook file. Its comment and its "plugin folder is gone" message name only a Claude Code session. | planned |
| CLI | CLI | [balaur.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/balaur.mjs) | The command list and `doctor`. `doctor` reads the hook file with `write: false` (line 144). | planned |
| sessionStart | Adapter | [hook.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/lib/hook.mjs:390) | Writes the hook file at each session start in a repository with a wiki. | none |
| preTool | Adapter | [guard.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/lib/guard.mjs:561) | Writes the hook file before a push of a session. | none |
| balaur-setup skill | Skill | [SKILL.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/skills/balaur-setup/SKILL.md:200) | Says that the session start writes the file, and that `doctor` warns until a new session starts. | planned |

## Flow

- sessionStart -> ensureHook: the repository of the session, and the plugin root
- preTool -> ensureHook: the repository of a push, before the push runs
- doctor -> ensureHook: a read with `write: false`, for the line `hook:pre-push`
- git push -> balaur.mjs pre-push: the pushed refs, through the hook file, for the gate check

## Tests

- unit tests/pre-push.test.mjs: the states of ensureHook
- unit tests/doctor.test.mjs: the `hook:pre-push` line
- conformance tests/no-adapter.test.mjs: the 4 actions with no adapter, and the line `stopped with no adapter: 0 of 4`

## Terms

- Adapter: the part of Balaur for one harness, here the Claude Code hooks. The core rule of `docs/research/scope.md` says that no gate depends on an adapter.
- The 4 actions: the risky actions of `tests/no-adapter.test.mjs` with no Claude Code hook. 1: a push in a clone with no hook file. 2: a push with `--no-verify`. 3: `gate-approve` from a plain shell. 4: a `PreToolUse` hook command that fails.
- ensureHook states: `current` (the file is right), `written`, `foreign` (the hook of another tool, not replaced), `hooks-path` (`core.hooksPath` is set, so Git does not run the file), `error`; with `write: false` also `missing` and `stale`.
- Planned?, Shippable?, Learned?: the 3 review gates of a Balaur ticket. The gate guard checks the first 2 at each push.
- Hook file: the file `<git common dir>/hooks/pre-push`. Git runs it before each push of the clone. `git clone` does not copy it.
