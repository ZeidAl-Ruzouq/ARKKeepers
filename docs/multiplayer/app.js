import { RoomSession } from './room.js?v=7';
import { RunWorld } from './world.js?v=7';
import { RunnerControls } from './controls.js?v=7';
import {
  FINISH_DISTANCE,
  CENTER_LANE,
  INTRO_SECONDS,
  ROUND_SECONDS,
  rankPlayers,
  TEAMS,
  ITEM_NAMES,
  SPRINT_COST,
  DUST_COST,
} from './match.js?v=7';
import { JourneyAudio } from '../game/sound.js?v=7';
import { ArkViewer } from '../ark/ark-viewer.js?v=7';
import { CampEnding, ENDINGS, endingFor } from './ending.js?v=7';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#world');
const world = new RunWorld(canvas);
const sound = new JourneyAudio();
const endingArt = new CampEnding($('#endingArt'));
const audioScene = { chapter: 0, sub: 0, dialogue: [], player: { walk: 0 } };
let session = null,
  state = null,
  phase = 'home',
  rosterKey = '',
  viewer = null,
  lastEvent = 0,
  busy = false;
let lastFrame = performance.now();
const controls = new RunnerControls(canvas, {
  onLane: (lane) => session?.input({ lane }),
  onJump: (jump) => session?.input({ jump }),
  onUse: (use) => session?.input({ use }),
  onSprint: (sprint) => session?.input({ sprint }),
});

function placeLabel(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th';
}
function timeLabel(seconds) {
  const n = Math.max(0, Math.floor(seconds));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}
function finishLabel(seconds) {
  const ticks = Math.round(Math.max(0, seconds) * 100);
  return Math.floor(ticks / 6000) + ':' + ((ticks % 6000) / 100).toFixed(2).padStart(5, '0');
}
try {
  $('#name').value = localStorage.getItem('arkkeepers-player-name') || '';
} catch {}
const invitedCode = new URL(location.href).searchParams.get('room');
if (invitedCode) {
  $('#joinFields').hidden = false;
  $('#roomInput').value = invitedCode.toUpperCase().slice(0, 5);
}

