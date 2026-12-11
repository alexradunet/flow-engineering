# The version is in 2 files

File: `flow/flow.mjs` (the constant `VERSION`), and `package.json` (the key `version`).

The flake packages only `flow/flow.mjs`, and a user can install that one file with no `package.json` next to it. So the script cannot read its version from `package.json`: the constant `VERSION` holds it.

For a release, change both values, and add the section of the release to `CHANGELOG.md`. A test compares the 2 values.
