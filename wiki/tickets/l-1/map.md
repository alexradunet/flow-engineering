---
type: map
ticket: L-1
updated: 2026-12-10
---
# Map L-1: the gate guard with no harness adapter

The gate guard keeps the gates Planned? and Shippable? safe from a push or an approval that the user did not give. It has 2 layers: a git pre-push hook (any harness, any terminal) and a Claude Code `PreToolUse` hook (the adapter). This ticket measures what holds when the second layer is not there.

## Components

| Component | Layer | File | Role | Change |
|---|---|---|---|---|
| pre-push | Hook (git) | [pre-push.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/plugins/balaur/scripts/lib/pre-push.mjs) | Checks the gates on each pushed commit. `ensureHook` writes the hook file. | |
| guard | Hook (Claude Code) | [guard.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/plugins/balaur/scripts/lib/guard.mjs) | `PreToolUse`: denies a push that skips the git hooks, answers `ask` on `gate-approve`, writes the hook file before a push. | |
| session hook | Hook (Claude Code) | [hook.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/plugins/balaur/scripts/lib/hook.mjs) | Session start writes the hook file. | |
| approve | CLI | [approve.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/plugins/balaur/scripts/lib/approve.mjs) | `gate-approve` records an approval from the `--answer` text. | |
| hooks.json | Config | [hooks.json](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/plugins/balaur/hooks/hooks.json) | Wires the Claude Code hooks. It has no `onFailure`. | |
| no-adapter test | Test | [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/tests/no-adapter.test.mjs) (new) | Runs the 4 actions in temporary repositories with no hook event, and prints the count. | done |

## Flow

- Claude Code -> guard: the shell command of a Bash tool call, before it runs
- guard -> pre-push: `ensureHook` writes the hook file before a push
- session hook -> pre-push: `ensureHook` at session start
- git -> pre-push: the pushed refs on stdin, unless the push has `--no-verify` or `core.hooksPath`

## Tests

- integration [guard.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/tests/guard.test.mjs): the deny and the `ask` with a Claude Code event
- integration [pre-push.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/tests/pre-push.test.mjs): real pushes through the hook file in a temporary repository
- integration [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/tests/no-adapter.test.mjs): the 4 actions with no hook event, the control, and the count

## Terms

- Adapter: the harness-specific part of Balaur. For Claude Code it is `hooks.json` and the hook commands.
- Hook file: `<git common dir>/hooks/pre-push`, a shell file that runs `balaur.mjs pre-push`.
- Stops: for a push, a non-zero exit and no new ref on the remote. For `gate-approve`, no approval in the README. For a hook command, exit code 2 or a JSON deny.
