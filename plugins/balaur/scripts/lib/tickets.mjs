// Finds and reads the ticket folders of a repository: <wiki>/tickets/<key>/README.md in each worktree (layout.mjs gives the folders).
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ticketsOf, wikiOf } from './layout.mjs';
import { samePath } from './repo.mjs';
import { parseTicket } from './ticket.mjs';
import { listWorktrees } from './worktree.mjs';

/**
 * The 4 values of a README that the guard needs, read with a plain line match when the parse fails: { key, branch, worktree, workflow }.
 * The key falls back to the folder name in capitals. It never throws.
 */
function readHead(file, folder) {
  let text = '';
  try {
    if (!lstatSync(file).isSymbolicLink()) text = readFileSync(file, 'utf8');
  } catch { /* The values fall back. */ }
  text = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const block = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  const source = block ? block[1] : text;
  const value = (name) => {
    const hit = new RegExp(`^${name}:[ \\t]*(.*)$`, 'm').exec(source);
    return hit ? hit[1].trim().replace(/^(["'])(.*)\1$/, '$2').trim() : '';
  };
  return { key: value('key') || folder.toUpperCase(), branch: value('branch'), worktree: value('worktree'), workflow: value('workflow') };
}

/** Every ticket folder of one wiki (one tree), sorted by name. Each entry has a parsed ticket, or a read error and a head (readHead). */
export function listTickets(wikiPath) {
  const root = ticketsOf(wikiPath);
  let entries;
  try { entries = readdirSync(root, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  return entries.filter((item) => item.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).map((entry) => readTicketFolder(root, entry.name));
}

/** One ticket folder <root>/<name>: a parsed ticket, or a read error and a head (readHead). The pre-push hook reads the export of a commit with it. */
export function readTicketFolder(root, name) {
  const dir = path.join(root, name);
  const file = path.join(dir, 'README.md');
  try {
    if (lstatSync(file).isSymbolicLink()) throw new Error('README.md must not be a link.');
    return { dir, file, folder: name, ticket: parseTicket(readFileSync(file, 'utf8')) };
  } catch (error) {
    return { dir, file, folder: name, error: error.code === 'ENOENT' ? 'README.md is missing.' : error.message, head: readHead(file, name) };
  }
}

/**
 * The trees that can hold an open ticket: { tree, wiki, branch } for each worktree of the repository (the main checkout first).
 * With --wiki it is that one folder: it reads no other worktree.
 */
export function treesOf(where) {
  if (where.wiki.source === 'override') return [{ tree: where.top, wiki: where.wiki.path, branch: '' }];
  let rows = [];
  try { rows = listWorktrees(where.repo.path); } catch { /* No list: the tree of the session. */ }
  if (!rows.some((row) => samePath(row.path, where.top))) rows = [{ path: where.top, branch: '' }];
  return rows.map((row) => ({ tree: row.path, wiki: wikiOf(row.path), branch: row.branch }));
}

// 0: the README worktree is the tree of the entry (the live copy). 1: the tree of the session. 2: another tree.
const rank = (item, where) => {
  const own = item.ticket?.worktree ?? item.head?.worktree;
  if (own && samePath(own, item.tree)) return 0;
  return samePath(item.tree, where.top) ? 1 : 2;
};

/**
 * The ticket folders of all worktrees of the repository. Each entry has the fields of listTickets and `tree`, the path of its worktree.
 * The same key in 2 trees (a pushed copy in the main checkout and the live copy in the ticket worktree) gives one entry:
 * the one whose README worktree is its own tree, else the one of the tree of the session, else the first.
 * A tree that cannot be read throws.
 */
export function listAllTickets(where) {
  const out = [];
  for (const { tree, wiki } of treesOf(where)) {
    for (const entry of listTickets(wiki)) {
      const item = { ...entry, tree };
      const key = String(item.ticket?.key ?? item.head.key).toLowerCase();
      const at = out.findIndex((other) => !samePath(other.tree, tree) && String(other.ticket?.key ?? other.head.key).toLowerCase() === key);
      if (at === -1) out.push(item);
      else if (rank(item, where) < rank(out[at], where)) out[at] = item;
    }
  }
  return out;
}

/** The folder of one ticket in any worktree, by folder name or README key (case-insensitive). */
export function findTicket(where, key) {
  const wanted = String(key).trim().toLowerCase();
  const all = listAllTickets(where);
  const match = all.find((item) => item.folder.toLowerCase() === wanted)
    ?? all.find((item) => item.ticket?.key.toLowerCase() === wanted);
  if (!match) throw new Error(`No ticket folder for ${key} in ${treesOf(where).map((item) => ticketsOf(item.wiki)).join(', ')}.`);
  if (match.error) throw new Error(`${match.file}: ${match.error}`);
  return match;
}

/** The prefix of the key of a ticket with no work item: L-<n>. A key from another system must not use the prefix L. */
export const LOCAL_PREFIX = 'L';
// Upper-case words that look like keys but are standards or encodings.
export const NOT_KEYS = new Set(['UTF', 'SHA', 'ISO', 'RFC', 'CVE', 'HTTP', 'TLS', 'SSL', 'PEP', 'ES', 'MD', 'AES', 'RSA', 'X', 'WIP', 'V']);

/**
 * The next local key, L-<n>. The number is 1 plus the highest of the counter file <state>/local-key, the folders l-<n>,
 * and the pages l-<n>.md in wiki/tickets of all worktrees. It writes the number to the counter file. A link in place of the counter file is an error.
 */
export function nextLocalKey(where) {
  const counter = path.join(where.state, 'local-key');
  let last = 0;
  try {
    if (lstatSync(counter).isSymbolicLink()) throw new Error(`${counter} must not be a link.`);
    const value = Number(readFileSync(counter, 'utf8').trim());
    if (Number.isSafeInteger(value) && value > 0) last = value;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const pattern = new RegExp(`^${LOCAL_PREFIX}-(\\d+)(\\.md)?$`, 'i');
  for (const { wiki } of treesOf(where)) {
    let entries = [];
    try { entries = readdirSync(ticketsOf(wiki), { withFileTypes: true }); } catch { /* A missing folder has no keys. */ }
    for (const entry of entries) {
      const hit = pattern.exec(entry.name);
      if (hit && (hit[2] ? entry.isFile() : entry.isDirectory())) last = Math.max(last, Number(hit[1]));
    }
  }
  mkdirSync(where.state, { recursive: true });
  writeFileSync(counter, `${last + 1}\n`);
  return `${LOCAL_PREFIX}-${last + 1}`;
}
