// The sessionStart hook gives each session the Balaur context: the resolved paths, the ticket part
// (title and Now card) when the session opens on a ticket, the `balaur` and `style` rules, and the
// company rules of the wiki. Plugin rule files do not load in each session, so the hook
// carries them. It never blocks a session: a part that fails is left out.
// Claude Code moves an additionalContext value of more than 10,000 characters to a file,
// so the text goes in parts. The verb table of the host is <plugin>/hosts/claude.md.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { loadConfig } from './config.mjs';
import { wikiOf } from './layout.mjs';
import { resolve, samePath } from './repo.mjs';
import { ownTurn } from './own-turn.mjs';
import { pluginRoot } from './plugin-root.mjs';
import { ensureHook } from './pre-push.mjs';
import { refreshShim } from './statusline.mjs';
import { STATE_EMOJI, nowCard, sessionTitle } from './ticket.mjs';
import { LOCAL_PREFIX, NOT_KEYS, listAllTickets, listTickets } from './tickets.mjs';

const KEY_TOKEN = /[A-Za-z][A-Za-z0-9]*-\d+/g;
// A new key in a later prompt: a whole word, so "CVE-2024-1234" and "APP-7x" give no key.
const STRICT_KEY = /(?<![A-Za-z0-9-])[A-Z][A-Z0-9]*-\d+(?![A-Za-z0-9]|-\d)/g;
// A user names the ticket at the start of a prompt, and a long text names keys in passing (a report of a subagent,
// a pasted log). A later prompt is searched only in its first characters.
export const PROMPT_HEAD = 600;
const MAX_CONTEXT = 2400;
const MAX_WIKI_RULES = 8000;
const RULE_FILES = ['balaur.md', 'style.md'];
const PART_SIZE = 9000;
export const CLAUDE_PARTS = 3;
export const END_MARKER = 'End of Balaur context.';
const STATE_MARKS = Object.values(STATE_EMOJI);

/** True when the current title is a Balaur title of the same ticket ("<KEY> - <state emoji> - ..."), or empty. */
function balaurOwnsTitle(current, title) {
  if (!current) return true;
  const [key, mark] = current.split(' - ');
  return key.toUpperCase() === title.split(' - ')[0].toUpperCase() && STATE_MARKS.includes(mark);
}

/** True when the title has the Balaur shape of a key ("<KEY> - <state emoji> - ...") and no open ticket has that key. */
function balaurKeyNotOpen(current, open) {
  const [key, mark] = String(current).split(' - ');
  if (!/^[A-Za-z][A-Za-z0-9]*-\d+$/.test(key) || !STATE_MARKS.includes(mark)) return false;
  return !open.some((entry) => String(entry.ticket.key).toUpperCase() === key.toUpperCase());
}

function git(cwd, args) {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', timeout: 3000 });
  return result.status === 0 ? (result.stdout ?? '').trim() : '';
}

/** The hook input of Claude Code (snake_case). */
export function readEvent(raw) {
  let event = {};
  try { event = raw && raw.trim() ? JSON.parse(raw) : {}; } catch { return null; }
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  const text = (value) => typeof value === 'string' ? value : '';
  return {
    cwd: text(event.cwd), source: text(event.source),
    prompt: text(event.initial_prompt) || text(event.prompt),
    title: text(event.session_title),
  };
}

const tokens = (text) => [...String(text).matchAll(KEY_TOKEN)].map((match) => match[0]);

function findByKey(tickets, text) {
  for (const token of tokens(text)) {
    const hit = tickets.find((entry) => entry.ticket.key.toLowerCase() === token.toLowerCase());
    if (hit) return hit;
  }
  return null;
}

/** The config of a wiki, or null when it cannot be read. */
export function safeConfig(where) {
  try { return loadConfig(where.configDir).config; } catch { return null; }
}

