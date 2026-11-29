import * as THREE from 'three';
import { makeToon, makeOutline } from './toon';
import { Ribbons, RibbonStyle } from './ribbons';
import { paint, merge, mat4 } from './geo';
import type { Enemies } from './enemies';
import { type FX, CK } from './fx';
import { t } from './i18n';

export interface Stats {
  dmg: number; area: number; cd: number; proj: number; kb: number; crit: number; critDmg: number; dur: number;
  maxHp: number; armor: number; regen: number; speed: number; magnet: number; xpMul: number; luck: number;
  /** PRD v0.5 E6: level Spell Vamp (0–3) */
  vampLv: number;
}
export const baseStats = (): Stats => ({ dmg: 1, area: 1, cd: 1, proj: 0, kb: 1, crit: 0.05, critDmg: 1.5, dur: 1, maxHp: 0, armor: 0, regen: 0, speed: 1, magnet: 2.6, xpMul: 1, luck: 0, vampLv: 0 });

export interface Ctx {
  t: number; px: number; pz: number; py: number; faceX: number; faceZ: number;
  stats: Stats; dmgBonus: number; elemMul: number; projSpeedMul: number;
  enemies: Enemies; fx: FX; proj: Projectiles;
  onDamage(i: number, dmg: number, crit: boolean): void;
  sfx(name: string): void;
  onSwing(): void;
}

export function rollDmg(base: number, c: Ctx): [number, boolean] {
  const crit = Math.random() < c.stats.crit;
  return [base * c.stats.dmg * (1 + c.dmgBonus) * (crit ? c.stats.critDmg : 1), crit];
}
export function strike(c: Ctx, i: number, base: number, dirX: number, dirZ: number, kb: number) {
  const [d, crit] = rollDmg(base, c);
  const real = c.enemies.hit(i, d, dirX, dirZ, kb * c.stats.kb, crit);
  if (real > 0) c.onDamage(i, real, crit);
}
function explodeAt(c: Ctx, x: number, z: number, r: number, dmg: number, kb: number, color: string) {
  const E = c.enemies;
  const n = E.query(x, z, r);
  for (let q = 0; q < n; q++) { const j = E.qres[q]; strike(c, j, dmg, E.px[j] - x, E.pz[j] - z, kb); }
  c.fx.ring(x, z, r, 0.3, color, { thick: 0.3 });
  c.fx.burst(x, 0.6, z, 6, color, 6, 1);
  c.fx.comic(r > 1.8 ? CK.Burst : CK.BurstW, x, 0.9, z, r * 1.1, 0.3);
}

// ---------------- Proyektil pemain ----------------
export const enum PJ { Arrow = 0, Orb = 1, Axe = 2, SkyArrow = 3, Wave = 4, Star = 5 }

// gaya pita swoosh (PRD v0.8)
const RS_ARROW: RibbonStyle = { w: 0.13, len: 3.2, fill: '#fff3d1', core: '#ffffff', streaks: true };
const RS_FIRE: RibbonStyle = { w: 0.16, len: 3.4, fill: '#ff9a3d', core: '#fff1a8', streaks: true };
const RS_ORB: RibbonStyle = { w: 0.3, len: 2.6, fill: '#b07cff', core: '#f3e6ff', streaks: true };
const RS_STAR: RibbonStyle = { w: 0.32, len: 2.8, fill: '#ffd23f', core: '#ffffff' };

