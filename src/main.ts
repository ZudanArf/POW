import './fonts/fonts.css';
import './style.css';
import { Game } from './game';
import { detectTier } from './quality';
import { detectLang, setLang, loadLang, t } from './i18n';
import type { StartWeapon } from './cat';

declare global { interface Window { __ldSet?: (v: number, label?: string) => void; __ldTimer?: any; __ldTips?: any; __game?: Game; } }

const setP = (v: number, label?: string) => window.__ldSet?.(v, label);

async function boot() {
  { const l = detectLang(); await loadLang(l); setLang(l); }
  clearInterval(window.__ldTimer);
  setP(38, t('ui.loading'));
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  if (!document.createElement('canvas').getContext('webgl2')) return; // pesan sudah tampil di loading screen
  const started = performance.now();
  const game = new Game(canvas, detectTier());
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) window.__game = game; // hanya untuk pengujian
  await game.build((p, label) => setP(p, label));
  const wait = Math.max(0, 600 - (performance.now() - started));
  await new Promise((r) => setTimeout(r, wait));
  const btn = document.getElementById('ld-start') as HTMLButtonElement;
  const ld = document.getElementById('loading')!;
  // iOS: AudioContext hanya boleh dibuat/dilanjutkan dari gestur pengguna
  const unlock = () => game.unlockAudio();
  document.addEventListener('touchend', unlock, { passive: true });
  document.addEventListener('click', unlock);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) game.audio.ctx?.resume?.(); });
  const go = () => { game.unlockAudio(); game.music.play('menu', true); ld.classList.add('hide'); clearInterval(window.__ldTips); setTimeout(() => ld.remove(), 600); };
  const qs = new URLSearchParams(location.search);
  const auto = qs.get('auto');
  if (auto) { go(); game.startRun((['spear', 'sword', 'bow', 'staff'].includes(auto) ? auto : 'sword') as StartWeapon); return; }
  if (qs.has('menu')) { go(); if (qs.has('weapon')) game.enterWeaponSelect(); return; }
  btn.style.display = 'block';
  btn.addEventListener('click', go, { once: true });
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('ld-err');
  if (el) { el.style.display = 'block'; el.textContent = 'Error: ' + (e?.message || e); }
});
