import * as THREE from 'three';
import { G, setPointLightCount } from './toon';
import { World } from './world';
import { CatRig, StartWeapon } from './cat';
import { Enemies, EnemyShots, ET, DEFS, isBoss } from './enemies';
import { regionAt } from './biomes';
import { FX, CK } from './fx';
import { setRibbonCamera, flushRibbons } from './ribbons';
import { DEVICE } from './device';
import { Pickups, PK } from './pickups';
import { Projectiles, Weapon, makeWeapon, WEAPONS, RELICS, Stats, baseStats, Ctx, strike, VAMP, TIER_COST } from './weapons';
import { Chests } from './chests';
import { Disasters, DisasterKind, DisasterHost } from './disasters';
import { inDungeon, DUNGEON, isPath } from './world';
import { Environment, Phase, Weather } from './env';
import { Music } from './music';
import { Leaderboard, Entry, calcScore } from './leaderboard';
import { Input } from './input';
import { Audio } from './audio';
import { UI } from './ui';
import { QualitySettings, AdaptiveResolution, Tier, getSettings, saveTier } from './quality';
import { t } from './i18n';
import { Wardrobe, GOLD, trailColor } from './wardrobe';
import { Waves, WAVE, WaveHost } from './waves';
import { BIOMES, REGION_CENTER } from './biomes';

export const CAT = { hp: 120, speed: 7.2, armor: 1, dodge: 0.08, pounceCd: 8 };
export const RAR_M = [1, 1.3, 1.6, 2, 2.5];
const RAR_W = [60, 25, 10, 4, 1];
const BOSS_EVERY = 180;

export interface Card { kind: 'weapon' | 'relic' | 'food' | 'evo'; id: string; rarity: number; isNew: boolean; lv: number }
export type State = 'title' | 'weapon' | 'wardrobe' | 'shop' | 'play' | 'levelup' | 'chest' | 'paused' | 'panel' | 'dying' | 'gameover';