export class Projectiles {
  max = 600;
  x = new Float32Array(this.max); y = new Float32Array(this.max); z = new Float32Array(this.max);
  vx = new Float32Array(this.max); vy = new Float32Array(this.max); vz = new Float32Array(this.max);
  life = new Float32Array(this.max); dmg = new Float32Array(this.max); kb = new Float32Array(this.max); pierce = new Int16Array(this.max);
  kind = new Uint8Array(this.max); alive = new Uint8Array(this.max); t = new Float32Array(this.max); size = new Float32Array(this.max);
  flags = new Uint8Array(this.max); // bit0 meledak, bit1 berantai, bit2 bintang
  target = new Int32Array(this.max);
  hitStamp: Float32Array;
  meshes: THREE.InstancedMesh[] = [];
  private head = 0;
  private rib: Ribbons;
  constructor(scene: THREE.Scene, maxEnemies: number) {
    this.rib = new Ribbons(scene, this.max, maxEnemies > 400 ? 200 : 110);
    this.hitStamp = new Float32Array(maxEnemies + 80);
    const arrow = merge([
      paint(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 4), '#c99a5c', mat4(0, 0, 0, Math.PI / 2)),
      paint(new THREE.ConeGeometry(0.06, 0.16, 4), '#e6ebf2', mat4(0, 0, 0.5, Math.PI / 2)),
      paint(new THREE.BoxGeometry(0.14, 0.01, 0.16), '#e2422d', mat4(0, 0, -0.4)),
    ]);
    const geos = [
      arrow,
      paint(new THREE.IcosahedronGeometry(0.28, 1), '#b07cff'),
      merge([paint(new THREE.BoxGeometry(0.7, 0.07, 0.07), '#8a5a32', mat4(0, 0, 0)), paint(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 8, 1, false, 0, Math.PI), '#e6ebf2', mat4(0.32, 0, 0, Math.PI / 2, 0, 0))]),
      arrow.clone().rotateX(Math.PI / 2),
      paint(new THREE.TorusGeometry(0.9, 0.12, 4, 14, Math.PI), '#bff3ff', mat4(0, 0, 0, Math.PI / 2, 0, Math.PI / 2)),
      paint(new THREE.OctahedronGeometry(0.2, 0), '#ffd23f'),
    ];
    geos.forEach((g, k) => {
      const glow = k === 1 || k === 4 || k === 5;
      const m = new THREE.InstancedMesh(g, makeToon({ vertexColors: true, rim: 0.8, halftone: 0.3, emissive: glow ? 0.7 : 0 }), this.max);
      const o = new THREE.InstancedMesh(g, makeOutline(1.8), this.max); o.instanceMatrix = m.instanceMatrix; o.frustumCulled = false; m.add(o);
      m.count = 0; m.frustumCulled = false;
      scene.add(m); this.meshes.push(m);
    });
  }
  reset() { this.alive.fill(0); }
  spawn(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, dmg: number, kb: number, pierce: number, size = 1, flags = 0, target = -1): number {
    for (let k = 0; k < this.max; k++) {
      const i = (this.head + k) % this.max;
      if (this.alive[i]) continue;
      this.head = i + 1;
      this.kind[i] = kind; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
      this.life[i] = life; this.dmg[i] = dmg; this.kb[i] = kb; this.pierce[i] = pierce; this.alive[i] = 1; this.t[i] = 0; this.size[i] = size; this.flags[i] = flags; this.target[i] = target;
      this.rib.reset(i, x, y, z);
      return i;
    }
    return -1;
  }

  update(dt: number, c: Ctx) {
    const E = c.enemies;
    const cnt = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      const k = this.kind[i];
      this.t[i] += dt; this.life[i] -= dt;
      if (k === PJ.Axe && this.t[i] > 0.45) {
        const dx = c.px - this.x[i], dz = c.pz - this.z[i], d = Math.hypot(dx, dz) || 1;
        this.vx[i] += ((dx / d) * 16 - this.vx[i]) * Math.min(1, dt * 5); this.vz[i] += ((dz / d) * 16 - this.vz[i]) * Math.min(1, dt * 5);
        if (d < 1 && this.t[i] > 0.6) { this.alive[i] = 0; continue; }
      }
      if (k === PJ.Orb) {
        // bola sihir mengejar target
        let tg = this.target[i];
        if (tg < 0 || E.alive[tg] !== 1) { tg = E.nearest(this.x[i], this.z[i], 14); this.target[i] = tg; }
        if (tg >= 0) {
          const dx = E.px[tg] - this.x[i], dz = E.pz[tg] - this.z[i], d = Math.hypot(dx, dz) || 1;
          const sp = 13 * c.projSpeedMul;
          this.vx[i] += ((dx / d) * sp - this.vx[i]) * Math.min(1, dt * 6); this.vz[i] += ((dz / d) * sp - this.vz[i]) * Math.min(1, dt * 6);
        }
      }
      if (k === PJ.SkyArrow) this.vy[i] -= 40 * dt;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt; this.z[i] += this.vz[i] * dt;
      if ((k === PJ.Arrow || k === PJ.Orb || k === PJ.SkyArrow) && dt > 0) this.rib.push(i, this.x[i], this.y[i], this.z[i]);
      if (this.life[i] <= 0) {
        if (k === PJ.Orb) this.burstOrb(i, c);
        this.alive[i] = 0; continue;
      }
      if (k === PJ.SkyArrow) {
        if (this.y[i] <= 0.15) {
          const n = E.query(this.x[i], this.z[i], 1.3 * c.stats.area);
          for (let q = 0; q < n; q++) { const j = E.qres[q]; strike(c, j, this.dmg[i], E.px[j] - this.x[i], E.pz[j] - this.z[i], this.kb[i]); }
          c.fx.burst(this.x[i], 0.3, this.z[i], 3, '#c99a5c', 4, 0.7);
          this.alive[i] = 0; continue;
        }
      } else {
        const r = (k === PJ.Axe ? 0.9 : k === PJ.Wave ? 1.1 : k === PJ.Orb ? 0.55 : 0.4) * this.size[i];
        const n = E.query(this.x[i], this.z[i], r);
        for (let q = 0; q < n; q++) {
          const j = E.qres[q];
          if (k === PJ.Axe || k === PJ.Wave) { if (c.t - this.hitStamp[j] < 0.3) continue; this.hitStamp[j] = c.t; }
          if (E.py[j] > 4) continue;
          if (k === PJ.Orb) { this.burstOrb(i, c); this.alive[i] = 0; break; }
          strike(c, j, this.dmg[i], this.vx[i], this.vz[i], this.kb[i]);
          c.fx.burst(this.x[i], 0.6, this.z[i], 2, '#ffffff', 4, 0.6);
          if (k === PJ.Arrow && (this.flags[i] & 1)) explodeAt(c, this.x[i], this.z[i], 1.5 * c.stats.area, this.dmg[i] * 0.4, 3, '#ffb547');
          if (k !== PJ.Axe && k !== PJ.Wave) { this.pierce[i]--; if (this.pierce[i] < 0) { this.alive[i] = 0; break; } }
        }
      }
    }
    this.rib.begin();
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      const k = this.kind[i]; const m = this.meshes[k]; const o = cnt[k]++ * 16;
      if (k === PJ.Arrow || k === PJ.Orb || k === PJ.SkyArrow) {
        const st = k === PJ.Orb ? (this.flags[i] & 4 ? RS_STAR : RS_ORB) : this.flags[i] & 1 ? RS_FIRE : RS_ARROW;
        this.rib.draw(i, st);
        // kepulan asap & kilau kecil di ekor (dibatasi anggaran sprite komik)
        if (dt > 0 && Math.random() < dt * (k === PJ.Orb ? 9 : 6)) {
          if (k === PJ.Orb) c.fx.comic(CK.Star, this.x[i] - this.vx[i] * 0.05, this.y[i], this.z[i] - this.vz[i] * 0.05, 0.45 * this.size[i], 0.35, false, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, st.fill);
          else c.fx.comic(CK.Puff, this.x[i] - this.vx[i] * 0.06, this.y[i], this.z[i] - this.vz[i] * 0.06, 0.55, 0.32, false, 0, 0.6, 0, '#ffffff');
        }
      }
      const e = m.instanceMatrix.array as Float32Array;
      let yaw = Math.atan2(this.vx[i], this.vz[i]);
      const s = this.size[i];
      if (k === PJ.Axe || k === PJ.Star) yaw = this.t[i] * 20;
      const c1 = Math.cos(yaw), s1 = Math.sin(yaw);
      e[o] = c1 * s; e[o + 1] = 0; e[o + 2] = -s1 * s; e[o + 3] = 0;
      e[o + 4] = 0; e[o + 5] = s; e[o + 6] = 0; e[o + 7] = 0;
      e[o + 8] = s1 * s; e[o + 9] = 0; e[o + 10] = c1 * s; e[o + 11] = 0;
      e[o + 12] = this.x[i]; e[o + 13] = this.y[i]; e[o + 14] = this.z[i]; e[o + 15] = 1;
    }
    for (let k = 0; k < this.meshes.length; k++) { const m = this.meshes[k]; m.count = cnt[k]; (m.children[0] as THREE.InstancedMesh).count = cnt[k]; m.instanceMatrix.needsUpdate = true; }
  }

  private burstOrb(i: number, c: Ctx) {
    const x = this.x[i], z = this.z[i];
    explodeAt(c, x, z, 2.2 * c.stats.area * this.size[i], this.dmg[i], 4, '#b07cff');
    c.sfx('pop');
    if (this.flags[i] & 2) {
      // ledakan berantai kecil
      for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28; explodeAt(c, x + Math.cos(a) * 2, z + Math.sin(a) * 2, 1.4 * c.stats.area, this.dmg[i] * 0.5, 2, '#d8b4ff'); }
    }
    if (this.flags[i] & 4) for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.4; this.spawn(PJ.Star, x, 0.8, z, Math.cos(a) * 14, 0, Math.sin(a) * 14, 0.6, this.dmg[i] * 0.5, 2, 2); }
  }
}

