// The folders of a repository: the layout functions, the session context, the tickets of all worktrees, and the local key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContext } from '../plugins/balaur/scripts/lib/hook.mjs';
import { configOf, hasBalaur, otherRepos, overrideState, stateIn, ticketsOf, wikiOf } from '../plugins/balaur/scripts/lib/layout.mjs';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { initWiki } from '../plugins/balaur/scripts/lib/setup.mjs';
import { findTicket, listAllTickets, listTickets, nextLocalKey } from '../plugins/balaur/scripts/lib/tickets.mjs';

const cli = fileURLToPath(new URL('../plugins/balaur/scripts/balaur.mjs', import.meta.url));
const plugin = path.dirname(path.dirname(cli));

function space(t) {
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'balaur-layout-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
  const put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
  // A repository with a committed wiki/balaur/config, so that each worktree has a wiki.
  const repo = (name) => {
    const dir = path.join(root, name);
    mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'remote', 'add', 'origin', `https://github.com/owner/${name}.git`);
    put(path.join(dir, 'wiki', 'balaur', 'config', 'repo.md'), '---\nbaseBranch: main\n---\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'first');
    return dir;
  };
  const tree = (main, slug) => { const dir = `${main}.worktrees/${slug}`; git(main, 'worktree', 'add', '-q', '-b', `users/t/${slug}`, dir); return dir; };
  const ticket = (at, key, { worktree = '' } = {}) => put(path.join(at, 'wiki', 'tickets', key.toLowerCase(), 'README.md'), [
    '---', 'type: ticket', `key: ${key}`, `title: Title of ${key}`, 'workflow: full-v4', 'phase: plan', 'state: active', `next: Next of ${key}`, 'waiting_on: ""',
    `worktree: "${worktree}"`, 'changes: []', 'people: []', 'gates:', '  - { name: Planned?, doc: plan.md, need: required, status: todo }', 'updated: 2026-10-01', '---', `# ${key}`, '',
  ].join('\n'));
  return { root, git, put, repo, tree, ticket };
}

test('the layout functions name each folder of a wiki', () => {
  const top = path.resolve(path.sep, 'w', 'app');
  const wiki = wikiOf(top);
  assert.deepEqual([wiki, ticketsOf(wiki), configOf(wiki), stateIn(path.join(top, '.git')), overrideState(wiki)], [
    path.join(top, 'wiki'), path.join(top, 'wiki', 'tickets'), path.join(top, 'wiki', 'balaur', 'config'), path.join(top, '.git', 'balaur'), path.join(top, 'wiki', '.state'),
  ]);
});

test('a wiki exists when it has the folder balaur: a folder wiki/ of the repository is not enough', (t) => {
  const s = space(t);
  s.put(path.join(s.root, 'a', 'wiki', 'page.md'), 'x');
  s.put(path.join(s.root, 'b', 'wiki', 'balaur', 'config', 'repo.md'), 'x');
  assert.deepEqual([hasBalaur(path.join(s.root, 'a', 'wiki')), hasBalaur(path.join(s.root, 'b', 'wiki')), hasBalaur(path.join(s.root, 'none', 'wiki'))], [false, true, false]);
});

test('otherRepos: each folder next to the main checkout with wiki/balaur/config, by name, and not this one', (t) => {
  const s = space(t);
  for (const name of ['mine', 'b', 'a']) s.put(path.join(s.root, name, 'wiki', 'balaur', 'config', 'repo.md'), 'x');
  s.put(path.join(s.root, 'tool', 'wiki', 'page.md'), 'x'); // a folder wiki/ with no balaur/config
  s.put(path.join(s.root, 'file-here'), 'a file');
  mkdirSync(path.join(s.root, 'mine.worktrees'));
  assert.deepEqual(otherRepos(path.join(s.root, 'mine')).map((dir) => path.basename(dir)), ['a', 'b']);
  assert.deepEqual(otherRepos(path.join(s.root, 'missing', 'x')), []);
});

test('the session context names the repository, the wiki, and the config, and no Balaur folder', (t) => {
  const s = space(t);
  const app = path.join(s.root, 'app');
  mkdirSync(app);
  s.git(app, 'init', '-q', '-b', 'main');
  initWiki(resolve({ cwd: app }));
  const { body } = buildContext({ cwd: app, source: 'startup', prompt: '' }, { cli, env: process.env });
  const line = body.split('\n').find((text) => text.startsWith('`<plugin>`'));
  assert.equal(line, `\`<plugin>\` is \`${plugin}\`. \`<repo>\` is \`${app}\`. \`<wiki>\` is \`${path.join(app, 'wiki')}\`. \`<config>\` is \`${path.join(app, 'wiki', 'balaur', 'config')}\`.`);
  assert.ok(!body.includes('`<balaur>`'));
  assert.deepEqual(readdirSync(s.root), ['app'], 'the session start writes nothing next to the repository');
});

