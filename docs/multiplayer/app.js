import { RoomSession } from './room.js';
import { RunWorld } from './world.js';
import { RunnerControls } from './controls.js';
import { FINISH_DISTANCE, INTRO_SECONDS, ROUND_SECONDS, rankPlayers } from './match.js';
import { JourneyAudio } from '../game/sound.js';
import { ArkViewer } from '../ark/ark-viewer.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#world');
const world = new RunWorld(canvas);
const sound = new JourneyAudio();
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
  if (phase !== 'playing') $('#finishNotice').hidden = true;
}
function showHome(message = '') {
  session?.close();
  session = null;
  state = null;
  phase = 'home';
  rosterKey = '';
  lastEvent = 0;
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
    if (host) await room.create(name, '');
    else await room.join(name, $('#roomInput').value);
    if (session !== room) return;
    setBusy(false);
    $('#roomCode').textContent = room.code;
    $('#hostOptions').hidden = !host;
    $('#hostHint').hidden = !host;
    if (phase === 'lobby') {
      $('#clue').value = host ? room.match.clue : '';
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
  const key = state.players.map((p) => p.id + p.name + p.connected).join('|');
  if (key !== rosterKey) {
    rosterKey = key;
    $('#runnerList').replaceChildren();
    for (const player of state.players) {
      const item = document.createElement('li');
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
  $('#startMatch').disabled = count < 2;
  $('#lobbyStatus').textContent = session.host
    ? count < 2
      ? 'Invite a friend to race.'
      : count + ' runners ready'
    : 'Waiting for the host';
}
function receiveState(next) {
  state = next;
  if (next.phase !== phase) {
    phase = next.phase;
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    displayStage();
    if (phase === 'intro') {
      const self = state.players.find((p) => p.id === session.id);
      controls.reset(self?.targetLane ?? 1);
      session.input({ lane: controls.lane, jump: 0 });
      $('#worldDescription').textContent =
        'The advance failed. Moses and the Ark stayed in camp. Race back to camp.';
    }
    if (phase === 'playing') {
      controls.reset(state.players.find((p) => p.id === session.id)?.targetLane ?? 1);
      sound.horn();
      canvas.focus({ preventScroll: true });
    }
    if (phase === 'finished') prepareEnding();
    if (phase === 'lobby') {
      rosterKey = '';
      $('#clue').value = session.host ? session.match.clue : '';
      $('#worldDescription').textContent = '';
    }
  }
  if (phase === 'lobby') renderLobby();
  for (const event of next.events || []) {
    if (event.id <= lastEvent) continue;
    lastEvent = event.id;
    if (event.type === 'finish') sound.horn(true);
    if (event.player !== session.id) continue;
    if (event.type === 'hit') sound.noiseHit(0.15, 0.16, 300);
    if (event.type === 'jump') sound.tone(330, 0.08, 0.2);
    if (event.type === 'finishRunner') sound.tone(587.33, 0.13, 0.6);
  }
}
function prepareEnding() {
  const self = state.players.find((p) => p.id === session.id);
  const rankings = rankPlayers(state.players);
  const winner = state.players.find((p) => p.id === state.winners[0]);
  const won = state.winners.includes(session.id);
  $('#resultTitle').textContent =
    state.winners.length > 1
      ? 'A shared first place'
      : won
        ? 'You made it first!'
        : (winner?.name || 'A runner') + ' wins!';
  $('#personalResult').textContent =
    placeLabel(rankings.findIndex((p) => p.id === session.id) + 1) +
    (self?.finishTime !== null
      ? ' · ' + finishLabel(self.finishTime)
      : ' · ' + Math.round((self.distance / FINISH_DISTANCE) * 100) + '% of the trail');
  $('#clueText').textContent = won
    ? state.clue || 'Find the Ark with your host.'
    : 'The winner has the classroom clue.';
  $('#standings').replaceChildren();
  for (const player of rankings) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = player.name;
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
  viewer?.resize();
  $('#liftCover').setAttribute('aria-pressed', 'false');
  $('#liftCover').textContent = 'Lift cover';
  $('#worldDescription').textContent =
    $('#resultTitle').textContent +
    '. ' +
    $('#personalResult').textContent +
    '. ' +
    $('#clueText').textContent;
  $('#ark3d').focus({ preventScroll: true });
}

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
    session.match.clue = $('#clue').value.trim().slice(0, 160);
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
$('#helpButton').onclick = () => $('#help').showModal();
$('#closeHelp').onclick = () => $('#help').close();
function openMenu() {
  if (session && phase !== 'finished') $('#menu').showModal();
}
$('#menuButton').onclick = openMenu;
$('#closeMenu').onclick = $('#resume').onclick = () => $('#menu').close();
$('#menu').addEventListener('close', () => {
  if (phase === 'playing') canvas.focus({ preventScroll: true });
});
window.addEventListener('keydown', (event) => {
  if (
    event.key === 'Escape' &&
    !$('#help').open &&
    !$('#menu').open &&
    session &&
    phase !== 'finished'
  ) {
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
  if (phase === 'finished' && viewer) viewer.render(now / 1000);
  else world.drawRun(state, session?.id, dt, now / 1000);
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
      const progress = Math.min(100, (self.distance / FINISH_DISTANCE) * 100);
      $('#progressFill').style.width = progress + '%';
      $('#progress').setAttribute('aria-valuenow', String(Math.round(progress)));
      $('#raceTime').textContent = timeLabel(Math.min(ROUND_SECONDS, state.clock - state.phaseAt));
      const cooldown = Math.max(0, self.readyAt - state.clock);
      $('#jumpButton').classList.toggle('cooldown', cooldown > 0);
      $('#jumpButton').textContent = 'Jump';
      $('#finishNotice').hidden = self.finishTime === null;
      if (self.finishTime !== null) {
        const remaining = Math.max(
          0,
          Math.ceil((state.firstFinishAt ?? state.clock) + 15 - state.clock),
        );
        $('#finishNotice').textContent = 'Finished · ' + remaining + 's for the others';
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

