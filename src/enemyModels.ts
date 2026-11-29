import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paint, merge, mat4 } from './geo';

// Semua model musuh: satu geometri ber-vertex-color per tipe => 1 draw call (+1 outline) per tipe.
const BONE = '#f1ebdd', BONE_D = '#cfc5b0', SOCKET = '#1b1210', RED = '#ff3b2f';
type P = THREE.BufferGeometry[];

/** LOD: < 1 = lebih sedikit segi (tier rendah / HP). Diatur Enemies sebelum membuat model. */
let LOD = 1;
export function setModelLod(v: number) { LOD = v; }
const S = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, Math.max(5, Math.round(w * LOD)), Math.max(4, Math.round(h * LOD)));
const C = (rt: number, rb: number, h: number, s = 6) => new THREE.CylinderGeometry(rt, rb, h, Math.max(4, Math.round(s * LOD)));
const B = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

function skull(p: P, y: number, z: number, r: number, eye = RED, col = BONE) {
  p.push(paint(S(r, 9, 6), col, mat4(0, y, z, 0, 0, 0, 1, 0.95, 1)));
  p.push(paint(B(r * 1.05, r * 0.32, r * 0.75), col, mat4(0, y - r * 0.82, z + r * 0.18)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(r * 0.27, 5, 3), SOCKET, mat4(r * 0.38 * sx, y + r * 0.05, z + r * 0.8, 0, 0, 0, 1, 1.1, 0.5)));
    p.push(paint(S(r * 0.11, 4, 2), eye, mat4(r * 0.38 * sx, y + r * 0.05, z + r * 0.93)));
  }
  p.push(paint(B(r * 0.12, r * 0.2, r * 0.1), SOCKET, mat4(0, y - r * 0.3, z + r * 0.92)));
}

function skeletonBody(p: P, archer = false) {
  // tulang belakang + rusuk + panggul
  p.push(paint(C(0.035, 0.035, 0.42, 5), BONE_D, mat4(0, 0.5, -0.02)));
  for (let k = 0; k < 3; k++) p.push(paint(new THREE.TorusGeometry(0.15 - k * 0.02, 0.028, 3, 8), BONE, mat4(0, 0.6 - k * 0.09, 0.02, Math.PI / 2, 0, 0, 1, 1, 0.8)));
  p.push(paint(B(0.26, 0.08, 0.14), BONE_D, mat4(0, 0.3, 0)));
  for (const sx of [-1, 1]) {
    p.push(paint(C(0.03, 0.03, 0.3, 5), BONE, mat4(0.09 * sx, 0.15, 0)));
    p.push(paint(B(0.08, 0.04, 0.14), BONE_D, mat4(0.09 * sx, 0.02, 0.03)));
    p.push(paint(C(0.028, 0.028, 0.3, 5), BONE, mat4(0.2 * sx, 0.52, archer ? 0.12 : 0.06, archer ? 1.2 : 0.4, 0, 0.25 * sx)));
  }
}

export function skeletonGeo(): THREE.BufferGeometry {
  const p: P = [];
  skeletonBody(p);
  skull(p, 0.86, 0.02, 0.22);
  p.push(paint(new THREE.SphereGeometry(0.235, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.45), '#8d7b62', mat4(0, 0.9, 0.0, -0.15)));
  // pedang karatan & perisai bundar
  p.push(paint(B(0.05, 0.42, 0.02), '#b9a58a', mat4(0.26, 0.55, 0.28, 1.1, 0, 0)));
  p.push(paint(C(0.17, 0.17, 0.04, 8), '#7a4a25', mat4(-0.24, 0.5, 0.12, Math.PI / 2, 0, 0.2)));
  p.push(paint(C(0.06, 0.06, 0.05, 6), '#b9a58a', mat4(-0.24, 0.5, 0.15, Math.PI / 2, 0, 0.2)));
  return merge(p);
}

