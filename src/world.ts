import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeToon, makeOutline, G } from './toon';
import { paint, merge, mat4, rng, mergeChunks } from './geo';
import type { QualitySettings } from './quality';
import { Biomes, WORLD_HALF, REGION_RECTS, regionAt, regionRaw, Rect, WX, WZ } from './biomes';
export { WORLD_HALF, regionAt };

export const MAP_HALF = 66;

interface Col { k: 0 | 1; x: number; z: number; r: number; x0: number; x1: number; z0: number; z1: number; h: number; }

// Palet cozy musim gugur (PRD B3)
const LEAF_COLORS = ['#f07b3f', '#f59e42', '#e8553a', '#f7c548', '#d9452f', '#ffb85c', '#c9683a'];
const WOOD = '#8b5a3c', WOOD_D = '#6b4330', STONE = '#c9bba3', CREAM = '#fff1dc', INK = '#4a3326';
const WALLS = ['#fde6c8', '#f9d3c0', '#dcebd0', '#d8e4f0', '#f6e3a6', '#f3d0dc'];
const ROOFS = ['#c8643b', '#b5523f', '#8f6b45', '#d98a4a', '#7c5a8f', '#5f7f6a'];

// Zona (PRD B3)
export const ZONES = {
  cottage: new THREE.Vector2(-32, -30),
  lake: new THREE.Vector2(33, -31),
  garden: new THREE.Vector2(-31, 33),
  forest: new THREE.Vector2(44, 6),
};
/** Gua Kristal (dungeon) di tenggara. */
export const DUNGEON = { x: 37, z: 38, r: 14 };
export const inDungeon = (x: number, z: number) => (x - DUNGEON.x) ** 2 + (z - DUNGEON.z) ** 2 < (DUNGEON.r - 1.5) ** 2;

// jalan setapak melengkung (polyline)
const PATHS: { pts: [number, number][]; w: number }[] = [
  { pts: [[0, 14], [3, 24], [-2, 36], [2, 50], [0, 66]], w: 2.0 },
  { pts: [[0, -14], [-3, -26], [2, -40], [-1, -66]], w: 2.0 },
  { pts: [[14, 0], [26, -3], [40, 2], [66, 0]], w: 2.0 },
  { pts: [[-14, 0], [-26, 3], [-40, -2], [-66, 0]], w: 2.0 },
  { pts: [[-10, -10], [-18, -17], [-24, -24], [-28, -26]], w: 1.6 },
  { pts: [[10, -10], [18, -16], [25, -22], [27, -24]], w: 1.6 },
  { pts: [[-10, 10], [-17, 18], [-23, 26], [-25, 28]], w: 1.6 },
  { pts: [[10, 10], [17, 17], [24, 24], [29, 30]], w: 1.6 },
];
function segDist(px: number, pz: number, x0: number, z0: number, x1: number, z1: number) {
  const dx = x1 - x0, dz = z1 - z0; const l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / l2));
  return Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t));
}
function pathMask(x: number, z: number): number {
  let d = Math.abs(Math.hypot(x, z) - 13) - 2.0;
  for (const p of PATHS) for (let k = 0; k < p.pts.length - 1; k++) d = Math.min(d, segDist(x, z, p.pts[k][0], p.pts[k][1], p.pts[k + 1][0], p.pts[k + 1][1]) - p.w);
  return 1 - THREE.MathUtils.smoothstep(d, -0.5, 0.7);
}

/** true bila (x,z) di jalan setapak (untuk warna debu jejak) */
export const isPath = (x: number, z: number) => pathMask(x, z) > 0.4;

export class World {
  group = new THREE.Group();
  cols: Col[] = [];
  spots: THREE.Vector2[] = [];
  dungeonSpots: THREE.Vector2[] = [];
  lamps: THREE.Vector3[] = [];
  forge = new THREE.Vector3(); // api unggun piknik (lampu oranye)
  private grid: number[][] = [];
  private cell = 4;
  private gN: number;
  private falling!: THREE.InstancedMesh;
  private fallData!: Float32Array;
  private waters: THREE.Mesh[] = [];
  private sails!: THREE.Group;
  private crystals!: THREE.Mesh;
  private ribbons!: THREE.InstancedMesh;
  private ribData!: Float32Array;
  private parts: Record<string, THREE.BufferGeometry[]> = { build: [], glow: [], small: [], crystal: [] };
  fallRate = 1;
  wind = 0;
  biomes!: Biomes;
  /** bit per bioma yang sudah terbuka (PRD v0.5 E8) */
  openMask = 0;
  private openRects: { r: Rect; sh: [boolean, boolean, boolean, boolean] }[] = [];

