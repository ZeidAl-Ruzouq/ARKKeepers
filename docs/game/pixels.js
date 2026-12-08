const P = {
  sand: '#b9a274',
  light: '#d4bc88',
  road: '#c8b184',
  edge: '#8c805d',
  ink: '#353d32',
  leaf: '#697853',
  leafLight: '#889160',
  bark: '#6d6045',
  gold: '#d4ae53',
  shine: '#f2d78c',
  blue: '#526e80',
  linen: '#d5c5a0',
  stone: '#858973',
  stoneLight: '#a4a48a',
};
export class PixelWorld {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.camera = { x: 100, y: 180 };
    this.width = 768;
    this.height = 432;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
  }
  resize() {
    this.height = 432;
    this.width = Math.round((432 * innerWidth) / innerHeight);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.c.imageSmoothingEnabled = false;
  }
  rect(x, y, w, h, col) {
    this.c.fillStyle = col;
    this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  poly(points, col) {
    this.c.fillStyle = col;
    this.c.beginPath();
    points.forEach(([x, y], i) =>
      i ? this.c.lineTo(Math.round(x), Math.round(y)) : this.c.moveTo(Math.round(x), Math.round(y)),
    );
    this.c.closePath();
    this.c.fill();
  }
  shadow(x, y, w = 20, h = 7) {
    this.rect(x - w / 2, y - h / 2, w, h, '#3a443244');
    this.rect(x - w / 2 + 3, y - h / 2 - 2, w - 6, h + 4, '#3a443222');
  }
  path(points, w = 46, col = P.road) {
    this.c.strokeStyle = col;
    this.c.lineWidth = w;
    this.c.lineJoin = 'round';
    this.c.lineCap = 'round';
    this.c.beginPath();
    points.forEach(([x, y], i) => (i ? this.c.lineTo(x, y) : this.c.moveTo(x, y)));
    this.c.stroke();
  }
  bush(x, y, s = 1) {
    this.rect(x - 8 * s, y - 4 * s, 15 * s, 7 * s, P.leaf);
    this.rect(x - 5 * s, y - 7 * s, 8 * s, 13 * s, P.leaf);
    this.rect(x - 6 * s, y - 5 * s, 4 * s, 3 * s, P.leafLight);
    this.rect(x + 3 * s, y, 5 * s, 3 * s, '#566b4d');
  }
  rock(x, y, w, h) {
    this.shadow(x + 6, y + h, w + 10, 9);
    this.poly(
      [
        [x, y + h],
        [x - 5, y + h * 0.4],
        [x + 6, y],
        [x + w * 0.6, y - 7],
        [x + w, y + h * 0.3],
        [x + w, y + h],
      ],
      '#7d8069',
    );
    this.poly(
      [
        [x + 6, y],
        [x + w * 0.6, y - 7],
        [x + w - 4, y + h * 0.25],
        [x + 10, y + h * 0.4],
      ],
      '#9a9678',
    );
    this.poly(
      [
        [x + 10, y + h * 0.4],
        [x + w - 4, y + h * 0.25],
        [x + w, y + h],
        [x + 13, y + h],
      ],
      '#89876c',
    );
    this.rect(x + 8, y + 8, 9, 2, '#b3a781');
  }
  tent(r, t) {
    let { x, y, w, h } = r;
    this.shadow(x + w * 0.55, y + h, w + 28, 15);
    this.poly(
      [
        [x - 8, y + h],
        [x + w * 0.48, y - 40],
        [x + w + 8, y + h],
      ],
      '#9b8058',
    );
    this.poly(
      [
        [x - 8, y + h],
        [x + w * 0.48, y - 40],
        [x + w * 0.48, y + h],
      ],
      '#c5ad7d',
    );
    this.poly(
      [
        [x + w * 0.48, y - 40],
        [x + w + 8, y + h],
        [x + w * 0.65, y + h],
      ],
      '#9c815a',
    );
    this.poly(
      [
        [x + w * 0.32, y + h],
        [x + w * 0.48, y + 4],
        [x + w * 0.65, y + h],
      ],
      '#4a4a38',
    );
    this.rect(x + w * 0.48 - 1, y - 48, 2, h + 52, '#675a41');
    for (let i = 0; i < 4; i++) {
      let xx = x + 8 + i * w * 0.12;
      this.path(
        [
          [xx, y + h - 2],
          [x + w * 0.48, y - 35],
        ],
        1,
        '#e5cfa555',
      );
    }
    this.path(
      [
        [x - 8, y + h],
        [x - 23, y + h + 10],
      ],
      1,
      '#665f47',
    );
    this.path(
      [
        [x + w + 8, y + h],
        [x + w + 23, y + h + 10],
      ],
      1,
      '#665f47',
    );
    this.rect(x - 25, y + h + 6, 3, 7, '#675a41');
    this.rect(x + w + 21, y + h + 6, 3, 7, '#675a41');
  }
  person(x, y, dir = 0, walk = 0, robe = '#e0d1a3', head = '#ba8e60', special = false) {
    x = Math.round(x);
    y = Math.round(y);
    let step = walk ? Math.round(Math.sin(walk) * 2) : 0;
    this.shadow(x, y + 2, 14, 5);
    this.rect(x - 5, y - 8, 4, 9 + step, '#5e5741');
    this.rect(x + 2, y - 8, 4, 9 - step, '#5e5741');
    this.rect(x - 6, y - 22, 13, 15, robe);
    this.rect(x - 7, y - 19, 3, 10, head);
    this.rect(x + 6, y - 19, 3, 10, head);
    this.rect(x - 4, y - 31, 9, 11, head);
    this.rect(x - 5, y - 32, 11, 5, special ? '#d8c394' : '#665847');
    this.rect(x - 5, y - 28, 2, 6, special ? '#d8c394' : '#665847');
    if (dir !== 3) {
      this.rect(x + (dir === 1 ? -4 : dir === 2 ? 3 : 0), y - 26, 2, 2, '#3d4036');
      this.rect(x - 3, y - 21, 7, 3, '#6e5440');
    }
    this.rect(x - 5, y - 11, 11, 2, '#938459');
    if (special) {
      this.rect(x - 1, y - 23, 4, 13, '#bdaa78');
      this.rect(x - 5, y - 33, 11, 2, '#f1e1b1');
    }
  }
  ark(x, y, covered = 0, scale = 1) {
    this.c.save();
    this.c.translate(Math.round(x), Math.round(y));
    this.c.scale(scale, scale);
    this.shadow(1, 2, 39, 10);
    this.rect(-22, -8, 44, 3, '#846c38');
    this.rect(-22, -9, 44, 1, '#e9ce7e');
    if (covered) {
      let col = ['#a48d70', '#806d4e', '#526d87'][Math.min(covered - 1, 2)];
      this.rect(-15, -24, 30, 24, col);
      this.rect(-12, -28, 24, 6, col);
      this.rect(-9, -31, 18, 4, col);
      for (let i = -10; i < 14; i += 6) this.rect(i, -23, 2, 21, '#ffffff13');
      this.rect(-15, -2, 30, 2, '#263d4633');
    } else {
      this.rect(-15, -17, 30, 18, '#a5873e');
      this.rect(-14, -17, 28, 15, P.gold);
      this.rect(-10, -13, 20, 8, '#bf9945');
      this.rect(-11, -14, 22, 1, P.shine);
      this.rect(-17, -20, 34, 4, P.shine);
      this.rect(-16, -17, 32, 2, '#b39144');
      for (let s of [-1, 1]) {
        this.rect(s * 11 - 2, -27, 5, 8, P.gold);
        this.rect(s * 10 - 2, -31, 4, 5, P.shine);
        this.poly(
          [
            [s * 12, -26],
            [s * 2, -37],
            [s * 0, -28],
          ],
          '#e2bd64',
        );
        this.rect(s * 9 - 1, -30, 2, 1, '#7c6d3d');
      }
      this.rect(-17, 0, 34, 2, '#dfbd63');
      this.rect(-12, -7, 3, 5, '#826a32');
      this.rect(10, -7, 3, 5, '#826a32');
    }
    this.c.restore();
  }
}
