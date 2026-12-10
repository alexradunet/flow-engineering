import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOARD_ORDER, buildAllBoards, buildBoard, openGate, renderAllBoards, workdaysSince } from '../plugins/balaur/scripts/lib/board.mjs';
import { otherRepos } from '../plugins/balaur/scripts/lib/layout.mjs';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';

const cli = fileURLToPath(new URL('../plugins/balaur/scripts/balaur.mjs', import.meta.url));
const cwd = fileURLToPath(new URL('..', import.meta.url));

// A wiki folder that --wiki names: the tickets are in <root>/tickets/<key>. The board reads only this folder.
function wiki(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-board-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, text) => {
    const file = path.join(root, ...name.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const ticket = (key, { state = 'active', phase = 'plan', updated = '2026-10-01', short = '', gates = [], extra = [], people = [], item = '', changes = [] } = {}) => put(`tickets/${key}/README.md`, [
    '---', 'type: ticket', `key: ${key}`, `title: Title of ${key} | with a pipe`, ...(short ? [`short: ${short}`] : []),
    'workflow: full-v4', `phase: ${phase}`, `state: ${state}`, `next: Next step for ${key}`, 'waiting_on: ""',
    ...(item ? [`item: ${item}`] : []), ...(changes.length ? ['changes:', ...changes] : ['changes: []']), ...(people.length ? ['people:', ...people] : ['people: []']), 'gates:', ...gates, ...extra, `updated: ${updated}`, '---', `# ${key}`, '',
  ].join('\n'));
  return { root, put, ticket, where: () => resolve({ cwd, wiki: root }) };
}

const keysOf = (board) => board.groups.flatMap((group) => group.tickets).map((item) => item.key);

test('the board groups tickets by state in a fixed order and sorts keys by number', (t) => {
  const w = wiki(t);
  w.ticket('APP-10', { state: 'needs-me', short: 'Ten', gates: ['  - { name: Planned?, doc: plan.md, need: required, status: in-review }'] });
  w.ticket('APP-9', { state: 'needs-me', short: 'Nine' });
  w.ticket('APP-1', { state: 'done', phase: 'closed' });
  w.ticket('APP-2', { state: 'blocked', updated: '2026-10-04' });
  const board = buildBoard(w.where(), { today: '2026-10-05' });
  assert.deepEqual(board.groups.map((group) => group.state), BOARD_ORDER);
  assert.deepEqual(board.groups.map((group) => group.state), ['needs-me', 'blocked', 'go', 'active', 'waiting', 'done']);
  assert.deepEqual(board.groups[0].tickets.map((item) => item.key), ['APP-9', 'APP-10']);
  assert.equal(board.groups[0].tickets[1].sessionTitle, 'APP-10 - 🟡 - Ten');
  assert.equal(board.groups[0].tickets[1].title, 'Title of APP-10 | with a pipe');
  assert.deepEqual(board.groups[0].tickets[1].openGate, { name: 'Planned?', status: 'in-review' });
  assert.equal(board.groups[1].tickets[0].days, 1);
  assert.equal(board.groups.find((group) => group.state === 'done').tickets[0].key, 'APP-1');
  assert.equal(board.total, 4);
  assert.deepEqual(buildBoard(w.where(), { today: '2026-10-05' }), board, 'The same input gives the same board.');
});

test('people waits list open tickets with a waiting person after more than 3 working days', (t) => {
  assert.equal(workdaysSince('2026-10-02', '2026-10-05'), 1, 'Friday to Monday is one working day.');
  assert.equal(workdaysSince('2026-09-30', '2026-10-05'), 3);
  assert.equal(workdaysSince('', '2026-10-05'), null);
  const w = wiki(t);
  w.ticket('APP-1', { people: [
    '  - { name: Ana, role: reviewer, status: waiting, since: 2026-09-29, ask: "Review the plan" }',
    '  - { name: Bo, role: QA, status: waiting, since: 2026-09-30, ask: "Test data" }',
    '  - { name: Cy, role: PO, status: follow-up, since: 2026-09-01, ask: "Scope" }',
  ] });
  w.ticket('APP-2', { state: 'done', phase: 'closed', people: ['  - { name: Di, role: dev, status: waiting, since: 2026-09-01, ask: "Old" }'] });
  const board = buildBoard(w.where(), { today: '2026-10-05' });
  const active = board.groups.find((group) => group.state === 'active').tickets[0];
  assert.deepEqual(active.waits, [{ name: 'Ana', role: 'reviewer', ask: 'Review the plan', since: '2026-09-29', workdays: 4 }]);
  assert.deepEqual(board.groups.find((group) => group.state === 'done').tickets[0].waits, []);
});

test('the open gate prefers in-review, then blocked, then todo, and ignores recommended gates', () => {
  const gates = (...list) => ({ gates: list.map(([name, status, need = 'required']) => ({ name, status, need })) });
  assert.deepEqual(openGate(gates(['Planned?', 'approved'], ['Learned?', 'todo'], ['Shippable?', 'in-review'])), { name: 'Shippable?', status: 'in-review' });
  assert.deepEqual(openGate(gates(['Planned?', 'todo'], ['Shippable?', 'blocked'])), { name: 'Shippable?', status: 'blocked' });
  assert.equal(openGate(gates(['Extra?', 'in-review', 'recommended'], ['Planned?', 'skipped'])), null);
});

test('a card has the item link and the changes of the README; a bad README is a read error', (t) => {
  const w = wiki(t);
  w.ticket('APP-3', { state: 'waiting', item: 'https://tracker.example.test/APP-3', changes: ['  - { url: "https://host.example.test/pr/12", state: open, label: PR }'] });
  w.ticket('APP-4', { state: 'go' });
  w.put('tickets/APP-5/README.md', '---\nkey: APP-5\n---\n');
  mkdirSync(path.join(w.root, 'tickets', 'empty'), { recursive: true });
  w.put('tickets/APP-6.md', '# APP-6 summary page of a closed ticket\n');
  const board = buildBoard(w.where(), { today: '2026-10-05' });
  const waiting = board.groups.find((group) => group.state === 'waiting').tickets[0];
  assert.equal(waiting.item, 'https://tracker.example.test/APP-3');
  assert.deepEqual(waiting.changes, [{ url: 'https://host.example.test/pr/12', state: 'open', label: 'PR' }]);
  assert.equal(waiting.sync, undefined, 'The board reads no sync note.');
  assert.deepEqual(board.errors.map((error) => error.folder), ['APP-5', 'empty']);
  assert.deepEqual(keysOf(board).sort(), ['APP-3', 'APP-4'], 'a summary page tickets/<key>.md is no open ticket');
});

test('an empty wiki gives an empty board, and a wrong date is an error', (t) => {
  const w = wiki(t);
  const board = buildBoard(w.where(), { today: '2026-10-05' });
  assert.equal(board.total, 0);
  assert.deepEqual(board.groups.map((group) => group.tickets.length), [0, 0, 0, 0, 0, 0]);
  assert.throws(() => buildBoard(w.where(), { today: '2026-13-01' }), /Invalid date/);
});

test('balaur.mjs board prints JSON or the group line, and writes no file', (t) => {
  const w = wiki(t);
  w.ticket('APP-7', { state: 'needs-me' });
  const listing = () => readdirSync(w.root, { recursive: true }).sort();
  const before = listing();
  const result = spawnSync(process.execPath, [cli, 'board', '--json', '--today', '2026-10-05', '--cwd', cwd, '--wiki', w.root], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.groups[0].tickets[0].key, 'APP-7');
  assert.ok(!('file' in report) && !('written' in report) && !('changed' in report), 'the board has no file');
  const human = spawnSync(process.execPath, [cli, 'board', '--today', '2026-10-05', '--cwd', cwd, '--wiki', w.root], { encoding: 'utf8' });
  assert.equal(human.status, 0, human.stderr);
  assert.equal(human.stdout, '🟡 Needs me 1 · 🔴 Blocked 0 · 🟢 Go 0 · ▶️ Active 0 · ⏳ Waiting 0 · ✅ Done 0\n');
  assert.deepEqual(listing(), before, 'the board writes no file');
  const bad = spawnSync(process.execPath, [cli, 'board', '--today', '--cwd', cwd, '--wiki', w.root], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--today needs a value/);
});

test('a local ticket shows on the board like each other ticket', (t) => {
  const w = wiki(t);
  w.ticket('L-3', { state: 'needs-me', short: 'Local fix' });
  const board = buildBoard(w.where(), { today: '2026-10-05' });
  assert.deepEqual(board.groups.filter((group) => group.tickets.length).map((group) => [group.state, group.tickets.map((item) => item.key)]), [['needs-me', ['L-3']]]);
  assert.equal(board.groups[0].tickets[0].sessionTitle, 'L-3 - 🟡 - Local fix');
});

// Repositories next to each other in one folder: <root>/<name> with a committed wiki/balaur/config. A ticket is <tree>/wiki/tickets/<key>/README.md.
function repos(t) {
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'balaur-board-all-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
  const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd: dir, encoding: 'utf8' }).trim();
  const repo = (name, { balaur = true } = {}) => {
    const main = path.join(root, name);
    mkdirSync(main);
    git(main, 'init', '-q', '-b', 'main');
    put(path.join(main, 'wiki', balaur ? 'balaur/config/repo.md' : 'page.md'), '---\nbaseBranch: main\n---\n');
    git(main, 'add', '-A');
    git(main, 'commit', '-q', '-m', 'first');
    const ticket = (key, { state = 'needs-me', worktree = '', tree = worktree || main, updated = '2026-10-01' } = {}) => put(path.join(tree, 'wiki', 'tickets', key.toLowerCase(), 'README.md'), [
      '---', 'type: ticket', `key: ${key}`, `title: Title of ${key}`, 'workflow: full-v4', 'phase: plan', `state: ${state}`, `next: Next of ${key}`, 'waiting_on: ""',
      `worktree: "${worktree.replaceAll('\\', '/')}"`, 'changes: []', 'people: []', 'gates:',
      '  - { name: Planned?, doc: plan.md, need: required, status: in-review }', `updated: ${updated}`, '---', `# ${key}`, '',
    ].join('\n'));
    const tree = (slug) => { const dir = path.join(root, `${name}.worktrees`, slug); git(main, 'worktree', 'add', '-q', '-b', `users/t/${slug}`, dir); return dir; };
    return { main, ticket, tree, where: (from = main) => resolve({ cwd: from }) };
  };
  return { root, put, git, repo };
}

