---
type: ticket
key: L-3
title: Remote wall, soft local gates
short: Remote wall, soft local gates
item: ""
workflow: full-v4
phase: review
state: waiting
next: Open the pull request and paste its URL; merge it in the web UI
waiting_on: "you: open and merge the pull request"
branch: users/alex/L-3-terminal-only-gate-approval
worktree: /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval
changes: []
people: []
gates:
  - { name: Planned?, doc: plan.md, need: required, status: approved, date: 2026-12-10, manifest: approvals/planned-001.json, hash: 31212de64d73dd30475a15dcd80d9eaf45443b8e8283e22f698868464156732b }
  - { name: Shippable?, doc: review.md, need: required, status: approved, date: 2026-12-10, manifest: approvals/shippable-001.json, hash: c4d18763dd350c32c3fb939a7b3e1fa5cac2b11a71194030fd850538083ad134 }
  - { name: Learned?, doc: close.md, need: required, status: todo }
updated: 2026-12-10
---
# L-3: Remote wall, soft local gates

## Now

- State: ⏳ waiting
- Phase: review
- Open gate: none
- Next: Open the pull request and paste its URL; merge it in the web UI
- Waiting on: you (open and merge the pull request)
- Done so far: Shippable? approved (chat, through the driver session); branch pushed
- Updated: 2026-12-10

## Files

- [story.md](story.md): the problem, the scope, and your answers
- [plan.md](plan.md): the diagnosis and the steps
- [review.md](review.md) and [proof.md](proof.md): what changed, and the proof that it works
- [map.md](map.md): the code map of the area
- [journal.md](journal.md): the dated log, the decisions, and the problems
- [evidence/](evidence/), [outbox/](outbox/), [approvals/](approvals/)
