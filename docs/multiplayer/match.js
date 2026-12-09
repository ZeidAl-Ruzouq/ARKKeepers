import { trailAt, laneOpen, LANE_WIDTH, LANE_COUNT, CENTER_LANE } from './trail.js?v=7';
export { LANE_COUNT, CENTER_LANE };
export const INTRO_SECONDS = 4;
export const ROUND_SECONDS = 120;
export const FINISH_DISTANCE = 2000;
export const RUN_SPEED = 24;
export const MAX_PLAYERS = 8;
export const TEAMS = {
  israelites: { name: 'Israelites', color: '#55b9d1' },
  amalekites: { name: 'Amalekites', color: '#db9360' },
};
export const ITEM_NAMES = {
  boost: 'Dates',
  shield: 'Shield',
  magnet: 'Wind charm',
  dust: 'Dust jar',
  sling: 'Sling',
};
export const SPRINT_COST = 6;
export const DUST_COST = 4;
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
    safe = Math.max(
      CENTER_LANE - 1,
      Math.min(CENTER_LANE + 1, safe + Math.floor(random() * 3) - 1),
    );
    const blocked = Array.from({ length: LANE_COUNT }, (_, lane) => lane).filter(
      (lane) => lane !== safe && laneOpen(seed, distance, lane),
    );
    const count = 2 + Math.floor(random() * 2);
    for (let i = blocked.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [blocked[i], blocked[j]] = [blocked[j], blocked[i]];
    }
    const moving = rows.length % 3 === 2;
    const kinds = moving
      ? ['ram', 'boulder', 'herd', 'swing', 'gust']
      : ['log', 'stones', 'gap', 'jars', 'cart', 'barrier', 'puddle'];
    let kind = kinds[Math.floor(random() * kinds.length)];
    const sides = [
      blocked.filter((l) => l < safe).sort((a, b) => a - b),
      blocked.filter((l) => l > safe).sort((a, b) => a - b),
    ];
    const sideLanes = sides.sort((a, b) => b.length - a.length)[0];
    let span = 1,
      lanes = blocked.slice(0, count),
      motionLanes = null;
    if (moving) {
      if (kind === 'swing' && sideLanes.length < 2) kind = 'ram';
      if (kind === 'swing') {
        span = 2;
        lanes = [(sideLanes[0] + sideLanes[1]) / 2];
        motionLanes = [lanes[0]];
      } else {
        motionLanes = sideLanes.slice(0, kind === 'herd' ? 3 : 2);
        lanes = [motionLanes[0]];
      }
    } else if (
      sideLanes.length >= 2 &&
      ['log', 'cart', 'gap', 'barrier', 'puddle'].includes(kind) &&
      random() > 0.25
    ) {
      span = sideLanes.length;
      lanes = [(sideLanes[0] + sideLanes.at(-1)) / 2];
    }
    rows.push({
      distance,
      lanes,
      motionLanes,
      span,
      phase: random() * Math.PI * 2,
      safeLane: safe,
      kind,
      jumpable: kind !== 'cart' && kind !== 'gust',
    });
  }
  return rows;
}

