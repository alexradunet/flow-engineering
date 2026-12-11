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
- A test does not depend on the machine. It uses its own home folder, its own git settings, and the Node that runs it.
- No test starts an agent, so no test is a paid run.

## 🧱 Design rules

- The script makes each commit, runs the check, and pushes. An agent edits files and calls the script.
- The script starts no agent, and it deletes no file of the user.
- Each session can start fresh. What must survive is in the task file or in the wiki.
- A reader (a reviewer, or a fresh reader of a design) can change only its own section of the task file.
- Prefer to remove a part over adding one. Flow must fit in the mind of one developer.

## 🔓 No lock-in

The script gives the same output for the same files and the same commands, in each harness and with each model. What a model writes can differ. A step that only one harness, one model, one provider, or one tool can do is a defect.

- **Standards.** Flow uses open formats: the Agent Skills format, `AGENTS.md`, Markdown, and JSON. A file that one harness needs (a link, a pointer) holds no rule of its own.
- **Names.** The skill folder names no agent program, no model, and no provider of models. It names a backend only in an example. The script prints the name of a backend or of a tool only when it comes from a file of the repository. The frontmatter of the skill has only `name`, `description`, and `compatibility`.
- **Properties, not mechanisms.** Ask for what must be true, not for a feature. "A reader with a new context" is a property. A sub-agent, a hook, a slash command, a plan mode, and the memory of a harness are mechanisms. A page names a mechanism only as one way to get a property.
- **The floor.** A session needs 3 abilities: to read a file, to write a file, and to run a command. A job that needs more says what the user does by hand, so the task goes on.
- **Actions, not tools.** A capability names actions. The repository records which backend, and never how to reach it. Each session finds its own way with the tools that it has.
- **The script.** It needs only Node, git, and the shell of the system for the check command. It calls no model, no API of a provider, and no program of a code host.
- **The weakest agent.** Each job is a numbered list, and each number is one action. Each command is written in full. Each job says what the script tests to end it, and what the script cannot test.
- **Evidence.** A rule names its evidence. A finding from one harness or one model is marked as such where a document uses it, until a second one confirms it.
- **Claims.** A document says "works in" only for a harness, a model, or a system in which one real task reached `ready` through the skill. For each other one it says "made for".
- **Development.** The tests need only Node and git. Nix is optional.
- **Words.** A harness is the agent program. A provider is the service that runs a model. A backend is the place behind a capability. A tool is what a session uses to reach a backend.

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
