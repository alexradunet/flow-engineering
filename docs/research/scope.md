# 🎯 Research scope

This page tells the skill `ai-orchestration-research` what to research for.
It holds the decisions of the owner. They are decisions, not research findings.
Change this page when a decision changes. The skill reads it at the start of each run.

## 🧰 Targets

| Item | Value |
|---|---|
| Tool | Mage (the skill folder `.agents/skills/mage`, [docs/mage.md](../mage.md)). The Balaur plugin was removed on 2026-12-10. Since 2026-12-11, Mage is a skill and starts no agent. |
| Harnesses | Claude Code, Codex CLI, OpenCode, Pi. Mistral Vibe was a target until 2026-12-10 and is dropped for now. |
| Model providers | Anthropic (Claude), OpenAI (through Codex CLI), Mistral, local models. No Google. |
| Work types | Changes in existing code, new projects, infra and system config, research and writing |

## 🧱 Decisions

| Topic | Decision |
|---|---|
| Direction | One simple tool that fits in the mind of one developer. Prefer the smallest design that gives most of the value. |
| Model | The files are the elephant, and each agent is a goldfish (the Elephant-Goldfish model of Dave Rensin). The task file and the wiki remember, and each agent run starts fresh. |
| Gates | The merge of the pull request is the last human gate. Large work has one more: the owner approves the design before the build. The hard gate is the branch rule of the code host. |
| Form | Only open standards: one Agent Skills folder and a block in `AGENTS.md`. No code and no instruction for one harness. A script in the skill holds the order of the steps, each commit, the check, and the push. |
| Harness role | Any harness, any step. All state is in files and git. The session of the owner is the agent. |
| Capabilities | Tickets, code host, memory, and fresh reader are actions with no fixed tool. Each repository records which backend, and each session works out how to reach it. Mage ships no backend. |
| Autonomy | Code work runs in a session, on a branch in the checkout. A run with nobody at the keyboard is the headless mode of the harness, and Mage does not know it. Work where a wrong change can break the machine is not for Mage. |
| Review | One review by a fresh reader, which reports findings and does not change code. The harness picks the way: a sub-agent with a new context, a new process, or a new session of the owner. |
| Memory | A wiki in each repository. An agent reads it before the work and can add 1 lesson in the same pull request. The merge of the owner is the filter. |
| Pace | One piece of work at a time, short texts, and few questions to the owner. |

## 🩹 Pains

A proposal has more value when it reduces one of these.

1. Review load: too much agent output to read.
2. Too much process: many steps, forms, and documents for one piece of work.
3. Lost context: between sessions, between repositories, and between harnesses.

## ❓ Standing questions

Each run looks for new evidence on these questions, one for each track.

| Track | Question |
|---|---|
| `patterns` | Does new evidence change which orchestration pattern is best for code work? |
| `portability` | What changed in the 4 target harnesses and in the open standards, and what is their common set now? |
| `frameworks` | Which portable frameworks gained or lost, and why? |
| `verification` | Which quality controls have a measured effect, and where must a human gate be? |
| `variance` | Where does one workflow differ between the 4 harnesses, or between the models of the providers above? |