// ---------------- Definisi senjata ----------------
export type LvStep = ['dmg' | 'area' | 'cd' | 'proj' | 'kb' | 'pierce' | 'speed' | 'tick', number] | ['l8', 0];
export interface WeaponDef { id: string; color: string; start?: boolean; relic?: string; levels: LvStep[]; }

export const WEAPONS: WeaponDef[] = [
  { id: 'spear', color: '#c99a5c', start: true, relic: 'ironboot', levels: [['dmg', 20], ['area', 15], ['cd', 10], ['kb', 25], ['dmg', 20], ['area', 15], ['l8', 0]] },
  { id: 'sword', color: '#d7dee8', start: true, relic: 'whetstone', levels: [['dmg', 20], ['area', 15], ['cd', 10], ['kb', 25], ['dmg', 20], ['area', 15], ['l8', 0]] },
  { id: 'bow', color: '#8a5a32', start: true, relic: 'twin', levels: [['dmg', 20], ['proj', 1], ['cd', 10], ['proj', 1], ['pierce', 1], ['proj', 1], ['l8', 0]] },
  { id: 'staff', color: '#b07cff', start: true, relic: 'scroll', levels: [['dmg', 20], ['area', 15], ['proj', 1], ['cd', 10], ['dmg', 25], ['area', 15], ['l8', 0]] },
  { id: 'axe', color: '#9aa4b2', levels: [['dmg', 20], ['proj', 1], ['area', 25], ['cd', 10], ['proj', 1], ['dmg', 25], ['l8', 0]] },
  { id: 'fairy', color: '#ffe066', levels: [['proj', 1], ['dmg', 25], ['proj', 1], ['area', 20], ['proj', 1], ['speed', 0], ['l8', 0]] },
  { id: 'lute', color: '#e2422d', levels: [['area', 15], ['dmg', 25], ['cd', 12], ['kb', 30], ['area', 15], ['dmg', 25], ['l8', 0]] },
  { id: 'thunder', color: '#7ff3ff', levels: [['proj', 2], ['dmg', 20], ['cd', 10], ['proj', 2], ['dmg', 25], ['proj', 1], ['l8', 0]] },
  { id: 'arrowrain', color: '#c99a5c', levels: [['proj', 2], ['dmg', 20], ['area', 20], ['proj', 3], ['cd', 15], ['dmg', 25], ['l8', 0]] },
  { id: 'holy', color: '#fff3b0', levels: [['area', 15], ['dmg', 25], ['area', 15], ['tick', 0], ['dmg', 25], ['area', 15], ['l8', 0]] },
];
export const lvText = (s: LvStep, id: string) => s[0] === 'l8' ? t('w.' + id + '.l8') : t('lv.' + s[0], { v: s[1] });

