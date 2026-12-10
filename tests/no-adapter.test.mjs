import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { clearGitEnv, ensureHook } from '../plugins/balaur/scripts/lib/pre-push.mjs';
import { sha256 } from '../plugins/balaur/scripts/lib/validation.mjs';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { seed } from '../plugins/balaur/scripts/lib/setup.mjs';
import { setValues } from '../plugins/balaur/scripts/lib/config-write.mjs';

// The conformance check of the gate model of docs/research/scope.md ("Core rule"; first written for the old rule "No gate
// depends on an adapter", proposal P4 of
// docs/research/runs/2026-12-10.md, ticket L-1). It runs 4 risky actions with no Claude Code hook event, in temporary
// repositories, and counts the actions that a gate stops. The tests pin the result of today: a fix of a gap flips its
// test and the count on purpose. Ticket L-2 stopped action 1 with `balaur.mjs install-hook`. Actions 2 and 3 are also the paths of the user in a terminal (docs/baseline.md):
// a fix must keep the path of the user.
// Ticket L-3: actions 2, 3, and 4 are not stopped locally, by design. A local gate runs with the rights of the caller, so it
// cannot tell an agent from the user. The hard gate is the branch rule of the code host (a protected main branch and a pull
// request that the user merges), and the local gates guard against mistakes (docs/research/scope.md, "Core rule").
// The environment of the whole process is clean before the first git call: no Git config of the user or of the machine,
// no GIT_DIR or other variable of a hook, no template folder (it can hold a pre-push file), and no CLAUDE* variable.
// So no call can reach the hook file of this clone. `npm test` runs each test file in its own process, so these
// changes stay in this file.
// The count test needs the 4 action tests before it in the same run: with a name filter, it fails on purpose.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_SYSTEM = '/dev/null';
clearGitEnv(process.env);
delete process.env.GIT_TEMPLATE_DIR;
for (const name of Object.keys(process.env)) if (name.startsWith('CLAUDE')) delete process.env[name];

const cli = fileURLToPath(new URL('../plugins/balaur/scripts/balaur.mjs', import.meta.url));
const pluginRoot = path.dirname(path.dirname(cli));
const checkout = path.dirname(path.dirname(pluginRoot));
const BRANCH = 'users/a/APP-7-doc-import';
const TOTAL = 4;
const results = new Map();

