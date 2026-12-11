import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSection, parseArgs, setSection, slugify, VERSION } from '../flow/flow.mjs';

// The tests of flow/flow.mjs. Each test uses a new temporary repository with a local bare remote, and a
// stand-in agent (tests/fixtures/flow-fake-agent.mjs). No test starts a real harness, and none is a paid run.

const here = path.dirname(fileURLToPath(import.meta.url));
const flow = path.join(here, '..', 'flow', 'flow.mjs');
const fake = path.join(here, 'fixtures', 'flow-fake-agent.mjs');

function env(extra = {}) {
  const clean = { ...process.env };
  for (const key of Object.keys(clean)) if (key.startsWith('GIT_')) delete clean[key];
  return {
    ...clean,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    ...extra,
  };
}

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, env: env(), encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

function makeRepo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const repo = path.join(dir, 'repo');
  const remote = path.join(dir, 'origin.git');
  fs.mkdirSync(repo);
  git(dir, 'init', '-q', '--bare', '-b', 'main', remote);
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'check.mjs'), "import fs from 'node:fs';\nif (!fs.readFileSync('hello.txt', 'utf8').startsWith('hello')) { console.error('hello.txt is wrong'); process.exit(1); }\n");
  fs.writeFileSync(
    path.join(repo, '.flow.json'),
    JSON.stringify({ harness: 'fake', check: 'node check.mjs', harnesses: { fake: ['node', fake, '{prompt}'] } }),
  );
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'start');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', '-q', '-u', 'origin', 'main');
  return { dir, repo, remote };
}

function run(repo, args, mode = '') {
  return spawnSync('node', [flow, ...args], { cwd: repo, env: env({ FAKE_MODE: mode }), encoding: 'utf8' });
}

function theTask(repo) {
  const trees = fs.readdirSync(`${repo}.worktrees`);
  assert.equal(trees.length, 1);
  const tree = path.join(`${repo}.worktrees`, trees[0]);
  return { slug: trees[0], tree, text: fs.readFileSync(path.join(tree, 'tasks', `${trees[0]}.md`), 'utf8') };
}

test('helpers: slug and sections', () => {
  assert.equal(slugify('Add a --json flag to the Board!', new Date('2026-12-10T10:00:00Z')), '2026-12-10-add-a-json-flag-to-the');
  let text = '# T\n\n- State: building\n\n## Ask\n\nx\n\n## Plan\n\n## Result\n';
  text = setSection(text, 'Plan', '1. a\n2. b');
  text = setSection(text, 'Result', '- ok');
  text = setSection(text, 'Plan', 'only');
  assert.equal(getSection(text, 'Plan'), 'only');
  assert.equal(getSection(text, 'Result'), '- ok');
  assert.equal(getSection(text, 'Ask'), 'x');
  assert.equal(getSection(text, 'Missing'), '');
});

test('start: build, check, review, and push give a ready task on one branch', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /READY/);
  const task = theTask(repo);
  assert.match(task.text, /^- State: ready$/m);
  assert.match(getSection(task.text, 'Result'), /`node check\.mjs` passes \(the driver ran it\)/);
  assert.match(getSection(task.text, 'Review'), /No findings\./);
  assert.equal(fs.readFileSync(path.join(task.tree, 'hello.txt'), 'utf8'), 'hello\n');
  assert.equal(git(repo, 'ls-remote', '--heads', 'origin', `flow/${task.slug}`).split('\t')[1], `refs/heads/flow/${task.slug}`);
  assert.equal(git(task.tree, 'status', '--porcelain'), '', 'the driver commits all work');
  assert.equal(git(repo, 'rev-parse', 'main'), git(repo, 'rev-parse', 'origin/main'), 'main does not move');
});

test('start: a failed check gives the writer one more run', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file'], 'bad-first');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /The check failed\. The writer gets one more run\./);
  assert.match(theTask(repo).text, /^- State: ready$/m);
});

