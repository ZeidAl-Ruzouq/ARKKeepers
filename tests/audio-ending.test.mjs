import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JourneyAudio, AUDIO_FILES } from '../docs/game/sound.js';
import { ENDINGS, endingFor } from '../docs/multiplayer/ending.js';
test('the supplied soundtrack loops once and repeated starts do not layer music', () => {
  const sound = new JourneyAudio(),
    sources = [];
  sound.context = {
    state: 'running',
    createBufferSource() {
      const source = {
        connect() {},
        start() {
          source.started = true;
        },
      };
      sources.push(source);
      return source;
    },
  };
  const music = { duration: 23.8 };
  sound.buffers.set('music', music);
  sound.music = {};
  sound.startMusic();
  sound.startMusic();
  assert.equal(sources.length, 1);
  assert.equal(sources[0].buffer, music);
  assert.equal(sources[0].loop, true);
  assert.equal(sources[0].started, true);
  assert.ok(AUDIO_FILES.music.endsWith('waffle-loop.wav'));
});
test('effects use decoded samples, respect mute and throttle overlapping goat screams', () => {
  const sound = new JourneyAudio(),
    sources = [];
  sound.master = {};
  sound.context = {
    state: 'running',
    currentTime: 0,
    createBufferSource() {
      const s = { connect() {}, start() {}, disconnect() {}, playbackRate: {} };
      sources.push(s);
      return s;
    },
    createGain() {
      return { gain: {}, connect() {}, disconnect() {} };
    },
  };
  sound.buffers.set('goat', { duration: 2 });
  sound.buffers.set('wood', { duration: 1 });
  assert.equal(sound.sample('goat'), true);
  sound.sample('goat');
  assert.equal(sources.length, 1);
  sound.context.currentTime = 1;
  sound.sample('goat');
  assert.equal(sources.length, 2);
  sound.sample('wood', 0.3, 1.2);
  assert.equal(sources.at(-1).playbackRate.value, 1.2);
  sound.enabled = false;
  assert.equal(sound.sample('wood'), false);
  assert.equal(sources.length, 3);
});
test('each winning team has its own ending and draws have a separate shared design', () => {
  assert.equal(endingFor(['israelites']), 'israelites');
  assert.equal(endingFor(['amalekites']), 'amalekites');
  assert.equal(endingFor(['israelites', 'amalekites']), 'tie');
  assert.equal(endingFor([]), 'tie');
  assert.equal(endingFor(['unknown']), 'tie');
  assert.equal(new Set(Object.values(ENDINGS).map((e) => e.sky.join())).size, 3);
  for (const ending of Object.values(ENDINGS)) {
    assert.match(ending.hebrew, /[\u0590-\u05ff]/);
    assert.ok(ending.english.length > 10);
    assert.equal(ending.floor.length, 3);
  }
});
