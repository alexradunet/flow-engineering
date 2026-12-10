// The resolver: the wiki is wiki/ of the checkout of the session, and the state folder is in the git folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolve, normalizeRemote } from '../plugins/balaur/scripts/lib/repo.mjs';

let root, app, worktree, early, plain, bare;
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();
const put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };

before(() => {
  root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'balaur-repo-')));
  // A repository that has an old worktree before its wiki exists, a wiki in its main checkout, and a worktree that has the wiki.
  app = path.join(root, 'app');
  mkdirSync(app);
  git(app, 'init', '-q', '-b', 'main');
  git(app, 'remote', 'add', 'origin', 'git@github.com:Owner/App.git');
  put(path.join(app, 'a.txt'), 'a');
  git(app, 'add', '.');
  git(app, 'commit', '-q', '-m', 'init');
  early = path.join(root, 'app.worktrees', 'early');
  git(app, 'worktree', 'add', '-q', '-b', 'early', early);
  put(path.join(app, 'wiki', 'balaur', 'config', 'repo.md'), '---\nbaseBranch: main\n---\n');
  git(app, 'add', '.');
  git(app, 'commit', '-q', '-m', 'wiki');
  worktree = path.join(root, 'app.worktrees', 'feat');
  git(app, 'worktree', 'add', '-q', '-b', 'feat', worktree);
  mkdirSync(path.join(worktree, 'sub'));
  // A repository with a folder wiki/ of its own and no wiki/balaur.
  plain = path.join(root, 'plain');
  mkdirSync(plain);
  git(plain, 'init', '-q', '-b', 'main');
  put(path.join(plain, 'wiki', 'page.md'), '# A page of the project\n');
  bare = path.join(root, 'no-git');
  mkdirSync(bare);
});

after(() => rmSync(root, { recursive: true, force: true }));

test('normalizeRemote handles scp, ssh, and https forms', () => {
  assert.equal(normalizeRemote('git@github.com:Owner/App.git'), 'https://github.com/owner/app');
  assert.equal(normalizeRemote('ssh://git@gitlab.com:2222/group/sub/app.git'), 'https://gitlab.com/group/sub/app');
  assert.equal(normalizeRemote('https://user@github.com/Owner/App/'), 'https://github.com/owner/app');
  assert.equal(normalizeRemote(null), null);
});

test('the main checkout: the wiki is wiki/ of the checkout, and the state folder is in the git folder', () => {
  const r = resolve({ cwd: app });
  assert.deepEqual(r, {
    top: app,
    repo: { path: app, remote: 'https://github.com/owner/app', worktree: null },
    wiki: { path: path.join(app, 'wiki'), exists: true, source: 'repo' },
    tickets: path.join(app, 'wiki', 'tickets'),
    git: path.join(app, '.git'),
    state: path.join(app, '.git', 'balaur'),
    configDir: path.join(app, 'wiki', 'balaur', 'config'),
  });
  assert.deepEqual(resolve({ cwd: path.join(app, 'wiki', 'balaur') }), r, 'a folder inside the checkout gives the same place');
});

test('a linked worktree has the wiki of its own checkout, and the state folder of the main repository', () => {
  const r = resolve({ cwd: path.join(worktree, 'sub') });
  assert.equal(r.top, worktree);
  assert.deepEqual(r.repo, { path: app, remote: 'https://github.com/owner/app', worktree });
  assert.deepEqual([r.wiki.path, r.wiki.exists, r.wiki.source], [path.join(worktree, 'wiki'), true, 'repo']);
  assert.deepEqual([r.tickets, r.configDir], [path.join(worktree, 'wiki', 'tickets'), path.join(worktree, 'wiki', 'balaur', 'config')]);
  assert.equal(r.state, path.join(app, '.git', 'balaur'), 'one state folder for all worktrees');
});

test('a worktree of a branch that has no wiki/balaur has no wiki, also when the main checkout has one', () => {
  const r = resolve({ cwd: early });
  assert.deepEqual([r.wiki.path, r.wiki.exists], [path.join(early, 'wiki'), false]);
  assert.equal(resolve({ cwd: app }).wiki.exists, true);
});

test('a repository with a folder wiki/ of its own and no wiki/balaur has no wiki; no repository has no wiki', () => {
  const own = resolve({ cwd: plain });
  assert.deepEqual([own.wiki.path, own.wiki.exists, own.configDir], [path.join(plain, 'wiki'), false, path.join(plain, 'wiki', 'balaur', 'config')]);
  assert.equal(own.repo.remote, null);
  assert.equal(resolve({ cwd: plain }).state, path.join(plain, '.git', 'balaur'));
});

test('--wiki names the wiki for one call: it exists when the folder exists, and the state folder is inside it', () => {
  const given = path.join(root, 'given');
  const missing = resolve({ cwd: app, wiki: given });
  assert.deepEqual([missing.wiki.path, missing.wiki.exists, missing.wiki.source], [given, false, 'override']);
  mkdirSync(given);
  const r = resolve({ cwd: worktree, wiki: given });
  assert.deepEqual([r.wiki.exists, r.tickets, r.configDir, r.state], [true, path.join(given, 'tickets'), path.join(given, 'balaur', 'config'), path.join(given, '.state')]);
  assert.deepEqual([r.top, r.repo.path, r.repo.worktree], [worktree, app, worktree], 'the repository is still the one of cwd');
});

test('the place has no Balaur folder, no raw or archive folder, and no binding', () => {
  const r = resolve({ cwd: app });
  // `git` is the common git folder (its hooks/ holds the pre-push hook file): it is no folder of Balaur.
  assert.deepEqual(Object.keys(r).sort(), ['configDir', 'git', 'repo', 'state', 'tickets', 'top', 'wiki']);
  assert.deepEqual(Object.keys(r.wiki).sort(), ['exists', 'path', 'source']);
});

test('a folder outside Git fails with not-git', () => {
  assert.throws(() => resolve({ cwd: bare }), (e) => e.code === 'not-git');
});
