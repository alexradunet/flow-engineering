// The gate guard in a Claude Code session: the PreToolUse hook. It reads each shell command before it runs.
// The approval command `balaur.mjs gate-approve` gets `ask` in each folder and each mode of the guard,
// also with BALAUR_GATE_GUARD=off: an approval is the yes of the user, so the agent must not give it alone.
// In a mode with no prompt, it is denied, and the user runs it in a terminal.
// The gates of a push are not checked here. The git pre-push hook checks them on the pushed commits (pre-push.mjs): Git gives it the exact
// commits, and this file sees only the words of a command. For a push, this hook keeps 2 small checks in a repository that uses Balaur:
// a push in a form that runs no git hook (--no-verify, core.hooksPath) is denied, and the hook file is made current before the push.
// BALAUR_GATE_GUARD (deny, ask, off) sets the answer to these 2 checks. It reads the words of the command, so it is a net and not a wall.
// It never stops other work: a folder with no repository, or a repository with no wiki/balaur, lets the command run.
import { spawnSync } from 'node:child_process';
import { resolve } from './repo.mjs';
import { hasBalaur, wikiOf } from './layout.mjs';
import { BALAUR_VALUE_OPTIONS } from './cli-options.mjs';
import { pluginRoot } from './plugin-root.mjs';
import { ensureHook } from './pre-push.mjs';

export const GUARD_MODES = ['deny', 'ask', 'off'];

