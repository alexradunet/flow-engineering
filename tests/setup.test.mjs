import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from '../plugins/balaur/scripts/lib/repo.mjs';
import { detect, hostKind, initWiki, seed, keyHints, branchPatternHint, suggestValues } from '../plugins/balaur/scripts/lib/setup.mjs';
import { loadConfig, parseFile } from '../plugins/balaur/scripts/lib/config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const templates = path.join(here, '..', 'plugins', 'balaur', 'templates', 'config');
let root, app;

before(() => {
  root = realpathSync.native(mkdtempSync(path.join(here, '.balaur-setup-')));
  app = path.join(root, 'app');
  mkdirSync(app);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: app });
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/owner/app.git'], { cwd: app });
});
after(() => rmSync(root, { recursive: true, force: true }));

test('hostKind', () => {
  assert.equal(hostKind('https://github.com/a/b'), 'github');
  assert.equal(hostKind('https://gitlab.example.com/a/b'), 'other');
  assert.equal(hostKind('https://dev.azure.com/a/b'), 'other');
  assert.equal(hostKind(null), 'none');
});

test('detect runs no tool, and gives no wiki remote', () => {
  const d = detect(resolve({ cwd: app }));
  assert.equal(d.repo.host, 'github');
  assert.ok(!('tools' in d) && !('profile' in d), 'detect has no tools and no profile block');
  assert.ok(!('visibility' in d.repo) && !('wikiEnabled' in d.repo));
  assert.ok(!('wikiRemote' in d.suggestion) && !('git' in d.wiki) && !('remote' in d.wiki) && !('bound' in d.wiki), 'the wiki is a folder of the repository');
  assert.deepEqual(d.suggestion.values.checkouts, [{ name: 'app', path: app, remote: 'owner/app', baseBranch: '' }]);
  assert.ok(!('host' in d.suggestion.values));
});

test('initWiki for a --wiki folder makes its index and config inside it, and nothing outside it', () => {
  const other = path.join(root, 'old');
  const given = path.join(root, 'given-wiki');
  mkdirSync(other);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: other });
  const where = resolve({ cwd: other, wiki: given });
  assert.deepEqual([where.wiki.path, where.wiki.exists, where.wiki.source, where.state], [given, false, 'override', path.join(given, '.state')]);
  const r = initWiki(where);
  assert.deepEqual(r.created, [given, 'index.md', 'balaur/config/']);
  assert.ok(!existsSync(path.join(given, '.git')) && !existsSync(path.join(given, '.gitignore')));
  assert.deepEqual(readdirSync(root).filter((name) => name.startsWith('given-wiki')), ['given-wiki']);
  assert.deepEqual(initWiki(resolve({ cwd: other, wiki: given })).created, []);
});

test('initWiki makes wiki/index.md and wiki/balaur/config in the repository, writes nothing next to it, and is idempotent', () => {
  const parent = realpathSync.native(mkdtempSync(path.join(root, 'parent-')));
  const repo = path.join(parent, 'shop');
  mkdirSync(repo);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  const where = resolve({ cwd: repo });
  const wiki = path.join(repo, 'wiki');
  assert.deepEqual([where.wiki.path, where.wiki.exists, where.wiki.source, where.tickets, where.configDir], [wiki, false, 'repo', path.join(wiki, 'tickets'), path.join(wiki, 'balaur', 'config')]);
  const r = initWiki(where);
  assert.equal(r.wiki, wiki);
  assert.deepEqual(r.created, [wiki, 'index.md', 'balaur/config/']);
  assert.deepEqual(readdirSync(parent), ['shop'], 'init writes nothing next to the repository');
  assert.deepEqual(readdirSync(wiki).sort(), ['balaur', 'index.md']);
  assert.ok(!existsSync(path.join(wiki, '.git')) && !existsSync(path.join(wiki, '.gitignore')) && !existsSync(path.join(wiki, 'balaur', 'repo.json')), 'no git init, no ignore file, no binding');
  assert.deepEqual(parseFile(readFileSync(path.join(wiki, 'index.md'), 'utf8')).data, { title: 'Wiki index', type: 'index' });
  assert.deepEqual(initWiki(resolve({ cwd: repo })).created, []);
  assert.deepEqual([resolve({ cwd: repo }).wiki.exists, resolve({ cwd: wiki }).wiki.path], [true, wiki]);
});

test('initWiki leaves an existing headerless index unchanged', () => {
  const wiki = path.join(root, 'headerless-wiki');
  mkdirSync(wiki);
  const index = path.join(wiki, 'index.md');
  const text = '# Existing index\r\n\r\nKeep this page.\r\n';
  writeFileSync(index, text);
  const where = { repo: { path: app, remote: 'https://github.com/owner/app' }, wiki: { path: wiki } };
  assert.ok(!initWiki(where).created.includes('index.md'));
  assert.equal(readFileSync(index, 'utf8'), text);
  assert.deepEqual(initWiki(where).created, []);
});

test('seed copies the templates, keeps existing files, and the result loads', () => {
  const where = resolve({ cwd: app });
  const first = seed(where, templates);
  assert.deepEqual(first.written.sort(), ['policy.md', 'repo.md']);
  assert.ok(!('profile' in first));
  const { config } = loadConfig(first.configDir);
  const expected = loadConfig(templates).config;
  assert.deepEqual(config, expected);
  assert.match(config.repo.branchPattern, /<user>/);
  writeFileSync(path.join(first.configDir, 'repo.md'), '---\nbaseBranch: trunk\n---\n');
  const second = seed(where, templates);
  assert.deepEqual(second.kept.sort(), ['policy.md', 'repo.md']);
  assert.equal(loadConfig(first.configDir).config.repo.baseBranch, 'trunk');
  const forced = seed(where, templates, { force: true });
  assert.deepEqual(forced.written, ['repo.md']);
  assert.equal(loadConfig(first.configDir).config.repo.baseBranch, expected.repo.baseBranch);
});

