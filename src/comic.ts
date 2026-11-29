import * as THREE from 'three';
import { G } from './toon';

// Sprite efek komik ala Spider-Verse (PRD B5).
// Atlas digambar dengan Canvas 2D saat loading (tanpa file gambar), 1 draw call untuk semua sprite.
export const enum CK { Burst = 0, BurstW = 1, Puff = 2, Lines = 3, Dots = 4, Slash = 5, Star = 6, Impact = 7, Ring = 8, Dust = 9, Smoke = 10, Skull = 11, Blink = 12, Streak = 13 }

const N = 4, S = 128; // grid 4x4, 128 px per frame

function starPath(c: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, r0: number, r1: number, jitter: number, seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  c.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = (i % 2 ? r0 : r1) * (1 - jitter / 2 + rnd() * jitter);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i) c.lineTo(x, y); else c.moveTo(x, y);
  }
  c.closePath();
}
function halftone(c: CanvasRenderingContext2D, x0: number, y0: number, color: string, step = 7, maxR = 2.2) {
  c.save(); c.clip(); c.fillStyle = color;
  for (let y = 0; y < S; y += step) for (let x = 0; x < S; x += step) {
    const d = Math.hypot(x - S / 2, y - S / 2) / (S / 2);
    const r = maxR * Math.max(0.2, d);
    c.beginPath(); c.arc(x0 + x + (y / step % 2) * step / 2, y0 + y, r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
/** cetak bentuk dengan salah-registrasi warna (merah & cyan bergeser) lalu isi + garis tinta */
function misreg(c: CanvasRenderingContext2D, draw: (dx: number, dy: number) => void, fill: string, dots?: string, strokeFirst = false) {
  c.save();
  c.globalAlpha = 0.85;
  c.fillStyle = '#ff2a5a'; draw(-4, 2); c.fill();
  c.fillStyle = '#00d2ff'; draw(4, -2); c.fill();
  c.globalAlpha = 1;
  if (strokeFirst) { c.lineWidth = 12; c.strokeStyle = '#1b1210'; c.lineJoin = 'round'; draw(0, 0); c.stroke(); }
  c.fillStyle = fill; draw(0, 0); c.fill();
  if (dots) { draw(0, 0); halftone(c, 0, 0, dots); }
  if (!strokeFirst) { c.lineWidth = 6; c.strokeStyle = '#1b1210'; c.lineJoin = 'round'; draw(0, 0); c.stroke(); }
  c.restore();
}

function buildAtlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = N * S;
  const c = cv.getContext('2d')!;
  const cell = (k: number, f: (cx: number, cy: number) => void) => {
    const x = (k % N) * S, y = Math.floor(k / N) * S;
    c.save(); c.beginPath(); c.rect(x, y, S, S); c.clip(); c.translate(x, y); f(S / 2, S / 2); c.restore();
  };
  // 0 bintang ledakan kuning
  cell(0, (cx, cy) => misreg(c, (dx, dy) => starPath(c, cx + dx, cy + dy, 11, 26, 56, 0.35, 7), '#ffd23f', 'rgba(232,90,40,.55)'));
  // 1 bintang ledakan putih kecil
  cell(1, (cx, cy) => misreg(c, (dx, dy) => starPath(c, cx + dx, cy + dy, 8, 22, 52, 0.4, 3), '#ffffff', 'rgba(255,90,140,.35)'));
  // 2 awan "puff"
  cell(2, (cx, cy) => misreg(c, (dx, dy) => {
    c.beginPath();
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; c.moveTo(cx + dx + Math.cos(a) * 30 + 22, cy + dy + Math.sin(a) * 30); c.arc(cx + dx + Math.cos(a) * 30, cy + dy + Math.sin(a) * 30, 22, 0, Math.PI * 2); }
    c.moveTo(cx + dx + 34, cy + dy); c.arc(cx + dx, cy + dy, 34, 0, Math.PI * 2);
  }, '#fffaf0', 'rgba(140,120,160,.35)', true));
  // 3 garis aksi radial
  cell(3, (cx, cy) => {
    c.lineCap = 'round';
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2 + (k % 3) * 0.05, r0 = 30 + (k % 4) * 6, r1 = 60;
      c.strokeStyle = k % 5 === 0 ? '#ff2a5a' : k % 5 === 2 ? '#00b8e6' : '#1b1210'; c.lineWidth = 2 + (k % 3) * 2;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke();
    }
  });
  // 4 cincin titik halftone
  cell(4, (cx, cy) => {
    for (let k = 0; k < 3; k++) for (let j = 0; j < 24; j++) {
      const a = (j / 24) * Math.PI * 2 + k * 0.13, r = 34 + k * 9;
      c.fillStyle = k === 1 ? '#ff5fa2' : '#ffd23f'; c.strokeStyle = '#1b1210'; c.lineWidth = 2;
      c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5 - k, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  });
  // 5 tebasan melengkung
  cell(5, (cx, cy) => misreg(c, (dx, dy) => {
    c.beginPath(); c.arc(cx + dx - 10, cy + dy + 22, 54, -2.6, -0.3); c.arc(cx + dx - 2, cy + dy + 34, 40, -0.3, -2.6, true); c.closePath();
  }, '#f4fbff', 'rgba(80,180,255,.35)'));
  // 6 bintang kecil 4 sudut
  cell(6, (cx, cy) => misreg(c, (dx, dy) => starPath(c, cx + dx, cy + dy, 4, 12, 50, 0, 1), '#fff59a'));
  // 7 dampak merah bergerigi
  cell(7, (cx, cy) => misreg(c, (dx, dy) => starPath(c, cx + dx, cy + dy, 14, 30, 58, 0.5, 11), '#ff3b2f', 'rgba(255,210,63,.6)'));
  // 8 cincin tinta tebal
  cell(8, (cx, cy) => { c.lineWidth = 12; c.strokeStyle = '#1b1210'; c.beginPath(); c.arc(cx, cy, 46, 0, Math.PI * 2); c.stroke(); c.lineWidth = 6; c.strokeStyle = '#ffd23f'; c.stroke(); });
  const puffPath = (cx: number, cy: number, dx: number, dy: number, r: number, n: number) => {
    c.beginPath();
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; const x = cx + dx + Math.cos(a) * r, y = cy + dy + Math.sin(a) * r * 0.85; c.moveTo(x + r * 0.62, y); c.arc(x, y, r * 0.62, 0, Math.PI * 2); }
    c.moveTo(cx + dx + r, cy + dy); c.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
  };
  // 9 debu cozy (krem, garis cokelat lembut)
  cell(9, (cx, cy) => { c.lineWidth = 9; c.strokeStyle = '#7a5240'; puffPath(cx, cy, 0, 0, 30, 6); c.stroke(); c.fillStyle = '#fbefd9'; puffPath(cx, cy, 0, 0, 30, 6); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(cx - 10, cy - 10, 9, 0, Math.PI * 2); c.fill(); });
  // 10 asap komik abu (garis tinta tebal + misregistrasi)
  cell(10, (cx, cy) => misreg(c, (dx, dy) => puffPath(cx, cy, dx, dy, 36, 7), '#d7d2dd', 'rgba(90,80,110,.45)', true));
  // 11 tengkorak komik
  cell(11, (cx, cy) => {
    const skull = (dx: number, dy: number) => { c.beginPath(); c.ellipse(cx + dx, cy - 8 + dy, 44, 40, 0, 0, Math.PI * 2); c.moveTo(cx - 24 + dx, cy + 20 + dy); c.roundRect(cx - 24 + dx, cy + 14 + dy, 48, 30, 8); };
    misreg(c, skull, '#fffaf0', 'rgba(160,140,180,.35)', true);
    c.fillStyle = '#1b1210';
    for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(cx + sx * 17, cy - 6, 12, 14, 0, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.moveTo(cx, cy + 6); c.lineTo(cx - 6, cy + 16); c.lineTo(cx + 6, cy + 16); c.closePath(); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#1b1210'; for (const x of [-12, 0, 12]) { c.beginPath(); c.moveTo(cx + x, cy + 26); c.lineTo(cx + x, cy + 42); c.stroke(); }
    c.fillStyle = '#ffffff'; for (const sx of [-1, 1]) { c.beginPath(); c.arc(cx + sx * 17 + 4, cy - 11, 4, 0, Math.PI * 2); c.fill(); }
  });
  // 12 kilau "blink" (bintang 4 sudut + garis)
  cell(12, (cx, cy) => {
    c.lineCap = 'round';
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39; c.strokeStyle = k % 2 ? '#00b8e6' : '#ff2a5a'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); c.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58); c.stroke(); }
    misreg(c, (dx, dy) => starPath(c, cx + dx, cy + dy, 4, 10, 46, 0, 1), '#ffffff');
  });
  // 13 garis kecepatan
  cell(13, (cx, cy) => { c.lineCap = 'round'; for (let k = 0; k < 7; k++) { const y = cy - 36 + k * 12, l = 40 + ((k * 37) % 50); c.strokeStyle = k % 3 === 1 ? '#ff2a5a' : '#ffffff'; c.lineWidth = 6; c.beginPath(); c.moveTo(cx - l / 2, y); c.lineTo(cx + l / 2, y); c.stroke(); } });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