/** The mode of the guard: BALAUR_GATE_GUARD (deny, ask, off), else deny. The wiki has no value for it: the agent can edit the wiki, but not the environment of the hook. */
export function guardMode(env = process.env) {
  const fromEnv = String(env.BALAUR_GATE_GUARD ?? '').trim().toLowerCase();
  if (GUARD_MODES.includes(fromEnv)) return fromEnv;
  return 'deny';
}
const ENDS = ';|&()`';
// The wrappers that start another command, with their options that take a value (the next word).
const WRAPPERS = new Map([
  ['sudo', new Set(['-u', '-g', '-C', '-D', '--user', '--group', '--chdir'])],
  ['env', new Set(['-u', '-C', '--unset', '--chdir'])],
  ['nice', new Set(['-n', '--adjustment'])],
  ['timeout', new Set(['-s', '-k', '--signal', '--kill-after'])],
  ['stdbuf', new Set(['-i', '-o', '-e', '--input', '--output', '--error'])],
  ['command', new Set()],
  ['exec', new Set(['-a'])],
  ['time', new Set(['-f', '-o', '--format', '--output'])],
  ['nohup', new Set()],
]);
// A shell keyword before a command is not the tool. A command that starts with a word of NO_TOOL has no tool.
const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'do', 'while', 'until', '{', '!']);
const NO_TOOL = new Set(['for', 'select', 'case', 'fi', 'done', 'esac', '}']);
// The tools that run JavaScript, and the launchers of balaur (`engineering` is the command of the fleet package).
const BALAUR_COMMANDS = ['balaur.mjs', 'balaur', 'engineering'];
const SCRIPT_TOOLS = new Set(['node', 'bun', 'deno']);
const LAUNCHERS = new Set(['npx', 'balaur', 'balaur.mjs', 'engineering']);
const EVAL_OPTIONS = new Set(['-e', '--eval', '-p', '--print', '--import', '-r', '--require']);
const APPROVAL_TEXT = /gate-approve|approve\.mjs|approveGate/;
// The options of git that take the next word as their value. `-c` and `--config-env` are read by gitCall.
const GIT_VALUE_OPTIONS = new Set(['-C', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--exec-path']);
// The shells that run the text of a heredoc or a pipe as commands.
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const HELP = new Set(['--help', '-h']);
// Permission modes in which a host runs a command with no prompt, also after a hook `ask` (GH-2: Claude Code bypassPermissions).
const NO_PROMPT_MODES = new Set(['bypassPermissions']);

/**
 * The delimiter of a heredoc that starts at `text[start]` (after `<<` or `<<-`): { delimiter, end, quoted }.
 * Quotes in the delimiter word group it, and they are not part of it: `'EOF'` and `"EOF"` give `EOF`.
 * `quoted` is true when a quote or a backslash is in the word: the shell expands nothing in that body.
 */
function heredocDelimiter(text, start) {
  let i = start;
  while (text[i] === ' ' || text[i] === '\t') i++;
  let delimiter = '';
  let quoted = false;
  while (i < text.length && !/\s/.test(text[i]) && !ENDS.includes(text[i]) && text[i] !== '<' && text[i] !== '>') {
    const c = text[i];
    if (c === "'" || c === '"') {
      const close = text.indexOf(c, i + 1);
      const stop = close === -1 ? text.length : close;
      delimiter += text.slice(i + 1, stop);
      quoted = true;
      i = stop + 1;
    } else if (c === '\\' && i + 1 < text.length) { delimiter += text[i + 1]; quoted = true; i += 2; }
    else { delimiter += c; i++; }
  }
  return { delimiter, end: i, quoted };
}

/** The index of the `)` that closes the `(` at `text[open]`, or -1. Quotes and escapes inside are skipped. */
function matchParen(text, open) {
  let depth = 0;
  let quote = '';
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = '';
    } else if (c === '\\') i++;
    else if (c === "'" || c === '"') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

/**
 * The substitution that starts at `text[i]`: `$( )` or a pair of backticks. It gives { inner, end } (the text inside, and the index of
 * the last character), or null. A substitution with no end runs to the end of the text, as a shell reads it.
 */
function substitutionAt(text, i) {
  if (text[i] === '$' && text[i + 1] === '(') {
    const close = matchParen(text, i + 1);
    return { inner: text.slice(i + 2, close === -1 ? text.length : close), end: close === -1 ? text.length - 1 : close };
  }
  if (text[i] === '`') {
    let close = -1;
    for (let j = i + 1; j < text.length && close === -1; j++) {
      if (text[j] === '\\') j++;
      else if (text[j] === '`') close = j;
    }
    return { inner: text.slice(i + 1, close === -1 ? text.length : close), end: close === -1 ? text.length - 1 : close };
  }
  return null;
}

/** The inner text of each `$( )` and backtick span of a heredoc body. A backslash before `$` or a backtick makes it text. */
function bodySubstitutions(body) {
  const found = [];
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\') { i++; continue; }
    const sub = substitutionAt(body, i);
    if (sub) { found.push(sub.inner); i = sub.end; }
  }
  return found;
}

/**
 * The commands of one shell line, each as a list of words. Quotes group a word.
 * `&&`, `||`, `;`, `|`, `&`, parentheses, backticks, and new lines end a command.
 * A backslash is an escape only before a space, a quote, or one of these characters: each other backslash stays in the word.
 * The text of a heredoc (`<<EOF`, `<<'EOF'`, `<<-EOF`) is data, not commands: the lines up to the end line give no command.
 * There are 2 exceptions, so that the text that a shell runs stays visible: a line with a shell command (`bash <<EOF`,
 * `cat <<EOF | sh`) keeps the heredoc text as commands, and `<<` in arithmetic (`$((a<<b))`) starts no heredoc.
 * A `#` at the start of a word starts a comment up to the end of the line, as in a shell.
 * `$( )` and backticks give commands, also inside double quotes. A heredoc with an unquoted delimiter gives the `$( )` and
 * backtick spans of its body as commands, because the shell runs them. A quoted delimiter keeps the whole body as data.
 */
export function shellCommands(line) {
  return scanShell(line).filter((item) => item.words).map((item) => item.words);
}

/**
 * The items of a shell line, in order: `{ words }` for a command (with `heredoc`, the body text of its heredocs, when it has them,
 * and `prev` and `next`, the operators before and after it: `;`, `&&`, `||`, `|`, `&`, or null for a new line or a group),
 * and `{ open: true }` and `{ close: true }` for each parenthesis or backtick pair, so that a caller can scope a `cd`.
 */
function scanShell(line) {
  const text = String(line ?? '');
  const items = [];
  let words = [];
  let word = null;
  let quote = '';
  let heredocs = [];
  let tick = false; // true between a pair of backticks
  let lineStart = 0; // the index in `text` of the start of the current line
  let lineFirst = 0; // the index in `items` of the first item of the current line
  let arithOpen = 0; // the count of `((` with no `))` in the lines before the current line
  const arithDepth = (part) => (part.match(/\(\(/g) ?? []).length - (part.match(/\)\)/g) ?? []).length;
  let lastOp = null; // the operator before the next command
  let lastItem = null; // the command item that the last endCommand call made, to set its `next`
  const endWord = () => { if (word !== null) { words.push(word); word = null; } };
  const inside = (inner) => { items.push({ open: true }, ...scanShell(inner), { close: true }); };
  // The commands of substitutions in quotes wait until their own command is done, so that the command comes first.
  let pending = [];
  const endCommand = () => {
    endWord();
    lastItem = null;
    if (words.length) { lastItem = { words, prev: lastOp }; items.push(lastItem); lastOp = null; }
    words = [];
    for (const inner of pending) inside(inner);
    pending = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && next !== undefined && '"\\$`'.includes(next)) { word += next; i++; }
      else if (quote === '"' && (c === '$' || c === '`') && substitutionAt(text, i)) {
        // The shell runs a substitution inside double quotes. The word keeps its text.
        const sub = substitutionAt(text, i);
        pending.push(sub.inner);
        word += text.slice(i, sub.end + 1);
        i = sub.end;
      }
      else word += c;
      continue;
    }
    // `$'push'` and `$"push"` are quoted words: the `$` is not part of the word.
    if (c === '$' && (next === "'" || next === '"')) continue;
    if (c === "'" || c === '"') { quote = c; word ??= ''; continue; }
    if (c === '\\' && next !== undefined && (/\s/.test(next) || `'"\\<>#${ENDS}`.includes(next))) {
      if (next !== '\n') word = (word ?? '') + next;
      i++;
      continue;
    }
    if (c === '#' && word === null) {
      const stop = text.indexOf('\n', i);
      i = (stop === -1 ? text.length : stop) - 1;
      continue;
    }
    if (c === '<' && next === '<') {
      endWord();
      if (text[i + 2] === '<') { i += 2; continue; } // `<<<` is a here-string: its word is data on the same line.
      // Arithmetic can go over lines: `(( x = 1 +` and then `2 << y ))` starts no heredoc.
      const arithmetic = arithOpen + arithDepth(text.slice(lineStart, i)) > 0;
      const strip = text[i + 2] === '-';
      const { delimiter, end, quoted } = heredocDelimiter(text, i + (strip ? 3 : 2));
      // Only a name is a delimiter, and not in arithmetic. So `$((1<<2))` starts no heredoc, and it cannot hide the commands after it.
      if (!arithmetic && /^[A-Za-z_][A-Za-z0-9_]*$/.test(delimiter)) { heredocs.push({ delimiter, strip, quoted, owner: words }); i = end - 1; }
      else i += 1;
      continue;
    }
    if (c === '\n') {
      endCommand();
      lastOp = null;
      arithOpen = Math.max(0, arithOpen + arithDepth(text.slice(lineStart, i)));
      // A shell on this line runs the heredoc text (`bash <<EOF`, `cat <<EOF | sh`), so that text stays as commands.
      const runsText = items.slice(lineFirst).some((item) => item.words && SHELLS.has(toolName(toolWords(item.words)[0])));
      if (runsText) heredocs = [];
      // Skip the text of each heredoc of this line, up to and with its end line.
      let pos = i + 1;
      for (const { delimiter, strip, quoted, owner } of heredocs) {
        const bodyStart = pos;
        let bodyEnd = text.length;
        while (pos < text.length) {
          const stop = text.indexOf('\n', pos);
          const lineEnd = stop === -1 ? text.length : stop;
          const lineBegin = pos;
          const body = text.slice(pos, lineEnd).replace(/\r$/, '');
          pos = lineEnd + 1;
          if ((strip ? body.replace(/^\t+/, '') : body) === delimiter) { bodyEnd = lineBegin; break; }
        }
        const body = text.slice(bodyStart, bodyEnd);
        // The command keeps the body text, for the scan of node and shells. An unquoted body gives its substitutions as commands.
        const command = items.find((item) => item.words === owner);
        if (command) command.heredoc = (command.heredoc ?? '') + body;
        if (!quoted) for (const inner of bodySubstitutions(body)) inside(inner);
      }
      heredocs = [];
      i = pos - 1;
      lineStart = pos;
      lineFirst = items.length;
      continue;
    }
    if (/\s/.test(c)) { endWord(); continue; }
    if (c === '(' || c === ')') { endCommand(); lastOp = null; items.push(c === '(' ? { open: true } : { close: true }); continue; }
    if (c === '`') {
      // An opening backtick stays in the word, as `$` does, so that `cd `pwd`` has a target that is not known.
      if (!tick) word = (word ?? '') + c;
      endCommand();
      lastOp = null;
      items.push(tick ? { close: true } : { open: true });
      tick = !tick;
      continue;
    }
    if (ENDS.includes(c)) {
      endCommand();
      // The operator: `&&` and `||` are one operator, `|&` is a pipe, and `>&`, `<&`, and `&>` are redirections, not a background `&`.
      let op = c;
      if ((c === '&' || c === '|') && next === c) { op = c + c; i++; }
      else if (c === '|' && next === '&') i++;
      else if (c === '&' && (text[i - 1] === '>' || text[i - 1] === '<' || next === '>')) op = ';';
      if (lastItem) lastItem.next = op;
      lastOp = op;
      continue;
    }
    word = (word ?? '') + c;
  }
  endCommand();
  return items;
}

