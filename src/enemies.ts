import * as THREE from 'three';
import { makeToon, makeOutline } from './toon';
import { Ribbons, RibbonStyle } from './ribbons';
import type { FX } from './fx';
import { CK } from './comic';
import { skeletonGeo, dogGeo, bombSkullGeo, bulldogGeo, archerGeo, crateGeo, boneKingGeo, cerberusGeo, lichGeo, dragonGeo, dogArcherGeo, batGeo, pumpkinMageGeo, foxGeo, golemGeo, ghostGeo, setModelLod } from './enemyModels';
import { World } from './world';

export const enum ET { Skel = 0, Dog = 1, Bomb = 2, Bulldog = 3, Archer = 4, Crate = 5, B0 = 6, B1 = 7, B2 = 8, B3 = 9, DogArcher = 10, Bat = 11, Mage = 12, Fox = 13, Golem = 14, Ghost = 15 }
export const isBoss = (t: number) => t >= 6 && t <= 9;
export const NTYPES = 16;
/** durasi animasi mati boss sebelum meledak (detik) */
export const BOSS_DIE = 1.7;
/** PRD v0.6: musuh terbang (melewati rintangan, digambar melayang) */
export const isFlyer = (t: number) => t === 11 || t === 15;

export interface EnemyDef { hp: number; speed: number; weight: number; dmg: number; r: number; xp: number; scale: number; anim: { speed: number; amp: number } }
export const DEFS: EnemyDef[] = [
  { hp: 10, speed: 3.0, weight: 0.5, dmg: 6, r: 0.4, xp: 1, scale: 1.15, anim: { speed: 10, amp: 0.1 } },
  { hp: 12, speed: 5.4, weight: 0.6, dmg: 5, r: 0.4, xp: 1, scale: 1.0, anim: { speed: 18, amp: 0.07 } },
  { hp: 16, speed: 3.3, weight: 0.8, dmg: 0, r: 0.45, xp: 2, scale: 1.0, anim: { speed: 8, amp: 0.14 } },
  { hp: 120, speed: 2.4, weight: 8, dmg: 12, r: 0.8, xp: 5, scale: 1.0, anim: { speed: 6, amp: 0.08 } },
  { hp: 14, speed: 3.0, weight: 0.6, dmg: 4, r: 0.4, xp: 2, scale: 1.15, anim: { speed: 9, amp: 0.1 } },
  { hp: 14, speed: 0, weight: 3, dmg: 0, r: 0.55, xp: 0, scale: 1.0, anim: { speed: 0, amp: 0 } },
  { hp: 4500, speed: 3.0, weight: 9999, dmg: 22, r: 1.15, xp: 0, scale: 2.4, anim: { speed: 5, amp: 0.06 } },
  { hp: 6750, speed: 3.6, weight: 9999, dmg: 24, r: 1.25, xp: 0, scale: 2.0, anim: { speed: 8, amp: 0.05 } },
  { hp: 8250, speed: 2.6, weight: 9999, dmg: 18, r: 1.05, xp: 0, scale: 2.1, anim: { speed: 3, amp: 0.05 } },
  { hp: 11250, speed: 3.2, weight: 9999, dmg: 28, r: 1.25, xp: 0, scale: 1.9, anim: { speed: 4, amp: 0.04 } },
  { hp: 16, speed: 4.2, weight: 0.6, dmg: 4, r: 0.4, xp: 2, scale: 1.0, anim: { speed: 12, amp: 0.08 } },
  // PRD v0.6 F5
  { hp: 5, speed: 6.0, weight: 0.3, dmg: 3, r: 0.32, xp: 1, scale: 1.1, anim: { speed: 22, amp: 0.12 } }, // Kelelawar Daun
  { hp: 30, speed: 3.0, weight: 0.7, dmg: 4, r: 0.42, xp: 3, scale: 1.1, anim: { speed: 7, amp: 0.08 } }, // Penyihir Labu
  { hp: 26, speed: 5.4, weight: 0.5, dmg: 6, r: 0.38, xp: 3, scale: 1.05, anim: { speed: 16, amp: 0.08 } }, // Rubah Salju
  { hp: 260, speed: 1.7, weight: 9999, dmg: 14, r: 0.9, xp: 10, scale: 1.6, anim: { speed: 4, amp: 0.05 } }, // Golem Lumut
  { hp: 40, speed: 3.6, weight: 0.5, dmg: 7, r: 0.4, xp: 4, scale: 1.15, anim: { speed: 3, amp: 0.1 } }, // Hantu Lentera
];
/** radius terbesar musuh non-boss (elite ×1,9) — bantalan pencarian spasial */
const MAX_R = Math.max(...DEFS.map((d, t) => (t >= 6 && t <= 9 ? 0 : d.r * 1.9))) + 0.05;

export type TeleKind = 'circle' | 'line' | 'cone';
export interface EnemyEvents {
  onKill(i: number, type: number, x: number, z: number, elite: boolean): void;
  onHurtPlayer(dmg: number, fromX: number, fromZ: number): void;
  onExplode(x: number, z: number, r: number): void;
  onTelegraph(kind: TeleKind, x: number, z: number, r: number, t: number, dx?: number, dz?: number): void;
  onSlam(x: number, z: number, r: number, dmg: number): void;
  onShoot(kind: number, x: number, y: number, z: number, vx: number, vz: number, dmg: number): void;
  onBossIntroEnd(type: number, x: number, z: number): void;
  onBossFx(name: string, x: number, z: number): void;
  onBowl(x: number, z: number): void;
  onWallHit(x: number, z: number): void;
}

export class Enemies {
  readonly max: number;
  px: Float32Array; pz: Float32Array; py: Float32Array;
  vx: Float32Array; vz: Float32Array; vy: Float32Array;
  hp: Float32Array; maxhp: Float32Array; flash: Float32Array; kbImm: Float32Array; spin: Float32Array; yaw: Float32Array;
  fuse: Float32Array; dmgCd: Float32Array; lastDmg: Float32Array; bowl: Uint8Array; vuln: Float32Array; corpse: Float32Array; sc: Float32Array; shootT: Float32Array;
  type: Uint8Array; alive: Uint8Array; elite: Uint8Array;
  /** 1 = bagian dari Luapan Kawanan (PRD v0.6 F4) */
  swarm!: Uint8Array;
  private time = 0;
  ox: Float32Array; oy: Float32Array; oz: Float32Array; // posisi langkah sebelumnya (interpolasi render)
  alpha = 1;
  aliveCount = 0;
  count = 0;
  meshes: THREE.InstancedMesh[] = [];
  outlines: (THREE.InstancedMesh | null)[] = [];
  private flashAttr: THREE.InstancedBufferAttribute[] = [];
  private free: number[] = [];
  globalSlow = 1;
  /** PRD v0.5: pengali kecepatan per wave & buru musuh sisa */
  spdMul = 1; rush = false;
  waveTag!: Uint16Array;
  dmgMul = 1;
  night = false;
  bossDmgMul = 1;
  archerRange = 11;
  // boss
  bossIndex = -1; bossType = -1; bossIntro = 0; bossEnraged = false;
  private bt = [0, 0, 0, 0]; private bState = 0; private bTx = 0; private bTz = 0; private bDx = 0; private bDz = 0; private bTimer = 0; private bAng = 0;
  private cell = 2;
  private gN: number;
  private cellStart: Int32Array; private cellCount: Int32Array; private cellItems: Int32Array;
  qres: Int32Array;
  private tmp = { x: 0, z: 0 };
  private plx = 0; private plz = 0;

