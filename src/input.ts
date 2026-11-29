import { DEVICE } from './device';
// ---------- keybind (PRD v0.6 F3) ----------
export type Action = 'up' | 'down' | 'left' | 'right' | 'jump' | 'dash' | 'pounce' | 'shop' | 'call' | 'cursor' | 'pause';
export const ACTIONS: Action[] = ['up', 'down', 'left', 'right', 'jump', 'dash', 'pounce', 'shop', 'call', 'cursor', 'pause'];
export const DEFAULT_BINDS: Record<Action, string[]> = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space', ''], dash: ['ShiftLeft', 'ShiftRight'], pounce: ['KeyQ', ''],
  shop: ['KeyB', ''], call: ['KeyN', ''], cursor: ['AltLeft', 'AltRight'], pause: ['Escape', 'KeyP'],
};
/** nama tombol yang ramah dibaca */
export function keyName(code: string): string {
  if (!code) return '—';
  const M: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Ctrl', ControlRight: 'Ctrl R', AltLeft: 'Alt', AltRight: 'Alt R', Escape: 'Esc',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  if (M[code]) return M[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
const PRESS_TTL = 350; // ms: tekanan yang belum dipakai kedaluwarsa

export class Input {
  keys = new Set<string>();
  /** tekanan menunggu dipakai (kode → waktu). Dikonsumsi oleh was()/act() — PRD v0.6 F2 */
  pressed = new Map<string, number>();
  binds: Record<Action, string[]> = loadBinds();
  /** saat panel Kontrol menunggu tombol baru */
  capture: ((code: string) => void) | null = null;
  mouseDX = 0; mouseDY = 0; wheel = 0;
  locked = false;
  private dragging = false;
  touch = false;
  joy = { x: 0, y: 0, active: false, id: -1, ox: 0, oy: 0 };
  private camT = { id: -1, lx: 0 };
  sensitivity = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.touch = DEVICE.touchUI; // v0.8: laptop layar sentuh tetap memakai kontrol PC
    // iOS/Android: cegah zoom cubit & ketuk ganda di dalam game
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('keydown', (e) => {
      const k = e.code;
      if (this.capture) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { const f = this.capture; this.capture = null; f(k); } return; }
      if (e.repeat) return;
      this.keys.add(k); this.press(k);
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag !== 'INPUT' && (this.isBound(k) || ['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k))) e.preventDefault();
    }, true);
    // ALT dipakai untuk kunci/lepas kursor: cegah browser memfokuskan bilah menu
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault(); });
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    window.addEventListener('mousemove', (e) => {
      if (this.locked || this.dragging) { this.mouseDX += e.movementX * this.sensitivity; this.mouseDY += e.movementY * this.sensitivity; }
    });
    canvas.addEventListener('mousedown', (e) => { if (e.button === 2 || e.button === 0) this.dragging = !this.locked; });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    // sentuh: setengah kiri = joystick, geser setengah kanan = putar kamera
    canvas.addEventListener('touchstart', (e) => {
      this.touch = true;
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < window.innerWidth * 0.5 && !this.joy.active) { this.joy.active = true; this.joy.id = t.identifier; this.joy.ox = t.clientX; this.joy.oy = t.clientY; this.joy.x = 0; this.joy.y = 0; }
        else if (this.camT.id < 0) { this.camT.id = t.identifier; this.camT.lx = t.clientX; }
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joy.id) {
          const dx = t.clientX - this.joy.ox, dy = t.clientY - this.joy.oy, l = Math.hypot(dx, dy), m = 55;
          this.joy.x = (dx / Math.max(l, 1)) * Math.min(1, l / m); this.joy.y = (dy / Math.max(l, 1)) * Math.min(1, l / m);
        } else if (t.identifier === this.camT.id) { this.mouseDX += (t.clientX - this.camT.lx) * 1.5; this.camT.lx = t.clientX; }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === this.joy.id) { this.joy.active = false; this.joy.x = 0; this.joy.y = 0; this.joy.id = -1; } if (t.identifier === this.camT.id) this.camT.id = -1; } };
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
  }

  requestLock() {
    if (this.touch || this.locked) return;
    try { const r: any = this.canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => { /* ditolak: kamera tetap bisa diputar dengan drag */ }); } catch { /* ignore */ }
  }
  releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  press(code: string) { this.pressed.set(code, performance.now()); }
  isBound(code: string) { for (const a of ACTIONS) if (this.binds[a].includes(code)) return true; return false; }
  /** aksi ditahan */
  held(a: Action) { const b = this.binds[a]; return (!!b[0] && this.keys.has(b[0])) || (!!b[1] && this.keys.has(b[1])); }
  /** aksi ditekan (dikonsumsi sekali) */
  act(a: Action) { let hit = this.was('pad:' + a); for (const c of this.binds[a]) if (c && this.was(c)) hit = true; return hit; }
  setBinds(b: Record<Action, string[]>) { this.binds = b; this.flush(); try { localStorage.setItem('pow.binds', JSON.stringify(b)); } catch { /* */ } }

  axis(): { x: number; y: number } {
    let x = 0, y = 0;
    if (this.held('up')) y -= 1;
    if (this.held('down')) y += 1;
    if (this.held('left')) x -= 1;
    if (this.held('right')) x += 1;
    if (this.joy.active) { x += this.joy.x; y += this.joy.y; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      if (Math.abs(p.axes[0]) > 0.15) x += p.axes[0];
      if (Math.abs(p.axes[1]) > 0.15) y += p.axes[1];
      if (Math.abs(p.axes[2]) > 0.15) this.mouseDX += p.axes[2] * 12;
      if (p.buttons[0]?.pressed) this.press('pad:jump');
      if (p.buttons[1]?.pressed) this.press('pad:dash');
      if (p.buttons[7]?.pressed) this.press('pad:pounce');
    }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  /** tombol ditekan? (dikonsumsi: hanya terbaca sekali, maksimal 0,35 detik setelah ditekan) */
  was(code: string) {
    const t = this.pressed.get(code);
    if (t === undefined) return false;
    this.pressed.delete(code);
    return performance.now() - t < PRESS_TTL;
  }
  /** tombol layar sentuh / gamepad memakai jalur aksi yang sama */
  pressAction(a: Action) { this.press('pad:' + a); }
  endFrame() {
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0;
    if (this.pressed.size) { const now = performance.now(); for (const [k, t] of this.pressed) if (now - t > PRESS_TTL) this.pressed.delete(k); }
  }
  /** buang semua tekanan tertunda (mis. saat berpindah layar) */
  flush() { this.pressed.clear(); }
}

function loadBinds(): Record<Action, string[]> {
  const b: Record<Action, string[]> = JSON.parse(JSON.stringify(DEFAULT_BINDS));
  try {
    const s = JSON.parse(localStorage.getItem('pow.binds') || 'null');
    if (s) for (const a of ACTIONS) if (Array.isArray(s[a])) b[a] = [String(s[a][0] || ''), String(s[a][1] || '')];
  } catch { /* data rusak: bawaan */ }
  b.pause[0] = 'Escape'; // Esc selalu bisa menjeda
  return b;
}
