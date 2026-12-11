---
layout: default
title: The guide
---

# 🧙 Mage: one task, one branch, one pull request

Mage is one skill for agent work, small or large, in a new project or in an old code base. It is one folder, [.agents/skills/mage](https://github.com/alexradunet/mage-engineering/tree/main/.agents/skills/mage), in the open format of Agent Skills. It holds no part for one agent program, one model, or one provider. It is made for each harness that reads skills. The list "Tried" below says where a real task ran.

The folder has a page of rules for the agent, and one script with no dependency, [mage.mjs](https://github.com/alexradunet/mage-engineering/blob/main/.agents/skills/mage/scripts/mage.mjs). The script starts no agent. The agent of your session calls it, and the script holds the order of the steps.

## 🐘🐟 The idea: the files are the elephant, each agent is a goldfish

- **The elephant remembers.** In Mage, the elephant is 2 kinds of file: the task file of the work, and the wiki of the repository.
- **A goldfish forgets.** Each session can start fresh. It knows only what the files say.
- **The test:** when a fresh agent cannot do the work from the files, the files are not complete. Correct the files, not the agent.

The idea is the Elephant-Goldfish model of Dave Rensin ([the essay](https://drensin.medium.com/elephants-goldfish-and-the-new-golden-age-of-software-engineering-c33641a48874)). Mage keeps its core and makes it smaller: see "Differences from the essay" below.

## 🛤️ The path

You open a session of your harness in the repository, and you ask for a task with Mage. There is one path.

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
4. **The script runs your check.** After 3 failed checks in one step, the task is blocked until you answer.
5. **A fresh reader reviews the change,** and the agent answers each finding.
6. **The script pushes the branch** and prints the text of the pull request. You read it and merge.

The merge is the last human gate. A design has one more: you approve it before the work. Set a branch rule on your code host that refuses a direct push to `main`. Mage does not check that the rule exists. Mage itself pushes only the branch of the task.

## 🗣️ What you say

How you call a skill differs between harnesses, so Mage has no fixed command for you. Say it in words, and name Mage:

| You say | What happens |
|---|---|
| "Use Mage: add a flag that prints the board as JSON. Add tests." | A new task starts |
| "Use Mage for ticket 12." | A new task starts from a ticket (see "Capabilities") |
| "Mage, next." | The agent continues the task of the branch that is checked out. Use this in a new session. |
| "Approve." | You approve the design. Only you can say this. |
| "Mage status." | Each task, with its state and the next step |
| "Mage clean." | Removes the branch of each merged task |
| "Set up Mage." | The first use in a repository (see [Getting started](getting-started.md)) |

Mage runs only when you name it. The agent does not start it by itself for each change.

## ⌨️ The commands of the script

The agent runs these. You can run them too, with `node .agents/skills/mage/scripts/mage.mjs <command>`.

| Command | What it does |
|---|---|
| `start "<ask>" [--design] [--ticket <id>]` | Makes the branch `mage/<date>-<words>` from the default branch of `origin`, after a fetch, and makes the task file. It refuses a checkout with changes that are not in a commit, and a git with no identity for a commit. A fetch that fails is a note, and the task starts from the last state that the clone knows. |
| `next` | Looks at the state of the task. Does the fixed work of the step: the commit, the check, the push. Then prints the next job with its full instruction. When the step is not done, it prints `NOT DONE` with the reason. When only you can move the task on, it prints a line `WAIT`. |
| `approve` | Works only after a fresh reader read the design. Records the commit of the approved plan in the task file. |
| `status` | Lists each task with its state and the next step. |
| `clean [<task> --force]` | Goes back to the default branch and removes the branch and the logs of each merged task. A squash merge is a merge. With a name and `--force`, it removes a task that you give up, with its branch and with no backup. This form is for you: no job prints it to the agent. |
| `doctor` | Tests `.mage.json`, the Node version, git and its identity for a commit, a push to `origin` as a dry run that sends nothing, and a write to the Git directory. It names the check command and does not run it. It changes nothing. |
| `--version` | Prints the version of Mage and of Node. |

The task is always the one of the branch that is checked out. So no command needs the name of a task, and a new session continues with `next`. Mage is made so that this session can be in a different harness.

An option or a command that the script does not know is an error. The exit codes are: 0 done, or the task waits for you, 1 an error or a failed push, 2 the step is not done or the task is blocked.

## 📄 The one file of a task

Each task has one Markdown file in its branch: `tasks/<date>-<words>.md`. It is the state and the record. The body of the pull request is its sections "Summary" and "Result", with the path of the file.

| Section | Who writes it | Content |
|---|---|---|
| Ask | You | The task, as you gave it |
| Plan | The agent, or you and the agent | With no design: at most 10 lines. Each step names its file, each assumption is one line "Assumption:", and each thing to leave alone is one line "Do not touch:" with the reason. With a design: the parts Problem, Technical plan, Alternatives, and Files. |
| Done when | The same | The checks that show the work is done. Each one is a command with its result, when a command can show it. |
| Goldfish | The fresh reader of a design | What it understood, its questions, and its critic findings |
| Summary | The agent | At most 5 lines: what changed and why |
| Review | The fresh reader, then the agent | Each finding, with "Fixed" or "Rejected" and a reason. With no finding: only the 2 words "No findings." |
| Result | The script | What the script tested, and what it cannot test: the check result, the count of findings, the size of the change, the files that changed after the review, the changed files that the plan does not name, the files to look at first, and the wiki pages that changed |

The fields at the top hold the state, the branch, the branch to merge into, the base commit, the check command, the choice of a design, the approved commit, the commit of the review, and the ticket. The fields are of the script: when an agent changes one, for example the check command, the script puts it back.

**Look first.** The script reads the diff and names each changed file of these kinds in the line "Look first": tests, the settings of the check (for example `package.json`, a linter or type setting), CI files, lockfiles, and what can instruct an agent. The last kind has a general rule, with no name of an agent program: each file in a folder whose name starts with a dot, each file of the repository root whose name starts with a dot, each `AGENTS.md`, and each Markdown file of the root with a name in capital letters, but not the pages for people such as `README.md`. The line also names the file of the check command, a deleted file as `(deleted)`, and a moved file as `old -> new`. No model writes this line. The list is by file name, so it is not complete: it tells you where to start, not where to stop.

**Not named in the plan.** The script compares the path of each changed file with the text of the section "Plan". A changed file whose path is not there is in this line. It is not a defect by itself: it is work that the plan did not name, so read it.

**After the review.** With findings, the agent changes the work after the reader saw it. The script names each file that changed after the review, or it says that none changed. So an answer "Fixed:" with no change, and a new file that no reader saw, are both in front of you.

The logs of the check are in the folder `mage/<task>` of the Git directory. A job for a failed check names the file.

## 🔌 Capabilities

A capability is a set of operations with the same meaning in each repository. The place behind it can differ. Mage names actions, not tools: the agent does an action with the tools of its session.

| Capability | Operations | With no binding |
|---|---|---|
| Tickets | `read`, `set-state` (`open`, `working`, `done`), `link`, `create`, `list` | The task file is the ticket. There is no backlog. |
| Code host | `open-request` | The script pushes the branch and prints the title and the body. You open the pull request. |
| Memory | `recall`, `record` | The folder `wiki/` (see "Memory") |
| Fresh reader | `read` a design or a change | Nothing to bind: the harness picks the way |

The file `.mage.json` in the repository root binds a capability to a backend:

```json
{
  "tickets": { "backend": "forgejo issues", "target": "git.example.org/alex/app", "states": { "open": "open", "working": "label mage:working", "done": "closed" } },
  "host": { "backend": "forgejo", "target": "git.example.org/alex/app" }
}
```

- **The repository records which backend, and the exact target.** So a task can move between harnesses.
- **The file does not record how to reach the backend.** Each session works that out: a command line program, a connector, or a web request. Mage ships no backend and has no list of them.
- **The script prints each operation at its step,** inside a fixed sentence. For example, after a start from ticket 12: "set the ticket 12 at git.example.org/alex/app (forgejo issues) to: label mage:working".
- **The agent confirms the target with you** before its first write in a session, and it reads the result back after a write.
- **A session with no tool for a backend says so,** and you do the operation by hand. The task goes on. The script cannot test an operation, so the agent tells you which ones it did.
- **A ticket holds the ask and the state.** The plan, the findings, and the result stay in the task file on the branch.

A binding is text that later sessions get inside an instruction. So each value is one line of at most 80 characters, `doctor` tests the file, and a change of it reaches `main` only through a pull request that you merge.

The page [capabilities.md](https://github.com/alexradunet/mage-engineering/blob/main/.agents/skills/mage/references/capabilities.md) of the skill has each operation and its rules.

**The fresh reader.** The script asks for a property, not for a mechanism: the reader has not seen the conversation, and it gets only the job text. A harness with sub-agents uses one with a new context. A harness with none can start a new process of itself. With neither, the agent stops and asks you to open a new session and to say "Mage, next": the script then gives the reader job to that session. This last way needs no feature of a harness, so each harness has it.

## 🧠 Memory: the wiki

A repository with the file `wiki/index.md` has a memory that grows with each task.

1. **Before the work,** the agent reads `wiki/index.md` and each page that matches the task. A page can be out of date, so the agent checks the file that the page names before it relies on the page.
2. **After the work,** the agent can record 1 lesson: a gotcha with its cause, or a decision with its reason. It changes or adds at most 1 page, it names the file that the lesson is about, and it adds the line of the page to `wiki/index.md`. A correction or a removal of a page that is false is also a lesson.
3. **The lesson is in the same pull request.** The section "Result" names the wiki files that changed. You read the lesson with the diff, and your merge decides if it stays.

Your merge is the filter. The evidence register says that notes which an agent writes for itself do not help by themselves (row E-047), and that a long instruction file adds cost (row E-046). So Mage keeps the lessons in small pages that an agent reads only when they match, and a person approves each one.

With no `wiki/index.md`, Mage does not name a wiki. To start a memory by hand, add that file with one heading. The key `memory` of `.mage.json` can name a different folder, or a different backend. With a different backend, a lesson is not in the pull request, so the agent shows it to you and records it only after a yes.

## 🚦 The states

| State | Meaning | What moves it on |
|---|---|---|
| `planning` | The agent writes "Plan" and "Done when". With a design, it does so with you. | Both sections have text. A design changes no code. |
| `designing` | A fresh reader tests the design. | "Goldfish" has text, and nothing else changed. |
| `designed` | The design waits for you. The script prints `WAIT`. | You approve. A changed plan can get one more fresh reader. A design changes no code. |
| `building` | The agent does the work. | "Summary" has text, a file changed, and the check passes when the script runs it. |
| `reviewing` | A fresh reader reads the change. | "Review" has list items, or only the 2 words "No findings.", and nothing else changed. |
| `answering` | The agent answers each finding. | Each finding of the reader is still there, each one has "Fixed:" or "Rejected:" below it, and the check passes again. |
| `ready` | The check passes and each finding has an answer. The branch is pushed when the repository has a remote. | You read the pull request and merge it. |
| `blocked` | The agent cannot do the task, the task can be read in 2 ways, or the check failed 3 times in one step. The script prints `WAIT`. | You read the task file and answer. After a change of the work or of "Summary", `next` tests the step again, with a new count. To give up the task, run `clean <task> --force` yourself. |

A failed check counts once for each change of the work. A second `next` with no change runs the check again, and it does not count.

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

Mage has no list of harnesses in its code, and no command for one. A session needs 3 abilities: to read a file, to write a file, and to run a command (`node` and `git`). For each thing more, you can do the step by hand:

| A harness that | Needs nothing from you | Else you |
|---|---|---|
| reads Agent Skills | The agent finds Mage when you name it | Name the file `.agents/skills/mage/SKILL.md` in the session |
| lets the script write to the Git directory | The script makes each commit | Run the commands of the script in a terminal |
| lets the script push one branch | The script pushes the ready branch | Run `git push origin <branch>`, then say "Mage, next" |
| has sub-agents, or can start a new process of itself | The agent starts the fresh reader | Open a second session, and say "Mage, next" |

`doctor` tests the write and the push.

**A workspace that lives.** Mage keeps a task in the checkout and in the Git directory, and it pushes nothing before `ready`. A harness that gives each session a new clone loses a task that is not ready.

**Tried.** A document of Mage says "works in" only for what is on this list. An entry is here only after one real task reached `ready` through the skill. It names the harness and its version, the model, the provider, the system, the version of Mage, and the date. The list is empty: the first real runs are the last step before 1.0. Until then, Mage is made for each harness that reads skills, and it is tried in none.

**Which model for which seat.** The plan and the review decide the result: give them the strongest model that you have. A weaker model in these seats lowers the result (rows E-008 and E-037 of the [register](research/register.md)). The build follows a plan and a check, so it can run on a cheaper model: one session writes the plan, and you say "Mage, next" in a session with the cheaper model. A pair of models that works in one study fails in the next one, so try a pair on one small task before you trust it.

## ⚙️ Settings

Mage needs no setting. The file `.mage.json` in the repository root can set these keys:

| Key | Default | Meaning |
|---|---|---|
| `check` | `npm test`, when `package.json` has a test script | The command that must pass |
| `dir` | `tasks` | The folder of the task files |
| `tickets` | None | The binding of tickets: `backend`, `target`, and `states` |
| `host` | None | The binding of the code host: `backend` and `target` |
| `memory` | `{ "backend": "files", "target": "wiki" }` | The binding of the memory |

A key that the script does not know stops each command, so a typing mistake gives no run with a default.

## 🍳 Recipes

**A check for a repository with no `npm test`.** Any command that ends with 0 for good work is a check:

```json
{ "check": "nix flake check" }
```

**A wiki that stays true.** Ask for this as an ordinary task from time to time: "Use Mage: check each page in wiki/ against the code. Correct or delete what is false. Change no code."

**Two tasks at the same time.** One checkout holds one task at a time. For a second task, make a second worktree yourself (`git worktree add`), and open a session there.

**A task from a ticket.** With a binding of tickets, say "Use Mage for ticket 12". The agent reads the ticket, starts the task with its text, and sets the ticket to its working state.

**A question that only code can answer.** When a design rests on an assumption that only running code can test, test it first in a throwaway place outside the task: a scratch folder, or a scratch branch. Keep only what it taught you, and write that into the text of the task. Then start the task.

**A run with nobody at the keyboard.** Mage has no such mode of its own. Use the headless mode of your harness, and give it the task as the prompt, with the name of Mage. These steps still wait for you: the approval of a design, a blocked task, the first write to a backend in a session, a lesson for a memory that is not the wiki, and a fresh reader when the harness has no way to start one. For the first 2, the script prints `WAIT`. No git command of the script waits for a password: it fails, and the script says so.

## 🧾 The run record

The file `mage/runs.jsonl` in the Git directory gets one JSON line for each check run and each change of state. A line has the time, the version, the task, and the state, or the exit code and the seconds of the check. `clean` keeps this file. Mage sends it nowhere.

After some weeks, it tells you how often Mage works for you:

```bash
cd "$(git rev-parse --git-common-dir)/mage"
grep -c '"state":"ready"' runs.jsonl
grep -c '"state":"blocked"' runs.jsonl
```

## ⚠️ Limits

- **The order of the steps is a request.** The script refuses a step that is not done, but the agent decides whether it calls the script. An agent that goes around the script leaves a branch with no "Result" from the script.
- **The script cannot see who acts.** It cannot tell you from the agent at `approve`, and it cannot tell a fresh reader from the writer. For a review, it tests the form (list items, or only "No findings.") and that nothing else changed, and the section "Result" says that it cannot test who wrote the review. The same holds for a blocked task: the script sees that a file changed, not that you asked for the change.
- **The script cannot see a backend.** It cannot test that a ticket moved or that a pull request is open. The agent tells you what it did.
- **The words that the script tests are English.** They are `BLOCKED`, "No findings.", "Fixed:", "Rejected:", and the names of the sections. The rest of a task file can be in your language.
- **The push goes to the remote with the name `origin`.** A repository with a different remote name gets a ready task that is not pushed.
- **The session holds your rights.** The agent that reads the task, a ticket, or a web page also runs the script that pushes. The branch rule keeps `main` safe. Nothing else is a wall: the merge does not protect your machine or your secrets.
- **A file that you add during the work goes into the commits of the task.** The script takes each file that git does not ignore. You see it in the pull request.
- **A file that you add in a design or in a reader step stops the step.** The script cannot tell who made a file, so it names the file and waits. It does not remove it: move it out of the repository until the step is done.
- **A check can write only files that `.gitignore` names.** For each other file that the check leaves, the script stops the step and names the file, until the file is gone or ignored. It does not remove it. A check that was stopped in the middle is the exception: the script does not know what it left, and the next commit takes it.
- With no design, the plan has no approval. A wrong plan costs agent time, and you see it in the pull request.
- For work where a wrong change can break your machine, do not use Mage: watch each step yourself.
- A new project starts from an empty first commit with the name `Start`.
- `clean <task> --force` removes a task that is not merged, with its branch, and makes no backup.
- The check is as good as your tests. With no check command, the review is the only check.
- The check has a time limit of 30 minutes. A harness can have a shorter limit for one command: then `next` stops in the middle, and a second `next` runs the check again and makes no second commit. You can also run `next` in a terminal, where no such limit holds.
- The check command runs in the shell of the system. A command that needs a POSIX shell needs one on your machine.
- Mage is made for Linux and macOS, and its tests run on Linux. Windows was not tested: use WSL.

## 🔁 Differences from the essay

| The essay | Mage |
|---|---|
| 3 goldfish tests, each in a new session: comprehension, critic, and readiness | 1 fresh reader that does the 3 jobs in one run. An eval of Balaur on 2026-11-26 found that 1 critic named as many planted problems as a panel of 3. This is one eval, in one harness, and no second one confirms it yet. |
| Repeat each test until the findings are small | You decide: one more fresh reader after a change of the plan, or the approval |
| A README for each folder, from the leaves to the root | No map. Ask for one as an ordinary task when an old code base needs it. |
| The design document lists each file | The same: the part "Files" of the plan |
| A code review by an agent, repeated | 1 review by a fresh reader, and the agent answers each finding |
| No word on tests | The script runs your check command, and the result is in the pull request |

## 🧪 Tests

`tests/mage.test.mjs` moves a task through each state in a temporary repository. A test does the part of the agent with plain file edits. No test starts an agent, so the tests show what the script does, not whether a model follows the skill. That needs a real run.
