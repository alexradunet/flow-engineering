// The push check of the gate guard: `balaur.mjs pre-push` runs as the git pre-push hook of a repository that uses Balaur.
// Git gives it each pushed ref with its exact commit, so it reads no shell words. For each pushed commit it finds the tickets of the push,
// and it checks the gates Planned? and Shippable? and the code of the Shippable? approval on the commit itself.
// A ticket of a push is found in 3 ways:
// - the commit rule: its folder wiki/tickets/<name>/ in the pushed commit is not the folder of the base;
// - the removal rule: the push removes its folder (only a closed ticket can go, and then the push can change only wiki pages);
// - the disk rule: its folder is on disk in a work tree whose commits the push sends (a folder that is not committed yet).
// The base is the merge base of the pushed commit and the base branch: what the push adds is after the base.
// It checks each push of the clone, also a push in a terminal. It does not read BALAUR_GATE_GUARD: the agent writes the shell line of a push.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { baseBranchOf, commitCode, gitRunner } from './code-bind.mjs';
import { loadConfig } from './config.mjs';
import { configOf, hasBalaur, hooksOf, wikiOf } from './layout.mjs';
import { resolve, samePath } from './repo.mjs';
import { parseTicket } from './ticket.mjs';
import { listTickets, readTicketFolder, treesOf } from './tickets.mjs';
import { checkAction, regular, within } from './validation.mjs';

// The time budget of all git calls of one run.
export const PRE_PUSH_DEADLINE_MS = 20000;
const PREFIX = 'Balaur gate guard:';
const MAX_FINDINGS = 5;
const ZERO = /^0+$/;
const TICKETS = 'wiki/tickets';
// The variables that Git sets for a hook, when `git rev-parse --local-env-vars` cannot run.
const LOCAL_ENV = ['GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_OBJECT_DIRECTORY', 'GIT_DIR', 'GIT_WORK_TREE',
  'GIT_IMPLICIT_WORK_TREE', 'GIT_GRAFT_FILE', 'GIT_INDEX_FILE', 'GIT_NO_REPLACE_OBJECTS', 'GIT_REPLACE_REF_BASE', 'GIT_PREFIX', 'GIT_SHALLOW_FILE', 'GIT_COMMON_DIR'];

/**
 * Removes the variables that Git sets for a hook (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, ...) from `env`, one time for the process.
 * Git starts a hook of a linked work tree with GIT_DIR set. A git call with `-C <other work tree>` then reads the wrong repository.
 * After this, each git call of the process finds its repository from its folder.
 */
export function clearGitEnv(env = process.env) {
  let names = LOCAL_ENV;
  try {
    const result = spawnSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8', timeout: 3000 });
    if (result.status === 0 && result.stdout.trim()) names = [...new Set([...LOCAL_ENV, ...result.stdout.split(/\s+/).filter(Boolean)])];
  } catch { /* The fixed list. */ }
  for (const name of names) delete env[name];
}

/** The lines that Git gives a pre-push hook on stdin: [{ localRef, local, remoteRef, remote }]. A line with another shape throws. */
export function pushLines(input) {
  return String(input ?? '').split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const [localRef, local, remoteRef, remote, ...rest] = line.trim().split(/\s+/);
    if (rest.length || ![local, remote].every((value) => /^[0-9a-f]{40,64}$/.test(value ?? ''))) throw new Error(`a line of the push is not readable: ${JSON.stringify(line)}`);
    return { localRef, local, remoteRef, remote };
  });
}

const gateDeny = (key, shown) => `${PREFIX} ${key} has no valid approval for a push. ${shown} Open the gate as the ticket skill says (Review gates), and wait for the answer of the user. Do not run the command in another form. Tell the user which approval is missing, and offer to open the gate.`;
const plainDeny = (text) => `${PREFIX} ${text} Do not run the command in another form. Tell the user what is wrong.`;

