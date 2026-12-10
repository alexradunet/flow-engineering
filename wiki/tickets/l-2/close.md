---
type: close
ticket: L-2
gate: Learned?
updated: 2026-12-10
---
# Close L-2: CLI writes gate guard hook

Result: Balaur 0.8.0 adds `balaur.mjs install-hook`. The push to `main` ended at `327f2b2` (the head of the ticket branch then, with the code of `5dc44c5` and `72eab18`). A clone with no Claude Code session can now have the push gate, and [the conformance test](../../../tests/no-adapter.test.mjs) prints `stopped with no adapter: 1 of 4` (was 0 of 4, [proof](proof.md)).

Wiki: 2 pages to create, 2 pages to update, plus `index.md` and `log.md`.

Need from you: GO on Learned?. Then I write the wiki pages and the Close commit.

## What you now know

- A CLI command closes action 1 only where Balaur code runs. `git clone` copies no hook file and Git runs no hook at a clone, so a clone where no Balaur code runs still has no gate check.
- `install-hook` refuses `--wiki`. Reason: with `--wiki`, `resolve` takes any folder as the wiki, so the wiki check would pass and the command would write the hook file of the clone at `--cwd`. The CLI tests use `--cwd <this checkout> --wiki <temporary folder>`, so they would write the hook file of this clone ([evidence](evidence/plan-review-001.md)).
- Each change of the hook text makes each existing hook file `stale` in `doctor` until `install-hook` or a session start writes it again.
- On this machine the managed settings enable `balaur@balaur` from the Nix store, and `claude --plugin-dir` does not replace it. An eval run then tests the installed plugin, not the worktree. Check the plugin path of the `init` event with a cheap `haiku` session, and run the evals in a bwrap view (a sandbox whose managed settings name the worktree), as `docs/evaluation.md` (Balaur 0.8.0) shows.
- A worktree session also refuses `npm run eval` (it reads the word as a shell `eval`) and `git init --template=`. Run `node tests/evals/run.mjs` directly, and `git init` with no template option.

## Wiki changes

- `wiki/gate-guard/balaur-gate-guard.md`: update. The count is 1 of 4. The layers get a CLI writer: `balaur.mjs install-hook` (setup Step 7). The row of action 1 says "Stopped after `install-hook`; a clone where no Balaur code runs has no file". A testing line: a test runs `install-hook` only with `--cwd` of a temporary repository, and asserts that the Git folder is below the temporary folder first.
- `wiki/tooling/claude-code-worktree-isolation.md`: update. Add the 2 refusals of L-2 (`npm run eval`, `git init --template=`) and a chain of commands with `&&` that writes files.
- `wiki/tooling/balaur-evals-managed-plugin.md`: create. The managed settings plugin wins over `--plugin-dir`. The probe command, the bwrap view, and the check of the fixture hook file (`ws/app/.git/hooks/pre-push` names the plugin folder).
- `wiki/tickets/l-2.md`: create. The ticket summary below.
- `wiki/index.md` and `wiki/log.md`: the page lines and a `close` entry.

## Ticket summary

A clone where no Claude Code session started had no git pre-push hook file, so a push there had no gate check (action 1 of `tests/no-adapter.test.mjs`, 0 of 4). L-2 adds `balaur.mjs install-hook`. The setup skill runs it in each clone, and the `doctor` warning and the hook messages name it. `doctor` and `board` stay read-only. The count is now 1 of 4: action 1 is stopped where Balaur code runs, and a clone where no Balaur code runs still has no file. Source: wiki page "Balaur gate guard" (action 1), ticket L-1, evidence rows E-044 and E-045 of `docs/research/register.md`.

- Root cause: only the Claude Code hooks (session start and `PreToolUse`) wrote the hook file.
- Fix: a CLI command that calls `ensureHook` with the plugin folder of the CLI. Released as 0.8.0: the push to `main` ended at `327f2b2`.
- Knowledge (the links are for `wiki/tickets/l-2.md`, and the evals page is new): [Balaur gate guard](../gate-guard/balaur-gate-guard.md), [Balaur evals and the managed plugin](../tooling/balaur-evals-managed-plugin.md), [Claude Code worktree isolation](../tooling/claude-code-worktree-isolation.md)
