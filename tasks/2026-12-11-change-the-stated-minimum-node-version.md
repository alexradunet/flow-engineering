# Change the stated minimum Node version from 20 to 22 in README.md, in...

- State: ready
- Branch: flow/2026-12-11-change-the-stated-minimum-node-version
- Base: 57bd251a700bc16548158ee41586e61dcdf48799
- Writer: claude
- Reviewer: claude
- Check: npm test

## Ask

Change the stated minimum Node version from 20 to 22 in README.md, in package.json (the key engines), and in AGENTS.md. Add a section Unreleased at the top of the releases in CHANGELOG.md, with one line under the heading Changed: the minimum is Node 22, because Node 20 is past its end of life and the tests were not run on it. Change no code and no test.

## Plan

- Change "Node 20" to "Node 22" in `README.md` (section "Install") and in `AGENTS.md` (section "Test").
- Change the key `engines.node` in `package.json` from `>=20` to `>=22`.
- Add the section `## [Unreleased]` above `## [0.0.1]` in `CHANGELOG.md`, with the heading `### Changed` and one line.
- Change no code, no test, and no other file. A search found no other place that states the minimum.
- Assumption: the heading is `## [Unreleased]`, in the format of Keep a Changelog that the file names.
- Assumption: the section gets no link at the end of the file, because the Ask names one line only and a compare link would be a guess.
- Assumption: `flake.nix` stays as it is. It uses `pkgs.nodejs` and states no minimum.

## Done when

- `README.md` and `AGENTS.md` say "Node 22 or later", and no file but the changelog and this task file says "Node 20".
- `package.json` has `"node": ">=22"` under `engines`, and it is valid JSON.
- `CHANGELOG.md` has `## [Unreleased]` above `## [0.0.1]`, with one line under `### Changed`.
- `git status` shows no change in `flow/` and in `tests/`.
- `npm test` passes.

## Goldfish

## Summary

- `README.md`, `AGENTS.md`, and `package.json` (the key `engines`) now state Node 22 as the minimum, not Node 20.
- `CHANGELOG.md` has a new section `## [Unreleased]` above `## [0.0.1]`, with one line under `### Changed`. It has no link at the end of the file.
- No code and no test changed. `npm test` passes: 32 tests, on Node 24.22.3 (the Node of this machine).
- The 32 tests also pass on Node 22.23.5, with `nix shell nixpkgs#nodejs_22`. So the new minimum is tested.
- New wiki page `wiki/node-minimum.md`: the check does not prove the stated minimum, and the command that does.

## Review

No findings.

## Result

- Check: `npm test` passes (the driver ran it).
- Review: 0 finding(s).
- Change: 7 files changed, 67 insertions(+), 3 deletions(-)
- Look first: AGENTS.md, package.json
- Wiki: wiki/index.md, wiki/node-minimum.md
