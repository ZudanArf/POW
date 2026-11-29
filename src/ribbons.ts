// Jejak "swoosh" ala komik Amerika (PRD v0.8): pita meruncing yang mengikuti lintasan proyektil,
// bergaris tinta hitam, isi warna datar, inti putih. Semua pita digambar dalam SATU draw call.
import * as THREE from 'three';

const H = 12; // titik riwayat per proyektil
let CAM: THREE.Camera | null = null;
/** dipanggil game sekali: pita selalu menghadap kamera */
export function setRibbonCamera(c: THREE.Camera) { CAM = c; }

const INK = new THREE.Color('#1b1210');

export interface RibbonStyle { w: number; len: number; fill: string; core?: string; /** garis kecepatan tipis bertinta di kiri-kanan swoosh */ streaks?: boolean }

const ALL: Ribbons[] = [];
/** dipanggil game sekali per frame gambar */
export function flushRibbons() { for (const r of ALL) if (r.dirty) { r.dirty = false; r.end(); } }

export class Ribbons {
  private hist: Float32Array; private n: Uint8Array;
  private mesh: THREE.Mesh; private pos: Float32Array; private col: Float32Array; private idx: Uint32Array;
  private geo: THREE.BufferGeometry;
  private items: { i: number; s: RibbonStyle }[] = [];
  private scr: Float32Array; private kk: Uint8Array;
  /** true bila ada perubahan sejak gambar terakhir */
  dirty = false;
  private colors = new Map<string, THREE.Color>();
  constructor(scene: THREE.Scene, slots: number, private maxDraw: number) {
    this.hist = new Float32Array(slots * H * 3); this.n = new Uint8Array(slots);
    this.scr = new Float32Array(maxDraw * H * 6); this.kk = new Uint8Array(maxDraw);
    const V = maxDraw * H * 2 * 5; // lapis: tinta, isi, inti + 2 garis kecepatan
    this.pos = new Float32Array(V * 3); this.col = new Float32Array(V * 3); this.idx = new Uint32Array(maxDraw * (H - 1) * 6 * 5);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: true }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    ALL.push(this);
  }
  /** mulai pita baru di posisi peluncuran */
  reset(i: number, x: number, y: number, z: number) {
    const o = i * H * 3; this.hist[o] = x; this.hist[o + 1] = y; this.hist[o + 2] = z; this.n[i] = 1;
  }
  /** tambah posisi terbaru (geser riwayat) */
  push(i: number, x: number, y: number, z: number) {
    const o = i * H * 3, h = this.hist;
    const m = Math.min(this.n[i], H - 1);
    for (let k = m; k > 0; k--) { const a = o + k * 3, b = a - 3; h[a] = h[b]; h[a + 1] = h[b + 1]; h[a + 2] = h[b + 2]; }
    h[o] = x; h[o + 1] = y; h[o + 2] = z; this.n[i] = m + 1;
  }
  begin() { this.items.length = 0; this.dirty = true; }
  draw(i: number, s: RibbonStyle) { if (this.items.length < this.maxDraw && this.n[i] >= 2) this.items.push({ i, s }); }
  private color(hex: string) { let c = this.colors.get(hex); if (!c) { c = new THREE.Color(hex); this.colors.set(hex, c); } return c; }

  /** bangun geometri SEKALI per frame gambar (bukan per langkah simulasi) */
  end() {
    const P = this.pos, C = this.col, I = this.idx, h = this.hist, S = this.scr;
    const cx = CAM ? CAM.position.x : 0, cy = CAM ? CAM.position.y : 10, cz = CAM ? CAM.position.z : 0;
    // tahap 1: per pita hitung titik + vektor samping (satuan) sekali saja
    const nItems = this.items.length;
    for (let q = 0; q < nItems; q++) {
      const it = this.items[q], o = it.i * H * 3, cnt = this.n[it.i], len = it.s.len;
      let acc = 0, K = 1;
      for (; K < cnt; K++) { const a = o + K * 3, b = a - 3; const dx = h[a] - h[b], dy = h[a + 1] - h[b + 1], dz = h[a + 2] - h[b + 2]; acc += Math.sqrt(dx * dx + dy * dy + dz * dz); if (acc >= len) { K++; break; } }
      K = Math.min(K, cnt); this.kk[q] = K;
      const so = q * H * 6;
      for (let k = 0; k < K; k++) {
        const a = o + k * 3, px = h[a], py = h[a + 1], pz = h[a + 2];
        const a2 = k < K - 1 ? a + 3 : a - 3;
        let tx = h[a2] - px, ty = h[a2 + 1] - py, tz = h[a2 + 2] - pz; if (k === K - 1) { tx = -tx; ty = -ty; tz = -tz; }
        const vx = px - cx, vy = py - cy, vz = pz - cz;
        let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
        const il = 1 / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1);
        const b = so + k * 6; S[b] = px; S[b + 1] = py; S[b + 2] = pz; S[b + 3] = sx * il; S[b + 4] = sy * il; S[b + 5] = sz * il;
      }
    }
    // tahap 2: lapis tinta → isi → inti → 2 garis kecepatan (urutan indeks = urutan gambar)
    let v = 0, ix = 0;
    for (let layer = 0; layer < 5; layer++) {
      for (let q = 0; q < nItems; q++) {
        const s = this.items[q].s, K = this.kk[q];
        if (K < 2 || (layer === 2 && !s.core) || (layer >= 3 && !s.streaks)) continue;
        const streak = layer >= 3 ? (layer === 3 ? 1 : -1) : 0;
        const widthMul = layer === 0 ? 1 : layer === 1 ? 0.72 : 0.3, pad = layer === 0 ? 0.035 : 0;
        const col = layer === 0 || streak ? INK : layer === 1 ? this.color(s.fill) : this.color(s.core!);
        const r = col.r, g = col.g, bl = col.b;
        const so = q * H * 6, v0 = v, k0 = streak ? Math.max(1, Math.floor(K * 0.3)) : 0, inv = 1 / (K - 1);
        for (let k = k0; k < K; k++) {
          const b = so + k * 6, t = k * inv;
          const ux = S[b + 3], uy = S[b + 4], uz = S[b + 5];
          let w: number, ox = 0, oy = 0, oz = 0;
          if (streak) { const off = s.w * (2.1 + t * 0.8) * streak; ox = ux * off; oy = uy * off; oz = uz * off; w = 0.022 * (1 - t * 0.6); }
          else w = s.w * widthMul * (t < 0.25 ? 0.75 + t : Math.pow(1 - t, 0.8) * 1.33) + pad * (1 - t);
          const px = S[b] + ox, py = S[b + 1] + oy, pz = S[b + 2] + oz, sx = ux * w, sy = uy * w, sz = uz * w;
          const p3 = v * 3;
          P[p3] = px + sx; P[p3 + 1] = py + sy; P[p3 + 2] = pz + sz; P[p3 + 3] = px - sx; P[p3 + 4] = py - sy; P[p3 + 5] = pz - sz;
          C[p3] = r; C[p3 + 1] = g; C[p3 + 2] = bl; C[p3 + 3] = r; C[p3 + 4] = g; C[p3 + 5] = bl;
          v += 2;
        }
        for (let k = 0; k < K - 1 - k0; k++) { const a = v0 + k * 2; I[ix++] = a; I[ix++] = a + 1; I[ix++] = a + 2; I[ix++] = a + 1; I[ix++] = a + 3; I[ix++] = a + 2; }
      }
    }
    this.geo.setDrawRange(0, ix);
    // unggah hanya bagian yang terpakai
    const pa = this.geo.attributes.position as THREE.BufferAttribute, ca = this.geo.attributes.color as THREE.BufferAttribute, ia = this.geo.index!;
    pa.clearUpdateRanges(); pa.addUpdateRange(0, v * 3); pa.needsUpdate = true;
    ca.clearUpdateRanges(); ca.addUpdateRange(0, v * 3); ca.needsUpdate = true;
    ia.clearUpdateRanges(); ia.addUpdateRange(0, ix); ia.needsUpdate = true;
  }
}