/**
 * The words of a command without the variable assignments, the shell keywords (`if`, `then`, `do`, `!`, ...), and the wrappers
 * with their options (`sudo -u x`, `timeout -s KILL 30`, `nice -n 5`, ...) before the tool. A command that starts with `for`, `case`,
 * `fi`, `done`, or `}` has no tool.
 */
function toolWords(words) {
  let i = 0;
  while (i < words.length) {
    const word = words[i];
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(word) || KEYWORDS.has(word)) { i++; continue; }
    const name = toolName(word);
    if (!WRAPPERS.has(name)) break;
    const step = skipWrapper(name, words, i);
    if (step.words) return toolWords(step.words);
    i = step.next;
  }
  return NO_TOOL.has(words[i]) ? [] : words.slice(i);
}

/**
 * The end of a wrapper: { next } is the index of the first word after the wrapper and its options. The options of WRAPPERS take a value;
 * any other option has no value. `--` ends the options, and `timeout` takes one duration word. `env -S <text>` splits its text into a
 * command, so it gives { words }: the words of that text, then the words after it.
 */
function skipWrapper(name, words, from) {
  const values = WRAPPERS.get(name);
  let i = from + 1;
  while (i < words.length) {
    const word = words[i];
    if (word === '--') { i++; break; }
    if (name === 'env' && /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) { i++; continue; }
    if (!word.startsWith('-') || word === '-') break;
    if (name === 'env' && (word === '-S' || word === '--split-string')) {
      return { words: [...(shellCommands(words[i + 1] ?? '')[0] ?? []), ...words.slice(i + 2)] };
    }
    if (name === 'env' && (word.startsWith('--split-string=') || /^-S./.test(word))) {
      return { words: [...(shellCommands(word.startsWith('--') ? word.slice(15) : word.slice(2))[0] ?? []), ...words.slice(i + 1)] };
    }
    i += values.has(word) ? 2 : 1;
  }
  if (name === 'timeout' && i < words.length) i++;
  return { next: i };
}

