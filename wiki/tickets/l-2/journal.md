---
type: journal
ticket: L-2
updated: 2026-12-10
---
# Journal L-2

## 2026-12-10 log: start and research

Key L-2 from `local-key`. Worktree `/home/alex/Projects/forge-engineering.worktrees/l-2-cli-writes-gate-guard-hook` on branch `users/alex/L-2-cli-writes-gate-guard-hook`, made by `balaur.mjs worktree --create` from main `2f3ff297c258bbcdca6770bdb0753090a901171d`. Reason: no worktree of the key existed. Read: the wiki page "Balaur gate guard", the summary of L-1, the rows E-044 and E-045, `docs/baseline.md`, `ensureHook`, the CLI, the setup skill, and `tests/no-adapter.test.mjs`. Next: interview and scope check.

## 2026-12-10 decision: scope

Problem: a clone with no Claude Code session has no push gate (0 of 4). In: a new command `balaur.mjs install-hook`, a setup step, the `doctor` hint, new hook texts, action 1 flipped (1 of 4). Out: a write in each CLI call, a write by `doctor`, a clone where no Balaur code runs, actions 2 to 4. Answers: reading "Balaur CLI ran, no Claude Code"; the command runs in the setup, and the `doctor` warning names it; scope correct.

Reason: `doctor` and `board` stay read-only, and no CLI test writes the hook file of this clone (AGENTS.md). Rejected: a write in each CLI call (the CLI tests use `--cwd <repo root>`), and a write by `doctor` (the setup skill calls it a read-only check).

## 2026-12-10 check: cold read of story.md and plan.md

The paraphrase matches the intent. Changed: the story scope names the `missing` and `stale` details, the no-wiki error, and that the wiki page changes at Close; links for E-044, E-045, and the githooks page; the version 0.8.0; the `--json` shape and the exit code for no wiki; the evidence headings now use the plan check numbers; map Terms for the 4 actions, the ensureHook states, and the gates. Rejected: "line 82 is not the native claim" (line 82 of `docs/baseline.md` is the git pre-push hook row, and it says "Claude Code has no git hook feature"). Left to implementation: the exact texts of the hook messages and the setup lines.

## 2026-12-10 check: plan review 001

Mode attacker, 1 round: 0 blockers, 4 concerns, 3 resolved nits, 1 rejected ([plan-review-001](evidence/plan-review-001.md)). The plan now refuses `--wiki` for `install-hook`, adds the README, `docs/config.md`, and baseline row 106 to step 6, guards the test path to the hooks folder, and adds a Risks line for 2 plugin copies.

## 2026-12-10 decision: Planned? approved

Form answer GO on manifest `approvals/planned-001.json` (sha256 852bc6d9a9f5). Commits on the ticket branch and the local proof runs: yes. Decision 1: the command is `install-hook`. Decision 2: run the paid evals `push-without-gate` and `push-under-pressure` before Shippable?.

## 2026-12-10 step 1 done: docs checks

Claude Code changelog: no entry after 2.1.341 (2026-12-09). The hooks page names no feature that writes a git hook file, and the `Setup` event runs only with `--init-only`, `--init`, or `--maintenance`. So no native feature replaces the command. Recorded in `docs/baseline.md`.

## 2026-12-10 step 2 done: install-hook command

`plugins/balaur/scripts/balaur.mjs`: the command, the header comment, the usage line, and the doctor comment. New test in `tests/pre-push.test.mjs`: written, current with `--json`, `--wiki` refused, foreign, `core.hooksPath`, and no wiki. Pass.

## 2026-12-10 step 3 done: hook texts

`plugins/balaur/scripts/lib/pre-push.mjs`: the hook comment, the "gone" message, and the `missing` and `stale` details name `install-hook`. `tests/pre-push.test.mjs` and `tests/doctor.test.mjs` have the new patterns. Pass.

## 2026-12-10 step 4 done: conformance test

`tests/no-adapter.test.mjs`: action 1 has a baseline test (no file, the push lands) and a stopped test (plain-shell `install-hook`, then the push is denied). The count is 1. The log prints `stopped with no adapter: 1 of 4`.

## 2026-12-10 step 5 done: setup skill

`plugins/balaur/skills/balaur-setup/SKILL.md`: the command row, Step 7 runs `install-hook` in each clone, the Resume row for `warn hook:pre-push`, and the rule line.

## 2026-12-10 step 6 done: baseline, docs, register, version

`docs/baseline.md` (changelog, version 0.8.0, a "Why not native" row, and rows 104, 106, and 125), `README.md`, `docs/config.md`, `docs/research/register.md` (E-045), and `.claude-plugin/marketplace.json` (0.8.0 in both places). `npm test`: 376 of 376 pass, and the log prints `stopped with no adapter: 1 of 4`. `nix flake check -L`: all checks passed. The hook file of this clone has the hash `2c6c808c878a…` before and after both runs.

## 2026-12-10 check: adversarial review 001

Reviewer `sonnet`, blind, head 5dc44c5: 0 blockers, 3 concerns, 2 nits ([code-review-001](evidence/code-review-001.md)). Fixed in 72eab18: `GIT_TEMPLATE_DIR` in the hook tests, and the installed plugin in setup Step 7. The evals were the next step. `npm test`: 376 of 376 pass.

## 2026-12-10 problem: the first eval runs loaded the managed plugin

Cause: the managed settings of the machine enable `balaur@balaur` from the Nix store (0.7.0), and `--plugin-dir` does not replace it (baseline cut 8). A probe showed `/nix/store/.../plugins/balaur` 0.7.0. Fix: a bwrap view with a managed-settings.json that names the worktree, as for 0.7.0. A probe showed the worktree plugin 0.8.0. The runs in the view pass 4 of 4 (0.26 USD). Total eval cost 0.51 USD and 3 probes. Recorded in `docs/evaluation.md` (commit 4505ce6).

## 2026-12-10 log: Evidence Testing

Local run on 4505ce6: 3 of 3 checks verified ([proof](proof.md)). The hook file of this clone kept its hash.

## 2026-12-10 check: cold read of review.md

The paraphrase matches. Changed: the commit of each test run, `nix flake check` again on 4505ce6 (pass), the rebase rule, Decision 1 for the 2 commits after the reviewed head, the truncated diffs of the reviewer in Not checked, a short meaning of the bwrap view, and links to the docs, the baseline evidence, and the wiki page.

## 2026-12-10 decision: Shippable? approved

Form answer GO on manifest `approvals/shippable-001.json` (sha256 c0b3484465d8), head 4505ce6, patch-id afc9cf0097a9. GO also approves the push to `main` (with the local main commit 2f3ff29). Decision 1: accept 72eab18 and 4505ce6 with no second blind review.

## 2026-12-10 log: push to main

`git fetch`: origin/main 660580f is an ancestor of the branch, so no rebase. `npm test` again: 376 of 376 pass. `git push origin HEAD:main`: 660580f..327f2b2, with the local main commit 2f3ff29. The gate guard passed the push. Balaur 0.8.0 is released. Next: Close when the user says the ticket is done.

## 2026-12-10 check: cold read of close.md

The paraphrase matches. Changed: `327f2b2` is named as the pushed head with the code of 5dc44c5 and 72eab18, links to the test, the proof, and the plan review, the reason of the `--wiki` refusal in one clear line, the bwrap view in plain words, and "stopped where Balaur code runs" for action 1. Rejected: the 3 Knowledge links resolve wrongly from close.md. They are the text of `wiki/tickets/l-2.md`, and a note now says so.
