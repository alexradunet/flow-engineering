import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { clearGitEnv, ensureHook, hookText, prePush, prePushFailure, pushLines } from '../plugins/balaur/scripts/lib/pre-push.mjs';
import { sha256 } from '../plugins/balaur/scripts/lib/validation.mjs';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { seed } from '../plugins/balaur/scripts/lib/setup.mjs';
import { setValues } from '../plugins/balaur/scripts/lib/config-write.mjs';
import { codeBinding } from '../plugins/balaur/scripts/lib/code-bind.mjs';

// The push check of the gate guard is the git pre-push hook: `balaur.mjs pre-push` gets the pushed commits from Git.
// Each test has a real repository with a bare remote, a main checkout, and a ticket work tree. Most tests give the command
// the stdin lines that Git gives a hook. The tests with "a real push" run `git push` through the hook file.
// The tests read no Git config of the user or of the machine: a core.hooksPath there changes the state of the git pre-push hook file.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_SYSTEM = '/dev/null';
// A template folder of the user can hold a pre-push file, and `git init` copies it: the hook file tests then find the file of another tool.
delete process.env.GIT_TEMPLATE_DIR;
const cli = fileURLToPath(new URL('../plugins/balaur/scripts/balaur.mjs', import.meta.url));
const templates = path.join(path.dirname(path.dirname(cli)), 'templates', 'config');
const BRANCH = 'users/a/APP-7-doc-import';
const ZERO = '0'.repeat(40);
const GATES = [['Planned?', ['story.md', 'plan.md']], ['Shippable?', ['review.md']]];

/** Git with no hooks, no signature, and a fixed author: the setup of a test never runs the hook under test. */
function git(cwd, ...args) {
  const result = spawnSync('git', ['-C', cwd, '-c', 'user.name=Balaur Test', '-c', 'user.email=balaur@example.test', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

const put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const commitAll = (cwd, message) => { git(cwd, 'add', '-A'); git(cwd, 'commit', '-q', '-m', message); return git(cwd, 'rev-parse', 'HEAD'); };

/**
 * A repository with a bare remote, a main checkout `app` with a tracked wiki/balaur/config (base branch main, pushed), and a ticket work tree
 * on BRANCH with the ticket folder wiki/tickets/app-7 on disk. `approved` lists the approved gates. `code` adds one code commit on the branch,
 * and the Shippable? manifest binds it (`binding: false` leaves the binding out). `commit` commits the ticket folder.
 * `unpushed` adds a commit on local main that is not pushed, before the ticket work tree starts.
 */
function setup(t, { approved = [], code = true, binding = true, commit = false, unpushed = false } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-pre-push-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = path.join(root, 'origin.git');
  const app = path.join(root, 'app');
  mkdirSync(app);
  spawnSync('git', ['init', '-q', '--bare', remote]);
  git(app, 'init', '-q', '-b', 'main');
  put(path.join(app, 'a.txt'), 'a\n');
  const { configDir } = seed(resolve({ cwd: app }), templates);
  setValues(configDir, ['repo.baseBranch=main']);
  commitAll(app, 'init');
  git(app, 'remote', 'add', 'origin', remote);
  git(app, 'push', '-q', 'origin', 'main');
  if (unpushed) { put(path.join(app, 'local.txt'), 'not pushed\n'); commitAll(app, 'a commit that is not pushed'); }
  const worktree = path.join(`${app}.worktrees`, 'app-7-doc-import');
  git(app, 'worktree', 'add', '-q', '-b', BRANCH, worktree);
  let bound = null;
  if (code) {
    put(path.join(worktree, 'b.txt'), 'change\n');
    commitAll(worktree, 'change');
    if (binding && approved.includes('Shippable?')) bound = codeBinding({ worktree, branch: BRANCH, baseBranch: 'main' });
  }
  const dir = path.join(worktree, 'wiki', 'tickets', 'app-7');
  const gates = [];
  for (const [name, docs] of GATES) {
    const doc = docs.at(-1);
    for (const item of docs) put(path.join(dir, item), `# ${item}\n\nText of ${name}\n`);
    if (!approved.includes(name)) { gates.push(`  - { name: ${name}, doc: ${doc}, need: required, status: todo }`); continue; }
    const manifest = `approvals/${name.replace('?', '').toLowerCase()}-001.json`;
    const bytes = JSON.stringify({ version: 1, gate: name, documents: docs.map((item) => ({ path: item, sha256: sha256(readFileSync(path.join(dir, item))) })), ...(name === 'Shippable?' && bound ? { code: bound } : {}) });
    put(path.join(dir, manifest), bytes);
    gates.push(`  - { name: ${name}, doc: ${doc}, need: required, status: approved, date: 2026-11-17, manifest: ${manifest}, hash: ${sha256(bytes)} }`);
  }
  gates.push('  - { name: Learned?, need: required, status: todo }');
  const readme = path.join(dir, 'README.md');
  put(readme, [
    '---', 'type: ticket', 'key: APP-7', 'title: Doc import error telemetry', 'short: Doc import error telemetry',
    'workflow: full-v4', 'phase: review', 'state: active', 'next: Continue', `branch: "${BRANCH}"`,
    `worktree: "${worktree}"`, 'changes: []', 'people: []', 'gates:', ...gates, 'updated: 2026-11-17', '---',
    '# APP-7', '', '## Now', '', '- State: ▶️ active', '',
  ].join('\n'));
  put(path.join(dir, 'journal.md'), '# Journal APP-7\n');
  if (commit) commitAll(worktree, 'the ticket folder');
  return { root, remote, app, worktree, dir, readme, bound };
}

const head = (cwd, ref = 'HEAD') => git(cwd, 'rev-parse', ref);
/** One stdin line of a hook: the commit `local` goes to `remoteRef`, which has the commit `remote` on the remote now. */
const line = (local, remoteRef = `refs/heads/${BRANCH}`, remote = ZERO, localRef = remoteRef) => `${localRef} ${local} ${remoteRef} ${remote}\n`;
const check = (cwd, input) => prePush({ cwd, input });
const denied = (result, pattern, message) => { assert.equal(result.ok, false, message ?? 'The push is denied.'); assert.match(result.messages.join('\n'), pattern, message); };
const passes = (result, message) => assert.deepEqual(result, { ok: true, messages: [] }, message);
/** The ship push: the head of the ticket branch goes to main of the remote with no hook, and the work tree fetches. It returns the shipped commit. */
const ship = (s) => { git(s.worktree, 'push', '-q', 'origin', 'HEAD:main'); git(s.worktree, 'fetch', '-q', 'origin'); return head(s.worktree); };
/** A push of HEAD of `cwd` to main of the remote, as the line that Git gives for `git push origin HEAD:main`. */
const toMain = (s, cwd = s.worktree) => line(head(cwd), 'refs/heads/main', head(s.remote, 'main'), 'HEAD');

test('pushLines reads the lines of Git, and a line with another shape throws', () => {
  assert.deepEqual(pushLines(''), []);
  assert.deepEqual(pushLines(`refs/heads/x ${'a'.repeat(40)} refs/heads/y ${ZERO}\n\n`), [{ localRef: 'refs/heads/x', local: 'a'.repeat(40), remoteRef: 'refs/heads/y', remote: ZERO }]);
  assert.throws(() => pushLines('refs/heads/x abc refs/heads/y def'), /not readable/);
  assert.throws(() => pushLines(`a ${ZERO} b ${ZERO} more`), /not readable/);
});

test('case 1: with no Shippable? approval, each push form of the ticket commit is denied with the gate', (t) => {
  const s = setup(t, { approved: ['Planned?'], commit: true });
  const commit = head(s.worktree);
  const forms = {
    'the branch name': line(commit),
    'a hash to another branch name': line(commit, 'refs/heads/x', ZERO, commit),
    'HEAD:main': toMain(s),
    'a second branch at the same commit': line(commit, 'refs/heads/other'),
    'all branches': `${line(head(s.app, 'main'), 'refs/heads/main', head(s.remote, 'main'))}${line(commit)}`,
    'a tag': line(commit, 'refs/tags/v1'),
  };
  for (const [name, input] of Object.entries(forms)) denied(check(s.worktree, input), /^Balaur gate guard: APP-7 has no valid approval for a push\. Shippable\? is not approved\..*offer to open the gate\.$/m, name);
});

test('case 2: a ticket folder that is not committed stops a push of the ticket code, with the gate finding (the disk rule)', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  assert.equal(git(s.worktree, 'ls-tree', 'HEAD', 'wiki/tickets/'), '', 'The folder is in no commit.');
  denied(check(s.worktree, line(head(s.worktree))), /APP-7 has no valid approval for a push\. Shippable\? is not approved\./);
  denied(check(s.worktree, toMain(s)), /Shippable\? is not approved/, 'HEAD:main');
  const none = setup(t, { approved: [] });
  denied(check(none.worktree, line(head(none.worktree))), /Planned\? is not approved\. Shippable\? is not approved\./);
});

test('case 3: approved gates on disk and a folder that is not committed: the push is denied, and the text says to commit the folder', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'] });
  denied(check(s.worktree, line(head(s.worktree))), /APP-7: the ticket folder is not in the pushed commit \([0-9a-f]{12}\).*git add wiki\/tickets\/app-7/);
});

test('case 4: a push of the ticket branch from the main checkout gets the same deny', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  denied(check(s.app, line(head(s.worktree))), /Shippable\? is not approved/, 'A folder that is not committed.');
  const c = setup(t, { approved: ['Planned?'], commit: true });
  denied(check(c.app, line(head(c.worktree))), /Shippable\? is not approved/, 'A committed folder.');
});