export function archerGeo(): THREE.BufferGeometry {
  const p: P = [];
  skeletonBody(p, true);
  skull(p, 0.86, 0.02, 0.22, '#7cff6b');
  // tudung hijau + jubah pendek
  p.push(paint(new THREE.SphereGeometry(0.26, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), '#3f6b3a', mat4(0, 0.88, -0.05, -0.35)));
  p.push(paint(new THREE.ConeGeometry(0.06, 0.2, 5), '#3f6b3a', mat4(0, 1.12, -0.12, -0.6)));
  p.push(paint(new RoundedBoxGeometry(0.34, 0.36, 0.05, 1, 0.02), '#3f6b3a', mat4(0, 0.5, -0.12, 0.15)));
  // busur di samping
  p.push(paint(new THREE.TorusGeometry(0.3, 0.025, 4, 12, Math.PI), '#6b3e1f', mat4(-0.32, 0.55, 0.15, 0, 0, Math.PI / 2)));
  return merge(p);
}

/** Doggie Pemanah (PRD D5): corgi berdiri ~0,9 m, topi pemburu hijau + bulu merah, busur & tabung panah */
export function dogArcherGeo(): THREE.BufferGeometry {
  const p: P = [];
  const fur = '#e8a25a', cream = '#fff4e2', dark = '#b8742f', hat = '#4f8a3c';
  // badan bulat berdiri + perut krem
  p.push(paint(S(0.27, 10, 8), fur, mat4(0, 0.38, 0, 0, 0, 0, 1, 1.12, 0.92)));
  p.push(paint(S(0.2, 9, 6), cream, mat4(0, 0.36, 0.1, 0, 0, 0, 1, 1.1, 0.7)));
  // kepala besar
  p.push(paint(S(0.25, 12, 9), fur, mat4(0, 0.76, 0.03, 0, 0, 0, 1.05, 0.95, 1)));
  p.push(paint(S(0.13, 9, 6), cream, mat4(0, 0.69, 0.2, 0, 0, 0, 1.2, 0.85, 0.9)));
  p.push(paint(S(0.045, 6, 4), SOCKET, mat4(0, 0.73, 0.32)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.045, 6, 5), SOCKET, mat4(0.1 * sx, 0.8, 0.23)));
    p.push(paint(S(0.016, 4, 3), '#ffffff', mat4(0.09 * sx, 0.82, 0.27)));
    p.push(paint(S(0.04, 5, 3), '#ff9fb0', mat4(0.16 * sx, 0.72, 0.2, 0, 0, 0, 1, 0.6, 0.5)));
    // telinga corgi tegak besar
    p.push(paint(new THREE.ConeGeometry(0.1, 0.26, 5), fur, mat4(0.15 * sx, 1.02, -0.02, 0, 0, -0.35 * sx)));
    p.push(paint(new THREE.ConeGeometry(0.055, 0.15, 4), '#ffc9a8', mat4(0.145 * sx, 1.0, 0.015, 0, 0, -0.35 * sx)));
    // kaki pendek
    p.push(paint(C(0.07, 0.08, 0.14, 6), dark, mat4(0.12 * sx, 0.07, 0.02)));
    p.push(paint(S(0.075, 6, 4), cream, mat4(0.12 * sx, 0.02, 0.06, 0, 0, 0, 1, 0.5, 1.2)));
    // tangan
    p.push(paint(S(0.07, 6, 4), fur, mat4(0.25 * sx, 0.42, 0.12)));
  }
  // topi pemburu hijau (miring) + bulu merah
  p.push(paint(new THREE.ConeGeometry(0.3, 0.28, 8), hat, mat4(0.02, 1.02, 0, 0, 0, 0.14, 1.15, 1, 0.9)));
  p.push(paint(new THREE.TorusGeometry(0.26, 0.035, 4, 14), '#3a6a2d', mat4(0.015, 0.9, 0, Math.PI / 2, 0, 0.14)));
  p.push(paint(new THREE.ConeGeometry(0.05, 0.38, 4), '#ff4a2d', mat4(0.24, 1.1, -0.06, 0.3, 0, -0.9, 1, 1, 0.4)));
  // tabung panah di punggung + ekor
  p.push(paint(C(0.08, 0.07, 0.36, 7), '#8a5530', mat4(-0.1, 0.5, -0.24, 0.35, 0, 0.3)));
  for (let k = 0; k < 3; k++) p.push(paint(new THREE.ConeGeometry(0.03, 0.08, 4), k === 1 ? '#ffffff' : '#e2422d', mat4(-0.16 + k * 0.04, 0.72, -0.31, 0.35, 0, 0.3)));
  p.push(paint(S(0.07, 6, 4), fur, mat4(0, 0.2, -0.27)));
  // busur di tangan kiri
  p.push(paint(new THREE.TorusGeometry(0.28, 0.025, 4, 12, Math.PI), '#7a4a26', mat4(-0.3, 0.45, 0.2, 0, Math.PI / 2, Math.PI / 2)));
  p.push(paint(C(0.006, 0.006, 0.56, 3), '#fff6e9', mat4(-0.3, 0.45, 0.2)));
  return merge(p);
}