// A ticket can record a base branch (for example `branch: main`). A branch match on it
// would select that ticket in every session on the base branch.
// The names are main, master, and the default branch of the remote (origin/HEAD). They do not come from the config.
// A non-default base branch (for example develop) that is checked out in the main checkout can match a ticket that names it.
function baseBranches(cwd) {
  const names = new Set(['main', 'master']);
  const head = git(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (head) names.add(head.replace(/^[^/]+\//, ''));
  return names;
}

/**
 * The ticket of a folder: by the recorded worktree, then by the recorded branch (not main, master, or the remote default branch),
 * then by a key in the branch name or the folder name. The main checkout matches only by a ticket branch.
 * here is the top folder of the work tree. The parameter getConfig is not used.
 */
export function ticketOfFolder(tickets, { here, branch, inMain, getConfig }) {
  if (!here) return null;
  let match = !inMain ? tickets.find((entry) => entry.ticket.worktree && samePath(entry.ticket.worktree, here)) : null;
  if (!match && branch) {
    const hit = tickets.find((entry) => entry.ticket.branch === branch);
    if (hit && !baseBranches(here).has(branch)) match = hit;
  }
  if (!match && !inMain) match = findByKey(tickets, `${branch} ${path.basename(here)}`);
  return match ?? null;
}

const IGNORE_LINE ='A board request (the `board` skill) ignores this context.';

function placeLine(here, mainPath, recorded) {
  if (!here) return '';
  if (samePath(here, mainPath)) {
    if (recorded) return `This session runs in the main checkout. The ticket worktree is ${recorded}. Confirm with the user, then move the session to that folder (\`host.move\` in the host table). ${IGNORE_LINE}`;
    return `This session runs in the main checkout. Follow "Worktrees" in the ticket skill: create the ticket worktree with \`balaur.mjs worktree <KEY> --summary "<goal>" --create\`, confirm with the user, then move the session to the new folder (\`host.move\` in the host table). ${IGNORE_LINE}`;
  }
  return '';
}

/** The `balaur` and `style` rules from <plugin>/context, or '' when they cannot be read. `style: false` leaves out the style rule. */
function pluginRules(pluginDir, { style = true } = {}) {
  try {
    return RULE_FILES.filter((name) => style || name !== 'style.md').map((name) => readFileSync(path.join(pluginDir, 'context', name), 'utf8').replace(/\r\n/g, '\n').trim()).join('\n\n');
  } catch { return ''; }
}

/** The text of a rule page without frontmatter and comments, or '' when it has only headings. */
export function ruleBody(raw) {
  const text = raw.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---(\n|$)/, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  return text.split('\n').some((line) => line.trim() && !/^#{1,6}\s/.test(line)) ? text : '';
}

/** The rule pages of <wiki>/rules/**\/*.md: the paths relative to rules/, with "/", sorted. */
function ruleFiles(where) {
  const root = path.join(where.wiki.path, 'rules');
  const out = [];
  const walk = (dir, rel) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name), `${rel}${entry.name}/`);
      else if (entry.isFile() && entry.name.endsWith('.md')) out.push(`${rel}${entry.name}`);
    }
  };
  walk(root, '');
  return out.sort();
}

/** The company rules of <wiki>/rules/**\/*.md, or '' when no page has text. */
function wikiRules(where) {
  const dir = path.join(where.wiki.path, 'rules');
  const texts = [];
  for (const name of ruleFiles(where)) {
    const body = ruleBody(readFileSync(path.join(dir, ...name.split('/')), 'utf8'));
    if (body) texts.push(body);
  }
  let text = texts.join('\n\n');
  if (text.length > MAX_WIKI_RULES) text = `${text.slice(0, MAX_WIKI_RULES).trimEnd()}\n[cut: read the files in ${dir}]`;
  return text ? `# Company rules (${dir})\n\n${text}` : '';
}

function pathsLine(pluginDir, where) {
  const parts = [`\`<plugin>\` is \`${pluginDir}\`.`];
  if (where) {
    parts.push(`\`<repo>\` is \`${where.repo.path}\`.`);
    if (where.wiki.exists) parts.push(`\`<wiki>\` is \`${where.wiki.path}\`.`, `\`<config>\` is \`${where.configDir}\`.`);
    else parts.push(`The wiki \`${where.wiki.path}\` does not exist.`);
  }
  return parts.join(' ');
}

/**
 * The verb table of the host: the text of <plugin>/hosts/claude.md up to the heading after "## Host verbs",
 * and a line that names the file for the other parts (the board page, the feature documentation).
 * Returns '' when the file cannot be read.
 */
export function hostTable(pluginDir) {
  const file = path.join(pluginDir, 'hosts', 'claude.md');
  let text;
  try { text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim(); } catch { return ''; }
  const verbs = text.indexOf('\n## Host verbs');
  const next = verbs === -1 ? -1 : text.indexOf('\n## ', verbs + 1);
  if (next === -1) return text;
  return `${text.slice(0, next).trimEnd()}\n\nMore steps for this host are in \`${file}\`: the feature documentation. Read that file before you advise on a feature of the host.`;
}

/**
 * The file of the closed ticket with this key, or ''. A closed ticket has a summary page in the wiki (tickets/<key>.md):
 * in the checkout of the session first, then in the main checkout. It checks only the files of this key.
 */
