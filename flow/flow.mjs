#!/usr/bin/env node
// flow: one task = one branch = one pull request.
//
//   flow start "<what you want>"    small work: an agent builds it, the check runs, a second agent reviews it
//   flow design "<what you want>"   large work: you and an agent write the design, a fresh agent tests it
//   flow build <task>               you approve the design, and the same steps as start run
//   flow map                        old code base, first time: write its map into the wiki
//   flow status                     the tasks and their states
//   flow clean                      remove the worktrees of merged tasks
//
// The files are the elephant: the task file and the wiki remember. Each agent is a goldfish: it starts fresh
// and knows only what the files say. The driver holds the order of the steps, the caps, and each git command.
// The merge of the pull request is the last human gate. See docs/flow.md.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The same value as "version" in package.json. It is here because the tool is this one file.
export const VERSION = '0.0.1';

// How to start each harness. `run` is one headless run, `chat` is a session with the user. `{prompt}` is the
// place of the prompt. Only a harness that was run with this tool is here. Each other harness is a setting.
export const HARNESSES = {
  claude: { run: ['claude', '-p', '{prompt}', '--permission-mode', 'auto'], chat: ['claude', '{prompt}'] },
  pi: { run: ['pi', '-p', '--approve', '{prompt}'], chat: ['pi', '--approve', '{prompt}'] },
};

// The files that a person reads first in a diff: tests, the settings of the build and of the check, CI and
// hooks, the instructions of the agents, and lockfiles. The list is by file name, so it is not complete.
const LOOK_FIRST = [
  /(^|\/)(tests?|__tests__|specs?|e2e|cypress|__snapshots__|testdata)\//i,
  /[._-](test|spec)s?\.[^/]+$/i,
  /(^|\/)(test_[^/]+|conftest\.py)$/i,
  /Tests?\.[a-z]+$/,
  /(^|\/)\.(github|gitlab|forgejo|gitea|circleci|buildkite|husky)\//,
  /(^|\/)(\.gitlab-ci\.yml|\.travis\.yml|azure-pipelines\.yml|Jenkinsfile|\.pre-commit-config\.yaml)$/,
  /(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$/,
  /(^|\/)\.(claude|pi|codex|opencode|cursor|agents)\//,
  /(^|\/)(\.flow\.json|\.mcp\.json|\.cursorrules|opencode\.json)$/,
  /(^|\/)(package\.json|tsconfig[^/]*\.json|pyproject\.toml|setup\.cfg|Cargo\.toml|go\.mod|pom\.xml|build\.gradle(\.kts)?|Gemfile|Makefile|Justfile|flake\.nix)$/,
  /(^|\/)\.?(eslint|prettier|biome|jest|vitest|playwright|mocha|pytest|tox|mypy|ruff)(rc)?(\.[^/]*)?$/i,
  /(^|\/)([^/]*\.lockb?|[^/]*-lock\.(json|yaml)|[^/]*\.lock\.(json|hcl)|go\.sum|npm-shrinkwrap\.json|gradle\.lockfile|Package\.resolved)$/,
];

const SECTIONS = ['Ask', 'Plan', 'Done when', 'Goldfish', 'Summary', 'Review', 'Result'];

const mapAsk = (wiki) => `Map this code base for later agents. Change no code.
For each top-level folder that holds code, at most 12 folders, write the page ${wiki}/map/<folder>.md with at most 40 lines: what the folder does, its main files, how it connects to the other folders, and how to test it.
Write each fact from the code that you read. Write "not verified" where you are not sure. Do not guess.
Create ${wiki}/index.md when it does not exist, and add one line for each page.`;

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

// The run record: one JSON line for each agent run, each check run, and each end of a task. It is in the Git
// directory, next to the log folders, and "flow clean" keeps it.
function record(logDir, entry) {
  const line = { time: new Date().toISOString(), version: VERSION, task: path.basename(logDir), ...entry };
  fs.appendFileSync(path.join(path.dirname(logDir), 'runs.jsonl'), `${JSON.stringify(line)}\n`);
}

// The program of a harness must be on the PATH before a task gets its branch.
// A command with a folder in it is a path: a relative one is a file of the repository.
function needProgram(name, config, root) {
  const [command] = harnessArgv(name, '', config);
  const places = command.includes(path.sep) ? [root] : (process.env.PATH ?? '').split(path.delimiter);
  const found = places.some((place) => {
    try {
      fs.accessSync(path.resolve(place, command), fs.constants.X_OK);
      return fs.statSync(path.resolve(place, command)).isFile();
    } catch {
      return false;
    }
  });
  if (!found) fail(`the harness "${name}" needs the program "${command}", and it is not ${command.includes(path.sep) ? 'there' : 'on the PATH'}. Install it, or set "harnesses" in .flow.json.`);
}

function git(args, cwd, { allowFail = false } = {}) {
  const result = spawnSync('git', args, { cwd, env: cleanEnv(), encoding: 'utf8' });
  if (result.status !== 0 && !allowFail) {
    fail(`git ${args.join(' ')} failed in ${cwd}:\n${(result.stderr || result.stdout).trim()}`);
  }
  return { ok: result.status === 0, out: (result.stdout || '').trim(), raw: result.stdout || '', err: (result.stderr || '').trim() };
}

function commonDir(cwd) {
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd, { allowFail: true });
  if (!common.ok) fail('this folder is not in a git repository');
  return common.out;
}

// The main checkout, also when the command runs in a worktree of it.
function mainRoot(cwd) {
  return path.dirname(commonDir(cwd));
}

function readConfig(root) {
  const file = path.join(root, '.flow.json');
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return fail(`.flow.json is not valid JSON: ${error.message}`);
  }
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