test('start: a blocked writer stops the task, and nothing is pushed', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'do something unclear'], 'blocked');
  assert.equal(result.status, 2);
  assert.match(result.stdout, /BLOCKED/);
  const task = theTask(repo);
  assert.match(task.text, /^- State: blocked$/m);
  assert.equal(git(repo, 'ls-remote', '--heads', 'origin', `flow/${task.slug}`), '');
});

test('start: a writer that changes nothing, or that crashes, fails the task', (t) => {
  const first = makeRepo(t);
  assert.equal(run(first.repo, ['start', 'add a hello file'], 'nothing').status, 2);
  assert.match(theTask(first.repo).text, /FAILED: the writer changed no file\./);
  const second = makeRepo(t);
  const crash = run(second.repo, ['start', 'add a hello file'], 'crash');
  assert.equal(crash.status, 2);
  assert.match(theTask(second.repo).text, /FAILED: writer ended with exit code 3/);
});

test('start: the reviewer cannot change code, and the writer answers each finding', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file'], 'reviewer-edits');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /The reviewer changed 1 other thing\(s\)\. The driver put them back\./);
  const task = theTask(repo);
  assert.equal(fs.readFileSync(path.join(task.tree, 'hello.txt'), 'utf8'), 'hello world\n', 'the writer made the fix');
  assert.match(getSection(task.text, 'Review'), /Fixed: added the name/);
  assert.match(getSection(task.text, 'Result'), /Review: 1 finding\(s\)/);
  const log = git(task.tree, 'log', '--format=%s');
  assert.doesNotMatch(log, /the reviewer wrote this/);
});

test('status and clean: a merged task is removed, an open task stays', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['start', 'add a hello file']).status, 0);
  const task = theTask(repo);
  assert.match(run(repo, ['status']).stdout, new RegExp(`${task.slug}\\s+ready\\s+fake\\s+you: read the pull request and merge`));
  assert.match(run(repo, ['clean']).stdout, /Nothing to remove/);
  assert.ok(fs.existsSync(task.tree));
  // The user merges the pull request: here, a merge on main that goes to the remote.
  git(repo, 'merge', '-q', '--no-ff', '-m', 'merge', `flow/${task.slug}`);
  git(repo, 'push', '-q', 'origin', 'main');
  assert.match(run(repo, ['status']).stdout, /merged\s+fake\s+run flow clean/);
  assert.match(run(repo, ['clean']).stdout, new RegExp(`Removed ${task.slug}`));
  assert.ok(!fs.existsSync(task.tree));
  assert.match(run(repo, ['status']).stdout, /No task/);
});

test('start: a reviewer that makes a commit keeps only its section "Review"', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file'], 'reviewer-commits');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /The reviewer changed 1 other thing\(s\)/);
  const task = theTask(repo);
  assert.equal(fs.readFileSync(path.join(task.tree, 'hello.txt'), 'utf8'), 'hello\n');
  assert.equal(getSection(task.text, 'Summary'), 'Added hello.txt with a greeting.');
  assert.equal(getSection(task.text, 'Review'), 'No findings.');
  assert.doesNotMatch(git(task.tree, 'log', '--format=%s'), /a commit of the reviewer/);
});

test('start: a review with no text fails the task', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file'], 'no-review');
  assert.equal(result.status, 2);
  assert.match(theTask(repo).text, /FAILED: the reviewer wrote no review/);
});