test('the board of the main checkout shows a ticket that lives in a linked worktree', (t) => {
  const s = repos(t);
  const mine = s.repo('mine');
  const tree = mine.tree('L-1-fix');
  mine.ticket('L-1', { worktree: tree });
  mine.ticket('L-2', { state: 'active' });
  assert.equal(existsSync(path.join(mine.main, 'wiki', 'tickets', 'l-1')), false, 'the live copy is only in the worktree');
  for (const from of [mine.main, tree]) {
    const board = buildBoard(mine.where(from), { today: '2026-10-05' });
    assert.equal(board.total, 2, from);
    assert.deepEqual(keysOf(board).sort(), ['L-1', 'L-2'], from);
  }
  const cliBoard = JSON.parse(spawnSync(process.execPath, [cli, 'board', '--json', '--today', '2026-10-05', '--cwd', mine.main], { encoding: 'utf8' }).stdout);
  assert.equal(cliBoard.total, 2);
  assert.equal(cliBoard.groups[0].tickets[0].key, 'L-1');
  assert.equal(cliBoard.groups[0].tickets[0].resumeFolder, tree);
});

test('the same key in 2 trees gives one card: the live copy, else the copy of the session tree, else the first', (t) => {
  const s = repos(t);
  const mine = s.repo('mine');
  const tree = mine.tree('L-1-fix');
  const other = mine.tree('L-1-other');
  const stateOf = (from) => buildBoard(mine.where(from), { today: '2026-10-05' }).groups.flatMap((group) => group.tickets).map((item) => `${item.key}:${item.state}`);
  // A pushed copy in the main checkout is old. The README of the live copy names its own tree.
  mine.ticket('L-1', { worktree: tree, tree: mine.main, state: 'active' });
  mine.ticket('L-1', { worktree: tree, state: 'needs-me' });
  for (const from of [mine.main, tree, other]) assert.deepEqual(stateOf(from), ['L-1:needs-me'], from);
  // No README names its tree: the copy of the tree of the session wins, and the main checkout is first for the others.
  mine.ticket('L-1', { worktree: path.join(s.root, 'gone'), tree: mine.main, state: 'active' });
  mine.ticket('L-1', { worktree: path.join(s.root, 'gone'), tree, state: 'waiting' });
  assert.deepEqual(stateOf(tree), ['L-1:waiting']);
  assert.deepEqual(stateOf(mine.main), ['L-1:active']);
  assert.deepEqual(stateOf(other), ['L-1:active']);
});

