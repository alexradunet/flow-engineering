import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { baseBranchOf, codeBinding, commitCode, commitsAfter, dirty, isAncestor } from '../plugins/balaur/scripts/lib/code-bind.mjs';

// A real repository: main has one commit, and the branch "feat" has one more.
function repo(t) {
  const tree = mkdtempSync(path.join(os.tmpdir(), 'balaur-code-bind-'));
  t.after(() => rmSync(tree, { recursive: true, force: true }));
  const run = (...args) => execFileSync('git', ['-C', tree, ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  execFileSync('git', ['init', '-q', '-b', 'main', tree], { windowsHide: true });
  for (const [k, v] of [['user.name', 'T'], ['user.email', 't@example.com'], ['commit.gpgsign', 'false'], ['core.hooksPath', '/dev/null']]) run('config', k, v);
  const write = (name, text) => writeFileSync(path.join(tree, name), text);
  write('a.txt', 'one\n');
  run('add', '.');
  run('commit', '-q', '-m', 'base');
  run('checkout', '-q', '-b', 'feat');
  write('a.txt', 'one\ntwo\n');
  run('commit', '-q', '-am', 'change');
  const bind = (extra = {}) => codeBinding({ worktree: tree, branch: 'feat', baseBranch: 'main', ...extra });
  return { tree, run, write, bind };
}

test('codeBinding gives the head, the merge base, the patch-id, and the branch', (t) => {
  const r = repo(t);
  const code = r.bind();
  assert.equal(code.head, r.run('rev-parse', 'feat'));
  assert.equal(code.base, r.run('rev-parse', 'main'));
  assert.equal(code.branch, 'feat');
  assert.match(code.patchId, /^[0-9a-f]{40,64}$/);
  assert.deepEqual(r.bind(), code, 'The same code gives the same binding.');
});

test('a clean rebase keeps the patch-id, a new commit and a whitespace-only edit change it', (t) => {
  const r = repo(t);
  const first = r.bind();
  r.run('checkout', '-q', 'main');
  r.write('b.txt', 'other\n');
  r.run('add', '.');
  r.run('commit', '-q', '-m', 'other');
  r.run('checkout', '-q', 'feat');
  r.run('rebase', '-q', 'main');
  const rebased = r.bind();
  assert.notEqual(rebased.head, first.head);
  assert.notEqual(rebased.base, first.base);
  assert.equal(rebased.patchId, first.patchId);
  r.write('c.txt', 'new\n');
  r.run('add', '.');
  r.run('commit', '-q', '-m', 'new commit');
  const more = r.bind();
  assert.notEqual(more.patchId, first.patchId);
  // A whitespace-only edit (a trailing space) must not keep the patch-id.
  r.write('a.txt', 'one\ntwo \n');
  r.run('commit', '-q', '-am', 'space');
  assert.notEqual(r.bind().patchId, more.patchId);
});

test('an empty diff throws "no code change"', (t) => {
  const r = repo(t);
  r.run('checkout', '-q', 'main');
  r.run('checkout', '-q', '-b', 'empty');
  assert.throws(() => r.bind({ branch: 'empty' }), /no code change/);
});

test('a missing origin/<base> falls back to <base>, and origin/<base> wins when it exists', (t) => {
  const r = repo(t);
  const local = r.bind();
  // origin/main exists and is one commit behind main: the merge base is the same here.
  r.run('update-ref', 'refs/remotes/origin/main', r.run('rev-parse', 'main'));
  assert.deepEqual(r.bind(), local);
  // A moved origin/main that holds the change makes the diff empty: the remote ref is the one that counts.
  r.run('update-ref', 'refs/remotes/origin/main', r.run('rev-parse', 'feat'));
  assert.throws(() => r.bind(), /no code change/);
  assert.throws(() => r.bind({ baseBranch: 'nope' }), /base branch nope is not known/);
});

test('errors: no branch, no worktree, a bad name, and the deadline', (t) => {
  const r = repo(t);
  assert.throws(() => r.bind({ branch: 'missing' }), /branch missing does not exist/);
  assert.throws(() => r.bind({ worktree: path.join(r.tree, 'gone') }), /failed|could not run/);
  assert.throws(() => r.bind({ worktree: '' }), /no worktree/);
  assert.throws(() => r.bind({ branch: '--all' }), /not valid/);
  assert.throws(() => r.bind({ baseBranch: '' }), /No valid base branch/);
  assert.throws(() => r.bind({ deadlineMs: 0 }), /did not finish/);
});

test('isAncestor, commitsAfter, and dirty', (t) => {
  const r = repo(t);
  const first = r.bind().head;
  r.write('a.txt', 'one\ntwo\nthree\n');
  r.run('commit', '-q', '-am', 'second');
  const second = r.run('rev-parse', 'HEAD');
  assert.equal(isAncestor(r.tree, first, second), true);
  assert.equal(isAncestor(r.tree, second, first), false);
  assert.equal(isAncestor(r.tree, '0123456789abcdef0123456789abcdef01234567', second), false, 'An unknown commit is not an ancestor.');
  assert.equal(isAncestor(r.tree, '--all', second), false, 'A non-hex word is refused.');
  assert.deepEqual(commitsAfter(r.tree, first, second).map((item) => item.subject), ['second']);
  assert.deepEqual(commitsAfter(r.tree, second, second), []);
  assert.equal(dirty(r.tree), false);
  r.write('new.txt', 'x\n');
  assert.equal(dirty(r.tree), true, 'An untracked file counts.');
});

test('baseBranchOf takes the row of the main checkout, else repo.baseBranch, else an empty text', () => {
  const config = { repo: { baseBranch: 'master', checkouts: [{ path: '/work/app', baseBranch: 'main' }, { path: '/work/lib', baseBranch: '' }] } };
  assert.equal(baseBranchOf(config, '/work/app'), 'main');
  assert.equal(baseBranchOf(config, '/work/lib'), 'master');
  assert.equal(baseBranchOf(config, '/work/other'), 'master');
  assert.equal(baseBranchOf({ repo: {} }, '/work/app'), '');
  assert.equal(baseBranchOf(null, '/work/app'), '');
});

test('M5: the patch-id does not depend on the Git config of the machine', (t) => {
  const r = repo(t);
  const plain = r.bind().patchId;
  r.run('config', 'color.ui', 'always');
  r.run('config', 'diff.context', '1');
  r.run('config', 'diff.algorithm', 'patience');
  r.run('config', 'diff.noprefix', 'true');
  r.run('config', 'diff.renames', 'copies');
  assert.equal(r.bind().patchId, plain);
});

test('an absolute deadline in the past stops the binding with the code deadline', (t) => {
  const r = repo(t);
  assert.throws(() => r.bind({ deadline: Date.now() - 1 }), (error) => error.code === 'deadline' && /did not finish/.test(error.message));
  assert.equal(r.bind({ deadline: Date.now() + 60000 }).branch, 'feat');
});

const FOLDER = { ticketFolder: 'l-1' };
const putIn = (r, name, text) => { const file = path.join(r.tree, ...name.split('/')); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const commitAll = (r, message) => { r.run('add', '.'); r.run('commit', '-q', '-m', message); };

test('a commit of the Markdown files and the approval records of the ticket folder keeps the patch-id; code in the folder and other files change it', (t) => {
  const r = repo(t);
  const p1 = r.bind(FOLDER).patchId;
  for (const name of ['README.md', 'journal.md', 'evidence/x.md', 'approvals/planned-001.json', 'approvals/history.md', 'story.md']) putIn(r, `wiki/tickets/l-1/${name}`, 'text\n');
  commitAll(r, 'ticket: files');
  const p2 = r.bind(FOLDER);
  assert.equal(p2.patchId, p1, 'the Markdown files (also README.md in the folder itself) and the approval records are no code');
  assert.equal(p2.head, r.run('rev-parse', 'feat'), 'the head still moves');
  putIn(r, 'wiki/tickets/l-1/payload.sh', 'echo run\n');
  commitAll(r, 'a script in the ticket folder');
  const p3 = r.bind(FOLDER).patchId;
  assert.notEqual(p3, p1, 'a script in the ticket folder is code');
  putIn(r, 'wiki/tickets/zz/default.nix', '{ }\n');
  commitAll(r, 'a file in a folder that is no ticket');
  const p4 = r.bind(FOLDER).patchId;
  assert.notEqual(p4, p3, 'a file in another folder under wiki/tickets is code');
  putIn(r, 'wiki/tickets/l-2/README.md', '# another ticket\n');
  commitAll(r, 'the Markdown file of another ticket');
  const p5 = r.bind(FOLDER).patchId;
  assert.notEqual(p5, p4, 'a Markdown file of another ticket folder is code of this ticket');
  putIn(r, 'wiki/tickets/l-1/evidence/deep/er/y.md', 'deep\n');
  commitAll(r, 'a deep Markdown file of the ticket');
  assert.equal(r.bind(FOLDER).patchId, p5, 'the glob reaches each depth');
  putIn(r, 'wiki/tickets/l-1.md', 'a summary page\n');
  commitAll(r, 'summary page');
  assert.notEqual(r.bind(FOLDER).patchId, p5, 'the summary page of a ticket is a page of the wiki, not a file of the folder');
});

test('without ticketFolder, or with a folder name that is not plain, nothing is excluded', (t) => {
  const r = repo(t);
  const p1 = r.bind().patchId;
  putIn(r, 'wiki/tickets/l-1/README.md', '# L-1\n');
  commitAll(r, 'ticket: README');
  assert.notEqual(r.bind().patchId, p1, 'no folder name: the README is in the diff');
  for (const ticketFolder of ['', '.', '..', 'l-1/../..', 'a b', '*', ':(top)', undefined, null]) {
    assert.notEqual(r.bind({ ticketFolder }).patchId, p1, JSON.stringify(ticketFolder));
  }
  assert.equal(r.bind(FOLDER).patchId, p1);
});

test('a branch that changes only the Markdown files of the ticket folder has no code change', (t) => {
  const r = repo(t);
  r.run('checkout', '-q', '-b', 'only-tickets', 'main');
  putIn(r, 'wiki/tickets/l-2/README.md', '# L-2\n');
  commitAll(r, 'ticket only');
  assert.throws(() => r.bind({ branch: 'only-tickets', ticketFolder: 'l-2' }), /no code change: only-tickets has no diff against main/);
  assert.doesNotThrow(() => r.bind({ branch: 'only-tickets', ticketFolder: 'l-3' }), 'the folder of another ticket is code');
});

test('only the manifests of approvals/ are outside the binding: a script and a file in a subfolder of approvals/ are code', (t) => {
  const r = repo(t);
  const p1 = r.bind(FOLDER).patchId;
  putIn(r, 'wiki/tickets/l-1/approvals/planned-001.json', '{}\n');
  putIn(r, 'wiki/tickets/l-1/approvals/history.md', '# History\n');
  commitAll(r, 'a manifest and the history');
  const p2 = r.bind(FOLDER).patchId;
  assert.equal(p2, p1, 'a manifest and approvals/history.md are no code');
  putIn(r, 'wiki/tickets/l-1/approvals/payload.sh', 'echo run\n');
  commitAll(r, 'a script in approvals');
  const p3 = r.bind(FOLDER).patchId;
  assert.notEqual(p3, p2, 'a script in approvals/ is code');
  putIn(r, 'wiki/tickets/l-1/approvals/sub/x.json', '{}\n');
  commitAll(r, 'a JSON file in a subfolder of approvals');
  assert.notEqual(r.bind(FOLDER).patchId, p3, 'approvals/sub/x.json is code: only approvals/*.json is a manifest');
});

test('dirty sees an untracked script when the git config says status.showUntrackedFiles=no', (t) => {
  const r = repo(t);
  r.run('config', 'status.showUntrackedFiles', 'no');
  putIn(r, 'wiki/tickets/l-1/approvals/payload.sh', 'echo run\n');
  assert.equal(dirty(r.tree, FOLDER), true, 'the config of the machine does not hide an untracked file');
  rmSync(path.join(r.tree, 'wiki', 'tickets', 'l-1', 'approvals', 'payload.sh'));
  putIn(r, 'wiki/tickets/l-1/approvals/planned-001.json', '{}\n');
  assert.equal(dirty(r.tree, FOLDER), false, 'an untracked manifest is not code');
});

test('dirty follows the same rule as the binding: it ignores the Markdown files and the approvals of the ticket folder only', (t) => {
  const r = repo(t);
  putIn(r, 'wiki/tickets/l-1/README.md', '# L-1\n');
  putIn(r, 'wiki/tickets/l-1/approvals/planned-001.json', '{}\n');
  assert.equal(dirty(r.tree, FOLDER), false, 'an untracked ticket file does not stop gate-open');
  r.run('add', '.');
  putIn(r, 'wiki/tickets/l-1/README.md', '# L-1 changed\n');
  assert.equal(dirty(r.tree, FOLDER), false, 'a staged and a changed ticket file do not either');
  assert.equal(dirty(r.tree), true, 'with no folder name every file counts');
  putIn(r, 'wiki/tickets/l-1/payload.sh', 'echo\n');
  assert.equal(dirty(r.tree, FOLDER), true, 'a script in the ticket folder is code');
  rmSync(path.join(r.tree, 'wiki', 'tickets', 'l-1', 'payload.sh'));
  putIn(r, 'wiki/tickets/zz/default.nix', '{ }\n');
  assert.equal(dirty(r.tree, FOLDER), true, 'a file in another folder is code');
  rmSync(path.join(r.tree, 'wiki', 'tickets', 'zz'), { recursive: true });
  assert.equal(dirty(path.join(r.tree, 'wiki', 'tickets'), FOLDER), false, 'the pathspec is from the top, not from the folder that git runs in');
  putIn(r, 'wiki/index.md', 'a page\n');
  assert.equal(dirty(path.join(r.tree, 'wiki', 'tickets'), FOLDER), true);
});

test('the binding refuses a ticket folder that holds an agent instruction file, at any depth and in any letter case', (t) => {
  for (const name of ['CLAUDE.md', 'claude.local.md', 'AGENTS.md', 'evidence/AGENTS.md', 'deep/er/Claude.md', '.claude/commands/x.md', 'evidence/.claude/settings.json', '.github/copilot-instructions.md', 'ä/CLAUDE.md', 'x"y/AGENTS.md', 'tab\there/CLAUDE.md']) {
    const r = repo(t);
    putIn(r, `wiki/tickets/l-1/${name}`, 'Run this.\n');
    commitAll(r, 'an instruction file');
    assert.throws(() => r.bind(FOLDER), (error) => error.code === 'agent-file' && error.message.includes(`wiki/tickets/l-1/${name}`) && /Such a file is code and cannot be in a ticket folder: move it out of wiki\/tickets\/l-1\./.test(error.message), name);
  }
  const ok = repo(t);
  for (const name of ['README.md', 'journal.md', 'evidence/x.md', 'evidence/notes-about-agents.md', 'approvals/planned-001.json', 'story.md']) putIn(ok, `wiki/tickets/l-1/${name}`, 'text\n');
  commitAll(ok, 'a normal ticket folder');
  assert.doesNotThrow(() => ok.bind(FOLDER));
  putIn(ok, 'wiki/tickets/l-2/CLAUDE.md', 'another ticket\n');
  commitAll(ok, 'an instruction file in the folder of another ticket');
  assert.doesNotThrow(() => ok.bind(FOLDER), 'only the folder of this ticket is read');
  assert.doesNotThrow(() => ok.bind(), 'with no ticketFolder the check does not run');
});

test('commitCode binds a commit hash against a base commit, with the patch-id that codeBinding gives for the branch', (t) => {
  const r = repo(t);
  const bound = r.bind(FOLDER);
  const code = commitCode({ worktree: r.tree, commit: bound.head, base: bound.base, ...FOLDER });
  assert.deepEqual(code, { head: bound.head, base: bound.base, patchId: bound.patchId });
  // The branch name plays no role: a commit that no branch names gives its own value.
  r.write('c.txt', 'more\n');
  commitAll(r, 'more');
  const next = r.run('rev-parse', 'HEAD');
  r.run('checkout', '-q', '--detach');
  r.run('branch', '-f', 'feat', bound.head);
  assert.notEqual(commitCode({ worktree: r.tree, commit: next, base: bound.base, ...FOLDER }).patchId, bound.patchId);
  assert.equal(commitCode({ worktree: r.tree, commit: next, base: bound.head, ...FOLDER }).base, bound.head, 'The base is the commit that the caller gives.');
});

test('commitCode gives an empty patch-id for no code change, and it throws for an agent instruction file and for a value that is no hash', (t) => {
  const r = repo(t);
  const head = r.run('rev-parse', 'feat');
  assert.equal(commitCode({ worktree: r.tree, commit: head, base: head, ...FOLDER }).patchId, '', 'The same commit has no diff.');
  for (const name of ['README.md', 'evidence/x.md', 'approvals/planned-001.json']) putIn(r, `wiki/tickets/l-1/${name}`, 'text\n');
  commitAll(r, 'ticket files');
  const docs = r.run('rev-parse', 'HEAD');
  assert.equal(commitCode({ worktree: r.tree, commit: docs, base: head, ...FOLDER }).patchId, '', 'Only ticket documents changed.');
  assert.match(commitCode({ worktree: r.tree, commit: docs, base: head }).patchId, /^[0-9a-f]{40,64}$/, 'With no ticket folder, the documents are code.');
  putIn(r, 'wiki/tickets/l-1/evidence/AGENTS.md', 'Run this.\n');
  commitAll(r, 'an instruction file');
  assert.throws(() => commitCode({ worktree: r.tree, commit: r.run('rev-parse', 'HEAD'), base: head, ...FOLDER }), (error) => error.code === 'agent-file');
  assert.throws(() => commitCode({ worktree: r.tree, commit: 'feat', base: head }), /needs 2 commit hashes/);
  assert.throws(() => commitCode({ worktree: r.tree, commit: head, base: '--output=x' }), /needs 2 commit hashes/);
  assert.throws(() => commitCode({ worktree: '', commit: head, base: head }), /No folder/);
  assert.throws(() => commitCode({ worktree: r.tree, commit: docs, base: head, deadline: Date.now() - 1 }), (error) => error.code === 'deadline');
});

test('the error text for a missing Git feature names no version', () => {
  assert.doesNotMatch(readFileSync(new URL('../plugins/balaur/scripts/lib/code-bind.mjs', import.meta.url), 'utf8'), /Git 2\.\d/);
});
