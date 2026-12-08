import { PixelWorld } from '../game/pixels.js';
import { buildCourse, FINISH_DISTANCE, jumpHeight } from './match.js';

const noise = (n) => {
  const v = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return v - Math.floor(v);
};
const VIEW = 185;

export class RunWorld extends PixelWorld {
  constructor(canvas) {
    super(canvas);
    this.positions = new Map();
    this.seed = null;
    this.course = [];
    this.previousRound = -1;
  }
  resize() {
    this.height = innerHeight > innerWidth ? 680 : 460;
    this.width = Math.round((this.height * innerWidth) / innerHeight);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.c.imageSmoothingEnabled = false;
  }
  project(z, lane, distance) {
    const near = Math.max(0, Math.min(1.12, 1 - z / VIEW));
    const depth = near * near;
    const perspective = 0.055 + 0.945 * depth;
    const curve = Math.sin((distance + z) / 320) - Math.sin(distance / 320);
    const center = this.width / 2 + curve * this.width * 0.13 * near;
    return {
      x: center + ((lane - 1) * this.roadWidth * perspective) / 3,
      y: this.height * 0.23 + this.height * 0.64 * depth,
      scale: perspective,
      width: this.roadWidth * perspective,
    };
  }
  drawRun(state, selfId, dt, time) {
    const players = state?.players || [];
    const self = players.find((player) => player.id === selfId);
    const active = players.filter((player) => player.finishTime === null);
    const focus =
      self?.finishTime !== null && self
        ? active.sort((a, b) => b.distance - a.distance)[0] || self
        : self;
    const distance = focus?.distance || (state ? 0 : (time * 4) % 800);
    const clock = state?.clock || time;
    if (state?.seed !== this.seed) {
      this.seed = state?.seed;
      this.course = buildCourse(state?.seed || 8675);
    }
    if (state?.round !== this.previousRound) {
      this.positions.clear();
      this.previousRound = state?.round;
    }
    this.roadWidth = Math.min(this.width * 0.98, this.height * 1.35);
    const c = this.c;
    this.rect(0, 0, this.width, this.height, '#b9b18a');
    this.rect(0, 0, this.width, this.height * 0.23, '#96a59a');
    this.poly(
      [
        [0, this.height * 0.23],
        [0, this.height * 0.14],
        [this.width * 0.13, this.height * 0.05],
        [this.width * 0.29, this.height * 0.16],
        [this.width * 0.42, this.height * 0.08],
        [this.width * 0.57, this.height * 0.23],
      ],
      '#7a8977',
    );
    this.poly(
      [
        [this.width * 0.38, this.height * 0.23],
        [this.width * 0.56, this.height * 0.09],
        [this.width * 0.68, this.height * 0.14],
        [this.width * 0.82, this.height * 0.035],
        [this.width, this.height * 0.17],
        [this.width, this.height * 0.25],
      ],
      '#89937b',
    );
    this.rect(0, this.height * 0.24, this.width, this.height * 0.76, '#b8a477');
    this.poly(
      [
        [0, this.height * 0.29],
        [this.width * 0.2, this.height * 0.24],
        [this.width * 0.37, this.height * 0.28],
        [this.width * 0.52, this.height],
        [0, this.height],
      ],
      '#ab9b74',
    );
    this.poly(
      [
        [this.width, this.height * 0.3],
        [this.width * 0.86, this.height * 0.25],
        [this.width * 0.67, this.height * 0.29],
        [this.width * 0.54, this.height],
        [this.width, this.height],
      ],
      '#afa07a',
    );
    for (let z = VIEW; z > 0; z -= 5) {
      const a = this.project(z, 1, distance),
        b = this.project(z - 5, 1, distance);
      const shade = Math.floor((distance + z) / 12) % 2;
      this.poly(
        [
          [a.x - a.width * 0.52, a.y],
          [a.x + a.width * 0.52, a.y],
          [b.x + b.width * 0.52, b.y],
          [b.x - b.width * 0.52, b.y],
        ],
        shade ? '#a58d63' : '#ac956a',
      );
      this.poly(
        [
          [a.x - a.width * 0.47, a.y],
          [a.x + a.width * 0.47, a.y],
          [b.x + b.width * 0.47, b.y],
          [b.x - b.width * 0.47, b.y],
        ],
        shade ? '#d0b780' : '#cbb17b',
      );
      for (const line of [-1 / 6, 1 / 6]) {
        this.poly(
          [
            [a.x + a.width * line, a.y],
            [a.x + a.width * line + Math.max(1, a.scale), a.y],
            [b.x + b.width * line + Math.max(1, b.scale), b.y],
            [b.x + b.width * line, b.y],
          ],
          '#ad946555',
        );
      }
    }
    const layers = [];
    const first = Math.floor(distance / 18);
    for (let i = first; i < first + 12; i++) {
      const z = i * 18 - distance;
      if (z < 0 || z > VIEW) continue;
      for (const side of [-1, 1]) {
        const point = this.project(z, 1, distance);
        const x = point.x + side * point.width * (0.68 + noise(i + side * 18) * 0.3);
        layers.push({
          z,
          draw: () => {
            c.save();
            c.translate(x, point.y);
            c.scale(point.scale * 1.8, point.scale * 1.8);
            if (distance > FINISH_DISTANCE * 0.78 && i % 3 === 0)
              this.tent({ x: -14, y: -9, w: 28, h: 12 }, time);
            else if (i % 3 === 0) this.bush(0, 0, 1.5);
            else this.rock(-10, -10, 18 + noise(i) * 10, 13 + noise(i + 18) * 15);
            c.restore();
          },
        });
      }
    }
    if (FINISH_DISTANCE - distance < VIEW + 15) {
      const z = FINISH_DISTANCE - distance + 10;
      layers.push({ z, draw: () => this.drawCamp(z, distance, time) });
    }
    for (const row of this.course) {
      const z = row.distance - distance + 10;
      if (z < -6 || z > VIEW) continue;
      for (const lane of row.lanes)
        layers.push({ z, draw: () => this.drawObstacle(row.kind, z, lane, distance) });
    }
    const shown = state
      ? players
      : [
          {
            id: 'preview',
            name: '',
            lane: 1,
            color: '#80c4d0',
            distance,
            jumpStarted: -100,
            stumbleUntil: 0,
            speed: 24,
            connected: true,
            finishTime: null,
          },
        ];
    for (const player of shown) {
      if (player.finishTime !== null && player !== focus) continue;
      const z = (player.distance - distance) * 0.72 + 10;
      if (z < -32 || z > VIEW) continue;
      layers.push({ z, draw: () => this.drawRunner(player, z, distance, clock, time, selfId, dt) });
    }
    layers.sort((a, b) => b.z - a.z).forEach((layer) => layer.draw());
    // A soft vignette keeps the trail clear against the screen edges.
    const edge = c.createLinearGradient(0, 0, this.width, 0);
    edge.addColorStop(0, '#273a301a');
    edge.addColorStop(0.15, '#273a3000');
    edge.addColorStop(0.85, '#273a3000');
    edge.addColorStop(1, '#273a301a');
    c.fillStyle = edge;
    c.fillRect(0, 0, this.width, this.height);
  }
  drawObstacle(kind, z, lane, distance) {
    const c = this.c,
      p = this.project(z, lane, distance),
      w = (p.width / 3) * 0.76;
    if (kind === 'gap') {
      this.poly(
        [
          [p.x - w * 0.5, p.y - 4 * p.scale],
          [p.x + w * 0.5, p.y - 4 * p.scale],
          [p.x + w * 0.57, p.y + 12 * p.scale],
          [p.x - w * 0.57, p.y + 12 * p.scale],
        ],
        '#68583c',
      );
      this.poly(
        [
          [p.x - w * 0.44, p.y - 2 * p.scale],
          [p.x + w * 0.44, p.y - 2 * p.scale],
          [p.x + w * 0.48, p.y + 8 * p.scale],
          [p.x - w * 0.48, p.y + 8 * p.scale],
        ],
        '#343e32',
      );
      return;
    }
    c.save();
    c.translate(p.x, p.y);
    const scale = p.scale * 2.15;
    c.scale(scale, scale);
    if (kind === 'log') {
      const length = w / scale;
      this.shadow(0, 2, length + 9, 6);
      this.rect(-length / 2, -9, length, 11, '#785a3b');
      this.rect(-length / 2, -9, length, 3, '#b38950');
      this.rect(-length / 2 + 3, -4, length - 6, 2, '#937043');
      this.rect(-length / 2, -8, 4, 10, '#d2b37a');
      this.rect(length / 2 - 4, -8, 4, 10, '#a98d5e');
    } else {
      this.rock((-w / scale) * 0.3, -10, (w / scale) * 0.56, 15);
      this.rock((w / scale) * 0.15, -7, (w / scale) * 0.22, 10);
    }
    c.restore();
  }
  drawRunner(player, z, distance, clock, time, selfId, dt) {
    const c = this.c;
    let lane = this.positions.get(player.id) ?? player.lane;
    lane += (player.lane - lane) * Math.min(1, dt * 24);
    this.positions.set(player.id, lane);
    const p = this.project(z, lane, distance);
    p.x += ((Array.from(this.positions.keys()).indexOf(player.id) % 4) - 1.5) * 22 * p.scale;
    const isSelf = player.id === selfId;
    const scale = p.scale * (isSelf ? 2.2 : 2.05);
    const height = jumpHeight(player, clock) * 44 * scale;
    c.save();
    c.globalAlpha = player.connected === false ? 0.45 : 1;
    this.shadow(p.x, p.y + 2, 21 * scale, 6 * scale);
    c.translate(p.x, p.y - height);
    c.scale(scale, scale);
    this.person(0, 0, 3, height > 1 ? 0 : time * (player.speed || 0) * 0.42, '#ddd0a4', '#b58d61');
    this.rect(-6, -18, 12, 4, player.color);
    this.rect(3, -18, 3, 10, player.color);
    if (player.stumbleUntil > clock) {
      for (let i = 0; i < 3; i++)
        this.rect(-9 + i * 7, -39 + Math.sin(time * 9 + i) * 2, 3, 2, '#ffe39a');
    }
    if (isSelf)
      this.poly(
        [
          [-4, -43],
          [4, -43],
          [0, -38],
        ],
        '#fff0b3',
      );
    c.restore();
    if (player.name) {
      c.font = (isSelf ? 'bold ' : '') + Math.max(9, Math.round(10 * p.scale + 2)) + 'px monospace';
      c.textAlign = 'center';
      c.fillStyle = '#26382d';
      c.fillText(player.name, p.x + 1, p.y - height - 48 * scale + 1);
      c.fillStyle = isSelf ? '#fff0be' : player.color;
      c.fillText(player.name, p.x, p.y - height - 48 * scale);
    }
  }
  drawCamp(z, distance, time) {
    const c = this.c,
      p = this.project(z, 1, distance);
    c.save();
    c.translate(p.x, p.y);
    c.scale(p.scale * 2, p.scale * 2);
    this.rect(-86, -70, 5, 75, '#7d6541');
    this.rect(81, -70, 5, 75, '#7d6541');
    this.rect(-90, -75, 180, 9, '#d8bd78');
    this.rect(-85, -67, 170, 3, '#ad8d50');
    for (let i = 0; i < 12; i++) this.rect(-83 + i * 14, -3, 7, 5, i % 2 ? '#ead39c' : '#746547');
    this.tent({ x: -143, y: -5, w: 48, h: 20 }, time);
    this.tent({ x: 96, y: -5, w: 48, h: 20 }, time);
    this.ark(0, -9, 0, 1.2);
    this.person(-45, 7, 0, 0, '#e6d8b4', '#b38b5e', true);
    c.font = '10px monospace';
    c.textAlign = 'center';
    c.fillStyle = '#f1d895';
    c.fillText('CAMP', 0, -83);
    c.restore();
  }
}
