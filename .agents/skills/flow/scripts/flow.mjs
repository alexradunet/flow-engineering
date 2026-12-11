#!/usr/bin/env node
// flow: one task = one branch = one pull request. This script is the gatekeeper of the skill "flow".
//
//   start "<ask>"    make the branch and the task file of a new task
//   next             do the fixed work of the step (commit, check, push), then print the next job
//   approve          the user approved the design
//   status           the tasks and their states
//   clean            remove the branches of merged tasks
//   doctor           test the settings and the rights that the script needs
//
// The script starts no agent, and it knows no agent program. An agent in a session calls it, does the job that
// it printed, and calls "next" again. The script holds the order of the steps, each commit, the check, and the
// push. It deletes no file of the user: when a change must not stay, it refuses and names the file.
// The files are the memory: the task file and the wiki. The merge of the pull request is the last human gate.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The same value as "version" in package.json. It is here because a user installs only the skill folder.
export const VERSION = '0.1.0';

// The files that a person reads first in a diff: tests, the settings of the build and of the check, CI, the
// instructions and the settings of agents, and lockfiles. The list is by file name, so it is not complete.
// It names no agent program: a settings folder is each folder whose name starts with a dot.
const LOOK_FIRST = [
  /(^|\/)(tests?|__tests__|specs?|e2e|cypress|__snapshots__|testdata)\//i,
  /[._-](test|spec)s?\.[^/]+$/i,
  /(^|\/)(test_[^/]+|conftest\.py)$/i,
  /Tests?\.[a-z]+$/,
  /(^|\/)\.[^/]+\//,
  /^\.[^/]+$/,
  /(^|\/)(\.gitlab-ci\.yml|\.travis\.yml|azure-pipelines\.yml|Jenkinsfile|\.pre-commit-config\.yaml)$/,
  /(^|\/)AGENTS(\.[a-z]+)?\.md$/,
  /(^|\/)(package\.json|tsconfig[^/]*\.json|pyproject\.toml|setup\.cfg|Cargo\.toml|go\.mod|pom\.xml|build\.gradle(\.kts)?|Gemfile|Makefile|Justfile|flake\.nix)$/,
  /(^|\/)\.?(eslint|prettier|biome|jest|vitest|playwright|mocha|pytest|tox|mypy|ruff)(rc)?(\.[^/]*)?$/i,
  /(^|\/)([^/]*\.lockb?|[^/]*-lock\.(json|yaml)|[^/]*\.lock\.(json|hcl)|go\.sum|npm-shrinkwrap\.json|gradle\.lockfile|Package\.resolved)$/,
];
// A Markdown file of the repository root with a name in capital letters can be an instruction file of an agent.
// These names are documents for people.
const ROOT_PAGE = /^[A-Z][A-Z0-9_-]*\.md$/;
const PEOPLE_PAGES = /^(README|CHANGELOG|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY|LICENSE|NOTICE|HISTORY|AUTHORS)\.md$/;

export function lookFirst(name, checkWords = []) {
  if (checkWords.includes(name)) return true;
  if (ROOT_PAGE.test(name) && !PEOPLE_PAGES.test(name)) return true;
  return LOOK_FIRST.some((pattern) => pattern.test(name));
}

const SECTIONS = ['Ask', 'Plan', 'Done when', 'Goldfish', 'Summary', 'Review', 'Result'];
const FAIL_LIMIT = 3;

const self = fileURLToPath(import.meta.url);
const isMain = Boolean(process.argv[1]) && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(self);
// The path of this script as the caller wrote it. With a skill folder that is a link, it stays in the repository.
const called = isMain ? path.resolve(process.argv[1]) : self;
// The command line that a job names. The agent runs it from the folder where it ran this one.
const me = () => `node ${JSON.stringify(path.relative(process.cwd(), called) || called)}`;

function fail(message) {
  console.error(`flow: ${message}`);
  process.exit(1);
}

function cleanEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX)$/.test(key)) delete env[key];
  }
  return env;
}

// A git command that reaches the remote. It must end by itself, also when nobody can answer a question.
const NETWORK = { allowFail: true, timeout: 2 * 60 * 1000 };

function git(args, cwd, { allowFail = false, timeout } = {}) {
  // No session can type a password into a prompt of git, so git must fail and not wait.
  const result = spawnSync('git', args, { cwd, env: { GIT_TERMINAL_PROMPT: '0', ...cleanEnv() }, encoding: 'utf8', timeout });
  if (result.status !== 0 && !allowFail) {
    fail(`git ${args.join(' ')} failed in ${cwd}:\n${(result.stderr || result.stdout || result.error?.message || '').trim()}`);
  }
  const err = (result.stderr || '').trim() || (result.error ? `git did not answer: ${result.error.message}` : '');
  return { ok: result.status === 0, out: (result.stdout || '').trim(), raw: result.stdout || '', err };
}

const lines = (text) => text.split('\n').filter(Boolean);
// A file that an editor saved with the line ends of a different system reads the same.
const unix = (text) => text.replace(/\r\n/g, '\n');

function repoRoot() {
  const top = git(['rev-parse', '--show-toplevel'], process.cwd(), { allowFail: true });
  if (!top.ok) fail('this folder is not in a git repository');
  return top.out;
}

// git answers with a path from the root, or with a full path. Each git version can do this.
function gitDir(root) {
  return path.resolve(root, git(['rev-parse', '--git-common-dir'], root).out);
}

// A commit needs a name and an email address. The script sets none.
const hasIdentity = (root) => git(['var', 'GIT_COMMITTER_IDENT'], root, { allowFail: true }).ok && git(['var', 'GIT_AUTHOR_IDENT'], root, { allowFail: true }).ok;

// ---------------------------------------------------------------------------------------------------------
// The settings: .flow.json

const KEYS = ['check', 'dir', 'tickets', 'host', 'memory'];
const OLD_KEYS = ['harness', 'reviewer', 'harnesses', 'minutes', 'setup', 'wiki'];
const TICKET_STATES = ['open', 'working', 'done'];

// A value of a binding is text that a later session gets inside an instruction. So it is one short line.
const isLine = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= 80 && !/[\r\n]/.test(value);

// Each problem of a settings object, as one sentence. An empty list means that the settings are good.
export function configProblems(config) {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) return ['.flow.json must hold one JSON object.'];
  const problems = [];
  for (const key of Object.keys(config)) {
    if (key === 'wiki') problems.push('the key "wiki" of Flow 0.0.1 is gone. Use: "memory": { "backend": "files", "target": "<folder>" }.');
    else if (OLD_KEYS.includes(key)) problems.push(`the key "${key}" of Flow 0.0.1 is gone. Flow starts no agent any more.`);
    else if (!KEYS.includes(key)) problems.push(`unknown key "${key}". The keys are: ${KEYS.join(', ')}.`);
  }
  if ('check' in config && typeof config.check !== 'string') problems.push('"check" must be a text: the command that must pass.');
  if ('dir' in config && (!isLine(config.dir) || path.isAbsolute(config.dir) || config.dir.split(/[\\/]/).includes('..'))) {
    problems.push('"dir" must be a folder inside the repository.');
  }
  for (const key of ['tickets', 'host', 'memory']) {
    if (!(key in config)) continue;
    const binding = config[key];
    if (binding === null || typeof binding !== 'object' || Array.isArray(binding)) {
      problems.push(`"${key}" must be an object with "backend" and "target".`);
      continue;
    }
    const allowed = key === 'tickets' ? ['backend', 'target', 'states'] : ['backend', 'target'];
    for (const name of Object.keys(binding)) if (!allowed.includes(name)) problems.push(`"${key}" has the unknown key "${name}".`);
    for (const name of ['backend', 'target']) {
      if (!isLine(binding[name])) problems.push(`"${key}.${name}" must be one line of text, at most 80 characters.`);
    }
    if (key !== 'tickets') continue;
    const states = binding.states;
    if (states === null || typeof states !== 'object' || Array.isArray(states)) {
      problems.push(`"tickets.states" must be an object with the keys ${TICKET_STATES.join(', ')}.`);
      continue;
    }
    for (const name of Object.keys(states)) if (!TICKET_STATES.includes(name)) problems.push(`"tickets.states" has the unknown key "${name}".`);
    for (const name of TICKET_STATES) {
      if (!isLine(states[name])) problems.push(`"tickets.states.${name}" must be one line of text, at most 80 characters.`);
    }
  }
  return problems;
}