test('seed writes the rule pages only when <wiki>/rules is missing', () => {
  const wiki = path.join(root, 'rules.wiki');
  const where = { wiki: { path: wiki } };
  const dir = path.join(wiki, 'rules');
  const pages = readdirSync(path.join(templates, '..', 'rules')).filter((f) => f.endsWith('.md')).sort();
  assert.deepEqual(pages, ['data.md']);
  const first = seed(where, templates);
  assert.deepEqual(first.rules, { dir, written: pages });
  for (const page of pages) {
    assert.match(readFileSync(path.join(dir, page), 'utf8'), new RegExp(`^updated: ${new Date().toISOString().slice(0, 10)}$`, 'm'));
  }
  writeFileSync(path.join(dir, pages[0]), '# Our rules\n');
  for (const force of [false, true]) {
    assert.deepEqual(seed(where, templates, { force }).rules.written, []);
    assert.equal(readFileSync(path.join(dir, pages[0]), 'utf8'), '# Our rules\n');
  }
  assert.doesNotMatch(readFileSync(path.join(first.configDir, 'policy.md'), 'utf8'), /^## (Toolkit|Data rules)$/m, 'The rules left policy.md.');
});

test('seed preserves an edited policy, even with force', () => {
  const wiki = path.join(root, 'edited.wiki');
  const where = { wiki: { path: wiki } };
  const first = seed(where, templates);
  const policyFile = path.join(first.configDir, 'policy.md');
  const policy = readFileSync(policyFile, 'utf8').replace('qaHandover: false', 'qaHandover: true');
  writeFileSync(policyFile, policy);
  for (const force of [false, true]) {
    const result = seed(where, templates, { force });
    assert.ok(result.kept.includes('policy.md'));
    assert.equal(readFileSync(policyFile, 'utf8'), policy);
    assert.equal(loadConfig(first.configDir).config.policy.qaHandover, true);
  }
});

test('keyHints and branchPatternHint read keys and branch shapes', () => {
  const hints = keyHints(['feature/APP-12-fix-login', 'APP-13 Add export', 'Use UTF-8 and SHA-256', 'APP-14: tidy', 'OPS-2 bump']);
  assert.deepEqual(hints.map((h) => [h.prefix, h.count]), [['APP', 3], ['OPS', 1]]);
  assert.equal(hints[0].example, 'APP-12');
  assert.equal(branchPatternHint(['feature/APP-12-fix-login', 'origin/feature/APP-15-new-api', 'main'], 'APP'), 'feature/{KEY}-{slug}');
  assert.equal(branchPatternHint(['app-1-a', 'app-2-b'], 'APP'), '{key}-{slug}');
  assert.equal(branchPatternHint(['APP-1-a'], 'APP'), null);
  assert.equal(branchPatternHint(['x'], null), null);
});

test('suggestValues gives the base branch, branch pattern, and main checkout', () => {
  const info = { remote: 'https://github.com/Acme-Engineering/Shop', path: path.join(root, 'Shop'), defaultBranch: 'master', branchPattern: null };
  assert.deepEqual(suggestValues(info), {
    repo: { baseBranch: 'master', branchPattern: null },
    checkouts: [{ name: 'shop', path: info.path, remote: 'Acme-Engineering/Shop', baseBranch: '' }],
  });
  assert.equal(suggestValues({ ...info, defaultBranch: null, branchPattern: 'users/alex/{KEY}-{slug}' }).repo.baseBranch, 'master');
  assert.equal(suggestValues({ ...info, branchPattern: 'users/alex/{KEY}-{slug}' }).repo.branchPattern, 'users/alex/{KEY}-{slug}');
  assert.equal(suggestValues({ ...info, remote: 'https://dev.azure.com/acme/_git/app' }).checkouts[0].remote, 'https://dev.azure.com/acme/_git/app');
  assert.deepEqual(suggestValues({ ...info, path: null }).checkouts, []);
});

test('detect infers the default branch, keys, and the personal branch pattern from local branches', () => {
  const repoDir = path.join(root, 'infer');
  mkdirSync(repoDir);
  const git = (...a) => execFileSync('git', a, { cwd: repoDir, stdio: 'pipe' });
  git('init', '-q', '-b', 'master');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 't');
  writeFileSync(path.join(repoDir, 'readme.txt'), 'x\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  for (const n of [1, 2, 3]) {
    git('checkout', '-q', '-b', `users/alex/APP-${n}-step-${n}`);
    git('commit', '-q', '--allow-empty', '-m', `APP-${n} step ${n}`);
  }
  git('checkout', '-q', 'master');
  git('remote', 'add', 'origin', 'https://github.com/acme/shop.git');
  const where = resolve({ cwd: repoDir });
  const d = detect(where);
  assert.equal(d.repo.defaultBranch, 'master');
  assert.equal(d.repo.keyHints[0].prefix, 'APP');
  assert.equal(d.repo.branchPattern, 'users/alex/{KEY}-{slug}');
  assert.equal(d.suggestion.values.repo.baseBranch, 'master');
  assert.equal(d.suggestion.values.repo.branchPattern, 'users/alex/{KEY}-{slug}');
  assert.equal(d.suggestion.values.checkouts[0].remote, 'acme/shop');
});
