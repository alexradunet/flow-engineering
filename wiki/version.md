# The version is in 2 files

File: `.agents/skills/mage/scripts/mage.mjs` (the constant `VERSION`), and `package.json` (the key `version`).

A user installs only the skill folder, with no `package.json` next to it. So the script cannot read its version from `package.json`: the constant `VERSION` holds it.

For a release, change both values, and add the section of the release to `CHANGELOG.md`. A test compares the 2 values. The part "Install" of `README.md` names the tag of the release.