/** PRD v0.5 E5: tier toko (kumulatif) */
export const TIER_DMG = [1, 1.12, 1.2544, 1.2544, 1.4426, 1.8032];
export const TIER_CD = [1, 1, 1.08, 1.08, 1.1664, 1.1664];
export const TIER_COST = [40, 80, 150, 260, 420];
// v0.7: dinerf (dulu 3/5/7% & maks 2/3/4 HP/s)
export const VAMP = [{ pct: 0, cap: 0 }, { pct: 0.015, cap: 0.8 }, { pct: 0.025, cap: 1.3 }, { pct: 0.035, cap: 2 }];

export abstract class Weapon {
  level = 1;
  /** tier toko 0–5 (PRD v0.5) */
  tier = 0;
  get projTier() { return this.def.levels.some((l) => l[0] === 'proj'); }
  timer = 0.4;
  evolved = false;
  constructor(public def: WeaponDef) {}
  abstract update(dt: number, c: Ctx): void;
  dispose(_scene: THREE.Scene) { /* default: tidak ada objek scene */ }
  /** jumlah langkah level-up bertipe tertentu yang sudah dicapai */
  sum(kind: string) {
    let s = 0; for (let l = 2; l <= this.level; l++) { const st = this.def.levels[l - 2]; if (st[0] === kind) s += st[1]; }
    if (kind === 'proj' && this.tier >= 3 && this.projTier) s += 1;
    return s;
  }
  mul(kind: string) {
    let m = 1 + this.sum(kind) / 100;
    if (kind === 'dmg') m *= TIER_DMG[this.tier];
    else if (kind === 'cd') m *= TIER_CD[this.tier];
    else if (kind === 'area' && this.tier >= 3 && !this.projTier) m *= 1.15;
    return m;
  }
  get l8() { return this.level >= 8; }
  get evoMul() { return this.evolved ? (this.def.id === 'bow' ? 1.6 : this.def.id === 'staff' ? 1.7 : 1.8) : 1; }
}

function aimNearest(c: Ctx, r: number): [number, number, number] {
  const j = c.enemies.nearest(c.px, c.pz, r);
  if (j < 0) return [-1, c.faceX, c.faceZ];
  const dx = c.enemies.px[j] - c.px, dz = c.enemies.pz[j] - c.pz, l = Math.hypot(dx, dz) || 1;
  return [j, dx / l, dz / l];
}

class FlashMesh {
  m: THREE.Mesh; t = 0;
  constructor(scene: THREE.Scene, g: THREE.BufferGeometry, color: string) {
    this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.m.visible = false; this.m.renderOrder = 3; scene.add(this.m);
  }
  show(dur = 0.16) { this.t = dur; this.m.visible = true; }
  tick(dt: number) { if (this.t > 0) { this.t -= dt; (this.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, this.t / 0.16); if (this.t <= 0) this.m.visible = false; } }
}

class Spear extends Weapon {
  private fl: FlashMesh[] = [];
  private patches: { x: number; z: number; t: number; tick: number }[] = [];
  constructor(d: WeaponDef, scene: THREE.Scene) {
    super(d);
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5);
    for (let k = 0; k < 3; k++) this.fl.push(new FlashMesh(scene, g, '#fff7d6'));
  }
  dispose(s: THREE.Scene) { this.fl.forEach((f) => s.remove(f.m)); }
  update(dt: number, c: Ctx) {
    this.fl.forEach((f) => f.tick(dt));
    for (let k = this.patches.length - 1; k >= 0; k--) {
      const p = this.patches[k]; p.t -= dt; p.tick -= dt;
      if (p.tick <= 0) { p.tick = 0.4; const n = c.enemies.query(p.x, p.z, 1.3); for (let q = 0; q < n; q++) strike(c, c.enemies.qres[q], 6, 0, 0, 0); c.fx.burst(p.x, 0.3, p.z, 2, '#ff7a1a', 2, 0.9); }
      if (p.t <= 0) this.patches.splice(k, 1);
    }
    this.timer -= dt; if (this.timer > 0) return;
    const len = (this.l8 ? 10 : 7.5) * this.mul('area') * c.stats.area, wid = 1.3 * this.mul('area') * Math.sqrt(c.stats.area); // v0.8: jangkauan 5→7,5 m (L8 7→10)
    const [j, fx, fz] = aimNearest(c, len + 1.5);
    if (j < 0) { this.timer = 0.15; return; }
    this.timer = (1.0 / 1.1) / this.mul('cd') * c.stats.cd; // v0.8: laju serang ×1,1
    const dmg = 20 * this.mul('dmg') * this.evoMul, kb = 6 * this.mul('kb');
    const base = Math.atan2(fx, fz);
    const dirs = this.l8 ? [-0.35, 0, 0.35] : [0];
    let hits = 0;
    dirs.forEach((off, k) => {
      const a = base + off, dx = Math.sin(a), dz = Math.cos(a);
      const n = c.enemies.query(c.px + dx * len / 2, c.pz + dz * len / 2, len / 2 + 0.5);
      for (let q = 0; q < n; q++) {
        const e = c.enemies.qres[q];
        const rx = c.enemies.px[e] - c.px, rz = c.enemies.pz[e] - c.pz;
        const along = rx * dx + rz * dz, side = Math.abs(rx * dz - rz * dx);
        if (along < -0.3 || along > len || side > wid / 2 + c.enemies.radius(e) * 0.6) continue;
        strike(c, e, dmg, dx, dz, kb); hits++;
      }
      const f = this.fl[k]; f.m.position.set(c.px, 0.9 + c.py, c.pz); f.m.rotation.y = a; f.m.scale.set(wid * 0.5, 1, len); f.show();
      if (this.evolved) for (let p = 1; p <= 3; p++) this.patches.push({ x: c.px + dx * len * p / 3.5, z: c.pz + dz * len * p / 3.5, t: 2, tick: 0 });
    });
    c.fx.comic(CK.Star, c.px + fx * len * 0.9, 1.0 + c.py, c.pz + fz * len * 0.9, 1.2, 0.2, true);
    c.onSwing(); c.sfx('thrust');
    if (hits >= 5) { c.fx.pop(c.px + fx * 3, 1.6, c.pz + fz * 3, 'STAB!', 1); c.fx.shake(0.06); }
  }
}

