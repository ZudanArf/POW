import * as THREE from 'three';
import { makeToon, makeOutline } from './toon';
import { MAP_HALF, inDungeon } from './world';
import type { Enemies } from './enemies';
import type { FX } from './fx';

// Bencana alam acak (PRD B4): Topan, Tsunami, Hujan Meteor
export type DisasterKind = 'tornado' | 'tsunami' | 'meteor';

export interface DisasterHost {
  time: number; px: number; py: number; pz: number;
  dashing: boolean;
  enemies: Enemies; fx: FX;
  hurt(dmg: number, fromX: number, fromZ: number): void;
  push(dx: number, dz: number): void;
  sfx(n: string): void;
  warn(kind: DisasterKind): void;
  started(kind: DisasterKind): void;
  ended(kind: DisasterKind): void;
  setWind(boost: number): void;
  canStart(): boolean;
}

export class Disasters {
  kind: DisasterKind | null = null;
  phase: 'idle' | 'warn' | 'active' = 'idle';
  t = 0; dur = 0;
  nextT = 270;
  private last: DisasterKind | null = null;
  // topan
  private tor = new THREE.Group();
  private torRings: THREE.Mesh[] = [];
  private debris: THREE.InstancedMesh;
  private tx = 0; private tz = 0; private tick = 0;
  // tsunami
  private wave = new THREE.Group();
  private foam: THREE.InstancedMesh;
  private wdx = 1; private wdz = 0; private wpos = 0; private hitPlayer = false;
  private stamp: Float32Array;
  private band: THREE.Mesh;
  // meteor
  private meteors: { m: THREE.Group; x: number; z: number; t: number; live: boolean }[] = [];
  private spawnT = 0;
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3();