test('start: the push names the task branch, also with push.default upstream', (t) => {
  const { repo } = makeRepo(t);
  git(repo, 'config', 'push.default', 'upstream');
  const before = git(repo, 'ls-remote', 'origin', 'refs/heads/main');
  assert.equal(run(repo, ['start', 'add a hello file']).status, 0);
  assert.equal(git(repo, 'ls-remote', 'origin', 'refs/heads/main'), before, 'the remote main does not move');
  assert.match(git(repo, 'ls-remote', '--heads', 'origin'), /refs\/heads\/flow\//);
});

test('start: a repository with no remote gives a ready task that is not pushed', (t) => {
  const { repo } = makeRepo(t);
  git(repo, 'remote', 'remove', 'origin');
  git(repo, 'branch', '-m', 'main', 'trunk');
  const result = run(repo, ['start', 'add a hello file']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Not pushed\. The branch is flow\//);
  assert.match(theTask(repo).text, /^- State: ready$/m);
});

test('start: the task text reaches the agent as it is, and a file of the check is not in a commit', (t) => {
  const { repo } = makeRepo(t);
  const config = JSON.parse(fs.readFileSync(path.join(repo, '.flow.json'), 'utf8'));
  config.check = 'node check.mjs && echo done > report.log';
  fs.writeFileSync(path.join(repo, '.flow.json'), JSON.stringify(config));
  const ask = 'add a "hello" file for $& and $1.\n## Summary\nBLOCKED is only a word here';
  const result = run(repo, ['start', ask]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const task = theTask(repo);
  assert.match(getSection(task.text, 'Ask'), /for \$& and \$1\./);
  const log = fs.readFileSync(path.join(repo, '.git', 'flow', task.slug, 'writer.log'), 'utf8');
  assert.match(log, /Run the check command `node check\.mjs && echo done > report\.log`/);
  assert.doesNotMatch(git(task.tree, 'ls-files'), /report\.log/);
  assert.doesNotMatch(result.stdout, /The reviewer changed/);
});

test('clean and status: an open task is not merged, and the same text gets a new name', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['start', 'add a hello file'], 'crash').status, 2);
  const first = theTask(repo);
  assert.match(run(repo, ['status']).stdout, new RegExp(`${first.slug}\\s+failed`));
  assert.match(run(repo, ['clean']).stdout, /Nothing to remove/);
  assert.match(run(repo, ['clean', first.slug]).stdout, /is not merged\. Add --force/);
  assert.match(run(repo, ['clean', first.slug, '--force']).stdout, /Removed .* \(not merged\)/);
  // A worktree of the user on a flow/ branch is not a task.
  git(repo, 'worktree', 'add', '-q', '-b', 'flow/redesign', path.join(path.dirname(repo), 'mine'), 'main');
  assert.match(run(repo, ['status']).stdout, /No task/);
  // The same text again: a pushed task keeps its name, so the next one gets "-2".
  assert.equal(run(repo, ['start', 'add a hello file']).status, 0);
  const second = theTask(repo);
  assert.equal(run(repo, ['clean', second.slug, '--force']).status, 0);
  assert.equal(run(repo, ['start', 'add a hello file']).status, 0);
  assert.equal(theTask(repo).slug, `${second.slug}-2`);
});

test('start: with a wiki, the writer reads it, and a lesson goes into the same branch', (t) => {
  const { repo } = makeRepo(t);
  fs.mkdirSync(path.join(repo, 'wiki'));
  fs.writeFileSync(path.join(repo, 'wiki', 'index.md'), '# Wiki\n\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'add a wiki');
  git(repo, 'push', '-q', 'origin', 'main');
  const result = run(repo, ['start', 'add a hello file'], 'lesson');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const task = theTask(repo);
  const log = fs.readFileSync(path.join(repo, '.git', 'flow', task.slug, 'writer.log'), 'utf8');
  assert.match(log, /First read wiki\/index\.md/);
  assert.match(getSection(task.text, 'Result'), /- Wiki: wiki\/greeting\.md, wiki\/index\.md/);
  assert.match(git(task.tree, 'ls-files', 'wiki'), /wiki\/greeting\.md/);
  assert.match(result.stdout, /- Wiki: wiki\/greeting\.md, wiki\/index\.md/, 'the pull request body names the lesson');
});

test('start: with no wiki, the prompt does not name one', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['start', 'add a hello file'], 'lesson').status, 0);
  const task = theTask(repo);
  const log = fs.readFileSync(path.join(repo, '.git', 'flow', task.slug, 'writer.log'), 'utf8');
  assert.doesNotMatch(log, /wiki/);
  assert.doesNotMatch(getSection(task.text, 'Result'), /Wiki:/);
});