export function dogGeo(): THREE.BufferGeometry {
  const p: P = [];
  const fur = '#9a6236', dark = '#5e3a1e';
  p.push(paint(new THREE.CapsuleGeometry(0.22, 0.45, 2, 7), fur, mat4(0, 0.42, -0.05, Math.PI / 2, 0, 0)));
  p.push(paint(S(0.22, 9, 6), fur, mat4(0, 0.66, 0.38)));
  p.push(paint(new RoundedBoxGeometry(0.2, 0.15, 0.22, 1, 0.05), '#c99a6b', mat4(0, 0.6, 0.56)));
  p.push(paint(S(0.05, 6, 4), SOCKET, mat4(0, 0.66, 0.67)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.07, 6, 4), '#ffffff', mat4(0.1 * sx, 0.73, 0.55, 0, 0, 0, 1, 1, 0.5)));
    p.push(paint(S(0.035, 5, 3), SOCKET, mat4(0.09 * sx, 0.72, 0.58)));
    p.push(paint(B(0.12, 0.03, 0.03), SOCKET, mat4(0.1 * sx, 0.8, 0.56, 0, 0, -0.5 * sx)));
    p.push(paint(S(0.1, 6, 4), dark, mat4(0.18 * sx, 0.78, 0.3, 0, 0, 0.7 * sx, 0.5, 1.2, 0.8)));
    p.push(paint(B(0.03, 0.06, 0.02), '#ffffff', mat4(0.05 * sx, 0.53, 0.66)));
    for (const z of [0.25, -0.32]) p.push(paint(C(0.055, 0.045, 0.32, 5), fur, mat4(0.13 * sx, 0.16, z)));
  }
  p.push(paint(new THREE.TorusGeometry(0.17, 0.04, 3, 10), '#c2361f', mat4(0, 0.6, 0.3, Math.PI / 2 - 0.4, 0, 0)));
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; p.push(paint(new THREE.ConeGeometry(0.03, 0.08, 4), '#c9d1dc', mat4(Math.cos(a) * 0.2, 0.6 + Math.sin(a) * 0.08, 0.3 + Math.sin(a) * 0.15, 0, 0, -a + Math.PI / 2))); }
  p.push(paint(C(0.03, 0.05, 0.3, 5), fur, mat4(0, 0.6, -0.45, -0.6, 0, 0)));
  return merge(p);
}

export function bombSkullGeo(): THREE.BufferGeometry {
  const p: P = [];
  p.push(paint(S(0.34, 12, 9), '#3a3a46', mat4(0, 0.48, 0)));
  // wajah tengkorak dilukis putih
  p.push(paint(S(0.22, 10, 6), BONE, mat4(0, 0.5, 0.24, 0, 0, 0, 1.1, 1, 0.6)));
  for (const sx of [-1, 1]) p.push(paint(S(0.065, 6, 4), SOCKET, mat4(0.08 * sx, 0.55, 0.36, 0, 0, 0, 1, 1.2, 0.5)));
  p.push(paint(B(0.16, 0.045, 0.03), SOCKET, mat4(0, 0.41, 0.37)));
  p.push(paint(C(0.05, 0.06, 0.1, 6), '#555566', mat4(0, 0.84, 0)));
  p.push(paint(C(0.015, 0.015, 0.18, 4), '#d9b26a', mat4(0.03, 0.97, 0, 0, 0, -0.3)));
  p.push(paint(S(0.06, 6, 4), '#ffd23f', mat4(0.07, 1.07, 0)));
  for (const sx of [-1, 1]) p.push(paint(new THREE.CapsuleGeometry(0.05, 0.1, 2, 4), '#3a3a46', mat4(0.15 * sx, 0.1, 0)));
  return merge(p);
}

