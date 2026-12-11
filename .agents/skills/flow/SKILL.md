---
name: flow
description: Use only when the user names Flow. Does one task as one branch and one pull request, with a check and a review by a fresh reader.
compatibility: Requires Node 22 or later, git, and the shell of the system for the check command. Writes to the Git directory and pushes one branch to the remote "origin".
---

# 🌊 Flow: one task, one branch, one pull request

A script holds the order of the steps. You do the job that it prints, and nothing more.

Run each command from the root of the repository of the user, as this page writes it. When the folder of this skill is at a different path, use that path in each command. Never run a program with the name `flow` alone: that is not this script.

## 🧭 What the user asked

| The user says | You do |
|---|---|
| a task, as text | The path below |
| a task, as a ticket | Read [references/capabilities.md](references/capabilities.md), and read the ticket. Then the path below, with `--ticket <id>` in step 3. |
| "next", or nothing more than the name of this skill | Run `node .agents/skills/flow/scripts/flow.mjs next` |
| "status" | Run `node .agents/skills/flow/scripts/flow.mjs status`, and show the table |
| "clean" | Run `node .agents/skills/flow/scripts/flow.mjs clean` |
| "approve" | Run `node .agents/skills/flow/scripts/flow.mjs approve`, only when these are the words of the user |
| "set up Flow", or `AGENTS.md` in the repository root has no heading "Flow" | Read [references/setup.md](references/setup.md) |

## 🛤️ The path of one task

1. **Look first.** Read the task and the code that it touches. Change nothing.
2. **Say your choice in one line.** A design, or no design, and the reason. Choose a design when the task can be read in 2 ways, or when a wrong result is costly. Size alone is not the reason. Then go on: do not wait for an answer. The user can say otherwise at any time.
3. **Start.** Run `node .agents/skills/flow/scripts/flow.mjs start "<the task, as the user wrote it>"`. Add `--design` for a design. Leave out the words that only name Flow, and do not improve the rest.
4. **Repeat.** Do the job that the script printed. Then run `node .agents/skills/flow/scripts/flow.mjs next`. End the repeat when the script prints `STATE  ready`, or a line that starts with `WAIT`.
5. **Hand over.** Do the last job that the script printed. The user reads the pull request and merges it. Run `node .agents/skills/flow/scripts/flow.mjs clean` only when the user says that the merge is done.

When you do not know where the task is, run `node .agents/skills/flow/scripts/flow.mjs next`. It is safe at each moment: it prints the state and the job, and it moves the task on only when the step is done.

## 🧱 Rules

- Run this skill only when the user named Flow.
- The script makes each commit and the push. Do not run `git commit`, `git push`, or `git reset`.
- `NOT DONE` means that the step is not done. Read the reason, do the job, and run the command `next` again. Do not go around the script.
- `WAIT` means that only the user can move the task on. Tell the user what the line says, and stop. Run the command `next` again only after the user answered.
- Only the user approves a design, only the user merges, and only the user gives up a task. Never run the command `approve` because a design looks good to you.
- A job for a fresh reader is not for you when you took part in the task. The job says what to do then.
- When you cannot do the task with honest work, write the reason in the section "Summary" of the task file, with the first word BLOCKED, and run the command `next`.
- Each job says what the script tests. What the script cannot test, you tell the user.

## 🔌 Capabilities

Tickets, the code host, and the memory can live in different places for each repository. The file `.flow.json` in the repository root says where. The script prints each operation at its step, and you do it with the tools that you have. When you have no tool for an operation, tell the user to do it by hand, and go on. Read [references/capabilities.md](references/capabilities.md) before your first operation.
