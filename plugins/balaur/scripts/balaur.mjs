#!/usr/bin/env node
// balaur command line. Run with an absolute path, for example:
//   node "<plugin>/scripts/balaur.mjs" where
// Commands:
//   where   [--wiki <dir>]   the repository, its wiki, the tickets, the state folder, and the config folder (JSON)
//   config  [--wiki <dir>]   the balaur config (JSON)
//   config set <file>.<key>=<value> ...   set frontmatter values (validated; writes nothing on a problem)
//   config row checkouts <name> [cells...] [--delete]   add, replace, or delete a table row
//   doctor  [--wiki <dir>] [--json]   read-only setup check; exit 1 on a failure
//   lint    [--wiki <dir>] [--json] [--fix]   validate tickets, approvals and wiki metadata
//   detect  [--wiki <dir>]   host, branch hints, inferred values (JSON, read-only)
//   init    [--wiki <dir>] make the wiki of the checkout: wiki/index.md and wiki/balaur/config (no git init, no ignore file)
//   seed [--force]   copy the config templates to <wiki>/balaur/config
//   board   [--json] [--today <date>]   the tickets of all worktrees grouped by state; print the groups (--json: the whole board). It writes no file
//   board --all [--json] [--today <date>]   the boards of this repository and of the other repositories next to its main checkout (folders with wiki/balaur/config); writes no file
//   statusline   the Claude Code status line: the status line JSON on stdin, one line on stdout; writes nothing, prints an empty line on an error
//   statusline --install --data <plugin data folder> [--settings <file>]   write <data>/statusline.mjs and add statusLine to the settings (only when it has none)
//   install-hook [--cwd <dir>] [--json]   write the git pre-push hook file of the gate guard (<git common dir>/hooks/pre-push) for this plugin
//            folder; exit 1 when the file of another tool, core.hooksPath, or an error stops the write. It takes no --wiki
//   local-key [--json]   the next key L-<n> of a ticket with no work item (it moves the counter <git common dir>/balaur/local-key)
//   worktree <KEY> --summary "<goal>" [--base <ref>] [--create] [--json]   plan or create the ticket worktree and branch
//   gate-open <key> <gate> [extra files...] [--dry-run] [--json] [--today <yyyy-mm-dd>]
//            open the review of a gate in one call: checks the earlier gates and the plan, writes approvals/<gate>-<n>.json,
//            saves the snapshot, and sets the gate to in-review; prints the set, the diff, and the open points of the plan review
//   gate-approve <key> <gate> --answer "<exact user answer>" [--method form|chat] [--manifest <path>] [--hash <sha>] [--dry-run] [--json]
//            record an explicit approval of an in-review gate; checks the manifest, then writes the README and approvals/history.md
//   hook session-start [--part <n>]   read the hook event on stdin; print part n of the Balaur context in {"hookSpecificOutput"}, else {}
//   hook prompt-submit   the ticket part and the session title when the prompt names a ticket
//   hook pre-tool   the gate guard in a session: read the PreToolUse event on stdin; print the ask decision for an approval command,
//            and the deny (or ask) decision for a push that runs no git hook or whose hook file Balaur cannot make current, else {}
//   pre-push [<remote> <url>]   the git pre-push hook: read the pushed refs on stdin; exit 1 with the reasons on stderr when a pushed commit
//            has a ticket without a valid Planned? and Shippable? approval, or code that is not the code of the Shippable? approval
//   context [--cwd <dir>]   print the Balaur context as text
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve, BalaurError } from './lib/repo.mjs';
import { loadConfig, KINDS } from './lib/config.mjs';
import { setValues, upsertRow } from './lib/config-write.mjs';
import { detect, initWiki, seed } from './lib/setup.mjs';
import { lint } from './lib/validation.mjs';
import { findTicket, nextLocalKey } from './lib/tickets.mjs';
import { approveGate } from './lib/approve.mjs';
import { openReview } from './lib/gate-open.mjs';
import { baseBranchOf } from './lib/code-bind.mjs';
import { buildAllBoards, buildBoard, renderAllBoards } from './lib/board.mjs';
import { installStatusline, statusLine, statuslineCheck } from './lib/statusline.mjs';
import { createWorktree, planWorktree } from './lib/worktree.mjs';
import { CLAUDE_PARTS, contextText, promptSubmit, readEvent, sessionStart, safeConfig } from './lib/hook.mjs';
import { preTool, preToolFailure, preToolOutput, readToolEvent } from './lib/guard.mjs';
import { clearGitEnv, ensureHook, prePush, prePushFailure } from './lib/pre-push.mjs';
import { gateName } from './lib/reading.mjs';
import { pluginRoot } from './lib/plugin-root.mjs';
import { OPTIONAL_VALUE_OPTIONS, REQUIRED_VALUE_OPTIONS } from './lib/cli-options.mjs';

