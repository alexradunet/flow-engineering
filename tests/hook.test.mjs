import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CLAUDE_PARTS, END_MARKER, PROMPT_HEAD, buildContext, promptSubmit, readEvent, ruleBody, sessionStart, splitParts } from '../plugins/balaur/scripts/lib/hook.mjs';
import { OWN_TURN_STARTS, ownTurn } from '../plugins/balaur/scripts/lib/own-turn.mjs';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { nowCard } from '../plugins/balaur/scripts/lib/ticket.mjs';
import { hookArgs } from '../plugins/balaur/scripts/balaur.mjs';
import { seed } from '../plugins/balaur/scripts/lib/setup.mjs';
import { setValues } from '../plugins/balaur/scripts/lib/config-write.mjs';

// The tests read no Git config of the user or of the machine: a core.hooksPath there changes the state of the git pre-push hook file.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_SYSTEM = '/dev/null';
const cli = fileURLToPath(new URL('../plugins/balaur/scripts/balaur.mjs', import.meta.url));
const templates = path.join(path.dirname(path.dirname(cli)), 'templates', 'config');
const env = { ...process.env, CLAUDE_PLUGIN_DATA: '', BALAUR_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'balaur-hook-data-')) };
const pluginDir = path.dirname(path.dirname(cli));
// Without a ticket the hook still gives the paths and the rules, but no ticket part.
const TICKET = '\n# Balaur ticket context\n';
const noTicket = (result) => Boolean(result.additionalContext?.includes('\n# balaur plugin\n')) && !result.additionalContext.includes(TICKET);
// The ticket part only: the rules come after it.
const ticketOf = (text) => text.slice(text.indexOf(TICKET), text.indexOf('\n# balaur plugin\n'));

