import * as THREE from 'three';
import { makeToon, makeOutline } from './toon';
import { paint, merge, mat4 } from './geo';

// Peti loot (PRD A13): 0 kayu, 1 perak, 2 emas
const BODY = ['#9a6234', '#9aa4b2', '#e0a020'];
const BAND = ['#3b3f4c', '#5a6270', '#8a4a10'];
const BEAM = ['#ffe9a8', '#bfe3ff', '#ffd23f'];

interface Chest { kind: number; x: number; z: number; open: number; done: boolean; group: THREE.Group; lid: THREE.Object3D; beam: THREE.Mesh; fired: boolean }

export class Chests {
  list: Chest[] = [];
  private bodyGeo: THREE.BufferGeometry[] = [];
  private lidGeo: THREE.BufferGeometry[] = [];
  private beamGeo = new THREE.CylinderGeometry(0.5, 0.9, 14, 12, 1, true);
  constructor(private scene: THREE.Scene) {
    for (let k = 0; k < 3; k++) {
      this.bodyGeo.push(merge([
        paint(new THREE.BoxGeometry(1.2, 0.7, 0.8), BODY[k], mat4(0, 0.35, 0)),
        paint(new THREE.BoxGeometry(1.24, 0.1, 0.84), BAND[k], mat4(0, 0.1, 0)),
        paint(new THREE.BoxGeometry(0.12, 0.72, 0.84), BAND[k], mat4(-0.42, 0.36, 0)),
        paint(new THREE.BoxGeometry(0.12, 0.72, 0.84), BAND[k], mat4(0.42, 0.36, 0)),
        paint(new THREE.BoxGeometry(0.2, 0.24, 0.06), '#ffd23f', mat4(0, 0.6, 0.42)),
      ]));
      this.lidGeo.push(merge([
        paint(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 10, 1, false, 0, Math.PI), BODY[k], mat4(0, 0, 0.4, 0, 0, Math.PI / 2)),
        paint(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10, 1, false, 0, Math.PI), BAND[k], mat4(-0.42, 0, 0.4, 0, 0, Math.PI / 2)),
        paint(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10, 1, false, 0, Math.PI), BAND[k], mat4(0.42, 0, 0.4, 0, 0, Math.PI / 2)),
      ]));
    }
  }

  reset() { for (const c of this.list) this.scene.remove(c.group); this.list = []; }

  spawn(kind: number, x: number, z: number) {
    const group = new THREE.Group(); group.position.set(x, 0, z);
    const mat = makeToon({ vertexColors: true, rim: 1, halftone: 0.5, glow: 0.4 });
    const ol = makeOutline(2.4);
    const body = new THREE.Mesh(this.bodyGeo[kind], mat); body.add(new THREE.Mesh(this.bodyGeo[kind], ol));
    const lid = new THREE.Group(); lid.position.set(0, 0.7, -0.4);
    const lm = new THREE.Mesh(this.lidGeo[kind], mat); lm.add(new THREE.Mesh(this.lidGeo[kind], ol)); lid.add(lm);
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: BEAM[kind], transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 7; beam.renderOrder = 2;
    group.add(body, lid, beam);
    group.scale.setScalar(kind === 2 ? 1.35 : 1.1);
    this.scene.add(group);
    this.list.push({ kind, x, z, open: 0, done: false, group, lid, beam, fired: false });
  }

  count() { return this.list.filter((c) => !c.done).length; }

  /** @returns peti yang baru saja selesai dibuka (callback) */
  update(dt: number, t: number, px: number, pz: number, onOpen: (kind: number, x: number, z: number) => void, onStart: (kind: number, x: number, z: number) => void) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (c.open === 0) {
        c.group.rotation.y = Math.sin(t * 1.5 + i) * 0.15;
        c.group.position.y = Math.abs(Math.sin(t * 3 + i)) * 0.12;
        (c.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 4) * 0.06;
        if (Math.hypot(px - c.x, pz - c.z) < 1.7) { c.open = 0.001; onStart(c.kind, c.x, c.z); }
      } else {
        c.open += dt;
        const k = Math.min(1, c.open / 0.35);
        c.lid.rotation.x = -k * 1.9 * (1 + Math.sin(k * Math.PI) * 0.15);
        c.beam.scale.set(1 + k, 1, 1 + k);
        (c.beam.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - Math.max(0, c.open - 0.5));
        if (c.open > 0.45 && !c.fired) { c.fired = true; onOpen(c.kind, c.x, c.z); }
        if (c.open > 1.4) { this.scene.remove(c.group); this.list.splice(i, 1); }
      }
    }
  }
}
