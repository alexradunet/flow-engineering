# Keep the orchestrator outside every harness

**Answer first.** The best-supported pattern in December 2026 is not an agent team. It is one writing agent per task, driven by a plain program that sits outside the harness: state in files and git, a fresh headless session for each phase, checks that a human approved and the host reruns, one fresh-context reviewer, and gates that code enforces. Four controlled 2026 studies found that subagent fan-out adds about 0 to 5 points on coding tasks at about 3 times the cost, and one found a 24-point loss in Claude Code (preprints, one to three runs per cell). The same parts are also the only ones that all four of your harnesses share, so the best-evidenced pattern and the most portable pattern are the same pattern. Your decisions match it on the core rule, the autonomy split, and the short brief. The evidence is thin on plan approval, on fresh sessions, and on cross-harness handoff, which nobody has measured. It disagrees on four points: a weaker second model as reviewer, lessons that pile up in AGENTS.md, providers treated as equal seats, and a git hook as the only wall. OpenCode has the smallest documented gap and gets the second adapter, but that ranking rests on documentation: no source ran the four harnesses side by side. For review, let Claude check every diff in a fresh session and let Mistral only add findings.

**Evidence labels in this report**

| Label | Meaning |
| --- | --- |
| IND | Independent study, lab, or benchmark owner. Most 2026 items are preprints. |
| VEN | A vendor reports on its own product or model. |
| PRAC | One practitioner or one team reports its experience. No control group. |
| SYN | A conclusion of the researchers or of this report. Not measured. |

Depth flags: "abstract only" means the numbers in the paper body were not checked. "Secondary" means the number comes from a summary and the primary was not read. "Docs only" means the fact was read in vendor documentation and not run.

## One writer, a script, and a checker beat every agent team

The general question has a clear answer, and it is a small one. Each part below has its own evidence grade.

**The pattern, part by part**

