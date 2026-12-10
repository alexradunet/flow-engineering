# 🌊 Flow

One tool for agent work: one task, one branch, one pull request.

1. You write what you want, in 1 to 3 sentences.
2. An agent builds it in its own worktree.
3. The driver runs your tests.
4. A fresh agent reviews the change, and the first agent answers each finding.
5. You read one page, and you merge the pull request.

For large work, you design with an agent first, and a fresh agent tests the design before the build.

The files remember (the task file and the wiki), and each agent run starts fresh. This is the Elephant-Goldfish model of Dave Rensin.

## 🚀 Start

Flow is one script with no dependency. It needs Node 20 or later, git, and one agent harness: Claude Code, Pi, Codex CLI, or OpenCode.

```bash
alias flow='node "/path/to/this/repository/flow/flow.mjs"'
```

With Nix, the flake gives the command `flow` as `packages.<system>.default`, and `overlays.default` adds `pkgs.flow-engineering`.

## 🧭 Pick your path

| Your case | Command |
|---|---|
| Small, clear work | `flow start "<task>"` |
| Large or unclear work | `flow design "<task>"`, then `flow build <task>` |
| Old code base, first time | `flow map` |
| See the tasks | `flow status` |
| After a merge | `flow clean` |

The page [docs/flow.md](docs/flow.md) has the rest: the task file, the wiki as memory, the states, the harnesses, the settings, and the limits.

## 📦 Where things live

| Path | Content |
|---|---|
| `flow/flow.mjs` | The tool |
| `docs/flow.md` | The page for the user |
| `tests/flow.test.mjs` | The tests, with a stand-in agent |
| `wiki/` | The memory of this repository |
| `docs/research/` | The evidence behind the rules of Flow |

## 🛠️ Develop

Run `npm test`. With Nix, run `nix flake check -L`. No test starts a real harness.

A change of `main` needs a pull request.

## 🕰️ History

This repository held the Balaur plugin for Claude Code until 2026-12-10. Flow replaced it. The tag `balaur-final` has the last state with the plugin.

## 📄 License

MIT. See [LICENSE](LICENSE).
