export const INTRO_SECONDS = 8;
export const ROUND_SECONDS = 240;
export const FINISH_DISTANCE = 4000;
export const RUN_SPEED = 24;
export const MAX_PLAYERS = 8;
export const LANE_COUNT = 5;
export const CENTER_LANE = 2;
export const SASHES = [
  '#80c4d0',
  '#e5aa78',
  '#c0cd84',
  '#d39eb6',
  '#a8afe2',
  '#edd28b',
  '#b3d8bd',
  '#dda29a',
];

function randomGenerator(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function buildCourse(seed) {
  const random = randomGenerator(seed);
  const rows = [];
  let safe = CENTER_LANE;
  for (
    let distance = 100;
    distance < FINISH_DISTANCE - 100;
    distance += 32 + Math.floor(random() * 9)
  ) {
    safe = Math.max(0, Math.min(LANE_COUNT - 1, safe + Math.floor(random() * 3) - 1));
    const blocked = Array.from({ length: LANE_COUNT }, (_, lane) => lane).filter(
      (lane) => lane !== safe,
    );
    const count = 2 + Math.floor(random() * 2);
    for (let i = blocked.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [blocked[i], blocked[j]] = [blocked[j], blocked[i]];
    }
    const kind = ['log', 'stones', 'gap', 'jars', 'cart', 'barrier', 'puddle'][
      Math.floor(random() * 7)
    ];
    rows.push({
      distance,
      lanes: blocked.slice(0, count),
      safeLane: safe,
      kind,
      jumpable: kind !== 'cart',
    });
  }
  return rows;
}

export function createMatch(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  return {
    phase: 'lobby',
    clock: 0,
    phaseAt: 0,
    round: 0,
    seed,
    course: buildCourse(seed),
    players: [],
    firstFinishAt: null,
    winners: [],
    events: [],
    nextEvent: 0,
  };
}

function event(match, type, player) {
  match.events.push({ id: ++match.nextEvent, type, player: player?.id, at: match.clock });
  match.events = match.events.slice(-16);
}

function resetRunner(player) {
  Object.assign(player, {
    distance: 0,
    lane: CENTER_LANE,
    targetLane: CENTER_LANE,
    jumpStarted: -100,
    jumpNumber: 0,
    readyAt: 0,
    stumbleUntil: 0,
    hits: 0,
    nextObstacle: 0,
    finishTime: null,
    speed: 0,
  });
}

export function addPlayer(match, id, name) {
  const old = match.players.find((player) => player.id === id);
  if (old) {
    old.connected = true;
    return old;
  }
  if (match.phase !== 'lobby') throw new Error('The race has started. Join the next race.');
  if (match.players.length >= MAX_PLAYERS) throw new Error('This room has eight runners.');
  const player = {
    id,
    name:
      String(name || 'Runner')
        .replace(/[\u0000-\u001f]/g, '')
        .trim()
        .slice(0, 18) || 'Runner',
    color: SASHES[match.players.length],
    connected: true,
  };
  resetRunner(player);
  match.players.push(player);
  return player;
}

export function disconnectPlayer(match, id) {
  if (match.phase === 'lobby') match.players = match.players.filter((player) => player.id !== id);
  else {
    const player = match.players.find((player) => player.id === id);
    if (player) player.connected = false;
  }
}

export function startMatch(match) {
  if (match.phase !== 'lobby' || match.players.filter((player) => player.connected).length < 2)
    return false;
  match.round++;
  match.phase = 'intro';
  match.phaseAt = match.clock;
  match.firstFinishAt = null;
  match.winners = [];
  for (const player of match.players) resetRunner(player);
  event(match, 'start');
  return true;
}

export function resetMatch(match) {
  if (match.phase !== 'finished') return false;
  match.players = match.players.filter((player) => player.connected);
  match.phase = 'lobby';
  match.phaseAt = match.clock;
  match.firstFinishAt = null;
  match.winners = [];
  match.seed = (match.seed + 7919) >>> 0;
  match.course = buildCourse(match.seed);
  for (const player of match.players) resetRunner(player);
  return true;
}

export function jumpHeight(player, now) {
  const progress = (now - player.jumpStarted) / 0.95;
  return progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) : 0;
}