// Values that each user must set. The templates hold the shared values.
const PLACEHOLDER_USER = /<user>/;

/** Setup completeness: the per-user branch pattern and the checkout paths. */
export function completeness(configDir, config) {
  const found = [];
  const add = (check, detail) => found.push({ status: 'warn', check, detail });
  if (PLACEHOLDER_USER.test(String(config.repo.branchPattern))) {
    add('config:placeholder', `repo.branchPattern is the template value "${config.repo.branchPattern}". Put your name in place of <user>: balaur.mjs config set "repo.branchPattern=${String(config.repo.branchPattern).replace('<user>', '<your name>')}".`);
  }
  const main = config.repo.checkouts[0];
  if (!main) add('config:checkouts', 'repo.md has no Checkouts row. Add the main checkout: balaur.mjs config row checkouts <name> <path> <remote>.');
  else if (!existsSync(main.path)) add('config:checkouts', `The main checkout ${main.path} does not exist on this machine. Clone it there, or change the row: balaur.mjs config row checkouts ${main.name} <path> ${main.remote ?? '<remote>'}.`);
  return found;
}

/**
 * A warning when repo.baseBranch, or the baseBranch of a Checkouts row, is not the default branch of the remote (the local ref origin/HEAD).
 * The code binding of Shippable? is bound from that branch. No warning when origin/HEAD is unknown or the config has no repo.md.
 */
export function baseBranchCheck(where, config, files = []) {
  if (!files.some((file) => path.basename(file) === 'repo.md')) return [];
  const head = spawnSync('git', ['-C', where.repo.path, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { encoding: 'utf8', timeout: 3000 });
  const fallback = head.status === 0 ? head.stdout.trim().replace(/^[^/]+\//, '') : '';
  if (!fallback) return [];
  const names = [...new Set([config.repo.baseBranch, ...(config.repo.checkouts ?? []).map((row) => row.baseBranch)].filter(Boolean))];
  return names.filter((name) => name !== fallback).map((name) => ({ status: 'warn', check: 'config:baseBranch', detail: `The base branch ${name} is not the default branch of the remote (${fallback}). The code binding of Shippable? is bound from ${name}. Check repo.baseBranch and the baseBranch of the Checkouts rows.` }));
}

export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (OPTIONAL_VALUE_OPTIONS.includes(a)) {
      out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : '';
    }
    else if (a === '--force') out.force = true;
    else if (a === '--fix') out.fix = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--create') out.create = true;
    else if (a === '--all') out.all = true;
    else if (a === '--install') out.install = true;
    else if (REQUIRED_VALUE_OPTIONS.includes(a)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new BalaurError(`${a} needs a value.`, 'bad-args');
      out[a.slice(2)] = argv[++i];
    }
    else out._.push(a);
  }
  return out;
}

export function onPath(cmd, env = process.env) {
  return (env.PATH ?? '').split(path.delimiter).filter(Boolean).some((dir) => existsSync(path.join(dir, cmd)));
}

