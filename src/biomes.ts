// 5 bioma yang terbuka bertahap (PRD v0.5 E8). Semua prop digabung per bioma (vertex color)
// atau di-instance, supaya draw call tetap kecil.
import * as THREE from 'three';
import { makeToon, makeOutline } from './toon';
import { paint, merge, mat4, mergeChunks } from './geo';
import type { QualitySettings } from './quality';

export const VALLEY = 66;
export const WORLD_HALF = 150;
export type Rect = [number, number, number, number]; // x0, x1, z0, z1
export const BIOMES = ['fields', 'swamp', 'mesa', 'tundra', 'sakura'] as const;
export type BiomeId = (typeof BIOMES)[number];
export const BIOME_IC: Record<BiomeId, string> = { fields: '🌻', swamp: '🍄', mesa: '🌵', tundra: '❄️', sakura: '🌸' };
const V = VALLEY, W = WORLD_HALF;
export const REGION_RECTS: Rect[][] = [
  [[-W, -V, -V, V]], // 0 Padang Bunga (barat)
  [[-V, V, V, W]], // 1 Rawa Kabut (selatan)
  [[V, W, -V, V]], // 2 Ngarai Mesa (timur)
  [[-V, V, -W, -V]], // 3 Tundra (utara)
  [[-W, -V, -W, -V], [V, W, -W, -V], [-W, -V, V, W], [V, W, V, W]], // 4 Hutan Sakura (sudut)
];
export const REGION_CENTER: [number, number][] = [[-108, 0], [0, 108], [108, 0], [0, -108], [108, -108]];

/** v0.7: batas wilayah berkelok. Koordinat "lengkung" u = x + WX(z), v = z + WZ(x); persegi di ruang (u, v) jadi garis bergelombang di dunia. */
export const WX = (z: number) => 5 * Math.sin(z * 0.075 + 0.7) + 2.5 * Math.sin(z * 0.19 + 2.1);
export const WZ = (x: number) => 5 * Math.sin(x * 0.07 + 1.9) + 2.5 * Math.sin(x * 0.21 + 0.4);

/** -1 = lembah tengah, 0..4 = bioma, -2 = di luar dunia */
export function regionAt(x0: number, z0: number): number {
  if (Math.abs(x0) > W || Math.abs(z0) > W) return -2; // tepi dunia tetap lurus (bukit pembatas)
  if (Math.abs(x0) < V - 7.6 && Math.abs(z0) < V - 7.6) return -1; // jalur cepat: tengah lembah
  const x = x0 + WX(z0), z = z0 + WZ(x0);
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax <= V && az <= V) return -1;
  if (ax > V && az > V) return 4;
  if (az <= V) return x < 0 ? 0 : 2;
  return z > 0 ? 1 : 3;
}

/** wilayah pada koordinat lengkung (tanpa lengkungan) — untuk logika persegi internal */
export function regionRaw(x: number, z: number): number {
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax > W || az > W) return -2;
  if (ax <= V && az <= V) return -1;
  if (ax > V && az > V) return 4;
  if (az <= V) return x < 0 ? 0 : 2;
  return z > 0 ? 1 : 3;
}

const INK = '#4a3326';
type Bucket = { build: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] };

export interface BiomeHost {
  addCircle(x: number, z: number, r: number, h?: number): void;
  addBox(cx: number, cz: number, w: number, d: number, h?: number): void;
}

export class Biomes {
  group = new THREE.Group();
  spots: THREE.Vector2[][] = [[], [], [], [], []];
  mud: { x: number; z: number; r: number }[] = [];
  waters: THREE.Mesh[] = [];
  private barrier!: THREE.InstancedMesh;
  private runes!: THREE.InstancedMesh;
  private barrierData: { x: number; z: number; s: number; reg: number; ry: number }[] = [];
  private parts: Bucket[] = [0, 1, 2, 3, 4].map(() => ({ build: [], glow: [] }));
  private particles!: THREE.Points;
  private pData!: Float32Array;
  private occupied: { x: number; z: number; r: number }[] = [];

  constructor(private q: QualitySettings, private host: BiomeHost, private R: () => number) {
    const dens = q.tier === 'rendah' ? 0.55 : q.tier === 'sedang' ? 0.8 : 1;
    this.buildFields(dens);
    this.buildSwamp(dens);
    this.buildMesa(dens);
    this.buildTundra(dens);
    this.buildSakura(dens);
    this.buildExtras(dens);
    this.flush();
    this.buildBarrier();
    this.buildParticles();
    for (let r = 0; r < 5; r++) for (let k = 0; k < 200 && this.spots[r].length < 10; k++) {
      const [x, z] = this.rand(r, 8);
      if (this.free(x, z, 2)) this.spots[r].push(new THREE.Vector2(x, z));
    }
  }

  // ---------- helper ----------
  private rand(reg: number, m = 4): [number, number] {
    const rs = REGION_RECTS[reg], r = rs[Math.floor(this.R() * rs.length)];
    return [r[0] + m + this.R() * (r[1] - r[0] - 2 * m), r[2] + m + this.R() * (r[3] - r[2] - 2 * m)];
  }
  /** jalan tanah lurus di tengah tiap lengan */
  static onRoad(x: number, z: number) {
    const reg = regionAt(x, z);
    if (reg === 0 || reg === 2) return Math.abs(z) < 2.6;
    if (reg === 1 || reg === 3) return Math.abs(x) < 2.6;
    return false;
  }
  private free(x: number, z: number, r: number) {
    const u = x + WX(z), v = z + WZ(x);
    if (Biomes.onRoad(x, z) || Math.abs(Math.abs(u) - V) < 4 || Math.abs(Math.abs(v) - V) < 4) return false;
    for (const o of this.occupied) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return false;
    return true;
  }
  private place(reg: number, r: number, tries = 16): [number, number] | null {
    for (let k = 0; k < tries; k++) { const p = this.rand(reg); if (regionAt(p[0], p[1]) === reg && this.free(p[0], p[1], r)) { this.occupied.push({ x: p[0], z: p[1], r }); return p; } }
    return null;
  }
  private P(reg: number, g: THREE.BufferGeometry, color: string, m: THREE.Matrix4, glow = false) { this.parts[reg][glow ? 'glow' : 'build'].push(paint(g, color, m)); }

