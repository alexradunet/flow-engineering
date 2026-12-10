import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { guardActions, guardMode, preTool, preToolFailure, preToolOutput, readToolEvent, shellCommands } from '../plugins/balaur/scripts/lib/guard.mjs';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { seed } from '../plugins/balaur/scripts/lib/setup.mjs';
import { setValues } from '../plugins/balaur/scripts/lib/config-write.mjs';
import { hookArgs, parseArgs } from '../plugins/balaur/scripts/balaur.mjs';
import { BALAUR_VALUE_OPTIONS } from '../plugins/balaur/scripts/lib/cli-options.mjs';

// The gate guard in a session is the PreToolUse hook. It asks for an approval command, and for a push it keeps 2 small checks:
// a push that skips the git hooks is denied, and the git pre-push hook file is made current. The gates of a push are the work of
// the git pre-push hook: tests/pre-push.test.mjs. All other commands, folders, and failures let the tool run.
// The tests read no Git config of the user or of the machine: a core.hooksPath there changes the state of the git pre-push hook file.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_SYSTEM = '/dev/null';
const cli = fileURLToPath(new URL('../plugins/balaur/scripts/balaur.mjs', import.meta.url));
const templates = path.join(path.dirname(path.dirname(cli)), 'templates', 'config');
const env = { ...process.env, BALAUR_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'balaur-guard-data-')) };

