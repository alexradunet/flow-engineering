# 🧰 Set up Flow in a repository

Do this at the first use in a repository, or when the user asks to change a binding. Setup is an ordinary small task, so the user sees each change in a pull request.

In this page, `flow` means `node <path of scripts/flow.mjs>`, as in `SKILL.md`.

## 1. Test the rights

Run `flow doctor`. Each line starts with `ok` or `PROBLEM`. For a problem, tell the user what the line says, and stop until it is solved.

The script needs 2 rights from your program: to write to the Git directory (it makes each commit), and to push one branch. When your program limits these, tell the user which setting of your program gives them. Do not change that setting yourself.

## 2. Start the setup task

Run `flow start "Set up Flow in this repository"`. The checkout must be clean. The folder of this skill is the one exception, so a new copy of it goes into the task.

Then do the steps 3 to 5 as the work of that task.

## 3. Make sure that later sessions find Flow

Later sessions of your program must find this skill, and they must read `AGENTS.md`. You know your program: when it needs a link, a copy, or a setting for that, make it now, inside the repository. Prefer a relative link to a copy. Tell the user in one line what you made and why. When your program needs nothing, make nothing.

## 4. Add the block to `AGENTS.md`

When the file `AGENTS.md` in the repository root has no heading "Flow", add this block. Create the file when it does not exist.

```markdown
## Flow

This repository uses Flow: one task, one branch, one pull request.
When the user asks for a task with Flow, read `.agents/skills/flow/SKILL.md` and follow it.
The file `.flow.json` says where tickets and pull requests live.
```

When the skill folder is at a different path, write that path.

## 5. Bind the capabilities

Read [capabilities.md](capabilities.md). Then ask the user, one question at a time:

1. Where do tickets live? With no place, the task file is the ticket, and you write no key `tickets`.
2. Where do pull requests live? With no place, the user opens each pull request, and you write no key `host`.
3. Which command is the check? Write it as the key `check`. With `npm test` in `package.json`, the key is not needed.

For each place that the user names:

1. Do one real read there with the tools of this session, for example list the open tickets. When you have no tool for it, say so, and write no binding.
2. For tickets, ask which words of the backend mean `open`, `working`, and `done`.
3. Write the binding into `.flow.json` in the repository root.
4. Run `flow doctor`, and correct each problem.
5. Show the binding to the user, and wait for a yes.

Do not write commands, tokens, or the way that worked into any file.

## 6. Finish the task

Write "Plan", "Done when", and "Summary" as each job asks, and run `flow next` until the task is ready. The user reads the pull request and merges it.
