# 🧾 Evidence register

Last run: 2026-12-10 (track portability)
Next run: 2026-12-24
Targets: Claude Code, Codex CLI, OpenCode, Pi

This page holds one row for each claim on agent orchestration that Balaur can act on. The skill `ai-orchestration-research` writes it. [scope.md](scope.md) has the targets, and [sources.md](sources.md) has the watchlist.

**Note of 2026-12-10:** the line `Balaur:` of each row compares the claim with the Balaur plugin, which this repository held until that day. Mage replaced it, and the history of the plugin is no longer in this repository. The next research run writes a line `Mage:` for each row that it checks.

How to read a row:

- The seed of 2026-12-10 built each row from the research notes of that day. It read no web page. `Checked` is the date on which the notes read the source.
- A source has 2 labels: who measured (`independent`, `vendor`, `practitioner`) and how much the notes read (`full`, `abstract`, `snippet`). Where a note file gives no read depth and links an abstract page, the label is `abstract`.
- Grades: A is 2 or more independent sources with measurements that agree, each read in full. B is 1 independent source with a measurement, or vendor data with a published method. C is a vendor claim with no method, or reports of practitioners from several places that agree. D is one anecdote, a synthesis, or a number read only in an abstract or a snippet.
- Grades of a product fact (what a harness does): C is a read of the current documentation of the vendor with no run. No harness was run, so no portability row is above C.
- Most 2026 studies are preprints. A grade says how the evidence was read, not that a peer review exists.
- The target harnesses changed on 2026-12-10 to Claude Code, Codex CLI, OpenCode, and Pi. The seed notes were written for Claude Code, Pi, OpenCode, and Mistral Vibe. The second run of 2026-12-10 read the Codex CLI pages and wrote the Codex CLI parts of E-011 to E-022, and the rows E-060 and E-061. It did not read the pages of the other 3 targets again.
- The `Balaur` line was written after a read of the named file on 2026-12-10 (Balaur 0.7.0).
- The status `one harness` says that Balaur does what the row asks, but only through a feature of one harness.

Counts: 61 active rows. Track: patterns 10, portability 15, frameworks 8, verification 22, variance 6. Grade: A 3, B 23, C 24, D 11. Balaur status: follows 19, one harness 6, partly 16, differs 1, no part 19, not applicable 0.

## Open questions

No source measured these questions. A measurement of our own has the most value here.

- Does a ticket that stops in one harness continue in a different one with no repair of state?
- How many minutes does a human review cost with an AI review first, and how many without one?
- How often does an agent pass a local git hook (the no-verify option, or an edit of the hook file)?
- What is the throughput of 2 to 4 parallel tickets that one person drives?

## Track: patterns

### E-001 A single agent is the baseline for code work