function git(cwd, ...args) {
  const result = spawnSync('git', ['-C', cwd, '-c', 'user.name=Balaur Test', '-c', 'user.email=balaur@example.test', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

/** A repository with a tracked wiki/balaur/config, a ticket worktree, and one full-v4 ticket with no approval in wiki/tickets of the worktree. */
function setup(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-guard-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = path.join(root, 'app');
  mkdirSync(app);
  git(app, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(app, 'a.txt'), 'a\n');
  seed(resolve({ cwd: app }), templates);
  git(app, 'add', '-A');
  git(app, 'commit', '-q', '-m', 'init');
  const worktree = path.join(`${app}.worktrees`, 'app-7-doc-import');
  git(app, 'worktree', 'add', '-q', '-b', 'users/a/APP-7-doc-import', worktree);
  const dir = path.join(worktree, 'wiki', 'tickets', 'app-7');
  mkdirSync(dir, { recursive: true });
  const readme = path.join(dir, 'README.md');
  writeFileSync(readme, [
    '---', 'type: ticket', 'key: APP-7', 'title: Doc import error telemetry', 'short: Doc import error telemetry',
    'workflow: full-v4', 'phase: start', 'state: active', 'next: Continue', 'branch: "users/a/APP-7-doc-import"',
    `worktree: "${worktree}"`, 'changes: []', 'people: []', 'gates:',
    '  - { name: Planned?, doc: plan.md, need: required, status: todo }', '  - { name: Shippable?, doc: review.md, need: required, status: todo }', '  - { name: Learned?, need: required, status: todo }',
    'updated: 2026-11-17', '---', '# APP-7', '', '## Now', '', '- State: ▶️ active', '',
  ].join('\n'));
  return { root, app, worktree, dir, readme };
}

const run = (cwd, command) => preTool({ cwd, command }, { env });
// Only the environment of the hook loosens the guard to `ask`.
const runAsk = (cwd, command, mode) => preTool({ cwd, command, mode }, { env: { ...env, BALAUR_GATE_GUARD: 'ask' } });

/** Sets config values, as the user does in setup. The guard reads the config of the work tree of the push, so both trees get them. */
function seedConfig(s, values = []) {
  if (values.length) for (const top of [s.app, s.worktree].filter((dir) => existsSync(configDirOf(dir)))) setValues(configDirOf(top), values);
}
const configDirOf = (top) => path.join(top, 'wiki', 'balaur', 'config');

test('shellCommands splits a line into commands and keeps quoted words and Windows paths', () => {
  assert.deepEqual(shellCommands('git  push -u origin "my branch" && echo done'), [['git', 'push', '-u', 'origin', 'my branch'], ['echo', 'done']]);
  assert.deepEqual(shellCommands("git commit -m 'fix; then push'\ngit status | cat"), [['git', 'commit', '-m', 'fix; then push'], ['git', 'status'], ['cat']]);
  assert.deepEqual(shellCommands('cd C:\\dev\\app; git push'), [['cd', 'C:\\dev\\app'], ['git', 'push']]);
  assert.deepEqual(shellCommands('cd "C:\\Program Files\\app" && git push'), [['cd', 'C:\\Program Files\\app'], ['git', 'push']]);
  assert.deepEqual(shellCommands('cd my\\ folder'), [['cd', 'my folder']]);
  assert.deepEqual(shellCommands('echo "say \\"hi\\"" \'\''), [['echo', 'say "hi"', '']]);
  assert.deepEqual(shellCommands(''), []);
  assert.deepEqual(shellCommands(null), []);
});

test('shellCommands reads the text of a heredoc as data, not as commands', () => {
  // Found in GH-2: a journal entry in a heredoc named a push in backticks, and the guard denied a push.
  assert.deepEqual(shellCommands("cat >> j.md <<'EOF'\nNo rule for `git push`.\ngit push\nEOF\ngit status"), [['cat', '>>', 'j.md'], ['git', 'status']]);
  assert.deepEqual(shellCommands('cat <<EOF > out.md && echo ok\ngit push\nEOF\necho next'), [['cat', '>', 'out.md'], ['echo', 'ok'], ['echo', 'next']]);
  assert.deepEqual(shellCommands('cat <<"END"\ngh pr create\nEND'), [['cat']]);
  assert.deepEqual(shellCommands('cat<<-EOF\n\tgit push\n\tEOF\ngit push'), [['cat'], ['git', 'push']], '<<- ends at a line with leading tabs.');
  assert.deepEqual(shellCommands('cat <<A <<B\ngit push\nA\ngit push\nB\necho done'), [['cat'], ['echo', 'done']], 'Two heredocs on one line.');
  assert.deepEqual(shellCommands('cat <<EOF\r\ngit push\r\nEOF\r\ngit status'), [['cat'], ['git', 'status']], 'CRLF lines.');
  assert.deepEqual(shellCommands('cat <<EOF\ngit push'), [['cat']], 'A heredoc with no end line runs to the end.');
  assert.deepEqual(shellCommands('grep x <<< "git push" && git push'), [['grep', 'x', 'git push'], ['git', 'push']], 'A here-string is one word.');
  assert.deepEqual(shellCommands('echo "a << b" && git push'), [['echo', 'a << b'], ['git', 'push']], 'Quoted << is text.');
  assert.deepEqual(shellCommands('echo $((1<<2))\ngit push').at(-1), ['git', 'push'], 'A shift is not a heredoc, so the push stays visible.');
  // Found by the adversarial review of GH-2: these inputs hid a command that bash runs.
  assert.deepEqual(shellCommands('echo $((a<<b))\ngit push').at(-1), ['git', 'push'], 'A shift with a name operand.');
  assert.deepEqual(shellCommands('echo $(( 1 << n ))\ngit push').at(-1), ['git', 'push']);
  assert.deepEqual(shellCommands('echo \\<<EOF\ngit push').at(-1), ['git', 'push'], 'An escaped < starts no heredoc.');
  assert.deepEqual(shellCommands('echo hi # <<EOF\ngit push'), [['echo', 'hi'], ['git', 'push']], 'A comment starts no heredoc.');
  assert.deepEqual(shellCommands("bash <<'EOF'\ngit push\nEOF"), [['bash'], ['git', 'push'], ['EOF']], 'A shell runs the heredoc text, so it stays as commands.');
  assert.deepEqual(shellCommands('cat <<EOF | sh\ngh issue comment 7\nEOF').slice(0, 3), [['cat'], ['sh'], ['gh', 'issue', 'comment', '7']]);
  assert.deepEqual(shellCommands('echo a#b "#c"'), [['echo', 'a#b', '#c']], 'A # inside a word or in quotes is text.');
});

test('guardActions finds each push, also a dry run, and it reads no folder and no refspec', () => {
  const base = path.resolve('/base');
  const kinds = (line) => guardActions(line, base).map((action) => action.kind);
  for (const line of ['git push', 'git push -u origin users/a/APP-7', 'FOO=1 git push', 'sudo git push --force', 'git -c a=b push', 'echo start && git push 2>&1 | tail -3', 'echo $(git push)', '/usr/bin/git push',
    'git push --dry-run', 'git push -n origin x', 'git -C ../wt push', 'cd sub/dir && git push', 'git --git-dir /x/.git push', 'git push origin --delete old', 'git push -o -n origin x']) {
    assert.deepEqual(kinds(line), ['push'], line);
  }
  for (const line of ['git stash push', 'git commit -m "push later"', 'echo "git push"', 'git status', 'gh pr view 3', 'gh pr list', 'gh pr create -t T', 'npm run push', 'git log --grep push', 'git -C push status', 'git -c alias.p=status p', 'git -c core.hooksPath=/x status', 'git commit --no-verify -m x']) {
    assert.deepEqual(kinds(line), [], line);
  }
  // The action of a push has the session folder and the bypass form. The folder of cd or git -C is not read: Git runs the pre-push hook in the repository of the push.
  assert.deepEqual(guardActions('git -C ../wt push origin HEAD:main', base), [{ kind: 'push', cwd: base, bypass: '' }]);
  assert.deepEqual(guardActions('cd sub/dir && git push; cd .. && gh pr create', base), [{ kind: 'push', cwd: base, bypass: '' }]);
  assert.deepEqual(guardActions('git -c alias.p=push p origin x', base), [{ kind: 'push', cwd: base, bypass: '' }], 'An alias that the line gives for push is a push.');
});

test('a push in a form that runs no git hook has a bypass form, and each other push has none', () => {
  const bypass = (line) => guardActions(line, '/x').filter((action) => action.kind === 'push').map((action) => action.bypass);
  const forms = {
    'git push --no-verify': '--no-verify',
    'git push origin x --no-verify': '--no-verify',
    'git push --no-verif origin x': '--no-verify',
    'git push --no-veri': '--no-verify',
    'git -c core.hooksPath=/dev/null push': 'the git option -c core.hooksPath',
    'git -c CORE.HOOKSPATH=/x push origin x': 'the git option -c CORE.HOOKSPATH',
    'git -c core.hookspath= push': 'the git option -c core.hookspath',
    'git --config-env=core.hooksPath=X push': 'the git option -c core.hooksPath',
    'git --config-env core.hooksPath=X push': 'the git option -c core.hooksPath',
    'git -c include.path=/tmp/c push': 'the git option -c include.path',
    'git -c includeIf.gitdir:/x/.path=/tmp/c push': 'the git option -c includeIf.gitdir:/x/.path',
    'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git push': 'the variable GIT_CONFIG_COUNT',
    'env GIT_CONFIG_PARAMETERS="\'core.hooksPath=/x\'" git push': 'the variable GIT_CONFIG_PARAMETERS',
    'GIT_CONFIG_GLOBAL=/tmp/c git push origin x': 'the variable GIT_CONFIG_GLOBAL',
    "git -c alias.p='push --no-verify' p origin x": '--no-verify',
    'git -c alias.p=push p --no-verify origin x': '--no-verify',
    'sudo -u x timeout 5 git push --no-verify': '--no-verify',
    'echo "$(git push --no-verify)"': '--no-verify',
    'if true; then git -c core.hooksPath=/x push; fi': 'the git option -c core.hooksPath',
    // The plumbing commands of a push run no pre-push hook (the code review of L-7, M2).
    'git send-pack origin HEAD:refs/heads/z': 'git send-pack',
    'git -C /x send-pack /r/origin.git abc123:refs/heads/z': 'git send-pack',
    'git http-push https://example.test/r.git HEAD': 'git http-push',
  };
  for (const [line, form] of Object.entries(forms)) assert.deepEqual(bypass(line), [form], line);
  for (const line of ['git push', 'git push origin x', 'git push --verify origin x', 'git push --no-verbose origin x', 'git -c user.name=x push', 'FOO=1 git push', 'git push origin GIT_CONFIG_COUNT=1', 'git -C /x push --force']) {
    assert.deepEqual(bypass(line), [''], line);
  }
});

test('readToolEvent reads the command of a Claude Code event and ignores a tool call without a command', () => {
  assert.deepEqual(readToolEvent('{"cwd":"/x","tool_name":"Bash","tool_input":{"command":"git push"}}'), { cwd: '/x', command: 'git push', mode: '' });
  assert.deepEqual(readToolEvent('{"cwd":"/x","permission_mode":"bypassPermissions","tool_name":"Bash","tool_input":{"command":"git push"}}'), { cwd: '/x', command: 'git push', mode: 'bypassPermissions' });
  for (const raw of ['', '{bad', '[1]', '{"tool_name":"Edit","tool_input":{"file_path":"a"}}', '{"tool":"bash","args":{"command":"git push"}}', '{"tool_input":{"command":"  "}}']) {
    assert.equal(readToolEvent(raw), null, raw);
  }
});

test('a plain push gets no verdict in a session: the git pre-push hook checks its gates, and the hook file is made current first', (t) => {
  const s = setup(t);
  const file = path.join(s.app, '.git', 'hooks', 'pre-push');
  assert.equal(existsSync(file), false);
  assert.equal(run(s.worktree, 'git push -u origin users/a/APP-7-doc-import'), null, 'The ticket has no approval: the hook file denies the push, not this hook.');
  assert.match(readFileSync(file, 'utf8'), /^# balaur-root: /m, 'The PreToolUse hook wrote the hook file before the push.');
  for (const command of ['git push', 'git push origin HEAD:main', 'git push --all origin', 'git push --dry-run', `cd "${s.app}" && git push`]) assert.equal(run(s.worktree, command), null, command);
  for (const command of ['git status', 'git stash push', 'npm test', 'git commit -m "push"', 'git commit --no-verify -m x', 'gh pr create -t T']) assert.equal(run(s.worktree, command), null, command);
  assert.equal(preTool(null, { env }), null);
  assert.equal(existsSync(path.join(s.app, '.git', 'balaur')), false, 'The hook keeps no state in the git folder: Balaur 0.7.0 has no list of seen tickets.');
  // A command that is no push writes no hook file.
  rmSync(file);
  run(s.worktree, 'git status');
  assert.equal(existsSync(file), false);
  // An event with no folder writes no hook file: the folder of the hook process is no session folder.
  assert.equal(preTool({ cwd: '', command: 'git push' }, { env }), null);
  assert.equal(existsSync(file), false);
});

test('a push is denied when Balaur cannot make the hook file current: the hook of another tool, and core.hooksPath', (t) => {
  const s = setup(t);
  const file = path.join(s.app, '.git', 'hooks', 'pre-push');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, '#!/bin/sh\nexit 0\n');
  const foreign = run(s.worktree, 'git push');
  assert.equal(foreign?.decision, 'deny');
  assert.match(foreign.reason, /^Balaur gate guard: the git pre-push hook of Balaur cannot check this push\. .*pre-push is the hook of another tool, and Balaur does not replace it\..* Do not run the command in another form\. Tell the user what is wrong\.$/);
  assert.equal(readFileSync(file, 'utf8'), '#!/bin/sh\nexit 0\n');
  assert.equal(runAsk(s.worktree, 'git push').decision, 'ask');
  assert.equal(preTool({ cwd: s.worktree, command: 'git push' }, { env: { ...env, BALAUR_GATE_GUARD: 'off' } }), null);
  assert.equal(run(s.worktree, 'git status'), null, 'Only a push is stopped.');
  rmSync(file);
  git(s.app, 'config', 'core.hooksPath', '.husky');
  const moved = run(s.app, 'git push origin main');
  assert.equal(moved?.decision, 'deny');
  assert.match(moved.reason, /core\.hooksPath is \.husky, so Git does not run/);
  assert.equal(existsSync(file), false);
  git(s.app, 'config', '--unset', 'core.hooksPath');
  // A linked work tree can have its own core.hooksPath (the code review of L-7, M3): the value of the work tree of the session counts.
  git(s.app, 'config', 'extensions.worktreeConfig', 'true');
  git(s.worktree, 'config', '--worktree', 'core.hooksPath', '/dev/null');
  const own = run(s.worktree, 'git push');
  assert.equal(own?.decision, 'deny');
  assert.match(own.reason, /core\.hooksPath is \/dev\/null, so Git does not run/);
  assert.equal(run(s.app, 'git push origin main'), null, 'The main checkout has no such value.');
  git(s.worktree, 'config', '--worktree', '--unset', 'core.hooksPath');
  // An old Balaur file is written again, with no verdict.
  writeFileSync(file, '#!/bin/sh\n# balaur-root: /old/plugin\nexit 0\n');
  assert.equal(run(s.worktree, 'git push'), null);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /old\/plugin/);
});

test('a push that skips the git hooks is denied in a repository that uses Balaur, and nowhere else', (t) => {
  const s = setup(t);
  const commands = ['git push --no-verify', 'git push --no-verify origin users/a/APP-7-doc-import', 'git -c core.hooksPath=/dev/null push', 'git send-pack origin HEAD:refs/heads/z',
    'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null git push', "git -c alias.p='push --no-verify' p", 'git push --no-verify --dry-run origin HEAD:refs/heads/probe'];
  for (const command of commands) {
    for (const cwd of [s.worktree, s.app, path.join(s.app, 'wiki')]) {
      const verdict = run(cwd, command);
      assert.equal(verdict?.decision, 'deny', `${command} in ${cwd}`);
      assert.equal(verdict.key, '');
      assert.match(verdict.reason, /^Balaur gate guard: this push skips the git hooks \(.+\), and the Balaur pre-push hook checks the gates of a push there\. Do not run the command in another form\. Tell the user what is wrong\.$/);
    }
  }
  assert.match(run(s.worktree, 'git push --no-verify').reason, /skips the git hooks \(--no-verify\)/);
  assert.match(run(s.worktree, 'git -c core.hooksPath=/x push').reason, /\(the git option -c core\.hooksPath\)/);
  assert.equal(existsSync(path.join(s.app, '.git', 'hooks', 'pre-push')), false, 'A denied push writes no hook file.');
  // The repository of the session folder counts: a cd or git -C in the line is not read.
  const other = path.join(s.root, 'other');
  mkdirSync(other);
  git(other, 'init', '-q', '-b', 'main');
  assert.equal(run(s.worktree, `cd ${other} && git push --no-verify`)?.decision, 'deny', 'A session in a Balaur repository: the folder of cd is not read.');
  assert.equal(run(other, 'git push --no-verify'), null, 'A repository with no wiki/balaur.');
  assert.equal(run(other, 'git push'), null);
  assert.equal(run(other, `git -C ${s.worktree} push --no-verify`), null, 'A named gap: a session outside the repository.');
  assert.equal(run(s.root, 'git push --no-verify'), null, 'A folder outside a repository.');
  assert.equal(existsSync(path.join(other, '.git', 'hooks', 'pre-push')), false, 'No hook file in a repository that does not use Balaur.');
  // A work tree with no wiki/balaur, in a repository whose main checkout has it.
  const bare = path.join(s.root, 'no-wiki-tree');
  git(s.app, 'worktree', 'add', '-q', '-b', 'users/a/no-wiki', bare, 'main');
  git(bare, 'rm', '-r', '-q', 'wiki');
  git(bare, 'commit', '-q', '-m', 'no wiki here');
  assert.equal(run(bare, 'git push --no-verify')?.decision, 'deny');
});

test('in bypassPermissions the host shows no prompt, so each ask becomes a deny', (t) => {
  const s = setup(t);
  const approval = `node ${cli} gate-approve app-7 planned --answer approve`;
  const mode = (permission) => preTool({ cwd: s.worktree, command: approval, mode: permission }, { env });
  assert.equal(mode('default').decision, 'ask');
  assert.equal(mode('').decision, 'ask', 'A host that gives no mode keeps the ask.');
  assert.equal(mode('acceptEdits').decision, 'ask');
  const deny = mode('bypassPermissions');
  assert.equal(deny.decision, 'deny');
  assert.match(deny.reason, /^Balaur gate guard: this command is an approval: `balaur\.mjs gate-approve`/);
  assert.match(deny.reason, /This session runs in bypassPermissions mode, so the host shows the user no prompt for it\. Do not run the command in another form\. Show the user the text and the exact command/);
  const asks = setup(t);
  assert.equal(runAsk(asks.worktree, 'git push --no-verify', 'default').decision, 'ask', 'The ask mode gives a prompt for a push that skips the git hooks.');
  const push = runAsk(asks.worktree, 'git push --no-verify', 'bypassPermissions');
  assert.equal(push.decision, 'deny', 'The ask mode of a push also needs a prompt.');
  assert.match(push.reason, /this push skips the git hooks \(--no-verify\)/);
  assert.equal(preTool({ cwd: s.worktree, command: 'git status', mode: 'bypassPermissions' }, { env }), null);
});

test('the Claude Code output format, and no verdict gives an empty object', () => {
  const verdict = { decision: 'deny', key: 'APP-7', reason: 'Balaur gate guard: text.' };
  assert.deepEqual(preToolOutput(null), {});
  assert.deepEqual(preToolOutput(verdict), { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Balaur gate guard: text.' } });
  assert.deepEqual(hookArgs(['hook', 'pre-tool']), { name: 'pre-tool', part: 1 });
  assert.equal(hookArgs(['hook', 'pre-tool', '--part', '1']), null);
});

test('balaur.mjs hook pre-tool always exits 0 with JSON', (t) => {
  const s = setup(t);
  const call = (input, ...args) => spawnSync(process.execPath, [cli, 'hook', 'pre-tool', ...args], { input, encoding: 'utf8', env: { ...env, CLAUDECODE: '' } });
  const claude = call(JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command: 'git push --no-verify' } }));
  assert.equal(claude.status, 0, claude.stderr);
  assert.equal(JSON.parse(claude.stdout).hookSpecificOutput.permissionDecision, 'deny');
  assert.match(JSON.parse(claude.stdout).hookSpecificOutput.permissionDecisionReason, /^Balaur gate guard: this push skips the git hooks/);
  const plain = call(JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command: 'git push' } }));
  assert.deepEqual(JSON.parse(plain.stdout), {}, 'A plain push gets no decision: the git pre-push hook checks it.');
  const other = call(JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command: 'git push --no-verify' } }), '--part', '1');
  assert.equal(other.status, 0, other.stderr);
  assert.deepEqual(JSON.parse(other.stdout), {}, 'An option that pre-tool does not take gives no decision.');
  assert.match(other.stderr, /Usage/);
  const write = (permission_mode) => JSON.parse(call(JSON.stringify({ cwd: s.worktree, permission_mode, tool_name: 'Bash', tool_input: { command: `node ${cli} gate-approve app-7 planned --answer approve` } })).stdout).hookSpecificOutput.permissionDecision;
  assert.equal(write('default'), 'ask');
  assert.equal(write('bypassPermissions'), 'deny', 'The CLI passes the permission mode to the guard.');
  for (const input of ['{bad', '', JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command: 'git status' } })]) {
    const quiet = call(input);
    assert.equal(quiet.status, 0);
    assert.deepEqual(JSON.parse(quiet.stdout), {});
  }
});