function closedFile(where, key) {
  const names = [...new Set([key.toLowerCase(), key.toUpperCase(), key])];
  const wikis = [...new Set([where.wiki.path, ...(where.wiki.source === 'override' ? [] : [wikiOf(where.repo.path)])])];
  return wikis.flatMap((wiki) => names.map((name) => path.join(wiki, 'tickets', `${name}.md`))).find((file) => existsSync(file)) ?? '';
}

/** Step 1 of the ticket part: the session title of a known ticket. */
function titleLine(title) {
  return `1. The Balaur hook set the session title to "${title}", unless the session already had a custom title. You cannot see the title, so do not ask the user to rename the session now. In a ticket worktree, the hook corrects the title at the next prompt of the user. At a state change that must show before the next prompt (a 🟡 gate), and at Close (✅), tell the user to run \`/rename <new title>\`. In the main checkout, always tell the user to run \`/rename <new title>\`.`;
}

/** Step 1 of the ticket part: the session title of a new ticket. */
function freshTitleLine(key, title) {
  return `1. The Balaur hook set the session title to "${title}". After the Start interview, tell the user to run \`/rename ${key} - ▶️ - <summary>\`. This \`/rename\` is needed only until the session moves into the ticket worktree.`;
}

/**
 * The ticket part: the title, Resume or Start, the Now card, and the place line.
 * Returns { lines, key, title }, with lines [] when no ticket matches.
 * promptOnly: match only a key in the prompt, not the folder or the branch.
 */
function ticketPart(event, where, balaur, env, { promptOnly = false } = {}) {
  const cwd = event.cwd || process.cwd();
  const here = where.top;
  const branch = git(cwd, ['branch', '--show-current']);
  // The folder match reads the tickets of the tree of the session. The key match reads the tickets of all worktrees (Resume from the main checkout).
  const own = listTickets(where.wiki.path);
  const all = listAllTickets(where);
  const tickets = all.filter((entry) => entry.ticket);
  const lines = [];
  const inMain = Boolean(here) && samePath(here, where.repo.path);
  let config;
  const getConfig = () => (config === undefined ? (config = safeConfig(where)) : config);
  let match = promptOnly ? null : ticketOfFolder(own.filter((entry) => entry.ticket), { here, branch, inMain, getConfig });
  if (!match) match = findByKey(tickets, event.prompt);

  if (match) {
    const { ticket, file } = match;
    const title = sessionTitle(ticket);
    const card = nowCard(readFileSync(file, 'utf8'));
    lines.push(
      `Balaur ticket session: ${ticket.key}, state ${STATE_EMOJI[ticket.state]} ${ticket.state}, phase ${ticket.phase}, workflow ${ticket.workflow}.`,
      `README: ${file}`,
      titleLine(title),
      '2. Load the ticket skill and follow Resume.',
    );
    if (card?.text) lines.push('', 'Now card from the README:', card.text);
    else lines.push('', `Next: ${ticket.next}${ticket.waitingOn ? ` · Waiting on: ${ticket.waitingOn}` : ''}`);
    const recorded = ticket.worktree && here && samePath(ticket.worktree, here);
    const place = recorded ? '' : placeLine(here, where.repo.path, ticket.worktree);
    if (place) lines.push('', place.replaceAll('<KEY>', ticket.key));
    return { lines, key: ticket.key, title };
  }
  // A ticket folder whose README cannot be read: the same match rules on its head. It is not a new ticket.
  const unreadable = (list) => list.filter((entry) => !entry.ticket).map((entry) => ({ ...entry, ticket: entry.head }));
  const stuck = (promptOnly ? null : ticketOfFolder(unreadable(own), { here, branch, inMain, getConfig })) ?? findByKey(unreadable(all), event.prompt);
  if (stuck) {
    return { lines: [`Balaur: the ticket folder ${stuck.folder} has a README that Balaur cannot read: ${stuck.error} README: ${stuck.file}. Do not start this ticket again. Show the user the error, and repair the README only as the user says.`], key: '', title: '' };
  }
  // The prompt hook runs only before the session has a title, and it takes a key only as a whole word.
  const candidates = promptOnly ? [...String(event.prompt).matchAll(STRICT_KEY)].map((m) => m[0]) : tokens(event.prompt);
  // In the prompt hook a key counts only as the first word, after start, resume, ticket, or work (and an optional `on`), or when the prompt holds a URL.
  const prompt = String(event.prompt);
  const lead = promptOnly ? /^\s*(?:(?:start|resume|ticket|work)\s+(?:on\s+)?)?([A-Z][A-Z0-9]*-\d+)(?![A-Za-z0-9-])/i.exec(prompt)?.[1]?.toUpperCase() : null;
  const hasUrl = /https?:\/\/\S/i.test(prompt);
  const allowed = (token) => !promptOnly || hasUrl || token === lead;
  // A local key L-<n> is a fresh key only when it has a closed page.
  const fresh = candidates.find((token) => /^[A-Z][A-Z0-9]*-\d+$/.test(token) && allowed(token) && !NOT_KEYS.has(token.split('-')[0]) && (token.startsWith(`${LOCAL_PREFIX}-`) ? Boolean(closedFile(where, token)) : true));
  if (!fresh) return { lines: [], key: '', title: '' };
  const closed = closedFile(where, fresh);
  if (closed) return { lines: [`Balaur: ${fresh} is a closed ticket. Its summary page is ${closed}. Do not start it again unless the user asks.`], key: '', title: '', closed: true };
  const title = `${fresh} - ▶️ - Start ticket`;
  lines.push(
    `Balaur: the ${promptOnly ? '' : 'first '}prompt names ${fresh}, and the wiki has no ticket folder for it yet.`,
    freshTitleLine(fresh, title),
    `2. Load the ticket skill and follow Start. Name the worktree and branch with \`${balaur} worktree ${fresh} --summary "<goal>"\`.`,
  );
  const place = placeLine(here, where.repo.path, undefined);
  if (place) lines.push('', place.replaceAll('<KEY>', fresh));
  return { lines, key: fresh, title };
}

