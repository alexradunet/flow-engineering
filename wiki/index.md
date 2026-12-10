---
title: Wiki index
type: index
---
# Wiki index

One line per page. The `wiki` skill keeps this list.

## Pages

- [Balaur gate guard](gate-guard/balaur-gate-guard.md): the remote wall (GitHub ruleset on main, the safe probe, 3 limits), the local layers, and the 4 actions with no adapter (1 of 4 stopped, by design)
- [Balaur evals and the managed plugin](tooling/balaur-evals-managed-plugin.md): the managed plugin wins over `--plugin-dir`; probe the path, and run the evals in a bwrap view
- [Claude Code worktree isolation](tooling/claude-code-worktree-isolation.md): the shell commands that a worktree session refuses, and what to do instead

## Closed tickets

- [L-1: Test which gates hold with no Claude Code hook](tickets/l-1.md): `tests/no-adapter.test.mjs` pins 0 of 4
- [L-2: CLI writes gate guard hook](tickets/l-2.md): `balaur.mjs install-hook` (0.8.0), 1 of 4
- [L-3: Remote wall, soft local gates](tickets/l-3.md): the branch rule of the code host is the hard gate; pull request #7