  constructor(private scene: THREE.Scene, maxE: number) {
    this.stamp = new Float32Array(maxE + 80);
    // ---- topan: tumpukan cincin angin komik ----
    const ringM = makeToon({ color: '#eef3f6', emissive: 0.35, halftone: 0.6, rim: 0.6, transparent: true, opacity: 0.85 });
    const ol = makeOutline(2.2, undefined, '#3a4a5a');
    for (let k = 0; k < 8; k++) {
      const r = 0.7 + k * k * 0.07 + k * 0.35;
      const g = new THREE.TorusGeometry(r, 0.22 + k * 0.03, 6, 22, Math.PI * 1.6);
      const m = new THREE.Mesh(g, ringM); m.add(new THREE.Mesh(g, ol));
      m.rotation.x = Math.PI / 2; m.position.y = 0.5 + k * 1.15;
      this.tor.add(m); this.torRings.push(m);
    }
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.08, 0.35), makeToon({ color: '#ffffff', halftone: 0.3 }), 40);
    const c = new THREE.Color(), leaf = ['#f07b3f', '#f7c548', '#d9452f', '#8b5a3c', '#8fa64a'];
    for (let i = 0; i < 40; i++) this.debris.setColorAt(i, c.set(leaf[i % 5]));
    this.debris.frustumCulled = false;
    this.tor.add(this.debris);
    this.tor.visible = false; scene.add(this.tor);
    // ---- tsunami: ombak komik melengkung (ekstrusi profil) ----
    const sh = new THREE.Shape();
    sh.moveTo(-16, 0); sh.bezierCurveTo(-9, 0.5, -5, 3.5, -1.5, 5.2); sh.bezierCurveTo(0.8, 6.2, 2.8, 5.6, 3.0, 4.2);
    sh.bezierCurveTo(3.1, 3.2, 1.9, 2.7, 1.2, 3.3); sh.bezierCurveTo(1.5, 2.2, 2.2, 1.0, 3.2, 0); sh.lineTo(-16, 0);
    const W = MAP_HALF * 2 + 30;
    const wg = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 10, steps: 1 });
    wg.translate(0, 0, -W / 2);
    const wm = new THREE.Mesh(wg, makeToon({ color: '#4fa3d1', emissive: 0.15, halftone: 0.8, rim: 0.8 }));
    wm.add(new THREE.Mesh(wg, makeOutline(2.6, undefined, '#1d3a55')));
    this.wave.add(wm);
    const lighter = new THREE.Mesh(wg, makeToon({ color: '#8fd3ef', emissive: 0.3, halftone: 0.4 })); lighter.scale.set(0.9, 0.82, 1); lighter.position.set(-0.6, 0.05, 0); this.wave.add(lighter);
    this.foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.8, 1), makeToon({ color: '#ffffff', emissive: 0.4, halftone: 0.3 }), 120);
    const fo = new THREE.InstancedMesh(this.foam.geometry, makeOutline(2, undefined, '#1d3a55'), 120); fo.instanceMatrix = this.foam.instanceMatrix; this.foam.add(fo);
    this.foam.frustumCulled = false; fo.frustumCulled = false;
    this.wave.add(this.foam);
    this.wave.visible = false; scene.add(this.wave);
    const bg = new THREE.PlaneGeometry(1, 1); bg.rotateX(-Math.PI / 2);
    this.band = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#3fa9f5', transparent: true, opacity: 0.25, depthWrite: false }));
    this.band.visible = false; this.band.renderOrder = 2; scene.add(this.band);
    // ---- meteor: batu menyala + ekor api ----
    const rockG = new THREE.DodecahedronGeometry(0.8, 0), trailG = new THREE.ConeGeometry(0.75, 3.4, 8); trailG.translate(0, 1.9, 0);
    const rockM = makeToon({ color: '#6b4a3a', rim: 1, emissive: 0.2 }), trailM = makeToon({ color: '#ff8a3c', emissive: 0.9, halftone: 0.5, transparent: true, opacity: 0.85 });
    for (let k = 0; k < 10; k++) {
      const g = new THREE.Group();
      const r = new THREE.Mesh(rockG, rockM); r.add(new THREE.Mesh(rockG, makeOutline(2.4)));
      const tr = new THREE.Mesh(trailG, trailM);
      g.add(r, tr); g.visible = false; scene.add(g);
      this.meteors.push({ m: g, x: 0, z: 0, t: 0, live: false });
    }
  }

  /** Untuk pemanasan shader saat loading. */
  showAll(v: boolean) { this.tor.visible = v; this.wave.visible = v; this.band.visible = v; this.meteors[0].m.visible = v; }

  reset() {
    this.kind = null; this.phase = 'idle'; this.nextT = 270; this.last = null;
    this.tor.visible = false; this.wave.visible = false; this.band.visible = false;
    for (const m of this.meteors) { m.live = false; m.m.visible = false; }
  }

  force(kind: DisasterKind, h: DisasterHost) { this.begin(kind, h); }

  private begin(kind: DisasterKind, h: DisasterHost) {
    this.kind = kind; this.last = kind; this.phase = 'warn'; this.t = 5;
    h.warn(kind); h.sfx('siren');
    if (kind === 'tsunami') {
      // datang dari sisi peta yang acak
      const side = Math.floor(Math.random() * 4);
      this.wdx = side === 0 ? 1 : side === 1 ? -1 : 0; this.wdz = side === 2 ? 1 : side === 3 ? -1 : 0;
      this.wpos = -MAP_HALF - 18;
      this.band.visible = true;
      const ry = Math.atan2(this.wdx, this.wdz);
      this.band.rotation.y = ry;
      this.band.scale.set(MAP_HALF * 2 + 20, 1, 10);
      this.band.position.set(this.wdx * (-MAP_HALF + 4), 0.08, this.wdz * (-MAP_HALF + 4));
    }
    if (kind === 'tornado') {
      const a = Math.random() * Math.PI * 2;
      this.tx = THREE.MathUtils.clamp(h.px + Math.cos(a) * 22, -MAP_HALF + 6, MAP_HALF - 6);
      this.tz = THREE.MathUtils.clamp(h.pz + Math.sin(a) * 22, -MAP_HALF + 6, MAP_HALF - 6);
      h.fx.telegraph('circle', this.tx, this.tz, 4, 5);
    }
  }

  update(dt: number, h: DisasterHost) {
    if (this.phase === 'idle') {
      if (h.time >= this.nextT && h.canStart()) {
        const opts: DisasterKind[] = (['tornado', 'tsunami', 'meteor'] as DisasterKind[]).filter((k) => k !== this.last);
        this.begin(opts[Math.floor(Math.random() * opts.length)], h);
      }
      return;
    }
    this.t -= dt;
    if (this.phase === 'warn') {
      if (this.kind === 'tsunami') (this.band.material as THREE.MeshBasicMaterial).opacity = 0.15 + Math.abs(Math.sin(this.t * 6)) * 0.25;
      if (this.t <= 0) {
        this.phase = 'active';
        this.dur = this.t = this.kind === 'tornado' ? 20 : this.kind === 'meteor' ? 15 : 99;
        h.started(this.kind!);
        if (this.kind === 'tornado') { this.tor.visible = true; this.tor.position.set(this.tx, 0, this.tz); h.sfx('wind'); }
        if (this.kind === 'tsunami') { this.wave.visible = true; this.hitPlayer = false; this.stamp.fill(0); h.sfx('wave'); }
        this.spawnT = 0;
      }
      return;
    }
    // ---- aktif ----
    if (this.kind === 'tornado') this.updTornado(dt, h);
    else if (this.kind === 'tsunami') this.updTsunami(dt, h);
    else this.updMeteor(dt, h);
    if (this.t <= 0 && this.kind !== 'tsunami') this.finish(h);
  }

  private finish(h: DisasterHost) {
    const k = this.kind!;
    this.phase = 'idle'; this.kind = null;
    this.tor.visible = false; this.wave.visible = false; this.band.visible = false;
    h.setWind(0);
    this.nextT = h.time + 150 + Math.random() * 90;
    h.ended(k);
  }

  private updTornado(dt: number, h: DisasterHost) {
    h.setWind(1.0);
    // berkelana pelan mengejar pemain dengan liukan
    const ang = h.time * 0.7;
    const gx = h.px + Math.cos(ang) * 6, gz = h.pz + Math.sin(ang) * 6;
    const dx = gx - this.tx, dz = gz - this.tz, d = Math.hypot(dx, dz) || 1;
    const sp = 4.2;
    this.tx = THREE.MathUtils.clamp(this.tx + (dx / d) * sp * dt, -MAP_HALF + 4, MAP_HALF - 4);
    this.tz = THREE.MathUtils.clamp(this.tz + (dz / d) * sp * dt, -MAP_HALF + 4, MAP_HALF - 4);
    this.tor.position.set(this.tx, 0, this.tz);
    const grow = Math.min(1, (this.dur - this.t) / 1.2) * Math.min(1, this.t / 1.2);
    this.tor.scale.set(grow, Math.max(0.05, grow), grow);
    this.torRings.forEach((r, k) => { r.rotation.z += dt * (6 - k * 0.4); r.position.x = Math.sin(h.time * 3 + k * 0.7) * 0.25 * k; r.position.z = Math.cos(h.time * 2.6 + k) * 0.2 * k; });
    for (let i = 0; i < 40; i++) {
      const a = h.time * (3 + (i % 5) * 0.6) + i * 1.7, r = 1 + (i % 7) * 0.55, y = (i * 0.37) % 9;
      this.v.set(Math.cos(a) * r, y + Math.sin(h.time * 2 + i) * 0.3, Math.sin(a) * r);
      this.q.setFromEuler(this.e.set(a, a * 1.3, 0)); this.s.set(1, 1, 1);
      this.m4.compose(this.v, this.q, this.s); this.debris.setMatrixAt(i, this.m4);
    }
    this.debris.instanceMatrix.needsUpdate = true;
    // sedot & lempar musuh
    const E = h.enemies;
    this.tick -= dt;
    const n = E.query(this.tx, this.tz, 9 * grow);
    for (let q = 0; q < n; q++) {
      const j = E.qres[q];
      const ex = this.tx - E.px[j], ez = this.tz - E.pz[j], ed = Math.hypot(ex, ez) || 1;
      if (E.py[j] < 0.5) { E.px[j] += (ex / ed) * 7 * dt + (-ez / ed) * 5 * dt; E.pz[j] += (ez / ed) * 7 * dt + (ex / ed) * 5 * dt; }
      if (this.tick <= 0 && ed < 3.2) {
        const real = E.hit(j, 18, -ez, ex, 12, false);
        if (real > 0 && Math.random() < 0.15) h.fx.pop(E.px[j], 2.5, E.pz[j], 'WHOOSH!', 0.8, '#bfe3ff');
      }
    }
    if (this.tick <= 0) this.tick = 0.3;
    // pemain
    const pdx = this.tx - h.px, pdz = this.tz - h.pz, pd = Math.hypot(pdx, pdz);
    if (pd < 9 * grow && pd > 0.5) h.push((pdx / pd) * 2.6 * dt, (pdz / pd) * 2.6 * dt);
    if (pd < 3 * grow) h.hurt(4, this.tx, this.tz);
  }

  private updTsunami(dt: number, h: DisasterHost) {
    h.setWind(0.7);
    this.wpos += 9 * dt;
    const along = this.wpos;
    // ombak bergerak; orientasi: muka ombak menghadap arah (wdx, wdz)
    this.wave.position.set(this.wdx * along, 0, this.wdz * along);
    this.wave.rotation.y = Math.atan2(-this.wdz, this.wdx);
    const intro = Math.min(1, (along + MAP_HALF + 18) / 8);
    this.wave.scale.set(1, intro * (1 + Math.sin(h.time * 5) * 0.03), 1);
    this.band.visible = false;
    // buih di puncak
    const W = MAP_HALF * 2 + 20;
    for (let i = 0; i < 120; i++) {
      const lat = -W / 2 + (i / 119) * W;
      const bob = Math.sin(h.time * 4 + i * 0.8) * 0.35;
      // posisi lokal ombak: x = maju, z = lebar
      const lx = 1.2 + Math.sin(i * 1.7) * 0.9, ly = 5.1 + bob;
      const sc = 0.55 + ((i * 37) % 10) / 16;
      this.m4.makeScale(sc, sc * 0.8, sc); this.m4.setPosition(lx, ly, lat); // ruang lokal ombak
      this.foam.setMatrixAt(i, this.m4);
    }
    this.foam.instanceMatrix.needsUpdate = true;
    // musuh tersapu
    const E = h.enemies;
    for (let i = 0; i < E.count; i++) {
      if (E.alive[i] !== 1 || this.stamp[i]) continue;
      const s = E.px[i] * this.wdx + E.pz[i] * this.wdz;
      if (s < along + 2.5 && s > along - 3) {
        this.stamp[i] = 1;
        E.hit(i, 220, this.wdx, this.wdz, 16, false);
        if (Math.random() < 0.06) h.fx.pop(E.px[i], 2, E.pz[i], 'SPLASH!', 1, '#8fd3ef');
      }
    }
    // pemain: lompat tinggi / dash / di gua = aman
    const ps = h.px * this.wdx + h.pz * this.wdz;
    if (!this.hitPlayer && ps < along + 2.2 && ps > along - 2.5) {
      if (h.py > 1.3 || h.dashing || inDungeon(h.px, h.pz)) { this.hitPlayer = true; h.fx.pop(h.px, 3, h.pz, 'NICE!', 1.2, '#8fd3ef'); }
      else { this.hitPlayer = true; h.hurt(25, h.px - this.wdx, h.pz - this.wdz); h.push(this.wdx * 6, this.wdz * 6); h.fx.pop(h.px, 2.6, h.pz, 'BYURR!', 1.4, '#4fa3d1'); }
    }
    if (along > MAP_HALF + 20) this.finish(h);
  }

  private updMeteor(dt: number, h: DisasterHost) {
    h.setWind(0.25);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.t > 1.3) {
      this.spawnT = 0.4;
      const m = this.meteors.find((x) => !x.live);
      if (m) {
        // sebagian ke kerumunan musuh, sebagian acak di sekitar pemain
        let x = h.px + (Math.random() * 2 - 1) * 14, z = h.pz + (Math.random() * 2 - 1) * 14;
        if (Math.random() < 0.5) { const j = h.enemies.nearest(h.px, h.pz, 16); if (j >= 0) { x = h.enemies.px[j]; z = h.enemies.pz[j]; } }
        x = THREE.MathUtils.clamp(x, -MAP_HALF + 2, MAP_HALF - 2); z = THREE.MathUtils.clamp(z, -MAP_HALF + 2, MAP_HALF - 2);
        m.x = x; m.z = z; m.t = 1.2; m.live = true; m.m.visible = true;
        h.fx.telegraph('circle', x, z, 3, 1.2);
      }
    }
    for (const m of this.meteors) {
      if (!m.live) continue;
      m.t -= dt;
      const k = Math.max(0, m.t / 1.2);
      m.m.position.set(m.x + k * 10, k * 26, m.z - k * 6);
      m.m.rotation.set(-0.35, 0, -0.95);
      m.m.children[0].rotation.x += dt * 8;
      if (m.t <= 0) {
        m.live = false; m.m.visible = false;
        const E = h.enemies, n = E.query(m.x, m.z, 3);
        for (let q = 0; q < n; q++) { const j = E.qres[q]; E.hit(j, 60, E.px[j] - m.x, E.pz[j] - m.z, 9, false); }
        h.fx.ring(m.x, m.z, 3.4, 0.4, '#ff8a3c', { thick: 0.35 });
        h.fx.burst(m.x, 0.6, m.z, 16, '#ffb547', 10, 1.3);
        h.fx.pop(m.x, 2.4, m.z, 'KABOOM!', 1.3, '#ff8a3c');
        h.fx.shake(0.25); h.sfx('boom');
        if (Math.hypot(h.px - m.x, h.pz - m.z) < 3 && h.py < 1) h.hurt(20, m.x, m.z);
      }
    }
  }

  /** teks HUD: sisa waktu */
  remain() { return this.phase === 'active' && this.kind !== 'tsunami' ? Math.ceil(this.t) : this.phase === 'warn' ? Math.ceil(this.t) : 0; }
}