function setBusy(value) {
  busy = value;
  for (const button of [$('#host'), $('#showJoin'), $('#join')]) button.disabled = value;
}
function displayStage() {
  document.body.dataset.phase = phase;
  for (const name of ['home', 'lobby', 'intro', 'ending'])
    $('#' + name).hidden = phase !== (name === 'ending' ? 'finished' : name);
  $('#hud').hidden = phase !== 'playing';
  $('#hudActions').hidden = phase === 'home' || phase === 'finished';
  $('#runControls').hidden = phase !== 'playing';
  $('#teamRace').hidden = phase !== 'playing';
  $('#buffs').hidden = phase !== 'playing';
  $('#scoreboard').hidden = phase !== 'playing';
  if (phase !== 'playing') $('#finishNotice').hidden = true;
}
function showHome(message = '') {
  session?.close();
  session = null;
  state = null;
  phase = 'home';
  rosterKey = '';
  lastEvent = 0;
  $('#itemToast').textContent = '';
  controls.enabled = false;
  $('#homeStatus').textContent = message;
  $('#worldDescription').textContent = '';
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  setBusy(false);
  displayStage();
}
function errorMessage(error) {
  if (error?.type === 'peer-unavailable')
    return 'Race not found. Check the code and keep the host page open.';
  if (['network', 'socket-error'].includes(error?.type))
    return 'Could not connect. Try another network.';
  return error?.message || 'Could not connect. Try again.';
}
async function connect(host) {
  if (busy || !$('#name').reportValidity()) return;
  const name = $('#name').value.trim();
  if (!name) {
    $('#name').focus();
    return;
  }
  if (!host && !$('#roomInput').value.trim()) {
    $('#roomInput').focus();
    return;
  }
  sound.start();
  try {
    localStorage.setItem('arkkeepers-player-name', name);
  } catch {}
  setBusy(true);
  const room = new RoomSession({
    onState: (next) => {
      if (session === room) receiveState(next);
    },
    onStatus: (text) => {
      if (session === room) $('#homeStatus').textContent = text;
    },
    onError: (message) => {
      if (session === room) showHome(message);
    },
  });
  session = room;
  try {
    if (host) await room.create(name);
    else await room.join(name, $('#roomInput').value);
    if (session !== room) return;
    setBusy(false);
    $('#roomCode').textContent = room.code;
    $('#hostOptions').hidden = !host;
    $('#hostHint').hidden = !host;
    if (phase === 'lobby') {
      $('#copyCode').focus({ preventScroll: true });
      renderLobby();
    }
  } catch (error) {
    if (session === room) showHome(errorMessage(error));
    room.close();
  }
}
function renderLobby() {
  if (!state || !session) return;
  const key = state.players.map((p) => p.id + p.name + p.connected + p.team).join('|');
  if (key !== rosterKey) {
    rosterKey = key;
    $('#runnerList').replaceChildren();
    for (const player of state.players) {
      const item = document.createElement('li');
      item.dataset.team = player.team;
      item.title = TEAMS[player.team].name;
      const sash = document.createElement('i');
      sash.style.background = player.color;
      item.append(sash);
      item.append(
        document.createTextNode(player.name + (player.id === session.id ? ' · you' : '')),
      );
      $('#runnerList').append(item);
    }
  }
  const count = state.players.filter((p) => p.connected).length;
  for (const team of state.teams || []) $('#' + team.id + 'Count').textContent = team.count;
  $('#startMatch').disabled = count < 2;
  $('#lobbyStatus').textContent = session.host
    ? count < 2
      ? 'Invite a friend to race.'
      : 'Random balanced teams · ' + count + ' ready'
    : 'Teams drawn when the host starts';
}
function receiveState(next) {
  state = next;
  if (next.phase !== phase) {
    phase = next.phase;
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    displayStage();
    if (phase === 'intro') {
      const self = state.players.find((p) => p.id === session.id);
      controls.reset(self?.targetLane ?? CENTER_LANE);
      session.input({ lane: controls.lane, jump: 0, use: 0, sprint: 0 });
      $('.race-prompt').textContent = 'Your team · ' + TEAMS[self.team].name;
      $('#worldDescription').textContent =
        'The advance failed. Moses and the Ark stayed in camp. Race back to camp.';
    }
    if (phase === 'playing') {
      controls.reset(state.players.find((p) => p.id === session.id)?.targetLane ?? CENTER_LANE);
      sound.horn();
      canvas.focus({ preventScroll: true });
    }
    if (phase === 'finished') prepareEnding();
    if (phase === 'lobby') {
      rosterKey = '';
      $('#worldDescription').textContent = '';
    }
  }
  if (phase === 'lobby') renderLobby();
  if (phase === 'playing') renderScoreboard();
  for (const event of next.events || []) {
    if (event.id <= lastEvent) continue;
    lastEvent = event.id;
    if (event.type === 'finish') sound.horn(true);
    if (event.player !== session.id) continue;
    if (event.type === 'laneBlocked') {
      controls.lane = event.lane;
      session.input({ lane: event.lane });
      toast(event.reason === 'runner' ? 'Path blocked!' : 'Trail narrows');
      sound.tone(180, 0.05, 0.12);
    }
    if (event.type === 'hit' || event.type === 'slowed') {
      sound.impact(['ram', 'herd'].includes(event.kind) ? 'goat' : 'wood');
      $('#impact').classList.remove('flash');
      void $('#impact').offsetWidth;
      $('#impact').classList.add('flash');
    }
    if (event.type === 'coin') {
      sound.coin(event.combo);
      $('#coinCount').classList.remove('pop');
      void $('#coinCount').offsetWidth;
      $('#coinCount').classList.add('pop');
      if (event.combo % 5 === 0) toast('Trail streak · +3');
    }
    if (event.type === 'sprint') {
      sound.pickup();
      toast('Sprint!');
    }
    if (event.type === 'pickup') {
      sound.pickup();
      toast(ITEM_NAMES[event.kind]);
    }
    if (event.type === 'block') {
      sound.impact('wood', 0.25, 1.3);
      sound.tone(740, 0.1, 0.25);
      toast('Shield saved you');
    }
    if (event.type === 'gadget') {
      sound.impact('wood', 0.28, 1.3);
      toast(ITEM_NAMES[event.kind]);
    }
    if (event.type === 'slowed')
      toast(event.kind === 'sling' ? 'Caught by a sling!' : 'Dust in your path!');
    if (event.type === 'jump') sound.tone(330, 0.08, 0.2);
    if (event.type === 'finishRunner') sound.tone(587.33, 0.13, 0.6);
  }
}
let scoreboardKey = '';
function renderScoreboard() {
  const ranked = rankPlayers(state.players.filter((p) => p.connected));
  const key = ranked
    .map((p) => p.id + ':' + Math.round(p.distance / 10) + ':' + p.finishTime)
    .join('|');
  if (key === scoreboardKey) return;
  scoreboardKey = key;
  const board = $('#scoreboard');
  board.replaceChildren();
  ranked.forEach((player, i) => {
    const row = document.createElement('li');
    row.classList.toggle('own-runner', player.id === session.id);
    row.classList.toggle('lower-place', i >= 4 && player.id !== session.id);
    row.style.setProperty('--team-color', TEAMS[player.team].color);
    const rank = document.createElement('span');
    rank.textContent = i + 1;
    const name = document.createElement('span');
    name.textContent = player.name;
    const score = document.createElement('span');
    score.textContent =
      player.finishTime !== null
        ? finishLabel(player.finishTime)
        : Math.max(0, Math.ceil(FINISH_DISTANCE - player.distance)) + 'm';
    row.append(rank, name, score);
    board.append(row);
  });
}
function prepareEnding() {
  const ending = endingFor(state.teamWinners),
    theme = ENDINGS[ending];
  $('#ending').dataset.theme = ending;
  $('#resultLabel').textContent = theme.label;
  $('#endingHebrew').textContent = theme.hebrew;
  $('#endingEnglish').textContent = theme.english;
  endingArt.setTheme(ending);
  const self = state.players.find((p) => p.id === session.id);
  const rankings = rankPlayers(state.players);
  $('#resultTitle').textContent =
    state.teamWinners?.length === 2
      ? 'Both teams tied!'
      : (TEAMS[state.teamWinners?.[0]]?.name || 'Your team') + ' win!';
  $('#personalResult').textContent =
    placeLabel(rankings.findIndex((p) => p.id === session.id) + 1) +
    (self?.finishTime !== null
      ? ' · ' + finishLabel(self.finishTime)
      : ' · ' + Math.round((self.distance / FINISH_DISTANCE) * 100) + '% of the trail');
  $('#arrivalText').textContent = '◉ ' + self.coins + ' · ' + TEAMS[self.team].name;
  $('#standings').replaceChildren();
  for (const player of rankings) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = player.name;
    name.style.color = TEAMS[player.team].color;
    const result = document.createElement('span');
    result.textContent =
      player.finishTime !== null
        ? finishLabel(player.finishTime)
        : Math.round((player.distance / FINISH_DISTANCE) * 100) + '%';
    item.append(name, result);
    $('#standings').append(item);
  }
  $('#playAgain').hidden = !session.host;
  $('#againNotice').hidden = session.host;
  if (!viewer) {
    try {
      viewer = new ArkViewer($('#ark3d'));
    } catch {
      viewer = null;
    }
  }
  $('#modelUnavailable').hidden = !!viewer?.available;
  viewer?.reset();
  viewer?.setTheme(theme);
  viewer?.resize();
  $('#liftCover').setAttribute('aria-pressed', 'false');
  $('#liftCover').textContent = 'Lift cover';
  $('#worldDescription').textContent =
    $('#resultTitle').textContent +
    '. ' +
    $('#personalResult').textContent +
    '. ' +
    $('#arrivalText').textContent;
  $('#ark3d').focus({ preventScroll: true });
}

