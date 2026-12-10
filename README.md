# 🧭 Balaur plugin

This repository is the code of the `balaur` plugin (repository `alexradunet/forge-engineering`).

`balaur` is an agent plugin for Claude Code (see Hosts).
It gives every agent session a ticket workflow with review gates, a small set of plain ticket documents,
a repository wiki, coordinated agent sessions, and a ticket board that any session can show as a text table.

balaur calls no external tool: no tracker, no change request host, and no CI.
An open ticket is the tracked folder `wiki/tickets/<key>/` in its ticket worktree. Its README has an `item:` line with the link to the work item in any tracker (GitHub, Azure DevOps, Jira, and others).
You paste the text of the work item into the chat. The agent writes paste texts for you in `outbox/` of the ticket, and you send them yourself.

```mermaid
flowchart LR
  plugin["balaur plugin<br/>rules, skills, scripts,<br/>config templates"] --> host["Claude Code"]
  repo["code checkout"] --> host
  wiki["repo/wiki<br/>config, rules, knowledge<br/>tickets/KEY: open tickets"] --> host
```

## 🌊 Flow: one tool for agent work

[Flow](docs/flow.md) is one script for small and large work, in a new project or in an old code base. For small work, one agent builds, the driver runs your tests, a fresh agent reviews, and you merge one pull request. For large work, you design with an agent first, and a fresh agent tests the design before the build.

## 🚀 Start

Install the plugin in one of these ways:

- **Any system with Claude Code:** run `claude plugin marketplace add alexradunet/forge-engineering`, then `claude plugin install balaur@balaur`.
- **Nix:** the flake gives `packages.<system>.default`, the command `engineering` (`passthru.marketplace` is the marketplace folder), and `overlays.default`. On NixOS, point the managed settings of Claude Code at the marketplace folder:

  ```nix
  environment.systemPackages = [ pkgs.engineering pkgs.nodejs ];
  environment.etc."claude-code/managed-settings.d/engineering.json".text = builtins.toJSON {
    extraKnownMarketplaces.balaur.source = { source = "directory"; path = "${pkgs.engineering.marketplace}"; };
    enabledPlugins."balaur@balaur" = true;
  };
  ```

[docs/baseline.md](docs/baseline.md) has the details of the managed settings install.

1. Open a session in your code checkout.
2. In the chat, say "set up balaur".
3. Answer the setup form: your branch pattern (`users/<your name>/{KEY}-{slug}`) and the path of your clone.

The Nix package puts the command `engineering` on the PATH. It is `balaur.mjs`: for example, `engineering board --all` shows the boards of all repositories.

To test a change, start a session with `claude --plugin-dir plugins/balaur`. A release is a push of `main` with a new version in `.claude-plugin/marketplace.json`.

Needs: Node.js 20 or later and Git.

Setup reads the repository first, so most answers are prefilled:

- the default branch and the branch pattern of your local branches, for example `users/alex/{KEY}-{slug}`,
- the path and the remote of your clone.

Then it creates the wiki folder `wiki/` in the repository when it is missing, seeds the config and rule pages, writes your values with a validated command,
and asks you to approve the files by hash.
It asks for the team size (small or large) and the response style, and writes the policy values for them. At the end, it offers the optional extras: the other policy values.

| Say | Result |
|---|---|
| "set up balaur" | First-time setup, or resume at the first open step |
| "check balaur" | `doctor` and the changelog of the current host |
| "refresh the balaur config" | Copy the new config templates after an update, and keep your personal values |
| "finish balaur setup" | Resume after a stop |

`balaur.mjs doctor` warns while `<user>` remains in `repo.branchPattern` or while the main checkout path is missing. Each `warn` line gives one exact fix command.

### 🔌 Hosts

The rules and the skills name host verbs, for example `host.title` (set the session title) or `host.spawn`
(start a session). The `sessionStart` hook adds the table of the host from `plugins/balaur/hosts/`,
which gives the tool or the manual step for each verb. When the host has no tool
for a verb, the agent tells you the manual step.

