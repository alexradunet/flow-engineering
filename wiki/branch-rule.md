# Branch rule

The merge of a pull request is the last human gate of Flow. A rule on the code host makes it a real gate: the host refuses a direct push to `main`.

## Why the gate is on the host

A check on the machine of the user runs with the rights of the user. An agent with the same rights can skip it: a push with `--no-verify`, a changed hook file, or a forged approval record. A test on 2026-12-10 showed that local gates stopped 1 of 4 such actions. The host is the one place that an agent does not reach by mistake.

## The rule (GitHub ruleset)

- Target: the default branch.
- Require a pull request before a merge, with 0 approvals for one person.
- Block force pushes, and restrict deletions.
- Enforcement: active.
- Bypass list: empty. A ruleset binds the admin only when the bypass list is empty.

## Prove it with a push

The settings page is not the proof. The proof is a push that the host refuses.

Push only an empty commit on top of `origin/main`. When the rule is wrong, `main` gets one commit that changes no file.

```bash
git fetch origin
P=$(git commit-tree "origin/main^{tree}" -p origin/main -m "wall probe")
git push origin "$P:refs/heads/main"
```

The host must answer with a refusal, for example GH013 "Changes must be made through a pull request". On 2026-12-10 the first ruleset of this repository did not refuse the probe, and the corrected one did. The cause of the first result is not known.

## Limits

- The token of the user can merge a pull request through the host API, and can change or delete the rule.
- Branch protection depends on the price plan of the code host.
- Flow does not check that the rule is set.
