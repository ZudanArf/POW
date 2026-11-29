import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeToon, addOutlines } from './toon';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Outfit } from './wardrobe';

export type StartWeapon = 'spear' | 'sword' | 'bow' | 'staff';
type AttackKind = 'thrust' | 'slash' | 'shoot' | 'cast';

const mat = (color: string, rim = 0.9, halftone = 1, extra: any = {}) => makeToon({ color, rim, halftone: halftone * 0.3, ...extra });

/** Pegas teredam frame-rate independent (PRD D10). */
class Spring {
  x: number; v = 0;
  constructor(x0 = 0) { this.x = x0; }
  step(target: number, k: number, c: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((target - this.x) * k - this.v * c) * h; this.x += this.v * h; }
    return this.x;
  }
}
const FUR = '#f5a14a', WHITE = '#fff8ee', CLOAK = '#8796b3', HAT = '#4f5878', PINK = '#ff9db1', GOLD = '#ffd23f';

/** Kucing penyihir gembul (v0.3). Semua dari primitif => tanpa file 3D. */
export class CatRig {
  group = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  legL!: THREE.Group; legR!: THREE.Group; armL!: THREE.Group; armR!: THREE.Group;
  tail: THREE.Object3D[] = [];
  cape!: THREE.Mesh;
  lantern!: THREE.Mesh;
  ghost = new THREE.Group();
  private weapons: Record<StartWeapon, THREE.Object3D> = {} as any;
  weapon: StartWeapon = 'sword';
  private atkT = 0; private atkKind: AttackKind = 'slash';

  constructor() {
    this.group.add(this.body);
    this.build();
    addOutlines(this.body, 2.6);
    this.addXray();
    this.buildGhost();
    this.group.add(this.ghost);
    this.ghost.visible = false;
    this.setWeapon('sword');
  }

  hat = new THREE.Group();
  private hatTip!: THREE.Group;
  private hatV = 0; private hatA = 0;
  // wajah & ekspresi
  private eyes: THREE.Group[] = []; private happyEyes: THREE.Mesh[] = []; private xEyes: THREE.Mesh[] = []; private ears: THREE.Mesh[] = []; private mouths: THREE.Mesh[] = [];
  private yawn!: THREE.Mesh;
  // pegas animasi
  private sBob = new Spring(); private sSq = new Spring(1); private sLean = new Spring(); private sRoll = new Spring();
  private sHeadYaw = new Spring(); private sHeadNod = new Spring(); private sCape = new Spring(0.12);
  private sTail: Spring[] = [];
  private phase = 0; private blinkT = 2.5; private blinkDur = 0; private idleT = 0; private happyT = 0; private hurtT = 0; private earT = 1.5; private earSide = 0;
  dead = false;