| Host | Start | Notes |
|---|---|---|
| Claude Code | The marketplace, the Nix flake, or `claude --plugin-dir plugins/balaur` | The hooks set the title. The context comes in numbered parts. |

Balaur 0.5.0 has one host and does not detect the host from the environment. `balaur.mjs context` prints the context, for a check.

Balaur 13.0.0 removed the VS Code Agents window host. Balaur 12.4.0 is the last version with it.

### 🔄 Update balaur

Without Nix, run `claude plugin marketplace update balaur`. With Nix, update the flake input and switch. A new session then loads the new plugin. When the update changed `plugins/balaur/templates/config/`, say "refresh the balaur config".

Before you remove `balaur` from Claude Code, delete the `statusLine` key in `~/.claude/settings.json` (or in `$CLAUDE_CONFIG_DIR/settings.json`) when the Balaur setup added it. Claude Code deletes the plugin data folder, and the status line command then fails after each message. `balaur.mjs doctor` has a `statusline` line that names the key.

A status line that you installed from a `--plugin-dir` session names another data folder, and the installed plugin does not refresh it. Install the status line from a normal session.

### ⬆️ Upgrade to 14.1.0

Balaur 14.1.0 removes the hash trust and `balaur.mjs run`. There is nothing to approve: delete the old `trust` folder in the user data folder if you want, it is not read. One change can need your action:

- A rule page of the wiki (`rules/*.md`) goes into each session with no approval. Review a rule change in the `git log` of `wiki/rules`.

### ⬆️ Upgrade to 0.5.0

Balaur 0.5.0 keeps the wiki and the tickets inside the repository. The wiki is the tracked folder `wiki/`, and an open ticket is the folder `wiki/tickets/<key>/` in its ticket worktree. A closed ticket is the page `wiki/tickets/<key>.md`. The command `bind` is gone, and `board` writes no file. The code binding of Shippable? ignores only the Markdown files and the manifests (`approvals/*.json`) of the ticket folder: keep only Markdown files there after Shippable?. To move an older wiki, copy its pages and its config into `wiki/` of the repository, and commit them. Finish or close each open ticket first.

To share the wiki, commit and push it with the repository. See [wiki.md](docs/wiki.md).

### ⬆️ Upgrade to 0.6.0

Balaur 0.6.0 removes parts that gave no feature in use. The config key `policy.gateGuard` is gone: a `policy.md` that still has it loads, and the key is not read. `doctor` has no `--fetch` option and no lines `plugin:version` and `unused:*`. The option `--host` is gone from each command and hook. The rule-change notice and the SessionEnd hook are gone: the files `<git dir>/balaur/rules-seen` and `<git dir>/balaur/rules-start/` are not read, and you can delete them. The session context comes in 3 parts. Balaur has no Windows and no PowerShell support.

### ⬆️ Upgrade to 0.7.0

Balaur 0.7.0 checks a push in a git pre-push hook. The hook file is `<git common dir>/hooks/pre-push`. The session start hook of Claude Code writes it in a repository with `wiki/balaur`, so start a new session after the update. `balaur.mjs doctor` shows it as `hook:pre-push`. Three things change for you:

- The hook checks each push of the clone, also your push in a terminal and a push of another tool. Your way out is `git push --no-verify` in a terminal. In a Claude Code session, the PreToolUse hook denies that form.
- A ticket is checked when the pushed commit changes its folder, also at a push of the base branch. A push that carries the folder of an open ticket needs its approvals.
- Commit the ticket folder before a push. A ticket folder that is on disk and not in the pushed commit stops the push.

Balaur 0.8.0: `balaur.mjs install-hook` writes the hook file with no Claude Code session. Run it in each clone where you push, also a clone that only a terminal or another tool uses. The setup runs it, and `doctor` names it.

