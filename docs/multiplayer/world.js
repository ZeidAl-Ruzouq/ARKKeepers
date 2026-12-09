import * as T from '../vendor/three/three.module.js';
import {
  buildCourse,
  buildPickups,
  FINISH_DISTANCE,
  jumpHeight,
  TEAMS,
  hazardPose,
  LANE_COUNT,
  CENTER_LANE,
  obstacleWidth,
} from './match.js?v=7';
import { RunWorld as FlatWorld } from './flat-world.js?v=7';
import { buildLandscape } from './landscape.js?v=7';
import { trailAt, groundHeight } from './trail.js?v=7';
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
    this.camera.lookAt(0, 1, innerWidth < innerHeight ? -11 : -16);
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
    this.waves = [];
    this.projectiles = [];
    this.seed = null;
    this.round = -1;
    this.distance = null;
    this.lastEvent = 0;
    this.previewDistance = 0;
    this.buildTerrain();
    this.landscape = null;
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
    // A continuous mesh follows the actual course. Outer paths taper into ravines,
    // then return; this is not a flat road texture sliding under the camera.
    this.ground = this.mesh(this.scene, new T.PlaneGeometry(230, 200, 60, 140), PALETTE.sand);
    this.ground.geometry.rotateX(-Math.PI / 2);
    this.ground.position.z = -50;
    this.ground.castShadow = false;
    this.trailStrips = [];
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(140 * 6 * 3), 3));
      const mesh = this.mesh(this.scene, geometry, lane % 2 ? 0xdac08f : 0xe0c797);
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      this.trailStrips.push(mesh);
    }
    this.route = this.trailStrips[0];
    this.edgeStones = [];
    for (let i = 0; i < 56; i++) {
      const stone = this.rock(this.scene, 0, 0, 0, 0.19);
      this.edgeStones.push(stone);
    }
    // Faceted limestone cliffs and distant mountain silhouettes.
    for (const side of [-1, 1]) {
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
  updateTerrain() {
    const base = trailAt(this.seed, this.distance).height;
    const geometry = this.ground.geometry,
      positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const d = this.distance - (positions.getZ(i) - 50) * UNIT;
      const profile = trailAt(this.seed, d);
      positions.setY(
        i,
        groundHeight(this.seed, d, positions.getX(i) - profile.bend) - base - 0.045,
      );
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const pos = this.trailStrips[lane].geometry.attributes.position;
      let cursor = 0;
      for (let i = 0; i < 140; i++) {
        const verts = [];
        for (const offset of [i * 3 - 90, (i + 1) * 3 - 90]) {
          const d = this.distance + offset,
            p = trailAt(this.seed, d);
          const left = Math.max((lane - CENTER_LANE - 0.32) * TRACK, p.leftEdge);
          const right = Math.max(left, Math.min((lane - CENTER_LANE + 0.32) * TRACK, p.rightEdge));
          for (const x of [left, right])
            verts.push([x + p.bend, p.height - base + 0.015, -offset / UNIT]);
        }
        for (const v of [0, 1, 2, 1, 3, 2]) {
          pos.setXYZ(cursor++, ...verts[v]);
        }
      }
      pos.needsUpdate = true;
      this.trailStrips[lane].geometry.computeVertexNormals();
    }
    for (let i = 0; i < this.edgeStones.length; i++) {
      const d = Math.floor(this.distance / 12) * 12 + Math.floor(i / 2) * 12 - 12;
      const p = trailAt(this.seed, d),
        side = i % 2 ? 1 : -1;
      const narrowing = side < 0 ? p.left : p.right;
      const stone = this.edgeStones[i];
      stone.visible = narrowing > 0.08;
      stone.position.set(
        p.bend + (side < 0 ? p.leftEdge - 0.2 : p.rightEdge + 0.2),
        p.height - base + 0.08,
        -(d - this.distance) / UNIT,
      );
    }
    return base;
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
    ring.material = ring.material.clone();
    const trail = new T.Group();
    g.add(trail);
    for (let i = 0; i < 3; i++) {
      const streak = this.box(
        trail,
        0xffd786,
        0.045,
        0.035,
        0.85 + i * 0.18,
        (i - 1) * 0.28,
        0.035,
        0.8 + i * 0.25,
      );
      streak.material = this.mat(0xffd786, {
        emissive: 0xd8a242,
        emissiveIntensity: 1,
        transparent: true,
        opacity: 0.65,
      });
      streak.castShadow = false;
    }
    trail.visible = false;
    const dustCloud = new T.Group();
    g.add(dustCloud);
    for (let i = 0; i < 5; i++) {
      const cloud = this.sphere(
        dustCloud,
        0xbfa378,
        0.2,
        (noise(i) - 0.5) * 0.6,
        0.4 + noise(i + 9) * 0.8,
        0.2,
      );
      cloud.material = this.mat(0xbfa378, { transparent: true, opacity: 0.3 });
      cloud.castShadow = false;
    }
    dustCloud.visible = false;
    const dizzy = new T.Group();
    g.add(dizzy);
    for (let i = 0; i < 3; i++) {
      const star = this.mesh(
        dizzy,
        this.geometry('OctahedronGeometry', [0.12, 0]),
        0xffd96a,
        Math.cos((i * Math.PI * 2) / 3) * 0.46,
        2.5,
        Math.sin((i * Math.PI * 2) / 3) * 0.46,
        { emissive: 0xf7ad3b, emissiveIntensity: 1 },
      );
      star.scale.set(1, 1, 0.4);
      star.castShadow = false;
    }
    dizzy.visible = false;
    if (small) g.scale.setScalar(0.88);
    g.userData = {
      body,
      legs,
      arms,
      sashTail,
      tail,
      shield,
      ring,
      trail,
      dustCloud,
      dizzy,
      variant,
      cheer: false,
    };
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
  acacia() {
    const g = new T.Group();
    this.cyl(g, 0x795c3d, 0.13, 0.23, 2.8, 0, 1.4, 0, 7);
    for (const side of [-1, 1]) {
      const branch = this.cyl(g, 0x795c3d, 0.08, 0.12, 2, side * 0.55, 2.3, 0);
      branch.rotation.z = side * -0.7;
      const crown = this.sphere(g, 0x6d8051, 1.6, side * 0.9, 3.2, 0, 1, 0.3, 0.8);
    }
    return g;
  }
  ruin(wall = false) {
    const g = new T.Group();
    if (wall) {
      for (let j = 0; j < 7; j++)
        for (let y = 0; y < 2 + (j % 2); y++)
          this.box(g, 0xbfa782, 0.68, 0.35, 0.6, -2.1 + j * 0.7, y * 0.35 + 0.15, 0);
    } else {
      for (const side of [-1, 1]) {
        this.cyl(g, 0xc8b08a, 0.3, 0.4, 1.8 + side * 0.4, side * 1.15, 0.9, 0, 7);
        this.box(g, 0xd6c39f, 0.85, 0.22, 0.85, side * 1.15, 1.8 + side * 0.4, 0);
      }
      this.rock(g, 0.2, 0.2, 0.4, 0.5);
      this.rock(g, -0.5, 0.12, 0.7, 0.3);
    }
    return g;
  }
  buildScenery() {
    for (const item of this.scenery) this.scene.remove(item.group);
    this.scenery = [];
    this.landscape = buildLandscape(this.seed);
    for (const spec of this.landscape.entities) {
      const group = new T.Group(),
        people = [];
      if (spec.type === 'cliff') {
        const cliff = this.rock(group, 0, spec.height * 0.25, 0, spec.radius);
        cliff.scale.y = spec.height;
        cliff.rotation.x = 0;
        cliff.rotation.z = 0;
      } else if (spec.type === 'palm') group.add(this.palm());
      else if (spec.type === 'acacia') group.add(this.acacia());
      else if (spec.type === 'tent') group.add(this.tent());
      else if (spec.type === 'goat') group.add(this.goat());
      else if (spec.type === 'ruin' || spec.type === 'wall')
        group.add(this.ruin(spec.type === 'wall'));
      else if (spec.type === 'jars') {
        this.jar(group, -0.35, 0);
        this.jar(group, 0.4, 0.4, 0.7);
      } else if (spec.type === 'person') {
        const person = this.character(
          spec.variant > 0.5 ? 'israelites' : 'amalekites',
          spec.variant,
          true,
        );
        person.rotation.y = spec.x < 0 ? -Math.PI / 2 : Math.PI / 2;
        group.add(person);
        people.push(person);
      } else if (spec.type === 'pond') {
        const water = this.cyl(group, 0x648c88, 3.1, 3.1, 0.035, 0, 0, 0, 16);
        water.scale.z = 0.6;
        water.material = this.mat(0x648c88, { roughness: 0.3, metalness: 0.2 });
      } else if (spec.type === 'reeds') {
        for (let j = 0; j < 9; j++)
          this.cyl(
            group,
            0x9b9b61,
            0.025,
            0.035,
            0.7 + noise(j) * 0.7,
            (noise(j + 4) - 0.5) * 1.6,
            0.5,
            (noise(j + 12) - 0.5) * 1.3,
            5,
          );
      } else if (spec.type === 'bush') {
        for (let j = 0; j < 3; j++)
          this.sphere(group, 0x87905c, 0.45, (j - 1) * 0.4, 0.3, 0, 1, 0.7, 1);
      } else this.rock(group, 0, 0.3, 0, 0.8);
      group.position.x = spec.x;
      group.rotation.y = spec.type === 'person' ? 0 : spec.variant * 0.35;
      this.scene.add(group);
      this.scenery.push({ group, spec, people });
    }
  }
  ram() {
    const g = this.goat();
    for (const child of [...g.children])
      if (child.geometry?.type === 'CylinderGeometry' && child.position.y === 1.15) g.remove(child);
    g.scale.setScalar(1.15);
    for (const z of [-0.24, 0.24]) {
      const horn = this.mesh(
        g,
        this.geometry('TorusGeometry', [0.19, 0.065, 6, 14, Math.PI * 1.7]),
        0x8e7751,
        0.59,
        1.05,
        z,
      );
      horn.rotation.z = 0.3;
    }
    for (let i = 0; i < 6; i++)
      this.sphere(g, 0xdbcca7, 0.17, -0.35 + i * 0.13, 0.83, 0, 1, 0.7, 1.8);
    return g;
  }
  makeGate() {
    const g = new T.Group();
    for (const side of [-1, 1]) {
      this.cyl(g, PALETTE.wood, 0.1, 0.13, 4, side * ((LANE_COUNT * TRACK) / 2 + 0.3), 2, 0);
      for (let k = 0; k < 3; k++) this.rock(g, side * 6.1, k * 0.2, 0, 0.38);
      const cloth = this.box(
        g,
        0xd8c39a,
        0.55,
        1.2,
        0.045,
        side * ((LANE_COUNT * TRACK) / 2 - 1),
        3.35,
        0,
      );
      for (let j = 0; j < 3; j++)
        this.box(g, 0xa58a5c, 0.57, 0.035, 0.05, side * 4.8, 3 + j * 0.25, 0.03);
    }
    const top = this.cyl(g, PALETTE.woodLight, 0.09, 0.12, LANE_COUNT * TRACK + 0.8, 0, 4, 0);
    top.rotation.z = Math.PI / 2;
    for (let j = 0; j < LANE_COUNT * 5; j++)
      this.rock(g, (-LANE_COUNT * TRACK) / 2 + j * 0.48, 0.04, 0, 0.12);
    for (let j = 0; j < 5; j++) {
      const tent = this.tent();
      tent.position.set((j % 2 ? 1 : -1) * ((LANE_COUNT * TRACK) / 2 + 2), 0, -4 - j * 3);
      g.add(tent);
    }
    return g;
  }
  obstacle(kind, span = 1) {
    const g = new T.Group();
    if (kind === 'ram' || kind === 'herd') {
      const animals = [];
      for (let i = 0; i < (kind === 'herd' ? 3 : 1); i++) {
        const animal = kind === 'ram' ? this.ram() : this.goat();
        animal.position.set(
          kind === 'herd' ? (i - 1) * 0.5 : 0,
          0,
          kind === 'herd' ? (i - 1) * 0.6 : 0,
        );
        if (kind === 'herd') animal.scale.setScalar(0.8);
        animal.rotation.y = kind === 'ram' ? -Math.PI / 2 : 0;
        if (kind === 'ram') animal.position.x = 0;
        g.add(animal);
        animals.push(animal);
      }
      g.userData.animals = animals;
    } else if (kind === 'boulder') {
      const stone = this.rock(g, 0, 0.62, 0, 0.9);
      g.userData.rolling = stone;
    } else if (kind === 'swing') {
      const opening = Math.max(2, span) * TRACK;
      for (const side of [-1, 1])
        this.cyl(g, 0x806345, 0.12, 0.16, 4.2, (side * opening) / 2, 2.1, 0);
      const beam = this.cyl(g, 0x9c784a, 0.11, 0.14, opening + 0.4, 0, 4.2, 0);
      beam.rotation.z = Math.PI / 2;
      const pivot = new T.Group();
      pivot.position.y = 4;
      g.add(pivot);
      for (const side of [-1, 1]) this.cyl(pivot, 0xc1aa7b, 0.025, 0.025, 3.2, side * 0.4, -1.6, 0);
      const log = this.cyl(pivot, 0xa77e4e, 0.2, 0.23, 1.3, 0, -3.2, 0);
      log.rotation.z = Math.PI / 2;
      g.userData.swing = pivot;
    } else if (kind === 'gust') {
      for (let i = 0; i < 12; i++) {
        const dust = this.mesh(
          g,
          this.geometry('OctahedronGeometry', [0.28, 0]),
          0xc7af88,
          (noise(i) - 0.5) * 1.7,
          noise(i + 3) * 1.6,
          (noise(i + 9) - 0.5) * 0.8,
          { transparent: true, opacity: 0.35 },
        );
        dust.castShadow = false;
      }
    } else if (kind === 'stones') {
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
        const mesh = this.obstacle(row.kind, row.span);
        if (row.kind !== 'swing')
          mesh.scale.x = obstacleWidth(row) / obstacleWidth({ kind: row.kind });
        this.scene.add(mesh);
        this.obstacles.push({ mesh, row, distance: row.distance, lane });
      }
    for (const item of buildPickups(this.seed)) {
      const mesh = this.pickup(item.kind);
      this.scene.add(mesh);
      this.pickupMeshes.push({ ...item, mesh });
    }
  }
  burst(x, z, color, count = 12, style = 'spark', y = 1.1) {
    count = this.reduced ? Math.min(count, 6) : count;
    for (let i = 0; i < count; i++) {
      const mesh = this.mesh(
        this.scene,
        style === 'wood'
          ? this.geometry('BoxGeometry', [0.07, 0.2, 0.045])
          : this.geometry('OctahedronGeometry', [0.065, 0]),
        color,
        x,
        y,
        z,
        { emissive: color, emissiveIntensity: 0.5 },
      );
      this.bursts.push({
        mesh,
        age: 0,
        vx: (noise(i * 7 + this.lastEvent) - 0.5) * (style === 'wood' ? 8 : 5),
        vy: 1.5 + noise(i + 21) * 4,
        vz: (noise(i + 33) - 0.5) * 5,
      });
    }
  }
  shockwave(position, color, strength = 1) {
    const mesh = new T.Mesh(
      this.geometry('RingGeometry', [0.4, 0.53, 32]),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.8,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(position);
    mesh.position.y += 0.07;
    this.scene.add(mesh);
    this.waves.push({ mesh, age: 0, strength });
  }
  processEvents(state, selfId) {
    for (const e of state?.events || []) {
      if (e.id <= this.lastEvent) continue;
      this.lastEvent = e.id;
      const runner = this.runners.get(e.player);
      if (!runner) continue;
      if (e.type === 'coin')
        this.burst(
          runner.position.x,
          runner.position.z,
          0xffd966,
          5,
          'spark',
          runner.position.y + 1.1,
        );
      if (e.type === 'pickup' || e.type === 'block' || e.type === 'sprint') {
        const color = e.type === 'sprint' ? 0xffd26e : e.type === 'block' ? 0x8acdf5 : 0x9be5df;
        this.burst(
          runner.position.x,
          runner.position.z,
          color,
          32,
          'spark',
          runner.position.y + 1.1,
        );
        this.shockwave(runner.position, color, e.type === 'sprint' ? 1.7 : 1.2);
      }
      if (e.type === 'hit' || e.type === 'slowed') {
        const wood = !['ram', 'herd', 'gust', 'dust', 'puddle', 'gap'].includes(e.kind);
        this.burst(
          runner.position.x,
          runner.position.z,
          wood ? 0xc29b60 : 0xe0c293,
          36,
          wood ? 'wood' : 'spark',
          runner.position.y + 1.1,
        );
        this.shockwave(runner.position, 0xffbf77, 1.8);
        if (e.player === selfId && !this.reduced) this.shakeUntil = state.clock + 0.3;
      }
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
    this.camera.fov = innerWidth < innerHeight ? 76 : 56;
    this.camera.position.y = innerWidth < innerHeight ? 13 : 8;
    this.camera.position.z = innerWidth < innerHeight ? 24 : 16;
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
    const target = focus?.distance ?? (state ? 0 : (time * 9) % FINISH_DISTANCE);
    if (
      state?.round !== this.round ||
      this.distance === null ||
      Math.abs(target - this.distance) > 100
    ) {
      this.distance = target;
      this.round = state?.round;
      for (const runner of this.runners.values()) this.scene.remove(runner);
      this.runners.clear();
      this.shakeUntil = 0;
    }
    const before = this.distance;
    this.distance += (target - this.distance) * Math.min(1, dt * 22);
    const shift = (this.distance - before) / UNIT,
      clock = state?.clock ?? time;
    if ((state?.seed ?? 8675) !== this.seed) {
      this.seed = state?.seed ?? 8675;
      this.clearCourse();
      this.buildScenery();
    }
    const terrainBase = this.updateTerrain();
    const here = trailAt(this.seed, this.distance);
    const ahead = trailAt(this.seed, this.distance + 55);
    this.camera.position.x += (here.bend - this.camera.position.x) * Math.min(1, dt * 4);
    this.camera.lookAt(
      ahead.bend,
      1 + (ahead.height - terrainBase) * 0.65,
      innerWidth < innerHeight ? -11 : -16,
    );
    for (const item of this.obstacles) {
      const pose = hazardPose(item.row, item.lane, clock),
        relative = pose.distance - this.distance;
      item.mesh.visible = relative > -14 && relative < VIEW;
      if (!item.mesh.visible) continue;
      const ground = trailAt(this.seed, pose.distance);
      item.mesh.position.set(
        ((item.row.kind === 'swing' ? item.lane : pose.lane) - CENTER_LANE) * TRACK + ground.bend,
        ground.height - terrainBase,
        -relative / UNIT,
      );
      if (item.mesh.userData.animals) {
        for (const animal of item.mesh.userData.animals) {
          animal.position.y = Math.abs(Math.sin(clock * 13)) * 0.09;
          if (item.row.kind === 'herd')
            animal.rotation.y = Math.cos(pose.phase * 0.7) > 0 ? 0 : Math.PI;
          for (const leg of animal.children.filter((m) => m.geometry?.type === 'CylinderGeometry'))
            leg.rotation.x = Math.sin(clock * 13 + leg.position.x * 4) * 0.22;
        }
      }
      if (item.mesh.userData.rolling) {
        item.mesh.userData.rolling.rotation.x = clock * 3;
        item.mesh.userData.rolling.rotation.z = clock * 0.6;
      }
      if (item.mesh.userData.swing)
        item.mesh.userData.swing.rotation.z = Math.asin(((pose.lane - item.lane) * TRACK) / 3.2);
      if (item.row.kind === 'gust') item.mesh.rotation.y = clock * 2;
    }
    for (const item of this.pickupMeshes) {
      const relative = item.distance - this.distance;
      item.mesh.visible =
        relative > -8 &&
        relative < VIEW &&
        (self?.nextPickup == null || item.id >= self.nextPickup);
      if (item.mesh.visible) {
        const ground = trailAt(this.seed, item.distance);
        item.mesh.position.set(
          (item.lane - CENTER_LANE) * TRACK + ground.bend,
          ground.height - terrainBase + 1.2 + Math.sin(time * 3 + item.id * 0.3) * 0.12,
          -relative / UNIT,
        );
        if (item.kind === 'coin' && self?.magnetUntil > clock && relative < 30 && relative > 0) {
          const pull = 1 - relative / 30;
          item.mesh.position.x = T.MathUtils.lerp(
            item.mesh.position.x,
            (self.lane - CENTER_LANE) * TRACK + here.bend,
            pull,
          );
          item.mesh.position.y += Math.sin(pull * Math.PI) * 0.7;
        }
        item.mesh.rotation.y = this.reduced ? 0 : time * 2 + item.id * 0.2;
        const pickupScale = item.kind === 'coin' ? 1.35 : 1.5;
        item.mesh.scale.setScalar(pickupScale);
        if (item.kind !== 'coin') item.mesh.rotation.z = Math.sin(time * 2 + item.id) * 0.1;
      }
    }
    this.gate.position.z = -(FINISH_DISTANCE - this.distance) / UNIT;
    this.gate.position.y = -terrainBase;
    this.gate.visible = this.gate.position.z < 8 && this.gate.position.z > -100;
    for (const item of this.scenery) {
      const relative = item.spec.distance - this.distance;
      item.group.visible = relative > -30 && relative < VIEW + 40;
      if (!item.group.visible) continue;
      item.group.position.z = -relative / UNIT;
      const landscapeGround = trailAt(this.seed, item.spec.distance);
      item.group.position.x = item.spec.x + landscapeGround.bend;
      item.group.position.y =
        groundHeight(this.seed, item.spec.distance, item.spec.x) - terrainBase;
      for (const person of item.people)
        this.animateCharacter(person, time, 0, 0, item.spec.region === 'camp');
    }
    const region =
      this.landscape?.regions.find((r) => this.distance < r.end) || this.landscape?.regions.at(-1);
    if (region) {
      this.scene.background.lerp(new T.Color(region.sky), Math.min(1, dt * 2));
      this.scene.fog.color.copy(this.scene.background);
      this.ground.material.color.lerp(new T.Color(region.ground), Math.min(1, dt * 2));
      this.route.material.color.lerp(new T.Color(region.trail), Math.min(1, dt * 2));
      for (const [i, strip] of this.trailStrips.entries())
        strip.material.color.lerp(
          new T.Color(region.trail).multiplyScalar(i % 2 ? 0.96 : 1.025),
          Math.min(1, dt * 2),
        );
    }
    for (const item of this.pebbles) {
      const d = (((item.base - this.distance) % 300) + 300) % 300;
      item.mesh.position.z = -d / UNIT + 5;
      item.mesh.position.y =
        groundHeight(this.seed, this.distance + d - 15, item.mesh.position.x - here.bend) -
        terrainBase;
    }
    const shown = state
      ? players
      : [
          {
            id: 'preview',
            name: '',
            team: 'israelites',
            distance: this.distance,
            lane: CENTER_LANE,
            targetLane: CENTER_LANE,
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
      const runnerGround = trailAt(this.seed, player.distance);
      const crowd = shown.filter(
        (p) => Math.abs(p.lane - player.lane) < 0.2 && Math.abs(p.distance - player.distance) < 1.2,
      );
      const shoulder =
        crowd.length > 1 ? (crowd.indexOf(player) - (crowd.length - 1) / 2) * 0.9 : 0;
      const x = (player.lane - CENTER_LANE) * TRACK + runnerGround.bend + shoulder;
      runner.position.x += (x - runner.position.x) * Math.min(1, dt * 20);
      runner.position.z = z;
      runner.rotation.z = (player.targetLane - player.lane) * -0.08;
      this.animateCharacter(runner, time, player.speed, jumpHeight(player, clock) * 1.6);
      runner.position.y = runnerGround.height - terrainBase;
      runner.userData.shield.visible = player.shieldUntil > clock;
      runner.userData.ring.visible = player.boostUntil > clock || player.magnetUntil > clock;
      runner.userData.ring.rotation.z = time * 2;
      runner.userData.ring.material.color.setHex(player.boostUntil > clock ? 0xf4ca65 : 0x70d4c7);
      runner.userData.ring.scale.setScalar(1 + Math.sin(time * 6) * 0.08);
      runner.userData.trail.visible = player.boostUntil > clock;
      runner.userData.trail.scale.z = 1 + Math.sin(time * 15) * 0.18;
      runner.userData.dustCloud.visible = player.slowUntil > clock || player.stumbleUntil > clock;
      runner.userData.dustCloud.rotation.y = time * 3;
      runner.userData.dizzy.visible = player.stumbleUntil > clock;
      runner.userData.dizzy.rotation.y = this.reduced ? 0 : time * 6;
      if (player.stumbleUntil > clock && !this.reduced)
        runner.userData.body.rotation.z += Math.sin(time * 23) * 0.16;
      if (player.slowUntil > clock) runner.rotation.z += Math.sin(time * 17) * 0.045;
    }
    this.processEvents(state, selfId);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i];
      wave.age += dt;
      wave.mesh.position.z += shift;
      wave.mesh.scale.setScalar(1 + wave.age * 8 * wave.strength);
      wave.mesh.material.opacity = Math.max(0, 0.8 * (1 - wave.age / 0.6));
      if (wave.age > 0.6) {
        this.scene.remove(wave.mesh);
        wave.mesh.material.dispose();
        this.waves.splice(i, 1);
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.age += dt;
      if (p.age > 0.85) {
        this.scene.remove(p.mesh);
        this.bursts.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt + shift;
      p.vy -= 7 * dt;
      p.mesh.scale.setScalar(Math.max(0.05, 1 - p.age / 0.85));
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
        this.burst(p.target.x, p.target.z, 0xc7a16b, 28);
        this.shockwave(p.target.clone().add(new T.Vector3(0, -1, 0)), 0xd7b483, 1.5);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
    if (!this.reduced && self?.boostUntil > clock)
      this.camera.fov += ((innerWidth < innerHeight ? 81 : 61) - this.camera.fov) * dt * 3;
    else {
      const fov = innerWidth < innerHeight ? 76 : 56;
      this.camera.fov += (fov - this.camera.fov) * dt * 3;
    }
    this.camera.updateProjectionMatrix();
    if (clock < this.shakeUntil) {
      const power = (this.shakeUntil - clock) / 0.3;
      this.camera.position.x += Math.sin(time * 91) * 0.09 * power;
      this.camera.position.y += Math.sin(time * 73) * 0.06 * power;
    } else this.camera.position.y = innerWidth < innerHeight ? 13 : 8;
    this.renderer.render(this.scene, this.camera);
  }
}
