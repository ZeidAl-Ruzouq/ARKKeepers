export const ENDINGS = {
  israelites: {
    label: 'DAWN AT CAMP',
    sky: ['#163e49', '#9db8a0', '#f1cd89'],
    dune: '#8a9476',
    front: '#5c7467',
    cloth: '#78c8d8',
    trim: '#f6e8bb',
    glow: '#ffe6a4',
    floor: [0.14, 0.23, 0.22],
    hebrew: 'שבנו אל המחנה. הארון נשאר כאן.',
    english: 'Back at camp. The Ark stays here.',
  },
  amalekites: {
    label: 'THE CHASE IS WON',
    sky: ['#321e36', '#ae6451', '#e9a15e'],
    dune: '#9d624c',
    front: '#694334',
    cloth: '#b34b45',
    trim: '#e9ba74',
    glow: '#ffc789',
    floor: [0.24, 0.14, 0.12],
    hebrew: 'המרדף הוכרע. הארון במחנה.',
    english: 'The pursuit is won. The Ark remains in camp.',
  },
  tie: {
    label: 'ONE TRAIL · TWO TEAMS',
    sky: ['#242e4b', '#707d91', '#c9baa0'],
    dune: '#707f7c',
    front: '#42545a',
    cloth: '#a2b4c0',
    trim: '#e5d5ad',
    glow: '#f0dbb2',
    floor: [0.13, 0.18, 0.23],
    hebrew: 'שני הצדדים שבו אל המחנה.',
    english: 'Both sides return to camp.',
  },
};
export function endingFor(winners = []) {
  return winners.length === 1 && ENDINGS[winners[0]] ? winners[0] : 'tie';
}
export class CampEnding {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.setTheme('tie');
  }
  setTheme(key) {
    this.key = key;
    this.theme = ENDINGS[key] || ENDINGS.tie;
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(),
      d = Math.min(devicePixelRatio || 1, 1.5);
    this.width = r.width;
    this.height = r.height;
    this.canvas.width = Math.round(r.width * d);
    this.canvas.height = Math.round(r.height * d);
    this.c.setTransform(d, 0, 0, d, 0, 0);
  }
  tent(x, y, size, color) {
    const c = this.c;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - size, y);
    c.lineTo(x, y - size * 0.63);
    c.lineTo(x + size, y);
    c.closePath();
    c.fill();
    c.fillStyle = '#302e2d66';
    c.beginPath();
    c.moveTo(x, y - size * 0.63);
    c.lineTo(x + size * 0.27, y);
    c.lineTo(x - size * 0.12, y);
    c.closePath();
    c.fill();
    c.strokeStyle = this.theme.trim + '55';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y - size * 0.65);
    c.lineTo(x - size * 1.2, y + size * 0.05);
    c.moveTo(x, y - size * 0.65);
    c.lineTo(x + size * 1.2, y + size * 0.05);
    c.stroke();
  }
  banner(x, y, size, t, color) {
    const c = this.c,
      sway = this.reduced ? 0 : Math.sin(t * 1.8 + x) * size * 0.055;
    c.strokeStyle = '#654f37';
    c.lineWidth = Math.max(2, size * 0.025);
    c.beginPath();
    c.moveTo(x, y + size * 1.5);
    c.lineTo(x, y - size);
    c.stroke();
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - size * 0.34, y - size);
    c.quadraticCurveTo(x + sway, y - size * 0.92, x + size * 0.34, y - size);
    c.lineTo(x + size * 0.34 + sway, y + size * 0.15);
    c.lineTo(x + sway, y + size * 0.42);
    c.lineTo(x - size * 0.34 + sway, y + size * 0.15);
    c.closePath();
    c.fill();
    c.strokeStyle = this.theme.trim;
    c.lineWidth = size * 0.025;
    c.beginPath();
    c.moveTo(x - size * 0.3, y - size * 0.82);
    c.lineTo(x + size * 0.3, y - size * 0.82);
    c.moveTo(x - size * 0.3 + sway, y + size * 0.05);
    c.lineTo(x + size * 0.3 + sway, y + size * 0.05);
    c.stroke();
    c.save();
    c.translate(x + sway * 0.6, y - size * 0.28);
    c.strokeStyle = this.theme.trim;
    c.lineWidth = size * 0.035;
    if (this.key === 'amalekites') {
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(-size * 0.18, (i - 1) * size * 0.14);
        c.lineTo(0, (i - 1) * size * 0.14 - size * 0.1);
        c.lineTo(size * 0.18, (i - 1) * size * 0.14);
        c.stroke();
      }
    } else {
      c.beginPath();
      c.moveTo(0, size * 0.24);
      c.lineTo(0, -size * 0.24);
      for (let i = 0; i < 3; i++) {
        c.moveTo(0, -size * 0.12 + i * size * 0.1);
        c.lineTo(-size * 0.15, -size * 0.25 + i * size * 0.1);
        c.moveTo(0, -size * 0.12 + i * size * 0.1);
        c.lineTo(size * 0.15, -size * 0.25 + i * size * 0.1);
      }
      c.stroke();
    }
    c.restore();
  }
  render(time) {
    if (!this.c) return;
    const r = this.canvas.getBoundingClientRect();
    if (r.width !== this.width || r.height !== this.height) this.resize();
    const c = this.c,
      w = this.width,
      h = this.height,
      p = this.theme,
      t = this.reduced ? 0 : time;
    const sky = c.createLinearGradient(0, 0, 0, h);
    p.sky.forEach((color, i) => sky.addColorStop(i / 2, color));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const sunX = w * (this.key === 'amalekites' ? 0.73 : 0.5),
      sunY = h * 0.36,
      sunSize = Math.min(w, h) * 0.12;
    const halo = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunSize * 3);
    halo.addColorStop(0, p.glow + '66');
    halo.addColorStop(1, p.glow + '00');
    c.fillStyle = halo;
    c.fillRect(0, 0, w, h);
    c.fillStyle = p.glow;
    c.globalAlpha = 0.75;
    c.beginPath();
    c.arc(sunX, sunY, sunSize * 0.55, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    if (this.key === 'israelites') {
      c.fillStyle = '#ffe1a712';
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        c.moveTo(sunX, sunY);
        c.lineTo(w * (i / 6) - w * 0.1, h);
        c.lineTo(w * (i / 6) + w * 0.03, h);
        c.fill();
      }
    }
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = layer === 0 ? p.dune : layer === 1 ? p.front : p.front + 'dd';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w + 20; x += 20) {
        const y =
          h * (0.57 + layer * 0.16) +
          Math.sin((x / w) * 6 + layer * 2) * h * 0.035 +
          (this.key === 'amalekites' ? Math.sin((x / w) * 17) * h * 0.015 : 0);
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    }
    for (const side of [-1, 1]) {
      const x = w * (side < 0 ? 0.13 : 0.87),
        y = h * 0.76,
        scale = Math.min(w * 0.14, h * 0.18);
      for (let j = 0; j < 3; j++)
        this.tent(
          x + side * j * scale * 0.45,
          y - j * scale * 0.18,
          scale * (0.65 - j * 0.12),
          j % 2 ? p.front : p.dune,
        );
      this.banner(
        x,
        h * 0.55,
        Math.min(w * 0.11, h * 0.16),
        t,
        this.key === 'tie' ? (side < 0 ? '#78c8d8' : '#b34b45') : p.cloth,
      );
      for (let j = 0; j < 4; j++) {
        const px = x + (j - 1.5) * scale * 0.25,
          py = h * 0.88 + Math.sin(j) * scale * 0.04,
          s = scale * 0.13;
        c.fillStyle = '#292c2a';
        c.beginPath();
        c.arc(px, py - s * 2.1, s * 0.35, 0, Math.PI * 2);
        c.fill();
        c.fillRect(px - s * 0.3, py - s * 1.7, s * 0.6, s * 1.2);
        c.strokeStyle = p.trim;
        c.lineWidth = s * 0.12;
        c.beginPath();
        c.moveTo(px - s * 0.35, py - s * 1.5);
        c.lineTo(px - s * 0.8, py - s * (2 + Math.sin(t * 3 + j) * 0.15));
        c.moveTo(px + s * 0.35, py - s * 1.5);
        c.lineTo(px + s * 0.8, py - s * 2);
        c.stroke();
      }
      if (this.key === 'amalekites') {
        const fx = x + side * scale * 0.8,
          fy = h * 0.9;
        c.fillStyle = '#58402e';
        c.fillRect(fx - 2, fy - scale * 0.4, 4, scale * 0.4);
        c.fillStyle = '#ffc778';
        c.beginPath();
        c.ellipse(
          fx,
          fy - scale * 0.46,
          scale * 0.06,
          scale * (0.1 + Math.sin(t * 9) * 0.01),
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
    for (let i = 0; i < 45; i++) {
      const x = (i * 137.51 + t * (this.key === 'amalekites' ? 12 : 3)) % Math.max(w, 1),
        y = h - ((i * 61 + t * (8 + (i % 4))) % Math.max(h, 1));
      c.globalAlpha = 0.18 + 0.35 * (0.5 + 0.5 * Math.sin(i + t));
      c.fillStyle = p.glow;
      c.beginPath();
      c.arc(x, y, 1 + (i % 2) * 0.6, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    const shade = c.createLinearGradient(0, 0, 0, h * 0.42);
    shade.addColorStop(0, '#101d2eaa');
    shade.addColorStop(1, '#101d2e00');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h * 0.42);
  }
}