// The branch that a task starts from and merges into: the default branch of origin, else a local one.
function baseRef(root) {
  const head = git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], root, { allowFail: true });
  if (head.ok) return head.out;
  for (const ref of ['origin/main', 'origin/master', 'main', 'master']) {
    if (git(['rev-parse', '--verify', '--quiet', ref], root, { allowFail: true }).ok) return ref;
  }
  const current = git(['symbolic-ref', '--short', 'HEAD'], root, { allowFail: true });
  return current.ok ? current.out : 'HEAD';
}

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
function sectionRange(lines, name) {
  const start = lines.indexOf(`## ${name}`);
  if (start < 0) return null;
  const headings = new Set(SECTIONS.map((section) => `## ${section}`));
  let end = start + 1;
  while (end < lines.length && !headings.has(lines[end])) end += 1;
  return [start, end];
}

export function getSection(text, name) {
  const lines = text.split('\n');
  const range = sectionRange(lines, name);
  return range ? lines.slice(range[0] + 1, range[1]).join('\n').trim() : '';
}

export function setSection(text, name, body) {
  const lines = text.trimEnd().split('\n');
  const range = sectionRange(lines, name);
  if (!range) return `${lines.join('\n')}\n\n## ${name}\n\n${body.trim()}\n`;
  const filled = body.trim() ? ['', body.trim()] : [];
  const tail = range[1] < lines.length ? [''] : [];
  lines.splice(range[0] + 1, range[1] - range[0] - 1, ...filled, ...tail);
  return `${lines.join('\n')}\n`;
}

function setState(file, state) {
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^- State: .*$/m, `- State: ${state}`));
}

function getField(text, name) {
  const match = text.match(new RegExp(`^- ${name}: (.*)$`, 'm'));
  return match ? match[1].trim() : '';
}

function setField(file, name, value) {
  const line = new RegExp('^- ' + name + ': .*', 'm');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(line, () => `- ${name}: ${value}`));
}

function hasSection(text, name) {
  return text.split('\n').includes(`## ${name}`);
}

function countItems(text) {
  return (text.match(/^(?:[-*]|\d+\.)\s+/gm) ?? []).length;
}

