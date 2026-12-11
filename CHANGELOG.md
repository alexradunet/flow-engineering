# Changelog

Each change that a user of Flow sees is in this file. The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Before 1.0, each release can change the commands, the settings, the prompts, and the format of the task file.

## [Unreleased]

The next release is 0.1.0. It breaks each use of 0.0.1: Flow is now a skill, not a terminal command. The part "From Flow 0.0.1" of the README has the steps.

### Added

- The skill folder `.agents/skills/flow`, in the open format of Agent Skills. It names no agent program, no model, and no provider. It is made for each harness that reads skills, and it is tried in none yet.
- The script commands `next`, `approve`, and `doctor`. `next` does the fixed work of a step and prints the next job with its full instruction.
- One path: the agent reads the task and the code, and says if it makes a design. The user can say otherwise.
- Capabilities: tickets, code host, memory, and fresh reader. The keys `tickets`, `host`, and `memory` of `.flow.json` bind them to a backend. Flow ships no backend.
- The option `--ticket <id>` of `start`.
- The states `planning` and `answering`.
- A limit: after 3 failed checks in one step, the task is `blocked`. A failed check counts once for each change of the work.
- A way out of `blocked`: after a change of the work or of "Summary", `next` tests the blocked step again.
- The line `WAIT`: the script prints it when only the user can move the task on (a design that waits, a blocked task). It ends the loop of the agent.
- Each job is a numbered list with each command in full. It says what the script tests, and what the script cannot test.
- The plan names the file of each step, and each thing to leave alone as a line "Do not touch:". Each item of "Done when" is a command with its result, when a command can show it.
- The line "Not named in the plan" in the section "Result": each changed file whose path is not in the plan.
- The line "After the review" in the section "Result": each file that changed after the reader saw the change.
- `doctor` tests git and its identity for a commit, and a push to `origin` as a dry run that sends nothing.
- Each job that needs a right or a tool names the way by hand: the user runs a command in a terminal, opens the pull request, or opens a new session.

### Changed

- The minimum is Node 22, not Node 20. Node 20 is past its end of life, and the tests were not run on it.
- The agent of the session does the work. Flow starts no agent.
- A task is a branch in the checkout of the session, not a worktree. `start` refuses a checkout with changes that are not in a commit.
- The script deletes no file of the user. When a check or a reader leaves a change that must not stay, the step stops and names each file.
- The fresh reader is a property that the harness provides: a sub-agent with a new context, a new process, or a new session of the user.
- The user approves a design in the session, and the agent runs `approve`.
- The line "Look first" names no agent program. It names each changed file in a folder whose name starts with a dot.
- A key of `.flow.json` that the script does not know stops each command.
- The script prints what the remote answered to the push. It builds no address of a code host.
- A review with no finding is only the 2 words "No findings.". A longer text with these words is refused.
- Only the first word of "Summary" can block a task. A later line that starts with BLOCKED is plain text.
- The section "Result" says that the script cannot test who wrote the review.
- No job prints `clean <task> --force`. The help names it, for the user.
- `start` refuses a git with no identity before it makes the branch. It prints a note when the fetch fails, and it asks `origin` for its default branch when the clone does not know it.
- A commit that git refuses (a hook, a signing key) is one sentence with the answer of git. A file that cannot be written is one sentence, not a trace.
- No git command of the script waits for a password. It fails, and the script says so.
- A task file with CRLF line ends reads the same. The script writes it back with LF.
- The skill folder can be a link to a folder outside the repository.
- The script needs no minimum version of git any more: it uses no `git switch` and no `--path-format`.
- `doctor` leaves no folder in the Git directory.
- The description of the skill starts with "Use only when the user names Flow", so a harness that shows only its first words keeps the rule.

### Removed

- The terminal command `flow`, and the commands `design`, `build`, and `map`.
- The harness commands, and the keys `harness`, `reviewer`, `harnesses`, `minutes`, `setup`, and `wiki` of `.flow.json`. The key `memory` replaces `wiki`.
- The options `--harness`, `--reviewer`, `--check`, `--minutes`, and `--no-push`.
- The worktrees, and the fields "Writer" and "Reviewer" of the task file.
- The states `failed` and `stopped`. `blocked` covers them.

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