test('buildAllBoards lists this repository first, then the other repositories by name, and writes no file', (t) => {
  const s = repos(t);
  const zeta = s.repo('zeta');
  const alpha = s.repo('alpha');
  const mine = s.repo('mine');
  zeta.ticket('Z-1');
  alpha.ticket('A-2');
  alpha.ticket('A-1');
  mine.ticket('M-1');
  s.repo('tool', { balaur: false }).ticket('T-1'); // a code repository with a folder wiki/ of its own and no wiki/balaur/config
  const tree = mine.tree('M-2-fix');
  mine.ticket('M-2', { worktree: tree });
  const all = buildAllBoards(mine.where(), { today: '2026-10-05' });
  assert.deepEqual(all.repos.map((row) => [row.repo, row.current]), [['mine', true], ['alpha', false], ['zeta', false]]);
  assert.deepEqual(all.needsMe.map((item) => `${item.repo}:${item.key}`), ['mine:M-1', 'mine:M-2', 'alpha:A-1', 'alpha:A-2', 'zeta:Z-1']);
  assert.deepEqual(all.errors, []);
  assert.equal(all.version, 1);
  assert.deepEqual(otherRepos(mine.main).map((dir) => path.basename(dir)), ['alpha', 'zeta']);
  assert.deepEqual(buildAllBoards(mine.where(tree), { today: '2026-10-05' }).repos.map((row) => row.repo), ['mine', 'alpha', 'zeta'], 'the same list from a worktree');
  assert.match(renderAllBoards(all)[0], /^🟡 mine 2 · alpha 2 · zeta 1$/);
  for (const dir of [mine.main, tree]) assert.equal(s.git(dir, 'status', '--porcelain', '--', ':(top,exclude)wiki/tickets'), '', `no new file in ${dir}`);
  assert.equal(existsSync(path.join(mine.main, '.git', 'balaur')), false, 'no state folder');
});

