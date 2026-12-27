import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVersion, compareVersions, applyMessages, standing } from './telemetry.js';

const H = 36e5, DAY = 24 * H, WIN = 7 * DAY, T0 = Date.parse('2026-12-21T11:55:47Z');
const rel = { version: '0.27.4', pushed: T0 };
const node = (version, started) => ({ version, started });

test('versions', () => {
  assert.deepEqual(parseVersion('0.27.4-cd303b17a37'), [0, 27, 4]);
  assert.deepEqual(parseVersion('acurast-v0.28.1'), [0, 28, 1]);
  assert.equal(parseVersion('unknown'), null);
  assert.ok(compareVersions('0.27.10', '0.27.9') > 0);
  assert.equal(compareVersions('0.27.4-abc', '0.27.4'), 0);
  assert.ok(compareVersions('unknown', '0.20.0') < 0);
});

test('standing against a release', () => {
  assert.deepEqual(standing(node('0.27.4-x', T0 + 3 * H), rel, T0 + DAY, WIN), { state: 'intime', after: 3 * H });
  assert.equal(standing(node('0.27.4', T0 + WIN), rel, T0 + 9 * DAY, WIN).state, 'intime');
  assert.equal(standing(node('0.27.4', T0 + 8 * DAY), rel, T0 + 9 * DAY, WIN).state, 'current');
  assert.equal(standing(node('0.27.4', null), rel, T0 + DAY, WIN).state, 'current');
  assert.deepEqual(standing(node('0.27.3', 1), rel, T0 + 6 * DAY, WIN), { state: 'due', left: DAY });
  assert.deepEqual(standing(node('0.27.3', 1), rel, T0 + 8 * DAY, WIN), { state: 'overdue', over: DAY });
  assert.equal(standing(node('0.28.0', 1), rel, T0 + DAY, WIN).state, 'ahead');
});

test('feed messages', () => {
  const add = (id, name, city) => [3, [id, [name, 'Acurast Parachain Collator', '0.27.4-0', null], [], [], [], [], city ? [1, 2, city] : null, 1000]];
  const nodes = applyMessages(new Map(), [...add(1, 'a', 'Lisbon'), ...add(2, 'b'), 5, [2, 1, 2, 'Weimar'], 4, 1]);
  assert.deepEqual([...nodes.values()], [{ id: 2, name: 'b', version: '0.27.4-0', city: 'Weimar', started: 1000 }]);
});