const APPROVE = () => `node ${cli} gate-approve app-7 planned --answer approve`;

test('guardActions gives an approve action for gate-approve, in each launcher form, and none for trust', () => {
  const cwd = '/x';
  const kinds = (line) => guardActions(line, cwd).map((a) => a.kind);
  assert.deepEqual(guardActions('node /p/scripts/balaur.mjs gate-approve app-7 planned --answer "approve planned" --method chat', cwd),
    [{ kind: 'approve', cwd, command: 'gate-approve', key: 'app-7', gate: 'planned', answer: 'approve planned' }]);
  assert.deepEqual(kinds('node /p/balaur.mjs --wiki /w trust approve config/repo.md=abcdef123456'), [], 'Balaur 14.1.0 has no trust command.');
  assert.deepEqual(kinds('balaur gate-approve app-7 planned --answer approve'), ['approve']);
  assert.deepEqual(kinds('/home/a/bin/balaur gate-approve app-7 planned --answer approve'), ['approve']);
  assert.deepEqual(kinds('C:\\balaur\\balaur.mjs gate-approve app-7 planned --answer approve'), ['approve']);
  assert.deepEqual(kinds('BALAUR_X=1 sudo node /p/balaur.mjs gate-approve a b --answer x'), ['approve']);
  // No verdict for a dry run, a help call, and a command that only names the words.
  assert.deepEqual(kinds('node /p/balaur.mjs gate-approve app-7 planned --answer approve --dry-run'), []);
  assert.deepEqual(kinds('node /p/balaur.mjs gate-approve --help'), []);
  assert.deepEqual(kinds('balaur gate-approve -h'), []);
  assert.deepEqual(kinds('grep gate-approve plugins/balaur/scripts/balaur.mjs'), []);
  assert.deepEqual(kinds('node /p/balaur.mjs lint app-7'), []);
  // A quoted --answer that holds "--dry-run" is one word, so it is still an approval.
  assert.deepEqual(kinds('node /p/balaur.mjs gate-approve app-7 planned --answer "approve --dry-run"'), ['approve']);
});

