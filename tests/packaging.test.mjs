import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CLAUDE_PARTS, END_MARKER } from '../plugins/balaur/scripts/lib/hook.mjs';

// Packaging contract: one plugin folder for Claude Code.
// Claude Code reads .claude-plugin/marketplace.json, the folder name, and hooks/hooks.json.
const repo = fileURLToPath(new URL('..', import.meta.url));
const pluginDir = path.join(repo, 'plugins', 'balaur');
const json = (...parts) => JSON.parse(readFileSync(path.join(repo, ...parts), 'utf8'));
const claudeMarket = json('.claude-plugin', 'marketplace.json');
const claudeHooks = json('plugins', 'balaur', 'hooks', 'hooks.json');

function scratch(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'balaur-pack-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const hookEnv = (root, extra) => ({ ...process.env, BALAUR_WIKI_ROOT: '', BALAUR_DATA_DIR: root, CLAUDE_PLUGIN_DATA: '', CLAUDECODE: '', ...extra });

test('the marketplace has the name of the plugin folder and one version', () => {
  const [entry, ...more] = claudeMarket.plugins;
  assert.equal(more.length, 0);
  assert.equal(path.basename(pluginDir), entry.name, 'Claude Code takes the plugin name from the folder name.');
  assert.equal(claudeMarket.name, entry.name);
  assert.equal(claudeMarket.metadata.version, entry.version);
  assert.ok(!existsSync(path.join(pluginDir, '.claude-plugin')), 'Keep one manifest: Claude Code gets the version from the marketplace entry.');
  assert.ok(!existsSync(path.join(pluginDir, 'plugin.json')), 'The plugin has no plugin.json: the marketplace entry is the manifest.');
});

test('the marketplace source resolves to the plugin folder', () => {
  const source = claudeMarket.plugins[0].source;
  assert.match(source, /^\.\//, 'Claude Code needs a source that starts with ./');
  assert.ok(!source.split('/').includes('..'), 'Claude Code refuses .. in a source.');
  assert.equal(path.resolve(repo, source), pluginDir);
});

test('the Claude hooks ask for each context part and give each part under the Claude limit', (t) => {
  const root = scratch(t);
  const [start, ...more] = claudeHooks.hooks.SessionStart;
  assert.equal(more.length, 0);
  assert.equal(start.matcher, 'startup|resume|clear|compact|fork');
  const parts = start.hooks.map((h) => h.args.at(h.args.indexOf('--part') + 1));
  assert.deepEqual(parts, Array.from({ length: CLAUDE_PARTS }, (_, i) => String(i + 1)), 'One hook for each part that hook.mjs makes.');
  const [prompt] = claudeHooks.hooks.UserPromptSubmit[0].hooks;
  const outputs = [];
  for (const hook of [...start.hooks, prompt]) {
    assert.equal(hook.type, 'command');
    assert.equal(hook.command, 'node');
    assert.ok(hook.timeout > 0);
    assert.equal(hook.args[0], '${CLAUDE_PLUGIN_ROOT}/scripts/balaur.mjs');
    const args = hook.args.map((a) => a.replaceAll('${CLAUDE_PLUGIN_ROOT}', pluginDir));
    const result = spawnSync(process.execPath, args, { input: JSON.stringify({ cwd: root, prompt: 'hello' }), encoding: 'utf8', env: hookEnv(root, { CLAUDECODE: '1' }), cwd: root });
    assert.equal(result.status, 0, result.stderr);
    outputs.push(JSON.parse(result.stdout));
  }
  const texts = outputs.slice(0, CLAUDE_PARTS).map((o) => o.hookSpecificOutput?.additionalContext).filter(Boolean);
  assert.ok(texts.length >= 1, 'Part 1 always has text.');
  for (const o of outputs.slice(0, texts.length)) assert.equal(o.hookSpecificOutput.hookEventName, 'SessionStart');
  for (const text of texts) assert.ok(text.length <= 10000, `A part has ${text.length} characters.`);
  assert.ok(texts.at(-1).endsWith(`\n\n${END_MARKER}`));
  assert.deepEqual(outputs.at(-1), {}, 'A prompt without a ticket key gives no prompt context.');
});

test('the gate guard is a PreToolUse hook for the shell tools, and the command runs', (t) => {
  const root = scratch(t);
  // A command that is not a ship action gives {}, so the normal permission flow of the host continues.
  const event = (extra) => JSON.stringify({ cwd: root, ...extra });
  const [group, ...moreClaude] = claudeHooks.hooks.PreToolUse;
  assert.equal(moreClaude.length, 0);
  assert.equal(group.matcher, 'Bash');
  const [claude, ...moreHooks] = group.hooks;
  assert.equal(moreHooks.length, 0);
  assert.equal(claude.command, 'node');
  assert.ok(claude.timeout > 0);
  assert.deepEqual(claude.args, ['${CLAUDE_PLUGIN_ROOT}/scripts/balaur.mjs', 'hook', 'pre-tool']);
  const args = claude.args.map((a) => a.replaceAll('${CLAUDE_PLUGIN_ROOT}', pluginDir));
  const second = spawnSync(process.execPath, args, { input: event({ tool_name: 'Bash', tool_input: { command: 'git push' } }), encoding: 'utf8', env: hookEnv(root, { CLAUDECODE: '1' }), cwd: root });
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(JSON.parse(second.stdout), {}, 'A push outside a ticket worktree is not a ticket step.');
});

test('the hook files hold no live reporter and no activity event', () => {
  assert.doesNotMatch(JSON.stringify(claudeHooks), /live-hook/);
  assert.deepEqual(Object.keys(claudeHooks.hooks).sort(), ['PreToolUse', 'SessionStart', 'UserPromptSubmit']);
  for (const groups of Object.values(claudeHooks.hooks)) for (const group of groups) for (const hook of group.hooks) {
    assert.equal(hook.type, 'command');
    assert.equal(hook.args[0], '${CLAUDE_PLUGIN_ROOT}/scripts/balaur.mjs');
    assert.equal(hook.async, undefined);
  }
});