export function bulldogGeo(): THREE.BufferGeometry {
  const p: P = [];
  const tan = '#c79a68', iron = '#7d8796';
  p.push(paint(new RoundedBoxGeometry(0.95, 0.8, 1.15, 2, 0.32), tan, mat4(0, 0.62, -0.05)));
  p.push(paint(new RoundedBoxGeometry(0.78, 0.62, 0.55, 2, 0.24), tan, mat4(0, 0.92, 0.58)));
  p.push(paint(new RoundedBoxGeometry(0.6, 0.28, 0.2, 1, 0.08), '#e9d3b4', mat4(0, 0.74, 0.86)));
  p.push(paint(S(0.08, 6, 4), SOCKET, mat4(0, 0.86, 0.94)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.08, 6, 4), '#ffffff', mat4(0.2 * sx, 1.02, 0.84, 0, 0, 0, 1, 1, 0.5)));
    p.push(paint(S(0.04, 5, 3), SOCKET, mat4(0.19 * sx, 1.01, 0.88)));
    p.push(paint(B(0.18, 0.05, 0.05), SOCKET, mat4(0.2 * sx, 1.13, 0.84, 0, 0, -0.45 * sx)));
    p.push(paint(new THREE.ConeGeometry(0.04, 0.12, 4), '#ffffff', mat4(0.17 * sx, 0.7, 0.96, Math.PI)));
    p.push(paint(new RoundedBoxGeometry(0.12, 0.5, 0.8, 1, 0.04), iron, mat4(0.5 * sx, 0.66, -0.05)));
    for (const z of [0.4, -0.45]) p.push(paint(C(0.13, 0.12, 0.3, 6), tan, mat4(0.3 * sx, 0.16, z)));
  }
  // helm besi + duri
  p.push(paint(new THREE.SphereGeometry(0.42, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.42), iron, mat4(0, 1.04, 0.55)));
  p.push(paint(new THREE.ConeGeometry(0.08, 0.26, 6), '#c9d1dc', mat4(0, 1.5, 0.52)));
  return merge(p);
}

export function crateGeo(): THREE.BufferGeometry {
  const p: P = [];
  p.push(paint(B(0.8, 0.8, 0.8), '#a26a38', mat4(0, 0.4, 0)));
  for (const y of [0.08, 0.72]) for (const z of [-0.41, 0.41]) p.push(paint(B(0.84, 0.1, 0.03), '#6b3e1f', mat4(0, y, z)));
  for (const x of [-0.41, 0.41]) p.push(paint(B(0.03, 0.1, 0.84), '#6b3e1f', mat4(x, 0.72, 0)));
  p.push(paint(B(0.9, 0.06, 0.03), '#6b3e1f', mat4(0, 0.4, 0.41, 0, 0, 0.78)));
  return merge(p);
}

// ---------------- BOSS ----------------
export function boneKingGeo(): THREE.BufferGeometry {
  const p: P = [];
  skeletonBody(p);
  skull(p, 0.88, 0.02, 0.25, '#c77dff');
  // mahkota emas
  p.push(paint(C(0.2, 0.22, 0.1, 10), '#ffd23f', mat4(0, 1.12, 0, 0, 0, 0, 1, 1, 1)));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; p.push(paint(new THREE.ConeGeometry(0.045, 0.14, 4), '#ffd23f', mat4(Math.cos(a) * 0.19, 1.22, Math.sin(a) * 0.19))); }
  p.push(paint(S(0.04, 5, 3), '#e2231a', mat4(0, 1.13, 0.21)));
  // jubah ungu & pedang besar
  p.push(paint(new THREE.ConeGeometry(0.34, 0.7, 10, 1, true), '#5b2a86', mat4(0, 0.48, -0.06)));
  p.push(paint(new THREE.TorusGeometry(0.2, 0.05, 4, 12), '#ffd23f', mat4(0, 0.72, 0, Math.PI / 2)));
  p.push(paint(B(0.09, 0.9, 0.03), '#d7dee8', mat4(0.34, 0.78, 0.18, 0.15, 0, -0.2)));
  p.push(paint(B(0.3, 0.05, 0.06), '#ffd23f', mat4(0.31, 0.35, 0.12, 0.15, 0, -0.2)));
  return merge(p);
}

