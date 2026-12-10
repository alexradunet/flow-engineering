# 🎯 Research scope

This page tells the skill `ai-orchestration-research` what to research for.
It holds the decisions of the owner from the interview of 2026-12-10. They are decisions, not research findings.
Change this page when a decision changes. The skill reads it at the start of each run.

## 👤 Owner

- A software engineer with 10 years of experience and a wide range of work.
- A reader with ADHD: short decision briefs, numbered steps, small units.

## 🧰 Targets

| Item | Value |
|---|---|
| Harnesses | Claude Code, Codex CLI, OpenCode, Pi. Mistral Vibe was a target until 2026-12-10 and is dropped for now. |
| Model providers | Anthropic (Claude), OpenAI (through Codex CLI, added on 2026-12-10), Mistral, local models. No Google. |
| Work types | Changes in existing code, new projects, infra and system config (Nix, dotfiles, CI), research and writing |

## 🧱 Decisions

| Topic | Decision |
|---|---|
| Direction | Balaur becomes a personal orchestration platform for the 4 harnesses. It keeps tickets, gates, and the wiki. |
| Core rule | Neutral core, thin adapters. All logic is in the CLI, plain files, and git hooks. An adapter adds only comfort. The hard gate is the branch rule of the code host: a protected main branch, and a pull request that the user merges in the web UI. The local gates (the CLI checks and the git pre-push hook) run with the rights of the caller, so they guard against mistakes, not against an agent with the rights of the user (ticket L-3, E-045). With no adapter, the local gates stop 1 of 4 risky actions (`tests/no-adapter.test.mjs`). Limits: the token of the user can merge a pull request through the host API, and can change or delete the branch rule; branch protection depends on the price plan of the code host; Balaur does not check that the rule is set, so the user sets it and checks it with a push to main that the host refuses. |
| Harness role | Any harness, any step. A ticket can stop in one harness and continue in a different one. All state is in files and git. |
| Human gates | 2 mandatory gates: plan approval before implementation, and ship approval before push. The last human step is the merge of the pull request by the user in the web UI. The user reads the code diff of the pull request, because a local approval record can be forged (ticket L-3). |
| Session model | A fresh session for each phase (research, plan, implementation, review), with a short handoff file. |
| Autonomy | Code work runs headless in its worktree after plan approval. Infra and system config work runs attended. |
| Parallelism | 2 to 4 tickets in parallel. The board is a terminal command outside any harness. |
| Review shape | A decision brief of 1 page maximum, an AI review first, and small slices (each one reviewable in under 10 minutes). The reviewer is the same model in a fresh context by default, and a different model only when it is as strong as the writer. The reviewer reports findings and does not rewrite the code. This replaced "a different model when possible" on 2026-12-10, with proposal P1 of the seed run (register row E-037). |
| Memory | A personal private git repository for the rules and lessons of all projects, and a wiki in each code repository. Each harness reads both through `AGENTS.md`. |
| Proof of version 1 | One real ticket goes through all phases, each phase in a different harness, with no manual repair of state. |

`AGENTS.md` still has the rule "stay as native to its host (Claude Code) as possible". The core rule above replaces it when the owner changes `AGENTS.md`.

## 🩹 Pains

A proposal has more value when it reduces one of these.

1. Review load: too much agent output to read, and reports that need a check.
2. Parallel sessions: it is hard to know which session does what and which one waits for the owner.
3. Lost context: in one long session after compaction, and between repositories or harnesses.

## ❓ Standing questions

Each run looks for new evidence on these questions, one for each track.

| Track | Question |
|---|---|
| `patterns` | Does new evidence change which orchestration pattern is best for code work? |
| `portability` | What changed in the 4 target harnesses and in the open standards, and what is their common set now? |
| `frameworks` | Which portable frameworks gained or lost, and why? |
| `verification` | Which quality controls have a measured effect, and where must a human gate be? |
| `variance` | Where does one workflow differ between the 4 harnesses, or between the models of the providers above? |