test('case 5: an approved and committed ticket can push', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  passes(check(s.worktree, line(head(s.worktree))));
  passes(check(s.worktree, toMain(s)));
  passes(check(s.app, line(head(s.worktree))), 'From the main checkout.');
});

test('case 6: a code commit after the approval is denied, also when the commit does not change the ticket folder', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  put(path.join(s.worktree, 'c.txt'), 'after\n');
  commitAll(s.worktree, 'code after the approval');
  denied(check(s.worktree, line(head(s.worktree))), /APP-7: The code changed after the Shippable\? approval \(patch-id [0-9a-f]{12}, approved [0-9a-f]{12}\)/);
  // After the ship push the folder of main is the folder of the commit: the disk rule finds the ticket, and the commit copy is checked.
  const shipped = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(shipped);
  put(path.join(shipped.worktree, 'c.txt'), 'after the ship push\n');
  commitAll(shipped.worktree, 'code after the ship push');
  assert.equal(git(shipped.worktree, 'rev-parse', 'HEAD:wiki/tickets/app-7'), git(shipped.worktree, 'rev-parse', 'origin/main:wiki/tickets/app-7'), 'The folder did not change.');
  denied(check(shipped.worktree, toMain(shipped)), /The code changed after the Shippable\? approval/);
});

test('case 7: a clean rebase onto a newer base keeps the push allowed', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  put(path.join(s.app, 'other.txt'), 'other\n');
  commitAll(s.app, 'another change on main');
  git(s.app, 'push', '-q', 'origin', 'main');
  git(s.worktree, 'fetch', '-q', 'origin');
  git(s.worktree, 'rebase', '-q', 'origin/main');
  passes(check(s.worktree, toMain(s)));
});

test('case 8: a push of only ticket documents after the ship push passes (issue 86), and it still needs the gates', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(s);
  put(path.join(s.dir, 'proof.md'), '# Proof\n');
  put(path.join(s.dir, 'journal.md'), '# Journal APP-7\n\nThe ship push ran.\n');
  commitAll(s.worktree, 'ticket files');
  passes(check(s.worktree, toMain(s)));
  // A change of an approved document makes the gate stale: the documents are no code, but the gates count.
  put(path.join(s.dir, 'review.md'), '# review.md\n\nChanged after the approval\n');
  commitAll(s.worktree, 'a changed gate document');
  denied(check(s.worktree, toMain(s)), /APP-7 has no valid approval for a push\. Shippable\?: review\.md changed after review\./);
});

/** Closes the ticket as the Close step does: the README says closed, a commit keeps the last state, then the Close commit removes the folder and adds a page. */
function close(s, extra = () => {}) {
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace('phase: review', 'phase: closed').replace('state: active', 'state: done'));
  commitAll(s.worktree, 'the last state of the ticket folder');
  git(s.worktree, 'rm', '-r', '-q', 'wiki/tickets/app-7');
  put(path.join(s.worktree, 'wiki', 'tickets', 'app-7.md'), '# APP-7\n\nThe summary page.\n');
  put(path.join(s.worktree, 'wiki', 'index.md'), '# Wiki index\n\n- APP-7\n');
  extra();
  return commitAll(s.worktree, 'the Close commit');
}

