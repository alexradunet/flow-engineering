# Close a ticket

This file is a part of the `ticket` skill: [SKILL.md](../SKILL.md) has the words (`<F>`, `<KEY>`, `<key>`), the data rules, the gate rules, and the list of the other parts.
It has the Learned? gate, the wiki pages, the Close commit, and the worktree cleanup.
After a compaction of the session, read this file again before you use its steps.

## ✅ Close

Run only when the user says that the ticket is done. Run it in the ticket worktree.

1. Read all files in the ticket folder `<wiki>/tickets/<key>/`.
2. List the durable knowledge: how the code works (from `map.md`), root causes, gotchas, tool tips, and decisions.
3. Write `close.md` from [templates/close.md](../templates/close.md): the summary, **What you now know** (max 5 items), **Wiki changes** (each canonical page to create or update, with its key lines), and **Ticket summary** for `tickets/<key>.md`. Open Learned?. Continue only after Learned? is approved.
4. Write or update canonical pages with the `wiki` skill Record procedure:
   - the area folder of the code (see the folder layout in the `wiki` skill) for code and architecture knowledge. Use `map.md` as the main source: purpose, components, flow, data, tests.
   - `tooling/` for tool and environment knowledge
   - `decisions/` for decisions that apply after the ticket
   Remove customer environment names from these pages.
   Read the `## Close` policy section. It can name more folders and knowledge owners.
5. Add lines for the new canonical pages to `<wiki>/index.md`. Append a `close` entry to `<wiki>/log.md` that lists each changed page.
6. Set `phase: closed` and `state: done` in `README.md`, and update the Now card. Rename the session title to ✅. Do this before the command of step 9 that removes the ticket folder: the gate guard lets a push remove only the folder of a closed ticket. When the folder goes before the README says `closed`, the guard denies the push.
7. Check the new files against the data rules (see Data rules in [SKILL.md](../SKILL.md)). Commit the ticket folder as it is, so that its last state is in the history.
8. Create `<wiki>/tickets/<key>.md` from the ticket summary (below). Link canonical pages and shared work item and change request sources. Write the hash of the commit of step 7 in it. The summary must stay useful without the folder. Add its line to the list of closed tickets in `<wiki>/index.md`.
9. Run `git rm -r wiki/tickets/<key>`, and commit the pages, the summary page, and the removal (the Close commit). There is no archive.
10. Run `git fetch` before the last push. The gate guard compares the Close push with the base branch: the push of a closed ticket can change only wiki pages. The rule pages (`wiki/rules`) and the config (`wiki/balaur`) are code.
    - When the guard denies the push, it names each file that is code. No approval covers that code. Stop, and open Shippable? again.
    - With a change request that the host merged as a squash or as a rebase, the guard cannot tell the merged code from new code, and it denies the Close push. Tell the user: the user compares the branch with `code.head` of the Shippable? manifest, and pushes with `git push --no-verify` in a terminal. The guard also checks a push in a terminal.
11. Push when the user says. With `repo.changeName` `PR` or `MR`, the Close commit goes to a second change request of the same branch, and the user opens it. With `none`, push with `git push origin HEAD:<base branch>`.
12. Clean up the ticket worktree. Ask the user first: it is the second question of the Learned? form (see Approval form in [gates.md](gates.md)), with the recommended answer first. Without a "yes", leave it.
    - Pull the Close commit into the main checkout first. Else the copy of the ticket folder in the main checkout shows as an open ticket.
    - Run `git status --short` and check for outgoing commits in the worktree. Uncommitted or unpushed work blocks the cleanup. Report it.
    - Run the repository cleanup that the `## Close` policy section names (for example a database per worktree).
    - A worktree that `<F> worktree --create` made (its folder is in `<repo>.worktrees/`): after the "yes", the user runs `git worktree remove "<folder>"` from the main checkout (see the last bullet). Keep the branch. Never use `--force`.
    - A worktree that another tool made needs the remove command of that tool.
    - The ticket session runs in the worktree, and a session locks its folder. After a "yes", give the user the `git worktree remove "<folder>"` command for a terminal in the main checkout. Do not run it from this session. Report the path that is left.
13. Tell the user what you recorded, in one line per page.

## Ticket summary page

`<wiki>/tickets/<key>.md`:

```markdown
---
title: <KEY>: <summary>
updated: <YYYY-MM-DD>
status: verified
sources:
  - <work item URL>
  - <change request URL>
---
# <KEY>: <summary>

<Problem in one paragraph.>

- Root cause: <text>
- Fix: <text>
- Knowledge: <links to canonical pages>
- Last commit with the ticket folder: <commit hash>
```

A local ticket (key `L-<n>`) has no work item URL. Its `sources` hold the change request URL. With no change request, use the repository path of the main changed file. With no change request, the `sources` hold the URL or the hash of the pushed commit.

Before you write `<wiki>/tickets/<key>.md` for a local key, check the wiki. When a page with that name exists and its title names another ticket, stop and tell the user. Two users on 2 machines can get the same local key. Ask for a new key with `<F> local-key`.
