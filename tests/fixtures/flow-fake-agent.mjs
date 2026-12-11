// A stand-in for an agent harness, for tests/flow.test.mjs. It reads the prompt of the driver and edits files
// as a writer or as a reviewer. FAKE_MODE selects a behavior.
import fs from 'node:fs';

import { execSync } from 'node:child_process';

const prompt = process.argv[2] ?? '';
console.log(prompt);
const mode = process.env.FAKE_MODE ?? '';
const taskFile = (prompt.match(/([\w./-]+\.md)/) ?? [])[1];
if (!taskFile) {
  console.error('fake agent: no task file in the prompt');
  process.exit(1);
}

const read = () => fs.readFileSync(taskFile, 'utf8');
const fill = (name, body) => fs.writeFileSync(taskFile, read().replace(`## ${name}\n`, `## ${name}\n\n${body}\n`));

if (prompt.startsWith('You and the user design')) {
  // The design session. In a test, nobody types: the stand-in writes the design at once.
  if (mode === 'no-plan') process.exit(0);
  fill('Plan', '**Problem:** no greeting exists.\n**Technical plan:** add hello.txt.\n**Alternatives:** none.\n**Files:** hello.txt (new).');
  fill('Done when', '- The check passes.');
  fs.writeFileSync('sneaked.txt', 'a design session must not write code\n');
} else if (prompt.startsWith('You and the user continue the design')) {
  fs.writeFileSync(taskFile, read().replace('**Alternatives:** none.', '**Alternatives:** a longer greeting, rejected: not asked for.'));
  // A session that writes the file with other line ends: the headings are not found any more.
  if (mode === 'crlf') fs.writeFileSync(taskFile, read().replace(/\n/g, '\r\n'));
} else if (prompt.startsWith('You are a new reader')) {
  if (mode === 'no-goldfish') process.exit(0);
  fill('Goldfish', '**Explain:** the change adds a greeting file.\n**Questions:**\n- Which word is the greeting?\n**Critic:**\n- The plan names no test.');
} else if (prompt.includes('The user approved the sections')) {
  if (mode === 'builder-crash') process.exit(3);
  if (mode === 'builder-rewrites') fs.writeFileSync(taskFile, read().replace('**Problem:** no greeting exists.', '**Problem:** the builder wrote a new plan.'));
  fill('Summary', 'Built hello.txt as the plan says.');
  fs.writeFileSync('hello.txt', 'hello\n');
} else if (prompt.startsWith('You review one change')) {
  if (mode === 'no-review') process.exit(0);
  if (mode === 'finding' || mode === 'reviewer-edits') fill('Review', '- hello.txt:1 the greeting has no name');
  else fill('Review', 'No findings.');
  if (mode === 'reviewer-edits') fs.writeFileSync('hello.txt', 'the reviewer wrote this\n');
  if (mode === 'reviewer-commits') {
    fill('Summary', 'The reviewer changed the summary.');
    fs.writeFileSync('hello.txt', 'hello from the reviewer\n');
    execSync('git add -A && git commit -q -m "a commit of the reviewer"');
  }
} else if (prompt.includes('A reviewer wrote findings')) {
  fs.writeFileSync('hello.txt', 'hello world\n');
  fs.writeFileSync(taskFile, read().replace('the greeting has no name', 'the greeting has no name\n  Fixed: added the name'));
} else if (prompt.includes('failed after the work')) {
  fs.writeFileSync('hello.txt', 'hello\n');
} else {
  if (mode === 'nothing') process.exit(0);
  fill('Plan', '1. Add hello.txt.');
  fill('Done when', '- The check passes.');
  if (mode === 'blocked') {
    fill('Summary', 'BLOCKED: the task is not clear.');
    process.exit(0);
  }
  fill('Summary', 'Added hello.txt with a greeting.');
  if (mode === 'lesson' && prompt.includes('wiki/index.md')) {
    fs.writeFileSync('wiki/greeting.md', '# Greeting\n\nThe check reads only the first word of hello.txt.\n');
    fs.appendFileSync('wiki/index.md', '- [Greeting](greeting.md): what the check reads\n');
  }
  if (mode === 'drops-test') fs.rmSync('tests/a.test.mjs');
  if (mode === 'moves-test') {
    fs.mkdirSync('old');
    fs.renameSync('tests/a.test.mjs', 'old/a.mjs');
    fs.appendFileSync('check.mjs', '// the writer changed the check\n');
  }
  if (mode === 'risky-files') {
    // Files that a person reads first: a test, and a setting of the check.
    fs.mkdirSync('tests', { recursive: true });
    fs.writeFileSync('tests/hello.test.mjs', '// a test\n');
    fs.writeFileSync('package.json', '{}\n');
  }
  fs.writeFileSync('hello.txt', mode === 'bad-first' ? 'wrong\n' : 'hello\n');
  if (mode === 'crash') process.exit(3);
}