const VERT = /* glsl */ `
attribute float aFrame; attribute float aRot; attribute float aAlpha; attribute vec3 aTint;
varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
void main() {
  vec3 center = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float s = length(instanceMatrix[0].xyz);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(aRot), sn = sin(aRot);
  vec2 p = mat2(c, sn, -sn, c) * position.xy;
  vec3 wp = center + (right * p.x + up * p.y) * s;
  float fx = mod(aFrame, ${N}.0), fy = floor(aFrame / ${N}.0);
  vUv = (vec2(fx, ${N - 1}.0 - fy) + uv) / ${N}.0;
  vAlpha = aAlpha; vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uTex; uniform float uNight;
varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
void main() {
  vec4 t = texture2D(uTex, vUv);
  if (t.a * vAlpha < 0.05) discard;
  gl_FragColor = vec4(t.rgb * vTint * (1.0 - uNight * 0.15), t.a * vAlpha);
}`;

export class ComicSprites {
  private mesh: THREE.InstancedMesh;
  private aFrame: THREE.InstancedBufferAttribute; private aRot: THREE.InstancedBufferAttribute; private aAlpha: THREE.InstancedBufferAttribute; private aTint: THREE.InstancedBufferAttribute;
  private d: Float32Array; // x,y,z,size,age,life,rot,spin,vx,vy,vz
  private static readonly S = 11;
  private tint = new THREE.Color(1, 1, 1);
  private head = 0;
  private frameBudget = 0;
  constructor(scene: THREE.Scene, private n: number) {
    const g = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTex: { value: buildAtlas() }, uNight: G.uNight }, transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(g, m, n);
    this.aFrame = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    for (const a of [this.aFrame, this.aRot, this.aAlpha, this.aTint]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFrame', this.aFrame); g.setAttribute('aRot', this.aRot); g.setAttribute('aAlpha', this.aAlpha); g.setAttribute('aTint', this.aTint);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.count = n;
    this.d = new Float32Array(n * ComicSprites.S);
    scene.add(this.mesh);
  }
  /** Munculkan sprite. Dibatasi per frame agar tetap ringan saat ratusan musuh terkena. */
  spawn(kind: CK, x: number, y: number, z: number, size: number, life = 0.3, force = false, vx = 0, vy = 0, vz = 0, tint?: THREE.ColorRepresentation) {
    if (!force && this.frameBudget <= 0) return;
    this.frameBudget--;
    const i = this.head; this.head = (this.head + 1) % this.n;
    const o = i * ComicSprites.S;
    this.d[o] = x; this.d[o + 1] = y; this.d[o + 2] = z; this.d[o + 3] = size; this.d[o + 4] = 0; this.d[o + 5] = life;
    this.d[o + 6] = kind === CK.Streak ? 0 : Math.random() * 6.28; this.d[o + 7] = kind === CK.Streak || kind === CK.Skull ? 0 : (Math.random() - 0.5) * 4;
    this.d[o + 8] = vx; this.d[o + 9] = vy; this.d[o + 10] = vz;
    this.aFrame.array[i] = kind;
    this.aFrame.needsUpdate = true;
    this.tint.set(tint ?? '#ffffff');
    this.aTint.setXYZ(i, this.tint.r, this.tint.g, this.tint.b); this.aTint.needsUpdate = true;
  }
  update(dt: number) {
    this.frameBudget = 14;
    const e = this.mesh.instanceMatrix.array as Float32Array, d = this.d;
    const ra = this.aRot.array as Float32Array, aa = this.aAlpha.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      const o = i * ComicSprites.S, m = i * 16;
      if (d[o + 5] <= 0) { if (aa[i] !== 0) { aa[i] = 0; e[m] = 0; } continue; }
      d[o + 4] += dt;
      if (d[o + 8] || d[o + 9] || d[o + 10]) { d[o] += d[o + 8] * dt; d[o + 1] += d[o + 9] * dt; d[o + 2] += d[o + 10] * dt; const dr = Math.exp(-3 * dt); d[o + 8] *= dr; d[o + 9] *= dr; d[o + 10] *= dr; }
      const k = d[o + 4] / d[o + 5];
      if (k >= 1) { d[o + 5] = 0; aa[i] = 0; e[m] = 0; continue; }
      // pop ala komik: membesar cepat (overshoot) lalu menyusut, putar "on twos"
      const grow = k < 0.25 ? 0.3 + 1.0 * Math.sin((k / 0.25) * Math.PI * 0.6) / Math.sin(Math.PI * 0.6) * 1.05 : 1.05 - (k - 0.25) * 0.5;
      const s = d[o + 3] * grow;
      const tq = Math.floor(d[o + 4] * 12) / 12;
      ra[i] = d[o + 6] + d[o + 7] * tq;
      aa[i] = k > 0.7 ? (1 - k) / 0.3 : 1;
      e[m] = s; e[m + 1] = 0; e[m + 2] = 0; e[m + 3] = 0; e[m + 4] = 0; e[m + 5] = s; e[m + 6] = 0; e[m + 7] = 0;
      e[m + 8] = 0; e[m + 9] = 0; e[m + 10] = s; e[m + 11] = 0; e[m + 12] = d[o]; e[m + 13] = d[o + 1]; e[m + 14] = d[o + 2]; e[m + 15] = 1;
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.aRot.needsUpdate = true; this.aAlpha.needsUpdate = true;
  }
}