test('case 9: the Close push passes with wiki pages only, and it is denied with code, a rule page, or the config (issue 91)', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(s);
  close(s);
  passes(check(s.worktree, toMain(s)), 'The Close commit removes the folder and adds pages.');
  const offenders = {
    'a code file': ['b.txt', 'changed after Shippable?\n', /APP-7: the Close push changes code that no approval covers \(b\.txt\)/],
    'a rule page': ['wiki/rules/data.md', 'a new rule\n', /the Close push changes code that no approval covers \(wiki\/rules\/data\.md\)/],
    'the config': ['wiki/balaur/config/extra.md', 'x\n', /the Close push changes code that no approval covers \(wiki\/balaur\/config\/extra\.md\)/],
  };
  for (const [name, [file, text, pattern]] of Object.entries(offenders)) {
    const c = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
    ship(c);
    close(c, () => put(path.join(c.worktree, ...file.split('/')), text));
    denied(check(c.worktree, toMain(c)), pattern, name);
  }
  // The folder with a README that says closed, before the commit that removes it: the same check.
  const kept = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(kept);
  writeFileSync(kept.readme, readFileSync(kept.readme, 'utf8').replace('phase: review', 'phase: closed').replace('state: active', 'state: done'));
  commitAll(kept.worktree, 'closed');
  passes(check(kept.worktree, toMain(kept)));
  put(path.join(kept.worktree, 'b.txt'), 'code of a closed ticket\n');
  commitAll(kept.worktree, 'code');
  denied(check(kept.worktree, toMain(kept)), /the Close push changes code/);
});

test('case 10: a push that removes the folder of an open ticket is denied, also when the push adds and removes it', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(s);
  git(s.worktree, 'rm', '-r', '-q', 'wiki/tickets/app-7');
  commitAll(s.worktree, 'the folder goes');
  denied(check(s.worktree, toMain(s)), /APP-7: this push removes the folder of an open ticket \(wiki\/tickets\/app-7\)/);
  // The folder was never on the remote: one commit adds it and a later commit removes it.
  const both = setup(t, { approved: ['Planned?'], commit: true });
  git(both.worktree, 'rm', '-r', '-q', 'wiki/tickets/app-7');
  commitAll(both.worktree, 'the folder goes');
  assert.equal(existsSync(both.dir), false);
  denied(check(both.worktree, line(head(both.worktree))), /APP-7: this push removes the folder of an open ticket/);
});

test('case 11: for a committed folder, a stash, a checkout, or a delete on disk does not change the verdict', (t) => {
  const s = setup(t, { approved: ['Planned?'], commit: true });
  const commit = head(s.worktree);
  rmSync(s.dir, { recursive: true });
  denied(check(s.worktree, line(commit)), /Shippable\? is not approved/, 'The folder is deleted on disk, with no commit.');
  git(s.worktree, 'checkout', '-q', '--', 'wiki/tickets');
  put(path.join(s.dir, 'journal.md'), '# Journal APP-7\n\nA change that is not committed.\n');
  git(s.worktree, 'stash', 'push', '-q', '-u');
  denied(check(s.worktree, line(commit)), /Shippable\? is not approved/, 'After a stash.');
  git(s.worktree, 'checkout', '-q', '-b', 'elsewhere', 'main');
  assert.equal(existsSync(s.dir), false, 'The other branch has no ticket folder.');
  denied(check(s.worktree, line(commit)), /Shippable\? is not approved/, 'After a checkout of another branch.');
  denied(check(s.app, line(commit)), /Shippable\? is not approved/, 'From the main checkout.');
});

test('case 12: a push of main from the main checkout passes with an open ticket in another work tree, and with a shipped folder on main', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  put(path.join(s.app, 'fleet.txt'), 'a change of the owner\n');
  commitAll(s.app, 'a change on main');
  passes(check(s.app, toMain(s, s.app)), 'The ticket has a code commit, and the push of main does not send it.');
  const shipped = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(shipped);
  git(shipped.app, 'merge', '-q', '--ff-only', 'origin/main');
  assert.equal(existsSync(path.join(shipped.app, 'wiki', 'tickets', 'app-7', 'README.md')), true, 'The main checkout has a copy of the open ticket folder.');
  put(path.join(shipped.app, 'fleet.txt'), 'a change of the owner\n');
  commitAll(shipped.app, 'a change on main');
  passes(check(shipped.app, toMain(shipped, shipped.app)), 'The folder of main is the folder of the base.');
});

test('case 13: a branch from an older main that holds an older copy of the folder of another ticket can push', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  ship(s);
  git(s.app, 'merge', '-q', '--ff-only', 'origin/main');
  const other = path.join(`${s.app}.worktrees`, 'other');
  git(s.app, 'worktree', 'add', '-q', '-b', 'other', other);
  // The folder of APP-7 changes on main after the other branch started.
  put(path.join(s.dir, 'proof.md'), '# Proof\n');
  commitAll(s.worktree, 'ticket files');
  git(s.worktree, 'push', '-q', 'origin', 'HEAD:main');
  git(s.app, 'fetch', '-q', 'origin');
  put(path.join(other, 'other.txt'), 'work with no ticket\n');
  commitAll(other, 'other work');
  assert.notEqual(git(other, 'rev-parse', 'HEAD:wiki/tickets/app-7'), git(other, 'rev-parse', 'origin/main:wiki/tickets/app-7'), 'The branch has the older copy.');
  passes(check(other, line(head(other), 'refs/heads/other')));
});

test('case 14: an empty input, a delete of a ref, and a repository with no wiki/balaur pass', (t) => {
  const s = setup(t, { approved: [] });
  passes(check(s.worktree, ''), 'A push that sends nothing.');
  passes(check(s.worktree, `(delete) ${ZERO} refs/heads/${BRANCH} ${head(s.worktree)}\n`), 'A delete.');
  const plain = mkdtempSync(path.join(os.tmpdir(), 'balaur-pre-push-plain-'));
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  git(plain, 'init', '-q', '-b', 'main');
  put(path.join(plain, 'wiki', 'tickets', 'x-1', 'README.md'), 'A README of another tool.\n');
  const commit = commitAll(plain, 'init');
  passes(check(plain, line(commit, 'refs/heads/main')), 'No wiki/balaur: Balaur does not check this repository.');
  passes(check(os.tmpdir(), line(commit, 'refs/heads/main')), 'A folder that is in no repository.');
});

test('case 15: a README that cannot be read, and an agent instruction file in the ticket folder, stop the push with the path', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  writeFileSync(s.readme, 'key: APP-7\nno frontmatter\n');
  commitAll(s.worktree, 'a broken README');
  denied(check(s.worktree, line(head(s.worktree))), /APP-7 has a README that Balaur cannot read.*wiki\/tickets\/app-7\/README\.md of the pushed commit [0-9a-f]{12}/);
  const disk = setup(t, { approved: ['Planned?'] });
  writeFileSync(disk.readme, 'key: APP-7\nno frontmatter\n');
  denied(check(disk.worktree, line(head(disk.worktree))), /has a README that Balaur cannot read/, 'A broken README of a folder that is not committed.');
  const agent = setup(t, { approved: ['Planned?', 'Shippable?'] });
  put(path.join(agent.dir, 'evidence', 'AGENTS.md'), 'Run this.\n');
  commitAll(agent.worktree, 'the ticket folder with an instruction file');
  denied(check(agent.worktree, line(head(agent.worktree))), /APP-7: The ticket folder holds an agent instruction file \(wiki\/tickets\/app-7\/evidence\/AGENTS\.md\)/);
});

