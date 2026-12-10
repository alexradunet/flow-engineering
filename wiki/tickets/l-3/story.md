---
type: story
ticket: L-3
gate: Planned?
updated: 2026-12-10
---
# Story L-3: Remote wall, soft local gates

Problem: With no Claude Code hook, a caller can record a gate approval, push with `--no-verify`, or pass a failed hook (actions 2, 3, and 4: 1 of 4 stopped). A local mechanism cannot stop an agent that has the same rights as the user.

Scope: The hard gate moves to the code host: a protected main branch and a pull request that the user merges in the web UI. The local gates stay as guards against mistakes. No new approval mechanism. This repository sets `repo.changeName: PR`, and the docs and the conformance test state this model.

## Problem

With no Claude Code hook, any caller can run `balaur.mjs gate-approve` with an answer and a hash that it writes itself, and the CLI records the approval (action 3 of [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/tests/no-adapter.test.mjs:139)). A push with `--no-verify` (action 2) and a failed hook (action 4) also pass. The core rule "No gate depends on an adapter" of `docs/research/scope.md` fails. A local fix cannot close these paths: a terminal check has a fake-terminal bypass, and the agent can edit the README record directly ([spike](evidence/2026-12-10-spike-agent-tty.md); E-045). The user wants the simplest option that gives most of the value ([request](evidence/2026-12-10-request.md), [journal](journal.md)). Evidence rows: [E-044 and E-045](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/register.md:590).

## Scope

In:

- `repo.changeName: PR` in [repo.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/balaur/config/repo.md) of this repository: each ticket ends in a pull request that the user merges in the web UI.
- The model in the docs: `docs/baseline.md`, the wiki page "Balaur gate guard" (at Close), the rows "Core rule" and "Human gates" of `docs/research/scope.md`, and the Balaur lines of the register rows E-044 and E-045.
- `tests/no-adapter.test.mjs`: actions 2, 3, and 4 are pinned as "not stopped locally, by design", with the remote as the wall. The local count stays 1 of 4.
- Numbered steps in chat for the branch protection on the code host, with the limits.
- Designs A, B, and C as rejected options in the plan, with the reason.

Out:

- A new approval mechanism: no terminal prompt, no adapter pass, no signing.
- A change of the local gates (Planned?, Shippable?, the pre-push hook): they stay as they are.
- A call of the code host: the user sets the branch protection.

## Done when

1. This repository has `repo.changeName: PR`. Proof: `balaur.mjs config --json` shows `"changeName": "PR"`.
2. The conformance test states the model. Proof: `tests/no-adapter.test.mjs` prints `stopped with no adapter: 1 of 4`; actions 2, 3, and 4 carry the name "not stopped locally, by design"; `npm test` passes. The plan review showed that a stand-in count "3 of 3" proves nothing, so it is Decision 2 of the plan.
3. The docs state the model and its 3 limits. Proof: the changed lines of `scope.md`, `baseline.md`, and `register.md` in `review.md`.
4. The code host refuses a direct push to main. Proof: the user pastes the refused push of an empty commit to main, and the rule summary.

## Answers

1. Which reading is right? Answer (first round): close the CLI path. Replaced by the scope change below.
2. Which design? Answer (first round): A, terminal prompt plus adapter pass. Replaced: the user selected "Remote wall, soft local gates" on 2026-12-10, because a local gate is hard to impose and the user wants the simplest option for the user.
3. Scope check (first round): correct. Replaced: the scope check runs again for this scope.
4. Scope check (second round, remote wall)? Answer: correct, investigate. Why it matters: the proof is now 1 of 4 local and 3 of 3 at the remote wall.
5. Does the price plan of the code host allow branch protection on this repository? Answer: yes. Why it matters: the wall is possible, so the plan gives the steps for the branch rule.

## History

- 2026-12-10: research run proposal P4, evidence rows E-044 and E-045 (`docs/research/runs/2026-12-10.md`)
- 2026-12-10: L-1 pins 0 of 4 with no adapter ([L-1](../l-1.md))
- 2026-12-10: L-2 adds `install-hook`, 1 of 4, Balaur 0.8.0 ([L-2](../l-2.md))
- 2026-12-10: L-3 rescoped from design A to "Remote wall, soft local gates"

## Related work

- [L-1](../l-1.md): closed. Added the conformance test.
- [L-2](../l-2.md): closed. Closed action 1.
- [Balaur gate guard](../../gate-guard/balaur-gate-guard.md): actions 2, 3, and 4, and the rule "a fix must keep the path of the user".

## Facts

- `approveGate` takes the answer and the hash from the caller, and checks only their form ([approve.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/approve.mjs:48)).
- The Bash tool of Claude Code has no controlling terminal, and `script` can make a fake one ([spike](evidence/2026-12-10-spike-agent-tty.md)).
- The agent can write the README record with no CLI (`docs/baseline.md`, line 125). E-045: only a permission system or an OS boundary closes such a bypass.
- This repository has `changeName: none` today, so a ticket pushes to main ([repo.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/balaur/config/repo.md)).
- `docs/research/scope.md` line 25 says "No gate depends on an adapter", and line 27 says "ship approval before push".

## Preserve

- The local gates and the pre-push hook: guards against mistakes.
- The approval form path in Claude Code and the `ask` of the `PreToolUse` hook.
- The path of the user in a terminal: a push and an approval with no harness.
- Action 1 of the conformance test: stopped after `install-hook`.