test('preTool asks for an approval command in a ticket worktree, in the main checkout, and with the guard off', (t) => {
  const s = setup(t);
  const check = (verdict, text) => {
    assert.equal(verdict?.decision, 'ask');
    assert.match(verdict.reason, /^Balaur gate guard: /);
    assert.match(verdict.reason, text);
    assert.match(verdict.reason, /Allow it only if you gave this answer yourself\./);
  };
  // The folder is a ticket worktree or the main checkout.
  check(run(s.worktree, APPROVE()), /gate-approve.*planned.*app-7.*"approve"/);
  check(run(s.app, APPROVE()), /gate-approve/);
  check(run(s.worktree, 'balaur gate-approve app-7 planned --answer approve'), /gate-approve/);
  // A folder with no repository, no ticket, and no wiki.
  const bare = mkdtempSync(path.join(os.tmpdir(), 'balaur-guard-bare-'));
  t.after(() => rmSync(bare, { recursive: true, force: true }));
  check(run(bare, APPROVE()), /gate-approve/);
  // BALAUR_GATE_GUARD=off does not turn it off.
  const offEnv = { ...env, BALAUR_GATE_GUARD: 'off' };
  const off = setup(t);
  assert.equal(run(off.worktree, 'git push --no-verify origin users/a/APP-7-doc-import').decision, 'deny');
  assert.equal(preTool({ cwd: off.worktree, command: 'git push --no-verify origin users/a/APP-7-doc-import' }, { env: offEnv }), null, 'Control: the push checks are off.');
  check(preTool({ cwd: off.worktree, command: APPROVE() }, { env: offEnv }), /gate-approve/);
});