function loadConfig(root) {
  const file = path.join(root, '.flow.json');
  if (!fs.existsSync(file)) return { config: {}, problems: [] };
  try {
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    const problems = configProblems(config);
    return { config: problems.length ? {} : config, problems };
  } catch (error) {
    return { config: {}, problems: [`.flow.json is not valid JSON: ${error.message}`] };
  }
}

// A settings file with a mistake stops each command: a typing mistake must not give a run with a default.
function readConfig(root) {
  const { config, problems } = loadConfig(root);
  if (problems.length) fail(`the file .flow.json has ${problems.length} problem(s):\n${problems.map((item) => `  - ${item}`).join('\n')}`);
  return config;
}

function defaultCheck(root) {
  const pkg = path.join(root, 'package.json');
  if (!fs.existsSync(pkg)) return '';
  try {
    return JSON.parse(fs.readFileSync(pkg, 'utf8')).scripts?.test ? 'npm test' : '';
  } catch {
    return '';
  }
}

const verify = (root, ref) => git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], root, { allowFail: true });

function currentBranch(root) {
  return git(['symbolic-ref', '--short', '-q', 'HEAD'], root, { allowFail: true }).out;
}

// The name of the branch that a new task starts from and merges into: the default branch of origin, else a
// local one. The checkout can be on a task branch, which is never the home: then the home is the one of that task.
function homeBranch(root) {
  const head = git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], root, { allowFail: true });
  if (head.ok) return head.out.replace(/^origin\//, '');
  for (const ref of ['origin/main', 'origin/master', 'main', 'master']) {
    if (verify(root, ref).ok) return ref.replace(/^origin\//, '');
  }
  const current = currentBranch(root);
  if (!current.startsWith('flow/')) return current;
  const file = path.join(root, loadConfig(root).config.dir ?? 'tasks', `${current.slice('flow/'.length)}.md`);
  return fs.existsSync(file) ? getField(unix(fs.readFileSync(file, 'utf8')), 'Into') : '';
}

// The commit of a home branch: the one of origin when it exists, else the local one.
const homeRef = (root, name) => (verify(root, `origin/${name}`).ok ? `origin/${name}` : name);

const hasOrigin = (root) => git(['remote', 'get-url', 'origin'], root, { allowFail: true }).ok;

// ---------------------------------------------------------------------------------------------------------
// The task file

export function slugify(ask, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const words = ask
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 6)
    .join('-');
  return `${day}-${words || 'task'}`;
}

// The first sentence of the ask, for the commit, the task file, and the pull request.
export function titleOf(ask) {
  const first = ask.trim().split('\n')[0].split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, '').trim();
  if (!first) return 'Task';
  return first.length > 72 ? `${first.slice(0, 69).trimEnd()}...` : first;
}

// A section runs from its "## <name>" line to the next line that is one of the section headings.
function sectionRange(rows, name) {
  const start = rows.indexOf(`## ${name}`);
  if (start < 0) return null;
  const headings = new Set(SECTIONS.map((section) => `## ${section}`));
  let end = start + 1;
  while (end < rows.length && !headings.has(rows[end])) end += 1;
  return [start, end];
}

export function getSection(text, name) {
  const rows = text.split('\n');
  const range = sectionRange(rows, name);
  return range ? rows.slice(range[0] + 1, range[1]).join('\n').trim() : '';
}

export function setSection(text, name, body) {
  const rows = text.trimEnd().split('\n');
  const range = sectionRange(rows, name);
  if (!range) return `${rows.join('\n')}\n\n## ${name}\n\n${body.trim()}\n`;
  const filled = body.trim() ? ['', body.trim()] : [];
  const tail = range[1] < rows.length ? [''] : [];
  rows.splice(range[0] + 1, range[1] - range[0] - 1, ...filled, ...tail);
  return `${rows.join('\n')}\n`;
}

const hasSection = (text, name) => text.split('\n').includes(`## ${name}`);
// The part above the first section: the title and the fields.
const headOf = (text) => text.split('\n## ')[0].trim();

function getField(text, name) {
  const match = text.match(new RegExp(`^- ${name}: (.*)$`, 'm'));
  return match ? match[1].trim() : '';
}

function setField(text, name, value) {
  return text.replace(new RegExp(`^- ${name}: .*$`, 'm'), () => `- ${name}: ${value}`);
}

// A finding is a list item of the section "Review" that is not an answer and not the line "No findings.".
function findingLines(review) {
  return review.split('\n').map((line) => line.trimEnd()).filter((line) => /^(?:[-*]|\d+\.)\s+(?!(?:Fixed|Rejected):|No findings)/i.test(line));
}

// A review with no finding is only these 2 words. A longer text can say the opposite of them.
const isNoFindings = (review) => /^(?:[-*]\s+)?No findings\.?$/i.test(review.trim());

const isAnswer = (line) => /^\s*(?:[-*]\s+)?(?:Fixed|Rejected): *\S/.test(line);

const countItems = (text) => (text.match(/^(?:[-*]|\d+\.)\s+/gm) ?? []).length;

