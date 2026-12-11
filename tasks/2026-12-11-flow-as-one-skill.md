# Flow as one skill, with no part for one harness

- State: ready
- Branch: feat/flow-skill
- Base: 92902f8
- Check: npm test
- Design: yes
- Approved: the user said "approve" in the session on 2026-12-11, with 2 answers: the approval stays in words, and no local backlog is enough.

## Ask

Can we simplify this to be as agnostic as possible by only leveraging skills and agents.md file that are known by every harness, I don't want any particular code or instruction for a specific harness. Just open standards. After installing flow, each agent will extend it for itself based on it's capabilities and judgement. We should have capabilities that each harness will create based on it's capabitlies or based on the user wants. For example ( for tickets ) we have the same agnostic operations but based on what the user or harness chooses, it will create tickets/plans/specs locally or use github or use gitea issues or notion issues or linear etc.

## Plan

**Problem**

Flow 0.0.1 starts each agent itself, so it holds one command for each harness, and it has a default for 2 harnesses only. A user of a different harness must write a command into `.flow.json`. Tickets and pull requests have one fixed form. The user wants one Flow that every harness can use as it is, and that each repository binds to its own tools.

**Technical plan**

*1. What ships.* One folder, and one block for `AGENTS.md`. The folder holds no name of a harness. A user installs it as one copy in each repository, in a commit. A copy for the user account is not verified for each harness, so the documents do not promise it.

```
.agents/skills/flow/
  SKILL.md                    the path, in about 40 lines
  scripts/flow.mjs            the gatekeeper (Node 22, no dependency)
  references/capabilities.md  the operations of each capability
  references/setup.md         the first use in a repository
```

The frontmatter of `SKILL.md`:

- `name: flow`
- `description`: "Does one task as one branch and one pull request, with a check and a review by a fresh reader. Use it only when the user names Flow."
- `compatibility`: "Requires Node 22 or later and git. Writes to the Git directory and pushes one branch."

The block for `AGENTS.md`:

```markdown
## Flow

This repository uses Flow: one task, one branch, one pull request.
When the user asks for a task with Flow, read `.agents/skills/flow/SKILL.md` and follow it.
The file `.flow.json` says where tickets and pull requests live.
```

So the model does not start Flow by itself for each change. The user names it, as today.

*2. The script is the gatekeeper.* The agent calls `node <skill folder>/scripts/flow.mjs <command>`. The script finds the repository from the current folder. The task is the one of the branch that is checked out, so no command needs a task name, and a new session in any harness continues with `next`.

| Command | What it does |
|---|---|
| `start "<ask>" [--design] [--ticket <id>]` | Fetches, makes the branch `flow/<date>-<words>` from the default branch of `origin`, and makes the task file. |
| `next` | Looks at the state. Does the fixed work of the step (commit, check, push). Then prints the one next job, with its full instruction. Refuses when the step is not done. |
| `approve` | Works only in the state `designed`. Writes the field "Approved" with the commit of the plan into the task file. |
| `status` | Lists each task with its state and the next step. |
| `clean [<task> --force]` | Goes back to the default branch and removes each merged task branch. With a name and `--force`, it removes a task that the user gives up. |
| `doctor` | Tests the keys of `.flow.json`, that a check command is set or found, the remote, the Node version, and a write to the Git directory. It does not run the check. |

The skill says only: run `start`, then repeat "do the job that it printed, then run `next`". Each instruction arrives at the moment of need. So a session that lost its context runs `next` and knows where it is.

Rules of the script:

