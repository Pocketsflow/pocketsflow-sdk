import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const skill = read('skills/add-payments/SKILL.md');

test('the public skill and self-contained plugin ship the same instructions', () => {
  // Plugin marketplaces can copy just plugins/pocketsflow, so keep a real file there.
  assert.equal(read('plugins/pocketsflow/skills/add-payments/SKILL.md'), skill);
});

test('the documented install command targets the public skill', () => {
  const name = skill.match(/^---\r?\nname: ([a-z0-9-]+)\r?\ndescription: .+\r?\n/)?.[1];
  assert.equal(name, 'add-payments');
  assert.ok(read('README.md').includes('npx skills add Pocketsflow/pocketsflow-sdk --skill ' + name));
});

test('the standalone walkthrough keeps account setup outside the agent workflow', () => {
  assert.doesNotMatch(skill, /\bprocess\.env\b|\x60\.env\b|npx pocketsflow (init|webhook|trigger)\b/);
  assert.match(skill, /Never open credential\s+files/);
});

test('the agent uses only local setup with a reviewable plan', () => {
  assert.match(skill, /pocketsflow setup --dry-run --json/);
  assert.match(skill, /pocketsflow setup --json/);
  assert.doesNotMatch(skill, /pocketsflow (?:connect|init|webhook|trigger)\b|--alongside/);
});