export function hazardPose(row, lane, clock) {
  const t = clock * 1.6 + (row.phase || 0);
  const motion = row.motionLanes;
  const min = motion?.[0] ?? lane,
    max = motion?.at(-1) ?? lane;
  const moving = !!motion;
  return {
    lane:
      row.kind === 'swing'
        ? lane + ((((row.span || 2) * LANE_WIDTH) / 2 - 0.85) / LANE_WIDTH) * Math.sin(t)
        : moving
          ? min + (max - min) * (0.5 + 0.5 * Math.sin(t * 0.7))
          : lane,
    distance:
      row.distance +
      (row.kind === 'ram' ? -7 * Math.sin(t) : row.kind === 'boulder' ? 4 * Math.sin(t * 0.8) : 0),
    phase: t,
  };
}
export function obstacleWidth(row) {
  if (row.kind === 'swing') return 1.3;
  const widths = {
    log: 1.8,
    stones: 1.6,
    gap: 1.8,
    jars: 1.7,
    cart: 1.9,
    barrier: 1.8,
    puddle: 1.8,
    ram: 1.6,
    herd: 2.1,
    boulder: 1.8,
    gust: 1.7,
  };
  return row.span > 1 ? row.span * LANE_WIDTH - 0.45 : widths[row.kind] || 1.8;
}
export function laneBlocker(match, player, lane) {
  const direction = Math.sign(lane - player.lane);
  return match.players.find(
    (other) =>
      other.id !== player.id &&
      other.connected &&
      other.finishTime === null &&
      Math.abs(other.distance - player.distance) < 4 &&
      Math.abs(other.lane - player.lane) > 0.35 &&
      ((direction * (other.lane - player.lane) > 0 && direction * (other.lane - lane) < 0.65) ||
        (direction !== 0 && Math.abs(other.targetLane - lane) < 0.4)),
  );
}
function rejectLane(match, player, now, reason) {
  player.targetLane = Math.round(player.lane);
  if (now > (player.laneNoticeAt ?? -100) + 0.65) {
    player.laneNoticeAt = now;
    event(match, 'laneBlocked', player, { reason, lane: player.targetLane });
  }
}
export function buildPickups(seed) {
  const course = buildCourse(seed),
    items = [];
  let index = 0;
  for (let d = 36; d < FINISH_DISTANCE - 45; d += 26) {
    const next = course.find((row) => row.distance >= d);
    const lane = next?.safeLane ?? CENTER_LANE;
    const kind =
      index % 4 === 3
        ? ['boost', 'shield', 'magnet', 'dust', 'sling'][(Math.floor(index / 4) + (seed >>> 0)) % 5]
        : 'coin';
    for (let j = 0; j < (kind === 'coin' ? 3 : 1); j++)
      items.push({ id: items.length, distance: d + j * 6, lane, kind });
    index++;
  }
  return items;
}
export function assignTeams(match, salt = 0) {
  const players = match.players.filter((p) => p.connected);
  const random = randomGenerator(
    (match.seed ^ Math.imul(match.round + 1, 2654435761) ^ salt) >>> 0,
  );
  for (let i = players.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [players[i], players[j]] = [players[j], players[i]];
  }
  const first = random() > 0.5 ? 0 : 1,
    teams = Object.keys(TEAMS);
  players.forEach((p, i) => {
    p.team = teams[(i + first) % 2];
    p.color = TEAMS[p.team].color;
  });
}
export function teamStats(players, elapsed = 0) {
  return Object.entries(TEAMS).map(([id, team]) => {
    const members = players.filter((p) => p.team === id && p.connected);
    const progress = members.length
      ? members.reduce((s, p) => s + p.distance / FINISH_DISTANCE, 0) / members.length
      : 0;
    const time = members.length
      ? members.reduce(
          (s, p) => s + (p.finishTime ?? elapsed + (FINISH_DISTANCE - p.distance) / RUN_SPEED),
          0,
        ) / members.length
      : Infinity;
    return {
      id,
      name: team.name,
      color: team.color,
      count: members.length,
      progress,
      time,
      coins: members.reduce((s, p) => s + p.coins, 0),
    };
  });
}

export function createMatch(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  return {
    phase: 'lobby',
    clock: 0,
    phaseAt: 0,
    round: 0,
    seed,
    course: buildCourse(seed),
    pickups: buildPickups(seed),
    teamWinners: [],
    players: [],
    firstFinishAt: null,
    winners: [],
    events: [],
    nextEvent: 0,
  };
}

function event(match, type, player, details = {}) {
  match.events.push({
    id: ++match.nextEvent,
    type,
    player: player?.id,
    at: match.clock,
    ...details,
  });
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
    coins: 0,
    coinsCollected: 0,
    sprintNumber: 0,
    sprintReadyAt: 0,
    gadgetCharges: 0,
    checkedHazards: new Set(),
    laneNoticeAt: -100,
    nextPickup: 0,
    useNumber: 0,
    gadget: null,
    gadgetReadyAt: 0,
    boostUntil: 0,
    shieldUntil: 0,
    magnetUntil: 0,
    slowUntil: 0,
    guardUntil: 0,
    combo: 0,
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
    team:
      match.players.filter((p) => p.team === 'israelites').length <=
      match.players.filter((p) => p.team === 'amalekites').length
        ? 'israelites'
        : 'amalekites',
    color: SASHES[match.players.length],
    connected: true,
  };
  player.color = TEAMS[player.team].color;
  resetRunner(player);
  match.players.push(player);
  assignTeams(match, match.players.length);
  return player;
}

