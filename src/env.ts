import * as THREE from 'three';
import { G, makeToon, NUM_PL_MAX } from './toon';
import { World, DUNGEON } from './world';
import type { QualitySettings } from './quality';

// ---------------- Siklus siang-malam (PRD A11) ----------------
interface Key { f: number; light: [number, number, number]; amb: [number, number, number]; sky: string; tint: string; night: number }
const KEYS: Key[] = [
  { f: 0.0, light: [0.42, 0.38, 0.3], amb: [0.66, 0.6, 0.54], sky: '#f9e4c4', tint: '#c49a8a', night: 0 },
  { f: 0.45, light: [0.43, 0.4, 0.32], amb: [0.67, 0.62, 0.56], sky: '#f8e6c8', tint: '#c49a8a', night: 0 },
  { f: 0.55, light: [0.52, 0.32, 0.18], amb: [0.56, 0.42, 0.42], sky: '#f4a070', tint: '#c07a8a', night: 0.3 },
  { f: 0.64, light: [0.18, 0.2, 0.34], amb: [0.26, 0.26, 0.42], sky: '#2a2c52', tint: '#6a64b0', night: 1 },
  { f: 0.86, light: [0.18, 0.2, 0.34], amb: [0.26, 0.26, 0.42], sky: '#2a2c52', tint: '#6a64b0', night: 1 },
  { f: 0.94, light: [0.46, 0.32, 0.36], amb: [0.5, 0.44, 0.52], sky: '#f0b4c0', tint: '#b07ac0', night: 0.35 },
  { f: 1.0, light: [0.42, 0.38, 0.3], amb: [0.66, 0.6, 0.54], sky: '#f9e4c4', tint: '#c49a8a', night: 0 },
];
export type Phase = 'day' | 'dusk' | 'night' | 'dawn';
export const DAY_LEN = 240;

export type Weather = 'clear' | 'windy' | 'rain' | 'fog' | 'snow';
const W_WEIGHTS: [Weather, number][] = [['clear', 35], ['windy', 20], ['rain', 20], ['fog', 15], ['snow', 10]];

export class Environment {
  time = 10; // detik dalam hari (mulai pagi)
  speed = 1;
  night = 0;
  phase: Phase = 'day';
  weather: Weather = 'clear';
  private prevWeather: Weather = 'clear';
  private wBlend = 1;
  private wTimer = 70;
  private flash = 0;
  private thunderT = 8;
  onThunder: (() => void) | null = null;
  onWeather: ((w: Weather) => void) | null = null;
  onPhase: ((p: Phase) => void) | null = null;
  reduceFlash = false;
  /** 0..1 seberapa dalam pemain di Gua Kristal */
  dungeon = 0;
  /** tambahan angin dari event (topan) */
  windBoost = 0;
  private rain: THREE.InstancedMesh;
  private snow: THREE.InstancedMesh;
  private rp: Float32Array; private sp: Float32Array;
  private ca = new THREE.Color(); private cb = new THREE.Color(); private sky = new THREE.Color();
  private lampDist: { i: number; d: number }[] = [];
  private maxLights = 2;

