// The ticket board: the open tickets of all worktrees of a repository, grouped by state. The board writes no file: the skill shows it as a table in chat.
import { statSync } from 'node:fs';
import path from 'node:path';
import { otherRepos } from './layout.mjs';
import { resolve, samePath } from './repo.mjs';
import { STATE_EMOJI, sessionTitle, validDate } from './ticket.mjs';
import { listAllTickets } from './tickets.mjs';

export const BOARD_ORDER = ['needs-me', 'blocked', 'go', 'active', 'waiting', 'done'];
export const STATE_LABEL = { 'needs-me': 'Needs me', blocked: 'Blocked', go: 'Go', active: 'Active', waiting: 'Waiting', done: 'Done' };
const OPEN_GATE = ['in-review', 'blocked', 'todo'];
const byKey = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);
const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** The first required gate that is not done, with in-review before blocked before todo. */
export function openGate(ticket) {
  for (const status of OPEN_GATE) {
    const gate = ticket.gates.find((item) => item.need === 'required' && item.status === status);
    if (gate) return { name: gate.name, status: gate.status };
  }
  return null;
}

/** Monday to Friday days after `since`, up to and including `today`. */
export function workdaysSince(since, today) {
  if (!validDate(since) || !validDate(today)) return null;
  const start = Date.parse(since);
  const end = Date.parse(today);
  let count = 0;
  for (let time = start + 86_400_000; time <= end; time += 86_400_000) {
    const day = new Date(time).getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

/** The `waiting` people of an open ticket after more than WAIT_WORKDAYS working days. */
export const WAIT_WORKDAYS = 3;
export function longWaits(ticket, today) {
  if (ticket.state === 'done') return [];
  return ticket.people
    .filter((person) => person.status === 'waiting')
    .map((person) => ({ name: person.name, role: oneLine(person.role), ask: oneLine(person.ask), since: person.since, workdays: workdaysSince(person.since, today) }))
    .filter((wait) => wait.workdays !== null && wait.workdays > WAIT_WORKDAYS);
}

export function daysSince(updated, today) {
  if (!validDate(updated) || !validDate(today)) return null;
  return Math.round((Date.parse(today) - Date.parse(updated)) / 86_400_000);
}

const isFolder = (folder) => { try { return statSync(folder).isDirectory(); } catch { return false; } };

/** The folder where a session of the ticket starts: the README worktree when it exists, else the main checkout of the repository. */
export function resumeFolderOf(where, ticket) {
  if (ticket.worktree && isFolder(ticket.worktree)) return path.resolve(ticket.worktree);
  return path.resolve(where.repo.path);
}

/** The board of a repository: the tickets of all its worktrees (`where` is the result of resolve). */
export function buildBoard(where, { today = new Date().toISOString().slice(0, 10) } = {}) {
  if (!validDate(today)) throw new Error(`Invalid date: ${today}. Use YYYY-MM-DD.`);
  const tickets = [];
  const errors = [];
  for (const entry of listAllTickets(where)) {
    if (entry.error) { errors.push({ folder: entry.folder, message: entry.error }); continue; }
    const ticket = entry.ticket;
    tickets.push({
      key: ticket.key, item: oneLine(ticket.item), folder: entry.folder, sessionTitle: sessionTitle(ticket), title: oneLine(ticket.title), short: oneLine(ticket.short),
      state: ticket.state, emoji: STATE_EMOJI[ticket.state], phase: ticket.phase, workflow: ticket.workflow,
      openGate: openGate(ticket), gates: ticket.gates.filter((gate) => gate.need === 'required').map((gate) => ({ name: gate.name, status: gate.status, doc: gate.doc ?? '' })), next: oneLine(ticket.next), waitingOn: oneLine(ticket.waitingOn),
      updated: ticket.updated, days: daysSince(ticket.updated, today), branch: ticket.branch, worktree: ticket.worktree, resumeFolder: resumeFolderOf(where, ticket),
      changes: ticket.changes.map((change) => ({ url: change.url, state: change.state, label: change.label ?? '' })),
      waits: longWaits(ticket, today),
    });
  }
  const groups = BOARD_ORDER.map((state) => ({
    state, emoji: STATE_EMOJI[state], label: STATE_LABEL[state],
    tickets: tickets.filter((item) => item.state === state).sort((a, b) => byKey(a.key, b.key)),
  }));
  errors.sort((a, b) => byKey(a.folder, b.folder) || byKey(a.message, b.message));
  return { version: 1, generated: today, total: tickets.length, groups, errors };
}

const needsMeOf = (row) => row.board?.groups.find((group) => group.state === 'needs-me')?.tickets ?? [];

/**
 * The boards of this repository and of the other repositories next to its main checkout (otherRepos). It writes no file.
 * { version, generated, repos: [{ repo, wiki, current, board, error }], needsMe: [{ repo, ...ticket }], errors }.
 * A repository that cannot be read has an error and no board. With --wiki the list is this repository alone.
 */
export function buildAllBoards(where, { today = new Date().toISOString().slice(0, 10) } = {}) {
  if (!validDate(today)) throw new Error(`Invalid date: ${today}. Use YYYY-MM-DD.`);
  const others = where.wiki.source === 'override' ? [] : otherRepos(where.repo.path);
  const repos = [];
  const add = (folder, current, own) => {
    const row = { repo: path.basename(folder), wiki: own?.wiki.path ?? path.join(folder, 'wiki'), current, board: null, error: '' };
    try {
      const found = own ?? resolve({ cwd: folder });
      // A linked worktree of this repository that sits next to it is no other repository.
      if (!current && samePath(found.repo.path, where.repo.path)) return;
      row.board = buildBoard(found, { today });
    } catch (error) { row.error = oneLine(error.message); }
    repos.push(row);
  };
  add(where.repo.path, true, where);
  for (const folder of others) add(folder, false, null);
  const needsMe = repos.flatMap((row) => needsMeOf(row).map((ticket) => ({ repo: row.repo, ...ticket })));
  const errors = repos.filter((row) => row.error).map((row) => ({ repo: row.repo, message: row.error }));
  return { version: 1, generated: today, repos, needsMe, errors };
}

/** The lines of `board --all`: the 🟡 count of each repository, then one block for each repository. */
export function renderAllBoards(all) {
  const lines = [`🟡 ${all.repos.map((row) => `${row.repo} ${needsMeOf(row).length}`).join(' · ')}`];
  for (const row of all.repos) {
    lines.push('', `${row.repo}${row.current ? ' (this repository)' : ''}`);
    if (row.error) { lines.push(`  read error: ${row.error}`); continue; }
    lines.push(`  ${row.board.groups.map((group) => `${group.emoji} ${group.label} ${group.tickets.length}`).join(' · ')}`);
    for (const ticket of needsMeOf(row)) lines.push(`  ${ticket.key} ${ticket.openGate ? `${ticket.openGate.name} ${ticket.openGate.status}` : ticket.phase}: ${ticket.next}`.trimEnd());
    for (const error of row.board.errors) lines.push(`  read error ${error.folder}: ${error.message}`);
  }
  return lines;
}