Balaur does not replace the pre-push hook of another tool, and it writes no file when `core.hooksPath` is set: `doctor` warns, and the PreToolUse hook denies each push of a session there. The list of seen tickets is gone: the folder `<git common dir>/balaur/tickets/` is not read, and you can delete it. To remove the hook, delete the hook file after you remove the plugin: a session with the plugin, or `install-hook`, writes it again.

## 📦 Where things live

| Path | Content |
|---|---|
| `wiki/` | The wiki (`<wiki>`): a tracked folder of the code repository. A session reads and writes the wiki of its own checkout |
| `<wiki>/rules/` | Rules for each session: data rules |
| `<wiki>/balaur/config/` | Config: `repo.md`, `policy.md` |
| `<wiki>/tickets/<key>/` | The folder of an open ticket, in its ticket worktree. A closed ticket is the page `<wiki>/tickets/<key>.md` |

The wiki has the visibility of the repository. Use a private repository: the wiki can hold internal names and company rules, and each ticket folder goes to each clone.

## 🧩 Plugin layout

| Path | Content |
|---|---|
| `.claude-plugin/marketplace.json` | The marketplace for Claude Code. It has the version in 2 places. The plugin has no `plugin.json`: Claude Code takes the name from the folder and the version from the marketplace entry. `tests/packaging.test.mjs` keeps the versions the same and runs each hook command. |
| `plugins/balaur/context/` | The session rules, in a short form: `balaur` (paths, ticket sessions, host verbs, the Never rules, memory) and `style` (response style, "No AI tells", response shape). The `sessionStart` hook gives them to each session. `tests/context-budget.test.mjs` keeps the sizes. |
| `plugins/balaur/hosts/` | The verb table of the host: `claude.md`. The hook adds it to the context. The other part of the file (the feature documentation) stays in the file, and the agent reads them at the step. |
| `plugins/balaur/hooks/` | `hooks.json`: the hooks of Claude Code. `SessionStart` gives each session the paths, the ticket context, the `balaur` and `style` rules, and the company rules of `<wiki>/rules/`, in at most 3 parts of at most 9,000 characters (2 parts for a session without company rules). `SessionStart` also writes the git pre-push hook file of the gate guard. `UserPromptSubmit` sets the ticket title, and `PreToolUse` asks before an approval command and denies a push that skips the git hooks. See `Claude Code host` in [baseline.md](docs/baseline.md). |
| `plugins/balaur/skills/` | `ticket`, `agents`, `board`, `wiki`, `balaur-setup`, `writing` |
| `plugins/balaur/templates/` | The config templates (`config/`) and the rule pages (`rules/`) |
| `plugins/balaur/scripts/` | `balaur.mjs` (init, config, lint, board, install-hook, local-key, worktree, gate-open, gate-approve, hook, context, doctor, detect, seed, statusline) |
| `docs/` | [config.md](docs/config.md) (config format), [wiki.md](docs/wiki.md) (sharing and scripts), [evaluation.md](docs/evaluation.md) (behavioral runs: `npm run eval` gives the cases of `tests/evals/` to a real agent session), and [baseline.md](docs/baseline.md) (the host features that balaur uses) |
| `AGENTS.md` | [Rules for agents that develop balaur](AGENTS.md): docs-first checks, tests, and file format |

## 🧩 Skills

| Skill | Use |
|---|---|
| `ticket` | One folder per work item in `wiki/tickets/<key>` of its worktree, full research and investigation, review gates, code map, evidence, paste texts. `SKILL.md` is short, and the steps of each phase are in `phases/`. |
| `agents` | Implementer sessions in worktrees, reviewer subagents, the cold read of gate documents, hand-off, session status |
| `board` | "Show the board" in any session: ticket status and session titles |
| `wiki` | Query, record, and lint the repository wiki |
| `balaur-setup` | "set up balaur", "check balaur", "repair balaur", "finish balaur setup", "refresh the balaur config" |
| `writing` | One source for the writing rules: modes, precedence, and the AI writing pattern catalog. Say "humanize this" or "check the writing". |

