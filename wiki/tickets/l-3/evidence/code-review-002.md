---
type: evidence
ticket: L-3
date: 2026-12-10
head: b99e4dcd184f9277274a356151be521290542b2a
patch-id: f9f65206fabb3072be37567f9e6a3b857af3b9aa
reviewer: claude-sonnet-5-5
---
Review of e145cb0..b99e4dc (docs, tests and wiki config only; the ticket folder is excluded). I ran no tests and no writing commands.

BLOCKERS: none.

CONCERNS

1. The wiki page `wiki/gate-guard/balaur-gate-guard.md` line 16 still says: "so the core rule 'No gate depends on an adapter' of `docs/research/scope.md` does not hold yet."
   - Scope.md no longer has that rule. The new text in baseline.md and scope.md says the 1-of-4 result is by design.
   - Line 33 says to "use the file as the conformance check for each new harness adapter". Under the new model there is nothing to conform to, so that line is stale too.
   - The `balaur:wiki` skill injects this page into context, so agents will read the old model.
   - The earlier code review (`wiki/tickets/l-3/evidence/code-review-001.md`) item 1 flagged the same page. The page is untouched at HEAD, and its last commit is "L-2 Close". The fix commit adc8031 removed the old phrase only from baseline.md and the test comment. Check whether this was a deliberate deferral to Close.

2. `docs/research/register.md` line 241 (the E-xxx "Decision: declined ... P1 of run 2026-12-10-2" entry) says "the gap is in the CLI ... The fix belongs in the core." L-3 now decides that `gate-approve` from a plain shell is "not stopped locally, by design". The two entries contradict each other in the same register. The diff only adds an L-3 note to the line 612 entry (E-045).

3. `changeName: PR` in `wiki/balaur/config/repo.md` changes only skill text and defaults. It changes no hook, test, or code path.
   - `config.mjs:86` already defaults an unset value to 'PR'. `closing.md` line 28 and `implement.md` are prose.
   - `tests/agents.test.mjs` line 129 only asserts the `none` wording in `implement.md`. No test reads this repo's own `repo.md`.
   - So the change is behaviorally inert for code and tests. The claim that the PR flow is now enforced rests on a prose flow plus the host branch rule, which Balaur cannot check. scope.md admits this ("Balaur does not check that the rule is set").
   - `AGENTS.md` still says "A push of `main` is a release" and gives no PR-flow guidance. It was not edited. That is mild tension with the new "user merges a PR" model, and a release is now a merge.
   - The baseline wording "each ticket of this repository ends in a pull request" overstates what the config does, since nothing enforces it.

4. The "Core rule" cell in scope.md is one very long cell with 4 limits packed in. Its cell count is fine (4). It claims "the local gates ... stop 1 of 4 risky actions", which depends on the test's count assertion. The test only pins the number, so a flip of any action would fail the test while the prose stays valid. This is acceptable, but the number is duplicated in 4 places (scope.md, baseline.md, register.md, test), so it can drift.

5. The baseline.md "Balaur version" cell says "Ticket L-3 changes no plugin file", and the version stays 0.8.0 in both marketplace.json places. That is consistent. But the test renames and comment changes are in `tests/`, not in the plugin, so there is no release effect. No concern beyond that.

NITS

- `tests/no-adapter.test.mjs` line 14-15: the head comment wraps awkwardly ("proposal P4 of" then a newline, and the next comment line starts with the doc path). This is cosmetic.
- baseline.md row 79 ("Does a ticket with `changeName: none` go ...") now says "this repository uses `changeName: PR` now, so it cannot check this flow." That leaves an open check that this repo can never close. It may be better marked as n/a.

CHECKED AND CLEAN

- Test renames: no other file or fixture depends on the old names "pinned: not stopped today". Hits for that string are only in ticket evidence and plan files. `tests/agents.test.mjs` and `scenarios.json` do not reference them. The `record(n, ...)` keys and the count test are unchanged, so the count assertion remains meaningful.
- Tests that pass without the change: the renames are only names, and the count assert is unchanged at 1. This is a docs and naming change, so the tests cannot prove the new model. That is expected.
- `git diff --check` could not be run here (the sandbox refused the form). I checked the added lines of docs/ by grep: no em dashes or en dashes. The only `--` hits are `--no-verify` inside code spans. No CRLF or BOM found in the added lines.
- Markdown tables: the scope.md rows have 4 fields (NF=4), meaning 2 cells. The baseline.md edited rows have the same field counts as their neighbors (the 6-field row 218 is the existing row 79). I found no stray `|` in the new cells.
- Version: `marketplace.json` has 0.8.0 in both places.

Files: /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/wiki/gate-guard/balaur-gate-guard.md (lines 16, 33), /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/register.md (line 241), /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/research/scope.md (lines 25, 27), /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/docs/baseline.md (lines 13, 126, 218), /home/alex/Projects/forge-engineering.worktrees/l-3-terminal-only-gate-approval/AGENTS.md (line 3 area).