export interface Settings { music: number; sfx: number; shake: number; flash: boolean; nums: boolean; autoSkip?: boolean; cursorLock?: boolean }

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  world!: World;
  enemies!: Enemies;
  shots!: EnemyShots;
  fx!: FX;
  pickups!: Pickups;
  proj!: Projectiles;
  chests!: Chests;
  disasters!: Disasters;
  private dHost!: DisasterHost;
  dungeonChestT = 20;
  env!: Environment;
  input: Input;
  audio = new Audio();
  music = new Music();
  board = new Leaderboard();
  ui!: UI;
  q: QualitySettings;
  adapt: AdaptiveResolution;
  cat!: CatRig;
  blob!: THREE.Mesh;
  settings: Settings = { music: 0.35, sfx: 0.5, shake: 1, flash: false, nums: true };

  state: State = 'title';
  startWeapon: StartWeapon = 'staff';
  playerName = (() => { try { return localStorage.getItem('pow.name') || ''; } catch { return ''; } })();
  setPlayerName(n: string) { this.playerName = n; try { localStorage.setItem('pow.name', n); } catch { /* */ } }
  // pemain
  p = new THREE.Vector3(0, 0, 6);
  private pPrev = new THREE.Vector3(0, 0, 6);
  /** posisi kucing yang digambar (interpolasi antar langkah sim) */
  rp = new THREE.Vector3(0, 0, 6);
  private prevYaw = 0; turnRate = 0;
  vy = 0; air = false; faceX = 0; faceZ = 1; moveSpeed01 = 0;
  hp = CAT.hp; maxHp = CAT.hp; invuln = 0; dashT = 0; dashCd = 0; dashX = 0; dashZ = 0;
  pounceCd = 0; slamPending = false; pvx = 0; pvz = 0; 
  stats: Stats = baseStats();
  weapons: Weapon[] = [];
  relics: Record<string, number> = {};
  banished = new Set<string>();
  maxWeapons = 4; maxRelics = 5;
  level = 1; xp = 0; xpNext = 11; pendingLevels = 0; rerolls = 2; banishes = 1;
  time = 0; kills = 0; bossN = 0; nextBossT = BOSS_EVERY; bossWarned = false; bossesKilled = 0; bossPts = 0; curLoop = 1;
  spawnAcc = 0; crateT = 0; chestT = 0; hitstop = 0; panelT = 0; slowT = 0;
  chestPicks = 0; chestKind = 0;
  camYaw = 0; camDist = 11.5; camPitch = 0.52;
  dyingT = 0; lastEntry: Entry | null = null; lastRankIdx = -1; prevBest = 0;
  private camTarget = new THREE.Vector3();
  private camFocus = new THREE.Vector3();
  private camZoom = 1;
  private afters: THREE.Mesh[] = []; private afterHead = 0; private afterT = 0;
  private trailT = 0; private sparkT = 0;
  wardrobe = new Wardrobe();
  goldRun = 0; lastGold = 0; disasterOn = false;
  // ---- PRD v0.5: wave, benang, toko ----
  waves = new Waves();
  yarn = 0; yarnTotal = 0;
  shopBuys = { milk: 0, stitch: 0 };
  private wavesCleared = 0; private nextDisWave = 6; private seenType = new Set<number>();
  private vampBank = 0; private vampFxT = 0;
  private strugT = 3; private strugPos = new Map<number, [number, number]>();
  get wave() { return Math.max(1, this.waves.highest); }
  private waveHost!: WaveHost;
  get trailColor() { return trailColor(this.wardrobe.outfit.trail); }
  dashFull = 0;
  private killsFrame = 0;
  private hudT = 0;
  private lastFrame = performance.now();
  private acc = 0;
  private menuT = 0;
  private wantLock = false;
  /** run memakai parameter uji URL → hanya disimpan lokal */
  debugRun = false;
  private ctx!: Ctx;
  private events: { t: number; done: boolean; fn: () => void }[] = [];
  private afterPanel: (() => void) | null = null;
  private queuedPanel: [string, string, string] | null = null;
  private forcedDis: DisasterKind | null = null;
  private v3 = new THREE.Vector3();
  god = false;
  frameMs = 16;
  simMs = 0;

  constructor(public canvas: HTMLCanvasElement, tier: Tier) {
    this.q = getSettings(tier);
    // jumlah lampu titik harus ditentukan sebelum material toon pertama dibuat
    const plq = new URLSearchParams(location.search).get('pl');
    setPointLightCount(plq ? parseInt(plq) : tier === 'tinggi' ? 8 : tier === 'sedang' ? 5 : 2);
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.antialias, powerPreference: 'high-performance', stencil: true, alpha: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.adapt = new AdaptiveResolution(this.q.maxPixelRatio, this.q.tier === 'rendah' ? 0.6 : 0.5, this.q.tier === 'rendah' ? 0.7 : 0.85);
    this.renderer.setPixelRatio(this.adapt.ratio);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.3, 150); // kabut sudah penuh di 135 m
    setRibbonCamera(this.camera);
    this.scene.background = G.uFogColor.value;
    this.input = new Input(canvas);
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('pow.settings') || '{}')); } catch { /* */ }
    this.audio.volume = this.settings.sfx; this.music.volume = this.settings.music;
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === 'play' && this.wantLock && !this.input.touch) this.pause();
    });
  }

  saveSettings() {
    try { localStorage.setItem('pow.settings', JSON.stringify(this.settings)); } catch { /* */ }
    this.audio.setVolume(this.settings.sfx); this.music.setVolume(this.settings.music);
    this.fx.reduceFlash = this.settings.flash; this.env.reduceFlash = this.settings.flash;
    this.fx.showNumbers = this.settings.nums; this.fx.shakeScale = this.settings.shake;
  }

  unlockAudio() {
    this.audio.unlock();
    if (this.audio.ctx) this.music.attach(this.audio.ctx, this.audio.ctx.destination);
  }

  async build(progress: (p: number, label: string) => void) {
    const tick = () => new Promise((r) => setTimeout(r, 0));
    progress(42, t('ui.loading')); await tick();
    this.world = new World(this.q);
    this.scene.add(this.world.group);
    progress(56, t('ui.loading')); await tick();
    const layer = document.createElement('div'); layer.className = 'layer';
    document.getElementById('ui')!.appendChild(layer);
    this.fx = new FX(this.scene, this.camera, layer, this.q.particles);
    this.enemies = new Enemies(this.q.maxEnemies, this.world, {
      onKill: (i, ty, x, z, elite) => this.onKill(i, ty, x, z, elite),
      onHurtPlayer: (d, fx, fz) => this.hurt(d, fx, fz),
      onExplode: (x, z, r) => { this.fx.ring(x, z, r, 0.35, '#ff8a3d'); this.fx.burst(x, 0.6, z, 16, '#ffb547', 9); this.fx.pop(x, 1.4, z, 'BOOM!', 1.2, '#ff8a3d'); this.fx.shake(0.18); this.audio.play('boom'); if (Math.hypot(x - this.p.x, z - this.p.z) < r + 0.4 && this.p.y < 1.2) this.hurt(22 * this.enemies.dmgMul, x, z); },
      onTelegraph: (k, x, z, r, tt, dx, dz) => this.fx.telegraph(k, x, z, r, tt, dx, dz),
      onSlam: (x, z, r, dmg) => {
        this.fx.ring(x, z, r * 1.2, 0.45, '#ffd23f', { thick: 0.25 }); this.fx.burst(x, 0.5, z, r > 4 ? 26 : 8, '#c9b48a', 10, 1.3);
        this.fx.smoke(x, z, r, r > 4 ? 14 : r > 2.5 ? 8 : 3);
        if (r > 4) { this.fx.pop(x, 3, z, 'KRAAK!', 1.6, '#ffd23f'); this.fx.shake(0.5); } else this.fx.shake(0.12);
        this.audio.play('slam');
        if (Math.hypot(x - this.p.x, z - this.p.z) < r && this.p.y < 0.8) this.hurt(dmg, x, z);
      },
      onShoot: (k, x, y, z, vx, vz, dmg) => { this.shots.spawn(k, x, y, z, vx, vz, dmg); const l = Math.hypot(vx, vz) || 1; this.fx.comic(k === 0 ? CK.Lines : CK.Burst, x + vx / l * 0.5, y, z + vz / l * 0.5, k === 0 ? 1 : 0.9, 0.16, false, 0, 0, 0, k === 0 ? undefined : k === 1 ? '#ff8a3d' : '#c77dff'); },
      onBossIntroEnd: (ty, x, z) => {
        this.fx.shake(0.7); this.fx.ring(x, z, 9, 0.6, '#e2231a', { thick: 0.3 }); this.fx.burst(x, 1, z, 30, '#ffffff', 12, 1.4);
        this.fx.pop(x, 5, z, ty === ET.B1 ? 'AUUUU!' : ty === ET.B3 ? 'GRAAAH!' : 'HAHAHA!', 1.8, '#e2231a');
        this.audio.play('roar'); this.audio.play('slam');
      },
      onBossFx: (name, x, z) => {
        if (name === 'enrage') { this.fx.pop(x, 5, z, 'MURKA!', 1.8, '#e2231a'); this.fx.shake(0.4); this.audio.play('roar'); this.fx.ring(x, z, 6, 0.5, '#e2231a', { thick: 0.3 }); }
        else if (name === 'summon') { this.fx.ring(x, z, 5, 0.6, '#9b5de5', { thick: 0.2 }); this.fx.burst(x, 0.5, z, 14, '#9b5de5', 6); this.audio.play('bones'); }
        else if (name === 'charge') { this.fx.pop(x, 4, z, 'GRRR!', 1.3, '#ff8a3d'); this.audio.play('bark'); }
        else if (name === 'fire') { this.audio.play('boom'); this.fx.burst(x, 1.5, z, 10, '#ff7a1a', 8); }
        else if (name === 'cast') this.audio.play('cast');
        else if (name === 'poof') { this.fx.burst(x, 1.4, z, 18, '#b07cff', 7, 1.4); this.fx.ring(x, z, 2.5, 0.35, '#b07cff'); this.fx.smoke(x, z, 1.6, 6, '#d9c2ff'); this.audio.play('whoosh'); }
        else if (name === 'jump') { this.fx.smoke(x, z, 2, 6); this.fx.pop(x, 3.5, z, 'HUP!', 1.1, '#ffffff'); this.audio.play('whoosh'); }
        else if (name === 'dying') { this.fx.comic(Math.random() < 0.5 ? CK.Impact : CK.Burst, x, 1.5 + Math.random() * 3, z, 1.4 + Math.random(), 0.25, true, 0, 0, 0, Math.random() < 0.5 ? '#ffd23f' : '#ff8a3d'); this.fx.smoke(x, z, 0.8, 1); this.audio.play('crack'); this.fx.shake(0.12); }
        else if (name === 'explode') this.bossExplode(x, z);
        else if (name === 'aim') { this.fx.pop(x, 1.7, z, '!', 0.8, '#ffd23f'); }
        else if (name === 'lunge') { this.fx.smoke(x, z, 0.5, 2, '#eef6ff'); if (Math.random() < 0.3) this.audio.play('bark'); }
        else if (name === 'stomp') { this.fx.smoke(x, z, 1.1, 2, '#c9b79a'); if (Math.hypot(x - this.p.x, z - this.p.z) < 8) { this.fx.shake(0.05); this.audio.play('slam'); } }
        else if (name === 'boo') { this.fx.smoke(x, z, 1, 4, '#dfe3ff'); }
        else if (name === 'boo2') { this.fx.smoke(x, z, 1, 5, '#dfe3ff'); this.fx.pop(x, 2, z, 'BOO!', 1.1, '#9fa8ff'); this.audio.play('boo'); }
        else if (name === 'dust') this.fx.comic(CK.Smoke, x + (Math.random() - 0.5), 0.6, z + (Math.random() - 0.5), 1.4 + Math.random() * 0.6, 0.5, true, 0, 1.5, 0);
      },
      onBowl: (x, z) => { if (Math.random() < 0.25) this.fx.pop(x, 1.2, z, 'STRIKE!', 0.8, '#3fc1d6'); },
      onWallHit: (x, z) => { if (Math.random() < 0.3) this.fx.pop(x, 1.4, z, 'KRAK!', 0.9, '#ffffff'); this.fx.burst(x, 1, z, 4, '#ffffff', 4); if (Math.random() < 0.5) this.fx.smoke(x, z, 0.6, 2); },
    }, this.q.enemyOutline, this.scene);
    this.shots = new EnemyShots(this.scene, this.q.tier === 'rendah');
    this.pickups = new Pickups(this.scene);
    this.proj = new Projectiles(this.scene, this.enemies.max);
    this.chests = new Chests(this.scene);
    this.disasters = new Disasters(this.scene, this.enemies.max);
    const self = this;
    this.waveHost = this.makeWaveHost();
    this.dHost = {
      get time() { return self.time; }, get px() { return self.p.x; }, get py() { return self.p.y; }, get pz() { return self.p.z; },
      get dashing() { return self.dashT > 0 || self.invuln > 0.6; },
      enemies: this.enemies, fx: this.fx,
      hurt: (d, x, z) => this.hurt(d, x, z),
      push: (dx, dz) => { const tmp = { x: 0, z: 0 }; this.world.resolve(this.p.x + dx, this.p.z + dz, 0.5, this.p.y, tmp); this.p.x = tmp.x; this.p.z = tmp.z; },
      sfx: (n) => this.audio.play(n),
      warn: (k) => { this.disasterOn = true; this.updateMusic(); this.ui.banner(t('dis.' + k + '.warn')); this.ui.eventBadge(k, true); this.fx.shake(0.15); },
      started: (k) => { this.ui.toast(t('dis.' + k + '.tip')); this.ui.eventBadge(k, false); },
      ended: (k) => { this.disasters.nextT = 1e12; this.disasterOn = false; this.updateMusic(); this.ui.eventBadge(null, false); this.onDisasterEnd(k); },
      setWind: (b) => { this.env.windBoost = b; },
      canStart: () => this.enemies.bossIndex < 0 && this.enemies.bossIntro <= 0 && this.state === 'play',
    };
    this.env = new Environment(this.scene, this.world, this.q);
    this.env.onPhase = (ph) => this.onPhase(ph);
    this.env.onWeather = (w) => this.onWeather(w);
    this.env.onThunder = () => { if (this.state === 'play') { this.audio.play('thunder'); this.fx.shake(0.15); } };
    progress(70, t('ui.loading')); await tick();
    this.cat = new CatRig();
    this.cat.setOutfit(this.wardrobe.outfit);
    this.scene.add(this.cat.group);
    const bg = new THREE.CircleGeometry(0.6, 16); bg.rotateX(-Math.PI / 2);
    this.blob = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#2a1830', transparent: true, opacity: 0.35, depthWrite: false }));
    this.blob.renderOrder = 1; this.scene.add(this.blob);
    this.rebuildAfterimages();
    this.ui = new UI(this);
    this.saveSettings();
    this.resize();
    progress(78, t('ui.loading')); await tick();
    // kompilasi shader di depan supaya tidak patah di frame pertama
    for (let ty = 0; ty < 10; ty++) this.enemies.spawn(ty, -8 + ty * 2, 30);
    this.enemies.bossIntro = 0;
    this.enemies.sync();
    this.pickups.dropXp(0, 28, 131); this.pickups.spawn(PK.Food, 1, 28); this.pickups.spawn(PK.Magnet, 2, 28);
    this.pickups.update(0.016, 0, 999, 999, 0, () => {});
    for (let k = 0; k < 6; k++) this.proj.spawn(k, 0, 1, 26, 0, 0, 0, 0.1, 0, 0, 0);
    for (let k = 0; k < 3; k++) this.shots.spawn(k, 0, 1, 26, 0, 0, 0);
    this.chests.spawn(0, -2, 26); this.chests.spawn(1, 0, 26); this.chests.spawn(2, 2, 26);
    const warm: StartWeapon[] = ['spear', 'sword', 'bow', 'staff'];
    const ws = warm.map((w) => makeWeapon(w, this.scene, this.enemies.max));
    ['axe', 'fairy', 'lute', 'thunder', 'arrowrain', 'holy'].forEach((id) => ws.push(makeWeapon(id, this.scene, this.enemies.max)));
    this.proj.update(0, this.makeCtx());
    this.fx.burst(0, 1, 28, 4, '#fff'); this.fx.ring(0, 28, 2, 0.1, '#fff'); this.fx.bolt([0, 1, 28, 1, 1, 28]); this.fx.telegraph('circle', 0, 28, 2, 0.1);
    this.env.update(0.016, 0, 0, 28, 0, 28, false);
    this.disasters.showAll(true);
    this.camera.position.set(0, 8, 40); this.camera.lookAt(0, 0, 28);
    await (this.renderer as any).compileAsync?.(this.scene, this.camera);
    progress(92, t('ui.loading')); await tick();
    flushRibbons();
    this.renderer.render(this.scene, this.camera);
    ws.forEach((w) => w.dispose(this.scene));
    this.disasters.showAll(false);
    this.enemies.reset(); this.enemies.sync(); this.pickups.reset(); this.proj.reset(); this.shots.reset(); this.chests.reset();
    this.shots.update(0, 0, 0, 0, this.world, () => {});
    progress(100, '✓');
    this.enterTitle();
    requestAnimationFrame(this.loop);
  }

  /** 3 bayangan dash berbagi 1 geometri siluet (dibangun ulang saat ganti pakaian) */
  rebuildAfterimages() {
    const geo = this.cat.silhouette();
    if (!this.afters.length) for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#bfe3ff', transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; m.renderOrder = 5; this.scene.add(m); this.afters.push(m);
    } else { const old = this.afters[0].geometry; for (const m of this.afters) m.geometry = geo; old.dispose(); }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 70 : 55; this.camera.updateProjectionMatrix();
    G.uResolution.value.set(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio());
    G.uPixelRatio.value = this.renderer.getPixelRatio();
  }

  /** ganti grafik tanpa memuat ulang: run tetap berjalan (dunia dibangun ulang, status run tidak berubah) */
  private tierBusy = false;
  async setTier(tr: Tier) {
    if (tr === this.q.tier || this.tierBusy) return;
    this.tierBusy = true;
    saveTier(tr);
    this.ui.toast(t('ui.gfxApplying'));
    await new Promise((r) => setTimeout(r, 40));
    Object.assign(this.q, getSettings(tr));
    // resolusi
    this.adapt = new AdaptiveResolution(this.q.maxPixelRatio, this.q.tier === 'rendah' ? 0.6 : 0.5, this.q.tier === 'rendah' ? 0.7 : 0.85);
    this.renderer.setPixelRatio(this.adapt.ratio); this.resize();
    // dunia: bangun ulang dengan detail tier baru, bioma yang sudah terbuka tetap terbuka
    const old = this.world, mask = old.openMask;
    this.scene.remove(old.group);
    old.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose(); });
    this.world = new World(this.q);
    this.world.setOpen(mask);
    this.scene.add(this.world.group);
    this.enemies.world = this.world;
    this.env.setWorld(this.world, this.q);
    this.enemies.outlines.forEach((o, ty) => { if (o) o.visible = this.q.enemyOutline || isBoss(ty); });
    // dorong pemain keluar bila kini berada di dalam prop baru
    const tmp = { x: 0, z: 0 }; this.world.resolve(this.p.x, this.p.z, 0.5, this.p.y, tmp); this.p.x = tmp.x; this.p.z = tmp.z; this.pPrev.copy(this.p);
    try { await (this.renderer as any).compileAsync?.(this.scene, this.camera); } catch { /* lanjut saja */ }
    this.lastFrame = performance.now(); this.acc = 0;
    this.tierBusy = false;
    this.ui.toast(t('ui.gfxApplied'));
  }

  // ---------------- menu ----------------
  private clearRun() {
    this.enemies.reset(); this.pickups.reset(); this.proj.reset(); this.shots.reset(); this.chests.reset(); this.disasters?.reset(); this.env.windBoost = 0;
    for (const w of this.weapons) w.dispose(this.scene);
    this.weapons = [];
    this.canvas.classList.remove('dead');
  }

  enterTitle(silent = false) {
    if (this.goldRun > 0) this.bankGold();
    this.state = 'title';
    this.clearRun();
    this.cat.group.visible = true; this.cat.body.visible = true; this.cat.ghost.visible = false; this.cat.dead = false;
    this.cat.group.scale.setScalar(1.15); this.cat.group.rotation.set(0, 0.35, 0);
    this.cat.group.position.set(0, 0, 9);
    this.cat.setWeapon(this.startWeapon);
    this.env.speed = 6; this.env.forceWeather('clear');
    this.input.releaseLock(); this.wantLock = false;
    this.music.play('menu');
    if (!silent) this.ui.showTitle();
  }

  /** v0.7: pemain wajib memilih kelas sendiri di layar ini */
  weaponPicked = false;
  enterWeaponSelect() {
    this.unlockAudio(); this.weaponPicked = false;
    this.state = 'weapon';
    this.ui.showWeaponSelect();
  }

  enterWardrobe(from: 'title' | 'gameover') {
    this.unlockAudio();
    this.wardFrom = from;
    if (from === 'gameover') this.enterTitle(true);
    this.state = 'wardrobe';
    this.cat.setWeapon(this.startWeapon);
    this.ui.showWardrobe();
  }
  wardFrom: 'title' | 'gameover' = 'title';
  /** coba pakaian tanpa menyimpan (pratinjau di Lemari) */
  tryOutfit(o: typeof this.wardrobe.outfit) { this.cat.setOutfit(o); this.rebuildAfterimages(); this.cat.happy(); }
  leaveWardrobe() { this.cat.setOutfit(this.wardrobe.outfit); this.rebuildAfterimages(); this.enterTitle(); }
  /** gold run disimpan ke dompet (mati / keluar ke menu) */
  private bankGold(extra = 0) {
    this.lastGold = this.goldRun + extra;
    if (this.lastGold > 0) this.wardrobe.addGold(this.lastGold);
    this.goldRun = 0;
  }
  private addRunGold(n: number, x: number, z: number) {
    if (n <= 0) return;
    this.goldRun += n;
    this.fx.pop(x, 2.6, z, `+${n} 🪙`, n >= 10 ? 1.2 : 0.8, '#ffd23f');
  }

  previewWeapon(w: StartWeapon) { this.startWeapon = w; this.cat.setWeapon(w); this.cat.attack(); }

  // ---------------- mulai run ----------------
  startRun(w: StartWeapon = this.startWeapon) {
    this.unlockAudio();
    this.startWeapon = w;
    this.clearRun();
    this.stats = baseStats(); this.stats.armor = CAT.armor;
    this.maxHp = CAT.hp; this.hp = CAT.hp;
    this.weapons = [makeWeapon(w, this.scene, this.enemies.max)];
    this.cat.setWeaponGlow(this.startWeapon, false); this.cat.setWeapon(w); this.cat.dead = false; this.cat.body.visible = true; this.cat.ghost.visible = false; this.cat.group.visible = true; this.cat.group.rotation.set(0, 0, 0);
    this.relics = {}; this.banished.clear(); this.disasterOn = false; this.goldRun = 0;
    this.waves.reset(); this.waves.autoSkip = false; // v0.8: auto-skip selalu mulai OFF this.yarn = 0; this.yarnTotal = 0; this.shopBuys = { milk: 0, stitch: 0 }; this.wavesCleared = 0; this.nextDisWave = 6; this.seenType.clear(); this.swarm = null; this.swarmArrow = null; this.swarmLeft = 0; this.swarmsDone = 0; this.vampBank = 0; this.lastGold = 0; this.eliteChestAt = -99; this.bossDeath = null;
    this.level = 1; this.xp = 0; this.xpNext = this.xpFor(1); this.pendingLevels = 0; this.rerolls = 2; this.banishes = 1;
    this.time = 0; this.kills = 0; this.bossN = 0; this.nextBossT = BOSS_EVERY; this.bossWarned = false; this.bossesKilled = 0; this.bossPts = 0; this.curLoop = 1;
    this.spawnAcc = 0; this.crateT = 0; this.chestT = 0; this.pounceCd = 2; this.dashCd = 0; this.invuln = 1.5; this.slowT = 0; this.afterPanel = null; this.queuedPanel = null;
    this.p.set(0, 0, 6); this.pPrev.copy(this.p); this.rp.copy(this.p); this.vy = 0; this.air = false; this.slamPending = false; this.faceX = 0; this.faceZ = -1;
    this.camTarget.set(0, 1.2, 6);
    this.camYaw = 0;
    this.env.reset(); this.env.speed = 1; this.env.windBoost = 0;
    this.disasters.reset(); this.dungeonChestT = 20;
    this.world.setOpen(0); this.biomeArrow = null;
    const om = parseInt(new URLSearchParams(location.search).get('open') || '0'); if (om) this.world.setOpen(om);
    for (let k = 0; k < Math.min(14, this.world.spots.length); k++) { const s = this.world.spots[k]; this.enemies.spawn(ET.Crate, s.x, s.y); }
    this.events = [];
    this.nextBossT = 1e12;
    const qs = new URLSearchParams(location.search);
    if (qs.get('t')) {
      this.time = parseFloat(qs.get('t')!);
      for (const e of this.events) if (e.t < this.time) e.done = true;

    }
    if (qs.get('weather')) this.env.forceWeather(qs.get('weather') as Weather);
    if (qs.get('night')) this.env.time = 150;
    this.god = qs.has('god');
    // parameter uji membuat run ini tidak dikirim ke papan skor global (mencegah skor curang)
    this.debugRun = ['god', 'wave', 'open', 'vamp', 't', 'dis', 'autopick', 'boss'].some((k) => qs.has(k));
    this.disasters.nextT = 1e12;
    if (qs.get('wave')) this.waves.highest = Math.max(0, (parseInt(qs.get('wave')!) || 1) - 1);
    if (qs.get('dis')) this.disasters.nextT = this.time + 2;
    this.forcedDis = (qs.get('dis') as DisasterKind) || null;
    this.ui.showHud();
    this.state = 'play';
    this.relock();
    this.music.play('day');
    this.ui.banner(t('banner.survive', { n: this.playerName || t('cat.name') }));
    this.audio.play('meow');
  }

  pause() { if (this.state !== 'play') return; this.state = 'paused'; this.input.releaseLock(); this.music.setPaused(true); this.ui.showPause(); }
  resume() { this.state = 'play'; this.ui.hideModal(); this.music.setPaused(false); this.relock(); this.lastFrame = performance.now(); }

  private toPlay() { this.ui.hideModal(); this.state = 'play'; this.input.flush(); this.relock(); this.lastFrame = performance.now(); }
  /** kursor hanya dikunci bila pemain memilihnya lewat ALT */
  private relock() { this.wantLock = !!this.settings.cursorLock; if (this.wantLock) this.input.requestLock(); }
  /** ALT: kunci / lepas kursor (tersimpan) */
  toggleCursor() {
    if (this.input.touch) return;
    const lock = !this.input.locked;
    this.settings.cursorLock = lock; this.saveSettings();
    this.wantLock = lock;
    if (lock) this.input.requestLock(); else this.input.releaseLock();
    this.ui.toast(t(lock ? 'ui.cursorLocked' : 'ui.cursorFree'));
  }

  // ---------------- lingkungan ----------------
  private onPhase(ph: Phase) {
    if (this.state !== 'play' && this.state !== 'panel') return;
    if (ph === 'night') this.ui.banner(t('banner.night'));
    if (ph === 'dawn') this.ui.banner(t('banner.day'));
    this.updateMusic();
  }
  private onWeather(w: Weather) { if (this.state === 'play') this.ui.toast(t('weather.' + w)); }
  updateMusic() {
    if (this.state === 'title' || this.state === 'weapon' || this.state === 'wardrobe' || this.state === 'dying' || this.state === 'gameover') return;
    if (this.enemies.bossIndex >= 0 || this.bossWarned) this.music.play('boss');
    else if (this.disasterOn || (this.swarm && this.swarm.phase > 0)) this.music.play('disaster'); // PRD D9: bos > bencana/luapan > siang/malam
    else this.music.play(this.env.night > 0.5 ? 'night' : 'day');
  }

  // ---------------- boss ----------------
  bossName(type = this.enemies.bossType) { return t('b.' + Math.max(0, type - ET.B0)); }

  private spawnBoss(waveN = 0) {
    const n = this.bossN++;
    const type = ET.B0 + (n % 4);
    const loop = Math.floor(n / 4) + 1;
    this.curLoop = loop;
    const tmp = { x: 0, z: 0 };
    const d = type === ET.B1 ? 11 : 15;
    for (let tries = 0; tries < 24; tries++) {
      const a = Math.random() * Math.PI * 2, dd = d + (tries > 12 ? -4 : 0);
      this.world.resolve(this.p.x + Math.cos(a) * dd, this.p.z + Math.sin(a) * dd, 2, 0, tmp);
      if (!this.world.blocked(tmp.x, tmp.z, 2.5, true)) break;
    }
    // PRD E7: HP dasar −25%, pertumbuhan putaran ×(1 + 0,5(L−1)), +10% per senjata tier ≥ III
    const strong = this.weapons.filter((w) => w.tier >= 3).length;
    this.enemies.bossDmgMul = Math.pow(1.25, loop - 1) * (1 + this.wave / 60);
    this.enemies.spawn(type, tmp.x, tmp.z, false, (1 + 0.5 * (loop - 1)) * (1 + 0.1 * strong), waveN);
    this.nextBossT += BOSS_EVERY;
    this.bossWarned = false;
    this.invuln = Math.max(this.invuln, 2);
    if (loop > 1 && n % 4 === 0) this.ui.banner(t('banner.loop', { n: loop }));
    this.ui.bossCard(this.bossName(type), loop);
    this.music.play('boss');
  }

  private onDisasterEnd(k: DisasterKind) {
    // hadiah selamat dari bencana: peti kayu di dekat pemain
    const tmp = { x: 0, z: 0 };
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      this.world.resolve(this.p.x + Math.cos(a) * 6, this.p.z + Math.sin(a) * 6, 1, 0, tmp);
      if (!this.world.blocked(tmp.x, tmp.z, 1, true)) break;
    }
    this.chests.spawn(k === 'tsunami' ? 1 : 0, tmp.x, tmp.z);
    this.ui.banner(t('dis.end'));
    if (this.state === 'play') this.addRunGold(GOLD.disaster, this.p.x, this.p.z);
  }

  // ---------------- XP & level ----------------
  xpFor(L: number) { return Math.floor(5 + 6 * L + 0.25 * L * L); }

  addXp(v: number) {
    this.xp += v * this.stats.xpMul * (this.env.night > 0.5 ? 1.1 : 1);
    while (this.xp >= this.xpNext) { this.xp -= this.xpNext; this.level++; this.xpNext = this.xpFor(this.level); this.pendingLevels++; }
  }

  openLevelUp() {
    this.state = 'levelup';
    this.input.releaseLock();
    this.audio.play('levelup');
    this.cat.happy();
    this.ui.showLevelUp(this.genCards(3, 0, false));
    this.autopick();
  }
  private autopick() { if (new URLSearchParams(location.search).has('autopick')) setTimeout(() => this.ui.pickIndex(0), 40); }

  private rollRarity(min: number): number {
    const luck = this.stats.luck;
    const w = RAR_W.map((r, k) => (k < min ? 0 : r * Math.pow(1 + luck, k)));
    const sum = w.reduce((a, b) => a + b, 0);
    let x = Math.random() * sum;
    for (let k = 0; k < w.length; k++) { x -= w[k]; if (x <= 0) return k; }
    return min;
  }

  evoCandidates(): Weapon[] { return this.weapons.filter((w) => w.def.relic && w.level >= 8 && !w.evolved && (this.relics[w.def.relic] || 0) > 0); }

  genCards(n: number, minRar: number, withEvo: boolean): Card[] {
    const pool: Card[] = [];
    for (const w of this.weapons) if (w.level < 8 && !this.banished.has(w.def.id)) pool.push({ kind: 'weapon', id: w.def.id, rarity: 0, isNew: false, lv: w.level });
    if (this.weapons.length < this.maxWeapons) for (const d of WEAPONS) if (!d.start && !this.weapons.find((w) => w.def.id === d.id) && !this.banished.has(d.id)) pool.push({ kind: 'weapon', id: d.id, rarity: 0, isNew: true, lv: 0 });
    const owned = Object.keys(this.relics);
    for (const r of RELICS) {
      if (r.epic) continue;
      const lv = this.relics[r.id] || 0;
      if (lv >= (r.max ?? 5) || this.banished.has(r.id)) continue;
      if (!lv && owned.length >= this.maxRelics) continue;
      pool.push({ kind: 'relic', id: r.id, rarity: 0, isNew: !lv, lv });
    }
    for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const pick: Card[] = [];
    if (withEvo) { const e = this.evoCandidates()[0]; if (e) pick.push({ kind: 'evo', id: e.def.id, rarity: 4, isNew: true, lv: 8 }); }
    if (this.hp < this.maxHp * 0.5) pick.push({ kind: 'food', id: 'fish', rarity: 0, isNew: false, lv: 0 });
    for (const c of pool) { if (pick.length >= n) break; pick.push(c); }
    for (const c of pick) if (c.kind !== 'evo' && c.kind !== 'food') c.rarity = this.rollRarity(minRar);
    // PRD v0.5 E6: Spell Vamp hanya lewat kartu EPIK/LEGENDARIS (35%), selalu tampil EPIK
    const vlv = this.relics.vamp || 0;
    if (vlv < 3 && !this.banished.has('vamp') && (vlv > 0 || Object.keys(this.relics).length < this.maxRelics)) {
      const k = pick.findIndex((c) => c.rarity >= 3 && (c.kind === 'weapon' || c.kind === 'relic'));
      if (k >= 0 && (Math.random() < 0.2 || new URLSearchParams(location.search).has('vamp'))) pick[k] = { kind: 'relic', id: 'vamp', rarity: 3, isNew: !vlv, lv: vlv };
    }
    if (!pick.length) pick.push({ kind: 'food', id: 'fish', rarity: 0, isNew: false, lv: 0 });
    return pick.slice(0, Math.max(n, pick.length > n ? n : pick.length));
  }

  applyCard(c: Card) {
    const m = RAR_M[c.rarity];
    if (c.kind === 'weapon') {
      const w = this.weapons.find((x) => x.def.id === c.id);
      if (w) w.level = Math.min(8, w.level + (c.rarity >= 3 ? 2 : 1));
      else this.weapons.push(makeWeapon(c.id, this.scene, this.enemies.max));
    } else if (c.kind === 'relic') {
      const r = RELICS.find((x) => x.id === c.id)!;
      r.apply(this.stats, m);
      this.relics[c.id] = (this.relics[c.id] || 0) + 1;
      if (c.id === 'heart') { this.maxHp = CAT.hp + this.stats.maxHp; this.hp += 15 * m; }
    } else if (c.kind === 'evo') {
      const w = this.weapons.find((x) => x.def.id === c.id); if (w) w.evolved = true;
      this.queuedPanel = [t('ui.evo'), t('evo.' + c.id), '★★★'];
      this.audio.play('ult');
    } else { this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4); this.fx.pop(this.p.x, 2.4, this.p.z, 'NYAM!', 1, '#47d16b'); this.audio.play('heal'); }
    this.audio.play('click');
  }

  chooseCard(c: Card) {
    this.applyCard(c);
    if (this.state === 'chest') {
      this.chestPicks--;
      if (this.chestPicks > 0) { this.ui.showChest(this.genCards(3, this.chestKind === 2 ? 3 : 2, true), this.chestKind, this.chestPicks); this.autopick(); return; }
      return this.afterModal();
    }
    this.pendingLevels--;
    if (this.pendingLevels > 0) { this.ui.showLevelUp(this.genCards(3, 0, false)); this.autopick(); return; }
    this.afterModal();
  }
  private afterModal() {
    this.ui.hideModal();
    if (this.queuedPanel) {
      const [a, b, c] = this.queuedPanel; this.queuedPanel = null;
      this.ui.panel(a, b, c); this.panelT = this.settings.flash ? 0.35 : 0.9; this.state = 'panel'; return;
    }
    this.toPlay();
  }

  reroll() { if (this.rerolls <= 0) return; this.rerolls--; this.ui.showLevelUp(this.genCards(3, 0, false)); }
  banish(c: Card) { if (this.banishes <= 0 || c.kind === 'food' || c.kind === 'evo') return; this.banishes--; this.banished.add(c.id); this.ui.showLevelUp(this.genCards(3, 0, false)); }
  skipCard() {
    if (this.state === 'chest') { this.chestPicks = 0; this.afterModal(); return; }
    this.pendingLevels--;
    this.addXp(30 / Math.max(1, this.stats.xpMul));
    if (this.pendingLevels > 0) { this.ui.showLevelUp(this.genCards(3, 0, false)); return; }
    this.afterModal();
  }

  private openChest(kind: number) {
    this.chestKind = kind;
    this.chestPicks = kind === 2 ? 2 : 1;
    this.state = 'chest';
    this.input.releaseLock();
    this.audio.play('chest');
    const evo = kind >= 1 || Math.random() < 0.5;
    this.ui.showChest(this.genCards(3, kind === 0 ? 2 : 3, evo), kind, this.chestPicks);
    this.autopick();
  }

  // ---------------- combat callbacks ----------------
  private onKill(i: number, ty: number, x: number, z: number, elite: boolean) {
    if (ty === ET.Crate) {
      const r = Math.random();
      if (r < 0.45) this.pickups.spawn(PK.Food, x, z);
      else if (r < 0.55) this.pickups.spawn(PK.Magnet, x, z);
      else this.pickups.dropXp(x, z, 10);
      this.fx.burst(x, 0.6, z, 10, '#9a6234', 6); this.fx.pop(x, 1.3, z, 'KRAK!', 0.9, '#ffffff'); this.audio.play('crack');
      return;
    }
    this.kills++; this.killsFrame++;
    const tag = this.enemies.waveTag[i];
    this.addYarn((isBoss(ty) ? 120 * this.curLoop : Math.max(1, DEFS[ty].xp) * (elite ? 5 : 1)) * (this.waves.stacked ? WAVE.earlyBonus : 1));
    if (isBoss(ty)) {
      // v0.7: hadiah & efek besar keluar saat boss MELEDAK (setelah animasi mati), bukan panel K.O.
      this.bossesKilled++; this.bossPts += this.curLoop;
      this.bossDeath = { ty, tag, loop: this.curLoop };
      this.fx.pop(x, 4.5, z, t('ko.ugh'), 1.6, '#ffffff'); this.audio.play('roar'); this.fx.shake(0.35);
      this.ui.hideBossCard();
      return;
    }
    const xp = DEFS[ty].xp * (elite ? 10 : 1);
    this.pickups.dropXp(x, z, xp);
    if (elite) this.pickups.spawn(PK.Coin, x + 0.6, z, GOLD.elite);
    else if (Math.random() < GOLD.coinChance * (1 + this.stats.luck)) this.pickups.spawn(PK.Coin, x + 0.4, z, 1);
    if (elite && Math.random() < 0.25 && this.time - this.eliteChestAt > 25) { this.eliteChestAt = this.time; this.chests.spawn(1, x, z); this.ui.banner(t('banner.chest')); this.fx.comic(CK.Blink, x, 2.2, z, 2.4, 0.35, true); this.fx.comic(CK.Skull, x, 2.2, z, 1.5, 0.8, true, 0, 1.2, 0); }
    this.fx.splat(x, z, ty === ET.Bulldog ? 1.6 : elite ? 2 : 0.9);
    if (Math.random() < 0.5 || elite) this.fx.comic(CK.Puff, x, 0.8, z, elite ? 2.6 : 1.3, 0.4);
    const col = ty === ET.Dog || ty === ET.Bulldog || ty === ET.DogArcher ? '#c98a4a' : ty === ET.Bomb || ty === ET.Mage ? '#ff8a3d' : ty === ET.Bat ? '#6fbf4a' : ty === ET.Golem ? '#8d8a80' : ty === ET.Ghost || ty === ET.Fox ? '#eef0ff' : '#efe6d2';
    this.fx.burst(x, 0.6, z, ty === ET.Bulldog || elite ? 10 : 4, col, 6, 0.9);
    this.audio.play(ty === ET.Dog || ty === ET.Bulldog || ty === ET.DogArcher || ty === ET.Fox ? (Math.random() < 0.3 ? 'bark' : 'die') : ty === ET.Bat ? 'squeak' : ty === ET.Golem ? 'crack' : ty === ET.Ghost ? 'pop' : Math.random() < 0.4 ? 'bones' : 'die');
    if (this.enemies.swarm[i]) this.swarmLeft = Math.max(0, this.swarmLeft - 1);
  }

  hurt(dmg: number, fx: number, fz: number) {
    if (this.invuln > 0 || this.dashT > 0 || this.god || this.state !== 'play' || this.enemies.bossIntro > 0) return;
    if (Math.random() < CAT.dodge) { this.fx.pop(this.p.x, 2.4, this.p.z, 'MISS!', 0.8, '#ffffff'); this.invuln = 0.25; return; }
    let d = dmg;
    d = Math.max(1, d - this.stats.armor);
    this.hp -= d;
    this.invuln = 0.5;
    this.cat.hurt();
    this.fx.shake(0.28);
    this.ui.hurtFlash();
    this.audio.play('hurt');
    this.fx.number(this.p.x, 2.2, this.p.z, d, false);
    const dx = this.p.x - fx, dz = this.p.z - fz, l = Math.hypot(dx, dz) || 1;
    this.p.x += (dx / l) * 0.5; this.p.z += (dz / l) * 0.5;
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }

  // ---------------- game over (PRD A15) ----------------
  score() { return calcScore(this.kills, this.time, this.bossPts, this.level, this.waves.highest); }

  private die() {
    this.state = 'dying';
    this.cat.dead = true;
    this.dyingT = 0;
    this.input.releaseLock(); this.wantLock = false;
    this.music.slowDown();
    this.audio.play('hurt'); this.audio.play('meow');
    this.fx.pop(this.p.x, 2.6, this.p.z, 'NYAAA!', 1.6, '#e2422d');
    this.fx.shake(0.8);
    this.canvas.classList.add('dead');
    this.ui.dying();
    this.vy = 11; this.pvx = -this.faceX * 4; this.pvz = -this.faceZ * 4;
    this.prevBest = this.board.best();
    const e: Entry = { name: this.playerName || t('cat.name'), score: this.score(), time: Math.floor(this.time), kills: this.kills, level: this.level, loop: this.curLoop, bosses: this.bossesKilled, bossPts: this.bossPts, weapon: this.startWeapon, date: Date.now(), wave: this.waves.highest };
    this.lastEntry = e;
    this.lastRankIdx = this.board.addLocal(e);
    this.bankGold(Math.floor(e.score / GOLD.scoreDiv));
  }

  private updateDying(dt: number) {
    const prev = this.dyingT;
    this.dyingT += dt;
    const k = this.dyingT;
    // PRD D7: 0–0,12 s freeze-frame
    if (k < 0.12) return;
    if (prev < 0.12) this.ui.comicBlink(this.settings.flash);
    const sd = dt * 0.2; // slow-mo dunia
    this.enemies.update(sd, this.p.x, this.p.z, 99);
    this.proj.update(sd, this.makeCtx());
    // 0,35 s: kucing terlempar berputar (mata X X)
    if (k < 1.3) {
      if (k > 0.35) {
        const f = dt * 0.6;
        this.vy -= 26 * f;
        this.p.y = Math.max(0, this.p.y + this.vy * f);
        this.p.x += this.pvx * f; this.p.z += this.pvz * f;
        this.cat.group.rotation.z += dt * 8;
      }
      // 0,8 s: tengkorak komik besar + K.O.!
      if (prev < 0.8 && k >= 0.8) {
        this.fx.comic(CK.Blink, this.p.x, this.p.y + 2.3, this.p.z, 3.6, 0.4, true);
        this.fx.comic(CK.Skull, this.p.x, this.p.y + 2.3, this.p.z, 2.8, 1.1, true, 0, 0.6, 0); // digambar setelah kilau → di depan
        this.fx.pop(this.p.x, this.p.y + 3.4, this.p.z, 'K.O.!', 1.5, '#ffffff');
        this.audio.play('stamp'); this.fx.shake(0.3);
      }
    } else {
      // 1,3 s: jadi hantu bertopi
      if (!this.cat.ghost.visible) {
        this.cat.body.visible = false; this.cat.ghost.visible = true; this.cat.group.rotation.set(0, Math.atan2(this.camera.position.x - this.p.x, this.camera.position.z - this.p.z), 0);
        this.p.y = 0.2; this.fx.comic(CK.Puff, this.p.x, 1, this.p.z, 2.4, 0.5, true); this.fx.pop(this.p.x, 2.6, this.p.z, 'POOF!', 1.2, '#ffffff');
        this.audio.play('ghost');
      }
      this.p.y += dt * 0.9;
    }
    // 1,6 s: panel akhir
    if (k > 1.6 && this.state === 'dying') {
      this.state = 'gameover';
      this.music.jingle('gameover');
      this.ui.showGameOver();
    }
  }


  // ---------------- kemampuan ----------------
  private usePounce() {
    if (this.pounceCd > 0 || this.air) return;
    this.pounceCd = CAT.pounceCd * Math.max(0.5, this.stats.cd);
    let tx = this.p.x + this.faceX * 4, tz = this.p.z + this.faceZ * 4;
    const j = this.enemies.nearest(this.p.x, this.p.z, 9);
    if (j >= 0) { tx = this.enemies.px[j]; tz = this.enemies.pz[j]; }
    let dx = tx - this.p.x, dz = tz - this.p.z; const d = Math.hypot(dx, dz) || 1;
    const dist = Math.min(6, d); dx /= d; dz /= d;
    const T = 0.55;
    this.pvx = (dx * dist) / T; this.pvz = (dz * dist) / T;
    this.faceX = dx; this.faceZ = dz;
    this.vy = 9.5; this.air = true; this.slamPending = true;
    this.audio.play('meow'); this.audio.play('jump');
  }



  private makeCtx(): Ctx {
    if (!this.ctx) {
      this.ctx = {
        t: 0, px: 0, pz: 0, py: 0, faceX: 0, faceZ: -1, stats: this.stats, dmgBonus: 0, elemMul: 1, projSpeedMul: 1,
        enemies: this.enemies, fx: this.fx, proj: this.proj,
        onDamage: (i, dmg, crit) => {
          const ex = this.enemies.px[i], ey = 0.9 + this.enemies.py[i], ez = this.enemies.pz[i];
          if (crit || dmg >= 15 || this.enemies.aliveCount < 60) this.fx.number(ex, ey + 0.5, ez, dmg, crit);
          // efek komik: bintang kecil tiap kena, ledakan + garis aksi saat crit, dampak merah ke boss
          if (isBoss(this.enemies.type[i])) { if (Math.random() < 0.35) this.fx.comic(CK.Impact, ex + (Math.random() - 0.5) * 2, ey + 1 + Math.random() * 2, ez, 2.2, 0.28); }
          else if (crit) { this.fx.comic(CK.Burst, ex, ey, ez, 1.8, 0.4); if (Math.random() < 0.5) this.fx.comic(CK.Lines, ex, ey, ez, 2.6, 0.25); }
          else if (Math.random() < 0.45) this.fx.comic(Math.random() < 0.7 ? CK.BurstW : CK.Star, ex, ey, ez, 1.0, 0.3);
          if (crit && this.hitstop <= 0 && Math.random() < 0.15) this.hitstop = 0.04;
          if (crit && Math.random() < 0.08) this.fx.pop(this.enemies.px[i], 1.6, this.enemies.pz[i]);
          if (this.stats.vampLv > 0) this.vampBank += dmg * VAMP[this.stats.vampLv].pct;
          this.audio.play('hit');
        },
        sfx: (n) => this.audio.play(n),
        onSwing: () => this.cat.attack(),
      };
    }
    const c = this.ctx;
    c.t = this.time; c.px = this.p.x; c.pz = this.p.z; c.py = this.p.y; c.faceX = this.faceX; c.faceZ = this.faceZ; c.stats = this.stats;
    c.dmgBonus = 0;
    c.elemMul = this.env.elemDmgMul; c.projSpeedMul = this.env.projSpeedMul;
    return c;
  }

  /** Jejak kucing (PRD D6): debu kaki, bintang sihir, bayangan dash */
  private trailFx(dt: number, R: THREE.Vector3) {
    for (const a of this.afters) if (a.visible) { const m = a.material as THREE.MeshBasicMaterial; m.opacity -= dt * 2.2; if (m.opacity <= 0) a.visible = false; }
    if (this.state !== 'play') return;
    this.trailT -= dt; this.sparkT -= dt; this.afterT -= dt;
    const sp = this.moveSpeed01;
    if (sp > 0.3 && !this.air && this.trailT <= 0) {
      this.trailT = 0.16;
      const onPath = isPath(R.x, R.z);
      this.fx.comic(CK.Dust, R.x - this.faceX * 0.45 + (Math.random() - 0.5) * 0.3, 0.22, R.z - this.faceZ * 0.45 + (Math.random() - 0.5) * 0.3, 0.45 + 0.3 * sp, 0.45, true, -this.faceX * 0.7, 0.7, -this.faceZ * 0.7, onPath ? '#ffffff' : '#e6f0cc');
    }
    if (sp > 0.3 && this.sparkT <= 0) {
      this.sparkT = 0.25;
      const rx = this.faceZ, rz = -this.faceX; // kanan kucing
      const tr = this.wardrobe.outfit.trail;
      this.fx.comic(tr === 'trail.bubble' ? CK.Ring : tr === 'trail.sakura' ? CK.Puff : CK.Star, R.x + rx * 0.55 + this.faceX * 0.2, R.y + 1.55, R.z + rz * 0.55 + this.faceZ * 0.2, tr === 'trail.bubble' ? 0.32 : 0.42, 0.55, true, -this.faceX * 0.8, 0.9, -this.faceZ * 0.8, this.trailColor);
    }
    if (this.dashT > 0 && this.afterT <= 0 && this.afters.length) {
      this.afterT = 0.045;
      const a = this.afters[this.afterHead]; this.afterHead = (this.afterHead + 1) % this.afters.length;
      a.position.copy(R); a.rotation.y = this.cat.group.rotation.y; a.scale.copy(this.cat.group.scale);
      (a.material as THREE.MeshBasicMaterial).color.set(this.wardrobe.outfit.trail === 'trail.leaf' ? '#bfe3ff' : this.trailColor);
      (a.material as THREE.MeshBasicMaterial).opacity = 0.5; a.visible = true;
      this.fx.comic(CK.Streak, R.x - this.faceX * 0.8, R.y + 0.9, R.z - this.faceZ * 0.8, 1.6, 0.2, true);
    }
  }

  // ---------------- simulasi ----------------
  private step(dt: number) {
    const t0 = performance.now();
    this.stepInner(dt);
    this.simMs = this.simMs * 0.9 + (performance.now() - t0) * 0.1;
  }

  private stepInner(dt: number) {
    const I = this.input;
    this.pPrev.copy(this.p);
    this.time += dt;
    const m = this.time / 60;
    for (const e of this.events) if (!e.done && this.time >= e.t) { e.done = true; e.fn(); }
    // boss
    if (I.act('shop')) { this.openShop(); return; }
    if (this.biomeArrow && (this.biomeArrow.t -= dt) <= 0) this.biomeArrow = null;
    if (I.act('call')) this.callWave();
    // --- gerak pemain ---
    const ax = I.axis();
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    const mx = ax.x * cy + ax.y * sy, mz = -ax.x * sy + ax.y * cy;
    const ml = Math.hypot(mx, mz);
    const speed = CAT.speed * this.stats.speed * (!this.air && this.world.inMud(this.p.x, this.p.z) ? 0.8 : 1);
    if (ml > 0.01 && !this.slamPending) { this.faceX += (mx / ml - this.faceX) * Math.min(1, dt * 14); this.faceZ += (mz / ml - this.faceZ) * Math.min(1, dt * 14); }
    this.moveSpeed01 += ((ml > 0.01 ? 1 : 0) - this.moveSpeed01) * Math.min(1, dt * 10);
    if (I.act('dash')) {
      if (this.dashCd <= 0) {
        this.dashT = 0.15; this.dashCd = 2.5;
        const l = ml > 0.01 ? ml : 1; this.dashX = ml > 0.01 ? mx / l : this.faceX; this.dashZ = ml > 0.01 ? mz / l : this.faceZ;
        this.ui.speedLines(); this.audio.play('dash');
      } else if (this.air && !this.slamPending) this.vy = -18;
    }
    let vx = mx * speed, vz = mz * speed;
    if (this.slamPending) { vx = this.pvx; vz = this.pvz; }
    if (this.dashT > 0) { this.dashT -= dt; vx = this.dashX * 40; vz = this.dashZ * 40; if (Math.random() < 0.6) this.fx.burst(this.p.x, 0.3, this.p.z, 1, '#ffffff', 2, 1.2); }
    const wasCd = this.dashCd > 0;
    this.dashCd -= dt; this.invuln -= dt; this.pounceCd -= dt;
    if (wasCd && this.dashCd <= 0) this.dashFull = 0.6;
    if (this.dashFull > 0) this.dashFull -= dt;
    if (I.act('jump') && !this.air) { this.vy = 8.6; this.air = true; this.audio.play('jump'); this.cat.jump(); }
    if (this.air) {
      this.vy -= (this.vy > 0 ? 26 : 40) * dt;
      this.p.y += this.vy * dt;
      if (this.p.y <= 0) {
        this.p.y = 0; this.air = false; this.vy = 0; this.cat.land();
        for (let k = 0; k < 6; k++) { const a = k * 1.047; this.fx.comic(CK.Dust, this.p.x + Math.cos(a) * 0.5, 0.2, this.p.z + Math.sin(a) * 0.5, 0.6, 0.4, true, Math.cos(a) * 3, 0.6, Math.sin(a) * 3); }
        if (this.slamPending) {
          this.slamPending = false;
          const r = 5 * this.stats.area, c = this.makeCtx();
          const n = this.enemies.query(this.p.x, this.p.z, r);
          for (let k = 0; k < n; k++) { const j = this.enemies.qres[k]; strike(c, j, 60, this.enemies.px[j] - this.p.x, this.enemies.pz[j] - this.p.z, 9); }
          this.fx.ring(this.p.x, this.p.z, r * 1.2, 0.4, '#ffd23f', { thick: 0.25 }); this.fx.ring(this.p.x, this.p.z, r, 0.5, '#ffffff');
          this.fx.burst(this.p.x, 0.4, this.p.z, 18, '#c99a5c', 10, 1.3);
          this.fx.pop(this.p.x, 2.4, this.p.z, 'POUNCE!', 1.5, '#ffd23f'); this.fx.comic(CK.Dots, this.p.x, 0.6, this.p.z, 6, 0.4, true); this.fx.shake(0.45); this.audio.play('boom');
          this.hitstop = 0.05;
        }
      }
    }
    const tmp = { x: 0, z: 0 };
    this.world.resolve(this.p.x + vx * dt, this.p.z + vz * dt, 0.5, this.p.y, tmp);
    this.p.x = tmp.x; this.p.z = tmp.z;
    if (I.act('pounce')) this.usePounce();
    if (this.stats.regen > 0) this.hp = Math.min(this.maxHp, this.hp + this.stats.regen * dt);
    // Spell Vamp: pulih dari damage, dibatasi per detik (PRD E6)
    if (this.stats.vampLv > 0) {
      const heal = Math.min(this.vampBank, VAMP[this.stats.vampLv].cap * dt);
      this.vampBank = Math.min(this.vampBank - heal, VAMP[this.stats.vampLv].cap);
      if (heal > 0 && this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + heal);
        this.vampFxT -= dt;
        if (this.vampFxT <= 0) { this.vampFxT = 0.5; this.fx.comic(CK.Star, this.p.x + (Math.random() - 0.5) * 0.8, 1.8, this.p.z, 0.5, 0.6, false, 0, 1.6, 0, '#c77dff'); }
      }
    }
    // --- cuaca → gameplay ---
    this.enemies.globalSlow = this.env.enemySpeedMul;
    this.enemies.archerRange = 11 * this.env.archerRangeMul;
    // --- director spawn ---
    // --- director wave (PRD v0.5 E2) ---
    void m;
    this.enemies.dmgMul = WAVE.dmgMul(this.wave);
    this.enemies.spdMul = WAVE.spdMul(this.wave);
    this.enemies.night = this.env.night > 0.5;
    this.waves.update(dt, this.waveHost, this.enemies.waveTag, this.enemies.alive, this.enemies.count);
    if (this.swarm) this.updateSwarm(dt);
    this.enemies.rush = this.waves.rush;
    // musuh sisa yang tersangkut (tidak bergerak 3 s) dipindah ke dekat pemain dengan "POOF"
    if (this.waves.rush) {
      this.strugT -= dt;
      if (this.strugT <= 0) {
        this.strugT = 3;
        const E = this.enemies, tmp = { x: 0, z: 0 };
        for (let i = 0; i < E.count; i++) {
          if (!E.alive[i] || !E.waveTag[i] || isBoss(E.type[i])) continue;
          const last = this.strugPos.get(i), d = Math.hypot(E.px[i] - this.p.x, E.pz[i] - this.p.z);
          if (last && d > 10 && Math.hypot(E.px[i] - last[0], E.pz[i] - last[1]) < 1.5) {
            for (let k = 0; k < 8; k++) { const a2 = Math.random() * 6.28; this.world.resolve(this.p.x + Math.cos(a2) * 13, this.p.z + Math.sin(a2) * 13, 1, 0, tmp); if (!this.world.blocked(tmp.x, tmp.z, 1, true)) break; }
            this.fx.smoke(E.px[i], E.pz[i], 1, 3); E.px[i] = E.ox[i] = tmp.x; E.pz[i] = E.oz[i] = tmp.z; this.fx.smoke(tmp.x, tmp.z, 1, 3);
          }
          this.strugPos.set(i, [E.px[i], E.pz[i]]);
        }
      }
    } else if (this.strugPos.size) this.strugPos.clear();
    this.crateT += dt;
    if (this.crateT > 45) { this.crateT = 0; for (let k = 0; k < 3; k++) { const sp = this.world.openSpots(); const s = sp[(Math.random() * sp.length) | 0]; if (s && Math.hypot(s.x - this.p.x, s.y - this.p.z) > 15) this.enemies.spawn(ET.Crate, s.x, s.y); } }
    this.chestT += dt;
    if (this.chestT > 120) { // v0.7: dulu 75 s
      this.chestT = 0;
      if (this.chests.list.filter((c) => c.kind === 0 && c.open === 0).length < 3) {
        for (let tries = 0; tries < 10; tries++) {
          const sp = this.world.openSpots(), s = sp[(Math.random() * sp.length) | 0];
          if (s && Math.hypot(s.x - this.p.x, s.y - this.p.z) > 12) { this.chests.spawn(0, s.x, s.y); this.ui.banner(t('banner.chest')); break; }
        }
      }
    }
    // --- bencana alam ---
    if (this.forcedDis && this.disasters.phase === 'idle' && this.time >= this.disasters.nextT) { this.disasters.force(this.forcedDis, this.dHost); this.forcedDis = null; }
    this.disasters.update(dt, this.dHost);
    // --- dungeon: peti khusus gua ---
    this.dungeonChestT -= dt;
    if (this.dungeonChestT <= 0) {
      this.dungeonChestT = 90;
      const sp = this.world.dungeonSpots[(Math.random() * this.world.dungeonSpots.length) | 0];
      if (sp && !this.chests.list.some((c) => inDungeon(c.x, c.z) && c.open === 0)) this.chests.spawn(Math.random() < 0.3 ? 1 : 0, sp.x, sp.y);
    }
    // --- sistem ---
    this.enemies.update(dt, this.p.x, this.p.z, this.p.y);
    this.shots.update(dt, this.p.x, this.p.y, this.p.z, this.world, (d, x, z) => this.hurt(d, x, z), this.fx);
    const ctx = this.makeCtx();
    for (const w of this.weapons) w.update(dt, ctx);
    this.proj.update(dt, ctx);
    this.pickups.update(dt, this.time, this.p.x, this.p.z, this.stats.magnet, (k, v) => {
      if (k <= PK.Gold) { this.addXp(v); this.audio.play('pickup'); }
      else if (k === PK.Food) { this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.3); this.fx.pop(this.p.x, 2.4, this.p.z, 'NYAM!', 1, '#47d16b'); this.audio.play('heal'); this.audio.play('meow'); }
      else if (k === PK.Coin) { this.goldRun += v; this.audio.play('coin'); this.fx.pop(this.p.x, 2.4, this.p.z, `+${v} 🪙`, v >= 10 ? 1.1 : 0.7, '#ffd23f'); }
      else if (k === PK.Magnet) { this.pickups.magnetAll = 3; this.fx.pop(this.p.x, 2.4, this.p.z, 'SEDOT!', 1, '#3fa9f5'); this.audio.play('heal'); }
    });
    this.chests.update(dt, this.time, this.p.x, this.p.z, (kind) => { if (this.state === 'play') this.openChest(kind); }, (kind, x, z) => {
      this.invuln = Math.max(this.invuln, 1);
      this.fx.burst(x, 1, z, kind === 2 ? 30 : 16, kind === 2 ? '#ffd23f' : '#ffe9a8', 8, 1.3);
      this.fx.ring(x, z, 3, 0.4, '#ffd23f', { thick: 0.2 });
      this.fx.pop(x, 2.2, z, kind === 2 ? 'JACKPOT!' : 'TRING!', 1.3, '#ffd23f');
      this.goldRun += GOLD.chest[kind] ?? 5; this.fx.pop(x, 3.2, z, `+${GOLD.chest[kind] ?? 5} 🪙`, 1, '#ffd23f'); this.audio.play('coin');
      this.audio.play('chest');
    });
    if (this.killsFrame >= 12) this.fx.pop(this.p.x + this.faceX * 3, 2, this.p.z + this.faceZ * 3, 'SPLAT!', 1.3, '#ff5fa2');
    this.killsFrame = 0;
  }

  /** PRD v0.5 E2: jenis musuh terbuka per wave */
  private static readonly WAVE_UNLOCK: [number, number][] = [[ET.Dog, 2], [ET.Bomb, 3], [ET.Archer, 4], [ET.Bulldog, 6], [ET.DogArcher, 7], [ET.Mage, 9], [ET.Fox, 11], [ET.Golem, 12], [ET.Ghost, 14]];
  private spawnOne(n: number): boolean {
    const night = this.env.night > 0.5, hpMul = WAVE.hpMul(n), m = n, reg = regionAt(this.p.x, this.p.z);
    const w = [
      1 * (night ? 1.2 : 1),
      n >= 2 ? (0.45 + 0.02 * n) * (night ? 0.8 : 1) : 0,
      n >= 3 ? 0.14 : 0,
      n >= 6 ? 0.05 + 0.004 * n : 0,
      n >= 4 ? 0.18 : 0,
      0, 0, 0, 0, 0,
      n >= 7 ? 0.16 * (night ? 0.8 : 1) : 0, // Doggie Pemanah (PRD D5)
      // PRD v0.6 F5 — sebagian khas bioma (wilayah pemain saat ini)
      n >= 8 && night ? 0.05 : 0, // kelompok kelelawar malam
      n >= 9 ? 0.09 * (reg === 0 ? 3 : 1) : 0, // Penyihir Labu ×3 Padang Bunga
      n >= 11 ? 0.12 * (reg === 3 ? 3 : 1) : 0, // Rubah Salju ×3 Tundra
      n >= 12 ? 0.035 * (reg === 2 ? 3 : 1) : 0, // Golem Lumut ×3 Mesa
      n >= 14 ? 0.07 * (night ? 2 : 1) * (reg === 1 ? 2 : 1) : 0, // Hantu Lentera
    ];
    let sum = 0; for (const x of w) sum += x;
    let r = Math.random() * sum, type = 0;
    for (let k = 0; k < w.length; k++) { r -= w[k]; if (r <= 0) { type = k; break; } }
    const tmp = { x: 0, z: 0 };
    if (inDungeon(this.p.x, this.p.z) && Math.random() < 0.7) {
      // muncul dari tanah gua (elite 3x lebih sering)
      const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * (DUNGEON.r - 6);
      const x = DUNGEON.x + Math.cos(a) * d, z = DUNGEON.z + Math.sin(a) * d;
      if (Math.hypot(x - this.p.x, z - this.p.z) > 5 && !this.world.blocked(x, z, 0.6, true)) {
        this.fx.burst(x, 0.3, z, 4, '#b388ff', 4, 0.8);
        this.enemies.spawn(type === ET.DogArcher || type === ET.Mage ? ET.Archer : type === ET.Bat ? ET.Skel : type, x, z, Math.random() < WAVE.elite(m) * 3, hpMul * 1.15, n);
        return true;
      }
    }
    for (let tries = 0; tries < 6; tries++) {
      const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 10;
      const x = this.p.x + Math.cos(a) * d, z = this.p.z + Math.sin(a) * d;
      if (!this.world.isOpen(x, z, 2)) continue;
      if (this.world.blocked(x, z, 0.6, true)) continue;
      this.world.resolve(x, z, 0.6, 0, tmp);
      const elite = n >= 3 && type !== ET.Bat && Math.random() < WAVE.elite(n);
      this.enemies.spawn(type, tmp.x, tmp.z, elite, hpMul, n);
      if (type === ET.Bat) for (let k = 0; k < 4; k++) this.enemies.spawn(ET.Bat, tmp.x + (Math.random() - 0.5) * 3, tmp.z + (Math.random() - 0.5) * 3, false, hpMul, n);
      return true;
    }
    return false;
  }

  // ---------------- wave (PRD v0.5) ----------------
  private makeWaveHost(): WaveHost {
    return {
      spawn: (n) => this.spawnOne(n),
      canSpawn: () => this.enemies.aliveCount < Math.min(Math.round(this.q.maxEnemies * this.capScale), this.enemies.max - 8),
      spawnBoss: (n) => this.spawnBoss(n),
      waveStart: (n, boss) => this.onWaveStart(n, boss),
      waveClear: (n, early) => this.onWaveClear(n, early),
    };
  }
  private onWaveStart(n: number, boss: boolean) {
    this.ui.waveBanner(n, boss);
    this.audio.play('siren');
    if (boss) { this.bossWarned = true; this.music.play('boss'); this.music.jingle('boss'); this.audio.play('roar'); }
    for (const [ty, w] of Game.WAVE_UNLOCK) if (n >= w && !this.seenType.has(ty)) {
      this.seenType.add(ty);
      const key = { [ET.Dog]: 'banner.dogs', [ET.Bomb]: 'banner.bombs', [ET.Archer]: 'banner.archers', [ET.Bulldog]: 'banner.bulldog', [ET.DogArcher]: 'banner.dogArcher', [ET.Mage]: 'banner.mage', [ET.Fox]: 'banner.fox', [ET.Golem]: 'banner.golem', [ET.Ghost]: 'banner.ghost' }[ty]!;
      setTimeout(() => { if (this.state === 'play') this.ui.banner(t(key)); }, 1600);
    }
    // Luapan Kawanan (PRD v0.6 F4)
    if (!boss && n >= 3 && (n % 4 === 3 || (n >= 20 && Math.random() < 0.25)) && !this.swarm) this.swarm = { n, t: 8, phase: 0, ang: 0, total: Math.round(20 + 5 * n), out: 0, acc: 0 };
    // bencana per wave (PRD E2): mulai di tengah wave, tidak di wave boss
    if (n >= this.nextDisWave) {
      if (boss) this.nextDisWave = n + 1;
      else { this.disasters.nextT = this.time + (this.swarm && this.swarm.n === n ? 26 : 8); this.nextDisWave = n + 4 + Math.floor(Math.random() * 3); } // jangan bertabrakan dengan Luapan Kawanan
    }
  }
  private onWaveClear(n: number, early: boolean) {
    this.wavesCleared++;
    const y = Math.round(WAVE.clearYarn(n) * (early ? WAVE.earlyBonus : 1));
    this.addYarn(y);
    this.ui.waveClear(n, y);
    this.audio.play('levelup');
    if (this.wavesCleared % 5 === 0) { // v0.7: dulu tiap 3 wave
      const tmp = { x: 0, z: 0 };
      for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28; this.world.resolve(this.p.x + Math.cos(a) * 7, this.p.z + Math.sin(a) * 7, 1, 0, tmp); if (!this.world.blocked(tmp.x, tmp.z, 1, true)) break; }
      this.chests.spawn(1, tmp.x, tmp.z); this.ui.banner(t('banner.chest'));
    }
    if (this.enemies.bossIndex < 0) { this.bossWarned = false; this.updateMusic(); }
  }
  // ---------------- ledakan boss komik (PRD v0.7) ----------------
  private bossDeath: { ty: number; tag: number; loop: number } | null = null;
  private bossExplode(x: number, z: number) {
    const d = this.bossDeath; this.bossDeath = null;
    const F = this.fx, big = !this.settings.flash;
    // ledakan bergaya komik Amerika: semburan kuning-oranye bertumpuk, garis kecepatan, asap bulat, tulisan KA-BOOM!
    F.comic(CK.BurstW, x, 3, z, 11, 0.55, true);
    F.comic(CK.Burst, x, 3, z, 9, 0.6, true, 0, 0, 0, '#ffd23f');
    F.comic(CK.Burst, x, 3.2, z, 6, 0.5, true, 0, 0, 0, '#ff5a1a');
    F.comic(CK.Lines, x, 3, z, 13, 0.45, true);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; F.comic(CK.Smoke, x + Math.cos(a) * 2.5, 1.5 + Math.random() * 2, z + Math.sin(a) * 2.5, 3 + Math.random() * 1.5, 0.9 + Math.random() * 0.4, true, Math.cos(a) * 4, 2, Math.sin(a) * 4, '#f2e6d4'); }
    if (big) for (let k = 0; k < 6; k++) F.comic(CK.Star, x, 3, z, 1.2, 0.8, true, (Math.random() - 0.5) * 16, 8 + Math.random() * 6, (Math.random() - 0.5) * 16, '#ffd23f');
    F.pop(x, 5.5, z, 'KA-BOOM!', 2.1, '#ffd23f');
    F.ring(x, z, 12, 0.7, '#ffd23f', { thick: 0.5 }); F.ring(x, z, 7, 0.55, '#ff8a3d', { thick: 0.3 });
    F.burst(x, 2, z, 46, '#ffd23f', 16, 1.6); F.burst(x, 2, z, 24, '#f1ebdd', 12, 1.2);
    F.smoke(x, z, 5, 14); F.shake(1);
    this.audio.play('boom'); setTimeout(() => this.audio.play('boom'), 120);
    // hadiah
    this.pickups.dropXp(x, z, 300); this.pickups.spawn(PK.Magnet, x + 1, z);
    this.pickups.spawn(PK.Coin, x - 1, z, GOLD.bossBase + GOLD.bossPerLoop * ((d?.loop ?? 1) - 1));
    this.chests.spawn(2, x, z);
    if (d) { const nm = this.bossName(d.ty); setTimeout(() => { if (this.state === 'play') this.ui.banner(`${nm} — ${t('banner.ko')}`); }, 1300); this.waves.bossKilled(d.tag); }
    this.onBossDefeated();
    this.slowT = this.settings.flash ? 0 : 0.35;
    setTimeout(() => this.updateMusic(), 50);
    this.audio.play('levelup');
  }

  // ---------------- penjaga performa (PRD v0.7) ----------------
  /** skala batas musuh (turun otomatis bila perangkat berat) */
  capScale = 1;
  /** v0.7: peti dari elite maksimal 1 per 25 detik */
  private eliteChestAt = -99;
  /** pemain memilih grafik sendiri → jangan diturunkan otomatis */
  tierLocked = (() => { try { return new URLSearchParams(location.search).has('q') || localStorage.getItem('pow.tierManual') === '1'; } catch { return false; } })();
  private pgAcc = 0; private pgN = 0; private pgSlow = 0; private pgDowned = false;
  private perfGuard(ms: number) {
    if (ms > 250 || this.tierBusy || document.hidden) return;
    this.pgAcc += ms; this.pgN++;
    if (this.pgAcc < 4000) return;
    const avg = this.pgAcc / this.pgN; this.pgAcc = 0; this.pgN = 0;
    if (avg > 30) this.pgSlow++; else { this.pgSlow = 0; if (avg < 18 && this.capScale < 1) this.capScale = Math.min(1, this.capScale + 0.05); return; }
    if (this.pgSlow < 2) return;
    this.pgSlow = 0;
    // 1) turunkan grafik satu tingkat (sekali per sesi, hanya jika pemain belum mengunci pilihan grafik)
    if (!this.pgDowned && this.q.tier !== 'rendah' && !this.tierLocked) {
      this.pgDowned = true; const next = this.q.tier === 'tinggi' ? 'sedang' : 'rendah';
      this.ui.toast(t('perf.down', { q: t(next === 'sedang' ? 'ui.qMed' : 'ui.qLow') })); this.setTier(next);
      return;
    }
    // 2) kurangi batas musuh bertahap sampai 60%
    if (this.capScale > 0.6) this.capScale = Math.max(0.6, this.capScale - 0.1);
  }

  // ---------------- Luapan Kawanan (PRD v0.6 F4) ----------------
  swarm: { n: number; t: number; phase: number; ang: number; total: number; out: number; acc: number } | null = null;
  swarmArrow: { x: number; z: number; t: number } | null = null;
  private swarmLeft = 0; swarmsDone = 0;
  private updateSwarm(dt: number) {
    const s = this.swarm!;
    s.t -= dt;
    if (s.phase === 0 && s.t <= 0) {
      // arah: dari depan-samping kamera supaya terlihat datang
      s.ang = this.camYaw + Math.PI + (Math.random() - 0.5) * 2.2;
      const dx = Math.sin(s.ang), dz = Math.cos(s.ang);
      const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), rx = -fz, rz = fx;
      const fwd = dx * fx + dz * fz, side = dx * rx + dz * rz;
      const dir = Math.abs(fwd) > Math.abs(side) ? (fwd > 0 ? 'front' : 'back') : side > 0 ? 'right' : 'left';
      this.ui.swarmBanner(t('swarm.title'), t('swarm.from', { d: t('swarm.' + dir) }));
      this.audio.play('horn'); this.fx.shake(0.12);
      this.swarmArrow = { x: this.p.x + dx * 28, z: this.p.z + dz * 28, t: 6 };
      if (!this.seenType.has(ET.Bat)) { this.seenType.add(ET.Bat); setTimeout(() => { if (this.state === 'play') this.ui.banner(t('banner.bats')); }, 2600); }
      s.phase = 1; s.t = 2.5; this.updateMusic();
    } else if (s.phase === 1) {
      if (this.swarmArrow) { this.swarmArrow.x = this.p.x + Math.sin(s.ang) * 28; this.swarmArrow.z = this.p.z + Math.cos(s.ang) * 28; }
      if (s.t > 0) return;
      // keluar bertahap selama ~3 detik dari busur 60°
      s.acc += dt * s.total / 3;
      const tmp = { x: 0, z: 0 }, hpMul = WAVE.hpMul(s.n);
      while (s.acc >= 1 && s.out < s.total) {
        s.acc -= 1; s.out++;
        if (this.enemies.aliveCount >= this.enemies.max - 8) continue; // kapasitas penuh: sisa luapan dibatalkan
        const a = s.ang + (Math.random() - 0.5) * (Math.PI / 3), d = 26 + Math.random() * 4;
        this.world.clampOpen(this.p.x + Math.sin(a) * d, this.p.z + Math.cos(a) * d, 1, tmp);
        const ty = s.n >= 15 && Math.random() < 0.2 ? ET.Dog : ET.Bat;
        const i = this.enemies.spawn(ty, tmp.x, tmp.z, false, hpMul, s.n);
        if (i >= 0) { this.enemies.swarm[i] = 1; this.swarmLeft++; }
      }
      if (Math.random() < dt * 6) this.audio.play('flap');
      if (s.out >= s.total) { s.phase = 2; s.t = 1; }
    } else if (s.phase === 2) {
      if (s.t > 0) return;
      s.t = 0.5;
      if (this.swarmLeft <= 0) {
        this.swarm = null; this.swarmArrow = null; this.swarmsDone++;
        this.addYarn(20); this.ui.banner(t('swarm.done'));
        this.updateMusic();
      } else if (!this.waves.active.length) { this.swarm = null; this.swarmArrow = null; this.updateMusic(); }
    }
    if (this.swarmArrow && (this.swarmArrow.t -= dt) <= 0) this.swarmArrow = null;
  }

  // ---------------- bioma terbuka (PRD v0.5 E8) ----------------
  biomeArrow: { x: number; z: number; reg: number; t: number } | null = null;
  private onBossDefeated() {
    const reg = this.bossesKilled - 1;
    if (reg < 0 || reg > 4 || (this.world.openMask & (1 << reg))) return;
    this.world.unlock(reg);
    const id = BIOMES[reg];
    // pagar meletup jadi asap komik (yang dekat pemain saja agar ringan)
    const pts = this.world.biomes.barrierPoints(reg).sort((a, b) => Math.hypot(a.x - this.p.x, a.z - this.p.z) - Math.hypot(b.x - this.p.x, b.z - this.p.z)).slice(0, 10);
    for (const b of pts) this.fx.smoke(b.x, b.z, 1.5, 3, '#c9a7e8');
    setTimeout(() => { if (this.state === 'play' || this.state === 'panel') this.ui.banner(t('biome.open', { b: t('biome.' + id) })); }, 2600);
    // 3 peti emas menunggu di bioma baru
    const sp = this.world.biomes.spots[reg];
    for (let k = 0; k < 2 && k < sp.length; k++) this.chests.spawn(k === 0 ? 2 : 1, sp[k].x, sp[k].y); // v0.7: dulu 3 peti emas
    let [tx, tz] = REGION_CENTER[reg];
    if (reg === 4) { tx = Math.sign(this.p.x || 1) * 108; tz = Math.sign(this.p.z || 1) * 108; }
    this.biomeArrow = { x: tx, z: tz, reg, t: 25 };
  }
  addYarn(n: number) { n = Math.max(0, Math.round(n)); this.yarn += n; this.yarnTotal += n; }
  callWave() {
    if (this.state !== 'play') return;
    if (this.waves.callNext(this.waveHost)) this.audio.play('click');
    else this.audio.play('hurt');
  }
  // ---------------- Toko Benang (PRD v0.5 E5) ----------------
  openShop() {
    if (this.state !== 'play') return;
    this.state = 'shop'; this.input.releaseLock(); this.music.setPaused(true);
    this.audio.play('chest'); this.ui.showShop();
  }
  closeShop() { if (this.state !== 'shop') return; this.music.setPaused(false); this.toPlay(); }
  shopPrice(id: string): number {
    if (id === 'milk') return 30 + 15 * this.shopBuys.milk;
    if (id === 'stitch') return Math.round(90 * Math.pow(1.5, this.shopBuys.stitch));
    if (id === 'wool') return 25;
    const w = this.weapons.find((x) => x.def.id === id);
    return w && w.tier < 5 ? TIER_COST[w.tier] : Infinity;
  }
  shopBuy(id: string): boolean {
    const price = this.shopPrice(id);
    if (!isFinite(price) || this.yarn < price) { this.audio.play('hurt'); return false; }
    if (id === 'milk') { if (this.hp >= this.maxHp) return false; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4); this.shopBuys.milk++; this.audio.play('heal'); }
    else if (id === 'stitch') { this.stats.maxHp += 10; this.maxHp = CAT.hp + this.stats.maxHp; this.hp += 10; this.shopBuys.stitch++; this.audio.play('heal'); }
    else if (id === 'wool') { this.pickups.magnetAll = 3; this.audio.play('heal'); }
    else { const w = this.weapons.find((x) => x.def.id === id)!; w.tier++; this.audio.play('levelup'); if (w.tier >= 5 && w.def.id === this.startWeapon) this.cat.setWeaponGlow(this.startWeapon, true); }
    this.yarn -= price;
    this.audio.play('coin');
    return true;
  }
  setAutoSkip(on: boolean) { this.waves.autoSkip = on; }

  // ---------------- loop ----------------
  loop = () => {
    requestAnimationFrame(this.loop);
    if (document.hidden) { this.lastFrame = performance.now(); return; }
    const now = performance.now();
    // v0.8: di HP batasi 60 fps (layar 90/120 Hz) → lebih dingin & hemat baterai
    if (DEVICE.fpsCap && now - this.lastFrame < 1000 / DEVICE.fpsCap - 2) return;
    let dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.frameMs = now - this.lastFrame;
    this.lastFrame = now;
    if (this.adapt.sample(this.frameMs)) { this.renderer.setPixelRatio(this.adapt.ratio); this.resize(); }
    if (this.state === 'play') this.perfGuard(this.frameMs);
    G.uTime.value += dt;
    const I = this.input;
    if (I.was('F3') || I.was('Backquote')) this.ui.toggleDebug();
    if (this.state === 'play') {
      if (I.act('cursor')) this.toggleCursor();
      if (I.act('pause')) this.pause();
      if (this.pendingLevels > 0) this.openLevelUp();
    }
    if (this.state === 'play') {
      if (this.hitstop > 0) { this.hitstop -= dt; dt *= 0.08; }
      if (this.slowT > 0) { this.slowT -= dt; dt *= 0.25; if (this.slowT <= 0 && this.afterPanel) { const f = this.afterPanel; this.afterPanel = null; f(); } }
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 3 && this.state === 'play') { this.step(1 / 60); this.acc -= 1 / 60; steps++; } // tekanan tombol dikonsumsi di dalam langkah (PRD v0.6 F2)
      if (steps === 3) this.acc = 0;
      this.enemies.alpha = Math.min(1, this.acc * 60);
    } else if (this.state === 'panel') {
      this.panelT -= dt;
      if (this.panelT <= 0) { this.ui.hidePanel(); this.toPlay(); }
    } else if (this.state === 'levelup' || this.state === 'chest') {
      for (const k of ['Digit1', 'Digit2', 'Digit3', 'Digit4']) if (I.was(k)) this.ui.pickIndex(parseInt(k.slice(5)) - 1);
    } else if (this.state === 'paused') {
      if (I.act('pause')) this.resume();
    } else if (this.state === 'weapon') {
      const ids: StartWeapon[] = ['spear', 'sword', 'bow', 'staff'];
      for (let k = 0; k < 4; k++) if (I.was('Digit' + (k + 1))) this.ui.selectWeapon(ids[k]);
      if (I.was('Enter')) this.ui.tryStart();
      if (I.was('Escape')) this.enterTitle();
    } else if (this.state === 'wardrobe') {
      if (I.was('Escape')) this.ui.closeWardrobe();
    } else if (this.state === 'shop') {
      if (I.was('Escape') || I.act('shop')) this.closeShop();
    } else if (this.state === 'dying') {
      this.updateDying(dt);
    } else if (this.state === 'gameover') {
      if (I.was('Enter') && !this.ui.typing()) this.ui.goAction('retry');
      else if (I.was('Space') || I.was('Escape')) this.ui.skipGameOver();
      this.p.y = Math.min(6, this.p.y + dt * 0.5);
    }
    if (this.state === 'play' || this.state === 'paused' || this.state === 'levelup' || this.state === 'chest' || this.state === 'panel' || this.state === 'shop') {
      this.camYaw -= I.mouseDX * 0.0032 * I.sensitivity;
      if (I.wheel) this.camDist = THREE.MathUtils.clamp(this.camDist + I.wheel * 0.8, 8, 17);
    }
    this.updateVisuals(dt);
    I.endFrame();
    flushRibbons();
    this.renderer.render(this.scene, this.camera);
  };

  private updateVisuals(dt: number) {
    const tt = G.uTime.value;
    const menu = this.state === 'title' || this.state === 'weapon' || this.state === 'wardrobe';
    if (menu) {
      this.menuT += dt;
      this.env.update(dt, 6.5, 0, 5.5, 6.5, 5.5, false);
      G.uPlayerPos.value.set(this.camera.position.x, this.camera.position.y + 0.5, this.camera.position.z);
      const sel = this.state === 'weapon' || this.state === 'wardrobe';
      // panggung menu: di antara pohon maple raksasa dan dusun, menghadap ke tengah
      const cx = 6.5, cz = 5.5;
      const base = Math.PI / 4 + Math.sin(this.menuT * 0.12) * 0.18;
      const ward = this.state === 'wardrobe', land = this.camera.aspect > 1;
      const dist = ward ? (land ? 6.4 : 7.4) : sel ? 7.8 : 8, off = ward ? (land ? -1.7 : 0) : sel ? 0 : 1.9;
      const camX = cx + Math.cos(base) * dist, camZ = cz + Math.sin(base) * dist;
      const fx = -Math.cos(base), fz = -Math.sin(base), rx = -fz, rz = fx;
      this.cat.group.position.set(cx, 0, cz);
      this.cat.group.rotation.y = Math.atan2(camX - cx, camZ - cz) + (sel ? Math.sin(this.menuT * 0.6) * 0.35 : -0.35 + Math.sin(this.menuT * 0.5) * 0.12);
      if (!sel && Math.random() < dt * 0.4) this.cat.attack();
      this.cat.update(dt, tt, 0, false, this.env.night);
      this.blob.position.set(cx, 0.04, cz); this.blob.scale.setScalar(1.3);
      this.camera.position.set(camX, sel ? 1.7 : 2.6, camZ);
      this.camera.lookAt(cx - rx * off, ward ? (land ? 0.9 : -1.1) : sel ? 0.55 : 1.4, cz - rz * off);
      this.world.update(dt, tt, cx, cz);
      this.enemies.sync();
      this.fx.update(dt, window.innerWidth, window.innerHeight);
      return;
    }
    const cat = this.cat;
    // posisi gambar = interpolasi antar langkah simulasi (PRD D2: anti-judder/blur)
    if (this.state === 'play') this.rp.lerpVectors(this.pPrev, this.p, Math.min(1, this.acc * 60));
    else this.rp.copy(this.p);
    const R = this.rp;
    cat.group.position.copy(R);
    cat.group.scale.setScalar(1.15);
    if (this.state !== 'dying' && this.state !== 'gameover') {
      const yaw = Math.atan2(this.faceX, this.faceZ);
      let dy = yaw - this.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.turnRate += (dy / Math.max(dt, 1e-3) - this.turnRate) * Math.min(1, dt * 10);
      this.prevYaw = yaw;
      cat.group.rotation.y = yaw;
    }
    cat.update(dt, tt, this.dashT > 0 ? 1.4 : this.moveSpeed01, this.air, this.env.night, { vy: this.vy, turnRate: this.turnRate, dashing: this.dashT > 0, pouncing: this.slamPending });
    cat.group.visible = !(this.invuln > 0 && this.state === 'play' && Math.floor(tt * 20) % 2 === 0 && this.invuln < 0.4);
    G.uPlayerPos.value.set(R.x, R.y + 1.0, R.z);
    this.trailFx(dt, R);
    this.blob.position.set(R.x, 0.04, R.z);
    this.blob.scale.setScalar(1 / (1 + R.y * 0.25));
    this.blob.visible = this.state !== 'gameover';
    this.enemies.sync();
    this.world.update(dt, tt, R.x, R.z);
    const active = this.state === 'play';
    this.env.update(active ? dt : 0, R.x, R.y, R.z, this.camera.position.x, this.camera.position.z, active);
    // kamera third-person; saat boss masuk, fokus ke boss
    const bi = this.enemies.bossIndex;
    let zoom = this.enemies.bossType === ET.B3 ? 1.2 : 1; // naga terbang: kamera mundur sedikit
    this.camFocus.set(R.x, R.y * 0.5 + 1.2, R.z);
    if (bi >= 0 && this.enemies.bossIntro > 0) {
      const bx = this.enemies.px[bi], bz = this.enemies.pz[bi];
      this.camFocus.lerp(this.v3.set(bx, Math.min(this.enemies.py[bi], 10) * 0.5 + 2, bz), 0.55);
      const ty = Math.atan2(R.x - bx, R.z - bz);
      let da = ty - this.camYaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      this.camYaw += da * Math.min(1, dt * 4);
      zoom = 1.2;
    }
    if (this.state === 'dying' || this.state === 'gameover') {
      zoom = 0.55; this.camYaw += dt * 0.25;
      const off = this.state === 'gameover' ? (this.camera.aspect > 1 ? 4.2 : 0) : 0;
      this.camFocus.set(R.x + Math.cos(this.camYaw) * off, R.y * (this.camera.aspect > 1 ? 1 : 0.4) + 1, R.z - Math.sin(this.camYaw) * off);
    }
    // smoothing tak bergantung frame-rate; posisi kamera dihitung langsung (tanpa lerp ganda)
    this.camTarget.lerp(this.camFocus, 1 - Math.exp(-(this.state === 'play' ? 12 : 4) * dt));
    this.camZoom += (zoom - this.camZoom) * (1 - Math.exp(-4 * dt));
    const D = this.camDist * this.camZoom;
    const cd = D * Math.cos(this.camPitch), ch = D * Math.sin(this.camPitch);
    this.camera.position.set(this.camTarget.x + Math.sin(this.camYaw) * cd, this.camTarget.y + ch, this.camTarget.z + Math.cos(this.camYaw) * cd);
    const sh = this.fx.trauma * this.fx.trauma;
    // guncangan hanya offset sementara, tidak menumpuk ke frame berikutnya
    this.camera.position.x += (Math.random() - 0.5) * sh * 0.8;
    this.camera.position.y += (Math.random() - 0.5) * sh * 0.6;
    this.camera.lookAt(this.camTarget);
    this.camera.rotateZ((Math.random() - 0.5) * sh * 0.04);
    this.fx.update(dt, window.innerWidth, window.innerHeight);
    this.hudT -= dt;
    this.ui.updateHud(this.hudT <= 0);
    if (this.hudT <= 0) this.hudT = 0.1;
  }
}