/** The deny text for a ticket whose gates are not valid, or '' when the gates of `ship` are approved. */
function gateProblem(ticket, file) {
  const verdict = checkAction(ticket, file, 'ship');
  if (verdict.allowed) return '';
  const messages = [...new Set(verdict.findings.map((item) => item.message))];
  const more = messages.length > MAX_FINDINGS ? ` There are ${messages.length - MAX_FINDINGS} more findings: run \`balaur.mjs lint\`.` : '';
  return gateDeny(ticket.key, `${messages.slice(0, MAX_FINDINGS).join(' ')}${more}`);
}

/** The folders of wiki/tickets in a commit: Map of the folder name to the hash of its tree. A file there (the page of a closed ticket) is no folder. */
function ticketTrees(git, commit) {
  const found = new Map();
  if (!commit) return found;
  for (const row of git(['ls-tree', '-z', commit, `${TICKETS}/`]).raw.split('\0')) {
    const hit = /^\d+ tree ([0-9a-f]+)\t(.+)$/s.exec(row);
    if (hit) found.set(hit[2].slice(TICKETS.length + 1), hit[1]);
  }
  return found;
}

/**
 * The check of one run of the hook: { ok, messages }. `cwd` is the folder where Git starts the hook (the top of the work tree of the push),
 * and `input` is its stdin. `ok` is false when one message or more denies the push. An error of a git call or a pass of the time limit throws:
 * the caller denies the push with the error text.
 */