## ✍️ Writing rules

balaur combines three rule sets:

- ASD-STE100 Simplified Technical English for all text.
- An ADHD response shape for chat ([i-have-adhd](https://github.com/ayghri/i-have-adhd), MIT).
- 26 AI writing patterns ([humanizer](https://github.com/blader/humanizer) 3.1.0, MIT), for example "not X but Y", one-line closers, and em dashes.

The [`writing` skill](plugins/balaur/skills/writing/SKILL.md) decides which rules apply to each kind of text:

| Text | AI pattern check | Formatting |
|---|---|---|
| Chat replies | Short list in the `style` rule | Emoji headings |
| Ticket documents, config | Strong tells | Plain ticket style: emoji only for a state, no bold labels |
| Wiki pages and lessons | Full pass | Plain: no emoji, no bold labels |
| Paste texts, change request text, tracker comments | Full pass | Target format, plain |

No mode allows em dashes or en dashes in prose. License texts are in [NOTICE.md](plugins/balaur/skills/writing/NOTICE.md).

## 🎫 Ticket work

1. Open a new session. Give a key and the link of the work item, with the pasted text, for example "start APP-42 https://example.com/APP-42" and the text of the item. Or say "resume APP-42".
   The session gets its title first (see Session titles below).
   The key is what you type. When you give none, say "new local ticket": `balaur.mjs local-key` gives the key `L-<n>`.
   The link goes to `item:` in the ticket README. Balaur never opens it.
2. Balaur names the worktree and the branch. `balaur.mjs worktree APP-42 --summary "<goal>"` gives the branch
   from `repo.branchPattern` and the folder `<repo>.worktrees/<key>-<slug>`:
   - Session on the main checkout: after one "yes", the agent creates the worktree and moves the session there (`EnterWorktree`).
   - When a worktree of the ticket exists, the agent continues there.
3. Every new ticket uses `workflow: full-v4`, with no sizing question:
   research → scope interview → scope check in chat →
   investigation (🛑 diagnosis stop) → plan → **Planned?** → implement → Evidence Testing → **Shippable?**.
   When `policy.evidenceOnDeployedEnv` is `true`, Evidence Testing runs after the push.
   A small fix has the same phases and gates. Its documents are shorter.
4. Read the gate document, and add your comments in the chat. One explicit user approval covers the
   displayed file and revision set, recorded in a SHA-256 manifest. `balaur.mjs gate-open <key> <gate>` builds that set, writes the manifest and the snapshot, sets the gate to `in-review`, and prints the form text. `balaur.mjs gate-approve <key> <gate> --answer "<your exact answer>" --method form|chat`
   accepts only `approve` in the form or the whole text `approve <gate>` in chat, and refuses a changed document or manifest. It checks the manifest and the documents, then records the approval in the README and in `approvals/history.md`. When a write fails, it restores both files.
   Unavailable sources and test gaps are recorded, not treated as safety evidence.
5. At Implement, the `agents` skill reuses a suitable current worktree. It starts another session only when needed.
6. After the **Shippable?** GO, the agent pushes the branch. You open the pull request in your host and paste its URL into the chat. The agent records it in `changes` of the README. QA handover runs only when configured.
   Say "close APP-42"; **Learned?** approves distillation into wiki pages and the Close commit.

```mermaid
flowchart LR
  R[Research, interview] --> S[Scope check in chat] --> I[Investigation] --> P{{Planned?}}
  P --> C[Implement] --> E[Evidence Testing] --> SH{{Shippable?}} --> L{{Learned?}}
  I -. the scope is wrong .-> S
```

| Gate | You approve | It holds |
|---|---|---|
| **Planned?** | `story.md` and `plan.md` | The problem, the scope, the acceptance checks, your interview answers, the history, and the open questions; the diagnosis, the steps with their files, the tests, the deployed checks, the risks, and the decisions |
| **Shippable?** | `review.md` | What changed, the tests that ran, and the findings of the adversarial review |
| **Learned?** | `close.md` | What you now know, and the wiki changes |

A manifest can also list `evidence/` files that you must see in an exact revision.
Before a gate opens, a subagent without the session history reads the gate document (the cold read).
It gives a paraphrase and the terms that it cannot resolve, and the session corrects the document before you see it.

The gate guard has 2 parts. The git pre-push hook (`balaur.mjs pre-push`) checks each push of the clone: for each pushed commit with ticket work, it checks the approvals of Planned? and Shippable? in the ticket folder of that commit, and that the code of the commit is the code of the Shippable? approval (the patch-id in the manifest). A push of only ticket documents gets no code check. A push can remove only the folder of a closed ticket, and it then changes only wiki pages.
When an approval is missing or stale, the hook stops the push and names each finding. When the README of the ticket cannot be read, it stops the push.
The PreToolUse hook is the second part. It always asks you before `balaur.mjs gate-approve`. It denies a push that skips the git hooks (`--no-verify`, `core.hooksPath`), and it writes the hook file again when it is old. Only the environment variable `BALAUR_GATE_GUARD` (`deny`, `ask`, or `off`) changes its answer to a push. The git hook does not read that variable, and no value turns the approval question off.
The guard is a net and not a wall: the written rules stay in force. [baseline.md](docs/baseline.md) names its gaps.

Plan checks: `balaur.mjs lint` checks the paths of a plan (`plan-path`), its Baseline and Control lines (`plan-baseline`), and the plan review (`plan-review`). `gate-open` runs them before Planned?.
`policy.planReview` (`off`, `attacker`, or `panel`) sets the review of the plan by subagents before Planned?. `policy.styleRules` adds the response style rules to each session. A missing key means `true`.

### 🕰️ Older tickets

Balaur 12 reads only `workflow: full-v4`. It has no convert code. `balaur.mjs lint` reports a ticket with another layout as a read error.
The session-start hook shows the error, and the gate guard denies a push for that ticket.
Finish a `full-v3` ticket with Balaur 10.1 before you update. Finish or archive an older ticket with Balaur 7.6.
Resume reports missing or stale approval evidence and blocks only the affected action, not unrelated read-only work.
See the [ticket workflow contract](plugins/balaur/skills/ticket/SKILL.md#-workflow).

Before edits, builds, or fixtures, Balaur checks the actual worktree and resolves its baseline.
An explicit required commit takes priority over the ticket branch and the configured base branch.
Exact-commit proofs require HEAD equality. Resumed implementation can retain verified task changes above its baseline.
Balaur never resets a branch or changes approved documents to repair a mismatch.
See the [worktree selection checks](plugins/balaur/skills/agents/SKILL.md#select-the-execution-worktree).

The agent never merges. It calls no tracker, no change request host, and no CI. It gives you paste texts, and you send them. A native Claude Code deny rule `Bash(gh pr merge:*)` in your user settings adds a hard stop for a merge.

### 📄 Ticket documents

A ticket has about 7 Markdown files, and each fact has one home. A file starts to exist when its phase starts.

| File | Content |
|---|---|
| `README.md` | The state: frontmatter and the Now card |
| `story.md` | Planned?: problem, scope, acceptance checks, answers, history, open questions |
| `plan.md` | Planned? (with `story.md`): diagnosis, steps, tests, checks, risks, decisions |
| `review.md` | Shippable?: changes, tests run, review findings |
| `proof.md` | Evidence Testing: one check for each changed behavior, with its result (in the Shippable? set by default) |
| `journal.md` | The dated log: work, decisions, problems, and finished steps |
| `map.md` | The code map: components with their layer, flow, data, tests, terms |
| `close.md` | Learned?: what you now know, and the wiki changes |

- A ticket document is plain: no emoji in a heading, no bold labels, and no section without content.
  An emoji shows only a state: 🟡 🔴 🟢 for the ticket and a risk, and 🟢 🔴 ⚪ for a check result.
- A gate document starts with a summary of at most 150 words: the key fact, the change, what the agent needs from you,
  and at most 3 decisions with a recommended answer. The whole document has at most 1,500 words. Longer material goes to `evidence/`.
- The approval form shows only the summary. At a later review, it shows only the changes since your last review
  (`balaur.mjs gate-open` prints them and saves the version that you saw; `--dry-run` writes nothing).
- `balaur.mjs lint` warns when a summary is missing or too long, a document is over its budget, or a section is empty.
- `proof.md` is not in `review.md`. By default, Evidence Testing finishes before Shippable? opens, `gate-open` needs `proof.md` with no `open` and no `failed` check, and a changed `proof.md` makes Shippable? stale. With `policy.evidenceOnDeployedEnv: true`, Evidence Testing runs after the push, and `proof.md` stays outside the manifests.

### 📍 Where a ticket is

- The Now card at the top of each ticket README shows the state, the phase, the open gate, the next step,
  who the ticket waits on, what is done, and the date. `balaur.mjs lint` warns when the card
  does not agree with the frontmatter.

### 🏷️ Session titles

Each ticket session has the title `<KEY> - <state> - <goal>`, for example `APP-4211 - 🟡 - Review invoice export fix`.
The title has less than 60 characters. Keys of one project have the same width, so the goals line up in the sessions list.

| State | Meaning |
|---|---|
| 🟡 | A gate or a question waits for you |
| 🔴 | A failure stops the work |
| 🟢 | The last gate is approved, and no gate is open |
| ▶️ | The agent works |
| ⏳ | The work waits for an outside event, for example a review or a build |
| ✅ | The ticket is closed |

The plugin has a `SessionStart` [hook](plugins/balaur/hooks/hooks.json).
When a session starts, `balaur.mjs hook session-start` finds the ticket from the session folder, the branch,
or the key in the first prompt. It gives the agent the title, the Now card, and the worktree step.
The context ends with the line `End of Balaur context.`. When that line is missing, each skill runs
`balaur.mjs context`, which prints the same context. The hooks set the title with `sessionTitle`.

### 👥 People on a ticket

The ticket README keeps a `people:` list of everyone you work with on the ticket.
Each entry has a name or handle, a role, the ask, and one status:
`to-contact` → `drafted` → `waiting` → `reply-in` → `done`, plus `follow-up`.
The agent updates the list when you add a colleague question, draft a message, send it, or get a reply.
After more than 3 working days in `waiting`, it suggests a follow-up but changes the status only when you agree.
The board (`board` and `board --json`) lists these long waits.
The list is outside approval manifests, so a status change never reopens a gate.
See [People](plugins/balaur/skills/ticket/SKILL.md#-people).

## 📋 Ticket overview

Say "show the board" or "my tickets". The agent reads the README frontmatter of each ticket
and groups the tickets by state: 🟡 Needs me, 🔴 Blocked, 🟢 Go, ▶️ Active, ⏳ Waiting, ✅ Done.
`balaur.mjs board` prints the same view and writes no file. It lists the tickets of all worktrees of the repository.
`balaur.mjs board --all` shows the boards of this repository and of the other repositories in the parent folder that have `wiki/balaur/config`, with the 🟡 tickets of all repositories first. It writes no file. Each ticket has a `resumeFolder` in the JSON: the folder where its session starts.
Each row shows the session title, the open gate, the next step, who the ticket waits on, and the days since the update.

`balaur.mjs board --json` gives the same data to agents. The board is a text table in the chat: Balaur has no board page. Ticket README files remain the source of truth.

The reader supports the [ticket template](plugins/balaur/skills/ticket/templates/README.md):
scalar fields, comments, quoted strings, folded text (`>`), literal text (`|`), and flat object lists
for `gates`, `changes`, and `people`. Text blocks support strip (`-`) and keep (`+`) chomping.
Lists can use inline arrays, inline objects, or indented fields.
YAML anchors, tags, and explicit block indentation indicators are not supported;
lint reports them as read errors. Existing tickets need no rewrite for supported YAML forms.
A ticket without `workflow: full-v4`, or with a `track` value, produces a read error.
CLI validation and the board use the shared parser in
[`scripts/lib/ticket.mjs`](plugins/balaur/scripts/lib/ticket.mjs).

## 🧭 Board

Say "show the board" in any session: a session in the main checkout or a ticket session.
The `board` skill answers questions about your tickets and the other sessions, so you do not have to open each session.
A question that names a key does not start or resume that ticket.

| Say | Result |
|---|---|
| "Show the board" | A text table in the chat: the count for each state, then one row for each ticket, with the tickets that need you first |
| "Show all boards" or "What needs me" | The 🟡 tickets of all repositories, then one table for each repository, with the command to resume each ticket |
| "What did we do on APP-42?" | The Now card, the latest journal entries, and the session link |
| "What must I approve on APP-42?" | The summary of the open gate document |
| "Fix the session titles" | Renames stale ticket session titles |

The board does not edit code, ticket documents, or wiki pages. It writes no file.
It never approves a gate and never answers a question of a session for you,
because an approval covers the exact revision that the ticket session shows.
It never merges, pushes, or calls an external tool.
To start a ticket, send its key and link in a new session. To tell a ticket session something, type it in that session.
See the [board skill](plugins/balaur/skills/board/SKILL.md).

The board is a skill, not a custom agent: a skill is portable and runs in any session.

## 🔎 Local validation

```sh
node "<plugin>/scripts/balaur.mjs" lint [--wiki "<path>"] [--json] [--fix]
```

Default lint is read-only. It checks ticket metadata, workflow/gate agreement,
approval revisions, and canonical wiki metadata without inferring workflow, state,
or approval. Findings name the file, line when available, code, severity, and remedy.
Invalid input fails without hiding valid files.
Errors exit 1; warnings alone exit 0.
Index membership, semantic contradictions, HTTP retrieval, and claim truth remain
manual checks; lint does not prove them.

Explicit `--fix` only adds a missing final newline in an **unapproved** `*.draft.md`
whose metadata explicitly says `status: draft`,
preserving all other bytes and line-ending style. Direct and combined approval
references protect drafts from repair. Each repair is reported and appended to the
ticket's `repair-log.jsonl` with `started`/`applied` rows and before/after hashes;
a second pass changes nothing. It never repairs stale
approvals, changes a workflow, deletes pages, or publishes content.
See [validation and source limits](docs/wiki.md#local-validation-and-source-limits).

## 📚 Shared wiki

Edit config directly in `<wiki>/balaur`. Git handles versioning and shared updates.
The `git log` of the wiki is the review record. See [wiki.md](docs/wiki.md).

## 🛠️ Develop

- Read [AGENTS.md](AGENTS.md) first. Before you change how balaur uses a host feature, read the changelogs
  of Claude Code since the [baseline](docs/baseline.md), and the feature page. Use a native feature when one exists.
- `npm test` runs the tests.
- [Behavioral evaluation](docs/evaluation.md) describes manual runs through the
  supported harness, trace evidence, and execution approval. Deterministic fixtures
  and document checks do not establish model compliance; do not claim a behavioral
  pass without the required harness run evidence.
- To test a local checkout, run `claude --plugin-dir plugins/balaur`.
  First disable an installed balaur plugin, so that the session loads only the local copy.

## 📄 License

[MIT](LICENSE)