  constructor(scene: THREE.Scene, private world: World, private q: QualitySettings) {
    this.initLights(q);
    const rainN = q.tier === 'tinggi' ? 600 : q.tier === 'sedang' ? 350 : 150;
    const snowN = q.tier === 'tinggi' ? 400 : q.tier === 'sedang' ? 250 : 100;
    this.rain = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.9, 0.025), makeToon({ color: '#cfe6ff', emissive: 0.8, halftone: 0, transparent: true, opacity: 0.55 }), rainN);
    this.snow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), makeToon({ color: '#ffffff', emissive: 0.9, halftone: 0 }), snowN);
    for (const m of [this.rain, this.snow]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
    this.rp = new Float32Array(rainN * 3); this.sp = new Float32Array(snowN * 4);
    for (let i = 0; i < rainN; i++) { this.rp[i * 3] = (Math.random() * 2 - 1) * 25; this.rp[i * 3 + 1] = Math.random() * 16; this.rp[i * 3 + 2] = (Math.random() * 2 - 1) * 25; }
    for (let i = 0; i < snowN; i++) { this.sp[i * 4] = (Math.random() * 2 - 1) * 25; this.sp[i * 4 + 1] = Math.random() * 14; this.sp[i * 4 + 2] = (Math.random() * 2 - 1) * 25; this.sp[i * 4 + 3] = Math.random() * 6.28; }
    for (let i = 0; i < world.lamps.length + 1; i++) this.lampDist.push({ i, d: 0 });
  }
  private initLights(q: QualitySettings) { this.maxLights = Math.min(NUM_PL_MAX(), q.tier === 'tinggi' ? 8 : q.tier === 'sedang' ? 5 : 2); }
  /** ganti grafik tanpa memuat ulang (dunia baru, lampu disesuaikan) */
  setWorld(world: World, q: QualitySettings) {
    this.world = world; this.initLights(q);
    this.lampDist = []; for (let i = 0; i < world.lamps.length + 1; i++) this.lampDist.push({ i, d: 0 });
  }

  reset() { this.time = 10; this.weather = 'clear'; this.prevWeather = 'clear'; this.wBlend = 1; this.wTimer = 60 + Math.random() * 30; }

  get dayFrac() { return (this.time % DAY_LEN) / DAY_LEN; }
  private w(name: Weather) { return (this.weather === name ? this.wBlend : 0) + (this.prevWeather === name ? 1 - this.wBlend : 0); }

  // efek gameplay cuaca (PRD A12)
  get projSpeedMul() { return 1 + 0.1 * this.w('windy'); }
  get elemDmgMul() { return 1 + 0.25 * this.w('rain'); }
  get archerRangeMul() { return 1 - 0.3 * this.w('fog'); }
  get enemySpeedMul() { return 1 - 0.1 * this.w('snow'); }

  forceWeather(w: Weather) { this.prevWeather = this.weather; this.weather = w; this.wBlend = 0; this.wTimer = 60 + Math.random() * 30; this.onWeather?.(w); }

  update(dt: number, px: number, py: number, pz: number, camX: number, camZ: number, active: boolean) {
    this.time += dt * this.speed;
    const dd = Math.hypot(px - DUNGEON.x, pz - DUNGEON.z);
    const dk = THREE.MathUtils.clamp((DUNGEON.r - dd) / 4, 0, 1);
    this.dungeon += (dk - this.dungeon) * Math.min(1, dt * 3);
    const f = this.dayFrac;
    // interpolasi keyframe
    let a = KEYS[0], b = KEYS[1];
    for (let k = 0; k < KEYS.length - 1; k++) if (f >= KEYS[k].f && f <= KEYS[k + 1].f) { a = KEYS[k]; b = KEYS[k + 1]; break; }
    const t = (f - a.f) / Math.max(0.0001, b.f - a.f);
    const s = t * t * (3 - 2 * t);
    this.night = a.night + (b.night - a.night) * s;
    const ph: Phase = f < 0.5 ? 'day' : f < 0.62 ? 'dusk' : f < 0.9 ? 'night' : 'dawn';
    if (ph !== this.phase) { this.phase = ph; this.onPhase?.(ph); }
    // cuaca
    if (active) {
      this.wTimer -= dt;
      if (this.wTimer <= 0) {
        const tot = W_WEIGHTS.reduce((x, y) => x + y[1], 0);
        let r = Math.random() * tot, nw: Weather = 'clear';
        for (const [n, wgt] of W_WEIGHTS) { r -= wgt; if (r <= 0) { nw = n; break; } }
        if (nw === this.weather) nw = 'clear';
        this.forceWeather(nw);
      }
    }
    this.wBlend = Math.min(1, this.wBlend + dt / 5);
    const rain = this.w('rain'), fog = this.w('fog'), snow = this.w('snow'), windy = this.w('windy');
    const dark = (1 - rain * 0.22 - fog * 0.08) * (1 - this.dungeon * 0.5);
    G.uLightColor.value.setRGB(a.light[0] + (b.light[0] - a.light[0]) * s, a.light[1] + (b.light[1] - a.light[1]) * s, a.light[2] + (b.light[2] - a.light[2]) * s).multiplyScalar(dark);
    G.uAmbient.value.setRGB(a.amb[0] + (b.amb[0] - a.amb[0]) * s, a.amb[1] + (b.amb[1] - a.amb[1]) * s, a.amb[2] + (b.amb[2] - a.amb[2]) * s).multiplyScalar(dark + 0.05 * snow);
    // kilat
    if (rain > 0.6 && active) {
      this.thunderT -= dt;
      if (this.thunderT <= 0) { this.thunderT = 6 + Math.random() * 8; this.flash = 1; setTimeout(() => this.onThunder?.(), 400); }
    }
    if (this.flash > 0) { const fl = this.flash * (this.reduceFlash ? 0.15 : 0.55); G.uAmbient.value.addScalar(fl); this.flash = Math.max(0, this.flash - dt * 7); }
    this.ca.set(a.sky); this.cb.set(b.sky); this.sky.copy(this.ca).lerp(this.cb, s);
    this.sky.lerp(this.ca.set('#8f98a8').multiplyScalar(0.5 + 0.5 * (1 - this.night)), rain * 0.5);
    this.sky.lerp(this.ca.set('#d8dde4').multiplyScalar(0.4 + 0.6 * (1 - this.night)), fog * 0.6 + snow * 0.3);
    this.sky.lerp(this.ca.set('#3b3350'), this.dungeon * 0.75);
    G.uFogColor.value.copy(this.sky);
    this.ca.set(a.tint); this.cb.set(b.tint); G.uShadowTint.value.copy(this.ca).lerp(this.cb, s);
    G.uNight.value = Math.max(this.night, this.dungeon * 0.85);
    G.uSnow.value = snow;
    G.uFogNear.value = 48 - fog * 36 - rain * 12 - snow * 14;
    G.uFogFar.value = 135 - fog * 80 - rain * 30 - snow * 35;
    // arah cahaya: matahari bergerak, bulan di malam hari
    const ang = f * Math.PI * 2;
    G.uLightDir.value.set(0.45 + Math.sin(ang) * 0.35, 0.85, 0.35 + Math.cos(ang) * 0.25).normalize();
    this.world.fallRate = 1 * (1 - rain * 0.7) * (1 - snow) + windy * 2;
    this.world.wind = Math.min(1.5, 0.2 + windy * 0.8 + rain * 0.2 + this.windBoost);
    // lampu titik: lentera pemain + lampu desa terdekat
    const pl = G.uPL.value, plc = G.uPLC.value;
    for (let k = 0; k < 8; k++) pl[k].w = 0;
    const n = Math.max(this.night, this.dungeon);
    if (n > 0.05) {
      pl[0].set(px, py + 1.4, pz, 8.5 * Math.min(1, n * 1.4)); plc[0].setRGB(1.0, 0.72, 0.38).multiplyScalar(0.7 * n);
      const lamps = this.world.lamps;
      for (let k = 0; k < lamps.length; k++) { const L = lamps[k]; this.lampDist[k].i = k; this.lampDist[k].d = (L.x - camX) ** 2 + (L.z - camZ) ** 2; }
      const fi = lamps.length; this.lampDist[fi].i = -1; this.lampDist[fi].d = (this.world.forge.x - camX) ** 2 + (this.world.forge.z - camZ) ** 2;
      this.lampDist.sort((x, y) => x.d - y.d);
      for (let k = 1; k < this.maxLights; k++) {
        const e = this.lampDist[k - 1]; if (!e) break;
        const L = e.i < 0 ? this.world.forge : lamps[e.i];
        pl[k].set(L.x, L.y, L.z, e.i < 0 ? 7 : 9);
        if (e.i < 0) plc[k].setRGB(1.0, 0.45, 0.15).multiplyScalar(n); else { const tn = this.world.lampTint[e.i]; if (tn) plc[k].copy(tn).multiplyScalar(0.8 * n); else plc[k].setRGB(1.0, 0.78, 0.42).multiplyScalar(0.55 * n); }
      }
    }
    // partikel hujan & salju di sekitar kamera
    this.updateParticles(dt, camX, camZ, rain, snow);
  }

  private updateParticles(dt: number, cx: number, cz: number, rain: number, snow: number) {
    const rN = Math.floor(this.rain.instanceMatrix.count * rain);
    this.rain.count = rN;
    const re = this.rain.instanceMatrix.array as Float32Array;
    for (let i = 0; i < rN; i++) {
      const o = i * 3;
      this.rp[o + 1] -= 28 * dt;
      if (this.rp[o + 1] < 0) { this.rp[o + 1] = 14 + Math.random() * 4; this.rp[o] = (Math.random() * 2 - 1) * 25; this.rp[o + 2] = (Math.random() * 2 - 1) * 25; }
      const m = i * 16;
      re[m] = 1; re[m + 1] = 0; re[m + 2] = 0; re[m + 3] = 0; re[m + 4] = 0.12; re[m + 5] = 1; re[m + 6] = 0; re[m + 7] = 0; re[m + 8] = 0; re[m + 9] = 0; re[m + 10] = 1; re[m + 11] = 0;
      re[m + 12] = cx + this.rp[o]; re[m + 13] = this.rp[o + 1]; re[m + 14] = cz + this.rp[o + 2]; re[m + 15] = 1;
    }
    this.rain.instanceMatrix.needsUpdate = true;
    const sN = Math.floor(this.snow.instanceMatrix.count * snow);
    this.snow.count = sN;
    const se = this.snow.instanceMatrix.array as Float32Array;
    for (let i = 0; i < sN; i++) {
      const o = i * 4;
      this.sp[o + 1] -= 2.4 * dt; this.sp[o + 3] += dt;
      if (this.sp[o + 1] < 0) { this.sp[o + 1] = 12 + Math.random() * 3; this.sp[o] = (Math.random() * 2 - 1) * 25; this.sp[o + 2] = (Math.random() * 2 - 1) * 25; }
      const m = i * 16;
      se[m] = 1; se[m + 1] = 0; se[m + 2] = 0; se[m + 3] = 0; se[m + 4] = 0; se[m + 5] = 1; se[m + 6] = 0; se[m + 7] = 0; se[m + 8] = 0; se[m + 9] = 0; se[m + 10] = 1; se[m + 11] = 0;
      se[m + 12] = cx + this.sp[o] + Math.sin(this.sp[o + 3] * 1.3) * 0.6; se[m + 13] = this.sp[o + 1]; se[m + 14] = cz + this.sp[o + 2] + Math.cos(this.sp[o + 3]) * 0.6; se[m + 15] = 1;
    }
    this.snow.instanceMatrix.needsUpdate = true;
  }
}