- **It deletes nothing of the user.** It never runs `git reset --hard` or `git clean`. When a check or a reader left a change that must not stay, `next` refuses and names each file. The agent puts the files back.
- **It makes each commit and each push.** Before a commit it takes each file that git does not ignore. A file that the user adds during a task is then in the commit, and the user sees it in the pull request.
- **`start` refuses a checkout that is not clean.** A changed file and a new file both count. The one exception is the folder of the skill itself, so that the first use works.
- **Each `next` is safe to run again.** A `next` that stopped in the middle of a check makes no second commit and runs the check again. The printed job says that a check can take minutes.
- **A failed check has a limit.** After 3 failed checks in one state, the task gets the state `blocked`. The count is in the run record.
- **On a branch that is no task branch,** `next` and `approve` refuse and name `start` and `status`. To go back to an earlier task, the user or the agent switches to its branch.
- **A repository with no remote, or with no commit, still works,** as today.
- **The check log and the run record stay** in the folder `flow/` of the Git directory.

*3. The states.* `next` moves a task forward only when its test passes.

| State | The job that `next` prints | What `next` tests before it moves on |
|---|---|---|
| `planning` | Read the memory pages. Write "Plan" and "Done when". With `--design`: the interview of today, one question at a time, and a plan with the 4 bold parts. | Both sections have text. Then a commit. With no `--design`, the next state is `building`, with no stop. |
| `designing` | A fresh reader writes "Goldfish". | "Goldfish" has text, and nothing else changed. |
| `designed` | Stop. Show the questions to the user. The agent puts each answer of the user into "Plan" or "Done when". | Only `approve` moves on. When the plan changed, `next` makes "Goldfish" empty and goes back to `designing`. |
| `building` | Do the work. Write "Summary". | A file changed. "Plan" and "Done when" are the same as at "Approved". The script runs the check, and it passes. |
| `reviewing` | A fresh reader writes "Review". | "Review" has findings or "No findings.", and nothing else changed. |
| `answering` | Answer each finding with "Fixed:" or "Rejected:". | Each finding has an answer. The check passes again. |
| `ready` | Open the pull request. Then wait for the merge. | The script wrote "Result" and pushed the branch. |
| `blocked` | None. The agent wrote "Summary" with the first word BLOCKED, or the check failed 3 times. | |

The states `failed` and `stopped` of today go away: `blocked` covers them. `status` still finds `merged` by itself.

*4. One path.* Before `start`, the agent reads the task and the code. It says in one line if it uses `--design`, with the reason. The user can say otherwise. The rule from today stays: design when the task can be read in 2 ways, or when a wrong result is costly.

*5. The capabilities.* The file `references/capabilities.md` names actions, not tools.

| Capability | Operations | When | With no binding |
|---|---|---|---|
| Tickets | `read` | Before `start --ticket`, to get the ask | The task file is the ticket. "Ask" is the ask, and "State" is the state. |
| | `set-state` to `working` | Printed after `start` | |
| | `link` the pull request | Printed at `ready`, with `open-request` | |
| | `set-state` to `done` | Printed by `clean` for a merged task | |
| | `create`, `list` | Only when the user asks, outside a task | `start` and `status`. There is no backlog. |
| Code host | `open-request` (branch, title, body) | Printed at `ready` | The script pushes the branch and prints the title, the body, and what the remote answered. The user opens the pull request. |
| Memory | `recall` (pages that match the task), `record` (at most 1 lesson for each task) | Printed at `planning` and at `building` | The folder `wiki/`, as today. The lesson is in the pull request. |
| Fresh reader | `read` (a design, or a change) | `designing` and `reviewing` | Nothing to bind. See part 7. |

The merge is not an operation. Only the user merges. The field "Ticket" of the task file keeps the id.

*6. The binding.* The file `.flow.json` can have 5 keys: `check`, `dir`, `tickets`, `host`, and `memory`. `doctor` refuses each other key, and for a key of 0.0.1 it says that the key is gone. A binding records which backend, the exact target, and the words of the backend for each state. The script knows no backend by name. How a harness reaches the backend is not recorded.

```json
{
  "check": "npm test",
  "tickets": { "backend": "forgejo issues", "target": "git.example.org/alex/app", "states": { "open": "open", "working": "label flow:working", "done": "closed" } },
  "host": { "backend": "forgejo", "target": "git.example.org/alex/app" }
}
```

