import { createArkModel } from './ark-model.js';
const normalize = (v) => {
  const m = Math.hypot(...v) || 1;
  return v.map((x) => x / m);
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function multiply(a, b) {
  let m = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) m[r + c * 4] += a[r + k * 4] * b[k + c * 4];
  return m;
}
function perspective(aspect) {
  let f = 1 / Math.tan((38 * Math.PI) / 360),
    near = 0.1,
    far = 80;
  return new Float32Array([
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) / (near - far),
    -1,
    0,
    0,
    (2 * far * near) / (near - far),
    0,
  ]);
}
function lookAt(eye, target) {
  let z = normalize(eye.map((v, i) => v - target[i])),
    x = normalize(cross([0, 1, 0], z)),
    y = cross(z, x),
    dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  return new Float32Array([
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -dot(x, eye),
    -dot(y, eye),
    -dot(z, eye),
    1,
  ]);
}
export class ArkViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    });
    this.available = !!this.gl;
    this.autoRotate = true;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.listeners = [];
    this.dragging = false;
    this.lastInput = performance.now();
    this.lastTime = 0;
    this.exploded = 0;
    this.targetExploded = 0;
    this.reset();
    if (!this.gl) {
      canvas.setAttribute(
        'aria-label',
        'The 3D viewer is unavailable on this device. A downloadable GLB model is provided.',
      );
      canvas.dataset.unavailable = 'true';
      return;
    }
    const gl = this.gl;
    const vertex = `attribute vec3 aPosition;attribute vec3 aNormal;uniform mat4 uMvp;uniform float uOffset;varying vec3 vNormal;varying vec3 vPos;void main(){vec3 p=aPosition+vec3(0.,uOffset,0.);vPos=p;vNormal=aNormal;gl_Position=uMvp*vec4(p,1.);}`;
    const fragment = `precision mediump float;varying vec3 vNormal;varying vec3 vPos;uniform vec3 uColor;uniform vec3 uEye;uniform float uMetal;uniform float uGround;uniform vec3 uGroundColor;void main(){if(uGround>0.5){float r=length(vPos.xz/vec2(3.6,2.7));if(r>1.)discard;float shade=exp(-(vPos.x*vPos.x*.5+vPos.z*vPos.z*1.6));vec3 col=mix(uGroundColor*.65,uGroundColor,1.-r*.5)-shade*.027;float opacity=pow(max(0.,1.-r),.8)*.9;gl_FragColor=vec4(col*opacity,opacity);return;}vec3 n=normalize(vNormal);vec3 view=normalize(uEye-vPos);if(dot(n,view)<0.)n=-n;vec3 key=normalize(vec3(-.7,1.1,1.0));vec3 rim=normalize(vec3(1.0,.55,-.8));float diffuse=max(dot(n,key),0.);float fill=max(dot(n,rim),0.);vec3 h=normalize(key+view);float spec=pow(max(dot(n,h),0.),uMetal>.5?52.:12.);float broad=pow(max(dot(n,h),0.),8.);float fres=pow(1.-max(dot(n,view),0.),3.);float grain=sin(vPos.x*130.+vPos.y*37.)*sin(vPos.z*111.)*.012;vec3 col=uColor*(.29+diffuse*.75+fill*.3+grain);col+=mix(vec3(.35),vec3(1.,.89,.64),uMetal)*spec*.78;col+=uColor*broad*.18+vec3(.18,.24,.2)*fres*.35;col=col/(vec3(1.)+col*.18);gl_FragColor=vec4(pow(col,vec3(.88)),1.);}`;
    function shader(type, text) {
      let s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    this.program = gl.createProgram();
    const vs = shader(gl.VERTEX_SHADER, vertex),
      fs = shader(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(this.program, vs);
    gl.attachShader(this.program, fs);
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(this.program));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.loc = {};
    for (const name of ['uMvp', 'uOffset', 'uColor', 'uEye', 'uMetal', 'uGround', 'uGroundColor'])
      this.loc[name] = gl.getUniformLocation(this.program, name);
    this.position = gl.getAttribLocation(this.program, 'aPosition');
    this.normal = gl.getAttribLocation(this.program, 'aNormal');
    const model = createArkModel();
    this.metadata = model.metadata;
    const upload = (m) => {
      let pos = gl.createBuffer(),
        norm = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pos);
      gl.bufferData(gl.ARRAY_BUFFER, m.positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, norm);
      gl.bufferData(gl.ARRAY_BUFFER, m.normals, gl.STATIC_DRAW);
      return { ...m, pos, norm, count: m.positions.length / 3 };
    };
    this.meshes = model.meshes.map((m) =>
      upload({
        ...m,
        color: model.materials[m.material].color,
        metal: model.materials[m.material].metallic,
      }),
    );
    this.floor = upload({
      positions: new Float32Array([
        -5, -0.09, -4, 5, -0.09, -4, 5, -0.09, 4, -5, -0.09, -4, 5, -0.09, 4, -5, -0.09, 4,
      ]),
      normals: new Float32Array(Array.from({ length: 6 }, () => [0, 1, 0]).flat()),
      color: [0.08, 0.13, 0.11],
      metal: 0,
    });
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    const on = (type, fn, options) => {
      canvas.addEventListener(type, fn, options);
      this.listeners.push([type, fn, options]);
    };
    this.pointers = new Map();
    on('pointerdown', (e) => {
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.dragging = true;
      this.lastInput = performance.now();
      canvas.style.cursor = 'grabbing';
    });
    on('pointermove', (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      let other = [...this.pointers.entries()].find(([id]) => id !== e.pointerId);
      if (other) {
        let a = Math.hypot(old[0] - other[1][0], old[1] - other[1][1]),
          b = Math.hypot(e.clientX - other[1][0], e.clientY - other[1][1]);
        this.zoom((a - b) * 0.008);
      } else {
        this.yaw += (e.clientX - old[0]) * 0.009;
        this.pitch = Math.max(-0.05, Math.min(1.1, this.pitch + (e.clientY - old[1]) * 0.006));
      }
      this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.lastInput = performance.now();
    });
    for (let type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      on(type, (e) => {
        this.pointers.delete(e.pointerId);
        this.dragging = this.pointers.size > 0;
        if (!this.dragging) canvas.style.cursor = 'grab';
      });
    on(
      'wheel',
      (e) => {
        if (document.activeElement !== canvas) return;
        e.preventDefault();
        this.zoom(e.deltaY * 0.001);
      },
      { passive: false },
    );
    on('keydown', (e) => {
      if (
        !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=', 'r', 'R'].includes(
          e.key,
        )
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'ArrowLeft') this.yaw -= 0.13;
      if (e.key === 'ArrowRight') this.yaw += 0.13;
      if (e.key === 'ArrowUp') this.pitch = Math.min(1.1, this.pitch + 0.08);
      if (e.key === 'ArrowDown') this.pitch = Math.max(-0.05, this.pitch - 0.08);
      if (e.key === '+' || e.key === '=') this.zoom(-0.12);
      if (e.key === '-') this.zoom(0.12);
      if (e.key.toLowerCase() === 'r') this.reset();
      this.lastInput = performance.now();
    });
    this.resize();
  }
  setTheme(theme) {
    this.floorColor = theme.floor;
  }
  reset() {
    this.yaw = 0.58;
    this.pitch = 0.24;
    this.zoomFactor = 1;
    this.targetExploded = 0;
    this.exploded = 0;
    this.lastInput = performance.now();
  }
  setExploded(value) {
    this.targetExploded = value ? 1 : 0;
    this.lastInput = performance.now();
  }
  zoom(delta) {
    this.zoomFactor = Math.max(0.65, Math.min(1.8, this.zoomFactor + delta));
    this.lastInput = performance.now();
  }
  resize() {
    let r = this.canvas.getBoundingClientRect(),
      d = Math.min(devicePixelRatio || 1, 2);
    this.cssWidth = r.width;
    this.cssHeight = r.height;
    this.canvas.width = Math.max(1, Math.round(r.width * d));
    this.canvas.height = Math.max(1, Math.round(r.height * d));
    if (this.gl) this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  render(timeSeconds = performance.now() / 1000) {
    if (!this.available) return;
    const r = this.canvas.getBoundingClientRect();
    if (r.width !== this.cssWidth || r.height !== this.cssHeight) this.resize();
    let dt = Math.min(0.05, Math.max(0, timeSeconds - this.lastTime));
    this.lastTime = timeSeconds;
    if (
      this.autoRotate &&
      !this.reduced &&
      !this.dragging &&
      performance.now() - this.lastInput > 4000
    )
      this.yaw += dt * 0.08;
    this.exploded = this.reduced
      ? this.targetExploded
      : this.exploded + (this.targetExploded - this.exploded) * Math.min(1, dt * 7);
    const gl = this.gl,
      aspect = this.canvas.width / this.canvas.height,
      distance = 6.2 * Math.max(1, 1.35 / aspect) * this.zoomFactor,
      center = [0, 1.15 + this.exploded * 0.25, 0],
      eye = [
        Math.sin(this.yaw) * Math.cos(this.pitch) * distance,
        center[1] + Math.sin(this.pitch) * distance,
        Math.cos(this.yaw) * Math.cos(this.pitch) * distance,
      ],
      mvp = multiply(perspective(aspect), lookAt(eye, center));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.loc.uMvp, false, mvp);
    gl.uniform3fv(this.loc.uEye, eye);
    gl.uniform3fv(this.loc.uGroundColor, this.floorColor || [0.083, 0.139, 0.119]);
    const draw = (m, ground = false) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.pos);
      gl.enableVertexAttribArray(this.position);
      gl.vertexAttribPointer(this.position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.norm);
      gl.enableVertexAttribArray(this.normal);
      gl.vertexAttribPointer(this.normal, 3, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(this.loc.uColor, m.color.slice(0, 3));
      gl.uniform1f(this.loc.uMetal, m.metal);
      gl.uniform1f(this.loc.uGround, ground ? 1 : 0);
      gl.uniform1f(
        this.loc.uOffset,
        m.layer === 1 ? this.exploded * 0.85 : m.layer === 2 ? this.exploded * 0.12 : 0,
      );
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
    };
    draw(this.floor, true);
    this.meshes.forEach((m) => draw(m));
  }
  dispose() {
    if (!this.gl) return;
    for (const [type, fn, options] of this.listeners)
      this.canvas.removeEventListener(type, fn, options);
    for (const m of [...this.meshes, this.floor]) {
      this.gl.deleteBuffer(m.pos);
      this.gl.deleteBuffer(m.norm);
    }
    this.gl.deleteProgram(this.program);
    this.available = false;
  }
}