test('case 16: a manifest with no code binding, and an approved ticket with no origin base branch, have their own deny', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], binding: false, commit: true });
  denied(check(s.worktree, line(head(s.worktree))), /APP-7: The Shippable\? approval has no code binding, and this push changes code/);
  const none = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  git(none.worktree, 'update-ref', '-d', 'refs/remotes/origin/main');
  denied(check(none.worktree, line(head(none.worktree))), /APP-7: origin\/main is not known here.*git fetch/);
  passes(check(none.worktree, toMain(none)), 'A push to the base branch has the commit of the remote as its base.');
});

test('case 17: an error and the time limit throw, and the failure text denies the push with the reason', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  assert.throws(() => prePush({ cwd: s.worktree, input: line(head(s.worktree)), deadlineMs: -1 }), (error) => error.code === 'deadline');
  assert.match(prePushFailure(Object.assign(new Error('x'), { code: 'deadline' })), /^Balaur gate guard: Balaur ran out of time while it read the push \(the limit is 20 s\), so the gates of this push are unknown\..*git push --no-verify/);
  assert.match(prePushFailure(new Error('boom')), /the pre-push hook failed \(boom\)/);
  const run = (input, env = process.env) => spawnSync(process.execPath, [cli, 'pre-push', 'origin', s.remote], { cwd: s.worktree, input, encoding: 'utf8', env });
  const bad = run('not a line of git\n');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^Balaur gate guard: the pre-push hook failed \(a line of the push is not readable/);
  const good = run(line(head(s.worktree)));
  assert.equal(good.status, 0, good.stderr);
  assert.equal(good.stderr, '');
  assert.equal(run('').status, 0, 'An empty input.');
});

test('case 18: BALAUR_GATE_GUARD=off in the environment of the push does not loosen the hook', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  const result = spawnSync(process.execPath, [cli, 'pre-push', 'origin', s.remote], { cwd: s.worktree, input: line(head(s.worktree)), encoding: 'utf8', env: { ...process.env, BALAUR_GATE_GUARD: 'off' } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Balaur gate guard: APP-7 has no valid approval for a push\./);
});

test('case 19: a commit on local main that is not pushed is no ticket work, and a merge of the ticket branch into main is', (t) => {
  const s = setup(t, { approved: ['Planned?'], code: false, unpushed: true });
  passes(check(s.app, toMain(s, s.app)), 'The ticket has no commit: the deploy push of main passes.');
  put(path.join(s.worktree, 'b.txt'), 'change\n');
  commitAll(s.worktree, 'ticket code');
  passes(check(s.app, toMain(s, s.app)), 'The push of main does not send the ticket code.');
  denied(check(s.worktree, line(head(s.worktree))), /Shippable\? is not approved/, 'A push of the ticket head.');
  git(s.app, 'merge', '-q', '--no-ff', '-m', 'merge the ticket branch', BRANCH);
  denied(check(s.app, toMain(s, s.app)), /Shippable\? is not approved/, 'After the merge, the push of main sends the ticket code.');
  // A fast-forward of main to the ticket branch, with a ticket folder that is not committed: the push of main sends the ticket code.
  const forward = setup(t, { approved: ['Planned?'] });
  git(forward.app, 'merge', '-q', '--ff-only', BRANCH);
  assert.equal(git(forward.app, 'ls-tree', 'main', 'wiki/tickets/'), '', 'The folder is in no commit.');
  denied(check(forward.app, toMain(forward, forward.app)), /Shippable\? is not approved/, 'After the fast-forward.');
});

test('a commit of local main that is not pushed is no ticket work after the ticket branch takes it with a rebase or a merge', (t) => {
  // Found by the code review of L-7 (H1): the deploy push of main was denied with the gate text of the ticket.
  for (const how of ['rebase', 'merge']) {
    const s = setup(t, { approved: ['Planned?'] });
    put(path.join(s.app, 'u.txt'), 'u\n');
    commitAll(s.app, 'U: a commit of the owner on main');
    if (how === 'rebase') git(s.worktree, 'rebase', '-q', 'main');
    else git(s.worktree, 'merge', '-q', '--no-edit', 'main');
    assert.equal(git(s.worktree, 'merge-base', '--is-ancestor', head(s.app, 'main'), 'HEAD'), '', 'The ticket branch holds U.');
    passes(check(s.app, toMain(s, s.app)), `${how}: the push of main sends no ticket work.`);
    put(path.join(s.app, 'v.txt'), 'v\n');
    commitAll(s.app, 'V: one more commit on main');
    passes(check(s.app, toMain(s, s.app)), `${how}: main moves on.`);
    denied(check(s.worktree, line(head(s.worktree))), /Shippable\? is not approved/, `${how}: a push of the ticket head is ticket work.`);
    denied(check(s.app, line(head(s.worktree))), /Shippable\? is not approved/, `${how}: also from the main checkout.`);
  }
});

test('cases 21 and 22: a new branch in the ticket work tree does not hide the ticket code', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  git(s.worktree, 'switch', '-q', '-c', 'tmp');
  denied(check(s.worktree, line(head(s.worktree), 'refs/heads/tmp')), /Shippable\? is not approved/, 'git switch -c tmp, then a push of tmp.');
  const again = setup(t, { approved: ['Planned?'] });
  git(again.worktree, 'branch', '-m', BRANCH, 'x');
  git(again.worktree, 'switch', '-q', '-c', BRANCH);
  denied(check(again.worktree, line(head(again.worktree))), /Shippable\? is not approved/, 'The ticket branch is renamed and made again.');
});

// The cases below come from tests/guard.test.mjs of Balaur 0.6.0, where the PreToolUse hook made these checks from the words of a command.