export function prePush({ cwd, input, deadlineMs = PRE_PUSH_DEADLINE_MS } = {}) {
  const lines = pushLines(input).filter((line) => !ZERO.test(line.local));
  // A push that sends nothing, and a push that only deletes refs, have no commit to check.
  if (!lines.length) return { ok: true, messages: [] };
  let where;
  try { where = resolve({ cwd }); }
  catch (error) {
    // A repository that Balaur cannot place (a work tree of a bare repository) is stopped only when it uses Balaur.
    const top = spawnSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', timeout: 3000 });
    const uses = top.status === 0 && hasBalaur(wikiOf(top.stdout.trim()));
    return uses ? { ok: false, messages: [plainDeny(`Balaur cannot find the wiki of this work tree: ${error.message}`)] } : { ok: true, messages: [] };
  }
  if (!where.wiki.exists && !hasBalaur(wikiOf(where.repo.path))) return { ok: true, messages: [] };

  // One time budget for all git calls of the run.
  const end = Date.now() + deadlineMs;
  const git = gitRunner(where.top, end);
  const temp = mkdtempSync(path.join(os.tmpdir(), 'balaur-pre-push-'));
  let exports = 0;
  /** Writes the files of `<commit>:<folder>` to a new folder below `temp` with a temporary index, and returns that folder. The work tree and its index do not change. */
  const exportTree = (commit, folder, name) => {
    const dir = path.join(temp, `export-${++exports}`, name);
    mkdirSync(dir, { recursive: true });
    const env = { GIT_INDEX_FILE: path.join(temp, `index-${exports}`) };
    git(['read-tree', `${commit}:${folder}`], { env });
    git(['checkout-index', '-a', `--prefix=${dir}${path.sep}`], { env });
    return dir;
  };
  const isCommit = (value) => git(['cat-file', '-e', `${value}^{commit}`], { ok: [0, 1, 128] }).status === 0;
  const short = (commit) => commit.slice(0, 12);
  const messages = new Set();

  try {
    const trees = treesOf(where);
    for (const { local: C, remoteRef, remote } of lines) {
      // The base branch name: the config of the pushed commit, else the config of the work tree.
      let config = null;
      if (git(['rev-parse', '--verify', '--quiet', `${C}:wiki/balaur/config^{tree}`], { ok: [0, 1, 128] }).status === 0) {
        try { config = loadConfig(exportTree(C, 'wiki/balaur/config', 'config')).config; } catch { config = null; }
      }
      // A commit with no config (a branch that removed the wiki): the config of the work tree of the push, then of the main checkout.
      for (const dir of [where.configDir, configOf(wikiOf(where.repo.path))]) {
        if (config || !existsSync(dir)) continue;
        try { config = loadConfig(dir).config; } catch { config = null; }
      }
      const configBase = baseBranchOf(config, where.repo.path);
      const before = messages.size;

      /** The base of C for a base branch name: the merge base with the commit that Git read from the remote (a push to the base branch), else with origin/<base branch>. '' when there is none. */
      const bases = new Map();
      const baseFor = (name) => {
        if (!name) return '';
        if (bases.has(name)) return bases.get(name);
        let tip = '';
        if (remoteRef === `refs/heads/${name}` && !ZERO.test(remote) && isCommit(remote)) tip = remote;
        else {
          const ref = git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}^{commit}`], { ok: [0, 1, 128] });
          tip = ref.status === 0 ? ref.out : '';
        }
        const base = tip ? git(['merge-base', C, tip], { ok: [0, 1] }).out.split('\n')[0] ?? '' : '';
        bases.set(name, base);
        return base;
      };
      const B = baseFor(configBase);
      const noBase = `origin/${configBase || '<base branch>'} is not known here, so Balaur cannot tell what this push adds. Run \`git fetch\`, then try again.`;

      const inC = ticketTrees(git, C);
      const inB = ticketTrees(git, B);
      // The commit rule: the folders of C that are not the folders of the base. With no base, each folder of C counts.
      const checked = new Set([...inC.keys()].filter((name) => inC.get(name) !== inB.get(name)));
      // The removal rule: the folders of the base that C does not have, and the folders that a commit of the push touched and that neither has.
      const removed = new Set([...inB.keys()].filter((name) => !inC.has(name)));
      if (B) {
        for (const file of git(['log', '--format=', '--name-only', '--no-renames', '-z', `${B}..${C}`, '--', `${TICKETS}/`], { maxBuffer: 16 * 1024 * 1024 }).raw.split('\0')) {
          const parts = file.replace(/^\n+/, '').split('/');
          if (parts.length > 3 && !inC.has(parts[2]) && !inB.has(parts[2])) removed.add(parts[2]);
        }
      }

      // The disk rule: an open ticket folder that is live in a work tree whose commits the push sends.
      const sends = (tree, branch) => {
        const head = git(['-C', tree, 'rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], { ok: [0, 1, 128] });
        if (head.status !== 0 || !head.out) return false;
        // The start of the branch of the tree: the oldest entry of its reflog. It counts only when the base branch holds it:
        // a new branch in the ticket work tree starts at a commit with ticket work.
        let start = '';
        if (branch) {
          const log = git(['reflog', 'show', '--format=%H', `refs/heads/${branch}`], { ok: [0, 1, 128] });
          start = log.status === 0 ? log.out.split('\n').filter(Boolean).pop() ?? '' : '';
          const held = (ref) => git(['merge-base', '--is-ancestor', start, ref], { ok: [0, 1, 128] }).status === 0;
          if (start && !(configBase && (held(`refs/heads/${configBase}`) || held(`refs/remotes/origin/${configBase}`)))) start = '';
        }
        // The commits of the local base branch are not work of the ticket when the ticket branch took them (a rebase onto local main, or a merge
        // of it, with a commit that is not pushed). When the base branch holds the HEAD of the tree, it took the ticket work (a merge of the
        // ticket branch, or a fast-forward to it): then its commits count.
        let local = '';
        if (configBase) {
          const ref = git(['rev-parse', '--verify', '--quiet', `refs/heads/${configBase}^{commit}`], { ok: [0, 1, 128] });
          if (ref.status === 0 && ref.out && git(['merge-base', '--is-ancestor', head.out, ref.out], { ok: [0, 1, 128] }).status !== 0) local = ref.out;
        }
        const shared = git(['merge-base', '--all', C, head.out], { ok: [0, 1] }).out.split('\n').filter(Boolean);
        return shared.some((M) => git(['rev-list', '-n', '1', M, '--not', ...[B, start, local].filter(Boolean)]).out !== '');
      };
      for (const { tree, wiki, branch } of trees) {
        let entries = [];
        try { entries = listTickets(wiki); }
        catch (error) {
          // The ticket folders of this tree cannot be read. When the push sends its commits, the gates are unknown: no verdict is not a yes.
          if (sends(tree, branch)) messages.add(plainDeny(`Balaur cannot read the ticket folders of the work tree ${tree} (${error.message}), and this push sends commits of that work tree, so the gates for a push are unknown.`));
          continue;
        }
        for (const entry of entries) {
          const data = entry.ticket ?? entry.head;
          if (entry.ticket?.phase === 'closed') continue;
          // Live in this tree: the README names the tree or its branch. A README that cannot be read can name neither:
          // then the key in the branch name or in the folder name of a linked work tree counts, as for the session title.
          const named = new RegExp(`(^|[^a-z0-9])${String(data.key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i');
          const byName = entry.error && !samePath(tree, where.repo.path) && named.test(`${branch} ${path.basename(tree)}`);
          if (!(data.worktree && samePath(data.worktree, tree)) && !(data.branch && data.branch === branch) && !byName) continue;
          if (checked.has(entry.folder) || removed.has(entry.folder) || !sends(tree, branch)) continue;
          // The folder is in C with the tree of the base (a code commit after the ship push): the commit copy is checked.
          if (inC.has(entry.folder)) { checked.add(entry.folder); continue; }
          if (entry.error) { messages.add(plainDeny(`${data.key} has a README that Balaur cannot read, so the gates for a push are unknown. README: ${entry.file}. Error: ${entry.error}`)); continue; }
          messages.add(gateProblem(entry.ticket, entry.file)
            || plainDeny(`${data.key}: the ticket folder is not in the pushed commit (${short(C)}), so the approvals do not go with the push. Commit it (\`git add ${TICKETS}/${entry.folder}\`), then push again.`));
        }
      }

      /** The Close check: a push of a closed ticket changes only wiki pages. The rule pages and the config are code. */
      const closeProblem = (key) => {
        if (!B) return plainDeny(`${key}: ${noBase}`);
        const code = git(['diff', '--name-only', '--no-renames', '-z', B, C], { maxBuffer: 16 * 1024 * 1024 }).raw.split('\0').filter(Boolean)
          .filter((file) => !file.startsWith('wiki/') || file.startsWith('wiki/rules/') || file.startsWith('wiki/balaur/'));
        if (!code.length) return '';
        const more = code.length > MAX_FINDINGS ? `, and ${code.length - MAX_FINDINGS} more` : '';
        return plainDeny(`${key}: the Close push changes code that no approval covers (${code.slice(0, MAX_FINDINGS).join(', ')}${more}). The ticket is closed, so this push can change only wiki pages. Open Shippable? again for this code, or push it before the Close commit.`);
      };

      for (const name of checked) {
        const dir = exportTree(C, `${TICKETS}/${name}`, name);
        const entry = readTicketFolder(path.dirname(dir), name);
        if (entry.error) { messages.add(plainDeny(`${entry.head.key} has a README that Balaur cannot read, so the gates for a push are unknown. README: ${TICKETS}/${name}/README.md of the pushed commit ${short(C)}. Error: ${entry.error}`)); continue; }
        const { ticket } = entry;
        const gates = gateProblem(ticket, entry.file);
        if (gates) { messages.add(gates); continue; }
        if (ticket.phase === 'closed') { const problem = closeProblem(ticket.key); if (problem) messages.add(problem); continue; }
        // The code check: the patch-id of the pushed commit is the patch-id of the Shippable? approval. A push with no code change has no code check.
        const gate = ticket.gates.find((item) => item.name === 'Shippable?');
        let code = null;
        try { code = JSON.parse(regular(within(dir, gate.manifest)).toString('utf8'))?.code; } catch { /* No readable code is the same as no code. */ }
        const bound = code && typeof code === 'object' && code.patchId;
        // The approval names its base branch. An older manifest has no name: the name of the config.
        const baseName = bound && typeof code.baseBranch === 'string' && code.baseBranch ? code.baseBranch : configBase;
        const base = baseFor(baseName);
        if (!base) {
          messages.add(plainDeny(baseName
            ? `${ticket.key}: origin/${baseName} is not known here, and a base branch that exists only here is no base. Run \`git fetch\`, then try again.`
            : `${ticket.key}: the base branch is not known, because the Shippable? approval names none and the Balaur config cannot be read (run \`balaur.mjs doctor\`).`));
          continue;
        }
        let now;
        try { now = commitCode({ worktree: where.top, commit: C, base, ticketFolder: name, deadline: end }); }
        catch (error) {
          if (error.code === 'agent-file') { messages.add(plainDeny(`${ticket.key}: ${error.message} Tell the user, and open Shippable? again after the move.`)); continue; }
          throw error;
        }
        if (!now.patchId) continue;
        if (!bound) messages.add(plainDeny(`${ticket.key}: The Shippable? approval has no code binding, and this push changes code. Open Shippable? again.`));
        else if (now.patchId !== code.patchId) messages.add(plainDeny(`${ticket.key}: The code changed after the Shippable? approval (patch-id ${now.patchId.slice(0, 12)}, approved ${String(code.patchId).slice(0, 12)}). Review the new code and open Shippable? again.`));
      }

      for (const name of removed) {
        // The last README of the folder: in the parent of the last commit of the push that touched it, else in the base.
        const file = `${TICKETS}/${name}/README.md`;
        const last = B ? git(['log', '-1', '--format=%H', `${B}..${C}`, '--', file]).out : '';
        let text = '';
        for (const source of [last && `${last}^`, B].filter(Boolean)) {
          const shown = git(['show', `${source}:${file}`], { ok: [0, 128] });
          if (shown.status === 0) { text = shown.raw; break; }
        }
        let ticket = null;
        try { ticket = parseTicket(text); } catch { /* A README that is not there or not readable is no closed ticket. */ }
        const key = ticket?.key ?? name.toUpperCase();
        if (ticket?.phase !== 'closed') { messages.add(plainDeny(`${key}: this push removes the folder of an open ticket (${TICKETS}/${name}). Only the Close commit of a closed ticket removes its folder. Put the folder back, or close the ticket as the ticket skill says (Close).`)); continue; }
        const problem = closeProblem(key);
        if (problem) messages.add(problem);
      }
      // With no base, each commit of the push counts as new: the user must know why a ticket of another branch can stop this push.
      if (!B && configBase && messages.size > before) messages.add(`${PREFIX} Note: ${noBase}`);
    }
  } finally { rmSync(temp, { recursive: true, force: true }); }
  messages.delete('');
  return { ok: messages.size === 0, messages: [...messages] };
}

const ROOT_MARK = '# balaur-root: ';
const shellQuote = (text) => `'${String(text).replaceAll("'", "'\\''")}'`;

/**
 * The text of the hook file <git common dir>/hooks/pre-push: a /bin/sh file that runs `balaur.mjs pre-push` of the plugin folder `root`.
 * It is a shell file, because Git starts a hook file directly, and /bin/sh is on each machine (the Nix build sandbox has no /usr/bin/env).
 * When the plugin folder is gone (a plugin update removed it), the file stops the push with a message: a new session writes the file again.
 */
export function hookText(root) {
  if (/[\r\n]/.test(String(root))) throw new Error('The plugin folder has a line end in its path.');
  return [
    '#!/bin/sh',
    '# The Balaur pre-push hook. `balaur.mjs install-hook` and the Claude Code session start hook of Balaur write this file.',
    `${ROOT_MARK}${root}`,
    `cli=${shellQuote(path.join(root, 'scripts', 'balaur.mjs'))}`,
    `[ -f "$cli" ] || { echo "${PREFIX} the plugin folder of the pre-push hook is gone, so the gates of this push are unknown. Run install-hook of the installed Balaur plugin (balaur.mjs install-hook, see the balaur-setup skill), or start a Claude Code session in this repository: each one writes this file again. Or push with --no-verify." >&2; exit 1; }`,
    'exec node "$cli" pre-push "$@"',
    '',
  ].join('\n');
}

/**
 * Makes the hook file of the repository current: { state, file, detail }. The states:
 * - `current`: the file has the text for `root` and is executable.
 * - `written`: no file was there, or a Balaur file with another text or mode. The file is written (a temporary file, mode 755, a rename).
 * - `foreign`: a file with no `# balaur-root:` line, or a link. The hook of another tool is not replaced.
 * - `hooks-path`: core.hooksPath has a value, so Git does not run the file. The value is read in the work tree of `where` (`where.top`):
 *   a linked work tree can have its own value (`git config --worktree`).
 * - `error`: the read or the write failed.
 * With `write: false` it writes nothing, and it gives `missing` or `stale` in place of `written` (the doctor line).
 */
export function ensureHook(where, root, { write = true } = {}) {
  const file = path.join(hooksOf(where.git), 'pre-push');
  const configured = spawnSync('git', ['-C', where.top, 'config', '--get', 'core.hooksPath'], { encoding: 'utf8', timeout: 3000 });
  const hooksPath = configured.status === 0 ? configured.stdout.trim() : '';
  if (hooksPath) return { state: 'hooks-path', file, detail: `core.hooksPath is ${hooksPath}, so Git does not run ${file}. Remove that setting (\`git config --unset core.hooksPath\`), or the gates of a push are not checked.` };
  const foreign = { state: 'foreign', file, detail: `${file} is the hook of another tool, and Balaur does not replace it. The gates of a push are not checked there. Remove the file when it is not needed.` };
  let old = null;
  let executable = false;
  try {
    const info = lstatSync(file);
    if (info.isSymbolicLink() || !info.isFile()) return foreign;
    old = readFileSync(file, 'utf8');
    executable = (info.mode & 0o111) === 0o111;
  } catch (error) {
    if (error.code !== 'ENOENT') return { state: 'error', file, detail: `${file} cannot be read: ${error.message}` };
  }
  if (old !== null && !old.split('\n').some((line) => line.startsWith(ROOT_MARK))) return foreign;
  const text = hookText(root);
  if (old === text && executable) return { state: 'current', file, detail: `${file} runs ${root}` };
  const again = 'Run `balaur.mjs install-hook` of the installed plugin (see the balaur-setup skill), or start a new Claude Code session in this repository: each one writes the file';
  if (!write) return old === null ? { state: 'missing', file, detail: `${file} is not there. ${again}.` } : { state: 'stale', file, detail: `${file} names another plugin folder, or it is not executable. ${again} again.` };
  const temp = `${file}.${process.pid}.tmp`;
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(temp, text, { mode: 0o755 });
    chmodSync(temp, 0o755);
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    return { state: 'error', file, detail: `${file} cannot be written: ${error.message}` };
  }
  return { state: 'written', file, detail: `${file} runs ${root}` };
}

/** The text and the exit code for an error of the hook: no verdict is a deny. The user can push with --no-verify in a terminal. */
export function prePushFailure(error) {
  const why = error?.code === 'deadline' ? `Balaur ran out of time while it read the push (the limit is ${PRE_PUSH_DEADLINE_MS / 1000} s)` : `the pre-push hook failed (${error?.message ?? 'no reason'})`;
  return `${PREFIX} ${why}, so the gates of this push are unknown. Do not run the command in another form. Tell the user what is wrong: the user can try again, or push with \`git push --no-verify\` in a terminal.`;
}
