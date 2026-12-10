---
name: balaur-setup
description: Set up, check, repair, resume, or refresh balaur for a repository. Detects the default branch, your branch pattern, and your main clone; creates the wiki folder of the repository (wiki/) when it is missing; seeds the config (repository, policy) and the rule page; sets your personal values; and offers the optional extras (policy values). Use when the user says "set up balaur", "configure balaur", "check balaur", "repair balaur", "finish balaur setup", "resume balaur setup", or "refresh the balaur config".
disable-model-invocation: true
---

# 🔧 balaur setup

> When your context has no `End of Balaur context.` line, or a `Balaur context part <i> of <n>` part is
> missing or has a different id, run `node "<plugin>/scripts/balaur.mjs" context` first and follow its output. `<plugin>`
> is two folders above the folder of this file. When the command fails, read
> [balaur.md](../../context/balaur.md) (the `balaur` rule), and [style.md](../../context/style.md) (the `style` rule) unless `policy.styleRules` is `false`.

One chat sets up balaur for the repository of the session. The plugin holds the config templates.
The config lives in the wiki of the repository (`wiki/balaur/config`), and it goes to each clone.
Balaur calls no tracker, no change request host, and no CI tool, so setup needs no login and no credential.

At the end of setup, each item below is true:

- The wiki exists in the repository, and it holds the two config files (`repo.md`, `policy.md`) and the rule page.
- `repo.branchPattern` holds your name, not `<user>`. `doctor` shows no `config:placeholder` line.
- The first **Checkouts** row is your main clone. `doctor` shows no `config:checkouts` line.

## 📁 Commands

`<plugin>` is the folder two levels above this `SKILL.md`. Use the absolute,
resolved path in each command.
`<F>` below means `node "<plugin>/scripts/balaur.mjs"`.

| Command | Use | Writes |
|---|---|---|
| `<F> where --json` | Repository, worktree, wiki, and config folder | nothing |
| `<F> detect` | Host, default branch, key hints, your branch pattern, wiki state, and suggested values | nothing |
| `<F> doctor` | Read-only check of the whole setup: the tools, the wiki, the config files, placeholders, and the base branch | nothing |
| `<F> init` | Create `wiki/index.md` and the folder `wiki/balaur/config` in the repository. It runs no `git init`. | the wiki folder |
| `<F> seed [--force]` | Copy the config templates to `<wiki>/balaur/config`, and the rule page to `<wiki>/rules` | the wiki folder |
| `<F> config set <file>.<key>=<value> ...` | Set frontmatter values. Validates first; writes nothing on a problem | the wiki folder |
| `<F> config row checkouts <name> [cells...] [--delete]` | Add, replace, or delete a row of the **Checkouts** table | the wiki folder |
| `<F> config --json` | Read the config | nothing |
| `<F> install-hook` | Write the git pre-push hook file of the gate guard for this plugin folder. It takes no `--wiki`. It exits 1 for the hook of another tool or `core.hooksPath`. | `<git common dir>/hooks/pre-push` |

- Add `--wiki <dir>` to a command to use another wiki folder for one call.
- Put each `config set` assignment and each table cell in double quotes. This keeps `{KEY}`, spaces, and `@` safe in every shell.
- `config set` adds quotes to a value that starts with `{`. A cell cannot hold `|`.
- Show the user each change of `config set` and `config row`. The wiki is tracked, so `git diff` shows it.

## 🧭 Pick the flow

Run `detect` and `doctor` first. Then pick one flow and tell the user which one.

| Signal | Flow |
|---|---|
| The user says "check balaur" or "repair balaur" | ✅ Check or repair |
| The user says "refresh the balaur config", or a balaur update changed `templates/config/` | 🔄 Refresh the config |
| `wiki.exists` is false and `wiki.config` is empty | 🚀 First-time setup |
| The wiki exists, but `doctor` shows a `fail` or `warn` | ⏯️ Resume |
| `doctor` is clean | ✅ Check, then offer the 🧩 Optional extras |

State the progress at each step, for example "step 4 of 8 done".

## ✅ Check or repair