const toolName = (word) => String(word ?? '').split(/[\\/]/).pop().toLowerCase();

/**
 * The approval action of a balaur call, or null. The call is `node <...>/balaur.mjs` or a launcher (`balaur`, `engineering`).
 * `gate-approve` is an action, except with `--dry-run` or a help word. A subcommand that the guard cannot read (it has `$` or a backtick)
 * can be `gate-approve`, so it is an action with `scan: true`.
 */
function approveCall(words, cwd) {
  const tool = toolName(words[0]);
  const base = (word) => String(word).split(/[\\/]/).pop().toLowerCase();
  let rest;
  if (tool === 'node') {
    const at = words.findIndex((word, i) => i > 0 && base(word) === 'balaur.mjs');
    if (at === -1) return null;
    rest = words.slice(at + 1);
  } else if (BALAUR_COMMANDS.includes(base(words[0]))) rest = words.slice(1);
  else return null;
  // Plain words and option values: a value option takes the next word, so a quoted --answer is one word.
  const plain = [];
  let answer = '';
  let flags = false;
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i];
    const joined = /^(--[a-z-]+)=(.*)$/s.exec(word);
    if (joined && BALAUR_VALUE_OPTIONS.has(joined[1])) { if (joined[1] === '--answer') answer = joined[2]; continue; }
    if (BALAUR_VALUE_OPTIONS.has(word)) { if (word === '--answer') answer = rest[i + 1] ?? ''; i++; continue; }
    if (word === '--dry-run' || HELP.has(word)) { flags = true; continue; }
    if (!word.startsWith('-')) plain.push(word);
  }
  const [sub, first, second] = plain;
  if (sub === 'gate-approve' && !flags) return { kind: 'approve', cwd, command: 'gate-approve', key: first ?? '', gate: second ?? '', answer };
  if (sub !== undefined && /[$`]/.test(sub) && !flags) return { kind: 'approve', cwd, command: 'approve text', scan: true, key: '', gate: '', answer: '', files: [] };
  return null;
}

/**
 * True when a command can run an approval in a form that approveCall does not read (the text scan). It is true when:
 * (a) the tool is node, bun, deno, or npx, and its script word (the first word that is no option) is not known (it has `$` or a backtick),
 *     and a word is `gate-approve`; or the script word is balaur.mjs or a launcher of balaur, and
 *     `gate-approve` is the subcommand of the call that approveCall reads. For npx the launcher can follow options;
 * (b) the tool is node, bun, or deno, and the value of `-e`, `--eval`, `-p`, `--print`, `--import`, or `-r` names `approve.mjs` or `approveGate`;
 * (c) the tool is a shell with `-c`, and its string names `gate-approve` or `approve.mjs`;
 * (d) the tool is node, bun, deno, or a shell, and the body of its heredoc names one of these.
 * In form (a), a dry run or a help word is no approval. A plain `node --check .../approve.mjs` or `node --test` is none of these.
 * `grep` and `cat` are other tools, so they give no verdict.
 */
function approvalText(words, heredoc) {
  const tool = toolName(words[0]);
  const rest = words.slice(1);
  // A dry run or a help word is an option of the approval only in form (a). In `bash -c "..." --dry-run` it is a parameter of the shell.
  const dry = rest.includes('--dry-run') || rest.some((word) => HELP.has(word));
  const script = SCRIPT_TOOLS.has(tool);
  if (script || tool === 'npx') {
    const first = rest.find((word) => !word.startsWith('-'));
    if (first !== undefined && /[$`]/.test(first)) {
      if (!dry && rest.includes('gate-approve')) return true;
    } else if (first !== undefined) {
      const at = rest.findIndex((word) => LAUNCHERS.has(toolName(word)) || toolName(word) === 'balaur.mjs');
      if (at !== -1 && (tool === 'npx' || rest[at] === first) && approveCall(['balaur', ...rest.slice(at + 1)], '')) return true;
    }
  }
  if (script) {
    for (let i = 0; i < rest.length; i++) {
      const joined = /^(--[a-z-]+)=(.*)$/s.exec(rest[i]);
      const value = joined && EVAL_OPTIONS.has(joined[1]) ? joined[2] : EVAL_OPTIONS.has(rest[i]) ? rest[i + 1] : null;
      if (value !== null && value !== undefined && /approve\.mjs|approveGate/.test(value)) return true;
    }
  }
  if (SHELLS.has(tool)) {
    const at = rest.findIndex((word) => /^-[a-z]*c[a-z]*$/.test(word));
    if (at !== -1 && rest.slice(at + 1).some((word) => APPROVAL_TEXT.test(word))) return true;
  }
  return (script || SHELLS.has(tool)) && typeof heredoc === 'string' && APPROVAL_TEXT.test(heredoc);
}