function ticketText(lines, balaur) {
  const text = lines.join('\n').replaceAll('`balaur.mjs ', `\`${balaur} `);
  return text.length > MAX_CONTEXT ? `${text.slice(0, MAX_CONTEXT - 20).trimEnd()}\n[cut: read the README]` : text;
}

function locate(event) {
  try { return resolve({ cwd: event.cwd || process.cwd() }); } catch { return null; /* not in a Git repository */ }
}

/**
 * The full Balaur context for one session, without the end marker: { body, title }.
 * body is '' when no part can be read. cli is the absolute path of balaur.mjs.
 */
export function buildContext(event, { cli, env = process.env } = {}) {
  if (!event || !cli) return { body: '', title: '' };
  const pluginDir = path.dirname(path.dirname(cli));
  const balaur = `node "${cli}"`;
  const where = locate(event);

  let ticket = '';
  let title = '';
  try {
    if (where?.wiki.exists) {
      const found = ticketPart(event, where, balaur, env);
      ticket = found.lines.length ? ticketText(found.lines, balaur) : '';
      title = found.title;
    }
  } catch { ticket = ''; title = ''; }

  // The style rule loads unless the policy says styleRules: false. No wiki or a config that cannot be read keeps it.
  const style = !where?.wiki.exists || safeConfig(where)?.policy?.styleRules !== false;
  const rules = pluginRules(pluginDir, { style });
  let company = '';
  try { if (where?.wiki.exists) company = wikiRules(where); } catch { company = ''; }
  if (!ticket && !rules && !company) return { body: '', title: '' };

  const table = hostTable(pluginDir);
  const parts = [`# Balaur session context\n\n${pathsLine(pluginDir, where)}`];
  if (ticket) parts.push(`# Balaur ticket context\n\n${ticket}`);
  if (rules) parts.push(rules);
  if (table) parts.push(table);
  if (company) parts.push(company);
  return { body: parts.join('\n\n'), title };
}

/** The full Balaur context as one text with the end marker, or '' when no part can be read. */
export function contextText(event, options) {
  const { body } = buildContext(event, options);
  return body ? `${body}\n\n${END_MARKER}` : '';
}

