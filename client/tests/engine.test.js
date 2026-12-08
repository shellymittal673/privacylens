import test from 'node:test';
import assert from 'node:assert/strict';
import { blockReasons, route, minimize } from '../src/engine/router.js';
import { classify, riskScore } from '../src/engine/scanner.js';
import { agg } from '../src/engine/analytics.js';

const ctx = { wantRemote: true, strict: false, offline: false, op: 'average' };

test('scanner classifies common columns', () => {
  assert.equal(classify('Surname', ['Smith']), 'personal');
  assert.equal(classify('CustomerId', ['1001']), 'identifier');
  assert.equal(classify('Balance', ['120.5']), 'financial');
  assert.equal(classify('Age', ['42']), 'sensitive');
  assert.equal(classify('Geography', ['France']), 'safe');
  assert.equal(classify('Contact', ['a@b.com', 'c@d.org']), 'personal');
});

test('risk score is between 0 and 100', () => {
  const s = riskScore({ a: 'personal', b: 'safe', c: 'financial' });
  assert.ok(s > 0 && s <= 100);
});

test('grouping by a personal column is blocked', () => {
  assert.equal(blockReasons({ g: 'Surname' }, { Surname: 'personal' }).length, 1);
  assert.equal(blockReasons({ g: 'Geography' }, { Geography: 'safe' }).length, 0);
});

test('router decisions', () => {
  assert.equal(route({}, [{ count: 10 }], ctx).where, 'remote');
  assert.equal(route({}, [{ count: 10 }], { ...ctx, op: 'max' }).where, 'local');
  assert.equal(route({}, [{ count: 10 }], { ...ctx, strict: true }).where, 'local');
  assert.equal(route({}, [{ count: 10 }], { ...ctx, offline: true }).where, 'local');
  assert.equal(route({}, [{ count: 2 }], ctx).where, 'local');
  assert.equal(route({}, [{ count: 10 }], { ...ctx, wantRemote: false }).where, 'local');
});

test('minimizer merges small groups and sends aggregates only', () => {
  const parts = [
    { g: 'A', count: 10, sum: 100, nv: 10, min: 1, max: 20 },
    { g: 'B', count: 2, sum: 10, nv: 2, min: 4, max: 6 },
    { g: 'C', count: 2, sum: 8, nv: 2, min: 3, max: 5 },
  ];
  const p = minimize('average', 'Balance', 'Geography', parts, []);
  assert.deepEqual(Object.keys(p).sort(), ['group_by', 'groups', 'op', 'value_field']);
  assert.ok(p.groups.some(x => x.g === 'Other (small groups)' && x.sum === 18));
  for (const g of p.groups) {
    assert.ok(Object.keys(g).every(k => ['g', 'sum', 'nv'].includes(k)));
    assert.equal('min' in g || 'max' in g, false);
  }
});

test('local aggregation is correct', () => {
  const rows = [{ c: 'x', v: '10' }, { c: 'x', v: '20' }, { c: 'y', v: '5' }];
  const out = agg(rows, { g: 'c', v: 'v', f: null });
  const x = out.find(o => o.g === 'x');
  assert.equal(x.count, 2);
  assert.equal(x.sum, 30);
});
