---
type: ticket
key: L-3
title: Remote wall, soft local gates
short: Remote wall, soft local gates
item: ""
workflow: full-v4
phase: implement
state: waiting
next: Correct the branch rule, then send the output of the next probe run
waiting_on: "you: branch rule fix and probe run 2"
branch: users/alex/L-3-terminal-only-gate-approval
worktree: /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval
changes: []
people: []
gates:
  - { name: Planned?, doc: plan.md, need: required, status: approved, date: 2026-12-10, manifest: approvals/planned-001.json, hash: 31212de64d73dd30475a15dcd80d9eaf45443b8e8283e22f698868464156732b }
  - { name: Shippable?, doc: review.md, need: required, status: todo }
  - { name: Learned?, doc: close.md, need: required, status: todo }
updated: 2026-12-10
---
# L-3: Remote wall, soft local gates

## Now

- State: ⏳ waiting
- Phase: implement
- Open gate: none
- Next: Correct the branch rule, then send the output of the next probe run
- Waiting on: you (branch rule fix and probe run 2)
- Done so far: Check 2 run 1 failed: the probe push landed on main
- Updated: 2026-12-10

## Files

- [story.md](story.md): the problem, the scope, and your answers
- [plan.md](plan.md): the diagnosis and the steps
- [review.md](review.md) and [proof.md](proof.md): what changed, and the proof that it works
- [map.md](map.md): the code map of the area
- [journal.md](journal.md): the dated log, the decisions, and the problems
- [evidence/](evidence/), [outbox/](outbox/), [approvals/](approvals/)
