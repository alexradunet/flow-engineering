---
type: journal
ticket: L-3
updated: 2026-12-10
---
# Journal L-3

## 2026-12-10 log: start

Local key L-3. Worktree branch `users/alex/L-3-terminal-only-gate-approval` at `/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval`, created by `balaur.mjs worktree --create`. Baseline main `aace778b283ca0ccfa5c252a9597929fa7f77544`. Reason: no ticket worktree existed. Research read the gate guard page, L-1, L-2, E-044, E-045, `approve.mjs`, and `tests/no-adapter.test.mjs`. Spike: [agent shell has no terminal](evidence/2026-12-10-spike-agent-tty.md).

## 2026-12-10 decision: scope

Problem: `gate-approve` from a plain shell records an approval (action 3, 1 of 4). In: the CLI refuses with no terminal and no adapter pass; the Claude Code form path stays; count 2 of 4; baseline, wiki page, and E-045 updates. Out: a direct README edit and a fake terminal (documented gaps), actions 2 and 4. Done when: `no-adapter.test.mjs` prints `stopped with no adapter: 2 of 4`, and `npm test` passes. Answer: correct (reading: close the CLI path; design: A, terminal prompt plus adapter pass).

## 2026-12-10 log: plan of design A and cold read

Plan of design A written; baseline run 1 of 4 ([baseline](evidence/2026-12-10-baseline-1.md)); hooks docs read (`updatedInput` works with `ask`; the file was removed at the rescope, because the new plan does not use it). Cold read: the typed text of the terminal answer, the detach of test calls, the pass contents, and a check for the terminal path were missing. Plan corrected. The plan review did not run.

## 2026-12-10 decision: rescope to remote wall, soft local gates

The user changed the scope (relayed from the terminal session): "if it's hard to impose these gates, then let's go with the kiss'est most obvious option for the user, I want it as paretto as possible", and selected "Remote wall, soft local gates". Reason: a local gate cannot stop an agent with the rights of the user (fake terminal, direct README edit, E-045). Work on design A stopped. Rejected: A (terminal prompt plus adapter pass: bypass with `script` or a forged pass, more code), B (SSH-signed approval: setup for each user, an unlocked ssh-agent still signs), C (terminal only: a second window for each gate). The old proof "2 of 4" no longer applies. The scope check runs again.

## 2026-12-10 decision: scope (second round)

Problem: a local gate cannot stop an agent with the rights of the user (actions 2, 3, and 4). In: `repo.changeName: PR`; the model in the baseline, the wiki page, `scope.md` "Core rule" and "Human gates", and E-044 and E-045; actions 2, 3, and 4 pinned "not stopped locally, by design"; branch protection steps in chat. Out: a new approval mechanism, a change of the local gates, a call of the code host. Done when: the test prints `stopped with no adapter: 1 of 4` and `stopped by the remote wall: 3 of 3`; `config --json` shows `"changeName": "PR"`; the user pastes the branch rule. Answer: correct. The plan of the code host allows branch protection: yes.

## 2026-12-10 check: cold read of story.md and plan.md (remote wall)

Findings: the wall stand-in refused each push to main, so "3 of 3" said nothing about the actions; actions 3 and 4 had no pushed result; how L-3 itself ships was not said; "plan of the code host" was unclear; the map row of approveGate did not agree with the story. Changed: step 2 names the pushed commit of each action and adds a control push to `refs/heads/probe`; step 4 says L-3 ships as a pull request; "price plan"; map rows; links to the request and E-044/E-045.

## 2026-12-10 check: plan review 001

Mode attacker, 1 round: 0 blockers, 4 concerns, 3 nits ([review](evidence/plan-review-001.md)). Changed: ruleset steps that bind the admin, a third limit (the token can change the rule), stand-in wall tests dropped (Decision 2), Check 2 is a refused push of an empty commit (Decision 3), baseline row 70 and click-check 79 added, the step 1 test fixed.

## 2026-12-10 log: gate answers through the driver session

The driver session of this terminal reported: the 2 ask forms of this session (the first interview and the second scope check) were answered about 88 seconds after they opened, with the first option of each question, before the driver typed the answer of the user. The recorded answers match what the user selected in the driver session, but the cause is not known. Rule for each gate of L-3: no ask form. The gate text goes to chat, and the answer of the user comes as a chat message through the driver session, word for word. An answer with no chat message is not given.

## 2026-12-10 decision: Planned? approved

The answer of the user came as a chat message through the driver session, word for word: `approve planned`. Recorded with `gate-approve --method chat` against manifest `approvals/planned-001.json` (sha256 31212de64d73dd30475a15dcd80d9eaf45443b8e8283e22f698868464156732b). The 3 decisions take the recommended answer: version 0.8.0 and no paid eval; no stand-in count; a refused push of an empty commit proves the rule. The yes covers commits on the ticket branch and the free proof runs.