export function disconnectPlayer(match, id) {
  if (match.phase === 'lobby') {
    match.players = match.players.filter((player) => player.id !== id);
    assignTeams(match, match.players.length);
  } else {
    const player = match.players.find((player) => player.id === id);
    if (player) player.connected = false;
  }
}

export function startMatch(match) {
  if (match.phase !== 'lobby' || match.players.filter((p) => p.connected).length < 2) return false;
  match.round++;
  assignTeams(match, Math.floor(match.clock * 1000));
  match.phase = 'intro';
  match.phaseAt = match.clock;
  match.firstFinishAt = null;
  match.winners = [];
  match.teamWinners = [];
  match.players.forEach((player, i) => {
    resetRunner(player);
    player.lane = player.targetLane = [2, 4, 3, 1, 5, 0, 6][i % LANE_COUNT];
  });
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
  match.teamWinners = [];
  match.seed = (match.seed + 7919) >>> 0;
  match.course = buildCourse(match.seed);
  match.pickups = buildPickups(match.seed);
  for (const player of match.players) resetRunner(player);
  assignTeams(match, match.round);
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
  if (Number.isInteger(input.lane) && input.lane >= 0 && input.lane < LANE_COUNT) {
    if (!laneOpen(match.seed, player.distance + 5, input.lane))
      rejectLane(match, player, match.clock, 'edge');
    else if (laneBlocker(match, player, input.lane))
      rejectLane(match, player, match.clock, 'runner');
    else player.targetLane = input.lane;
  }
  if (Number.isSafeInteger(input.jump) && input.jump > player.jumpNumber) {
    player.jumpNumber = input.jump;
    if (match.clock >= player.readyAt && match.clock >= player.stumbleUntil) {
      player.jumpStarted = match.clock;
      player.readyAt = match.clock + 1;
      event(match, 'jump', player);
    }
  }
  if (Number.isSafeInteger(input.use) && input.use > player.useNumber) {
    player.useNumber = input.use;
    useGadget(match, player);
  }
  if (Number.isSafeInteger(input.sprint) && input.sprint > player.sprintNumber) {
    player.sprintNumber = input.sprint;
    if (
      player.coins >= SPRINT_COST &&
      match.clock >= player.sprintReadyAt &&
      player.boostUntil < match.clock + 2
    ) {
      player.coins -= SPRINT_COST;
      player.boostUntil = match.clock + 6;
      player.sprintReadyAt = match.clock + 8;
      event(match, 'sprint', player);
    }
  }
}

