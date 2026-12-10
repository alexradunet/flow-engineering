---
title: Claude Code worktree isolation
updated: 2026-12-10
status: verified
sources:
  - investigation on 2026-12-10 (ticket L-1, Claude Code 2.1.316)
  - ticket L-2, 2026-12-10 (Claude Code 2.1.316)
---
# Claude Code worktree isolation

A Claude Code session that entered a worktree (`EnterWorktree`) refuses a shell command when it cannot prove that the git work of the command stays in that worktree. The refusal is a message, not a permission prompt.

- Refused in ticket L-1:
  - a command that sets `GIT_CONFIG_GLOBAL` or `GIT_DIR`
  - a heredoc whose text contains a git command, also as plain text in a document
  - `sed` (and other tools) with a path in a shell variable, because the value can start with `-`
- Refused in ticket L-2:
  - `npm run eval`: the check reads the word `eval` as the shell `eval`. Run `node tests/evals/run.mjs` directly.
  - `git init --template=`: the check says that the option acts on the shared repository. Run `git init` with no template option, or make the repository in a test.
  - a chain of `mkdir`, heredocs, and `&&` that writes several files: write each file with the Write tool.
- Fix:
  - Write file text with the Write tool, not with a heredoc.
  - Use literal paths, and one plain command for each call.
  - For a run that needs a Git variable, write a script and ask the user to run it with `!` in the prompt. The output comes into the session.