test('the tickets of all worktrees: a ticket of a linked worktree is found from the main checkout and from another worktree', (t) => {
  const s = space(t);
  const app = s.repo('app');
  const one = s.tree(app, 'L-1-fix');
  const two = s.tree(app, 'L-2-more');
  s.ticket(one, 'L-1', { worktree: one });
  s.ticket(two, 'L-2', { worktree: two });
  s.ticket(app, 'L-3');
  assert.deepEqual(listTickets(path.join(app, 'wiki')).map((entry) => entry.folder), ['l-3'], 'one tree');
  for (const from of [app, one, two]) {
    const where = resolve({ cwd: from });
    const all = listAllTickets(where);
    assert.deepEqual(all.map((entry) => [entry.ticket.key, entry.tree]), [['L-3', app], ['L-1', one], ['L-2', two]], from);
    assert.equal(findTicket(where, 'l-1').dir, path.join(one, 'wiki', 'tickets', 'l-1'));
    assert.equal(findTicket(where, 'L-2').file, path.join(two, 'wiki', 'tickets', 'l-2', 'README.md'));
  }
  assert.throws(() => findTicket(resolve({ cwd: app }), 'L-9'), /No ticket folder for L-9 in .*tickets/);
  // A broken README is an entry with an error, and findTicket names the file.
  s.put(path.join(two, 'wiki', 'tickets', 'l-5', 'README.md'), '---\nkey: L-5\n---\n');
  const broken = listAllTickets(resolve({ cwd: app })).find((entry) => entry.folder === 'l-5');
  assert.ok(broken.error && broken.head.key === 'L-5' && broken.tree === two);
  assert.throws(() => findTicket(resolve({ cwd: app }), 'L-5'), /README\.md/);
});

test('--wiki reads only that folder, and no other worktree', (t) => {
  const s = space(t);
  const app = s.repo('app');
  const one = s.tree(app, 'L-1-fix');
  s.ticket(one, 'L-1', { worktree: one });
  s.ticket(path.join(s.root, 'given'), 'G-1');
  const where = resolve({ cwd: app, wiki: path.join(s.root, 'given', 'wiki') });
  assert.deepEqual(listAllTickets(where).map((entry) => entry.ticket.key), ['G-1']);
  assert.throws(() => findTicket(where, 'L-1'), /No ticket folder for L-1/);
});

test('nextLocalKey counts up from the counter, the ticket folders, and the summary pages of all worktrees', (t) => {
  const s = space(t);
  const app = s.repo('app');
  const one = s.tree(app, 'L-1-fix');
  const where = (from = app) => resolve({ cwd: from });
  const counter = path.join(app, '.git', 'balaur', 'local-key');
  assert.deepEqual([nextLocalKey(where()), nextLocalKey(where())], ['L-1', 'L-2']);
  assert.equal(readFileSync(counter, 'utf8').trim(), '2');
  assert.equal(nextLocalKey(where(one)), 'L-3', 'the worktree shares the counter of the repository');
  mkdirSync(path.join(one, 'wiki', 'tickets', 'l-7'), { recursive: true });
  assert.equal(nextLocalKey(where()), 'L-8', 'a ticket folder in another worktree');
  s.put(path.join(app, 'wiki', 'tickets', 'L-12.md'), '# L-12 Done\n');
  s.put(path.join(app, 'wiki', 'tickets', 'app-99.md'), '# APP-99 Other\n');
  assert.equal(nextLocalKey(where(one)), 'L-13', 'a summary page in the main checkout, in any letter case, and no other prefix');
  s.put(path.join(one, 'wiki', 'tickets', 'l-20.md'), '# L-20\n');
  mkdirSync(path.join(app, 'wiki', 'tickets', 'l-30.md'));
  assert.equal(nextLocalKey(where()), 'L-21', 'a page in a worktree counts; a folder with the name of a page does not');
  writeFileSync(counter, '40\n');
  assert.equal(nextLocalKey(where()), 'L-41', 'a higher counter wins');
  writeFileSync(counter, 'text');
  assert.equal(nextLocalKey(where()), 'L-21', 'a counter with text gives the scan result');
  assert.deepEqual(s.git(app, 'status', '--porcelain', '--', ':(top,exclude)wiki/tickets'), '', 'the counter is in the git folder: git sees no new file');
});

test('nextLocalKey with --wiki keeps the counter inside that folder', (t) => {
  const s = space(t);
  const given = path.join(s.root, 'given');
  mkdirSync(given);
  const where = resolve({ cwd: path.dirname(cli), wiki: given });
  assert.deepEqual([nextLocalKey(where), nextLocalKey(where)], ['L-1', 'L-2']);
  assert.equal(readFileSync(path.join(given, '.state', 'local-key'), 'utf8').trim(), '2');
});

test('nextLocalKey refuses a link in place of the counter file', (t) => {
  const s = space(t);
  const app = s.repo('app');
  const state = path.join(app, '.git', 'balaur');
  mkdirSync(state, { recursive: true });
  s.put(path.join(s.root, 'other'), '5\n');
  try { symlinkSync(path.join(s.root, 'other'), path.join(state, 'local-key')); } catch { t.skip('Links cannot be made here.'); return; }
  assert.throws(() => nextLocalKey(resolve({ cwd: app })), /must not be a link/);
  assert.equal(readFileSync(path.join(s.root, 'other'), 'utf8'), '5\n');
});

test('balaur.mjs local-key prints the next key, as text or as JSON, and needs a wiki', (t) => {
  const s = space(t);
  const app = s.repo('app');
  const call = (...args) => spawnSync(process.execPath, [cli, 'local-key', ...args, '--cwd', app], { encoding: 'utf8' });
  assert.equal(call('--json').stdout.trim(), JSON.stringify({ key: 'L-1' }));
  assert.equal(call().stdout.trim(), 'L-2');
  const none = path.join(s.root, 'none');
  mkdirSync(none);
  s.git(none, 'init', '-q', '-b', 'main');
  const refused = spawnSync(process.execPath, [cli, 'local-key', '--cwd', none], { encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /No wiki at/);
  assert.equal(existsSync(path.join(none, '.git', 'balaur')), false);
});