  constructor(maxEnemies: number, public world: World, private ev: EnemyEvents, outline: boolean, scene: THREE.Scene) {
    this.max = maxEnemies + 70;
    const N = this.max;
    const F = () => new Float32Array(N);
    this.px = F(); this.pz = F(); this.py = F(); this.ox = F(); this.oy = F(); this.oz = F(); this.vx = F(); this.vz = F(); this.vy = F(); this.hp = F(); this.maxhp = F();
    this.flash = F(); this.kbImm = F(); this.spin = F(); this.yaw = F(); this.fuse = F(); this.dmgCd = F(); this.lastDmg = F();
    this.vuln = F(); this.corpse = F(); this.sc = F(); this.shootT = F();
    this.bowl = new Uint8Array(N); this.waveTag = new Uint16Array(N); this.type = new Uint8Array(N); this.alive = new Uint8Array(N); this.elite = new Uint8Array(N); this.swarm = new Uint8Array(N);
    this.gN = 96; // grid lokal 192 m di sekitar pemain (musuh selalu ≤ 58 m)
    this.cellStart = new Int32Array(this.gN * this.gN + 1);
    this.cellCount = new Int32Array(this.gN * this.gN);
    this.cellItems = new Int32Array(N);
    this.qres = new Int32Array(N);
    setModelLod(maxEnemies <= 400 ? 0.7 : 1); // tier rendah: ±35% segitiga lebih sedikit
    const geos = [skeletonGeo(), dogGeo(), bombSkullGeo(), bulldogGeo(), archerGeo(), crateGeo(), boneKingGeo(), cerberusGeo(), lichGeo(), dragonGeo(), dogArcherGeo(), batGeo(), pumpkinMageGeo(), foxGeo(), golemGeo(), ghostGeo()];
    setModelLod(1);
    const caps = [N, Math.ceil(N * 0.5), Math.ceil(N * 0.3), Math.ceil(N * 0.2), Math.ceil(N * 0.25), 60, 1, 1, 1, 1, Math.ceil(N * 0.2), Math.ceil(N * 0.45), Math.ceil(N * 0.15), Math.ceil(N * 0.25), Math.ceil(N * 0.08), Math.ceil(N * 0.12)];
    geos.forEach((g, t) => {
      const cap = caps[t];
      const fa = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); fa.setUsage(THREE.DynamicDrawUsage);
      const pa = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      for (let i = 0; i < cap; i++) pa.array[i] = Math.random() * 6.28;
      g.setAttribute('aFlash', fa); g.setAttribute('aPhase', pa);
      const boss = isBoss(t);
      const m = new THREE.InstancedMesh(g, makeToon({ vertexColors: true, flash: true, anim: DEFS[t].anim, rim: boss ? 0.8 : 0.25 }), cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color(1, 1, 1));
      m.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.frustumCulled = false;
      scene.add(m);
      this.meshes.push(m); this.flashAttr.push(fa);
      if (outline || boss) {
        const o = new THREE.InstancedMesh(g, makeOutline(boss ? 3 : 1.7, DEFS[t].anim), cap);
        o.instanceMatrix = m.instanceMatrix; o.count = 0; o.frustumCulled = false;
        scene.add(o); this.outlines.push(o);
      } else this.outlines.push(null);
    });
  }

  reset() {
    this.alive.fill(0); this.count = 0; this.aliveCount = 0; this.free.length = 0; this.bossIndex = -1; this.bossType = -1; this.globalSlow = 1; this.bossIntro = 0; this.spdMul = 1; this.rush = false;
  }

  spawn(type: number, x: number, z: number, elite = false, hpMul = 1, tag = 0): number {
    let i: number;
    if (this.free.length) i = this.free.pop()!;
    else if (this.count < this.max) i = this.count++;
    else return -1;
    const d = DEFS[type];
    this.type[i] = type; this.alive[i] = 1; this.elite[i] = elite ? 1 : 0; this.waveTag[i] = tag; this.swarm[i] = 0;
    this.px[i] = x; this.pz[i] = z; this.py[i] = 0; this.ox[i] = x; this.oz[i] = z; this.oy[i] = 0; this.vx[i] = 0; this.vz[i] = 0; this.vy[i] = 0;
    const hp = d.hp * hpMul * (elite ? 8 : 1);
    this.hp[i] = hp; this.maxhp[i] = hp; this.flash[i] = 0; this.kbImm[i] = 0; this.spin[i] = 0; this.yaw[i] = Math.random() * 6.28;
    this.fuse[i] = 0; this.dmgCd[i] = 0; this.bowl[i] = 0; this.vuln[i] = 0; this.corpse[i] = 0; this.shootT[i] = type === ET.Ghost ? 3 + Math.random() * 3 : 1 + Math.random() * 2;
    this.sc[i] = d.scale * (elite ? 1.9 : 1);
    if (type !== ET.Crate) this.aliveCount++;
    if (isBoss(type)) {
      this.bossIndex = i; this.bossType = type; this.bossIntro = 1.6; this.bossEnraged = false; this.bState = 0; this.bt = [3, 7, 9, 5];
      if (type === ET.B1) this.py[i] = 26; // jatuh dari langit
      if (type === ET.B3) this.py[i] = 16;
      if (type === ET.B0) this.py[i] = -3; // bangkit dari tanah
    }
    return i;
  }

  radius(i: number) { return DEFS[this.type[i]].r * (this.elite[i] ? 1.9 : 1); }

  hit(i: number, dmg: number, dirX: number, dirZ: number, kb: number, crit: boolean): number {
    if (this.alive[i] !== 1) return 0;
    const t = this.type[i];
    if (isBoss(t) && this.bossIntro > 0) return 0;
    if (this.vuln[i] > 0) dmg *= 1.3;
    if (t === ET.Golem && dmg < 20) dmg *= 0.65; // kulit batu: pukulan kecil berkurang 35%
    this.hp[i] -= dmg;
    this.flash[i] = crit ? 1 : 0.85;
    this.lastDmg[i] = dmg;
    if (kb > 0 && this.kbImm[i] <= 0 && t !== ET.Crate && t !== ET.Golem && !isBoss(t)) {
      const w = DEFS[t].weight * (this.elite[i] ? 3 : 1);
      const v = (kb * 1.2) / w;
      const l = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / l, nz = dirZ / l;
      if (v > 6) {
        const ang = 0.44 + Math.random() * 0.35;
        const vv = Math.min(v, 22);
        this.vx[i] = nx * vv * Math.cos(ang); this.vz[i] = nz * vv * Math.cos(ang);
        this.vy[i] = vv * Math.sin(ang) + 3;
        this.kbImm[i] = 0.4; this.bowl[i] = 0;
      } else { this.vx[i] += nx * Math.min(v, 10); this.vz[i] += nz * Math.min(v, 10); }
    }
    if (isBoss(t) && !this.bossEnraged && this.hp[i] < this.maxhp[i] * 0.5) { this.bossEnraged = true; this.ev.onBossFx('enrage', this.px[i], this.pz[i]); }
    if (this.hp[i] <= 0) this.kill(i, dirX, dirZ);
    return dmg;
  }

  kill(i: number, dirX = 0, dirZ = 0) {
    if (this.alive[i] !== 1) return;
    const t = this.type[i];
    this.alive[i] = 2;
    this.corpse[i] = isBoss(t) ? BOSS_DIE : 0.55; this.fuse[i] = 0;
    const l = Math.hypot(dirX, dirZ) || 1;
    if (this.py[i] <= 0.01 && !isBoss(t)) { this.vx[i] = (dirX / l) * 7; this.vz[i] = (dirZ / l) * 7; this.vy[i] = 7; }
    if (isBoss(t)) { this.vx[i] = 0; this.vz[i] = 0; this.vy[i] = 0; this.flash[i] = 1; }
    if (t !== ET.Crate) this.aliveCount--;
    if (isBoss(t)) { this.bossIndex = -1; this.bossType = -1; }
    this.ev.onKill(i, t, this.px[i], this.pz[i], this.elite[i] === 1);
  }

  private release(i: number) { this.alive[i] = 0; this.free.push(i); }

  private hx = 96; private hz = 96;
  private buildHash(plx: number, plz: number) {
    this.hx = 96 - Math.round(plx); this.hz = 96 - Math.round(plz);
    const cc = this.cellCount, cs = this.cellStart, gN = this.gN, ox = this.hx, oz = this.hz, inv = 1 / this.cell;
    cc.fill(0);
    for (let i = 0; i < this.count; i++) {
      if (this.alive[i] !== 1) continue;
      const gx = Math.min(gN - 1, Math.max(0, ((this.px[i] + ox) * inv) | 0));
      const gz = Math.min(gN - 1, Math.max(0, ((this.pz[i] + oz) * inv) | 0));
      cc[gz * gN + gx]++;
    }
    let acc = 0;
    for (let c = 0; c < gN * gN; c++) { cs[c] = acc; acc += cc[c]; }
    cs[gN * gN] = acc;
    cc.fill(0);
    for (let i = 0; i < this.count; i++) {
      if (this.alive[i] !== 1) continue;
      const gx = Math.min(gN - 1, Math.max(0, ((this.px[i] + ox) * inv) | 0));
      const gz = Math.min(gN - 1, Math.max(0, ((this.pz[i] + oz) * inv) | 0));
      const c = gz * gN + gx;
      this.cellItems[cs[c] + cc[c]++] = i;
    }
  }

  query(x: number, z: number, r: number, includeCrates = true): number {
    const gN = this.gN, ox = this.hx, oz = this.hz, inv = 1 / this.cell;
    // v0.7.1: bantalan = radius musuh non-boss terbesar (dulu 3 m → 25 sel; kini ±9 sel)
    const P = MAX_R;
    const x0 = Math.max(0, ((x - r - P + ox) * inv) | 0), x1 = Math.min(gN - 1, ((x + r + P + ox) * inv) | 0);
    const z0 = Math.max(0, ((z - r - P + oz) * inv) | 0), z1 = Math.min(gN - 1, ((z + r + P + oz) * inv) | 0);
    let n = 0;
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const c = gz * gN + gx;
      for (let k = this.cellStart[c], e = k + this.cellCount[c]; k < e; k++) {
        const i = this.cellItems[k];
        if (this.alive[i] !== 1) continue;
        if (!includeCrates && this.type[i] === ET.Crate) continue;
        const rr = r + this.radius(i);
        const dx = this.px[i] - x, dz = this.pz[i] - z;
        if (dx * dx + dz * dz <= rr * rr) this.qres[n++] = i;
      }
    }
    // boss besar bisa di luar sel tetangga
    const b = this.bossIndex;
    if (b >= 0 && this.alive[b] === 1) {
      let has = false; for (let k = 0; k < n; k++) if (this.qres[k] === b) { has = true; break; }
      if (!has) { const rr = r + this.radius(b); const dx = this.px[b] - x, dz = this.pz[b] - z; if (dx * dx + dz * dz <= rr * rr && this.py[b] < 4) this.qres[n++] = b; }
    }
    return n;
  }

  nearest(x: number, z: number, maxR: number, skip = -1): number {
    let best = -1, bd = maxR * maxR;
    const n = this.query(x, z, maxR, false);
    for (let k = 0; k < n; k++) {
      const i = this.qres[k]; if (i === skip) continue;
      if (this.py[i] > 4) continue;
      const dx = this.px[i] - x, dz = this.pz[i] - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  update(dt: number, plx: number, plz: number, ply: number) {
    this.plx = plx; this.plz = plz; this.time += dt;
    this.ox.set(this.px); this.oy.set(this.py); this.oz.set(this.pz);
    this.buildHash(plx, plz);
    const G = 26;
    for (let i = 0; i < this.count; i++) {
      const st = this.alive[i];
      if (st === 0) continue;
      const t = this.type[i];
      this.flash[i] = Math.max(0, this.flash[i] - dt * 9);
      if (st === 2 && isBoss(t)) {
        // v0.7: boss sekarat — goyang, berkedip, bengkak, lalu meledak
        this.corpse[i] -= dt; this.fuse[i] -= dt;
        const pr = 1 - this.corpse[i] / BOSS_DIE;
        this.spin[i] = Math.sin(this.time * (10 + pr * 18)) * (0.08 + pr * 0.22);
        if (this.fuse[i] <= 0) { this.fuse[i] = 0.22 - pr * 0.12; this.flash[i] = 1; this.ev.onBossFx('dying', this.px[i] + (Math.random() - 0.5) * 3, this.pz[i] + (Math.random() - 0.5) * 3); }
        if (this.corpse[i] <= 0) { this.ev.onBossFx('explode', this.px[i], this.pz[i]); this.release(i); }
        continue;
      }
      if (st === 2) {
        this.corpse[i] -= dt;
        this.px[i] += this.vx[i] * dt; this.pz[i] += this.vz[i] * dt;
        this.vy[i] -= G * dt; this.py[i] = Math.max(0, this.py[i] + this.vy[i] * dt);
        this.spin[i] += dt * (isBoss(t) ? 3 : 14);
        if (this.corpse[i] <= 0) this.release(i);
        continue;
      }
      const d = DEFS[t];
      this.kbImm[i] -= dt; this.dmgCd[i] -= dt; this.vuln[i] -= dt;
      const dx = plx - this.px[i], dz = plz - this.pz[i];
      const dist = Math.hypot(dx, dz) || 0.001;
      if (isBoss(t)) { this.bossUpdate(i, dt, dist, ply); continue; }
      const airborne = this.py[i] > 0.001 || this.vy[i] > 0;
      if (airborne) {
        this.vy[i] -= G * dt;
        this.py[i] += this.vy[i] * dt;
        this.spin[i] += dt * 9.4;
        if (this.py[i] <= 0) {
          this.py[i] = 0;
          if (this.vy[i] < -6) this.vy[i] = -this.vy[i] * 0.3; else { this.vy[i] = 0; this.spin[i] = 0; }
        }
        const hs = Math.hypot(this.vx[i], this.vz[i]);
        if (hs > 8 && this.bowl[i] < 3) {
          const n = this.query(this.px[i], this.pz[i], this.radius(i) + 0.3, false);
          for (let k = 0; k < n && this.bowl[i] < 3; k++) {
            const j = this.qres[k]; if (j === i || this.py[j] > 0.3 || isBoss(this.type[j])) continue;
            this.bowl[i]++;
            this.hit(j, Math.max(2, this.lastDmg[i] * 0.3), this.vx[i], this.vz[i], 7, false);
            this.ev.onBowl(this.px[j], this.pz[j]);
          }
        }
      }
      const fr = Math.exp(-(airborne ? 1.2 : 6) * dt);
      this.vx[i] *= fr; this.vz[i] *= fr;
      let mx = 0, mz = 0;
      if (!airborne && d.speed > 0) {
        let sp = d.speed * this.globalSlow * this.spdMul * (this.elite[i] ? 0.9 : 1) * (this.rush && this.waveTag[i] ? 1.4 : 1);
        let dirS = 1;
        if (t === ET.Bomb) {
          if (dist < 2.2 || this.fuse[i] > 0) { this.fuse[i] += dt; sp *= 0.2; this.sc[i] = 1 + this.fuse[i] * 0.9; this.flash[i] = Math.max(this.flash[i], Math.sin(this.fuse[i] * 30) > 0 ? 0.7 : 0); }
          if (this.fuse[i] > 0.65) { this.explode(i); continue; }
        }
        if (t === ET.Dog) {
          // PRD D4: lari santai 5,4 lalu sprint 0,6 s (6,8) tiap 4–6 s saat dekat
          this.shootT[i] -= dt;
          if (this.fuse[i] > 0) { this.fuse[i] -= dt; sp = 6.8 * this.globalSlow * (this.elite[i] ? 0.9 : 1); }
          else if (this.shootT[i] <= 0 && dist < 7) { this.fuse[i] = 0.6; this.shootT[i] = 4 + Math.random() * 2; }
        }
        if (t === ET.DogArcher) {
          // PRD D5: jaga jarak 8–10 m sambil menyamping, berhenti 0,35 s ("!") lalu memanah
          if (this.fuse[i] > 0) {
            this.fuse[i] -= dt; sp = 0; this.flash[i] = Math.max(this.flash[i], 0.25);
            if (this.fuse[i] <= 0) {
              const a0 = Math.atan2(dz, dx), n = this.night ? 2 : 1;
              for (let k = 0; k < n; k++) { const a = a0 + (n > 1 ? (k - 0.5) * 0.3 : 0); this.ev.onShoot(0, this.px[i], 0.8, this.pz[i], Math.cos(a) * 11, Math.sin(a) * 11, 7 * this.dmgMul); }
              this.shootT[i] = 2.4;
            }
          } else {
            if (dist < 8) dirS = -0.8; else if (dist < 10) dirS = 0;
            this.shootT[i] -= dt;
            if (this.shootT[i] <= 0 && dist < 14) { this.fuse[i] = 0.35; this.ev.onBossFx('aim', this.px[i], this.pz[i]); }
          }
          if (dirS === 0 && sp > 0) { // menyamping (arah berganti per individu)
            const sd = (i & 1 ? 1 : -1) * (Math.sin(this.shootT[i] * 1.7 + i) > -0.3 ? 1 : -1);
            mx = (-dz / dist) * sp * 0.7 * sd; mz = (dx / dist) * sp * 0.7 * sd;
          }
        }
        // ---------- PRD v0.6 F5 ----------
        if (t === ET.Bat) {
          // kepakan zig-zag ringan
          const w = Math.sin(this.time * 5 + i * 1.7) * 0.55;
          mx = (-dz / dist) * sp * w; mz = (dx / dist) * sp * w;
        } else if (t === ET.Mage) {
          // jaga jarak 9–12 m, tanda "!" lalu 3 bola api menyebar
          if (this.fuse[i] > 0) {
            this.fuse[i] -= dt; sp = 0; this.flash[i] = Math.max(this.flash[i], 0.3);
            if (this.fuse[i] <= 0) {
              const a0 = Math.atan2(dz, dx);
              for (let k = -1; k <= 1; k++) { const a = a0 + k * 0.32; this.ev.onShoot(1, this.px[i], 0.9, this.pz[i], Math.cos(a) * 7, Math.sin(a) * 7, 8 * this.dmgMul); }
              this.shootT[i] = 3.2;
            }
          } else {
            if (dist < 9) dirS = -0.8; else if (dist < 12) dirS = 0.15;
            this.shootT[i] -= dt;
            if (this.shootT[i] <= 0 && dist < 16) { this.fuse[i] = 0.45; this.ev.onBossFx('aim', this.px[i], this.pz[i]); }
          }
        } else if (t === ET.Fox) {
          // lari zig-zag, tiap 3 s menerjang 0,3 s
          this.shootT[i] -= dt;
          if (this.fuse[i] > 0) { this.fuse[i] -= dt; sp = 9 * this.globalSlow; }
          else {
            if (this.shootT[i] <= 0 && dist < 9) { this.fuse[i] = 0.3; this.shootT[i] = 3; this.ev.onBossFx('lunge', this.px[i], this.pz[i]); }
            const w = Math.sin(this.time * 4 + i) * 0.75;
            mx = (-dz / dist) * sp * w; mz = (dx / dist) * sp * w;
          }
        } else if (t === ET.Golem) {
          this.shootT[i] -= dt;
          if (this.shootT[i] <= 0) { this.shootT[i] = 1.1; if (dist < 14) this.ev.onBossFx('stomp', this.px[i], this.pz[i]); }
        } else if (t === ET.Ghost) {
          // tiap 5 s muncul di sisi lain pemain
          this.shootT[i] -= dt;
          if (this.shootT[i] <= 0 && dist > 4 && dist < 18) {
            this.shootT[i] = 5;
            this.ev.onBossFx('boo', this.px[i], this.pz[i]);
            this.world.clampOpen(plx + (dx / dist) * 5, plz + (dz / dist) * 5, 1, this.tmp);
            this.px[i] = this.ox[i] = this.tmp.x; this.pz[i] = this.oz[i] = this.tmp.z;
            this.ev.onBossFx('boo2', this.px[i], this.pz[i]);
            continue;
          }
        }
        if (t === ET.Archer) {
          // jaga jarak lalu menembak
          const R = this.archerRange;
          if (dist < R - 2) dirS = -0.7; else if (dist < R + 1) dirS = 0;
          this.shootT[i] -= dt;
          if (this.shootT[i] <= 0 && dist < R + 5) {
            this.shootT[i] = 2.8;
            this.ev.onShoot(0, this.px[i], 1.0, this.pz[i], (dx / dist) * 11, (dz / dist) * 11, 8 * this.dmgMul);
          }
        }
        // PRD v0.5 E2: musuh sisa wave berhenti menjaga jarak & langsung memburu
        const rushing = this.rush && this.waveTag[i] > 0;
        if (rushing) { dirS = 1; if (t === ET.DogArcher) { mx = 0; mz = 0; } }
        if (rushing || !(t === ET.DogArcher && dirS === 0)) { mx += (dx / dist) * sp * dirS; mz += (dz / dist) * sp * dirS; }
        this.yaw[i] = Math.atan2(dx, dz);
      }
      let nx = this.px[i] + (mx + this.vx[i]) * dt;
      let nz = this.pz[i] + (mz + this.vz[i]) * dt;
      if (!airborne) {
        const r = this.radius(i);
        const n = this.query(nx, nz, r + 0.15, true);
        let pushX = 0, pushZ = 0, cnt = 0;
        for (let k = 0; k < n && cnt < 6; k++) {
          const j = this.qres[k]; if (j === i || this.py[j] > 0.5 || isBoss(this.type[j])) continue;
          const ox = nx - this.px[j], oz = nz - this.pz[j];
          const dd = Math.hypot(ox, oz) || 0.01;
          const overlap = r + this.radius(j) - dd;
          if (overlap > 0) { const wj = this.type[j] === ET.Crate ? 1 : 0.5; pushX += (ox / dd) * overlap * wj; pushZ += (oz / dd) * overlap * wj; cnt++; }
        }
        nx += pushX; nz += pushZ;
      }
      const hs2 = Math.hypot(this.vx[i], this.vz[i]);
      const preX = nx, preZ = nz;
      if (isFlyer(t)) { if (this.world.isOpen(nx, nz, 0.5)) { this.tmp.x = nx; this.tmp.z = nz; } else this.world.clampOpen(nx, nz, 0.5, this.tmp); }
      else this.world.resolve(nx, nz, this.radius(i) * 0.8, this.py[i], this.tmp);
      if (airborne && hs2 > 7 && (Math.abs(this.tmp.x - preX) + Math.abs(this.tmp.z - preZ)) > 0.05) {
        this.vx[i] *= -0.3; this.vz[i] *= -0.3;
        this.hit(i, this.lastDmg[i] * 0.2 + 1, -this.vx[i], -this.vz[i], 0, false);
        this.ev.onWallHit(this.tmp.x, this.tmp.z);
      }
      this.px[i] = this.tmp.x; this.pz[i] = this.tmp.z;
      if (d.dmg > 0 && !airborne && this.dmgCd[i] <= 0) {
        const rr = this.radius(i) + 0.55;
        if (dist < rr && Math.abs(ply) < 1.2) { this.ev.onHurtPlayer(d.dmg * this.dmgMul * (this.elite[i] ? 2 : 1), this.px[i], this.pz[i]); this.dmgCd[i] = 0.6; }
      }
      if (t !== ET.Crate && dist > 58) {
        const a = Math.random() * Math.PI * 2;
        this.world.clampOpen(plx + Math.cos(a) * 30, plz + Math.sin(a) * 30, 2, this.tmp);
        this.px[i] = this.tmp.x; this.pz[i] = this.tmp.z; this.ox[i] = this.tmp.x; this.oz[i] = this.tmp.z;
      }
    }
  }

  private explode(i: number) {
    const x = this.px[i], z = this.pz[i];
    this.ev.onExplode(x, z, 3);
    const n = this.query(x, z, 3, true);
    for (let k = 0; k < n; k++) { const j = this.qres[k]; if (j !== i && !isBoss(this.type[j])) this.hit(j, 22, this.px[j] - x, this.pz[j] - z, 8, false); }
    this.kill(i);
  }

  private summon(type: number, n: number, x: number, z: number, r: number, hpMul: number) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.28;
      this.world.resolve(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5, 0, this.tmp);
      this.spawn(type, this.tmp.x, this.tmp.z, false, hpMul);
    }
  }

  // ---------------- 4 BOSS ----------------
  private bossUpdate(i: number, dt: number, dist: number, ply: number) {
    const t = this.type[i];
    const plx = this.plx, plz = this.plz;
    const dx = plx - this.px[i], dz = plz - this.pz[i];
    const en = this.bossEnraged ? 1.4 : 1;
    // animasi masuk
    if (this.bossIntro > 0) {
      this.bossIntro -= dt;
      const k = 1 - Math.max(0, this.bossIntro) / 1.6;
      if (t === ET.B0) this.py[i] = -3 + Math.min(1, k * 1.4) * 3;
      else if (t === ET.B1) this.py[i] = Math.max(0, 26 * (1 - k * k * 1.3));
      else if (t === ET.B2) { this.sc[i] = DEFS[t].scale * Math.min(1, k * 1.3); this.spin[i] = 0; this.yaw[i] += dt * 12 * (1 - k); this.py[i] = 1.5; }
      else if (t === ET.B3) this.py[i] = Math.max(3, 16 - k * 15);
      if (this.bossIntro <= 0) {
        this.sc[i] = DEFS[t].scale;
        if (t === ET.B0 || t === ET.B1) this.py[i] = 0;
        this.ev.onBossIntroEnd(t, this.px[i], this.pz[i]);
      }
      return;
    }
    this.yaw[i] = Math.atan2(dx, dz);
    for (let k = 0; k < 4; k++) this.bt[k] -= dt * en;
    const hpM = 2 + (this.maxhp[i] / DEFS[t].hp - 1) * 2;
    let mvx = 0, mvz = 0;
    const sp = DEFS[t].speed * this.globalSlow * en;
    if (t === ET.B0) {
      // RAJA TULANG: lompat menghantam, putaran pedang, panggil skeleton
      if (this.bState === 0) {
        mvx = (dx / dist) * sp; mvz = (dz / dist) * sp;
        if (dist < 3.2) { mvx *= 0.2; mvz *= 0.2; }
        if (this.bt[0] <= 0) { this.bState = 1; this.bTimer = 1.1; this.bTx = plx; this.bTz = plz; this.ev.onTelegraph('circle', plx, plz, 7, 1.1); this.ev.onBossFx('jump', this.px[i], this.pz[i]); this.bt[0] = 6; }
        else if (this.bt[1] <= 0 && dist < 5) { this.bState = 2; this.bTimer = 0.6; this.ev.onTelegraph('circle', this.px[i], this.pz[i], 4.5, 0.6); this.bt[1] = 3.5; }
        else if (this.bt[2] <= 0) { this.summon(ET.Skel, 10, this.px[i], this.pz[i], 4, hpM); this.ev.onBossFx('summon', this.px[i], this.pz[i]); this.bt[2] = 9; }
      } else if (this.bState === 1) {
        this.bTimer -= dt;
        const k = 1 - Math.max(0, this.bTimer) / 1.1;
        this.px[i] += (this.bTx - this.px[i]) * Math.min(1, dt * 3.5); this.pz[i] += (this.bTz - this.pz[i]) * Math.min(1, dt * 3.5);
        this.py[i] = Math.sin(Math.min(1, k) * Math.PI) * 6;
        if (this.bTimer <= 0) { this.py[i] = 0; this.slamAt(i, 7, 32); this.bState = 0; }
      } else if (this.bState === 2) {
        this.bTimer -= dt; this.spin[i] = 0; this.yaw[i] += dt * 25;
        if (this.bTimer <= 0) { this.slamAt(i, 4.5, 26); this.bState = 0; }
      }
    } else if (t === ET.B1) {
      // CERBERUS: serudukan garis, semburan api, panggil anjing
      if (this.bState === 0) {
        mvx = (dx / dist) * sp; mvz = (dz / dist) * sp;
        if (this.bt[0] <= 0) { this.bState = 1; this.bTimer = 0.9; this.bDx = dx / dist; this.bDz = dz / dist; this.ev.onTelegraph('line', this.px[i], this.pz[i], 20, 0.9, this.bDx, this.bDz); this.bt[0] = 5; }
        else if (this.bt[1] <= 0 && dist < 16) { this.bState = 3; this.bTimer = 0.7; this.bDx = dx / dist; this.bDz = dz / dist; this.ev.onTelegraph('cone', this.px[i], this.pz[i], 12, 0.7, this.bDx, this.bDz); this.bt[1] = 7; }
        else if (this.bt[2] <= 0) { this.summon(ET.Dog, 6, this.px[i], this.pz[i], 3, hpM); this.ev.onBossFx('summon', this.px[i], this.pz[i]); this.bt[2] = 12; }
      } else if (this.bState === 1) { this.bTimer -= dt; if (this.bTimer <= 0) { this.bState = 2; this.bTimer = 0.85; this.ev.onBossFx('charge', this.px[i], this.pz[i]); } }
      else if (this.bState === 2) {
        this.bTimer -= dt;
        mvx = this.bDx * 18; mvz = this.bDz * 18;
        this.fxT -= dt; if (this.fxT <= 0) { this.fxT = 0.07; this.ev.onBossFx('dust', this.px[i] - this.bDx * 1.5, this.pz[i] - this.bDz * 1.5); }
        if (dist < 2.2 && this.dmgCd[i] <= 0 && ply < 1.5) { this.ev.onHurtPlayer(30 * this.bossDmgMul, this.px[i], this.pz[i]); this.dmgCd[i] = 0.8; }
        const n = this.query(this.px[i], this.pz[i], 2.4, false);
        for (let k = 0; k < n; k++) { const j = this.qres[k]; if (j !== i) this.hit(j, 5, this.px[j] - this.px[i], this.pz[j] - this.pz[i], 10, false); }
        if (this.bTimer <= 0) this.bState = 0;
      } else if (this.bState === 3) {
        this.bTimer -= dt;
        if (this.bTimer <= 0) {
          const base = Math.atan2(this.bDz, this.bDx);
          const nn = this.bossEnraged ? 13 : 9;
          for (let k = 0; k < nn; k++) { const a = base + (k / (nn - 1) - 0.5) * 0.9; this.ev.onShoot(1, this.px[i] + Math.cos(a) * 1.5, 1.4, this.pz[i] + Math.sin(a) * 1.5, Math.cos(a) * 12, Math.sin(a) * 12, 12 * this.bossDmgMul); }
          this.ev.onBossFx('fire', this.px[i], this.pz[i]);
          this.bState = 0;
        }
      }
    } else if (t === ET.B2) {
      // LICH: melayang, cincin bola sihir, teleport, panggil pemanah
      this.py[i] = 1.5 + Math.sin(performance.now() * 0.002) * 0.4;
      const want = 6;
      const s = dist > want + 1 ? 1 : dist < want - 1 ? -1 : 0;
      mvx = (dx / dist) * sp * s; mvz = (dz / dist) * sp * s;
      if (this.bt[0] <= 0) {
        const nn = this.bossEnraged ? 20 : 12;
        this.bAng += 0.26;
        for (let k = 0; k < nn; k++) { const a = this.bAng + (k / nn) * Math.PI * 2; this.ev.onShoot(2, this.px[i], 1.6, this.pz[i], Math.cos(a) * 8, Math.sin(a) * 8, 10 * this.bossDmgMul); }
        this.ev.onBossFx('cast', this.px[i], this.pz[i]);
        this.bt[0] = this.bossEnraged ? 2.6 : 4;
      }
      if (this.bt[1] <= 0) {
        this.ev.onBossFx('poof', this.px[i], this.pz[i]);
        const a = Math.random() * 6.28, r = 6 + Math.random() * 3;
        this.world.resolve(plx + Math.cos(a) * r, plz + Math.sin(a) * r, 1.2, 0, this.tmp);
        this.px[i] = this.tmp.x; this.pz[i] = this.tmp.z;
        this.ev.onBossFx('poof', this.px[i], this.pz[i]);
        this.bt[1] = 7;
      }
      if (this.bt[2] <= 0) { this.summon(ET.Archer, 4, this.px[i], this.pz[i], 3, hpM); this.ev.onBossFx('summon', this.px[i], this.pz[i]); this.bt[2] = 11; }
    } else if (t === ET.B3) {
      // NAGA TULANG: terbang mengitari, menukik, hujan tulang
      if (this.bState === 0) {
        this.bAng += dt * 0.5 * en;
        const tx = plx + Math.cos(this.bAng) * 8.5, tz = plz + Math.sin(this.bAng) * 8.5;
        this.px[i] += (tx - this.px[i]) * Math.min(1, dt * 1.5); this.pz[i] += (tz - this.pz[i]) * Math.min(1, dt * 1.5);
        this.py[i] += (3 - this.py[i]) * Math.min(1, dt * 2);
        if (this.bt[0] <= 0) { this.bState = 1; this.bTimer = 1.0; this.bTx = plx; this.bTz = plz; this.ev.onTelegraph('circle', plx, plz, 5.5, 1.0); this.ev.onBossFx('jump', this.px[i], this.pz[i]); this.bt[0] = 6; }
        if (this.bt[1] <= 0) {
          for (let k = 0; k < (this.bossEnraged ? 9 : 6); k++) { const a = Math.random() * 6.28, r = Math.random() * 9; this.pendingRain.push({ x: plx + Math.cos(a) * r, z: plz + Math.sin(a) * r, t: 1.0 }); this.ev.onTelegraph('circle', plx + Math.cos(a) * r, plz + Math.sin(a) * r, 2.2, 1.0); }
          this.bt[1] = 4;
        }
      } else if (this.bState === 1) {
        this.bTimer -= dt;
        const k = 1 - Math.max(0, this.bTimer) / 1.0;
        this.px[i] += (this.bTx - this.px[i]) * Math.min(1, dt * 4 * k); this.pz[i] += (this.bTz - this.pz[i]) * Math.min(1, dt * 4 * k);
        this.py[i] = Math.max(0, 3 * (1 - k * k));
        if (this.bTimer <= 0) { this.py[i] = 0; this.slamAt(i, 5.5, 34); this.bState = 2; this.bTimer = 1.2; }
      } else if (this.bState === 2) { this.bTimer -= dt; if (this.bTimer <= 0) this.bState = 0; }
      for (let k = this.pendingRain.length - 1; k >= 0; k--) {
        const r = this.pendingRain[k]; r.t -= dt;
        if (r.t <= 0) { this.pendingRain.splice(k, 1); this.ev.onSlam(r.x, r.z, 2.2, 14 * this.bossDmgMul); }
      }
    }
    // boss besar bisa terjepit di antara batu/pohon: bila macet, tembus rintangan sebentar
    const px0 = this.px[i], pz0 = this.pz[i];
    this.world.resolve(this.px[i] + mvx * dt, this.pz[i] + mvz * dt, DEFS[t].r * 0.7, this.bossGhost > 0 || this.py[i] > 3 ? 100 : 0, this.tmp);
    this.px[i] = this.tmp.x; this.pz[i] = this.tmp.z;
    const want = Math.hypot(mvx, mvz) * dt, got = Math.hypot(this.px[i] - px0, this.pz[i] - pz0);
    if (want > 0.001 && got < want * 0.25 && dist > 3) this.bossStuck += dt; else this.bossStuck = Math.max(0, this.bossStuck - dt * 0.5);
    if (this.bossStuck > 0.8) { this.bossGhost = 2.5; this.bossStuck = 0; }
    this.bossGhost -= dt;
    if (this.py[i] < 2 && this.dmgCd[i] <= 0 && dist < DEFS[t].r + 0.6 && ply < 1.6) { this.ev.onHurtPlayer(DEFS[t].dmg * this.bossDmgMul, this.px[i], this.pz[i]); this.dmgCd[i] = 0.8; }
  }
  private pendingRain: { x: number; z: number; t: number }[] = [];
  private bossStuck = 0; private bossGhost = 0; private fxT = 0;

  private slamAt(i: number, r: number, dmg: number) {
    this.ev.onSlam(this.px[i], this.pz[i], r, dmg * this.bossDmgMul);
    const n = this.query(this.px[i], this.pz[i], r, true);
    for (let q = 0; q < n; q++) { const j = this.qres[q]; if (j !== i) this.hit(j, 30, this.px[j] - this.px[i], this.pz[j] - this.pz[i], 12, false); }
  }

  // ---------------- render ----------------
  private counters = new Int32Array(NTYPES);
  private col = new THREE.Color();
  sync() {
    const cnt = this.counters; cnt.fill(0);
    const col = this.col;
    for (let i = 0; i < this.count; i++) {
      const st = this.alive[i]; if (st === 0) continue;
      const t = this.type[i];
      const mesh = this.meshes[t];
      const k = cnt[t]++;
      if (k >= mesh.instanceMatrix.count) { cnt[t]--; continue; }
      const e = mesh.instanceMatrix.array as Float32Array;
      const o = k * 16;
      const s = this.sc[i];
      const f = this.flash[i];
      let sx = s * (1 + f * 0.25), sy = s * (1 - f * 0.2), sz = sx;
      if (st === 2) { const c = isBoss(t) ? 1 + 0.28 * (1 - this.corpse[i] / BOSS_DIE) ** 2 : Math.max(0, this.corpse[i] / 0.55); sx *= c; sy *= c; sz *= c; }
      const yw = this.yaw[i], sp = this.spin[i];
      const c = Math.cos(yw), sn = Math.sin(yw), ca = Math.cos(sp), sa = Math.sin(sp);
      e[o] = c * sx; e[o + 1] = 0; e[o + 2] = -sn * sx; e[o + 3] = 0;
      e[o + 4] = sn * sa * sy; e[o + 5] = ca * sy; e[o + 6] = c * sa * sy; e[o + 7] = 0;
      e[o + 8] = sn * ca * sz; e[o + 9] = -sa * sz; e[o + 10] = c * ca * sz; e[o + 11] = 0;
      const a = this.alpha;
      e[o + 12] = this.ox[i] + (this.px[i] - this.ox[i]) * a; e[o + 13] = this.oy[i] + (this.py[i] - this.oy[i]) * a + (isFlyer(t) && st === 1 ? (t === ET.Bat ? 1.2 + Math.sin(this.time * 6 + i) * 0.22 : 0.7 + Math.sin(this.time * 2 + i) * 0.18) : 0); e[o + 14] = this.oz[i] + (this.pz[i] - this.oz[i]) * a; e[o + 15] = 1;
      (this.flashAttr[t].array as Float32Array)[k] = f;
      if (isBoss(t) && this.bossEnraged && st === 1) col.setRGB(1.15, 0.72, 0.68);
      else if (this.elite[i]) col.setRGB(1.15, 0.62, 0.55); else if (this.vuln[i] > 0) col.setRGB(1.05, 1.0, 0.6); else col.setRGB(1, 1, 1);
      mesh.setColorAt(k, col);
    }
    for (let t = 0; t < NTYPES; t++) {
      const m = this.meshes[t];
      m.count = cnt[t];
      m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; this.flashAttr[t].needsUpdate = true;
      if (cnt[t]) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, cnt[t] * 16); }
      const ol = this.outlines[t]; if (ol) ol.count = cnt[t];
    }
  }
}

