# 🌊 Flow: one task, one branch, one pull request

Flow is one tool for agent work, small or large, in a new project or in an old code base. It is one script, [flow.mjs](../flow/flow.mjs), with no dependency.

## 🐘🐟 The idea: the files are the elephant, each agent is a goldfish

- **The elephant remembers.** In Flow, the elephant is 2 kinds of file: the task file of the work, and the wiki of the repository.
- **A goldfish forgets.** Each agent run starts fresh. It knows only what the files say.
- **The test:** when a fresh agent cannot do the work from the files, the files are not complete. Correct the files, not the agent.

The idea is the Elephant-Goldfish model of Dave Rensin ([the essay](https://drensin.medium.com/elephants-goldfish-and-the-new-golden-age-of-software-engineering-c33641a48874)). Flow keeps its core and makes it smaller: see "Differences from the essay" below.

## 🧭 Pick your path

| Your case | Command | Your steps |
|---|---|---|
| Small, clear work | `flow start "<task>"` | Write the task. Merge. |
| Large or unclear work | `flow design "<task>"`, then `flow build <task>` | Design with the agent. Read what the fresh reader asks. Approve. Merge. |
| Old code base, first time | `flow map` | Read the map pages. Merge. |
| New project | `flow design "<the first feature>"` | The same as large work. Flow makes the first commit when the repository has none. |

```mermaid
flowchart LR
  ask["You: the task"] --> size{"Small and clear?"}
  size -- yes --> build["Agent: build"]
  size -- no --> design["You and an agent: design"]
  design --> fish["Fresh agent: test the design"]
  fish -- questions --> design
  fish -- you approve --> build
  build --> check{"Driver: check"}
  check -- fails --> build
  check -- passes --> review["Fresh agent: review"]
  review --> ready["Branch pushed"]
  ready --> merge["You: read and merge"]
```

The merge is the last human gate. Large work has one more: you approve the design before the build. Set a branch rule on your code host that refuses a direct push to `main`. Flow does not check that the rule exists. Flow itself pushes only the branch of the task.

## ⌨️ The commands

```bash
flow start "Add a flag that prints the board as JSON. Add tests."
flow design "Let a task use a different model for the review."
flow build <task>
flow map
flow status
flow clean
```

| Command | What it does |
|---|---|
| `flow start "<task>"` | Makes the branch `flow/<date>-<words>` and a worktree. An agent builds, the driver runs the check, a fresh agent reviews, and the driver pushes the branch and prints the pull request text. |
| `flow design "<task>"` | Opens a session with an agent in this terminal. The agent interviews you, challenges the idea, and writes the design into the task file. It writes no code. When you end the session, a fresh agent reads the design and writes what it does not understand. |
| `flow design <task>` | Opens a new session that goes through the questions of the fresh agent with you. Then a fresh agent reads the design again. |
| `flow build <task>` | You approve the design. An agent follows the plan exactly, and the steps of `flow start` run. |
| `flow map` | Starts a task that writes one page for each top-level code folder into `wiki/map/`. |
| `flow status` | Lists each task with its state and the next step. |
| `flow clean` | Removes the worktree, the branch, and the logs of each merged task. |

Run a task in its own terminal. For 2 tasks at the same time, use 2 terminals.

A task starts from the default branch of `origin`, after a fetch. A commit that you did not push is not in the task.

To get the command `flow`, add an alias to your shell profile:

```bash
alias flow='node "/path/to/this/repository/flow/flow.mjs"'
```

## 📄 The one file of a task

Each task has one Markdown file in its branch: `tasks/<date>-<words>.md`. It is the state, the record, and the body of the pull request.

| Section | Who writes it | Content |
|---|---|---|
| Ask | You | The task, as you gave it |
| Plan | The builder, or the design session | Small work: at most 10 lines. Large work: the design, with the parts Problem, Technical plan, Alternatives, and Files. |
| Done when | The same | The checks that show the work is done |
| Goldfish | The fresh reader of a design | What it understood, its questions, and its critic findings |
| Summary | The builder | At most 5 lines: what changed and why |
| Review | The reviewer, then the builder | Each finding, with "Fixed" or "Rejected" and a reason |
| Result | The driver | The check result, the count of findings, the size of the change, and the wiki pages that changed |

The worktree of a task is the folder `<repository>.worktrees/<task>`, next to the repository. The logs of the agents and of the check are in the folder `flow/<task>` of the Git directory.

## 🧠 Memory: the wiki

A repository with the file `wiki/index.md` has a memory that grows with each task.

1. **Before the work,** the agent reads `wiki/index.md` and each page that matches the task.
2. **After the work,** the agent can record 1 lesson: a gotcha with its cause, or a decision with its reason. It changes or adds at most 1 page, and it adds the line of the page to `wiki/index.md`.
3. **The lesson is in the same pull request.** The section "Result" names the wiki files that changed. You read the lesson with the diff, and your merge decides if it stays.

Your merge is the filter. The evidence register says that notes which an agent writes for itself do not help by themselves (row E-047), and that a long instruction file adds cost (row E-046). So Flow keeps the lessons in small pages that an agent reads only when they match, and a person approves each one.

For an old code base, `flow map` gives the wiki its first pages. Read them with care before you merge: the essay reports that a first description of code by an agent is wrong in about half of the leaf folders.

With no `wiki/index.md`, Flow does not name a wiki. To start a memory by hand, add that file with one heading.

## 🚦 The states

| State | Meaning | Your step |
|---|---|---|
| `designing` | The design session is open, or it ended with no plan. | Design with the agent, or continue with `flow design <task>`. |
| `designed` | The design has a plan, and a fresh agent read it. | Read the section "Goldfish". Then `flow design <task>` or `flow build <task>`. |
| `building` | An agent builds. | None |
| `reviewing` | A fresh agent reads the change. | None |
| `ready` | The check passes and each finding has an answer. The branch is pushed when the repository has a remote. | Read the pull request and merge it. |
| `blocked` | The agent cannot do the task, and it wrote the reason. | Read the task file. Start a new task with a clearer text. |
| `failed` | The check still fails, an agent did not finish, a review is empty, or no file changed. | Read the task file and the log. For a design that you approved, `flow build <task>` starts the build again from that design. |

`flow status` also shows 2 states that it finds by itself:

| State | Meaning | Your step |
|---|---|---|
| `merged` | The branch of the task is in the default branch. | Run `flow clean`. |
| `stopped` | The task was not done, and its driver does not run any more. | For a design that you approved, run `flow build <task>` again. For other work, run `flow clean <task> --force`, then start the task again. |

Nothing is pushed for a design, or for a `blocked` or `failed` task. When the fresh reader of a design fails, the design is kept, and `flow design <task>` runs the reader again.

## 🧱 The 6 rules behind it

1. **One writer for each task.** No agent team, and no parallel writers on one task.
2. **The driver runs git.** An agent only edits files. The driver makes each commit and the push.
3. **The driver runs the check.** The word of an agent that "the tests pass" is not the proof. The driver removes each file that the check wrote.
4. **A reader cannot change code.** A reviewer, a fresh reader, and a design session can change only their own sections of the task file. The driver puts each other change back.
5. **An agent can stop.** When a check cannot pass, or an approved plan cannot work, the agent writes `BLOCKED` with the reason. It does not change the check or the plan.
6. **Each run starts fresh.** No step needs the memory of a session. What must survive is in a file.

The rules come from the evidence register ([register.md](research/register.md)): rows E-001, E-007, E-024, E-032, E-033, E-036, E-041, E-044, and E-050.

## 🔌 Harnesses

One task can use 2 harnesses: one writes, and one reviews and tests the design.

```bash
flow start "<task>" --harness pi --reviewer claude
```

| Name | One headless run | A session with you | State |
|---|---|---|---|
| `claude` | `claude -p "<prompt>" --permission-mode auto` | `claude "<prompt>"` | Both run with Flow on 2026-12-10 |
| `pi` | `pi -p --approve "<prompt>"` | `pi --approve "<prompt>"` | The headless run was run with Flow on 2026-12-10. The session was not run. |
| `codex` | `codex exec --sandbox workspace-write "<prompt>"` | `codex "<prompt>"` | From the documentation only. Not run. |
| `opencode` | `opencode run "<prompt>"` | `opencode --prompt "<prompt>"` | From the documentation only. Not run. |

A harness needs only 2 things: a command that takes a prompt and ends, and the rights to edit files and run commands in a folder. To add or change a harness, set `harnesses` in `.flow.json`: a list is the command for both forms, and an object can have the keys `run` and `chat`.

## ⚙️ Settings

Flow needs no setting. The file `.flow.json` in the repository root can set these keys:

| Key | Default | Meaning |
|---|---|---|
| `harness` | `claude` | The agent that writes |
| `reviewer` | The value of `harness` | The agent that reviews and that tests a design |
| `check` | `npm test`, when `package.json` has a test script | The command that must pass |
| `minutes` | `30` | The time limit of one headless agent run |
| `dir` | `tasks` | The folder of the task files |
| `wiki` | `wiki` | The folder of the memory pages |
| `harnesses` | None | More harness commands, with `{prompt}` |

Each key of the first 4 is also an option, for example `--check "cargo test"`. An option that you give to `flow design <task>` or `flow build <task>` stays with the task. The option `--no-push` keeps the branch local.

## ⚠️ Limits

- An agent runs with the rights of your user. The worktree keeps its changes apart, and the branch rule keeps `main` safe. Nothing else is a wall.
- Small work has no plan approval. A wrong plan costs agent time, and you see it in the pull request. Use `flow design` when a wrong plan is costly.
- For work where a wrong change can break your machine, use a session that you watch, not Flow.
- A design session is a new folder for the harness. Claude Code asks one time for each task if you trust the folder.
- Between 2 steps of a design, you can change the sections "Plan" and "Done when" by hand. The driver puts each other change of the worktree back.
- A new project starts from an empty first commit. A file that is not in a commit is not in the task.
- `flow clean` finds a merged task by its commits. After a squash merge, remove the task with `flow clean <task> --force`.
- The check is as good as your tests. With no check command, the review is the only check.
- The driver keeps no file that the check writes. A check that must change a tracked file does not fit.
- `codex` and `opencode` were not run. Correct their commands in `.flow.json` when they differ.

## 🔁 Differences from the essay

| The essay | Flow |
|---|---|
| 3 goldfish tests, each in a new session: comprehension, critic, and readiness | 1 fresh reader that does the 3 jobs in one run. An eval of Balaur on 2026-11-26 found that 1 critic named as many planted problems as a panel of 3. |
| Repeat each test until the findings are small | You decide: `flow design <task>` for one more round, or `flow build <task>` |
| A README for each folder, from the leaves to the root | `flow map`: one page for each top-level code folder, at most 12 |
| The design document lists each file | The same: the part "Files" of the plan |
| A code review by an agent, repeated | 1 review by a fresh agent, and the builder answers each finding |
| No word on tests | The driver runs your check command, and the result is in the pull request |

## 🧪 Tests

`tests/flow.test.mjs` runs each path with a stand-in agent in a temporary repository. No test starts a real harness.