test('design: the session writes the plan, a fresh reader tests it, and build needs the approval of the user', (t) => {
  const { repo } = makeRepo(t);
  const designed = run(repo, ['design', 'add a greeting']);
  assert.equal(designed.status, 0, designed.stdout + designed.stderr);
  assert.match(designed.stdout, /DESIGNED/);
  assert.match(designed.stdout, /The design session changed 1 other thing\(s\)/);
  let task = theTask(repo);
  assert.match(task.text, /^- State: designed$/m);
  assert.match(getSection(task.text, 'Plan'), /\*\*Files:\*\* hello\.txt/);
  assert.match(getSection(task.text, 'Goldfish'), /Which word is the greeting\?/);
  assert.ok(!fs.existsSync(path.join(task.tree, 'sneaked.txt')), 'a design changes no code');
  assert.ok(!fs.existsSync(path.join(task.tree, 'hello.txt')));
  assert.equal(git(repo, 'ls-remote', '--heads', 'origin', `flow/${task.slug}`), '', 'a design is not pushed');
  assert.match(run(repo, ['status']).stdout, new RegExp(`designed\\s+fake\\s+you: read "Goldfish", then flow build ${task.slug}`));

  // The user answers the questions in a second session. The fresh reader runs again.
  assert.equal(run(repo, ['design', task.slug]).status, 0);
  task = theTask(repo);
  assert.match(getSection(task.text, 'Plan'), /a longer greeting, rejected/);

  const built = run(repo, ['build', task.slug]);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  task = theTask(repo);
  assert.match(task.text, /^- State: ready$/m);
  assert.match(getSection(task.text, 'Result'), /- Design: the user approved the plan before the work/);
  assert.match(getSection(task.text, 'Plan'), /\*\*Problem:\*\* no greeting exists\./, 'the builder keeps the plan');
  assert.equal(fs.readFileSync(path.join(task.tree, 'hello.txt'), 'utf8'), 'hello\n');
  assert.match(git(repo, 'ls-remote', '--heads', 'origin', `flow/${task.slug}`), /refs\/heads\/flow\//);
});

test('design: no plan, no fresh reader, and no build before a design', (t) => {
  const { repo } = makeRepo(t);
  const empty = run(repo, ['design', 'add a greeting'], 'no-plan');
  assert.equal(empty.status, 2);
  assert.match(empty.stdout, /The design has no plan yet\. Continue with: flow design /);
  const task = theTask(repo);
  assert.match(task.text, /^- State: designing$/m);
  const early = run(repo, ['build', task.slug]);
  assert.equal(early.status, 1);
  assert.match(early.stderr, /This command needs one of: designed\./);
  // A fresh reader that fails does not lose the design: the same command continues.
  const silent = run(repo, ['design', task.slug], 'no-goldfish');
  assert.equal(silent.status, 2);
  assert.match(silent.stdout, /The fresh reader did not finish.*\n\s+The design is kept/);
  assert.match(theTask(repo).text, /^- State: designing$/m);
  assert.match(getSection(theTask(repo).text, 'Plan'), /\*\*Problem:\*\*/);
  assert.equal(run(repo, ['design', task.slug]).status, 0);
  assert.match(theTask(repo).text, /^- State: designed$/m);
  assert.match(run(repo, ['build', 'no-such-task']).stderr, /name a task that exists/);
  assert.match(run(repo, ['build', '../repo']).stderr, /name a task that exists/);
});

test('map: the first task of an old code base asks for the map in the wiki', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['map']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const task = theTask(repo);
  assert.match(task.slug, /map-this-code-base/);
  assert.match(getSection(task.text, 'Ask'), /write the page wiki\/map\/<folder>\.md/);
});

test('start: a new project with no commit and no remote works', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const repo = path.join(dir, 'new');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, '.flow.json'), JSON.stringify({ harness: 'fake', check: 'test -f hello.txt', harnesses: { fake: ['node', fake, '{prompt}'] } }));
  const result = run(repo, ['start', 'add a hello file']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Not pushed/);
  assert.match(theTask(repo).text, /^- State: ready$/m);
  assert.equal(git(repo, 'log', '--format=%s', 'main'), 'Start');
});