test('buildAllBoards: a repository that cannot be read is an error row; --wiki gives only this wiki', (t) => {
  const s = repos(t);
  const mine = s.repo('mine');
  const broken = s.repo('broken');
  mine.ticket('M-1');
  rmSync(path.join(broken.main, 'wiki', 'tickets'), { recursive: true, force: true });
  s.put(path.join(broken.main, 'wiki', 'tickets'), 'a file, not a folder');
  s.put(path.join(s.root, 'nogit', 'wiki', 'balaur', 'config', 'repo.md'), 'x'); // a folder that is no git repository
  const all = buildAllBoards(mine.where(), { today: '2026-10-05' });
  const row = all.repos.find((item) => item.repo === 'broken');
  assert.equal(row.board, null);
  assert.ok(row.error);
  assert.deepEqual(all.errors.map((item) => item.repo).sort(), ['broken', 'nogit']);
  assert.equal(all.needsMe.length, 1);
  assert.match(renderAllBoards(all).join('\n'), /read error: /);
  const plain = wiki(t);
  assert.deepEqual(buildAllBoards(plain.where(), { today: '2026-10-05' }).repos.map((item) => item.current), [true]);
});

test('balaur.mjs board --all prints the text and the JSON and writes no file', (t) => {
  const s = repos(t);
  const mine = s.repo('mine');
  s.repo('other').ticket('O-1');
  mine.ticket('M-1');
  const run = (...extra) => spawnSync(process.execPath, [cli, 'board', '--all', '--today', '2026-10-05', '--cwd', mine.main, ...extra], { encoding: 'utf8' });
  const text = run();
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^🟡 mine 1 · other 1\n/);
  const json = JSON.parse(run('--json').stdout);
  assert.deepEqual(json.needsMe.map((item) => item.key), ['M-1', 'O-1']);
  assert.equal(s.git(mine.main, 'status', '--porcelain', '--', ':(top,exclude)wiki/tickets'), '');
});

test('each ticket has a resume folder: the worktree when it exists, else the main checkout', (t) => {
  const s = repos(t);
  const mine = s.repo('mine');
  const tree = mine.tree('M-1-fix');
  mine.ticket('M-1', { worktree: tree });
  mine.ticket('M-2');
  mine.ticket('M-3', { worktree: path.join(s.root, 'mine.worktrees', 'removed'), tree: mine.main });
  const folders = (from) => Object.fromEntries(buildBoard(mine.where(from), { today: '2026-10-05' }).groups.flatMap((group) => group.tickets).map((item) => [item.key, item.resumeFolder]));
  assert.deepEqual(folders(mine.main), { 'M-1': tree, 'M-2': mine.main, 'M-3': mine.main });
  assert.deepEqual(folders(tree), { 'M-1': tree, 'M-2': mine.main, 'M-3': mine.main }, 'the main checkout, not the session tree');
});
