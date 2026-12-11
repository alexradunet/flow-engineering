# Changelog

Each change that a user of Mage sees is in this file. The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Before 1.0, each release can change the commands, the settings, the prompts, and the format of the task file.

## [0.0.1] - 2026-12-11

The first release. Mage is Minimal Agnostic Gated Engineering: one task, one branch, one pull request.

### Added

- The skill folder `.agents/skills/mage`, in the open format of Agent Skills. It names no agent program, no model, and no provider. It is made for each harness that reads skills, and it is tried in none yet.
- The script `mage.mjs` with the commands `start`, `next`, `approve`, `status`, `clean`, and `doctor`. `next` does the fixed work of a step and prints the next job with its full instruction.
- One path: the agent reads the task and the code, and says if it makes a design. The user can say otherwise.
- Capabilities: tickets, code host, memory, and fresh reader. The keys `tickets`, `host`, and `memory` of `.mage.json` bind them to a backend. Mage ships no backend.
- The option `--ticket <id>` of `start`.
- A limit: after 3 failed checks in one step, the task is `blocked`. A failed check counts once for each change of the work.
- The line `WAIT`: the script prints it when only the user can move the task on (a design that waits, a blocked task). It ends the loop of the agent.
- Each job is a numbered list with each command in full. It says what the script tests, and what the script cannot test.
- The plan names the file of each step, and each thing to leave alone as a line "Do not touch:". Each item of "Done when" is a command with its result, when a command can show it.
- The lines "Look first", "Not named in the plan", and "After the review" in the section "Result".
- `doctor` tests git and its identity for a commit, and a push to `origin` as a dry run that sends nothing.
- Each job that needs a right or a tool names the way by hand: the user runs a command in a terminal, opens the pull request, or opens a new session.
- The run record `mage/runs.jsonl` in the Git directory. `clean` keeps it.

### Behavior

- The agent of the session does the work. Mage starts no agent.
- A task is a branch `mage/<task>` in the checkout of the session, not a worktree. `start` refuses a checkout with changes that are not in a commit.
- The minimum is Node 22.
- The script deletes no file of the user. When a check or a reader leaves a change that must not stay, the step stops and names each file.
- The fresh reader is a property that the harness provides: a sub-agent with a new context, a new process, or a new session of the user.
- The user approves a design in the session, and the agent runs `approve`.
- A key of `.mage.json` that the script does not know stops each command.
- The script prints what the remote answered to the push. It builds no address of a code host.
- A review with no finding is only the 2 words "No findings.". A longer text with these words is refused.
- A commit that git refuses (a hook, a signing key) is one sentence with the answer of git. No git command of the script waits for a password.
- A task file with CRLF line ends reads the same. The script writes it back with LF.
- The description of the skill starts with "Use only when the user names Mage", so a harness that shows only its first words keeps the rule.

[0.0.1]: https://github.com/alexradunet/mage-engineering/releases/tag/v0.0.1