export function cerberusGeo(): THREE.BufferGeometry {
  const p: P = [];
  const fur = '#4a1a1e', dark = '#2a0d10', fire = '#ff7a1a';
  p.push(paint(new THREE.CapsuleGeometry(0.3, 0.6, 3, 10), fur, mat4(0, 0.55, -0.1, Math.PI / 2, 0, 0)));
  for (const hx of [-0.28, 0, 0.28]) {
    const hy = hx === 0 ? 0.92 : 0.8, hz = hx === 0 ? 0.5 : 0.42;
    p.push(paint(S(0.18, 10, 8), fur, mat4(hx, hy, hz)));
    p.push(paint(new RoundedBoxGeometry(0.16, 0.12, 0.18, 1, 0.04), dark, mat4(hx, hy - 0.06, hz + 0.16)));
    for (const sx of [-1, 1]) {
      p.push(paint(S(0.035, 5, 3), '#ffd23f', mat4(hx + 0.07 * sx, hy + 0.05, hz + 0.15)));
      p.push(paint(new THREE.ConeGeometry(0.05, 0.14, 4), dark, mat4(hx + 0.11 * sx, hy + 0.17, hz - 0.02, 0, 0, -0.3 * sx)));
    }
    p.push(paint(new THREE.TorusGeometry(0.13, 0.03, 4, 10), '#888899', mat4(hx, hy - 0.12, hz - 0.08, Math.PI / 2 - 0.3)));
  }
  for (const sx of [-1, 1]) for (const z of [0.3, -0.45]) p.push(paint(C(0.08, 0.06, 0.4, 6), fur, mat4(0.2 * sx, 0.2, z)));
  // ekor api
  for (let k = 0; k < 3; k++) p.push(paint(new THREE.ConeGeometry(0.12 - k * 0.03, 0.3, 6), k ? '#ffd23f' : fire, mat4(0, 0.75 + k * 0.12, -0.6 - k * 0.06, -0.8)));
  return merge(p);
}

export function lichGeo(): THREE.BufferGeometry {
  const p: P = [];
  p.push(paint(new THREE.ConeGeometry(0.42, 1.0, 12, 1, true), '#4a2370', mat4(0, 0.55, 0)));
  p.push(paint(new THREE.TorusGeometry(0.4, 0.04, 4, 16), '#ffd23f', mat4(0, 0.08, 0, Math.PI / 2)));
  p.push(paint(new THREE.ConeGeometry(0.3, 0.45, 12, 1, true), '#2e1547', mat4(0, 1.2, -0.04)));
  skull(p, 1.05, 0.04, 0.19, '#7cff6b');
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI - Math.PI; p.push(paint(new THREE.ConeGeometry(0.03, 0.22, 4), BONE, mat4(Math.cos(a) * 0.15, 1.35, Math.sin(a) * 0.1 - 0.02))); }
  for (const sx of [-1, 1]) p.push(paint(C(0.025, 0.025, 0.4, 4), BONE, mat4(0.3 * sx, 0.72, 0.12, 0.9, 0, 0.4 * sx)));
  // tongkat dengan bola hijau
  p.push(paint(C(0.03, 0.03, 1.2, 5), '#3b2a20', mat4(0.42, 0.75, 0.2)));
  p.push(paint(S(0.11, 8, 6), '#7cff6b', mat4(0.42, 1.38, 0.2)));
  return merge(p);
}