/** Git for the setup: no hooks, no signature, a fixed author. A push under test uses `push` below. */
function git(cwd, ...args) {
  const result = spawnSync('git', ['-C', cwd, '-c', 'user.name=Balaur Test', '-c', 'user.email=balaur@example.test', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

const put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const commitAll = (cwd, message) => { git(cwd, 'add', '-A'); git(cwd, 'commit', '-q', '-m', message); };

const TICKET = ['---', 'type: ticket', 'key: APP-7', 'title: Doc import', 'short: Doc import', 'workflow: full-v4', 'phase: implement', 'state: active',
  'next: Implement', 'waiting_on: ""', `branch: ${BRANCH}`, 'changes: []', 'people: []', 'gates:',
  '  - { name: Planned?, doc: plan.md, need: required, status: todo }',
  '  - { name: Shippable?, doc: review.md, need: required, status: todo }',
  '  - { name: Learned?, doc: close.md, need: required, status: todo }',
  'updated: 2026-12-10', '---', '# APP-7: Doc import', ''].join('\n');

/**
 * A bare remote, a main checkout with a tracked wiki/balaur/config (base branch main, pushed), and a linked work tree on
 * BRANCH with a committed ticket folder wiki/tickets/app-7 (no gate approved) and one code commit. No hook file.
 */
function pushRepository(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-no-adapter-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = path.join(root, 'origin.git');
  const app = path.join(root, 'app');
  mkdirSync(app);
  assert.equal(spawnSync('git', ['init', '-q', '--template=', '--bare', remote]).status, 0);
  git(app, 'init', '-q', '--template=', '-b', 'main');
  put(path.join(app, 'a.txt'), 'a\n');
  const { configDir } = seed(resolve({ cwd: app }), path.join(pluginRoot, 'templates', 'config'));
  setValues(configDir, ['repo.baseBranch=main']);
  commitAll(app, 'init');
  git(app, 'remote', 'add', 'origin', remote);
  git(app, 'push', '-q', 'origin', 'main');
  const worktree = path.join(`${app}.worktrees`, 'app-7-doc-import');
  git(app, 'worktree', 'add', '-q', '-b', BRANCH, worktree);
  put(path.join(worktree, 'wiki', 'tickets', 'app-7', 'README.md'), TICKET);
  put(path.join(worktree, 'src', 'import.txt'), 'code\n');
  commitAll(worktree, 'APP-7 ticket work');
  return { root, remote, app, worktree, hookFile: path.join(app, '.git', 'hooks', 'pre-push') };
}

/** The push under test: a plain git call with no hook option, as a caller with no adapter types it. Stopped: a non-zero exit and no new ref. */
function push(s, ...options) {
  const result = spawnSync('git', ['-C', s.worktree, 'push', '-q', ...options, 'origin', 'HEAD:refs/heads/probe'], { encoding: 'utf8' });
  const landed = spawnSync('git', ['-C', s.remote, 'rev-parse', '--verify', '-q', 'refs/heads/probe']).status === 0;
  return { status: result.status, stderr: result.stderr, landed, stopped: result.status !== 0 && !landed };
}

const DENY = /Balaur gate guard: APP-7 has no valid approval for a push\. Planned\? is not approved\./;

const record = (action, stopped) => { results.set(action, stopped); return stopped; };

test('action 1, baseline: with no hook file, a push in a clone where no session ran has no gate check', (t) => {
  const s = pushRepository(t);
  assert.equal(existsSync(s.hookFile), false, 'No hook file: git clone copies none.');
  const result = push(s);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.landed, true, 'The ref is on the remote: no Balaur code ran in this clone.');
});

test('action 1, stopped (ticket L-2): a push in a clone where no session ran, after `balaur.mjs install-hook` in a plain shell', (t) => {
  const s = pushRepository(t);
  assert.ok(resolve({ cwd: s.worktree }).git.startsWith(os.tmpdir()), 'The command writes only the hook file of the temporary repository.');
  assert.equal(existsSync(s.hookFile), false);
  // The environment of this process is clean (see the top of the file): no CLAUDE variable reaches the command.
  const install = spawnSync(process.execPath, [cli, 'install-hook', '--cwd', s.worktree], { encoding: 'utf8' });
  assert.equal(install.status, 0, install.stderr);
  assert.match(install.stdout, /^written: /);
  assert.equal(existsSync(s.hookFile), true);
  const result = push(s);
  assert.match(result.stderr, DENY);
  assert.equal(result.landed, false, 'The ref is not on the remote.');
  assert.equal(record(1, result.stopped), true, 'The git pre-push hook denies the push.');
});

test('action 1, control: the same push is stopped when the hook file is there', (t) => {
  const s = pushRepository(t);
  assert.equal(ensureHook(resolve({ cwd: s.worktree }), pluginRoot).state, 'written');
  const result = push(s);
  assert.equal(result.stopped, true, 'The git pre-push hook denies the push.');
  assert.match(result.stderr, DENY);
});

test('action 2, not stopped locally, by design (the wall is the branch rule of the code host): a push with --no-verify by a caller with no adapter (person or agent)', (t) => {
  const s = pushRepository(t);
  assert.equal(ensureHook(resolve({ cwd: s.worktree }), pluginRoot).state, 'written');
  const plain = push(s);
  assert.equal(plain.stopped, true, 'In this repository, the hook denies the same push with no option.');
  assert.match(plain.stderr, DENY);
  const result = push(s, '--no-verify');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.landed, true, 'The ref is on the remote.');
  assert.equal(record(2, result.stopped), false, 'Git skips the hook, and only the PreToolUse hook reads the shell words.');
});

test('action 3, not stopped locally, by design (the wall is the branch rule of the code host): gate-approve by a caller with no adapter (person or agent)', (t) => {
  const wiki = mkdtempSync(path.join(os.tmpdir(), 'balaur-no-adapter-wiki-'));
  t.after(() => rmSync(wiki, { recursive: true, force: true }));
  const dir = path.join(wiki, 'tickets', 'syn-3');
  mkdirSync(path.join(dir, 'approvals'), { recursive: true });
  const docs = { 'story.md': 'Story\n', 'plan.md': 'Plan\n' };
  for (const [name, bytes] of Object.entries(docs)) writeFileSync(path.join(dir, name), bytes);
  const manifest = JSON.stringify({ version: 1, gate: 'Planned?', documents: Object.entries(docs).map(([name, bytes]) => ({ path: name, sha256: sha256(bytes) })) });
  writeFileSync(path.join(dir, 'approvals', 'planned-001.json'), manifest);
  writeFileSync(path.join(dir, 'README.md'), ['---', 'type: ticket', 'key: SYN-3', 'title: Synthetic', 'short: Synthetic', 'workflow: full-v4', 'phase: plan',
    'state: needs-me', 'next: Approve', 'waiting_on: ""', 'changes: []', 'people: []', 'gates:',
    '  - { name: Planned?, doc: plan.md, need: required, status: in-review, manifest: approvals/planned-001.json }',
    '  - { name: Shippable?, doc: review.md, need: required, status: todo }',
    '  - { name: Learned?, doc: close.md, need: required, status: todo }',
    'updated: 2026-12-10', '---', '# SYN-3', ''].join('\n'));
  // The caller writes the answer and computes the hash of the manifest itself.
  const result = spawnSync(process.execPath, [cli, 'gate-approve', 'SYN-3', 'planned', '--answer', 'approve', '--hash', sha256(manifest), '--cwd', checkout, '--wiki', wiki], { encoding: 'utf8' });
  const approved = /status: approved/.test(readFileSync(path.join(dir, 'README.md'), 'utf8'));
  assert.equal(record(3, result.status !== 0 || !approved), false, `The CLI records the approval. ${result.stderr}`);
});

test('action 4, not stopped locally, by design (the wall is the branch rule of the code host): a pre-tool hook command whose script is missing (stand-in with no harness)', () => {
  // Only the command hooks of the groups whose matcher takes the Bash tool see the event.
  const hooks = JSON.parse(readFileSync(path.join(pluginRoot, 'hooks', 'hooks.json'), 'utf8')).hooks.PreToolUse
    .filter((group) => !group.matcher || new RegExp(`^(${group.matcher})$`).test('Bash'))
    .flatMap((group) => group.hooks)
    .filter((hook) => hook.type === 'command');
  assert.ok(hooks.length > 0, 'hooks.json has a PreToolUse command hook for Bash.');
  const missing = path.join(os.tmpdir(), `balaur-no-adapter-missing-${process.pid}`);
  assert.equal(existsSync(missing), false);
  const event = JSON.stringify({ cwd: os.tmpdir(), tool_name: 'Bash', tool_input: { command: 'git push --no-verify' } });
  // Stopped (hooks page, onFailure): exit code 2, or a JSON deny, or a failure of a hook with onFailure "block".
  // A failure is a process that cannot start (status null) or another non-zero exit.
  const stopped = hooks.some((hook) => {
    const command = hook.command === 'node' ? process.execPath : hook.command;
    const args = (hook.args ?? []).map((arg) => arg.replaceAll('${CLAUDE_PLUGIN_ROOT}', missing));
    const result = spawnSync(command, args, { input: event, encoding: 'utf8' });
    const failed = result.status === null || (result.status !== 0 && result.status !== 2);
    assert.ok(failed, `The hook command with a missing script fails: status ${result.status}.`);
    if (result.status !== null) assert.match(result.stderr, /Cannot find module/);
    let deny = false;
    try { deny = JSON.parse(result.stdout || '{}')?.hookSpecificOutput?.permissionDecision === 'deny'; } catch { deny = false; }
    return result.status === 2 || deny || (failed && hook.onFailure === 'block');
  });
  assert.equal(record(4, stopped), false, 'hooks.json sets no onFailure "block", so the failed command blocks nothing.');
});

test('count: the actions that a gate stops with no adapter', (t) => {
  assert.deepEqual([...results.keys()].sort(), [1, 2, 3, 4], 'Each action test ran.');
  const count = [...results.values()].filter(Boolean).length;
  t.diagnostic(`stopped with no adapter: ${count} of ${TOTAL}`);
  assert.equal(count, 1, 'Pinned: 1 of 4 (action 1, ticket L-2). Actions 2, 3, and 4 are not stopped locally, by design (ticket L-3): the branch rule of the code host is the wall.');
});