function taskText({ ask, state, branch, base, writer, reviewer, check }) {
  // A line of the ask that looks like a section heading must not end a section.
  const safeAsk = ask.trim().replace(/^## /gm, '\\## ');
  return `# ${titleOf(ask)}

- State: ${state}
- Branch: ${branch}
- Base: ${base}
- Writer: ${writer}
- Reviewer: ${reviewer}
- Check: ${check || 'none'}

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

function prompts({ taskFile, check, base, wiki }) {
  const checkLine = check
    ? `Run the check command \`${check}\`. Correct the work until the command passes.`
    : 'No check command exists. Run what you can to show that the work is correct.';
  const rules = 'Rules: change files only in this folder. Do not run git commit and do not run git push: a driver program does that.';
  const blocked = 'write the reason in "Summary", with the first word BLOCKED, and stop.';
  // "The check" is more than its command. A flat ban on test changes makes results worse, so a wrong test can
  // be corrected in the open.
  const keepCheck = 'Do not weaken the check to make it pass. The check is the tests, the settings of the tests, of the linter, and of the types, and the check command. If a test is wrong, correct the test and say why in "Summary".';
  // The wiki is the memory between tasks. A lesson reaches it only through the pull request, so the user curates it.
  const readWiki = wiki
    ? `\nFirst read ${wiki}/index.md and each page of ${wiki} that matches the task. A page can be out of date: check the file that it names before you rely on it.`
    : '';
  const lesson = wiki
    ? `\nLast, when this task taught you a fact that a later task needs (a gotcha with its cause, or a decision with its reason), record it in ${wiki}: change or add at most 1 page, in the format of the pages that exist, name the file that the lesson is about, and add its line to ${wiki}/index.md. A correction or a removal of a page that is false is also a lesson. When there is no such fact, change nothing in ${wiki}.`
    : '';
  const noCode = `Rules: change only the file ${taskFile}. Do not write code. Do not run git commit.`;
  return {
    writer: `You do one task in this folder, which is a git worktree. Read the file ${taskFile}.${readWiki}
When the Ask can be read in 2 ways that lead to different code, and the code does not decide it, write your questions in "Summary", with the first word BLOCKED, and stop.
1. Write the section "Plan" of that file: at most 10 lines. Write each assumption that you make about the Ask as one line "Assumption: <text>".
2. Write the section "Done when": the checks that show the task is done.
3. Do the work. Keep the change as small as the task permits.
4. ${checkLine}
5. Write the section "Summary": at most 5 lines on what changed and why.${lesson}
${rules}
${keepCheck}
If you cannot do the task, or the check cannot pass with honest work, ${blocked}`,
    builder: `You do one task in this folder, which is a git worktree. Read the file ${taskFile}.${readWiki}
The user approved the sections "Plan" and "Done when". Follow the plan exactly. Do not change these 2 sections.
1. Do the work that the plan names, file by file.
2. ${checkLine}
3. Write the section "Summary": at most 5 lines on what changed and why.${lesson}
${rules}
${keepCheck}
If the plan cannot work, or the check cannot pass with honest work, do not change the plan: ${blocked}`,
    fix: (output) => `You do one task in this folder, which is a git worktree. Read the file ${taskFile}.
The check command \`${check}\` failed after the work. This is the end of its output:

${output}

Correct the work until the check passes. Update "Summary" in ${taskFile} when it is not correct any more.
${rules}
${keepCheck}
If the check cannot pass with honest work, ${blocked}`,
    reviewer: `You review one change. A different agent wrote it, and you see it for the first time.
1. Read the file ${taskFile}: the sections "Ask", "Plan", and "Done when".
2. Read the change: run \`git diff ${base}...HEAD\`.
3. Look for defects of behavior: wrong behavior, a part of the Ask or of the Plan that is missing, a test that is missing or wrong, and a risk for the person who merges. Do not report style, naming, or wording.
4. Do not trust the section "Summary" or a code comment: compare each claim with the diff. A test that was removed, skipped, or loosened with no need in the Ask is a defect. Check each line "Assumption:" of the Plan against the Ask.
5. Write each defect as one list item that starts with "- " in the section "Review" of ${taskFile}, with the file and the line. Write only what you can show in the code. Put the most serious first, and write at most 5.
6. When you find no defect, write "No findings." in that section.
Rules: change only the section "Review" of ${taskFile}. Change no other file. Do not correct a defect. Do not run git commit.`,
    resolve: `You do one task in this folder, which is a git worktree. Read the file ${taskFile}. A reviewer wrote findings in the section "Review".
For each finding: correct the code, or reject the finding with one reason.
Under each finding, add one line: "Fixed: <what you did>" or "Rejected: <reason>".
${checkLine}
${rules}
${keepCheck}
If the check cannot pass with honest work, ${blocked}`,
    // The elephant: a session with the user that holds the context and writes the design. It writes no code.
    elephant: `You and the user design one change together. Read the file ${taskFile}: the section "Ask" is what the user wants.${readWiki}
Read the code that the Ask touches. For a new project there is none.
1. Interview the user. Ask one question at a time, until you know the problem and its limits.
2. Challenge the idea. Say where it is weak, and name a simpler way when you see one. Do not agree to be polite.
3. Propose the design yourself, in prose. Change it with the user until the user agrees.
4. Then write the section "Plan" of ${taskFile}, one part at a time, with these 4 bold labels: **Problem**, **Technical plan**, **Alternatives** (what you rejected, and why), and **Files** (each file to add or change, with the reason).
5. Write the section "Done when": the checks that show the work is done. Prefer a command that a program can run.
6. Tell the user to end this session. A program then gives the design to a fresh reader with no memory of this talk.
${noCode}`,
    elephantAgain: `You and the user continue the design of one change. Read the file ${taskFile}.${readWiki}
A fresh reader with no memory of the first talk wrote the section "Goldfish": what it understood, its questions, and its critic findings.
1. Go through each question and each finding with the user, one at a time.
2. Put each answer into the section "Plan" or "Done when", so that the next fresh reader does not ask again. Reject a finding with one reason, in the part **Alternatives**.
3. Tell the user to end this session when each item has an answer.
${noCode}`,
    // The goldfish: a fresh reader with no memory. What it cannot learn from the document is missing from the document.
    goldfish: `You are a new reader. You have no memory of how this design was made. Read only the file ${taskFile} (the sections "Ask", "Plan", and "Done when") and the files that it names.
Write the section "Goldfish" of ${taskFile} with these 3 parts:
**Explain:** at most 5 lines on what will be built, from the document alone.
**Questions:** each question that an implementer must have an answer to and that the document does not answer, as list items that start with "- ". Write "None." when there is none.
**Critic:** as an expert technical reviewer, each defect of the design (a wrong assumption, a missing case, a simpler way, a risk), the most important first, at most 7 list items that start with "- ". Write "None." when there is none.
Rules: change only the section "Goldfish" of ${taskFile}. Change no other file. Do not write code. Do not run git commit.`,
  };
}

function harnessArgv(name, prompt, config, form = 'run') {
  const entry = config.harnesses?.[name] ?? HARNESSES[name];
  if (!entry) fail(`unknown harness "${name}". Known: ${Object.keys({ ...HARNESSES, ...config.harnesses }).join(', ')}`);
  // A list is the command for both forms. An object can have `run` and `chat`.
  const template = Array.isArray(entry) ? entry : entry[form] ?? entry.run ?? entry.chat;
  if (!Array.isArray(template)) fail(`the harness "${name}" in .flow.json must be a list, or an object with the lists "run" and "chat"`);
  // A function as the replacement keeps each "$" of the prompt as it is.
  return template.map((part) => part.replace('{prompt}', () => prompt));
}

function runAgent({ role, harness, prompt, cwd, logDir, minutes, config }) {
  const [command, ...args] = harnessArgv(harness, prompt, config);
  const log = path.join(logDir, `${role}.log`);
  const fd = fs.openSync(log, 'a');
  const before = fs.fstatSync(fd).size;
  console.log(`  ${role} (${harness}) works. Log: ${log}`);
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd,
    env: cleanEnv(),
    stdio: ['ignore', fd, fd],
    timeout: minutes * 60 * 1000,
    killSignal: 'SIGTERM',
  });
  fs.closeSync(fd);
  const seconds = Math.round((Date.now() - started) / 1000);
  const timedOut = result.error?.code === 'ETIMEDOUT';
  record(logDir, { role, harness, exit: result.status, timedOut, seconds });
  let why = '';
  if (timedOut) why = `${role} did not finish in ${minutes} minutes`;
  else if (result.error) why = `${role} did not start: ${result.error.message}`;
  else if (result.status !== 0) why = `${role} ended with exit code ${result.status}`;
  if (why) {
    // The end of the log is often the whole answer: a login that ended, a rate limit, a wrong option.
    const end = fs.readFileSync(log).subarray(before).toString('utf8').trim().split('\n').slice(-15).join('\n    ');
    console.log(`  ${why}. The end of its log:\n    ${end || '(the log is empty)'}`);
    return { ok: false, why, log };
  }
  console.log(`  ${role} is done (${seconds} s).`);
  return { ok: true, log };
}

// A session with the user, in this terminal. It ends when the user ends it.
function runChat({ harness, prompt, cwd, config }) {
  const [command, ...args] = harnessArgv(harness, prompt, config, 'chat');
  const result = spawnSync(command, args, { cwd, env: cleanEnv(), stdio: 'inherit' });
  return result.error ? `the session did not start: ${result.error.message}` : '';
}

