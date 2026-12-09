import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLandscape } from '../docs/multiplayer/landscape.js';
import { SCENERY_CLEARANCE } from '../docs/multiplayer/trail.js';
import {
  buildCourse,
  hazardPose,
  createMatch,
  addPlayer,
  startMatch,
  stepMatch,
  INTRO_SECONDS,
  FINISH_DISTANCE,
  ROUND_SECONDS,
} from '../docs/multiplayer/match.js';
test('route is half the old length and capped at two minutes', () => {
  assert.equal(FINISH_DISTANCE, 2000);
  assert.equal(ROUND_SECONDS, 120);
  const m = createMatch(42);
  addPlayer(m, 'a', 'A');
  addPlayer(m, 'b', 'B');
  startMatch(m);
  stepMatch(m, INTRO_SECONDS + 130);
  assert.equal(m.phase, 'finished');
  assert.ok(m.players.every((p) => p.finishTime === null || p.finishTime < 120));
});
test('each landscape has five different regions and changes with the room seed', () => {
  const a = buildLandscape(42);
  assert.equal(new Set(a.regions.map((r) => r.kind)).size, 5);
  assert.equal(a.regions.at(-1).kind, 'camp');
  assert.deepEqual(a, buildLandscape(42));
  assert.notDeepEqual(a, buildLandscape(43));
  assert.ok(a.entities.some((e) => e.type === 'ruin'));
  assert.ok(a.entities.some((e) => e.type === 'palm'));
});
test('trees, tents, and people are outside the road and clear of rocks and each other', () => {
  for (let seed = 0; seed < 40; seed++) {
    const { entities } = buildLandscape(seed);
    for (let i = 0; i < entities.length; i++) {
      const a = entities[i];
      if (a.type === 'cliff') continue;
      assert.ok(Math.abs(a.x) - a.radius >= SCENERY_CLEARANCE - 0.01);
      for (let j = 0; j < entities.length; j++) {
        if (i === j) continue;
        const b = entities[j];
        assert.ok(
          Math.hypot(a.x - b.x, (a.distance - b.distance) / 3) > a.radius + b.radius + 0.7,
          'clearance seed ' + seed,
        );
      }
    }
  }
});
test('moving hazards share deterministic poses and never sweep across the clear route', () => {
  const kinds = new Set();
  for (let seed = 0; seed < 30; seed++)
    for (const row of buildCourse(seed)) {
      if (!row.motionLanes) continue;
      kinds.add(row.kind);
      for (let t = 0; t < 20; t += 0.25) {
        const p = hazardPose(row, row.lanes[0], t);
        assert.deepEqual(p, hazardPose(row, row.lanes[0], t));
        assert.ok(Math.abs(p.lane - row.safeLane) > 0.65);
      }
    }
  assert.deepEqual([...kinds].sort(), ['boulder', 'gust', 'herd', 'ram', 'swing']);
});
test('a charging ram collides at its moving position and cannot repeatedly hit the same runner', () => {
  const m = createMatch(1);
  addPlayer(m, 'a', 'A');
  addPlayer(m, 'b', 'B');
  startMatch(m);
  stepMatch(m, INTRO_SECONDS);
  m.pickups = [];
  m.players[0].lane = m.players[0].targetLane = 2;
  m.course = [
    { distance: 14, lanes: [2], motionLanes: [2], phase: 0, kind: 'ram', jumpable: false },
  ];
  stepMatch(m, 2);
  assert.equal(m.players[0].hits, 1);
  stepMatch(m, 2);
  assert.equal(m.players[0].hits, 1);
});