// ---------------- Proyektil musuh (panah, api, bola sihir) ----------------
// pita swoosh proyektil musuh (PRD v0.8): panah, bola api, bola ungu
const SHOT_RS: RibbonStyle[] = [{ w: 0.12, len: 2.6, fill: '#e8dcc4', core: '#ffffff', streaks: true }, { w: 0.34, len: 2.2, fill: '#ff7a1a', core: '#fff1a8', streaks: true }, { w: 0.3, len: 2.2, fill: '#b07cff', core: '#f3e6ff', streaks: true }];

export class EnemyShots {
  max = 300;
  x = new Float32Array(this.max); y = new Float32Array(this.max); z = new Float32Array(this.max);
  vx = new Float32Array(this.max); vz = new Float32Array(this.max); life = new Float32Array(this.max); dmg = new Float32Array(this.max);
  kind = new Uint8Array(this.max); alive = new Uint8Array(this.max);
  meshes: THREE.InstancedMesh[] = [];
  private head = 0;
  private rib: Ribbons;
  constructor(scene: THREE.Scene, low = false) {
    this.rib = new Ribbons(scene, this.max, low ? 70 : 140);
    const arrow = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 4); arrow.rotateX(Math.PI / 2);
    const geos = [arrow, new THREE.SphereGeometry(0.35, 8, 6), new THREE.SphereGeometry(0.3, 8, 6)];
    const mats = [makeToon({ color: '#e8dcc4', rim: 0.5 }), makeToon({ color: '#ff7a1a', emissive: 0.8, rim: 1 }), makeToon({ color: '#b07cff', emissive: 0.8, rim: 1 })];
    geos.forEach((g, k) => {
      const m = new THREE.InstancedMesh(g, mats[k], this.max); m.count = 0; m.frustumCulled = false;
      if (k > 0) { const o = new THREE.InstancedMesh(g, makeOutline(2), this.max); o.instanceMatrix = m.instanceMatrix; o.frustumCulled = false; m.add(o); }
      scene.add(m); this.meshes.push(m);
    });
  }
  reset() { this.alive.fill(0); }
  spawn(kind: number, x: number, y: number, z: number, vx: number, vz: number, dmg: number) {
    for (let k = 0; k < this.max; k++) {
      const i = (this.head + k) % this.max;
      if (this.alive[i]) continue;
      this.head = i + 1;
      this.kind[i] = kind; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vz[i] = vz; this.life[i] = 4; this.dmg[i] = dmg; this.alive[i] = 1;
      this.rib.reset(i, x, y, z);
      return;
    }
  }
  update(dt: number, px: number, py: number, pz: number, world: World, hurt: (d: number, x: number, z: number) => void, fx?: FX) {
    const cnt = [0, 0, 0];
    const tmp = { x: 0, z: 0 };
    this.rib.begin();
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      this.life[i] -= dt;
      this.x[i] += this.vx[i] * dt; this.z[i] += this.vz[i] * dt;
      if (dt > 0) this.rib.push(i, this.x[i], this.y[i], this.z[i]);
      if (this.life[i] <= 0) { this.alive[i] = 0; continue; }
      world.resolve(this.x[i], this.z[i], 0.1, this.y[i], tmp);
      if (Math.abs(tmp.x - this.x[i]) + Math.abs(tmp.z - this.z[i]) > 0.01) { this.alive[i] = 0; continue; }
      const r = this.kind[i] === 0 ? 0.6 : 0.85;
      if (Math.abs(this.y[i] - (py + 0.8)) < 1.3 && (this.x[i] - px) ** 2 + (this.z[i] - pz) ** 2 < r * r) { this.alive[i] = 0; hurt(this.dmg[i], this.x[i] - this.vx[i], this.z[i] - this.vz[i]); continue; }
      const k = this.kind[i]; const m = this.meshes[k]; const o = cnt[k]++ * 16;
      const e = m.instanceMatrix.array as Float32Array;
      const yaw = Math.atan2(this.vx[i], this.vz[i]); const c = Math.cos(yaw), s = Math.sin(yaw);
      const sc = k === 0 ? 1 : 1 + Math.sin(this.life[i] * 20) * 0.12;
      e[o] = c * sc; e[o + 1] = 0; e[o + 2] = -s * sc; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = sc; e[o + 6] = 0; e[o + 7] = 0;
      e[o + 8] = s * sc; e[o + 9] = 0; e[o + 10] = c * sc; e[o + 11] = 0; e[o + 12] = this.x[i]; e[o + 13] = this.y[i]; e[o + 14] = this.z[i]; e[o + 15] = 1;
      const st = SHOT_RS[k]; this.rib.draw(i, st);
      if (fx && dt > 0 && Math.random() < dt * 6) fx.comic(k === 0 ? CK.Puff : CK.Smoke, this.x[i] - this.vx[i] * 0.06, this.y[i], this.z[i] - this.vz[i] * 0.06, k === 0 ? 0.5 : 0.7, 0.35, false, 0, 0.6, 0, k === 0 ? '#ffffff' : st.fill);
    }
    for (let k = 0; k < 3; k++) { const m = this.meshes[k]; m.count = cnt[k]; m.instanceMatrix.needsUpdate = true; if (m.children[0]) (m.children[0] as THREE.InstancedMesh).count = cnt[k]; }
  }
}
