# 🌊 Flow

One skill for agent work: one task, one branch, one pull request.

1. You tell your agent what you want, in 1 to 3 sentences, and you name Flow.
2. The agent plans and builds on a branch of the task.
3. A script runs your tests.
4. A fresh reader reviews the change, and the agent answers each finding.
5. You read one page, and you merge the pull request.

For work that is not clear, you design with the agent first, and a fresh reader tests the design before the work.

Flow is one folder in the open format of Agent Skills, plus 4 lines in `AGENTS.md`. It holds no part for one agent program, one model, or one provider. Tickets, pull requests, and the memory can live where you choose: each repository binds them once.

The files remember (the task file and the wiki), and each session can start fresh. This is the Elephant-Goldfish model of Dave Rensin.

## 🗺️ The whole flow

A box with "You" is your step. The script does each commit, the check, and the push.

```mermaid
flowchart TD
  task["You: tell the agent the task, and name Flow"] --> look["Agent: reads the task and the code"]
  look --> clear{"Agent: is a design needed?<br/>You can say otherwise"}

  clear -- "no" --> plan["Agent: writes a short plan"]
  clear -- "yes" --> design["You and the agent: write the design"]

  design --> fish["Fresh reader: reads the design<br/>and writes its questions"]
  fish --> good{"You: is the design good?"}
  good -- "no: change the plan" --> design
  good -- "yes: you say approve" --> build

  plan --> build["Agent: does the work on the task branch"]
  build --> check{"Script: runs your tests"}
  check -- "fail: at most 3 times" --> build
  check -- "pass" --> review["Fresh reader: reviews the change.<br/>The agent answers each finding."]
  review --> ready["READY: the script pushed the branch"]
  ready --> merge["You: read the pull request and merge"]
  merge --> clean["You: say Flow clean"]
```

At any time, "Flow status" lists each task with its state and the next step. A task that is `blocked` waits for your answer. The reason is in its task file.

> ⚠️ The agent of your session runs with the rights of your user, and Flow adds no sandbox. The merge protects only `main`, not your machine or your secrets.

## 📥 Install

Flow needs Node 22 or later, git with your `user.name` and `user.email` set, and a harness that reads Agent Skills or that can read a file. It is made for Linux and macOS, and its tests run on Linux.

**1. Copy the folder into your repository.** You can read all of it before you use it: 3 pages and one script.

```bash
git clone --depth 1 --branch v0.1.0 https://github.com/alexradunet/flow-engineering /tmp/flow-engineering
mkdir -p .agents/skills
cp -r /tmp/flow-engineering/.agents/skills/flow .agents/skills/flow
```

**2. Ask your agent to set it up.** Open a session of your harness in the repository, and say:

> Read `.agents/skills/flow/SKILL.md` and set up Flow.

This sentence is made for each harness that can read a file. The setup is the first task of Flow in the repository. In it, the agent:

- tests the rights that the script needs,
- makes what its own program needs to find the skill in later sessions (for some, a link or a setting),
- adds the Flow block to `AGENTS.md`,
- asks you where tickets and pull requests live, and writes your answers to `.flow.json`.

You read the result as a pull request.

**The rights that the script needs.** It writes to the Git directory, because it makes each commit, and it pushes one branch. A harness with a sandbox can refuse both. Give these 2 rights in the way of your harness, or run the commands of the script in a terminal yourself.

**Nix.** The flake gives the skill folder as `packages.<system>.default`, below `share/agent-skills/flow`.

## 🚀 Quick start

After the setup, in a session of your harness:

> Use Flow: add a file hello.txt with the word hello.

The agent reads the code, says that this task needs no design, and starts. You see the states go by: `planning`, `building`, `reviewing`, `ready`. Then:

- Read the pull request. Its body is the summary of the agent and the result of the script. The task file in the change tells what was asked and what was done.
- Merge it on your code host.
- Say "Flow clean" to remove the branch of the merged task.

Each task adds one file, `tasks/<task>.md`. It is merged with the change.

## 🗣️ What you say

| Your case | You say |
|---|---|
| A new task | "Use Flow: \<the task\>" |
| A task from a ticket | "Use Flow for ticket 12" |
| Continue a task, also in a new session | "Flow, next" |
| Approve a design | "Approve" |
| See the tasks | "Flow status" |
| After a merge | "Flow clean" |

The page [docs/flow.md](docs/flow.md) has the rest: the commands of the script, the task file, the capabilities, the wiki as memory, the states, the settings, the recipes, and the limits.

## 🧪 Before 1.0

- Each release before 1.0 can change the commands, the settings, the jobs, and the format of the task file. [CHANGELOG.md](CHANGELOG.md) names each change.
- The public interface is: the 6 commands of the script and their options, the keys of `.flow.json`, the exit codes, the names of the states, and the names of the sections of a task file.
- Flow sends no telemetry. Its run record is a local file in the Git directory.
- Flow is tried in no harness yet. A harness, a model, or a system counts as tried only after one real task reached `ready` in it. [docs/flow.md](docs/flow.md) has the list.

## ⬆️ From Flow 0.0.1

Flow 0.0.1 was a terminal command that started each agent itself. Flow 0.1.0 is a skill, and your session is the agent.

1. Finish or remove each task of 0.0.1 with the old command (`flow clean`), and remove the folder `<repository>.worktrees`.
2. Remove the old command, its link, or its alias.
3. In `.flow.json`, remove the keys `harness`, `reviewer`, `harnesses`, `minutes`, and `setup`. Change `"wiki": "<folder>"` to `"memory": { "backend": "files", "target": "<folder>" }`.
4. Install the skill as above.

The tag `v0.0.1` keeps the old tool.

## 🐘 Flow and the Elephant-Goldfish plugin

Google publishes a plugin for the same model: [elephant-goldfish-model](https://github.com/google/elephant-goldfish-model). The plugin designs and reviews a design. Flow also builds the change, runs your check, and reviews the diff. Flow asks for a fresh reader as a property, so a harness with no sub-agents can use a new session.

## 🗑️ Uninstall

1. In each repository, ask for "Flow status". Remove each task that is left with `clean <task> --force`. This also removes a branch that is not merged, with its work.
2. Remove the folder `flow` in the Git directory of the repository (`.git/flow`): the logs and the run record.
3. Remove the folder `.agents/skills/flow`, the Flow block of `AGENTS.md`, the file `.flow.json`, and what your harness made at the setup.

Flow writes nothing outside the repository and its Git directory.

## 📦 Where things live

| Path | Content |
|---|---|
| `.agents/skills/flow/` | Flow: the page for the agent, the script, and 2 reference pages |
| `docs/flow.md` | The page for the user |
| `tests/flow.test.mjs` | The tests of the script |
| `wiki/` | The memory of this repository |
| `docs/research/` | The evidence behind the rules of Flow |
| `CHANGELOG.md` | What changed in each release |

## 🛠️ Develop

Run `npm test`. With Nix, run `nix flake check -L`. No test starts an agent.

A change of `main` needs a pull request.

## 🕰️ History

This repository held the Balaur plugin for Claude Code until 2026-12-10. Flow replaced it, and the history starts again with version 0.0.1. Flow 0.0.1 was a script that started each agent. Since 0.1.0, Flow is a skill.

## 📄 License

MIT. See [LICENSE](LICENSE).