test('design and build: only one driver, known harness names, and the approved plan stays', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['design', 'add a greeting']).status, 0);
  const { slug } = theTask(repo);

  // A session that writes the file with other line ends does not empty the plan.
  assert.equal(run(repo, ['design', slug], 'crlf').status, 0);
  assert.match(getSection(theTask(repo).text, 'Plan'), /\*\*Problem:\*\* no greeting exists\./);

  // A driver that runs now: this test process has the pid.
  const pidFile = path.join(repo, '.git', 'flow', slug, 'pid');
  fs.writeFileSync(pidFile, String(process.pid));
  const busy = run(repo, ['build', slug]);
  assert.equal(busy.status, 1);
  assert.match(busy.stderr, /a driver of .* runs now/);
  fs.rmSync(pidFile);

  const wrong = run(repo, ['build', slug, '--harness', 'nope']);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /unknown harness "nope"/);
  assert.match(theTask(repo).text, /^- State: designed$/m, 'a wrong option changes no state');

  // A build that fails can start again from the approved design.
  assert.equal(run(repo, ['build', slug], 'builder-crash').status, 2);
  assert.match(run(repo, ['status']).stdout, new RegExp(`failed\\s+fake\\s+you: read the task file\\. Try again: flow build ${slug}`));
  const again = run(repo, ['build', slug], 'builder-rewrites');
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /The build starts again from the approved design\./);
  const task = theTask(repo);
  assert.match(task.text, /^- State: ready$/m);
  assert.match(getSection(task.text, 'Plan'), /\*\*Problem:\*\* no greeting exists\./, 'the builder cannot change the approved plan');
  assert.doesNotMatch(task.text, /the builder wrote a new plan/);
});

test('a new project: the first commit does not take the staged files of the user', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const repo = path.join(dir, 'new');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, '.flow.json'), JSON.stringify({ harness: 'fake', check: 'test -f hello.txt', harnesses: { fake: ['node', fake, '{prompt}'] } }));
  fs.writeFileSync(path.join(repo, 'draft.txt'), 'not ready\n');
  git(repo, 'add', 'draft.txt');
  const result = run(repo, ['start', 'add a hello file']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /this new repository has files that are not in a commit/);
  assert.equal(git(repo, 'show', '--stat', '--format=%s', 'main'), 'Start', 'the first commit is empty');
  assert.match(git(repo, 'status', '--porcelain'), /^A  draft\.txt$/m, 'the file of the user stays staged');
});

test('status and clean: a squash merge is a merge', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['start', 'add a hello file']).status, 0);
  const task = theTask(repo);
  // The user merges the pull request with a squash: main gets one new commit, and no commit of the branch.
  git(repo, 'merge', '-q', '--squash', `flow/${task.slug}`);
  git(repo, 'commit', '-q', '-m', 'add a hello file (squash)');
  git(repo, 'push', '-q', 'origin', 'main');
  assert.match(run(repo, ['status']).stdout, /merged\s+fake\s+run flow clean/);
  assert.match(run(repo, ['clean']).stdout, new RegExp(`Removed ${task.slug}`));
  assert.ok(!fs.existsSync(task.tree));

  // Work that came after the squash is not merged: the task stays.
  const late = makeRepo(t);
  assert.equal(run(late.repo, ['start', 'add a hello file']).status, 0);
  const open = theTask(late.repo);
  git(late.repo, 'merge', '-q', '--squash', `flow/${open.slug}`);
  git(late.repo, 'commit', '-q', '-m', 'add a hello file (squash)');
  git(late.repo, 'push', '-q', 'origin', 'main');
  fs.writeFileSync(path.join(open.tree, 'hello.txt'), 'hello again\n');
  git(open.tree, 'commit', '-q', '-am', 'a fix after the merge');
  assert.match(run(late.repo, ['status']).stdout, new RegExp(`${open.slug}\\s+ready`));
  assert.match(run(late.repo, ['clean']).stdout, /Nothing to remove/);
  assert.ok(fs.existsSync(open.tree));
});