/**
 * A git call: its subcommand, the arguments after it, and the config values that its options give (`-c <key>=<value>` and `--config-env`).
 * The folder of `-C` is not read: Git itself runs the pre-push hook in the repository of a push.
 */
function gitCall(words) {
  const config = [];
  let i = 1;
  while (i < words.length) {
    const word = words[i];
    if ((word === '-c' || word === '--config-env') && words[i + 1] !== undefined) { config.push(words[i + 1]); i += 2; }
    else if (word.startsWith('--config-env=')) { config.push(word.slice('--config-env='.length)); i += 1; }
    else if (GIT_VALUE_OPTIONS.has(word)) i += 2;
    else if (word.startsWith('-')) i += 1;
    else break;
  }
  return { sub: words[i] ?? '', args: words.slice(i + 1), config };
}

const PUSH_PLUMBING = new Set(['send-pack', 'http-push']);
const configKey = (value) => String(value).split('=')[0].toLowerCase();
const configValue = (value) => String(value).slice(String(value).indexOf('=') + 1);

/**
 * The form of a push that runs no git hook, or '' for a push that runs them. Git starts the Balaur pre-push hook for each push, except with:
 * - the push option `--no-verify` (Git takes each prefix that is not ambiguous, from `--no-veri`), also in the value of an alias;
 * - a config option that moves the hooks or loads another config file: `-c core.hooksPath=...`, `-c include.path=...`, `-c includeIf...`, and the same keys with `--config-env`;
 * - a `GIT_CONFIG...` variable in front of the command (GIT_CONFIG_COUNT with GIT_CONFIG_KEY_0=core.hooksPath, GIT_CONFIG_PARAMETERS, GIT_CONFIG_GLOBAL).
 * `before` holds the words in front of the tool: assignments and wrappers.
 */
