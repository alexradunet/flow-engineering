# 🤖 Balaur plugin: rules for agents

This repository holds the `balaur` agent plugin for Claude Code. Its paths in this file are relative to the repository root.
A push of `main` is a release: Nix users get it at their next flake update, and marketplace users at their next marketplace update.
Balaur calls no external tool: no tracker, no change request host, no CI. Balaur has no web part: no page, no server, no browser view. The board is a text table in chat. A ticket links to its work item with `item:` in its README.
The core holds no provider name.
Balaur adapts to the code repository as it is: put each fix for a gap into balaur.
Balaur must stay as native to its host (Claude Code) as possible. It changes often,
so your memory of a host feature can be old.

## 🌊 Flow is not a part of the plugin

Flow (`flow/flow.mjs`, [docs/flow.md](docs/flow.md), `tests/flow.test.mjs`) is a separate tool in this repository. It names harness commands, and it pushes the branch of a task.
The plugin rules of this file do not apply to it: "no external tool", "no provider name", the 5 docs checks, and the baseline. Its files are not in `plugins/balaur/`, so a change of Flow is not a release of the plugin.

## 🔎 Docs first: do these 5 checks before each Balaur change

1. **Changelog.** Read the Claude Code changelog (https://code.claude.com/docs/en/changelog).
   Read each entry after the version that [docs/baseline.md](docs/baseline.md) names as read.
2. **Feature pages.** Read the current page of each feature that the change touches: the Claude Code docs
   (the index of all pages is https://code.claude.com/docs/llms.txt, and a page URL with `.md` gives Markdown).
3. **Live tools.** Compare the tool names, parameters, and limits with the tool descriptions in your
   session (for example `AskUserQuestion`, `EnterWorktree`, `ListAgents`, `SendMessage`).
   When the docs, the live tools, and a Balaur file do not agree, tell the user the difference.
4. **Baseline.** Update [docs/baseline.md](docs/baseline.md): the versions, the date,
   the native features that Balaur uses, the known gaps, and the results of the click-checks.
5. **Native first.** Before you add a Balaur part (a script, hook, template, rule, or skill step),
   look for a native feature. Each Balaur part has one line "Why not native" in the baseline.

## 🧪 Test

- Run `npm test` in this folder (Node 20 or later). It runs the test files in the `test` script of `package.json`.
  With Nix, run `nix flake check -L`.
- `npm run eval` runs the behavioral cases of `tests/evals/` with a real agent session ([docs/evaluation.md](docs/evaluation.md)). Each run is a paid model run: ask the user first. Run the cases that a change of a rule, a skill, or a hook can affect, and write the result in `docs/evaluation.md`.
  Add each new test file to that script.
- For a change of Balaur itself, run the paid evals before you open Shippable?: a later commit with the eval result changes the code, and the code binding of Shippable? then denies the push.
- The CLI tests use `--cwd <repo root> --wiki <temporary folder>`.
- A test never gives `sessionStart` or `preTool` a folder of this checkout. Both write the git pre-push hook file of the repository of the event folder, and a hook file with code of a work in progress then checks each push of the clone. Use a temporary repository. After a test run, `<git common dir>/hooks/pre-push` of this clone must be as it was.
- Keep the strings that `tests/agents.test.mjs` and `tests/fixtures/scenarios.json` require,
  or change the test and give the reason.

## ✍️ Files

- Use LF line endings, UTF-8 without a BOM, and a final newline.
- Write plugin text in ASD-STE100 Simplified Technical English (the `writing` skill).
  Do not use em dashes, en dashes, or a double hyphen in Markdown (`tests/writing.test.mjs`).
- The plugin folder is `plugins/balaur/`. It has `skills/`, `hooks/hooks.json`, `hosts/`, `context/`, `scripts/`, and `templates/`.
- The folder has no `.nix` file: the flake loads each `.nix` file below `modules/`.
- `plugins/balaur/skills/ticket/SKILL.md` and `templates/` are the `full-v4` layout. It is the only ticket layout: Balaur reads no other marker, and it has no convert code.
- The plan checks (`scripts/lib/gate-checks.mjs`) read the sections **Steps** and **Checks** of `plan.md`, **Components** of `map.md`, and the line labels `Files:`, `Baseline:`, and `Control:`. Change a template and the checks together (`tests/gate-checks.test.mjs`).
- The version is in `.claude-plugin/marketplace.json`, in 2 places (`metadata.version` and the plugin entry). Change both together: `tests/packaging.test.mjs` keeps them the same.
- Never commit a credential or a personal path in a plugin file. A ticket folder and the checkout row of `repo.md` hold paths of the machine: this rule is for plugin files only.
- `scripts/lib/layout.mjs` is the only place that knows where the wiki is: the tracked folder `wiki/` of the checkout (`<wiki>`), with the config in `<wiki>/balaur/config`. An open ticket is `<wiki>/tickets/<key>/`, and the state is in the Git common directory (`<git common dir>/balaur`): the key counter. The git pre-push hook file of the gate guard is `<git common dir>/hooks/pre-push`. Write `<wiki>` in plugin text.