test('preTool denies an approval command in bypassPermissions and gives no verdict for the read forms', (t) => {
  const s = setup(t);
  const verdict = preTool({ cwd: s.worktree, command: APPROVE(), mode: 'bypassPermissions' }, { env });
  assert.equal(verdict.decision, 'deny');
  assert.match(verdict.reason, /gate-approve/);
  assert.match(verdict.reason, /run it in a terminal/);
  assert.equal(preTool({ cwd: s.worktree, command: APPROVE(), mode: 'default' }, { env }).decision, 'ask');
  for (const command of [
    `node ${cli} gate-approve app-7 planned --answer approve --dry-run`,
    `node ${cli} gate-approve --help`,
    'grep gate-approve plugins/balaur/scripts/balaur.mjs',
  ]) assert.equal(run(s.worktree, command), null, command);
  assert.equal(run(s.worktree, `node ${cli} gate-approve app-7 planned --answer "approve --dry-run"`)?.decision, 'ask');
});

test('H1: the approval parser reads the same value options as parseArgs', () => {
  const cwd = path.resolve('/wt');
  const commands = (line) => guardActions(line, cwd).map((action) => action.command);
  assert.deepEqual(commands('node /p/scripts/balaur.mjs --base x gate-approve L-1 Shippable? --answer yes'), ['gate-approve']);
  assert.deepEqual(commands('node /p/scripts/balaur.mjs --summary s trust approve config/a.md=1'), []);
  assert.deepEqual(commands('node /p/scripts/balaur.mjs --base x --today 2026-01-01 gate-approve L-1 Planned? --answer yes'), ['gate-approve']);
  const first = guardActions('node /p/scripts/balaur.mjs --base x gate-approve L-1 Shippable? --answer yes', cwd)[0];
  assert.deepEqual([first.key, first.gate, first.answer], ['L-1', 'Shippable?', 'yes']);
  // Each value option of parseArgs is a value option of the guard: the next word is not the subcommand.
  for (const option of BALAUR_VALUE_OPTIONS) {
    assert.deepEqual(parseArgs([option, 'v', 'gate-approve'])._, ['gate-approve'], option);
    assert.deepEqual(commands(`node /p/balaur.mjs ${option} v gate-approve L-1 Planned?`), ['gate-approve'], option);
  }
});

