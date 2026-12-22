import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import catalog from './hosting/catalog.json' with {type: 'json'};
import expected from './hosting/expected.json' with {type: 'json'};
import {engines} from './hosting/services.mjs';

const source = readFileSync(new URL('./hosting/services.mjs', import.meta.url), 'utf8').split('\n');
const keys = Object.keys(catalog).sort();
const originals = new Set(['navigation', 'messages', 'dab', 'gpuflow', 'audit', 'knowledge', 'usage']);

test('every public sample has an engine, an expected result and a precise source link', () => {
  assert.deepEqual(keys, Object.keys(engines).sort());
  assert.deepEqual(keys, Object.keys(expected).sort());
  for (const [key, item] of Object.entries(catalog)) {
    const range = /^relay-langgraph-orchestrator\/blob\/main\/hosting\/services\.mjs#L(\d+)-L(\d+)$/.exec(item.sourcePath);
    assert.ok(range, key);
    const [start, end] = range.slice(1).map(Number);
    assert.ok(source[start - 1].includes('function ' + key + '('), key);
    assert.equal(source.indexOf('}', start) + 1, end, key);
    if (key === 'churnguard') assert.equal(item.projectPath, undefined);
    else assert.equal(item.projectPath, (originals.has(key) ? 'bala-demo-toolkit/tree/main/originals/' : '') + item.repo);
  }
});

for (const [key, item] of Object.entries(catalog)) {
  test('public sample / ' + key, async t => {
    const db = new DatabaseSync(':memory:');
    t.after(() => db.close());
    const d1 = {prepare(sql) {
      const stmt = db.prepare(sql);
      return {first: () => stmt.get(), bind: (...args) => ({first: () => stmt.get(...args)})};
    }};
    const result = await engines[key](structuredClone(item.sample), d1);
    assert.deepEqual(result, expected[key]);
  });
}

test('a missing source match needs review, even after an accepted task', async () => {
  const result = await engines.relay({tasks: [
    {kind: 'sum', values: [8, -3]},
    {kind: 'evidence', query: 'budget', text: 'The release is ready.'}
  ]});
  assert.deepEqual(result.results, [
    {task: 1, accepted: true, result: 5},
    {task: 2, accepted: false, result: []}
  ]);
  assert.deepEqual(result.trace.map(step => step.stage), ['plan','sum','review','plan','evidence','review']);
});
