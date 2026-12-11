# 🌊 Flow: rules for agents

This repository holds Flow: one skill that takes a coding agent through one task. One task is one branch and one pull request. The page [docs/flow.md](docs/flow.md) describes it.

## 📦 Files

- `.agents/skills/flow/` is Flow. It is all that a user installs.
- `.agents/skills/flow/SKILL.md` is the page for the agent. Keep it short: the script prints each instruction at its step.
- `.agents/skills/flow/scripts/flow.mjs` is the script. It has no dependency: keep it that way.
- `.agents/skills/flow/references/` has the page of the capabilities and the page of the setup.
- `docs/flow.md` is the page for the user. Change it in the same commit as the behavior.
- `CHANGELOG.md` names each change that a user sees. Add a line in the same commit as the behavior.
- `tests/flow.test.mjs` has the tests of the script.
- `wiki/` is the memory of this repository. Read `wiki/index.md` before non-trivial work.
- `docs/research/` holds the evidence behind the rules. The skill `ai-orchestration-research` keeps it current.

## 🧪 Test

- Run `npm test` (Node 22 or later). With Nix, run `nix flake check -L`.
- Each new behavior of the script gets a test. A test does the part of the agent with plain file edits.
- A test uses a new temporary repository. It never runs a git command in this checkout.
- No test starts an agent, so no test is a paid run.

## 🧱 Design rules

- The script makes each commit, runs the check, and pushes. An agent edits files and calls the script.
- The script starts no agent, and it deletes no file of the user.
- Each session can start fresh. What must survive is in the task file or in the wiki.
- A reader (a reviewer, or a fresh reader of a design) can change only its own section of the task file.
- The skill folder names no agent program and no backend. Its frontmatter has only `name`, `description`, and `compatibility`.
- A capability names actions, not tools. The repository records which backend, and never how to reach it.
- The documents name a harness as tried only after one real task reached `ready` through the skill in it.
- Prefer to remove a part over adding one. Flow must fit in the mind of one developer.

## ✍️ Text

- Use LF line endings, UTF-8 without a BOM, and a final newline.
- Write short, plain sentences. Write no em dash, no en dash, and no double hyphen in prose.
- Never commit a credential or a personal path.

## 🔀 Changes

- A change of `main` needs a pull request. The user merges it.
- Do not push to `main`, and do not merge.

## Flow

This repository uses Flow: one task, one branch, one pull request.
When the user asks for a task with Flow, read `.agents/skills/flow/SKILL.md` and follow it.
The file `.flow.json` says where tickets and pull requests live.
