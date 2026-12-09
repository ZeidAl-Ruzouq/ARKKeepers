import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { RoomSession } from '../docs/multiplayer/room.js';

class TestConnection extends EventEmitter {
  constructor(peer, metadata) {
    super();
    this.peer = peer;
    this.metadata = metadata;
    this.bufferSize = 0;
    this.open = false;
  }
  send(data) {
    const copy = structuredClone(data);
    queueMicrotask(() => {
      if (this.other?.open) this.other.emit('data', copy);
    });
  }
  close() {
    if (!this.open) return;
    this.open = false;
    const other = this.other;
    this.emit('close');
    if (other?.open) {
      other.open = false;
      other.emit('close');
    }
  }
}

class TestPeer extends EventEmitter {
  static peers = new Map();
  constructor(id) {
    super();
    this.id = id || crypto.randomUUID();
    this.destroyed = false;
    this.links = [];
    TestPeer.peers.set(this.id, this);
    queueMicrotask(() => this.emit('open', this.id));
  }
  connect(id, options) {
    const host = TestPeer.peers.get(id);
    assert.ok(host, 'Room code resolves to host');
    const outgoing = new TestConnection(id, options.metadata);
    const incoming = new TestConnection(this.id, options.metadata);
    incoming.other = outgoing;
    outgoing.other = incoming;
    this.links.push(outgoing);
    host.links.push(incoming);
    queueMicrotask(() => {
      host.emit('connection', incoming);
      outgoing.open = incoming.open = true;
      outgoing.emit('open');
      incoming.emit('open');
    });
    return outgoing;
  }
  reconnect() {}
  destroy() {
    this.destroyed = true;
    for (const link of this.links) link.close();
    TestPeer.peers.delete(this.id);
  }
}

test('separate clients join a host, synchronize the race and input, and receive matching results', async () => {
  let hostState;
  let guestState;
  let hostLeft;
  const host = new RoomSession({
    PeerClass: TestPeer,
    onState: (s) => {
      hostState = s;
    },
    onStatus() {},
    onError() {},
  });
  const guest = new RoomSession({
    PeerClass: TestPeer,
    onState: (s) => {
      guestState = s;
    },
    onStatus() {},
    onError: (e) => {
      hostLeft = e;
    },
  });
  try {
    await host.create('Miriam');
    await guest.join('Caleb', host.code);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(hostState.players.length, 2);
    assert.equal(guestState.players.length, 2);
    assert.equal('clue' in guestState, false);
    assert.equal(host.start(), true);
    host.match.phase = 'playing';
    host.match.phaseAt = host.match.clock;
    guest.connection.send({ type: 'input', input: { lane: 4, jump: 1 } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(host.match.players[1].targetLane, 4);
    host.match.phase = 'finished';
    host.match.winners = [guest.id];
    host.publish();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(guestState.winners, [guest.id]);
    assert.deepEqual(hostState.winners, [guest.id]);
    host.close();
    assert.match(hostLeft, /host left/i);
  } finally {
    guest.close();
    host.close();
  }
});

test('invalid room codes fail without contacting a peer', async () => {
  const session = new RoomSession({
    PeerClass: TestPeer,
    onState() {},
    onStatus() {},
    onError() {},
  });
  await assert.rejects(session.join('Keeper', '<bad>'), /five-character/);
  assert.equal(session.peer, undefined);
  session.close();
});
test('a replacement connection keeps the returning runner connected', async () => {
  const options = { PeerClass: TestPeer, onState() {}, onStatus() {}, onError() {} };
  const host = new RoomSession(options),
    guest = new RoomSession(options),
    returning = new RoomSession(options);
  try {
    await host.create('Host', '');
    await guest.join('Guest', host.code);
    returning.id = guest.id;
    await returning.join('Guest', host.code);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(host.match.players.length, 2);
    assert.equal(host.match.players.find((player) => player.id === guest.id).connected, true);
    assert.equal(host.connections.get(guest.id).open, true);
  } finally {
    returning.close();
    guest.close();
    host.close();
  }
});
test('random team assignment is synchronized and manual team changes are ignored', async () => {
  const options = { PeerClass: TestPeer, onState() {}, onStatus() {}, onError() {} };
  const host = new RoomSession(options),
    guest = new RoomSession(options);
  try {
    await host.create('Host');
    await guest.join('Guest', host.code);
    assert.equal(host.start(), true);
    const original = host.match.players[1].team;
    guest.connection.send({ type: 'team', team: host.match.players[0].team });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(host.match.players[1].team, original);
    assert.notEqual(host.match.players[0].team, host.match.players[1].team);
  } finally {
    guest.close();
    host.close();
  }
});