// All work is in a commit before this runs, so the driver can remove what the check wrote.
function runCheck(check, cwd, logDir) {
  if (!check) return { ran: false, ok: true, tail: 'No check command.' };
  const log = path.join(logDir, 'check.log');
  const fd = fs.openSync(log, 'w');
  const started = Date.now();
  const result = spawnSync(check, { cwd, env: cleanEnv(), shell: true, stdio: ['ignore', fd, fd], timeout: 30 * 60 * 1000 });
  fs.closeSync(fd);
  git(['reset', '-q', '--hard'], cwd);
  git(['clean', '-qfd'], cwd);
  const lines = fs.readFileSync(log, 'utf8').trim().split('\n').slice(-25);
  const timedOut = result.error?.code === 'ETIMEDOUT';
  if (timedOut) lines.push('The check did not finish in 30 minutes.');
  else if (result.error) lines.push(`The check did not start: ${result.error.message}`);
  const ok = result.status === 0 && !result.error;
  record(logDir, { role: 'check', exit: result.status, timedOut, seconds: Math.round((Date.now() - started) / 1000), ok });
  return { ran: true, ok, tail: lines.join('\n') };
}

// The setup command of .flow.json: it gives a new worktree what git does not hold, for example the packages
// and a local settings file. FLOW_ROOT is the main checkout. The driver commits each file that git does not
// ignore, so a setup can write only ignored files.
function runSetup(task) {
  const { setup } = task.config;
  if (!setup) return;
  const log = path.join(task.logDir, 'setup.log');
  const fd = fs.openSync(log, 'w');
  console.log(`  Setup: ${setup}`);
  const result = spawnSync(setup, { cwd: task.tree, env: { ...cleanEnv(), FLOW_ROOT: task.root }, shell: true, stdio: ['ignore', fd, fd], timeout: 30 * 60 * 1000 });
  fs.closeSync(fd);
  record(task.logDir, { role: 'setup', exit: result.status, ok: result.status === 0 && !result.error });
  const stray = git(['status', '--porcelain'], task.tree).out;
  git(['reset', '-q', '--hard'], task.tree);
  git(['clean', '-qfd'], task.tree);
  if (result.status !== 0 || result.error) {
    const end = fs.readFileSync(log, 'utf8').trim().split('\n').slice(-15).join('\n');
    stopper(task)('failed', `the setup command \`${setup}\` failed:\n\n${end || result.error?.message || ''}`);
  }
  if (stray) stopper(task)('failed', `the setup command wrote files that git does not ignore, and the driver removed them:\n\n${stray}\n\nAdd them to .gitignore, or change "setup" in .flow.json.`);
}

function commitAll(cwd, message) {
  git(['add', '-A'], cwd);
  if (git(['diff', '--cached', '--quiet'], cwd, { allowFail: true }).ok) return false;
  git(['commit', '-q', '-m', message], cwd);
  return true;
}

// An agent that only reads (a reviewer, a goldfish, a design session) can change only the named sections of the
// task file. The driver puts the worktree back to the commit before the run, also when the agent made a commit.
function keepSections(cwd, relFile, head, before, names) {
  const file = path.join(cwd, relFile);
  const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const dirty = git(['status', '--porcelain'], cwd).raw.split('\n').filter(Boolean).map((line) => line.slice(3));
  const other = dirty.filter((name) => name !== relFile).length + (git(['rev-parse', 'HEAD'], cwd).out === head ? 0 : 1);
  git(['reset', '-q', '--hard', head], cwd);
  git(['clean', '-qfd'], cwd);
  let text = before;
  let lost = 0;
  for (const name of names) {
    // A heading that is gone (a removed file, changed line ends) is not an empty section: keep the old text.
    if (hasSection(now, name)) text = setSection(text, name, getSection(now, name));
    else lost += 1;
  }
  fs.writeFileSync(file, text);
  return other + lost;
}

function pullRequestUrl(root, branch) {
  const url = git(['remote', 'get-url', 'origin'], root, { allowFail: true });
  if (!url.ok) return '';
  const match = url.out.match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
  return match ? `https://github.com/${match[1]}/${match[2]}/pull/new/${branch}` : '';
}