function pushBypass(before, call) {
  const variable = before.find((word) => /^GIT_CONFIG[A-Z0-9_]*=/.test(word));
  if (variable) return `the variable ${variable.split('=')[0]}`;
  const moved = call.config.find((value) => ['core.hookspath', 'include.path'].includes(configKey(value)) || configKey(value).startsWith('includeif.'));
  if (moved) return `the git option -c ${moved.split('=')[0]}`;
  if ([...call.args, ...call.config.map(configValue)].some((word) => /(^|\s)--no-veri/.test(word))) return '--no-verify';
  return '';
}

/**
 * The guarded actions of a shell line.
 * - `approve`: a `balaur.mjs gate-approve` call (not with `--dry-run` or a help word), with its
 *   `command`, and the `key`, `gate`, and `answer`. A command that approveCall
 *   does not read, but that the text scan finds (approvalText), is an `approve` action with `scan: true`.
 * - `push`: each `git push`, with `bypass`: the form that runs no git hook (pushBypass), or ''. A git call with another subcommand is a push
 *   when a `-c alias...` option gives it a value with the word `push` (`git -c alias.p='push --no-verify' p`).
 *   `git send-pack` and `git http-push` are a push that runs no hook: their `bypass` is the command.
 *   A dry run is a push too: the guard reads no other push option.
 * The gates of a push are not checked here: the git pre-push hook checks the pushed commits (pre-push.mjs).
 * `cwd` is the session folder. A `cd` or `git -C` in the line is not read.
 */
