---
type: outbox
ticket: L-3
target: change
status: draft
updated: 2026-12-10
---
# Outbox L-3: pull request for users/alex/L-3-terminal-only-gate-approval

Why now: L-3 ships as a pull request, because this repository now uses `changeName: PR`.

Target: pull request description, base `main`, head `users/alex/L-3-terminal-only-gate-approval`. Readers: the user.

Need from you: paste exactly the text between the markers at the target, then tell me. Balaur sends nothing. For a change request draft, I give you the text after the push.

## Message

<!-- send: start -->
Title: L-3 Remote wall, soft local gates

A local gate runs with the rights of the caller, so it cannot tell an agent from the user. A caller with no Claude Code hook can record a gate approval, push with `--no-verify`, or get past a failed hook. This change makes the branch rule of the code host the hard gate.

Changes:

- `wiki/balaur/config/repo.md`: `changeName: PR`. Each ticket of this repository ends in a pull request that the user merges in the web UI.
- `tests/no-adapter.test.mjs`: actions 2, 3, and 4 have the name "not stopped locally, by design". The assertions do not change, and the test prints `stopped with no adapter: 1 of 4`.
- `docs/research/scope.md`, `docs/baseline.md`, `docs/research/register.md` (E-044, E-045): the new model and its limits.

Limits:

- The token of the user can merge a pull request through the host API, and can change or delete the branch rule.
- Branch protection depends on the price plan of the code host. Balaur does not check that the rule is set.

Evidence:

- A ruleset on `main` requires a pull request. A probe push of an empty commit to `main` was refused with GH013 "Changes must be made through a pull request". The same probe landed before the rule was active (empty commit e145cb0).
- `npm test`: 376 of 376 pass. `nix flake check -L` passed before the review fixes.

No plugin file changes, so the version stays 0.8.0.
<!-- send: end -->

## Checked before GO

- No customer environment names, no customer data, and no secrets.
- No internal-only links for an external audience.
- Writing check: full pass, none.

## Why this wording

Facts from [review.md](../review.md), [proof.md](../proof.md), and the plan. The limits are the 3 limits of the plan Risks. No closing words: the repository policy says that the user adds them.