class Sword extends Weapon {
  private arc: FlashMesh;
  constructor(d: WeaponDef, scene: THREE.Scene) {
    super(d);
    const g = new THREE.RingGeometry(0.55, 1, 24, 1, -Math.PI * 0.55, Math.PI * 1.1); g.rotateX(-Math.PI / 2);
    this.arc = new FlashMesh(scene, g, '#e6f4ff');
  }
  dispose(s: THREE.Scene) { s.remove(this.arc.m); }
  update(dt: number, c: Ctx) {
    this.arc.tick(dt);
    if (this.arc.t > 0) this.arc.m.position.set(c.px, 0.9 + c.py, c.pz);
    this.timer -= dt; if (this.timer > 0) return;
    const area = 3.0 * this.mul('area') * c.stats.area;
    const [j, fx, fz] = aimNearest(c, area + 2);
    if (j < 0) { this.timer = 0.15; return; }
    this.timer = 1.05 / this.mul('cd') * c.stats.cd;
    const dmg = 24 * this.mul('dmg') * this.evoMul, kb = 8 * this.mul('kb');
    const full = this.l8;
    const n = c.enemies.query(c.px, c.pz, area);
    let hits = 0;
    for (let q = 0; q < n; q++) {
      const e = c.enemies.qres[q];
      const dx = c.enemies.px[e] - c.px, dz = c.enemies.pz[e] - c.pz;
      if (!full && dx * fx + dz * fz < -0.25 * Math.hypot(dx, dz)) continue;
      strike(c, e, dmg, dx, dz, kb); hits++;
    }
    this.arc.m.scale.setScalar(area); this.arc.m.rotation.y = Math.atan2(-fz, fx) + (full ? c.t * 7 : 0);
    if (full) this.arc.m.scale.set(area, 1, area);
    this.arc.show();
    if (full) {
      c.fx.ring(c.px, c.pz, area * 1.1, 0.3, '#e6f4ff', { thick: 0.18 });
      const waves = this.evolved ? [-0.4, 0, 0.4] : [0];
      for (const off of waves) { const a = Math.atan2(fz, fx) + off; c.proj.spawn(PJ.Wave, c.px, 0.9, c.pz, Math.cos(a) * 16, 0, Math.sin(a) * 16, 0.6 * c.stats.dur, dmg * 0.6, 4, 999, c.stats.area); }
    }
    c.fx.comic(CK.Slash, c.px + fx * 1.4, 1.1 + c.py, c.pz + fz * 1.4, area * 1.1, 0.22, true);
    c.onSwing(); c.sfx('slash');
    if (hits >= 4) { c.fx.pop(c.px + fx * 2, 1.6, c.pz + fz * 2, 'SLASH!', 1 + Math.min(0.5, hits * 0.04)); c.fx.shake(Math.min(0.2, 0.03 + hits * 0.01)); }
  }
}