export function guardActions(line, cwd) {
  const actions = [];
  for (const item of scanShell(line)) {
    if (!item.words) continue;
    const words = toolWords(item.words);
    if (!words.length) continue;
    const approval = approveCall(words, cwd);
    if (approval) { actions.push(approval); continue; }
    if (approvalText(words, item.heredoc)) { actions.push({ kind: 'approve', cwd, command: 'approve text', scan: true, key: '', gate: '', answer: '', files: [] }); continue; }
    if (toolName(words[0]) !== 'git') continue;
    const call = gitCall(words);
    const alias = call.config.some((value) => configKey(value).startsWith('alias.') && /\bpush\b/.test(configValue(value)));
    // The plumbing commands of a push send commits with no pre-push hook.
    if (PUSH_PLUMBING.has(call.sub)) { actions.push({ kind: 'push', cwd, bypass: `git ${call.sub}` }); continue; }
    if (call.sub !== 'push' && !alias) continue;
    actions.push({ kind: 'push', cwd, bypass: pushBypass(item.words.slice(0, Math.max(0, item.words.length - words.length)), call) });
  }
  return actions;
}

/**
 * The Claude Code hook input: { cwd, command, mode }, or null when the tool call has no shell command.
 * Claude Code gives `tool_input`. `mode` is the permission mode of the session (`permission_mode`), or '' when the host gives none.
 */
export function readToolEvent(raw) {
  let event;
  try { event = raw && raw.trim() ? JSON.parse(raw) : null; } catch { return null; }
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  const input = event.tool_input;
  const command = input && typeof input === 'object' ? input.command : null;
  if (typeof command !== 'string' || !command.trim()) return null;
  return { cwd: typeof event.cwd === 'string' ? event.cwd : '', command, mode: typeof event.permission_mode === 'string' ? event.permission_mode : '' };
}

function git(cwd, args) {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', timeout: 3000 });
  return result.status === 0 ? (result.stdout ?? '').trim() : '';
}

/** The place of a folder: { where } or { error } (not in a Git repository, or a repository that Balaur cannot place). */
function tryLocate(cwd) {
  try { return { where: resolve({ cwd }) }; } catch (error) { return { where: null, error }; }
}

/**
 * The problem of a push that Balaur cannot place: a Git work tree with wiki/balaur where resolve fails.
 * It is '' when the push can go on, also in a work tree that does not use Balaur.
 */
function unplaced(folder, { where, error }) {
  if (where || !error || git(folder, ['rev-parse', '--is-inside-work-tree']) !== 'true') return '';
  // A repository that does not use Balaur (no wiki/balaur in the top folder of the work tree) gets no verdict.
  const top = git(folder, ['rev-parse', '--show-toplevel']);
  if (!top || !hasBalaur(wikiOf(top))) return '';
  return `Balaur cannot find the wiki of this work tree: ${error.message}`;
}

/** The ask verdict for an approval command: the reason names the command and what it approves. */
function approveVerdict(action) {
  if (action.scan) {
    const question = 'this command can run a Balaur approval in a form that the guard cannot read: it names gate-approve or approve.mjs.';
    return { decision: 'ask', key: '', question, reason: `Balaur gate guard: ${question} Allow it only if you gave this answer yourself.` };
  }
  const what = `\`balaur.mjs gate-approve\` records the approval of ${action.gate || '(no gate)'} for ${action.key || '(no key)'} with the answer ${JSON.stringify(action.answer)}`;
  const key = action.key ?? '';
  const question = `this command is an approval: ${what}.`;
  return { decision: 'ask', key, question, reason: `Balaur gate guard: ${question} Allow it only if you gave this answer yourself.` };
}

/** A host that does not show a prompt in this mode runs an `ask` with no "yes", so the guard denies instead. */
function noPrompt(verdict, mode) {
  if (verdict?.decision !== 'ask' || !NO_PROMPT_MODES.has(mode)) return verdict;
  const question = verdict.question ?? `${verdict.key} has no valid approval for this step.`;
  return {
    decision: 'deny', key: verdict.key,
    reason: `Balaur gate guard: ${question} This session runs in ${mode} mode, so the host shows the user no prompt for it. Do not run the command in another form. Show the user the text and the exact command, and ask the user to run it in a terminal, or to change the permission mode of the session.`,
  };
}