With a binding, `next` prints the operation at its step. For example, after `start --ticket 12`: "Set ticket 12 at git.example.org/alex/app to: label flow:working". The agent confirms the target with the user before its first write in a session.

A binding is text that later sessions get as part of an instruction. So it stays small: each value is one line of at most 80 characters, `next` prints it inside a fixed sentence, the user confirms it at setup, and it reaches `main` only through a pull request.

*7. The fresh reader.* In `designing` and `reviewing`, `next` prints the job and the property: the reader has not seen this conversation, and it gets only the task file and the diff. The harness picks the way: a sub-agent with a new context, or a new process of itself. With neither, the agent stops and asks the user to open a new session and to say "use the flow skill, next". The script cannot see who wrote a section. It tests that the section has text and that nothing else changed.

*8. Setup.* The README gives the user the first step, which needs only a file tool: copy the folder, then say "read `.agents/skills/flow/SKILL.md` and set up Flow". The README also states the needs of the skill in neutral words: it writes to the Git directory, and it pushes one branch. Each user gives these rights in the way of the harness. The file `references/setup.md` has the rest. Setup is an ordinary small task, so the user sees its changes in a pull request.

1. "Make sure that later sessions of your harness find this skill and read `AGENTS.md`. Make the link, the copy, or the setting that your harness needs."
2. Add the Flow block to `AGENTS.md`.
3. Ask the user where tickets and pull requests live. For each answer, do one real read with the tools of the session. Write the binding. Run `doctor`. Show it to the user.

*9. "Look first" names no harness.* Today the line has a list with the settings folders of some harnesses. The new rule is general: each changed file in a folder whose name starts with a dot, and each Markdown file of the repository root with a name in capital letters. The code that builds a GitHub address goes away. The script prints what the remote answered to the push.

*10. What the script cannot prove.* The model decides whether it calls the script. The script cannot tell the user from the agent at `approve`, and it cannot tell a fresh reader from the writer. The wall is still the branch rule on the code host and the merge by the user.

*11. What goes away.* The commands per harness. The keys `harness`, `reviewer`, `harnesses`, `minutes`, `setup`, and `wiki` of `.flow.json` (the key `memory` replaces `wiki`). The worktrees. `flow map`. The terminal command `flow`. The stand-in agent. The fields "Writer" and "Reviewer" of the task file. The states `failed` and `stopped`.

**Alternatives**

- No script, only prose: rejected. In one benchmark of 2026 the best agent met all steps of a skill in 41% of cases, and the incident of 2026-12-11 showed a writer that named a check it did not run.
- One command for each step (`plan`, `check`, `reviewed`, `ready`): rejected. One `next` is less to remember, and it prints each instruction when it is needed.
- The script puts back each change of a reader by itself, as the driver of today: rejected. Today that is safe because each task has its own worktree. In the checkout of the user it can delete work of the user.
- The operation `read-request` (state and comments of a pull request): removed. No step of the path uses it.
- Ready bindings for GitHub and Forgejo: rejected by the user. Each one is permanent upkeep.
- A notes file with the commands that worked: rejected by the user. Text of an agent would become a rule for later sessions.
- A worktree for each task: rejected by the user. Some harnesses limit writes to the start folder.
- A check on the code host that runs the script: not now. Add it when a real run shows a skipped step.
- Keep the old driver next to the skill: rejected by the user. The tag `v0.0.1` keeps it.

**Files**

- `.agents/skills/flow/SKILL.md`: new text, with the frontmatter of part 1.
- `.agents/skills/flow/scripts/flow.mjs`: the gatekeeper. It takes the task file code, the check, `status`, and `clean` from `flow/flow.mjs`.
- `.agents/skills/flow/references/capabilities.md` and `references/setup.md`: new.
- `flow/flow.mjs` and `tests/fixtures/flow-fake-agent.mjs`: removed.
- `tests/flow.test.mjs`: new tests. Each test moves a task through the states with file edits in a temporary repository.
- `docs/flow.md`, `README.md` (also the diagram), `CHANGELOG.md`, `AGENTS.md` (the parts "Files", "Test", and "Design rules"): updated.
- Each other file that names `flow/flow.mjs` or the stand-in agent. A search finds them: the pages of `wiki/`, and the skill `ai-orchestration-research`.
- `package.json` and `flake.nix`: version 0.1.0. The flake package becomes the skill folder, with no command. Its check runs the tests and `node .agents/skills/flow/scripts/flow.mjs --version`.

