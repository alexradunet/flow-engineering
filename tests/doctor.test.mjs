import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { initWiki, seed } from '../plugins/balaur/scripts/lib/setup.mjs';
import { doctor } from '../plugins/balaur/scripts/balaur.mjs';
import { ensureHook } from '../plugins/balaur/scripts/lib/pre-push.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const realPlugin = path.join(here, '..', 'plugins', 'balaur');
// The tests read no Git config of the user or of the machine: a core.hooksPath there changes the state of the git pre-push hook file.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_SYSTEM = '/dev/null';
let root, app, env, where;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf8' });
const line = (results, check) => results.find((r) => r.check === check);
before(() => {
  root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'balaur-doctor-')));
  env = { ...process.env, BALAUR_DATA_DIR: path.join(root, 'data'), CLAUDE_CONFIG_DIR: path.join(root, 'no-claude-config') };
  app = path.join(root, 'app');
  mkdirSync(app);
  git(app, 'init', '-q', '-b', 'main');
  git(app, 'remote', 'add', 'origin', 'https://github.com/owner/app.git');
  where = resolve({ cwd: app });
  initWiki(where);
  seed(where, path.join(realPlugin, 'templates', 'config'));
});
after(() => rmSync(root, { recursive: true, force: true }));

test('doctor runs no login check, no profile check, and no credential or MCP check', () => {
  const results = doctor({ cwd: app, env });
  assert.ok(!results.some((r) => /login|^profile$|^cred:|^mcp:/.test(r.check)), results.map((r) => r.check).join(', '));
  assert.ok(!results.some((r) => /is not on PATH/.test(r.detail)));
});

test('doctor has no hook check, no trust check, and no check of a server, a page, or Mermaid', () => {
  const checks = doctor({ cwd: app, env }).map((item) => item.check);
  assert.ok(!checks.includes('hook'));
  assert.ok(!checks.includes('trust'));
  assert.ok(!checks.some((check) => /live|page|mermaid|server/i.test(check)));
});

test('fix commands: the wiki and the config files name an exact command', () => {
  const lone = path.join(root, 'lone');
  mkdirSync(lone);
  git(lone, 'init', '-q', '-b', 'main');
  assert.match(line(doctor({ cwd: lone, env }), 'wiki').detail, /Run "balaur\.mjs init", or say "set up balaur"\./);
  assert.equal(line(doctor({ cwd: lone, env }), 'wiki').status, 'fail');
  mkdirSync(path.join(lone, 'wiki'));
  assert.equal(line(doctor({ cwd: lone, env }), 'wiki').status, 'fail', 'a folder wiki/ of the repository is no Balaur wiki: it needs wiki/balaur');
  assert.ok(!doctor({ cwd: lone, env }).some((r) => r.check === 'wiki:binding'), 'there is no binding file');
  rmSync(path.join(where.configDir, 'policy.md'));
  assert.match(line(doctor({ cwd: app, env }), 'config:policy.md').detail, /Run "balaur\.mjs seed"\./);
});

test('doctor warns when a base branch is not the default branch of the remote, and stays quiet when origin/HEAD is unknown', () => {
  const file = path.join(where.configDir, 'repo.md');
  const original = readFileSync(file, 'utf8');
  try {
    writeFileSync(file, original.replace(/^baseBranch:.*$/m, 'baseBranch: develop'));
    assert.ok(!doctor({ cwd: app, env }).some((r) => r.check === 'config:baseBranch'), 'No origin/HEAD: no warning.');
    git(app, '-c', 'user.name=T', '-c', 'user.email=t@example.test', 'commit', '-q', '--allow-empty', '-m', 'init');
    git(app, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(app, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    const hit = doctor({ cwd: app, env }).find((r) => r.check === 'config:baseBranch');
    assert.equal(hit.status, 'warn');
    assert.match(hit.detail, /The base branch develop is not the default branch of the remote \(main\)/);
    writeFileSync(file, original.replace(/^baseBranch:.*$/m, 'baseBranch: main'));
    assert.ok(!doctor({ cwd: app, env }).some((r) => r.check === 'config:baseBranch'));
  } finally {
    writeFileSync(file, original);
    try { git(app, 'update-ref', '--no-deref', '-d', 'refs/remotes/origin/HEAD'); } catch { /* Not set. */ }
  }
});

test('doctor has a line for the git pre-push hook file: it warns for a missing, an old, and a foreign file, and it writes nothing', () => {
  const file = path.join(app, '.git', 'hooks', 'pre-push');
  const hook = () => line(doctor({ cwd: app, env }), 'hook:pre-push');
  rmSync(file, { force: true });
  assert.equal(hook().status, 'warn');
  assert.match(hook().detail, /pre-push is not there\. Run `balaur\.mjs install-hook` of the installed plugin .*or start a new Claude Code session in this repository: each one writes the file\./);
  assert.equal(existsSync(file), false, 'The doctor only reads.');
  assert.equal(ensureHook(resolve({ cwd: app }), '/old/plugin').state, 'written');
  assert.equal(hook().status, 'warn');
  assert.match(hook().detail, /names another plugin folder/);
  assert.equal(ensureHook(resolve({ cwd: app }), path.resolve(realPlugin)).state, 'written');
  assert.equal(hook().status, 'ok');
  assert.ok(hook().detail.includes(`${file} runs ${path.resolve(realPlugin)}`), hook().detail);
  writeFileSync(file, '#!/bin/sh\nexit 0\n');
  assert.equal(hook().status, 'warn');
  assert.match(hook().detail, /is the hook of another tool/);
  rmSync(file);
  git(app, 'config', 'core.hooksPath', '.husky');
  try {
    assert.equal(hook().status, 'warn');
    assert.match(hook().detail, /core\.hooksPath is \.husky, so Git does not run/);
  } finally { git(app, 'config', '--unset', 'core.hooksPath'); }
  const lone = path.join(root, 'no-wiki');
  mkdirSync(lone);
  git(lone, 'init', '-q', '-b', 'main');
  assert.equal(line(doctor({ cwd: lone, env }), 'hook:pre-push'), undefined, 'A repository with no wiki has no line.');
});

test('doctor has a statusline line: not set is ok, a missing shim is a warning that names the key to delete', () => {
  const config = path.join(root, 'claude-config');
  const own = { ...env, CLAUDE_CONFIG_DIR: config };
  assert.equal(line(doctor({ cwd: app, env: own }), 'statusline').status, 'ok');
  assert.match(line(doctor({ cwd: app, env: own }), 'statusline').detail, /not set/);
  mkdirSync(config, { recursive: true });
  const shim = path.join(root, 'gone-data', 'statusline.mjs');
  writeFileSync(path.join(config, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: `node "${shim}"` } }));
  const found = line(doctor({ cwd: app, env: own }), 'statusline');
  assert.equal(found.status, 'warn');
  assert.match(found.detail, /is missing/);
  assert.ok(found.detail.includes('Delete the "statusLine" key in'));
});