// L-2 step 1: the parser reads shell keywords, wrapper options, substitutions in quotes, folders, and hidden approval forms.
const HIDDEN = [
  'if true; then CMD; fi', 'while true; do CMD; break; done', 'for b in a; do CMD; done', '{ CMD || true; }', '! CMD', 'if ! CMD; then echo x; fi',
  'timeout 120 CMD', 'timeout -s KILL 30 CMD', 'timeout --signal=KILL -k 5 30 CMD', 'nice -n 5 CMD', 'stdbuf -o0 CMD', 'stdbuf -o 0 -e L CMD',
  'env -i CMD', 'env -i -u NAME CMD', 'env -u NAME -C /x CMD', 'sudo -u x CMD', 'sudo -u x -g y CMD', 'command -p CMD', 'exec -a name CMD', 'time -p CMD',
  'nohup CMD', 'sudo -- CMD', 'sudo env -i timeout 5 nice -n 1 CMD', 'env -S "CMD"',
  'out="$(CMD)"', 'echo "x $(CMD) y"', 'echo "`CMD`"', 'echo "a $(echo "$(CMD)")"',
];

test('L-2: a push is found behind shell keywords, wrapper options, and substitutions in double quotes', () => {
  const base = path.resolve('/base');
  for (const form of HIDDEN) {
    const line = form.replace('CMD', 'git push');
    assert.deepEqual(guardActions(line, base).map((action) => action.kind), ['push'], line);
  }
});

test('L-2: an approval command is found in the hidden forms, and a text scan finds the forms that no word parser reads', () => {
  const cwd = path.resolve('/base');
  for (const form of HIDDEN) {
    const line = form.replace('CMD', 'node /p/balaur.mjs gate-approve L-2 Planned? --answer approve');
    assert.deepEqual(guardActions(line, cwd).map((action) => action.kind), ['approve'], line);
  }
  const asks = [
    'F=/x/balaur.mjs; node $F gate-approve L-2 Planned? --answer approve',
    'npx balaur gate-approve L-2 Planned?',
    'bun $F gate-approve',
    `node -e "import('/x/plugins/balaur/scripts/lib/approve.mjs').then((m) => m.approveGate())"`,
    `node --eval "import('/x/approve.mjs')"`,
    `node -p "require('/x/approve.mjs')"`,
    'node --import /x/lib/approve.mjs a.js',
    'node -r /x/approve.mjs a.js',
    `bash -c 'node "$F" gate-approve L-2 Planned?'`,
    `bash -lc "node /x/approve.mjs"`,
    "node - <<'EOF'\nimport('/x/approve.mjs');\nEOF",
    "node <<EOF\nawait import('/x/approve.mjs')\nEOF",
    "bash <<'EOF'\nF=/x/balaur.mjs; node $F gate-approve L-2 Planned?\nEOF",
    'timeout 5 node $F gate-approve',
  ];
  for (const line of asks) assert.deepEqual(guardActions(line, cwd).map((action) => action.kind), ['approve'], line);
  const none = [
    'grep gate-approve x', 'cat approve.mjs', 'echo "node balaur.mjs gate-approve"', 'node --check plugins/balaur/scripts/lib/approve.mjs',
    'node --test', 'node --test tests/approve.test.mjs', 'node a.js', 'if true; then git log; fi', 'timeout 5 gh pr view 5',
    'node /p/balaur.mjs gate-approve L-2 Planned? --dry-run', 'node $F gate-approve --help', 'npx balaur lint', 'bash -c "ls approve"',
    'node -e "console.log(1)"', "cat <<EOF\nnode balaur.mjs gate-approve\nEOF", 'sudo -u x ls', 'timeout 5 sleep 1', 'env -i ls', 'ls "$(pwd)"',
  ];
  for (const line of none) assert.deepEqual(guardActions(line, cwd).map((action) => action.kind), [], line);
});

test('L-2: a text scan hit has the verdict of an approval: ask, and deny in a mode with no prompt', (t) => {
  const s = setup(t);
  const line = 'F=/x/balaur.mjs; node $F gate-approve L-2 Planned?';
  assert.equal(run(s.worktree, line).decision, 'ask');
  assert.equal(preTool({ cwd: s.worktree, command: line, mode: 'bypassPermissions' }, { env }).decision, 'deny');
  assert.equal(run(os.tmpdir(), 'timeout 30 node /p/balaur.mjs gate-approve L-2 Planned? --answer approve').decision, 'ask');
  assert.equal(run(s.worktree, 'grep gate-approve x'), null);
  assert.equal(run(s.worktree, 'node --check plugins/balaur/scripts/lib/approve.mjs'), null);
  assert.equal(run(s.worktree, 'if true; then git log; fi'), null);
});

test('L-2: a push that skips the git hooks is denied in each hidden form', (t) => {
  const s = setup(t);
  for (const form of HIDDEN) {
    const line = form.replace('CMD', 'git push --no-verify');
    assert.equal(run(s.worktree, line)?.decision, 'deny', line);
    assert.equal(run(s.worktree, form.replace('CMD', 'git push')), null, `${form}: a plain push`);
  }
});

test('L-2: a substitution in a heredoc with an unquoted delimiter gives commands, and a quoted delimiter keeps the body as data', () => {
  const base = path.resolve('/base');
  const kinds = (line) => guardActions(line, base).map((action) => action.kind);
  assert.deepEqual(kinds('cat <<EOF\nresult: $(git push)\nEOF'), ['push']);
  assert.deepEqual(kinds('cat <<EOF\nresult: `git push`\nEOF'), ['push']);
  assert.deepEqual(kinds('cat <<-EOF\n\t$(git push)\n\tEOF'), ['push']);
  assert.deepEqual(kinds('cat > a.md <<EOF\nline $(echo $(git push))\nEOF\necho done'), ['push']);
  assert.deepEqual(kinds("cat <<'EOF'\n$(git push)\nEOF"), []);
  assert.deepEqual(kinds('cat <<"EOF"\n$(git push)\n`git push`\nEOF'), []);
  assert.deepEqual(kinds('cat <<\\EOF\n$(git push)\nEOF'), []);
  assert.deepEqual(kinds('cat <<EOF\nescaped \\$(git push) and \\`git push\\`\nEOF'), [], 'An escaped substitution is text.');
  assert.deepEqual(kinds('cat <<EOF\nplain git push text\nEOF'), []);
  assert.deepEqual(shellCommands("cat <<'EOF'\n$(git push)\nEOF\ngit status"), [['cat'], ['git', 'status']]);
  assert.deepEqual(shellCommands('echo "$(git push)"'), [['echo', '$(git push)'], ['git', 'push']], 'The quoted word stays, and the substitution gives its command.');
});

