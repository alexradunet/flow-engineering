---
type: plan
ticket: L-3
gate: Planned?
updated: 2026-12-10
---
# Plan L-3: Remote wall, soft local gates

Cause: a local gate runs with the rights of the caller, so it cannot tell an agent from the user (E-045).

Change: the hard gate is a branch rule on the code host and a pull request that the user merges. This repository sets `repo.changeName: PR`. Local gates stay as guards against mistakes. The test names actions 2, 3, and 4 "not stopped locally, by design". The docs state 3 limits.

Need from you: GO on Planned?, and 3 decisions. Then I implement, and you set the branch rule.

Decision 1: Keep version 0.8.0 and run no paid eval (no plugin file changes)? Recommended: yes.

Decision 2: Drop the stand-in count "3 of 3"? Recommended: yes, it proves only itself.

Decision 3: Prove the rule with a refused push of an empty commit to main? Recommended: yes.

## Diagnosis

- H1 supported: `approveGate` checks the form of the answer and that the hash matches the manifest; it cannot know who typed the answer ([approve.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/approve.mjs:48), [baseline](evidence/2026-12-10-baseline-1.md))
- H2 supported: a local terminal check is not a boundary: `script` gives a fake terminal, and the agent can edit the README record directly ([spike](evidence/2026-12-10-spike-agent-tty.md))
- H3 supported: a push with `--no-verify` lands on the remote with no gate check ([baseline](evidence/2026-12-10-baseline-1.md), test 4)
- H4 supported: this repository pushes each ticket to main, so no remote check exists today ([repo.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/balaur/config/repo.md))
- H5 supported: `changeName` is read only by the skill texts and the config check, not by the guard or the pre-push hook ([config.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/config.mjs:86)). It changes the flow of the agent, not a check. The branch rule is the only hard part.

## Steps

1. Pull requests for this repository
   - Files: [repo.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/balaur/config/repo.md)
   - Why: `changeName: PR` makes the ticket skill end each ticket in a pull request that the user merges in the web UI.
   - Test: `balaur.mjs config --json --cwd <worktree>` shows `"changeName": "PR"`.
2. Pins of the conformance test
   - Files: [no-adapter.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/tests/no-adapter.test.mjs)
   - Why: the names of actions 2, 3, and 4 change from "pinned: not stopped today" to "not stopped locally, by design (the wall is the branch rule of the code host)". The head comment and the count message say the same. The results and `stopped with no adapter: 1 of 4` stay.
   - Test: the file itself; `npm test`; after the run, `<git common dir>/hooks/pre-push` of this clone is as it was.
3. The model in the docs
   - Files: [scope.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/scope.md:25), [baseline.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/baseline.md:70), [register.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/register.md:590)
   - Why: "Core rule": the hard gate is the branch rule of the code host; local gates guard against mistakes. "Human gates": the user merges the pull request, and reads the code diff in it, because a local approval record can be forged. Baseline: the head rows (date, Balaur version line with "no plugin change"), the `changeName: none` row (line 70), the 2 known-gap rows (lines 125 and 126), and a note on click-check 79 (no longer the flow of this repository). Register: the `Balaur:` lines of E-044 and E-045. Each text names the 3 limits of **Risks**. The wiki page "Balaur gate guard" changes at Close (Learned?).
   - Test: [writing.test.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/tests/writing.test.mjs) and `npm test`.
4. Branch rule on the code host (manual step of the user)
   - Files: none. The steps go to chat at Implement.
   - Why: Balaur calls no host tool. The remote is on GitHub, and the user is the admin. The steps use a branch ruleset, because a ruleset binds admins unless they are in its bypass list: target the default branch, require a pull request before a merge, block force pushes, restrict deletions, enforcement active, and an empty bypass list. The steps also name the classic rule with "Do not allow bypassing the above settings". The user sets the rule before the L-3 pull request is merged. L-3 ships as a pull request, and the Close commit then goes as a pull request too.
   - Test: Check 2.

## Tests

- Integration: no-adapter.test.mjs. Checks: the new names, the same 4 results, and `stopped with no adapter: 1 of 4`.
- End-to-end: `npm test` and `nix flake check -L`.

## Checks

1. The conformance test states the model
   - Action: `node --test --test-reporter=tap tests/no-adapter.test.mjs`
   - Expected: actions 2, 3, and 4 named "not stopped locally, by design"; `stopped with no adapter: 1 of 4`
   - Baseline: the names say "pinned: not stopped today" ([evidence](evidence/2026-12-10-baseline-1.md))
   - Control: action 1 is stopped by the local hook in the same run ([evidence](evidence/2026-12-10-baseline-1.md))
2. The code host refuses a direct change of main
   - Action: after the rule is set, the user runs in the ticket worktree `git commit --allow-empty -m "L-3 wall probe"` and `git push origin HEAD:main`, then pastes the output and the rule summary
   - Expected: the host refuses the push and names the rule; the remote main does not move
   - Baseline: not run: a push to main now would release a commit; the `changeName: none` flow of L-2 pushed to main with no rule ([L-2](../l-2.md))
   - Control: not run: the user sets the rule at Implement; the push of the ticket branch to `origin` in the same session is the control
   - If the push lands, the rule is wrong: an empty commit on main changes no file. Correct the rule and run it again.

## Risks

- 🟡 medium: limit 1: an agent that uses the token of the user on purpose can merge a pull request through the host API. Mitigation: the docs name it; the written rule "never merge" stays.
- 🟡 medium: limit 2: the same token can change or delete the branch rule. Mitigation: the docs name it; only a token with fewer rights closes it.
- 🟡 medium: limit 3: branch protection depends on the price plan of the code host. Mitigation: the user said that this repository allows it (story, answer 5), and Check 2 shows it.
- 🟢 low: a forged approval can still land on the ticket branch. Mitigation: the user reads the code diff of the pull request, not the README record. Rollback of the whole ticket: set `changeName: none` again and revert the doc commit.

## Decisions

- Remote wall, soft local gates: the user selected it, because a local gate is hard to impose and the user wants the simplest option for the user. Rejected: A, terminal prompt plus adapter pass (a fake terminal or a forged pass passes it, and it adds code); B, SSH-signed approval (setup for each user, and an unlocked ssh-agent still signs); C, terminal only in each host (a second window for each gate, and a fake terminal passes it).
- No wall stand-in test (Decision 2): a `pre-receive` hook on a test remote refuses each push to main, so its count cannot fail for a gate reason. Rejected: 3 stand-in tests with "stopped by the remote wall: 3 of 3", because they give a count with no proof. The real proof is Check 2.
- A ruleset, not only a classic rule: a classic rule does not bind admins unless "Do not allow bypassing" is on.