function git(cwd, ...args) {
  const result = spawnSync('git', ['-C', cwd, '-c', 'user.name=Balaur Test', '-c', 'user.email=balaur@example.test', ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function setup(t, { workflow = 'full-v4', worktree = '', branch = '' } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-hook-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = path.join(root, 'app');
  mkdirSync(path.join(app, 'wiki', 'balaur', 'config'), { recursive: true });
  git(app, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(app, 'a.txt'), 'a\n');
  writeFileSync(path.join(app, 'wiki', 'balaur', 'config', 'repo.md'), '---\nbaseBranch: main\n---\n');
  git(app, 'add', '-A');
  git(app, 'commit', '-q', '-m', 'init');
  const wiki = path.join(app, 'wiki');
  const readme = path.join(wiki, 'tickets', 'app-7', 'README.md');
  mkdirSync(path.dirname(readme), { recursive: true });
  writeFileSync(readme, [
    '---', 'type: ticket', 'key: APP-7', 'title: Doc import error telemetry for the long title', 'short: Doc import error telemetry',
    `workflow: ${workflow}`, 'phase: plan', 'state: needs-me', 'next: Approve Planned?', 'waiting_on: "you: Planned?"',
    `branch: "${branch}"`, `worktree: "${worktree.replaceAll('\\', '/')}"`, 'changes: []', 'people: []', 'gates: []', 'updated: 2026-10-05', '---',
    '# 🎫 APP-7', '', '## 📍 Now', '', '- **State:** 🟡 needs-me', '- **Phase:** plan', '- **Next:** Approve Planned?', '', '## Files', '',
  ].join('\n'));
  const s = { root, app, wiki, readme };
  // A linked worktree of the repository. It has the committed wiki, and no ticket folder.
  s.worktree = (slug, name) => {
    const folder = path.join(`${app}.worktrees`, slug);
    git(app, 'worktree', 'add', '-q', '-b', name, folder);
    return folder;
  };
  // The ticket folder moves into the worktree. With record, its README names the worktree.
  s.move = (folder, { record = true } = {}) => {
    const next = path.join(folder, 'wiki', 'tickets', 'app-7', 'README.md');
    mkdirSync(path.dirname(next), { recursive: true });
    const text = readFileSync(s.readme, 'utf8');
    writeFileSync(next, record ? text.replace('worktree: ""', `worktree: "${folder.replaceAll('\\', '/')}"`) : text);
    rmSync(path.dirname(s.readme), { recursive: true });
    s.readme = next;
  };
  return s;
}

// The full context of a Claude Code session start: the parts without their headers, joined. {} when no part is given.
const run = (event) => {
  const texts = [];
  for (let part = 1; part <= CLAUDE_PARTS; part++) {
    const text = sessionStart(event, { cli, env, part }).hookSpecificOutput?.additionalContext;
    if (!text) break;
    texts.push(text.slice(text.indexOf('\n\n') + 2));
  }
  return texts.length ? { additionalContext: texts.join('\n\n') } : {};
};

test('readEvent reads the snake_case payload of Claude Code and refuses bad JSON', () => {
  assert.deepEqual(readEvent('{"cwd":"C:/x","source":"new","initial_prompt":"APP-1","session_id":"abc-1"}'), { cwd: 'C:/x', source: 'new', prompt: 'APP-1', title: '' });
  assert.deepEqual(readEvent('{"cwd":"/x","hook_event_name":"SessionStart","initial_prompt":"APP-2"}'), { cwd: '/x', source: '', prompt: 'APP-2', title: '' });
  assert.deepEqual(readEvent(''), { cwd: '', source: '', prompt: '', title: '' });
  assert.equal(readEvent('{"prompt":"x","session_title":"APP-1 - t"}').title, 'APP-1 - t');
  assert.equal(readEvent('{bad'), null);
  assert.equal(readEvent('[1]'), null);
  assert.deepEqual(run(null), {});
});

test('nowCard reads the README card fields and ignores the frontmatter', () => {
  const card = nowCard('---\nkey: A-1\n---\n# A\n\n## 📍 Now\n\n- **State:** 🟡 needs-me\n- **Next:** Do it\n\n## Files\n');
  assert.equal(card.line, 6);
  assert.deepEqual(card.fields, { state: '🟡 needs-me', next: 'Do it' });
  assert.equal(nowCard('## 📍 Now\n\n- **State:** ▶️ active\n\nUpdate this card.\n').text, '- **State:** ▶️ active');
  assert.equal(nowCard('# A\n'), null);
});

test('a session in the recorded ticket worktree gets the title, Resume, and the Now card', (t) => {
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  s.move(folder);
  const result = run({ cwd: folder, source: 'new', prompt: '' });
  assert.match(result.additionalContext, /The Balaur hook set the session title to "APP-7 - 🟡 - Doc import error telemetry"/);
  assert.match(result.additionalContext, /follow Resume/);
  assert.match(result.additionalContext, /- \*\*Next:\*\* Approve Planned\?/);
  assert.doesNotMatch(ticketOf(result.additionalContext), /git branch -m|migrate/);
});

test('a session in the main checkout finds the ticket of a linked worktree by its key, and the folder match reads only its own tree', (t) => {
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  s.move(folder);
  assert.equal(existsSync(path.join(s.wiki, 'tickets', 'app-7')), false, 'the ticket folder is only in the worktree');
  const main = run({ cwd: s.app, prompt: 'Resume app-7 please' }).additionalContext;
  assert.match(main, /Balaur ticket session: APP-7/);
  assert.ok(main.includes(`README: ${path.join(folder, 'wiki', 'tickets', 'app-7', 'README.md')}`), 'the README of the live copy');
  assert.match(main, new RegExp(`The ticket worktree is ${folder.replaceAll('\\', '/')}\\. Confirm with the user, then move the session`));
  assert.ok(noTicket(run({ cwd: s.app, prompt: 'what is the board status' })), 'the main checkout matches only by a key in the prompt');
  const other = s.worktree('app-9-other', 'APP-9-other');
  assert.ok(noTicket(run({ cwd: other, prompt: 'hello' })), 'a worktree with no ticket folder of its own has no ticket');
  assert.match(run({ cwd: other, prompt: 'Resume APP-7' }).additionalContext, /Balaur ticket session: APP-7/, 'a key in the prompt finds it from there too');
});

test('a session in the main checkout finds a key in the prompt or offers Start for a new key', (t) => {
  const s = setup(t, { worktree: 'C:/elsewhere/app-7' });
  const known = run({ cwd: s.app, prompt: 'Resume app-7 please' }).additionalContext;
  assert.match(known, /The ticket worktree is C:\/elsewhere\/app-7\. Confirm with the user, then move the session to that folder/);
  assert.match(known, /A board request \(the `board` skill\) ignores this context\./);
  const fresh = run({ cwd: s.app, prompt: 'APP-241223 Doc import fails for big files' }).additionalContext;
  assert.match(fresh, /names APP-241223, and the wiki has no ticket folder/);
  assert.match(fresh, /tell the user to run `\/rename APP-241223 - ▶️ - <summary>`/);
  assert.match(fresh, /follow Start/);
  assert.match(fresh, /worktree APP-241223 --summary "<goal>" --create/);
  assert.ok(noTicket(run({ cwd: s.app, prompt: 'what is the board status' })));
  assert.ok(noTicket(run({ cwd: s.app, prompt: 'utf-8 and sha-256 are not keys' })), 'Lower-case tokens are not new keys.');
});

test('a ticket that records the base branch or the main checkout does not match every session in the main checkout', (t) => {
  const s = setup(t, { branch: 'main' });
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace('worktree: ""', `worktree: "${s.app.replaceAll('\\', '/')}"`));
  assert.ok(noTicket(run({ cwd: s.app, prompt: 'what is the board status' })));
  assert.match(run({ cwd: s.app, prompt: 'Resume APP-7' }).additionalContext, /Balaur ticket session: APP-7/);
  git(s.app, 'checkout', '-q', '-b', 'APP-7-doc-import');
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace('branch: "main"', 'branch: "APP-7-doc-import"'));
  assert.match(run({ cwd: s.app, prompt: 'continue' }).additionalContext, /Balaur ticket session: APP-7/, 'A ticket branch in the main checkout still matches.');
});

test('outside a repository or without a wiki the hook gives only the plugin path and the rules', (t) => {
  const s = setup(t);
  const outside = run({ cwd: os.tmpdir(), prompt: 'APP-7' }).additionalContext;
  assert.ok(outside.includes(`\`<plugin>\` is \`${pluginDir}\`.`));
  assert.ok(noTicket({ additionalContext: outside }));
  assert.doesNotMatch(outside, /<repo>` is/);
  rmSync(s.wiki, { recursive: true, force: true });
  const noWiki = run({ cwd: s.app, prompt: 'APP-7' }).additionalContext;
  assert.ok(noTicket({ additionalContext: noWiki }));
  // Without wiki/balaur, the wiki of the repository is the folder wiki/ of its checkout, and it does not exist.
  assert.match(noWiki, /The wiki `.*app[\\/]wiki` does not exist\./);
});

test('every session gets the paths, the balaur and style rules, and the ticket part first', (t) => {
  const s = setup(t);
  const where = resolve({ cwd: s.app });
  const text = run({ cwd: s.app, prompt: 'Resume APP-7' }).additionalContext;
  assert.ok(text.startsWith('# Balaur session context'));
  assert.ok(text.includes(`\`<wiki>\` is \`${where.wiki.path}\`.`));
  assert.ok(text.includes(`\`<config>\` is \`${where.configDir}\`.`));
  for (const heading of [TICKET, '\n# balaur plugin\n', '\n# balaur style\n']) assert.ok(text.includes(heading), heading);
  assert.ok(text.indexOf(TICKET) < text.indexOf('\n# balaur plugin\n'), 'The ticket part comes before the rules.');
  assert.ok(text.indexOf('\n# balaur plugin\n') < text.indexOf('\n# balaur style\n'));
  assert.ok(text.includes(readFileSync(path.join(pluginDir, 'context', 'style.md'), 'utf8').replace(/\r\n/g, '\n').trim()), 'The style rule arrives in full.');
  assert.ok(!text.includes('\r'), 'The context uses LF line endings.');
  assert.doesNotMatch(text, /^applyTo:/m, 'The rule files have no frontmatter.');
  assert.doesNotMatch(text, /# Company rules/, 'A wiki without rule pages adds no company rules.');
});

test('the style rule loads unless the policy says styleRules: false', (t) => {
  const s = setup(t);
  const where = resolve({ cwd: s.app });
  const hasStyle = () => run({ cwd: s.app, prompt: 'hello' }).additionalContext.includes('\n# balaur style\n');
  assert.ok(hasStyle(), 'A wiki with no key keeps the style rule.');
  const { configDir } = seed(where, templates);
  setValues(configDir, ['policy.styleRules=true']);
  assert.ok(hasStyle(), 'styleRules: true keeps it.');
  setValues(configDir, ['policy.styleRules=false']);
  const text = run({ cwd: s.app, prompt: 'hello' }).additionalContext;
  assert.ok(!text.includes('\n# balaur style\n'), 'A false leaves the style rule out.');
  assert.ok(text.includes('\n# balaur plugin\n'), 'The balaur rule stays.');
  assert.ok(run({ cwd: os.tmpdir(), prompt: 'hello' }).additionalContext.includes('\n# balaur style\n'), 'Outside a repository the style rule stays.');
});

test('the Memory rule stays when styleRules is false', (t) => {
  const s = setup(t);
  const where = resolve({ cwd: s.app });
  const { configDir } = seed(where, templates);
  setValues(configDir, ['policy.styleRules=false']);
  const text = run({ cwd: s.app, prompt: 'hello' }).additionalContext;
  assert.ok(!text.includes('\n# balaur style\n'), 'The style rule is off.');
  assert.ok(text.includes('## 🧠 Memory'), 'The Memory rule stays.');
});

test('ruleBody removes the frontmatter and comments and leaves out a page with only headings', () => {
  assert.equal(ruleBody('---\r\ntitle: Data\r\n---\r\n\r\n# Data\r\n\r\n- No dumps.\r\n'), '# Data\n\n- No dumps.');
  assert.equal(ruleBody('---\ntitle: Toolkit\n---\n\n# Toolkit\n\n<!-- Write a table. -->\n'), '');
  assert.equal(ruleBody('Plain rule.'), 'Plain rule.');
});

test('the company rules of <wiki>/rules arrive with no approval step', (t) => {
  const s = setup(t);
  const dir = path.join(s.wiki, 'rules');
  mkdirSync(dir);
  writeFileSync(path.join(dir, 'data.md'), '---\ntitle: Data rules\n---\n\n# Data rules\n\n- Never deploy on Fridays.\n');
  writeFileSync(path.join(dir, 'toolkit.md'), '# Toolkit\n\n- Build with make.\n');
  writeFileSync(path.join(dir, 'empty.md'), '---\ntitle: Empty\n---\n\n# Empty\n\n<!-- hint -->\n');
  mkdirSync(path.join(dir, 'team'));
  writeFileSync(path.join(dir, 'team', 'deploy.md'), '# Deploy\n\n- Use the pipeline.\n');
  const text = run({ cwd: s.app, prompt: 'hello' }).additionalContext;
  assert.ok(text.includes(`# Company rules (${dir})`));
  assert.ok(text.indexOf('Never deploy on Fridays') < text.indexOf('Build with make'), 'Pages come in file name order.');
  assert.doesNotMatch(text, /title: Data rules|# Empty|hint/, 'No frontmatter, no comment, and no empty page.');
  assert.doesNotMatch(text, /did not approve|balaur\.mjs trust/);
  assert.ok(text.indexOf('# balaur style') < text.indexOf('# Company rules'));
  writeFileSync(path.join(dir, 'data.md'), '# Data rules\n\n- Deploy any day.\n');
  assert.match(text, /Use the pipeline\./, 'A page in a folder is loaded.');
  assert.match(run({ cwd: s.app, prompt: 'hello' }).additionalContext, /Deploy any day/, 'A changed page is read at once.');
});

test('balaur.mjs hook session-start always exits 0 with JSON', (t) => {
  const s = setup(t);
  const call = (input, ...args) => spawnSync(process.execPath, [cli, 'hook', ...args], { input, encoding: 'utf8', env });
  const ok = call(JSON.stringify({ cwd: s.app, initial_prompt: 'APP-7' }), 'session-start');
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(JSON.parse(ok.stdout).hookSpecificOutput.additionalContext, /APP-7 - 🟡 - Doc import error telemetry/);
  const bad = call('{bad', 'session-start');
  assert.equal(bad.status, 0);
  assert.deepEqual(JSON.parse(bad.stdout), {});
  const wrong = call('{}', 'nope');
  assert.equal(wrong.status, 0);
  assert.deepEqual(JSON.parse(wrong.stdout), {});
  assert.match(wrong.stderr, /Usage/);
});

test('the context ends with the end marker that the skills check', (t) => {
  const s = setup(t);
  assert.ok(run({ cwd: s.app, prompt: 'hello' }).additionalContext.endsWith(`\n\n${END_MARKER}`));
});

test('the hook options: only --part, and only for session-start', () => {
  assert.deepEqual(hookArgs(['hook', 'session-start']), { name: 'session-start', part: 1 });
  assert.deepEqual(hookArgs(['hook', 'session-start', '--part', '2']), { name: 'session-start', part: 2 });
  assert.equal(hookArgs(['hook', 'session-start', '--part', '9']), null);
  assert.equal(hookArgs(['hook', 'session-start', '--nope']), null, 'An unknown option is not valid.');
});

test('the session gets the table of the host claude and its title lines', (t) => {
  const s = setup(t, { worktree: 'C:/elsewhere/app-7' });
  const cliText = run({ cwd: s.app, prompt: 'Resume APP-7' }).additionalContext;
  assert.match(cliText, /# Balaur host: Claude Code\n/);
  assert.match(cliText, /`host\.title` \| The Balaur hook sets the title at session start/);
  const ticket = ticketOf(cliText);
  assert.match(ticket, /The Balaur hook set the session title to "APP-7 - 🟡 - Doc import error telemetry"/);
  assert.match(ticket, /The ticket worktree is C:\/elsewhere\/app-7\. Confirm with the user, then move the session to that folder \(`host\.move`/);
  assert.doesNotMatch(ticket, /rename_chat|set_workspace/);
  const fresh = ticketOf(run({ cwd: s.app, prompt: 'APP-241223 new work' }).additionalContext);
  assert.match(fresh, /tell the user to run `\/rename APP-241223 - ▶️ - <summary>`/);
  assert.doesNotMatch(fresh, /rename_chat|set_workspace/);
});

test('splitParts keeps each part under the size and keeps all the text', () => {
  const text = ['a'.repeat(40), 'b'.repeat(40), `${'c'.repeat(30)}\n${'d'.repeat(30)}`, 'e'.repeat(130)].join('\n\n');
  const parts = splitParts(text, 50);
  assert.ok(parts.every((part) => part.length <= 50), parts.map((part) => part.length).join());
  assert.equal(parts.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
  assert.deepEqual(splitParts(['# A', 'a'.repeat(30), '# B', 'b'.repeat(10), 'c'.repeat(20)].join('\n\n'), 60), [`# A\n\n${'a'.repeat(30)}`, `# B\n\n${'b'.repeat(10)}\n\n${'c'.repeat(20)}`], 'A part ends before a heading.');
});

test('Claude Code gets the context in numbered parts under 10,000 characters, with the title', (t) => {
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  s.move(folder);
  const event = { cwd: folder, source: 'startup', prompt: '' };
  const outputs = Array.from({ length: CLAUDE_PARTS + 1 }, (_, i) => sessionStart(event, { cli, env, part: i + 1 }));
  const given = outputs.filter((output) => output.hookSpecificOutput);
  assert.ok(given.length >= 2 && given.length <= CLAUDE_PARTS, `${given.length} parts`);
  assert.deepEqual(outputs.at(-1), {}, 'A part number after the last part gives nothing.');
  const texts = given.map((output, i) => {
    assert.equal(output.hookSpecificOutput.hookEventName, 'SessionStart');
    const text = output.hookSpecificOutput.additionalContext;
    assert.ok(text.length < 10000, `part ${i + 1} has ${text.length} characters`);
    assert.ok(text.startsWith(`Balaur context part ${i + 1} of ${given.length}, id `));
    assert.match(text, /^Balaur context part \d of \d, id [0-9a-f]{8}\. Claude Code can give the parts in any order: read them in number order\. When the ids are not all the same, run `node ".+" context`/);
    return text.slice(text.indexOf('\n\n') + 2);
  });
  const ids = given.map((output) => output.hookSpecificOutput.additionalContext.match(/, id ([0-9a-f]{8})\./)[1]);
  assert.equal(new Set(ids).size, 1, 'All parts of one text have the same id.');
  assert.equal(given[0].hookSpecificOutput.sessionTitle, 'APP-7 - 🟡 - Doc import error telemetry');
  assert.ok(given.slice(1).every((output) => !output.hookSpecificOutput.sessionTitle), 'Only part 1 sets the title.');
  const titleOn = (title) => sessionStart({ ...event, source: 'resume', title }, { cli, env, part: 1 }).hookSpecificOutput.sessionTitle;
  assert.equal(titleOn('APP-7 - ⏳ - Old words'), 'APP-7 - 🟡 - Doc import error telemetry', 'A Balaur title of the ticket gets the new state.');
  assert.equal(titleOn('APP-7 - My custom investigation'), undefined, 'A custom title stays.');
  assert.equal(titleOn('APP-9 - 🟡 - Other ticket'), undefined, 'The title of another ticket stays.');
  assert.ok(texts.at(-1).endsWith(`\n\n${END_MARKER}`));
  const joined = texts.join('\n\n').replace(/\s/g, '');
  assert.equal(joined, `${buildContext(event, { cli, env }).body}\n\n${END_MARKER}`.replace(/\s/g, ''));
  const ticket = ticketOf(texts.join('\n\n'));
  assert.match(ticket, /The Balaur hook set the session title to "APP-7 - 🟡 - Doc import error telemetry", unless the session already had a custom title\. You cannot see the title, so do not ask the user to rename/);
  assert.doesNotMatch(ticket, /rename_chat|set_workspace/);
  // The Claude tools line became the Claude Code host table, and Claude moves with EnterWorktree (`host.move`).
  const all = texts.join('\n\n');
  assert.match(all, /# Balaur host: Claude Code\n/);
  assert.match(all, /`host\.move` \| Call `EnterWorktree`/);
  const main = buildContext({ cwd: s.app, prompt: 'APP-241223 new work' }, { cli, env }).body;
  assert.match(ticketOf(main), /move the session to the new folder \(`host\.move` in the host table\)/);
  assert.doesNotMatch(ticketOf(main), /rename_chat|set_workspace/);
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replaceAll('Approve Planned?', 'Read the CI log'));
  const changed = sessionStart(event, { cli, env, part: 1 }).hookSpecificOutput.additionalContext.match(/, id ([0-9a-f]{8})\./)[1];
  assert.notEqual(changed, ids[0], 'A changed text gets a new id, so mixed parts show.');
});

test('the largest context fits in the parts: a ticket session with the rule pages at their limit gets no cut note', (t) => {
  const s = setup(t);
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace('## Files', `${'- **Done:** a finished step of the work.\n'.repeat(80)}\n## Files`));
  mkdirSync(path.join(s.wiki, 'rules'));
  writeFileSync(path.join(s.wiki, 'rules', 'data.md'), `# Data rules\n\n${'- Never put a secret in a file.\n'.repeat(400)}`);
  const event = { cwd: s.app, source: 'startup', prompt: 'Resume APP-7' };
  const texts = Array.from({ length: CLAUDE_PARTS }, (_, i) => sessionStart(event, { cli, env, part: i + 1 }).hookSpecificOutput?.additionalContext).filter(Boolean);
  const all = texts.join('\n\n');
  assert.match(all, /\[cut: read the README\]/, 'The ticket part is at its limit.');
  assert.match(all, /\[cut: read the files in /, 'The rule pages are at their limit.');
  for (const text of texts) assert.ok(text.length < 10000, `A part has ${text.length} characters.`);
  assert.ok(texts.at(-1).endsWith(`\n\n${END_MARKER}`), 'The last part has the end marker, so no text is cut.');
  assert.doesNotMatch(all, /the Balaur context has more than/);
});

test('the Claude Code prompt hook gives the ticket part and title once, when the prompt names a ticket', (t) => {
  const s = setup(t);
  const known = promptSubmit({ cwd: s.app, prompt: 'Resume app-7 please', title: '' }, { cli, env }).hookSpecificOutput;
  assert.equal(known.hookEventName, 'UserPromptSubmit');
  assert.equal(known.sessionTitle, 'APP-7 - 🟡 - Doc import error telemetry');
  assert.match(known.additionalContext, /^# Balaur ticket context\n\nBalaur ticket session: APP-7/);
  assert.doesNotMatch(known.additionalContext, /# balaur plugin/, 'The rules come from the session start hook.');
  const fresh = (prompt, title = '') => promptSubmit({ cwd: s.app, prompt, title }, { cli, env }).hookSpecificOutput?.sessionTitle;
  assert.equal(fresh('APP-241223 Doc import fails'), 'APP-241223 - ▶️ - Start ticket', 'An untitled session with a new whole-word key starts it.');
  assert.equal(fresh('OPS-12 is a key of another system'), 'OPS-12 - ▶️ - Start ticket', 'Any prefix is a key.');
  for (const prompt of ['Explain UTF-8 encoding', 'Use SHA-256 for checksums', 'Investigate CVE-2024-1234', 'See APP-2024-1234', 'APP-12x is no key']) {
    assert.equal(fresh(prompt), undefined, prompt);
  }
  assert.equal(fresh('AB-4411 fix login'), 'AB-4411 - ▶️ - Start ticket', 'The first word is a key.');
  assert.equal(fresh('work on AB-4411 now'), 'AB-4411 - ▶️ - Start ticket', 'work on <key>');
  assert.equal(fresh('Start AB-4412'), 'AB-4412 - ▶️ - Start ticket');
  assert.equal(fresh('please look at AB-4413 https://tracker.example.test/AB-4413'), 'AB-4413 - ▶️ - Start ticket', 'A URL in the prompt.');
  assert.equal(fresh('why does GPT-5 fail the eval?'), undefined, 'A key in the middle of a sentence has no URL.');
  assert.equal(fresh('Resume APP-7', 'My own name'), undefined, 'A custom title stays.');
  assert.deepEqual(promptSubmit({ cwd: s.app, prompt: 'Compare with APP-7', title: 'APP-9 - ▶️ - Other' }, { cli, env }), {}, 'A ticket session keeps its title.');
  assert.deepEqual(promptSubmit({ cwd: s.app, prompt: 'what is the board status', title: '' }, { cli, env }), {});
});

test('the prompt hook ignores an old canvas-comments.md file: it adds nothing and keeps the file', (t) => {
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  s.move(folder);
  const file = path.join(path.dirname(s.readme), 'canvas-comments.md');
  const text = 'Canvas comments for APP-7:\n1. [unclear] README.md, Now: text\n\n';
  writeFileSync(file, text);
  const call = (prompt) => promptSubmit({ cwd: folder, prompt, title: 'My own name' }, { cli, env });
  assert.deepEqual(call('sent'), {}, 'the session ticket has a comment file: no context');
  assert.deepEqual(call('<task-notification>\n<task-id>a1</task-id>'), {});
  assert.equal(readFileSync(file, 'utf8'), text, 'the hook does not read, rename, or delete the file');
  assert.ok(!existsSync(`${file}.taking`));
});

test('ownTurn knows the turns that Claude Code starts by itself, and only by their first words', () => {
  for (const start of OWN_TURN_STARTS) {
    assert.equal(ownTurn(`${start}rest of the text`), true, start);
    assert.equal(ownTurn(`\n  \t${start}rest`), true, `leading white space: ${start}`);
  }
  assert.equal(ownTurn('<task-notification>\n<task-id>a1</task-id>\n<status>completed</status>'), true);
  assert.equal(ownTurn('Another Claude session sent a message:\n<agent-message from="x">Done ticket: GH-2</agent-message>'), true);
  for (const text of ['please read the task-notification text', 'I saw <task-notification> in a log', 'Another session sent a message', 'Resume APP-7', '', undefined, null, 5]) {
    assert.equal(ownTurn(text), false, String(text));
  }
});

test('the prompt hook gives {} for a turn that Claude Code started by itself', (t) => {
  const s = setup(t);
  const call = (prompt) => promptSubmit({ cwd: s.app, prompt, title: '' }, { cli, env });
  assert.equal(call('Start APP-12').hookSpecificOutput.sessionTitle, 'APP-12 - ▶️ - Start ticket', 'A typed prompt with a new key still starts it.');
  assert.equal(call('Resume app-7 please').hookSpecificOutput.sessionTitle, 'APP-7 - 🟡 - Doc import error telemetry', 'A typed prompt with a known key still resumes it.');
  const body = '<task-id>a1</task-id>\n<status>completed</status>\n<summary>Agent done</summary>\n<result>Done ticket: APP-12 and APP-7</result>';
  for (const prompt of [
    `<task-notification>\n${body}\n</task-notification>`,
    `  \n<task-notification>\n${body}`,
    `Another Claude session sent a message:\n<agent-message from="x">Open: APP-7. New: APP-12</agent-message>`,
    `\n\nAnother Claude session sent a message: APP-12`,
    '<agent-message from="x">APP-12</agent-message>',
    '<cross-session-message from="x">APP-7</cross-session-message>',
  ]) assert.deepEqual(call(prompt), {}, prompt.slice(0, 50));
});

test('a closed ticket is not a new ticket: the prompt hook gives {}, and the session start gives one line and no title', (t) => {
  const s = setup(t);
  mkdirSync(path.join(s.wiki, 'tickets'), { recursive: true });
  writeFileSync(path.join(s.wiki, 'tickets', 'app-8.md'), '# APP-8 Done work\n');
  // The summary page of APP-9 is only in the main checkout. A session in a worktree finds it there.
  mkdirSync(path.join(s.wiki, 'tickets'), { recursive: true });
  writeFileSync(path.join(s.wiki, 'tickets', 'app-9.md'), '# APP-9 Done in the main checkout\n');
  const tree = s.worktree('app-10-work', 'users/t/app-10-work');
  for (const [key, cwd] of [['APP-8', s.app], ['APP-9', tree]]) {
    assert.deepEqual(promptSubmit({ cwd, prompt: `start ${key}`, title: '' }, { cli, env }), {}, key);
    const out = sessionStart({ cwd, source: 'startup', prompt: `start ${key}` }, { cli, env, part: 1 }).hookSpecificOutput;
    assert.equal(out.sessionTitle, undefined, 'A closed ticket sets no title.');
    const ticket = out.additionalContext.match(/# Balaur ticket context\n\n([^\n]*)/)[1];
    assert.match(ticket, new RegExp(`^Balaur: ${key} is a closed ticket\\. Its summary page is .*${key.toLowerCase()}.* Do not start it again unless the user asks\\.$`));
    assert.ok(ticket.length < 300, 'The line is short.');
  }
  assert.equal(promptSubmit({ cwd: s.app, prompt: 'start APP-10', title: '' }, { cli, env }).hookSpecificOutput.sessionTitle, 'APP-10 - ▶️ - Start ticket');
  assert.match(sessionStart({ cwd: s.app, source: 'startup', prompt: 'start APP-10' }, { cli, env, part: 1 }).hookSpecificOutput.additionalContext, /Balaur: the first prompt names APP-10/);
});

test('a ticket folder with a README that cannot be read gives one "cannot read" line and no Start', (t) => {
  const s = setup(t);
  writeFileSync(s.readme, '---\nkey: APP-7\nworkflow: full-v2\n---\n');
  const line = (text) => text.match(/# Balaur ticket context\n\n([^\n]*)/)[1];
  const folder = sessionStart({ cwd: s.app, source: 'startup', prompt: 'work on APP-7' }, { cli, env, part: 1 }).hookSpecificOutput;
  assert.equal(folder.sessionTitle, undefined);
  assert.match(line(folder.additionalContext), /^Balaur: the ticket folder app-7 has a README that Balaur cannot read: Missing or invalid title\. README: .*README\.md\. Do not start this ticket again\. Show the user the error, and repair the README only as the user says\.$/);
  assert.doesNotMatch(folder.additionalContext, /follow Start|no ticket folder/);
  const prompt = promptSubmit({ cwd: s.app, prompt: 'start APP-7', title: '' }, { cli, env }).hookSpecificOutput;
  assert.equal(prompt.sessionTitle, undefined);
  assert.match(prompt.additionalContext, /has a README that Balaur cannot read/);
  assert.doesNotMatch(prompt.additionalContext, /follow Start/);
});

test('a full-v3 ticket gives the "cannot read" line with the Balaur 10.1 hint and no Start', (t) => {
  const s = setup(t);
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace('workflow: full-v4', 'workflow: full-v3'));
  const out = sessionStart({ cwd: s.app, source: 'startup', prompt: 'work on APP-7' }, { cli, env, part: 1 }).hookSpecificOutput;
  assert.match(out.additionalContext, /has a README that Balaur cannot read: Unsupported ticket workflow: full-v3\. Balaur 12 reads only workflow: full-v4\. Finish this ticket with Balaur 10\.1\. README: /);
  assert.doesNotMatch(out.additionalContext, /follow Start|no ticket folder/);
});

test('a later prompt names a ticket only in its first characters', (t) => {
  const s = setup(t);
  const call = (prompt) => promptSubmit({ cwd: s.app, prompt, title: '' }, { cli, env });
  const fill = (n) => 'x'.repeat(n);
  for (const key of ['APP-7', 'APP-12']) {
    const url = 'https://tracker.example.test/x';
    assert.deepEqual(call(`${fill(PROMPT_HEAD)} ${key} ${url}`), {}, `${key} after the limit`);
    assert.ok(call(`${fill(PROMPT_HEAD - 80)} ${key} ${url}`).hookSpecificOutput, `${key} inside the limit`);
  }
  const start = call(`Start APP-12 ${fill(5000)}`).hookSpecificOutput;
  assert.match(start.additionalContext, /Balaur: the prompt names APP-12, and the wiki has no ticket folder for it yet\./, 'A later prompt says "the prompt names".');
  assert.doesNotMatch(start.additionalContext, /first prompt/);
});

test('balaur.mjs context prints the context, and the hook options are strict', (t) => {
  const s = setup(t);
  const call = (args, extra = {}, input = undefined) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', env: { ...env, CLAUDECODE: '', ...extra }, cwd: s.app });
  const plain = call(['context']);
  assert.equal(plain.status, 0, plain.stderr);
  assert.ok(plain.stdout.startsWith('# Balaur session context'));
  assert.ok(plain.stdout.trimEnd().endsWith(END_MARKER));
  assert.match(plain.stdout, /# Balaur host: Claude Code/);
  assert.match(call(['context'], { CLAUDECODE: '1' }).stdout, /# Balaur host: Claude Code/);
  assert.equal(call(['context', '--nope']).status, 2, 'An unknown option gives the usage text.');
  const first = call(['hook', 'session-start'], {}, JSON.stringify({ cwd: s.app, source: 'startup' }));
  assert.match(JSON.parse(first.stdout).hookSpecificOutput.additionalContext, /^Balaur context part 1 of /, 'No --part gives part 1.');
  const part = call(['hook', 'session-start', '--part', '2'], {}, JSON.stringify({ cwd: s.app, source: 'startup' }));
  assert.equal(part.status, 0, part.stderr);
  assert.match(JSON.parse(part.stdout).hookSpecificOutput.additionalContext, /^Balaur context part 2 of /);
  for (const args of [['session-start', '--part', String(CLAUDE_PARTS + 1)], ['session-start', '--nope'], ['prompt-submit', '--part', '1']]) {
    const wrong = call(['hook', ...args], {}, '{}');
    assert.equal(wrong.status, 0);
    assert.deepEqual(JSON.parse(wrong.stdout), {}, args.join(' '));
    assert.match(wrong.stderr, /Usage/);
  }
});

test('a full-v4 ticket gets the plain Now card and Resume', (t) => {
  const s = setup(t, { workflow: 'full-v4' });
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8')
    .replace('## 📍 Now', '## Now').replace(/- \*\*(\w+):\*\*/g, '- $1:'));
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  s.move(folder, { record: false });
  const v4 = ticketOf(run({ cwd: folder, prompt: '' }).additionalContext);
  assert.match(v4, /workflow full-v4\./);
  assert.match(v4, /2\. Load the ticket skill and follow Resume\./);
  assert.match(v4, /Now card from the README:\n- State: 🟡 needs-me\n- Phase: plan\n- Next: Approve Planned\?/);
  assert.doesNotMatch(v4, /legacy/);
  assert.deepEqual(nowCard('# A\n\n## Now\n\n- State: ▶️ active\n- Waiting on: nobody\n\n## Files\n').fields, { state: '▶️ active', 'waiting on': 'nobody' });
});

test('the session start hook writes no file: no session list, and no state in the git folder', (t) => {
  const s = setup(t);
  for (let part = 1; part <= CLAUDE_PARTS; part++) sessionStart({ cwd: s.app, source: 'startup', prompt: 'Resume APP-7', title: '' }, { cli, env, part });
  assert.ok(!existsSync(path.join(s.app, '.git', 'balaur')) && !existsSync(path.join(s.wiki, 'raw')), 'no state folder and no session list file');
});

test('a local key L-<n> is seen: open, closed, and unknown', (t) => {
  const s = setup(t);
  const folder = s.worktree('l-3-local-work', 'L-3-local-work');
  const dir = path.join(folder, 'wiki', 'tickets', 'l-3');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'README.md'), readFileSync(s.readme, 'utf8').replaceAll('APP-7', 'L-3').replace('worktree: ""', `worktree: "${folder.replaceAll('\\', '/')}"`).replace('branch: ""', 'branch: "L-3-local-work"'));
  const start = (cwd, prompt) => sessionStart({ cwd, source: 'startup', prompt }, { cli, env, part: 1 }).hookSpecificOutput.additionalContext;
  assert.match(start(folder, ''), /Balaur ticket session: L-3, state .*follow Resume/s, 'the worktree finds the open local ticket');
  assert.match(start(s.app, 'work on L-3'), /Balaur ticket session: L-3/, 'the first prompt finds it');
  assert.match(promptSubmit({ cwd: s.app, prompt: 'Resume L-3 please', title: '' }, { cli, env }).hookSpecificOutput.additionalContext, /Balaur ticket session: L-3/, 'a later prompt finds it');
  // A closed local ticket gets the closed line.
  mkdirSync(path.join(s.wiki, 'tickets'), { recursive: true });
  writeFileSync(path.join(s.wiki, 'tickets', 'l-5.md'), '# L-5 Done local work\n');
  assert.match(start(s.app, 'start L-5'), /Balaur: L-5 is a closed ticket\. Its summary page is .*l-5\.md/);
  assert.deepEqual(promptSubmit({ cwd: s.app, prompt: 'start L-5', title: '' }, { cli, env }), {});
  // An unknown local key is never a new ticket.
  assert.ok(!start(s.app, 'start L-4').includes(TICKET), 'the first prompt');
  assert.deepEqual(promptSubmit({ cwd: s.app, prompt: 'start L-4', title: '' }, { cli, env }), {}, 'a later prompt');
  assert.ok(start(s.app, 'start GH-9').includes(TICKET), 'a key of another system starts at the first prompt');
});

test('the session start hook writes the git pre-push hook file of a repository with wiki/balaur, in part 1 only', (t) => {
  const s = setup(t);
  const file = path.join(s.app, '.git', 'hooks', 'pre-push');
  const start = (cwd, part = 1) => sessionStart({ cwd, source: 'startup', prompt: 'hello' }, { cli, env, part });
  start(s.app, 2);
  start(s.app, 3);
  assert.equal(existsSync(file), false, 'Only part 1 writes the file.');
  start(s.app);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.includes(`# balaur-root: ${pluginDir}\n`), text);
  assert.ok(text.includes('exec node "$cli" pre-push "$@"'), text);
  // A session in a linked work tree writes the same file: the hook folder is in the common git folder.
  rmSync(file);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  start(path.join(folder, 'wiki'));
  assert.equal(readFileSync(file, 'utf8'), text);
  assert.equal(existsSync(path.join(folder, '.git', 'hooks')), false);
  // An old Balaur file is written again, and the hook of another tool stays.
  writeFileSync(file, text.replace(pluginDir, '/old/plugin'));
  start(s.app);
  assert.equal(readFileSync(file, 'utf8'), text);
  writeFileSync(file, '#!/bin/sh\nexit 0\n');
  start(s.app);
  assert.equal(readFileSync(file, 'utf8'), '#!/bin/sh\nexit 0\n', 'The hook of another tool is not replaced.');
  // A repository with no wiki/balaur gets no hook file.
  const plain = path.join(s.root, 'plain');
  mkdirSync(plain);
  git(plain, 'init', '-q', '-b', 'main');
  start(plain);
  assert.equal(existsSync(path.join(plain, '.git', 'hooks', 'pre-push')), false);
});

test('a hook event with no folder writes no hook file, also when the folder of the process is a repository with wiki/balaur', (t) => {
  const s = setup(t);
  const file = path.join(s.app, '.git', 'hooks', 'pre-push');
  // The hook process runs in the repository, as a test run does in a checkout that uses Balaur. The event names no folder.
  for (const input of ['{bad', '{}', '', JSON.stringify({ cwd: '', source: 'startup' })]) {
    const result = spawnSync(process.execPath, [cli, 'hook', 'session-start'], { cwd: s.app, input, encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(file), false, `input ${JSON.stringify(input)}`);
  }
  assert.deepEqual(sessionStart(null, { cli, env, part: 1 }), {});
  assert.equal(existsSync(file), false);
  // The checkout of these tests: its hook file is the same before and after the same call from the folder of the tests.
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  const own = common.status === 0 ? path.join(common.stdout.trim(), 'hooks', 'pre-push') : '';
  const read = () => (own && existsSync(own) ? readFileSync(own, 'utf8') : null);
  const before = read();
  spawnSync(process.execPath, [cli, 'hook', 'session-start'], { input: '{bad', encoding: 'utf8', env });
  spawnSync(process.execPath, [cli, 'hook', 'session-start'], { input: '{}', encoding: 'utf8', env });
  assert.equal(read(), before, 'A test run changes no hook file of its own checkout.');
  // With a folder in the event, the same call writes the file: the check above can fail.
  const real = spawnSync(process.execPath, [cli, 'hook', 'session-start'], { cwd: os.tmpdir(), input: JSON.stringify({ cwd: s.app }), encoding: 'utf8', env });
  assert.equal(real.status, 0, real.stderr);
  assert.equal(existsSync(file), true);
});

test('the Claude Code session start hook refreshes an old status line shim, and never creates one', (t) => {
  const w = setup(t);
  const data = path.join(w.root, 'plugin-data');
  const shim = path.join(data, 'statusline.mjs');
  const claude = (extra) => sessionStart({ cwd: w.app, prompt: 'hello' }, { cli, env: { ...env, ...extra }, part: 1 });
  claude({ CLAUDE_PLUGIN_DATA: '' });
  claude({ CLAUDE_PLUGIN_DATA: data });
  assert.equal(existsSync(shim), false, 'no CLAUDE_PLUGIN_DATA, or no shim: nothing is created');
  mkdirSync(data, { recursive: true });
  writeFileSync(shim, `// old\n// balaur-root: ${path.join(w.root, 'old-plugin')}\n`);
  claude({ CLAUDE_PLUGIN_DATA: '' });
  assert.match(readFileSync(shim, 'utf8'), /^\/\/ old\n/, 'no CLAUDE_PLUGIN_DATA: nothing is written');
  sessionStart({ cwd: w.app, prompt: 'hello' }, { cli, env: { ...env, CLAUDE_PLUGIN_DATA: data }, part: 2 });
  assert.match(readFileSync(shim, 'utf8'), /^\/\/ old\n/, 'only part 1 refreshes');
  claude({ CLAUDE_PLUGIN_DATA: data });
  const text = readFileSync(shim, 'utf8');
  assert.ok(text.includes(`// balaur-root: ${pluginDir}\n`), text);
  assert.ok(!existsSync(`${shim}.${process.pid}.tmp`), 'no temporary file stays');
  claude({ CLAUDE_PLUGIN_DATA: data });
  assert.equal(readFileSync(shim, 'utf8'), text, 'the same root: no change');
});

test('the prompt hook keeps the ticket title in a ticket worktree, and the key path does not run there', (t) => {
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  s.move(folder);
  const TITLE = 'APP-7 - 🟡 - Doc import error telemetry';
  const call = (prompt, title = '', cwd = folder) => promptSubmit({ cwd, prompt, title }, { cli, env });
  assert.deepEqual(call('no key in this prompt'), { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', sessionTitle: TITLE } }, 'No custom title: the title with the key and the state emoji, and no additionalContext.');
  assert.deepEqual(call('go on', 'APP-7 - ▶️ - Old words').hookSpecificOutput, { hookEventName: 'UserPromptSubmit', sessionTitle: TITLE }, 'A Balaur title of the same ticket with another emoji is corrected.');
  assert.deepEqual(call('go on', TITLE), {}, 'The same title gives {}.');
  assert.deepEqual(call('go on', 'My own name'), {}, 'A custom title stays.');
  assert.equal(call('Start APP-99 now').hookSpecificOutput.sessionTitle, TITLE, 'A prompt that names another key gives the title of the worktree ticket.');
  assert.equal(call('Start APP-99 now').hookSpecificOutput.additionalContext, undefined);
  assert.deepEqual(call('Start APP-99 now', TITLE), {}, 'A prompt that names another key starts no other ticket.');
  // The main checkout on a ticket branch: no title from the folder path.
  assert.deepEqual(call('no key in this prompt', '', s.app), {});
  // A closed ticket gives no title.
  writeFileSync(s.readme, readFileSync(s.readme, 'utf8').replace('state: needs-me', 'state: done'));
  assert.deepEqual(call('no key in this prompt'), {}, 'A ticket with state done gives no title.');
});

test('the prompt hook corrects a Balaur title of another key that is not an open ticket, in a ticket worktree', (t) => {
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  const original = readFileSync(s.readme, 'utf8');
  s.move(folder);
  const TITLE = 'APP-7 - 🟡 - Doc import error telemetry';
  const call = (title) => promptSubmit({ cwd: folder, prompt: 'go on', title }, { cli, env });
  assert.equal(call('L-3 - ▶️ - ADHD switch kit').hookSpecificOutput.sessionTitle, TITLE, 'A Balaur title of a key with no open ticket is corrected.');
  assert.deepEqual(call('L-3 notes'), {}, 'A title with no Balaur shape stays.');
  assert.deepEqual(call('Review - 🟡 - Dana'), {}, 'A first segment that is no key stays.');
  const other = path.join(s.wiki, 'tickets', 'app-8');
  mkdirSync(other, { recursive: true });
  writeFileSync(path.join(other, 'README.md'), original.replaceAll('APP-7', 'APP-8'));
  assert.deepEqual(call('APP-8 - ⏳ - Other work'), {}, 'A Balaur title of another open ticket stays.');
  assert.equal(call('app-9 - ▶️ - Old').hookSpecificOutput.sessionTitle, TITLE, 'The key compare ignores the case and the key has no open ticket.');
  // Two open tickets with the same worktree: no title.
  writeFileSync(path.join(other, 'README.md'), readFileSync(s.readme, 'utf8').replaceAll('APP-7', 'APP-8'));
  assert.deepEqual(call(''), {}, 'Two open tickets with one worktree give {}.');
});

test('the prompt hook does not throw when the tickets folder cannot be read in a worktree', (t) => {
  if (process.getuid?.() === 0) return t.skip('needs a process that is not root');
  const s = setup(t);
  const folder = s.worktree('app-7-doc-import', 'APP-7-doc-import');
  const dir = path.join(s.wiki, 'tickets');
  chmodSync(dir, 0o000);
  try {
    assert.doesNotThrow(() => promptSubmit({ cwd: folder, prompt: 'go on', title: '' }, { cli, env }));
  } finally { chmodSync(dir, 0o755); }
});
