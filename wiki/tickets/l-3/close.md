---
type: close
ticket: L-3
gate: Learned?
updated: 2026-12-10
---
# Close L-3: Remote wall, soft local gates

Result: [pull request #7](https://github.com/alexradunet/forge-engineering/pull/7) merged (5f91fcd, [journal](journal.md)). The hard gate holds against a local bypass, not against the token of the user. GitHub refuses a direct push to main, this repository ends each ticket in a pull request, and the local gates stay as guards against mistakes (1 of 4 risky actions stopped with no adapter, by design).

Wiki: 1 page to create (the ticket summary), 1 page to update. One follow-up outside the wiki: the L-3 note on E-017 in `docs/research/register.md`, because a Close push can change only wiki pages.

Need from you: GO on Learned?. Then I write the wiki pages and the Close commit.

## What you now know

- A local gate runs with the rights of the caller, so it cannot tell an agent from the user: a fake terminal (`script`), a direct README edit, or `--no-verify` passes it ([spike](evidence/2026-12-10-spike-agent-tty.md), [baseline](evidence/2026-12-10-baseline-1.md)). The hard gate is the GitHub ruleset on main and the merge of a pull request by the user ([scope.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/scope.md:25)).
- The 3 limits stay: the token of the user can merge a pull request and can change or delete the ruleset, and branch protection depends on the price plan. Balaur does not check that the rule is set ([scope.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/scope.md:25)).
- Prove a branch rule with a probe push, not with the settings page: the first ruleset that the user set did not refuse the probe ([run 1](evidence/2026-12-10-check-2-run-1.md): it landed e145cb0); the corrected one did, with the GitHub error GH013 "Changes must be made through a pull request" ([run 2](evidence/2026-12-10-check-2-run-2.md)). The cause of run 1 is not known.
- Probe safely: push only an empty commit on top of `origin/main` (`git commit-tree "origin/main^{tree}" -p origin/main`). A push of `HEAD:main` from a ticket worktree puts the ticket on main when the rule is missing ([journal](journal.md), problem of Check 2).
- `repo.changeName` changes only the skill flow of the agent; no hook or code reads it ([config.mjs](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/plugins/balaur/scripts/lib/config.mjs:86), [code review 002](evidence/code-review-002.md)).

## Wiki changes

- [gate-guard/balaur-gate-guard.md](../../gate-guard/balaur-gate-guard.md): update. The model: the remote wall is the hard gate, and the local layers guard against mistakes. Remove "the core rule does not hold yet" (line 16) and the "fix of a gap" framing of actions 2 to 4 (lines 33 to 36). New section "Remote wall": the ruleset settings (default branch, pull request required, force pushes blocked, deletions restricted, empty bypass list), the 3 limits, and the safe probe. Sources: L-3, `docs/research/scope.md`.
- `tickets/l-3.md`: create. The ticket summary below.
- Follow-up, not in the Close commit, because the gate guard lets a Close push change only wiki pages: the next research run adds the L-3 note to the `Balaur:` or `Decision:` line of E-017 in [register.md](/home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/register.md:231) (it says "The fix belongs in the core").

## Ticket summary

With no Claude Code hook, a caller could record a gate approval, push with `--no-verify`, or pass a failed hook: the local gates stopped 1 of 4 risky actions. Design A (a terminal prompt with an adapter pass) was planned, then dropped: a local check runs with the rights of the caller, so a fake terminal or a forged record passes it (E-045). The user chose "Remote wall, soft local gates": a GitHub ruleset on main is the hard gate, and the local gates stay as guards against mistakes.

- Root cause: each local gate runs with the rights of the caller.
- Fix: `repo.changeName: PR`, a GitHub ruleset on main that requires a pull request, docs of the model and its 3 limits (`docs/research/scope.md`, `docs/baseline.md`, E-044, E-045), and the test names "not stopped locally, by design". Pull request #7, merge 5f91fcd.
- Knowledge: [Balaur gate guard](../gate-guard/balaur-gate-guard.md)
- Rejected: A (the CLI asks for the approval on the terminal, and the Claude Code hook gives a one-time pass), B (the user signs each approval with an SSH key), C (approval only on a terminal, in each host).
