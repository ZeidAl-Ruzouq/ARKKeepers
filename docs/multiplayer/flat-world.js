import { PixelWorld } from '../game/pixels.js';
import { trailAt } from './trail.js?v=7';
import {
  buildCourse,
  buildPickups,
  hazardPose,
  FINISH_DISTANCE,
  jumpHeight,
  LANE_COUNT,
  CENTER_LANE,
} from './match.js?v=7';

const VIEW = 215;
const noise = (n) => {
  const v = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return v - Math.floor(v);
};
const LINEN = ['#e7d7b0', '#bb794e', '#7f9e95', '#c5ac72', '#b9b5a0'];
export class RunWorld extends PixelWorld {
  constructor(canvas) {
    super(canvas);
    this.positions = new Map();
    this.seed = null;
    this.course = [];
    this.pickups = [];
    this.previousRound = -1;
    this.visualDistance = null;
  }
  resize() {
    this.height = innerHeight > innerWidth ? 900 : 640;
    this.width = Math.round((this.height * innerWidth) / innerHeight);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.c.imageSmoothingEnabled = true;
  }
  project(z, lane, distance) {
    const near = Math.max(0, Math.min(1.15, 1 - z / VIEW));
    const depth = near * near;
    const scale = 0.025 + 0.975 * depth;
    const bend =
      (Math.sin((distance + z) / 460) - Math.sin(distance / 460)) * this.width * 0.15 * near;
    return {
      x: this.width / 2 + bend + ((lane - CENTER_LANE) * this.roadWidth * scale) / LANE_COUNT,
      y:
        this.height * 0.28 +
        this.height * 0.59 * depth -
        (trailAt(this.seed || 8675, distance + z).height -
          trailAt(this.seed || 8675, distance).height) *
          14 *
          scale,
      scale,
      width: this.roadWidth * scale,
    };
  }
  drawRun(state, selfId, dt, time) {
    const players = state?.players || [];
    const self = players.find((p) => p.id === selfId);
    const focus =
      self?.finishTime != null
        ? players.filter((p) => p.finishTime === null).sort((a, b) => b.distance - a.distance)[0] ||
          self
        : self;
    const target = focus?.distance ?? (state ? 0 : (time * 15) % 3800);
    if (
      state?.round !== this.previousRound ||
      this.visualDistance === null ||
      Math.abs(target - this.visualDistance) > 100
    ) {
      this.positions.clear();
      this.visualDistance = target;
      this.previousRound = state?.round;
    }
    this.visualDistance += (target - this.visualDistance) * Math.min(1, dt * 22);
    const distance = this.visualDistance,
      clock = state?.clock ?? time,
      c = this.c;
    if (state?.seed !== this.seed || !this.course.length) {
      this.seed = state?.seed;
      this.course = buildCourse(state?.seed ?? 8675);
      this.pickups = buildPickups(state?.seed ?? 8675);
    }
    this.roadWidth = Math.min(this.width * 0.96, this.height * 1.8);
    this.backdrop(distance, time);
    for (let z = VIEW; z > -12; z -= 4) {
      const a = this.project(z, CENTER_LANE, distance),
        b = this.project(z - 4, CENTER_LANE, distance);
      const band = Math.floor((distance + z) / 11) % 2;
      const trail = trailAt(this.seed || 8675, distance + z);
      this.quad(a, b, -0.56, 0.56, band ? '#a89163' : '#ad9667');
      this.quad(
        a,
        b,
        -0.5 + trail.left / LANE_COUNT,
        0.5 - trail.right / LANE_COUNT,
        band ? '#d6bd8c' : '#d3ba88',
      );
      // Seven worn footpaths and shallow ruts, without painted road markings.
      for (let lane = 0; lane < LANE_COUNT; lane++) {
        if (lane < trail.minLane || lane > trail.maxLane) continue;
        const x = (lane - CENTER_LANE) / LANE_COUNT;
        this.quad(a, b, x - 0.066, x + 0.066, band ? '#d9c294' : '#d6bd8e');
        this.quad(a, b, x - 0.081, x - 0.076, '#b79b6a55');
        this.quad(a, b, x + 0.076, x + 0.081, '#b79b6a55');
      }
      // Small stones and wheel tracks give the ground a sense of speed.
      if (Math.floor((distance + z) / 4) % 3 === 0) {
        for (let j = 0; j < 6; j++) {
          const x = (noise(Math.floor((distance + z) / 4) * 7 + j) - 0.5) * 0.94;
          this.rect(
            b.x + x * b.width,
            b.y,
            Math.max(1, b.scale * 2.5),
            Math.max(1, b.scale),
            '#a88d5a66',
          );
        }
      }
    }
    const layers = [];
    const first = Math.floor(distance / 22) - 1;
    for (let i = first; i < first + 12; i++) {
      const z = i * 22 - distance + 10;
      if (z < -12 || z > VIEW) continue;
      for (const side of [-1, 1]) {
        const p = this.project(z, CENTER_LANE, distance);
        const variant = Math.floor(noise(i * 3 + side * 47) * 8);
        const x = p.x + side * p.width * (0.61 + noise(i + side * 25) * 0.19);
        layers.push({
          z,
          draw: () => {
            c.save();
            c.translate(x, p.y);
            c.scale(p.scale * 1.7, p.scale * 1.7);
            if (variant === 0 || variant === 5) this.palm(time + i);
            else if (variant === 1) this.tent({ x: -25, y: -11, w: 50, h: 12 }, time);
            else if (variant === 2) this.stall(time + i);
            else if (variant === 3) this.goat(time + i);
            else if (variant === 4) this.rock(-11, -10, 24, 16);
            else this.bush(0, -2, 1.5);
            c.restore();
            if (i % 2 === 0) {
              for (let j = 0; j < 2 + (variant % 2); j++) {
                c.save();
                c.translate(p.x + side * p.width * (0.56 + j * 0.065), p.y + 6 * j * p.scale);
                c.scale(p.scale * 1.2, p.scale * 1.2);
                this.human(
                  time * 3 + i + j,
                  LINEN[(Math.abs(i) + j) % LINEN.length],
                  false,
                  true,
                  noise(i + j),
                );
                c.restore();
              }
            }
            if (i % 3 === 0) {
              c.save();
              c.translate(p.x + side * p.width * 0.52, p.y);
              c.scale(p.scale * 1.7, p.scale * 1.7);
              this.flag(time + i, side);
              c.restore();
            }
          },
        });
      }
    }
    for (const item of this.pickups) {
      const z = item.distance - distance + 10;
      if (z < -6 || z > VIEW || (self?.nextPickup != null && item.id < self.nextPickup)) continue;
      layers.push({
        z,
        draw: () => {
          const p = this.project(z, item.lane, distance);
          c.save();
          c.translate(p.x, p.y - 18 * p.scale);
          c.scale(p.scale, p.scale);
          c.fillStyle = item.kind === 'coin' ? '#f1c767' : '#9bd0c7';
          c.beginPath();
          c.ellipse(0, 0, 8 + Math.sin(time * 3) * 2, 11, 0, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = item.kind === 'coin' ? '#a57232' : '#4b817a';
          c.lineWidth = 2;
          c.stroke();
          if (item.kind !== 'coin') {
            c.fillStyle = '#345b50';
            c.font = 'bold 12px monospace';
            c.textAlign = 'center';
            c.fillText(
              { shield: 'S', boost: 'D', magnet: 'W', dust: 'J', sling: 'Y' }[item.kind],
              0,
              4,
            );
          }
          c.restore();
        },
      });
    }
    for (const row of this.course)
      for (const lane of row.lanes) {
        const pose = hazardPose(row, lane, clock);
        const z = pose.distance - distance + 10;
        if (z < -9 || z > VIEW) continue;
        layers.push({
          z,
          draw: () => this.obstacle(row.kind, z, pose.lane, distance, time, row.span || 1),
        });
      }
    const finishZ = FINISH_DISTANCE - distance + 10;
    if (finishZ < VIEW)
      layers.push({ z: finishZ, draw: () => this.finish(finishZ, distance, time) });
    const shown = state
      ? players
      : [
          {
            id: 'preview',
            name: '',
            lane: CENTER_LANE,
            color: '#65aab7',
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
      const z = (player.distance - distance) * 0.78 + 10;
      if (z < -28 || z > VIEW) continue;
      layers.push({ z, draw: () => this.runner(player, z, distance, clock, time, selfId, dt) });
    }
    layers.sort((a, b) => b.z - a.z).forEach((item) => item.draw());
    const shade = c.createLinearGradient(0, 0, 0, this.height);
    shade.addColorStop(0, '#9a784600');
    shade.addColorStop(0.7, '#765a2500');
    shade.addColorStop(1, '#60471c17');
    c.fillStyle = shade;
    c.fillRect(0, 0, this.width, this.height);
  }
  quad(a, b, left, right, color) {
    this.poly(
      [
        [a.x + a.width * left, a.y],
        [a.x + a.width * right, a.y],
        [b.x + b.width * right, b.y],
        [b.x + b.width * left, b.y],
      ],
      color,
    );
  }
  backdrop(distance, time) {
    const c = this.c,
      w = this.width,
      h = this.height;
    const sky = c.createLinearGradient(0, 0, 0, h * 0.45);
    sky.addColorStop(0, '#8aa8b0');
    sky.addColorStop(0.65, '#c2c8b1');
    sky.addColorStop(1, '#ead7ae');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f6dfad';
    c.beginPath();
    c.arc(w * 0.79, h * 0.12, h * 0.043, 0, Math.PI * 2);
    c.fill();
    for (let layer = 0; layer < 3; layer++) {
      const points = [[0, h * 0.32]];
      for (let i = 0; i <= 16; i++) {
        const x = (i * w) / 16,
          drift = distance * (0.00007 + layer * 0.00004);
        points.push([
          x,
          h * (0.13 + layer * 0.045 + noise(i + layer * 24) * 0.09) +
            Math.sin(i + drift) * h * 0.017,
        ]);
      }
      points.push([w, h * 0.4], [0, h * 0.4]);
      this.poly(points, ['#99a8a0', '#8b9a8a', '#8b9174'][layer]);
    }
    this.rect(0, h * 0.305, w, h * 0.7, '#bca675');
    // Distant village walls, roofs, and watchtowers.
    for (let i = 0; i < 22; i++) {
      const x = ((((i * w * 0.073 - distance * 0.07) % (w * 1.6)) + w * 1.6) % (w * 1.6)) - w * 0.3;
      const y = h * 0.295,
        bh = 7 + noise(i) * 23;
      this.rect(x, y - bh, 14 + noise(i + 9) * 21, bh, '#b1a080');
      this.rect(x - 2, y - bh, 18 + noise(i + 9) * 21, 3, '#cbbb96');
      this.rect(x + 4, y - 9, 3, 9, '#8f8b70');
    }
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 0 : w;
      this.poly(
        [
          [edge, h * 0.25],
          [edge + side * -w * 0.08, h * 0.31],
          [edge + side * -w * 0.17, h * 0.55],
          [edge + side * -w * 0.32, h],
          [edge, h],
        ],
        '#a98d63',
      );
      this.poly(
        [
          [edge, h * 0.25],
          [edge + side * -w * 0.08, h * 0.31],
          [edge + side * -w * 0.12, h * 0.55],
          [edge + side * -w * 0.04, h * 0.45],
        ],
        '#c0a77c',
      );
      this.poly(
        [
          [edge + side * -w * 0.1, h * 0.4],
          [edge + side * -w * 0.16, h * 0.55],
          [edge + side * -w * 0.23, h * 0.86],
          [edge + side * -w * 0.12, h * 0.72],
        ],
        '#9e825a',
      );
    }
    for (let i = 0; i < 4; i++) {
      const x = ((time * 3 + i * w * 0.29) % (w + 100)) - 50,
        y = h * (0.07 + noise(i) * 0.09);
      this.path(
        [
          [x - 5, y + 2],
          [x, y],
          [x + 5, y + 2],
        ],
        1,
        '#6d827c88',
      );
    }
  }
  flag(t, side) {
    this.path(
      [
        [0, 0],
        [0, -54],
      ],
      2,
      '#786142',
    );
    const sway = Math.sin(t * 3) * 3;
    this.poly(
      [
        [0, -53],
        [side * 19, -49 + sway],
        [side * 19, -35 + sway],
        [0, -39],
      ],
      '#a85b43',
    );
    this.path(
      [
        [0, -51],
        [side * 19, -47 + sway],
      ],
      1,
      '#e3ad79',
    );
  }
  palm(t) {
    this.path(
      [
        [0, 0],
        [-3, -28],
        [0, -67],
      ],
      5,
      '#8e7047',
    );
    this.path(
      [
        [-1, -3],
        [-5, -29],
        [-2, -65],
      ],
      2,
      '#b69b65',
    );
    for (let i = 0; i < 7; i++) {
      const angle = -Math.PI + (i * Math.PI) / 6,
        dx = Math.cos(angle) * 34,
        dy = Math.sin(angle) * 17;
      const sway = Math.sin(t * 1.4 + i) * 2;
      this.poly(
        [
          [0, -65],
          [dx * 0.55, -76 + dy * 0.2 + sway],
          [dx, -62 + dy + sway],
          [dx * 0.6, -66 + dy * 0.4],
        ],
        i % 2 ? '#657a4a' : '#7c8e52',
      );
    }
    this.rect(-4, -64, 8, 7, '#b19859');
  }
  stall(t) {
    this.tent({ x: -30, y: -12, w: 60, h: 14 }, t);
    this.rect(-23, -4, 46, 10, '#816445');
    for (let i = 0; i < 5; i++) this.jar(-17 + i * 8, -5, 0.5);
    this.flag(t, 1);
  }
  goat(t) {
    this.shadow(0, 0, 29, 7);
    for (const x of [-10, 8])
      this.path(
        [
          [x, -9],
          [x + Math.sin(t * 2 + x) * 2, 0],
        ],
        2,
        '#5a5441',
      );
    this.poly(
      [
        [-15, -14],
        [-9, -23],
        [11, -20],
        [15, -10],
        [-10, -8],
      ],
      '#ddd4b4',
    );
    this.path(
      [
        [11, -17],
        [17, -26],
        [23, -25],
      ],
      6,
      '#d4c9a5',
    );
    this.path(
      [
        [18, -28],
        [16, -33],
        [20, -32],
      ],
      2,
      '#756b50',
    );
    this.rect(23, -27, 2, 2, '#403f33');
    this.path(
      [
        [-13, -18],
        [-19, -24],
      ],
      2,
      '#bcb599',
    );
  }
  jar(x, y, s = 1) {
    this.c.save();
    this.c.translate(x, y);
    this.c.scale(s, s);
    this.poly(
      [
        [-5, -22],
        [5, -22],
        [4, -17],
        [10, -11],
        [8, -2],
        [3, 1],
        [-7, -2],
        [-10, -11],
        [-4, -17],
      ],
      '#b5784e',
    );
    this.poly(
      [
        [-5, -22],
        [-2, -22],
        [-2, -16],
        [-6, -9],
        [-4, -2],
        [-7, -3],
        [-10, -11],
      ],
      '#d4a16c',
    );
    this.path(
      [
        [-5, -22],
        [5, -22],
      ],
      3,
      '#e1b77e',
    );
    this.rect(-6, -9, 13, 2, '#8b593d');
    this.c.restore();
  }
  obstacle(kind, z, lane, distance, time, span = 1) {
    const c = this.c,
      p = this.project(z, lane, distance),
      w = (p.width / LANE_COUNT) * (span - 0.22);
    if (kind === 'gap' || kind === 'puddle') {
      this.poly(
        [
          [p.x - w * 0.5, p.y - 4 * p.scale],
          [p.x + w * 0.5, p.y - 4 * p.scale],
          [p.x + w * 0.58, p.y + 11 * p.scale],
          [p.x - w * 0.58, p.y + 11 * p.scale],
        ],
        kind === 'gap' ? '#937649' : '#927a51',
      );
      this.poly(
        [
          [p.x - w * 0.42, p.y - 1 * p.scale],
          [p.x + w * 0.42, p.y - 1 * p.scale],
          [p.x + w * 0.48, p.y + 8 * p.scale],
          [p.x - w * 0.48, p.y + 8 * p.scale],
        ],
        kind === 'gap' ? '#3f483b' : '#7c9e9d',
      );
      if (kind === 'puddle')
        this.path(
          [
            [p.x - w * 0.2, p.y + 3 * p.scale],
            [p.x + w * 0.3, p.y + 3 * p.scale],
          ],
          p.scale,
          '#c9dad0',
        );
      return;
    }
    c.save();
    c.translate(p.x, p.y);
    const s = p.scale * 1.6;
    c.scale(s, s);
    const length = w / s;
    this.shadow(0, 2, length + 6, 7);
    if (kind === 'ram' || kind === 'herd') {
      this.goat(time * 5);
      if (kind === 'ram')
        this.path(
          [
            [14, -28],
            [9, -33],
            [7, -27],
            [13, -25],
          ],
          2,
          '#766145',
        );
      if (kind === 'herd') {
        c.translate(12, -5);
        this.goat(time * 5 + 2);
      }
    } else if (kind === 'boulder') {
      this.rock(-12, -23, 26, 25);
    } else if (kind === 'swing') {
      this.path(
        [
          [-12, -45],
          [-12, -13],
          [12, -13],
          [12, -45],
        ],
        2,
        '#8b7350',
      );
      this.rect(-18, -17, 36, 12, '#a07b4d');
    } else if (kind === 'gust') {
      c.globalAlpha = 0.5;
      for (let j = 0; j < 8; j++)
        this.rect(Math.sin(time * 4 + j) * 15, -8 - j * 4, 8, 5, '#c8b38a');
    } else if (kind === 'log') {
      this.rect(-length / 2, -12, length, 12, '#795437');
      this.rect(-length / 2, -12, length, 4, '#b68850');
      this.rect(-length / 2 + 4, -5, length - 8, 2, '#a06b3d');
      for (const x of [-length / 2, length / 2 - 5]) {
        this.rect(x, -11, 5, 11, '#d5b07a');
        this.rect(x + 2, -7, 2, 5, '#946c3e');
      }
      this.path(
        [
          [-7, -11],
          [-12, -20],
          [-8, -22],
        ],
        3,
        '#89613d',
      );
    } else if (kind === 'jars') {
      this.jar(-length * 0.24, 0, 1);
      this.jar(length * 0.2, -2, 0.8);
      this.poly(
        [
          [-3, 1],
          [3, -5],
          [9, 1],
        ],
        '#d4a16c',
      );
    } else if (kind === 'barrier') {
      // A fallen bundle of reeds tied with plant-fibre cord.
      for (let y = -17; y < -1; y += 3) {
        this.path(
          [
            [-length / 2, y],
            [length / 2, y + Math.sin(y) * 2],
          ],
          3,
          y % 2 ? '#b99c58' : '#cfb774',
        );
      }
      for (const x of [-length * 0.28, length * 0.28]) {
        this.path(
          [
            [x, -18],
            [x + 2, -2],
          ],
          2,
          '#7d6743',
        );
        this.path(
          [
            [x - 3, -8],
            [x + 5, -10],
          ],
          1,
          '#e1ce96',
        );
      }
    } else if (kind === 'cart') {
      for (const x of [-length * 0.35, length * 0.35]) {
        c.strokeStyle = '#86613b';
        c.fillStyle = '#b38c54';
        c.lineWidth = 4;
        c.beginPath();
        c.ellipse(x, -8, 8, 11, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        this.path(
          [
            [x, -17],
            [x, 1],
          ],
          2,
          '#795a37',
        );
        this.path(
          [
            [x - 6, -8],
            [x + 6, -8],
          ],
          2,
          '#b09b6b',
        );
      }
      this.rect(-length / 2, -32, length, 22, '#987144');
      this.rect(-length / 2, -32, length, 4, '#d1ab70');
      for (let y = -26; y < -12; y += 6) this.rect(-length / 2, y, length, 1, '#634d35');
      this.jar(-6, -32, 0.8);
      this.rect(4, -42, 12, 10, '#c8b58b');
      this.path(
        [
          [-length * 0.35, -11],
          [-length * 0.55, 13],
        ],
        3,
        '#8e6e44',
      );
    } else {
      this.rock(-length * 0.36, -12, length * 0.55, 17);
      this.rock(length * 0.15, -7, length * 0.25, 11);
    }
    c.restore();
  }
  human(phase, color, running = true, cheer = false, variant = 0) {
    const c = this.c;
    const stride = running ? Math.sin(phase) : 0,
      bob = running ? Math.abs(Math.sin(phase)) * 1.8 : Math.sin(phase) * 0.5;
    const skin = variant > 0.5 ? '#b8885c' : '#c69b6c';
    const limb = (points, width, col) => this.path(points, width, col);
    c.save();
    c.translate(0, -bob);
    // Bent legs and counter-swinging arms form a full running cycle.
    for (const side of [-1, 1]) {
      const swing = stride * side;
      const kneeX = side * 4 + swing * 2.8,
        kneeY = -11 - Math.max(0, -swing) * 4;
      const footX = side * 4 - swing * 3.5,
        footY = running ? -Math.max(0, swing) * 9 : 0;
      limb(
        [
          [side * 3, -20],
          [kneeX, kneeY],
          [footX, footY],
        ],
        4.5,
        '#786a50',
      );
      limb(
        [
          [kneeX, kneeY],
          [footX, footY],
        ],
        3.5,
        skin,
      );
      limb(
        [
          [footX - 2, footY],
          [footX + 3, footY],
        ],
        3,
        '#594c39',
      );
    }
    this.poly(
      [
        [-8, -34],
        [7, -34],
        [10, -19],
        [5, -16],
        [-8, -18],
      ],
      '#d7c69b',
    );
    this.poly(
      [
        [-8, -34],
        [-3, -32],
        [-2, -18],
        [-8, -18],
      ],
      '#b0a17d',
    );
    this.path(
      [
        [-3, -31],
        [-1, -19],
      ],
      1,
      '#f2e2bb',
    );
    for (const side of [-1, 1]) {
      const swing = -stride * side;
      const elbowY = cheer ? -42 - Math.sin(phase + side) * 4 : -25 + swing * 5;
      const handY = cheer ? -51 - Math.sin(phase + side) * 4 : -25 - swing * 7;
      limb(
        [
          [side * 7, -32],
          [side * 11, elbowY],
          [side * 8, handY],
        ],
        4,
        skin,
      );
      limb(
        [
          [side * 7, -32],
          [side * 9, -29],
        ],
        5,
        '#d7c69b',
      );
    }
    this.poly(
      [
        [-7, -33],
        [7, -33],
        [7, -29],
        [-6, -29],
      ],
      color,
    );
    this.poly(
      [
        [3, -30],
        [6, -30],
        [8 + Math.sin(phase) * 2, -18],
        [4, -20],
      ],
      color,
    );
    this.rect(-4, -44, 9, 11, skin);
    this.poly(
      [
        [-5, -45],
        [4, -46],
        [6, -42],
        [4, -38],
        [-5, -39],
      ],
      '#554b39',
    );
    this.path(
      [
        [-5, -43],
        [5, -43],
      ],
      2,
      '#d9c69c',
    );
    this.path(
      [
        [4, -43],
        [8 + Math.sin(phase) * 2, -38],
      ],
      2,
      '#d9c69c',
    );
    c.restore();
  }
  runner(player, z, distance, clock, time, selfId, dt) {
    let lane = this.positions.get(player.id) ?? player.lane;
    lane += (player.lane - lane) * Math.min(1, dt * 25);
    this.positions.set(player.id, lane);
    const p = this.project(z, lane, distance),
      c = this.c,
      isSelf = player.id === selfId;
    // A small offset separates runners sharing a lane without changing collision positions.
    const slot = Array.from(this.positions.keys()).indexOf(player.id) % 3;
    p.x += (slot - 1) * (this.width < this.height ? 17 : 28) * p.scale;
    const s = p.scale * (this.width < this.height ? 1.4 : 1.75);
    const jump = jumpHeight(player, clock) * 38 * s;
    c.save();
    c.globalAlpha = player.connected === false ? 0.45 : 1;
    c.fillStyle = '#584c3433';
    c.beginPath();
    c.ellipse(p.x, p.y + 2, 12 * s, 4 * s, 0, 0, Math.PI * 2);
    c.fill();
    if (!this.reduced && !jump && player.speed > 0) {
      for (let i = 0; i < 5; i++) {
        const age = (time * 3 + i * 0.21) % 1;
        c.fillStyle =
          '#ead4a3' +
          Math.round((1 - age) * 100)
            .toString(16)
            .padStart(2, '0');
        c.beginPath();
        c.ellipse(
          p.x + (noise(i) * 2 - 1) * 12 * s,
          p.y + age * 12 * s,
          2 * s + age * 3 * s,
          s + age * 2 * s,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
    c.translate(p.x, p.y - jump);
    c.rotate((player.targetLane - player.lane) * 0.08);
    c.scale(s, s);
    const phase = this.reduced ? 0 : time * (player.speed > 10 ? 12 : 7);
    this.human(
      jump ? Math.PI * 0.6 : phase,
      player.color,
      player.speed > 0,
      false,
      noise(player.name?.length || 4),
    );
    if (player.stumbleUntil > clock)
      for (let i = 0; i < 3; i++)
        this.rect(-9 + i * 8, -53 + Math.sin(time * 9 + i) * 2, 3, 2, '#ffe39a');
    if (isSelf)
      this.poly(
        [
          [-4, -58],
          [4, -58],
          [0, -53],
        ],
        '#fff4c4',
      );
    c.restore();
    if (player.name) {
      c.font =
        (isSelf ? 'bold ' : '') + Math.max(11, Math.round(12 * p.scale + 2)) + 'px monospace';
      c.textAlign = 'center';
      const labelY = p.y - jump - (63 + slot * 12) * s;
      c.lineWidth = 3;
      c.strokeStyle = '#34413999';
      c.strokeText(player.name, p.x, labelY);
      c.fillStyle = isSelf ? '#fff0be' : '#f3e6c8';
      c.fillText(player.name, p.x, labelY);
    }
  }
  finish(z, distance, time) {
    const c = this.c,
      p = this.project(z, CENTER_LANE, distance);
    if (z < -20) return;
    // A rough stone threshold marks arrival at the camp.
    for (let j = 0; j < 24; j++) {
      const t = this.project(z + noise(j) * 2, CENTER_LANE, distance);
      const x = t.x + (j / 23 - 0.5) * t.width;
      c.save();
      c.translate(x, t.y);
      c.scale(t.scale, t.scale);
      this.rock(-8, -2, 13 + noise(j + 4) * 5, 4);
      c.restore();
    }
    for (const side of [-1, 1]) {
      const x = p.x + side * p.width * 0.51;
      this.path(
        [
          [x, p.y],
          [x + side * 3 * p.scale, p.y - 93 * p.scale],
        ],
        6 * p.scale,
        '#80623f',
      );
      c.save();
      c.translate(x, p.y);
      c.scale(p.scale * 1.4, p.scale * 1.4);
      for (let k = 0; k < 4; k++) this.rock(-11 + (k % 2) * 3, -k * 7, 20 - k * 2, 8);
      c.restore();
      for (let j = 0; j < 5; j++) {
        c.save();
        c.translate(p.x + side * p.width * (0.57 + j * 0.045), p.y + j * 3 * p.scale);
        c.scale(p.scale * 1.3, p.scale * 1.3);
        this.human(time * 4 + j, LINEN[j], false, true, j / 5);
        c.restore();
      }
    }
    const top = p.y - 91 * p.scale;
    this.path(
      [
        [p.x - p.width * 0.52, top],
        [p.x + p.width * 0.52, top + 2 * p.scale],
      ],
      7 * p.scale,
      '#947347',
    );
    // Undyed woven cloth hangs from the timber lintel; no race signage.
    for (const side of [-1, 1]) {
      const x = p.x + side * p.width * 0.39;
      const sway = Math.sin(time * 2 + side) * 3 * p.scale;
      this.poly(
        [
          [x - 12 * p.scale, top],
          [x + 12 * p.scale, top],
          [x + 14 * p.scale + sway, top + 42 * p.scale],
          [x - 10 * p.scale + sway, top + 45 * p.scale],
        ],
        '#d9c69d',
      );
      for (let k = 0; k < 4; k++)
        this.path(
          [
            [x - 9 * p.scale, top + (9 + k * 7) * p.scale],
            [x + 10 * p.scale, top + (9 + k * 7) * p.scale],
          ],
          p.scale,
          '#aa8d61',
        );
    }
    for (let j = 0; j < 5; j++) {
      const t = this.project(z + 30 + j * 12, CENTER_LANE, distance);
      c.save();
      c.translate(t.x + (j % 2 ? 1 : -1) * t.width * 0.7, t.y);
      c.scale(t.scale * 1.8, t.scale * 1.8);
      this.tent({ x: -25, y: -8, w: 50, h: 15 }, time);
      c.restore();
    }
  }
}
