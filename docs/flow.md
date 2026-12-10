# 🌊 Flow: one task, one branch, one pull request

Flow is the short path for agent work. It is one script, [flow.mjs](../flow/flow.mjs), with 3 commands and no dependency.

## 🧠 The model in 5 lines

1. You write what you want, in 1 to 3 sentences.
2. One agent builds it in its own worktree.
3. The driver runs your check, for example the tests.
4. A second agent reviews the change, and the first agent answers each finding.
5. You read one page, and you merge the pull request.

```mermaid
flowchart LR
  ask["You: the task"] --> build["Agent 1: build"]
  build --> check{"Driver: check"}
  check -- fails --> fix["Agent 1: one more run"]
  fix --> check
  check -- passes --> review["Agent 2: review"]
  review --> answer["Agent 1: answer each finding"]
  answer --> ready["Branch pushed"]
  ready --> merge["You: read and merge"]
```

The merge is the only human gate. Set a branch rule on your code host that refuses a direct push to `main`. Flow does not check that the rule exists. Flow itself pushes only the branch of the task.

## ⌨️ The 3 commands

```bash
flow start "Add a flag that prints the board as JSON. Add tests."
flow status
flow clean
```

| Command | What it does |
|---|---|
| `flow start "<task>"` | Makes the branch `flow/<date>-<words>` and a worktree, runs the steps, pushes the branch, and prints the title and the body of the pull request. |
| `flow status` | Lists each task with its state and the next step. |
| `flow clean` | Removes the worktree, the branch, and the logs of each merged task. |

Run a task in its own terminal. For 2 tasks at the same time, use 2 terminals.

A task starts from the default branch of `origin`, after a fetch. A commit that you did not push is not in the task.

To get the command `flow`, add an alias to your shell profile:

```bash
alias flow='node "/path/to/forge-engineering/flow/flow.mjs"'
```

## 📄 The one file of a task

Each task has one Markdown file in its branch: `tasks/<date>-<words>.md`. It is the state, the record, and the body of the pull request.

| Section | Who writes it | Content |
|---|---|---|
| Ask | You | The task, as you gave it |
| Plan | Agent 1 | At most 10 lines |
| Done when | Agent 1 | The checks that show the task is done |
| Summary | Agent 1 | At most 5 lines: what changed and why |
| Review | Agent 2, then agent 1 | Each finding, with "Fixed" or "Rejected" and a reason |
| Result | The driver | The check result, the count of findings, the size of the change, and the wiki pages that changed |

The worktree of a task is the folder `<repository>.worktrees/<task>`, next to the repository. The logs of the agents and of the check are in the folder `flow/<task>` of the Git directory.

## 🧠 Memory: the wiki

A repository with the file `wiki/index.md` has a memory that grows with each task.

1. **Before the plan,** agent 1 reads `wiki/index.md` and each page that matches the task.
2. **After the work,** agent 1 can record 1 lesson: a gotcha with its cause, or a decision with its reason. It changes or adds at most 1 page, and it adds the line of the page to `wiki/index.md`.
3. **The lesson is in the same pull request.** The section "Result" names the wiki files that changed. You read the lesson with the diff, and your merge decides if it stays.

Your merge is the filter. The evidence register says that notes which an agent writes for itself do not help by themselves (row E-047), and that a long instruction file adds cost (row E-046). So Flow keeps the lessons in small pages that an agent reads only when they match, and a person approves each one.

With no `wiki/index.md`, Flow does not name a wiki. To start a memory, add that file with one heading.

## 🚦 The states

| State | Meaning | Your step |
|---|---|---|
| `building` | Agent 1 works. | None |
| `reviewing` | Agent 2 reads the change. | None |
| `ready` | The check passes and each finding has an answer. The branch is pushed when the repository has a remote. | Read the pull request and merge it. |
| `blocked` | Agent 1 cannot do the task, and it wrote the reason. | Read the task file. Start a new task with a clearer text. |
| `failed` | The check still fails, an agent did not finish, the review is empty, or no file changed. | Read the task file and the log. |

`flow status` also shows 2 states that it finds by itself:

| State | Meaning | Your step |
|---|---|---|
| `merged` | The branch of the task is in the default branch. | Run `flow clean`. |
| `stopped` | The task was not done, and its driver does not run any more. | Run `flow clean <task> --force`, then start the task again. |

Nothing is pushed for a `blocked` or `failed` task.

## 🧱 The 5 rules behind it

1. **One writer for each task.** No agent team, and no parallel writers on one task.
2. **The driver runs git.** An agent only edits files. The driver makes each commit and the push.
3. **The driver runs the check.** The word of an agent that "the tests pass" is not the proof. The driver removes each file that the check wrote.
4. **The reviewer cannot change code.** The driver puts the worktree back to the commit before the review, and it keeps only the section "Review".
5. **An agent can stop.** When a check cannot pass, the agent writes `BLOCKED` with the reason. It does not change the check.

Each rule comes from the evidence register ([register.md](research/register.md)): rows E-001, E-007, E-024, E-032, E-033, E-036, E-041, and E-044.

## 🔌 Harnesses

One task can use 2 harnesses: one writes, and one reviews.

```bash
flow start "<task>" --harness pi --reviewer claude
```

| Name | Command of one run | State |
|---|---|---|
| `claude` | `claude -p "<prompt>" --permission-mode auto` | Run with Flow on 2026-12-10 |
| `pi` | `pi -p --approve "<prompt>"` | Run with Flow on 2026-12-10 |
| `codex` | `codex exec --sandbox workspace-write "<prompt>"` | From the documentation only. Not run. |
| `opencode` | `opencode run "<prompt>"` | From the documentation only. Not run. |

A harness needs only 2 things: a command that takes a prompt and ends, and the rights to edit files and run commands in a folder. To add or change a harness, set `harnesses` in `.flow.json`.

## ⚙️ Settings

Flow needs no setting. The file `.flow.json` in the repository root can set these keys:

| Key | Default | Meaning |
|---|---|---|
| `harness` | `claude` | The agent that writes |
| `reviewer` | The value of `harness` | The agent that reviews |
| `check` | `npm test`, when `package.json` has a test script | The command that must pass |
| `minutes` | `30` | The time limit of one agent run |
| `dir` | `tasks` | The folder of the task files |
| `wiki` | `wiki` | The folder of the memory pages |
| `harnesses` | None | More harness commands, as a list with `{prompt}` |

Each key of the first 4 is also an option of `flow start`, for example `--check "cargo test"`. The option `--no-push` keeps the branch local.

## ⚠️ Limits

- An agent runs with the rights of your user. The worktree keeps its changes apart, and the branch rule keeps `main` safe. Nothing else is a wall.
- You do not approve a plan before the work. A wrong plan costs agent time, and you see it in the pull request. For work where a wrong change can break your machine, use a session that you watch.
- `flow clean` finds a merged task by its commits. After a squash merge, remove the task with `flow clean <task> --force`.
- The check is as good as your tests. With no check command, the review is the only check.
- The driver keeps no file that the check writes. A check that must change a tracked file does not fit.
- `codex` and `opencode` were not run. Correct their commands in `.flow.json` when they differ.

## 🧪 Tests

`tests/flow.test.mjs` runs each path with a stand-in agent in a temporary repository. No test starts a real harness.