function taskText({ ask, branch, into, base, check, design, ticket }) {
  // A line of the ask that looks like a section heading must not end a section.
  const safeAsk = ask.trim().replace(/^## /gm, '\\## ');
  return `# ${titleOf(ask)}

- State: planning
- Branch: ${branch}
- Into: ${into}
- Base: ${base}
- Check: ${check || 'none'}
- Design: ${design ? 'yes' : 'no'}
- Approved: no
- Reviewed: no
- Ticket: ${ticket || 'none'}

## Ask

${safeAsk}

## Plan

## Done when

## Goldfish

## Summary

## Review

## Result
`;
}

// All that a step needs to know about one task. The task is the one of the branch that is checked out.
function context(root, slug) {
  const config = readConfig(root);
  const relFile = path.posix.join(config.dir ?? 'tasks', `${slug}.md`);
  const logDir = path.join(gitDir(root), 'flow', slug);
  fs.mkdirSync(logDir, { recursive: true });
  const task = { root, config, slug, relFile, logDir, branch: `flow/${slug}`, taskFile: path.join(root, relFile) };
  task.read = () => unix(fs.readFileSync(task.taskFile, 'utf8'));
  task.write = (text) => fs.writeFileSync(task.taskFile, text);
  task.field = (name) => getField(task.read(), name);
  task.memory = config.memory ?? { backend: 'files', target: 'wiki' };
  // The memory of files exists when its index page exists.
  task.wiki = () => (task.memory.backend === 'files' && fs.existsSync(path.join(root, task.memory.target, 'index.md')) ? task.memory.target : '');
  return task;
}

function currentTask(command) {
  const root = repoRoot();
  const branch = currentBranch(root);
  if (!branch.startsWith('flow/')) {
    fail(`"${command}" needs a task branch, and the branch here is "${branch || 'none'}". Start a task with "start", or see the tasks with "status" and switch to the branch of one.`);
  }
  const task = context(root, branch.slice('flow/'.length));
  if (!fs.existsSync(task.taskFile)) fail(`the branch ${branch} has no task file ${task.relFile}`);
  return task;
}

// ---------------------------------------------------------------------------------------------------------
// The fixed work: commits, the mark, the check, the run record

function commitAll(task, message) {
  git(['add', '-A'], task.root);
  const made = !git(['diff', '--cached', '--quiet'], task.root, { allowFail: true }).ok;
  if (made) {
    // A hook, a missing identity, or a signing key of the user can refuse a commit.
    const commit = git(['commit', '-q', '-m', message], task.root, { allowFail: true });
    if (!commit.ok) fail(`git made no commit:\n${commit.err || commit.out}\nThe script makes each commit with the git settings of the user: the identity, the hooks, and the signing. Tell the user what git said. When the cause is corrected, run: ${me()} next`);
  }
  // The mark: the last commit that this script made. A step compares the checkout with it.
  fs.writeFileSync(path.join(task.logDir, 'head'), git(['rev-parse', 'HEAD'], task.root).out);
  return made;
}

// The commit of the mark. In a clone that never ran a step of this task, it is the last commit.
function marked(task) {
  const file = path.join(task.logDir, 'head');
  const hash = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '';
  return hash && git(['cat-file', '-e', `${hash}^{commit}`], task.root, { allowFail: true }).ok ? hash : 'HEAD';
}

const untracked = (root) => lines(git(['ls-files', '--others', '--exclude-standard'], root).out);

// Each file but the task file that differs from a commit, in a commit or not.
function changedSince(task, ref) {
  const tracked = lines(git(['-c', 'core.quotePath=false', 'diff', '--name-only', ref], task.root).out);
  return [...new Set([...tracked, ...untracked(task.root)])].filter((name) => name !== task.relFile);
}

// A step where only some sections of the task file can change: a reader, or a builder with an approved plan.
// The script puts back each other section of the task file, which is its own file. It touches no other file.
function keepSections(task, ref, names) {
  const before = git(['show', `${ref}:${task.relFile}`], task.root, { allowFail: true });
  if (!before.ok) return 0;
  const now = task.read();
  const fixed = SECTIONS.filter((name) => !names.includes(name));
  const moved = fixed.filter((name) => getSection(now, name) !== getSection(before.raw, name)).length + (headOf(now) === headOf(before.raw) ? 0 : 1);
  if (!moved) return 0;
  let text = before.raw;
  // A heading that is gone is not an empty section: keep the old text.
  for (const name of names) if (hasSection(now, name)) text = setSection(text, name, getSection(now, name));
  task.write(text);
  return moved;
}

// The title and the fields of the task file are of the script: the check command, the base, the approval. An
// agent that changed one gets it back.
function keepHead(task) {
  const before = git(['show', `${marked(task)}:${task.relFile}`], task.root, { allowFail: true });
  const now = task.read();
  if (!before.ok || headOf(now) === headOf(before.raw)) return;
  const at = now.indexOf('\n## ');
  task.write(`${headOf(before.raw)}\n${at < 0 ? '' : now.slice(at)}`);
  NOTES.push('the title and the fields at the top of the task file are of the script. A change of them was put back.');
}

// The files that a check left, with the content that it left. They must go before the task moves on.
const hashOf = (file) => (fs.existsSync(file) && fs.statSync(file).isFile() ? createHash('sha256').update(fs.readFileSync(file)).digest('hex') : 'gone');
const dirtyNames = (root) => lines(git(['-c', 'core.quotePath=false', 'status', '--porcelain', '--untracked-files=all'], root).raw).map((line) => line.slice(3));

function stillLeft(task) {
  const file = path.join(task.logDir, 'left.json');
  if (!fs.existsSync(file)) return [];
  const dirty = new Set(dirtyNames(task.root));
  const still = JSON.parse(fs.readFileSync(file, 'utf8')).filter(({ name, hash }) => dirty.has(name) && hashOf(path.join(task.root, name)) === hash);
  if (still.length === 0) fs.rmSync(file);
  return still.map(({ name }) => name);
}

// The run record: one JSON line for each check run and each change of state. It is in the Git directory, and
// "clean" keeps it.
function record(task, entry) {
  const line = { time: new Date().toISOString(), version: VERSION, task: task.slug, ...entry };
  fs.appendFileSync(path.join(path.dirname(task.logDir), 'runs.jsonl'), `${JSON.stringify(line)}\n`);
}

function setState(task, state) {
  task.write(setField(task.read(), 'State', state));
  fs.rmSync(path.join(task.logDir, 'fails'), { force: true });
  record(task, { state });
}

const checkOf = (task) => {
  const check = task.field('Check');
  return check === 'none' ? '' : check;
};

// All work is in a commit before this runs. So each file that is not in a commit after it is from the check.
function runCheck(task) {
  const check = checkOf(task);
  if (!check) return { ran: false, ok: true, tail: 'No check command.', left: [] };
  const log = path.join(task.logDir, 'check.log');
  const fd = fs.openSync(log, 'w');
  const started = Date.now();
  const result = spawnSync(check, { cwd: task.root, env: cleanEnv(), shell: true, stdio: ['ignore', fd, fd], timeout: 30 * 60 * 1000 });
  fs.closeSync(fd);
  const tail = fs.readFileSync(log, 'utf8').trim().split('\n').slice(-25);
  const timedOut = result.error?.code === 'ETIMEDOUT';
  if (timedOut) tail.push('The check did not finish in 30 minutes.');
  else if (result.error) tail.push(`The check did not start: ${result.error.message}`);
  const ok = result.status === 0 && !result.error;
  record(task, { role: 'check', exit: result.status, timedOut, seconds: Math.round((Date.now() - started) / 1000), ok });
  const left = dirtyNames(task.root);
  if (left.length) fs.writeFileSync(path.join(task.logDir, 'left.json'), JSON.stringify(left.map((name) => ({ name, hash: hashOf(path.join(task.root, name)) }))));
  return { ran: true, ok, tail: tail.join('\n').trim() || 'The check printed nothing.', left, log };
}

// The count of failed checks in one step. A check that fails again with no new commit is the same failure:
// it does not count twice.
function countFail(task) {
  const file = path.join(task.logDir, 'fails');
  const head = git(['rev-parse', 'HEAD'], task.root).out;
  let last = { count: 0, head: '' };
  try {
    last = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // No failure yet in this step.
  }
  const counted = last.head !== head;
  const count = counted ? last.count + 1 : last.count;
  fs.writeFileSync(file, JSON.stringify({ count, head }));
  return { count, counted };
}

// ---------------------------------------------------------------------------------------------------------
// The jobs: the instruction of each step. The script prints a job at the moment when the agent needs it.

function jobs(task) {
  const { relFile, branch } = task;
  const check = checkOf(task);
  const base = task.field('Base');
  const wiki = task.wiki();
  const { backend, target } = task.memory;
  const next = `${me()} next`;
  // Each job is a numbered list, and each number is one action.
  const list = (items) => items.filter(Boolean).map((item, index) => `${index + 1}. ${item}`).join('\n');
  const rules = 'Do not run git commit, git push, or git reset: this script makes each commit and the push.';
  const blocked = `write the reason in "Summary", with the first word BLOCKED, and run: ${next}`;
  // "The check" is more than its command. A flat ban on test changes makes results worse, so a wrong test can
  // be corrected in the open.
  const keepCheck = 'Do not weaken the check to make it pass. The check is the tests, the settings of the tests, of the linter, and of the types, and the check command. If a test is wrong, correct the test and say why in "Summary".';
  const checkLine = check
    ? `Run the check command \`${check}\` yourself, and correct the work until it passes. This script runs it again, and only its run counts.`
    : 'No check command exists. Run what you can to show that the work is correct.';
  // A program can stop a command that runs for minutes. The user in a terminal has no such limit.
  const slow = check ? `\nThe check can take minutes. When your program stops the command before the check ends, tell the user to run it in a terminal: ${next}` : '';
  const doneWhen = 'Write the section "Done when": the checks that show the work is done. Write each one as a command with the result that means "done", when a command can show it.';
  const keepOut = 'Write one line "Do not touch: <what>, because <reason>" for each thing that looks related and must stay as it is.';
  // The memory between tasks. With files, a lesson reaches it only through the pull request, so the user curates it.
  let recall = '';
  let lesson = '';
  if (wiki) {
    recall = `Read ${wiki}/index.md and each page of ${wiki} that matches the task. A page can be out of date: check the file that it names before you rely on it.`;
    lesson = `When this task taught you a fact that a later task needs (a gotcha with its cause, or a decision with its reason), record it in ${wiki}: change or add at most 1 page, in the format of the pages that exist, name the file that the lesson is about, and add its line to ${wiki}/index.md. A correction or a removal of a page that is false is also a lesson. When there is no such fact, change nothing in ${wiki}.`;
  } else if (task.memory.backend !== 'files') {
    recall = `Recall from the memory of this repository (${backend}, at ${target}) what matches the task. A note can be out of date: check the file that it names before you rely on it. When you have no tool for this memory, say so to the user, and go on.`;
    lesson = `When this task taught you a fact that a later task needs (a gotcha with its cause, or a decision with its reason), show it to the user. Record it in the memory (${backend}, at ${target}) only after the user says yes. Record at most 1 lesson. When no user answers, or you have no tool for this memory, write the lesson in "Summary".`;
  }
  const approved = task.field('Approved') !== 'no';
  const stop = approved
    ? `If the plan cannot work, or the check cannot pass with honest work, do not change the plan: ${blocked}`
    : `If you cannot do the task, or the check cannot pass with honest work, ${blocked}`;
  // A fresh reader has no memory of the work. What it cannot learn from the files is missing from the files.
  // The last way needs no feature of a program: the user opens a new session.
  const reader = (job, section) => `This step needs a fresh reader: an agent that has not seen this conversation.
1. If you did no work on this task in this session, you are the fresh reader: do the job between the 2 lines.
2. Else give the text between the 2 lines, and nothing more, to an agent that starts with a new context. A sub-agent is one way, and a new process of your program is a second way.
3. If you have no such way, stop, and tell the user: open a new session in this folder, and say "use the flow skill, next".
--------
Work in the repository ${task.root}.
${job}
--------
4. When the section "${section}" is written, run: ${next}
The script tests that the section "${section}" has text, and that nothing else changed. It cannot test who wrote it.`;

  return {
    plan: `You do one task in this repository, on the branch ${branch}.
${list([
  `Read the file ${relFile}.`,
  recall,
  `If the Ask can be read in 2 ways that lead to different code, and the code does not decide it: write your questions in "Summary", with the first word BLOCKED. Then do only this, and stop: ${next}`,
  `Write the section "Plan" of ${relFile}: at most 10 lines. Each step names its file, by the path from the repository root, and what changes in it. Write each assumption that you make about the Ask as one line "Assumption: <text>". ${keepOut}`,
  doneWhen,
  `Run: ${next}`,
])}
Rules: ${rules}
The script tests that "Plan" and "Done when" have text. It cannot test what they say: the reviewer reads them.`,
    design: `You and the user design one change together, on the branch ${branch}.
${list([
  `Read the file ${relFile}: the section "Ask" is what the user wants.`,
  recall,
  'Read the code that the Ask touches. For a new project there is none.',
  'Interview the user. Ask one question at a time, until you know the problem and its limits. Do not ask again what this session already answered.',
  'Challenge the idea. Say where it is weak, and name a simpler way when you see one. Do not agree to be polite.',
  'Propose the design yourself, in prose. Change it with the user until the user agrees.',
  `Write the section "Plan" of ${relFile}, with these 4 bold labels: **Problem**, **Technical plan**, **Alternatives** (what you rejected, and why), and **Files** (each file to add or change, by the path from the repository root, with the change and the reason). ${keepOut}`,
  `${doneWhen}`,
  `Run: ${next}`,
])}
Rules: change only the file ${relFile}. Write no code. ${rules}
When no user is here to answer, write your questions in "Summary", with the first word BLOCKED, and run: ${next}
The script tests that "Plan" and "Done when" have text, and that no other file changed. It cannot test what they say: a fresh reader and the user read them.`,
    goldfish: reader(
      `You are a new reader. You have no memory of how this design was made.
A. Read only the file ${relFile} (the sections "Ask", "Plan", and "Done when") and the files that it names.
B. Write the section "Goldfish" of ${relFile} with these 3 parts:
**Explain:** at most 5 lines on what will be built, from the document alone.
**Questions:** each question that an implementer must have an answer to and that the document does not answer, as list items that start with "- ". For each step of the plan, ask yourself which file you would open and what you would write first: each point where you must choose is a question. Write "None." when there is none.
**Critic:** as an expert technical reviewer, each defect of the design (a wrong assumption, a missing case, a simpler way, a risk), the most important first, at most 7 list items that start with "- ". Write "None." when there is none.
Rules: change only the section "Goldfish" of ${relFile}. Change no other file. Do not write code. Do not run git commit.`,
      'Goldfish',
    ),
    designed: `${list([
  `Show the user the section "Goldfish" of ${relFile}: the questions and the findings of the fresh reader.`,
  'Go through each item with the user, one at a time. Put each answer into the section "Plan" or "Done when", so that the next fresh reader does not ask again. Reject a finding with one reason, in the part **Alternatives**.',
  `After a change of the plan, the user chooses: one more fresh reader (run: ${next}), or the approval.`,
  `Only the user approves. When the user says it in clear words, run: ${me()} approve`,
])}
Rules: never run "approve" because the design looks good to you. Write no code before the approval.
The script tests that no file changed but the task file. It cannot test who approves.`,
    build: `${approved ? `The user approved the sections "Plan" and "Done when" of ${relFile}. Follow the plan exactly. Do not change these 2 sections.\n` : ''}${list([
  approved ? 'Do the work that the plan names, file by file.' : `Do the work of the plan in ${relFile}. Keep the change as small as the task permits.`,
  checkLine,
  `Write the section "Summary" of ${relFile}: at most 5 lines on what changed and why.`,
  lesson,
  `Run: ${next}`,
])}
Rules: ${rules}
${keepCheck}
${stop}
The script tests that "Summary" has text, that a file changed, and ${check ? 'that the check passes when the script runs it' : 'nothing more, because no check command exists'}.${slow}`,
    fix: (result, { count, counted }) => `The check command \`${check}\` failed. ${counted ? `This was failure ${count} of ${FAIL_LIMIT}` : `No file changed since the last failed check, so this run did not count. The count is ${count} of ${FAIL_LIMIT}`}: after ${FAIL_LIMIT}, the task is blocked. This is the end of its output, and the file ${result.log} has all of it:

${result.tail}

${list([
  `Run the check command \`${check}\` yourself, and read what fails.`,
  'Correct the work until the check passes.',
  `Update "Summary" in ${relFile} when it is not correct any more.`,
  `Run: ${next}`,
])}
Rules: ${rules}
${keepCheck}
If the check cannot pass with honest work, ${blocked}
The script tests that the check passes when the script runs it.${slow}`,
    review: reader(
      `You review one change. A different agent wrote it, and you see it for the first time.