class Bow extends Weapon {
  private rainT = 3;
  update(dt: number, c: Ctx) {
    if (this.evolved) {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        this.rainT = 3;
        const j = c.enemies.nearest(c.px, c.pz, 16);
        if (j >= 0) for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 3.5; c.proj.spawn(PJ.SkyArrow, c.enemies.px[j] + Math.cos(a) * r, 10 + Math.random() * 3, c.enemies.pz[j] + Math.sin(a) * r, 0, -10, 0, 3, 18 * this.evoMul, 2, 0); }
      }
    }
    this.timer -= dt; if (this.timer > 0) return;
    const count = 1 + this.sum('proj') + c.stats.proj;
    let skip = -1, fired = 0;
    for (let k = 0; k < count; k++) {
      const j = c.enemies.nearest(c.px, c.pz, 26, k > 0 ? skip : -1);
      let dx: number, dz: number;
      if (j >= 0) { dx = c.enemies.px[j] - c.px; dz = c.enemies.pz[j] - c.pz; skip = j; } else if (k === 0) { this.timer = 0.2; return; } else { dx = c.faceX; dz = c.faceZ; }
      const a = Math.atan2(dz, dx) + (k > 0 && j < 0 ? (k - count / 2) * 0.2 : 0);
      const sp = 26 * c.projSpeedMul;
      c.proj.spawn(PJ.Arrow, c.px, 1.0 + c.py, c.pz, Math.cos(a) * sp, 0, Math.sin(a) * sp, 1.2, 14 * this.mul('dmg') * this.evoMul, 3, 1 + this.sum('pierce'), 1, this.l8 ? 1 : 0);
      fired++;
    }
    this.timer = 0.7 / this.mul('cd') * c.stats.cd;
    if (fired) {
      c.onSwing(); c.sfx('bow');
      // tembakan ala komik: garis hentak + kepulan di busur
      c.fx.comic(CK.Lines, c.px + c.faceX * 0.6, 1.0 + c.py, c.pz + c.faceZ * 0.6, 1.3, 0.16, false);
      c.fx.comic(CK.Puff, c.px + c.faceX * 0.5, 1.0 + c.py, c.pz + c.faceZ * 0.5, 0.8, 0.3, false, c.faceX * 1.5, 0.4, c.faceZ * 1.5, '#ffffff');
    }
  }
}

