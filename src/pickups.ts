import * as THREE from 'three';
import { makeToon, makeOutline } from './toon';
import { paint, merge, mat4 } from './geo';

// Remah XP (biru 1, hijau 5, merah 25, emas 100) + makanan (martabak) + magnet
export const enum PK { Blue = 0, Green = 1, Red = 2, Gold = 3, Food = 4, Magnet = 5, Coin = 6 }
const XPV = [1, 5, 25, 100];
const COLORS = ['#3fa9f5', '#47d16b', '#ff4b5c', '#ffd23f'];

export class Pickups {
  max = 700;
  x = new Float32Array(this.max); z = new Float32Array(this.max); y = new Float32Array(this.max);
  kind = new Uint8Array(this.max); val = new Float32Array(this.max); alive = new Uint8Array(this.max); pull = new Uint8Array(this.max); vy = new Float32Array(this.max);
  private gems: THREE.InstancedMesh;
  private food: THREE.InstancedMesh;
  private magnet: THREE.InstancedMesh;
  private coins: THREE.InstancedMesh;
  private n = 0;
  magnetAll = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.OctahedronGeometry(0.22, 0);
    g.scale(1, 1.4, 1);
    this.gems = new THREE.InstancedMesh(g, makeToon({ color: '#ffffff', emissive: 0.45, halftone: 0, rim: 1 }), this.max);
    this.gems.setColorAt(0, new THREE.Color()); this.gems.frustumCulled = false;
    // ikan bakar di tusukan kayu (makanan kucing!)
    const fg = merge([
      paint(new THREE.SphereGeometry(0.28, 10, 8), '#e08a3a', mat4(0, 0.3, 0, 0, 0, 0, 1.5, 0.75, 0.55)),
      paint(new THREE.ConeGeometry(0.2, 0.3, 4), '#c06a2a', mat4(-0.5, 0.3, 0, 0, 0, Math.PI / 2, 1, 1, 0.4)),
      paint(new THREE.SphereGeometry(0.05, 6, 4), '#1b1210', mat4(0.3, 0.36, 0.13)),
      paint(new THREE.BoxGeometry(0.5, 0.03, 0.6), '#7a3d1a', mat4(0.05, 0.31, 0, 0, 0, 0, 1, 1, 0.98)),
      paint(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 4), '#c99a5c', mat4(0.1, 0.3, 0, 0, 0, Math.PI / 2)),
    ]);
    this.food = new THREE.InstancedMesh(fg, makeToon({ vertexColors: true, rim: 1 }), 40);
    this.food.add(new THREE.InstancedMesh(fg, makeOutline(2), 40));
    this.food.frustumCulled = false;
    const mg = merge([
      paint(new THREE.TorusGeometry(0.3, 0.11, 6, 14, Math.PI), '#e2231a', mat4(0, 0.4, 0, 0, 0, Math.PI)),
      paint(new THREE.BoxGeometry(0.22, 0.16, 0.22), '#dddddd', mat4(-0.3, 0.42, 0)),
      paint(new THREE.BoxGeometry(0.22, 0.16, 0.22), '#dddddd', mat4(0.3, 0.42, 0)),
    ]);
    this.magnet = new THREE.InstancedMesh(mg, makeToon({ vertexColors: true, rim: 1, emissive: 0.2 }), 6);
    this.magnet.frustumCulled = false;
    // koin gold (PRD D8): pipih berdiri, berputar, menempel magnet seperti XP
    const cg = merge([
      paint(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 16), '#ffd23f', mat4(0, 0, 0, Math.PI / 2, 0, 0)),
      paint(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), '#f0a92a', mat4(0, 0, 0, Math.PI / 2, 0, 0)),
    ]);
    this.coins = new THREE.InstancedMesh(cg, makeToon({ vertexColors: true, rim: 1, emissive: 0.35, halftone: 0 }), 80);
    const co = new THREE.InstancedMesh(cg, makeOutline(1.8), 80); co.instanceMatrix = this.coins.instanceMatrix; co.frustumCulled = false; this.coins.add(co);
    this.coins.frustumCulled = false; this.coins.count = 0;
    scene.add(this.gems, this.food, this.magnet, this.coins);
  }

  reset() { this.alive.fill(0); this.n = 0; }

  private alloc(): number {
    for (let k = 0; k < this.max; k++) { const i = (this.n + k) % this.max; if (!this.alive[i]) { this.n = i + 1; return i; } }
    return -1;
  }

  dropXp(x: number, z: number, amount: number) {
    // pecah ke pecahan terbesar
    while (amount > 0) {
      const kind = amount >= 100 ? PK.Gold : amount >= 25 ? PK.Red : amount >= 5 ? PK.Green : PK.Blue;
      this.spawn(kind, x + (Math.random() - 0.5) * 0.8, z + (Math.random() - 0.5) * 0.8, XPV[kind]);
      amount -= XPV[kind];
    }
  }

  spawn(kind: number, x: number, z: number, val = 0) {
    let i = this.alloc();
    if (i < 0) {
      // penuh: gabungkan ke remah acak supaya tidak ada XP hilang (PRD: merge > 300)
      const j = (Math.random() * this.max) | 0;
      if (this.kind[j] <= PK.Gold) { this.val[j] += val; this.kind[j] = PK.Gold; }
      return;
    }
    this.kind[i] = kind; this.x[i] = x; this.z[i] = z; this.y[i] = 0.5; this.vy[i] = 4; this.val[i] = val; this.alive[i] = 1; this.pull[i] = 0;
  }

  /** @returns callback ke game: onCollect(kind, val) */
  update(dt: number, t: number, px: number, pz: number, radius: number, onCollect: (kind: number, val: number) => void) {
    const ge = this.gems.instanceMatrix.array as Float32Array;
    let gn = 0, fn = 0, mn = 0, cn = 0;
    const ce = this.coins.instanceMatrix.array as Float32Array;
    const col = new THREE.Color();
    const fe = this.food.instanceMatrix.array as Float32Array;
    const me = this.magnet.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      if (this.vy[i] !== 0 || this.y[i] > 0.35) { this.vy[i] -= 18 * dt; this.y[i] += this.vy[i] * dt; if (this.y[i] < 0.35) { this.y[i] = 0.35; this.vy[i] = 0; } }
      const dx = px - this.x[i], dz = pz - this.z[i];
      const d = Math.hypot(dx, dz);
      const k = this.kind[i];
      if ((k <= PK.Gold || k === PK.Coin) && (d < radius || this.magnetAll > 0)) this.pull[i] = 1;
      if (this.pull[i]) {
        const sp = Math.min(30, 9 + (radius * 2.5) / Math.max(0.3, d) + (this.magnetAll > 0 ? 18 : 0));
        this.x[i] += (dx / (d || 1)) * sp * dt; this.z[i] += (dz / (d || 1)) * sp * dt;
      }
      if (d < 0.9) { this.alive[i] = 0; onCollect(k, this.val[i]); continue; }
      const bob = 0.35 + Math.sin(t * 4 + i) * 0.1;
      const yy = Math.max(this.y[i], bob);
      if (k <= PK.Gold) {
        const o = gn * 16, r = t * 3 + i, c = Math.cos(r), s = Math.sin(r);
        const sc = k === PK.Gold ? 1.8 : k === PK.Red ? 1.4 : k === PK.Green ? 1.15 : 1;
        ge[o] = c * sc; ge[o + 1] = 0; ge[o + 2] = -s * sc; ge[o + 3] = 0; ge[o + 4] = 0; ge[o + 5] = sc; ge[o + 6] = 0; ge[o + 7] = 0;
        ge[o + 8] = s * sc; ge[o + 9] = 0; ge[o + 10] = c * sc; ge[o + 11] = 0; ge[o + 12] = this.x[i]; ge[o + 13] = yy; ge[o + 14] = this.z[i]; ge[o + 15] = 1;
        this.gems.setColorAt(gn, col.set(COLORS[k]));
        gn++;
      } else if (k === PK.Food && fn < 40) {
        const o = fn * 16, r = t * 1.5 + i, c = Math.cos(r), s = Math.sin(r);
        fe.set([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, this.x[i], yy - 0.2, this.z[i], 1], o); fn++;
      } else if (k === PK.Coin && cn < 80) {
        const o = cn * 16, r = t * 5 + i, c = Math.cos(r), s = Math.sin(r), sc = this.val[i] >= 10 ? 1.6 : 1;
        ce.set([c * sc, 0, -s * sc, 0, 0, sc, 0, 0, s * sc, 0, c * sc, 0, this.x[i], yy + 0.1, this.z[i], 1], o); cn++;
      } else if (k === PK.Magnet && mn < 6) {
        const o = mn * 16, r = t * 2 + i, c = Math.cos(r), s = Math.sin(r);
        me.set([c * 1.3, 0, -s * 1.3, 0, 0, 1.3, 0, 0, s * 1.3, 0, c * 1.3, 0, this.x[i], yy, this.z[i], 1], o); mn++;
      }
    }
    this.gems.count = gn; this.food.count = fn; this.magnet.count = mn;
    this.coins.count = cn; (this.coins.children[0] as THREE.InstancedMesh).count = cn; this.coins.instanceMatrix.needsUpdate = true;
    (this.food.children[0] as THREE.InstancedMesh).count = fn;
    (this.food.children[0] as THREE.InstancedMesh).instanceMatrix = this.food.instanceMatrix;
    this.gems.instanceMatrix.needsUpdate = true; if (this.gems.instanceColor) this.gems.instanceColor.needsUpdate = true;
    this.food.instanceMatrix.needsUpdate = true; this.magnet.instanceMatrix.needsUpdate = true;
    this.magnetAll = Math.max(0, this.magnetAll - dt);
  }

  countGems() { let n = 0; for (let i = 0; i < this.max; i++) if (this.alive[i] && this.kind[i] <= PK.Gold) n++; return n; }
}
