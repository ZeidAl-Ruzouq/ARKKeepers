import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trailAt, groundHeight, laneOpen, LANE_WIDTH } from '../docs/multiplayer/trail.js';
import {
  createMatch,
  addPlayer,
  startMatch,
  stepMatch,
  acceptInput,
  buildCourse,
  hazardPose,
  obstacleWidth,
  INTRO_SECONDS,
} from '../docs/multiplayer/match.js';
function race() {
  const m = createMatch(17);
  addPlayer(m, 'a', 'Miriam');
  addPlayer(m, 'b', 'Caleb');
  startMatch(m);
  stepMatch(m, INTRO_SECONDS);
  m.course = [];
  m.pickups = [];
  return m;
}
test('nearby runners block lateral moves, including swaps, until they pass', () => {
  const m = race(),
    [a, b] = m.players;
  a.lane = a.targetLane = 1;
  b.lane = b.targetLane = 2;
  acceptInput(m, 'a', { lane: 2 });
  acceptInput(m, 'b', { lane: 1 });
  stepMatch(m, 0.25);
  assert.equal(a.lane, 1);
  assert.equal(b.lane, 2);
  assert.ok(m.events.some((e) => e.type === 'laneBlocked' && e.reason === 'runner'));
  b.distance += 10;
  acceptInput(m, 'a', { lane: 2 });
  stepMatch(m, 0.3);
  assert.equal(a.lane, 2);
});
test('the starting grid spreads runners across the available paths', () => {
  const m = createMatch(42);
  for (let i = 0; i < 7; i++) addPlayer(m, String(i), 'Runner ' + i);
  startMatch(m);
  assert.equal(new Set(m.players.map((p) => p.lane)).size, 7);
  assert.ok(m.players.every((p) => p.distance === 0 && p.lane === p.targetLane));
});
test('two runners cannot merge into the same empty lane simultaneously', () => {
  const m = race(),
    [a, b] = m.players;
  a.lane = a.targetLane = 0;
  b.lane = b.targetLane = 2;
  acceptInput(m, 'a', { lane: 1 });
  acceptInput(m, 'b', { lane: 1 });
  stepMatch(m, 0.4);
  assert.equal(a.lane, 1);
  assert.equal(b.lane, 2);
});
test('a distant request cannot tunnel sideways through another runner', () => {
  const m = race(),
    [a, b] = m.players;
  a.lane = a.targetLane = 0;
  b.lane = b.targetLane = 2;
  acceptInput(m, 'a', { lane: 4 });
  stepMatch(m, 0.7);
  assert.equal(a.lane, 0);
  b.connected = false;
  acceptInput(m, 'a', { lane: 4 });
  stepMatch(m, 0.7);
  assert.equal(a.lane, 4);
});
test('hills are continuous, reproducible, and cycle through seven terrain types', () => {
  for (let seed = 0; seed < 20; seed++) {
    const kinds = new Set();
    let previous = trailAt(seed, 0);
    for (let d = 0; d <= 2000; d += 1) {
      const p = trailAt(seed, d);
      kinds.add(p.kind);
      assert.deepEqual(p, trailAt(seed, d));
      assert.ok(Math.abs(p.height - previous.height) < 0.07);
      assert.ok(Math.abs(p.bend - previous.bend) < 0.08);
      assert.ok(laneOpen(seed, d, 2));
      assert.equal(groundHeight(seed, d, 0), p.height);
      previous = p;
    }
    assert.equal(kinds.size, 9); // plain, seven sections, camp
    assert.ok(trailAt(seed, 1990).minLane === 0 && trailAt(seed, 1990).maxLane === 6);
  }
});
test('closed lanes refuse entry and merge runners back safely before reopening', () => {
  const m = race(),
    a = m.players[0];
  const d = Array.from({ length: 1700 }, (_, i) => 180 + i).find((d) => !laneOpen(m.seed, d, 0));
  a.distance = d;
  a.lane = a.targetLane = 0;
  m.players[1].distance = d;
  m.players[1].lane = m.players[1].targetLane = 1;
  stepMatch(m, 0.4);
  assert.equal(a.lane, 1, 'a crowd must not strand a runner on a removed lane');
  acceptInput(m, 'a', { lane: 0 });
  assert.equal(a.targetLane, 1);
  a.distance = 1990;
  m.players[1].distance = 1950;
  acceptInput(m, 'a', { lane: 0 });
  assert.equal(a.targetLane, 0);
});
test('wide obstacles hit both covered lanes but leave their advertised corridor clear', () => {
  for (const lane of [1, 2, 3]) {
    const m = race(),
      a = m.players[0];
    a.lane = a.targetLane = lane;
    m.course = [{ distance: 12, lanes: [1.5], span: 2, kind: 'cart', jumpable: false }];
    stepMatch(m, 0.7);
    assert.equal(a.hits, lane === 3 ? 0 : 1);
  }
  let wide = 0,
    swings = 0;
  for (let seed = 0; seed < 30; seed++)
    for (const row of buildCourse(seed)) {
      if (row.span > 1) wide++;
      for (const lane of row.lanes)
        for (let t = 0; t < 8; t += 0.2) {
          const pose = hazardPose(row, lane, t);
          assert.ok(
            Math.abs(pose.lane - row.safeLane) > obstacleWidth(row) / (2 * LANE_WIDTH) + 0.16,
          );
          assert.ok(laneOpen(seed, row.distance, row.safeLane));
        }
      if (row.kind === 'swing') {
        swings++;
        assert.ok(row.span >= 2);
        const samples = Array.from(
          { length: 100 },
          (_, i) => hazardPose(row, row.lanes[0], i / 10).lane,
        );
        assert.ok(Math.max(...samples) - Math.min(...samples) > 1.2);
      }
    }
  assert.ok(wide > 100 && swings > 10);
});
