# 🌊 Flow: one task, one branch, one pull request

Flow is one skill for agent work, small or large, in a new project or in an old code base. It is one folder, [.agents/skills/flow](../.agents/skills/flow), in the open format of Agent Skills. It holds no part for one agent program: each harness that reads skills can use it as it is.

The folder has a page of rules for the agent, and one script with no dependency, [flow.mjs](../.agents/skills/flow/scripts/flow.mjs). The script starts no agent. The agent of your session calls it, and the script holds the order of the steps.

## 🐘🐟 The idea: the files are the elephant, each agent is a goldfish

- **The elephant remembers.** In Flow, the elephant is 2 kinds of file: the task file of the work, and the wiki of the repository.
- **A goldfish forgets.** Each session can start fresh. It knows only what the files say.
- **The test:** when a fresh agent cannot do the work from the files, the files are not complete. Correct the files, not the agent.

The idea is the Elephant-Goldfish model of Dave Rensin ([the essay](https://drensin.medium.com/elephants-goldfish-and-the-new-golden-age-of-software-engineering-c33641a48874)). Flow keeps its core and makes it smaller: see "Differences from the essay" below.

## 🛤️ The path

You open a session of your harness in the repository, and you ask for a task with Flow. There is one path.

```mermaid
flowchart LR
  ask["You: the task"] --> look["Agent: reads the task and the code"]
  look --> size{"Agent: a design?<br/>You can say otherwise"}
  size -- no --> build["Agent: plan, then work"]
  size -- yes --> design["You and the agent: design"]
  design --> fish["Fresh reader: tests the design"]
  fish -- questions --> design
  fish -- you approve --> build
  build --> check{"Script: check"}
  check -- fails --> build
  check -- passes --> review["Fresh reader: review"]
  review --> ready["Script: pushes the branch"]
  ready --> merge["You: read and merge"]
```

1. **The agent looks first.** It reads the task and the code, and it says in one line if it makes a design, with the reason. It makes one when the task can be read in 2 ways, or when a wrong result is costly. Size alone is not the reason. You can say otherwise.
2. **With a design,** you and the agent write the plan together. A fresh reader tests it and writes its questions. The agent stops, and you approve or change the plan.
3. **The agent does the work** on the branch of the task, in the checkout of the session.
4. **The script runs your check.** After 3 failed checks in one step, the task is blocked.
5. **A fresh reader reviews the change,** and the first agent answers each finding.
6. **The script pushes the branch** and prints the text of the pull request. You read it and merge.

The merge is the last human gate. A design has one more: you approve it before the work. Set a branch rule on your code host that refuses a direct push to `main`. Flow does not check that the rule exists. Flow itself pushes only the branch of the task.

## 🗣️ What you say

How you call a skill differs between harnesses, so Flow has no fixed command for you. Say it in words, and name Flow:

| You say | What happens |
|---|---|
| "Use Flow: add a flag that prints the board as JSON. Add tests." | A new task starts |
| "Use Flow for ticket 12." | A new task starts from a ticket (see "Capabilities") |
| "Flow, next." | The agent continues the task of the branch that is checked out. Use this in a new session. |
| "Approve." | You approve the design. Only you can say this. |
| "Flow status." | Each task, with its state and the next step |
| "Flow clean." | Removes the branch of each merged task |
| "Set up Flow." | The first use in a repository (see "Install" in the [README](../README.md)) |

Flow runs only when you name it. The agent does not start it by itself for each change.

## ⌨️ The commands of the script

The agent runs these. You can run them too, with `node .agents/skills/flow/scripts/flow.mjs <command>`.

| Command | What it does |
|---|---|
| `start "<ask>" [--design] [--ticket <id>]` | Makes the branch `flow/<date>-<words>` from the default branch of `origin`, after a fetch, and makes the task file. It refuses a checkout with changes that are not in a commit. |
| `next` | Looks at the state of the task. Does the fixed work of the step: the commit, the check, the push. Then prints the next job with its full instruction. When the step is not done, it prints `NOT DONE` with the reason. |
| `approve` | Works only after a fresh reader read the design. Records the commit of the approved plan in the task file. |
| `status` | Lists each task with its state and the next step. |
| `clean [<task> --force]` | Goes back to the default branch and removes the branch and the logs of each merged task. A squash merge is a merge. With a name and `--force`, it removes a task that you give up, with its branch and with no backup. |
| `doctor` | Tests `.flow.json`, the check command, the remote, the Node version, and a write to the Git directory. It changes nothing. |
| `--version` | Prints the version of Flow and of Node. |

The task is always the one of the branch that is checked out. So no command needs the name of a task, and a new session, also in a different harness, continues with `next`.

An option or a command that the script does not know is an error. The exit codes are: 0 done, 1 an error or a failed push, 2 the step is not done or the task is blocked.

## 📄 The one file of a task

Each task has one Markdown file in its branch: `tasks/<date>-<words>.md`. It is the state, the record, and the body of the pull request.

| Section | Who writes it | Content |
|---|---|---|
| Ask | You | The task, as you gave it |
| Plan | The agent, or you and the agent | With no design: at most 10 lines, and each assumption as one line. With a design: the parts Problem, Technical plan, Alternatives, and Files. |
| Done when | The same | The checks that show the work is done |
| Goldfish | The fresh reader of a design | What it understood, its questions, and its critic findings |
| Summary | The agent | At most 5 lines: what changed and why |
| Review | The fresh reader, then the agent | Each finding, with "Fixed" or "Rejected" and a reason |
| Result | The script | The check result, the count of findings, the size of the change, the wiki pages that changed, and the files to look at first |

The fields at the top hold the state, the branch, the branch to merge into, the base commit, the check command, the choice of a design, the approved commit, the commit of the review, and the ticket. The fields are of the script: when an agent changes one, for example the check command, the script puts it back.

**Look first.** The script reads the diff and names each changed file of these kinds in the line "Look first": tests, the settings of the check (for example `package.json`, a linter or type setting), CI files, lockfiles, and what can instruct an agent. The last kind has a general rule, with no name of an agent program: each file in a folder whose name starts with a dot, each file of the repository root whose name starts with a dot, each `AGENTS.md`, and each Markdown file of the root with a name in capital letters, but not the pages for people such as `README.md`. The line also names the file of the check command, a deleted file as `(deleted)`, and a moved file as `old -> new`. No model writes this line. The list is by file name, so it is not complete: it tells you where to start, not where to stop.

The logs of the check are in the folder `flow/<task>` of the Git directory.

## 🔌 Capabilities

A capability is a set of operations with the same meaning in each repository. The place behind it can differ. Flow names actions, not tools: the agent does an action with the tools of its session.

| Capability | Operations | With no binding |
|---|---|---|
| Tickets | `read`, `set-state` (`open`, `working`, `done`), `link`, `create`, `list` | The task file is the ticket. There is no backlog. |
| Code host | `open-request` | The script pushes the branch and prints the title and the body. You open the pull request. |
| Memory | `recall`, `record` | The folder `wiki/` (see "Memory") |
| Fresh reader | `read` a design or a change | Nothing to bind: the harness picks the way |

The file `.flow.json` in the repository root binds a capability to a backend:

```json
{
  "tickets": { "backend": "forgejo issues", "target": "git.example.org/alex/app", "states": { "open": "open", "working": "label flow:working", "done": "closed" } },
  "host": { "backend": "forgejo", "target": "git.example.org/alex/app" }
}
```

- **The repository records which backend, and the exact target.** So a task can move between harnesses.
- **The file does not record how to reach the backend.** Each session works that out: a command line program, a connector, or a web request. Flow ships no backend and has no list of them.
- **The script prints each operation at its step,** inside a fixed sentence. For example, after a start from ticket 12: "set the ticket 12 at git.example.org/alex/app (forgejo issues) to: label flow:working".
- **The agent confirms the target with you** before its first write in a session.
- **A ticket holds the ask and the state.** The plan, the findings, and the result stay in the task file on the branch.

A binding is text that later sessions get inside an instruction. So each value is one line of at most 80 characters, `doctor` tests the file, and a change of it reaches `main` only through a pull request that you merge.

The page [capabilities.md](../.agents/skills/flow/references/capabilities.md) of the skill has each operation and its rules.

**The fresh reader.** The script asks for a property, not for a mechanism: the reader has not seen the conversation, and it gets only the job text. A harness with sub-agents uses one with a new context. A harness with none can start a new process of itself. With neither, the agent stops and asks you to open a new session and to say "Flow, next": the script then gives the reader job to that session.

## 🧠 Memory: the wiki

A repository with the file `wiki/index.md` has a memory that grows with each task.

1. **Before the work,** the agent reads `wiki/index.md` and each page that matches the task. A page can be out of date, so the agent checks the file that the page names before it relies on the page.
2. **After the work,** the agent can record 1 lesson: a gotcha with its cause, or a decision with its reason. It changes or adds at most 1 page, it names the file that the lesson is about, and it adds the line of the page to `wiki/index.md`. A correction or a removal of a page that is false is also a lesson.
3. **The lesson is in the same pull request.** The section "Result" names the wiki files that changed. You read the lesson with the diff, and your merge decides if it stays.

Your merge is the filter. The evidence register says that notes which an agent writes for itself do not help by themselves (row E-047), and that a long instruction file adds cost (row E-046). So Flow keeps the lessons in small pages that an agent reads only when they match, and a person approves each one.

With no `wiki/index.md`, Flow does not name a wiki. To start a memory by hand, add that file with one heading. The key `memory` of `.flow.json` can name a different folder, or a different backend. With a different backend, a lesson is not in the pull request, so the agent shows it to you and records it only after a yes.

## 🚦 The states

| State | Meaning | What moves it on |
|---|---|---|
| `planning` | The agent writes "Plan" and "Done when". With a design, it does so with you. | Both sections have text. A design changes no code. |
| `designing` | A fresh reader tests the design. | "Goldfish" has text, and nothing else changed. |
| `designed` | The design waits for you. | You approve. A changed plan can get one more fresh reader. |
| `building` | The agent does the work. | "Summary" has text, a file changed, and the check passes when the script runs it. |
| `reviewing` | A fresh reader reads the change. | "Review" has findings or "No findings.", and nothing else changed. |
| `answering` | The agent answers each finding. | Each finding of the reader is still there, each one has "Fixed:" or "Rejected:" below it, and the check passes again. |
| `ready` | The check passes and each finding has an answer. The branch is pushed when the repository has a remote. | You read the pull request and merge it. |
| `blocked` | The agent cannot do the task, the task can be read in 2 ways, or the check failed 3 times in one step. | Read the task file. Give up the task with `clean <task> --force`, and start a new one with a clearer text. |

`status` also shows `merged`, which it finds by itself: the branch of the task is in the default branch. After a squash merge, the default branch has the same task file, and the branch has no later commit.

Nothing is pushed before `ready`.

## 🧱 The 7 rules behind it

1. **One writer for each task.** No agent team, and no parallel writers on one task.
2. **The script makes each commit and the push.** The agent edits files and calls the script.
3. **The script runs the check.** The word of an agent that "the tests pass" is not the proof.
4. **A reader changes only its own section.** When a reader changed a different file, the script refuses the step and names the file.
5. **The script deletes no file of yours.** It works in your checkout, so it never runs `git reset --hard` or `git clean`. It puts back by itself only parts of the task file: the fields, and a section that a step must not change.
6. **An agent can stop.** When the check cannot pass with honest work, an approved plan cannot work, or the task can be read in 2 ways, the agent writes `BLOCKED` with the reason. It does not weaken the check, and it does not change the plan. The check is the tests, their settings, and the check command. A test that is wrong can be corrected, with the reason in "Summary".
7. **Each session can start fresh.** No step needs the memory of a session. What must survive is in a file, and `next` prints the job of the step again.

The rules come from the evidence register ([register.md](research/register.md)): rows E-001, E-007, E-024, E-032, E-033, E-036, E-041, E-044, and E-050. The wording of rule 6, the review rules (behavior only, at most 5 findings, no trust in the Summary), and the line "Look first" come from [the report of 2026-12-10](research/runs/2026-12-10-gaps-before-release.md).

## 🔌 Harnesses

Flow has no list of harnesses in its code, and no command for one. A harness needs 4 things:

1. It reads Agent Skills, or it can read a file when you name it.
2. It can run `node` and `git` in the repository.
3. It lets the script write to the Git directory. A sandbox can refuse this: `doctor` tests it.
4. It lets the script push one branch.

For the review, a harness with sub-agents needs nothing more. With a harness that has none, you open a second session.

**Tried.** A harness is on this list only after one real task reached `ready` through the skill in it. No harness is on the list yet: the first real runs are the last step before the release of 0.1.0.

## ⚙️ Settings

Flow needs no setting. The file `.flow.json` in the repository root can set these keys:

| Key | Default | Meaning |
|---|---|---|
| `check` | `npm test`, when `package.json` has a test script | The command that must pass |
| `dir` | `tasks` | The folder of the task files |
| `tickets` | None | The binding of tickets: `backend`, `target`, and `states` |
| `host` | None | The binding of the code host: `backend` and `target` |
| `memory` | `{ "backend": "files", "target": "wiki" }` | The binding of the memory |

A key that the script does not know stops each command, so a typing mistake gives no run with a default. The keys `harness`, `reviewer`, `harnesses`, `minutes`, `setup`, and `wiki` of Flow 0.0.1 are gone, and the script says so.

## 🍳 Recipes

**A check for a repository with no `npm test`.** Any command that ends with 0 for good work is a check:

```json
{ "check": "nix flake check" }
```

**A wiki that stays true.** Ask for this as an ordinary task from time to time: "Use Flow: check each page in wiki/ against the code. Correct or delete what is false. Change no code."

**Two tasks at the same time.** One checkout holds one task at a time. For a second task, make a second worktree yourself (`git worktree add`), and open a session there.

**A task from a ticket.** With a binding of tickets, say "Use Flow for ticket 12". The agent reads the ticket, starts the task with its text, and sets the ticket to its working state.

**A run with nobody at the keyboard.** Flow has no such mode of its own. Use the headless mode of your harness, and give it the task as the prompt, with the name of Flow. A design still stops for your approval.

## 🧾 The run record

The file `flow/runs.jsonl` in the Git directory gets one JSON line for each check run and each change of state. A line has the time, the version, the task, and the state, or the exit code and the seconds of the check. `clean` keeps this file. Flow sends it nowhere.

After some weeks, it tells you how often Flow works for you:

```bash
cd "$(git rev-parse --git-common-dir)/flow"
grep -c '"state":"ready"' runs.jsonl
grep -c '"state":"blocked"' runs.jsonl
```

## ⚠️ Limits

- **The order of the steps is a request.** The script refuses a step that is not done, but the agent decides whether it calls the script. An agent that goes around the script leaves a branch with no "Result" from the script.
- **The script cannot see who acts.** It cannot tell you from the agent at `approve`, and it cannot tell a fresh reader from the writer. It tests only that a section has text and that nothing else changed.
- **The session holds your rights.** The agent that reads the task, a ticket, or a web page also runs the script that pushes. The branch rule keeps `main` safe. Nothing else is a wall: the merge does not protect your machine or your secrets.
- **A file that you add during the work goes into the commits of the task.** The script takes each file that git does not ignore. You see it in the pull request.
- **A file that you add in a design or in a reader step stops the step.** The script cannot tell who made a file, so it names the file and waits. It does not remove it: move it out of the repository until the step is done.
- **A check can write only files that `.gitignore` names.** For each other file that the check leaves, the script stops the step and names the file, until the file is gone or ignored. It does not remove it. A check that was stopped in the middle is the exception: the script does not know what it left, and the next commit takes it.
- With no design, the plan has no approval. A wrong plan costs agent time, and you see it in the pull request.
- For work where a wrong change can break your machine, do not use Flow: watch each step yourself.
- A new project starts from an empty first commit with the name `Start`.
- `clean <task> --force` removes a task that is not merged, with its branch, and makes no backup.
- The check is as good as your tests. With no check command, the review is the only check.
- The check has a time limit of 30 minutes. A harness can have a shorter limit for one command: then `next` stops in the middle, and a second `next` runs the check again and makes no second commit.
- Flow runs on Linux and macOS. Windows was not tested: use WSL.

## 🔁 Differences from the essay

| The essay | Flow |
|---|---|
| 3 goldfish tests, each in a new session: comprehension, critic, and readiness | 1 fresh reader that does the 3 jobs in one run. An eval of Balaur on 2026-11-26 found that 1 critic named as many planted problems as a panel of 3. |
| Repeat each test until the findings are small | You decide: one more fresh reader after a change of the plan, or the approval |
| A README for each folder, from the leaves to the root | No map. Ask for one as an ordinary task when an old code base needs it. |
| The design document lists each file | The same: the part "Files" of the plan |
| A code review by an agent, repeated | 1 review by a fresh reader, and the first agent answers each finding |
| No word on tests | The script runs your check command, and the result is in the pull request |

## 🧪 Tests

`tests/flow.test.mjs` moves a task through each state in a temporary repository. A test does the part of the agent with plain file edits. No test starts an agent, so the tests show what the script does, not whether a model follows the skill. That needs a real run.
