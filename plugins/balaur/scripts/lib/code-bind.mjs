// The code binding of the Shippable? gate: the head of the ticket branch, the merge base, and the patch-id of the diff.
// A clean rebase keeps the patch-id; a new commit, a changed line, or a whitespace edit changes it. A change of a Markdown file or an approval record of the ticket folder does not.
// Git runs with argument lists only (never a shell string), and all calls of one binding share one deadline (an absolute time).
import { spawnSync } from 'node:child_process';
import { samePath } from './repo.mjs';

const MAX_BUFFER = 64 * 1024 * 1024;
const REF_PART = /^[^\s\\:?*[~^]+$/;
// The code of a branch is all of the work tree except 2 things of the one ticket folder: its Markdown files and its manifests (approvals/*.json).
// A commit of those keeps the patch-id of the binding. A script in the folder, a file in another folder of wiki/tickets, and a Markdown file of another ticket are code.
// With no folder name, or a name that is not plain, nothing is excluded.
const plainFolder = (ticketFolder) => {
  const name = String(ticketFolder ?? '');
  return /^[A-Za-z0-9._-]+$/.test(name) && name !== '.' && name !== '..' ? name : '';
};

// A file that an agent loads as instructions: CLAUDE.md, CLAUDE.local.md, AGENTS.md (any letter case, any depth), or a path part .claude or .github.
// Its name can end with .md, so the Markdown exclusion would leave it outside the binding. The ticket folder must not hold one.
const AGENT_FILE = /(^|\/)(claude\.md|claude\.local\.md|agents\.md)$|(^|\/)\.(claude|github)(\/|$)/i;

function codePaths(ticketFolder) {
  const name = plainFolder(ticketFolder);
  if (!name) return ['--', ':(top)'];
  return ['--', ':(top)', `:(top,exclude,glob)wiki/tickets/${name}/**/*.md`, `:(top,exclude,glob)wiki/tickets/${name}/approvals/*.json`];
}

/** The base branch for a ticket: the baseBranch of the checkout row of the main checkout, else config.repo.baseBranch, else ''. */
export function baseBranchOf(config, repoPath) {
  const rows = config?.repo?.checkouts ?? [];
  const row = repoPath ? rows.find((item) => item?.path && samePath(item.path, repoPath)) : null;
  return String(row?.baseBranch || config?.repo?.baseBranch || '');
}

/** The end of a time budget: an absolute `deadline` (ms since the epoch) wins over a duration `deadlineMs`. */
const endOf = ({ deadline, deadlineMs = 15000 } = {}) => (Number.isFinite(deadline) ? deadline : Date.now() + deadlineMs);

/** An Error for a time limit that is over: its `code` is 'deadline'. */
function late() {
  return Object.assign(new Error('git did not finish before the time limit.'), { code: 'deadline' });
}

/**
 * A runner of git calls that share one deadline (`end`, ms since the epoch). It throws when the time is over or when the call cannot run.
 * `env` adds variables to the environment of one call (the pre-push hook sets GIT_INDEX_FILE for an export).
 */
export function gitRunner(worktree, end) { return runner(worktree, end); }

function runner(worktree, end) {
  return (args, { input, maxBuffer = 1024 * 1024, command = 'git', ok = [0], env } = {}) => {
    const left = end - Date.now();
    if (left <= 0) throw late();
    const argv = command === 'git' ? ['-C', worktree, ...args] : args;
    const result = spawnSync(command, argv, { cwd: worktree, input, encoding: 'utf8', windowsHide: true, timeout: left, maxBuffer, ...(env ? { env: { ...process.env, ...env } } : {}) });
    if (result.error) {
      if (result.error.code === 'ETIMEDOUT') throw late();
      if (result.error.code === 'ENOBUFS') throw new Error('The diff is larger than 64 MiB.');
      throw new Error(`${command} ${args[0] ?? ''} could not run: ${result.error.message}`);
    }
    if (!ok.includes(result.status)) throw new Error(`git ${args.find((word, i) => args[i - 1] !== '-c' && !word.startsWith('-')) ?? ''} failed: ${(result.stderr || result.stdout || `exit ${result.status}`).trim()}`);
    return { status: result.status, out: (result.stdout ?? '').trim(), raw: result.stdout ?? '' };
  };
}

/** The check for an agent instruction file in the ticket folder of a commit. It throws an Error with `code` 'agent-file'. */
function refuseAgentFile(git, commit, ticketFolder) {
  const folder = plainFolder(ticketFolder);
  if (!folder) return;
  const found = git(['ls-tree', '-r', '-z', '--name-only', '--full-tree', commit, '--', `wiki/tickets/${folder}`]).raw.split('\0').find((file) => AGENT_FILE.test(file));
  if (found) throw Object.assign(new Error(`The ticket folder holds an agent instruction file (${found}). Such a file is code and cannot be in a ticket folder: move it out of wiki/tickets/${folder}.`), { code: 'agent-file' });
}

/** The patch-id of the code diff from the commit `base` to the commit `head`, or '' when the diff has no code change. */
function patchOf(git, base, head, ticketFolder) {
  // The diff does not depend on the Git config of the machine: no color, no renames, the same prefix, context, and algorithm.
  const diff = git(['-c', 'color.ui=never', '-c', 'diff.noprefix=false', '-c', 'diff.mnemonicPrefix=false', '-c', 'diff.renames=false', 'diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '-U3', '--diff-algorithm=myers', '--binary', '--src-prefix=a/', '--dst-prefix=b/', base, head, ...codePaths(ticketFolder)], { maxBuffer: MAX_BUFFER });
  if (!diff.raw.length) return '';
  const id = git(['patch-id', '--verbatim'], { command: 'git', input: diff.raw, maxBuffer: 1024 * 1024 });
  const patchId = id.out.split(/\s+/)[0];
  if (!/^[0-9a-f]{40,64}$/.test(patchId)) throw new Error('git patch-id gave no value. A Git that has `git patch-id --verbatim` is needed.');
  return patchId;
}

/**
 * The code of one commit against a base commit: { head, base, patchId }. `patchId` is '' when the diff from `base` to `commit` has no code change.
 * The pre-push hook binds the pushed commit with it: it needs no branch name. The paths that count as code, and the check for an agent instruction file
 * in the ticket folder, are those of codeBinding. `commit` and `base` are commit hashes. The time budget is `deadline` (absolute) or `deadlineMs`.
 */
export function commitCode({ worktree, commit, base, ticketFolder, deadline, deadlineMs }) {
  if (!worktree) throw new Error('No folder to read the code from.');
  if (!hex(commit) || !hex(base)) throw new Error(`The code of a commit needs 2 commit hashes: ${JSON.stringify(commit ?? '')} and ${JSON.stringify(base ?? '')}.`);
  const git = runner(worktree, endOf({ deadline, deadlineMs }));
  refuseAgentFile(git, commit, ticketFolder);
  return { head: commit, base, patchId: patchOf(git, base, commit, ticketFolder) };
}

/**
 * The binding of the code of a ticket branch: { head, base, patchId, branch }. It throws an Error with a clear message and never returns an empty value.
 * base is the merge base with origin/<baseBranch> when that ref exists, else with <baseBranch>.
 * With `requireRemote` only origin/<baseBranch> counts (the guard at a push): a local-only base branch is no base, and a missing origin ref gives an Error
 * with `code` 'remote-missing'. The merge base is then a commit that origin/<baseBranch> holds.
 * The result names the base branch (`baseBranch`): the manifest keeps the name, and the guard uses that name, not the live config.
 * A missing or unknown base branch gives an Error with `code` 'base-missing'. The time budget is `deadline` (absolute) or `deadlineMs`.
 */
export function codeBinding({ worktree, branch, baseBranch, ticketFolder, deadline, deadlineMs, requireRemote = false }) {
  if (!worktree) throw new Error('The ticket has no worktree folder to read the code from.');
  if (!branch || !REF_PART.test(branch) || branch.startsWith('-')) throw new Error(`The ticket branch name is not valid: ${JSON.stringify(branch)}.`);
  if (!baseBranch || !REF_PART.test(baseBranch) || baseBranch.startsWith('-')) throw Object.assign(new Error(`No valid base branch: ${JSON.stringify(baseBranch ?? '')}. Check the repo config (baseBranch).`), { code: 'base-missing', baseBranch: baseBranch ?? '' });
  const git = runner(worktree, endOf({ deadline, deadlineMs }));
  const head = git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}^{commit}`], { ok: [0, 1] });
  if (head.status !== 0 || !head.out) throw new Error(`The branch ${branch} does not exist in ${worktree}.`);
  refuseAgentFile(git, head.out, ticketFolder);
  const remote = git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${baseBranch}^{commit}`], { ok: [0, 1] });
  let baseRef = remote.status === 0 && remote.out ? `origin/${baseBranch}` : '';
  if (!baseRef && requireRemote) throw Object.assign(new Error(`origin/${baseBranch} is not known here, and a base branch that exists only here is no base.`), { code: 'remote-missing', baseBranch });
  if (!baseRef) {
    const local = git(['rev-parse', '--verify', '--quiet', `${baseBranch}^{commit}`], { ok: [0, 1] });
    if (local.status !== 0 || !local.out) throw Object.assign(new Error(`The base branch ${baseBranch} is not known here (no origin/${baseBranch} and no ${baseBranch}).`), { code: 'base-missing', baseBranch });
    baseRef = baseBranch;
  }
  const base = git(['merge-base', head.out, baseRef]).out;
  if (!base) throw new Error(`No merge base of ${branch} and ${baseRef}.`);
  const patchId = patchOf(git, base, head.out, ticketFolder);
  if (!patchId) throw new Error(`no code change: ${branch} has no diff against ${baseRef}.`);
  return { head: head.out, base, patchId, branch, baseBranch };
}