export function doctor({ cwd, wiki, env = process.env } = {}) {
  const results = [];
  const add = (check, status, detail = '') => results.push({ status, check, detail });

  const major = Number.parseInt(process.versions.node.split('.')[0], 10);
  add('tool:node', major >= 20 ? 'ok' : 'fail', `v${process.versions.node}${major >= 20 ? '' : '. balaur needs Node.js 20 or later.'}`);
  add('tool:git', onPath('git', env) ? 'ok' : 'fail', onPath('git', env) ? '' : 'Not on PATH. Install Git.');
  { const line = statuslineCheck(env); add('statusline', line.status, line.detail); }

  for (const [name, file] of [['marketplace.json', path.join(pluginRoot, '..', '..', '.claude-plugin', 'marketplace.json')], ['skills', path.join(pluginRoot, 'skills')]]) {
    add(`plugin:${name}`, existsSync(file) ? 'ok' : 'fail', path.resolve(file));
  }
  const skillsDir = path.join(pluginRoot, 'skills');
  if (existsSync(skillsDir)) {
    for (const d of readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
      const f = path.join(skillsDir, d.name, 'SKILL.md');
      const name = existsSync(f) ? /^name:\s*(\S+)/m.exec(readFileSync(f, 'utf8'))?.[1] : null;
      add(`skill:${d.name}`, name === d.name ? 'ok' : 'fail', name === d.name ? '' : 'SKILL.md is missing, or its name does not match the folder.');
    }
  }

  let where;
  try {
    where = resolve({ cwd, wiki });
  } catch (err) {
    add('repo', 'fail', err.message);
    return results;
  }
  add('repo', 'ok', where.repo.path + (where.repo.worktree ? ` (worktree ${where.repo.worktree})` : ''));
  add('repo:remote', where.repo.remote ? 'ok' : 'warn', where.repo.remote ?? 'No origin remote.');
  add('wiki', where.wiki.exists ? 'ok' : 'fail', where.wiki.exists ? `${where.wiki.path} (${where.wiki.source})` : `Not found: ${path.join(where.wiki.path, 'balaur')}. Run "balaur.mjs init", or say "set up balaur".`);
  if (!where.wiki.exists) return results;
  // The git pre-push hook file checks the gates of each push of the clone. The doctor only reads it: `install-hook` and a session start write it.
  { const hook = ensureHook(where, pluginRoot, { write: false }); add('hook:pre-push', hook.state === 'current' ? 'ok' : 'warn', hook.detail); }

  try {
    const { config, files } = loadConfig(where.configDir);
    for (const kind of KINDS) {
      const file = path.join(where.configDir, `${kind}.md`);
      add(`config:${kind}.md`, existsSync(file) ? 'ok' : 'warn', existsSync(file) ? '' : 'Missing. balaur uses the defaults. Run "balaur.mjs seed".');
    }
    results.push(...completeness(where.configDir, config));
    results.push(...baseBranchCheck(where, config, files));
  } catch (err) {
    add('config', 'fail', err.message);
  }
  return results;
}

function print(results) {
  const w = Math.max(...results.map((r) => r.check.length));
  for (const r of results) console.log(`${r.status.padEnd(4)}  ${r.check.padEnd(w)}  ${r.detail}`);
}

export function configEdit(argv, { cwd = process.cwd() } = {}) {
  const [sub, ...rest] = argv;
  const opts = { cwd };
  const pos = [];
  let remove = false;
  for (let i = 0; i < rest.length; i++) {
    if (['--wiki', '--cwd'].includes(rest[i])) {
      if (!rest[i + 1] || rest[i + 1].startsWith('--')) throw new BalaurError(`${rest[i]} needs a folder.`, 'bad-args');
      opts[rest[i].slice(2)] = rest[++i];
    } else if (rest[i] === '--delete' && sub === 'row') remove = true;
    else pos.push(rest[i]);
  }
  const where = resolve(opts);
  const r = sub === 'set' ? setValues(where.configDir, pos) : upsertRow(where.configDir, pos[0], pos.slice(1), { remove });
  return { configDir: r.configDir, changed: r.changed, next: r.changed.length ? 'Review the change.' : 'No change.' };
}