class Staff extends Weapon {
  update(dt: number, c: Ctx) {
    this.timer -= dt; if (this.timer > 0) return;
    const j = c.enemies.nearest(c.px, c.pz, 18);
    if (j < 0) { this.timer = 0.2; return; }
    this.timer = 1.2 / this.mul('cd') * c.stats.cd;
    const count = (this.l8 ? 3 : 1) + this.sum('proj') + c.stats.proj;
    const dmg = 18 * this.mul('dmg') * this.evoMul * c.elemMul;
    const fl = (this.l8 ? 2 : 0) | (this.evolved ? 4 : 0);
    for (let k = 0; k < count; k++) {
      const a = Math.atan2(c.enemies.pz[j] - c.pz, c.enemies.px[j] - c.px) + (k - (count - 1) / 2) * 0.7;
      c.proj.spawn(PJ.Orb, c.px, 1.6 + c.py, c.pz, Math.cos(a) * 9, 0, Math.sin(a) * 9, 2.2, dmg, 4, 0, this.mul('area'), fl, j);
    }
    c.onSwing(); c.sfx('cast');
    // rapalan ala komik: semburan + bintang di ujung tongkat
    c.fx.comic(CK.Burst, c.px, 1.7 + c.py, c.pz, 1.1, 0.2, false, 0, 0, 0, this.evolved ? '#ffd23f' : '#c77dff');
    for (let k = 0; k < 3; k++) c.fx.comic(CK.Star, c.px, 1.8 + c.py, c.pz, 0.5, 0.45, false, (Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4, '#f3e6ff');
  }
}

class Axe extends Weapon {
  update(dt: number, c: Ctx) {
    this.timer -= dt; if (this.timer > 0) return;
    this.timer = 1.5 / this.mul('cd') * c.stats.cd;
    const count = 1 + this.sum('proj') + c.stats.proj;
    const dmg = 15 * this.mul('dmg');
    const size = this.mul('area') * (this.l8 ? 1.6 : 1) * c.stats.area;
    const [, fx, fz] = aimNearest(c, 20);
    const base = Math.atan2(fz, fx);
    for (let k = 0; k < count; k++) { const a = base + (k - (count - 1) / 2) * 0.6; c.proj.spawn(PJ.Axe, c.px, 1.0 + c.py, c.pz, Math.cos(a) * 20, 0, Math.sin(a) * 20, 3 * c.stats.dur, dmg, 3, 999, size); }
    c.sfx('whoosh');
  }
}

class Fairy extends Weapon {
  private mesh: THREE.InstancedMesh;
  private stamp: Float32Array;
  constructor(d: WeaponDef, private scene: THREE.Scene, maxE: number) {
    super(d);
    const g = merge([
      paint(new THREE.SphereGeometry(0.17, 10, 8), '#fff6a8', mat4(0, 0, 0)),
      paint(new THREE.SphereGeometry(0.16, 6, 4), '#bff3ff', mat4(0.17, 0.08, -0.05, 0, 0, 0.5, 1, 0.35, 0.8)),
      paint(new THREE.SphereGeometry(0.16, 6, 4), '#bff3ff', mat4(-0.17, 0.08, -0.05, 0, 0, -0.5, 1, 0.35, 0.8)),
    ]);
    this.mesh = new THREE.InstancedMesh(g, makeToon({ vertexColors: true, rim: 0.6, emissive: 0.6, glow: 1 }), 12);
    const o = new THREE.InstancedMesh(g, makeOutline(1.6), 12); o.instanceMatrix = this.mesh.instanceMatrix; this.mesh.add(o);
    this.mesh.frustumCulled = false; o.frustumCulled = false;
    scene.add(this.mesh);
    this.stamp = new Float32Array(maxE + 80);
  }
  dispose(s: THREE.Scene) { s.remove(this.mesh); }
  private m4 = new THREE.Matrix4();
  update(_dt: number, c: Ctx) {
    const n = Math.min(12, 2 + this.sum('proj') + (this.l8 ? 2 : 0) + c.stats.proj);
    const R = 2.6 * this.mul('area') * c.stats.area;
    const spd = this.level >= 7 ? 4.2 : 3.0;
    const dmg = 8 * this.mul('dmg');
    for (let k = 0; k < n; k++) {
      const a = c.t * spd + (k / n) * Math.PI * 2;
      const x = c.px + Math.cos(a) * R, z = c.pz + Math.sin(a) * R, y = 1.2 + c.py + Math.sin(c.t * 8 + k) * 0.2;
      this.m4.makeRotationY(-a); this.m4.setPosition(x, y, z);
      this.mesh.setMatrixAt(k, this.m4);
      const cnt = c.enemies.query(x, z, 0.5);
      for (let q = 0; q < cnt; q++) {
        const j = c.enemies.qres[q];
        if (c.t - this.stamp[j] < 0.45) continue;
        this.stamp[j] = c.t;
        strike(c, j, dmg, c.enemies.px[j] - c.px, c.enemies.pz[j] - c.pz, 2);
        c.enemies.vx[j] *= 0.5; c.enemies.vz[j] *= 0.5;
      }
    }
    this.mesh.count = n; (this.mesh.children[0] as THREE.InstancedMesh).count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

class Lute extends Weapon {
  private queue: number[] = [];
  update(dt: number, c: Ctx) {
    const area = 7 * this.mul('area') * c.stats.area;
    const dmg = 10 * this.mul('dmg'), kb = 9 * this.mul('kb');
    for (let k = this.queue.length - 1; k >= 0; k--) {
      this.queue[k] -= dt;
      if (this.queue[k] > 0) continue;
      this.queue.splice(k, 1);
      const n = c.enemies.query(c.px, c.pz, area);
      for (let q = 0; q < n; q++) { const j = c.enemies.qres[q]; strike(c, j, dmg, c.enemies.px[j] - c.px, c.enemies.pz[j] - c.pz, kb); }
      c.fx.ring(c.px, c.pz, area, 0.4, '#ff5fa2', { thick: 0.22, y: 0.5 });
      c.fx.ring(c.px, c.pz, area * 0.75, 0.4, '#ffd23f', { thick: 0.12, y: 0.3 });
      c.fx.pop(c.px, 2.6, c.pz, '♪ TRING!', 1.1, '#ff5fa2');
      c.fx.shake(0.1); c.sfx('lute');
    }
    this.timer -= dt; if (this.timer > 0) return;
    this.timer = 2.2 / this.mul('cd') * c.stats.cd;
    if (c.enemies.nearest(c.px, c.pz, area) < 0) { this.timer = 0.3; return; }
    this.queue.push(0);
    if (this.l8) this.queue.push(0.26);
  }
}

class Thunder extends Weapon {
  update(dt: number, c: Ctx) {
    this.timer -= dt; if (this.timer > 0) return;
    this.timer = 1.6 / this.mul('cd') * c.stats.cd;
    const jumps = 4 + this.sum('proj');
    const strikes = 1 + Math.floor(c.stats.proj / 2);
    const dmg0 = 16 * this.mul('dmg') * c.elemMul;
    const decay = this.l8 ? 1 : 0.9;
    let any = false;
    for (let s = 0; s < strikes; s++) {
      let cur = c.enemies.nearest(c.px, c.pz, 14);
      if (cur < 0) break;
      any = true;
      const pts = [c.px, 1.4 + c.py, c.pz];
      let dmg = dmg0, prev = -1;
      for (let k = 0; k < jumps && cur >= 0; k++) {
        pts.push(c.enemies.px[cur], 0.7 + c.enemies.py[cur], c.enemies.pz[cur]);
        strike(c, cur, dmg, c.enemies.px[cur] - c.px, c.enemies.pz[cur] - c.pz, 1);
        dmg *= decay;
        const nxt = c.enemies.nearest(c.enemies.px[cur], c.enemies.pz[cur], 6, cur);
        prev = cur; cur = nxt === prev ? -1 : nxt;
      }
      c.fx.bolt(pts);
    }
    if (any) c.sfx('zap'); else this.timer = 0.25;
  }
}

class ArrowRain extends Weapon {
  update(dt: number, c: Ctx) {
    this.timer -= dt; if (this.timer > 0) return;
    this.timer = 2.8 / this.mul('cd') * c.stats.cd;
    const count = 6 + this.sum('proj') + (this.l8 ? 6 : 0) + c.stats.proj;
    const dmg = 20 * this.mul('dmg');
    const spread = 3 * this.mul('area') * c.stats.area;
    const j = c.enemies.nearest(c.px, c.pz, 16);
    if (j < 0) { this.timer = 0.3; return; }
    const n = c.enemies.query(c.enemies.px[j], c.enemies.pz[j], 6, false);
    const pick = c.enemies.qres[(Math.random() * n) | 0];
    const cx = c.enemies.px[pick], cz = c.enemies.pz[pick];
    for (let k = 0; k < count; k++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * spread; c.proj.spawn(PJ.SkyArrow, cx + Math.cos(a) * r, 9 + Math.random() * 3, cz + Math.sin(a) * r, 0, -8, 0, 3, dmg, 2, 0); }
  }
}

class Holy extends Weapon {
  private disc: THREE.Mesh;
  constructor(d: WeaponDef, scene: THREE.Scene) {
    super(d);
    const g = new THREE.CircleGeometry(1, 36); g.rotateX(-Math.PI / 2);
    this.disc = new THREE.Mesh(g, makeToon({ color: '#fff3b0', emissive: 0.7, transparent: true, opacity: 0.3, halftone: 0 }));
    this.disc.renderOrder = 1; scene.add(this.disc);
    const rg = new THREE.RingGeometry(0.93, 1, 48); rg.rotateX(-Math.PI / 2);
    this.disc.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false })));
  }
  dispose(s: THREE.Scene) { s.remove(this.disc); }
  update(dt: number, c: Ctx) {
    const r = 3 * this.mul('area') * c.stats.area;
    this.disc.position.set(c.px, 0.06, c.pz);
    this.disc.scale.setScalar(r * (1 + Math.sin(c.t * 3) * 0.03));
    this.timer -= dt; if (this.timer > 0) return;
    this.timer = (this.level >= 5 ? 0.38 : 0.5) * c.stats.cd;
    const dmg = 6 * this.mul('dmg');
    const n = c.enemies.query(c.px, c.pz, r);
    for (let q = 0; q < n; q++) {
      const j = c.enemies.qres[q];
      if (this.l8) c.enemies.vuln[j] = Math.max(c.enemies.vuln[j], 0.6);
      strike(c, j, dmg, c.enemies.px[j] - c.px, c.enemies.pz[j] - c.pz, 1.5);
    }
    if (Math.random() < 0.5) c.fx.burst(c.px + (Math.random() - 0.5) * r, 0.3, c.pz + (Math.random() - 0.5) * r, 2, '#fff3b0', 1.5, 1.2);
  }
}

