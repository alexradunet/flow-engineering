---
title: Balaur evals and the managed plugin
updated: 2026-12-10
status: verified
sources:
  - docs/evaluation.md (Balaur 0.8.0)
  - tests/evals/run.mjs
  - investigation on 2026-12-10 (ticket L-2, Claude Code 2.1.316)
---
# Balaur evals and the managed plugin

On the development machine, the managed settings (`/etc/claude-code/managed-settings.d/`) enable `balaur@balaur` from a Nix store folder. `claude --plugin-dir <worktree>/plugins/balaur` does not replace that plugin. So `node tests/evals/run.mjs` tests the installed plugin, not the code of the worktree, and its passes say nothing about the change.

## Check the plugin path first

- Run one cheap session in the same setup: `claude -p --model haiku --output-format stream-json --verbose "say ok"`, and read `plugins` of the `init` event. Each entry has `path` and `version`.
- The eval result file has only the plugin names, so it cannot show the path.

## Run the evals in a bwrap view

- Make a folder with one `managed-settings.json` that names the worktree as the directory marketplace `balaur`, and an empty folder for the plugin cache.
- Run: `bwrap --dev-bind / / --ro-bind <settings folder> /etc/claude-code --bind <empty folder> ~/.claude/plugins --setenv CLAUDE_CODE_SYNC_PLUGIN_INSTALL 1 <command>`.
- Probe first: the `init` path must be `<worktree>/plugins/balaur` with the new version.
- With `--keep`, check the hook file of a fixture: `ws/app/.git/hooks/pre-push` names the plugin folder that the session used.
- In a worktree session, run `node tests/evals/run.mjs` directly: the session refuses `npm run eval` (see [Claude Code worktree isolation](claude-code-worktree-isolation.md)).
