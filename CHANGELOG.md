# Changelog

Each change that a user of Flow sees is in this file. The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Before 1.0, each release can change the commands, the settings, the prompts, and the format of the task file.

## [Unreleased]

### Changed

- The minimum is Node 22, not Node 20. Node 20 is past its end of life, and the tests were not run on it.

## [0.0.1] - 2026-12-11

The first release.

### Added

- The commands `flow start`, `flow design`, `flow build`, `flow map` (experimental), `flow status`, and `flow clean`.
- `flow --version`, and `--help` for each command.
- The harnesses `claude` and `pi`. Each other harness is a setting in `.flow.json`.
- The key `setup` in `.flow.json`: a command that the driver runs in the new worktree before the first agent.
- The line "Look first" in the section "Result": the changed tests, check settings, CI files, agent instructions, and lockfiles.
- The run record `flow/runs.jsonl` in the Git directory. `flow clean` keeps it.
- A note at the start of a task with no check command, and a note when the checkout has work that is not in the task.
- The end of the agent log on the screen when a run fails.

### Behavior

- An option or a command that Flow does not know is an error with exit code 1.
- Flow tests that the program of each harness is on the PATH before it makes the branch.
- `flow status` and `flow clean` find a squash merge: the default branch has the same task file, and the branch has no later commit.
- `flow clean <task>` with a name that is no task is an error.
- The writer stops with `BLOCKED` and its questions when the task can be read in 2 ways, and it writes each other assumption in "Plan".
- The writer does not weaken the check: the tests, their settings, and the check command. It can correct a test that is wrong, with the reason in "Summary".
- The reviewer reports defects of behavior only, the most serious first, at most 5. It does not trust the Summary or code comments.
- A lesson in the wiki names the file that it is about. A correction or a removal of a false page is a lesson.

[0.0.1]: https://github.com/alexradunet/flow-engineering/releases/tag/v0.0.1