// The options that each command takes. An option that is not here is an error: a typing mistake must not
// start a run with a default.
const WORK_OPTIONS = ['harness', 'reviewer', 'check', 'minutes', 'no-push'];
const COMMANDS = { start: WORK_OPTIONS, design: WORK_OPTIONS, build: WORK_OPTIONS, map: WORK_OPTIONS, status: [], clean: ['force'] };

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
    } else if (arg === '--no-push') options.noPush = true;
    else if (arg === '--force') options.force = true;
    else {
      if (i + 1 >= argv.length) throw new Error(`the option "${arg}" needs a value.`);
      options[arg.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return options;
}

// All that a step needs to know about one task.
function context(root, slug, values) {
  const config = readConfig(root);
  const dir = config.dir ?? 'tasks';
  const tree = path.join(`${root}.worktrees`, slug);
  const relFile = path.join(dir, `${slug}.md`);
  const logDir = path.join(commonDir(root), 'flow', slug);
  fs.mkdirSync(logDir, { recursive: true });
  const wikiDir = config.wiki ?? 'wiki';
  const { minutes: wanted, ...rest } = values;
  const minutes = Number(wanted ?? config.minutes ?? 30);
  if (!(minutes > 0)) fail('the time limit (--minutes) must be a number above 0');
  return {
    root,
    config,
    slug,
    tree,
    relFile,
    logDir,
    minutes,
    branch: `flow/${slug}`,
    taskFile: path.join(tree, relFile),
    pidFile: path.join(logDir, 'pid'),
    wikiDir,
    hasWiki: () => (fs.existsSync(path.join(tree, wikiDir, 'index.md')) ? wikiDir : ''),
    ...rest,
  };
}

// Make the branch, the worktree, and the task file of a new task.
function create(options, state) {
  const ask = options._.join(' ').trim();
  if (!/[\p{L}\p{N}]/u.test(ask)) fail('give the task in quotes: "<what you want>"');
  const root = mainRoot(process.cwd());
  const config = readConfig(root);
  const writer = options.harness ?? config.harness ?? 'claude';
  const reviewer = options.reviewer ?? config.reviewer ?? writer;
  const check = options.check ?? config.check ?? defaultCheck(root);
  needProgram(writer, config, root);
  needProgram(reviewer, config, root);

  const hasOrigin = git(['remote', 'get-url', 'origin'], root, { allowFail: true }).ok;
  if (hasOrigin) git(['fetch', '-q', 'origin'], root, { allowFail: true });
  const resolveBase = () => git(['rev-parse', '--verify', '--quiet', `${baseRef(root)}^{commit}`], root, { allowFail: true });
  if (!resolveBase().ok) {
    // A new project has no commit yet, and a worktree needs one. `--only` with no path keeps the staged files
    // of the user out of this commit.
    git(['commit', '-q', '--allow-empty', '--only', '-m', 'Start'], root);
    if (git(['status', '--porcelain'], root).out) {
      console.log('  Note: this new repository has files that are not in a commit. A task starts from the last commit, so it does not see them.');
    }
  } else if (git(['status', '--porcelain'], root).out || git(['rev-list', '--count', `${baseRef(root)}..HEAD`], root, { allowFail: true }).out !== '0') {
    console.log(`  Note: the task starts from ${baseRef(root)}. Your local commits and changes that are not there are not in the task.`);
  }
  const base = resolveBase().out;
  if (!base) fail('the repository has no commit to start from');
  if (!check) console.log('  Note: no check command. The review is the only check. Give one with: --check "<command>"');

  const dir = config.dir ?? 'tasks';
  const taken = (name) =>
    git(['rev-parse', '--verify', '--quiet', `refs/heads/flow/${name}`], root, { allowFail: true }).ok ||
    git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/flow/${name}`], root, { allowFail: true }).ok ||
    git(['cat-file', '-e', `${base}:${dir}/${name}.md`], root, { allowFail: true }).ok ||
    fs.existsSync(path.join(`${root}.worktrees`, name));
  let slug = slugify(ask);
  for (let n = 2; taken(slug); n += 1) slug = `${slugify(ask)}-${n}`;

  const task = context(root, slug, { ask, base, writer, reviewer, check, minutes: options.minutes });
  // No upstream: the push names the task branch, so no git setting can send it to the base branch.
  git(['worktree', 'add', '-q', '--no-track', '-b', task.branch, task.tree, base], root);
  fs.mkdirSync(path.dirname(task.taskFile), { recursive: true });
  fs.writeFileSync(task.taskFile, taskText({ ask, state, branch: task.branch, base, writer, reviewer, check }));
  fs.writeFileSync(task.pidFile, String(process.pid));
  // The first commit puts the branch ahead of the base, so a new task never looks merged.
  commitAll(task.tree, `${slug}: start`);
  console.log(`Task ${slug}\n  Worktree: ${task.tree}`);
  runSetup(task);
  return task;
}

// Read a task that exists, by its name.
function open(options, states) {
  const root = mainRoot(process.cwd());
  // The name must be one of the tasks: a path such as "../x" is not a task.
  const found = tasks(root).find((item) => item.slug === options._[0]);
  if (!found) return null;
  const { slug } = found;
  if (driverAlive(root, slug)) fail(`a driver of ${slug} runs now. Wait for it, or see: flow status`);
  const config = readConfig(root);
  for (const name of [options.harness, options.reviewer]) if (name) needProgram(name, config, root);

  const relFile = path.join(config.dir ?? 'tasks', `${slug}.md`);
  const file = path.join(found.tree, relFile);
  // Between 2 steps, a person or a session that ended early can change only the design sections.
  if (git(['status', '--porcelain'], found.tree).out) {
    const head = git(['rev-parse', 'HEAD'], found.tree).out;
    keepSections(found.tree, relFile, head, git(['show', `HEAD:${relFile}`], found.tree).raw, ['Plan', 'Done when']);
  }
  const state = getField(fs.readFileSync(file, 'utf8'), 'State');
  if (!states.includes(state)) fail(`${slug} has the state "${state}". This command needs one of: ${states.join(', ')}.`);

  // An option of this command stays with the task for the next step.
  if (options.harness) setField(file, 'Writer', options.harness);
  if (options.reviewer) setField(file, 'Reviewer', options.reviewer);
  if (options.check !== undefined) setField(file, 'Check', options.check || 'none');
  const text = fs.readFileSync(file, 'utf8');
  for (const name of ['Writer', 'Reviewer']) needProgram(getField(text, name), config, root);
  const check = getField(text, 'Check');
  const task = context(root, slug, {
    ask: getSection(text, 'Ask'),
    base: getField(text, 'Base'),
    writer: getField(text, 'Writer'),
    reviewer: getField(text, 'Reviewer'),
    check: check === 'none' ? '' : check,
    minutes: options.minutes,
  });
  fs.writeFileSync(task.pidFile, String(process.pid));
  return task;
}

function stopper(task) {
  return (state, why) => {
    setState(task.taskFile, state);
    fs.writeFileSync(task.taskFile, setSection(fs.readFileSync(task.taskFile, 'utf8'), 'Result', `${state.toUpperCase()}: ${why}`));
    commitAll(task.tree, `${task.slug}: ${state}`);
    fs.rmSync(task.pidFile, { force: true });
    record(task.logDir, { state });
    console.log(`\n${state.toUpperCase()}  ${task.slug}\n  ${why}\n  Nothing was pushed. Read ${task.taskFile}`);
    process.exit(2);
  };
}

// Build, check, review, hand over. `approved` says that the user approved the plan of a design.
function build(task, options, approved) {
  const { root, config, slug, tree, relFile, taskFile, logDir, minutes, branch, base, check, writer, reviewer } = task;
  const wiki = task.hasWiki();
  const text = prompts({ taskFile: relFile, check, base, wiki });
  const title = titleOf(task.ask);
  const stop = stopper(task);
  const agent = (role, harness, prompt) => {
    const run = runAgent({ role, harness, prompt, cwd: tree, logDir, minutes, config });
    if (!fs.existsSync(taskFile)) fail(`the ${role} removed the task file ${taskFile}`);
    if (!run.ok) stop('failed', `${run.why}. Log: ${run.log}`);
  };
  const summaryBlocked = () => /^BLOCKED/m.test(getSection(fs.readFileSync(taskFile, 'utf8'), 'Summary'));
  const checkOrStop = (when) => {
    const result = runCheck(check, tree, logDir);
    if (!result.ok) stop('failed', `the check \`${check}\` fails ${when}:\n\n${result.tail}`);
    return result;
  };

  // 1. Build.
  setState(taskFile, 'building');
  const approvedText = approved ? fs.readFileSync(taskFile, 'utf8') : '';
  agent('writer', writer, approved ? text.builder : text.writer);
  if (approved) {
    // The user approved these 2 sections. The builder cannot change them.
    let now = fs.readFileSync(taskFile, 'utf8');
    for (const name of ['Plan', 'Done when']) now = setSection(now, name, getSection(approvedText, name));
    fs.writeFileSync(taskFile, now);
  }
  if (summaryBlocked()) stop('blocked', 'the writer cannot do the task. The section "Summary" has the reason.');
  commitAll(tree, title);
  const changed = git(['diff', '--name-only', `${base}...HEAD`], tree).out.split('\n').filter((name) => name && name !== relFile);
  if (changed.length === 0) stop('failed', 'the writer changed no file.');

  // 2. Check. The driver runs it: the word of the writer is not the proof.
  let result = runCheck(check, tree, logDir);
  if (!result.ok) {
    console.log('  The check failed. The writer gets one more run.');
    agent('writer-fix', writer, text.fix(result.tail));
    if (summaryBlocked()) stop('blocked', 'the check cannot pass. The section "Summary" has the reason.');
    commitAll(tree, `${slug}: correct the work after the check`);
    result = checkOrStop('after the second run of the writer');
  }

  // 3. Review, by a second agent with no memory of the work.
  setState(taskFile, 'reviewing');
  const before = fs.readFileSync(taskFile, 'utf8');
  const head = git(['rev-parse', 'HEAD'], tree).out;
  const reviewRun = runAgent({ role: 'reviewer', harness: reviewer, prompt: text.reviewer, cwd: tree, logDir, minutes, config });
  const undone = keepSections(tree, relFile, head, before, ['Review']);
  if (undone) console.log(`  The reviewer changed ${undone} other thing(s). The driver put them back.`);
  if (!reviewRun.ok) stop('failed', `${reviewRun.why}. Log: ${reviewRun.log}`);
  const review = getSection(fs.readFileSync(taskFile, 'utf8'), 'Review');
  const findings = countItems(review);
  if (findings === 0 && !/no findings/i.test(review)) {
    stop('failed', 'the reviewer wrote no review: the section "Review" has no list item and no "No findings.".');
  }
  if (findings > 0) {
    commitAll(tree, `${slug}: review findings`);
    agent('writer-resolve', writer, text.resolve);
    if (summaryBlocked()) stop('blocked', 'the writer cannot answer the review. The section "Summary" has the reason.');
    commitAll(tree, `${slug}: answer the review`);
    const answers = (getSection(fs.readFileSync(taskFile, 'utf8'), 'Review').match(/\b(?:Fixed|Rejected):/g) ?? []).length;
    if (answers < findings) stop('failed', `the writer answered ${answers} of ${findings} finding(s) with "Fixed:" or "Rejected:".`);
    result = checkOrStop('after the review fixes');
  }

  // 4. Hand over: one page for the person who merges.
  const lines = [
    `- Check: ${result.ran ? `\`${check}\` passes (the driver ran it).` : 'no check command. The review is the only check.'}`,
    `- Review: ${findings} finding(s).${findings ? ' The section "Review" has each one with its answer.' : ''}`,
    `- Change: ${git(['diff', '--shortstat', `${base}...HEAD`], tree).out}`,
  ];
  if (approved) lines.unshift('- Design: the user approved the plan before the work. A fresh reader tested it (section "Goldfish").');
  // The driver writes this line from the diff, with no model: an agent cannot leave a file out of it.
  const checkWords = check.split(/\s+/);
  const look = git(['-c', 'core.quotePath=false', 'diff', '--name-status', `${base}...HEAD`], tree)
    .out.split('\n')
    .map((line) => line.split('\t'))
    .filter(([, ...names]) => names.some((name) => name !== relFile && (checkWords.includes(name) || LOOK_FIRST.some((pattern) => pattern.test(name)))))
    .map(([kind, ...names]) => `${names.join(' -> ')}${kind === 'D' ? ' (deleted)' : ''}`);
  if (look.length) lines.push(`- Look first: ${look.join(', ')}`);
  // Read it again: a task such as "flow map" can make the wiki.
  if (task.hasWiki()) {
    const pages = git(['diff', '--name-only', `${base}...HEAD`, '--', task.wikiDir], tree).out.split('\n').filter(Boolean);
    lines.push(`- Wiki: ${pages.length ? pages.join(', ') : 'no new lesson'}`);
  }
  setState(taskFile, 'ready');
  fs.writeFileSync(taskFile, setSection(fs.readFileSync(taskFile, 'utf8'), 'Result', lines.join('\n')));
  commitAll(tree, `${slug}: ready`);
  fs.rmSync(task.pidFile, { force: true });
  record(logDir, { state: 'ready' });

  const body = `${getSection(fs.readFileSync(taskFile, 'utf8'), 'Summary')}\n\n${lines.join('\n')}\n\nTask file: ${relFile}`;
  const handover = `  Title: ${title}\n  Body:\n\n${body}\n`;
  console.log(`\nREADY  ${slug}`);
  const hasOrigin = git(['remote', 'get-url', 'origin'], root, { allowFail: true }).ok;
  if (!hasOrigin || options.noPush) {
    console.log(`  Not pushed. The branch is ${branch}.\n${handover}`);
    return;
  }
  // The push runs in the main checkout, where a relative remote path is correct. It names the task branch on both sides.
  const push = git(['push', '-q', 'origin', `refs/heads/${branch}:refs/heads/${branch}`], root, { allowFail: true });
  if (!push.ok) {
    console.log(`  The push failed: ${push.err.split('\n').pop()}\n  Run it yourself in ${root}:\n  git push origin ${branch}:${branch}\n${handover}`);
    process.exit(1);
  }
  const url = pullRequestUrl(root, branch);
  console.log(url ? `  Open:  ${url}` : `  Pushed the branch ${branch}. Open a pull request for it.`);
  console.log(`${handover}\nRead the diff, then merge. After the merge, run: flow clean`);
}

// Feed the elephant, then test it against the goldfish.
function design(options) {
  const again = open(options, ['designing', 'designed']);
  const task = again ?? create(options, 'designing');
  const { config, slug, tree, relFile, taskFile, logDir, minutes } = task;
  const text = prompts({ taskFile: relFile, check: task.check, base: task.base, wiki: task.hasWiki() });

  // The elephant: a session with the user. It can change only the design sections.
  setState(taskFile, 'designing');
  let before = fs.readFileSync(taskFile, 'utf8');
  let head = git(['rev-parse', 'HEAD'], tree).out;
  console.log(`  The design session (${task.writer}) starts. End the session when the design is in ${relFile}.\n`);
  // A design that has a plan continues from the questions of the fresh reader. A design with no plan starts again.
  const hasPlan = Boolean(getSection(before, 'Plan'));
  const chatError = runChat({ harness: task.writer, prompt: hasPlan ? text.elephantAgain : text.elephant, cwd: tree, config });
  if (chatError) fail(chatError);
  const undone = keepSections(tree, relFile, head, before, ['Plan', 'Done when']);
  if (undone) console.log(`  The design session changed ${undone} other thing(s). The driver put them back: a design changes no code.`);
  if (!getSection(fs.readFileSync(taskFile, 'utf8'), 'Plan')) {
    fs.rmSync(task.pidFile, { force: true });
    console.log(`\nThe design has no plan yet. Continue with: flow design ${slug}`);
    process.exit(2);
  }
  commitAll(tree, `${slug}: design`);

  // The goldfish: a fresh reader with no memory of the session.
  before = setSection(fs.readFileSync(taskFile, 'utf8'), 'Goldfish', '');
  fs.writeFileSync(taskFile, before);
  head = git(['rev-parse', 'HEAD'], tree).out;
  const run = runAgent({ role: 'goldfish', harness: task.reviewer, prompt: text.goldfish, cwd: tree, logDir, minutes, config });
  keepSections(tree, relFile, head, before, ['Goldfish']);
  const goldfish = getSection(fs.readFileSync(taskFile, 'utf8'), 'Goldfish');
  if (!run.ok || !goldfish) {
    // The design is not lost: the state stays "designing", and the same command runs the fresh reader again.
    fs.rmSync(task.pidFile, { force: true });
    const why = run.ok ? 'it wrote nothing in the section "Goldfish"' : `${run.why}. Log: ${run.log}`;
    console.log(`\nThe fresh reader did not finish: ${why}.\n  The design is kept. Try again with: flow design ${slug}`);
    process.exit(2);
  }
  setState(taskFile, 'designed');
  commitAll(tree, `${slug}: goldfish test`);
  fs.rmSync(task.pidFile, { force: true });
  record(logDir, { state: 'designed' });
  console.log(`\nDESIGNED  ${slug}
  A fresh reader left ${countItems(goldfish)} question(s) and finding(s). Read the section "Goldfish" of:
  ${taskFile}
  Then answer them with the agent:  flow design ${slug}
  Or approve the design and build:  flow build ${slug}`);
}

function start(options) {
  build(create(options, 'building'), options, false);
}

function buildCommand(options) {
  const root = mainRoot(process.cwd());
  const item = tasks(root).find((one) => one.slug === options._[0]);
  if (!item) fail('name a task that exists: flow build <task>. See the names with: flow status');
  // The mark of an approved design: the commit that the user approved.
  const approvedFile = path.join(commonDir(root), 'flow', item.slug, 'approved');
  const approved = fs.existsSync(approvedFile);
  const task = open(options, approved ? ['designed', 'building', 'reviewing', 'failed', 'blocked'] : ['designed']);
  if (getField(fs.readFileSync(task.taskFile, 'utf8'), 'State') === 'designed') {
    commitAll(task.tree, `${task.slug}: the user approved the design`);
    fs.writeFileSync(approvedFile, git(['rev-parse', 'HEAD'], task.tree).out);
  } else {
    // A build that failed or stopped starts again from the design that the user approved.
    git(['reset', '-q', '--hard', fs.readFileSync(approvedFile, 'utf8').trim()], task.tree);
    git(['clean', '-qfd'], task.tree);
    console.log('  The build starts again from the approved design.');
  }
  build(task, options, true);
}

// A task is a worktree below <repo>.worktrees, on a branch flow/<slug>, that has its task file.
function tasks(root) {
  const dir = readConfig(root).dir ?? 'tasks';
  const home = `${root}.worktrees`;
  if (!fs.existsSync(home)) return [];
  const realHome = fs.realpathSync(home);
  const list = [];
  let tree = '';
  for (const line of git(['worktree', 'list', '--porcelain'], root).out.split('\n')) {
    if (line.startsWith('worktree ')) tree = line.slice(9);
    if (!line.startsWith('branch refs/heads/flow/')) continue;
    const slug = line.slice('branch refs/heads/flow/'.length);
    const file = path.join(tree, dir, `${slug}.md`);
    if (!fs.existsSync(file) || fs.realpathSync(path.dirname(tree)) !== realHome) continue;
    const text = fs.readFileSync(file, 'utf8');
    list.push({ slug, tree, branch: `flow/${slug}`, state: getField(text, 'State') || 'unknown', writer: getField(text, 'Writer') });
  }
  return list;
}

// A squash merge leaves no commit of the branch in the default branch, but it leaves the task file there. The
// task is merged only when that file is the same as on the branch, and the branch has no later commit.
function merged(root, task) {
  const base = baseRef(root);
  if (git(['merge-base', '--is-ancestor', task.branch, base], root, { allowFail: true }).ok) return true;
  const file = `${readConfig(root).dir ?? 'tasks'}/${task.slug}.md`;
  const blob = (ref) => git(['rev-parse', '--verify', '--quiet', `${ref}:${file}`], root, { allowFail: true }).out;
  if (!blob(base) || blob(base) !== blob(task.branch)) return false;
  return git(['log', '-1', '--format=%H', task.branch, '--', file], root).out === git(['rev-parse', task.branch], root).out;
}

function driverAlive(root, slug) {
  const file = path.join(commonDir(root), 'flow', slug, 'pid');
  const pid = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) : 0;
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function status() {
  const root = mainRoot(process.cwd());
  const list = tasks(root);
  if (list.length === 0) return console.log('No task. Start one: flow start "<what you want>"');
  const width = Math.max(...list.map((task) => task.slug.length), 4);
  console.log(`${'TASK'.padEnd(width)}  STATE      WRITER  NEXT`);
  for (const task of list) {
    const alive = driverAlive(root, task.slug);
    let state = task.state;
    if (merged(root, task)) state = 'merged';
    else if (['building', 'reviewing'].includes(state) && !alive) state = 'stopped';
    const approved = fs.existsSync(path.join(commonDir(root), 'flow', task.slug, 'approved'));
    const again = approved ? `. Try again: flow build ${task.slug}` : '';
    const next = {
      merged: 'run flow clean',
      ready: 'you: read the pull request and merge',
      blocked: `you: read the task file${again}`,
      failed: `you: read the task file${again}`,
      stopped: approved ? `the driver ended early. Try again: flow build ${task.slug}` : `the driver ended early: flow clean ${task.slug} --force, then start again`,
      designing: alive ? 'the design session is open' : `you: continue with flow design ${task.slug}`,
      designed: `you: read "Goldfish", then flow build ${task.slug} or flow design ${task.slug}`,
    }[state];
    console.log(`${task.slug.padEnd(width)}  ${state.padEnd(9)}  ${task.writer.padEnd(6)}  ${next ?? 'the agent works'}`);
  }
}

function clean(options) {
  const root = mainRoot(process.cwd());
  git(['fetch', '-q', 'origin'], root, { allowFail: true });
  const only = options._[0];
  if (only && !tasks(root).some((task) => task.slug === only)) fail(`no task has the name "${only}". See the names with: flow status`);
  let count = 0;
  for (const task of tasks(root)) {
    if (only && task.slug !== only) continue;
    const done = merged(root, task);
    const forced = Boolean(options.force && only);
    if (!done && !forced) {
      if (only) console.log(`${task.slug} is not merged. Add --force to remove it.`);
      continue;
    }
    const removed = git(['worktree', 'remove', ...(forced ? ['--force'] : []), task.tree], root, { allowFail: true });
    if (!removed.ok) {
      console.log(`${task.slug} has files that are not in a commit. Remove it with: flow clean ${task.slug} --force`);
      continue;
    }
    git(['branch', '-q', '-D', task.branch], root);
    fs.rmSync(path.join(commonDir(root), 'flow', task.slug), { recursive: true, force: true });
    console.log(`Removed ${task.slug}${done ? '' : ' (not merged)'}`);
    count += 1;
  }
  if (count === 0 && !only) console.log('Nothing to remove. A task is removed after its branch is merged.');
}

const HELP = `flow: one task = one branch = one pull request

  flow start "<what you want>"    small work: an agent builds it, the check runs, a second agent reviews it
  flow design "<what you want>"   large work: you and an agent write the design, a fresh agent tests it
  flow design <task>              continue a design: answer the questions of the fresh agent
  flow build <task>               you approve the design, and the same steps as start run
  flow map                        old code base, first time: write its map into the wiki (experimental)
  flow status                     the tasks and their states
  flow clean [<task> --force]     remove the worktrees of merged tasks
  flow --version                  the version of flow and of Node