const hex = (value) => typeof value === 'string' && /^[0-9a-f]{7,64}$/.test(value);

/** True when commit a is an ancestor of (or equal to) commit b. It throws only when git cannot run. */
export function isAncestor(worktree, a, b, { deadline, deadlineMs } = {}) {
  if (!hex(a) || !hex(b)) return false;
  const run = runner(worktree, endOf({ deadline, deadlineMs }));
  for (const sha of [a, b]) if (run(['cat-file', '-e', `${sha}^{commit}`], { ok: [0, 1, 128] }).status !== 0) return false;
  return run(['merge-base', '--is-ancestor', a, b], { ok: [0, 1] }).status === 0;
}

/** The commits after reviewHead up to head: [{ sha, subject }], newest first. */
export function commitsAfter(worktree, reviewHead, head, { deadline, deadlineMs } = {}) {
  if (!hex(reviewHead) || !hex(head)) return [];
  const { out } = runner(worktree, endOf({ deadline, deadlineMs }))(['log', '--format=%h%x09%s', `${reviewHead}..${head}`]);
  return out ? out.split('\n').map((line) => { const [sha, ...rest] = line.split('\t'); return { sha, subject: rest.join('\t') }; }) : [];
}

/** The commit that a ref names in a folder, or '' when it names none. It uses the same time budget as the binding. */
export function resolveCommit(folder, ref, { deadline, deadlineMs } = {}) {
  if (!ref || ref.startsWith('-')) return '';
  const result = runner(folder, endOf({ deadline, deadlineMs }))(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { ok: [0, 1, 128] });
  return result.status === 0 ? result.out : '';
}

/** True when the worktree has changes that are not committed (staged, unstaged, or untracked), except the Markdown files and the approvals of the folder `ticketFolder`. */
export function dirty(worktree, { ticketFolder, deadline, deadlineMs } = {}) {
  return runner(worktree, endOf({ deadline, deadlineMs }))(['status', '--porcelain', '--untracked-files=all', ...codePaths(ticketFolder)]).out.length > 0;
}
