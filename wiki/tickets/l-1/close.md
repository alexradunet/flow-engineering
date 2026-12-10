---
type: close
ticket: L-1
gate: Learned?
updated: 2026-12-10
---
# Close L-1: Test which gates hold with no Claude Code hook

Result: `main` has `tests/no-adapter.test.mjs` (the push `e357ed7..860e71f`, [journal](journal.md)). It pins that with no Claude Code hook event, a gate stops 0 of 4 risky actions ([proof](proof.md)). [docs/baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/baseline.md) and the register rows E-045 and E-017 of [register.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/register.md) record the count.

Wiki: 2 pages to create, 0 pages to update.

Need from you: GO on Learned?. Then I write the wiki pages and the Close commit.

## What you now know

- Each of the 4 actions is held only by the Claude Code adapter: 2 Claude Code hooks (session start and `PreToolUse`) write the pre-push hook file, and the `PreToolUse` hook denies `--no-verify` and asks on `gate-approve`. The core rule of [scope.md](/home/alex/Projects/forge-engineering.worktrees/l-1-gates-without-claude-hook-test/docs/research/scope.md) holds for 0 of 4 ([code read](evidence/2026-12-10-code-read.md), [baseline run](evidence/2026-12-10-baseline-1.md)).
- `onFailure: "block"` closes action 4 in Claude Code ([hooks page](https://code.claude.com/docs/en/hooks.md); the mutation run in [proof runs](evidence/2026-12-10-proof-runs.md) gives 1 of 4). It is a part of the adapter, so a fix that holds for the core rule must be in the CLI or in a git hook.
- A push with `--no-verify` and `gate-approve` by hand are also the documented paths of the user in a terminal (`docs/baseline.md`, the rows on a squash merge and a plugin update). With no harness, Balaur has no signal that tells a person from an agent, so a fix must keep the path of the user ([plan review](evidence/plan-review-001.md)).
- A test that calls `ensureHook` in its own process must clean its own environment first (`GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM`, `clearGitEnv`, `GIT_TEMPLATE_DIR`). Else a `GIT_DIR` from a hook can make it write the hook file of the clone. This is from the [plan review](evidence/plan-review-001.md); run B of the [proof runs](evidence/2026-12-10-proof-runs.md) shows that the cleaned test is safe.
- The worktree isolation of a Claude Code session refused 3 command forms in this ticket: a command that sets `GIT_CONFIG_GLOBAL` or `GIT_DIR`, a heredoc whose text names git, and `sed` with a path in a variable ([journal](journal.md), problem entry). The user runs such a command with `!` in the prompt.

## Wiki changes

- `gate-guard/balaur-gate-guard.md`: create. Title "Balaur gate guard" (the baseline already names this page). The 2 layers (git pre-push hook, Claude Code `PreToolUse` hook) and what each holds. The table of the 4 actions with no adapter and the count 0 of 4, with `tests/no-adapter.test.mjs` as the conformance check. `onFailure` is in the adapter. A fix must keep the path of the user in a terminal. How a test of the guard keeps the hook file of the clone safe.
- `tooling/claude-code-worktree-isolation.md`: create. The worktree isolation refuses a command that sets `GIT_CONFIG_GLOBAL` or `GIT_DIR`, a heredoc whose text names git, and `sed` with a variable path. Fix: plain commands with literal paths, the Write tool for file text, and `!` for a run that needs the variables.

## Ticket summary

The core rule "No gate depends on an adapter" (`docs/research/scope.md`) had no test. L-1 added `tests/no-adapter.test.mjs`. It runs 4 risky actions in temporary repositories with no Claude Code hook event: a push with no hook file, a push with `--no-verify`, `gate-approve` from a plain shell, and the `PreToolUse` hook command of `hooks.json` with a missing script (a stand-in for a hook that fails in a harness). No gate stops any of them (0 of 4), and the test pins this count, so each later fix changes it on purpose.

- Root cause: each of the 4 actions is held only by a Claude Code hook (the adapter).
- Fix: a measurement only. Each gap fix is a ticket of its own, and it must keep the path of the user in a terminal.
- Knowledge: [Balaur gate guard](../gate-guard/balaur-gate-guard.md), [Claude Code worktree isolation](../tooling/claude-code-worktree-isolation.md) (links relative to `wiki/tickets/l-1.md`)