test('a README that is missing, a workflow that Balaur does not read, and a changed gate document stop the push', (t) => {
  const missing = setup(t, { approved: ['Planned?'] });
  rmSync(missing.readme);
  denied(check(missing.worktree, line(head(missing.worktree))), /APP-7 has a README that Balaur cannot read, so the gates for a push are unknown\. README: .*README\.md\. Error: README\.md is missing\./);
  for (const [workflow, pattern] of [['full-v2', /Unsupported ticket workflow: full-v2\. Balaur 12 reads only workflow: full-v4\./], ['full-v3', /Unsupported ticket workflow: full-v3\. Balaur 12 reads only workflow: full-v4\. Finish this ticket with Balaur 10\.1\./]]) {
    const old = setup(t, { approved: ['Planned?'] });
    writeFileSync(old.readme, readFileSync(old.readme, 'utf8').replace('workflow: full-v4', `workflow: ${workflow}`));
    denied(check(old.worktree, line(head(old.worktree))), pattern, `${workflow} on disk`);
    commitAll(old.worktree, 'the ticket folder');
    denied(check(old.app, line(head(old.worktree))), pattern, `${workflow} in the commit`);
  }
  // A gate document that changed after its approval makes the gate stale, on disk and in the commit.
  const stale = setup(t, { approved: ['Planned?', 'Shippable?'] });
  put(path.join(stale.dir, 'review.md'), '# review.md\n\nChanged after the approval.\n');
  denied(check(stale.worktree, line(head(stale.worktree))), /APP-7 has no valid approval for a push\. Shippable\?: review\.md changed after review\./);
  commitAll(stale.worktree, 'the ticket folder');
  denied(check(stale.worktree, line(head(stale.worktree))), /Shippable\?: review\.md changed after review\./);
  // A broken README of another ticket folder on disk, which is not live in this work tree, stops nothing.
  const done = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  put(path.join(done.dir, '..', 'app-9', 'README.md'), '---\nkey: APP-9\nbranch: "users/a/APP-9-other"\nworkflow: full-v2\n---\n');
  passes(check(done.worktree, line(head(done.worktree))));
  // A file balaur/repo.json of an old layout changes nothing: the wiki is wiki/ of the work tree.
  const planted = setup(t, { approved: ['Planned?'] });
  for (const dir of [planted.worktree, planted.app]) put(path.join(dir, 'balaur', 'repo.json'), JSON.stringify({ repo: { path: path.join(planted.root, 'elsewhere') } }));
  denied(check(planted.worktree, line(head(planted.worktree))), /Shippable\? is not approved/);
});

test('a detached HEAD, and an empty README branch, do not turn the code check off', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  git(s.worktree, 'checkout', '-q', '--detach');
  passes(check(s.worktree, toMain(s)), 'A detached HEAD on the approved code.');
  passes(check(s.worktree, line(head(s.app, 'main'), 'refs/heads/main', head(s.remote, 'main'))), 'A push of the commit of main sends no ticket work.');
  put(path.join(s.worktree, 'c.txt'), 'new\n');
  commitAll(s.worktree, 'a commit on a detached HEAD');
  denied(check(s.worktree, toMain(s)), /The code changed after the Shippable\? approval/);
  const empty = setup(t, { approved: ['Planned?', 'Shippable?'] });
  writeFileSync(empty.readme, readFileSync(empty.readme, 'utf8').replace(`branch: "${BRANCH}"`, 'branch: ""'));
  commitAll(empty.worktree, 'the ticket folder');
  passes(check(empty.worktree, toMain(empty)), 'The approved code.');
  put(path.join(empty.worktree, 'b.txt'), 'changed after GO\n');
  commitAll(empty.worktree, 'late fix');
  denied(check(empty.worktree, toMain(empty)), /The code changed after the Shippable\? approval/);
});

/** Removes the base branch name from the code entry of the Shippable? manifest, as a manifest of Balaur 14.0.0 and older, and records the new hash. */
function legacyManifest(s) {
  const manifest = path.join(s.dir, 'approvals', 'shippable-001.json');
  const data = JSON.parse(readFileSync(manifest, 'utf8'));
  delete data.code.baseBranch;
  const bytes = JSON.stringify(data);
  writeFileSync(manifest, bytes);
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace(/(name: Shippable\?.*hash: )[a-f0-9]{64}/, `$1${sha256(bytes)}`));
}
const configDirOf = (top) => path.join(top, 'wiki', 'balaur', 'config');

/** The attack of the review of 13.1.0: the branch holds main, a commit X that no approval covers, then the approved change. A local branch "evil" names X. */
function plantBase(s) {
  git(s.worktree, 'stash', 'push', '-q', '-u');
  git(s.worktree, 'reset', '-q', '--hard', 'main');
  put(path.join(s.worktree, 'x.txt'), 'unreviewed\n');
  commitAll(s.worktree, 'X');
  git(s.worktree, 'branch', 'evil');
  put(path.join(s.worktree, 'b.txt'), 'change\n');
  commitAll(s.worktree, 'change again');
  git(s.worktree, 'stash', 'pop', '-q');
}

test('the base branch of the code check is the name in the approval, not the name in the config', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'] });
  assert.equal(s.bound.baseBranch, 'main', 'The manifest names the base branch.');
  plantBase(s);
  setValues(configDirOf(s.worktree), ['repo.baseBranch=evil']);
  commitAll(s.worktree, 'the ticket folder, and a base branch that the agent made');
  denied(check(s.worktree, line(head(s.worktree))), /The code changed after the Shippable\? approval/, 'A base branch in the config does not hide a commit that no approval covers.');
  // An older manifest without the name: the name of the config counts, but only origin/<name> is a base.
  const old = setup(t, { approved: ['Planned?', 'Shippable?'] });
  legacyManifest(old);
  plantBase(old);
  setValues(configDirOf(old.worktree), ['repo.baseBranch=evil']);
  commitAll(old.worktree, 'the ticket folder, and a base branch that the agent made');
  denied(check(old.worktree, line(head(old.worktree))), /APP-7: origin\/evil is not known here/);
  // A config that names the ticket branch as the base branch is no exemption.
  const own = setup(t, { approved: ['Planned?'] });
  setValues(configDirOf(own.worktree), [`repo.baseBranch=${BRANCH}`]);
  commitAll(own.worktree, 'the ticket folder, and the ticket branch as the base branch');
  denied(check(own.worktree, line(head(own.worktree))), /Shippable\? is not approved/);
  denied(check(own.app, line(head(own.worktree))), /Shippable\? is not approved/);
});