function setConfig(repo, change) {
  const file = path.join(repo, '.flow.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...change }));
}

test('command line: a wrong option or command is an error, and starts nothing', (t) => {
  const { repo } = makeRepo(t);
  const typo = run(repo, ['start', 'add a hello file', '--harnes', 'fake']);
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /unknown option "--harnes"\. It takes: --harness, /);
  assert.ok(!fs.existsSync(`${repo}.worktrees`), 'a wrong option makes no task');
  const dry = run(repo, ['clean', '--dry-run']);
  assert.equal(dry.status, 1);
  assert.match(dry.stderr, /unknown option "--dry-run"\. It takes: --force\./);
  assert.match(run(repo, ['status', '--force']).stderr, /It takes no option\./);
  const noValue = run(repo, ['start', 'add a hello file', '--check']);
  assert.equal(noValue.status, 1);
  assert.match(noValue.stderr, /the option "--check" needs a value/);
  const bogus = run(repo, ['bogus']);
  assert.equal(bogus.status, 1);
  assert.match(bogus.stderr, /unknown command "bogus"/);
  // A name that each object has is not a command, and one hyphen is also a typing mistake.
  assert.equal(run(repo, ['constructor']).status, 1);
  const oneHyphen = run(repo, ['start', 'add a hello file', '-harness', 'fake']);
  assert.equal(oneHyphen.status, 1);
  assert.match(oneHyphen.stderr, /unknown option "-harness"/);
  assert.ok(!fs.existsSync(`${repo}.worktrees`));
  assert.deepEqual(parseArgs(['--check', 'x', '--', '--json', '-v'], ['check']), { _: ['--json', '-v'], check: 'x' });
  assert.deepEqual(parseArgs(['- fix the list'], []), { _: ['- fix the list'] });
  const noTask = run(repo, ['clean', 'no-such-task', '--force']);
  assert.equal(noTask.status, 1);
  assert.match(noTask.stderr, /no task has the name "no-such-task"/);
  assert.deepEqual(parseArgs(['a task', '--check', '', '--no-push'], ['check', 'no-push']), { _: ['a task'], check: '', noPush: true });
});

test('command line: the version and the help', (t) => {
  const { repo } = makeRepo(t);
  const pkg = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
  assert.equal(VERSION, pkg.version, 'the script and package.json have the same version');
  const version = run(repo, ['--version']);
  assert.equal(version.status, 0);
  assert.match(version.stdout, new RegExp(`^flow ${VERSION.replaceAll('.', '\\.')} \\(node v`));
  for (const args of [[], ['--help'], ['-h'], ['help'], ['start', '--help'], ['clean', '-h']]) {
    const help = run(repo, args);
    assert.equal(help.status, 0, args.join(' '));
    assert.match(help.stdout, /one task = one branch = one pull request/);
  }
  assert.ok(!fs.existsSync(`${repo}.worktrees`), 'the help makes no task');
});

test('start: a harness program that is not on the PATH stops before the branch', (t) => {
  const { repo } = makeRepo(t);
  setConfig(repo, { harnesses: { fake: ['node', fake, '{prompt}'], gone: ['no-such-program-of-flow', '{prompt}'] } });
  for (const args of [['--harness', 'gone'], ['--reviewer', 'gone']]) {
    const result = run(repo, ['start', 'add a hello file', ...args]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /the harness "gone" needs the program "no-such-program-of-flow", and it is not on the PATH/);
  }
  assert.ok(!fs.existsSync(`${repo}.worktrees`));
  assert.equal(git(repo, 'branch', '--list', 'flow/*'), '');
});

