// Finds the code repository and its wiki from any folder of a checkout: the main checkout, or a linked worktree (for example <repo>.worktrees/<name>).
// The wiki is wiki/ of the checkout of the session, and an open ticket is wiki/tickets/<key>/ in its worktree (layout.mjs).
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import path from 'node:path';
import { configOf, hasBalaur, overrideState, stateIn, ticketsOf, wikiOf } from './layout.mjs';

export class BalaurError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function git(cwd, args) {
  try {
    // Both calls of this file are small reads. A git that hangs must not use the time of a hook (30 s).
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 3000 }).trim();
  } catch (err) {
    if (err.code === 'ENOENT') throw new BalaurError('git is not on PATH. Install Git.', 'no-git');
    return null;
  }
}

function isDir(p) {
  try { return statSync(p).isDirectory(); } catch { return false; }
}

// https://host/owner/name, lower case, no .git. Returns null for an unknown form.
export function normalizeRemote(url) {
  if (!url) return null;
  let u = url.trim();
  const scp = /^[\w.-]+@([^:/]+):(.+)$/.exec(u);
  if (scp) u = `https://${scp[1]}/${scp[2]}`;
  const m = /^(?:https?|ssh|git):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/i.exec(u);
  if (!m) return null;
  return `https://${m[1]}/${m[2]}`.toLowerCase();
}

export function samePath(a, b) {
  return path.resolve(a) === path.resolve(b);
}

// The checkout that contains cwd: its top folder, the main checkout, and the common git folder.
// One git call gives the three paths.
function checkout(cwd) {
  const out = git(cwd, ['rev-parse', '--show-toplevel', '--path-format=absolute', '--git-dir', '--git-common-dir']);
  const [top, gitDir, commonDir] = out ? out.split(/\r?\n/) : [];
  if (!top) return null;
  const linked = Boolean(gitDir && commonDir && !samePath(gitDir, commonDir));
  let main = path.resolve(top);
  if (linked) {
    if (path.basename(commonDir) !== '.git') {
      throw new BalaurError(`The worktree at ${top} belongs to a bare or unusual repository (${commonDir}). balaur supports a normal checkout with linked worktrees.`, 'unsupported-layout');
    }
    main = path.dirname(path.resolve(commonDir));
  }
  return { main, top: path.resolve(top), worktree: linked ? path.resolve(top) : null, commonDir: path.resolve(commonDir) };
}

/**
 * Resolves the repository and its wiki.
 * The wiki is <top>/wiki of the checkout that holds cwd. It exists when <top>/wiki/balaur is a folder. The state folder is <git common dir>/balaur.
 * `git` is the common git folder: its hooks/ holds the hook files of each work tree of the repository.
 * With `wiki` (the option --wiki, for the tests), the wiki is that folder, it exists when the folder exists, and the state folder is <wiki>/.state.
 * @param {object} [opts]
 * @param {string} [opts.cwd] start folder
 * @param {string} [opts.wiki] explicit wiki folder (per call override)
 */
export function resolve({ cwd = process.cwd(), wiki } = {}) {
  const here = checkout(cwd);
  if (!here) throw new BalaurError(`${cwd} is not inside a Git repository. Open the code repository.`, 'not-git');
  const explicit = wiki ? path.resolve(wiki) : '';
  const wikiPath = explicit || wikiOf(here.top);
  const exists = explicit ? isDir(explicit) : hasBalaur(wikiPath);
  return {
    top: here.top,
    repo: { path: here.main, remote: normalizeRemote(git(here.main, ['remote', 'get-url', 'origin'])), worktree: here.worktree },
    wiki: { path: wikiPath, exists, source: explicit ? 'override' : 'repo' },
    tickets: ticketsOf(wikiPath),
    git: here.commonDir,
    state: explicit ? overrideState(explicit) : stateIn(here.commonDir),
    configDir: configOf(wikiPath),
  };
}