## Done when

- `npm test` passes, and `nix flake check -L` passes.
- A test moves one task through each state of the table, and one test for each refusal of `next`, `start`, and `approve`.
- A test shows that a file which the user adds during a task is still there after each step.
- A test shows that a second `next` after a stopped check makes no second commit.
- A test finds no key but `name`, `description`, and `compatibility` in the frontmatter, and none of these words in the skill folder: claude, codex, opencode, gemini, cursor, copilot.
- A test shows that `SKILL.md` names only commands that the script has.
- Before the merge, the user ran one real task to `ready` through the skill in 2 harnesses. These are paid runs, so only the user starts them. The documents name only these 2 as tried.
- `docs/flow.md`, `README.md`, and `CHANGELOG.md` describe the new Flow and name what was removed.

## Goldfish

**Explain:**
Flow becomes one skill folder, `.agents/skills/flow/`, with a script that starts no agent.
The agent of any harness runs `start`, and then it repeats: do the job that the script printed, run `next`.
The script holds the states, makes each commit, runs the check, and pushes. It works in the one checkout, with no worktree.
Tickets, the code host, the memory, and the fresh reader are capabilities. `.flow.json` binds them to a backend that the agent reaches with its own tools.
The old driver, the commands per harness, `flow map`, and the stand-in agent go away, and the version becomes 0.1.0.

**Questions:**

- Where does `approve` record the commit: in the task file, or in the Git directory? Which sections does `next` compare for "An approved plan did not change"?
- Without `--design`, does `planning` go to `building` with no stop? With `--design`, does the job of `planning` keep the interview of today (one question at a time, challenge the idea, the 4 bold parts of the plan)?
- In `designed`, who puts the answers to "Goldfish" into the plan, and which command sees the changed plan and goes back to `designing`? Is the old text of "Goldfish" made empty before the next reader?
- Do files that git does not track count for the refusal of `start`? At the first use, the skill folder itself is such a file.
- What do `start`, `next`, and `approve` do on a branch that is not a task branch? How does the user go back to an earlier task, and how does the user give up a task, which is `flow clean <task> --force` today?
- Does a repository with no remote, or with no commit, still work? Both work today, and both have tests.
- Where is the ticket id of `--ticket` kept, and at which step does `next` print `read`, `link`, and `set-state` with `done`? `link` needs the address of the pull request, and no command takes it.
- Which keys can `.flow.json` have, and which does `doctor` refuse? `check` and `dir` are not in part 10, the key `wiki` goes away but memory has a binding, and the example shows no memory key. Does `doctor` run the check, or only test that one is set?
- How does a user install the skill: one copy in each repository, or one copy for the user? What does the flake package give with no command, and what replaces the 2 lines of the flake check that run `flow`?
- What is the exact text of the block for `AGENTS.md`, of `description`, and of `compatibility`? Does the model start the skill by itself for each change, or only when the user names it, as the skill of today says?
- Do the check log and the run record `flow/runs.jsonl` stay? Part 10 does not name them.
- Who does the fifth item of "Done when" (one real task in 2 harnesses), and is it before the merge of this task? No agent and no check can do it.
- Are the part "Test" of `AGENTS.md`, the page `wiki/index.md`, and the skill `ai-orchestration-research` in the change? Each names `flow/flow.mjs` or the stand-in agent, and "Files" does not name them.

**Critic:**