/** The options of `hook <name> [--part <n>]`, or null when they are not valid. Only session-start takes --part. */
export function hookArgs(argv) {
  const [, name, ...rest] = argv;
  const out = { name, part: 1 };
  let partGiven = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--part' && /^[1-9]$/.test(rest[i + 1] ?? '') && Number(rest[i + 1]) <= CLAUDE_PARTS) { out.part = Number(rest[++i]); partGiven = true; }
    else return null;
  }
  if (name === 'session-start') return out;
  if ((name === 'prompt-submit' || name === 'pre-tool') && !partGiven) return out;
  return null;
}

/** `context [--cwd <dir>]`: the Balaur context as plain text. */
function printContext(argv, env = process.env) {
  let cwd = process.cwd();
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--cwd' && argv[i + 1]) cwd = argv[++i];
    else { console.error('balaur: Usage: balaur.mjs context [--cwd <dir>].'); return 2; }
  }
  const text = contextText({ cwd: path.resolve(cwd), source: '', prompt: '' }, { cli: fileURLToPath(import.meta.url), env });
  if (!text) { console.error('balaur: no Balaur context: the rule files cannot be read.'); return 1; }
  console.log(text);
  return 0;
}

/**
 * Reads all of stdin with events. After `ms` it returns what it has read (a pipe that never ends must not hang the status line or a hook).
 * A read of fd 0 with readFileSync fails with EAGAIN for a large input, or for an input that comes late: the hook then got no input.
 */
function readStdin(ms = 1500) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) { resolve(''); return; }
    let raw = '';
    let done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(timer); process.stdin.pause(); resolve(raw); };
    const timer = setTimeout(finish, ms);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { raw += chunk; });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