  /** Siluet pose diam digabung jadi 1 geometri (untuk afterimage dash: 1 draw call per bayangan). */
  silhouette(): THREE.BufferGeometry {
    const g0 = this.group;
    const keep = { p: g0.position.clone(), r: g0.rotation.clone(), s: g0.scale.clone(), v: this.ghost.visible };
    g0.position.set(0, 0, 0); g0.rotation.set(0, 0, 0); g0.scale.setScalar(1); g0.updateMatrixWorld(true);
    const parts: THREE.BufferGeometry[] = [];
    this.body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.noOutline || m.userData.xray) return;
      let vis = true; let q: THREE.Object3D | null = m; while (q) { if (!q.visible) { vis = false; break; } q = q.parent; }
      if (!vis) return;
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone());
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      g.applyMatrix4(m.matrixWorld); parts.push(g);
    });
    g0.position.copy(keep.p); g0.rotation.copy(keep.r); g0.scale.copy(keep.s); g0.updateMatrixWorld(true);
    const out = mergeGeometries(parts, false)!;
    out.computeVertexNormals();
    return out;
  }

  private build() {
    const B = this.body;
    const fur = mat(FUR, 0.7, 0.6), furD = mat('#d9772a', 0.5, 0.5), white = mat(WHITE, 0.5, 0.4), black = mat('#2a1a16', 0, 0), pink = mat(PINK, 0.3, 0.2);
    const cloakM = mat(CLOAK, 0.6, 0.7), hatM = mat(HAT, 0.7, 0.8), hatBand = mat('#8f7bb0', 0.5, 0.4);
    this.M = { fur, furD, white, cloak: cloakM, hat: hatM, band: hatBand } as any;
    // badan gembul (satu gumpalan bulat)
    const blob = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 18), fur); blob.scale.set(1.08, 0.92, 1); blob.position.y = 0.5; B.add(blob);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), white); belly.scale.set(1, 1.05, 0.55); belly.position.set(0, 0.42, 0.33); belly.userData.noOutline = true; B.add(belly);
    // jubah kubah, terbuka di depan
    const cloakG = new THREE.SphereGeometry(0.56, 24, 14, Math.PI * 0.62, Math.PI * 1.76, 0, Math.PI * 0.62);
    const cloak = new THREE.Mesh(cloakG, cloakM); cloak.scale.set(1.08, 1.0, 1.02); cloak.position.y = 0.42; B.add(cloak);
    const collarM = mat('#aeb8cc', 0.5, 0.4); this.M.collar = collarM;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 24), collarM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.86; collar.scale.set(1.1, 1, 1); B.add(collar);
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(GOLD, 1)); clasp.position.set(0, 0.84, 0.38); B.add(clasp);
    // jubah belakang (berkibar)
    const capeG = new THREE.CylinderGeometry(0.42, 0.6, 0.62, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    capeG.translate(0, -0.31, 0);
    this.M.cape = makeToon({ color: CLOAK, rim: 0.5, halftone: 0.2, side: THREE.DoubleSide });
    this.cape = new THREE.Mesh(capeG, this.M.cape);
    this.cape.position.set(0, 0.9, -0.06); this.cape.rotation.x = 0.12; this.cape.userData.noOutline = true; B.add(this.cape);
    // kepala besar menyatu dengan badan
    const H = this.head; H.position.y = 1.02; B.add(H);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.43, 26, 20), fur); skull.scale.set(1.12, 0.93, 1); H.add(skull);
    for (let k = -1; k <= 1; k++) { const st = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.16, 0.04, 1, 0.02), furD); st.position.set(k * 0.09, 0.27, 0.33); st.rotation.x = -0.6; st.rotation.z = k * 0.15; st.userData.noOutline = true; H.add(st); }
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), white); muzzle.scale.set(1.4, 0.82, 0.8); muzzle.position.set(0, -0.13, 0.32); H.add(muzzle);
    this.yawn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat('#7a2a2a', 0, 0)); this.yawn.scale.set(1, 1.2, 0.4); this.yawn.position.set(0, -0.17, 0.43); this.yawn.visible = false; this.yawn.userData.noOutline = true; H.add(this.yawn);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), pink); nose.scale.set(1.4, 0.8, 0.8); nose.position.set(0, -0.06, 0.46); nose.userData.noOutline = true; H.add(nose);
    for (const sx of [-1, 1]) {
      const eyeG = new THREE.Group(); eyeG.position.set(0.17 * sx, 0.04, 0.36); H.add(eyeG); this.eyes.push(eyeG);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), black); eye.scale.set(0.9, 1.1, 0.5); eye.userData.noOutline = true; eyeG.add(eye);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), makeToon({ color: '#ffffff', emissive: 1 })); shine.position.set(0.03, 0.05, 0.05); shine.userData.noOutline = true; eyeG.add(shine);
      const shine2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), makeToon({ color: '#ffffff', emissive: 1 })); shine2.position.set(-0.03, -0.04, 0.055); shine2.userData.noOutline = true; eyeG.add(shine2);
      // mata bahagia "^" dan mata "X"
      const hp = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 4, 12, Math.PI), black); hp.position.set(0.17 * sx, 0.02, 0.4); hp.visible = false; hp.userData.noOutline = true; H.add(hp); this.happyEyes.push(hp);
      for (const r of [0.8, -0.8]) { const xe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.02), black); xe.position.set(0.17 * sx, 0.04, 0.42); xe.rotation.z = r; xe.visible = false; xe.userData.noOutline = true; H.add(xe); this.xEyes.push(xe); }
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 6), makeToon({ color: '#ff9fb0', emissive: 0.5, halftone: 0 })); cheek.scale.set(1.3, 0.7, 0.3); cheek.position.set(0.3 * sx, -0.1, 0.29); cheek.userData.noOutline = true; H.add(cheek);
      const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 4, 10, Math.PI), black); mouth.rotation.z = Math.PI; mouth.position.set(0.04 * sx, -0.14, 0.46); mouth.userData.noOutline = true; H.add(mouth); this.mouths.push(mouth);
      for (let k = 0; k < 3; k++) {
        const wh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.007, 0.007), black);
        wh.position.set(0.3 * sx, -0.11 + (k - 1) * 0.04, 0.33); wh.rotation.z = (k - 1) * 0.18 * sx; wh.rotation.y = -0.35 * sx; wh.userData.noOutline = true; H.add(wh);
      }
      // telinga mengintip dari bawah topi
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 10), fur); ear.position.set(0.36 * sx, 0.22, 0.0); ear.rotation.z = -1.05 * sx; H.add(ear); this.ears.push(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 8), pink); inner.position.set(0.355 * sx, 0.215, 0.04); inner.rotation.z = -1.05 * sx; inner.userData.noOutline = true; H.add(inner);
    }
    // topi penyihir besar, ujung bengkok + bunga pompom
    const Hat = this.hat; Hat.position.set(0, 0.3, -0.03); Hat.rotation.set(-0.12, 0, 0.1); H.add(Hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.7, 0.05, 32), hatM); brim.scale.set(1, 1, 0.92); Hat.add(brim);
    const brimEdge = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.03, 6, 32), hatM); brimEdge.rotation.x = Math.PI / 2; brimEdge.position.y = 0.01; brimEdge.scale.set(1, 0.92, 1); brimEdge.userData.noOutline = true; Hat.add(brimEdge);
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.37, 0.36, 20), hatM); c1.position.y = 0.2; Hat.add(c1);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.08, 20, 1, true), hatBand); band.position.y = 0.07; Hat.add(band);
    const seg2 = new THREE.Group(); seg2.position.y = 0.38; seg2.rotation.set(-0.35, 0, 0.12); Hat.add(seg2);
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.25, 0.32, 16), hatM); c2.position.y = 0.15; seg2.add(c2);
    this.hatTip = new THREE.Group(); this.hatTip.position.y = 0.3; this.hatTip.rotation.set(-0.7, 0, 0.1); seg2.add(this.hatTip);
    const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 14), hatM); c3.position.y = 0.15; this.hatTip.add(c3);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), makeToon({ color: GOLD, emissive: 0.6, rim: 1 })); star.position.set(0.17, 0.2, 0.34); star.scale.set(1, 1.3, 0.5); Hat.add(star);
    // bunga pompom putih-pink di pinggiran topi
    const flower = new THREE.Group(); flower.position.set(0.36, 0.12, 0.26); Hat.add(flower);
    const petalW = mat('#fffaf3', 0.4, 0.2), petalP = mat('#ffc2d1', 0.4, 0.2);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const pt = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), k % 2 ? petalP : petalW); pt.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.02); flower.add(pt); }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#ffe08a', 0.4, 0.2)); core.position.z = 0.05; flower.add(core);
    // surai singa (mode ultimate)
    // kaki mungil
    const mkLeg = (sx: number) => {
      const pv = new THREE.Group(); pv.position.set(0.2 * sx, 0.12, 0.12);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), white); paw.scale.set(1, 0.6, 1.3); paw.position.set(0, -0.06, 0.06); pv.add(paw);
      B.add(pv); return pv;
    };
    this.legL = mkLeg(-1); this.legR = mkLeg(1);
    // tangan pendek keluar dari jubah
    const mkArm = (sx: number) => {
      const pv = new THREE.Group(); pv.position.set(0.34 * sx, 0.6, 0.32);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.1, 4, 8), fur); arm.position.y = -0.08; pv.add(arm);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), white); paw.position.y = -0.18; pv.add(paw);
      pv.rotation.z = 0.25 * sx;
      B.add(pv); return pv;
    };
    this.armL = mkArm(-1); this.armR = mkArm(1);
    // ekor melengkung
    const tailM = mat(FUR); this.M.tail = tailM;
    const base = new THREE.Group(); base.position.set(0.05, 0.3, -0.5); B.add(base); let prev: THREE.Object3D = base;
    for (let k = 0; k < 5; k++) {
      const seg = new THREE.Group(); seg.position.set(0, k === 0 ? 0 : 0.12, k === 0 ? 0 : -0.03);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08 - k * 0.006, 8, 6), k === 2 ? furD : tailM); seg.add(m);
      seg.rotation.x = -0.45; prev.add(seg); prev = seg; this.tail.push(seg);
    }
    // lentera mungil (menyala malam hari)
    this.lantern = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.15, 0.11, 2, 0.03), makeToon({ color: '#ffcf5a', emissive: 0.4, glow: 1, rim: 0.5 }));
    this.lantern.position.set(-0.5, 0.36, 0.14); B.add(this.lantern);
    // senjata
    this.weapons.spear = this.mkSpear(); this.weapons.sword = this.mkSword(); this.weapons.bow = this.mkBow(); this.weapons.staff = this.mkStaff();
    for (const k of Object.keys(this.weapons) as StartWeapon[]) { const w = this.weapons[k]; w.visible = false; (k === 'bow' ? this.armL : this.armR).add(w); }
    this.buildOutfits(H, B);
  }

  // ---------------- pakaian (PRD D8) ----------------
  M!: Record<'fur' | 'furD' | 'white' | 'cloak' | 'cape' | 'collar' | 'hat' | 'band' | 'tail', THREE.ShaderMaterial>;
  private hats: Record<string, THREE.Group> = {};
  private accs: Record<string, THREE.Group> = {};
  private hatExtras: Record<string, THREE.Group> = {};
  private starCloak!: THREE.Group;
  private hatActive!: THREE.Group;

  private buildOutfits(H: THREE.Group, B: THREE.Group) {
    const add = (parent: THREE.Object3D, g: THREE.Group) => { g.visible = false; parent.add(g); return g; };
    // topi labu: tangkai + daun di ujung topi klasik
    const pk = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.14, 6), mat('#5f8a3a', 0.5)); stem.position.y = 0.32; pk.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat('#7cb342', 0.5)); leaf.scale.set(1.4, 0.3, 0.8); leaf.position.set(0.08, 0.33, 0); pk.add(leaf);
    this.hatExtras.pumpkin = add(this.hatTip, pk);
    // topi malam: bintang-bintang kecil
    const nt = new THREE.Group();
    for (const [x, y, z] of [[-0.2, 0.25, 0.22], [0.12, 0.5, 0.1], [-0.08, 0.6, -0.12]]) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), makeToon({ color: GOLD, emissive: 0.7 })); st.position.set(x, y, z); nt.add(st); }
    this.hatExtras.night = add(this.hat, nt);
    // baret pelukis
    const be = new THREE.Group(); be.position.set(0.04, 0.33, -0.02); be.rotation.z = 0.28;
    const bm = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 12), mat('#c0392b', 0.6)); bm.scale.set(1, 0.3, 1); be.add(bm);
    const bs = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.08, 6), mat('#8e2a1f')); bs.position.y = 0.14; be.add(bs);
    this.hats.beret = add(H, be);
    // topi jamur
    const mu = new THREE.Group(); mu.position.set(0, 0.24, -0.02);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d9452f', 0.7)); cap.scale.y = 0.72; mu.add(cap);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, r = k % 2 ? 0.42 : 0.25, y = k % 2 ? 0.2 : 0.38; const d = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#fff6e9', 0.3)); d.scale.set(1, 0.4, 1); d.position.set(Math.cos(a) * r, y, Math.sin(a) * r); d.lookAt(d.position.clone().multiplyScalar(3)); mu.add(d); }
    this.hats.mushroom = add(H, mu);
    // mahkota daun maple
    const mp = new THREE.Group(); mp.position.y = 0.3;
    const lc = ['#f07b3f', '#d9452f', '#f7c548'];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const l = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 5), mat(lc[k % 3], 0.6)); l.scale.z = 0.35; l.position.set(Math.cos(a) * 0.36, 0.06, Math.sin(a) * 0.34); l.rotation.set(Math.sin(a) * 0.4, -a, -Math.cos(a) * 0.4); mp.add(l); }
    this.hats.maple = add(H, mp);
    // topi kodok
    const fr = new THREE.Group(); fr.position.y = 0.2;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#7cb342', 0.7)); dome.scale.y = 0.8; fr.add(dome);
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), mat('#7cb342', 0.6)); e.position.set(0.18 * sx, 0.38, 0.14); fr.add(e);
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#ffffff', 0.3)); w.position.set(0.18 * sx, 0.42, 0.22); fr.add(w);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat('#2a1a16', 0, 0)); pu.position.set(0.18 * sx, 0.43, 0.3); pu.userData.noOutline = true; fr.add(pu);
    }
    this.hats.frog = add(H, fr);
    // helm ksatria mini
    const kn = new THREE.Group(); kn.position.y = 0.16;
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat('#c9d1dc', 1)); kn.add(hm);
    const vb = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.035, 6, 24), mat('#8f99a8', 0.8)); vb.rotation.x = Math.PI / 2; vb.position.y = 0.05; kn.add(vb);
    const plume = new THREE.Group(); plume.position.set(0, 0.45, -0.05); kn.add(plume);
    for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.09 - k * 0.012, 8, 6), mat('#e2422d', 0.6)); p.position.set(0, k * 0.07, -k * 0.09); plume.add(p); }
    this.hats.knight = add(H, kn);
    // jubah bintang
    this.starCloak = new THREE.Group();
    for (let k = 0; k < 9; k++) { const a = Math.PI * 0.75 + (k / 9) * Math.PI * 1.5, y = 0.25 + (k % 3) * 0.17; const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), makeToon({ color: GOLD, emissive: 0.8 })); st.position.set(Math.cos(a) * 0.6, y, Math.sin(a) * 0.58); st.userData.noOutline = true; this.starCloak.add(st); }
    add(B, this.starCloak);
    // aksesori
    const sc = new THREE.Group();
    const sr = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.09, 8, 24), mat('#e2422d', 0.6)); sr.rotation.x = Math.PI / 2; sr.position.y = 0.87; sr.scale.set(1.1, 1, 1); sc.add(sr);
    const tl = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.36, 0.06, 2, 0.03), mat('#e2422d', 0.6)); tl.position.set(-0.2, 0.68, 0.38); tl.rotation.z = 0.25; sc.add(tl);
    for (let k = 0; k < 2; k++) { const stp = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.04, 0.065), mat('#fff6e9', 0.3)); stp.position.set(-0.2 + 0.04 * (k - 0.5), 0.62 + k * 0.1, 0.385); stp.rotation.z = 0.25; stp.userData.noOutline = true; sc.add(stp); }
    this.accs.scarf = add(B, sc);
    const bl = new THREE.Group();
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), mat(GOLD, 1)); bell.position.set(0, 0.76, 0.43); bl.add(bell);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.02), mat('#2a1a16', 0, 0)); slit.position.set(0, 0.74, 0.51); slit.userData.noOutline = true; bl.add(slit);
    this.accs.bell = add(B, bl);
    const rb = new THREE.Group(); rb.position.set(0.02, 0.36, -0.55);
    for (const sx of [-1, 1]) { const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#ff9fb0', 0.5)); lobe.scale.set(1.3, 0.8, 0.5); lobe.position.x = 0.1 * sx; rb.add(lobe); }
    rb.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat('#e86b88', 0.5)));
    this.accs.ribbon = add(B, rb);
    const gl = new THREE.Group();
    for (const sx of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 18), mat('#5b3a29', 0.3)); ring.position.set(0.17 * sx, 0.04, 0.43); gl.add(ring); }
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), mat('#5b3a29', 0.3)); br.position.set(0, 0.06, 0.45); gl.add(br);
    this.accs.glasses = add(H, gl);
    this.hatActive = this.hat;
  }

  /** kilau emas senjata tier V (PRD v0.5 E5) */
  setWeaponGlow(w: StartWeapon, on: boolean) {
    this.weapons[w]?.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (!m?.uniforms?.uEmissive) return; if (m.userData.baseEm === undefined) m.userData.baseEm = m.uniforms.uEmissive.value; m.uniforms.uEmissive.value = on ? 0.6 : m.userData.baseEm; });
  }
    /** Terapkan pakaian (PRD D8) — hanya ganti warna/visibilitas, tanpa membuat material baru. */
  setOutfit(o: Outfit) {
    const FURS: Record<string, [string, string, string]> = {
      'fur.tabby': ['#f5a14a', '#d9772a', '#fff8ee'], 'fur.mist': ['#a9a9b8', '#86869a', '#f4f2f6'], 'fur.calico': ['#fff0dc', '#e2873a', '#ffffff'],
      'fur.black': ['#3a3236', '#2a2226', '#e9e2dc'], 'fur.snow': ['#fff8f0', '#e9dfd2', '#ffffff'], 'fur.siamese': ['#f3e2c8', '#7a5a48', '#fffaf2'],
    };
    const CLOAKS: Record<string, [string, string]> = {
      'cloak.slate': ['#8796b3', '#aeb8cc'], 'cloak.maple': ['#e27b3a', '#f6c08a'], 'cloak.forest': ['#5f8a5a', '#a9c79a'], 'cloak.night': ['#5b4a8f', '#9f8fd0'],
      'cloak.berry': ['#d8586b', '#f5b3bd'], 'cloak.sky': ['#8ec5e8', '#d6ecfa'], 'cloak.star': ['#2c2a5a', '#ffd23f'],
    };
    const f = FURS[o.fur] ?? FURS['fur.tabby'];
    this.M.fur.uniforms.uColor.value.set(f[0]); this.M.tail.uniforms.uColor.value.set(f[0]); this.M.furD.uniforms.uColor.value.set(f[1]); this.M.white.uniforms.uColor.value.set(f[2]);
    const c = CLOAKS[o.cloak] ?? CLOAKS['cloak.slate'];
    this.M.cloak.uniforms.uColor.value.set(c[0]); this.M.cape.uniforms.uColor.value.set(c[0]); this.M.collar.uniforms.uColor.value.set(c[1]);
    this.starCloak.visible = o.cloak === 'cloak.star';
    // topi
    const h = o.hat.replace('hat.', '');
    const classicLike = h === 'classic' || h === 'pumpkin' || h === 'night';
    this.hat.visible = classicLike;
    for (const k in this.hats) this.hats[k].visible = k === h;
    for (const k in this.hatExtras) this.hatExtras[k].visible = k === h;
    const HC: Record<string, [string, string]> = { classic: [HAT, '#8f7bb0'], pumpkin: ['#e8762e', '#5f8a3a'], night: ['#3b2f6b', '#ffd23f'] };
    if (classicLike) { this.M.hat.uniforms.uColor.value.set(HC[h][0]); this.M.band.uniforms.uColor.value.set(HC[h][1]); }
    this.hatActive = classicLike ? this.hat : this.hats[h];
    // aksesori
    const a = o.acc.replace('acc.', '');
    for (const k in this.accs) this.accs[k].visible = k === a;
  }

  private mkSpear() {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.5, 6), mat('#8a5a32', 0.4)); g.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 6), mat('#e6ebf2', 1)); tip.position.y = 0.88; g.add(tip);
    const ribbon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mat('#ff9fb0', 0.5)); ribbon.scale.set(0.8, 1.4, 0.8); ribbon.position.y = 0.68; g.add(ribbon);
    g.position.set(0.16, 0.2, 0.16); g.rotation.set(0.45, 0, -0.45);
    return g;
  }
  private mkSword() {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.66, 0.035, 2, 0.015), mat('#eef2f8', 1)); blade.position.y = 0.44; g.add(blade);
    const guard = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.06, 0.07, 2, 0.02), mat(GOLD, 1)); guard.position.y = 0.09; g.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6), mat('#6b3e1f', 0.4)); grip.position.y = 0.0; g.add(grip);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat('#ff9fb0', 1)); pommel.position.y = -0.09; g.add(pommel);
    g.position.set(0.02, -0.2, 0.1); g.rotation.set(0.35, 0, -0.55);
    return g;
  }
  private mkBow() {
    const g = new THREE.Group();
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 5, 18, Math.PI), mat('#8a5a32', 0.5)); arc.rotation.z = Math.PI / 2; g.add(arc);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.72, 4), mat('#f5ecd8', 0, 0)); str.userData.noOutline = true; g.add(str);
    g.position.set(-0.04, -0.18, 0.12); g.rotation.set(0, Math.PI / 2, 0);
    return g;
  }
  private mkStaff() {
    // tongkat ranting kayu seperti di foto, ujungnya berkilau
    const g = new THREE.Group();
    const wood = mat('#8b5a33', 0.4);
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.7, 6), wood); s1.position.y = 0.25; g.add(s1);
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.3, 6), wood); s2.position.set(0.04, 0.72, 0); s2.rotation.z = -0.3; g.add(s2);
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.14, 5), wood); twig.position.set(-0.05, 0.5, 0); twig.rotation.z = 0.8; g.add(twig);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), mat('#e9822f', 0.5)); leaf.scale.set(1, 0.4, 1.6); leaf.position.set(-0.11, 0.54, 0); g.add(leaf);
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), makeToon({ color: '#ffe57a', emissive: 0.9, rim: 1, glow: 1 })); spark.position.set(0.09, 0.88, 0); g.add(spark);
    g.position.set(0.08, -0.2, 0.14); g.rotation.set(0.65, 0, -0.55);
    return g;
  }

  /** sembunyikan semua senjata (layar pilih kelas sebelum memilih) */
  hideWeapons() { for (const k of Object.keys(this.weapons) as StartWeapon[]) this.weapons[k].visible = false; }
  setWeapon(w: StartWeapon) {
    this.weapon = w;
    for (const k of Object.keys(this.weapons) as StartWeapon[]) this.weapons[k].visible = k === w;
  }

  private addXray() {
    const m = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp });
    const list: THREE.Mesh[] = [];
    this.body.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.noOutline) list.push(o as THREE.Mesh); });
    this.body.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!mm) return;
      mm.stencilWrite = true; mm.stencilRef = 1; mm.stencilFunc = THREE.AlwaysStencilFunc; mm.stencilZPass = THREE.ReplaceStencilOp;
      o.renderOrder = 10;
    });
    for (const mesh of list) { const x = new THREE.Mesh(mesh.geometry, m); x.renderOrder = 20; x.userData.noOutline = true; x.userData.xray = true; mesh.add(x); }
  }

  private buildGhost() {
    const gm = makeToon({ color: '#ffffff', emissive: 0.7, halftone: 0, transparent: true, opacity: 0.82 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), gm); head.position.y = 1.15; this.ghost.add(head);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), gm); body.scale.set(1, 1.2, 0.95); body.position.y = 0.66; this.ghost.add(body);
    for (let k = 0; k < 3; k++) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.2 - k * 0.055, 10, 8), gm); w.position.set(0.05 * k, 0.32 - k * 0.15, -0.05 - k * 0.08); this.ghost.add(w); }
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), gm); wing.scale.set(1, 0.5, 0.15); wing.position.set(0.42 * sx, 0.9, -0.2); wing.rotation.z = 0.5 * sx; wing.userData.wing = sx; this.ghost.add(wing);
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 4, 10, Math.PI), makeToon({ color: '#3a2a4a', emissive: 1 })); eye.position.set(0.15 * sx, 1.18, 0.4); this.ghost.add(eye);
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 24), makeToon({ color: GOLD, emissive: 0.8, rim: 1 })); halo.rotation.x = Math.PI / 2; halo.position.y = 2.05; this.ghost.add(halo);
    const gh = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.45, 14), gm); gh.position.set(0, 1.68, -0.02); gh.rotation.z = 0.3; this.ghost.add(gh);
    const gb = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 20), gm); gb.position.set(0, 1.47, 0); this.ghost.add(gb);
    addOutlines(this.ghost, 2);
  }

  attack() {
    this.atkT = 1;
    this.atkKind = this.weapon === 'spear' ? 'thrust' : this.weapon === 'sword' ? 'slash' : this.weapon === 'bow' ? 'shoot' : 'cast';
  }
  /** kejadian animasi */
  land() { this.sSq.v -= 6; this.hatV -= 3; }
  jump() { this.sSq.v += 4; this.hatV += 1.5; this.idleT = 0; }
  hurt() { this.hurtT = 0.18; this.sSq.v -= 3.5; this.sHeadNod.v -= 6; this.idleT = 0; }
  happy() { this.happyT = 1.1; this.sSq.v += 3; }

  update(dt: number, time: number, speed01: number, airborne: boolean, night: number, x: { vy?: number; turnRate?: number; dashing?: boolean; pouncing?: boolean } = {}) {
    dt = Math.min(dt, 1 / 20);
    const vy = x.vy ?? 0, turn = x.turnRate ?? 0, dashing = !!x.dashing;
    const amp = Math.min(1.2, speed01);
    const moving = amp > 0.05;
    const TAU = Math.PI * 2;
    // ---- fase langkah: frekuensi ikut kecepatan (60 fps penuh, tanpa "on twos") ----
    this.phase += dt * (1.3 + 1.25 * amp);
    const cyc = Math.sin(this.phase * TAU);
    const hop = moving && !airborne ? Math.abs(cyc) : 0;
    // kaki mengayuh melengkung; dilipat saat di udara
    if (airborne) {
      this.legL.rotation.x += (-0.7 - this.legL.rotation.x) * Math.min(1, dt * 14); this.legR.rotation.x = this.legL.rotation.x;
      this.legL.position.y = this.legR.position.y = 0.17;
    } else {
      this.legL.rotation.x = cyc * 0.95 * amp; this.legR.rotation.x = -cyc * 0.95 * amp;
      this.legL.position.y = 0.12 + Math.max(0, cyc) * 0.06 * amp; this.legR.position.y = 0.12 + Math.max(0, -cyc) * 0.06 * amp;
    }
    // ---- squash & stretch (volume terjaga) ----
    let sy = 1;
    if (moving && !airborne) sy = 1 + (hop - 0.55) * 0.12 * amp;
    if (airborne) sy = vy > 0 ? 1.12 : 1.05;
    if (dashing) sy = 0.88;
    if (!moving && !airborne) sy += Math.sin(time * TAU / 2.6) * 0.02; // napas
    if (this.yawnT > 0) sy += 0.05;
    const q = this.sSq.step(sy, 170, 13, dt);
    const sx = 1 / Math.sqrt(Math.max(0.5, q));
    this.body.scale.set(sx, q, dashing ? sx * 1.15 : sx);
    // lompatan kecil tiap langkah (pegas cepat agar halus)
    this.body.position.y = this.sBob.step(hop * 0.14 * amp, 260, 24, dt);
    // ---- condong: maju saat lari, ke dalam saat belok ----
    const leanT = 0.11 * amp + (dashing ? 0.32 : 0) + (airborne ? THREE.MathUtils.clamp(-vy * 0.015, -0.15, 0.15) : 0) + (x.pouncing ? 0.35 : 0);
    this.body.rotation.x = this.sLean.step(leanT, 90, 14, dt);
    this.body.rotation.z = this.sRoll.step(THREE.MathUtils.clamp(-turn * 0.07, -0.25, 0.25) * Math.max(0.3, amp), 90, 14, dt);
    // ---- kepala: menoleh duluan saat belok, idle melihat sekeliling, mengangguk tertinggal ----
    if (moving || airborne || this.atkT > 0) this.idleT = 0; else this.idleT += dt;
    const look = this.idleT > 6 ? Math.sin(time * 1.3) * 0.45 * Math.min(1, (this.idleT - 6) * 2) : 0;
    this.head.rotation.y = this.sHeadYaw.step(THREE.MathUtils.clamp(turn * 0.11, -0.45, 0.45) + look, 120, 12, dt);
    this.head.rotation.x = this.sHeadNod.step(-this.sBob.v * 0.05 + (this.hurtT > 0 ? -0.3 : 0), 120, 10, dt);
    this.head.rotation.z = Math.sin(time * 1.7) * 0.03 + this.body.rotation.z * -0.4;
    // menguap setelah lama diam
    if (this.idleT > 12 && this.yawnT <= 0 && this.idleT < 12.1) this.yawnT = 1.6;
    if (this.yawnT > 0) this.yawnT -= dt;
    this.yawn.visible = this.yawnT > 0.2 && this.yawnT < 1.4;
    for (const m of this.mouths) m.visible = !this.yawn.visible;
    // ---- mata: kedip, sipit saat menyerang, tutup saat terluka, ^^ saat senang, X saat mati ----
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkDur = 0.09; this.blinkT = 2 + Math.random() * 3; }
    if (this.blinkDur > 0) this.blinkDur -= dt;
    this.hurtT -= dt; this.happyT -= dt;
    let eyeY = 1;
    if (this.blinkDur > 0 || this.hurtT > 0 || this.yawn.visible) eyeY = 0.12;
    else if (this.atkT > 0.3) eyeY = 0.65;
    const happy = this.happyT > 0 && !this.dead;
    for (const e of this.eyes) { e.visible = !happy && !this.dead; e.scale.y += (eyeY - e.scale.y) * Math.min(1, dt * 30); }
    for (const h of this.happyEyes) h.visible = happy;
    for (const xe of this.xEyes) xe.visible = this.dead;
    // telinga berkedut acak
    this.earT -= dt;
    if (this.earT <= 0) { this.earT = 1.5 + Math.random() * 4; this.earSide = Math.random() < 0.5 ? 0 : 1; }
    this.ears.forEach((e, k) => { const tw = k === this.earSide && this.earT > this.earT - 0.001 && this.earT < 0.15 ? 0.35 : 0; e.rotation.z = (k ? 1 : -1) * -1.05 + (k ? 1 : -1) * (tw - (dashing ? 0.35 : 0)); });
    // ---- tangan berayun berlawanan dengan kaki ----
    this.armL.rotation.x = -cyc * 0.6 * amp;
    this.atkT = Math.max(0, this.atkT - dt * 4.2);
    const at = 1 - this.atkT; // 0..1 progres serangan
    // antisipasi singkat (mundur) lalu aksi + overshoot
    const sAtk = at < 0.15 ? -at / 0.15 * 0.35 : Math.sin(((at - 0.15) / 0.85) * Math.PI) * (1 + 0.15 * Math.sin(at * Math.PI * 3));
    switch (this.atkKind) {
      case 'thrust': this.armR.rotation.set(-1.3 * sAtk + cyc * amp * 0.3, 0, 0.3); this.armR.position.z = 0.32 + Math.max(0, sAtk) * 0.25; break;
      case 'slash': this.armR.rotation.set(-0.8 - sAtk * 1.2, sAtk * 1.6 - 0.6 * at, 0.3 + sAtk * 0.4); this.armR.position.z = 0.32; break;
      case 'shoot': this.armL.rotation.set(-1.4 * (0.4 + Math.max(0, sAtk) * 0.6), 0, -0.3); this.armR.rotation.set(-1.2 * Math.max(0, sAtk), 0, 0.5); break;
      case 'cast': this.armR.rotation.set(-0.4 - sAtk * 1.6, 0, 0.3); if (sAtk > 0.8) this.sSq.v += dt * 8; break;
    }
    if (this.atkT <= 0) {
      this.armR.rotation.x += (cyc * amp * 0.5 - 0.2 - this.armR.rotation.x) * Math.min(1, dt * 12);
      this.armR.rotation.y *= 1 - Math.min(1, dt * 10); this.armR.rotation.z += (0.3 - this.armR.rotation.z) * Math.min(1, dt * 10);
      this.armR.position.z = 0.32;
      if (this.weapon !== 'bow') this.armL.rotation.z = -0.3;
    }
    // ---- ekor: gelombang dari pangkal ke ujung (pegas per ruas) ----
    if (!this.sTail.length) this.sTail = this.tail.map(() => new Spring());
    const wagF = moving ? 7 : 2.4, wagA = moving ? 0.22 : 0.3;
    for (let k = 0; k < this.tail.length; k++) {
      const tgt = Math.sin(time * wagF - k * 0.75) * (wagA + k * 0.04) - this.body.rotation.z * 0.8;
      this.tail[k].rotation.z = this.sTail[k].step(tgt, 50 - k * 5, 6, dt);
      this.tail[k].rotation.x = -0.35 - amp * 0.18 + (airborne ? 0.25 : 0) + k * 0.03;
    }
    // ---- jubah berkibar sesuai kecepatan ----
    this.cape.rotation.x = this.sCape.step(0.12 + amp * 0.5 + (airborne ? 0.3 : 0) + (dashing ? 0.5 : 0), 60, 8, dt) + Math.sin(time * 9) * 0.04 * amp;
    // ---- topi & ujung topi (secondary motion) ----
    this.hatV += (-this.hatA * 70 - this.hatV * 7) * dt - this.sBob.v * dt * 3.2 - (this.atkT > 0.9 ? 0.4 : 0) + this.sLean.v * dt * 1.5;
    this.hatA = Math.max(-0.6, Math.min(0.6, this.hatA + this.hatV * dt));
    this.hatTip.rotation.x = -0.7 + this.hatA * 1.2;
    this.hat.rotation.z = 0.1 + Math.sin(time * 2) * 0.03 + this.hatA * 0.25;
    if (this.hatActive && this.hatActive !== this.hat) this.hatActive.rotation.x = this.hatA * 0.3;
    // ---- mode singa & lentera ----
    this.lantern.visible = night > 0.05;
    if (this.ghost.visible) for (const c of this.ghost.children) if (c.userData.wing) c.rotation.z = (0.5 + Math.sin(time * 14) * 0.4) * c.userData.wing;
  }
  private yawnT = 0;
}