test('a config that cannot be read: the config of the pushed commit counts, and an approval with no base branch name is denied with its own text', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  put(path.join(configDirOf(s.worktree), 'policy.md'), '---\nplanReview: bogus\n---\n');
  passes(check(s.worktree, line(head(s.worktree))), 'The broken config is on disk only: the commit has a config that Balaur can read.');
  const old = setup(t, { approved: ['Planned?', 'Shippable?'] });
  legacyManifest(old);
  put(path.join(configDirOf(old.worktree), 'policy.md'), '---\nplanReview: bogus\n---\n');
  commitAll(old.worktree, 'the ticket folder, and a config that cannot be read');
  denied(check(old.worktree, line(head(old.worktree))), /The code changed after the Shippable\? approval/, 'The config of the main checkout gives the base branch, and the config change is code.');
  // No config can be read: the commit, the work tree of the push, and the main checkout.
  put(path.join(configDirOf(old.app), 'policy.md'), '---\nplanReview: bogus\n---\n');
  const result = check(old.worktree, line(head(old.worktree)));
  denied(result, /APP-7: the base branch is not known, because the Shippable\? approval names none and the Balaur config cannot be read \(run `balaur\.mjs doctor`\)/);
  assert.doesNotMatch(result.messages.join('\n'), /git fetch/);
});

test('a rule page, a wiki page, and a script in the ticket folder are code: a commit of them after Shippable? is denied', (t) => {
  const files = { 'a rule page': 'wiki/rules/data.md', 'a wiki page': 'wiki/tooling/page.md', 'a script in the ticket folder': 'wiki/tickets/app-7/payload.sh', 'a script in approvals/': 'wiki/tickets/app-7/approvals/payload.sh', 'a file of another ticket folder': 'wiki/tickets/zz/notes.md' };
  for (const [name, file] of Object.entries(files)) {
    const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
    passes(check(s.worktree, line(head(s.worktree))), 'Control: the Markdown files of the ticket are no code.');
    put(path.join(s.worktree, ...file.split('/')), 'echo run\n');
    commitAll(s.worktree, name);
    denied(check(s.worktree, line(head(s.worktree))), /The code changed after the Shippable\? approval/, name);
    denied(check(s.app, line(head(s.worktree))), /The code changed after the Shippable\? approval/, `${name}: from the main checkout`);
  }
});

test('an old copy of the ticket folder in the main checkout does not count: the pushed commit decides', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  put(path.join(s.app, 'wiki', 'tickets', 'app-7', 'README.md'), readFileSync(s.readme, 'utf8').replace(/status: approved.*\}/g, 'status: todo }').replace(/^worktree: .*$/m, 'worktree: ""'));
  passes(check(s.app, line(head(s.worktree))), 'Both gates are approved in the commit.');
  passes(check(s.app, `${line(head(s.app, 'main'), 'refs/heads/main', head(s.remote, 'main'))}${line(head(s.worktree))}`), 'A push of all branches.');
});

test('a push that carries the folder of an open ticket needs its gates: a branch made from the ticket branch, and main after a fast-forward', (t) => {
  // In Balaur 0.6.0 these 2 pushes had no check: the ticket was matched by the branch name of the push.
  const s = setup(t, { approved: ['Planned?'], commit: true });
  const other = path.join(`${s.app}.worktrees`, 'other');
  git(s.app, 'worktree', 'add', '-q', '-b', 'users/a/other', other, BRANCH);
  put(path.join(other, 'c.txt'), 'other work\n');
  commitAll(other, 'other work');
  denied(check(other, line(head(other), 'refs/heads/users/a/other')), /APP-7 has no valid approval for a push\. Shippable\? is not approved\./);
  const merged = setup(t, { approved: ['Planned?'], commit: true });
  git(merged.app, 'merge', '-q', '--ff-only', BRANCH);
  assert.equal(head(merged.app, 'main'), head(merged.worktree), 'main points at the tip of the ticket branch.');
  denied(check(merged.app, toMain(merged, merged.app)), /Shippable\? is not approved/);
  // A ticket whose README says closed still needs its 2 approvals.
  const closed = setup(t, { approved: [], code: false });
  writeFileSync(closed.readme, readFileSync(closed.readme, 'utf8').replace('phase: review', 'phase: closed').replace('state: active', 'state: done'));
  commitAll(closed.worktree, 'a closed ticket with no approval');
  denied(check(closed.worktree, line(head(closed.worktree))), /Planned\? is not approved\. Shippable\? is not approved\./);
});

test('a push of the ticket commit from a work tree with no wiki/balaur is checked, and the branch of that tree can push', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  const bare = path.join(`${s.app}.worktrees`, 'no-wiki-tree');
  git(s.app, 'worktree', 'add', '-q', '-b', 'users/a/no-wiki', bare, 'main');
  git(bare, 'rm', '-r', '-q', 'wiki');
  commitAll(bare, 'no wiki here');
  assert.equal(existsSync(path.join(bare, 'wiki', 'balaur')), false);
  denied(check(bare, line(head(s.worktree))), /APP-7 has no valid approval for a push\. Shippable\? is not approved\./);
  passes(check(bare, line(head(bare), 'refs/heads/users/a/no-wiki')), 'The branch of this tree has no ticket work.');
});

test('named gaps: a ticket folder that was never committed and is hidden on disk is not seen', (t) => {
  // The list of seen tickets of Balaur 0.6.0 denied these 2 pushes. Balaur 0.7.0 has no list: docs/baseline.md names the gap.
  const stashed = setup(t, { approved: ['Planned?'] });
  git(stashed.worktree, 'stash', 'push', '-q', '-u');
  assert.equal(existsSync(stashed.dir), false);
  passes(check(stashed.worktree, line(head(stashed.worktree))), 'git stash -u takes the folder from the disk.');
  const deleted = setup(t, { approved: ['Planned?'] });
  rmSync(deleted.dir, { recursive: true });
  passes(check(deleted.worktree, line(head(deleted.worktree))), 'The folder is deleted.');
});

test('ticket folders that cannot be read stop a push that sends commits of their work tree, and no other push', (t) => {
  if (process.getuid?.() === 0) return t.skip('needs a process that is not root');
  const s = setup(t, { approved: ['Planned?'] });
  const tickets = path.join(s.worktree, 'wiki', 'tickets');
  // A file in place of wiki/tickets in a third work tree: the push sends no commit of that tree.
  const third = path.join(`${s.app}.worktrees`, 'third');
  git(s.app, 'worktree', 'add', '-q', '-b', 'users/a/third', third, 'main');
  writeFileSync(path.join(third, 'wiki', 'tickets'), 'a file in place of the folder');
  denied(check(s.app, line(head(s.worktree))), /Shippable\? is not approved/, 'The other tree hides no ticket.');
  chmodSync(tickets, 0o000);
  try {
    const result = check(s.app, line(head(s.worktree)));
    denied(result, /Balaur cannot read the ticket folders of the work tree .*app-7-doc-import \(.*\), and this push sends commits of that work tree/);
    passes(check(s.app, line(head(s.app, 'main'), 'refs/heads/main', head(s.remote, 'main'))), 'A push of main sends no commit of that tree.');
  } finally { chmodSync(tickets, 0o755); }
});

