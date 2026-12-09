import {
  CENTER_LANE,
  setTeam,
  createMatch,
  addPlayer,
  disconnectPlayer,
  startMatch,
  resetMatch,
  acceptInput,
  stepMatch,
  snapshot,
} from './match.js?v=4';

const PREFIX = 'arkkeepers-run-4-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function roomCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(5)),
    (n) => ALPHABET[n % ALPHABET.length],
  ).join('');
}

function playerId() {
  try {
    let id = sessionStorage.getItem('arkkeepers-room-player');
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem('arkkeepers-room-player', id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export class RoomSession {
  constructor({ onState, onStatus, onError, PeerClass = globalThis.Peer }) {
    this.onState = onState;
    this.onStatus = onStatus;
    this.onError = onError;
    this.PeerClass = PeerClass;
    this.connections = new Map();
    this.code = '';
    this.id = playerId();
    this.host = false;
    this.closed = false;
    this.pendingInput = { lane: CENTER_LANE, jump: 0 };
    this.lastStateAt = 0;
    this.lastTick = 0;
    this.packetTimes = new Map();
  }

  async create(name) {
    this.host = true;
    this.name = name;
    this.match = createMatch();
    addPlayer(this.match, this.id, name);
    for (let attempt = 0; attempt < 3; attempt++) {
      this.code = roomCode();
      try {
        await this.openPeer(PREFIX + this.code);
        this.peer.on('connection', (connection) => this.receiveConnection(connection));
        this.startLoop();
        this.onStatus('Room ready');
        this.publish();
        return;
      } catch (error) {
        if (error.type !== 'unavailable-id' || attempt === 2) throw error;
      }
    }
  }

  async join(name, code) {
    this.name = name;
    this.code = String(code).trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{5}$/.test(this.code))
      throw new Error('Enter the five-character room code.');
    await this.openPeer();
    this.onStatus('Joining room…');
    await new Promise((resolve, reject) => {
      const connection = this.peer.connect(PREFIX + this.code, {
        reliable: true,
        serialization: 'json',
        metadata: { version: 4, id: this.id, name: String(name).slice(0, 18) },
      });
      this.connection = connection;
      const timeout = setTimeout(
        () => reject(new Error('Could not reach the host. Check the code and try again.')),
        18000,
      );
      const fail = (error) => {
        clearTimeout(timeout);
        reject(error);
      };
      connection.on('error', fail);
      connection.on('data', (message) => {
        if (message?.type === 'rejected') {
          fail(new Error(message.reason));
          return;
        }
        if (message?.type !== 'state' || !message.state || !Array.isArray(message.state.players))
          return;
        clearTimeout(timeout);
        this.lastStateAt = performance.now();
        this.onState(message.state);
        resolve();
      });
      connection.on('close', () => {
        if (!this.closed) this.onError('The host left the room. Create or join a new room.');
      });
    });
    this.startLoop();
    this.onStatus('Connected');
  }

  openPeer(id) {
    if (!this.PeerClass)
      return Promise.reject(new Error('Multiplayer did not load. Refresh and try again.'));
    return new Promise((resolve, reject) => {
      this.onStatus(this.host ? 'Creating room…' : 'Connecting…');
      const peer = new this.PeerClass(id, { secure: true, debug: 0 });
      this.peer = peer;
      let ready = false;
      const timer = setTimeout(() => {
        if (!ready) {
          peer.destroy();
          reject(new Error('The room service is unreachable. Try a different network.'));
        }
      }, 16000);
      peer.on('open', () => {
        clearTimeout(timer);
        ready = true;
        resolve();
      });
      peer.on('error', (error) => {
        if (!ready) {
          clearTimeout(timer);
          peer.destroy();
          reject(error);
        } else if (!this.closed && error.type !== 'peer-unavailable')
          this.onError('Connection trouble. Leave and rejoin the room.');
        else if (!this.closed)
          this.onError('Room not found. Check the code and keep the host page open.');
      });
      peer.on('disconnected', () => {
        if (this.closed) return;
        this.onStatus('Reconnecting room service…');
        if (!peer.destroyed) peer.reconnect();
      });
    });
  }

  receiveConnection(connection) {
    let playerId = null;
    const greetingTimer = setTimeout(() => {
      if (!playerId) connection.close();
    }, 10000);
    connection.on('open', () => {
      const meta = connection.metadata;
      let rejection = '';
      if (
        meta?.version !== 4 ||
        typeof meta.id !== 'string' ||
        meta.id.length > 80 ||
        meta.id === this.id
      ) {
        rejection = 'This room uses a different game version. Refresh and try again.';
      } else {
        try {
          addPlayer(this.match, meta.id, meta.name);
          playerId = meta.id;
        } catch (error) {
          rejection = error.message;
        }
      }
      clearTimeout(greetingTimer);
      if (rejection) {
        connection.send({ type: 'rejected', reason: rejection });
        setTimeout(() => connection.close(), 250);
        return;
      }
      const previous = this.connections.get(playerId);
      this.connections.set(playerId, connection);
      previous?.close();
      this.publish();
    });
    connection.on('data', (message) => {
      if (
        !playerId ||
        this.connections.get(playerId) !== connection ||
        !message ||
        typeof message !== 'object'
      )
        return;
      const now = performance.now();
      const window = this.packetTimes.get(playerId) || { since: now, count: 0 };
      if (now - window.since >= 1000) {
        window.since = now;
        window.count = 0;
      }
      this.packetTimes.set(playerId, window);
      if (++window.count > 40) return;
      if (message.type === 'input') acceptInput(this.match, playerId, message.input);
      if (message.type === 'team' && setTeam(this.match, playerId, message.team)) this.publish();
    });
    const closed = () => {
      clearTimeout(greetingTimer);
      if (!playerId || this.connections.get(playerId) !== connection) return;
      this.connections.delete(playerId);
      this.packetTimes.delete(playerId);
      disconnectPlayer(this.match, playerId);
      this.publish();
    };
    connection.on('close', closed);
    connection.on('error', closed);
  }

  startLoop() {
    this.lastTick = performance.now();
    this.timer = setInterval(() => {
      if (this.closed) return;
      const now = performance.now();
      if (this.host) {
        acceptInput(this.match, this.id, this.pendingInput);
        stepMatch(this.match, (now - this.lastTick) / 1000);
        this.publish();
      } else if (this.connection?.open) {
        this.connection.send({ type: 'input', input: this.pendingInput });
        if (now - this.lastStateAt > 12000)
          this.onError('The host stopped responding. Leave and rejoin the room.');
      }
      this.lastTick = now;
    }, 50);
  }

  input(value) {
    this.pendingInput = { ...this.pendingInput, ...value };
  }

  chooseTeam(team) {
    if (this.host) {
      if (setTeam(this.match, this.id, team)) this.publish();
    } else this.connection?.send({ type: 'team', team });
  }

  start() {
    if (!this.host) return false;
    const started = startMatch(this.match);
    if (started) this.publish();
    return started;
  }

  again() {
    if (this.host && resetMatch(this.match)) this.publish();
  }

  publish() {
    if (!this.match || this.closed) return;
    this.onState(snapshot(this.match, this.id));
    for (const [id, connection] of this.connections) {
      if (connection.open && connection.bufferSize < 4)
        connection.send({ type: 'state', state: snapshot(this.match, id) });
    }
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    this.connection?.close();
    for (const connection of this.connections.values()) connection.close();
    this.connections.clear();
    this.peer?.destroy();
  }
}
