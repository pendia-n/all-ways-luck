import test from 'node:test';
import assert from 'node:assert/strict';
import { lossFee, recordOutcome } from '../run-rules.js';

test('a run continues after two losses and ends on the third', () => {
  const run = { wins: 0, failures: 0, rounds: 0 };
  assert.equal(recordOutcome(run, 'loss').ended, false);
  assert.equal(recordOutcome(run, 'loss').ended, false);
  assert.equal(run.failures, 2);
  assert.equal(recordOutcome(run, 'loss').ended, true);
  assert.equal(run.failures, 3);
  assert.equal(run.rounds, 3);
});

test('ties do not add a failure or consume a completed round', () => {
  const run = { wins: 2, failures: 1, rounds: 3 };
  assert.deepEqual(recordOutcome(run, 'tie'), { ended: false, failures: 1, rounds: 3 });
  assert.deepEqual([run.wins, run.failures, run.rounds], [2, 1, 3]);
});

test('the existing loss fee follows the round where the run ends', () => {
  assert.deepEqual([1, 5, 6, 10, 11].map(lossFee), [10, 10, 5, 5, 0]);
});