A. Read the file ${relFile}: the sections "Ask", "Plan", and "Done when".
B. Read the change: run \`git diff ${base}...HEAD\`. When the change is long, run \`git diff ${base}...HEAD --stat\` first, and then \`git diff ${base}...HEAD -- <file>\` for each file.
C. Look for defects of behavior: wrong behavior, a part of the Ask or of the Plan that is missing, a test that is missing or wrong, and a risk for the person who merges. Do not report style, naming, or wording.
D. Do not trust the section "Summary" or a code comment: compare each claim with the diff. A test that was removed, skipped, or loosened with no need in the Ask is a defect. Check each line "Assumption:" of the Plan against the Ask. A change of a thing that a line "Do not touch:" of the Plan names is a defect.
E. Write each defect as one list item that starts with "- " in the section "Review" of ${relFile}, with the file and the line. Write only what you can show in the code. Put the most serious first, and write at most 5.
F. When you find no defect, write only the 2 words "No findings." in that section.
Rules: change only the section "Review" of ${relFile}. Change no other file. Do not correct a defect. Do not run git commit.`,
      'Review',
    ),
    answer: `A fresh reader wrote findings in the section "Review" of ${relFile}.
${list([
  'For each finding: correct the code, or reject the finding with one reason.',
  'Under each finding, add one line that starts with "Fixed: " or "Rejected: ", with what you did or the reason. Do not remove a finding.',
  checkLine,
  `Run: ${next}`,
])}
Rules: ${rules}
${keepCheck}
If the check cannot pass with honest work, ${blocked}
The script tests that each finding is still there with an answer below it, and ${check ? 'that the check passes' : 'nothing more'}. It cannot test that an answer is true: the section "Result" names each file that changed after the review.${slow}`,
  };
}

// The end of each command of a task: the state, why the step is not done, and the job. A step that is not done
// ends with the exit code 2. A line WAIT ends the loop of the agent: only the user can move the task on.
const NOTES = [];

function say(task, { notDone = '', note = '', wait = '', job = '' } = {}) {
  console.log(`TASK   ${task.slug}\nSTATE  ${task.field('State')}`);
  for (const text of [...NOTES, note].filter(Boolean)) console.log(`\nNOTE: ${text}`);
  if (notDone) console.log(`\nNOT DONE: ${notDone}`);
  if (wait) console.log(`\nWAIT: ${wait}`);
  if (job) console.log(`\nJOB\n${job}`);
  process.exit(notDone ? 2 : 0);
}

const fileList = (names) => names.map((name) => `  ${name}`).join('\n');

// ---------------------------------------------------------------------------------------------------------
// The steps

// What a blocked task prints. The way out is a change that the user asks for. The command that gives up a
// task removes work, so no job prints it: the help has it, for the user.
const blockedJob = (task) => `WAIT: the task is blocked, and only the user decides what happens next.

JOB
1. Tell the user to read ${task.relFile}: the sections "Summary" and "Result" have the reason.
2. Stop. Do not run "next" again before the user answered.
3. When the user answered, change the work or the section "Summary" as the user says. A "Summary" that still has the first word BLOCKED blocks the task again.
4. Run: ${me()} next
The script then tests the step again. It tests that a file changed since the block. It cannot test that the user asked for the change.
Only the user gives up a task. The help of the script names the command: ${me()} --help`;

