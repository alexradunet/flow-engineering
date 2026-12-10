---
type: evidence
ticket: L-3
date: 2026-12-10
---
# Spike: does the agent shell have a terminal

Command (Bash tool of Claude Code, this session): `tty`, then `fs.openSync('/dev/tty')` in Node.

- `tty`: `not a tty`
- open `/dev/tty`: `ENXIO` (no controlling terminal)
- `process.stdin.isTTY`: undefined
- `script` (util-linux) is on the PATH. It can make a pseudo terminal for a child process, so a terminal check alone is not an OS boundary.
- The agent can also edit the README record directly, with no CLI. `docs/baseline.md` line 125 names this gap.
