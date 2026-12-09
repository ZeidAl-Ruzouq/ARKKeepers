import * as T from '../vendor/three/three.module.js';
import { buildCourse, buildPickups, FINISH_DISTANCE, jumpHeight, TEAMS } from './match.js?v=4';
import { RunWorld as FlatWorld } from './flat-world.js?v=4';
const noise = (n) => {
  const v = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return v - Math.floor(v);
};
const TRACK = 2.35,
  UNIT = 3,
  VIEW = 285;
const PALETTE = {
  sand: 0xc9a776,
  light: 0xe4c595,
  rock: 0xb48a5e,
  rockLight: 0xc9a277,
  wood: 0x795435,
  woodLight: 0xb08854,
  cloth: 0xe6d6af,
  leaf: 0x70854c,
  gold: 0xe5b94f,
};
export class RunWorld {
  constructor(canvas) {
    try {
      this.renderer = new T.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return new FlatWorld(canvas);
    }
    this.canvas = canvas;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0xc7d2ce);
    this.scene.fog = new T.Fog(0xc7d2ce, 35, 113);
    this.camera = new T.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 220);
    this.camera.position.set(0, 6.3, 12.8);
    this.camera.lookAt(0, 1, -22);
    this.scene.add(new T.HemisphereLight(0xd8edff, 0x96704c, 1.6));
    this.sun = new T.DirectionalLight(0xffdfad, 2.5);
    this.sun.position.set(-18, 30, 12);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, {
      left: -22,
      right: 22,
      top: 28,
      bottom: -24,
      near: 1,
      far: 95,
    });
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.035;
    this.sun.target.position.set(0, 0, -18);
    this.scene.add(this.sun, this.sun.target);
    this.materials = new Map();
    this.geometries = new Map();
    this.runners = new Map();
    this.obstacles = [];
    this.pickupMeshes = [];
    this.scenery = [];
    this.bursts = [];
    this.projectiles = [];
    this.seed = null;
    this.round = -1;
    this.distance = null;
    this.lastEvent = 0;
    this.previewDistance = 0;
    this.buildTerrain();
    this.buildScenery();
    this.gate = this.makeGate();
    this.scene.add(this.gate);
    this.resize();
  }
  mat(color, options = {}) {
    const key = String(color) + JSON.stringify(options);
    if (!this.materials.has(key))
      this.materials.set(key, new T.MeshStandardMaterial({ color, roughness: 0.88, ...options }));
    return this.materials.get(key);
  }
  mesh(parent, geometry, color, x = 0, y = 0, z = 0, options = {}) {
    const m = new T.Mesh(geometry, this.mat(color, options));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  geometry(type, args) {
    const key = type + args.join(',');
    if (!this.geometries.has(key)) this.geometries.set(key, new T[type](...args));
    return this.geometries.get(key);
  }
  box(parent, color, w, h, d, x = 0, y = 0, z = 0) {
    return this.mesh(parent, this.geometry('BoxGeometry', [w, h, d]), color, x, y, z);
  }
  cyl(parent, color, rt, rb, h, x = 0, y = 0, z = 0, sides = 8) {
    return this.mesh(parent, this.geometry('CylinderGeometry', [rt, rb, h, sides]), color, x, y, z);
  }
  sphere(parent, color, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const m = this.mesh(parent, this.geometry('SphereGeometry', [r, 12, 9]), color, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  }
  rock(parent, x, y, z, s = 1) {
    const m = this.mesh(
      parent,
      this.geometry('DodecahedronGeometry', [1, 0]),
      PALETTE.rock,
      x,
      y,
      z,
    );
    m.scale.set(s, s * 0.68, s * 0.8);
    m.rotation.set(noise(x) * 0.5, noise(z) * 5, 0.12);
    return m;
  }
  buildTerrain() {
    this.box(this.scene, PALETTE.sand, 230, 0.3, 230, 0, -0.2, -60);
    const route = this.box(this.scene, 0xdcb985, 12, 0.035, 180, 0, -0.025, -60);
    route.receiveShadow = true;
    for (let lane = -2; lane <= 2; lane++) {
      this.box(this.scene, 0xe0bf8b, 1.18, 0.018, 180, lane * TRACK, -0.002, -60);
      this.box(this.scene, 0xc8a675, 0.035, 0.022, 180, lane * TRACK - 0.69, 0.005, -60);
      this.box(this.scene, 0xc8a675, 0.035, 0.022, 180, lane * TRACK + 0.69, 0.005, -60);
    }
    // Faceted limestone cliffs and distant mountain silhouettes.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const x = side * (15 + noise(i + side * 7) * 20),
          z = -i * 10 + 12;
        const m = this.rock(this.scene, x, 1.5, z, 5 + noise(i + 8) * 7);
        m.scale.y *= 1.7;
        if (i % 3 === 0) this.rock(this.scene, x - side * 3, 0, z + 4, 2);
      }
      for (let i = 0; i < 8; i++) {
        const m = this.mesh(
          this.scene,
          this.geometry('ConeGeometry', [12, 18, 5]),
          0xa2a691,
          side * (25 + i * 6),
          6,
          -95 - i * 5,
        );
        m.scale.z = 0.55;
      }
    }
    const sun = this.mesh(
      this.scene,
      this.geometry('SphereGeometry', [4, 18, 12]),
      0xffebbc,
      -38,
      34,
      -100,
      { emissive: 0xffdc97, emissiveIntensity: 1.5 },
    );
    sun.castShadow = false;
    // Pebbles are pooled and move along the track, rather than repeating painted bands.
    this.pebbles = [];
    for (let i = 0; i < 100; i++) {
      const stone = this.rock(
        this.scene,
        (noise(i * 3) - 0.5) * 23,
        0,
        -noise(i + 14) * 100,
        0.035 + noise(i + 25) * 0.08,
      );
      this.pebbles.push({ mesh: stone, base: noise(i + 14) * 300 });
    }
  }
  palm() {
    const g = new T.Group();
    const trunk = this.cyl(g, 0x9c7b4c, 0.13, 0.24, 4, 0, 2, 0, 7);
    trunk.rotation.z = 0.09;
    if (!this.frondGeometry) {
      const geo = new T.BufferGeometry();
      geo.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            0, 0, 0, 0.7, 0.28, 0.18, 1.5, 0.2, 0.25, 2.7, -0.4, 0, 1.5, 0.2, -0.25, 0.7, 0.28,
            -0.18,
          ],
          3,
        ),
      );
      geo.setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4]);
      geo.computeVertexNormals();
      this.frondGeometry = geo;
    }
    for (let k = 0; k < 8; k++) {
      const leaf = this.mesh(g, this.frondGeometry, k % 2 ? 0x6a834a : 0x819857, 0, 4, 0, {
        side: T.DoubleSide,
      });
      leaf.rotation.y = (k * Math.PI) / 4;
      leaf.rotation.x = k % 2 ? 0.08 : -0.1;
    }
    this.sphere(g, 0x9c7d45, 0.24, 0, 3.8, 0);
    return g;
  }
  tent() {
    const g = new T.Group();
    const roof = this.mesh(g, this.geometry('ConeGeometry', [1.8, 2.8, 4]), 0xd2b78a, 0, 1.35, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = 1.35;
    const opening = this.box(g, 0x65533c, 0.7, 1.15, 0.035, 0, 0.6, 1.3);
    this.cyl(g, PALETTE.wood, 0.055, 0.06, 3.05, 0, 1.5, 0);
    for (const side of [-1, 1]) {
      const rope = this.cyl(g, 0x99805b, 0.018, 0.018, 2.5, side * 1.42, 0.55, 1.1);
      rope.rotation.z = side * 0.88;
      this.cyl(g, PALETTE.wood, 0.04, 0.04, 0.4, side * 2.35, 0.13, 1.1);
    }
    return g;
  }
  jar(parent, x = 0, z = 0, scale = 1) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    this.cyl(g, 0xb4784a, 0.28, 0.21, 0.5, 0, 0.4, 0, 10);
    this.sphere(g, 0xc9915e, 0.34, 0, 0.3, 0, 1, 0.9, 1);
    this.cyl(g, 0xcc9d69, 0.18, 0.22, 0.16, 0, 0.72, 0, 10);
    this.cyl(g, 0x6f4930, 0.13, 0.13, 0.025, 0, 0.805, 0, 10);
    parent.add(g);
    return g;
  }
  goat() {
    const g = new T.Group();
    this.sphere(g, 0xe2d6b8, 0.5, 0, 0.65, 0, 1.1, 0.65, 0.5);
    this.sphere(g, 0xc9b992, 0.22, 0.58, 0.92, 0, 0.8, 1.1, 0.7);
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        this.cyl(g, 0x6d5c46, 0.035, 0.045, 0.48, end * 0.34, 0.25, side * 0.18);
    for (const z of [-0.11, 0.11]) {
      const horn = this.cyl(g, 0x806a46, 0.02, 0.045, 0.25, 0.56, 1.15, z);
      horn.rotation.z = 0.35;
    }
    return g;
  }
  nameLabel(name, team) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const c = canvas.getContext('2d');
    c.fillStyle = 'rgba(31,48,40,.75)';
    c.beginPath();
    c.roundRect(3, 7, 250, 50, 12);
    c.fill();
    c.font = 'bold 26px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = TEAMS[team]?.color || '#eee0be';
    c.fillText(name.slice(0, 18), 128, 33, 235);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const material = new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new T.Sprite(material);
    sprite.position.y = 2.8;
    sprite.scale.set(1.7, 0.43, 1);
    return sprite;
  }
  character(team = 'israelites', variant = 0, small = false) {
    const g = new T.Group(),
      body = new T.Group();
    g.add(body);
    const skin = [0xb57b50, 0x9a6847, 0xc7996e, 0xad7956][Math.floor(variant * 4) % 4];
    const accent = team === 'israelites' ? 0x4c9bb0 : 0xb87144,
      cloth = team === 'israelites' ? 0xe8dac0 : 0xc5ac86;
    const hips = new T.Group();
    hips.position.y = 0.94;
    body.add(hips);
    const legs = [],
      arms = [];
    for (const side of [-1, 1]) {
      const leg = new T.Group();
      leg.position.set(side * 0.14, 0, 0);
      hips.add(leg);
      this.cyl(leg, skin, 0.08, 0.075, 0.39, 0, -0.2, 0);
      const knee = new T.Group();
      knee.position.y = -0.4;
      leg.add(knee);
      this.cyl(knee, skin, 0.07, 0.055, 0.39, 0, -0.2, 0);
      const sandal = this.box(knee, 0x584533, 0.16, 0.07, 0.29, 0, -0.4, -0.045);
      this.box(knee, 0x8e6e49, 0.17, 0.045, 0.05, 0, -0.35, -0.04);
      legs.push({ hip: leg, knee, side });
    }
    const skirt = this.cyl(body, cloth, 0.29, 0.36, 0.57, 0, 0.88, 0, 10);
    this.cyl(body, 0x82694a, 0.3, 0.3, 0.07, 0, 1.13, 0, 10);
    const chest = this.cyl(body, cloth, 0.27, 0.3, 0.6, 0, 1.38, 0, 10);
    chest.scale.z = 0.62;
    this.box(body, accent, 0.15, 0.61, 0.05, 0.1, 1.4, 0.185).rotation.z = -0.3;
    this.box(body, accent, 0.4, 0.085, 0.38, 0, 1.15, 0);
    const sashTail = this.box(body, accent, 0.12, 0.45, 0.04, -0.21, 1.03, 0.23);
    sashTail.rotation.z = 0.2;
    for (const side of [-1, 1]) {
      const arm = new T.Group();
      arm.position.set(side * 0.33, 1.58, 0);
      body.add(arm);
      this.cyl(arm, cloth, 0.12, 0.1, 0.19, 0, -0.07, 0);
      this.cyl(arm, skin, 0.075, 0.065, 0.29, 0, -0.25, 0);
      const elbow = new T.Group();
      elbow.position.y = -0.4;
      arm.add(elbow);
      this.cyl(elbow, skin, 0.065, 0.05, 0.28, 0, -0.14, 0);
      this.sphere(elbow, skin, 0.067, 0, -0.31, 0);
      arms.push({ arm, elbow, side });
    }
    this.cyl(body, skin, 0.09, 0.105, 0.13, 0, 1.77, 0);
    const head = this.sphere(body, skin, 0.225, 0, 2.01, 0, 0.85, 1.15, 0.86);
    this.sphere(body, 0x493d30, 0.23, 0, 2.08, 0.035, 0.89, 0.85, 0.83);
    // Forehead, nose, and beard sit on the forward side of the head.
    this.box(body, skin, 0.29, 0.23, 0.07, 0, 1.99, -0.17);
    this.box(body, skin, 0.075, 0.1, 0.085, 0, 1.98, -0.23);
    for (const side of [-1, 1]) this.sphere(body, 0x392d25, 0.022, side * 0.073, 2.04, -0.218);
    this.sphere(body, 0x57412e, 0.12, 0, 1.86, -0.13, 1, 0.6, 0.65);
    const band = this.cyl(
      body,
      team === 'israelites' ? 0xeadcc1 : 0x8f6c4e,
      0.224,
      0.224,
      0.075,
      0,
      2.12,
      0,
      12,
    );
    const tail = this.box(
      body,
      team === 'israelites' ? 0xe8d7b6 : 0xa1815d,
      0.15,
      0.41,
      0.04,
      0.13,
      1.94,
      0.2,
    );
    tail.rotation.z = 0.13;
    const shield = this.mesh(
      g,
      this.geometry('SphereGeometry', [0.9, 20, 12]),
      0x83dbe4,
      0,
      1.1,
      0,
      { transparent: true, opacity: 0.18, metalness: 0.1, roughness: 0.22 },
    );
    shield.scale.set(0.7, 1.45, 0.7);
    shield.visible = false;
    shield.castShadow = false;
    const ring = this.mesh(
      g,
      this.geometry('TorusGeometry', [0.48, 0.035, 5, 24]),
      0xf4ca65,
      0,
      0.03,
      0,
      { emissive: 0xc38a24, emissiveIntensity: 0.65 },
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    ring.castShadow = false;
    if (small) g.scale.setScalar(0.88);
    g.userData = { body, legs, arms, sashTail, tail, shield, ring, variant, cheer: false };
    return g;
  }
  animateCharacter(g, time, speed, jump = 0, cheer = false) {
    const u = g.userData,
      phase = time * (speed > 12 ? 11 : 7) + u.variant * 5;
    const move = speed > 0 && !this.reduced;
    u.body.position.y = (move ? Math.abs(Math.sin(phase)) * 0.065 : 0) + jump;
    u.body.rotation.z = move ? Math.sin(phase) * 0.045 : 0;
    u.body.rotation.x = move ? -0.06 : 0;
    for (const leg of u.legs) {
      leg.hip.rotation.x = move ? Math.sin(phase + (leg.side * Math.PI) / 2) * 0.7 : 0;
      leg.knee.rotation.x = move
        ? Math.max(0, -Math.sin(phase + (leg.side * Math.PI) / 2)) * 1.15
        : 0.08;
      if (jump) {
        leg.hip.rotation.x = -0.65;
        leg.knee.rotation.x = 1.1;
      }
    }
    for (const arm of u.arms) {
      arm.arm.rotation.x = cheer
        ? -2.3 + Math.sin(time * 4) * 0.2
        : move
          ? -Math.sin(phase + (arm.side * Math.PI) / 2) * 0.75
          : 0;
      arm.elbow.rotation.x = cheer ? -0.3 : -0.8;
      arm.arm.rotation.z = cheer ? arm.side * 0.35 : arm.side * 0.08;
    }
    u.sashTail.rotation.x = move ? Math.sin(phase) * 0.3 : 0;
    u.tail.rotation.x = move ? Math.sin(phase * 0.7) * 0.15 : 0;
  }
  buildScenery() {
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? 1 : -1,
        group = new T.Group(),
        kind = i % 5;
      if (kind === 0) group.add(this.palm());
      else if (kind === 1) group.add(this.tent());
      else if (kind === 2) {
        group.add(this.goat());
        this.jar(group, 1, 0, 0.7);
      } else if (kind === 3) {
        this.rock(group, 0, 0.4, 0, 0.8);
        group.add(this.palm());
      } else {
        this.jar(group, -0.5, 0);
        this.jar(group, 0.4, 0.2, 0.75);
      }
      const people = [];
      if (i % 3 === 1)
        for (let j = 0; j < 1; j++) {
          const person = this.character(i % 2 ? 'amalekites' : 'israelites', noise(i + j), true);
          person.position.set(side < 0 ? j * 0.7 : -j * 0.7, 0, 0.9);
          person.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
          group.add(person);
          people.push(person);
        }
      group.position.x = side * (8 + noise(i) * 5);
      this.scene.add(group);
      this.scenery.push({ group, base: i * 15, people });
    }
  }
  makeGate() {
    const g = new T.Group();
    for (const side of [-1, 1]) {
      this.cyl(g, PALETTE.wood, 0.1, 0.13, 4, side * 6.1, 2, 0);
      for (let k = 0; k < 3; k++) this.rock(g, side * 6.1, k * 0.2, 0, 0.38);
      const cloth = this.box(g, 0xd8c39a, 0.55, 1.2, 0.045, side * 4.8, 3.35, 0);
      for (let j = 0; j < 3; j++)
        this.box(g, 0xa58a5c, 0.57, 0.035, 0.05, side * 4.8, 3 + j * 0.25, 0.03);
    }
    const top = this.cyl(g, PALETTE.woodLight, 0.09, 0.12, 12.6, 0, 4, 0);
    top.rotation.z = Math.PI / 2;
    for (let j = 0; j < 24; j++) this.rock(g, -5.9 + j * 0.51, 0.04, 0, 0.12);
    for (let j = 0; j < 5; j++) {
      const tent = this.tent();
      tent.position.set((j % 2 ? 1 : -1) * 8, 0, -4 - j * 3);
      g.add(tent);
    }
    return g;
  }
  obstacle(kind) {
    const g = new T.Group();
    if (kind === 'stones') {
      this.rock(g, -0.3, 0.34, 0, 0.55);
      this.rock(g, 0.46, 0.2, 0.1, 0.32);
    } else if (kind === 'log') {
      const log = this.cyl(g, 0x91633d, 0.25, 0.29, 1.7, 0, 0.25, 0, 10);
      log.rotation.z = Math.PI / 2;
      const branch = this.cyl(g, 0xa47a4c, 0.07, 0.1, 0.65, 0.2, 0.54, 0);
      branch.rotation.z = -0.55;
      for (const side of [-1, 1]) {
        const end = this.cyl(g, 0xd8b786, 0.205, 0.205, 0.025, side * 0.86, 0.25, 0, 10);
        end.rotation.z = Math.PI / 2;
      }
    } else if (kind === 'jars') {
      this.jar(g, -0.35, 0);
      this.jar(g, 0.45, 0.1, 0.75);
    } else if (kind === 'cart') {
      this.box(g, 0x9b7144, 1.7, 0.65, 1.15, 0, 0.85, 0);
      for (let y = 0.65; y < 1.2; y += 0.18) this.box(g, 0x725232, 1.73, 0.035, 1.18, 0, y, 0);
      for (const side of [-1, 1]) {
        const wheel = this.cyl(g, 0xb28b53, 0.35, 0.35, 0.1, side * 0.95, 0.4, 0, 10);
        wheel.rotation.z = Math.PI / 2;
        this.box(g, 0x735334, 0.13, 0.08, 1.5, side * 0.55, 0.35, 0.8);
      }
      this.jar(g, -0.3, 0, 0.8).position.y = 1.2;
    } else if (kind === 'barrier') {
      for (let j = 0; j < 7; j++) {
        const reed = this.cyl(
          g,
          0xc4ab6d,
          0.055,
          0.055,
          1.8,
          (j % 3) * 0.12 - 0.1,
          0.1 + Math.floor(j / 3) * 0.1,
          (j % 2) * 0.13,
        );
        reed.rotation.z = Math.PI / 2;
      }
      for (const x of [-0.5, 0.5])
        this.cyl(g, 0x816943, 0.2, 0.2, 0.04, x, 0.17, 0).rotation.z = Math.PI / 2;
    } else {
      const ground = this.box(
        g,
        kind === 'gap' ? 0x514638 : 0x779a98,
        1.85,
        0.055,
        1.2,
        0,
        0.014,
        0,
      );
      if (kind === 'puddle') {
        ground.material = this.mat(0x779a98, { roughness: 0.2, metalness: 0.25 });
      } else {
        this.rock(g, -0.8, 0.02, 0, 0.18);
        this.rock(g, 0.8, 0.02, 0.15, 0.14);
      }
    }
    return g;
  }
  pickup(kind) {
    const g = new T.Group();
    if (kind === 'coin') {
      const coin = this.cyl(g, 0xe6bc56, 0.22, 0.22, 0.065, 0, 0, 0, 14);
      coin.rotation.x = Math.PI / 2;
      const stamp = this.mesh(
        g,
        this.geometry('TorusGeometry', [0.14, 0.018, 4, 14]),
        0xffe29a,
        0,
        0,
        0.04,
        { metalness: 0.5, roughness: 0.35 },
      );
      this.box(g, 0xffdc87, 0.035, 0.19, 0.035, 0, 0, 0.05).rotation.z = 0.3;
    } else if (kind === 'shield') {
      const m = this.sphere(g, 0xc8954e, 0.42, 0, 0, 0, 1, 1, 0.2);
      this.sphere(g, 0xf3d08b, 0.12, 0, 0, 0.12);
    } else if (kind === 'boost') {
      this.sphere(g, 0x8a4b30, 0.23, -0.15, 0, 0, 0.7, 1, 0.7);
      this.sphere(g, 0xa96339, 0.23, 0.12, 0.07, 0, 0.7, 1, 0.7);
      this.box(g, 0x88a368, 0.12, 0.35, 0.06, 0, 0.33, 0).rotation.z = 0.5;
    } else if (kind === 'magnet') {
      this.mesh(g, this.geometry('TorusGeometry', [0.28, 0.06, 6, 20]), 0x7bc9bd, 0, 0, 0, {
        metalness: 0.4,
        roughness: 0.3,
      });
      this.sphere(g, 0xefcf8c, 0.09, 0, 0, 0.03);
    } else if (kind === 'dust') {
      const jar = this.jar(g, 0, 0, 0.7);
      jar.position.y = -0.3;
    } else {
      const cord = this.mesh(g, this.geometry('TorusGeometry', [0.28, 0.025, 4, 18]), 0xccad73);
      cord.scale.y = 1.4;
      this.sphere(g, 0x7b6042, 0.15, 0, -0.22, 0, 1, 0.7, 0.5);
    }
    const ring = this.mesh(
      g,
      this.geometry('TorusGeometry', [kind === 'coin' ? 0.29 : 0.53, 0.012, 4, 22]),
      kind === 'coin' ? 0xe8c567 : 0xa3d7ce,
    );
    ring.material = this.mat(kind === 'coin' ? 0xe8c567 : 0xa3d7ce, {
      emissive: kind === 'coin' ? 0x8c601b : 0x276f68,
      emissiveIntensity: 0.5,
    });
    return g;
  }
  clearCourse() {
    for (const item of [...this.obstacles, ...this.pickupMeshes]) {
      this.scene.remove(item.mesh);
    }
    this.obstacles = [];
    this.pickupMeshes = [];
    for (const row of buildCourse(this.seed))
      for (const lane of row.lanes) {
        const mesh = this.obstacle(row.kind);
        this.scene.add(mesh);
        this.obstacles.push({ mesh, distance: row.distance, lane });
      }
    for (const item of buildPickups(this.seed)) {
      const mesh = this.pickup(item.kind);
      this.scene.add(mesh);
      this.pickupMeshes.push({ ...item, mesh });
    }
  }
  burst(x, z, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const mesh = this.mesh(
        this.scene,
        this.geometry('OctahedronGeometry', [0.055, 0]),
        color,
        x,
        1.1,
        z,
        { emissive: color, emissiveIntensity: 0.5 },
      );
      this.bursts.push({
        mesh,
        age: 0,
        vx: (noise(i * 7 + this.lastEvent) - 0.5) * 4,
        vy: 1.5 + noise(i + 21) * 2,
        vz: (noise(i + 33) - 0.5) * 3,
      });
    }
  }
  processEvents(state, selfId) {
    for (const e of state?.events || []) {
      if (e.id <= this.lastEvent) continue;
      this.lastEvent = e.id;
      const runner = this.runners.get(e.player);
      if (!runner) continue;
      if (e.type === 'coin') this.burst(runner.position.x, runner.position.z, 0xffd966, 5);
      if (e.type === 'pickup' || e.type === 'block')
        this.burst(runner.position.x, runner.position.z, 0x9be5df, 18);
      if (e.type === 'hit' || e.type === 'slowed')
        this.burst(runner.position.x, runner.position.z, 0xc49c6f, 12);
      if (e.type === 'gadget') {
        const target = this.runners.get(e.target);
        if (target) {
          const mesh = e.kind === 'sling' ? new T.Group() : this.pickup('dust');
          if (e.kind === 'sling') this.rock(mesh, 0, 0, 0, 0.12);
          mesh.scale.setScalar(0.6);
          this.scene.add(mesh);
          this.projectiles.push({
            mesh,
            age: 0,
            from: runner.position.clone().add(new T.Vector3(0, 1.4, 0)),
            target: target.position.clone().add(new T.Vector3(0, 1, 0)),
          });
        }
      }
    }
  }
  resize() {
    if (!this.renderer) return;
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.fov = innerWidth < innerHeight ? 66 : 52;
    this.camera.position.y = innerWidth < innerHeight ? 7.4 : 6.3;
    this.camera.position.z = innerWidth < innerHeight ? 18 : 12.8;
    this.camera.lookAt(0, 1, -22);
    this.camera.updateProjectionMatrix();
  }
  drawRun(state, selfId, dt, time) {
    if (!state) this.lastEvent = 0;
    const players = state?.players || [];
    const self = players.find((p) => p.id === selfId);
    const focus =
      self?.finishTime != null
        ? players.filter((p) => p.finishTime === null).sort((a, b) => b.distance - a.distance)[0] ||
          self
        : self;
    const target = focus?.distance ?? (state ? 0 : (time * 9) % 3700);
    if (
      state?.round !== this.round ||
      this.distance === null ||
      Math.abs(target - this.distance) > 100
    ) {
      this.distance = target;
      this.round = state?.round;
      for (const runner of this.runners.values()) this.scene.remove(runner);
      this.runners.clear();
    }
    const before = this.distance;
    this.distance += (target - this.distance) * Math.min(1, dt * 22);
    const shift = (this.distance - before) / UNIT,
      clock = state?.clock ?? time;
    if ((state?.seed ?? 8675) !== this.seed) {
      this.seed = state?.seed ?? 8675;
      this.clearCourse();
    }
    for (const item of this.obstacles) {
      const relative = item.distance - this.distance;
      item.mesh.visible = relative > -12 && relative < VIEW;
      if (item.mesh.visible) item.mesh.position.set((item.lane - 2) * TRACK, 0, -relative / UNIT);
    }
    for (const item of this.pickupMeshes) {
      const relative = item.distance - this.distance;
      item.mesh.visible =
        relative > -8 &&
        relative < VIEW &&
        (self?.nextPickup == null || item.id >= self.nextPickup);
      if (item.mesh.visible) {
        item.mesh.position.set(
          (item.lane - 2) * TRACK,
          1.2 + Math.sin(time * 3 + item.id * 0.3) * 0.12,
          -relative / UNIT,
        );
        item.mesh.rotation.y = this.reduced ? 0 : time * 2 + item.id * 0.2;
        if (item.kind !== 'coin') item.mesh.rotation.z = Math.sin(time * 2 + item.id) * 0.1;
      }
    }
    this.gate.position.z = -(FINISH_DISTANCE - this.distance) / UNIT;
    this.gate.visible = this.gate.position.z < 8 && this.gate.position.z > -100;
    for (const item of this.scenery) {
      const d = (((item.base - this.distance) % 330) + 330) % 330;
      item.group.position.z = -d / UNIT + 7;
      for (const person of item.people) this.animateCharacter(person, time, 0, 0, true);
    }
    for (const item of this.pebbles) {
      const d = (((item.base - this.distance) % 300) + 300) % 300;
      item.mesh.position.z = -d / UNIT + 5;
    }
    const shown = state
      ? players
      : [
          {
            id: 'preview',
            name: '',
            team: 'israelites',
            distance: this.distance,
            lane: 2,
            targetLane: 2,
            speed: 24,
            jumpStarted: -100,
            finishTime: null,
          },
        ];
    const liveIds = new Set(shown.map((p) => p.id));
    for (const [id, runner] of this.runners)
      if (!liveIds.has(id)) {
        this.scene.remove(runner);
        this.runners.delete(id);
      }
    for (const player of shown) {
      let runner = this.runners.get(player.id);
      if (!runner || runner.userData.team !== player.team) {
        if (runner) this.scene.remove(runner);
        runner = this.character(player.team, noise(player.name?.length || 7));
        runner.userData.team = player.team;
        if (player.name) {
          runner.userData.label = this.nameLabel(player.name, player.team);
          runner.add(runner.userData.label);
        }
        this.scene.add(runner);
        this.runners.set(player.id, runner);
      }
      const z = -(player.distance - this.distance) / UNIT;
      runner.visible =
        z < 12 && z > -95 && (player.finishTime === null || player === focus || !state);
      const slot = shown.indexOf(player) % 3;
      if (runner.userData.label) runner.userData.label.position.y = 2.8 + slot * 0.5;
      const x = (player.lane - 2) * TRACK + (slot - 1) * 0.72;
      runner.position.x += (x - runner.position.x) * Math.min(1, dt * 20);
      runner.position.z = z;
      runner.rotation.z = (player.targetLane - player.lane) * -0.08;
      this.animateCharacter(runner, time, player.speed, jumpHeight(player, clock) * 1.6);
      runner.userData.shield.visible = player.shieldUntil > clock;
      runner.userData.ring.visible = player.boostUntil > clock || player.magnetUntil > clock;
      runner.userData.ring.rotation.z = time * 2;
      if (player.slowUntil > clock) runner.rotation.z += Math.sin(time * 17) * 0.045;
    }
    this.processEvents(state, selfId);
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.age += dt;
      if (p.age > 0.65) {
        this.scene.remove(p.mesh);
        this.bursts.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt + shift;
      p.vy -= 7 * dt;
      p.mesh.scale.setScalar(Math.max(0.05, 1 - p.age / 0.65));
      p.mesh.rotation.x += dt * 7;
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.from.z += shift;
      p.target.z += shift;
      const t = Math.min(1, p.age / 0.45);
      p.mesh.position.lerpVectors(p.from, p.target, t);
      p.mesh.position.y += Math.sin(t * Math.PI) * 2;
      p.mesh.rotation.z += dt * 7;
      if (t === 1) {
        this.burst(p.target.x, p.target.z, 0xc7a16b, 18);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
    if (!this.reduced && self?.boostUntil > clock)
      this.camera.fov += ((innerWidth < innerHeight ? 71 : 57) - this.camera.fov) * dt * 3;
    else {
      const fov = innerWidth < innerHeight ? 66 : 52;
      this.camera.fov += (fov - this.camera.fov) * dt * 3;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }
}