/** Splits text at blank lines (or at line ends in a long paragraph) into parts of at most size characters. */
export function splitParts(text, size = PART_SIZE) {
  const pieces = [];
  for (const paragraph of text.split('\n\n')) {
    let rest = paragraph;
    while (rest.length > size) {
      let cut = rest.lastIndexOf('\n', size);
      if (cut <= 0) cut = size;
      pieces.push(rest.slice(0, cut));
      rest = rest.slice(cut).replace(/^\n/, '');
    }
    if (rest) pieces.push(rest);
  }
  // A part ends before a heading when one is in its second half, so a section stays together.
  const parts = [];
  let current = [];
  const length = (list) => list.reduce((sum, piece) => sum + piece.length + 2, -2);
  for (const piece of pieces) {
    if (current.length && length([...current, piece]) > size) {
      let cut = current.length;
      for (let i = current.length - 1; i > 0; i--) {
        if (length(current.slice(0, i)) < size / 2) break;
        if (/^#{1,6} /.test(current[i])) { cut = i; break; }
      }
      parts.push(current.slice(0, cut).join('\n\n'));
      current = current.slice(cut);
      if (current.length && length([...current, piece]) > size) { parts.push(current.join('\n\n')); current = []; }
    }
    current.push(piece);
  }
  if (current.length) parts.push(current.join('\n\n'));
  return parts;
}

/**
 * The numbered Claude Code parts of the body. The last part has the end marker, or a cut note.
 * Each handler builds the body again, so each header has the id of its body: parts with different ids
 * come from different texts.
 */
export function claudeParts(body, balaur) {
  const id = createHash('sha256').update(body).digest('hex').slice(0, 8);
  let parts = splitParts(body);
  const complete = parts.length <= CLAUDE_PARTS;
  if (!complete) parts = parts.slice(0, CLAUDE_PARTS);
  return parts.map((text, i) => {
    const last = i === parts.length - 1;
    const tail = !last ? '' : complete ? `\n\n${END_MARKER}` : `\n\n[cut: the Balaur context has more than ${CLAUDE_PARTS} parts. Run \`${balaur} context\` for the full text.]`;
    return `Balaur context part ${i + 1} of ${parts.length}, id ${id}. Claude Code can give the parts in any order: read them in number order. When the ids are not all the same, run \`${balaur} context\` and follow its output.\n\n${text}${tail}`;
  });
}

/**
 * The hook result for one session start event, or {}.
 * It is { hookSpecificOutput } with part `part` of the context; part 1 also sets the session title.
 */
export function sessionStart(event, { cli, env = process.env, part = 1 } = {}) {
  const { body, title } = buildContext(event, { cli, env });
  // Part 1: keep the status line shim of the plugin data folder on the current plugin root. It never creates the shim.
  if (part === 1 && env.CLAUDE_PLUGIN_DATA) {
    try { refreshShim(env.CLAUDE_PLUGIN_DATA, pluginRoot); } catch { /* The hook never blocks a session. */ }
  }
  // Part 1: the git pre-push hook file of a repository that uses Balaur names the current plugin root.
  // Only an event with a folder counts: with no folder the hook has the folder of its process, and that is not the repository of a session.
  if (part === 1 && event?.cwd) {
    try {
      const where = locate(event);
      if (where?.wiki.exists) ensureHook(where, pluginRoot);
    } catch { /* The hook never blocks a session. The PreToolUse hook and doctor report a file that is not current. */ }
  }
  if (!body) return {};
  const text = claudeParts(body, `node "${cli}"`)[part - 1];
  if (!text) return {};
  const output = { hookEventName: 'SessionStart', additionalContext: text };
  if (part === 1 && title && balaurOwnsTitle(event.title, title)) output.sessionTitle = title;
  return { hookSpecificOutput: output };
}

/**
 * The Claude Code UserPromptSubmit result, or {}. When the prompt names a ticket key and the session
 * has no custom title yet, it gives the ticket part and sets the session title.
 * A turn that Claude Code started by itself (ownTurn) gives {}. A key after the first PROMPT_HEAD characters and a closed ticket give no ticket part.
 */
export function promptSubmit(event, { cli, env = process.env } = {}) {
  if (!event || !cli || ownTurn(event.prompt)) return {};
  const where = locate(event);
  if (!where?.wiki.exists) return {};
  const balaur = `node "${cli}"`;
  const parts = [];
  let titleOut = '';
  // In a linked worktree of an open ticket, the folder decides: the key path does not run.
  if (where.repo.worktree && where.top) {
    try {
      const all = listAllTickets(where).filter((entry) => entry.ticket && entry.ticket.state !== 'done');
      const here = all.filter((entry) => entry.ticket.worktree && samePath(entry.ticket.worktree, where.top));
      if (here.length > 1) return {};
      if (here.length === 1) {
        const title = sessionTitle(here[0].ticket);
        if (title !== event.title && (balaurOwnsTitle(event.title, title) || balaurKeyNotOpen(event.title, all))) return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', sessionTitle: title } };
        return {};
      }
    } catch { /* The folder match failed: use the key path. */ }
  }
  const head = { ...event, prompt: String(event.prompt).slice(0, PROMPT_HEAD) };
  if (!event.title && tokens(head.prompt).length) {
    try {
      const found = ticketPart(head, where, balaur, env, { promptOnly: true });
      if (found.lines.length && !found.closed) { parts.push(`# Balaur ticket context\n\n${ticketText(found.lines, balaur)}`); titleOut = found.title; }
    } catch { /* No ticket part. */ }
  }
  if (!parts.length) return {};
  return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: parts.join('\n\n'), ...(titleOut ? { sessionTitle: titleOut } : {}) } };
}