  /** warna tanah per bioma (dipanggil saat membangun plane tanah) */
  static ground(x: number, z: number, c: THREE.Color, tmp: THREE.Color) {
    const reg = regionAt(x, z);
    if (reg < 0) return false;
    const n = Math.sin(x * 0.11) * Math.cos(z * 0.09) + Math.sin(x * 0.31 + z * 0.23) * 0.5;
    const k = THREE.MathUtils.clamp(n * 0.5 + 0.5, 0, 1);
    if (reg === 0) {
      c.set('#a9c95a').lerp(tmp.set('#d7cf62'), k * 0.6);
      const stripe = Math.sin(z * 0.9 + Math.sin(x * 0.05) * 3);
      const patch = Math.sin(x * 0.07 + 1) * Math.cos(z * 0.08) > 0.05;
      if (patch && stripe > 0.2) c.lerp(tmp.set(['#f2a6c8', '#ffd25e', '#c7a7f0', '#ff8f6b'][Math.floor(Math.abs(x * 0.04 + z * 0.02)) % 4]), 0.85);
    } else if (reg === 1) {
      c.set('#6f7a45').lerp(tmp.set('#4f6a52'), k);
      if (Math.sin(x * 0.2) * Math.sin(z * 0.17) > 0.6) c.lerp(tmp.set('#5a4a33'), 0.5);
    } else if (reg === 2) {
      c.set('#e09a5a').lerp(tmp.set('#c96b42'), k);
      c.lerp(tmp.set('#f2c58a'), THREE.MathUtils.clamp(Math.sin(x * 0.5 + z * 0.13) - 0.5, 0, 0.4));
    } else if (reg === 3) {
      c.set('#f4f7fb').lerp(tmp.set('#cfe0f0'), k * 0.8);
    } else {
      c.set('#b8c46a').lerp(tmp.set('#f3c1cf'), 0.35 + k * 0.35);
    }
    if (Biomes.onRoad(x, z)) c.lerp(tmp.set(reg === 3 ? '#dfe6ee' : reg === 2 ? '#f0d0a0' : '#e6cf9e'), 0.8);
    // memudar halus ke lembah di perbatasan
    const u = x + WX(z), v = z + WZ(x);
    const edge = Math.min(Math.abs(Math.abs(u) - V), Math.abs(Math.abs(v) - V));
    if (edge < 4 && (Math.abs(u) < V + 4 && Math.abs(v) < V + 4)) c.lerp(tmp.set('#a8b85a'), (4 - edge) / 8);
    return true;
  }

  // ---------- Padang Bunga ----------
  private buildFields(d: number) {
    const reg = 0, box = new THREE.BoxGeometry(1, 1, 1);
    // tumpukan jerami
    for (let k = 0; k < 16 * d; k++) {
      const p = this.place(reg, 2.2); if (!p) continue; const [x, z] = p;
      this.P(reg, new THREE.CylinderGeometry(1.3, 1.5, 1.6, 10), '#e9c46a', mat4(x, 0.8, z));
      this.P(reg, new THREE.ConeGeometry(1.45, 1.1, 10), '#f2d27c', mat4(x, 2.1, z));
      this.host.addCircle(x, z, 1.5);
    }
    // kincir mini
    for (let k = 0; k < 3; k++) {
      const p = this.place(reg, 3); if (!p) continue; const [x, z] = p;
      this.P(reg, new THREE.CylinderGeometry(1.1, 1.6, 5, 8), '#fff1dc', mat4(x, 2.5, z));
      this.P(reg, new THREE.ConeGeometry(1.6, 1.8, 8), '#c8643b', mat4(x, 5.9, z));
      for (let b = 0; b < 4; b++) this.P(reg, box, '#fff6e9', mat4(x, 5, z + 1.2, 0, 0, b * Math.PI / 2 + 0.4, 0.5, 4, 0.08));
      this.host.addCircle(x, z, 1.7);
    }
    // pagar kayu
    for (let k = 0; k < 8 * d; k++) {
      const p = this.place(reg, 4); if (!p) continue; const [x, z] = p; const ry = this.R() * Math.PI;
      for (let j = -2; j <= 2; j++) this.P(reg, box, '#a87a52', mat4(x + Math.cos(ry) * j * 1.6, 0.55, z + Math.sin(ry) * j * 1.6, 0, -ry, 0, 0.18, 1.1, 0.18));
      this.P(reg, box, '#c99a6a', mat4(x, 0.75, z, 0, -ry, 0, 6.6, 0.14, 0.1));
      this.P(reg, box, '#c99a6a', mat4(x, 0.4, z, 0, -ry, 0, 6.6, 0.14, 0.1));
    }
    // bunga matahari (digabung)
    const n = Math.floor(170 * d);
    for (let k = 0; k < n; k++) {
      const [x, z] = this.rand(reg, 5); if (!this.free(x, z, 0.3)) continue;
      const h = 1.2 + this.R() * 0.8;
      this.P(reg, new THREE.CylinderGeometry(0.05, 0.06, h, 4), '#5f8a3a', mat4(x, h / 2, z));
      this.P(reg, new THREE.CylinderGeometry(0.34, 0.34, 0.08, 8), '#ffcf3a', mat4(x, h, z, 1.2, this.R() * 6, 0));
      this.P(reg, new THREE.CylinderGeometry(0.15, 0.15, 0.1, 6), '#7a4a26', mat4(x, h + 0.03, z + 0.03, 1.2, 0, 0));
    }
    // pohon bulat hijau
    // semak bunga
    for (let k = 0; k < 90 * d; k++) {
      const [x, z] = this.rand(reg, 5); if (!this.free(x, z, 0.6)) continue;
      const col = ['#f2a6c8', '#ffd25e', '#c7a7f0', '#ff8f6b', '#ffffff'][Math.floor(this.R() * 5)];
      this.P(reg, new THREE.IcosahedronGeometry(0.55, 0), '#7fae4e', mat4(x, 0.35, z, 0, this.R() * 6, 0, 1.2, 0.7, 1.2));
      for (let j = 0; j < 4; j++) this.P(reg, new THREE.IcosahedronGeometry(0.16, 0), col, mat4(x + (this.R() - 0.5) * 0.9, 0.68, z + (this.R() - 0.5) * 0.9));
    }
    for (let k = 0; k < 40 * d; k++) {
      const p = this.place(reg, 2); if (!p) continue; const [x, z] = p; const s = 0.9 + this.R() * 0.5;
      this.P(reg, new THREE.CylinderGeometry(0.25 * s, 0.4 * s, 2.6 * s, 6), '#7a4e33', mat4(x, 1.3 * s, z));
      this.P(reg, new THREE.IcosahedronGeometry(1.7 * s, 1), this.R() > 0.5 ? '#8fbf5a' : '#a9cf62', mat4(x, 3.4 * s, z));
      this.host.addCircle(x, z, 0.6 * s);
    }
  }