function useGadget(match, player) {
  if (match.clock < player.gadgetReadyAt) return;
  const kind = player.gadget || (player.coins >= DUST_COST ? 'dust' : null);
  if (!kind) return;
  const rivals = match.players.filter(
    (p) =>
      p.connected &&
      p.team !== player.team &&
      p.finishTime === null &&
      Math.abs(p.distance - player.distance) < 350,
  );
  rivals.sort(
    (a, b) => Math.abs(a.distance - player.distance) - Math.abs(b.distance - player.distance),
  );
  const target = rivals[0];
  if (!target) return;
  if (!player.gadget) player.coins -= DUST_COST;
  player.gadgetCharges = Math.max(0, player.gadgetCharges - 1);
  if (!player.gadgetCharges) player.gadget = null;
  player.gadgetReadyAt = match.clock + 2.4;
  event(match, 'gadget', player, { kind, target: target.id });
  if (target.shieldUntil > match.clock) {
    target.shieldUntil = 0;
    event(match, 'block', target);
    return;
  }
  if (target.guardUntil > match.clock) return;
  target.slowUntil = match.clock + (kind === 'sling' ? 2 : 2.7);
  target.guardUntil = match.clock + 5;
  event(match, 'slowed', target, { kind, source: player.id });
}
function collect(match, player, item, now) {
  if (item.kind === 'coin') {
    player.combo++;
    player.coins += player.combo % 5 === 0 ? 3 : 1;
    player.coinsCollected++;
    event(match, 'coin', player, { amount: player.combo % 5 === 0 ? 3 : 1, combo: player.combo });
  } else {
    if (item.kind === 'boost') player.boostUntil = now + 6;
    if (item.kind === 'shield') player.shieldUntil = now + 12;
    if (item.kind === 'magnet') player.magnetUntil = now + 10;
    if (item.kind === 'dust' || item.kind === 'sling') {
      player.gadget = item.kind;
      player.gadgetCharges = Math.min(3, player.gadgetCharges + 1);
    }
    event(match, 'pickup', player, { kind: item.kind });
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
  const trail = trailAt(match.seed, player.distance + 4);
  if (player.targetLane < trail.minLane || player.targetLane > trail.maxLane) {
    player.targetLane = Math.max(trail.minLane, Math.min(trail.maxLane, player.targetLane));
    event(match, 'laneBlocked', player, { reason: 'edge', lane: player.targetLane });
  }
  // Keep a narrowing trail recoverable even if a crowd occupies its merge lane.
  if (
    player.lane >= trail.minLane &&
    player.lane <= trail.maxLane &&
    laneBlocker(match, player, player.targetLane)
  )
    rejectLane(match, player, now, 'runner');
  const direction = Math.sign(player.targetLane - player.lane);
  player.lane += direction * Math.min(Math.abs(player.targetLane - player.lane), dt * 7.5);
  const speed =
    RUN_SPEED *
    (now < player.stumbleUntil ? 0.32 : 1) *
    (now < player.boostUntil ? 1.55 : 1) *
    (1 + Math.min(0.1, Math.floor(player.coinsCollected / 10) * 0.02)) *
    (now < player.slowUntil ? 0.58 : 1);
  player.speed = speed;
  const before = player.distance;
  player.distance = Math.min(FINISH_DISTANCE, before + speed * dt);
  while (match.course[player.nextObstacle]?.distance + 12 < before) player.nextObstacle++;
  for (
    let i = player.nextObstacle;
    i < match.course.length && match.course[i].distance - 12 <= player.distance;
    i++
  ) {
    const row = match.course[i];
    for (const lane of row.lanes) {
      const key = i + ':' + lane;
      if (player.checkedHazards.has(key)) continue;
      const previous = hazardPose(row, lane, now - dt),
        pose = hazardPose(row, lane, now);
      if (before >= previous.distance || player.distance < pose.distance) continue;
      player.checkedHazards.add(key);
      const blocked =
        Math.abs(player.lane - pose.lane) < obstacleWidth(row) / (2 * LANE_WIDTH) + 0.16;
      if (
        blocked &&
        (row.jumpable === false || jumpHeight(player, now) < 0.32) &&
        now >= player.stumbleUntil
      ) {
        if (player.shieldUntil > now) {
          player.shieldUntil = 0;
          event(match, 'block', player);
          continue;
        }
        player.combo = 0;
        player.hits++;
        player.stumbleUntil = now + 0.8;
        event(match, 'hit', player, { kind: row.kind });
      }
    }
  }
  while (match.pickups[player.nextPickup]?.distance <= player.distance) {
    const item = match.pickups[player.nextPickup++];
    if (
      Math.abs(player.lane - item.lane) < (item.kind === 'coin' ? 0.85 : 1.15) ||
      (item.kind === 'coin' && player.magnetUntil > now)
    )
      collect(match, player, item, now);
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
  const teams = teamStats(match.players, match.clock - match.phaseAt).filter((team) => team.count);
  const best = Math.min(...teams.map((team) => team.time));
  match.teamWinners = teams
    .filter((team) => Math.abs(team.time - best) < 0.01)
    .map((team) => team.id);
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
      match.players
        .filter((player) => player.connected)
        .every((player) => player.finishTime !== null)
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
    teamWinners: [...match.teamWinners],
    teams: teamStats(match.players, Math.max(0, match.clock - match.phaseAt)),
    players: match.players.map(
      ({ jumpNumber, useNumber, sprintNumber, nextObstacle, checkedHazards, ...player }) => ({
        ...player,
      }),
    ),
    events: match.events,
  };
}
