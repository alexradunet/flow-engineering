---
name: flow
description: Does one task as one branch and one pull request, with a check and a review by a fresh reader. Use it only when the user names Flow.
compatibility: Requires Node 22 or later and git. Writes to the Git directory and pushes one branch.
---

# 🌊 Flow: one task, one branch, one pull request

A script holds the order of the steps. You do the job that it prints, and nothing more.

The script is `scripts/flow.mjs` in the folder of this file. Run it with `node` from the repository of the user, and give its path from there. In this page, `flow` means `node <path of the script>`.

## 🧭 What the user asked

| The user says | You run |
|---|---|
| a task, as text or as a ticket | The path below |
| "next", or nothing more than the name of this skill | `flow next` |
| "status" | `flow status`, and you show the table |
| "clean" | `flow clean` |
| "approve" | `flow approve`, only when these are the words of the user |
| "set up Flow", or `AGENTS.md` in the repository root has no heading "Flow" | Read [references/setup.md](references/setup.md) |

## 🛤️ The path of one task

1. **Look first.** Read the task and the code that it touches. Change nothing.
2. **Say your choice in one line.** A design, or no design, and the reason. Choose a design when the task can be read in 2 ways, or when a wrong result is costly. Size alone is not the reason. Then go on: do not wait for an answer. The user can say otherwise at any time.
3. **Start.** Run `flow start "<the task, as the user wrote it>"`. Add `--design` for a design. Leave out the words that only name Flow, and do not improve the rest.
4. **Repeat.** Do the job that the script printed. Then run `flow next`. Do this until the script prints `STATE  ready` or `STATE  blocked`.
5. **Hand over.** Do the last job that the script printed. The user reads the pull request and merges it. Run `flow clean` only when the user says that the merge is done.

When you do not know where the task is, run `flow next`. It prints the state and the job again.

## 🧱 Rules

- Run this skill only when the user named Flow.
- The script makes each commit and the push. Do not run `git commit`, `git push`, or `git reset`.
- `NOT DONE` means that the step is not done. Read the reason, do the job, and run `flow next` again. Do not go around the script.
- Only the user approves a design, and only the user merges. Never run `flow approve` because a design looks good to you.
- A job for a fresh reader is not for you when you took part in the task. The job says what to do then.
- When you cannot do the task with honest work, write the reason in the section "Summary" of the task file, with the first word BLOCKED, and run `flow next`.

## 🔌 Capabilities

Tickets, the code host, and the memory can live in different places for each repository. The file `.flow.json` in the repository root says where. The script prints each operation at its step, and you do it with the tools that you have. Read [references/capabilities.md](references/capabilities.md) before your first operation.
