import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Beri warna vertex ke geometri (untuk digabung jadi satu draw call). */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4): THREE.BufferGeometry {
  let geo = g.index ? g.toNonIndexed() : g.clone();
  if (m) geo.applyMatrix4(m);
  geo.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(list, false)!;
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)).clone();
}

/** Random deterministik (mulberry32) supaya map sama setiap seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gabung per petak (cell × cell meter) supaya frustum culling bekerja: bagian peta di luar layar tidak digambar. */
export function mergeChunks(list: THREE.BufferGeometry[], cell = 48): THREE.BufferGeometry[] {
  const B = new Map<string, THREE.BufferGeometry[]>();
  for (const g of list) {
    const p = g.attributes.position;
    const k = Math.floor(p.getX(0) / cell) + ',' + Math.floor(p.getZ(0) / cell);
    let a = B.get(k); if (!a) B.set(k, a = []); a.push(g);
  }
  const out: THREE.BufferGeometry[] = [];
  for (const a of B.values()) { const g = merge(a); g.computeBoundingSphere(); out.push(g); }
  return out;
}