1. Run `doctor`. Report each `fail` and `warn` line with its fix.
2. Read the changelog of the current host (the feature section of `<plugin>/hosts/claude.md` has the links). Report each change that affects plugins, sessions, worktrees, hooks, or custom agents.
3. When a line needs a fix, continue with ⏯️ Resume.

## 🚀 First-time setup

### Step 1. Detect

Run `detect` in the main checkout. Do not ask for anything that `detect` already shows. Tell the user, in one short list:

- the host (`repo.host`) and the remote,
- the default branch (`repo.defaultBranch`),
- the branch pattern of your local branches (`repo.branchPattern`), for example `users/alex/{KEY}-{slug}`.

### Step 2. Wiki

When `wiki.exists` is false, show the path `<top>/wiki`, and ask for approval. Then run `init`. It makes `wiki/index.md` and `wiki/balaur/config`, and it changes no other file.
Ask no question about a wiki remote: the wiki goes to the remote of the repository.
A repository with a wiki usually has its config already. Then skip to step 4, and set only your personal values.

### Step 3. Seed the config

Show the files that `seed` writes, and run `seed` after approval.

- `<wiki>/balaur/config/repo.md` and `policy.md`,
- `<wiki>/rules/data.md`, only when `<wiki>/rules` is missing.

`seed` keeps existing files. Use `--force` only after the user agrees to replace `repo.md`.
`seed` never replaces `policy.md` or a rule page.

### Step 4. Your values

These values differ for each user. Ask for them in one form. Prefill each field from `suggestion.values`.

| Key | Prefill | Why balaur needs it |
|---|---|---|
| `repo.branchPattern` | `values.repo.branchPattern`, else `users/<your name>/{KEY}-{slug}` | The branch names of implementer sessions. Replace `<user>` with your name. |
| main checkout | `values.checkouts[0]` | The name, the path, and the remote of your main clone. |

1. Write the branch pattern: `<F> config set "repo.branchPattern=<pattern with your name>"`.
2. Write the main checkout: `<F> config row checkouts "<name>" "<path>" "<remote>"`. With the name of the template row, this replaces that row.
3. Ask whether the work also uses other clones. Add one row for each. Leave `baseBranch` empty when it is the default branch.
4. Ask for the name of the change request: `PR`, `MR`, or `none` (a repository with no change requests: the push goes to the base branch). Write it with `<F> config set "repo.changeName=<value>"`. Check `repo.baseBranch` against the default branch.

When a command reports a problem, show it, ask for a corrected value, and run it again.
Keep the values of an existing wiki config unless the user asks to change them.

### Step 5. Team size

Ask for the team size and the response style. Use one `host.ask` form with 2 questions. Never answer for the user.

1. Team size: `small` (solo, or a team of 5 or less), or `large` (a large team with QA and deployed test environments).
2. Response style: the response style rules of the plugin (Simplified Technical English, no AI tells, the ADHD response shape) in each session. The answer is `on` or `off`.

Show the values, then write them with one command. `styleRules` is `true` for `on`, and `false` for `off`.

- small: `<F> config set "policy.planReview=attacker" "policy.scopeComment=false" "policy.evidenceOnDeployedEnv=false" "policy.qaHandover=false" "policy.styleRules=<true|false>"`
- large: `<F> config set "policy.planReview=attacker" "policy.scopeComment=true" "policy.evidenceOnDeployedEnv=true" "policy.qaHandover=true" "policy.styleRules=<true|false>"`

Tell the user what the 3 large-team values do:

- `scopeComment`: after the scope check, balaur drafts a comment with the scope for the reporter.
- `evidenceOnDeployedEnv`: the proof of the change runs after the push, on a deployed environment.
- `qaHandover`: after the merge, balaur drafts a QA handover comment.

The user can change each value. `planReview: panel` (3 reviewer subagents) also exists, and no team size sets it.
The values are in `policy.md`, and the commit is their record. Keep the values of a policy that a team already shares, unless the user asks to change them.

### Step 6. Check the values

Run `doctor`. Fix each `config:placeholder` and `config:checkouts` line with step 4.
Do not continue to step 7 while `<user>` remains in `repo.branchPattern`. `worktree` refuses that pattern.

### Step 7. Finish