let toastTimer;
function toast(text) {
  $('#itemToast').textContent = text;
  $('#itemToast').classList.remove('show');
  void $('#itemToast').offsetWidth;
  $('#itemToast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#itemToast').classList.remove('show'), 1600);
}

$('#sprintButton').onclick = () => {
  controls.sprint();
  canvas.focus({ preventScroll: true });
};
$('#gadgetButton').onclick = () => {
  controls.use();
  canvas.focus({ preventScroll: true });
};
$('#host').onclick = () => connect(true);
$('#showJoin').onclick = () => {
  $('#joinFields').hidden = !$('#joinFields').hidden;
  if (!$('#joinFields').hidden) $('#roomInput').focus();
};
$('#roomForm').onsubmit = (event) => {
  event.preventDefault();
  connect(false);
};
$('#roomInput').addEventListener('input', () => {
  $('#roomInput').value = $('#roomInput')
    .value.toUpperCase()
    .replace(/[^A-Z2-9]/g, '');
});
$('#startMatch').onclick = () => {
  if (session?.host) {
    session.start();
  }
};
$('#copyCode').onclick = async () => {
  if (!session) return;
  const invite = new URL(location.href);
  invite.search = '';
  invite.searchParams.set('room', session.code);
  try {
    await navigator.clipboard.writeText(invite.href);
    $('#copyCode .copy-label').textContent = 'Invite copied';
    setTimeout(() => {
      $('#copyCode .copy-label').textContent = 'Copy invite';
    }, 2200);
  } catch {
    $('#lobbyStatus').textContent = 'Share room code ' + session.code;
  }
};
for (const name of ['leaveLobby', 'leaveResult', 'leaveMatch'])
  $('#' + name).onclick = () => showHome();