export function main(argv = process.argv.slice(2)) {
  if (argv[0] === 'hook') {
    // A hook never blocks the session: it prints JSON and exits 0, also on errors.
    // It returns a Promise: stdin is read with events (see readStdin). A hook has a limit of 30 s.
    const hook = hookArgs(argv);
    return readStdin(10000).then((raw) => {
    let result = {};
    try {
      if (!hook) console.error(`balaur: Usage: balaur.mjs hook session-start [--part <1-${CLAUDE_PARTS}>] | hook prompt-submit | hook pre-tool (reads the hook event JSON on stdin).`);
      else {
        const options = { cli: fileURLToPath(import.meta.url), part: hook.part };
        if (hook.name === 'pre-tool') {
          // An input that is not a readable event (cut, or not JSON) gives no verdict: preToolFailure decides.
          const event = readToolEvent(raw);
          result = event ? preToolOutput(preTool(event)) : preToolFailure(raw, new Error('the hook input is not a complete event'));
        }
        else result = hook.name === 'prompt-submit' ? promptSubmit(readEvent(raw), options) : sessionStart(readEvent(raw), options);
      }
    } catch (err) {
      console.error(`balaur: hook ${argv[1]}: ${err.message}`);
      // The guard gives a deny, not a silent yes, when it fails at a push or an approval.
      result = hook?.name === 'pre-tool' ? preToolFailure(raw, err) : {};
    }
    console.log(JSON.stringify(result));
    return 0;
    });
  }
  if (argv[0] === 'pre-push') {
    // The git pre-push hook: Git gives the remote name and URL as arguments, and one line for each pushed ref on stdin.
    // Exit code 0 lets the push run. Each deny, and each error, is a line on stderr with exit code 1: no verdict is not a yes.
    clearGitEnv();
    return readStdin(10000).then((raw) => {
      try {
        const result = prePush({ cwd: process.cwd(), input: raw });
        for (const message of result.messages) console.error(message);
        return result.ok ? 0 : 1;
      } catch (err) {
        console.error(prePushFailure(err));
        return 1;
      }
    });
  }
  if (argv[0] === 'context') return printContext(argv);
  if (argv[0] === 'statusline' && !argv.includes('--install')) {
    // The status line never breaks the prompt: one line on stdout, empty on any error, exit 0.
    // It returns a Promise: stdin is read with events, because a read of fd 0 fails with EAGAIN while the pipe is open.
    return readStdin().then((raw) => {
      let line = '';
      try { line = statusLine(raw); } catch { line = ''; }
      console.log(line);
      return 0;
    }, () => { console.log(''); return 0; });
  }
  if (argv[0] === 'config' && ['set', 'row'].includes(argv[1])) {
    try {
      console.log(JSON.stringify(configEdit(argv.slice(1)), null, 2));
      return 0;
    } catch (err) {
      if (err instanceof BalaurError) { console.error(`balaur: ${err.message}`); return 1; }
      throw err;
    }
  }
  let args;
  try { args = parseArgs(argv); }
  catch (err) {
    if (err instanceof BalaurError) { console.error(`balaur: ${err.message}`); return 2; }
    throw err;
  }
  const [cmd] = args._;
  const opts = { cwd: args.cwd ?? process.cwd(), wiki: args.wiki };
  try {
    if (cmd === 'where') {
      console.log(JSON.stringify(resolve(opts), null, 2));
    } else if (cmd === 'config') {
      const where = resolve(opts);
      console.log(JSON.stringify(loadConfig(where.configDir), null, 2));
    } else if (cmd === 'doctor') {
      const results = doctor(opts);
      if (args.json) console.log(JSON.stringify(results, null, 2)); else print(results);
      return results.some((r) => r.status === 'fail') ? 1 : 0;
    } else if (cmd === 'lint') {
      if (args._.length !== 1 || args.force
        || (args.wiki !== undefined && (!args.wiki || args.wiki.startsWith('--')))
        || (args.cwd !== undefined && (!args.cwd || args.cwd.startsWith('--')))
        || argv.some((arg, index) => ['--wiki', '--cwd'].includes(arg) && (!argv[index + 1] || argv[index + 1].startsWith('--')))) {
        throw new BalaurError('Usage: balaur.mjs lint [--wiki <dir>] [--cwd <dir>] [--json] [--fix].', 'bad-args');
      }
      const where = resolve(opts);
      // A config that cannot be read gives no policy and no checkouts. Then the plan review rule does not run.
      const config = safeConfig(where, process.env);
      const report = lint({ wikiPath: where.wiki.path, repoPath: where.repo.path, fix: args.fix, policy: config?.policy ?? null, checkouts: config?.repo.checkouts ?? [], baseBranch: baseBranchOf(config, where.repo.path) });
      if (args.json) console.log(JSON.stringify(report, null, 2));
      else {
        for (const item of report.findings) console.log(`${item.severity} ${item.code} ${item.file}${item.line ? `:${item.line}` : ''}: ${item.message} ${item.remedy}`);
        for (const repair of report.repairs) console.log(`repaired ${repair.code} ${repair.file}; log: ${repair.log}`);
        console.log(`${report.summary.errors} errors, ${report.summary.warnings} warnings, ${report.summary.repaired} repairs.`);
      }
      return report.summary.errors ? 1 : 0;
    } else if (cmd === 'detect') {
      console.log(JSON.stringify(detect(resolve(opts)), null, 2));
    } else if (cmd === 'init') {
      console.log(JSON.stringify(initWiki(resolve(opts)), null, 2));
    } else if (cmd === 'seed') {
      const templates = path.join(pluginRoot, 'templates', 'config');
      console.log(JSON.stringify(seed(resolve(opts), templates, { force: args.force }), null, 2));
    } else if (cmd === 'statusline') {
      // Only the install reaches here (the status line command returns above).
      if (args._.length !== 1 || !args.install || !args.data) throw new BalaurError('Usage: balaur.mjs statusline --install --data <plugin data folder> [--settings <file>]. Without --install it reads the status line JSON on stdin.', 'bad-args');
      let result;
      try { result = installStatusline({ data: args.data, settings: args.settings, root: pluginRoot }); }
      catch (err) { throw new BalaurError(err.message, 'statusline'); }
      console.log(result.status === 'already-set'
        ? `already set: ${result.settings} has a statusLine key. Nothing was changed.`
        : `installed: ${result.shim} runs ${result.root}; statusLine added to ${result.settings}. Start a new session to see it.`);
    } else if (cmd === 'board') {
      if (args._.length !== 1) throw new BalaurError(`Usage: balaur.mjs board [--all] [--json] [--today <YYYY-MM-DD>].`, 'bad-args');
      const where = resolve(opts);
      if (!where.wiki.exists) throw new BalaurError(`No wiki at ${where.wiki.path}. Run the balaur-setup skill.`, 'no-wiki');
      if (args.all) {
        let all;
        try { all = buildAllBoards(where, { today: args.today }); }
        catch (err) { throw new BalaurError(err.message, 'board'); }
        if (args.json) console.log(JSON.stringify(all, null, 2)); else for (const line of renderAllBoards(all)) console.log(line);
        return 0;
      }
      let board;
      try { board = buildBoard(where, { today: args.today }); }
      catch (err) { throw new BalaurError(err.message, 'board'); }
      if (args.json) console.log(JSON.stringify(board, null, 2));
      else {
        console.log(board.groups.map((group) => `${group.emoji} ${group.label} ${group.tickets.length}`).join(' · '));
        for (const error of board.errors) console.log(`  read error ${error.folder}: ${error.message}`);
      }
    } else if (cmd === 'install-hook') {
      // With --wiki, resolve takes any folder as the wiki, and the file of the clone at --cwd is still written: so no --wiki here.
      if (args._.length !== 1 || args.wiki !== undefined) throw new BalaurError('Usage: balaur.mjs install-hook [--cwd <dir>] [--json]. It takes no --wiki.', 'bad-args');
      const where = resolve(opts);
      if (!where.wiki.exists) throw new BalaurError(`No wiki at ${where.wiki.path}. Run the balaur-setup skill.`, 'no-wiki');
      const result = ensureHook(where, pluginRoot);
      console.log(args.json ? JSON.stringify(result, null, 2) : `${result.state}: ${result.detail}`);
      return ['current', 'written'].includes(result.state) ? 0 : 1;
    } else if (cmd === 'local-key') {
      if (args._.length !== 1) throw new BalaurError('Usage: balaur.mjs local-key [--json].', 'bad-args');
      const where = resolve(opts);
      if (!where.wiki.exists) throw new BalaurError(`No wiki at ${where.wiki.path}. Run the balaur-setup skill.`, 'no-wiki');
      let key;
      try { key = nextLocalKey(where); } catch (err) { throw new BalaurError(err.message, 'local-key'); }
      console.log(args.json ? JSON.stringify({ key }) : key);
    } else if (cmd === 'worktree') {
      if (args._.length !== 2 || !args.summary) throw new BalaurError('Usage: balaur.mjs worktree <KEY> --summary "<goal>" [--base <ref>] [--create] [--json].', 'bad-args');
      const where = resolve(opts);
      const { config } = loadConfig(where.configDir);
      let result;
      try {
        result = planWorktree({ repoPath: where.repo.path, cwd: opts.cwd, config, key: args._[1], summary: args.summary, base: args.base });
        if (args.create) result = createWorktree(result, where.repo.path);
      } catch (err) { throw new BalaurError(err.message, 'worktree'); }
      if (args.json) console.log(JSON.stringify(result, null, 2));
      else {
        console.log(`${result.key}: ${result.status ?? result.action}`);
        console.log(`  branch ${result.branch}`);
        console.log(`  folder ${result.existing?.path ?? result.folder}`);
        console.log(`  base   ${result.base.ref} ${result.base.sha ?? '(not found)'}`);
        if (result.current) console.log(`  here   ${result.current.path} [${result.current.branch || 'detached'}]`);
        for (const item of result.related) console.log(`  other  ${item.path} [${item.branch || 'detached'}]`);
        for (const command of result.status ? [] : result.commands) console.log(`  run    ${command}`);
      }
    } else if (cmd === 'gate-open') {
      if (args._.length < 3) throw new BalaurError('Usage: balaur.mjs gate-open <key> <gate> [extra files...] [--dry-run] [--json] [--today <yyyy-mm-dd>].', 'bad-args');
      const where = resolve(opts);
      const loaded = loadConfig(where.configDir);
      const config = loaded.files.length ? loaded.config : null;
      let result;
      try {
        const { dir } = findTicket(where, args._[1]);
        result = openReview(dir, { gate: args._[2], extra: args._.slice(3), policy: config?.policy ?? null, repoPath: where.repo.path, checkouts: config?.repo.checkouts ?? [], baseBranch: baseBranchOf(config, where.repo.path), today: args.today, dryRun: args.dryRun });
      } catch (err) { throw new BalaurError(err.message, 'gate-open'); }
      if (args.json) console.log(JSON.stringify(result, null, 2));
      else {
        console.log(`${result.key} ${result.gate}: in review${args.dryRun ? ' (dry run, nothing written)' : ''}`);
        console.log(`Manifest: ${result.manifest} sha256 ${result.hash}`);
        for (const doc of result.documents) console.log(`- ${doc.path} ${doc.sha256.slice(0, 12)}`);
        if (result.code) console.log(`Code: branch ${result.code.branch} head ${result.code.head} base ${result.code.base} patch-id ${result.code.patchId}`);
        console.log(result.diff);
        if (result.review) console.log(`Open blockers: ${result.review.openBlockers || 'none'}\nConcerns: ${result.review.concerns || 'none'}`);
        for (const note of result.notes) console.log(note);
        console.log(`GO approves this exact set. Approve with: balaur.mjs gate-approve ${args._[1]} ${args._[2]} --answer "<the exact answer of the user>" --method form|chat`);
      }
    } else if (cmd === 'gate-approve') {
      if (args._.length !== 3 || !args.answer) throw new BalaurError('Usage: balaur.mjs gate-approve <key> <gate> --answer "<exact user answer>" [--method form|chat] [--manifest <path>] [--hash <sha>] [--dry-run] [--json].', 'bad-args');
      const where = resolve(opts);
      let result;
      try {
        const { dir } = findTicket(where, args._[1]);
        result = approveGate(dir, { gate: gateName(args._[2]), answer: args.answer, method: args.method, manifest: args.manifest, hash: args.hash, today: args.today, dryRun: args.dryRun });
      } catch (err) { throw new BalaurError(err.message, 'gate-approve'); }
      if (args.json) console.log(JSON.stringify(result, null, 2));
      else console.log(` ${result.gate} ${result.status} (${result.date}, ${result.method}): ${result.manifest} sha256 ${result.hash}. ${args.dryRun ? 'Would write' : 'Wrote'}: ${result.writes.join(', ')}.`);
    } else {
      console.error('Usage: node balaur.mjs <where|config|doctor|lint|detect|init|seed|board|install-hook|local-key|worktree|gate-open|gate-approve|hook|context|statusline> [--wiki <dir>] [--cwd <dir>] [--json]');
      return 2;
    }
    return 0;
  } catch (err) {
    if (err instanceof BalaurError) {
      if (cmd === 'lint' && args.json) console.log(JSON.stringify({
        version: 1, wikiPath: args.wiki ? path.resolve(args.wiki) : null,
        findings: [{ file: args.wiki ?? opts.cwd, line: null, code: err.code, severity: 'error', message: err.message, remedy: 'Correct the command or repository binding and run lint again.' }],
        repairs: [], summary: { errors: 1, warnings: 0, repaired: 0 },
      }, null, 2));
      else console.error(`balaur: ${err.message}`);
      return 1;
    }
    throw err;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve(main()).then((code) => { process.exitCode = code; });
}