1. Run `install-hook` in each clone of the Checkouts rows on this machine (`--cwd "<path>"`). Report each exit 1 with its text. Do this also when no Claude Code session runs there. Use `<F>` of the installed plugin, not of a development checkout: the hook file names that folder.
2. Run `doctor`. It must show no `fail` line.
3. Offer the 🧩 Optional extras.
4. Tell the user to commit the wiki: `git add wiki`, then `git commit`.
5. Push only when the user asks and approves the exact command.
6. Tell the user: "Say `start <KEY>` to begin a ticket, or `new local ticket`."

## 🔄 Refresh the config

Use this flow when a balaur update changed `templates/config/`. Keep `policy.md` and the rule page.

1. Run `config --json` and save your personal values: `repo.branchPattern`, `repo.changeName`, and the **Checkouts** rows. 
2. Recommend a commit first, so that `git diff` shows the refresh.
3. Run `seed --force` after approval. It replaces `repo.md`.
4. Re-apply the saved values with `config set` and `config row` (step 4).
5. To refresh `policy.md` or the rule page, show the diff against `<plugin>/templates/`, and copy the file only after approval.
6. Run step 6 (check).

## ⏯️ Resume

A setup can stop at any step. Find the first open step from `detect` and `doctor`, and continue there.
Do not repeat a step that is already done. Do not ask again for values that the config already holds.

| `doctor` or `detect` shows | Continue at |
|---|---|
| `fail wiki` | Step 2 (wiki) |
| `warn config:<kind>.md Missing` | Step 3 (seed) |
| `warn config:placeholder` or `warn config:checkouts` | Step 4 (your values) |
| `fail config` | Show the error. Fix the value with `config set`. |
| `warn hook:pre-push` | Step 7 (run `install-hook`) |
| no `fail`, no `warn` | Step 7 |

## 🧩 Optional extras

Offer the extras in one form after setup, or when the user asks. Each one is optional. Skip each one that is already done.

### Policy values

The `policy.md` already holds the hook sections and the values. Step 5 sets `planReview`, `scopeComment`, `evidenceOnDeployedEnv`, `qaHandover`, and `styleRules`.
Show the current values, and change one only when the user asks. Step 5 does not set these keys:

- `noMergeWeekdays`: days with no merge, for example a release day.
- `maxImplementers`: the maximum number of implementer sessions. The default is 6.
- `adversarialReviewModel`: the reviewer model. Empty means a model family different from the author.

Write a change with `config set`, for example `"policy.maxImplementers=4"`.
A hook can add steps and make rules stricter. It can never weaken a core rule.

### Status line (Claude Code only)

Ask the status line as its own question of the extras form, only in Claude Code. A form has at most 4 questions: when the form already has 4, ask the status line in a second form. It shows the ticket of the folder, its open gate, and the 🟡 tickets of other repositories in the prompt bar.
Skip the question when the `statusline` line of `doctor` says that `statusLine` exists.
After a yes, run `<F> statusline --install --data "${CLAUDE_PLUGIN_DATA}"`. Claude Code fills in the path of the plugin data folder in this command. The command writes a small script in that folder and adds `statusLine` to the user settings. It changes nothing when `statusLine` exists. Show its output.

### Board

Tell the user: say "show the board" in any session. The `board` skill shows the state of each ticket and keeps the ticket session titles current. There is nothing to set up.

## 📏 Rules

- Never put a secret in a config file or in the wiki.
- Ask before each write to the wiki: show the command and the files that change.
- A config value that all users share changes in the balaur repository (`templates/`), not only in one wiki.
  Then each user runs 🔄 Refresh the config.
- Never call a tracker, a change request host, or a CI tool.
- The gate guard is a git pre-push hook file (`<git common dir>/hooks/pre-push`). `install-hook` (step 7) and the session start hook write it in a repository with a wiki, and `doctor` shows it as `hook:pre-push`. Git does not copy it with a clone, so run `install-hook` in each clone. The file names one plugin folder: a session with another plugin copy writes it again with its own folder, and the check is the same. Balaur does not replace the pre-push hook of another tool.
- Only the user can loosen the gate guard. `BALAUR_GATE_GUARD=ask` or `BALAUR_GATE_GUARD=off` in the environment changes the answer of the PreToolUse hook to a push that skips the git hooks. The git hook does not read that variable. Never set that variable for the user, and never write it into a settings file.