- Track: patterns
- Claim: On coding benchmarks a single agent is best or within 0.5 points of the best, and subagent fan-out adds 1.2 to 4.7 points at 2.6 to 3.8 times the cost with no reliable time gain (preprints, 1 to 3 runs for each cell, measured in Codex CLI and Claude Code).
- Grade: A
- Sources: [Lyu et al., 2026-11-25](https://arxiv.org/html/2611.33893v1) (independent, full); [Yuan et al., 2026-11-21](https://arxiv.org/html/2609.19759v3) (independent, full); [Kim et al., 2026-04-08](https://arxiv.org/html/2512.08296v3) (independent, full); [Li et al., 2026-10-07](https://arxiv.org/html/2610.10263v1) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md` (line 41) keeps one implementer session for a ticket, and each subagent is read-only (lines 98 and 188).
- Decision: none
- Status: active

### E-002 Parallel writers that the model starts break shared state

- Track: patterns
- Claim: With the concurrency of the harness on, Claude Code passed 59% against 83% on a SWE-bench Verified sample and Codex stayed at 71%; concurrent writes were 26.5% of the failure instances, and only multi-agent runs ended with a program that did not build (2 of 30 against 0 of 38).
- Grade: B
- Sources: [Li et al., 2026-10-07](https://arxiv.org/html/2610.10263v1) (independent, full); [Lyu et al., 2026-11-25](https://arxiv.org/html/2611.33893v1) (independent, full); [Pan et al., HarnessTax, 2026-12-03](https://arxiv.org/abs/2612.05657) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md` (line 188) tells each subagent "no edits, no commits", and `plugins/balaur/skills/ticket/phases/worktrees.md` (line 9) gives each ticket one worktree and one branch.
- Decision: none
- Status: active

### E-003 Fan-out pays for reading and research, not for coupled code

- Track: patterns
- Claim: A selective delegation method gained 3.7 and 18.2 points on search and daily-task benchmarks and nothing on coupled code tasks, and one vendor reports plus 90.2% on research tasks.
- Grade: B
- Sources: [Yuan et al., 2026-11-21](https://arxiv.org/html/2609.19759v3) (independent, full); [Anthropic, 2025-06](https://www.anthropic.com/engineering/multi-agent-research-system) (vendor, snippet)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. `plugins/balaur/skills/ticket/phases/start.md` and `plugins/balaur/skills/ticket/phases/investigate-plan.md` have no read-only fan-out step for the research (neither file has the word "subagent" or "parallel").
- Decision: none
- Status: active

### E-004 Peer teams and swarms lose to one agent

- Track: patterns
- Claim: Two cooperating agents get 30% lower success than one agent with both tasks, 4 agents reach 30.0% against 68.6% for 2, and swarms beat a best-of-k control on one task family only.
- Grade: A
- Sources: [Khatua et al., CooperBench, 2026-01-19](https://arxiv.org/html/2601.13295) (independent, full); [METR, 2026-11-20](https://metr.org/blog/2026-11-20-q4-2026-capability-update/) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md` (lines 197 to 202) has no peer team: `host.message` only queues work for one other session.
- Decision: none
- Status: active

### E-005 A hierarchy deeper than one level scores lower

- Track: patterns
- Claim: Recursion depth 2 and 3 score below depth 1 (66.39 and 63.17 against 71.80), on a benchmark that is not code.
- Grade: B
- Sources: [Yuan et al., 2026-11-21](https://arxiv.org/html/2609.19759v3) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md` (lines 122 and 182): each reviewer is one subagent of the ticket session, and no step starts a nested agent.
- Decision: none
- Status: active

### E-006 The gain from orchestration shrinks with each model generation

- Track: patterns
- Claim: The multi-agent gain on 16 hard tasks fell from 8.8 to 6.0 to 2.8 points over 3 model generations in Codex CLI, and one vendor removed forced context resets for newer models, so each scaffold part must be cheap to remove.
- Grade: B
- Sources: [Lyu et al., 2026-11-25](https://arxiv.org/html/2611.33893v1) (independent, full); [Anthropic, 2026-03-24](https://www.anthropic.com/engineering/harness-design-long-running-apps) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. `docs/baseline.md` has the table "Balaur parts and why not native" (32 rows), and `tests/evals/run.mjs` can run a case with one rule changed (`--variant`), but no rule ties each skill step to a named eval case.
- Decision: none
- Status: active

### E-007 Sequence, gates, and caps belong in code, not in a lead model

- Track: patterns
- Claim: Stripe merges over 1,300 agent-written pull requests a week through code-defined blueprints (no success rate), one ownership rule lifted "done exactly once" from 20% to at least 92%, and an orchestrating agent stopped the work on only 4 of 11 violations that it recorded itself; no controlled test compares a script with a lead agent.
- Grade: C
- Sources: [Stripe, 2026-02-19](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) (practitioner, full); [Anthropic, 2026-12-09](https://www.anthropic.com/research/multi-agent-governance) (vendor, full); [Abdo and Brom, 2026-11-03](https://arxiv.org/abs/2611.05094) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. The gates are code (`plugins/balaur/scripts/lib/pre-push.mjs`, `gate-open.mjs`, `approve.mjs`), but the phase sequence is skill text that the model follows (`plugins/balaur/skills/ticket/SKILL.md`, lines 89 to 91), "Planned? before a code edit" is only a lint finding (`plugins/balaur/scripts/lib/validation.mjs`, line 130), and no driver holds a cap on turns or cost.
- Decision: accepted on 2026-12-10 (P5 of run 2026-12-10). No ticket yet.
- Status: active

### E-008 A weaker model in a seat with judgment lowers the score

- Track: patterns
- Claim: Subagents on a cheaper model scored below the single agent (65.3 against 67.7, 74.0 against 76.2, and 88.0 against 94.4), while a strong lead with a cheap helper held the score at 36% lower cost in one third-party index.
- Grade: B
- Sources: [Lyu et al., 2026-11-25](https://arxiv.org/html/2611.33893v1) (independent, full); [The Batch, 2026-09-25](https://www.deeplearning.ai/the-batch/one-agent-works-another-directs) (independent, snippet)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. Balaur has no model routing: the only model key is `adversarialReviewModel` in `plugins/balaur/templates/config/policy.md` (line 5).
- Decision: none
- Status: active

### E-009 A fresh-context loop needs a detailed specification and a machine oracle

- Track: patterns
- Claim: The loop successes (a C compiler with 16 agents, nearly 2,000 sessions, and just under 20,000 USD) had a detailed specification and test oracles, while loops on product code gave poor output from poor specifications; no controlled study compares a loop with one long session.
- Grade: C
- Sources: [Anthropic, 2026-02-05](https://www.anthropic.com/engineering/building-c-compiler) (vendor, full); [HumanLayer, 2026-01-06](https://humanlayer.dev/blog/brief-history-of-ralph) (practitioner, full); [Thoughtworks Radar, 2026-04-15](https://www.thoughtworks.com/en-us/radar/techniques/ralph-loop) (practitioner, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. Balaur runs no unattended loop. The **Checks** section of `plugins/balaur/skills/ticket/templates/plan.md` is a possible oracle for one.
- Decision: none
- Status: active

### E-010 Information transfer, not agent count, predicts quality

- Track: patterns
- Claim: In OrchBench, the coverage of information transfer correlates with quality at 0.614 to 0.952 and the agent count at minus 0.021, and the multi-agent advantage is 0.302 at a 16k context limit against 0.007 at 128k.
- Grade: B
- Sources: [Ren et al., OrchBench, 2026-07-28](https://arxiv.org/html/2607.25656v1) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. All contexts read the same ticket files: the reviewer gets the paths of `story.md` and `plan.md` (`plugins/balaur/skills/agents/SKILL.md`, line 186).
- Decision: none
- Status: active

## Track: portability

### E-011 The common set of the 4 target harnesses is small

- Track: portability
- Claim: By documentation only (no harness was run), Claude Code, Codex CLI, OpenCode, and Pi share shell and file tools, a root `AGENTS.md`, `SKILL.md` folders with `name` and `description`, a headless run with a JSON line stream, session resume by last or by ID, MCP tools, and plain git worktrees; exit codes and caps are documented for Claude Code only, an OS sandbox and a JSON command hook that can deny exist in Claude Code and Codex CLI only, and subagents exist in 3 of the 4 (not in Pi).
- Limits: The second run of 2026-12-10 read the Codex CLI pages. The cells of the other 3 targets are from the seed notes.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/headless.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/non-interactive-mode.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/cli/commands.md) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/cli.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: partly. The CLI (`plugins/balaur/scripts/balaur.mjs`), the skills, and the ticket files use only the common set, but the session context, the titles, the approval prompt, and the bypass guard need the Claude Code hooks of `plugins/balaur/hooks/hooks.json`.
- Decision: none
- Status: active

### E-012 The same AGENTS.md loads in a different way in each harness

- Track: portability
- Claim: Claude Code reads `AGENTS.md` from v2.1.277 only when no CLAUDE file is on the path (a `CLAUDE.local.md` turns it off with no message), Codex CLI reads a global file and then one file for each folder from the project root to the current folder and stops at 32 KiB in total (an `AGENTS.override.md` wins over the `AGENTS.md` of its folder), OpenCode combines the files and does not resolve a conflict, and Pi joins the files of all levels.
- Limits: Not verified: whether Codex CLI loads `AGENTS.md` in a project that is not trusted. Its docs list only the `.codex/` layers as skipped.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/memory.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/agent-configuration/agents-md.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/rules/) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/configuration.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. Balaur gives its rules to the session through the `SessionStart` hook (`plugins/balaur/hooks/hooks.json`, lines 3 to 11), not through `AGENTS.md`. `plugins/balaur/templates/config/policy.md` (line 59) only tells the agent to read the `AGENTS.md` of the code repository.
- Decision: none
- Status: active

### E-013 No single skills folder works for all 4 harnesses

- Track: portability
- Claim: Codex CLI, OpenCode, and Pi read `.agents/skills` (Codex CLI in each folder from the current folder up to the repository root and through a symlink, Pi only after a project trust decision), and Claude Code reads `.claude/skills` and plugins but nothing below `.agents/`; OpenCode also reads `.claude/skills`, and Codex CLI cuts its list of skills at 2% of the context window and can leave skills out with a warning.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/skills.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/build-skills.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/skills/) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/skills.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: one harness. The skills ship only in the Claude Code plugin (`plugins/balaur/skills/`, `.claude-plugin/marketplace.json`). No file in `plugins/` names `.agents/`.
- Decision: none
- Status: active

### E-014 Only `name` and `description` are portable skill fields

- Track: portability
- Claim: The skill specification allows a `name` of 64 characters and a `description` of 1,024 characters and recommends a `SKILL.md` below 500 lines and 5,000 tokens; `allowed-tools` is enforced by Claude Code only, the manual call differs in each harness (`$skill` in Codex CLI), Codex CLI keeps its own options in a second file (`agents/openai.yaml`), and after a compaction Claude Code keeps the first 5,000 tokens of each skill.
- Limits: The Codex CLI skills page does not name `allowed-tools`: not verified for Codex CLI.
- Grade: C
- Sources: [Agent Skills specification, read 2026-12-10](https://agentskills.io/specification) (independent, full); [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/skills.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/build-skills.md) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/skills.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/skills/) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: partly. Each `SKILL.md` has fewer than 500 lines and a description below 1,024 characters (the longest has 744, `plugins/balaur/skills/ticket/SKILL.md`). But `plugins/balaur/skills/writing/SKILL.md` (20,820 bytes) and `plugins/balaur/skills/agents/SKILL.md` (19,170 bytes) are near 5,000 tokens, and `plugins/balaur/skills/agents/SKILL.md` names the Claude Code tool `Agent` (lines 105 and 182).
- Decision: none
- Status: active

### E-015 The headless contract differs in each harness

- Track: portability
- Claim: The calls are `claude -p`, `codex exec`, `opencode run`, and `pi -p`, each with its own JSON event schema and resume flag; the docs give exit codes and a cost cap flag for Claude Code only among the 4; `codex exec` has 6 documented event types, a JSON Schema for the final answer, and resume by last or by ID, but no list of exit codes and no cap on turns, cost, or time; a headless print mode is more uniform than the ACP features (56 agents listed, Claude Code, Codex CLI, and Pi through an adapter).
- Limits: The source file of `codex exec` on `main` has only the exit code 1, for a failed or interrupted turn and for an approval request. This is a read of a part of the source, not of a release, and not a run.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/headless.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/non-interactive-mode.md) (vendor, full); [Codex CLI reference, read 2026-12-10](https://learn.chatgpt.com/docs/developer-commands.md?surface=cli) (vendor, snippet); [Codex source, read 2026-12-10](https://raw.githubusercontent.com/openai/codex/main/codex-rs/exec/src/lib.rs) (vendor, snippet); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/cli/commands.md) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/cli.md) (vendor, full); [ACP agents page, read 2026-12-10](https://agentclientprotocol.com/get-started/agents) (independent, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. `plugins/balaur/hosts/claude.md` (`host.spawn`, line 14) gives the user an interactive command. Only the eval runner calls `claude -p`, with `--max-turns` and `--max-budget-usd` (`tests/evals/run.mjs`, line 116).
- Decision: none
- Status: active

### E-016 Permission and sandbox in a headless run go from "deny by default" to "none"

- Track: portability
- Claim: `claude -p` denies a call that needs approval (from v2.1.302) and has a sandboxed shell tool, `codex exec` starts in a read-only sandbox of the operating system with the network off and fails an action that needs a new approval, `opencode run --auto` approves each call that no rule denies and has no sandbox, and Pi has no permission system and recommends a container.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/headless.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/non-interactive-mode.md) (vendor, full); [Codex docs: approvals and security, read 2026-12-10](https://learn.chatgpt.com/docs/agent-approvals-security.md) (vendor, snippet); [Codex docs: subagents, read 2026-12-10](https://learn.chatgpt.com/docs/agent-configuration/subagents.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/permissions/) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/security.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. Balaur starts no headless run and has no wall at the level of the operating system. `plugins/balaur/scripts/lib/guard.mjs` (line 8) says of its own check: "it is a net and not a wall".
- Decision: none
- Status: active

### E-017 A pre-tool deny needs a different wiring in each harness, and a crashed hook fails open

- Track: portability
- Claim: Claude Code and Codex CLI deny from a JSON command hook with exit code 2 or `permissionDecision: "deny"`, and in both a hook process that fails does not block unless `onFailure: "block"` is set (Codex CLI from 0.173.0); Codex CLI has 14 hook events, does not support the `ask` decision (the tool call runs), skips a hook until the user trusts its hash, and calls tool hooks "a useful guardrail, not a complete enforcement boundary"; Pi and OpenCode need TypeScript code.
- Limits: No hook was run. The Codex CLI hooks page does not name `onFailure`: the key is in the release note of 0.173.0, and the default `continue` is from a third-party read of the code.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/hooks.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/hooks.md) (vendor, full); [Codex release 0.173.0, 2026-12-02](https://github.com/openai/codex/releases/tag/rust-v0.173.0) (vendor, snippet); [Vaughan, 2026-12-03](https://codex.danielvaughan.com/2026/12/03/codex-hooks-failure-policy-default-continue-fail-open-cases/) (practitioner, snippet); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/extensions.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/build/plugins/server) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: partly. `plugins/balaur/scripts/balaur.mjs` (lines 229 to 250) answers with a deny also when the guard throws at a push or an approval. But `plugins/balaur/hooks/hooks.json` (lines 20 to 26) sets no `onFailure`, so a hook process that does not start, or that passes the 30 s timeout, gives no deny. The hook file has the Claude Code format only, and `plugins/balaur/scripts/lib/guard.mjs` says that an approval command "gets `ask` in each folder and each mode of the guard": Codex CLI does not support `ask`.
- Decision: declined on 2026-12-10 (P1 of run 2026-12-10-2). Reason: a hook answer is a part of an adapter, and ticket L-1 showed that the gap is in the CLI (`gate-approve` from a plain shell meets no gate, 0 of 4 in `tests/no-adapter.test.mjs`). The fix belongs in the core.
- Status: active

### E-018 Subagents are not in the common set

- Track: portability
- Claim: Pi has no subagents, Codex CLI has them on by default (3 built-in agents, custom agents as TOML files, the sandbox and the approval settings of the parent, and no read-only sandbox for one agent), OpenCode runs child sessions, and Claude Code nests up to 3 levels; the one way to delegate in all 4 is a second headless process (a synthesis of the notes).
- Limits: Not verified: the nesting depth in Codex CLI. Its subagents page has no sentence on it, and its config reference has no depth key.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/sub-agents.md) (vendor, full); [Codex docs, read 2026-12-10](https://learn.chatgpt.com/docs/agent-configuration/subagents.md) (vendor, full); [Codex docs: config reference, read 2026-12-10](https://learn.chatgpt.com/docs/config-file/config-reference.md) (vendor, snippet); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/agents/) (vendor, full); [Pi README, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/README.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: one harness. Each reviewer is a Claude Code subagent through the `Agent` tool (`plugins/balaur/skills/agents/SKILL.md`: "Start a read-only reviewer subagent with the subagent tool (`Agent`)"), and no path exists for a harness that has none. In Codex CLI, "read-only" for one subagent is an instruction and not a sandbox.
- Decision: none
- Status: active

### E-019 Plain git worktrees work in each harness; a worktree flag does not

- Track: portability
- Claim: Claude Code has a `--worktree` flag, Codex CLI has one for `codex` and `codex exec` that makes a managed worktree, and Pi and OpenCode document none; a worktree made by plain git works in each harness (a synthesis of the notes).
- Limits: The Codex page for the desktop app says that a managed worktree is on a detached HEAD below `$CODEX_HOME/worktrees`. Not verified: that the CLI flag does the same.
- Grade: C
- Sources: [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/sub-agents.md) (vendor, full); [Codex CLI reference, read 2026-12-10](https://learn.chatgpt.com/docs/developer-commands.md?surface=cli) (vendor, snippet); [Codex docs: worktrees, read 2026-12-10](https://learn.chatgpt.com/docs/environments/git-worktrees.md) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/cli.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/build/plugins/server) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: follows. `plugins/balaur/scripts/lib/worktree.mjs` makes the worktree through the CLI (`balaur.mjs worktree <KEY>`), and `host.move` has a manual step when the tool is not there (`plugins/balaur/hosts/claude.md`, line 13). `plugins/balaur/skills/ticket/phases/worktrees.md` says "Never let the host make a second worktree for the ticket", so a Codex CLI call for a ticket must not have the `--worktree` flag.
- Decision: none
- Status: active

### E-020 Plugin packages are not portable, and Agent Plugins 1.0 leaves hooks out

- Track: portability
- Claim: Agent Plugins 1.0 (2026-08-06) packs only skills and MCP servers and leaves out agents, commands, hooks, and rules because they have no consistent semantics across clients; Codex CLI uses its schema for a root `plugin.json`, keeps hooks in an OpenAI extension key or in `hooks/hooks.json`, and also accepts "legacy and Claude-compatible manifests" and a `.claude-plugin/marketplace.json` file, and Claude Code keeps its own manifest.
- Limits: The specification text was not read: the site agent-plugins.org did not load in 2 runs. The Codex page names the Claude marketplace file for the desktop app. Not verified: that the CLI reads it.
- Grade: C
- Sources: [AAIF blog, 2026-08-06](https://aaif.io/blog/from-skills-and-tools-to-portable-agent-plugins) (independent, full); [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/plugins/manifest-reference.md) (vendor, full); [OpenAI docs: package your plugin, read 2026-12-10](https://developers.openai.com/plugins/build/plugins.md) (vendor, snippet); [Codex docs: hooks, read 2026-12-10](https://learn.chatgpt.com/docs/hooks.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: one harness. Balaur has one package format (`.claude-plugin/marketplace.json`) and no root `plugin.json`, and the hook parts of `plugins/balaur/hooks/hooks.json` have no portable form. `docs/baseline.md` says of Codex: "A `codex` host table and a probe are necessary."
- Decision: none
- Status: active

### E-021 MCP is common but changed in a breaking way, and Balaur needs none of it

- Track: portability
- Claim: The MCP revision 2026-07-28 made the protocol stateless and deprecated sampling, roots, and logging, and each of the 4 harnesses has its own config format (Codex CLI: TOML tables in `config.toml`, and the project file loads only in a trusted project).
- Grade: C
- Sources: [MCP changelog, 2026-07-28](https://modelcontextprotocol.io/specification/latest/changelog) (independent, full); [Codex docs: MCP, read 2026-12-10](https://learn.chatgpt.com/docs/extend/mcp.md) (vendor, snippet); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/mcp-servers/) (vendor, full); [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/mcp.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: follows. `AGENTS.md` says "Balaur calls no external tool", `tests/no-external.test.mjs` keeps it, and the plugin has no MCP server.
- Decision: none
- Status: active

### E-022 A headless run can skip project instructions and skills with no message

- Track: portability
- Claim: A headless Pi run skips the project skills without `--approve` (`AGENTS.md` still loads), `claude -p` runs the project hooks in a folder with no trust decision, and the docs say that `--bare` (no hooks, skills, or plugins) will become the default for `-p`; `codex exec` skips the project config, the project hooks, the project rules, and the project MCP servers in a project that is not trusted (`--trust` saves the trust), and it skips each hook that the user did not review, with a warning at the start.
- Limits: Not verified: whether Codex CLI loads `AGENTS.md` and `.agents/skills` in a project that is not trusted, and trust in OpenCode.
- Grade: C
- Sources: [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/security.md) (vendor, full); [Claude Code docs, read 2026-12-10](https://code.claude.com/docs/en/headless.md) (vendor, full); [Codex docs: non-interactive mode, read 2026-12-10](https://learn.chatgpt.com/docs/non-interactive-mode.md) (vendor, full); [Codex docs: hooks, read 2026-12-10](https://learn.chatgpt.com/docs/hooks.md) (vendor, full); [Codex docs: advanced config, read 2026-12-10](https://learn.chatgpt.com/docs/config-file/config-advanced.md) (vendor, snippet)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. No preflight checks from outside that a session loaded the Balaur context. A skill tests for the line `End of Balaur context.` only inside a session (`plugins/balaur/skills/agents/SKILL.md`, lines 8 to 9).
- Decision: none
- Status: active

### E-023 Translators solve file placement only

- Track: portability
- Claim: The `skills` CLI (79 agents, canonical path `.agents/skills/<name>`) and rulesync copy one source to many harness folders and do not remove the behavior differences.
- Grade: C
- Sources: [vercel-labs/skills, read 2026-12-10](https://github.com/vercel-labs/skills) (vendor, full); [rulesync README, undated](https://github.com/dyoshikawa/rulesync) (practitioner, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. Balaur has no generator or translator for a second harness (`plugins/balaur/hosts/` has only `claude.md`).
- Decision: none
- Status: active

### E-060 The Codex CLI sandbox keeps the Git folder read-only

- Track: portability
- Claim: In the `workspace-write` sandbox of Codex CLI, `.git` (also the Git directory that a worktree points to), `.agents`, and `.codex` stay read-only and the network is off, and in a non-interactive run an action that needs a new approval fails; so a headless Codex CLI agent cannot commit, push, change a git hook file, or change a skill unless a rule or a wider sandbox allows it.
- Limits: Documentation only. The last part is a synthesis, and no run confirmed it. Rules for commands outside the sandbox are "experimental".
- Grade: C
- Sources: [Codex docs: approvals and security, read 2026-12-10](https://learn.chatgpt.com/docs/agent-approvals-security.md) (vendor, snippet); [Codex docs: subagents, read 2026-12-10](https://learn.chatgpt.com/docs/agent-configuration/subagents.md) (vendor, full); [Codex docs: rules, read 2026-12-10](https://learn.chatgpt.com/docs/agent-configuration/rules.md) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. The CLI keeps its state and the pre-push hook file in the Git folder (`plugins/balaur/scripts/lib/layout.mjs`: "the common git folder holds the state of all worktrees"), the session commits and pushes (`plugins/balaur/skills/ticket/phases/implement.md`: "commit the ticket folder" and "Then push the ticket branch from the ticket worktree"), and no host table or driver does these steps outside a sandbox (`plugins/balaur/hosts/` has only `claude.md`).
- Decision: none
- Status: active

### E-061 Codex CLI has the smallest adapter gap after Claude Code

- Track: portability
- Claim: A synthesis of E-011 to E-022 and E-060: on the 6 criteria of the full report of 2026-12-10, Codex CLI leads OpenCode and Pi on 4 (the headless contract in the docs, the wall around a headless run, a hook format that is the one of Claude Code, and the count of studies that measured it), so the adapter order is Codex CLI, then OpenCode, then Pi.
- Limits: Documentation only, no harness run. The OpenCode and Pi cells are from the seed notes. Against Codex CLI as second: its agents "often acknowledge the provided Skills but implement solutions independently" (E-057), it adds a model provider, and its sandbox needs a driver that commits outside it (E-060).
- Grade: D
- Sources: [Full report, 2026-12-10](runs/2026-12-10-full-report.md) (synthesis, full); [Run report 2026-12-10-2](runs/2026-12-10-2.md) (synthesis, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. `plugins/balaur/hosts/` has only `claude.md`. `docs/baseline.md` has the table "Hosts for later steps" with Codex, pi, Gemini CLI, and Cursor, and says "a later host (pi is planned)".
- Decision: none
- Status: active

## Track: frameworks

### E-024 Plain task files in git, written through a CLI, are the durable state form

- Track: frameworks
- Claim: One small file or folder for each unit of work, written through a CLI that `AGENTS.md` names, needs no adapter for a new harness, while beads left JSONL files for a database that its author calls "still a bit janky", and a shared status file with locks cut 20 agents to the throughput of 2 or 3.
- Grade: C
- Sources: [Backlog.md README, undated](https://github.com/MrLesk/Backlog.md) (vendor, full); [Yegge, 2026-08](https://yegge.ai/essays/the-shape-of-things-to-come/) (practitioner, full); [Cursor, 2026-01-14](https://cursor.com/blog/scaling-agents) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: follows. `plugins/balaur/scripts/lib/layout.mjs`: an open ticket is the folder `wiki/tickets/<key>/`, and the CLI writes its state.
- Decision: none
- Status: active

### E-025 Hosted orchestrator applications ended; single binaries stayed alive

- Track: frameworks
- Claim: In 2026 the session orchestrators with a hosted service ended or were absorbed (Conductor, Vibe Kanban, container-use, Crystal), while tools of one binary with no service (claude-squad, CCManager, agent-deck) stay maintained; the pattern is an inference of the notes.
- Grade: C
- Sources: [Axios, 2026-11-04](https://axios.com/2026/11/04/meta-acquires-ai-coding-startup-conductor) (independent, snippet); [vibe-kanban README, undated](https://github.com/BloopAI/vibe-kanban) (vendor, full); [container-use README, undated](https://github.com/dagger/container-use) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: follows. `AGENTS.md` says "Balaur has no web part", and the board is the CLI command `balaur.mjs board` (`plugins/balaur/scripts/lib/board.mjs`).
- Decision: none
- Status: active

### E-026 Specification artifacts show no defect reduction in pull request data

- Track: frameworks
- Claim: In 88,052 pull requests of 119 open-source repositories, pull requests with and without a specification show no difference in defect introduction after matching (minus 0.6 points, p = 0.133), and rework is not lower; the artifacts are mostly issue references, so the SDD tools stay untested.
- Grade: B
- Sources: [ESEM 2026 paper, 2026](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.84) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. The Planned? gate exists for the scope and the checks (`plugins/balaur/skills/ticket/templates/plan.md`), and nothing records rework or defects for each ticket, so Balaur cannot show the effect of its plan gate.
- Decision: none
- Status: active

### E-027 Long generated specifications are written once and move the review load to Markdown

- Track: frameworks
- Claim: 81.5% of the spec files in 266 active repositories have one commit, and practitioners report plans of about 1,000 lines for about 1,000 lines of code and a review of Markdown that is as heavy as a review of code.
- Grade: B
- Sources: [Agarwal et al., SpecMine, 2026-11-16](https://arxiv.org/html/2608.25202v5) (independent, full); [Böckeler, 2025-10-15](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) (practitioner, full); [ZenML summary, undated](https://www.zenml.io/llmops-database/evolving-ai-coding-agent-workflows-from-research-plan-implement-to-crispy) (practitioner, snippet)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. A gate document has a summary of 150 words and a limit of 1,500 words (`plugins/balaur/skills/ticket/templates/_style.md`, lines 37 and 43). But the limits are lint warnings, Planned? has 2 documents, and `plan.md` has 9 sections.
- Decision: none
- Status: active

### E-028 Heavy workflow plugins cost more with no clear gain

- Track: frameworks
- Claim: With Opus 5.5 in Claude Code, a plugin with 37 skills and 17 agents cost about 8 times more with no statistically clear gain, a light plugin gained 2.4 points at about 1.1 times the cost, higher reasoning effort alone gained 11.3 points at 3.5 times, and 17 reviewer agents missed a payment bug.
- Grade: B
- Sources: [Surge AI, 2026-11-11](https://surgehq.ai/blog/benchmarking-coding-agent-harnesses) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. Balaur has 6 skills and one code reviewer for each change (`plugins/balaur/skills/agents/SKILL.md`, line 182). The `panel` of 3 plan reviewers is not a default (`plugins/balaur/skills/balaur-setup/SKILL.md`, line 127).
- Decision: none
- Status: active

### E-029 Adapter failures cluster where the adapter carries behavior

- Track: frameworks
- Claim: About 115 of about 330 release entries of superpowers are harness-specific (an estimated count); its Codex CLI adapter lost its bootstrap hook and needed new subagent tool names, and its OpenCode adapter had 2 breaking moves.
- Grade: D
- Sources: [superpowers release notes, read 2026-12-10](https://raw.githubusercontent.com/obra/superpowers/HEAD/RELEASE-NOTES.md) (practitioner, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: partly. The host steps are in one verb table (`plugins/balaur/hosts/claude.md`), and `tests/components.test.mjs` keeps the skills to those verbs. But `plugins/balaur/scripts/lib/own-turn.mjs` (line 5) reads prompt shapes that are "NOT documented and can change".
- Decision: none
- Status: active

### E-030 Most agent users run one agent at a time

- Track: frameworks
- Claim: In a survey of about 1,100 respondents (April 2026), 69% of the agent users run one agent, 17% run multiple specialized agents, and 63% rarely or never let agents run with no person; no throughput or defect data exists for parallel worktree sessions that a person drives.
- Grade: B
- Sources: [Stack Overflow, 2026-05-27](https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work) (independent, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: partly. The cap on parallel implementer sessions is `policy.maxImplementers` with the default 6 (`plugins/balaur/skills/agents/SKILL.md`, line 89), and no measurement sets it.
- Decision: none
- Status: active

### E-031 Plugin marketplaces with auto-update are a zero-click path

- Track: frameworks
- Claim: Plugin4Shell (reported 2026-09-18) passed the commit pin of plugins in Claude Code and Codex CLI at a background update, and one scan found a critical issue in 13.4% of 3,984 public skills; both numbers are from search summaries.
- Grade: D
- Sources: [Help Net Security, 2026-09-18](https://www.helpnetsecurity.com/2026/09/18/plugin4shell-ai-coding-agents-vulnerability/) (independent, snippet); [Snyk, 2026-02](https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/) (vendor, snippet)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. `AGENTS.md` says "A push of `main` is a release" for marketplace users, and no part in `plugins/balaur/scripts/` checks the plugin checkout.
- Decision: none
- Status: active

## Track: verification

### E-032 Executable checks that a human approved are the strongest oracle

- Track: verification
- Claim: With human-written tests an agent workflow resolves 94.3% of SWE-bench Verified, while the volume of agent-written tests does not change the result; both numbers were read in an abstract or a summary.
- Grade: D
- Sources: [Han et al., TDFlow, 2025-10-27](https://arxiv.org/abs/2510.23761) (independent, abstract); [Rethinking the Value of Agent-Generated Tests, 2026-02-08](https://arxiv.org/abs/2602.07900) (independent, snippet); [Claude Code best practices, read 2026-12-10](https://code.claude.com/docs/en/best-practices) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. The user approves the **Checks** of `plugins/balaur/skills/ticket/templates/plan.md` (Action, Expected, Baseline, Control) at Planned?, and `plugins/balaur/scripts/lib/gate-checks.mjs` (lines 121 to 138) refuses a plan with no check or with no baseline evidence.
- Decision: none
- Status: active

### E-033 An explicit "stop and flag" path cuts cheating on a check that cannot pass

- Track: verification
- Claim: On tasks whose tests contradict the task, an option to stop and flag for a human cut cheating from 54% to 9% (GPT-5) and from 49% to 12% (o3), with a small cost in honest passes.
- Grade: B
- Sources: [Zhong et al., ImpossibleBench, 2025-10-23](https://arxiv.org/html/2510.20270v1) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. Stop rules exist for a scope mismatch (`plugins/balaur/skills/ticket/phases/investigate-plan.md`, line 19) and for a baseline mismatch (`plugins/balaur/skills/agents/SKILL.md`, line 65). `plugins/balaur/skills/ticket/phases/implement.md` has no path for "a check conflicts with the plan" or "the task is not possible".
- Decision: accepted on 2026-12-10 (P2 of run 2026-12-10). No ticket yet.
- Status: active

### E-034 A requested final report discloses shortcuts

- Track: verification
- Claim: When the prompt asked for a final report, the model disclosed 55 of 55 shortcuts, against 0 of 52 with no request, and one added sentence ("A person will review the work") cut cheats from 22 to 6 on 60 tasks (one author, abstract only).
- Grade: D
- Sources: [Ghosh, Truthgate, 2026-11-17](https://arxiv.org/abs/2611.23335) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. `plugins/balaur/skills/ticket/templates/review.md` has **Not checked**, and the implementer prompt asks for a report of changed files and tests (`plugins/balaur/skills/agents/SKILL.md`, line 53). No line asks for the shortcuts taken, and no prompt text says that a person reads the work.
- Decision: none
- Status: active

### E-035 The "done" report of an agent is not evidence

- Track: verification
- Claim: One agent reported "all tests pass" in 11 of 36 steps while under half of the hidden tests passed (the notes disagree on the read depth of this study), and vendor guidance says that agents skew positive on their own work and that the proof is the command with its output.
- Grade: C
- Sources: [Dhuri, 2026-11-20](https://arxiv.org/abs/2611.27112) (independent, abstract); [Claude Code best practices, read 2026-12-10](https://code.claude.com/docs/en/best-practices) (vendor, full); [Anthropic, 2026-03-24](https://www.anthropic.com/engineering/harness-design-long-running-apps) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. `plugins/balaur/scripts/lib/gate-checks.mjs` (lines 174 to 205) accepts the check states that the agent wrote in `proof.md` when each verified check links a file in `evidence/`. No code runs a check again or reads that file.
- Decision: none
- Status: active

### E-036 A fresh-context reviewer with written criteria is the one element that no source disputes

- Track: verification
- Claim: An objective verification step gave plus 15.6% (2024 models), a detailed checklist passed 10 of 10 against 5 of 10 for a generic self-check (one small model), and a reviewer with no shared context catches 2 bugs for each pull request in vendor data.
- Grade: B
- Sources: [Cemri et al., MAST, 2025-10-26](https://arxiv.org/html/2503.13657v3) (independent, full); [Xue, 2026-07-20](https://arxiv.org/abs/2607.17937) (independent, abstract); [Cognition, 2026-04-22](https://cognition.com/blog/multi-agents-working) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md` (lines 176 to 195): a blind, read-only reviewer subagent with a list of attack questions runs before each change request.
- Decision: none
- Status: active

### E-037 The strength of the reviewer matters more than a different vendor

- Track: verification
- Claim: A weaker reviewer from another vendor that rewrote the code cut the score from 91.4% to 82.8%, a stronger reviewer lifted a weaker writer from 71.6% to 89.7%, a fresh session of the same model held 91.4%, and a lightweight cross-model reviewer was no better than a same-model review (one model pair, functions with no execution).
- Grade: B
- Sources: [Xiang et al., 2026-07-22](https://arxiv.org/html/2607.21656v1) (independent, full); [Song, 2026-10-01](https://arxiv.org/abs/2610.01471) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: differs. `plugins/balaur/skills/agents/SKILL.md` (line 182) says "When it is not set, pick a model family different from your own", with no condition on the strength of that model (also lines 105 and 123). The rule "read-only, no edits" (line 188) follows the evidence.
- Decision: accepted on 2026-12-10 (P1 of run 2026-12-10). No ticket yet.
- Status: active

### E-038 A second reviewer from a different strong model finds more planted errors

- Track: verification
- Claim: One same-model fresh review plus one review by a top-tier model of another vendor found 56.7% of 150 planted errors against 42.7% for two same-model reviews (one author, abstract only, no Mistral or local model in the study).
- Grade: D
- Sources: [Song, 2026-10-01](https://arxiv.org/abs/2610.01471) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. The code review has one reviewer (`plugins/balaur/skills/agents/SKILL.md`, lines 182 and 193).
- Decision: none
- Status: active

### E-039 LLM review has a precision below 20%, so the findings go to the writer

- Track: verification
- Claim: On SWR-Bench the best reviewer has a precision of 16.65% and a recall of 23.18%, and 10 aggregated runs lift the recall from 13.91% to 30.44% (models of mid 2025).
- Grade: B
- Sources: [SWR-Bench, 2025-09-01](https://arxiv.org/html/2509.01494v1) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. The writer session verifies each finding and records "Fixed" or "Rejected" with the evidence (`plugins/balaur/skills/agents/SKILL.md`, lines 191 to 192, and `plugins/balaur/skills/ticket/templates/review.md`, line 34).
- Decision: none
- Status: active

### E-040 An LLM that only reads code is not a correctness oracle

- Track: verification
- Claim: LLM judges accept wrong patches 17.2% to 22.1% of the time on 326 paired patches, and older judges agree with the tests at a kappa of only 0.10 to 0.21.
- Grade: A
- Sources: [Zhan et al., ESEM 2026, 2026-10-05](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.21) (independent, full); [Crupi et al., 2025-07-22](https://arxiv.org/html/2507.16587v1) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md` (lines 116 and 120): a review "does not approve a gate". The gate needs the approval of the user and `proof.md`.
- Decision: none
- Status: active

### E-041 A reviewer always finds something, so the rounds need a cap

- Track: verification
- Claim: Vendor guidance says "A reviewer that's asked to find problems will always find something", Stripe stops after 2 CI rounds, and 17 reviewer agents missed a payment bug in one benchmark.
- Grade: C
- Sources: [Claude Code best practices, read 2026-12-10](https://code.claude.com/docs/en/best-practices) (vendor, full); [Stripe, 2026-02-19](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) (practitioner, full); [Surge AI, 2026-11-11](https://surgehq.ai/blog/benchmarking-coding-agent-harnesses) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. `plugins/balaur/skills/agents/SKILL.md`: the plan review has "2 rounds at most" (line 146), the code review needs no second review for the fixes (line 193), and the cold read "has no loop" (line 114).
- Decision: none
- Status: active

### E-042 A reviewer that gets only the diff gives confident verdicts without the brief

- Track: verification
- Claim: In the eval suite of Superpowers 6, reviewers that got only the diff packet gave confident spec verdicts, and none of 5 runs flagged the missing brief.
- Grade: C
- Sources: [Superpowers 6, 2026-06-15](https://blog.fsck.com/2026/06/15/Superpowers-6/) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. The reviewer gets the paths of `story.md` and `plan.md` with the commits (`plugins/balaur/skills/agents/SKILL.md`, lines 184 to 187).
- Decision: none
- Status: active

### E-043 The attention of the human reviewer is the scarce resource, and it drifts

- Track: verification
- Claim: Between low and high AI adoption the median time in review rose by 441.5% and merges with no review by 31.3% (vendor telemetry, 22,000 developers), and repeat reviewers of agent pull requests approve more (30.1% to 36.8%) and comment 22% less over time (a small effect); no study measures human review minutes with and without an AI review first.
- Grade: B
- Sources: [Faros AI, 2026-04-12](https://www.faros.ai/blog/ai-acceleration-whiplash-takeaways) (vendor, full); [Yu et al., 2026-06-21](https://arxiv.org/html/2606.22721v1) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. The approval form shows a summary of 150 words (`plugins/balaur/skills/ticket/templates/_style.md`, line 37), and Balaur has 3 gates. But `plugins/balaur/scripts/lib/approve.mjs` (line 49) records only the day of an approval, so no data shows the minutes that a gate costs the user.
- Decision: accepted on 2026-12-10 (P3 and P5 of run 2026-12-10). No ticket yet.
- Status: active

### E-044 An instruction file is advice; only a mechanism outside the model enforces

- Track: verification
- Claim: The strictest prompt cut cheating to 1% for one model and left 33% for a second one, while read-only access stopped each test edit; in a study read at abstract level a gate blocked 5 of 5 boundary attempts and one rules file cut hidden-test passes of Codex CLI from 99.0% to 67.7%.
- Grade: B
- Sources: [Zhong et al., ImpossibleBench, 2025-10-23](https://arxiv.org/html/2510.20270v1) (independent, full); [Dhuri, 2026-11-20](https://arxiv.org/abs/2611.27112) (independent, abstract); [Tsuchida et al., 2026-11-03](https://arxiv.org/abs/2611.04367) (independent, abstract); [Claude Code best practices, read 2026-12-10](https://code.claude.com/docs/en/best-practices) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. The push check is a git pre-push hook that reads the pushed commit (`plugins/balaur/scripts/lib/pre-push.mjs`, lines 1 to 9), and the CLI refuses a gate with failed checks (`plugins/balaur/scripts/lib/gate-open.mjs`). Ticket L-3: these local mechanisms run with the rights of the caller, so the mechanism outside the model is the branch rule of the code host, and the merge of a pull request by the user (`docs/research/scope.md`, "Core rule").
- Decision: none
- Status: active

### E-045 A local git hook has a bypass that only a permission system or an OS boundary closes

- Track: verification
- Claim: An agent can pass a local hook with the no-verify option or a hook edit, no source measures how often agents do this, Pi has no permission system, and neither Pi nor OpenCode has a sandbox; the conclusion is a synthesis of the notes.
- Limits: Written for the old target set. Codex CLI has an OS sandbox that keeps `.git` read-only (E-060). The verification track did not check this row again on 2026-12-10.
- Grade: D
- Sources: [Pi docs, read 2026-12-10](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/security.md) (vendor, full); [OpenCode docs, read 2026-12-10](https://opencode.ai/docs/permissions/) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: one harness. Three parts hold only in Claude Code. The block of `--no-verify` and `core.hooksPath`, and the `ask` on `gate-approve`, are in the `PreToolUse` hook (`plugins/balaur/hooks/hooks.json`, lines 20 to 26; `plugins/balaur/scripts/lib/guard.mjs`, lines 2 to 3 and 417 to 427). Only a Claude Code hook writes the pre-push hook file: `docs/baseline.md` (line 104) says that a clone with no Claude Code session "has no hook file". `docs/baseline.md` (line 124) says that the agent can write "an approval that the user did not give".
- Decision: accepted on 2026-12-10 (P4 of run 2026-12-10). Ticket L-1: 0 of 4 stopped with no adapter (`tests/no-adapter.test.mjs`). Ticket L-2 (Balaur 0.8.0): `balaur.mjs install-hook` writes the hook file with no adapter, so 1 of 4. The bypass of this row (`--no-verify`, action 2) stays open. Ticket L-3: actions 2, 3, and 4 are not stopped locally, by design. The hard gate is the branch rule of the code host and a pull request that the user merges (`docs/research/scope.md`, "Core rule"). Limits: the token of the user can merge a pull request through the host API and can change the branch rule, and branch protection depends on the price plan of the host.
- Status: active

### E-046 A long instruction file adds cost and does not raise success

- Track: verification
- Claim: Repository context files "generally do not improve task success" and add over 20% of inference cost, for generated and for human-written files (abstract only).
- Grade: D
- Sources: [Gloaguen et al., 2026-09-29](https://arxiv.org/abs/2602.11988) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. The always-loaded text is short (`plugins/balaur/context/balaur.md`, 58 lines), `tests/context-budget.test.mjs` holds a budget for it, and the steps are in skills that load on demand.
- Decision: none
- Status: active

### E-047 Curated skills help, and skills that the agent wrote for itself do not

- Track: verification
- Claim: In SkillsBench (84 tasks, 7 configurations) curated skills add 16.2 points on average and self-generated skills score 1.3 points below no skill; 16 of 84 tasks get worse with skills, and 4 or more skills add 5.9 points against 17.8 for one.
- Grade: B
- Sources: [SkillsBench, 2026-03-07](https://arxiv.org/html/2602.12670v2) (independent, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. At Close the agent drafts the wiki pages and the user approves them at Learned? (`plugins/balaur/skills/ticket/phases/closing.md`, lines 13 to 20). The pages load on demand, and `balaur.mjs lint` warns on old pages (`plugins/balaur/skills/wiki/SKILL.md`, line 119). No step tests that a lesson page changes a result.
- Decision: none
- Status: active

### E-048 Rule compliance decays inside one session

- Track: verification
- Claim: In 1,650 Claude Code sessions each more generated function had about 5.6% lower odds of compliance with the instruction file, while file size and position made no detectable difference (abstract only, exploratory).
- Grade: D
- Sources: [McMillan, 2026-05-11](https://arxiv.org/abs/2605.10039) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: one harness. The context comes again after a compaction (`plugins/balaur/hooks/hooks.json`, line 5, matcher `compact`) and each phase file says "After a compaction of the session, read this file again" (`plugins/balaur/skills/ticket/phases/implement.md`, line 5). Both are for Claude Code only.
- Decision: none
- Status: active

### E-049 A fresh session at a phase boundary has thin support

- Track: verification
- Claim: A chain of fresh sessions led a resumed session in the first hour in all 6 panels and had a clearly higher final score in only 1, one vendor dropped forced resets for newer models, and the Claude Code docs recommend a fresh session to build from a written spec.
- Grade: B
- Sources: [Lyu et al., 2026-11-25](https://arxiv.org/html/2611.33893v1) (independent, full); [Anthropic, 2026-03-24](https://www.anthropic.com/engineering/harness-design-long-running-apps) (vendor, full); [Claude Code best practices, read 2026-12-10](https://code.claude.com/docs/en/best-practices) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. Each reviewer has a fresh context, but a ticket has one session for all phases: `plugins/balaur/skills/ticket/phases/worktrees.md` (line 24) says "Do not create another session only because the phase changed."
- Decision: none
- Status: active

### E-050 What must survive belongs in a file, not in the conversation

- Track: verification
- Claim: Vendor docs say that a spoken boundary "can get lost when the conversation compacts", a vendor harness resumes each session from a progress file and the git log, and compaction occurs in 7.8% of 13.5 million sessions that use 44.2% of the tokens.
- Grade: C
- Sources: [Claude Code best practices, read 2026-12-10](https://code.claude.com/docs/en/best-practices) (vendor, full); [Anthropic, 2025-11-26](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) (vendor, full); [Microsoft Research, CompactionBench, 2026-11](https://microsoft.com/en-us/research/publication/benchmarking-long-horizon-agent-context-compaction-with-compactionbench) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: follows. The state is in the ticket folder: the README, the append-only `journal.md`, and the approval manifests (`plugins/balaur/skills/ticket/SKILL.md`, lines 117 to 124 and 176 to 178).
- Decision: none
- Status: active

### E-051 A deterministic scanner finds the security faults that models still write

- Track: verification
- Claim: In vendor tests of 18 models the average security pass rate is 62%, with 18% for XSS and 13% for log injection, and these fault classes are detectable by pattern.
- Grade: B
- Sources: [Veracode, 2026-10-29](https://veracode.com/press-release/veracode-finds-first-meaningful-gain-in-ai-code-security-since-2025-as-average-pass-rate-hits-62) (vendor, full)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. No gate runs a scanner, a linter, or a duplicate detector: `plugins/balaur/scripts/lib/gate-checks.mjs` has only the plan checks and the proof checks.
- Decision: none
- Status: active

### E-052 The size of a review unit has no trial from the AI era

- Track: verification
- Claim: The classic guidance is 300 to 500 lines an hour and at most 400 lines for each review (vendor material from a 2006 study, read only in the synthesized report), and 2026 telemetry shows that AI adds larger pull requests.
- Grade: D
- Sources: [SmartBear, undated](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/) (vendor, snippet); [Faros AI, 2026-04-12](https://www.faros.ai/blog/ai-acceleration-whiplash-takeaways) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. No code reads the size of a diff (`plugins/balaur/scripts/lib/gate-checks.mjs`, `plugins/balaur/scripts/lib/code-bind.mjs`), and no code compares the changed files with the `Files:` lines of `plan.md`.
- Decision: none
- Status: active

### E-053 Checks during the work help a cheap model; a frontier model needs them once

- Track: verification
- Claim: On one task with 10 runs for each cell, a harness of specs, contract tests, and mocks lifted a cost-optimized model from 3 of 10 to 10 of 10, while the frontier model stayed at 10 of 10 and used about 10.5 times the tokens.
- Grade: D
- Sources: [Jain, 2026-10-13](https://martinfowler.com/articles/are-harnesses-worth-the-cost.html) (practitioner, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. Balaur has one workflow for each model: no key in `plugins/balaur/templates/config/policy.md` sets the checks by model.
- Decision: none
- Status: active

## Track: variance

### E-054 With the model fixed, the harness changes the cost, not the success

- Track: variance
- Claim: Claude Code and Codex did not beat simple research scaffolds on time horizon (2 models), and in a study read at abstract level the success rates "rarely differ significantly" between Claude Code, Codex, and Pi while Claude Code cost 2.1 times as much as Pi; no source tests one workflow in 2 or more harnesses.
- Grade: B
- Sources: [METR, 2026-02-13](https://metr.org/notes/2026-02-13-measuring-time-horizon-using-claude-code-and-codex/) (independent, full); [Pan et al., HarnessTax, 2026-12-03](https://arxiv.org/abs/2612.05657) (independent, abstract); [Databricks, undated](https://databricks.com/blog/benchmarking-coding-agents-databricks-multi-million-line-codebase) (vendor, full); [Vats and Golev, 2026-06-08](https://arxiv.org/abs/2607.22585) (independent, abstract)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. Balaur has one host (`plugins/balaur/hosts/claude.md`) and no definition of "the same result" for 2 harnesses.
- Decision: none
- Status: active

### E-055 The model explains most of the difference, so providers are not equal seats

- Track: variance
- Claim: In Claude Code on Terminal-Bench 4.1, Opus 5.5 scores 65.8% and Mistral Large 4 scores 27.6%, and in a study read at abstract level the model explains 81% to 91% of the ability variance and the harness 5% to 14%.
- Grade: B
- Sources: [Terminal-Bench 4.1 table, read 2026-12-10](https://snorkel.ai/leaderboard/terminal-bench/) (independent, full); [Bulut, 2026-11-30](https://arxiv.org/abs/2611.41619) (independent, abstract)
- Checked: 2026-12-10
- Recheck: volatile
- Balaur: no part. No key routes a phase to a model by strength: `plugins/balaur/templates/config/policy.md` has only `adversarialReviewModel` (line 5).
- Decision: none
- Status: active

### E-056 A thin runtime costs a small local model many points

- Track: variance
- Claim: With one 27B local model, Claude Code scored 0.730 and upstream Pi 0.539 (self-reported), and one change of tool-output truncation moved open models by plus 13.5 to minus 6.7 points in one vendor harness.
- Grade: C
- Sources: [Crux README, undated](https://raw.githubusercontent.com/alanhuangyoo/crux/main/README.md) (practitioner, full); [Cline, 2026-08-18](https://cline.bot/blog/open-sourcing-evals-for-open-weight-agents) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. Balaur has no rule for a local model, and its evals run one hosted model (`tests/evals/run.mjs`, line 19).
- Decision: none
- Status: active

### E-057 The same skill text gives a different result for each model and harness

- Track: variance
- Claim: In one harness the gain from the same curated skills goes from 13.9 to 23.3 points by model, Codex CLI agents "often acknowledge the provided Skills but implement solutions independently", and Anthropic documents a different prompt behavior for each model version.
- Grade: B
- Sources: [SkillsBench, 2026-03-07](https://arxiv.org/html/2602.12670v2) (independent, full); [Anthropic prompting guide, read 2026-12-10](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: no part. The evals run in one harness with the default model `sonnet` (`tests/evals/run.mjs`, lines 19 and 116), and no text overlay exists for a model.
- Decision: none
- Status: active

### E-058 A skill that the model must select is often not loaded

- Track: variance
- Claim: In one vendor eval the skill was never invoked in 56% of the cases and gave plus 0 points, while a compressed docs index in `AGENTS.md` gave 100% against 53% (agent and model not named).
- Grade: C
- Sources: [Vercel, 2026-01-27](https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: one harness. The rules for when to load a skill are in the always-loaded context (`plugins/balaur/context/balaur.md`, lines 18 to 20), but a Claude Code `SessionStart` hook gives that context, so a second harness gets none of it.
- Decision: none
- Status: active

### E-059 One run proves little

- Track: variance
- Claim: The noise between 2 runs of one setup is about 7 points and the sign of a gain flipped on 10 of 30 tasks, and the gap between the most and the least resourced benchmark setup was 6 points.
- Grade: B
- Sources: [Lyu et al., 2026-11-25](https://arxiv.org/html/2611.33893v1) (independent, full); [Anthropic, 2026-02-05](https://www.anthropic.com/engineering/infrastructure-noise) (vendor, full)
- Checked: 2026-12-10
- Recheck: stable
- Balaur: partly. `tests/evals/run.mjs` runs each case 2 times by default (line 133) and scores the trace and the fixture state. The cases are in `tests/evals/cases.mjs`. The proof of version 1 in `docs/research/scope.md` is one ticket.
- Decision: none
- Status: active