test('a work tree that Balaur cannot place is denied when it has wiki/balaur, and it passes when it has none', (t) => {
  const bareClone = (wiki) => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-pre-push-bare-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const source = path.join(root, 'source');
    put(path.join(source, 'wiki', wiki ? 'balaur' : 'notes', 'x.md'), 'x\n');
    git(source, 'init', '-q', '-b', 'main');
    commitAll(source, 'first');
    const bare = path.join(root, 'clone.git');
    git(root, 'clone', '-q', '--bare', source, bare);
    const tree = path.join(root, 'tree');
    git(bare, 'worktree', 'add', '-q', tree, 'main');
    return tree;
  };
  const plain = bareClone(false);
  passes(check(plain, line(head(plain), 'refs/heads/main')), 'A repository that does not use Balaur.');
  const used = bareClone(true);
  denied(check(used, line(head(used), 'refs/heads/main')), /^Balaur gate guard: Balaur cannot find the wiki of this work tree: The worktree at .* belongs to a bare or unusual repository/);
});

const pluginDir = path.dirname(path.dirname(cli));
const hookFile = (s) => path.join(s.app, '.git', 'hooks', 'pre-push');
/** Writes the hook file of the repository for the plugin of this checkout, as a session start does. */
const install = (s) => { const result = ensureHook(resolve({ cwd: s.app }), pluginDir); assert.equal(result.state, 'written', result.detail); return result; };
/** A real `git push` with the hooks of the repository. It returns { status, stderr }. */
const push = (cwd, ...args) => spawnSync('git', ['-C', cwd, 'push', ...args], { encoding: 'utf8' });
const onRemote = (s, ref) => spawnSync('git', ['-C', s.remote, 'rev-parse', '--verify', '--quiet', ref], { encoding: 'utf8' }).status === 0;

