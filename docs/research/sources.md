# 🔭 Source watchlist

Last update: 2026-12-10 (track portability)

This page lists the places to read first in each track. The skill `ai-orchestration-research` reads them all before it searches.

- A place is on this list only when new work appears there again and again: a changelog, a leaderboard, a blog, a repository, a living page, or a search query. Each track has at most 8 places.
- One paper or one post is not on this list. Its URL is in its row of [register.md](register.md). The second run of 2026-12-10 removed 79 such entries of the seed.
- `Rows` gives the register rows that use the place.
- `Type` says who measures: `independent`, `vendor`, or `practitioner`.
- A row with a source that was read only as an abstract or a snippet is due for a new check by the rule of the skill. This replaces the "check first" mark of the seed.
- The targets are Claude Code, Codex CLI, OpenCode, and Pi. The Mistral Vibe pages are not on this list: [scope.md](scope.md) dropped that harness on 2026-12-10.

## Track: patterns

| Source | Type | Rows | Why |
|---|---|---|---|
| [METR blog](https://metr.org/blog/) | independent | E-004, E-054 | Capability updates with scaffold and swarm comparisons. |
| [Anthropic engineering blog](https://www.anthropic.com/engineering) | vendor | E-003, E-006, E-009, E-035, E-049, E-050, E-059 | Harness design posts. Each new model can remove a scaffold part. |
| [The Batch](https://www.deeplearning.ai/the-batch/one-agent-works-another-directs) | independent | E-008 | A weekly letter. The link is the issue that E-008 uses. |
| [Thoughtworks Radar: techniques](https://www.thoughtworks.com/en-us/radar/techniques) | practitioner | E-009 | A new volume comes each half year. |
| [HumanLayer blog](https://humanlayer.dev/blog/brief-history-of-ralph) | practitioner | E-009 | Loop patterns and plan length. The link is the post that E-009 uses. |
| Search query on arXiv: `subagents coding agent benchmark`, newest first | independent | E-001 to E-010 | 6 studies of this track came from arXiv. Look also for a new version of each study in these rows. |

## Track: portability

| Source | Type | Rows | Why |
|---|---|---|---|
| [Claude Code changelog](https://code.claude.com/docs/en/changelog.md) | vendor | E-012, E-016, E-022 | Read each entry after 2.1.341. Look for `--bare` as the default of `-p`. Not read in the second run of 2026-12-10. |
| [Codex docs index](https://learn.chatgpt.com/docs/llms.txt) | vendor | E-011 to E-022, E-060 | The index of the Codex CLI documentation. A page URL with `.md` gives Markdown. The option tables of the CLI reference are only in the HTML page. |
| [Codex CLI releases](https://github.com/openai/codex/releases) | vendor | E-017 | The changelog of Codex CLI: the docs index has none. Read each release after 0.175.0 (2026-12-09). The release notes can be ahead of the docs (`onFailure` in 0.173.0). |
| [Codex repository](https://github.com/openai/codex) | vendor | E-015 | The source of `codex exec` (`codex-rs/exec/src/lib.rs`) for the exit codes, and the hook schemas in `codex-rs/hooks/schema/generated`. |
| [OpenCode docs index](https://opencode.ai/docs/llms.txt) | vendor | E-011 to E-022 | OpenCode V2 changed permissions and plugins. Not read in the second run of 2026-12-10. |
| [Pi releases](https://github.com/earendil-works/pi/releases) | vendor | E-011 to E-022 | Pi had a 1.0 release on 2026-10-01 and v1.9.0 on 2026-12-09. The docs pages in the rows are in a repository of a different owner: confirm the URL. |
| [AAIF blog: Agent Plugins](https://aaif.io/blog/from-skills-and-tools-to-portable-agent-plugins) | independent | E-020 | News on Agent Plugins, Agent Skills, and `AGENTS.md`. The specification site agent-plugins.org did not load in 2 runs. |
| [MCP changelog](https://modelcontextprotocol.io/specification/latest/changelog) | independent | E-021 | The next revision. |

## Track: frameworks

| Source | Type | Rows | Why |
|---|---|---|---|
| [superpowers release notes](https://raw.githubusercontent.com/obra/superpowers/HEAD/RELEASE-NOTES.md) | practitioner | E-029 | The best public record of adapter drift, with Codex CLI, OpenCode, and Pi adapters. |
| [Spec Kit](https://github.com/github/spec-kit) | vendor | none | The workflow engine and the integrations folder. |
| [OpenSpec supported tools](https://github.com/Fission-AI/OpenSpec/blob/main/docs/supported-tools.md) | vendor | none | Which harnesses have an adapter. |
| [Backlog.md](https://github.com/MrLesk/Backlog.md) | vendor | E-024 | Task files in git through a CLI. |
| [beads](https://github.com/gastownhall/beads) | practitioner | E-024 | The move from files to a database. |
| [Yegge essays](https://yegge.ai/essays/the-shape-of-things-to-come/) | practitioner | E-024 | Gas Town status. |
| [Böckeler on spec-driven tools](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) | practitioner | E-027 | The series has more parts. |
| [Stack Overflow blog](https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work) | independent | E-030 | Surveys of agent use. |

## Track: verification

| Source | Type | Rows | Why |
|---|---|---|---|
| [Claude Code best practices](https://code.claude.com/docs/en/best-practices) | vendor | E-032, E-035, E-041, E-044, E-049, E-050 | A living page. It dropped plan mode and "manage the context" in 2026. |
| [Cognition blog](https://cognition.com/blog/multi-agents-working) | vendor | E-036 | Review loop data. |
| [Faros AI: Acceleration Whiplash](https://www.faros.ai/blog/ai-acceleration-whiplash-takeaways) | vendor | E-043, E-052 | A yearly report. |
| [Veracode GenAI code security](https://veracode.com/press-release/veracode-finds-first-meaningful-gain-in-ai-code-security-since-2025-as-average-pass-rate-hits-62) | vendor | E-051 | An update comes each quarter. |
| Search query on arXiv: `coding agent verification review gate`, newest first | independent | E-032 to E-048 | 17 studies of this track came from arXiv. Look also for a new version of each study in these rows. |

## Track: variance

| Source | Type | Rows | Why |
|---|---|---|---|
| [METR notes](https://metr.org/notes/2026-02-13-measuring-time-horizon-using-claude-code-and-codex/) | independent | E-054 | Claude Code and Codex against plain scaffolds. |
| [Terminal-Bench table](https://snorkel.ai/leaderboard/terminal-bench/) | independent | E-055 | A leaderboard. The official page at tbench.ai did not load. |
| [Cline blog: evals for open-weight agents](https://cline.bot/blog/open-sourcing-evals-for-open-weight-agents) | vendor | E-056 | Run-to-run noise with open models. |
| [Anthropic prompting guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) | vendor | E-057 | A new page comes with each model. |
| [Artificial Analysis: coding agents](https://artificialanalysis.ai/agents/coding-agents/comparisons/claude-code-vs-opencode) | independent | none | It mixes the harness and the model. Use it only as a lead. |
| Search query on arXiv: `coding agent harness scaffold comparison`, newest first | independent | E-054, E-055 | 3 studies of this track came from arXiv. HarnessTax compares Claude Code, Codex, and Pi, and it was read only as an abstract. |
