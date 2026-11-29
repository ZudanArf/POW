// Sistem wave ala Survive a Million Monkeys (PRD v0.5 E2–E3).
export const WAVE = {
  quota: (n: number) => Math.round(14 + 7 * n + 0.5 * n * n),
  spawnDur: (n: number) => Math.min(50, 18 + 1.4 * n),
  hpMul: (n: number) => Math.pow(1 + 0.11 * (n - 1), 1.35),
  dmgMul: (n: number) => Math.pow(1 + 0.08 * (n - 1), 1.1),
  spdMul: (n: number) => Math.min(1.2, 1 + 0.01 * (n - 1)),
  elite: (n: number) => Math.min(0.12, 0.02 + 0.003 * n),
  isBoss: (n: number) => n % 5 === 0,
  clearYarn: (n: number) => 10 + 3 * n,
  breakLen: 10, breakAuto: 2, callFrac: 0.25, earlyBonus: 1.15, rushAt: 8, safety: 90,
};

export interface WaveHost {
  /** munculkan 1 musuh untuk wave n; true bila berhasil */
  spawn(n: number): boolean;
  spawnBoss(n: number): void;
  canSpawn(): boolean;
  waveStart(n: number, boss: boolean): void;
  waveClear(n: number, early: boolean): void;
}

/** pengali laju spawn saat auto-skip menyala */
export const AUTO_SPAWN = 3.5;

interface Active { n: number; quota: number; spawned: number; acc: number; rate: number; t: number; boss: boolean; bossDone: boolean; early: boolean; left: number; bossSpawned: boolean; forced?: boolean }

export class Waves {
  active: Active[] = [];
  highest = 0;
  breakT = 0;
  /** v0.8: selalu OFF di awal run; pemain menyalakannya sendiri */
  autoSkip = false;
  /** sisa musuh wave (semua wave aktif) */
  remaining = 0;
  /** true bila semua kuota sudah keluar & sisa ≤ 8 → musuh sisa diburu + panah penunjuk */
  rush = false;
  private countT = 0;
  private counts = new Map<number, number>();

  reset() { this.active = []; this.highest = 0; this.breakT = 3; this.remaining = 0; this.rush = false; this.counts.clear(); }

  get top(): Active | undefined { return this.active[this.active.length - 1]; }
  get inBreak() { return this.active.length === 0; }
  get stacked() { return this.active.length > 1; }

  /** boleh memanggil wave berikut lebih cepat? (PRD E3) */
  canCall(): boolean {
    const a = this.top;
    if (!a) return true;
    if (a.boss || this.active.some((w) => w.boss && !w.bossDone)) return false;
    return a.spawned >= a.quota && a.left <= Math.ceil(a.quota * WAVE.callFrac);
  }

  start(host: WaveHost, early = false) {
    const n = ++this.highest;
    const boss = WAVE.isBoss(n);
    const quota = Math.round(WAVE.quota(n) * (boss ? 0.4 : 1));
    this.active.push({ n, quota, spawned: 0, acc: 0, rate: quota / WAVE.spawnDur(n), t: 0, boss, bossDone: !boss, early, left: quota + (boss ? 1 : 0), bossSpawned: false });
    host.waveStart(n, boss);
  }

  /** dipanggil saat boss wave n kalah */
  bossKilled(n: number) { const a = this.active.find((w) => w.n === n); if (a) a.bossDone = true; }

  /**
   * @param tags waveTag per musuh (0 = bukan musuh wave), @param alive status hidup, @param count jumlah slot
   */
  update(dt: number, host: WaveHost, tags: Uint16Array, alive: Uint8Array, count: number) {
    // hitung sisa per wave (4×/detik cukup)
    this.countT -= dt;
    if (this.countT <= 0) {
      this.countT = 0.25;
      this.counts.clear();
      for (let i = 0; i < count; i++) if (alive[i] && tags[i]) this.counts.set(tags[i], (this.counts.get(tags[i]) || 0) + 1);
      let rem = 0, allOut = true;
      for (const a of this.active) {
        a.left = (this.counts.get(a.n) || 0) + (a.quota - a.spawned);
        rem += a.left;
        if (a.spawned < a.quota) allOut = false;
      }
      this.remaining = rem;
      this.rush = this.active.length > 0 && allOut && rem > 0 && rem <= WAVE.rushAt;
      // wave beres
      for (let k = this.active.length - 1; k >= 0; k--) {
        const a = this.active[k];
        if (a.spawned >= a.quota && a.bossDone && (this.counts.get(a.n) || 0) === 0 && a.t > 1) {
          this.active.splice(k, 1);
          host.waveClear(a.n, a.early);
          if (!this.active.length) this.breakT = this.autoSkip ? WAVE.breakAuto : WAVE.breakLen;
        }
      }
    }
    // spawn
    for (const a of this.active) {
      a.t += dt;
      if (a.boss && a.t >= 2.5 && !a.bossSpawned) { a.bossSpawned = true; host.spawnBoss(a.n); }
      if (a.spawned >= a.quota) continue;
      a.acc += a.rate * dt * (this.autoSkip ? AUTO_SPAWN : 1); // v0.8: AUTO ON → musuh keluar 3,5× lebih cepat
      while (a.acc >= 1 && a.spawned < a.quota) {
        if (!host.canSpawn()) { a.acc = Math.min(a.acc, 2); break; }
        a.acc -= 1;
        if (host.spawn(a.n)) a.spawned++;
        else break;
      }
    }
    // jeda antar-wave / auto-skip / pengaman
    if (!this.active.length) {
      this.breakT -= dt;
      if (this.breakT <= 0) this.start(host);
    } else {
      const a = this.top!;
      if (this.autoSkip && this.canCall() && a.t > 3) this.start(host, true);
      else if (a.bossDone && a.spawned >= a.quota && a.t > WAVE.spawnDur(a.n) + WAVE.safety && !a.forced) { a.forced = true; this.start(host); }
    }
  }

  /** tombol "Mulai sekarang" (jeda) atau "Panggil wave" (bertumpuk) */
  callNext(host: WaveHost): boolean {
    if (this.inBreak) { this.breakT = 0; this.start(host); return true; }
    if (!this.canCall()) return false;
    this.start(host, true);
    return true;
  }
}
