---
type: evidence
ticket: L-3
date: 2026-12-10
head: 21bba953fea49490c9cb1ccb2cf0732f1634c819
patch-id: a28e81fa9bbb4ed1616571e45e1e60933b911a74
reviewer: claude-sonnet-5-5
---
Review of aace778..21bba95 (code diff only, 5 files). I found no blockers. I ran no tests, so I did not check what `npm test` does. Findings below are from reading and grep only.

**Concern**

1. Stale wiki page: `wiki/gate-guard/balaur-gate-guard.md` line 16 was not edited. It still says "so the core rule 'No gate depends on an adapter' of `docs/research/scope.md` does not hold yet." That conflicts with the new "Core rule" text in `scope.md`, which no longer contains that phrase. The page's 4-action table (lines 24-36) is correct, but these lines also disagree with the new model:
   - Line 34 says `onFailure: "block"` "does not satisfy the core rule".
   - Line 36 treats action 2 and 3 as a gap to fix ("A fix must keep the path of the user").
   - The list of 4 risky actions is framed as a defect, not "by design".
   Closing the ticket may update this page, but as of HEAD it is inconsistent.
   - Line 10 of the same page lists `tests/no-adapter.test.mjs` as a source.

2. Stale baseline text and inline comments that still use the old phrase:
   - `docs/baseline.md` line 126 (edited this diff) still says "So the core rule of `docs/research/scope.md` ('No gate depends on an adapter') does not hold yet." Its added L-3 sentence then says "by design". The two parts of one cell disagree. The quoted rule no longer exists in `scope.md`.
   - `tests/no-adapter.test.mjs` line 14 still says "The conformance check of the core rule 'No gate depends on an adapter'". It sits just above the new L-3 comment, which says the opposite.
   - `docs/research/register.md` line 612 and `docs/research/runs/2026-12-10.md` line 118 still carry the old phrase. The run file is a historical record, so that is probably fine.

3. `changeName: PR` does change the flow for this repo.
   - `plugins/balaur/skills/ticket/phases/evidence.md` line 51 branches on `changeName: none`. `plugins/balaur/skills/ticket/SKILL.md` line 59 and `tests/agents.test.mjs` line 129 also mention it.
   - The `config.mjs` default is already `PR` (lines 78 and 86). So the repo.md edit changes the wiki file only. No code path changes.
   - It does change agent behavior for this repo's tickets. Under `PR` the agent stops at "user merges in the web UI". Under `none` it pushed `HEAD:<base>`. The commit message and `baseline.md` say "changes no plugin file", which is true. They do not say the ticket flow changes for this repo.
   - Baseline click-check 79 does record that this repo can no longer check the `none` flow.

4. Docs describe a stronger setup than the repo enforces. `scope.md` and `baseline.md` say "protected main branch" is the hard gate. Nothing in the diff or the repo checks or configures that branch rule. Any claim that the wall exists depends on host settings outside the code. The "Limits" sentences cover the plan-price and token caveats but not that the rule may simply be unset. The same wording now sits in two places, `baseline.md` lines 125-126 and `register.md`, so changes can drift.

**Checked, no problem**

- No test reads this repo's `wiki/balaur/config/repo.md`:
  - `tests/config.test.mjs` uses temp dirs. Line 49 expects the default `PR`.
  - `board.test.mjs` and `layout.test.mjs` build their own fixtures.
- Test renames: `tests/agents.test.mjs` and `tests/fixtures/scenarios.json` have no match for "pinned: not stopped" or the old action test names. Only `agents.test.mjs` line 39 contains "pinned", and that is an unrelated test name.
- `tests/no-adapter.test.mjs` assertions are unchanged except for message and name text. The `count === 1` assertion is the same, so the test behaves as before. Nothing in the new test names makes the test fail without the change, because the change is text-only.
- Writing rules: the added diff lines have no CR characters. A grep for em dash, en dash, ` -- ` and `\w--\w` in added lines found none.
- Not verified by me: BOM and final newline for each file. `repo.md` is 22 lines and looks normal.
- I did not check that `package.json` or the flake need any change. The diff adds no test file.
- `docs/baseline.md` "Checked on" and "Balaur version" rows were updated. The baseline rule to record the changelog read is met ("changelog only, no entry after 2.1.341"). That claim is unverifiable from the diff.

**Nits**

- `baseline.md` line 70 puts L-3 text first in the `repo.changeName: none` row, so a reader meets "this repository uses PR now" in a row titled `none`. This is a content point, not style.
