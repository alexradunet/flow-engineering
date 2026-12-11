# 🌊 Flow

One tool for agent work: one task, one branch, one pull request.

1. You write what you want, in 1 to 3 sentences.
2. An agent builds it in its own worktree.
3. The driver runs your tests.
4. A fresh agent reviews the change, and the first agent answers each finding.
5. You read one page, and you merge the pull request.

For work that is not clear, you design with an agent first, and a fresh agent tests the design before the build.

The files remember (the task file and the wiki), and each agent run starts fresh. This is the Elephant-Goldfish model of Dave Rensin.

## 🗺️ The whole flow

A box with `flow` in it is a command that you type. Each other box is done for you.

```mermaid
flowchart TD
  task["You: write the task in 1 to 3 sentences"] --> clear{"Is the task clear,<br/>and cheap to get wrong?"}

  clear -- "yes" --> start["flow start #quot;task#quot;"]
  clear -- "no" --> design["flow design #quot;task#quot;<br/>You and an agent write the design"]

  design --> fish["Fresh agent: reads the design<br/>and writes its questions"]
  fish --> good{"You: is the design good?"}
  good -- "no: flow design #lt;task#gt;" --> design
  good -- "yes: flow build #lt;task#gt;" --> build

  start --> build["Agent: builds in its own worktree"]
  build --> check{"Driver: runs your tests"}
  check -- "fail: one more run" --> build
  check -- "pass" --> review["Fresh agent: reviews the change.<br/>The first agent answers each finding."]
  review --> ready["READY: the driver pushed the branch"]
  ready --> merge["You: read the pull request and merge"]
  merge --> clean["flow clean"]
```

At any time, `flow status` lists each task with its state and your next step. A task that ends with `BLOCKED` or `FAILED` has the reason in its task file.

> ⚠️ An agent that Flow starts runs with the rights of your user and with no sandbox from Flow, so the merge protects only `main`, not your machine or your secrets.

## 📥 Install

Flow is one script with no dependency. It needs Node 22 or later, git with your `user.name` and `user.email` set, and one agent harness that is logged in: Claude Code or Pi. Each other harness is one setting ([docs/flow.md](docs/flow.md)). It runs on Linux and macOS.

**One file from a release.** You can read the whole tool before you run it.

```bash
mkdir -p ~/.local/bin
curl -fsSLo ~/.local/bin/flow.mjs https://raw.githubusercontent.com/alexradunet/flow-engineering/v0.0.1/flow/flow.mjs
chmod +x ~/.local/bin/flow.mjs
ln -s flow.mjs ~/.local/bin/flow
flow --version
```

The folder `~/.local/bin` must be on your PATH.

**A clone.** Add an alias to your shell profile:

```bash
alias flow='node "/path/to/this/repository/flow/flow.mjs"'
```

**Nix.** The flake gives the command `flow` as `packages.<system>.default`, and `overlays.default` adds `pkgs.flow-engineering`.

The npm package `flow-bin` (a type checker) also installs a command with the name `flow`. When you have both, give this tool a different alias.

## 🚀 Quick start

This makes a new repository and runs one small task in it. The run uses your harness, so it uses your plan or your credit. It takes about 1 minute.

```bash
mkdir hello && cd hello && git init -b main
flow start "Add a file hello.txt with the word hello." --check "test -f hello.txt"
```

Flow prints the name of the task, `<date>-<words>`, and at the end `READY`. The branch of the task is `flow/<task>`. Then:

```bash
flow status                 # the task, its state, and your next step
git diff main...flow/<task> # the change, with the task file that tells what was done
git merge flow/<task>       # in a repository with a remote, you merge the pull request
flow clean                  # remove the worktree and the branch of the merged task
```

Each task adds one file, `tasks/<task>.md`, that tells what was asked and what was done. It is merged with the change. In a repository with no commit, Flow makes an empty first commit with the name `Start`.

In a repository with a remote `origin`, Flow pushes the branch. The lines `Title` and `Body` that it prints are the text for the pull request. Flow calls no code host and needs no `gh`.

## 🧭 Pick your path

| Your case | Command |
|---|---|
| Clear work, where a wrong result is cheap | `flow start "<task>"` |
| Work that can be read in 2 ways, or where a wrong result is costly | `flow design "<task>"`, then `flow build <task>` |
| Old code base, first time | `flow map` (experimental) |
| See the tasks | `flow status` |
| After a merge | `flow clean` |

The page [docs/flow.md](docs/flow.md) has the rest: the task file, the wiki as memory, the states, the harnesses, the settings, the recipes, and the limits.

## 🧪 Before 1.0

- Each release before 1.0 can change the commands, the settings, the prompts, and the format of the task file. [CHANGELOG.md](CHANGELOG.md) names each change.
- The public interface is: the 6 commands and their options, the keys of `.flow.json`, the exit codes, the names of the states, and the names of the sections of a task file.
- Flow sends no telemetry. Its run record is a local file in the Git directory.

## 🐘 Flow and the Elephant-Goldfish plugin

Google publishes a plugin for the same model: [elephant-goldfish-model](https://github.com/google/elephant-goldfish-model). The plugin designs and reviews a design, and it needs a harness that can make fresh subagents. Flow also builds the change, runs your check, and reviews the diff. Its fresh reader is a new process, so it works with each harness that takes a prompt.

## 🗑️ Uninstall

1. In each repository, run `flow status`. Remove each task that is left with `flow clean <task> --force`. This also removes a branch that is not merged, with its work.
2. Remove the folder `flow` in the Git directory of the repository (`.git/flow`): the logs and the run record.
3. Remove the folder `<repository>.worktrees`, which is empty now.
4. Remove the script and its link, or the alias.

Flow writes nothing outside the repository, its folder `<repository>.worktrees`, and its Git directory.

## 📦 Where things live

| Path | Content |
|---|---|
| `flow/flow.mjs` | The tool |
| `docs/flow.md` | The page for the user |
| `tests/flow.test.mjs` | The tests, with a stand-in agent |
| `wiki/` | The memory of this repository |
| `docs/research/` | The evidence behind the rules of Flow |
| `CHANGELOG.md` | What changed in each release |

## 🛠️ Develop

Run `npm test`. With Nix, run `nix flake check -L`. No test starts a real harness.

A change of `main` needs a pull request.

## 🕰️ History

This repository held the Balaur plugin for Claude Code until 2026-12-10. Flow replaced it, and the history starts again with version 0.0.1.

## 📄 License

MIT. See [LICENSE](LICENSE).
