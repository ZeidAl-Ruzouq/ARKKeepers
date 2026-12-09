// Local soundtrack and effects supplied for the game. The synth is an offline fallback.
export const AUDIO_FILES = {
  music: new URL('../assets/audio/waffle-loop.wav', import.meta.url).href,
  goat: new URL('../assets/audio/goat-scream.mp3', import.meta.url).href,
  wood: new URL('../assets/audio/wood-hit.wav', import.meta.url).href,
};
const SCALE = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19];
const MELODY = [
  [4, -1, 6, 4, 3, -1, 2, 3, 4, -1, 7, 6, 4, 3, 2, -1],
  [3, -1, 5, 3, 2, -1, 1, 2, 3, 5, 6, -1, 5, 3, 2, -1],
  [2, -1, 4, 2, 1, -1, 0, 1, 2, 4, 5, 4, 2, 1, 0, -1],
  [1, 2, 3, -1, 4, 3, 2, 1, 0, -1, 2, 3, 4, 2, 1, -1],
];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export class JourneyAudio {
  constructor() {
    this.enabled = true;
    this.context = null;
    this.ready = false;
    this.level = 0;
    this.step = 0;
    this.gallery = false;
    this.paused = false;
    this.lastStep = 0;
    this.buffers = new Map();
    this.sampleTimes = new Map();
  }
  async start() {
    if (!this.enabled) return false;
    try {
      if (!this.context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        const c = (this.context = new Audio());
        this.master = c.createGain();
        this.master.gain.value = 0.65;
        const compressor = c.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.ratio.value = 4;
        this.music = c.createGain();
        this.music.gain.value = 0.62;
        this.music.connect(this.master);
        this.master.connect(compressor);
        compressor.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.nextNote = c.currentTime + 0.08;
        this.timer = setInterval(() => this.schedule(), 30);
      }
      await this.context.resume();
      this.ready = this.context.state === 'running';
      this.loadAssets();
      this.startMusic();
      if (this.nextNote < this.context.currentTime) this.nextNote = this.context.currentTime + 0.08;
      return this.ready;
    } catch {
      this.ready = false;
      return false;
    }
  }
  loadAssets() {
    if (this.loading) return this.loading;
    this.loading = Promise.allSettled(
      Object.entries(AUDIO_FILES).map(async ([kind, url]) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Audio unavailable: ' + kind);
        this.buffers.set(kind, await this.context.decodeAudioData(await response.arrayBuffer()));
      }),
    ).then(() => {
      this.musicFailed = !this.buffers.has('music');
      this.startMusic();
    });
    return this.loading;
  }
  startMusic() {
    if (
      this.track ||
      !this.enabled ||
      this.context?.state !== 'running' ||
      !this.buffers.has('music')
    )
      return;
    this.track = this.context.createBufferSource();
    this.track.buffer = this.buffers.get('music');
    this.track.loop = true;
    this.track.connect(this.music);
    this.track.start();
  }
  sample(kind, volume = 0.6, pitch = 1) {
    const c = this.context,
      buffer = this.buffers.get(kind);
    if (!buffer || !this.enabled || c?.state !== 'running') return false;
    const cooldown = kind === 'goat' ? 0.9 : 0.09;
    if (c.currentTime - (this.sampleTimes.get(kind) ?? -100) < cooldown) return true;
    this.sampleTimes.set(kind, c.currentTime);
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    this.duckUntil = c.currentTime + 0.55;
    return true;
  }
  impact(kind = 'wood', volume = 0.6, pitch = 1) {
    if (!this.sample(kind, volume, pitch)) this.noiseHit(0.14, 0.18, 260);
  }
  async toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) return this.start();
    if (this.context) await this.context.suspend();
    this.ready = false;
    return false;
  }
  voice(freq, volume, duration, type, time, bus = this.master) {
    const c = this.context;
    if (!c || c.state !== 'running' || !this.enabled) return;
    const o = c.createOscillator(),
      g = c.createGain(),
      filter = c.createBiquadFilter();
    o.type = type;
    o.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'triangle' ? 2200 : 1400, time);
    filter.frequency.exponentialRampToValueAtTime(400, time + duration);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), time + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    o.connect(filter);
    filter.connect(g);
    g.connect(bus);
    o.start(time);
    o.stop(time + duration + 0.02);
    o.onended = () => {
      o.disconnect();
      filter.disconnect();
      g.disconnect();
    };
  }
  tone(freq, volume = 0.12, duration = 0.2, type = 'triangle', delay = 0) {
    if (this.context) this.voice(freq, volume, duration, type, this.context.currentTime + delay);
  }
  noiseAt(time, volume, duration, frequency, bus) {
    const c = this.context;
    if (!c || !this.enabled || c.state !== 'running') return;
    const source = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    source.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = frequency;
    f.Q.value = 1.3;
    g.gain.setValueAtTime(volume, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(f);
    f.connect(g);
    g.connect(bus);
    source.start(time);
    source.stop(time + duration);
    source.onended = () => {
      source.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }
  noiseHit(volume = 0.08, duration = 0.08, frequency = 550) {
    if (this.context)
      this.noiseAt(this.context.currentTime, volume, duration, frequency, this.master);
  }
  schedule() {
    const c = this.context;
    if (!c || c.state !== 'running' || !this.enabled) return;
    if (!this.musicFailed || this.track) return;
    if (this.nextNote < c.currentTime - 0.5) this.nextNote = c.currentTime + 0.05;
    while (this.nextNote < c.currentTime + 0.16) {
      const t = this.nextNote,
        s = this.step % 512,
        bar = Math.floor(s / 16),
        beat = s % 16;
      if (!this.paused && !document.hidden) {
        const root = [50, 46, 48, 45][Math.floor(bar / 2) % 4];
        const variation = Math.floor(bar / 8);
        const melody = MELODY[bar % 4][variation === 2 ? (beat + 4) % 16 : beat];
        if (melody >= 0) {
          this.voice(
            hz(62 + SCALE[melody] + (variation === 2 ? -12 : 0)),
            0.14,
            0.42,
            'triangle',
            t,
            this.music,
          );
          this.voice(hz(74 + SCALE[melody]), 0.025, 0.3, 'sine', t + 0.006, this.music);
          if ((bar % 4 === 3 || variation === 3) && beat % 4 === 0)
            this.voice(hz(62 + SCALE[melody]), 0.035, 0.7, 'sine', t + 0.13, this.music);
        }
        if (beat % 2 === 0) {
          const arp = [0, 7, 12, 15, 7, 12, 19, 12][Math.floor(beat / 2)];
          this.voice(hz(root + arp), 0.075, 0.34, 'triangle', t, this.music);
        }
        if (beat % 4 === 0) this.voice(hz(root - 12), 0.12, 0.48, 'sine', t, this.music);
        if ([0, 6, 8, 14].includes(beat)) {
          this.voice(beat === 0 || beat === 8 ? 91 : 136, 0.14, 0.12, 'sine', t, this.music);
          this.noiseAt(t, 0.055, 0.075, beat % 8 === 0 ? 220 : 700, this.music);
        }
        if (beat % 2 === 1) this.noiseAt(t, 0.024, 0.035, 4200, this.music);
      }
      this.nextNote += 60 / 112 / 4;
      this.step++;
    }
  }
  coin(combo = 1) {
    this.tone(hz(81 + (combo % 5) * 2), 0.11, 0.13, 'sine');
    this.tone(hz(93 + (combo % 5) * 2), 0.045, 0.16, 'sine', 0.045);
  }
  pickup() {
    [62, 65, 69, 74].forEach((n, i) => this.tone(hz(n), 0.12, 0.26, 'triangle', i * 0.065));
  }
  horn(final = false) {
    [50, 57, 62].forEach((n, i) =>
      this.tone(hz(n), 0.07, final ? 0.8 : 0.35, 'triangle', i * 0.09),
    );
    if (final) [65, 69, 74].forEach((n, i) => this.tone(hz(n), 0.09, 0.6, 'sine', 0.4 + i * 0.1));
  }
  tick(game, { paused = false, gallery = false, title = false } = {}) {
    this.gallery = gallery;
    this.paused = paused;
    if (!this.context || this.context.state !== 'running') return;
    const t = this.context.currentTime;
    this.master.gain.setTargetAtTime(paused ? 0 : 0.65, t, 0.1);
    this.music.gain.setTargetAtTime(
      t < this.duckUntil ? 0.2 : gallery ? 0.32 : title ? 0.4 : 0.55,
      t,
      0.12,
    );
    if (!paused && !gallery && !title && game.player.walk && t - this.lastStep > 0.26) {
      this.noiseHit(0.025, 0.04, 340);
      this.lastStep = t;
    }
  }
}
