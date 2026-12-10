---
type: evidence
ticket: L-3
date: 2026-12-10
plan-sha256: 16d9d39ae63661ffdeab439799ccee06ef3305ee4b3714d8d3699b90c8777ea6
mode: attacker
rounds: 1
---
# Plan review L-3 001

## Open blockers

## Concerns

- attacker: the 3 limits stay open: the token of the user can merge a pull request, and can change or delete the branch rule; branch protection depends on the price plan of the host. Evidence: plan.md Risks. Done: the docs name all 3.
- attacker: `changeName: PR` changes only the flow of the agent, so the branch rule is the only hard part. Evidence: plugins/balaur/scripts/lib/config.mjs:86. Done: Diagnosis H5, and Check 2 proves the rule with a real refused push.

## Resolved

- attacker: the branch rule steps did not bind the admin (the user owns the repository). Evidence: plan.md step 4 (earlier revision). Done: step 4 uses a ruleset with an empty bypass list, and names "Do not allow bypassing" for the classic rule.
- attacker: a third limit was missing: the same token can change the rule. Evidence: plan.md Risks (earlier revision). Done: limit 2 added.
- attacker: the 3 wall stand-in tests could not fail for a gate reason. Evidence: plan.md step 2 (earlier revision). Done: stand-in tests dropped; Decision 2 for the user; Check 2 is the real proof.
- attacker: Check 2 proved the rule only with a UI summary. Done: a refused push of an empty commit to main, with the output pasted (Decision 3).
- attacker: step 1 test named config.test.mjs, which reads the template, not this repo.md. Evidence: tests/config.test.mjs:49. Done: test is `balaur.mjs config --json --cwd <worktree>`.
- attacker: step 3 missed baseline row 70 (`changeName: none`), the head rows, and click-check 79. Evidence: docs/baseline.md:70, 218. Done: added to step 3.
- attacker: the docs must say that the user reads the code diff of the pull request, because a local approval can be forged. Done: step 3 "Human gates" and Risks.
- attacker: after the test run, the pre-push hook file of this clone must be as it was (AGENTS.md). Done: step 2 test line.

## Rejected

- attacker: tags and other refs are not protected. Rejected: out of scope; the release is a push of main.