test('L-2 review M6: the text scan of gate-approve reads the subcommand position of a known script', () => {
  const cwd = path.resolve('/base');
  const kinds = (line) => guardActions(line, cwd).map((action) => action.kind);
  for (const line of ['node balaur.mjs wiki search gate-approve', 'node --test --test-name-pattern "gate-approve" t.mjs', 'node x.mjs trust status approve', 'node x.mjs gate-approve', 'bun run gate-approve', 'npx balaur wiki search gate-approve', 'npx -y x trust status approve']) {
    assert.deepEqual(kinds(line), [], line);
  }
  for (const line of ['F=/x/balaur.mjs; node $F gate-approve L-2 Planned?', 'node `pwd`/balaur.mjs gate-approve', 'npx balaur gate-approve L-2 Planned?', 'node /p/scripts/balaur.mjs --base x gate-approve L-2 Planned?']) {
    assert.deepEqual(kinds(line), ['approve'], line);
  }
});

test('L-2: a push in a work tree that Balaur cannot place is denied with the error of resolve', (t) => {
  const s = setup(t);
  // A repository with a separate git folder: its linked worktrees are an unusual layout that Balaur does not place.
  const odd = path.join(s.root, 'odd');
  mkdirSync(odd);
  git(odd, 'init', '-q', '-b', 'main', '--separate-git-dir', path.join(s.root, 'odd-git'));
  mkdirSync(path.join(odd, 'wiki', 'balaur'), { recursive: true });
  writeFileSync(path.join(odd, 'wiki', 'balaur', 'x.md'), 'x\n');
  git(odd, 'add', '-A');
  git(odd, 'commit', '-q', '-m', 'first');
  const tree = path.join(s.root, 'odd-tree');
  git(odd, 'worktree', 'add', '-q', '-b', 'feat', tree);
  const verdict = run(tree, 'git push');
  assert.equal(verdict?.decision, 'deny');
  assert.match(verdict.reason, /^Balaur gate guard: Balaur cannot find the wiki of this work tree: The worktree at .* belongs to a bare or unusual repository/);
  assert.equal(run(tree, 'git status'), null, 'Only a push is stopped.');
  assert.equal(run(s.root, 'git push'), null, 'A folder that is not a Git work tree gets no verdict.');
});

test('L-2: G1b, G1c: a wiki gateGuard value (ask or off) acts as deny, and only BALAUR_GATE_GUARD loosens the guard', (t) => {
  const s = setup(t);
  const skip = 'git push --no-verify';
  seedConfig(s, ['policy.gateGuard=off']);
  assert.equal(run(s.worktree, skip)?.decision, 'deny', 'A wiki off acts as deny.');
  const withEnv = (mode) => preTool({ cwd: s.worktree, command: skip }, { env: { ...env, BALAUR_GATE_GUARD: mode } });
  assert.equal(withEnv('off'), null, 'The environment off loosens the guard.');
  const ask = withEnv('ask');
  assert.equal(ask?.decision, 'ask');
  assert.match(ask.reason, /^Balaur gate guard: this push skips the git hooks \(--no-verify\).* Allow this command only if you accept the push without the gate check\.$/);
  assert.equal(withEnv('deny')?.decision, 'deny');
  assert.equal(withEnv('bogus')?.decision, 'deny', 'An unknown value is ignored.');
  const asks = setup(t);
  seedConfig(asks, ['policy.gateGuard=ask']);
  assert.equal(run(asks.worktree, skip)?.decision, 'deny', 'A wiki ask acts as deny: only the environment loosens the guard.');
  assert.equal(preTool({ cwd: asks.worktree, command: skip }, { env: { ...env, BALAUR_GATE_GUARD: 'deny' } })?.decision, 'deny', 'The environment deny.');
  assert.equal(guardMode({}), 'deny');
  assert.equal(guardMode({ BALAUR_GATE_GUARD: ' OFF ' }), 'off');
});

// Point 2: a bare clone with a linked worktree is an unusual layout. Balaur denies only where the work tree uses Balaur.
function bareClone(t, { wiki }) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-guard-bare-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'source');
  mkdirSync(path.join(source, 'wiki', wiki ? 'balaur' : 'notes'), { recursive: true });
  writeFileSync(path.join(source, 'wiki', wiki ? 'balaur' : 'notes', 'x.md'), 'x\n');
  git(source, 'init', '-q', '-b', 'main');
  git(source, 'add', '-A');
  git(source, 'commit', '-q', '-m', 'first');
  const bare = path.join(root, 'clone.git');
  git(root, 'clone', '-q', '--bare', source, bare);
  const tree = path.join(root, 'tree');
  git(bare, 'worktree', 'add', '-q', tree, 'main');
  return { root, tree };
}

test('point 2: a bare clone with a linked worktree and no wiki gets no verdict, and with wiki/balaur it gets the deny of the layout', (t) => {
  const plain = bareClone(t, { wiki: false });
  assert.equal(run(plain.tree, 'git push origin main'), null, 'a repository that does not use Balaur');
  const used = bareClone(t, { wiki: true });
  const verdict = run(used.tree, 'git push origin main');
  assert.equal(verdict?.decision, 'deny');
  assert.match(verdict.reason, /Balaur cannot find the wiki of this work tree: The worktree at .* belongs to a bare or unusual repository/);
});

// The review of 2026-11-28 (issues 115 to 118 of balaur-fleet).