test('start: a harness that is a path in the repository works from a subfolder', (t) => {
  const { repo } = makeRepo(t);
  fs.mkdirSync(path.join(repo, 'tools'));
  fs.mkdirSync(path.join(repo, 'src'));
  fs.writeFileSync(path.join(repo, 'src', 'keep.txt'), 'x\n');
  fs.writeFileSync(path.join(repo, 'tools', 'agent.sh'), `#!/bin/sh\nexec node "${fake}" "$@"\n`, { mode: 0o755 });
  setConfig(repo, { harnesses: { rel: ['./tools/agent.sh', '{prompt}'], lost: ['./tools/none.sh', '{prompt}'] } });
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'add a local agent');
  git(repo, 'push', '-q', 'origin', 'main');
  const result = run(path.join(repo, 'src'), ['start', 'add a hello file', '--harness', 'rel']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const lost = run(path.join(repo, 'src'), ['start', 'add a second file', '--harness', 'lost']);
  assert.equal(lost.status, 1);
  assert.match(lost.stderr, /needs the program "\.\/tools\/none\.sh", and it is not there/);
});

test('start: a failed agent run prints the end of its log', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file'], 'crash');
  assert.equal(result.status, 2);
  assert.match(result.stdout, /writer ended with exit code 3\. The end of its log:\n(.*\n)*.*BLOCKED, and stop\./);

  // A second run that writes nothing does not show the log of the first run.
  const again = makeRepo(t);
  setConfig(again.repo, { harnesses: { fake: ['node', fake, '{prompt}'], silent: ['sh', '-c', 'exit 9', '{prompt}'] } });
  assert.equal(run(again.repo, ['design', 'add a greeting']).status, 0);
  const { slug } = theTask(again.repo);
  assert.equal(run(again.repo, ['build', slug], 'builder-crash').status, 2);
  const silent = run(again.repo, ['build', slug, '--harness', 'silent']);
  assert.equal(silent.status, 2);
  assert.match(silent.stdout, /writer ended with exit code 9\. The end of its log:\n\s+\(the log is empty\)/);
});