  // ---------- Rawa Kabut ----------
  private buildSwamp(d: number) {
    const reg = 1;
    for (let k = 0; k < 7; k++) {
      const p = this.place(reg, 6); if (!p) continue; const [x, z] = p; const rx = 3.5 + this.R() * 3, rz = 2.8 + this.R() * 2.5;
      const w = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 22), makeToon({ color: '#5fa89a', emissive: 0.22, halftone: 0.1, rim: 0.3 }));
      w.scale.set(rx, 1, rz); w.position.set(x, 0.05, z); this.group.add(w); this.waters.push(w);
      for (let gx = -rx + 1.5; gx <= rx - 1.5; gx += 2.2) for (let gz = -rz + 1.5; gz <= rz - 1.5; gz += 2.2) if ((gx / rx) ** 2 + (gz / rz) ** 2 < 0.7) this.host.addCircle(x + gx, z + gz, 1.6);
      for (let j = 0; j < 4; j++) { const a = this.R() * 6.28; this.P(reg, new THREE.CylinderGeometry(0.45, 0.45, 0.04, 8, 1, false, 0, 5.5), '#6fa85a', mat4(x + Math.cos(a) * rx * 0.5, 0.13, z + Math.sin(a) * rz * 0.5, 0, a, 0)); }
      for (let j = 0; j < 10; j++) { const a = (j / 10) * 6.28; this.P(reg, new THREE.ConeGeometry(0.05, 1.3, 3), '#8a9a4a', mat4(x + Math.cos(a) * (rx + 0.3), 0.6, z + Math.sin(a) * (rz + 0.3), 0, 0, 0.15)); }
    }
    // lumpur (memperlambat)
    for (let k = 0; k < 9; k++) {
      const p = this.place(reg, 3.2); if (!p) continue; const [x, z] = p; const r = 2.4 + this.R() * 1.5;
      this.P(reg, new THREE.CylinderGeometry(r, r, 0.04, 16), '#5a4630', mat4(x, 0.03, z));
      for (let j = 0; j < 3; j++) this.P(reg, new THREE.SphereGeometry(0.18, 6, 4), '#7a6448', mat4(x + (this.R() - 0.5) * r, 0.06, z + (this.R() - 0.5) * r, 0, 0, 0, 1, 0.4, 1));
      this.mud.push({ x, z, r });
    }
    // pohon mati
    for (let k = 0; k < 38 * d; k++) {
      const p = this.place(reg, 1.5); if (!p) continue; const [x, z] = p; const s = 0.9 + this.R() * 0.6;
      this.P(reg, new THREE.CylinderGeometry(0.18 * s, 0.4 * s, 4 * s, 6), '#6b5a4a', mat4(x, 2 * s, z, 0, 0, (this.R() - 0.5) * 0.2));
      for (let b = 0; b < 3; b++) { const a = this.R() * 6.28; this.P(reg, new THREE.CylinderGeometry(0.06 * s, 0.12 * s, 1.6 * s, 4), '#6b5a4a', mat4(x + Math.cos(a) * 0.5 * s, (2.6 + b * 0.5) * s, z + Math.sin(a) * 0.5 * s, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9)); }
      this.P(reg, new THREE.SphereGeometry(0.5 * s, 6, 4), '#7d8f5a', mat4(x, 0.25, z, 0, 0, 0, 1.4, 0.5, 1.4));
      this.host.addCircle(x, z, 0.45 * s);
    }
    // jamur bercahaya
    for (let k = 0; k < 50 * d; k++) {
      const [x, z] = this.rand(reg, 5); if (!this.free(x, z, 0.6)) continue;
      for (let j = 0; j < 6; j++) this.P(reg, new THREE.ConeGeometry(0.05, 1 + this.R() * 0.8, 3), j % 2 ? '#8a9a4a' : '#6f8a3e', mat4(x + (this.R() - 0.5), 0.6, z + (this.R() - 0.5), (this.R() - 0.5) * 0.3, 0, (this.R() - 0.5) * 0.3));
    }
    for (let k = 0; k < 80 * d; k++) {
      const [x, z] = this.rand(reg, 5); if (!this.free(x, z, 0.4)) continue; const s = 0.5 + this.R() * 0.7;
      this.P(reg, new THREE.CylinderGeometry(0.08 * s, 0.1 * s, 0.5 * s, 5), '#f6ecd8', mat4(x, 0.25 * s, z));
      this.P(reg, new THREE.SphereGeometry(0.32 * s, 8, 5, 0, 6.29, 0, 1.6), this.R() > 0.5 ? '#7ff3d0' : '#b9a3ff', mat4(x, 0.5 * s, z), true);
    }
  }

  // ---------- Ngarai Mesa ----------
  private buildMesa(d: number) {
    const reg = 2, box = new THREE.BoxGeometry(1, 1, 1);
    const bands = ['#c9643b', '#e08a4f', '#f2b77a', '#b5523f', '#d9784a'];
    for (let k = 0; k < 28 * d; k++) {
      const p = this.place(reg, 4.5); if (!p) continue; const [x, z] = p;
      const w = 4 + this.R() * 4, dd = 3 + this.R() * 4, h = 5 + this.R() * 8, ry = this.R() * 0.6;
      let y = 0;
      for (let b = 0; y < h; b++) { const bh = 0.8 + this.R() * 1.4; const shrink = 1 - (y / h) * 0.18; this.P(reg, box, bands[b % bands.length], mat4(x, y + bh / 2, z, 0, ry, 0, w * shrink, bh, dd * shrink)); y += bh; }
      this.P(reg, box, '#e9a86a', mat4(x, y + 0.15, z, 0, ry, 0, w * 0.84, 0.3, dd * 0.84));
      this.host.addCircle(x, z, Math.min(w, dd) * 0.55 + 0.4);
    }
    for (let k = 0; k < 64 * d; k++) {
      const p = this.place(reg, 1); if (!p) continue; const [x, z] = p; const s = 0.8 + this.R() * 0.6;
      this.P(reg, new THREE.CapsuleGeometry(0.32 * s, 1.8 * s, 3, 8), '#5f9a4a', mat4(x, 1.2 * s, z));
      if (this.R() > 0.3) this.P(reg, new THREE.CapsuleGeometry(0.2 * s, 0.7 * s, 3, 6), '#6fae55', mat4(x + 0.45 * s, 1.5 * s, z, 0, 0, -0.5));
      if (this.R() > 0.5) this.P(reg, new THREE.CapsuleGeometry(0.2 * s, 0.6 * s, 3, 6), '#6fae55', mat4(x - 0.42 * s, 1.1 * s, z, 0, 0, 0.5));
      if (this.R() > 0.6) this.P(reg, new THREE.SphereGeometry(0.14 * s, 6, 4), '#ff7aa8', mat4(x, 2.5 * s, z));
      this.host.addCircle(x, z, 0.4 * s);
    }
    for (let k = 0; k < 60 * d; k++) {
      const [x, z] = this.rand(reg, 5); if (!this.free(x, z, 0.5)) continue;
      this.P(reg, new THREE.IcosahedronGeometry(0.5, 0), this.R() > 0.5 ? '#b5a35a' : '#9a8a4a', mat4(x, 0.25, z, 0, this.R() * 6, 0, 1.3, 0.5, 1.3));
    }
    for (let k = 0; k < 46 * d; k++) {
      const p = this.place(reg, 1.4); if (!p) continue; const [x, z] = p; const s = 0.7 + this.R() * 1.2;
      this.P(reg, new THREE.DodecahedronGeometry(1, 0), bands[Math.floor(this.R() * 5)], mat4(x, 0.4 * s, z, this.R(), this.R() * 6, 0, s, s * 0.7, s));
      this.host.addCircle(x, z, 0.8 * s);
    }
  }

  // ---------- Tundra Salju ----------
  private buildTundra(d: number) {
    const reg = 3;
    for (let k = 0; k < 80 * d; k++) {
      const p = this.place(reg, 1.6); if (!p) continue; const [x, z] = p; const s = 0.9 + this.R() * 0.6;
      this.P(reg, new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 1.4 * s, 5), '#6b4a36', mat4(x, 0.7 * s, z));
      for (let j = 0; j < 3; j++) {
        const r = (1.6 - j * 0.4) * s, y = (1.6 + j * 1.15) * s;
        this.P(reg, new THREE.ConeGeometry(r, 1.6 * s, 7), j % 2 ? '#3f7a5a' : '#2f6a4e', mat4(x, y, z));
        this.P(reg, new THREE.ConeGeometry(r * 0.72, 0.6 * s, 7), '#f6fbff', mat4(x, y + 0.55 * s, z));
      }
      this.host.addCircle(x, z, 0.5 * s);
    }
    for (let k = 0; k < 30 * d; k++) {
      const p = this.place(reg, 1.4); if (!p) continue; const [x, z] = p; const s = 0.7 + this.R() * 1.1;
      this.P(reg, new THREE.OctahedronGeometry(1, 0), this.R() > 0.5 ? '#bfe6ff' : '#d8f1ff', mat4(x, 0.7 * s, z, this.R(), this.R() * 6, 0, s * 0.8, s * 1.4, s * 0.8), true);
      this.host.addCircle(x, z, 0.7 * s);
    }
    for (let k = 0; k < 5; k++) {
      const p = this.place(reg, 1.2); if (!p) continue; const [x, z] = p;
      this.P(reg, new THREE.SphereGeometry(0.8, 10, 8), '#ffffff', mat4(x, 0.75, z));
      this.P(reg, new THREE.SphereGeometry(0.55, 10, 8), '#ffffff', mat4(x, 1.9, z));
      this.P(reg, new THREE.ConeGeometry(0.08, 0.4, 5), '#f08a3c', mat4(x, 1.95, z + 0.6, Math.PI / 2, 0, 0));
      this.P(reg, new THREE.TorusGeometry(0.5, 0.1, 5, 12), '#e2422d', mat4(x, 1.45, z, Math.PI / 2, 0, 0));
      this.host.addCircle(x, z, 0.8);
    }
    for (let k = 0; k < 3; k++) {
      const p = this.place(reg, 5); if (!p) continue; const [x, z] = p;
      this.P(reg, new THREE.CylinderGeometry(4.5, 4.5, 0.06, 20), '#bfe0f5', mat4(x, 0.04, z, 0, 0, 0, 1, 1, 0.75), true);
    }
  }

  // ---------- Hutan Sakura (4 sudut) ----------
  private buildSakura(d: number) {
    const reg = 4;
    for (let k = 0; k < 140 * d; k++) {
      const p = this.place(reg, 2.2); if (!p) continue; const [x, z] = p; const s = 0.9 + this.R() * 0.5;
      this.P(reg, new THREE.CylinderGeometry(0.22 * s, 0.4 * s, 2.8 * s, 6), '#5a3a3a', mat4(x, 1.4 * s, z, 0, 0, (this.R() - 0.5) * 0.25));
      for (let j = 0; j < 3; j++) this.P(reg, new THREE.IcosahedronGeometry((1.2 + this.R() * 0.5) * s, 1), ['#ffb7d0', '#ffc9dc', '#f7a1c0'][j], mat4(x + (this.R() - 0.5) * 1.8 * s, (3 + this.R() * 1.2) * s, z + (this.R() - 0.5) * 1.8 * s));
      this.host.addCircle(x, z, 0.55 * s);
    }
    for (let k = 0; k < 70 * d; k++) {
      const [x, z] = this.rand(reg, 4); if (!this.free(x, z, 1)) continue;
      this.P(reg, new THREE.CylinderGeometry(1 + this.R(), 1 + this.R(), 0.03, 9), '#ffc9dc', mat4(x, 0.02, z));
    }
    for (let k = 0; k < 24; k++) {
      const p = this.place(reg, 0.8); if (!p) continue; const [x, z] = p;
      this.P(reg, new THREE.CylinderGeometry(0.25, 0.35, 0.9, 6), '#c9bba3', mat4(x, 0.45, z));
      this.P(reg, new THREE.BoxGeometry(0.7, 0.55, 0.7), '#ffe29a', mat4(x, 1.15, z), true);
      this.P(reg, new THREE.ConeGeometry(0.62, 0.5, 4), '#8f8576', mat4(x, 1.65, z, 0, Math.PI / 4, 0));
      this.host.addCircle(x, z, 0.45);
    }
  }

  // ---------- v0.7: isi lingkungan tambahan (landmark + penutup tanah) ----------
  private buildExtras(d: number) {
    const box = new THREE.BoxGeometry(1, 1, 1), R = () => this.R();
    const tuft = (reg: number, x: number, z: number, cols: string[], n = 4, h = 0.6) => { for (let j = 0; j < n; j++) this.P(reg, new THREE.ConeGeometry(0.07, h * (0.7 + R() * 0.6), 3), cols[j % cols.length], mat4(x + (R() - 0.5) * 0.7, h * 0.4, z + (R() - 0.5) * 0.7, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4)); };
    const scatter = (reg: number, n: number, fn: (x: number, z: number) => void, r = 0.4) => { for (let k = 0; k < n; k++) { const [x, z] = this.rand(reg, 4); if (regionAt(x, z) === reg && this.free(x, z, r)) fn(x, z); } };

    // ===== Padang Bunga =====
    { const reg = 0;
      // orang-orangan sawah
      for (let k = 0; k < 7; k++) { const p = this.place(reg, 1.2); if (!p) continue; const [x, z] = p; const ry = R() * 6;
        this.P(reg, new THREE.CylinderGeometry(0.07, 0.07, 2.6, 4), '#8a5a32', mat4(x, 1.3, z));
        this.P(reg, box, '#8a5a32', mat4(x, 1.9, z, 0, ry, 0, 1.9, 0.1, 0.1));
        this.P(reg, box, '#5d8fd6', mat4(x, 1.55, z, 0, ry, 0, 0.75, 0.8, 0.4));
        this.P(reg, new THREE.SphereGeometry(0.3, 7, 5), '#f2d27c', mat4(x, 2.3, z));
        this.P(reg, new THREE.ConeGeometry(0.45, 0.45, 8), '#c8643b', mat4(x, 2.62, z));
        this.host.addCircle(x, z, 0.4); }
      // petak kebun labu & kubis berbaris
      for (let k = 0; k < 6 * d + 2; k++) { const p = this.place(reg, 4); if (!p) continue; const [x, z] = p; const ry = R() * Math.PI;
        this.P(reg, box, '#8a6a46', mat4(x, 0.03, z, 0, ry, 0, 6.5, 0.06, 5));
        for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) { const ox = Math.cos(ry) * a * 1.2 - Math.sin(ry) * b * 1.5, oz = Math.sin(ry) * a * 1.2 + Math.cos(ry) * b * 1.5;
          if (b === 0) this.P(reg, new THREE.SphereGeometry(0.38, 7, 5), '#f08a24', mat4(x + ox, 0.3, z + oz, 0, 0, 0, 1.15, 0.8, 1.15));
          else this.P(reg, new THREE.IcosahedronGeometry(0.33, 0), '#8fcf6a', mat4(x + ox, 0.28, z + oz)); }
        this.host.addBox(x, z, 4, 4, 0.6); }
      // sarang lebah kayu
      for (let k = 0; k < 6; k++) { const p = this.place(reg, 1); if (!p) continue; const [x, z] = p;
        for (let j = 0; j < 3; j++) this.P(reg, box, j % 2 ? '#f2d27c' : '#e9c46a', mat4(x, 0.35 + j * 0.42, z, 0, 0.3, 0, 0.9 - j * 0.05, 0.4, 0.9 - j * 0.05));
        this.P(reg, box, '#a87a52', mat4(x, 1.6, z, 0, 0.3, 0, 1.1, 0.12, 1.1)); this.host.addCircle(x, z, 0.6); }
      // gerobak jerami
      for (let k = 0; k < 4; k++) { const p = this.place(reg, 2); if (!p) continue; const [x, z] = p; const ry = R() * 6;
        this.P(reg, box, '#a87a52', mat4(x, 0.8, z, 0, ry, 0, 2.6, 0.5, 1.4));
        this.P(reg, box, '#f2d27c', mat4(x, 1.35, z, 0, ry, 0, 2.3, 0.7, 1.2));
        for (const sx of [-1, 1]) this.P(reg, new THREE.CylinderGeometry(0.5, 0.5, 0.14, 10), '#6b4a36', mat4(x + Math.cos(ry) * 0 - Math.sin(ry) * sx * 0.78, 0.5, z + Math.cos(ry) * sx * 0.78, Math.PI / 2, -ry, 0));
        this.host.addCircle(x, z, 1.3); }
      scatter(reg, Math.floor(220 * d), (x, z) => tuft(reg, x, z, ['#8fbf5a', '#a9cf62', '#7fae4e']));
    }
    // ===== Rawa Kabut =====
    { const reg = 1;
      // jamur raksasa bercahaya
      for (let k = 0; k < 10; k++) { const p = this.place(reg, 1.6); if (!p) continue; const [x, z] = p; const s = 1 + R() * 0.8;
        this.P(reg, new THREE.CylinderGeometry(0.25 * s, 0.4 * s, 2.4 * s, 7), '#efe3c8', mat4(x, 1.2 * s, z));
        this.P(reg, new THREE.SphereGeometry(1.4 * s, 10, 6, 0, 6.29, 0, 1.5), R() > 0.5 ? '#7ff3d0' : '#b9a3ff', mat4(x, 2.3 * s, z, 0, 0, 0, 1, 0.75, 1), true);
        for (let j = 0; j < 5; j++) { const a = R() * 6.28; this.P(reg, new THREE.SphereGeometry(0.16 * s, 5, 4), '#ffffff', mat4(x + Math.cos(a) * 0.8 * s, 3.1 * s, z + Math.sin(a) * 0.8 * s)); }
        this.host.addCircle(x, z, 0.5 * s); }
      // titian papan kayu
      for (let k = 0; k < 6; k++) { const p = this.place(reg, 3); if (!p) continue; const [x, z] = p; const ry = R() * Math.PI;
        for (let j = -3; j <= 3; j++) { const ox = Math.cos(ry) * j * 0.75, oz = Math.sin(ry) * j * 0.75; this.P(reg, box, j % 2 ? '#8a6a46' : '#a07a52', mat4(x + ox, 0.18, z + oz, 0, -ry, 0, 0.6, 0.12, 1.7)); }
        for (const sx of [-1, 1]) for (const e of [-3, 3]) this.P(reg, new THREE.CylinderGeometry(0.08, 0.08, 0.9, 4), '#5a4630', mat4(x + Math.cos(ry) * e * 0.75 - Math.sin(ry) * sx * 0.9, 0.4, z + Math.sin(ry) * e * 0.75 + Math.cos(ry) * sx * 0.9)); }
      // pondok penyihir
      for (let k = 0; k < 2; k++) { const p = this.place(reg, 4); if (!p) continue; const [x, z] = p;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.P(reg, new THREE.CylinderGeometry(0.15, 0.15, 1.4, 5), '#5a4630', mat4(x + sx * 1.6, 0.7, z + sz * 1.6));
        this.P(reg, box, '#7a6448', mat4(x, 2.4, z, 0, 0.1, 0, 3.6, 2.2, 3.6));
        this.P(reg, new THREE.ConeGeometry(3.2, 2.6, 4), '#4f6a52', mat4(x, 4.8, z, 0.08, Math.PI / 4 + 0.1, 0.1));
        this.P(reg, box, '#ffd23f', mat4(x, 2.5, z + 1.82, 0, 0.1, 0, 0.7, 0.7, 0.05), true);
        this.P(reg, new THREE.CylinderGeometry(0.2, 0.25, 1.3, 6), '#3a3a3a', mat4(x + 0.9, 6, z - 0.4));
        this.host.addCircle(x, z, 2.6); }
      // batang lapuk
      for (let k = 0; k < 14 * d; k++) { const p = this.place(reg, 1.4); if (!p) continue; const [x, z] = p; const ry = R() * 6;
        this.P(reg, new THREE.CylinderGeometry(0.45, 0.5, 3, 7), '#6b5a4a', mat4(x, 0.42, z, Math.PI / 2, ry, 0));
        this.P(reg, new THREE.SphereGeometry(0.5, 6, 4), '#7d9a52', mat4(x, 0.82, z, 0, ry, 0, 1.6, 0.35, 0.9));
        this.host.addCircle(x, z, 0.9); }
      scatter(reg, Math.floor(200 * d), (x, z) => tuft(reg, x, z, ['#6f8a3e', '#8a9a4a', '#5f7a3a'], 5, 1));
    }
    // ===== Ngarai Mesa =====
    { const reg = 2;
      // menara air kayu
      for (let k = 0; k < 3; k++) { const p = this.place(reg, 2.5); if (!p) continue; const [x, z] = p;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.P(reg, new THREE.CylinderGeometry(0.12, 0.15, 4, 4), '#8a5a32', mat4(x + sx * 1.1, 2, z + sz * 1.1, sz * 0.08, 0, -sx * 0.08));
        this.P(reg, new THREE.CylinderGeometry(1.5, 1.5, 2, 10), '#b5764a', mat4(x, 5, z));
        this.P(reg, new THREE.ConeGeometry(1.7, 1, 10), '#7a4a2a', mat4(x, 6.5, z));
        this.host.addCircle(x, z, 1.6); }
      // tulang besar & tengkorak sapi
      for (let k = 0; k < 8; k++) { const p = this.place(reg, 2.5); if (!p) continue; const [x, z] = p; const ry = R() * 6;
        for (let j = 0; j < 5; j++) { const o = (j - 2) * 0.8; this.P(reg, new THREE.TorusGeometry(1.3 - Math.abs(j - 2) * 0.2, 0.12, 4, 10, Math.PI), '#f1ebdd', mat4(x + Math.cos(ry) * o, 0, z + Math.sin(ry) * o, 0, -ry + Math.PI / 2, 0)); }
        this.P(reg, new THREE.CylinderGeometry(0.15, 0.15, 4, 5), '#e6dcc8', mat4(x, 0.15, z, Math.PI / 2, -ry + Math.PI / 2, 0));
        this.host.addCircle(x, z, 1.4); }
      // roda gerobak & tong
      for (let k = 0; k < 8; k++) { const p = this.place(reg, 1); if (!p) continue; const [x, z] = p;
        if (k % 2) this.P(reg, new THREE.TorusGeometry(0.7, 0.08, 4, 12), '#6b4a36', mat4(x, 0.7, z, 0.2, R() * 6, 0));
        else { this.P(reg, new THREE.CylinderGeometry(0.45, 0.45, 1, 8), '#a8693e', mat4(x, 0.5, z)); this.P(reg, new THREE.TorusGeometry(0.46, 0.04, 3, 10), '#4a3326', mat4(x, 0.7, z, Math.PI / 2, 0, 0)); }
        this.host.addCircle(x, z, 0.6); }
      // tumbleweed + kerikil
      scatter(reg, Math.floor(40 * d), (x, z) => this.P(reg, new THREE.IcosahedronGeometry(0.45, 0), '#c9a86a', mat4(x, 0.45, z, R(), R(), R())));
      scatter(reg, Math.floor(160 * d), (x, z) => { for (let j = 0; j < 3; j++) this.P(reg, new THREE.DodecahedronGeometry(0.14 + R() * 0.12, 0), ['#c96b42', '#e09a5a', '#b5523f'][j], mat4(x + (R() - 0.5), 0.08, z + (R() - 0.5))); });
    }
    // ===== Tundra Salju =====
    { const reg = 3;
      // igloo
      for (let k = 0; k < 4; k++) { const p = this.place(reg, 3); if (!p) continue; const [x, z] = p; const ry = R() * 6;
        this.P(reg, new THREE.SphereGeometry(2.4, 12, 7, 0, 6.29, 0, 1.6), '#f4f8ff', mat4(x, 0, z));
        this.P(reg, new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10, 1, false, 0, Math.PI), '#e3eefa', mat4(x + Math.sin(ry) * 2.2, 0.5, z + Math.cos(ry) * 2.2, Math.PI / 2, ry, 0));
        this.P(reg, new THREE.TorusGeometry(2.0, 0.05, 3, 20), '#c9dcef', mat4(x, 0.8, z, Math.PI / 2, 0, 0));
        this.host.addCircle(x, z, 2.4); }
      // kereta luncur + kotak kayu
      for (let k = 0; k < 5; k++) { const p = this.place(reg, 1.3); if (!p) continue; const [x, z] = p; const ry = R() * 6;
        this.P(reg, box, '#c8643b', mat4(x, 0.45, z, 0, ry, 0, 1.8, 0.15, 0.8));
        for (const sx of [-1, 1]) this.P(reg, box, '#6b4a36', mat4(x - Math.sin(ry) * sx * 0.35, 0.2, z - Math.cos(ry) * sx * 0.35, 0, ry, 0, 2, 0.08, 0.08));
        this.P(reg, box, '#a87a52', mat4(x, 0.8, z, 0, ry + 0.3, 0, 0.6, 0.55, 0.55));
        this.host.addCircle(x, z, 1); }
      // batu bersalju & gundukan salju
      for (let k = 0; k < 40 * d; k++) { const p = this.place(reg, 1.2); if (!p) continue; const [x, z] = p; const s = 0.6 + R() * 1.1;
        this.P(reg, new THREE.DodecahedronGeometry(s, 0), '#8f9aa8', mat4(x, s * 0.4, z, R(), R() * 6, 0, 1, 0.7, 1));
        this.P(reg, new THREE.SphereGeometry(s * 0.85, 7, 4, 0, 6.29, 0, 1.2), '#ffffff', mat4(x, s * 0.55, z, 0, 0, 0, 1, 0.5, 1));
        this.host.addCircle(x, z, s * 0.8); }
      scatter(reg, Math.floor(120 * d), (x, z) => this.P(reg, new THREE.SphereGeometry(0.6 + R() * 0.6, 7, 4, 0, 6.29, 0, 1.3), '#ffffff', mat4(x, 0, z, 0, 0, 0, 1.4, 0.4, 1)));
    }
    // ===== Hutan Sakura =====
    { const reg = 4;
      // gerbang torii
      for (let k = 0; k < 6; k++) { const p = this.place(reg, 3); if (!p) continue; const [x, z] = p; const ry = R() * 6, cx = Math.cos(ry), sz = Math.sin(ry);
        for (const sx of [-1, 1]) { this.P(reg, new THREE.CylinderGeometry(0.22, 0.26, 4, 7), '#d8342a', mat4(x + cx * sx * 1.8, 2, z + sz * sx * 1.8)); this.host.addCircle(x + cx * sx * 1.8, z + sz * sx * 1.8, 0.35); }
        this.P(reg, box, '#2a1f1f', mat4(x, 4.2, z, 0, -ry, 0, 5.2, 0.35, 0.5));
        this.P(reg, box, '#d8342a', mat4(x, 3.85, z, 0, -ry, 0, 4.6, 0.3, 0.35));
        this.P(reg, box, '#d8342a', mat4(x, 3.2, z, 0, -ry, 0, 4.2, 0.22, 0.25)); }
      // rumpun bambu
      for (let k = 0; k < 16 * d; k++) { const p = this.place(reg, 1.6); if (!p) continue; const [x, z] = p;
        for (let j = 0; j < 7; j++) { const h = 4 + R() * 3, ox = (R() - 0.5) * 1.8, oz = (R() - 0.5) * 1.8;
          this.P(reg, new THREE.CylinderGeometry(0.09, 0.1, h, 5), j % 2 ? '#7fbf5a' : '#5f9a4a', mat4(x + ox, h / 2, z + oz, (R() - 0.5) * 0.1, 0, (R() - 0.5) * 0.1));
          this.P(reg, new THREE.ConeGeometry(0.35, 1, 4), '#8fcf6a', mat4(x + ox, h, z + oz)); }
        this.host.addCircle(x, z, 0.9); }
      // kolam koi kecil + jembatan
      for (let k = 0; k < 4; k++) { const p = this.place(reg, 4); if (!p) continue; const [x, z] = p;
        this.P(reg, new THREE.CylinderGeometry(3, 3, 0.06, 18), '#7cc6d6', mat4(x, 0.04, z, 0, 0, 0, 1, 1, 0.7), true);
        for (let j = 0; j < 9; j++) { const a = (j / 9) * 6.28; this.P(reg, new THREE.DodecahedronGeometry(0.4, 0), '#b9b0a0', mat4(x + Math.cos(a) * 3.1, 0.2, z + Math.sin(a) * 2.2)); }
        for (let j = 0; j < 3; j++) this.P(reg, new THREE.SphereGeometry(0.16, 5, 4), j ? '#ffffff' : '#ff7a1a', mat4(x + (R() - 0.5) * 3, 0.1, z + (R() - 0.5) * 2, 0, R() * 6, 0, 2, 0.5, 1));
        this.P(reg, new THREE.TorusGeometry(1.8, 0.12, 4, 12, Math.PI), '#d8342a', mat4(x, 0, z, 0, 0, 0, 1, 0.55, 1));
        for (let a = 0.15; a < Math.PI; a += 0.35) this.P(reg, box, '#a87a52', mat4(x + Math.cos(a) * 1.8, Math.sin(a) * 1.8 * 0.55 + 0.08, z, 0, 0, a - Math.PI / 2, 0.12, 0.45, 1.1));
        this.host.addCircle(x - 2.2, z, 0.8); this.host.addCircle(x + 2.2, z, 0.8); }
      scatter(reg, Math.floor(200 * d), (x, z) => tuft(reg, x, z, ['#9fcf6a', '#b8c46a', '#ffc9dc'], 4, 0.5));
    }
  }

  private flush() {
    for (let r = 0; r < 5; r++) {
      const b = this.parts[r];
      if (b.build.length) {
        const mat = makeToon({ vertexColors: true, halftone: 0.4, rim: 0.15, occlude: true });
        const om = this.q.tier !== 'rendah' ? makeOutline(1.6, undefined, INK, true) : null;
        for (const g of mergeChunks(b.build, this.q.tier === 'rendah' ? 80 : 48)) { const m = new THREE.Mesh(g, mat); if (om) m.add(new THREE.Mesh(g, om)); this.group.add(m); }
      }
      if (b.glow.length) { const mat = makeToon({ vertexColors: true, halftone: 0, glow: 1, emissive: 0.45, occlude: true }); for (const g of mergeChunks(b.glow, this.q.tier === 'rendah' ? 80 : 48)) this.group.add(new THREE.Mesh(g, mat)); }
    }
    this.parts = [];
  }

  // ---------- pagar duri ajaib (PRD E8) ----------
  private buildBarrier() {
    const segs: { x0: number; z0: number; x1: number; z1: number; reg: number }[] = [
      { x0: -V, z0: -V, x1: -V, z1: V, reg: 0 }, { x0: -V, z0: V, x1: V, z1: V, reg: 1 },
      { x0: V, z0: -V, x1: V, z1: V, reg: 2 }, { x0: -V, z0: -V, x1: V, z1: -V, reg: 3 },
    ];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      segs.push({ x0: sx * V, z0: sz * V, x1: sx * W, z1: sz * V, reg: 4 });
      segs.push({ x0: sx * V, z0: sz * V, x1: sx * V, z1: sz * W, reg: 4 });
    }
    for (const s of segs) {
      const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), n = Math.ceil(len / 2.2), ry = Math.atan2(s.x1 - s.x0, s.z1 - s.z0);
      const vert = s.x0 === s.x1; // garis x = konstan → geser x oleh WX(z); garis z = konstan → geser z oleh WZ(x)
      for (let k = 0; k <= n; k++) {
        const t = k / n; let x = s.x0 + (s.x1 - s.x0) * t, z = s.z0 + (s.z1 - s.z0) * t;
        if (Math.abs(x) >= W - 0.5 || Math.abs(z) >= W - 0.5) continue;
        if (vert) x -= WX(z); else z -= WZ(x);
        this.barrierData.push({ x, z, s: 1.1 + this.R() * 0.6, reg: s.reg, ry: ry + this.R() });
      }
    }
    const bush = merge([
      paint(new THREE.IcosahedronGeometry(1, 0), '#4f5a3a', mat4(0, 0.8, 0, 0, 0, 0, 1, 0.9, 1)),
      paint(new THREE.ConeGeometry(0.12, 0.6, 4), '#c9b7a0', mat4(0.6, 1.2, 0.3, 0, 0, -0.9)),
      paint(new THREE.ConeGeometry(0.12, 0.6, 4), '#c9b7a0', mat4(-0.5, 1.3, -0.2, 0.3, 0, 0.9)),
      paint(new THREE.ConeGeometry(0.12, 0.6, 4), '#c9b7a0', mat4(0.1, 1.7, 0.1, 0, 0, 0.1)),
      paint(new THREE.IcosahedronGeometry(0.7, 0), '#6a4a7a', mat4(0.5, 0.5, -0.5)),
    ]);
    const N = this.barrierData.length;
    this.barrier = new THREE.InstancedMesh(bush, makeToon({ vertexColors: true, halftone: 0.3, rim: 0.4 }), N);
    const bo = new THREE.InstancedMesh(bush, makeOutline(1.6, undefined, '#2a1f3d'), N); bo.instanceMatrix = this.barrier.instanceMatrix; this.barrier.add(bo);
    this.runes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.28, 0), makeToon({ color: '#c77dff', emissive: 0.9, halftone: 0, glow: 1 }), N);
    this.barrier.frustumCulled = false; this.runes.frustumCulled = false; bo.frustumCulled = false;
    this.group.add(this.barrier, this.runes);
    this.refreshBarrier(0);
  }
  /** tampilkan pagar hanya untuk bioma yang masih terkunci */
  refreshBarrier(open: number) {
    let n = 0, rn = 0;
    for (const b of this.barrierData) {
      if (open & (1 << b.reg)) continue;
      this.barrier.setMatrixAt(n++, mat4(b.x, 0, b.z, 0, b.ry, 0, b.s, b.s, b.s));
      if ((n & 3) === 0) this.runes.setMatrixAt(rn++, mat4(b.x, 2.4 + b.s * 0.4, b.z, 0, b.ry, 0));
    }
    this.barrier.count = n; (this.barrier.children[0] as THREE.InstancedMesh).count = n; this.runes.count = rn;
    this.barrier.instanceMatrix.needsUpdate = true; this.runes.instanceMatrix.needsUpdate = true;
  }
  /** titik-titik pagar bioma (untuk asap komik saat terbuka) */
  barrierPoints(reg: number) { return this.barrierData.filter((b) => b.reg === reg); }

  // ---------- partikel salju / kelopak ----------
  private buildParticles() {
    const n = this.q.tier === 'rendah' ? 160 : 320;
    const g = new THREE.BufferGeometry();
    this.pData = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pData, 3));
    this.particles = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.22, transparent: true, opacity: 0.9, depthWrite: false }));
    this.particles.frustumCulled = false; this.particles.visible = false;
    this.group.add(this.particles);
  }
  inMud(x: number, z: number) { for (const m of this.mud) if ((x - m.x) ** 2 + (z - m.z) ** 2 < m.r * m.r) return true; return false; }

  private pMode = -1;
  update(dt: number, t: number, cx: number, cz: number) {
    const reg = regionAt(cx, cz), mode = reg === 3 ? 0 : reg === 4 ? 1 : -1;
    const p = this.pData, n = p.length / 3;
    if (mode !== this.pMode) {
      this.pMode = mode; this.particles.visible = mode >= 0;
      const m = this.particles.material as THREE.PointsMaterial;
      m.color.set(mode === 0 ? '#ffffff' : '#ffb7d0'); m.size = mode === 0 ? 0.22 : 0.3;
      for (let i = 0; i < n; i++) { p[i * 3] = cx + (Math.random() * 2 - 1) * 30; p[i * 3 + 1] = Math.random() * 12; p[i * 3 + 2] = cz + (Math.random() * 2 - 1) * 30; }
    }
    if (mode >= 0) {
      const fall = mode === 0 ? 2.2 : 1.2;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        p[o + 1] -= fall * dt; p[o] += Math.sin(t * 1.3 + i) * dt * 0.8 + (mode ? 0.6 : 0.2) * dt;
        if (p[o + 1] < 0 || Math.abs(p[o] - cx) > 32 || Math.abs(p[o + 2] - cz) > 32) { p[o] = cx + (Math.random() * 2 - 1) * 30; p[o + 1] = 10 + Math.random() * 3; p[o + 2] = cz + (Math.random() * 2 - 1) * 30; }
      }
      (this.particles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    (this.runes.material as THREE.ShaderMaterial).uniforms.uEmissive.value = 0.7 + Math.sin(t * 2.6) * 0.2;
  }
}
