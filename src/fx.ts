import * as THREE from 'three';
import { makeToon } from './toon';
import { ComicSprites, CK } from './comic';
export { CK } from './comic';

const WORDS_HIT = ['POW!', 'BONK!', 'WHAM!', 'KRAK!', 'BAM!', 'DUAR!'];
const POP_COLORS = ['#ffd23f', '#3fc1d6', '#ff5fa2', '#ffffff', '#f08a24'];

export class FX {
  // partikel percikan (instanced)
  private sparks: THREE.InstancedMesh;
  private sp: Float32Array; // x,y,z,vx,vy,vz,life,size
  private spN: number; private spHead = 0;
  // noda tinta di tanah
  private splats: THREE.InstancedMesh;
  private sl: Float32Array; // x,z,life,size,rot
  private slN = 220; private slHead = 0;
  // cincin
  private rings: { m: THREE.Mesh; t: number; dur: number; r0: number; r1: number; y: number; fade: boolean; follow?: THREE.Vector3 }[] = [];
  // garis petir
  private bolts: { line: THREE.LineSegments; t: number }[] = [];
  // DOM
  private pops: HTMLDivElement[] = []; private popData: { x: number; y: number; z: number; t: number; dur: number }[] = []; private popHead = 0;
  private nums: HTMLDivElement[] = []; private numData: { x: number; y: number; z: number; t: number }[] = []; private numHead = 0;
  // telegraf serangan boss: lingkaran / garis / kerucut merah
  private teles: { m: THREE.Mesh; t: number; dur: number }[] = [];
  private teleGeo: Record<string, THREE.BufferGeometry> = {};
  trauma = 0;
  comicS: ComicSprites;
  shakeScale = 1;
  reduceFlash = false;
  showNumbers = true;
  private v = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private e = new THREE.Euler();

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private layer: HTMLElement, maxParticles: number) {
    this.spN = maxParticles;
    this.comicS = new ComicSprites(scene, maxParticles >= 600 ? 160 : maxParticles >= 400 ? 120 : 64);
    const sg = new THREE.TetrahedronGeometry(0.16);
    this.sparks = new THREE.InstancedMesh(sg, makeToon({ color: '#ffffff', emissive: 0.7, halftone: 0 }), this.spN);
    this.sparks.setColorAt(0, new THREE.Color(1, 1, 1));
    this.sparks.count = this.spN; this.sparks.frustumCulled = false;
    this.sp = new Float32Array(this.spN * 8);
    scene.add(this.sparks);
    const cg = new THREE.CircleGeometry(0.5, 10); cg.rotateX(-Math.PI / 2);
    this.splats = new THREE.InstancedMesh(cg, makeToon({ color: '#3a1d35', emissive: 0.9, halftone: 0, transparent: true, opacity: 0.55 }), this.slN);
    this.splats.count = this.slN; this.splats.frustumCulled = false; this.splats.renderOrder = 1;
    this.sl = new Float32Array(this.slN * 5);
    scene.add(this.splats);
    for (let i = 0; i < 8; i++) {
      const d = document.createElement('div'); d.className = 'pop'; d.style.display = 'none'; layer.appendChild(d); this.pops.push(d); this.popData.push({ x: 0, y: 0, z: 0, t: 0, dur: 0 });
    }
    for (let i = 0; i < 36; i++) {
      const d = document.createElement('div'); d.className = 'num'; d.style.display = 'none'; layer.appendChild(d); this.nums.push(d); this.numData.push({ x: 0, y: 0, z: 0, t: 0 });
    }
  }

  burst(x: number, y: number, z: number, n: number, color: THREE.ColorRepresentation, speed = 6, size = 1) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.spHead; this.spHead = (this.spHead + 1) % this.spN;
      const a = Math.random() * 6.28, up = Math.random();
      const o = i * 8;
      this.sp[o] = x; this.sp[o + 1] = y; this.sp[o + 2] = z;
      this.sp[o + 3] = Math.cos(a) * speed * (0.4 + Math.random()); this.sp[o + 4] = (2 + up * 5) * (speed / 6); this.sp[o + 5] = Math.sin(a) * speed * (0.4 + Math.random());
      this.sp[o + 6] = 0.32 + Math.random() * 0.2; this.sp[o + 7] = size * (0.6 + Math.random() * 0.8);
      this.sparks.setColorAt(i, c);
    }
    this.sparks.instanceColor!.needsUpdate = true;
  }

  splat(x: number, z: number, size = 1) {
    const i = this.slHead; this.slHead = (this.slHead + 1) % this.slN;
    const o = i * 5; this.sl[o] = x; this.sl[o + 1] = z; this.sl[o + 2] = 7; this.sl[o + 3] = size * (0.8 + Math.random() * 0.7); this.sl[o + 4] = Math.random() * 6.28;
  }

  ring(x: number, z: number, r1: number, dur: number, color: THREE.ColorRepresentation, opts: { r0?: number; y?: number; fade?: boolean; thick?: number; follow?: THREE.Vector3 } = {}) {
    let slot = this.rings.find((r) => r.t >= r.dur);
    if (!slot) {
      if (this.rings.length > 24) return;
      const g = new THREE.RingGeometry(0.86, 1, 40); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 2; this.scene.add(m);
      slot = { m, t: 0, dur: 0, r0: 0, r1: 0, y: 0, fade: true };
      this.rings.push(slot);
    }
    (slot.m.material as THREE.MeshBasicMaterial).color.set(color);
    slot.m.visible = true; slot.t = 0; slot.dur = dur; slot.r0 = opts.r0 ?? 0.3; slot.r1 = r1; slot.y = opts.y ?? 0.08; slot.fade = opts.fade ?? true; slot.follow = opts.follow;
    slot.m.position.set(x, slot.y, z);
    const th = opts.thick ?? 0.14;
    (slot.m.geometry as THREE.RingGeometry).dispose();
    slot.m.geometry = new THREE.RingGeometry(1 - th, 1, 40).rotateX(-Math.PI / 2);
  }

  bolt(points: number[]) {
    let slot = this.bolts.find((b) => b.t <= 0);
    if (!slot) {
      if (this.bolts.length > 10) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(240 * 3), 3));
      const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#7ff3ff' }));
      line.frustumCulled = false; this.scene.add(line);
      slot = { line, t: 0 }; this.bolts.push(slot);
    }
    const arr = slot.line.geometry.attributes.position.array as Float32Array;
    let w = 0;
    for (let k = 0; k + 5 < points.length && w < 236 * 3; k += 3) {
      const ax = points[k], ay = points[k + 1], az = points[k + 2], bx = points[k + 3], by = points[k + 4], bz = points[k + 5];
      let px = ax, py = ay, pz = az;
      const seg = 6;
      for (let s = 1; s <= seg && w < 236 * 3; s++) {
        const f = s / seg;
        const j = s === seg ? 0 : 0.45;
        const nx = ax + (bx - ax) * f + (Math.random() - 0.5) * j, ny = ay + (by - ay) * f + (Math.random() - 0.5) * j, nz = az + (bz - az) * f + (Math.random() - 0.5) * j;
        arr[w++] = px; arr[w++] = py; arr[w++] = pz; arr[w++] = nx; arr[w++] = ny; arr[w++] = nz;
        px = nx; py = ny; pz = nz;
      }
    }
    slot.line.geometry.setDrawRange(0, w / 3);
    slot.line.geometry.attributes.position.needsUpdate = true;
    slot.line.visible = true; slot.t = 0.14;
  }

  /** Onomatopoeia komik di posisi dunia. */
  private popBudget = 6;
  pop(x: number, y: number, z: number, word?: string, big = 1, color?: string) {
    // v0.7.1: batasi tulisan kecil saat ramai (maks ±20/detik) supaya DOM tidak membebani
    if (big < 1.3) { if (this.popBudget < 1) return; this.popBudget--; }
    const i = this.popHead; this.popHead = (this.popHead + 1) % this.pops.length;
    const d = this.pops[i];
    d.textContent = word ?? WORDS_HIT[(Math.random() * WORDS_HIT.length) | 0];
    d.style.setProperty('--c', color ?? POP_COLORS[(Math.random() * POP_COLORS.length) | 0]);
    d.style.setProperty('--r', ((Math.random() * 24 - 12) | 0) + 'deg');
    d.style.setProperty('--s', String(big));
    d.style.display = 'block';
    // restart animasi tanpa memaksa layout ulang (dulu: void offsetWidth → reflow tiap tulisan)
    const second = d.classList.contains('go'); d.classList.remove('go', 'go2'); d.classList.add(second ? 'go2' : 'go');
    const pd = this.popData[i]; pd.x = x; pd.y = y; pd.z = z; pd.t = 0; pd.dur = 0.62;
    this.comicS.spawn(big >= 1.4 ? CK.Burst : CK.BurstW, x, y - 0.2, z, 1.8 * big, 0.45, true);
    if (big >= 1.4 && !this.reduceFlash) this.comicS.spawn(CK.Lines, x, y - 0.2, z, 3.4 * big, 0.35, true);
  }

  /** efek komik: hit biasa, crit, kill, boss */
  comic(kind: CK, x: number, y: number, z: number, size = 1, life = 0.3, force = false, vx = 0, vy = 0, vz = 0, tint?: THREE.ColorRepresentation) { this.comicS.spawn(kind, x, y, z, size, life, force, vx, vy, vz, tint); }
  /** asap komik menyebar melingkar (boss mendarat / lompat / menghentak) */
  smoke(x: number, z: number, r: number, n: number, color?: THREE.ColorRepresentation) {
    if (this.reduceFlash) n = Math.ceil(n * 0.6);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4, sp = 3 + r * 1.2;
      this.comicS.spawn(CK.Smoke, x + Math.cos(a) * r * 0.4, 0.5 + Math.random() * 0.4, z + Math.sin(a) * r * 0.4, 1.2 + r * 0.22 + Math.random() * 0.5, 0.6 + Math.random() * 0.25, true, Math.cos(a) * sp, 1.2 + Math.random(), Math.sin(a) * sp, color);
    }
  }

  number(x: number, y: number, z: number, val: number, crit: boolean) {
    if (!this.showNumbers) return;
    const i = this.numHead; this.numHead = (this.numHead + 1) % this.nums.length;
    const d = this.nums[i];
    d.textContent = String(Math.round(val));
    d.className = crit ? 'num crit' : 'num';
    d.style.display = 'block';
    const nd = this.numData[i]; nd.x = x + (Math.random() - 0.5) * 0.6; nd.y = y; nd.z = z; nd.t = 0;
  }

  telegraph(kind: 'circle' | 'line' | 'cone', x: number, z: number, r: number, dur: number, dx = 0, dz = 1) {
    if (!this.teleGeo.circle) {
      const c = new THREE.CircleGeometry(1, 32); c.rotateX(-Math.PI / 2); this.teleGeo.circle = c;
      const l = new THREE.PlaneGeometry(1, 1); l.rotateX(-Math.PI / 2); l.translate(0, 0, 0.5); this.teleGeo.line = l;
      const k = new THREE.CircleGeometry(1, 16, Math.PI / 2 - 0.45, 0.9); k.rotateX(-Math.PI / 2); this.teleGeo.cone = k;
    }
    let slot = this.teles.find((s) => s.t >= s.dur);
    if (!slot) {
      if (this.teles.length > 16) return;
      const m = new THREE.Mesh(this.teleGeo.circle, new THREE.MeshBasicMaterial({ color: '#e2231a', transparent: true, depthWrite: false, opacity: 0.35 }));
      m.renderOrder = 2; this.scene.add(m);
      slot = { m, t: 0, dur: 0 }; this.teles.push(slot);
    }
    slot.m.geometry = this.teleGeo[kind];
    slot.m.position.set(x, 0.07, z);
    slot.m.rotation.set(0, 0, 0);
    if (kind === 'circle') slot.m.scale.set(r, 1, r);
    else if (kind === 'line') { slot.m.scale.set(2.4, 1, r); slot.m.rotation.y = Math.atan2(dx, dz); }
    else { slot.m.scale.set(r, 1, r); slot.m.rotation.y = Math.atan2(-dx, -dz); }
    slot.t = 0; slot.dur = dur; slot.m.visible = true;
    this.ring(x, z, kind === 'circle' ? r : 0.1, dur, '#e2231a', { r0: kind === 'circle' ? r : 0.1, fade: false, thick: 0.06 });
  }

  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount * this.shakeScale * (this.reduceFlash ? 0.3 : 1)); }

  update(dt: number, W: number, H: number) {
    // percikan
    const sp = this.sp, e = this.sparks.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.spN; i++) {
      const o = i * 8, m = i * 16;
      if (sp[o + 6] <= 0) { e[m] = 0; e[m + 5] = 0; e[m + 10] = 0; continue; }
      sp[o + 6] -= dt;
      sp[o + 4] -= 22 * dt;
      sp[o] += sp[o + 3] * dt; sp[o + 1] = Math.max(0.05, sp[o + 1] + sp[o + 4] * dt); sp[o + 2] += sp[o + 5] * dt;
      const s = sp[o + 7] * Math.max(0, sp[o + 6] / 0.4);
      e[m] = s; e[m + 1] = 0; e[m + 2] = 0; e[m + 4] = 0; e[m + 5] = s; e[m + 6] = 0; e[m + 8] = 0; e[m + 9] = 0; e[m + 10] = s;
      e[m + 12] = sp[o]; e[m + 13] = sp[o + 1]; e[m + 14] = sp[o + 2]; e[m + 15] = 1;
    }
    this.sparks.instanceMatrix.needsUpdate = true;
    // noda tinta
    const sl = this.sl, se = this.splats.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.slN; i++) {
      const o = i * 5, m = i * 16;
      sl[o + 2] -= dt;
      const life = sl[o + 2];
      const s = life <= 0 ? 0 : sl[o + 3] * Math.min(1, life / 1.5) * Math.min(1, (7 - life) * 8 + 0.3);
      const c = Math.cos(sl[o + 4]) * s, sn = Math.sin(sl[o + 4]) * s;
      se[m] = c; se[m + 1] = 0; se[m + 2] = -sn; se[m + 3] = 0; se[m + 4] = 0; se[m + 5] = 1; se[m + 6] = 0; se[m + 7] = 0;
      se[m + 8] = sn * 0.8; se[m + 9] = 0; se[m + 10] = c * 0.8; se[m + 11] = 0; se[m + 12] = sl[o]; se[m + 13] = 0.03 + (i % 7) * 0.002; se[m + 14] = sl[o + 1]; se[m + 15] = 1;
    }
    this.splats.instanceMatrix.needsUpdate = true;
    // cincin
    for (const r of this.rings) {
      if (r.t >= r.dur) { r.m.visible = false; continue; }
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 3));
      if (r.follow) r.m.position.set(r.follow.x, r.y, r.follow.z);
      r.m.scale.setScalar(Math.max(0.01, rad));
      (r.m.material as THREE.MeshBasicMaterial).opacity = r.fade ? 1 - k * k : 0.75;
    }
    for (const tl of this.teles) {
      if (tl.t >= tl.dur) { tl.m.visible = false; continue; }
      tl.t += dt;
      const k = tl.t / tl.dur;
      (tl.m.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.3 * k + Math.sin(tl.t * 30) * 0.06;
    }
    for (const b of this.bolts) { if (b.t > 0) { b.t -= dt; if (b.t <= 0) b.line.visible = false; } }
    this.popBudget = Math.min(6, this.popBudget + dt * 20);
    // DOM: proyeksikan ke layar
    for (let i = 0; i < this.pops.length; i++) {
      const pd = this.popData[i], d = this.pops[i];
      if (d.style.display === 'none') continue;
      pd.t += dt;
      if (pd.t > pd.dur) { d.style.display = 'none'; continue; }
      this.v.set(pd.x, pd.y + pd.t * 1.5, pd.z).project(this.camera);
      if (this.v.z > 1) { d.style.display = 'none'; continue; }
      d.style.transform = `translate(${((this.v.x + 1) / 2) * W}px, ${((1 - this.v.y) / 2) * H}px)`;
    }
    for (let i = 0; i < this.nums.length; i++) {
      const nd = this.numData[i], d = this.nums[i];
      if (d.style.display === 'none') continue;
      nd.t += dt;
      if (nd.t > 0.6) { d.style.display = 'none'; continue; }
      this.v.set(nd.x, nd.y + nd.t * 2.2, nd.z).project(this.camera);
      d.style.transform = `translate(${((this.v.x + 1) / 2) * W}px, ${((1 - this.v.y) / 2) * H}px)`;
      d.style.opacity = String(1 - Math.max(0, nd.t - 0.35) / 0.25);
    }
    this.comicS.update(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    void this.m4; void this.q; void this.s; void this.e;
  }
}