  constructor(private q: QualitySettings, seed = 7) {
    this.gN = Math.ceil((WORLD_HALF * 2 + 20) / this.cell);
    this.setOpen(0);
    for (let i = 0; i < this.gN * this.gN; i++) this.grid.push([]);
    const R = rng(seed);
    this.buildGround();
    this.buildCenter();
    this.buildCottages();
    this.buildLake();
    this.buildGarden(R);
    this.buildDungeon(R);
    this.buildForest(R);
    this.buildBorder(R);
    this.biomes = new Biomes(q, this, rng(seed + 99));
    this.group.add(this.biomes.group);
    this.waters.push(...this.biomes.waters);
    this.buildLamps();
    this.flushParts();
    this.buildTrees(R);
    this.buildDecor(R);
    this.buildGrass(R);
    this.buildLeaves(R);
    this.buildRibbons(R);
    for (let i = 0; i < 500 && this.spots.length < 40; i++) {
      const a = R() * Math.PI * 2, d = 8 + R() * (MAP_HALF - 12);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!this.blocked(x, z, 1.6, true) && !inDungeon(x, z)) this.spots.push(new THREE.Vector2(x, z));
    }
    for (let i = 0; i < 200 && this.dungeonSpots.length < 8; i++) {
      const a = R() * Math.PI * 2, d = 2 + R() * (DUNGEON.r - 5);
      const x = DUNGEON.x + Math.cos(a) * d, z = DUNGEON.z + Math.sin(a) * d;
      if (!this.blocked(x, z, 1.4, true)) this.dungeonSpots.push(new THREE.Vector2(x, z));
    }
  }

  // ---------- collider ----------
  // ---------- area terbuka (PRD v0.5 E8) ----------
  setOpen(mask: number) {
    this.openMask = mask;
    const isOpenReg = (reg: number) => reg === -1 || (reg >= 0 && (mask & (1 << reg)) !== 0);
    const rects: Rect[] = [[-MAP_HALF, MAP_HALF, -MAP_HALF, MAP_HALF]];
    for (let r = 0; r < 5; r++) if (mask & (1 << r)) rects.push(...REGION_RECTS[r]);
    // sisi yang berbatasan dengan area tertutup / tepi dunia perlu jarak aman
    this.openRects = rects.map((r) => {
      const mz = (r[2] + r[3]) / 2, mx = (r[0] + r[1]) / 2;
      return { r, sh: [!isOpenReg(regionRaw(r[0] - 1, mz)), !isOpenReg(regionRaw(r[1] + 1, mz)), !isOpenReg(regionRaw(mx, r[2] - 1)), !isOpenReg(regionRaw(mx, r[3] + 1))] as [boolean, boolean, boolean, boolean] };
    });
    this.biomes?.refreshBarrier(mask);
  }
  unlock(reg: number) { this.setOpen(this.openMask | (1 << reg)); }
  /** titik (x,z) berada di area terbuka dengan jarak aman m */
  isOpen(x: number, z: number, m = 0) {
    // v0.7: batas berkelok — cek di ruang lengkung (u, v); tepi dunia (±WORLD_HALF) tetap memakai koordinat asli
    // jalur tercepat: jauh di dalam lembah (lengkungan maks ±7,5 m) → tanpa hitung sinus
    const inner = MAP_HALF - 7.6 - m;
    if (x < inner && x > -inner && z < inner && z > -inner) return true;
    const u = x + WX(z), v = z + WZ(x);
    if (u < MAP_HALF - m && u > m - MAP_HALF && v < MAP_HALF - m && v > m - MAP_HALF) return true; // lembah (batas berkelok)
    const E = WORLD_HALF;
    for (const o of this.openRects) {
      const r = o.r;
      const a0 = r[0] <= -E ? x : u, a1 = r[1] >= E ? x : u, b0 = r[2] <= -E ? z : v, b1 = r[3] >= E ? z : v;
      if (a0 >= r[0] + (o.sh[0] ? m : 0) && a1 <= r[1] - (o.sh[1] ? m : 0) && b0 >= r[2] + (o.sh[2] ? m : 0) && b1 <= r[3] - (o.sh[3] ? m : 0)) return true;
    }
    return false;
  }
  /** proyeksikan ke titik terdekat di area terbuka */
  clampOpen(x: number, z: number, m: number, out: { x: number; z: number }) {
    if (this.isOpen(x, z, m)) { out.x = x; out.z = z; return; }
    // proyeksi di ruang lengkung lalu balik ke dunia (2 iterasi cukup karena lengkungan halus)
    const u = x + WX(z), v = z + WZ(x), E = WORLD_HALF;
    let best = Infinity, bu = u, bv = v;
    for (const o of this.openRects) {
      const r = o.r;
      const cu = Math.max(r[0] + (o.sh[0] ? m : 0), Math.min(u, r[1] - (o.sh[1] ? m : 0)));
      const cv = Math.max(r[2] + (o.sh[2] ? m : 0), Math.min(v, r[3] - (o.sh[3] ? m : 0)));
      const d = (cu - u) ** 2 + (cv - v) ** 2;
      if (d < best) { best = d; bu = cu; bv = cv; }
    }
    let wx = x, wz = z;
    for (let k = 0; k < 3; k++) { const nx = bu - WX(wz), nz = bv - WZ(wx); wx = nx; wz = nz; }
    wx = Math.max(-E + m, Math.min(E - m, wx)); wz = Math.max(-E + m, Math.min(E - m, wz));
    if (!this.isOpen(wx, wz, m)) { // sisa kecil: geser sedikit ke tengah lembah
      for (let k = 0; k < 8 && !this.isOpen(wx, wz, m); k++) { wx *= 0.97; wz *= 0.97; }
    }
    out.x = wx; out.z = wz;
  }
  /** titik spawn peti/crate di semua area yang terbuka */
  openSpots(): THREE.Vector2[] {
    const a = [...this.spots];
    for (let r = 0; r < 5; r++) if (this.openMask & (1 << r)) a.push(...this.biomes.spots[r]);
    return a;
  }
  inMud(x: number, z: number) { return regionAt(x, z) === 1 && this.biomes.inMud(x, z); }

  private insert(idx: number, x0: number, x1: number, z0: number, z1: number) {
    const off = WORLD_HALF + 10;
    const gx0 = Math.floor((x0 + off) / this.cell), gx1 = Math.floor((x1 + off) / this.cell);
    const gz0 = Math.floor((z0 + off) / this.cell), gz1 = Math.floor((z1 + off) / this.cell);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) if (gx >= 0 && gz >= 0 && gx < this.gN && gz < this.gN) this.grid[gz * this.gN + gx].push(idx);
  }
  addCircle(x: number, z: number, r: number, h = 99) {
    const idx = this.cols.push({ k: 0, x, z, r, x0: 0, x1: 0, z0: 0, z1: 0, h }) - 1;
    this.insert(idx, x - r, x + r, z - r, z + r);
  }
  addBox(cx: number, cz: number, w: number, d: number, h = 99) {
    const c: Col = { k: 1, x: cx, z: cz, r: 0, x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, h };
    const idx = this.cols.push(c) - 1;
    this.insert(idx, c.x0, c.x1, c.z0, c.z1);
  }

  resolve(x: number, z: number, r: number, y: number, out: { x: number; z: number }) {
    const off = WORLD_HALF + 10;
    for (let pass = 0; pass < 2; pass++) {
      const gx = Math.floor((x + off) / this.cell), gz = Math.floor((z + off) / this.cell);
      if (gx < 0 || gz < 0 || gx >= this.gN || gz >= this.gN) break;
      const list = this.grid[gz * this.gN + gx];
      for (let i = 0; i < list.length; i++) {
        const c = this.cols[list[i]];
        if (y > c.h) continue;
        if (c.k === 0) {
          const dx = x - c.x, dz = z - c.z, rr = c.r + r;
          const d2 = dx * dx + dz * dz;
          if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); x = c.x + (dx / d) * rr; z = c.z + (dz / d) * rr; }
        } else {
          const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1));
          const dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 > 1e-6) { const d = Math.sqrt(d2); x = nx + (dx / d) * r; z = nz + (dz / d) * r; }
            else {
              // di dalam kotak: keluar lewat sisi terdekat
              const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, rr, t, b);
              if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
            }
          }
        }
      }
    }
    this.clampOpen(x, z, r, out);
  }

  blocked(x: number, z: number, r: number, allowPath = false) {
    if (!this.isOpen(x, z, 2)) return true;
    const off = WORLD_HALF + 10, R = r + 6; // kolider terbesar ±6 m
    const gx0 = Math.max(0, Math.floor((x - R + off) / this.cell)), gx1 = Math.min(this.gN - 1, Math.floor((x + R + off) / this.cell));
    const gz0 = Math.max(0, Math.floor((z - R + off) / this.cell)), gz1 = Math.min(this.gN - 1, Math.floor((z + R + off) / this.cell));
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const list = this.grid[gz * this.gN + gx];
      for (let i = 0; i < list.length; i++) {
        const c = this.cols[list[i]];
        if (c.k === 0) { if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true; }
        else if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
      }
    }
    return !allowPath && pathMask(x, z) > 0.3;
  }

  // ---------- helper ----------
  private P(bucket: string, g: THREE.BufferGeometry, color: string, m: THREE.Matrix4) { this.parts[bucket].push(paint(g, color, m)); }
  private bigTrees: { x: number; z: number; s: number }[] = [];
  lampTint: (THREE.Color | null)[] = [];
  private addLamp(x: number, y: number, z: number, tint: string | null = null) { this.lamps.push(new THREE.Vector3(x, y, z)); this.lampTint.push(tint ? new THREE.Color(tint) : null); }

  private flushParts() {
    // per petak 32 m → frustum culling (PRD v0.7 ringan)
    const bm = makeToon({ vertexColors: true, halftone: 0.45, rim: 0.15, occlude: true }), bo = makeOutline(1.8, undefined, INK, true);
    for (const b of mergeChunks(this.parts.build, this.q.tier === 'rendah' ? 80 : 48)) { const mb = new THREE.Mesh(b, bm); mb.add(new THREE.Mesh(b, bo)); this.group.add(mb); }
    const gm = makeToon({ vertexColors: true, halftone: 0, glow: 1, emissive: 0.25, occlude: true });
    if (this.parts.glow.length) for (const g of mergeChunks(this.parts.glow, this.q.tier === 'rendah' ? 80 : 48)) this.group.add(new THREE.Mesh(g, gm));
    if (this.parts.small.length) {
      const sm = makeToon({ vertexColors: true, halftone: 0.4, occlude: true }), so = this.q.tier !== 'rendah' ? makeOutline(1.5, undefined, INK, true) : null;
      for (const s of mergeChunks(this.parts.small, this.q.tier === 'rendah' ? 80 : 48)) { const ms = new THREE.Mesh(s, sm); if (so) ms.add(new THREE.Mesh(s, so)); this.group.add(ms); }
    }
    const c = merge(this.parts.crystal);
    this.crystals = new THREE.Mesh(c, makeToon({ vertexColors: true, halftone: 0, emissive: 0.75, rim: 1, occlude: true }));
    this.crystals.add(new THREE.Mesh(c, makeOutline(1.6, undefined, '#2a1f3d', true)));
    this.group.add(this.crystals);
  }

  // ---------- tanah ----------
  private buildGround() {
    const size = WORLD_HALF * 2 + 60, seg = this.q.tier === 'rendah' ? 120 : this.q.tier === 'sedang' ? 160 : 200;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const grassA = new THREE.Color('#b5bd5a'), grassB = new THREE.Color('#93ab4e'), gold = new THREE.Color('#e3be5f'), leafy = new THREE.Color('#e89a52');
    const path = new THREE.Color('#ecd5a8'), out = new THREE.Color('#a39a5a'), cave = new THREE.Color('#6f667d'), caveD = new THREE.Color('#585068'), soil = new THREE.Color('#9a6a42'), shore = new THREE.Color('#e9d9a4');
    const c = new THREE.Color(), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (Biomes.ground(x, z, c, tmp)) { if (Math.abs(x) > WORLD_HALF || Math.abs(z) > WORLD_HALF) c.lerp(out, 0.4); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; continue; }
      const n = Math.sin(x * 0.09) * Math.cos(z * 0.11) + Math.sin(x * 0.27 + z * 0.19) * 0.5;
      c.copy(grassA).lerp(grassB, THREE.MathUtils.clamp(n * 0.5 + 0.5, 0, 1));
      c.lerp(gold, THREE.MathUtils.clamp(Math.sin(x * 0.05 + 1.7) * Math.sin(z * 0.06) * 1.4, 0, 0.55));
      // hamparan daun gugur di bawah pohon
      c.lerp(leafy, THREE.MathUtils.clamp((Math.sin(x * 0.21 + 2) * Math.cos(z * 0.17 + 1) - 0.35) * 1.2, 0, 0.55));
      const g0 = ZONES.garden; if (x > g0.x - 9 && x < g0.x + 9 && z > g0.y - 7 && z < g0.y + 7) c.lerp(soil, 0.75 * (0.55 + 0.45 * Math.abs(Math.sin(z * 1.6))));
      const lx = (x - ZONES.lake.x) / 11.5, lz = (z - ZONES.lake.y) / 9; const le = lx * lx + lz * lz; if (le < 1.3) c.lerp(shore, THREE.MathUtils.clamp((1.3 - le) * 2, 0, 0.8));
      c.lerp(path, pathMask(x, z) * 0.9);
      const dd = Math.hypot(x - DUNGEON.x, z - DUNGEON.z);
      if (dd < DUNGEON.r + 1) { c.lerp(cave, THREE.MathUtils.clamp((DUNGEON.r + 1 - dd) / 3, 0, 1)); if ((Math.floor(x * 0.5) + Math.floor(z * 0.5)) % 2 === 0) c.lerp(caveD, 0.35 * THREE.MathUtils.clamp((DUNGEON.r - 1 - dd) / 2, 0, 1)); }
      if (regionAt(x, z) !== -1) c.lerp(out, 0.35);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.group.add(new THREE.Mesh(g, makeToon({ vertexColors: true, halftone: 0.15 })));
  }

  // ---------- tengah: pohon maple raksasa + lampu tali ----------
  private buildCenter() {
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.P('build', new THREE.CylinderGeometry(1.1, 1.7, 6, 12), '#7a4e33', mat4(0, 3, 0));
    for (let k = 0; k < 5; k++) { const a = k * 1.256 + 0.3; this.P('build', new THREE.CylinderGeometry(0.25, 0.55, 2.2, 7), '#7a4e33', mat4(Math.cos(a) * 1.5, 0.35, Math.sin(a) * 1.5, Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1)); }
    // dahan
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.6; this.P('build', new THREE.CylinderGeometry(0.25, 0.45, 3.2, 7), '#7a4e33', mat4(Math.cos(a) * 1.2, 6.4, Math.sin(a) * 1.2, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8)); }
    this.bigTrees.push({ x: 0, z: 0, s: 2.3 });
    this.addCircle(0, 0, 1.8);
    // bangku melingkar (4 lengkung, ada celah)
    for (let k = 0; k < 4; k++) {
      for (let j = -1; j <= 1; j++) {
        const a = k * Math.PI / 2 + Math.PI / 4 + j * 0.3, x = Math.cos(a) * 4.3, z = Math.sin(a) * 4.3, ry = Math.atan2(x, z);
        this.P('build', box, WOOD, mat4(x, 0.55, z, 0, ry, 0, 1.4, 0.12, 0.6));
        this.P('build', box, WOOD_D, mat4(x - Math.sin(ry) * 0.28, 0.9, z - Math.cos(ry) * 0.28, 0.15, ry, 0, 1.4, 0.5, 0.08));
        this.P('build', box, WOOD_D, mat4(x, 0.25, z, 0, ry, 0, 1.1, 0.5, 0.4));
      }
      const a = k * Math.PI / 2 + Math.PI / 4; this.addCircle(Math.cos(a) * 4.3, Math.sin(a) * 4.3, 1.4, 0.8);
    }
    // tiang lampu tali + bohlam + bendera segitiga
    const bulbs = ['#fff3c4', '#ffd27a', '#ffc2d1', '#fff3c4'];
    const bunt = ['#f08a3c', '#8db48e', '#f7c548', '#d8586b', '#8ec5e8'];
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + Math.PI / 6, px = Math.cos(a) * 10.5, pz = Math.sin(a) * 10.5;
      this.P('build', new THREE.CylinderGeometry(0.12, 0.16, 4.6, 7), WOOD, mat4(px, 2.3, pz));
      this.P('build', box, WOOD_D, mat4(px, 4.3, pz, 0, a, 0, 0.7, 0.12, 0.12));
      this.P('glow', new THREE.SphereGeometry(0.22, 10, 8), '#ffd27a', mat4(px, 3.9, pz));
      this.addCircle(px, pz, 0.3);
      this.addLamp(px, 3.9, pz);
      const x0 = Math.cos(a) * 1.2, z0 = Math.sin(a) * 1.2, y0 = 5.6, y1 = 4.4;
      const n = 12;
      for (let i = 1; i < n; i++) {
        const t = i / n, x = x0 + (px - x0) * t, z = z0 + (pz - z0) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 1.1;
        if (i % 2) this.P('glow', new THREE.SphereGeometry(0.12, 6, 5), bulbs[i % 4], mat4(x, y - 0.12, z));
        else this.P('small', new THREE.ConeGeometry(0.2, 0.42, 3), bunt[(i / 2 + k) % 5], mat4(x, y - 0.25, z, Math.PI, a, 0, 1, 1, 0.2));
      }
    }
    // petak bunga di ring jalan
    const fl = ['#ff9fb0', '#fff3c4', '#f7c548', '#c9a0e8', '#ff7a5c'];
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + 0.1, r = k % 2 ? 16.5 : 9.3;
      if (pathMask(Math.cos(a) * r, Math.sin(a) * r) > 0.2) continue;
      for (let j = 0; j < 6; j++) { const x = Math.cos(a) * r + Math.cos(j * 1.05) * 0.55, z = Math.sin(a) * r + Math.sin(j * 1.05) * 0.55; this.P('small', new THREE.SphereGeometry(0.17, 6, 4), fl[(k + j) % 5], mat4(x, 0.32, z)); this.P('small', new THREE.CylinderGeometry(0.03, 0.03, 0.3, 4), '#6f8f4a', mat4(x, 0.15, z)); }
    }
    // kedai teh mungil dengan kanopi belang
    this.teaHouse(-22, 7, 0.55);
    // sumur batu
    this.P('build', new THREE.CylinderGeometry(1.1, 1.2, 1, 14), STONE, mat4(15, 0.5, -18));
    this.P('build', new THREE.CylinderGeometry(0.85, 0.85, 1.02, 14, 1, true), '#6fa8b8', mat4(15, 0.51, -18));
    for (const sx of [-1, 1]) this.P('build', box, WOOD, mat4(15 + sx * 0.95, 1.6, -18, 0, 0, 0, 0.14, 2.2, 0.14));
    this.P('build', new THREE.ConeGeometry(1.5, 1, 4), ROOFS[0], mat4(15, 3.1, -18, 0, Math.PI / 4, 0));
    this.addCircle(15, -18, 1.3);
  }

  private teaHouse(x: number, z: number, ry: number) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const W = 6, D = 4.5, h = 3.2;
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const L = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
    this.P('build', new RoundedBoxGeometry(W, h, D, 2, 0.25), '#fde6c8', mat4(x, h / 2, z, 0, ry, 0));
    this.P('build', new THREE.CylinderGeometry(1, 1, 1, 3), '#c8643b', mat4(x, h + 1.0, z, Math.PI / 2, ry, 0, W * 0.48, D + 0.9, 1.9));
    // kanopi belang di depan
    for (let s = 0; s < 6; s++) { const [ax, az] = L(-W / 2 + 0.5 + s * 1.0, D / 2 + 0.75); this.P('build', box, s % 2 ? '#fff6e9' : '#8db48e', mat4(ax, 2.55, az, 0.35, ry, 0, 1.0, 0.08, 1.5)); }
    const [dx, dz] = L(0, D / 2 + 0.06); this.P('build', new RoundedBoxGeometry(1.0, 1.8, 0.15, 2, 0.06), WOOD_D, mat4(dx, 0.9, dz, 0, ry, 0));
    for (const sx of [-1.8, 1.8]) { const [wx, wz] = L(sx, D / 2 + 0.06); this.P('glow', new RoundedBoxGeometry(1.1, 0.9, 0.1, 2, 0.08), '#ffd98a', mat4(wx, 1.7, wz, 0, ry, 0)); }
    // meja & payung di luar
    for (const sx of [-1, 1]) {
      const [tx, tz] = L(sx * 2.2, D / 2 + 3);
      this.P('build', new THREE.CylinderGeometry(0.6, 0.6, 0.1, 12), CREAM, mat4(tx, 0.85, tz));
      this.P('build', new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6), WOOD_D, mat4(tx, 1.2, tz));
      this.P('build', new THREE.ConeGeometry(1.3, 0.6, 8), sx > 0 ? '#d8586b' : '#f08a3c', mat4(tx, 2.5, tz));
      this.P('small', new THREE.CylinderGeometry(0.09, 0.07, 0.15, 8), '#fff6e9', mat4(tx + 0.2, 0.97, tz));
      this.addCircle(tx, tz, 0.8, 1);
    }
    const [cx, cz] = L(0, 0); this.addCircle(cx, cz, 3.0);
    const [c2x, c2z] = L(-1.8, 0); this.addCircle(c2x, c2z, 2.4); const [c3x, c3z] = L(1.8, 0); this.addCircle(c3x, c3z, 2.4);
    const [lx, lz] = L(0, D / 2 + 0.3); this.addLamp(lx, 2.6, lz);
  }

  // ---------- cottage bulat ----------
  private cottage(x: number, z: number, r: number, wall: string, roof: string, face: number) {
    const dx = Math.cos(face), dz = Math.sin(face), ry = Math.atan2(dx, dz);
    this.P('build', new THREE.CylinderGeometry(r * 1.07, r * 1.12, 0.45, 20), STONE, mat4(x, 0.22, z));
    this.P('build', new THREE.CylinderGeometry(r, r * 1.04, 2.9, 20), wall, mat4(x, 1.6, z));
    const rh = r * 1.55;
    this.P('build', new THREE.ConeGeometry(r * 1.5, rh, 20), roof, mat4(x, 3.05 + rh / 2 - 0.2, z, (Math.sin(x) * 0.08), 0, Math.cos(z) * 0.08));
    this.P('build', new THREE.TorusGeometry(r * 1.42, 0.16, 6, 22), roof, mat4(x, 2.92, z, Math.PI / 2, 0, 0));
    this.P('build', new THREE.SphereGeometry(0.22, 8, 6), '#f7c548', mat4(x, 3.0 + rh - 0.1, z));
    // pintu bulat-atas
    const fx = x + dx * (r + 0.02), fz = z + dz * (r + 0.02);
    this.P('build', new RoundedBoxGeometry(1.0, 1.9, 0.2, 2, 0.12), '#7a4b33', mat4(fx, 1.05, fz, 0, ry, 0));
    this.P('build', new THREE.CylinderGeometry(0.5, 0.5, 0.2, 12, 1, false, 0, Math.PI), '#7a4b33', mat4(fx, 2.0, fz, Math.PI / 2, ry, Math.PI / 2));
    this.P('small', new THREE.SphereGeometry(0.06, 6, 4), '#f7c548', mat4(fx + dz * 0.3, 1.05, fz - dx * 0.3));
    // jendela bundar bercahaya
    for (const off of [-0.95, 0.95]) {
      const a = face + off, wx = x + Math.cos(a) * (r + 0.02), wz = z + Math.sin(a) * (r + 0.02), wy = Math.atan2(Math.cos(a), Math.sin(a));
      this.P('glow', new THREE.CylinderGeometry(0.36, 0.36, 0.1, 14), '#ffd98a', mat4(wx, 1.85, wz, Math.PI / 2, wy, 0));
      this.P('build', new THREE.TorusGeometry(0.4, 0.07, 5, 14), '#fff6e9', mat4(wx, 1.85, wz, 0, wy, 0));
      // kotak bunga
      this.P('build', new THREE.BoxGeometry(0.9, 0.22, 0.3), WOOD, mat4(wx + Math.cos(a) * 0.15, 1.3, wz + Math.sin(a) * 0.15, 0, wy, 0));
      for (let k = -1; k <= 1; k++) this.P('small', new THREE.SphereGeometry(0.13, 6, 4), ['#ff9fb0', '#fff3c4', '#d8586b'][k + 1], mat4(wx + Math.cos(a) * 0.2 + Math.cos(wy) * k * 0.28, 1.48, wz + Math.sin(a) * 0.2 - Math.sin(wy) * k * 0.28));
    }
    // cerobong
    const ca = face + Math.PI * 0.8;
    this.P('build', new RoundedBoxGeometry(0.6, 1.6, 0.6, 2, 0.08), '#b07a5a', mat4(x + Math.cos(ca) * r * 0.65, 3.0 + rh * 0.55, z + Math.sin(ca) * r * 0.65));
    // kotak surat & lampu teras
    const mx = x + dx * (r + 2.2) + dz * 1.3, mz = z + dz * (r + 2.2) - dx * 1.3;
    this.P('build', new THREE.CylinderGeometry(0.06, 0.06, 1.1, 5), WOOD_D, mat4(mx, 0.55, mz));
    this.P('build', new RoundedBoxGeometry(0.35, 0.32, 0.55, 2, 0.1), '#d8586b', mat4(mx, 1.2, mz, 0, ry, 0));
    this.addCircle(mx, mz, 0.25, 1.2);
    this.P('glow', new THREE.SphereGeometry(0.16, 8, 6), '#ffd27a', mat4(fx + dz * 0.8, 2.3, fz - dx * 0.8));
    this.addLamp(fx + dx * 0.6, 2.3, fz + dz * 0.6);
    this.addCircle(x, z, r + 0.25);
  }

  private buildCottages() {
    const { x: cx, y: cz } = ZONES.cottage;
    const list: [number, number, number][] = [[-7, -6, 2.6], [6, -8, 2.8], [-10, 6, 2.4], [5, 5, 2.5], [14, -1, 2.3], [-2, -17, 2.6], [-17, -6, 2.4]];
    list.forEach(([ox, oz, r], k) => {
      const x = cx + ox, z = cz + oz;
      const face = Math.atan2(-oz + 2, -ox + 2); // pintu menghadap tengah dusun
      this.cottage(x, z, r, WALLS[k % WALLS.length], ROOFS[k % ROOFS.length], face);
    });
    // pagar kayu putih pendek (bisa dilompati)
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (const [x0, z0, x1, z1] of [[cx - 4, cz + 12, cx + 6, cz + 12], [cx + 10, cz + 8, cx + 10, cz + 14]] as [number, number, number, number][]) {
      const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
      for (let t = 0; t <= L; t += 0.6) { const x = x0 + (x1 - x0) * t / L, z = z0 + (z1 - z0) * t / L; this.P('build', box, '#fff6e9', mat4(x, 0.45, z, 0, ry, 0, 0.12, 0.9, 0.12)); }
      this.P('build', box, '#fff6e9', mat4((x0 + x1) / 2, 0.6, (z0 + z1) / 2, 0, ry, 0, 0.06, 0.1, L));
      this.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.3, Math.abs(z1 - z0) + 0.3, 1.0);
    }
  }

  // ---------- danau, dermaga, piknik ----------
  private buildLake() {
    const { x: lx, y: lz } = ZONES.lake, rx = 10, rz = 7.5;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 40), makeToon({ color: '#7cc6d6', emissive: 0.28, halftone: 0.15, rim: 0.3 }));
    water.scale.set(rx, 1, rz); water.position.set(lx, 0.05, lz); this.group.add(water); this.waters.push(water);
    this.P('build', new THREE.TorusGeometry(1, 0.035, 5, 40), '#d9c9a0', mat4(lx, 0.06, lz, Math.PI / 2, 0, 0, rx, rz, 4));
    for (let gx = -rx; gx <= rx; gx += 2.6) for (let gz = -rz; gz <= rz; gz += 2.6) {
      const e = (gx / (rx - 1.2)) ** 2 + (gz / (rz - 1.2)) ** 2;
      if (e < 1) this.addCircle(lx + gx, lz + gz, 1.9);
    }
    // teratai
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, d = 0.35 + (k % 3) * 0.2, x = lx + Math.cos(a) * rx * d, z = lz + Math.sin(a) * rz * d;
      this.P('small', new THREE.CylinderGeometry(0.55, 0.55, 0.05, 10, 1, false, 0, Math.PI * 1.75), '#6fa85a', mat4(x, 0.13, z, 0, a, 0));
      if (k % 2) this.P('small', new THREE.SphereGeometry(0.16, 8, 6), '#ffc2d1', mat4(x, 0.25, z, 0, 0, 0, 1, 0.7, 1));
    }
    // dermaga kayu
    const box = new THREE.BoxGeometry(1, 1, 1);
    const dx0 = lx - rx + 0.5;
    for (let k = 0; k < 7; k++) this.P('build', box, k % 2 ? WOOD : '#9a6a48', mat4(dx0 + k * 0.9, 0.35, lz + 1.5, 0, 0, 0, 0.85, 0.12, 2));
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) this.P('build', new THREE.CylinderGeometry(0.09, 0.09, 1, 6), WOOD_D, mat4(dx0 + k * 2, 0.1, lz + 1.5 + s * 0.95));
    // perahu dayung
    this.P('build', new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#d8586b', mat4(dx0 + 4, 0.45, lz + 4, 0, 0.4, 0, 1.6, 0.5, 0.7));
    this.P('build', box, WOOD, mat4(dx0 + 4, 0.35, lz + 4, 0, 0.4, 0, 0.3, 0.06, 1.2));
    // bebek
    for (let k = 0; k < 3; k++) {
      const x = lx + 2 + k * 1.3, z = lz - 2 + (k % 2) * 0.9;
      this.P('small', new THREE.SphereGeometry(0.3, 10, 8), '#fffaf0', mat4(x, 0.25, z, 0, 0, 0, 1.2, 0.8, 1));
      this.P('small', new THREE.SphereGeometry(0.18, 8, 6), '#fffaf0', mat4(x + 0.3, 0.55, z));
      this.P('small', new THREE.ConeGeometry(0.07, 0.18, 6), '#f59e42', mat4(x + 0.5, 0.53, z, 0, 0, -Math.PI / 2));
    }
    // tikar piknik kotak-kotak + keranjang + api unggun
    const px = lx - 6, pz = lz + 12;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) this.P('small', box, (i + j) % 2 ? '#d8586b' : '#fff6e9', mat4(px + i * 0.6 - 0.9, 0.04, pz + j * 0.6 - 0.9, 0, 0.3, 0, 0.6, 0.04, 0.6));
    this.P('build', new RoundedBoxGeometry(0.7, 0.45, 0.5, 2, 0.08), '#c99a5c', mat4(px + 0.3, 0.3, pz + 0.2, 0, 0.3, 0));
    this.P('build', new THREE.TorusGeometry(0.28, 0.04, 4, 10, Math.PI), '#8b5a3c', mat4(px + 0.3, 0.55, pz + 0.2, 0, 0.3, 0));
    const fx = px + 4.5, fz = pz - 1;
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; this.P('build', new THREE.DodecahedronGeometry(0.28, 0), '#9e958a', mat4(fx + Math.cos(a) * 0.9, 0.15, fz + Math.sin(a) * 0.9)); }
    for (let k = 0; k < 3; k++) this.P('build', new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6), WOOD_D, mat4(fx, 0.25, fz, Math.PI / 2, k * 1.05, 0));
    this.P('glow', new THREE.ConeGeometry(0.45, 1.1, 7), '#ff9a3c', mat4(fx, 0.75, fz));
    this.P('glow', new THREE.ConeGeometry(0.25, 0.7, 6), '#ffe08a', mat4(fx + 0.05, 0.65, fz + 0.05));
    this.forge.set(fx, 1.2, fz);
    this.addCircle(fx, fz, 1.1, 0.7);
    for (const s of [-1, 1]) { this.P('build', new THREE.CylinderGeometry(0.35, 0.35, 1.6, 8), WOOD, mat4(fx + s * 2.2, 0.35, fz + 0.6, 0, 0.4 * s, Math.PI / 2)); this.addCircle(fx + s * 2.2, fz + 0.6, 0.7, 0.7); }
  }

  // ---------- kebun labu & kincir angin ----------
  private buildGarden(R: () => number) {
    const { x: gx, y: gz } = ZONES.garden;
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 26; i++) {
      const x = gx - 7 + (i % 6) * 2.6 + R() * 0.6, z = gz - 5 + Math.floor(i / 6) * 2.6 + R() * 0.6, s = 0.7 + R() * 0.6;
      this.P('small', new THREE.SphereGeometry(0.5, 10, 6), R() > 0.2 ? '#f07a1a' : '#f2b134', mat4(x, 0.3 * s, z, 0, R() * 3, 0, s, s * 0.72, s));
      this.P('small', new THREE.CylinderGeometry(0.05, 0.07, 0.28, 5), '#5f8a3a', mat4(x, 0.6 * s, z, 0.2, 0, 0.2));
      this.P('small', new THREE.SphereGeometry(0.22, 6, 4), '#6f9a4a', mat4(x + 0.4, 0.12, z + 0.2, 0, 0, 0, 1.3, 0.3, 1));
    }
    // pagar keliling kebun (bisa dilompati)
    for (const [x0, z0, x1, z1] of [[gx - 9, gz - 7, gx + 9, gz - 7], [gx - 9, gz + 7, gx + 3, gz + 7], [gx - 9, gz - 7, gx - 9, gz + 7]] as [number, number, number, number][]) {
      const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
      for (let t = 0; t <= L; t += 1.2) { const x = x0 + (x1 - x0) * t / L, z = z0 + (z1 - z0) * t / L; this.P('build', box, '#a77b55', mat4(x, 0.5, z, 0, ry, 0, 0.16, 1.0, 0.16)); }
      for (const y of [0.4, 0.8]) this.P('build', box, '#a77b55', mat4((x0 + x1) / 2, y, (z0 + z1) / 2, 0, ry, 0, 0.08, 0.1, L));
      this.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.3, Math.abs(z1 - z0) + 0.3, 1.05);
    }
    // orang-orangan sawah
    const sx = gx + 2, sz = gz;
    this.P('build', box, WOOD_D, mat4(sx, 1.2, sz, 0, 0, 0, 0.14, 2.4, 0.14));
    this.P('build', box, WOOD_D, mat4(sx, 1.7, sz, 0, 0, 0, 1.6, 0.12, 0.12));
    this.P('build', new RoundedBoxGeometry(0.8, 0.9, 0.45, 2, 0.15), '#8db48e', mat4(sx, 1.55, sz));
    this.P('build', new THREE.SphereGeometry(0.32, 10, 8), '#f2d49b', mat4(sx, 2.3, sz));
    this.P('build', new THREE.ConeGeometry(0.5, 0.5, 10), '#c99a5c', mat4(sx, 2.7, sz));
    this.addCircle(sx, sz, 0.4);
    // kincir angin kayu
    const wx = gx + 13, wz = gz + 4;
    this.P('build', new THREE.CylinderGeometry(1.3, 2.0, 6, 8), '#f6e3c6', mat4(wx, 3, wz));
    this.P('build', new THREE.ConeGeometry(2.0, 1.8, 8), '#c8643b', mat4(wx, 6.9, wz));
    this.P('build', new RoundedBoxGeometry(0.9, 1.6, 0.2, 2, 0.1), '#7a4b33', mat4(wx, 0.8, wz + 1.9));
    this.P('glow', new THREE.CylinderGeometry(0.35, 0.35, 0.1, 12), '#ffd98a', mat4(wx, 3.6, wz + 1.6, Math.PI / 2, 0, 0));
    this.addCircle(wx, wz, 2.1);
    this.sails = new THREE.Group(); this.sails.position.set(wx, 5.4, wz + 1.75);
    const sailG = merge([paint(new THREE.BoxGeometry(0.35, 4.4, 0.1), '#fff6e9', mat4(0, 2.4, 0)), paint(new THREE.BoxGeometry(0.1, 4.6, 0.12), WOOD, mat4(-0.2, 2.4, 0))]);
    const sm = makeToon({ vertexColors: true, halftone: 0.4 }), so = makeOutline(1.6, undefined, INK);
    for (let k = 0; k < 4; k++) { const sa = new THREE.Mesh(sailG, sm); sa.add(new THREE.Mesh(sailG, so)); sa.rotation.z = k * Math.PI / 2; this.sails.add(sa); }
    this.group.add(this.sails);
    // gerobak apel + tumpukan jerami
    this.P('build', new RoundedBoxGeometry(2.2, 0.7, 1.3, 2, 0.1), '#9a6234', mat4(gx - 4, 0.9, gz + 10));
    for (const s of [-1, 1]) this.P('build', new THREE.TorusGeometry(0.45, 0.09, 5, 12), WOOD_D, mat4(gx - 4 + s * 0.7, 0.5, gz + 10.7));
    for (let k = 0; k < 7; k++) this.P('small', new THREE.SphereGeometry(0.2, 6, 4), k % 3 ? '#d9452f' : '#9fc04a', mat4(gx - 4.6 + (k % 4) * 0.4, 1.35, gz + 9.8 + Math.floor(k / 4) * 0.4));
    this.addCircle(gx - 4, gz + 10, 1.3, 1.3);
  }

  // ---------- Gua Kristal (dungeon) ----------
  private buildDungeon(R: () => number) {
    const { x: dx, z: dz, r } = DUNGEON;
    const gate = Math.atan2(-dz, -dx); // pintu menghadap tengah peta
    const rockC = ['#8c8396', '#a59bb0', '#7d7489'];
    for (let k = 0; k < 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      let da = Math.atan2(Math.sin(a - gate), Math.cos(a - gate));
      if (Math.abs(da) < 0.28) continue;
      const rr = r + 0.6 + R() * 1.4, x = dx + Math.cos(a) * rr, z = dz + Math.sin(a) * rr, s = 2.2 + R() * 1.6;
      this.P('build', new THREE.IcosahedronGeometry(1, 0), rockC[k % 3], mat4(x, s * 0.75, z, R(), R() * 6, R(), s, s * (1.3 + R() * 0.6), s));
      if (k % 2) this.P('build', new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#7f9b5a', mat4(x, s * 1.7, z, 0, 0, 0, s * 0.8, s * 0.35, s * 0.8));
      this.addCircle(x, z, s * 0.85);
      void da;
    }
    // gerbang batu berlengkung
    const gx = dx + Math.cos(gate) * (r + 1.2), gz = dz + Math.sin(gate) * (r + 1.2), tx = -Math.sin(gate), tz = Math.cos(gate);
    for (const s of [-1, 1]) { this.P('build', new THREE.CylinderGeometry(0.7, 0.9, 5, 8), '#9e94a8', mat4(gx + tx * s * 3.2, 2.5, gz + tz * s * 3.2)); this.addCircle(gx + tx * s * 3.2, gz + tz * s * 3.2, 0.9); }
    this.P('build', new THREE.TorusGeometry(3.2, 0.55, 6, 14, Math.PI), '#9e94a8', mat4(gx, 5, gz, 0, Math.atan2(tx, tz) + Math.PI / 2, 0));
    this.P('crystal', new THREE.OctahedronGeometry(0.5, 0), '#8ee8ff', mat4(gx, 8.2, gz, 0, 0, 0, 0.8, 1.4, 0.8));
    // obor di gerbang
    for (const s of [-1, 1]) {
      const ox = gx + tx * s * 2.3 + Math.cos(gate) * 0.5, oz = gz + tz * s * 2.3 + Math.sin(gate) * 0.5;
      this.P('build', new THREE.CylinderGeometry(0.08, 0.12, 2.2, 6), WOOD_D, mat4(ox, 1.1, oz));
      this.P('glow', new THREE.ConeGeometry(0.22, 0.55, 6), '#ff9a3c', mat4(ox, 2.45, oz));
      this.addLamp(ox, 2.5, oz, '#ff8a3c');
      this.addCircle(ox, oz, 0.2);
    }
    // pilar patah berlumut
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + 0.3, x = dx + Math.cos(a) * 7.5, z = dz + Math.sin(a) * 7.5, h = 1.5 + R() * 2.5;
      this.P('build', new THREE.CylinderGeometry(0.6, 0.7, h, 10), '#b3aabd', mat4(x, h / 2, z));
      this.P('build', new THREE.CylinderGeometry(0.75, 0.75, 0.3, 10), '#7f9b5a', mat4(x, h, z));
      this.addCircle(x, z, 0.75);
    }
    // gugusan kristal bercahaya
    const cc = ['#b388ff', '#8ee8ff', '#d4a5ff', '#7fd8ff'];
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2 + 0.5, d = 4 + (k % 3) * 3, x = dx + Math.cos(a) * d, z = dz + Math.sin(a) * d;
      if (Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))) < 0.4) continue;
      for (let j = 0; j < 4; j++) { const h = 0.8 + R() * 1.4; this.P('crystal', new THREE.OctahedronGeometry(0.4, 0), cc[(k + j) % 4], mat4(x + (R() - 0.5) * 1.2, h * 0.5, z + (R() - 0.5) * 1.2, (R() - 0.5) * 0.6, R() * 3, (R() - 0.5) * 0.6, 0.7, h * 1.6, 0.7)); }
      this.addCircle(x, z, 0.9);
      if (k % 2 === 0) this.addLamp(x, 1.4, z, cc[k % 4]);
    }
    // altar & lingkaran rune
    this.P('build', new THREE.CylinderGeometry(1.4, 1.7, 0.8, 8), '#9e94a8', mat4(dx, 0.4, dz));
    this.P('crystal', new THREE.TorusGeometry(3, 0.08, 4, 40), '#b388ff', mat4(dx, 0.06, dz, Math.PI / 2, 0, 0));
    this.P('crystal', new THREE.OctahedronGeometry(0.45, 0), '#ffd6ff', mat4(dx, 1.6, dz, 0, 0, 0, 1, 1.6, 1));
    this.addCircle(dx, dz, 1.6, 0.8);
    this.addLamp(dx, 1.8, dz, '#c49bff');
    // jamur kecil bercahaya
    for (let k = 0; k < 14; k++) {
      const a = R() * Math.PI * 2, d = 3 + R() * (r - 4), x = dx + Math.cos(a) * d, z = dz + Math.sin(a) * d;
      this.P('build', new THREE.CylinderGeometry(0.06, 0.08, 0.35, 5), '#efe6d8', mat4(x, 0.17, z));
      this.P('crystal', new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#7fd8ff', mat4(x, 0.33, z, 0, 0, 0, 1, 0.8, 1));
    }
  }

  // ---------- hutan maple & jamur raksasa ----------
  private buildForest(R: () => number) {
    const { x: fx, y: fz } = ZONES.forest;
    for (let k = 0; k < 6; k++) {
      const x = fx - 8 + R() * 16, z = fz - 12 + R() * 24;
      if (this.blocked(x, z, 2)) continue;
      const s = 0.8 + R() * 0.8;
      this.P('build', new THREE.CylinderGeometry(0.3 * s, 0.4 * s, 1.6 * s, 8), '#f6ead8', mat4(x, 0.8 * s, z));
      this.P('build', new THREE.SphereGeometry(1.1 * s, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), '#d9452f', mat4(x, 1.45 * s, z, 0, 0, 0, 1, 0.75, 1));
      for (let j = 0; j < 5; j++) { const a = j * 1.26 + R(); this.P('small', new THREE.SphereGeometry(0.13 * s, 6, 4), '#fff6e9', mat4(x + Math.cos(a) * 0.65 * s, 1.95 * s, z + Math.sin(a) * 0.65 * s, 0, 0, 0, 1, 0.5, 1)); }
      this.addCircle(x, z, 0.5 * s);
    }
    // batang kayu tumbang & tunggul
    this.P('build', new THREE.CylinderGeometry(0.6, 0.65, 6, 10), '#7a4e33', mat4(fx + 2, 0.6, fz + 9, 0, 0.6, Math.PI / 2));
    this.P('build', new THREE.CylinderGeometry(0.55, 0.55, 0.05, 10), '#e8c9a0', mat4(fx + 2 + Math.cos(0.6) * 3, 0.6, fz + 9 - Math.sin(0.6) * 3, 0, 0.6, Math.PI / 2));
    this.addBox(fx + 2, fz + 9, 4.5, 2.4, 1.2);
    for (let k = 0; k < 4; k++) { const x = fx - 6 + k * 4, z = fz - 8 + (k % 2) * 5; this.P('build', new THREE.CylinderGeometry(0.5, 0.65, 0.6, 9), '#7a4e33', mat4(x, 0.3, z)); this.P('build', new THREE.CylinderGeometry(0.5, 0.5, 0.04, 9), '#e8c9a0', mat4(x, 0.61, z)); this.addCircle(x, z, 0.6, 0.6); }
    // kunang-kunang (menyala malam)
    for (let k = 0; k < 24; k++) this.P('glow', new THREE.SphereGeometry(0.07, 5, 4), '#fff59a', mat4(fx - 10 + R() * 20, 0.8 + R() * 2.5, fz - 14 + R() * 28));
  }

  // ---------- tepi peta: bukit & semak (pengganti tembok kastil) ----------
  private buildBorder(R: () => number) {
    const H = WORLD_HALF + 3;
    const hill = ['#a7b55a', '#c3b45a', '#d99a52', '#94a84e'];
    for (let side = 0; side < 4; side++) for (let t = -H - 6; t <= H + 6; t += 11) {
      const x = side === 0 ? t : side === 1 ? H + 4 : side === 2 ? t : -H - 4;
      const z = side === 0 ? -H - 4 : side === 1 ? t : side === 2 ? H + 4 : t;
      const s = 6 + R() * 5;
      this.P('build', new THREE.SphereGeometry(1, this.q.tier === 'rendah' ? 8 : 12, this.q.tier === 'rendah' ? 5 : 8, 0, Math.PI * 2, 0, Math.PI / 2), hill[Math.floor(R() * 4)], mat4(x, -0.5, z, 0, R() * 3, 0, s, s * (0.5 + R() * 0.4), s));
    }
    // batas lembah kini berupa pagar duri ajaib bioma (biomes.ts)
  }

  private buildLamps() {
    for (const p of PATHS) for (let k = 0; k < p.pts.length - 1; k++) {
      const [x0, z0] = p.pts[k], [x1, z1] = p.pts[k + 1];
      const L = Math.hypot(x1 - x0, z1 - z0);
      for (let t = 6; t < L; t += 13) {
        const nx = -(z1 - z0) / L, nz = (x1 - x0) / L, side = (k + Math.round(t)) % 2 ? 1 : -1;
        const x = x0 + (x1 - x0) * t / L + nx * (p.w + 1.3) * side, z = z0 + (z1 - z0) * t / L + nz * (p.w + 1.3) * side;
        if (Math.hypot(x, z) < 15 || this.blocked(x, z, 0.8, true) || inDungeon(x, z)) continue;
        this.P('build', new THREE.CylinderGeometry(0.09, 0.13, 2.8, 6), WOOD, mat4(x, 1.4, z));
        this.P('build', new THREE.BoxGeometry(0.7, 0.1, 0.1), WOOD_D, mat4(x + nx * 0.3 * side, 2.75, z + nz * 0.3 * side, 0, Math.atan2(nx, nz) + Math.PI / 2, 0));
        const lx = x + nx * 0.55 * side, lz = z + nz * 0.55 * side;
        this.P('glow', new RoundedBoxGeometry(0.34, 0.44, 0.34, 2, 0.06), '#ffcf5a', mat4(lx, 2.35, lz));
        this.P('build', new THREE.ConeGeometry(0.3, 0.22, 4), WOOD_D, mat4(lx, 2.66, lz, 0, Math.PI / 4, 0));
        this.addCircle(x, z, 0.25);
        this.addLamp(lx, 2.35, lz);
      }
    }
  }

  // ---------- pohon (goyang angin) ----------
  private buildTrees(R: () => number) {
    const n = 70;
    const trunk = new THREE.CylinderGeometry(0.22, 0.38, 2.8, 7); trunk.translate(0, 1.4, 0);
    const blob = new THREE.IcosahedronGeometry(1, this.q.tier === 'rendah' ? 0 : 1);
    const total = n + this.bigTrees.length;
    const trunks = new THREE.InstancedMesh(trunk, makeToon({ color: '#7a4e33', halftone: 0.5, occlude: true }), total);
    const foli = new THREE.InstancedMesh(blob, makeToon({ color: '#ffffff', halftone: 0.55, rim: 0.45, occlude: true, sway: 2.2 }), total * 4);
    const c = new THREE.Color();
    let ti = 0, fi = 0, tries = 0;
    const addTree = (x: number, z: number, s: number, birch: boolean, big = false) => {
      trunks.setMatrixAt(ti, mat4(x, 0, z, 0, R() * 6, 0, s * (big ? 1.4 : 1), s, s * (big ? 1.4 : 1)));
      trunks.setColorAt(ti, c.set(birch ? '#f3ece0' : '#ffffff')); ti++;
      const blobs = big ? 4 : 3;
      for (let k = 0; k < blobs; k++) {
        const ox = (R() - 0.5) * 1.8 * s, oz = (R() - 0.5) * 1.8 * s, oy = (2.9 + R() * 1.3) * s;
        const bs = (1.15 + R() * 0.6) * s;
        foli.setMatrixAt(fi, mat4(x + ox, oy, z + oz, R(), R() * 6, R(), bs, bs * 0.88, bs));
        foli.setColorAt(fi, c.set(birch ? (R() > 0.4 ? '#f7c548' : '#ffd97a') : LEAF_COLORS[Math.floor(R() * LEAF_COLORS.length)]));
        fi++;
      }
    };
    for (const b of this.bigTrees) addTree(b.x, b.z, b.s, false, b.s > 2);
    while (ti < total && tries < 4000) {
      tries++;
      let x: number, z: number;
      if (R() < 0.35) { x = ZONES.forest.x - 14 + R() * 26; z = ZONES.forest.y - 20 + R() * 40; }
      else { x = (R() * 2 - 1) * (MAP_HALF - 4); z = (R() * 2 - 1) * (MAP_HALF - 4); }
      if (Math.hypot(x, z) < 17 || this.blocked(x, z, 2.6) || Math.hypot(x - DUNGEON.x, z - DUNGEON.z) < DUNGEON.r + 5) continue;
      const s = 0.85 + R() * 0.5;
      addTree(x, z, s, R() < 0.22);
      this.addCircle(x, z, 0.6 * s);
    }
    trunks.count = ti; foli.count = fi;
    const tOut = new THREE.InstancedMesh(trunk, makeOutline(1.8, undefined, INK, true), total); tOut.instanceMatrix = trunks.instanceMatrix; tOut.count = ti;
    const fOut = new THREE.InstancedMesh(blob, makeOutline(2.0, undefined, INK, true, 2.2), total * 4); fOut.instanceMatrix = foli.instanceMatrix; fOut.count = fi;
    this.group.add(trunks, foli, tOut, fOut);
  }

  private buildDecor(R: () => number) {
    const parts: THREE.BufferGeometry[] = [];
    const pump = new THREE.SphereGeometry(0.5, 10, 6);
    const stem = new THREE.CylinderGeometry(0.06, 0.08, 0.3, 5);
    for (let i = 0; i < 26; i++) {
      const a = R() * Math.PI * 2, d = 8 + R() * (MAP_HALF - 10);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (this.blocked(x, z, 0.8) || inDungeon(x, z)) continue;
      const s = 0.6 + R() * 0.7;
      parts.push(paint(pump, R() > 0.25 ? '#f07a1a' : '#f2b134', mat4(x, 0.3 * s, z, 0, R() * 3, 0, s, s * 0.7, s)));
      parts.push(paint(stem, '#4f7a2a', mat4(x, 0.62 * s, z, 0.2, 0, 0.2, s, s, s)));
    }
    const hay = new THREE.CylinderGeometry(0.7, 0.7, 1.4, 12);
    for (let i = 0; i < 10; i++) {
      const x = (R() * 2 - 1) * (MAP_HALF - 8), z = (R() * 2 - 1) * (MAP_HALF - 8);
      if (this.blocked(x, z, 1.4) || inDungeon(x, z)) continue;
      parts.push(paint(hay, '#e5c25a', mat4(x, 0.7, z, 0, R() * 3, Math.PI / 2)));
      this.addCircle(x, z, 0.9, 1.3);
    }
    // semak bulat oranye-hijau
    for (let i = 0; i < 40; i++) {
      const x = (R() * 2 - 1) * (MAP_HALF - 4), z = (R() * 2 - 1) * (MAP_HALF - 4);
      if (this.blocked(x, z, 1.2) || inDungeon(x, z) || Math.hypot(x, z) < 15) continue;
      const s = 0.7 + R() * 0.6, col = ['#8fa64a', '#c97a3f', '#e0954a', '#7f9b4e'][Math.floor(R() * 4)];
      for (let k = 0; k < 3; k++) parts.push(paint(new THREE.IcosahedronGeometry(0.7, 1), col, mat4(x + (k - 1) * 0.55 * s, 0.45 * s, z + (R() - 0.5) * 0.5, 0, 0, 0, s, s * 0.8, s)));
      this.addCircle(x, z, 1.0 * s, 1.0);
    }
    // batu kecil & petak bunga liar
    for (let i = 0; i < 30; i++) {
      const x = (R() * 2 - 1) * (MAP_HALF - 4), z = (R() * 2 - 1) * (MAP_HALF - 4);
      if (this.blocked(x, z, 0.6, true)) continue;
      if (i % 2) parts.push(paint(new THREE.DodecahedronGeometry(0.4, 0), '#b8ad9a', mat4(x, 0.18, z, R(), R(), R(), 1 + R(), 0.6, 1 + R())));
      else for (let k = 0; k < 4; k++) parts.push(paint(new THREE.SphereGeometry(0.13, 5, 4), ['#ff9fb0', '#fff3c4', '#c9a0e8', '#f7c548'][k], mat4(x + (R() - 0.5), 0.28, z + (R() - 0.5))));
    }
    const g = merge(parts);
    const m = new THREE.Mesh(g, makeToon({ vertexColors: true, halftone: 0.45, rim: 0.3, occlude: true }));
    if (this.q.tier !== 'rendah') m.add(new THREE.Mesh(g, makeOutline(1.6, undefined, INK, true)));
    this.group.add(m);
  }

  /** Rumput & ilalang bergoyang angin (instanced, goyang di shader). */
  private buildGrass(R: () => number) {
    const n = this.q.tier === 'tinggi' ? 1100 : this.q.tier === 'sedang' ? 600 : 160;
    const tuft = merge([
      paint(new THREE.ConeGeometry(0.06, 0.6, 3), '#ffffff', mat4(0, 0.3, 0, 0, 0, 0.18)),
      paint(new THREE.ConeGeometry(0.06, 0.75, 3), '#ffffff', mat4(0.08, 0.37, 0.03, 0, 1, -0.12)),
      paint(new THREE.ConeGeometry(0.05, 0.5, 3), '#ffffff', mat4(-0.07, 0.25, -0.04, 0.1, 2, 0)),
    ]);
    const im = new THREE.InstancedMesh(tuft, makeToon({ vertexColors: true, halftone: 0.2, sway: 0 }), n);
    const c = new THREE.Color();
    const cols = ['#9fb052', '#c2b55a', '#d9a352', '#8ea64e'];
    let k = 0, tries = 0;
    while (k < n && tries < n * 5) {
      tries++;
      const x = (R() * 2 - 1) * MAP_HALF, z = (R() * 2 - 1) * MAP_HALF;
      if (pathMask(x, z) > 0.2 || inDungeon(x, z) || this.blocked(x, z, 0.3, true)) continue;
      const s = 0.7 + R() * 0.8;
      im.setMatrixAt(k, mat4(x, 0, z, 0, R() * 6, 0, s, s, s));
      im.setColorAt(k, c.set(cols[Math.floor(R() * 4)]));
      k++;
    }
    im.count = k;
    this.group.add(im);
  }

  /** Pita angin komik (garis putih melengkung yang melintas). */
  private buildRibbons(R: () => number) {
    const n = this.q.tier === 'tinggi' ? 40 : this.q.tier === 'sedang' ? 24 : 10;
    const g = new THREE.PlaneGeometry(4, 0.09, 16, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + Math.sin(x * 1.3) * 0.35); p.setZ(i, Math.cos(x * 0.9) * 0.4); }
    g.computeVertexNormals();
    // ujung meruncing: skala y di tepi
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = 1 - Math.abs(x) / 2; p.setY(i, Math.sin(x * 1.3) * 0.35 + (p.getY(i) - Math.sin(x * 1.3) * 0.35) * t); }
    this.ribbons = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), n);
    this.ribbons.frustumCulled = false; this.ribbons.renderOrder = 4;
    this.ribData = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) this.ribData.set([(R() * 2 - 1) * 30, 1 + R() * 5, (R() * 2 - 1) * 30, R() * 6.28], i * 4);
    this.group.add(this.ribbons);
  }

  private buildLeaves(R: () => number) {
    const leaf = new THREE.CircleGeometry(0.2, 5); leaf.scale(1, 0.62, 1); leaf.rotateX(-Math.PI / 2);
    const mat = makeToon({ color: '#ffffff', halftone: 0.2, side: THREE.DoubleSide });
    const n = this.q.groundLeaves;
    const im = new THREE.InstancedMesh(leaf, mat, n);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = (R() * 2 - 1) * MAP_HALF, z = (R() * 2 - 1) * MAP_HALF;
      im.setMatrixAt(i, mat4(x, 0.02 + R() * 0.02, z, (R() - 0.5) * 0.3, R() * 6.28, 0, 0.8 + R() * 0.8, 1, 0.8 + R() * 0.8));
      im.setColorAt(i, c.set(LEAF_COLORS[Math.floor(R() * LEAF_COLORS.length)]));
    }
    this.group.add(im);
    const fn = this.q.fallingLeaves * 3; // cadangan untuk cuaca berangin
    this.falling = new THREE.InstancedMesh(leaf, mat, fn);
    this.fallData = new Float32Array(fn * 6);
    for (let i = 0; i < fn; i++) {
      this.fallData.set([(R() * 2 - 1) * 40, R() * 7, (R() * 2 - 1) * 40, R() * 6.28, 0.6 + R() * 0.8, R() * 6.28], i * 6);
      this.falling.setColorAt(i, c.set(LEAF_COLORS[Math.floor(R() * LEAF_COLORS.length)]));
    }
    this.falling.frustumCulled = false;
    this.group.add(this.falling);
  }

  private _m = new THREE.Matrix4(); private _q = new THREE.Quaternion(); private _e = new THREE.Euler(); private _v = new THREE.Vector3(); private _s = new THREE.Vector3(1, 1, 1);
  /** arah angin (radian) — dipakai daun, pita angin, dan topan */
  windDir = 0.3;

  update(dt: number, t: number, cx: number, cz: number) {
    G.uWind.value += (this.wind - G.uWind.value) * Math.min(1, dt * 0.8);
    const wx = Math.cos(this.windDir), wz = Math.sin(this.windDir);
    const fd = this.fallData;
    const n = Math.min(this.falling.instanceMatrix.count, Math.floor(this.q.fallingLeaves * this.fallRate));
    this.falling.count = n;
    for (let i = 0; i < n; i++) {
      const o = i * 6;
      fd[o + 1] -= fd[o + 4] * dt * (1 + this.wind * 0.5);
      fd[o] += this.wind * 5 * wx * dt; fd[o + 2] += this.wind * 5 * wz * dt;
      fd[o + 3] += dt * (2.2 + this.wind * 4);
      if (fd[o + 1] < 0 || Math.abs(fd[o] - cx) > 40 || Math.abs(fd[o + 2] - cz) > 40) { fd[o + 1] = 5 + Math.random() * 3; fd[o] = cx + (Math.random() * 2 - 1) * 36; fd[o + 2] = cz + (Math.random() * 2 - 1) * 36; }
      const sway = Math.sin(t * 1.7 + fd[o + 5]) * 0.9;
      this._v.set(fd[o] + sway, fd[o + 1], fd[o + 2] + Math.cos(t * 1.3 + fd[o + 5]) * 0.5);
      this._q.setFromEuler(this._e.set(Math.sin(fd[o + 3]) * 1.2, fd[o + 3], Math.cos(fd[o + 3] * 0.7)));
      this._m.compose(this._v, this._q, this._s);
      this.falling.setMatrixAt(i, this._m);
    }
    this.falling.instanceMatrix.needsUpdate = true;
    for (const w of this.waters) (w.material as THREE.ShaderMaterial).uniforms.uEmissive.value = 0.26 + Math.sin(t * 2) * 0.04;
    this.biomes.update(dt, t, cx, cz);
    (this.crystals.material as THREE.ShaderMaterial).uniforms.uEmissive.value = 0.65 + Math.sin(t * 2.4) * 0.15;
    this.sails.rotation.z -= dt * (0.5 + this.wind * 2.2);
    // pita angin: makin banyak & cepat saat berangin
    const rd = this.ribData, rn = this.ribbons.instanceMatrix.count;
    const vis = Math.floor(rn * Math.min(1, 0.2 + this.wind * 1.1));
    this.ribbons.count = vis;
    (this.ribbons.material as THREE.MeshBasicMaterial).opacity = 0.35 + this.wind * 0.35;
    const sp = 6 + this.wind * 16;
    for (let i = 0; i < vis; i++) {
      const o = i * 4;
      rd[o] += wx * sp * dt; rd[o + 2] += wz * sp * dt; rd[o + 3] += dt * 2;
      const rx = rd[o] - cx, rz = rd[o + 2] - cz;
      if (rx * wx + rz * wz > 30 || Math.abs(rx) > 34 || Math.abs(rz) > 34) { const side = (Math.random() * 2 - 1) * 28; rd[o] = cx - wx * 28 - wz * side; rd[o + 2] = cz - wz * 28 + wx * side; rd[o + 1] = 1 + Math.random() * 5; }
      const k = 0.8 + Math.sin(rd[o + 3]) * 0.25;
      this._v.set(rd[o], rd[o + 1] + Math.sin(rd[o + 3] * 1.3) * 0.4, rd[o + 2]);
      this._q.setFromEuler(this._e.set(0, -this.windDir, Math.sin(rd[o + 3]) * 0.2));
      this._s.set(k * (1 + this.wind), 1, 1);
      this._m.compose(this._v, this._q, this._s);
      this.ribbons.setMatrixAt(i, this._m);
    }
    this._s.set(1, 1, 1);
    this.ribbons.instanceMatrix.needsUpdate = true;
  }
}