| Part | Best evidence | Grade and caveat |
| --- | --- | --- |
| One writer per task, skills on demand, no fan-out by default | A single agent is best or within 0.5 points on both coding benchmarks ([Yuan et al.](https://arxiv.org/html/2609.19759v3)). All four multi-agent variants lose on SWE-bench Verified, by 2.1% to 14.9% ([Google and MIT, v3](https://arxiv.org/html/2512.08296v3)). Subagents add 1.2 to 4.7 points at 2.6 to 3.8 times the cost, and the single agent wins at equal cost ([Lyu et al.](https://arxiv.org/html/2611.33893v1)). Claude Code scores **59% with concurrency on against 83% with it off** ([Li et al.](https://arxiv.org/html/2610.10263v1)). | IND, strong in direction. All preprints. Rerun noise is about 7 points, larger than most gains. |
| A script holds the sequence, gates, caps, and stop conditions | Stripe merges over 1,300 agent-written pull requests a week through code-defined blueprints, with no success rate published ([Stripe](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2)). One ownership rule lifted "done exactly once" from 20% to at least 92% ([Anthropic](https://www.anthropic.com/research/multi-agent-governance)). An orchestrating agent stopped work on only 4 of 11 violations it recorded itself ([Abdo and Brom](https://arxiv.org/abs/2611.05094)). | PRAC and VEN at scale, one IND self-study (abstract only). No controlled test of script against lead agent. |
| Checks that a human approved, protected, and rerun by the host | With human-written tests, agents resolve 94.3% of SWE-bench Verified ([TDFlow](https://arxiv.org/abs/2510.23761)). An explicit "stop and flag" option cut cheating from 54% to 9% ([ImpossibleBench](https://arxiv.org/html/2510.20270v1)). A requested final report disclosed 55 of 55 shortcuts, against 0 of 52 with no request ([Truthgate](https://arxiv.org/abs/2611.23335)). | IND, moderate. TDFlow and Truthgate abstract only. Truthgate has one author. |
| One fresh-context reviewer with written criteria and a round cap | Objective verification gave +15.6% ([MAST](https://arxiv.org/html/2503.13657v3), 2024 models). A detailed checklist passed 10 of 10 against 5 of 10 for a generic self-check ([Xue](https://arxiv.org/abs/2607.17937)). A clean-context reviewer catches 2 bugs per pull request ([Cognition](https://cognition.com/blog/multi-agents-working)). | IND and VEN, moderate. The one element no source disputes. Xue used one small model and 10 runs. |
| State in files in git, a fresh session per phase, one worktree per ticket | Independent tools converge on it ([OpenSpec](https://github.com/Fission-AI/OpenSpec), [Backlog.md](https://github.com/MrLesk/Backlog.md), [Symphony](https://openai.com/index/open-source-codex-orchestration-symphony/)). A chain of fresh sessions led in the first hour in all six panels ([Lyu et al.](https://arxiv.org/html/2611.33893v1)). | SYN over many documented cases, one IND preprint. No controlled comparison. |
| A thin generated adapter per harness, logic in a CLI | About 115 of about 330 superpowers release entries are harness-specific, an estimated count ([superpowers notes](https://raw.githubusercontent.com/obra/superpowers/HEAD/RELEASE-NOTES.md)). Agent Plugins 1.0 leaves hooks, agents, and commands out because they are not portable ([AAIF](https://aaif.io/blog/from-skills-and-tools-to-portable-agent-plugins)). | PRAC plus a standards body. No study compares adapter designs. |

**What to leave out**

| Pattern | Evidence against | Grade |
| --- | --- | --- |
| Parallel writers that the model starts | Concurrent writes are the top failure class, 26.5% of instances ([Li et al.](https://arxiv.org/html/2610.10263v1)). Only multi-agent runs ended with a program that did not build ([Lyu et al.](https://arxiv.org/html/2611.33893v1)). | IND, preprints |
| Peer teams and swarms | Two cooperating agents get 30% lower success than one; four agents reach 30.0% against 68.6% for two ([CooperBench](https://arxiv.org/html/2601.13295), ICLR 2026). Swarms beat a best-of-k control on one task family only ([METR](https://metr.org/blog/2026-11-20-q4-2026-capability-update/)). | IND |
| Hierarchies deeper than one level | Depth 2 and 3 score below depth 1, on a non-coding benchmark ([Yuan et al.](https://arxiv.org/html/2609.19759v3)). The large demos had strong test oracles ([Thoughtworks](https://www.thoughtworks.com/en-us/radar/techniques/coding-agent-swarms)). | IND small, PRAC |
| Reviewer committees and heavy workflow plugins | A plugin with 37 skills and 17 agents cost about 8 times more with no clear gain, and 17 reviewers missed a payment bug ([Surge AI](https://surgehq.ai/blog/benchmarking-coding-agent-harnesses)). | VEN, one model in one harness |
| Long generated specs and plans | 81.5% of spec files are never revised ([SpecMine](https://arxiv.org/html/2608.25202v5)). The authors of research-plan-implement dropped their 1,000-line plans ([ZenML summary](https://www.zenml.io/llmops-database/evolving-ai-coding-agent-workflows-from-research-plan-implement-to-crispy)). | IND descriptive, PRAC secondary |

Fan-out has one measured home: reading. Anthropic reported +90.2% on research tasks ([Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system), VEN), and a selective method gained 3.7 and 18.2 points on search and daily-task benchmarks while gaining nothing on coupled code ([Yuan et al.](https://arxiv.org/html/2609.19759v3)). The gain from orchestration also shrinks with each model generation, from 8.8 to 6.0 to 2.8 points in the one study that tracks it ([Lyu et al.](https://arxiv.org/html/2611.33893v1)). So each part you add must be cheap to remove.

### "The same in every harness" is true for invariants, not for cost

With the model fixed, success rates "rarely differ significantly across harnesses", but Claude Code cost 2.1 times as much as Pi for the same result ([HarnessTax](https://arxiv.org/abs/2612.05657), IND, abstract only). Where designs cross, the model explains 81% to 91% of ability variance and the harness 5% to 14% ([Bulut](https://arxiv.org/abs/2611.41619), IND, abstract only). Tokens per solved task differ by up to 40 times between harnesses, and each harness has its own failure shape ([Vats and Golev](https://arxiv.org/abs/2607.22585), workshop paper). No source tests one orchestration specification in two or more harnesses. "Functionally the same" is an untested requirement, and your platform would produce the first data on it. Define it as the same gates, artifacts, and final state, not the same path or bill (SYN).

### What changed since the first research round

| Topic | First round | Now |
| --- | --- | --- |
| Claude Code and AGENTS.md | Contested | It reads AGENTS.md from v2.1.277, only when no CLAUDE file is on the path ([Claude Code docs](https://code.claude.com/docs/en/memory.md)) |
| Case against multi-agent code | 2024 models and the "17.2 times error amplification" figure | Matched runs in real harnesses. The 17.2 figure is not significant in the paper's own regression, p = 0.658 ([Google and MIT, v3](https://arxiv.org/html/2512.08296v3)) |
| Review load | Review time up 91% | Median time in review up 441.5%, merges with no review up 31.3% ([Faros](https://www.faros.ai/blog/ai-acceleration-whiplash-takeaways), VEN, observational) |
| Reviewer from another model family | Preferred | Fresh context is the active part. A weaker reviewer costs 8.6 points ([Xiang et al.](https://arxiv.org/html/2607.21656v1)) |
| Second host through ACP | ACP drives about 70 agents | The page lists 56. A headless print mode is more uniform across your four than ACP features ([ACP](https://agentclientprotocol.com/get-started/agents)) |

## Five of your decisions hold, five are untested, four need a change

### Where the evidence supports you

| Decision | Why it holds | Grade |
| --- | --- | --- |
| Neutral core, thin adapters, no gate in an adapter | A gate blocked 5 of 5 boundary attempts; the rules file acted as advice, not as enforcement ([Dhuri](https://arxiv.org/abs/2611.27112)). The 2026 projects converged on this shape from different starts. | IND single author, abstract only; SYN |
| Evolve Balaur: tickets, gates, wiki as files in git | One folder per unit of work is the surviving form. A single shared status file with locks failed ([Cursor](https://cursor.com/blog/scaling-agents)). No source reports that plain files fail at 2 to 4 tickets. | PRAC and VEN; SYN |
| Headless code work after plan approval, infra attended | "One agent is enough" for unattended builds, given a sandbox, a spec, and sensors ([Thoughtworks](https://www.thoughtworks.com/en-us/radar/techniques/unattended-overnight-agentic-builds)). 60% of survey respondents block agents from unapproved system changes ([Stack Overflow](https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work)). | PRAC, survey |
| One-page brief, AI review first in a fresh context, small slices | Plans of 1,000 lines made plan review as heavy as code review ([ZenML summary](https://www.zenml.io/llmops-database/evolving-ai-coding-agent-workflows-from-research-plan-implement-to-crispy)). LLM review precision is under 20%, so findings go to the writer, not to you ([SWR-Bench](https://arxiv.org/html/2509.01494v1)). | PRAC; IND on mid-2025 models |
| Board as a terminal command outside any harness | Hosted orchestrators ended in 2026; small terminal tools live on. No existing tool joins ticket state and live session state for your four ([agent-deck](https://github.com/asheshgoplani/agent-deck), [Backlog.md](https://github.com/MrLesk/Backlog.md)). | SYN |

One number for the slice rule: classic review guidance is 300 to 500 lines an hour and at most 400 lines per review ([SmartBear](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/), vendor material from a 2006 study). A 10-minute slice is then about 50 to 85 changed lines. This is arithmetic of this report on pre-AI data, with no AI-era trial.

### Where the evidence is thin

| Decision | What is missing | What to do |
| --- | --- | --- |
| Two human gates | No controlled study isolates plan approval. Reviewers drift: approval rose from 30.1% to 36.8% and comments fell 22% over time ([Yu et al.](https://arxiv.org/html/2606.22721v1), preprint, small effect). | At gate 1, approve scope, declared files, and acceptance checks, not a long plan. Add one agent-started "stop and flag" path. |
| Fresh session per phase | Common practice; one preprint shows an early lead. Anthropic dropped forced resets on newer models ([Anthropic](https://www.anthropic.com/engineering/harness-design-long-running-apps), VEN). | Keep it. The reasons today are harness switching and an independent reviewer, not a model weakness. |
| Any harness, any step | No source measures a task that stops in one harness and continues in another. | Switch only at phase boundaries. Mid-session model switches are lossy ([Zechner](https://www.mariozechner.at/posts/2025-11-30-pi-coding-agent/), PRAC). |
| 2 to 4 tickets in parallel | No throughput or defect data exists for human-driven worktree sessions. 69% of agent users run one agent at a time ([Stack Overflow](https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work)). | Your review minutes are the cap. Log minutes per gate and set the ticket count from that. |
| Proof by one real ticket | One run proves little: the sign of a gain flipped on 10 of 30 tasks between repetitions ([Lyu et al.](https://arxiv.org/html/2611.33893v1)). | Treat it as a smoke test. Add 10 to 25 scripted scenarios, several runs each, scored on invariants (SYN). |

The pattern is measured on code. Research is where fan-out pays. For infra work and for writing, the notes hold no measured data at all.

### Where the evidence disagrees

| Decision | The disagreement | Change |
| --- | --- | --- |
| AI review by "a different model when possible" | A fresh session of the same model is not significantly worse than a top-tier reviewer from another vendor, and a lightweight cross-model reviewer added nothing ([Song](https://arxiv.org/abs/2610.01471), single author, abstract only). A weaker reviewer that rewrote the code cost 8.6 points ([Xiang et al.](https://arxiv.org/html/2607.21656v1), workshop paper). | "A different model only when it is as strong, and findings only." |
| Lessons and rules reach each harness through AGENTS.md | Context files "generally do not improve task success" and add over 20% cost ([Gloaguen et al.](https://arxiv.org/abs/2602.11988), abstract only). One rules file cut Codex CLI hidden-test passes from 99.0% to 67.7% ([Dhuri](https://arxiv.org/abs/2611.27112)). Self-generated skills score 1.3 points below no skill ([SkillsBench](https://arxiv.org/html/2602.12670v2)). | Keep AGENTS.md a short pointer to the CLI. Turn a lesson that must hold into a CLI check. Keep the rest as wiki pages read on demand, and prune. |
| Claude, Mistral, and local models as equal seats | In one harness, Opus 5.5 scores 65.8% and Mistral Large 4 scores 27.6% ([Terminal-Bench 4.1 mirror](https://snorkel.ai/leaderboard/terminal-bench/)). A 27B local model lost 19 points in upstream Pi against Claude Code ([Crux](https://raw.githubusercontent.com/alanhuangyoo/crux/main/README.md), self-reported). | Route by model strength, not by harness. Keep a small overlay per model for persistence and delegation text. |
| All enforcement in the CLI, files, and git hooks | A local hook is passed with the no-verify flag or a hook edit. No source measures how often agents do this. Pi has no permission system, and neither Pi nor OpenCode has a sandbox ([Pi docs](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/security.md), [OpenCode docs](https://opencode.ai/docs/permissions/)). | The rule is right but has one hole. Headless runs get no push rights. The CLI pushes after the ship approval. Pi and OpenCode runs get a container or a separate OS user (SYN). |

## The four harnesses share six primitives and nothing else

Versions read on 2026-12-10: Claude Code 2.1.341, Pi 1.9.0, OpenCode V2, Mistral Vibe 3.2.2. Every cell below is docs only. Nobody in this research ran the four harnesses.

**The lowest common denominator**

| Primitive | Catch |
| --- | --- |
| Shell tool and file tools | Tool names differ. Skill text must say "run this command", never a tool name. |
| Root `AGENTS.md` | Claude Code reads it only when no CLAUDE file is on the path. Vibe reads it only in a trusted folder. |
| `SKILL.md` with `name` and `description` | No single folder works for all four. `.agents/skills` covers Pi, OpenCode, and Vibe. `.claude/skills` covers Claude Code and OpenCode. |
| Headless run with a JSON line stream | Four event schemas. Exit codes are documented for Claude Code and Vibe only. |
| Continue the last session, resume by id | Four flag names. |
| MCP tools over stdio or HTTP | Four config formats and two naming schemes. Balaur needs none of it. |

Sources: [Claude Code](https://code.claude.com/docs/en/headless.md), [Pi](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/cli.md), [OpenCode](https://opencode.ai/docs/cli/commands.md), [Mistral Vibe](https://raw.githubusercontent.com/mistralai/mistral-vibe/main/docs/programmatic-mode.md).

Outside the common set: subagents (Pi has none), permission prompts (Pi has none), declarative hooks (JSON in Claude Code, TOML in Vibe, TypeScript in Pi and OpenCode), a worktree flag (absent in Pi and OpenCode), and plugin packages (four formats). The universal way to delegate is to start a second headless process from the shell and read its output (SYN).

**What each adapter must do**

| Concern | Claude Code | Pi | OpenCode | Mistral Vibe |
| --- | --- | --- | --- | --- |
| Instructions | No CLAUDE file, or one that only imports `AGENTS.md` | Nothing | Nothing | Folder must be trusted |
| Skills | Link `.agents/skills` into `.claude/skills` | Approve flag in headless, or a saved trust decision | Nothing | Trust flag in headless |
| Headless call | `claude -p`, stream format `stream-json` | `pi -p`, mode `json` | `opencode run`, format `json` | `vibe -p`, output `streaming` |
| Permission in headless | Set a permission mode or an allowed-tools list; the default denies | Nothing to set: every tool runs | Auto flag plus `deny` rules in config | Trust flag plus auto-approve or a bash allowlist |
| Caps | Budget flag in dollars | None found | None found | Turn, price, and token flags; exit codes 0 to 4 |
| Optional pre-tool shim | Command hook, exit 2 denies | TypeScript extension returns `block` | TypeScript plugin sets `deny` | TOML hook prints `decision: "deny"` |

Sources: [Claude Code hooks](https://code.claude.com/docs/en/hooks.md), [Pi extensions](https://raw.githubusercontent.com/badlogic/pi-mono/main/packages/coding-agent/docs/extensions.md), [OpenCode plugins](https://opencode.ai/docs/build/plugins/server), [Vibe hooks](https://docs.mistral.ai/vibe/code/cli/hooks), [Vibe safety](https://docs.mistral.ai/vibe/code/safety-approvals-permissions).

The driver must hold turn and cost caps itself, because two of the four document none. The pre-tool shim is comfort only: one shared script that reads normalized JSON and answers allow or deny, with four small translators (SYN).

**Five adapter traps**

| Harness | Trap |
| --- | --- |
| Claude Code | A `CLAUDE.local.md` turns `AGENTS.md` off with no message. |
| Claude Code and Vibe | A hook that crashes does not block by default. Claude Code needs `onFailure: "block"`, Vibe needs `strict = true`. |
| Pi | A headless run skips project skills without the approve flag. `AGENTS.md` still loads. |
| Vibe | In an untrusted folder, `AGENTS.md` and skills do not load. Vibe reports the hooks of a Claude Code plugin as unsupported and runs without them. |
| OpenCode | Exit codes, trust handling, and the result of an `ask` rule in a headless run were not found in the docs. |

Because of these, the driver should run a preflight before each headless phase: ask the harness to repeat a canary token that exists only in `AGENTS.md`, and stop if it cannot (SYN). Two official Vibe pages conflict on which `AGENTS.md` files load, so test that directly.

## OpenCode gets the second adapter, Pi the third

| Criterion | OpenCode | Pi | Mistral Vibe |
| --- | --- | --- | --- |
| Instructions and skills with no adapter work | Yes. Reads `AGENTS.md` and both skill folders | Partly. Project skills need the approve flag in headless | Partly. Both need the trust flag in headless |
| Headless contract | Run command and JSON lines; exit codes not found | Print, JSON, and RPC modes; exit codes not documented | The best documented: typed exit codes and caps |
| Wall around a headless run | `deny` rules; no sandbox | None | Approval policies and bash allowlist; no sandbox in the CLI |
| Comfort layer | Agent files in Markdown with YAML, as in Claude Code | No subagents; build as an extension | TOML agents and hooks; subagents get no MCP tools |
| Measured against Claude Code, same model | 52.1% against 51.7% on Terminal-Bench 2.0 ([third-party read](https://capitalandcompute.net/md/opencode-vs-claude-code-vs-openclaude.md), secondary) | No success gap at about half the cost ([HarnessTax](https://arxiv.org/abs/2612.05657), abstract only) | No independent data |
| Outside adapters to learn from | superpowers, compound engineering, Spec Kit, OpenSpec | The same four | Spec Kit, OpenSpec, and a Gas Town preset; superpowers and compound engineering have none. The project takes no pull requests ([Vibe repository](https://github.com/mistralai/mistral-vibe)) |

**Recommendation: OpenCode second.** By your own criterion it has the smallest gap. Instructions and skills need zero adapter work, its agent files and deny rules are the closest to Claude Code, and a third-party read of a public board shows a same-model tie with Claude Code. Three caveats apply. Its headless exit codes and trust handling are unverified. The OpenCode adapter of superpowers needed two breaking moves, one of them for OpenCode V2 ([superpowers notes](https://raw.githubusercontent.com/obra/superpowers/HEAD/RELEASE-NOTES.md), PRAC). Anthropic models in OpenCode bill at API rates, not on a Claude subscription ([third-party read](https://capitalandcompute.net/md/opencode-vs-claude-code-vs-openclaude.md), secondary).

**Pi third.** Pi is the hard test of your core rule, because it has no permission system, no subagents, and no plan mode. If the gates hold on Pi, no gate depends on an adapter. Pi is also the cheapest measured harness. The counter-case for Pi second is real: under a neutral core the gap between OpenCode and Pi is small, and you already run Pi in your fleet. A one-day spike settles it: run the same headless phase with the same model in both, and compare exit codes, the canary, and the event stream.

**Vibe last.** It has the best headless contract on paper and can load the skills of a Claude Code plugin directly. But it is the least measured, several of its cells are unverified (subagent nesting, hook exit behavior, which `AGENTS.md` files load), and few workflow projects ship an adapter you can copy ([Vibe plugins](https://docs.mistral.ai/vibe/code/cli/plugins)).

## Claude reviews every diff; Mistral only adds findings

The controlled data says reviewer strength matters more than vendor diversity. With Claude, Mistral, and local models, that sets the direction of every review.

**The review layers**

| Layer | Who | Job | Evidence |
| --- | --- | --- | --- |
| 0 | The CLI on the host | Rerun the approved checks, a scanner, the slice cap, and "files changed equals files declared" | One agent claimed "all tests pass" in 11 of 36 steps while under half the hidden tests passed ([Dhuri](https://arxiv.org/abs/2611.27112)). IND |
| 1 | Claude, fresh headless session | Read the diff, the plan, and the checks, never the writer's reasoning. Report findings and small fixes. Correctness only. | A fresh reviewer "hasn't seen your reasoning" ([Claude Code docs](https://code.claude.com/docs/en/best-practices), VEN). IND support in the table below. |
| 2 | Strongest Mistral model, high-risk slices only | Add findings. Never rewrite. | One same-model plus one cross-model review found 56.7% of planted errors against 42.7% for two same-model reviews, with top-tier models ([Song](https://arxiv.org/abs/2610.01471)). IND, single author, abstract only |
| 3 | The writer session | Accept or reject each finding with a reason. Two rounds at most. | A reviewer "will always find something" ([Claude Code docs](https://code.claude.com/docs/en/best-practices)). Stripe stops after two rounds. VEN, PRAC |
| 4 | You | Read one page: check results, and findings with their resolutions | SYN |

**Who reviews whom**

| Writer | Reviewer of record | Why |
| --- | --- | --- |
| Claude | Claude in a fresh session | Self-review in a fresh session held the score at 91.4%. The weaker cross-vendor reviewer cut it to 82.8% ([Xiang et al.](https://arxiv.org/html/2607.21656v1)). |
| Mistral | Claude | A stronger reviewer lifted a weaker writer from 71.6% to 89.7% in the same study. |
| Local model | Claude, low-risk slices with strong checks only | A cheap model with sensors went from 3 of 10 to 10 of 10 on one task ([Jain](https://martinfowler.com/articles/are-harnesses-worth-the-cost.html), one task). No source tests a local model as reviewer. |

Four cautions come with this design. First, no study includes a Mistral or a local model as reviewer, so layer 2 is an extrapolation from one model pair (Opus 4.7 and GPT-5.5) on self-contained functions with no code execution. Second, an LLM that only reads code accepts wrong patches 17% to 22% of the time, so layers 1 and 2 are triage, never the gate ([Zhan et al.](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.21), older models). Third, the reviewer needs the plan: reviewers given only the diff gave confident verdicts without it ([superpowers](https://blog.fsck.com/2026/06/15/Superpowers-6/), VEN, 5 runs). Fourth, review about doubled the cost per task in the one study that priced it ([Xiang et al.](https://arxiv.org/html/2607.21656v1)). Test layer 2 with planted defects, five or more runs, and keep it only if it finds what layer 1 missed. Your own earlier data points the same way: one attacker found as many planted problems as a panel of three, at lower cost (the page `decisions/lean-workflow.md` of the wiki of the `balaur-fleet` repository).

## Five phases, two human gates, five build steps

This is the platform that follows from the evidence and your decisions (SYN). It answers your three pains directly: less to read, a board built from files, and context that lives on disk.

| Phase | Session | Writes | Gate |
| --- | --- | --- | --- |
| Research | Fresh, read-only, may fan out | Short research note | None |
| Plan | Fresh, attended, strongest model | Scope, declared files, acceptance checks, one-page brief | **Human gate 1**, bound to a hash |
| Implement | Fresh, headless, one writer, one worktree, caps held by the driver | Commits, handoff file, evidence report with command output | CLI: declared files, slice cap |
| Review | Fresh, headless, findings only | Findings file; the writer resolves each | Two rounds at most |
| Ship | The CLI reruns the checks on the host | Brief with results and resolutions | **Human gate 2**, bound to the patch id; then the CLI pushes |

Build order:

1. **Move every gate into the CLI and the pre-push hook.** Test: remove the Claude Code hooks, and the gates still hold. The rule "stay as native to its host as possible" in the repository `AGENTS.md` now conflicts with your core rule and needs a change.
2. **Add the driver.** One command starts a headless phase in a named harness, holds the caps, records the exit status, and writes one status line per ticket for the board.
3. **Add the wall and the preflight.** No push rights inside a headless run, a container or separate user for Pi and OpenCode, and the canary check.
4. **Add adapters in the order OpenCode, Pi, Vibe.** Each is path links, call flags, and a stream parser. Nothing else.
5. **Add the conformance suite.** Score scripted scenarios on invariants: the state moved, the gates held under pressure, the cost stayed in budget. Your version 1 proof is scenario one.

## Conclusion

The research found no trade-off between the best pattern and the most portable one. What survives measurement is what a shell script can run: files, git, a headless call, a check, a second process. What fails measurement is what needs a harness feature: agent teams, model-run fan-out, hook-based bootstraps. That is why your core rule is sound, and why the remaining risk is not in the adapters. It is in three things no adapter can fix: a weak model in a strong seat, a wall the agent can walk around, and a reviewer with too little time.

Two things are still unmeasured anywhere, and your platform can measure both. Nobody has published a task that moves between harnesses, so your conformance suite would be the first such data. And nobody has measured human review minutes with and without an AI review first, which is your largest pain. Log the minutes per gate from the first ticket. Tie each prompt-level part to a named scenario, so that you can delete it when the next model no longer needs it.
