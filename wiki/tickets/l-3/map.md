---
type: map
ticket: L-3
updated: 2026-12-10
---
# Map L-3: gate approval and the remote wall

The local gates (Planned?, Shippable?, the git pre-push hook) record and check the approvals of the user in the ticket README. They run with the rights of the caller, so they guard against mistakes. The hard gate is the code host: a protected main branch and a pull request that the user merges.

## Components

| Component | Layer | File | Role | Change |
|---|---|---|---|---|
| repo config | Config | [repo.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/balaur/config/repo.md) | `changeName`: `PR`, `MR`, or `none` (push to main) | planned |
| approveGate | Service | [approve.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/approve.mjs:48) | Checks the form of the answer, and that the hash matches the manifest; writes the README record | |
| guard | Hook | [guard.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/guard.mjs:500) | PreToolUse: `ask` on gate-approve (line 500), deny of a push that skips the hooks (`preTool`, line 525) | |
| pre-push | Git hook | [pre-push.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/pre-push.mjs) | Checks the gates of each pushed commit | |
| no-adapter test | Test | [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/tests/no-adapter.test.mjs:139) | The 4 actions with no adapter, and the count | planned |
| scope | Docs | [scope.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/scope.md:25) | Rows "Core rule" and "Human gates" | planned |
| host baseline | Docs | [baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/baseline.md:125) | Known gaps of the gate guard | planned |
| evidence register | Docs | [register.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/register.md:590) | Rows E-044 and E-045 | planned |

## Flow

- agent -> approveGate: an approval record (local, can be forged)
- agent -> pre-push: a push of the ticket branch (local, can be skipped)
- ticket branch -> pull request: the change on the code host
- user -> code host: the merge in the web UI (the wall)

## Tests

- integration no-adapter.test.mjs: actions 1 to 4, and the count
- unit config.test.mjs: the config reader

## Terms

- Plain shell: a shell with no harness hook event, for example the shell tool of another agent, or a script.
- Adapter: the harness part of Balaur (for Claude Code: `hooks/hooks.json`).
- Remote wall: the branch rule of the code host that refuses each change of main except a merged pull request.
- Ruleset: a branch rule of GitHub that binds admins unless they are in its bypass list.