function block(task, why) {
  // The state before the block is in "Result", so a later session can go back to it.
  const from = task.field('State');
  setState(task, 'blocked');
  task.write(setSection(task.read(), 'Result', `BLOCKED in the state "${from}": ${why}`));
  commitAll(task, `${task.slug}: blocked`);
  console.log(`TASK   ${task.slug}\nSTATE  blocked`);
  for (const note of NOTES) console.log(`\nNOTE: ${note}`);
  console.log(`\n${why}\nNothing was pushed.\n\n${blockedJob(task)}`);
  process.exit(2);
}

// The agent can stop a task: it writes "Summary" with the first word BLOCKED. A later line that starts with
// this word is plain text.
function blockedByAgent(task, who) {
  if (/^BLOCKED\b/.test(getSection(task.read(), 'Summary'))) block(task, `${who}. The section "Summary" has the reason.`);
}

// The user approved "Plan" and "Done when". No later step can change them.
function keepApproved(task) {
  const approved = task.field('Approved');
  if (approved === 'no') return '';
  const before = git(['show', `${approved}:${task.relFile}`], task.root, { allowFail: true });
  if (!before.ok) return '';
  let text = task.read();
  const moved = ['Plan', 'Done when'].filter((name) => getSection(text, name) !== getSection(before.raw, name));
  for (const name of moved) text = setSection(text, name, getSection(before.raw, name));
  if (!moved.length) return '';
  task.write(text);
  return `the user approved the plan, so the script put back the section(s) ${moved.map((name) => `"${name}"`).join(' and ')}.`;
}

// Commit the work, run the check, and say if the task can move on. It ends the command when it cannot.
function passCheck(task, message, note) {
  const leftText = (names) => `files that are not in a commit:\n${fileList(names)}\nThis script deletes no file. Make the check write only files that .gitignore names, or remove these files. Then run: ${me()} next`;
  const still = stillLeft(task);
  if (still.length) say(task, { note, notDone: `the last check left ${leftText(still)}` });
  commitAll(task, message);
  const result = runCheck(task);
  const text = jobs(task);
  if (!result.ok) {
    const fails = countFail(task);
    if (fails.counted && fails.count >= FAIL_LIMIT) {
      block(task, `the check \`${checkOf(task)}\` failed ${FAIL_LIMIT} times in the state "${task.field('State')}". The file ${result.log} has its last output, and this is the end of it:\n\n${result.tail}`);
    }
    say(task, { note, notDone: `the check fails.${result.left.length ? ` It also left ${leftText(result.left)}` : ''}`, job: text.fix(result, fails) });
  }
  if (result.left.length) say(task, { note, notDone: `the check passes, but it left ${leftText(result.left)}` });
  return result;
}

function toReview(task, note) {
  task.write(setSection(task.read(), 'Review', ''));
  setState(task, 'reviewing');
  commitAll(task, `${task.slug}: checked`);
  say(task, { note, job: jobs(task).review });
}

// The problems of a reader step: its section is empty, or something else changed.
function readerProblems(task, section) {
  const ref = marked(task);
  const others = changedSince(task, ref);
  const moved = keepSections(task, ref, [section]);
  const problems = [];
  if (!getSection(task.read(), section)) problems.push(`the section "${section}" has no text.`);
  if (others.length) {
    problems.push(
      `a reader changes only its section, and these files changed:\n${fileList(others)}\nPut each one back to its content at the commit ${ref.slice(0, 12)}. The script cannot tell who made a file, and it deletes none: a new file that the user wants to keep must be outside the repository until this step is done.`,
    );
  }
  return { problems, note: moved ? `the reader changed ${moved} other part(s) of the task file. The script put them back.` : '' };
}

const DESIGN_WAITS = 'the design waits for the approval of the user.';
const noCode = (names) => `a design changes no code, and these files changed:\n${fileList(names)}\nPut each one back. The script cannot tell who made a file, and it deletes none: a new file that the user wants to keep must be outside the repository until the user approved the design.`;

const STEPS = {
  planning(task) {
    blockedByAgent(task, 'the agent cannot plan the task');
    const text = task.read();
    const design = getField(text, 'Design') === 'yes';
    const job = design ? jobs(task).design : jobs(task).plan;
    const missing = ['Plan', 'Done when'].filter((name) => !getSection(text, name));
    if (missing.length) say(task, { notDone: `the section ${missing.map((name) => `"${name}"`).join(' and ')} has no text.`, job });
    if (design) {
      const others = changedSince(task, marked(task));
      if (others.length) say(task, { notDone: noCode(others), job });
      task.write(setSection(text, 'Goldfish', ''));
      setState(task, 'designing');
      commitAll(task, `${task.slug}: design`);
      say(task, { job: jobs(task).goldfish });
    }
    setState(task, 'building');
    commitAll(task, `${task.slug}: plan`);
    say(task, { job: jobs(task).build });
  },

  designing(task) {
    const { problems, note } = readerProblems(task, 'Goldfish');
    if (problems.length) say(task, { note, notDone: problems.join('\n'), job: jobs(task).goldfish });
    setState(task, 'designed');
    commitAll(task, `${task.slug}: goldfish test`);
    const count = countItems(getSection(task.read(), 'Goldfish'));
    say(task, { note: note || `the fresh reader left ${count} question(s) and finding(s).`, wait: DESIGN_WAITS, job: jobs(task).designed });
  },

  designed(task) {
    const before = git(['show', `${marked(task)}:${task.relFile}`], task.root, { allowFail: true });
    const text = task.read();
    const changed = before.ok && ['Plan', 'Done when'].some((name) => getSection(text, name) !== getSection(before.raw, name));
    if (!changed) say(task, { wait: DESIGN_WAITS, job: jobs(task).designed });
    // The plan changed, and the user wants one more fresh reader. Code must not ride along with the plan.
    const others = changedSince(task, marked(task));
    if (others.length) say(task, { notDone: noCode(others), job: jobs(task).designed });
    task.write(setSection(text, 'Goldfish', ''));
    setState(task, 'designing');
    commitAll(task, `${task.slug}: design changed`);
    say(task, { job: jobs(task).goldfish });
  },

  building(task) {
    blockedByAgent(task, 'the agent cannot do the task');
    const note = keepApproved(task);
    const text = task.read();
    const problems = [];
    if (!getSection(text, 'Summary')) problems.push('the section "Summary" has no text.');
    if (!changedSince(task, getField(text, 'Base')).length) problems.push('no file changed but the task file.');
    if (problems.length) say(task, { note, notDone: problems.join('\n'), job: jobs(task).build });
    // The first commit of the work has the title of the task.
    const title = titleOf(getSection(text, 'Ask'));
    const first = !lines(git(['log', '--format=%s', `${getField(text, 'Base')}..HEAD`], task.root).out).includes(title);
    passCheck(task, first ? title : `${task.slug}: correct the work`, note);
    toReview(task, note);
  },

  reviewing(task) {
    const { problems, note } = readerProblems(task, 'Review');
    const review = getSection(task.read(), 'Review');
    const findings = findingLines(review).length;
    if (review && findings === 0 && !isNoFindings(review)) problems.push('the section "Review" has no list item, and it is not only the 2 words "No findings.". Write each defect as a list item that starts with "- ", or write only "No findings.".');
    if (problems.length) say(task, { note, notDone: problems.join('\n'), job: jobs(task).review });
    commitAll(task, `${task.slug}: review`);
    if (findings === 0) finish(task, 0);
    // The commit that holds the review as the reader wrote it. The answers are tested against it.
    task.write(setField(task.read(), 'Reviewed', git(['rev-parse', 'HEAD'], task.root).out));
    setState(task, 'answering');
    commitAll(task, `${task.slug}: review findings`);
    say(task, { note, job: jobs(task).answer });
  },

  answering(task) {
    blockedByAgent(task, 'the agent cannot answer the review');
    const note = keepApproved(task);
    // Each finding of the reader must still be there, with an answer before the next finding.
    const before = git(['show', `${task.field('Reviewed')}:${task.relFile}`], task.root, { allowFail: true });
    const rows = getSection(task.read(), 'Review').split('\n').map((line) => line.trimEnd());
    const asked = findingLines(before.ok ? getSection(before.raw, 'Review') : rows.join('\n'));
    const places = [];
    let from = 0;
    for (const line of asked) {
      const at = rows.indexOf(line, from);
      places.push(at);
      if (at >= 0) from = at + 1;
    }
    const gone = asked.filter((_, index) => places[index] < 0);
    const open = asked.filter((_, index) => {
      if (places[index] < 0) return false;
      const end = places.slice(index + 1).find((at) => at >= 0) ?? rows.length;
      return !rows.slice(places[index] + 1, end).some(isAnswer);
    });
    const problems = [];
    if (gone.length) problems.push(`${gone.length} finding(s) of the reader are gone or changed. Put each line back as the reader wrote it:\n${fileList(gone)}`);
    if (open.length) problems.push(`${open.length} of ${asked.length} finding(s) have no answer. Add a line "Fixed: ..." or "Rejected: ..." below each of these:\n${fileList(open)}`);
    if (problems.length) say(task, { note, notDone: problems.join('\n'), job: jobs(task).answer });
    passCheck(task, `${task.slug}: answer the review`, note);
    finish(task, asked.length);
  },

  ready(task) {
    handOver(task);
  },

  // A blocked task has one way out: something changed since the block. Then the script tests again the step
  // that was blocked, with a new count of failed checks.
  blocked(task) {
    const text = task.read();
    const from = getSection(text, 'Result').match(/^BLOCKED in the state "([a-z]+)"/)?.[1];
    const ref = marked(task);
    const before = git(['show', `${ref}:${task.relFile}`], task.root, { allowFail: true });
    const changed = changedSince(task, ref).length > 0 || (before.ok && unix(before.raw) !== text);
    if (!from || from === 'blocked' || !Object.hasOwn(STEPS, from) || !changed) {
      console.log(`TASK   ${task.slug}\nSTATE  blocked`);
      for (const note of NOTES) console.log(`\nNOTE: ${note}`);
      console.log(`\n${blockedJob(task)}`);
      process.exit(2);
    }
    task.write(setSection(text, 'Result', ''));
    setState(task, from);
    NOTES.push(`the task was blocked. A file changed since then, so the script tests the step "${from}" again.`);
    STEPS[from](task);
  },
};