- The script now works in the checkout of the user. `flow/flow.mjs` runs `git add -A` before each commit, and `git reset --hard` and `git clean -fd` after each check and each reader (lines 381, 415, and 428), which is safe today only because each task has its own worktree. A file that the user adds during a task can go into a task commit or be deleted, so the plan must name what these commands touch, and a test must show that such a file stays.
- Not every harness can use the folder as it is. By the register (documentation only), the default sandbox of Codex CLI keeps `.git` read-only and the network off (row E-060), and Claude Code reads nothing below `.agents/` (row E-013). So `start` cannot commit or push in the first, and the second cannot find `references/setup.md`: put the first step for the user into the README, and let `doctor` test a write to the Git directory.
- A failed step has no limit. The states `failed` and `stopped` go away, and the driver of today gives the writer 1 more run after a failed check. With `next`, an agent can try with no end, and each refusal adds pressure to weaken the check, so let the script count the refusals of a state and go to `blocked` after a fixed number.
- The approval and the fresh reader lose their proof. Today the user types `flow build` in a terminal, and the reader is a new process. Now the session that wrote the plan can run `approve` and can write "Goldfish" or "No findings." itself, so at least let `approve` work only when a person types it in a terminal.
- The check runs inside one tool call of the harness. A check of some minutes can pass the time limit that a harness sets for one command, and `next` makes a commit before it runs the check. So each point of `next` must be safe to run again, and a test must show it.
- 2 rules of the plan do not fit "Look first". The script takes it from `flow/flow.mjs`, where lines 37 to 41 name `.claude`, `.codex`, `.opencode`, `.cursor`, `CLAUDE.md`, `GEMINI.md`, `.github`, and `.forgejo`, and `pullRequestUrl` names GitHub. So the test "no name of a harness in the skill folder" fails, or the line stops to name the instruction files of the agents: decide which, and name the list that the test uses.
- Some operations have no step. No state of part 3 prints `create`, `list`, or `read-request`, and `done` comes after the merge, when no `next` runs: remove them or name the step. Also, the words of a binding are text of an agent that `next` prints as an instruction to each later session, which is the reason that the plan gives against the notes file.

## Summary

- Flow is now the skill folder `.agents/skills/flow`: a short page for the agent, the gatekeeper script (`start`, `next`, `approve`, `status`, `clean`, `doctor`), and 2 reference pages. The old driver, the stand-in agent, and the worktrees are gone. The version is 0.1.0.
- 3 small differences from the plan. The script puts back a section of the task file by itself, because that file is its own, and it only names each other file. "Look first" does not name the root pages for people, such as `README.md`. The changelog keeps the heading "Unreleased" until the tag exists.
- `npm test` passes with 36 tests, and `nix flake check -L` passes. The tests show what the script does, not whether a model follows the skill.
- Wiki: 2 pages named the old path and are corrected. `wiki/node-minimum.md` now names 5 places that state the minimum Node version.
- Not done: the real runs in 2 harnesses, which only the user starts. So the documents name no harness as tried.

## Review

- `.agents/skills/flow/scripts/flow.mjs:369` and `:537`: the script trusts the fields "Check" and "Approved" of the task file, and the builder can edit them. No step protects the fields in the states `building` and `answering` (lines 632 to 673). So the check can be replaced, and an approved plan can change. I showed both in a temporary repository. With the field "Check" set to `true` and a wrong `hello.txt`, `next` went to `reviewing`, and "Result" said "`true` passes (the script ran it)", while `node check.mjs` ended with 1. After `approve`, with the field "Approved" set to `no` and a new text in "Plan", `next` went to `reviewing` and kept the new plan. The line "Look first" leaves out the task file (line 701), and no test changes a field.
  Fixed: the title and the fields of the task file are now of the script. Each `next` and `approve` compares them with the last commit of the script and puts a change back, with a note. A new test changes "Check" and "Approved" and shows that the check still fails and the plan stays.
