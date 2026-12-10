---
type: review
ticket: L-2
gate: Shippable?
updated: 2026-12-10
---
# Review L-2: CLI writes gate guard hook

Result: `balaur.mjs install-hook` writes the git pre-push hook file with no Claude Code session. The conformance test now prints `stopped with no adapter: 1 of 4` (was 0 of 4).

Risk: 🟢 low: a new command and new texts. The existing hook files of 0.7.0 show `stale` in `doctor` until `install-hook` or a session start writes them again.

Need from you: GO on Shippable?. GO also approves the push of the ticket branch to `main` (`repo.changeName: none`). Then I rebase and push. A rebase with no conflict keeps the patch-id, so the GO stays valid. A conflict means a new review and a new Shippable?. A push of `main` is a release (0.8.0).

Decision 1: the 2 commits after the reviewed head (72eab18, the review fixes; 4505ce6, the eval record) had no second blind review? Recommended: accept, because they are small fixes of the review findings and a log entry.

## Changes

- CLI: the new command `install-hook [--cwd] [--json]`. It refuses `--wiki`, and it exits 1 for no wiki, the hook of another tool, `core.hooksPath`, or an error. Files: [balaur.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/balaur.mjs). User impact: a clone that only a terminal or another harness uses can have the push gate.
- Hook texts: the hook comment, the "plugin folder is gone" message, and the `doctor` details `missing` and `stale` name `install-hook`. Files: [pre-push.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/scripts/lib/pre-push.mjs). User impact: each existing hook file is `stale` once.
- Setup skill: a command row, Step 7 runs `install-hook` in each clone with the installed plugin, a Resume row, and the rule line. Files: [SKILL.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/plugins/balaur/skills/balaur-setup/SKILL.md).
- Tests: a new `install-hook` test, new text patterns, and action 1 of the conformance test is stopped. Files: [pre-push.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/tests/pre-push.test.mjs), [doctor.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/tests/doctor.test.mjs), [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/tests/no-adapter.test.mjs).
- Docs and version: [docs/baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/baseline.md) (changelog check, a "Why not native" row, 3 rows), [README.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/README.md), [docs/config.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/config.md), [register.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/research/register.md) (E-045), [docs/evaluation.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/evaluation.md), and 0.8.0 in both places of [marketplace.json](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/.claude-plugin/marketplace.json).

## Before and after

- Before: in a clone where no Claude Code session started, a push with no approval lands on the remote. 0 of 4 ([evidence](evidence/2026-12-10-baseline-1.md)).
- After: `install-hook` in a plain shell writes the file, and the same push is denied. 1 of 4 ([evidence](evidence/2026-12-10-proof.md)).

## Tests run

- `npm test` on 72eab18 (4505ce6 changes only `docs/evaluation.md`): 376 of 376 pass ([evidence](evidence/2026-12-10-proof.md))
- `nix flake check -L` on 4505ce6: all checks passed ([evidence](evidence/2026-12-10-proof.md))
- Paid evals on 72eab18 in a bwrap view: a sandbox where the managed settings name this worktree as the plugin, so the sessions load 0.8.0. 4 of 4 runs pass, 0.26 USD. A first run without the view loaded the managed plugin 0.7.0 and does not count (0.25 USD) ([docs/evaluation.md](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/docs/evaluation.md), section "Balaur 0.8.0")
- [proof.md](proof.md): 3 of 3 checks verified.

## Findings

Code review: [evidence/code-review-001.md](evidence/code-review-001.md)

- medium: the paid evals were not recorded. Fixed: run in the view and recorded in `docs/evaluation.md` (commit 4505ce6).
- low: `install-hook` from a development checkout names a folder that an update can remove. Fixed: Step 7 says to use the installed plugin (commit 72eab18). The "gone" message names the way back.
- low: the hook tests did not remove `GIT_TEMPLATE_DIR`. Fixed: `tests/pre-push.test.mjs` removes it (commit 72eab18).
- low: no test for `--cwd` in a linked worktree or a subfolder. Rejected: `resolve` is shared and has its own tests; the stopped test of action 1 runs with `--cwd` of a linked worktree ([no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/tests/no-adapter.test.mjs)).
- low: the wiki page [Balaur gate guard](/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook/wiki/gate-guard/balaur-gate-guard.md) does not name the CLI writer. Accepted: it changes at Close (Learned?).

## Not checked

- The reviewer could not read the whole diff of `README.md`, `docs/baseline.md`, and `docs/research/register.md` (its tool cut the output). These are text changes. `tests/writing.test.mjs` passes on them.
- A second blind review of 72eab18 and 4505ce6 (Decision 1).

- A clone where no Balaur code runs at all: it still has no hook file, by design (Git copies no hook with a clone).
- Another harness (Codex CLI, OpenCode, Pi) that calls `install-hook`: no adapter exists yet.
- The fleet install of 0.8.0 from the Nix store: it runs after the release.