// The last step: one page for the person who merges.
function finish(task, findings) {
  const { root, relFile } = task;
  const text = task.read();
  const base = getField(text, 'Base');
  const check = checkOf(task);
  const names = (...args) => lines(git(['-c', 'core.quotePath=false', 'diff', '--name-only', ...args], root).out).filter((name) => name !== relFile);
  const some = (list) => (list.length > 10 ? `${list.slice(0, 10).join(', ')}, and ${list.length - 10} more` : list.join(', '));
  // The script says what it tested, and what it cannot test. It writes each line from the files, with no model.
  const rows = [
    `- Check: ${check ? `\`${check}\` passes (the script ran it).` : 'no check command. The review is the only check.'}`,
    `- Review: ${findings} finding(s).${findings ? ' The section "Review" has each one with its answer.' : ''} The script cannot test who wrote the review.`,
    `- Change: ${git(['diff', '--shortstat', `${base}...HEAD`], root).out}`,
  ];
  if (getField(text, 'Approved') !== 'no') rows.unshift('- Design: the user approved the plan before the work. A fresh reader tested it (section "Goldfish").');
  // The reader saw the change as it was at the review. An answer "Fixed:" can come with any change, or with none.
  const reviewed = getField(text, 'Reviewed');
  if (findings && reviewed !== 'no') {
    const after = names(reviewed, 'HEAD');
    rows.push(`- After the review: ${after.length ? `no reader saw the change of ${some(after)}` : 'no file changed but the task file.'}`);
  }
  const wiki = task.wiki();
  // A changed file whose path is not in the plan is work that the plan did not name.
  const plan = getSection(text, 'Plan');
  const unnamed = names(`${base}...HEAD`).filter((name) => !(wiki && name.startsWith(`${wiki}/`)) && !plan.includes(name));
  if (unnamed.length) rows.push(`- Not named in the plan: ${some(unnamed)}`);
  // The file of the check command is a file to look at first, also when the command names it as "./file".
  const checkWords = check.split(/\s+/).map((word) => word.replace(/^["']|["']$/g, '').replace(/^\.\//, ''));
  const look = lines(git(['-c', 'core.quotePath=false', 'diff', '--name-status', `${base}...HEAD`], root).out)
    .map((line) => line.split('\t'))
    .filter(([, ...list]) => list.some((name) => name !== relFile && lookFirst(name, checkWords)))
    .map(([kind, ...list]) => `${list.join(' -> ')}${kind === 'D' ? ' (deleted)' : ''}`);
  if (look.length) rows.push(`- Look first: ${look.join(', ')}`);
  if (wiki) {
    const pages = names(`${base}...HEAD`, '--', wiki);
    rows.push(`- Wiki: ${pages.length ? pages.join(', ') : 'no new lesson'}`);
  }
  task.write(setSection(text, 'Result', rows.join('\n')));
  setState(task, 'ready');
  commitAll(task, `${task.slug}: ready`);
  handOver(task);
}

// Push the branch of a ready task, and print the pull request text and the last job. It is safe to run again.
function handOver(task) {
  const { root, branch, slug } = task;
  const text = task.read();
  const title = titleOf(getSection(text, 'Ask'));
  const body = `${getSection(text, 'Summary')}\n\n${getSection(text, 'Result')}\n\nTask file: ${task.relFile}`;
  const bodyFile = path.join(task.logDir, 'request.md');
  fs.writeFileSync(bodyFile, `${body}\n`);
  console.log(`TASK   ${slug}\nSTATE  ready\n`);
  for (const note of NOTES) console.log(`NOTE: ${note}\n`);
  let failed = false;
  if (!hasOrigin(root)) console.log(`Not pushed: the repository has no remote "origin". The branch is ${branch}.`);
  else if (git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`], root, { allowFail: true }).out === git(['rev-parse', 'HEAD'], root).out) {
    console.log(`The branch ${branch} is pushed.`);
  } else {
    // The push names the task branch on both sides, so no git setting can send it to the base branch.
    const push = git(['push', 'origin', `refs/heads/${branch}:refs/heads/${branch}`], root, { allowFail: true, timeout: 10 * 60 * 1000 });
    failed = !push.ok;
    if (failed) {
      console.log(`The push failed:\n${push.err}\nTell the user. There are 2 ways on: the user gives this session the right to push, or the user runs this in a terminal: git push origin ${branch}\nThen run: ${me()} next`);
    }
    else {
      console.log(`Pushed the branch ${branch}.`);
      // What the remote answered can hold the address for a new pull request.
      const answer = lines(push.err).filter((line) => line.startsWith('remote:'));
      if (answer.length) console.log(answer.join('\n'));
    }
  }
  console.log(`\nPULL REQUEST\nTitle: ${title}\nBody (also in the file ${bodyFile}):\n\n${body}`);
  if (failed) process.exit(1);
  const { host, tickets } = task.config;
  const into = getField(text, 'Into');
  const steps = [];
  if (host && hasOrigin(root)) {
    steps.push(`Open a pull request at ${host.target} (${host.backend}): from the branch ${branch} into ${into}, with this title and this body. ${BY_HAND}`);
  } else steps.push(`Tell the user to open a pull request for the branch ${branch}, with this title and this body.`);
  const ticket = getField(text, 'Ticket');
  if (tickets && ticket !== 'none') steps.push(`Link the pull request to the ticket ${ticket} at ${tickets.target} (${tickets.backend}). ${BY_HAND}`);
  steps.push(`Tell the user: read the diff, then merge. Do not merge yourself. When the user says that the merge is done, run: ${me()} clean`);
  console.log(`\nJOB\n${steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}\nThe script cannot test these steps. Tell the user which ones you did.`);
  process.exit(0);
}

// The end of each operation on a backend. A session with no tool for it does not stop the task, and it
// does not use a different place.
const BY_HAND = 'Confirm the target with the user before your first write in this session. When you have no tool for this target, tell the user to do it by hand, and go on.';

// ---------------------------------------------------------------------------------------------------------
// The commands