- `.agents/skills/flow/scripts/flow.mjs:176`: `baseRef` falls back to the branch that is checked out. The function is the same as in 0.0.1, where the checkout stayed on the branch of the user. Now the checkout is on the task branch. I showed it in a temporary repository with no remote and the default branch `trunk`. `status` showed a new task as `merged` (line 856). A second `start` took the branch of the first task as its base (line 784), so its diff holds the first task. Then `clean` with no option removed the branch of the first task, which was not merged (line 908), and ended with a git error for the second task. Each test uses the default branch `main`.
  Fixed: a task now records the branch that it merges into, in the new field "Into". `start` never takes a task branch as the home: on a task branch it uses the "Into" of that task. `status` and `clean` compare each task with its own "Into". A new test uses the default branch `trunk` with no remote.
- `.agents/skills/flow/scripts/flow.mjs:665`: the step `answering` counts the findings in the text of now, not in the review that the reader wrote. I wrote 2 findings, ran `next`, replaced the section "Review" with "No findings.", and ran `next`. The task was `ready`, and "Result" said "Review: 0 finding(s)." Line 667 also counts the answer words anywhere in the section. I put 2 answer lines below the first finding and none below the second, and the task was `ready` with "each one with its answer". The test at `tests/flow.test.mjs:190` tries neither case.
  Fixed: the new field "Reviewed" holds the commit of the review as the reader wrote it. `answering` takes the findings from that commit. Each finding line must still be there, and each needs an answer line before the next finding. The test now tries both cases.
- `.agents/skills/flow/scripts/flow.mjs:551`: the refusal for a file that the check left holds for one `next` only. `passCheck` runs `git add -A` before each check (line 317), so the second `next` puts the file into a commit. I showed it with the check of the test at `tests/flow.test.mjs:254`. The first `next` said NOT DONE and named `left.txt`. The second `next`, with no change by me, made the commit "correct the work" with `left.txt` and went to `reviewing`. A file that a stopped check left goes the same way, so the rule "a second `next` makes no second commit" holds only for a check that leaves nothing. The test stops after the first refusal.
  Fixed: the script records each file that a check left, with its content. `next` refuses before any commit while such a file is still there with that content, and the test shows a second refusal and then a pass with `.gitignore`.
  Rejected, for the part on a stopped check: a stopped script cannot record what the check left, and it cannot tell such a file from work of the agent. The part "Limits" of `docs/flow.md` now says so.
- `.agents/skills/flow/scripts/flow.mjs:585`, `:600`, and `:824`: a file that the user adds in a reader step or in a design does not go into a commit. `next` refuses and prints "Put each one back", and for a new file the agent can only delete it. I added `mine.txt` in the state `reviewing`, and in the state `planning` of a design, and `next` named it as a change that must not stay. This is against the Plan rule "A file that the user adds during a task is then in the commit" and against `docs/flow.md:231`. The test at `tests/flow.test.mjs:390` adds the file only in `planning` with no design. So it does not show "after each step" of "Done when".
  Rejected, for the behavior: the script cannot tell a file of the user from a file of a reader, and the rule that a reader changes only its section is the stronger one. The file is never deleted.
  Fixed, for the rest: the message now says to move such a file out of the repository until the step is done, `docs/flow.md` states both cases, and a new test shows that the file stays and that the step then passes. The rule of the Plan holds only for the work steps: this is a difference from the approved plan.

## Result

Written by hand: this branch was made before the script of this task existed, so no `next` ran on it.

- Design: the user approved the plan before the work. A fresh reader tested it (section "Goldfish").
- Check: `npm test` passes with 39 tests, and `nix flake check -L` passes.
- Review: 5 finding(s) by a fresh reader. The section "Review" has each one with its answer.
- Cold trial: a fresh sub-agent with only the install sentence and one small task reached `ready` in a temporary repository, in 4 script commands. It named 7 unclear texts, and each is corrected. This is one trial in one harness, by the session that built the skill.
- Look first: AGENTS.md, .agents/skills/flow/ (all of it is new), tests/flow.test.mjs, package.json, flake.nix
- Wiki: wiki/index.md, wiki/node-minimum.md, wiki/version.md
- Open: the real runs in 2 harnesses by the user, and the script has 1081 lines, which is more than the 932 lines of the old driver.