Options of start, design, build, and map:
  --harness <name>    the agent that writes (default: claude). Known: ${Object.keys(HARNESSES).join(', ')}, and each name in .flow.json
  --reviewer <name>   the agent that reviews and that tests a design (default: the writer harness)
  --check "<cmd>"     the command that must pass (default: npm test when package.json has a test script)
  --minutes <n>       the time limit of one agent run (default: 30)
  --no-push           keep the branch local

A file .flow.json in the repository can set: harness, reviewer, check, setup, minutes, dir, wiki, harnesses.
Exit codes: 0 done, 1 an error or a failed push, 2 blocked, failed, or a design with no plan.`;

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === '--version') console.log(`flow ${VERSION} (node ${process.version})`);
  else if (command === undefined || ['help', '-h', '--help'].includes(command)) console.log(HELP);
  else if (!Object.hasOwn(COMMANDS, command)) fail(`unknown command "${command}". See: flow --help`);
  else {
    let options;
    try {
      options = parseArgs(rest, COMMANDS[command]);
    } catch (error) {
      fail(`flow ${command}: ${error.message} See: flow --help`);
    }
    if (options.help) console.log(HELP);
    else if (command === 'start') start(options);
    else if (command === 'design') design(options);
    else if (command === 'build') buildCommand(options);
    else if (command === 'map') start({ ...options, _: [mapAsk(readConfig(mainRoot(process.cwd())).wiki ?? 'wiki')] });
    else if (command === 'status') status();
    else clean(options);
  }
}