/**
 * The verdict for one tool call: null to let it run, or { decision, key, reason }.
 * - An approval command (`gate-approve`) gets `ask` in each folder, also with the guard off,
 *   and `deny` in a mode with no prompt.
 * - A push gets 2 small checks, in a session whose repository uses Balaur. The gates of the push are the work of the git pre-push hook.
 *   A push in a form that runs no git hook is denied (or asked, from guardMode: BALAUR_GATE_GUARD only; default `deny`; `off` stops both checks).
 *   The hook file is made current before the push. A file that Balaur cannot make current (the hook of another tool, core.hooksPath, a write error) denies the push.
 * - A `deny` wins over an `ask`.
 */
export function preTool(event, { env = process.env } = {}) {
  if (!event?.command) return null;
  const mode = guardMode(env);
  const verdicts = [];
  // The repository of the session folder, read one time and only for a push.
  let session;
  const sessionRepo = () => {
    if (session) return session;
    const folder = event.cwd || process.cwd();
    const placed = tryLocate(folder);
    const where = placed.where;
    session = { where, uses: Boolean(where && (where.wiki.exists || hasBalaur(wikiOf(where.repo.path)))), problem: unplaced(folder, placed) };
    return session;
  };
  const stop = (question) => verdicts.push(mode === 'ask'
    ? { decision: 'ask', key: '', question, reason: `Balaur gate guard: ${question} Allow this command only if you accept the push without the gate check.` }
    : { decision: 'deny', key: '', reason: `Balaur gate guard: ${question} Do not run the command in another form. Tell the user what is wrong.` });
  for (const action of guardActions(event.command, event.cwd || process.cwd())) {
    // An approval needs no ticket, no wiki, and no readable config, and no guard mode turns it off.
    if (action.kind === 'approve') { verdicts.push(approveVerdict(action)); continue; }
    if (mode === 'off') continue;
    const repo = sessionRepo();
    // A work tree with wiki/balaur that Balaur cannot place (a work tree of a bare repository) has no hook file that Balaur can check.
    if (repo.problem) { stop(repo.problem); continue; }
    if (!repo.uses) continue;
    if (action.bypass) {
      stop(`this push skips the git hooks (${action.bypass}), and the Balaur pre-push hook checks the gates of a push there.`);
      continue;
    }
    // The hook file is the check of this push. It is written only for an event with a folder: the folder of the hook process is no session folder.
    if (!event.cwd) continue;
    const hook = ensureHook(repo.where, pluginRoot);
    if (!['current', 'written'].includes(hook.state)) stop(`the git pre-push hook of Balaur cannot check this push. ${hook.detail}`);
  }
  const verdict = verdicts.find((item) => item.decision === 'deny') ?? verdicts[0] ?? null;
  const final = noPrompt(verdict, event.mode);
  return final && { decision: final.decision, key: final.key, reason: final.reason };
}

/** The Claude Code hook output for a verdict of preTool. No verdict gives {}, so the normal permission flow continues. */
export function preToolOutput(verdict) {
  if (!verdict) return {};
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: verdict.decision, permissionDecisionReason: verdict.reason } };
}

const RISK_TEXT = /\bpush\b/;

/**
 * The hook output when the guard could not read the command: the hook input is cut, or the guard threw an error.
 * A command that names a push or an approval is denied, with the error: no verdict must not be a yes. Any other command runs.
 * An input that is valid JSON with no shell command is no command of the guard. BALAUR_GATE_GUARD=off lets a push run, as in preTool.
 */
export function preToolFailure(raw, error, { env = process.env } = {}) {
  const event = readToolEvent(raw);
  let text = event?.command ?? '';
  if (!event) { try { JSON.parse(String(raw ?? '')); } catch { text = String(raw ?? ''); } }
  const approval = APPROVAL_TEXT.test(text);
  if (!approval && !(RISK_TEXT.test(text) && guardMode(env) !== 'off')) return {};
  const what = approval ? 'an approval' : 'a push';
  return preToolOutput({ decision: 'deny', key: '', reason: `Balaur gate guard: the guard could not read this command (${error?.message ?? 'no reason'}), and the command names ${what}. Do not run the command in another form. Tell the user what is wrong.` });
}
