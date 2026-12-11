# 🧰 Set up Flow in a repository

Do this at the first use in a repository, or when the user asks to change a binding. Setup is an ordinary small task, so the user sees each change in a pull request.

Run each command from the root of the repository, as this page writes it. When the folder of this skill is at a different path, use that path in each command.

## 1. Test the rights

Run `node .agents/skills/flow/scripts/flow.mjs doctor`. Each line starts with `ok` or `PROBLEM`. For a problem, tell the user what the line says, and stop until the user answers.

The script needs 2 rights from your program: to write to the Git directory (it makes each commit), and to push one branch. When your program refuses one, tell the user. The user has 2 ways: to give the right in the settings of your program, or to run the commands of the script in a terminal. Do not change a setting of your program yourself.

## 2. Start the setup task

Run `node .agents/skills/flow/scripts/flow.mjs start "Set up Flow in this repository"`. The checkout must be clean. The folder of this skill is the one exception, so a new copy of it, or a new link to it, goes into the task.

Then do the steps 3 to 5 as the work of that task.

## 3. Make sure that later sessions find Flow

Later sessions must find this skill, and they must read `AGENTS.md`. When your program needs a link, a copy, or a setting for that, make it now, inside the repository. Prefer a relative link to a copy. Tell the user in one line what you made and why. When your program needs nothing, or you do not know what it needs, make nothing and say so: the user can name `.agents/skills/flow/SKILL.md` in each session.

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

1. Do one real read there with the tools of this session, for example list the open tickets. When you have no tool for it, say so. The user decides: no binding, or a binding that the user confirms by hand, for the sessions that have a tool.
2. For tickets, ask which words of the backend mean `open`, `working`, and `done`.
3. Write the binding into `.flow.json` in the repository root.
4. Run `node .agents/skills/flow/scripts/flow.mjs doctor`, and correct each problem.
5. Show the binding to the user, and wait for a yes.

Do not write commands, tokens, or the way that worked into any file.

## 6. Finish the task

Write "Plan", "Done when", and "Summary" as each job asks, and run `node .agents/skills/flow/scripts/flow.mjs next` until the task is ready. The user reads the pull request and merges it.
