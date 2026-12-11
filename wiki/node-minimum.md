# The check does not prove the minimum Node version

File: `package.json` (the key `engines`), `README.md` (the section "Install"), `AGENTS.md` (the section "Test"), `.agents/skills/mage/SKILL.md` (the key `compatibility`), and `.agents/skills/mage/scripts/mage.mjs` (the command `doctor`).

These 5 places state the minimum Node version. Change them together, and add a line to `CHANGELOG.md`.

`npm test` runs on the Node of the machine, and `flake.nix` uses `pkgs.nodejs`, the default Node of nixpkgs. So a check that passes says nothing about the stated minimum. To prove the minimum, run the tests on that version:

```sh
nix shell nixpkgs#nodejs_22 -c node --test tests/mage.test.mjs
```

On 2026-12-11 the minimum went from 20 to 22, and the 52 tests of the script of Mage 0.0.1 passed on Node 22.23.5, on Linux.