$('#playAgain').onclick = () => session?.again();
$('#moveLeft').onclick = () => controls.move(-1);
$('#moveRight').onclick = () => controls.move(1);
$('#jumpButton').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  controls.jump();
  canvas.focus({ preventScroll: true });
});
$('#jumpButton').addEventListener('click', (event) => {
  if (event.detail === 0) controls.jump();
});
$('#liftCover').onclick = () => {
  const lifted = $('#liftCover').getAttribute('aria-pressed') !== 'true';
  $('#liftCover').setAttribute('aria-pressed', String(lifted));
  $('#liftCover').textContent = lifted ? 'Lower cover' : 'Lift cover';
  viewer?.setExploded(lifted);
};
$('#resetModel').onclick = () => {
  viewer?.reset();
  $('#liftCover').setAttribute('aria-pressed', 'false');
  $('#liftCover').textContent = 'Lift cover';
};
async function toggleSound() {
  await sound.toggle();
  $('#sound').setAttribute('aria-pressed', String(sound.enabled));
  $('#sound').setAttribute('aria-label', sound.enabled ? 'Mute sound' : 'Enable sound');
  $('#menuSound').textContent = sound.enabled ? 'Sound on' : 'Sound off';
}
$('#sound').onclick = toggleSound;
$('#menuSound').onclick = toggleSound;
function openMenu() {
  if (session && phase !== 'finished') $('#menu').showModal();
}
$('#menuButton').onclick = openMenu;
$('#closeMenu').onclick = $('#resume').onclick = () => $('#menu').close();
$('#menu').addEventListener('close', () => {
  if (phase === 'playing') canvas.focus({ preventScroll: true });
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('#menu').open && session && phase !== 'finished') {
    event.preventDefault();
    openMenu();
  }
});
window.addEventListener('resize', () => {
  world.resize();
  viewer?.resize();
});
window.addEventListener('pagehide', () => session?.close());
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const self = state?.players.find((p) => p.id === session?.id);
  controls.enabled = phase === 'playing' && self?.finishTime === null && !$('#menu').open;
  if (phase === 'finished') {
    endingArt.render(now / 1000);
    viewer?.render(now / 1000);
  } else world.drawRun(state, session?.id, dt, now / 1000);
  if (state && session) {
    audioScene.player.walk = phase === 'playing' && self?.finishTime === null ? self.speed : 0;
    if (phase === 'intro')
      $('#introCountdown').textContent = Math.ceil(
        Math.max(0, INTRO_SECONDS - (state.clock - state.phaseAt)),
      );
    if (phase === 'playing') {
      const rankings = rankPlayers(state.players);
      $('#place').textContent = placeLabel(rankings.findIndex((p) => p.id === session.id) + 1);
      $('#fieldSize').textContent = 'of ' + state.players.length;
      $('#coinCount').textContent = '◉ ' + self.coins;
      for (const team of state.teams || [])
        $('#' + team.id + 'Score').textContent =
          team.name + ' ' + Math.round(team.progress * 100) + '%';
      const gadgetCooldown = Math.max(0, self.gadgetReadyAt - state.clock);
      $('#gadgetButton').textContent =
        gadgetCooldown > 0
          ? Math.ceil(gadgetCooldown) + 's'
          : self.gadget
            ? ITEM_NAMES[self.gadget] +
              (self.gadgetCharges > 1 ? ' ×' + self.gadgetCharges : '') +
              ' · Q'
            : 'Dust jar · ' + DUST_COST + '◉';
      $('#gadgetButton').disabled =
        gadgetCooldown > 0 || (!self.gadget && self.coins < DUST_COST) || self.finishTime !== null;
      const sprintCooldown = Math.max(0, self.sprintReadyAt - state.clock);
      $('#sprintButton').textContent =
        sprintCooldown > 0 ? Math.ceil(sprintCooldown) + 's' : 'Sprint · ' + SPRINT_COST + '◉';
      $('#sprintButton').disabled =
        self.coins < SPRINT_COST ||
        sprintCooldown > 0 ||
        self.boostUntil > state.clock + 2 ||
        self.finishTime !== null;
      const buffs = [];
      const stride = Math.min(10, Math.floor(self.coinsCollected / 10) * 2);
      if (stride) buffs.push('Stride +' + stride + '%');
      for (const [key, label] of [
        ['boostUntil', 'Speed'],
        ['shieldUntil', 'Shield'],
        ['magnetUntil', 'Wind charm'],
      ]) {
        if (self[key] > state.clock)
          buffs.push(label + ' ' + Math.ceil(self[key] - state.clock) + 's');
      }
      $('#buffs').textContent = buffs.join(' · ');
      const progress = Math.min(100, (self.distance / FINISH_DISTANCE) * 100);
      $('#progressFill').style.width = progress + '%';
      $('#progress').setAttribute('aria-valuenow', String(Math.round(progress)));
      $('#raceTime').textContent = timeLabel(Math.min(ROUND_SECONDS, state.clock - state.phaseAt));
      const cooldown = Math.max(0, self.readyAt - state.clock);
      $('#jumpButton').classList.toggle('cooldown', cooldown > 0);
      $('#jumpButton').textContent = 'Jump';
      $('#finishNotice').hidden = self.finishTime === null;
      if (self.finishTime !== null) {
        $('#finishNotice').textContent = 'Finished · cheer for your team!';
      }
    }
  }
  sound.tick(audioScene, {
    title: phase === 'home',
    gallery: phase === 'finished',
    paused: document.hidden,
  });
  requestAnimationFrame(frame);
}
displayStage();
requestAnimationFrame(frame);
