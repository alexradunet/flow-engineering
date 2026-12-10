// The folders of one repository, from the folder of a checkout. This file is the only place that knows where they are.
// The wiki is wiki/ of the checkout of the session: it exists when wiki/balaur is a folder, because a repository can have a folder wiki/ of its own.
// An open ticket is wiki/tickets/<key>/ in its worktree. The state of the machine is in the git folder, so git never tracks it.
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export const WIKI_NAME = 'wiki';

const isDir = (folder) => { try { return statSync(folder).isDirectory(); } catch { return false; } };
const sameFolder = (a, b) => path.resolve(a) === path.resolve(b);

/** The wiki of a checkout. */
export const wikiOf = (top) => path.join(top, WIKI_NAME);
/** True when the folder is a Balaur wiki: it has the folder balaur/. */
export const hasBalaur = (wikiPath) => isDir(path.join(wikiPath, 'balaur'));
/** The open tickets of a wiki: one folder for each ticket. A file <key>.md here is the summary page of a closed ticket. */
export const ticketsOf = (wikiPath) => path.join(wikiPath, 'tickets');
/** The config folder of a wiki. */
export const configOf = (wikiPath) => path.join(wikiPath, 'balaur', 'config');
/** The folder of Balaur in a git folder: the common git folder holds the state of all worktrees, a git folder of a worktree holds the state of one. */
export const stateIn = (gitFolder) => path.join(gitFolder, 'balaur');
/** The hook files of a repository: the folder hooks/ of the common git folder. Git runs them for each work tree, unless core.hooksPath names another folder. */
export const hooksOf = (gitFolder) => path.join(gitFolder, 'hooks');
/** The state folder of a wiki that --wiki names (a test or a one-call override). */
export const overrideState = (wikiPath) => path.join(wikiPath, '.state');

/**
 * The other repositories next to a main checkout: each folder <parent>/<name> with wiki/balaur/config, by name.
 * The name of the folder is the name of the repository.
 */
export function otherRepos(mainPath) {
  const main = path.resolve(mainPath);
  const parent = path.dirname(main);
  let names = [];
  try { names = readdirSync(parent); } catch { /* The parent cannot be read: no other repository. */ }
  return names
    .filter((name) => !sameFolder(path.join(parent, name), main) && isDir(configOf(wikiOf(path.join(parent, name)))))
    .sort((a, b) => a.localeCompare(b, 'en') || (a < b ? -1 : a > b ? 1 : 0))
    .map((name) => path.join(parent, name));
}