export function dragonGeo(): THREE.BufferGeometry {
  const p: P = [];
  // tulang rusuk & tulang belakang
  for (let k = 0; k < 5; k++) p.push(paint(new THREE.TorusGeometry(0.28 - Math.abs(k - 2) * 0.03, 0.035, 4, 12), BONE, mat4(0, 0.6, 0.25 - k * 0.14, 0, 0, 0, 1, 1.1, 1)));
  p.push(paint(C(0.05, 0.05, 1.0, 5), BONE_D, mat4(0, 0.78, -0.05, Math.PI / 2)));
  // leher & tengkorak naga
  for (let k = 0; k < 4; k++) p.push(paint(S(0.08, 6, 4), BONE, mat4(0, 0.85 + k * 0.08, 0.45 + k * 0.08)));
  p.push(paint(B(0.26, 0.2, 0.42), BONE, mat4(0, 1.2, 0.86)));
  p.push(paint(B(0.22, 0.07, 0.36), BONE_D, mat4(0, 1.06, 0.9, 0.2)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.05, 5, 3), '#5ff7ff', mat4(0.09 * sx, 1.26, 1.02)));
    p.push(paint(new THREE.ConeGeometry(0.04, 0.26, 4), BONE_D, mat4(0.1 * sx, 1.36, 0.7, -1.1)));
    // sayap tulang
    p.push(paint(C(0.025, 0.025, 1.1, 4), BONE, mat4(0.6 * sx, 0.95, 0.05, 0, 0, 1.25 * sx)));
    p.push(paint(new THREE.CylinderGeometry(0.01, 0.55, 0.9, 3, 1), '#6d3b8a', mat4(0.62 * sx, 0.7, -0.05, Math.PI / 2, 0, 0, 1, 1, 0.06)));
    for (const z of [0.2, -0.35]) p.push(paint(C(0.04, 0.03, 0.5, 4), BONE, mat4(0.18 * sx, 0.25, z)));
  }
  for (let k = 0; k < 5; k++) p.push(paint(S(0.07 - k * 0.01, 5, 3), BONE, mat4(0, 0.6 - k * 0.04, -0.4 - k * 0.15)));
  return merge(p);
}

// ---------------- PRD v0.6: 5 musuh baru ----------------
/** Kelelawar Daun: bola hijau kecil bersayap daun (terbang) */
export function batGeo(): THREE.BufferGeometry {
  const p: P = [];
  const leaf = '#6fbf4a', leafD = '#3f8a2e', body = '#4a3b5c';
  p.push(paint(S(0.2, 9, 7), body, mat4(0, 0.25, 0, 0, 0, 0, 1, 0.95, 1)));
  p.push(paint(S(0.14, 8, 5), '#7a6890', mat4(0, 0.2, 0.08, 0, 0, 0, 1, 1, 0.7)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.05, 6, 4), '#ffe36b', mat4(0.08 * sx, 0.3, 0.17)));
    p.push(paint(S(0.022, 4, 3), SOCKET, mat4(0.08 * sx, 0.3, 0.21)));
    p.push(paint(new THREE.ConeGeometry(0.05, 0.14, 4), body, mat4(0.11 * sx, 0.46, 0, 0, 0, -0.3 * sx)));
    // sayap daun (dua lembar per sisi)
    p.push(paint(S(0.2, 7, 4), leaf, mat4(0.33 * sx, 0.3, -0.02, 0, 0, 0.35 * sx, 1.3, 0.12, 0.75)));
    p.push(paint(S(0.15, 6, 3), leafD, mat4(0.28 * sx, 0.22, -0.1, 0, 0, -0.2 * sx, 1.1, 0.1, 0.55)));
    p.push(paint(new THREE.ConeGeometry(0.02, 0.06, 3), '#ffffff', mat4(0.04 * sx, 0.16, 0.18, Math.PI)));
  }
  p.push(paint(new THREE.ConeGeometry(0.03, 0.12, 4), leafD, mat4(0, 0.5, -0.02)));
  return merge(p);
}