function start(options) {
  const ask = options._.join(' ').trim();
  if (!/[\p{L}\p{N}]/u.test(ask)) fail('give the task in quotes: start "<what you want>"');
  const root = repoRoot();
  const config = readConfig(root);
  if (options.ticket && !config.tickets) fail('"--ticket" needs the key "tickets" in .flow.json. The file references/setup.md of the skill says how to bind it.');

  // The checkout must be clean: the script takes each file into the commits of the task. The one exception is
  // the folder of this skill, so that the first task of a repository can add it.
  // The folder can be a copy, or a link to a folder outside the repository.
  const owns = [fs.realpathSync(self), called]
    .map((file) => path.relative(root, path.dirname(path.dirname(file))).split(path.sep).join('/'))
    .filter((dir) => dir && !dir.startsWith('..'));
  const inSkill = (name) => owns.some((own) => name === own || name.startsWith(`${own}/`));
  const dirty = lines(git(['-c', 'core.quotePath=false', 'status', '--porcelain', '--untracked-files=all'], root).raw)
    .map((line) => line.slice(3))
    .filter((name) => !inSkill(name));
  if (dirty.length) {
    fail(`the checkout has changes that are not in a commit:\n${fileList(dirty)}\nA task takes each file of the checkout into its commits. Put these in a commit, or remove them, then run "start" again.`);
  }
  // The test comes before the branch, so a start that cannot make a commit leaves nothing behind.
  if (!hasIdentity(root)) fail('git has no identity for a commit. Tell the user to set user.name and user.email in git. The script sets none. Then run "start" again.');

  if (hasOrigin(root)) {
    if (!git(['fetch', '-q', 'origin'], root, NETWORK).ok) console.log('Note: the fetch from "origin" failed. The task starts from the last state of "origin" that this clone knows.');
    // A clone knows the default branch of origin. A repository that got its remote later asks for it once.
    else if (!git(['symbolic-ref', '-q', 'refs/remotes/origin/HEAD'], root, { allowFail: true }).ok) git(['remote', 'set-head', 'origin', '--auto'], root, NETWORK);
  }
  const into = homeBranch(root);
  if (!into) fail('cannot find the branch that a task starts from. Switch to the default branch of the repository, then run "start" again.');
  if (!verify(root, homeRef(root, into)).ok) {
    // A new project has no commit yet, and a branch needs one. `--only` with no path takes no file.
    git(['commit', '-q', '--allow-empty', '--only', '-m', 'Start'], root);
  } else if (git(['rev-list', '--count', `${homeRef(root, into)}..HEAD`], root, { allowFail: true }).out !== '0') {
    console.log(`Note: the task starts from ${homeRef(root, into)}. The commits of this branch that are not there are not in the task.`);
  }
  const base = verify(root, homeRef(root, into)).out;
  if (!base) fail('the repository has no commit to start from');
  const check = config.check ?? defaultCheck(root);
  if (!check) console.log('Note: no check command. The review is the only check. Set "check" in .flow.json.');

  const dir = config.dir ?? 'tasks';
  const taken = (name) =>
    git(['rev-parse', '--verify', '--quiet', `refs/heads/flow/${name}`], root, { allowFail: true }).ok ||
    git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/flow/${name}`], root, { allowFail: true }).ok ||
    git(['cat-file', '-e', `${base}:${dir}/${name}.md`], root, { allowFail: true }).ok;
  let slug = slugify(ask);
  for (let n = 2; taken(slug); n += 1) slug = `${slugify(ask)}-${n}`;

  // No upstream: the push names the task branch, so no git setting can send it to the base branch.
  git(['checkout', '-q', '--no-track', '-b', `flow/${slug}`, base], root);
  const task = context(root, slug);
  fs.mkdirSync(path.dirname(task.taskFile), { recursive: true });
  task.write(taskText({ ask, branch: task.branch, into, base, check, design: options.design, ticket: options.ticket }));
  record(task, { state: 'planning' });
  // The first commit puts the branch ahead of the base, so a new task never looks merged.
  commitAll(task, `${slug}: start`);
  const { tickets } = config;
  const note = options.ticket
    ? `set the ticket ${options.ticket} at ${tickets.target} (${tickets.backend}) to: ${tickets.states.working}. ${BY_HAND} The script cannot test this.`
    : '';
  say(task, { note, job: options.design ? jobs(task).design : jobs(task).plan });
}

function next() {
  const task = currentTask('next');
  keepHead(task);
  const state = task.field('State');
  if (!Object.hasOwn(STEPS, state)) fail(`the task file ${task.relFile} has the state "${state}", which Flow does not know`);
  STEPS[state](task);
}

function approve() {
  const task = currentTask('approve');
  keepHead(task);
  const state = task.field('State');
  if (state !== 'designed') fail(`"approve" works only in the state "designed", after a fresh reader read the design. The state is "${state}".`);
  const others = changedSince(task, marked(task));
  if (others.length) fail(`a design changes no code, and these files changed:\n${fileList(others)}\nPut each one back, then run "approve" again. This script deletes no file.`);
  if (!getSection(task.read(), 'Plan')) fail('the section "Plan" has no text.');
  // The mark of an approved design: the commit that holds the plan as the user approved it.
  commitAll(task, `${task.slug}: the user approved the design`);
  task.write(setField(task.read(), 'Approved', git(['rev-parse', 'HEAD'], task.root).out));
  setState(task, 'building');
  commitAll(task, `${task.slug}: build`);
  say(task, { job: jobs(task).build });
}

// A task is a local branch flow/<slug> that has its task file.
function tasks(root) {
  const dir = readConfig(root).dir ?? 'tasks';
  const here = currentBranch(root);
  const list = [];
  for (const branch of lines(git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/flow/'], root).out)) {
    const slug = branch.slice('flow/'.length);
    const relFile = `${dir}/${slug}.md`;
    const file = path.join(root, relFile);
    const current = branch === here;
    const shown = git(['show', `${branch}:${relFile}`], root, { allowFail: true });
    const text = unix(current && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : shown.ok ? shown.raw : '');
    if (!text) continue;
    list.push({ slug, branch, relFile, current, state: getField(text, 'State') || 'unknown', into: getField(text, 'Into'), ticket: getField(text, 'Ticket') || 'none' });
  }
  return list;
}

// A squash merge leaves no commit of the branch in the default branch, but it leaves the task file there. The
// task is merged only when that file is the same as on the branch, and the branch has no later commit.
function merged(root, task) {
  if (!task.into || !verify(root, homeRef(root, task.into)).ok) return false;
  const base = homeRef(root, task.into);
  if (git(['merge-base', '--is-ancestor', task.branch, base], root, { allowFail: true }).ok) return true;
  const blob = (ref) => git(['rev-parse', '--verify', '--quiet', `${ref}:${task.relFile}`], root, { allowFail: true }).out;
  if (!blob(base) || blob(base) !== blob(task.branch)) return false;
  return git(['log', '-1', '--format=%H', task.branch, '--', task.relFile], root).out === git(['rev-parse', task.branch], root).out;
}

function status() {
  const root = repoRoot();
  const list = tasks(root);
  if (list.length === 0) return console.log('No task. Start one: start "<what you want>"');
  const width = Math.max(...list.map((task) => task.slug.length), 4);
  console.log(`  ${'TASK'.padEnd(width)}  STATE      NEXT`);
  for (const task of list) {
    const state = merged(root, task) ? 'merged' : task.state;
    const step = {
      merged: 'run "clean"',
      ready: 'the user: read the pull request and merge',
      blocked: 'the user: read the task file',
      designed: 'the user: read "Goldfish", then approve or change the plan',
      designing: 'a fresh reader writes "Goldfish", then "next"',
      reviewing: 'a fresh reader writes "Review", then "next"',
    }[state];
    console.log(`${task.current ? '*' : ' '} ${task.slug.padEnd(width)}  ${state.padEnd(9)}  ${step ?? 'the agent works, then "next"'}`);
  }
  if (!list.some((task) => task.current)) console.log('\nNo task is on the branch that is checked out. To continue one, switch to its branch flow/<task>.');
}

function clean(options) {
  const root = repoRoot();
  const config = readConfig(root);
  if (hasOrigin(root) && !git(['fetch', '-q', 'origin'], root, NETWORK).ok) console.log('Note: the fetch from "origin" failed. A merge that this clone does not know is not seen.');
  const list = tasks(root);
  const only = options._[0];
  if (only && !list.some((task) => task.slug === only)) fail(`no task has the name "${only}". See the names with "status".`);
  const forced = Boolean(options.force && only);
  const chosen = [];
  for (const task of list) {
    if (only && task.slug !== only) continue;
    const done = merged(root, task);
    if (done || forced) chosen.push({ ...task, done });
    else if (only) console.log(`${task.slug} is not merged. Add --force to remove it.`);
  }
  const home = chosen.find((task) => task.current)?.into || homeBranch(root);
  if (chosen.some((task) => task.current)) {
    // The branch that is checked out cannot be removed. The script goes back to the default branch first.
    const dirty = git(['status', '--porcelain'], root).out;
    if (dirty) fail(`the checkout has changes that are not in a commit:\n${dirty}\nThis script deletes no file. Put them in a commit or remove them, then run "clean" again.`);
    const moved = git(['checkout', '-q', home, '--'], root, { allowFail: true });
    if (!moved.ok) fail(`cannot switch to the branch ${home}:\n${moved.err}`);
  }
  if (currentBranch(root) === home && hasOrigin(root)) git(['merge', '-q', '--ff-only', `origin/${home}`], root, { allowFail: true });
  for (const task of chosen) {
    git(['branch', '-q', '-D', task.branch], root);
    fs.rmSync(path.join(gitDir(root), 'flow', task.slug), { recursive: true, force: true });
    console.log(`Removed ${task.slug}${task.done ? '' : ' (not merged)'}`);
    const { tickets } = config;
    if (task.done && tickets && task.ticket !== 'none') {
      console.log(`  JOB: set the ticket ${task.ticket} at ${tickets.target} (${tickets.backend}) to: ${tickets.states.done}. ${BY_HAND} The script cannot test this.`);
    }
  }
  if (chosen.length === 0 && !only) console.log('Nothing to remove. A task is removed after its branch is merged.');
}

// Test what the script needs, with no change of the repository. Each line says what was tested, and how.
function doctor() {
  const rows = [];
  const add = (ok, text) => rows.push({ ok, text });
  const major = Number(process.versions.node.split('.')[0]);
  add(major >= 22, `Node ${process.versions.node}${major >= 22 ? '' : ': Flow needs Node 22 or later'}`);
  const version = git(['--version'], process.cwd(), { allowFail: true });
  add(version.ok, version.ok ? version.out : 'git is not on the PATH');
  const top = git(['rev-parse', '--show-toplevel'], process.cwd(), { allowFail: true });
  add(top.ok, top.ok ? `git repository: ${top.out}` : 'this folder is not in a git repository');
  if (top.ok) {
    const root = top.out;
    const { config, problems } = loadConfig(root);
    if (problems.length) for (const problem of problems) add(false, `.flow.json: ${problem}`);
    else add(true, fs.existsSync(path.join(root, '.flow.json')) ? '.flow.json: the keys are good' : '.flow.json: none. Flow needs no setting.');
    const check = config.check ?? defaultCheck(root);
    add(true, check ? `check command: ${check} (not run now)` : 'check command: none. The review is then the only check.');
    add(hasIdentity(root), hasIdentity(root) ? 'git has an identity for a commit' : 'git has no identity for a commit. The user sets user.name and user.email in git. The script sets none.');
    if (!hasOrigin(root)) add(true, 'remote "origin": none. A ready task stays local.');
    else {
      const home = homeBranch(root);
      const known = git(['symbolic-ref', '-q', 'refs/remotes/origin/HEAD'], root, { allowFail: true }).ok;
      add(true, `remote "origin": yes. A task starts from ${homeRef(root, home)}.${known ? '' : ' This clone does not know the default branch of "origin" yet: "start" asks for it.'}`);
      // A dry run reaches the remote with the rights of this session, and it sends nothing.
      if (verify(root, 'HEAD').ok) {
        const push = git(['push', '--dry-run', 'origin', `HEAD:refs/heads/flow/doctor-${process.pid}`], root, NETWORK);
        add(push.ok, push.ok ? 'a push to "origin" can start (a dry run: nothing was sent)' : `a push to "origin" failed in a dry run: ${push.err.split('\n')[0]}. The user gives this session the right to push, or the user pushes each ready branch in a terminal.`);
      }
    }
    for (const key of ['tickets', 'host']) {
      const binding = config[key];
      const none = key === 'tickets' ? 'the task file is the ticket' : 'the user opens each pull request';
      add(true, binding ? `${key}: ${binding.backend}, at ${binding.target}` : `${key}: no binding. Then ${none}.`);
    }
    const memory = config.memory ?? { backend: 'files', target: 'wiki' };
    const index = path.join(root, memory.target, 'index.md');
    if (memory.backend !== 'files') add(true, `memory: ${memory.backend}, at ${memory.target}`);
    else add(true, fs.existsSync(index) ? `memory: the folder ${memory.target}` : `memory: none. To start one, add the file ${memory.target}/index.md with one heading.`);
    // A sandbox can keep the Git directory read-only. Then the script cannot make a commit.
    const probe = path.join(gitDir(root), `flow-doctor-${process.pid}`);
    try {
      fs.writeFileSync(probe, '');
      fs.rmSync(probe);
      add(true, 'the Git directory can be written');
    } catch (error) {
      add(false, `the Git directory cannot be written (${error.code}). The script makes each commit, so it must write there. The user gives this session that right, or the user runs each command of the script in a terminal.`);
    }
  }
  for (const row of rows) console.log(`${row.ok ? 'ok     ' : 'PROBLEM'}  ${row.text}`);
  if (rows.some((row) => !row.ok)) process.exit(1);
}

// The options that each command takes. An option that is not here is an error: a typing mistake must not
// start a task with a default.
export const COMMANDS = { start: ['design', 'ticket'], next: [], approve: [], status: [], clean: ['force'], doctor: [] };
const FLAGS = ['design', 'force'];

export function parseArgs(argv, allowed) {
  const options = { _: [] };
  let text = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    // After "--", and with a space in it, an argument is task text, also when it starts with "-".
    if (text || !arg.startsWith('-') || /\s/.test(arg)) options._.push(arg);
    else if (arg === '--') text = true;
    else if (arg === '-h' || arg === '--help') options.help = true;
    else if (!arg.startsWith('--') || !allowed.includes(arg.slice(2))) {
      const list = allowed.length ? `It takes: ${allowed.map((name) => `--${name}`).join(', ')}` : 'It takes no option';
      throw new Error(`unknown option "${arg}". ${list}.`);
    } else if (FLAGS.includes(arg.slice(2))) options[arg.slice(2)] = true;
    else {
      if (i + 1 >= argv.length) throw new Error(`the option "${arg}" needs a value.`);
      options[arg.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return options;
}

const HELP = `flow: one task = one branch = one pull request

  start "<ask>" [--design] [--ticket <id>]   make the branch and the task file of a new task
  next                                       do the fixed work of the step, then print the next job
  approve                                    the user approved the design
  status                                     the tasks and their states
  clean [<task> --force]                     remove the branches of merged tasks, or one task that the user gives up
  doctor                                     test the settings and the rights that the script needs
  --version                                  the version of flow and of Node

An agent runs "start", then it repeats: do the job that the script printed, then run "next".
The repeat ends at the state "ready", and at each line that starts with WAIT: then only the user can act.
"clean <task> --force" is for the user: it removes the branch of a task that is not merged, with its work.
The task is the one of the branch that is checked out. The file .flow.json can set: ${KEYS.join(', ')}.
Exit codes: 0 done, or the task waits for the user, 1 an error or a failed push, 2 the step is not done, or the task is blocked.`;

// A file that cannot be read or written is one sentence for the agent, not a trace of the program.
function run(command, options) {
  try {
    ({ start, next, approve, status, clean, doctor })[command](options);
  } catch (error) {
    if (!error?.code || !error?.path) throw error;
    fail(`cannot read or write ${error.path} (${error.code}). The script keeps its state in the task file and in the Git directory. The user gives this session the right to write there, or the user runs this command in a terminal.`);
  }
}

if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === '--version') console.log(`flow ${VERSION} (node ${process.version})`);
  else if (command === undefined || ['help', '-h', '--help'].includes(command)) console.log(HELP);
  else if (!Object.hasOwn(COMMANDS, command)) fail(`unknown command "${command}". The commands are: ${Object.keys(COMMANDS).join(', ')}.`);
  else {
    let options;
    try {
      options = parseArgs(rest, COMMANDS[command]);
    } catch (error) {
      fail(`${command}: ${error.message}`);
    }
    if (options.help) console.log(HELP);
    else if (command !== 'start' && command !== 'clean' && options._.length) fail(`"${command}" takes no text.`);
    else run(command, options);
  }
}