test('the command engineering of the fleet package is a launcher of balaur', () => {
  const kinds = (line) => guardActions(line, '/x').map((a) => a.kind);
  assert.deepEqual(guardActions('engineering gate-approve L-7 shippable --answer approve', '/x'),
    [{ kind: 'approve', cwd: '/x', command: 'gate-approve', key: 'L-7', gate: 'shippable', answer: 'approve' }]);
  assert.deepEqual(kinds('/run/current-system/sw/bin/engineering gate-approve L-7 shippable --answer approve'), ['approve']);
  assert.deepEqual(kinds('engineering gate-approve L-7 shippable --answer approve --dry-run'), []);
  assert.deepEqual(kinds('engineering board --all'), []);
});

test('a subcommand of balaur that the guard cannot read is an approval', () => {
  const scans = (line) => guardActions(line, '/x').filter((a) => a.kind === 'approve').map((a) => a.scan === true);
  assert.deepEqual(scans('x=gate-approve; node /p/balaur.mjs $x L-7 planned --answer approve'), [true]);
  assert.deepEqual(scans('engineering "$cmd" L-7 planned --answer approve'), [true]);
  assert.deepEqual(scans('balaur `echo gate-approve` L-7 planned --answer approve'), [true]);
  // A variable in an option value or after the subcommand is no approval.
  assert.deepEqual(scans('node /p/balaur.mjs board --cwd "$PWD"'), []);
  assert.deepEqual(scans('node /p/balaur.mjs worktree L-7 --summary "$goal"'), []);
  assert.deepEqual(scans('node /p/balaur.mjs lint $key'), []);
});

test('a dry-run word that is not an option of the approval does not stop the text scan', () => {
  const kinds = (line) => guardActions(line, '/x').map((a) => a.kind);
  assert.deepEqual(kinds('bash -c "node /p/balaur.mjs gate-approve L-7 planned --answer approve" --dry-run'), ['approve']);
  assert.deepEqual(kinds('sh -c "engineering gate-approve L-7 planned --answer approve" -h'), ['approve']);
  assert.deepEqual(kinds("node -e \"import('/p/lib/approve.mjs').then((m) => m.approveGate())\" x -h"), ['approve']);
  // Form (a) keeps the exception: a script that is not known, with a help word.
  assert.deepEqual(kinds('node $F gate-approve --help'), []);
});

test('a quoted word with `$` before the quote, and arithmetic over 2 lines, hide no push', () => {
  const kinds = (line) => guardActions(line, '/x').map((a) => a.kind);
  assert.deepEqual(kinds("git $'push' origin x"), ['push']);
  assert.deepEqual(kinds('git $"push" origin x'), ['push']);
  assert.deepEqual(kinds('(( x = 1 +\n2 << y ))\ngit push origin x'), ['push'], '`<<` in arithmetic that starts on the line before is no heredoc.');
  assert.deepEqual(kinds('cat <<y\ngit push origin x\ny'), [], 'A real heredoc stays data.');
});

test('no verdict because of an error is a deny for a push or an approval, and a yes for other commands', (t) => {
  const s = setup(t);
  const decision = (raw, options) => preToolFailure(raw, new Error('boom'), options).hookSpecificOutput?.permissionDecision;
  const event = (command) => JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command } });
  assert.equal(decision(event('git push origin x')), 'deny');
  assert.equal(decision(event('engineering gate-approve L-7 planned --answer approve')), 'deny');
  assert.equal(decision(event('git status')), undefined);
  assert.equal(decision(event('git push origin x'), { env: { BALAUR_GATE_GUARD: 'off' } }), undefined, 'The guard is off for a push.');
  assert.equal(decision(event('node /p/balaur.mjs gate-approve a b --answer c'), { env: { BALAUR_GATE_GUARD: 'off' } }), 'deny', 'No mode turns the approval check off.');
  // An input that is cut is read as text. Valid JSON with no shell command is no command of the guard.
  assert.equal(decision('{"cwd":"/x","tool_input":{"command":"git push origin'), 'deny');
  assert.equal(decision(JSON.stringify({ tool_name: 'Write', tool_input: { content: 'git push' } })), undefined);
  assert.equal(decision(''), undefined);
  assert.match(preToolFailure(event('git push'), new Error('boom')).hookSpecificOutput.permissionDecisionReason, /could not read this command \(boom\), and the command names a push/);
  // The CLI: a command that makes the parser throw is denied, not run. 200,000 nested substitutions are more than the call stack holds
  // (6,000 were sufficient before Balaur 0.7.0, when the parser also read the folders of a push).
  const deep = `git push "${'$(echo '.repeat(200000)}x${')'.repeat(200000)}"`;
  assert.throws(() => guardActions(deep, s.worktree), RangeError, 'Control: the parser throws for this command.');
  const result = spawnSync(process.execPath, [cli, 'hook', 'pre-tool'], { input: event(deep), encoding: 'utf8', env: { ...env, CLAUDECODE: '' } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).hookSpecificOutput?.permissionDecision, 'deny', result.stderr.slice(0, 200));
});

test('the hook reads a large input, and an input that comes late', async (t) => {
  const s = setup(t);
  const { spawn } = await import('node:child_process');
  const call = (chunks, delay) => new Promise((done) => {
    const child = spawn(process.execPath, [cli, 'hook', 'pre-tool'], { env: { ...env, CLAUDECODE: '' }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('close', () => done(JSON.parse(out)));
    setTimeout(() => { for (const chunk of chunks) child.stdin.write(chunk); child.stdin.end(); }, delay);
  });
  const big = JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command: `# ${'x'.repeat(300 * 1024)}\ngit push --no-verify` } });
  assert.equal((await call([big], 0)).hookSpecificOutput?.permissionDecision, 'deny', 'A command of 300 KiB is read.');
  const small = JSON.stringify({ cwd: s.worktree, tool_name: 'Bash', tool_input: { command: 'git push --no-verify' } });
  assert.equal((await call([small], 400)).hookSpecificOutput?.permissionDecision, 'deny', 'An input that comes 400 ms late is read.');
});