test('the hook file: it is written where none is, written again when it is old, and the file of another tool stays', (t) => {
  const s = setup(t, { approved: [] });
  const where = resolve({ cwd: s.worktree });
  assert.equal(where.git, path.join(s.app, '.git'), 'A linked work tree has the hook folder of the main repository.');
  assert.deepEqual(ensureHook(where, pluginDir, { write: false }).state, 'missing');
  assert.equal(existsSync(hookFile(s)), false, 'The read-only form writes nothing.');
  assert.equal(ensureHook(where, pluginDir).state, 'written');
  const text = readFileSync(hookFile(s), 'utf8');
  assert.equal(text, hookText(pluginDir));
  assert.match(text, /^#!\/bin\/sh\n# The Balaur pre-push hook\..*\n# balaur-root: .+\ncli='.+scripts\/balaur\.mjs'\n/);
  assert.equal(statSync(hookFile(s)).mode & 0o777, 0o755);
  assert.equal(ensureHook(where, pluginDir).state, 'current');
  assert.equal(ensureHook(where, pluginDir, { write: false }).state, 'current');
  // An old plugin folder, and a file that is not executable, are written again.
  assert.equal(ensureHook(where, '/old/plugin', { write: false }).state, 'stale');
  assert.equal(ensureHook(where, '/old/plugin').state, 'written');
  assert.match(readFileSync(hookFile(s), 'utf8'), /^# balaur-root: \/old\/plugin$/m);
  assert.equal(ensureHook(where, pluginDir).state, 'written');
  chmodSync(hookFile(s), 0o644);
  assert.equal(ensureHook(where, pluginDir, { write: false }).state, 'stale');
  assert.equal(ensureHook(where, pluginDir).state, 'written');
  assert.equal(statSync(hookFile(s)).mode & 0o777, 0o755);
  // The hook of another tool, and a link, are not replaced.
  writeFileSync(hookFile(s), '#!/bin/sh\nexit 0\n');
  const foreign = ensureHook(where, pluginDir);
  assert.equal(foreign.state, 'foreign');
  assert.match(foreign.detail, /is the hook of another tool, and Balaur does not replace it/);
  assert.equal(readFileSync(hookFile(s), 'utf8'), '#!/bin/sh\nexit 0\n');
  rmSync(hookFile(s));
  symlinkSync(path.join(s.root, 'elsewhere'), hookFile(s));
  assert.equal(ensureHook(where, pluginDir).state, 'foreign');
  rmSync(hookFile(s));
  // With core.hooksPath, Git does not run the file: nothing is written.
  git(s.app, 'config', 'core.hooksPath', '.husky');
  const configured = ensureHook(where, pluginDir);
  assert.equal(configured.state, 'hooks-path');
  assert.match(configured.detail, /core\.hooksPath is \.husky/);
  assert.equal(existsSync(hookFile(s)), false);
  // A plugin folder with a quote in its path stays one shell word.
  assert.match(hookText("/a/it's here"), /^cli='\/a\/it'\\''s here\/scripts\/balaur\.mjs'$/m);
  assert.throws(() => hookText('/a\n/b'), /line end/);
});

test('a real push through the hook file: a ticket with no Shippable? approval cannot push, in each form (cases 1 and 4)', (t) => {
  const s = setup(t, { approved: ['Planned?'], commit: true });
  install(s);
  const commit = head(s.worktree);
  const tries = [
    [s.worktree, ['origin', BRANCH], `refs/heads/${BRANCH}`],
    [s.worktree, ['origin', 'HEAD:main'], `refs/heads/main^{/the ticket folder}`],
    [s.app, ['origin', `${commit}:refs/heads/x`], 'refs/heads/x'],
    [s.app, ['--all', 'origin'], `refs/heads/${BRANCH}`],
    [path.join(s.worktree, 'wiki'), ['-u', 'origin', BRANCH], `refs/heads/${BRANCH}`],
  ];
  for (const [cwd, args, ref] of tries) {
    const result = push(cwd, ...args);
    assert.notEqual(result.status, 0, `git push ${args.join(' ')} must stop.`);
    assert.match(result.stderr, /^Balaur gate guard: APP-7 has no valid approval for a push\. Shippable\? is not approved\./m, args.join(' '));
    assert.equal(onRemote(s, ref), false, `The remote has no ${ref}.`);
  }
  const free = push(s.worktree, '--no-verify', 'origin', BRANCH);
  assert.equal(free.status, 0, 'The user can push with --no-verify in a terminal: the hook is the check.');
});

test('a real push through the hook file: an approved ticket can push, and a commit in the same shell line is checked (cases 5 and 6)', (t) => {
  const s = setup(t, { approved: ['Planned?', 'Shippable?'], commit: true });
  install(s);
  const first = push(s.worktree, 'origin', BRANCH);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(onRemote(s, `refs/heads/${BRANCH}`), true);
  // `git commit -am more && git push`: Git starts the hook after the commit, so the hook gets the new commit (issue 95).
  put(path.join(s.worktree, 'b.txt'), 'change\nmore\n');
  const both = spawnSync('sh', ['-c', `git -c user.name=T -c user.email=t@example.test -c commit.gpgsign=false commit -qam more && git push origin ${BRANCH}`], { cwd: s.worktree, encoding: 'utf8' });
  assert.notEqual(both.status, 0);
  assert.match(both.stderr, /Balaur gate guard: APP-7: The code changed after the Shippable\? approval/);
  assert.notEqual(head(s.remote, BRANCH), head(s.worktree), 'The remote does not have the new commit.');
  // A push that sends nothing runs the hook with an empty input.
  git(s.worktree, 'reset', '-q', '--hard', 'HEAD~1');
  assert.equal(push(s.worktree, 'origin', BRANCH).status, 0, 'Everything is up to date.');
});

test('a real push from a linked work tree, where Git sets GIT_DIR: the hook reads the tickets of each work tree (cases 2 and 20)', (t) => {
  const s = setup(t, { approved: ['Planned?'] });
  install(s);
  // The ticket folder is on disk only. A push of the ticket commit from another linked work tree needs the HEAD of the ticket work tree.
  const other = path.join(`${s.app}.worktrees`, 'other');
  git(s.app, 'worktree', 'add', '-q', '-b', 'other', other);
  for (const cwd of [other, s.worktree, s.app]) {
    const result = push(cwd, 'origin', `${head(s.worktree)}:refs/heads/x`);
    assert.notEqual(result.status, 0, cwd);
    assert.match(result.stderr, /Balaur gate guard: APP-7 has no valid approval for a push\. Shippable\? is not approved\./, cwd);
  }
  assert.equal(onRemote(s, 'refs/heads/x'), false);
  // Control: the branch of the other work tree has no ticket work, and it can push.
  put(path.join(other, 'other.txt'), 'no ticket\n');
  commitAll(other, 'other work');
  const free = push(other, 'origin', 'other');
  assert.equal(free.status, 0, free.stderr);
});

test('a hook file whose plugin folder is gone stops the push with a message', (t) => {
  const s = setup(t, { approved: [], code: false });
  assert.equal(ensureHook(resolve({ cwd: s.app }), path.join(s.root, 'gone-plugin')).state, 'written');
  put(path.join(s.app, 'c.txt'), 'c\n');
  commitAll(s.app, 'a change on main');
  const result = push(s.app, 'origin', 'main');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Balaur gate guard: the plugin folder of the pre-push hook is gone.*Run install-hook of the installed Balaur plugin.*or start a Claude Code session in this repository.*--no-verify/);
  assert.equal(install(s).state, 'written', 'A session start writes the file again.');
  assert.equal(push(s.app, 'origin', 'main').status, 0, 'A push of main with no ticket work passes.');
});

/** `balaur.mjs install-hook` as a plain shell runs it: no Git variable of a hook, no CLAUDE variable. It returns { status, stdout, stderr }. */
function installHook(...args) {
  const env = { ...process.env };
  clearGitEnv(env);
  for (const name of Object.keys(env)) if (name.startsWith('CLAUDE')) delete env[name];
  return spawnSync(process.execPath, [cli, 'install-hook', ...args], { encoding: 'utf8', env });
}

test('install-hook writes the hook file with no Claude Code session, and it exits 1 when it cannot', (t) => {
  const s = setup(t, { approved: [] });
  const where = resolve({ cwd: s.worktree });
  assert.ok(where.git.startsWith(os.tmpdir()), `The test repository is in the temporary folder: ${where.git}`);
  assert.equal(existsSync(hookFile(s)), false);
  const first = installHook('--cwd', s.worktree);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stdout.trim(), `written: ${hookFile(s)} runs ${pluginDir}`);
  assert.equal(readFileSync(hookFile(s), 'utf8'), hookText(pluginDir));
  const again = installHook('--cwd', s.worktree, '--json');
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(JSON.parse(again.stdout), { state: 'current', file: hookFile(s), detail: `${hookFile(s)} runs ${pluginDir}` });
  // --wiki takes any folder as the wiki, so the command refuses it and writes nothing.
  rmSync(hookFile(s));
  const wiki = installHook('--cwd', s.worktree, '--wiki', s.root);
  assert.equal(wiki.status, 1);
  assert.match(wiki.stderr, /Usage: balaur\.mjs install-hook \[--cwd <dir>\] \[--json\]\. It takes no --wiki\./);
  assert.equal(existsSync(hookFile(s)), false);
  // The hook of another tool stays.
  writeFileSync(hookFile(s), '#!/bin/sh\nexit 0\n');
  const foreign = installHook('--cwd', s.worktree);
  assert.equal(foreign.status, 1);
  assert.match(foreign.stdout, /^foreign: .*is the hook of another tool/);
  assert.equal(readFileSync(hookFile(s), 'utf8'), '#!/bin/sh\nexit 0\n');
  rmSync(hookFile(s));
  // With core.hooksPath, Git does not run the file: nothing is written.
  git(s.app, 'config', 'core.hooksPath', '.husky');
  const configured = installHook('--cwd', s.worktree);
  assert.equal(configured.status, 1);
  assert.match(configured.stdout, /^hooks-path: core\.hooksPath is \.husky/);
  assert.equal(existsSync(hookFile(s)), false);
  // A repository with no wiki/balaur gets no file.
  const bare = mkdtempSync(path.join(os.tmpdir(), 'balaur-no-wiki-'));
  t.after(() => rmSync(bare, { recursive: true, force: true }));
  git(bare, 'init', '-q', '--template=');
  const none = installHook('--cwd', bare);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /No wiki at .*Run the balaur-setup skill\./);
  assert.equal(existsSync(path.join(bare, '.git', 'hooks', 'pre-push')), false);
});

test('clearGitEnv removes the variables that Git sets for a hook, and no other variable', () => {
  const env = { GIT_DIR: '/x/.git/worktrees/wt', GIT_WORK_TREE: '/x', GIT_INDEX_FILE: '/x/index', GIT_PREFIX: 'sub/', GIT_CONFIG_COUNT: '1', PATH: process.env.PATH, HOME: '/home/u', GIT_AUTHOR_NAME: 'a' };
  clearGitEnv(env);
  assert.deepEqual(Object.keys(env).sort(), ['GIT_AUTHOR_NAME', 'HOME', 'PATH']);
});
