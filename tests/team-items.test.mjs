import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatch,
  addPlayer,
  startMatch,
  stepMatch,
  acceptInput,
  setTeam,
  teamStats,
  snapshot,
  resetMatch,
  buildPickups,
  INTRO_SECONDS,
  FINISH_DISTANCE,
  RUN_SPEED,
} from '../docs/multiplayer/match.js';
function race(count = 2) {
  const m = createMatch(19);
  for (let i = 0; i < count; i++) addPlayer(m, String(i), 'Runner ' + i);
  startMatch(m);
  stepMatch(m, INTRO_SECONDS);
  m.course = [];
  m.pickups = [];
  return m;
}
test('two teams are assigned evenly, chosen in the lobby, and locked after starting', () => {
  const m = createMatch(42);
  for (let i = 0; i < 5; i++) addPlayer(m, String(i), 'R');
  assert.deepEqual(
    teamStats(m.players).map((t) => t.count),
    [3, 2],
  );
  assert.equal(setTeam(m, '0', '__proto__'), false);
  assert.equal(setTeam(m, '1', 'israelites'), true);
  assert.equal(setTeam(m, '3', 'israelites'), true);
  assert.equal(startMatch(m), false);
  setTeam(m, '3', 'amalekites');
  assert.equal(startMatch(m), true);
  assert.equal(setTeam(m, '0', 'amalekites'), false);
});
test('coins are collected by position, personal to each runner, with streak bonuses', () => {
  const m = race();
  m.pickups = Array.from({ length: 5 }, (_, i) => ({
    id: i,
    distance: 2 + i * 2,
    lane: 2,
    kind: 'coin',
  }));
  acceptInput(m, '0', { coins: 99999, pickup: 4 });
  stepMatch(m, 0.6);
  assert.equal(m.players[0].coins, 7);
  assert.equal(m.players[1].coins, 7);
  stepMatch(m, 0.2);
  assert.equal(m.players[0].coins, 7);
});
test('a dates boost speeds up its runner and then expires', () => {
  const m = race();
  m.pickups = [{ id: 0, distance: 18, lane: 2, kind: 'boost' }];
  acceptInput(m, '1', { lane: 3 });
  stepMatch(m, 1.5);
  assert.ok(m.players[0].distance > m.players[1].distance);
  assert.ok(m.players[0].speed > RUN_SPEED);
  stepMatch(m, 4);
  assert.equal(m.players[0].speed, RUN_SPEED);
});
test('a bronze shield absorbs one obstacle rather than granting permanent immunity', () => {
  const m = race();
  m.pickups = [{ id: 0, distance: 2, lane: 2, kind: 'shield' }];
  m.course = [
    { distance: 8, lanes: [2], kind: 'cart', jumpable: false },
    { distance: 20, lanes: [2], kind: 'cart', jumpable: false },
  ];
  stepMatch(m, 1);
  assert.equal(m.players[0].hits, 1);
  assert.equal(m.players[0].shieldUntil, 0);
  assert.ok(m.events.some((e) => e.type === 'block'));
});
test('the wind charm collects passing coins from other lanes', () => {
  const m = race();
  m.pickups = [
    { id: 0, distance: 2, lane: 2, kind: 'magnet' },
    { id: 1, distance: 8, lane: 4, kind: 'coin' },
  ];
  stepMatch(m, 0.5);
  assert.equal(m.players[0].coins, 1);
  assert.ok(m.players[0].magnetUntil > m.clock);
});
test('gadgets spend coins, target opponents, and reject duplicate uses and free attacks', () => {
  const m = race(3);
  acceptInput(m, '0', { use: 1 });
  assert.equal(m.players[1].slowUntil, 0);
  m.players[0].coins = 8;
  acceptInput(m, '0', { use: 2 });
  assert.equal(m.players[0].coins, 0);
  assert.ok(m.players[1].slowUntil > m.clock);
  assert.equal(m.players[2].slowUntil, 0);
  const slow = m.players[1].slowUntil;
  m.players[0].coins = 8;
  acceptInput(m, '0', { use: 2 });
  assert.equal(m.players[0].coins, 8);
  assert.equal(m.players[1].slowUntil, slow);
  stepMatch(m, 0.4);
  assert.ok(m.players[1].speed < RUN_SPEED);
  stepMatch(m, 2);
  assert.equal(m.players[1].speed, RUN_SPEED);
});
test('shields block thrown gadgets and protection prevents chained slowdowns', () => {
  const m = race();
  m.players[0].gadget = 'sling';
  m.players[1].shieldUntil = m.clock + 9;
  acceptInput(m, '0', { use: 1 });
  assert.equal(m.players[1].shieldUntil, 0);
  assert.equal(m.players[1].slowUntil, 0);
  stepMatch(m, 3.1);
  m.players[0].gadget = 'dust';
  m.players[1].guardUntil = m.clock + 8;
  acceptInput(m, '0', { use: 2 });
  assert.equal(m.players[1].slowUntil, 0);
});
test('team results use average arrival time so unequal team sizes remain fair', () => {
  const m = race(3);
  m.players.forEach((p, i) => {
    p.distance = FINISH_DISTANCE;
    p.finishTime = i === 1 ? 110 : 100;
  });
  stepMatch(m, 0.1);
  assert.deepEqual(m.teamWinners, ['israelites']);
  assert.deepEqual(snapshot(m, '1').teamWinners, ['israelites']);
  resetMatch(m);
  for (const p of m.players) {
    assert.equal(p.coins, 0);
    assert.equal(p.gadget, null);
    assert.equal(p.shieldUntil, 0);
  }
});
test('collectibles are deterministic and contain coins and every power-up', () => {
  assert.deepEqual(buildPickups(42), buildPickups(42));
  const kinds = new Set();
  for (let seed = 0; seed < 20; seed++) for (const item of buildPickups(seed)) kinds.add(item.kind);
  assert.deepEqual([...kinds].sort(), ['boost', 'coin', 'dust', 'magnet', 'shield', 'sling']);
});