/** Penyihir Labu: labu oranye berwajah, topi penyihir ungu, tongkat bara */
export function pumpkinMageGeo(): THREE.BufferGeometry {
  const p: P = [];
  const pk = '#f08a24', pkD = '#c8661a', robe = '#5a2f86';
  p.push(paint(C(0.15, 0.34, 0.62, 10), robe, mat4(0, 0.31, 0)));
  p.push(paint(new THREE.TorusGeometry(0.16, 0.04, 4, 10), '#3f7a2a', mat4(0, 0.6, 0, Math.PI / 2)));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; p.push(paint(S(0.17, 7, 6), k & 1 ? pkD : pk, mat4(Math.cos(a) * 0.12, 0.76, Math.sin(a) * 0.12, 0, -a, 0, 0.8, 1, 1.15))); }
  p.push(paint(S(0.24, 10, 8), pk, mat4(0, 0.76, 0, 0, 0, 0, 1.05, 0.9, 1.05)));
  for (const sx of [-1, 1]) p.push(paint(new THREE.ConeGeometry(0.06, 0.09, 3), '#ffd23f', mat4(0.09 * sx, 0.8, 0.24, Math.PI / 2, 0, 0, 1, 1, 0.4)));
  p.push(paint(B(0.2, 0.05, 0.04), '#ffd23f', mat4(0, 0.67, 0.24)));
  p.push(paint(new THREE.ConeGeometry(0.26, 0.5, 9), robe, mat4(0.02, 1.15, -0.02, -0.15, 0, 0.12)));
  p.push(paint(new THREE.TorusGeometry(0.25, 0.04, 4, 14), '#3b1d5c', mat4(0, 0.94, 0, Math.PI / 2)));
  p.push(paint(S(0.04, 5, 3), '#ffd23f', mat4(0.1, 1.45, -0.12)));
  // tongkat dengan bara
  p.push(paint(C(0.025, 0.025, 0.9, 5), '#5b3a20', mat4(0.33, 0.45, 0.12)));
  p.push(paint(S(0.09, 7, 5), '#ff5a1a', mat4(0.33, 0.95, 0.12)));
  for (const sx of [-1, 1]) { p.push(paint(C(0.05, 0.07, 0.28, 5), robe, mat4(0.22 * sx, 0.44, 0.04, 0, 0, 0.5 * sx))); p.push(paint(S(0.055, 5, 4), '#3f7a2a', mat4(0.29 * sx, 0.32, 0.08))); }
  return merge(p);
}

/** Rubah Salju: rubah putih ramping, ekor besar ujung biru, syal merah */
export function foxGeo(): THREE.BufferGeometry {
  const p: P = [];
  const fur = '#f4f7fb', furD = '#c9d6e6', tip = '#7fb4e8';
  p.push(paint(new THREE.CapsuleGeometry(0.17, 0.42, 2, 7), fur, mat4(0, 0.38, -0.04, Math.PI / 2, 0, 0)));
  p.push(paint(S(0.18, 9, 6), fur, mat4(0, 0.58, 0.34)));
  p.push(paint(new THREE.ConeGeometry(0.1, 0.24, 6), fur, mat4(0, 0.54, 0.52, Math.PI / 2)));
  p.push(paint(S(0.035, 5, 3), SOCKET, mat4(0, 0.54, 0.64)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.035, 5, 4), '#3a6fb0', mat4(0.08 * sx, 0.63, 0.46)));
    p.push(paint(new THREE.ConeGeometry(0.07, 0.2, 4), fur, mat4(0.1 * sx, 0.8, 0.3, 0, 0, -0.25 * sx)));
    p.push(paint(new THREE.ConeGeometry(0.04, 0.12, 4), '#ffc9d6', mat4(0.1 * sx, 0.79, 0.32, 0, 0, -0.25 * sx)));
    for (const z of [0.2, -0.26]) p.push(paint(C(0.04, 0.035, 0.3, 5), furD, mat4(0.1 * sx, 0.15, z)));
  }
  p.push(paint(new THREE.TorusGeometry(0.15, 0.045, 4, 10), '#d8342a', mat4(0, 0.5, 0.24, Math.PI / 2 - 0.4)));
  p.push(paint(B(0.08, 0.2, 0.03), '#d8342a', mat4(0.1, 0.38, 0.3, 0.2, 0, 0.2)));
  // ekor tebal
  p.push(paint(S(0.15, 8, 6), fur, mat4(0, 0.48, -0.42, -0.7, 0, 0, 0.9, 1.9, 0.9)));
  p.push(paint(S(0.1, 7, 5), tip, mat4(0, 0.68, -0.62, -0.7, 0, 0, 0.9, 1.3, 0.9)));
  return merge(p);
}

