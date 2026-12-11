# 🌊 Flow: rules for agents

This repository holds Flow: one script that drives coding agents. One task is one branch and one pull request. The page [docs/flow.md](docs/flow.md) describes it.

## 📦 Files

- `flow/flow.mjs` is the tool. It has no dependency: keep it that way.
- `docs/flow.md` is the page for the user. Change it in the same commit as the behavior.
- `CHANGELOG.md` names each change that a user sees. Add a line in the same commit as the behavior.
- `tests/flow.test.mjs` has the tests. `tests/fixtures/flow-fake-agent.mjs` is the stand-in agent.
- `wiki/` is the memory of this repository. Read `wiki/index.md` before non-trivial work.
- `docs/research/` holds the evidence behind the rules. The skill `ai-orchestration-research` keeps it current.

## 🧪 Test

- Run `npm test` (Node 20 or later). With Nix, run `nix flake check -L`.
- Each new behavior of the tool gets a test with the stand-in agent.
- A test uses a new temporary repository. It never runs a git command in this checkout.
- No test starts a real harness, so no test is a paid run.

## 🧱 Design rules

- The driver runs each git command and the check. An agent only edits files.
- Each agent run starts fresh. What must survive is in the task file or in the wiki.
- An agent that only reads (a reviewer, a fresh reader, a design session) can change only its own sections of the task file.
- A harness is one command with a prompt. Put nothing in the tool that only one harness can do.
- A harness gets a default command only after a real headless run with this tool.
- Prefer to remove a part over adding one. The tool must fit in the mind of one developer.

## ✍️ Text

- Use LF line endings, UTF-8 without a BOM, and a final newline.
- Write short, plain sentences. Write no em dash, no en dash, and no double hyphen in prose.
- Never commit a credential or a personal path.

## 🔀 Changes

- A change of `main` needs a pull request. The user merges it.
- Do not push to `main`, and do not merge.
