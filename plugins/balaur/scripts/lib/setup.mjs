// Setup helpers for the balaur-setup skill: detect tools, create the wiki folder
// in the repository, and seed the balaur config from the templates. Read-only except
// initWiki and seed, which write only inside the wiki folder.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { configOf } from './layout.mjs';
import { NOT_KEYS } from './tickets.mjs';

// The config templates of <plugin>/templates/config. policy.md is seeded apart: only when missing.
export const CONFIG_FILES = ['repo.md'];

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 20000 });
  return { ok: r.status === 0, stdout: (r.stdout ?? '').trim() };
}

/** github or other, from a normalized remote URL. */
export function hostKind(remote) {
  if (!remote) return 'none';
  const host = new URL(remote).hostname;
  if (host === 'github.com' || host.endsWith('.ghe.com') || /(^|\.)github\./.test(host)) return 'github';
  return 'other';
}

const KEY_RE = /(?<![A-Za-z0-9])([A-Z][A-Z0-9]{1,9})-(\d+)(?![A-Za-z0-9])/g;

/** Work item key prefixes in branch names and commit subjects, most frequent first. */
export function keyHints(texts) {
  const counts = new Map();
  for (const t of texts) {
    for (const m of t.matchAll(KEY_RE)) {
      if (NOT_KEYS.has(m[1])) continue;
      const c = counts.get(m[1]) ?? { prefix: m[1], count: 0, example: `${m[1]}-${m[2]}` };
      c.count++;
      counts.set(m[1], c);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 3);
}

/** The most common branch shape for a key prefix, for example "feature/{KEY}-{slug}". */
export function branchPatternHint(branches, prefix) {
  if (!prefix) return null;
  const counts = new Map();
  const re = new RegExp(`(?<![A-Za-z0-9])(${prefix}|${prefix.toLowerCase()})-\\d+(-[a-z0-9][a-z0-9-]*)?$`);
  for (const b of branches) {
    const name = b.replace(/^origin\//, '');
    const m = re.exec(name);
    if (!m) continue;
    const pattern = name.slice(0, m.index) + (m[1] === prefix ? '{KEY}' : '{key}') + (m[2] ? '-{slug}' : '');
    counts.set(pattern, (counts.get(pattern) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? best[0] : null;
}

function gitInfo(dir, git) {
  if (!dir) return { defaultBranch: null, branches: [], local: [], subjects: [] };
  const out = (args) => { const r = git(args, dir); return r.ok ? r.stdout : ''; };
  let defaultBranch = out(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).replace(/^origin\//, '') || null;
  if (!defaultBranch) {
    for (const b of ['main', 'master']) {
      if (git(['show-ref', '--verify', '--quiet', `refs/remotes/origin/${b}`], dir).ok
        || git(['show-ref', '--verify', '--quiet', `refs/heads/${b}`], dir).ok) { defaultBranch = b; break; }
    }
  }
  const lines = (s) => s.split(/\r?\n/).filter(Boolean);
  const branches = lines(out(['for-each-ref', '--count=500', '--format=%(refname:short)', 'refs/heads', 'refs/remotes/origin']))
    .filter((b) => b !== 'origin' && b !== 'origin/HEAD');
  const subjects = lines(out(['log', '-n', '200', '--format=%s']));
  const local = lines(out(['for-each-ref', '--count=500', '--format=%(refname:short)', 'refs/heads']));
  return { defaultBranch, branches, local, subjects };
}

function slugOf(remote) {
  try { return new URL(remote).pathname.replace(/^\//, '').replace(/\.git$/, '') || null; } catch { return null; }
}

/**
 * The values that differ for each user: the base branch, the branch pattern, and the main checkout.
 * A null value means "ask the user". The templates give the rest.
 */
export function suggestValues(info) {
  const { remote, path: repoPath, defaultBranch, branchPattern } = info;
  const kind = hostKind(remote);
  const repo = { baseBranch: defaultBranch ?? 'master', branchPattern: branchPattern ?? null };
  const checkouts = repoPath ? [{
    name: path.basename(repoPath).toLowerCase(),
    path: repoPath,
    remote: kind === 'github' ? slugOf(remote) : remote,
    baseBranch: '',
  }] : [];
  return { repo, checkouts };
}

/** Detects the host, the branch hints, and the wiki state. Balaur calls no external tool. */
export function detect(where, { git = (args, cwd) => run('git', args, cwd) } = {}) {
  const kind = hostKind(where.repo.remote);
  const configDir = configOf(where.wiki.path);
  const config = existsSync(configDir) ? readdirSync(configDir).filter((f) => f.endsWith('.md')) : [];

  const g = gitInfo(where.repo.path, git);
  const hints = keyHints([...g.branches, ...g.subjects]);
  // Only local branches: origin holds the branches of all users, and each user has a personal pattern.
  const branchPattern = branchPatternHint(g.local, hints[0]?.prefix);

  return {
    repo: { ...where.repo, host: kind, defaultBranch: g.defaultBranch, keyHints: hints, branchPattern },
    wiki: { path: where.wiki.path, exists: where.wiki.exists, config },
    suggestion: {
      values: suggestValues({ remote: where.repo.remote, path: where.repo.path, defaultBranch: g.defaultBranch, branchPattern }),
    },
  };
}

const INDEX = '---\ntitle: Wiki index\ntype: index\n---\n# Wiki index\n\nOne line per page. The `wiki` skill keeps this list.\n';

/**
 * Makes the wiki of a checkout: wiki/index.md and the folder wiki/balaur/config. The files belong to the repository: Balaur runs no `git init`
 * and writes no .gitignore. A file that exists stays.
 */
export function initWiki(where) {
  const dir = where.wiki.path;
  const created = [];
  if (!existsSync(dir)) { mkdirSync(dir, { recursive: true }); created.push(dir); }
  const index = path.join(dir, 'index.md');
  if (!existsSync(index)) { writeFileSync(index, INDEX); created.push('index.md'); }
  const configDir = configOf(dir);
  if (!existsSync(configDir)) { mkdirSync(configDir, { recursive: true }); created.push('balaur/config/'); }
  return { wiki: dir, created };
}

/**
 * Copies the config templates to <wiki>/balaur/config. Existing files stay unless force.
 * policy.md is copied only when missing. The rule pages go to <wiki>/rules only when that folder is missing.
 */
export function seed(where, templatesDir, { force = false } = {}) {
  const dir = path.join(where.wiki.path, 'balaur', 'config');
  mkdirSync(dir, { recursive: true });
  const written = [];
  const kept = [];
  const plan = [...CONFIG_FILES.map((name) => [name, force]), ['policy.md', false]];
  for (const [name, overwrite] of plan) {
    const target = path.join(dir, name);
    if (existsSync(target) && !overwrite) { kept.push(name); continue; }
    copyFileSync(path.join(templatesDir, name), target);
    written.push(name);
  }
  const rulesDir = path.join(where.wiki.path, 'rules');
  const rulesWritten = [];
  if (!existsSync(rulesDir)) {
    const today = new Date().toISOString().slice(0, 10);
    mkdirSync(rulesDir, { recursive: true });
    for (const rule of readdirSync(path.join(templatesDir, '..', 'rules')).filter((n) => n.endsWith('.md')).sort()) {
      writeFileSync(path.join(rulesDir, rule), readFileSync(path.join(templatesDir, '..', 'rules', rule), 'utf8').replace(/^updated: .*$/m, `updated: ${today}`));
      rulesWritten.push(rule);
    }
  }
  return { configDir: dir, written, kept, rules: { dir: rulesDir, written: rulesWritten } };
}