export function acceptInput(match, id, input) {
  const player = match.players.find((player) => player.id === id && player.connected);
  if (
    !player ||
    match.phase !== 'playing' ||
    player.finishTime !== null ||
    !input ||
    typeof input !== 'object'
  )
    return;
  if (Number.isInteger(input.lane) && input.lane >= 0 && input.lane < LANE_COUNT)
    player.targetLane = input.lane;
  if (Number.isSafeInteger(input.jump) && input.jump > player.jumpNumber) {
    player.jumpNumber = input.jump;
    if (match.clock >= player.readyAt && match.clock >= player.stumbleUntil) {
      player.jumpStarted = match.clock;
      player.readyAt = match.clock + 1;
      event(match, 'jump', player);
    }
  }
}

export function rankPlayers(players) {
  return [...players].sort((a, b) => {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    return b.distance - a.distance || a.hits - b.hits;
  });
}

function advanceRunner(match, player, dt, now) {
  if (player.finishTime !== null) return;
  const direction = Math.sign(player.targetLane - player.lane);
  player.lane += direction * Math.min(Math.abs(player.targetLane - player.lane), dt * 7.5);
  const speed = RUN_SPEED * (now < player.stumbleUntil ? 0.32 : 1);
  player.speed = speed;
  const before = player.distance;
  player.distance = Math.min(FINISH_DISTANCE, before + speed * dt);
  while (match.course[player.nextObstacle]?.distance <= player.distance) {
    const row = match.course[player.nextObstacle++];
    const blocked = row.lanes.some((lane) => Math.abs(player.lane - lane) < 0.43);
    if (
      blocked &&
      (row.jumpable === false || jumpHeight(player, now) < 0.27) &&
      now >= player.stumbleUntil
    ) {
      player.hits++;
      player.stumbleUntil = now + 0.95;
      event(match, 'hit', player);
    }
  }
  if (player.distance >= FINISH_DISTANCE) {
    const crossing = now - dt + (FINISH_DISTANCE - before) / speed;
    player.finishTime = crossing - match.phaseAt;
    player.speed = 0;
    if (match.firstFinishAt === null && player.connected) match.firstFinishAt = crossing;
    event(match, 'finishRunner', player);
  }
}

function finish(match) {
  match.phase = 'finished';
  const connected = match.players.filter((player) => player.connected);
  const ranked = rankPlayers(connected.length ? connected : match.players);
  const first = ranked[0];
  match.winners = ranked
    .filter((player) =>
      first.finishTime !== null
        ? player.finishTime !== null && Math.abs(player.finishTime - first.finishTime) < 0.001
        : Math.abs(player.distance - first.distance) < 0.01 && player.hits === first.hits,
    )
    .map((player) => player.id);
  event(match, 'finish');
}

export function stepMatch(match, elapsed) {
  if (!Number.isFinite(elapsed) || elapsed <= 0) return;
  const before = match.clock;
  match.clock += elapsed;
  if (match.phase === 'intro' && match.clock >= match.phaseAt + INTRO_SECONDS) {
    match.phase = 'playing';
    match.phaseAt += INTRO_SECONDS;
    event(match, 'horn');
  }
  if (match.phase !== 'playing') return;
  const end = Math.min(match.clock, match.phaseAt + ROUND_SECONDS);
  for (let cursor = Math.max(before, match.phaseAt); cursor < end; ) {
    const dt = Math.min(0.05, end - cursor);
    cursor += dt;
    for (const player of match.players) advanceRunner(match, player, dt, cursor);
    if (
      match.players.every((player) => player.finishTime !== null) ||
      (match.firstFinishAt !== null && cursor >= match.firstFinishAt + 15)
    ) {
      finish(match);
      return;
    }
  }
  if (match.clock >= match.phaseAt + ROUND_SECONDS) finish(match);
}

export function snapshot(match, recipient) {
  return {
    phase: match.phase,
    round: match.round,
    clock: match.clock,
    phaseAt: match.phaseAt,
    seed: match.seed,
    firstFinishAt: match.firstFinishAt,
    winners: [...match.winners],
    players: match.players.map(({ jumpNumber, nextObstacle, ...player }) => ({ ...player })),
    events: match.events,
  };
}
