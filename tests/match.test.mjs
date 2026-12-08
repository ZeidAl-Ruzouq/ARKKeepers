import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCourse,
  createMatch,
  addPlayer,
  startMatch,
  stepMatch,
  acceptInput,
  snapshot,
  disconnectPlayer,
  resetMatch,
  INTRO_SECONDS,
  FINISH_DISTANCE,
  RUN_SPEED,
} from '../docs/multiplayer/match.js';
function race(seed = 42) {
  const m = createMatch('Under the table', seed);
  addPlayer(m, 'a', 'Miriam');
  addPlayer(m, 'b', 'Caleb');
  assert.equal(startMatch(m), true);
  stepMatch(m, INTRO_SECONDS);
  return m;
}
test('seeded course is identical for everyone and always has a safe lane', () => {
  assert.deepEqual(buildCourse(42), buildCourse(42));
  assert.notDeepEqual(buildCourse(42), buildCourse(43));
  for (const row of buildCourse(42)) {
    assert.ok(row.lanes.length > 0 && row.lanes.length < 3);
    assert.ok(row.distance < FINISH_DISTANCE);
  }
});
test('race requires friends; running is automatic and equal', () => {
  const m = createMatch();
  addPlayer(m, 'a', 'A');
  assert.equal(startMatch(m), false);
  addPlayer(m, 'b', 'B');
  startMatch(m);
  stepMatch(m, INTRO_SECONDS + 1);
  assert.equal(m.phase, 'playing');
  assert.ok(Math.abs(m.players[0].distance - RUN_SPEED) < 0.01);
  assert.equal(m.players[0].distance, m.players[1].distance);
  assert.equal(snapshot(m, 'a').clue, '');
});
test('host validates lane input, jump cooldown, and ignores supplied distance', () => {
  const m = race();
  acceptInput(m, 'a', { lane: 0, jump: 1, distance: FINISH_DISTANCE });
  stepMatch(m, 0.3);
  assert.equal(m.players[0].lane, 0);
  assert.ok(m.players[0].distance < 10);
  const started = m.players[0].jumpStarted;
  acceptInput(m, 'a', { lane: 9, jump: 2 });
  assert.equal(m.players[0].targetLane, 0);
  assert.equal(m.players[0].jumpStarted, started);
  stepMatch(m, 1);
  acceptInput(m, 'a', { jump: 3 });
  assert.ok(m.players[0].jumpStarted > started);
});
test('jump clears a hazard while a collision briefly slows then recovers', () => {
  const m = race();
  m.course = [{ distance: 10, lanes: [1], kind: 'log' }];
  acceptInput(m, 'a', { jump: 1 });
  stepMatch(m, 0.5);
  assert.equal(m.players[0].hits, 0);
  assert.equal(m.players[1].hits, 1);
  stepMatch(m, 0.3);
  assert.ok(m.players[0].distance > m.players[1].distance);
  stepMatch(m, 1);
  assert.equal(m.players[1].speed, RUN_SPEED);
});
test('full round finishes after throttled ticks and ties share the clue', () => {
  const m = race();
  stepMatch(m, 230);
  assert.equal(m.phase, 'finished');
  assert.deepEqual(m.winners, ['a', 'b']);
  assert.equal(snapshot(m, 'a').clue, 'Under the table');
  assert.ok(m.players[0].finishTime <= 210);
  assert.equal(resetMatch(m), true);
  assert.equal(m.phase, 'lobby');
  assert.equal(m.players[0].distance, 0);
});
test('first arrival wins and only their snapshot includes the clue', () => {
  const m = race();
  m.course = [];
  m.players[0].distance = FINISH_DISTANCE - 5;
  stepMatch(m, 16);
  assert.equal(m.phase, 'finished');
  assert.deepEqual(m.winners, ['a']);
  assert.equal(snapshot(m, 'b').clue, '');
  assert.equal(snapshot(m, 'a').clue, 'Under the table');
});
test('rejoining preserves progress and disconnected players cannot take first place', () => {
  const m = race();
  stepMatch(m, 2);
  const before = m.players[1].distance;
  disconnectPlayer(m, 'b');
  assert.equal(addPlayer(m, 'b', 'Caleb').distance, before);
  disconnectPlayer(m, 'b');
  m.course = [];
  m.players[1].distance = FINISH_DISTANCE - 1;
  stepMatch(m, 230);
  assert.deepEqual(m.winners, ['a']);
});
test('room cap and late joining are enforced', () => {
  const m = createMatch();
  for (let i = 0; i < 8; i++) addPlayer(m, String(i), 'Runner');
  assert.throws(() => addPlayer(m, '9', 'Ninth'), /eight/);
  startMatch(m);
  assert.throws(() => addPlayer(m, 'late', 'Late'), /started/);
});