test('start: the notes on a missing check and on local work', (t) => {
  const { repo } = makeRepo(t);
  const quiet = run(repo, ['start', 'add a hello file']);
  assert.doesNotMatch(quiet.stdout, /Note:/);
  fs.writeFileSync(path.join(repo, 'local.txt'), 'not pushed\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'a local commit');
  const result = run(repo, ['start', 'add a second hello file', '--check', '']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Note: the task starts from origin\/main\. Your local commits and changes that are not there are not in the task\./);
  assert.match(result.stdout, /Note: no check command\. The review is the only check\./);
});

test('setup: the command runs in the new worktree, and it can write only ignored files', (t) => {
  const { repo } = makeRepo(t);
  fs.writeFileSync(path.join(repo, '.gitignore'), 'local.env\n');
  setConfig(repo, { setup: 'echo "$FLOW_ROOT" > local.env' });
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'add a setup');
  git(repo, 'push', '-q', 'origin', 'main');
  const result = run(repo, ['start', 'add a hello file']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const task = theTask(repo);
  assert.equal(fs.readFileSync(path.join(task.tree, 'local.env'), 'utf8').trim(), fs.realpathSync(repo), 'the file is there after the check and the review');
  assert.doesNotMatch(git(task.tree, 'ls-files'), /local\.env/);

  const stray = makeRepo(t);
  setConfig(stray.repo, { setup: 'echo x > stray.txt' });
  const strayRun = run(stray.repo, ['start', 'add a hello file']);
  assert.equal(strayRun.status, 2);
  assert.match(strayRun.stdout, /FAILED/);
  const strayTask = theTask(stray.repo);
  assert.match(strayTask.text, /the setup command wrote files that git does not ignore[^]*stray\.txt/);
  assert.doesNotMatch(git(strayTask.tree, 'ls-files'), /stray\.txt/);

  const broken = makeRepo(t);
  setConfig(broken.repo, { setup: 'echo no packages >&2; exit 7' });
  assert.equal(run(broken.repo, ['start', 'add a hello file']).status, 2);
  assert.match(theTask(broken.repo).text, /FAILED: the setup command `echo no packages >&2; exit 7` failed:\n\nno packages/);
  const record = fs.readFileSync(path.join(broken.repo, '.git', 'flow', 'runs.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(record.map((line) => [line.role ?? line.state, line.exit]), [['setup', 7], ['failed', undefined]]);
  // A task with a setup that failed can be removed.
  assert.match(run(broken.repo, ['clean', theTask(broken.repo).slug, '--force']).stdout, /Removed/);
});

test('result: the driver names the files to look at first', (t) => {
  const { repo } = makeRepo(t);
  const result = run(repo, ['start', 'add a hello file'], 'risky-files');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(getSection(theTask(repo).text, 'Result'), /^- Look first: package\.json, tests\/hello\.test\.mjs$/m);
  const plain = makeRepo(t);
  assert.equal(run(plain.repo, ['start', 'add a hello file']).status, 0);
  assert.doesNotMatch(getSection(theTask(plain.repo).text, 'Result'), /Look first/);

  // A test that left, a test that moved out of the test folder, and the file of the check command.
  for (const [mode, line] of [['drops-test', '- Look first: tests/a.test.mjs (deleted)'], ['moves-test', '- Look first: check.mjs, tests/a.test.mjs -> old/a.mjs']]) {
    const old = makeRepo(t);
    fs.mkdirSync(path.join(old.repo, 'tests'));
    fs.writeFileSync(path.join(old.repo, 'tests', 'a.test.mjs'), '// a test that is long enough for git to see that the file moved\n');
    git(old.repo, 'add', '-A');
    git(old.repo, 'commit', '-q', '-m', 'add a test');
    git(old.repo, 'push', '-q', 'origin', 'main');
    assert.equal(run(old.repo, ['start', 'add a hello file'], mode).status, 0);
    assert.ok(getSection(theTask(old.repo).text, 'Result').split('\n').includes(line), getSection(theTask(old.repo).text, 'Result'));
  }
});

test('run record: one line for each run, and clean keeps it', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['start', 'add a hello file'], 'bad-first').status, 0);
  const task = theTask(repo);
  const file = path.join(repo, '.git', 'flow', 'runs.jsonl');
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines.map((line) => line.role ?? line.state), ['writer', 'check', 'writer-fix', 'check', 'reviewer', 'ready']);
  assert.deepEqual(lines.map((line) => line.ok).filter((ok) => ok !== undefined), [false, true]);
  for (const line of lines) {
    assert.equal(line.task, task.slug);
    assert.equal(line.version, VERSION);
    assert.match(line.time, /^\d{4}-\d{2}-\d{2}T/);
  }
  assert.deepEqual({ harness: lines[0].harness, exit: lines[0].exit, timedOut: lines[0].timedOut }, { harness: 'fake', exit: 0, timedOut: false });
  assert.equal(run(repo, ['clean', task.slug, '--force']).status, 0);
  assert.ok(fs.existsSync(file), 'the record stays after a clean');
  assert.match(run(repo, ['status']).stdout, /No task/);
});

test('prompts: the rules on the check, on an unclear task, and on the review', (t) => {
  const { repo } = makeRepo(t);
  assert.equal(run(repo, ['start', 'add a hello file']).status, 0);
  const logs = path.join(repo, '.git', 'flow', theTask(repo).slug);
  const writer = fs.readFileSync(path.join(logs, 'writer.log'), 'utf8');
  assert.match(writer, /When the Ask can be read in 2 ways that lead to different code/);
  assert.match(writer, /one line "Assumption: <text>"/);
  assert.match(writer, /Do not weaken the check to make it pass\. The check is the tests, /);
  assert.match(writer, /If a test is wrong, correct the test and say why in "Summary"\./);
  const reviewer = fs.readFileSync(path.join(logs, 'reviewer.log'), 'utf8');
  assert.match(reviewer, /Do not report style, naming, or wording\./);
  assert.match(reviewer, /Do not trust the section "Summary" or a code comment/);
  assert.match(reviewer, /Check each line "Assumption:" of the Plan against the Ask\./);
  assert.match(reviewer, /Put the most serious first, and write at most 5\./);
});