export function makeWeapon(id: string, scene: THREE.Scene, maxE: number): Weapon {
  const d = WEAPONS.find((w) => w.id === id)!;
  switch (id) {
    case 'spear': return new Spear(d, scene);
    case 'sword': return new Sword(d, scene);
    case 'bow': return new Bow(d);
    case 'staff': return new Staff(d);
    case 'axe': return new Axe(d);
    case 'fairy': return new Fairy(d, scene, maxE);
    case 'lute': return new Lute(d);
    case 'thunder': return new Thunder(d);
    case 'arrowrain': return new ArrowRain(d);
    default: return new Holy(d, scene);
  }
}

// ---------------- Relik (pasif) ----------------
export interface RelicDef { id: string; key: string; v: number; fmt: 'pct' | 'flat' | 'none'; apply: (s: Stats, m: number) => void; max?: number; epic?: boolean }
export const RELICS: RelicDef[] = [
  { id: 'whetstone', key: 'rd.dmg', v: 8, fmt: 'pct', apply: (s, m) => { s.dmg += 0.08 * m; } },
  { id: 'eagle', key: 'rd.crit', v: 4, fmt: 'pct', apply: (s, m) => { s.crit += 0.04 * m; } },
  { id: 'fang', key: 'rd.critDmg', v: 15, fmt: 'pct', apply: (s, m) => { s.critDmg += 0.15 * m; } },
  { id: 'hourglass', key: 'rd.cd', v: 6, fmt: 'pct', apply: (s, m) => { s.cd = Math.max(0.4, s.cd - 0.06 * m); } },
  { id: 'scroll', key: 'rd.area', v: 10, fmt: 'pct', apply: (s, m) => { s.area += 0.1 * m; } },
  { id: 'twin', key: 'rd.proj', v: 1, fmt: 'none', apply: (s) => { s.proj += 1; }, max: 3 },
  { id: 'ironboot', key: 'rd.kb', v: 15, fmt: 'pct', apply: (s, m) => { s.kb += 0.15 * m; } },
  { id: 'heart', key: 'rd.hp', v: 15, fmt: 'flat', apply: (s, m) => { s.maxHp += 15 * m; } },
  { id: 'potion', key: 'rd.regen', v: 0.3, fmt: 'flat', apply: (s, m) => { s.regen += 0.3 * m; } },
  { id: 'shield', key: 'rd.armor', v: 1, fmt: 'flat', apply: (s, m) => { s.armor += Math.max(1, Math.round(m)); } },
  { id: 'windboot', key: 'rd.speed', v: 6, fmt: 'pct', apply: (s, m) => { s.speed += 0.06 * m; } },
  { id: 'magnet', key: 'rd.magnet', v: 20, fmt: 'pct', apply: (s, m) => { s.magnet *= 1 + 0.2 * m; } },
  { id: 'tome', key: 'rd.xp', v: 8, fmt: 'pct', apply: (s, m) => { s.xpMul += 0.08 * m; } },
  { id: 'clover', key: 'rd.luck', v: 8, fmt: 'pct', apply: (s, m) => { s.luck += 0.08 * m; } },
  // PRD v0.5 E6: hanya keluar sebagai kartu EPIK
  { id: 'vamp', key: 'rd.vamp', v: 0, fmt: 'none', apply: (s) => { s.vampLv = Math.min(3, s.vampLv + 1); }, max: 3, epic: true },
];
export function relicDesc(r: RelicDef, m: number) {
  if (r.fmt === 'none') return t(r.key);
  const v = r.id === 'shield' ? Math.max(1, Math.round(m)) : r.fmt === 'flat' && r.v < 1 ? (r.v * m).toFixed(1) : Math.round(r.v * m);
  return t(r.key, { v });
}