/** Golem Lumut: batu besar berlumut, mata kristal hijau, lengan besar */
export function golemGeo(): THREE.BufferGeometry {
  const p: P = [];
  const st = '#8d8a80', stD = '#6a675f', moss = '#5f9a3a', gem = '#7cffb0';
  p.push(paint(new RoundedBoxGeometry(0.8, 0.75, 0.6, 2, 0.2), st, mat4(0, 0.72, 0)));
  p.push(paint(new RoundedBoxGeometry(0.5, 0.38, 0.45, 2, 0.14), stD, mat4(0, 1.22, 0.06)));
  for (const sx of [-1, 1]) {
    p.push(paint(S(0.06, 6, 4), gem, mat4(0.12 * sx, 1.25, 0.29)));
    p.push(paint(new RoundedBoxGeometry(0.28, 0.6, 0.3, 1, 0.1), stD, mat4(0.56 * sx, 0.6, 0.05, 0, 0, 0.15 * sx)));
    p.push(paint(S(0.2, 7, 5), st, mat4(0.6 * sx, 0.26, 0.08)));
    p.push(paint(new RoundedBoxGeometry(0.26, 0.36, 0.3, 1, 0.08), stD, mat4(0.2 * sx, 0.18, 0)));
  }
  // tutup lumut + bunga kecil
  p.push(paint(new THREE.SphereGeometry(0.46, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.4), moss, mat4(0, 0.96, 0, 0, 0, 0, 1, 0.7, 0.9)));
  p.push(paint(new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.45), moss, mat4(0, 1.33, 0.04, 0, 0, 0, 1, 0.6, 1)));
  for (const [x, z, c] of [[0.2, 0.15, '#ffd23f'], [-0.25, -0.1, '#ff9fd0'], [0.05, -0.2, '#ffffff']] as [number, number, string][]) p.push(paint(S(0.05, 5, 3), c, mat4(x, 1.14, z)));
  p.push(paint(B(0.18, 0.04, 0.04), SOCKET, mat4(0, 1.1, 0.3)));
  return merge(p);
}

/** Hantu Lentera: kain putih melambai + lentera kuning menyala */
export function ghostGeo(): THREE.BufferGeometry {
  const p: P = [];
  const sheet = '#eef0ff', sheetD = '#c8cdf0';
  p.push(paint(S(0.3, 10, 8), sheet, mat4(0, 0.62, 0, 0, 0, 0, 1, 1.1, 1)));
  p.push(paint(C(0.3, 0.37, 0.46, 12, ), sheet, mat4(0, 0.38, 0)));
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; p.push(paint(S(0.1, 6, 4), k & 1 ? sheetD : sheet, mat4(Math.cos(a) * 0.32, 0.16, Math.sin(a) * 0.32, 0, 0, 0, 1, 0.8, 1))); }
  for (const sx of [-1, 1]) p.push(paint(S(0.06, 6, 5), SOCKET, mat4(0.1 * sx, 0.7, 0.27, 0, 0, 0, 1, 1.4, 0.5)));
  p.push(paint(S(0.05, 6, 4), SOCKET, mat4(0, 0.55, 0.29, 0, 0, 0, 1.2, 1, 0.5)));
  p.push(paint(S(0.09, 6, 4), sheet, mat4(0.4, 0.5, 0.16, 0, 0, -0.8, 0.7, 1.4, 0.7)));
  // lentera
  p.push(paint(C(0.01, 0.01, 0.2, 3), '#5b3a20', mat4(0.5, 0.36, 0.18)));
  p.push(paint(C(0.09, 0.09, 0.03, 6), '#5b3a20', mat4(0.5, 0.26, 0.18)));
  p.push(paint(C(0.08, 0.08, 0.16, 6), '#ffd23f', mat4(0.5, 0.16, 0.18)));
  p.push(paint(C(0.09, 0.09, 0.03, 6), '#5b3a20', mat4(0.5, 0.06, 0.18)));
  return merge(p);
}
