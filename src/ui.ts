import * as THREE from 'three';
import type { Game, Card } from './game';
import { CAT, RAR_M } from './game';
import { WEAPONS, RELICS, lvText, relicDesc } from './weapons';
import type { StartWeapon } from './cat';
import type { Tier } from './quality';
import { t, LANGS, getLang, setLang, onLang, Lang } from './i18n';
import { rankOf, cleanName, NAME_RE, Entry } from './leaderboard';
import { ITEMS, SLOTS, Slot, itemById } from './wardrobe';
import { TIER_COST, VAMP } from './weapons';
import { regionAt, BIOMES, BIOME_IC } from './biomes';
import { Action, ACTIONS, DEFAULT_BINDS, keyName } from './input';
import { DEVICE } from './device';
const SLOT_IC: Record<Slot, string> = { hat: '🎩', cloak: '🧥', fur: '🐱', acc: '🎀', trail: '✨' };
// tengkorak imut untuk judul game over (SVG inline, PRD D7)
const SKULL = '<svg viewBox="0 0 64 64"><path d="M32 6C17 6 8 16 8 29c0 8 4 13 9 16v8c0 3 2 5 5 5h20c3 0 5-2 5-5v-8c5-3 9-8 9-16C56 16 47 6 32 6z" fill="#fff6e9" stroke="#5b3a29" stroke-width="3.5"/><path d="M12 20 L4 4 L22 12Z M52 20 L60 4 L42 12Z" fill="#fff6e9" stroke="#5b3a29" stroke-width="3" stroke-linejoin="round"/><path d="M18 27l8 8M26 27l-8 8M38 27l8 8M46 27l-8 8" stroke="#5b3a29" stroke-width="3.5" stroke-linecap="round"/><path d="M29 41h6l-3 3z" fill="#ff9db1" stroke="#5b3a29" stroke-width="1.5"/><path d="M26 51v5M32 51v5M38 51v5" stroke="#5b3a29" stroke-width="2.5"/><ellipse cx="14" cy="39" rx="4" ry="2" fill="#ff9fb0"/><ellipse cx="50" cy="39" rx="4" ry="2" fill="#ff9fb0"/></svg>';

export const isTouch = () => DEVICE.touchUI;
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const h = (html: string) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as HTMLElement; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
// wajah kucing penyihir mini untuk avatar HUD (SVG inline)
const CAT_FACE = '<svg viewBox="0 0 64 64"><path d="M8 34 Q8 18 32 18 Q56 18 56 34 Q56 54 32 54 Q8 54 8 34Z" fill="#f5a14a" stroke="#5b3a29" stroke-width="3"/><ellipse cx="32" cy="44" rx="11" ry="6" fill="#fff8ee"/><circle cx="23" cy="36" r="4" fill="#2a1a16"/><circle cx="41" cy="36" r="4" fill="#2a1a16"/><circle cx="24.5" cy="34.5" r="1.4" fill="#fff"/><circle cx="42.5" cy="34.5" r="1.4" fill="#fff"/><path d="M30 41 h4 l-2 2z" fill="#ff9db1"/><ellipse cx="17" cy="42" rx="4" ry="2" fill="#ff9fb0"/><ellipse cx="47" cy="42" rx="4" ry="2" fill="#ff9fb0"/><path d="M6 22 L58 22 L50 18 Q40 2 26 -2 Q30 10 22 18 Z" fill="#4f5878" stroke="#5b3a29" stroke-width="3"/><circle cx="48" cy="20" r="4" fill="#ffc2d1" stroke="#5b3a29" stroke-width="1.5"/></svg>';
const START: StartWeapon[] = ['spear', 'sword', 'bow', 'staff'];
const WEATHER_IC: Record<string, string> = { clear: '☀', windy: '🍃', rain: '🌧', fog: '🌫', snow: '❄' };
const EMO: Record<string, string> = {
  axe: '🪓', fairy: '✨', lute: '🪕', thunder: '⚡', arrowrain: '🏹', holy: '🔆',
  vamp: '💜', whetstone: '🪨', eagle: '🦅', fang: '🦷', hourglass: '⏳', scroll: '📜', twin: '🎯', ironboot: '🥾', heart: '❤️', potion: '🧪', shield: '🛡️', windboot: '💨', magnet: '🧲', tome: '📖', clover: '🍀',
};
const PHASE_IC: Record<string, string> = { day: '☀', dusk: '🌇', night: '🌙', dawn: '🌅' };

// ikon senjata sederhana (SVG inline, tanpa file)
const ICON: Record<string, string> = {
  spear: '<svg viewBox="0 0 64 64"><path d="M10 54 L46 18" stroke="#8a5a32" stroke-width="6" stroke-linecap="round"/><path d="M42 12 L56 8 L52 22 Z" fill="#e6ebf2" stroke="#1b1210" stroke-width="3"/><rect x="38" y="20" width="10" height="5" transform="rotate(-45 43 22)" fill="#e2422d" stroke="#1b1210" stroke-width="2"/></svg>',
  sword: '<svg viewBox="0 0 64 64"><path d="M14 50 L46 18 L52 12 L50 20 L18 52 Z" fill="#e6ebf2" stroke="#1b1210" stroke-width="3"/><path d="M12 40 L24 52" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"/><path d="M8 56 L16 48" stroke="#8a5a32" stroke-width="6" stroke-linecap="round"/></svg>',
  bow: '<svg viewBox="0 0 64 64"><path d="M16 8 Q56 32 16 56" fill="none" stroke="#8a5a32" stroke-width="6" stroke-linecap="round"/><path d="M16 8 L16 56" stroke="#fff" stroke-width="2"/><path d="M12 32 L54 32" stroke="#c99a5c" stroke-width="3"/><path d="M50 26 L58 32 L50 38 Z" fill="#e6ebf2" stroke="#1b1210" stroke-width="2"/></svg>',
  staff: '<svg viewBox="0 0 64 64"><path d="M16 60 L34 26 L42 16" stroke="#8b5a33" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M28 38 L20 32" stroke="#8b5a33" stroke-width="3" stroke-linecap="round"/><ellipse cx="18" cy="31" rx="5" ry="2.5" fill="#e9822f" transform="rotate(-30 18 31)"/><path d="M46 4 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="#ffe57a" stroke="#5b3a29" stroke-width="2"/></svg>',
};

function seenHowTo() { try { return localStorage.getItem('pow.howto') === '1'; } catch { return true; } }

export class UI {
  root = document.getElementById('ui')!;
  hud: HTMLElement; modal: HTMLElement | null = null;
  private els: Record<string, HTMLElement> = {};
  private cards: Card[] = [];
  private bannerT: any; private toastT: any;
  private debugOn = false;
  private screen: (() => void) | null = null;
  private banishMode = false;
  private goTimers: any[] = [];
  private arrows: HTMLElement[] = [];
  private v = new THREE.Vector3();

  constructor(private g: Game) {
    this.hud = h(`<div class="hud" style="display:none">
      <div class="topl"><div class="avatar">${CAT_FACE}</div><div class="bars"><div class="name" data-k="name"></div><div class="hp"><i data-k="hpbar"></i><b data-k="hptxt"></b></div><div class="xp"><i data-k="xp"></i></div></div></div>
      <div class="topc"><div class="wavebox" data-k="wavebox"><div class="wv" data-k="wave">WAVE 1</div><div class="wsub"><span data-k="wleft"></span><span class="tm" data-k="timer">00:00</span></div></div><div class="envbox"><span class="chip bio" data-k="bio" style="display:none"></span><span class="chip" data-k="phase"></span><span class="chip" data-k="weather"></span><span class="chip dg" data-k="dg" style="display:none"></span><span class="chip ev" data-k="ev" style="display:none"></span></div></div>
      <div class="topr"><div class="lvl" data-k="lvl"><small>LV</small>1</div><span class="chip" data-k="kills">0</span><span class="chip" data-k="score">0</span><span class="chip gold" data-k="gold">🪙 0</span><span class="chip yarn" data-k="yarn">🧶 0</span></div>
      <div class="wavebtns"><button class="wbtn shop" data-k="bshop"><b>🧶</b><span data-k="bshopT"></span><kbd>B</kbd></button><button class="wbtn call" data-k="bcall"><b>⏩</b><span data-k="bcallT"></span><kbd>N</kbd></button><button class="wbtn auto" data-k="bauto"><b>⟳</b><span data-k="bautoT"></span></button></div>
      <div class="biomearrow" data-k="barrow"><i></i><span data-k="barrowT"></span></div><div class="biomearrow swarmarrow" data-k="sarrow"><i></i><span data-k="sarrowT"></span></div>
      <button class="pausebtn" data-k="pbtn" aria-label="pause">II</button>
      <div class="boss" data-k="boss"><div class="nm"><span data-k="bossnm"></span> <small data-k="bossloop"></small></div><div class="bar"><i data-k="bossbar"></i></div></div>
      <div class="slots"><div class="row" data-k="wslots"></div><div class="row" data-k="rslots"></div></div>
      <div class="abil">
        <div class="ab" data-k="abQ"><div class="cd" data-k="abQcd"></div><span class="key">Q</span><span class="ico">🐾</span><span class="t" data-k="abQn"></span></div>

      </div>
      <div class="touchbtns" data-k="tb"><button data-a="dash"><b>💨</b><span></span></button><button data-a="jump"><b>⤒</b><span></span></button></div>
      <div class="dashbar" data-k="dashbar"><i data-k="dashfill"></i><span>DASH!</span></div>
      <div class="joy" data-k="joy"><i data-k="knob"></i></div>
      <div class="joyhint" data-k="joyhint"></div>
      <div class="arrows" data-k="arrows"></div>
      <div class="vignette" data-k="vig"></div>
      <div class="speedlines" data-k="sl"></div>
      <div class="pausehint" data-k="hint"></div>
    </div>`);
    this.root.appendChild(this.hud);
    this.hud.querySelectorAll('[data-k]').forEach((e) => (this.els[(e as HTMLElement).dataset.k!] = e as HTMLElement));
    this.els.banner = h(`<div class="banner comic"></div>`); this.root.appendChild(this.els.banner);
    this.els.toast = h(`<div class="toast comic"></div>`); this.root.appendChild(this.els.toast);
    this.els.bosscard = h(`<div class="bosscard"><div class="b1 comic">BOSS!</div><div class="b2 comic"></div><div class="b3 comic"></div></div>`); this.root.appendChild(this.els.bosscard);
    this.els.ult = h(`<div class="ultpanel"><div class="p p1"></div><div class="p p2"></div><div class="p p3"></div></div>`); this.root.appendChild(this.els.ult);
    this.els.deadfx = h(`<div class="deadfx"></div>`); this.root.appendChild(this.els.deadfx);
    this.els.blink = h(`<div class="blinkfx"></div>`); this.root.appendChild(this.els.blink);
    this.els.debug = h(`<div class="debug"></div>`); this.root.appendChild(this.els.debug);
    for (let k = 0; k < 6; k++) { const a = h(`<div class="arrow"><i></i></div>`); this.els.arrows.appendChild(a); this.arrows.push(a); }
    this.els.pbtn.addEventListener('click', (e) => { e.stopPropagation(); if (g.state === 'play') g.pause(); });
    const tap = (el: HTMLElement, fn: () => void) => { el.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false }); };
    tap(this.els.bshop, () => g.openShop());
    tap(this.els.bcall, () => g.callWave());
    tap(this.els.bauto, () => { g.setAutoSkip(!g.waves.autoSkip); g.audio.play('click'); this.waveBtns(); });
    this.els.tb.querySelectorAll('button').forEach((b) => b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); g.input.pressAction((b as HTMLElement).dataset.a as Action); }, { passive: false }));
    for (const [k, act] of [['abQ', 'pounce']] as [string, Action][]) {
      this.els[k].addEventListener('click', () => g.input.pressAction(act));
      this.els[k].addEventListener('touchstart', (e) => { e.preventDefault(); g.input.pressAction(act); }, { passive: false });
    }
    onLang(() => { this.hudTexts(); this.screen?.(); });
    this.hudTexts();
  }

  private hudTexts() {
    this.els.name.textContent = this.g.playerName;
    this.els.abQn.textContent = t('cat.q');
    const bs = this.els.tb.querySelectorAll('button span');
    bs[0].textContent = t('ui.dash'); bs[1].textContent = t('ui.jump');
    this.els.bshopT.textContent = t('ui.shopBtn');
    const touch = isTouch();
    this.els.hint.textContent = touch ? t('ui.touchHint') : t('ui.escHint');
    this.refreshKeyLabels();
    this.els.joyhint.textContent = t('ui.touchHint').split('·')[0].trim();
    this.slotSig = '';
  }

  private setModal(el: HTMLElement | null, screen: (() => void) | null = null) {
    if (this.modal) this.modal.remove();
    this.modal = el; this.screen = screen;
    if (el) { this.root.appendChild(el); this.els.banner.classList.remove('show'); }
  }
  hideModal() { this.setModal(null); }

  private btn(el: HTMLElement, sel: string, fn: () => void) {
    el.querySelector(sel)?.addEventListener('click', () => { this.g.unlockAudio(); this.g.audio.play('click'); fn(); });
  }

  // ---------------- layar judul ----------------
  showTitle() {
    this.hud.style.display = 'none';
    this.els.deadfx.classList.remove('on');
    this.hideBossCard();
    const best = this.g.board.best();
    const fs = !!document.documentElement.requestFullscreen && isTouch();
    const el = h(`<div class="modal title-screen">
      <div class="logo"><div class="l1">Paws of War<span class="pow">POW!</span></div><br><div class="l2">🐾 ${t('cat.role')}</div><p>${t('title.sub')}</p></div>
      <div class="panel menu-card">
        <button class="btn big" data-a="play">▶ ${t('ui.play')}</button>
        <button class="btn cream ${seenHowTo() ? '' : 'newdot'}" data-a="howto"><span class="ic">❓</span>${t('ht.btn')}</button>
        <button class="btn cream" data-a="ward"><span class="ic">👒</span>${t('ui.wardrobe')}</button>
        <button class="btn cream" data-a="board"><span class="ic">🏆</span>${t('ui.leaderboard')}</button>
        <button class="btn cream" data-a="settings"><span class="ic">⚙️</span>${t('ui.settings')}</button>
        <div class="row"><button class="btn cream small" data-a="lang">🌐 ${getLang().toUpperCase()}</button>${fs ? `<button class="btn cream small" data-a="fs">⛶ ${t('ui.fullscreen')}</button>` : ''}<button class="btn cream small" data-a="credits">${t('ui.credits')}</button></div>
      </div>
      <div class="tchips">${best ? `<div class="panel best">🏆 ${best.toLocaleString()}</div>` : ''}<div class="panel best goldc">🪙 ${this.g.wardrobe.gold.toLocaleString()}</div></div>
      <div class="panel rotatehint">📱↻ ${t('ui.rotate')}</div>
      <div class="ver">v0.9</div>
    </div>`);
    this.btn(el, '[data-a=play]', () => this.g.enterWeaponSelect());
    this.btn(el, '[data-a=ward]', () => this.g.enterWardrobe('title'));
    this.btn(el, '[data-a=howto]', () => this.showHowTo(0));
    this.btn(el, '[data-a=board]', () => this.showLeaderboard());
    this.btn(el, '[data-a=settings]', () => this.showSettings());
    this.btn(el, '[data-a=lang]', () => this.showLanguage());
    this.btn(el, '[data-a=credits]', () => this.showCredits());
    this.btn(el, '[data-a=fs]', () => { document.documentElement.requestFullscreen?.().then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => {})).catch(() => {}); });
    this.setModal(el, () => this.showTitle());
  }

  private back() { if (this.g.state === 'title') this.showTitle(); else if (this.g.state === 'paused') this.showPause(); else if (this.g.state === 'gameover') this.showGameOver(true); else this.hideModal(); }

  showWeaponSelect() {
    const el = h(`<div class="modal wsel">
      <h2>${t('ui.chooseWeapon')}</h2>
      <div class="panel namecard"><label>🐱 ${t('ui.playerName')}</label><input maxlength="12" autocomplete="off" spellcheck="false" value="${esc(this.g.playerName)}" placeholder="${t('ui.enterName')}"><span class="hint"></span></div>
      <div class="wcards"></div>
      <div class="wbtns"><button class="btn cream" data-a="back">◀ ${t('ui.back')}</button><button class="btn big" data-a="go">${t('ui.start')}</button></div>
      <div class="whint" data-k="whint">👆 ${t('ui.pickClass')} · 1–4</div>
    </div>`);
    const wrap = el.querySelector('.wcards')!;
    START.forEach((id, i) => {
      const c = h(`<div class="panel wcard" data-w="${id}" style="--d:${i * 0.07}s">
        <div class="wic">${ICON[id]}</div>
        <div class="nm">${t('w.' + id)}</div>
        <div class="tg">${t('ws.' + id)}</div>
        <div class="ds">${t('w.' + id + '.d')}</div>
        <div class="evo">★ ${t('evo.' + id)} = L8 + ${t('r.' + WEAPONS.find((w) => w.id === id)!.relic)}</div>
        <div class="k">${i + 1}</div>
      </div>`);
      c.addEventListener('click', () => { this.g.audio.play('click'); this.selectWeapon(id); });
      wrap.appendChild(c);
    });
    const inp = el.querySelector('.namecard input') as HTMLInputElement;
    const card = el.querySelector('.namecard') as HTMLElement;
    const go = el.querySelector('[data-a=go]') as HTMLButtonElement;
    const check = () => { const ok = NAME_RE.test(cleanName(inp.value)); go.disabled = !ok || !this.g.weaponPicked; el.classList.toggle('picked', this.g.weaponPicked); card.classList.toggle('bad', !ok && inp.value.length > 0); (card.querySelector('.hint') as HTMLElement).textContent = ok ? '' : t('ui.nameHint'); return ok; };
    inp.addEventListener('input', check);
    inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { inp.blur(); this.tryStart(); } });
    check();
    this.btn(el, '[data-a=back]', () => this.g.enterTitle());
    this.btn(el, '[data-a=go]', () => this.tryStart());
    this.wselCheck = check;
    this.setModal(el, () => this.showWeaponSelect());
    if (this.g.weaponPicked) this.g.previewWeapon(this.g.startWeapon); else this.g.cat.hideWeapons();
    if (!this.g.playerName) setTimeout(() => inp.focus(), 300);
  }

  /** Mulai hanya bila nama valid (PRD B7). */
  tryStart() {
    const inp = this.modal?.querySelector('.namecard input') as HTMLInputElement | null;
    const nm = cleanName(inp ? inp.value : this.g.playerName);
    if (!this.g.weaponPicked) { const w = this.modal?.querySelector('.wcards') as HTMLElement | null; w?.classList.remove('nudge'); void w?.offsetWidth; w?.classList.add('nudge'); this.g.audio.play('hurt'); return; }
    if (!NAME_RE.test(nm)) { const c = this.modal?.querySelector('.namecard'); c?.classList.remove('bad'); void (c as HTMLElement)?.offsetWidth; c?.classList.add('bad'); inp?.focus(); this.g.audio.play('hurt'); return; }
    this.g.setPlayerName(nm);
    this.g.startRun();
  }

  private wselCheck: (() => boolean) | null = null;
  selectWeapon(id: StartWeapon) {
    this.g.previewWeapon(id); this.g.weaponPicked = true;
    const wh = this.modal?.querySelector('[data-k=whint]'); if (wh) wh.textContent = '1–4 · Enter';
    this.wselCheck?.();
    this.modal?.querySelectorAll('.wcard').forEach((c) => c.classList.toggle('sel', (c as HTMLElement).dataset.w === id));
  }

  // ---------------- Lemari Pakaian (PRD D8) ----------------
  private wSlot: Slot = 'hat';
  private wSel = '';
  showWardrobe() {
    const g = this.g, W = g.wardrobe;
    this.hud.style.display = 'none';
    this.els.deadfx.classList.remove('on'); this.els.blink.className = 'blinkfx';
    const el = h(`<div class="modal wardm">
      <div class="panel wpanel">
        <div class="whead"><h2>${t('ui.wardrobe')}</h2><div class="wgold" data-k="wg">🪙 ${W.gold.toLocaleString()}</div></div>
        <div class="wtabs">${SLOTS.map((sl) => `<button class="wtab" data-s="${sl}"><span>${SLOT_IC[sl]}</span>${t('slot.' + sl)}</button>`).join('')}</div>
        <div class="witems"></div>
        <div class="wfoot"><button class="btn cream" data-a="back">◀ ${t('ui.back')}</button><button class="btn big" data-a="act"></button></div>
        <div class="wnote">${t('ui.cosmetic')}</div>
      </div>
    </div>`);
    const grid = el.querySelector('.witems') as HTMLElement;
    const act = el.querySelector('[data-a=act]') as HTMLButtonElement;
    const preview = () => { const o = { ...W.outfit }; const it = itemById(this.wSel); if (it) o[it.slot] = it.id; g.tryOutfit(o); };
    const refreshAct = () => {
      const it = itemById(this.wSel)!;
      act.classList.remove('sage', 'cream'); act.disabled = false;
      if (W.outfit[it.slot] === it.id) { act.textContent = '✓ ' + t('ui.equipped'); act.classList.add('cream'); act.disabled = true; }
      else if (W.owned.has(it.id)) { act.textContent = t('ui.equip'); act.classList.add('sage'); }
      else if (W.gold >= it.price) act.textContent = `${t('ui.buy')} · 🪙 ${it.price}`;
      else { act.textContent = `🪙 ${it.price} · ${t('ui.notEnough')}`; act.disabled = true; }
      (el.querySelector('[data-k=wg]') as HTMLElement).textContent = `🪙 ${W.gold.toLocaleString()}`;
    };
    const renderGrid = () => {
      el.querySelectorAll('.wtab').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.s === this.wSlot));
      grid.innerHTML = '';
      ITEMS.filter((i) => i.slot === this.wSlot).forEach((it, k) => {
        const own = W.owned.has(it.id), on = W.outfit[it.slot] === it.id;
        const sw = it.id === 'trail.rainbow' ? 'conic-gradient(#ff7a5c,#ffd23f,#8db48e,#8ec5e8,#b8a3e3,#ff7a5c)' : it.swatch2 ? `linear-gradient(135deg, ${it.swatch} 55%, ${it.swatch2} 55%)` : it.swatch;
        const c = h(`<div class="witem ${on ? 'on' : ''} ${this.wSel === it.id ? 'sel' : ''} ${own ? '' : 'locked'}" style="--d:${k * 0.04}s">
          <div class="wsw" style="background:${sw}"></div>
          <div class="nm">${t('it.' + it.id)}</div>
          <div class="pr">${on ? '✓ ' + t('ui.equipped') : own ? t('ui.owned') : '🪙 ' + it.price}</div>
        </div>`);
        c.addEventListener('click', () => { g.audio.play('click'); this.wSel = it.id; renderGrid(); preview(); refreshAct(); });
        grid.appendChild(c);
      });
    };
    el.querySelectorAll('.wtab').forEach((b) => b.addEventListener('click', () => {
      g.audio.play('click'); this.wSlot = (b as HTMLElement).dataset.s as Slot; this.wSel = W.outfit[this.wSlot]; renderGrid(); preview(); refreshAct();
    }));
    act.addEventListener('click', () => {
      const it = itemById(this.wSel)!;
      if (!W.owned.has(it.id)) { if (!W.buy(it.id)) { g.audio.play('hurt'); return; } g.audio.play('coin'); g.audio.play('chest'); }
      else g.audio.play('heal');
      W.equip(it.id); g.tryOutfit(W.outfit); renderGrid(); refreshAct();
    });
    this.btn(el, '[data-a=back]', () => this.closeWardrobe());
    if (!this.wSel || !itemById(this.wSel) || itemById(this.wSel)!.slot !== this.wSlot) this.wSel = W.outfit[this.wSlot];
    renderGrid(); refreshAct(); preview();
    this.setModal(el, () => this.showWardrobe());
  }
  closeWardrobe() { this.g.leaveWardrobe(); }

  // ---------------- leaderboard ----------------
  async showLeaderboard(tab: 'local' | 'global' = 'local', highlight?: string) {
    const el = h(`<div class="modal sub"><div class="panel lb">
      <h2>🏆 ${t('ui.leaderboard')}</h2>
      <div class="tabs"><button class="tab ${tab === 'local' ? 'on' : ''}" data-t="local">${t('ui.local')}</button><button class="tab ${tab === 'global' ? 'on' : ''}" data-t="global">${t('ui.global')}</button></div>
      <div class="lbody"><div class="muted">${t('ui.loading')}</div></div>
      <button class="btn" data-a="close">${t('ui.close')}</button>
    </div></div>`);
    el.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => this.showLeaderboard((b as HTMLElement).dataset.t as any, highlight)));
    this.btn(el, '[data-a=close]', () => this.back());
    this.setModal(el, () => this.showLeaderboard(tab, highlight));
    const body = el.querySelector('.lbody')!;
    const table = (rows: Entry[], hl?: string) => rows.length ? `<table><tr><th>#</th><th>${t('ui.name')}</th><th>${t('ui.score')}</th><th>${t('ui.wave')}</th><th>${t('ui.time')}</th><th>${t('ui.kills')}</th><th>${t('ui.bosses')}</th><th></th></tr>${rows.map((r, i) => `<tr class="${(hl && r.id === hl) ? 'hl' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td><b>${r.score.toLocaleString()}</b> <span class="rk rk-${rankOf(r.score)}">${rankOf(r.score)}</span></td><td>${r.wave ?? '—'}</td><td>${fmt(r.time)}</td><td>${r.kills}</td><td>${r.bosses}</td><td class="wi">${ICON[r.weapon] || ''}</td></tr>`).join('')}</table>` : `<div class="muted">${t('ui.noScores')}</div>`;
    if (tab === 'local') { body.innerHTML = table(this.g.board.local(), highlight); return; }
    const rows = await this.g.board.fetchGlobal(true);
    if (this.modal !== el) return;
    body.innerHTML = rows ? table(rows) : `<div class="muted">${t('ui.globalOff')}</div>`;
  }

  // ---------------- pengaturan ----------------
  showSettings() {
    const s = this.g.settings;
    const el = h(`<div class="modal sub"><div class="panel opts">
      <h2>⚙ ${t('ui.settings')}</h2>
      <div class="devchip">${DEVICE.mobile ? '📱 ' + t('dev.mobile') : '💻 ' + t('dev.desktop')}</div>
      <label>${t('ui.language')} <select data-o="lang">${LANGS.map((l) => `<option value="${l.code}" ${l.code === getLang() ? 'selected' : ''}>${l.label}</option>`).join('')}</select></label>
      <label>${t('ui.musicVol')} <input type="range" min="0" max="100" value="${Math.round(s.music * 100)}" data-o="music"></label>
      <label>${t('ui.sfxVol')} <input type="range" min="0" max="100" value="${Math.round(s.sfx * 100)}" data-o="sfx"></label>
      <label>${t('ui.quality')} <select data-o="tier"><option value="tinggi">${t('ui.qHigh')}</option><option value="sedang">${t('ui.qMed')}</option><option value="rendah">${t('ui.qLow')}</option></select></label>
      <label>${t('ui.reduceFlash')} <input type="checkbox" data-o="flash" ${s.flash ? 'checked' : ''}></label>
      <label>${t('ui.numbers')} <input type="checkbox" data-o="nums" ${s.nums ? 'checked' : ''}></label>
      <label>${t('ui.shake')} <input type="range" min="0" max="100" value="${Math.round(s.shake * 100)}" data-o="shake"></label>
      ${this.g.input.touch ? '' : `<button class="btn cream" data-a="keys">⌨️ ${t('ui.keybinds')}</button>`}
      <button class="btn" data-a="close">${t('ui.close')}</button>
    </div></div>`);
    const q = <T extends HTMLElement>(k: string) => el.querySelector(`[data-o=${k}]`) as T;
    q<HTMLSelectElement>('lang').addEventListener('change', (e) => setLang((e.target as HTMLSelectElement).value as Lang));
    const tier = q<HTMLSelectElement>('tier'); tier.value = this.g.q.tier;
    tier.addEventListener('change', () => { this.g.tierLocked = true; try { localStorage.setItem('pow.tierManual', '1'); } catch { /* */ } this.g.setTier(tier.value as Tier); });
    const upd = () => {
      s.music = parseInt(q<HTMLInputElement>('music').value) / 100; s.sfx = parseInt(q<HTMLInputElement>('sfx').value) / 100;
      s.flash = q<HTMLInputElement>('flash').checked; s.nums = q<HTMLInputElement>('nums').checked; s.shake = parseInt(q<HTMLInputElement>('shake').value) / 100;

      this.g.unlockAudio(); this.g.saveSettings();
    };
    el.querySelectorAll('input').forEach((i) => i.addEventListener('input', upd));
    q<HTMLInputElement>('sfx').addEventListener('change', () => this.g.audio.play('pickup'));
    this.btn(el, '[data-a=close]', () => this.back());
    this.btn(el, '[data-a=keys]', () => this.showKeybinds());
    this.setModal(el, () => this.showSettings());
  }

  // ---------------- keybind (PRD v0.6 F3) ----------------
  showKeybinds(note = '') {
    const I = this.g.input;
    const el = h(`<div class="modal sub"><div class="panel opts keybinds">
      <h2>⌨️ ${t('ui.keybinds')}</h2>
      <div class="kbnote" data-k="note">${note || t('kb.tip')}</div>
      <div class="kbgrid">${ACTIONS.map((a) => `<div class="kbrow"><span>${t('act.' + a)}</span>${[0, 1].map((k) => `<button class="kbslot ${a === 'pause' && k === 0 ? 'locked' : ''}" data-a="${a}" data-i="${k}">${keyName(I.binds[a][k])}</button>`).join('')}</div>`).join('')}</div>
      <div class="kbfoot"><button class="btn small cream" data-a="reset">↺ ${t('kb.reset')}</button><button class="btn" data-a="close">${t('ui.close')}</button></div>
    </div></div>`);
    el.querySelectorAll<HTMLButtonElement>('.kbslot').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.a as Action, i = +b.dataset.i!;
      if (a === 'pause' && i === 0) return; // Esc tetap untuk jeda
      this.g.audio.play('click');
      el.querySelectorAll('.kbslot').forEach((x) => x.classList.remove('wait'));
      b.classList.add('wait'); b.textContent = t('kb.press');
      I.capture = (code) => {
        const binds = JSON.parse(JSON.stringify(I.binds)) as Record<Action, string[]>;
        let msg = '';
        if (code === 'Escape') { this.showKeybinds(); return; }
        if (code === 'Backspace' || code === 'Delete') { if (i === 1 || (binds[a][1] && a !== 'pause')) { binds[a][i] = i === 0 ? binds[a][1] : ''; if (i === 0) binds[a][1] = ''; } }
        else {
          // bentrok: pindahkan dari aksi lain
          for (const o of ACTIONS) for (let k = 0; k < 2; k++) if (binds[o][k] === code && !(o === a && k === i)) {
            if (o === 'pause' && k === 0) { this.showKeybinds(t('kb.reserved')); return; }
            const prev = binds[a][i]; binds[o][k] = prev; msg = prev && o !== a ? t('kb.swapped', { a: t('act.' + o), k: keyName(prev) }) : t('kb.moved', { k: keyName(code), a: t('act.' + o) });
          }
          binds[a][i] = code;
        }
        I.setBinds(binds); this.refreshKeyLabels(); this.g.audio.play('pickup');
        this.showKeybinds(msg);
      };
    }));
    this.btn(el, '[data-a=reset]', () => { I.setBinds(JSON.parse(JSON.stringify(DEFAULT_BINDS))); this.refreshKeyLabels(); this.showKeybinds(t('kb.resetDone')); });
    this.btn(el, '[data-a=close]', () => { I.capture = null; this.showSettings(); });
    this.setModal(el, () => this.showKeybinds());
  }
  /** label tombol di HUD mengikuti keybind */
  refreshKeyLabels() {
    const B = this.g.input.binds;
    const set = (sel: string, a: Action) => { const e = this.root.querySelector(sel); if (e) e.textContent = keyName(B[a][0] || B[a][1]); };
    set('[data-k=abQ] .key', 'pounce'); set('[data-k=bshop] kbd', 'shop'); set('[data-k=bcall] kbd', 'call');
    if (!this.g.input.touch) this.els.hint.textContent = `${keyName(B.pause[0])} = ${t('act.pause')} · ${keyName(B.cursor[0])} = ${t('act.cursor')} · ${keyName(B.dash[0])} = ${t('act.dash')}`;
  }

  showLanguage() {
    const el = h(`<div class="modal sub"><div class="panel langs"><h2>🌐 ${t('ui.language')}</h2>
      ${LANGS.map((l) => `<button class="btn ${l.code === getLang() ? '' : 'cream'}" data-l="${l.code}">${l.label}</button>`).join('')}
      <button class="btn small cream" data-a="close">${t('ui.close')}</button></div></div>`);
    el.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { this.g.audio.play('click'); setLang((b as HTMLElement).dataset.l as Lang); this.back(); }));
    this.btn(el, '[data-a=close]', () => this.back());
    this.setModal(el, () => this.showLanguage());
  }

  showCredits() {
    const el = h(`<div class="modal sub"><div class="panel credits"><h2>${t('ui.credits')}</h2>
      <div class="ctext">${esc(t('ui.creditsText')).replace(/\n/g, '<br>')}</div>
      <button class="btn" data-a="close">${t('ui.close')}</button></div></div>`);
    this.btn(el, '[data-a=close]', () => this.back());
    this.setModal(el, () => this.showCredits());
  }

  // ---------------- HUD ----------------
  showHud() {
    this.hideModal();
    this.els.deadfx.classList.remove('on');
    this.hud.style.display = 'block';
    const touch = isTouch();
    this.els.tb.classList.toggle('show', touch);
    this.els.joyhint.classList.toggle('show', touch);
    this.hud.classList.toggle('touch', touch);
    this.hudTexts();
  }

  banner(text: string) {
    const b = this.els.banner;
    b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), 2200);
  }
  toast(text: string) {
    const b = this.els.toast;
    b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => b.classList.remove('show'), 2600);
  }

  bossCard(name: string, loop: number) {
    const c = this.els.bosscard;
    (c.children[1] as HTMLElement).textContent = name;
    (c.children[2] as HTMLElement).textContent = loop > 1 ? '★'.repeat(Math.min(5, loop - 1)) : '';
    c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
    this.g.audio.play('stamp');
    setTimeout(() => c.classList.remove('go'), 2600);
  }
  hideBossCard() { this.els.bosscard.classList.remove('go'); }

  private evKind: string | null = null;
  eventBadge(kind: string | null, warn: boolean) {
    this.evKind = kind;
    const e = this.els.ev; e.style.display = kind ? '' : 'none';
    if (kind) e.dataset.w = warn ? '1' : '';
  }

  panel(a: string, b: string, c: string) {
    const u = this.els.ult;
    (u.children[0] as HTMLElement).textContent = a; (u.children[1] as HTMLElement).textContent = b; (u.children[2] as HTMLElement).textContent = c;
    u.classList.remove('go'); void u.offsetWidth; u.classList.add('go');
  }
  hidePanel() { this.els.ult.classList.remove('go'); }

  hurtFlash() {
    const v = this.els.vig;
    v.style.boxShadow = 'inset 0 0 120px 40px rgba(226,34,26,.55)';
    setTimeout(() => (v.style.boxShadow = 'inset 0 0 120px 30px rgba(226,34,26,0)'), 120);
  }
  speedLines() { const s = this.els.sl; s.classList.remove('go'); void s.offsetWidth; s.classList.add('go'); }

  // ---------------- kartu ----------------
  private cardInfo(c: Card) {
    let name = '', tag = '', desc = '', color = '#a2392a', icon = '', type = '';
    if (c.kind === 'weapon') {
      const d = WEAPONS.find((w) => w.id === c.id)!;
      name = t('w.' + c.id); color = d.color; type = t('card.weapon');
      tag = c.isNew ? t('ui.new') : t('card.lv', { a: c.lv, b: Math.min(8, c.lv + (c.rarity >= 3 ? 2 : 1)) });
      desc = c.isNew ? t('w.' + c.id + '.d') : lvText(d.levels[c.lv - 1], c.id) + (c.rarity >= 3 && c.lv < 7 ? ' · +2 LV!' : '');
      icon = ICON[c.id] || `<b>${EMO[c.id] || name.slice(0, 2)}</b>`;
    } else if (c.kind === 'relic') {
      const r = RELICS.find((x) => x.id === c.id)!;
      name = t('r.' + c.id); type = t('card.relic');
      tag = c.lv ? t('card.lv', { a: c.lv, b: c.lv + 1 }) : t('ui.new');
      desc = c.id === 'vamp' ? t('rd.vamp', { v: Math.round(VAMP[Math.min(3, c.lv + 1)].pct * 100), c: VAMP[Math.min(3, c.lv + 1)].cap }) : relicDesc(r, RAR_M[c.rarity]); color = c.id === 'vamp' ? '#8a3fd1' : '#2f5fb8';
      icon = `<b>${EMO[c.id] || name.slice(0, 2)}</b>`;
    } else if (c.kind === 'evo') {
      name = t('evo.' + c.id); type = t('ui.evo'); tag = t('w.' + c.id) + ' → ★'; desc = t('evo.d'); color = '#ffd23f';
      icon = ICON[c.id];
    } else { name = t('food.fish'); type = t('card.food'); tag = '🐟'; desc = t('food.fish.d'); color = '#e08a3a'; icon = '<b>🐟</b>'; }
    return { name, tag, desc, color, icon, type };
  }

  private renderCards(el: HTMLElement, cards: Card[]) {
    this.cards = cards;
    const wrap = el.querySelector('.cards')!;
    cards.forEach((c, i) => {
      const info = this.cardInfo(c);
      const card = h(`<div class="panel card r-${c.rarity} ${c.kind === 'evo' ? 'evo' : ''} ${c.id === 'vamp' ? 'rel-vamp' : ''}" style="--r:${(i - 1) * 2.5}deg;animation-delay:${i * 0.06}s">
        ${c.isNew && c.kind !== 'evo' ? `<div class="new">${t('ui.new')}</div>` : ''}
        <div class="rar rb-${c.rarity}">${t('rar.' + c.rarity)}</div>
        <div class="ic" style="background-color:${info.color}">${info.icon}<span class="ty comic">${info.type}</span></div>
        <div class="nm">${info.name}</div>
        <div class="tg">${info.tag}</div>
        <div class="ds">${info.desc}</div>
        <div class="k">${i + 1}</div>
      </div>`);
      card.addEventListener('click', () => this.pick(c));
      wrap.appendChild(card);
    });
  }
  private pick(c: Card) {
    if (this.banishMode) { this.banishMode = false; this.g.banish(c); return; }
    this.g.chooseCard(c);
  }

  showLevelUp(cards: Card[]) {
    this.banishMode = false;
    const el = h(`<div class="modal"><div class="lvwrap">
      <h2>${t('ui.levelUp', { n: this.g.level - this.g.pendingLevels + 1 })}</h2>
      <div class="cards"></div>
      <div class="cbtns"><button class="btn small sky" data-a="reroll">🎲 ${t('ui.reroll')} (${this.g.rerolls})</button><button class="btn small berry" data-a="banish">✖ ${t('ui.banish')} (${this.g.banishes})</button><button class="btn small cream" data-a="skip">${t('ui.skip')} (+30 XP)</button></div>
    </div></div>`);
    this.renderCards(el, cards);
    const rr = el.querySelector('[data-a=reroll]') as HTMLButtonElement; if (this.g.rerolls <= 0) rr.disabled = true;
    const bn = el.querySelector('[data-a=banish]') as HTMLButtonElement; if (this.g.banishes <= 0) bn.disabled = true;
    rr.addEventListener('click', () => this.g.reroll());
    bn.addEventListener('click', () => { this.banishMode = !this.banishMode; el.classList.toggle('banishing', this.banishMode); });
    el.querySelector('[data-a=skip]')!.addEventListener('click', () => this.g.skipCard());
    this.setModal(el, () => this.showLevelUp(this.cards));
  }

  showChest(cards: Card[], kind: number, picks: number) {
    this.banishMode = false;
    const names = ['🪵', '🥈', '🥇'];
    const el = h(`<div class="modal chestm k${kind}"><div class="rays"></div><div class="lvwrap">
      <h2>${names[kind]} ${t('ui.chest')}</h2>
      <div class="pickn comic">${t('ui.pickN', { n: picks })}</div>
      <div class="cards"></div>
      <div class="cbtns"><button class="btn small cream" data-a="skip">${t('ui.skip')}</button></div>
    </div></div>`);
    this.renderCards(el, cards);
    el.querySelector('[data-a=skip]')!.addEventListener('click', () => this.g.skipCard());
    this.setModal(el, () => this.showChest(this.cards, kind, picks));
  }
  pickIndex(i: number) { if (this.cards[i]) this.pick(this.cards[i]); }

  showPause() {
    const g = this.g;
    const ws = g.weapons.map((w) => `${w.evolved ? '★ ' + t('evo.' + w.def.id) : t('w.' + w.def.id)} <b>L${w.level}</b>`).join(', ');
    const rs = Object.entries(g.relics).map(([id, l]) => `${t('r.' + id)} <b>L${l}</b>`).join(', ') || '—';
    const s = g.stats;
    const el = h(`<div class="modal result"><div class="panel"><h2>${t('ui.paused')}</h2>
      <div class="pausebuild"><b>${t('ui.weapon')}:</b> ${ws}<br><b>${t('ui.relics')}:</b> ${rs}<br><b>${t('ui.stats')}:</b> DMG ×${s.dmg.toFixed(2)} · AREA ×${s.area.toFixed(2)} · CD ×${s.cd.toFixed(2)} · CRIT ${(s.crit * 100).toFixed(0)}% · ARMOR ${s.armor} · SPD ×${s.speed.toFixed(2)}<br>${t('cat.passive')}</div>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><button class="btn" data-a="go">▶ ${t('ui.resume')}</button><button class="btn cream" data-a="set">⚙️ ${t('ui.settings')}</button><button class="btn cream" data-a="howto">❓ ${t('ht.btn')}</button><button class="btn cream" data-a="menu">${t('ui.menu')}</button></div></div></div>`);
    this.btn(el, '[data-a=go]', () => g.resume());
    this.btn(el, '[data-a=set]', () => this.showSettings());
    this.btn(el, '[data-a=howto]', () => this.showHowTo(0));
    this.btn(el, '[data-a=menu]', () => { g.music.setPaused(false); g.enterTitle(); });
    this.setModal(el, () => this.showPause());
  }

  // ---------------- Cara Bermain (PRD v0.7) ----------------
  showHowTo(page: number) {
    try { localStorage.setItem('pow.howto', '1'); } catch { /* */ }
    const B = this.g.input.binds, K = (a: Action) => `<kbd>${keyName(B[a][0] || B[a][1])}</kbd>`, touch = this.g.input.touch;
    const ctrl = touch
      ? `<li>🕹️ ${t('ht.tMove')}</li><li>👆 ${t('ht.tCam')}</li><li>🔘 ${t('ht.tBtns')}</li><li>⏸ ${t('ht.tPause')}</li>`
      : `<li>${K('up')}${K('left')}${K('down')}${K('right')} ${t('ht.move')}</li><li>🖱️ ${t('ht.cam', { k: keyName(B.cursor[0]) })}</li><li>${K('jump')} ${t('act.jump')} · ${K('dash')} ${t('act.dash')} · ${K('pounce')} ${t('act.pounce')}</li><li>${K('shop')} ${t('act.shop')} · ${K('call')} ${t('act.call')} · ${K('pause')} ${t('act.pause')}</li><li class="mut">${t('ht.rebind')}</li>`;
    const pages: [string, string, string][] = [
      ['🎯', t('ht.p1t'), `<p>${t('ht.p1')}</p>`],
      ['🎮', t('ht.p2t'), `<ul>${ctrl}</ul>`],
      ['🌊', t('ht.p3t'), `<ul><li>${t('ht.p3a')}</li><li>${t('ht.p3b')}</li><li>${t('ht.p3c')}</li><li>${t('ht.p3d')}</li></ul>`],
      ['⭐', t('ht.p4t'), `<ul><li>${t('ht.p4a')}</li><li>${t('ht.p4b')}</li><li>${t('ht.p4c')}</li></ul>`],
      ['🧶', t('ht.p5t'), `<ul><li>${t('ht.p5a')}</li><li>${t('ht.p5b')}</li><li>${t('ht.p5c')}</li></ul>`],
      ['👑', t('ht.p6t'), `<ul><li>${t('ht.p6a')}</li><li>${t('ht.p6b')}</li><li>${t('ht.p6c')}</li></ul>`],
      ['💡', t('ht.p7t'), `<ul><li>${t('ht.p7a')}</li><li>${t('ht.p7b')}</li><li>${t('ht.p7c')}</li><li>${t('ht.p7d')}</li></ul>`],
    ];
    page = Math.max(0, Math.min(pages.length - 1, page));
    const [ic, ti, body] = pages[page];
    const el = h(`<div class="modal sub"><div class="panel howto">
      <div class="htic">${ic}</div><h2>${ti}</h2>
      <div class="htbody">${body}</div>
      <div class="htdots">${pages.map((_, i) => `<i class="${i === page ? 'on' : ''}" data-p="${i}"></i>`).join('')}</div>
      <div class="htnav"><button class="btn cream small" data-a="prev" ${page === 0 ? 'disabled' : ''}>◀</button><button class="btn" data-a="close">${t('ui.close')}</button><button class="btn small" data-a="next" ${page === pages.length - 1 ? 'disabled' : ''}>▶</button></div>
    </div></div>`);
    this.btn(el, '[data-a=prev]', () => this.showHowTo(page - 1));
    this.btn(el, '[data-a=next]', () => this.showHowTo(page + 1));
    el.querySelectorAll<HTMLElement>('.htdots i').forEach((d) => d.addEventListener('click', () => this.showHowTo(+d.dataset.p!)));
    this.btn(el, '[data-a=close]', () => this.back());
    this.setModal(el, () => this.showHowTo(page));
  }

  // ---------------- GAME OVER flashy ----------------
  savedName() { return this.g.playerName || t('cat.name'); }
  typing() { return document.activeElement?.tagName === 'INPUT'; }

  /** kedip komik saat pemain tumbang (PRD D7): hitam halftone → putih → hitam, 70 ms per kilat */
  comicBlink(soft: boolean) {
    const b = this.els.blink;
    if (soft) { b.className = 'blinkfx soft'; setTimeout(() => (b.className = 'blinkfx'), 450); return; }
    const seq = ['k', 'w', 'k', ''];
    seq.forEach((c, i) => setTimeout(() => (b.className = 'blinkfx' + (c ? ' ' + c : '')), i * 70));
  }

  dying() {
    this.els.deadfx.classList.add('on');
    this.els.deadfx.classList.toggle('soft', this.g.settings.flash);
    this.hud.style.display = 'none';
    this.hideBossCard(); this.hidePanel();
  }

  showGameOver(instant = false) {
    const g = this.g;
    const e = g.lastEntry!;
    const rank = rankOf(e.score);
    const isRecord = e.score > g.prevBest;
    const soft = g.settings.flash;
    const letters = t('ui.gameOver').split('').map((c, i) => c === ' ' ? '<span class="sp"></span>' : `<span style="--i:${i}">${esc(c)}</span>`).join('');
    const sc = (ic: string, lb: string, n: number, f = '', i = 0) => `<div class="panel gstat" style="--d:${1.15 + i * 0.07}s"><div class="gi">${ic}</div><span>${lb}</span><b data-n="${n}" ${f ? `data-f="${f}"` : ''}>0</b></div>`;
    const el = h(`<div class="modal gameover cozy ${soft ? 'soft' : ''} ${instant ? 'skip' : ''}">
      <div class="rays"></div>
      <div class="go-head"><div class="go-skull">${SKULL}</div><div class="go-title">${letters}</div></div>
      <div class="go-sub">${t('go.ghost')}</div>
      <div class="go-panel">
        <div class="go-stats">
          ${sc('🌊', t('ui.wave'), e.wave ?? 0, '', 0)}${sc('⏱️', t('ui.time'), e.time, 'time', 1)}${sc('💀', t('ui.kills'), e.kills, '', 2)}${sc('👑', t('ui.bosses'), e.bosses, '', 3)}
        </div>
        <div class="panel go-score">
          <div class="tot"><span>${t('ui.score')}</span><b data-n="${e.score}">0</b></div>
          <div class="gold"><span>${t('ui.goldEarned')}</span><b data-n="${g.lastGold}" data-f="gold">0</b><small>🪙 ${g.wardrobe.gold.toLocaleString()}</small></div>
          <div class="stamp rk-${rank}"><small>${t('ui.rank')}</small>${rank}</div>
        </div>
        ${isRecord ? `<div class="newrec">★ ${t('ui.newRecord')} ★</div>` : ''}
        <div class="panel namebox"><input maxlength="12" value="${esc(e.name)}" placeholder="${t('ui.enterName')}"><button class="btn small" data-a="save">${t('ui.save')}</button><span class="saved"></span></div>
        <div class="go-btns"><button class="btn big" data-a="retry">↻ ${t('ui.retry')} <small>(Enter)</small></button><button class="btn sky" data-a="ward">👒 ${t('ui.wardrobe')}</button><button class="btn cream" data-a="board">🏆 ${t('ui.leaderboard')}</button><button class="btn cream" data-a="menu">${t('ui.menu')}</button></div>
        <div class="go-tip">${t('go.tip')}</div>
      </div>
    </div>`);
    this.btn(el, '[data-a=ward]', () => { this.goTimers.forEach(clearTimeout); this.goTimers = []; this.g.enterWardrobe('gameover'); });
    this.btn(el, '[data-a=retry]', () => this.goAction('retry'));
    this.btn(el, '[data-a=menu]', () => this.goAction('menu'));
    this.btn(el, '[data-a=board]', () => this.goAction('board'));
    const inp = el.querySelector('input')!;
    const saved = el.querySelector('.saved') as HTMLElement;
    const save = async () => {
      const nm = cleanName(inp.value);
      if (!NAME_RE.test(nm)) { saved.textContent = '✗'; return; }
      g.setPlayerName(nm);
      e.name = nm; g.board.rename(e.id!, nm);
      saved.textContent = t('ui.saved');
      if (g.board.globalOk === null) await g.board.fetchGlobal();
      if (g.debugRun) { saved.textContent = `${t('ui.saved')} (${t('ui.local')})`; g.audio.play('record'); return; }
      if (g.board.globalOk) {
        const r = await g.board.submit(e);
        saved.textContent = r.ok ? `${t('ui.saved')} ${t('ui.global')} #${(r.rank ?? -1) + 1}` : `${t('ui.saved')} (${t('ui.local')})`;
      }
      g.audio.play('record');
    };
    el.querySelector('[data-a=save]')!.addEventListener('click', save);
    inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { save(); inp.blur(); } });
    el.addEventListener('pointerdown', (ev) => { if (!(ev.target as HTMLElement).closest('.go-panel .btn, .go-panel input')) this.skipGameOver(); });
    this.setModal(el, null);
    this.goTimers.forEach(clearTimeout); this.goTimers = [];
    if (instant) { this.finishCounts(); return; }
    // hentakan huruf + hitung naik + stempel rank
    const n = t('ui.gameOver').length;
    for (let i = 0; i < n; i++) this.goTimers.push(setTimeout(() => g.audio.play('tick'), 300 + i * 60));
    this.goTimers.push(setTimeout(() => g.audio.play('pop'), 150));
    this.goTimers.push(setTimeout(() => this.countUp(), 1300));
    if (g.lastGold > 0) this.goTimers.push(setTimeout(() => g.audio.play('coin'), 2300));
    this.goTimers.push(setTimeout(() => { g.audio.play('stamp'); if (!soft) g.fx.shake(0.3); }, 2450));
    if (isRecord) this.goTimers.push(setTimeout(() => g.audio.play('record'), 2750));
  }

  private countUp() {
    const els = this.modal?.querySelectorAll('.go-panel b[data-n]') as NodeListOf<HTMLElement> | undefined;
    if (!els) return;
    const t0 = performance.now(), dur = 1000;
    let lastTick = 0;
    const stepf = () => {
      if (!this.modal?.classList.contains('gameover') || this.modal.classList.contains('skip')) return;
      const k = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      els.forEach((b) => { const v = Math.floor(parseInt(b.dataset.n!) * e); b.textContent = b.dataset.f === 'time' ? fmt(v) : b.dataset.f === 'gold' ? '+' + v.toLocaleString() : v.toLocaleString(); });
      if (performance.now() - lastTick > 70 && k < 1) { lastTick = performance.now(); this.g.audio.play('tick'); }
      if (k < 1) requestAnimationFrame(stepf);
    };
    requestAnimationFrame(stepf);
  }
  private finishCounts() {
    (this.modal?.querySelectorAll('.go-panel b[data-n]') as NodeListOf<HTMLElement> | undefined)?.forEach((b) => { const v = parseInt(b.dataset.n!); b.textContent = b.dataset.f === 'time' ? fmt(v) : b.dataset.f === 'gold' ? '+' + v.toLocaleString() : v.toLocaleString(); });
  }
  skipGameOver() {
    if (!this.modal?.classList.contains('gameover') || this.modal.classList.contains('skip')) return;
    this.goTimers.forEach(clearTimeout); this.goTimers = [];
    this.modal.classList.add('skip');
    this.finishCounts();
  }
  goAction(a: 'retry' | 'menu' | 'board') {
    this.goTimers.forEach(clearTimeout); this.goTimers = [];
    if (a === 'retry') this.g.startRun();
    else if (a === 'menu') this.g.enterTitle();
    else this.showLeaderboard('local', this.g.lastEntry?.id);
  }

  toggleDebug() { this.debugOn = !this.debugOn; this.els.debug.style.display = this.debugOn ? 'block' : 'none'; }

  // ---------------- update HUD ----------------
  private slotSig = '';
  updateHud(slow: boolean) {
    const g = this.g;
    if (this.hud.style.display === 'none') return;
    this.els.hpbar.style.width = `${(g.hp / g.maxHp) * 100}%`;
    this.els.xp.style.width = `${(g.xp / g.xpNext) * 100}%`;
    this.els.abQcd.style.setProperty('--p', `${Math.max(0, g.pounceCd / CAT.pounceCd) * 100}%`);
    this.updateArrows();
    this.updateBiomeArrow(); this.updateSwarmArrow();
    // bar dash di bawah kaki kucing (PRD D3)
    const db = this.els.dashbar;
    if (g.dashCd > 0 || g.dashFull > 0) {
      this.v.set(g.rp.x, g.rp.y, g.rp.z).project(g.camera);
      db.style.display = 'block';
      db.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * window.innerWidth - 32}px, ${(-this.v.y * 0.5 + 0.5) * window.innerHeight + 14}px)`;
      this.els.dashfill.style.width = `${Math.max(0, 1 - g.dashCd / 2.5) * 100}%`;
      db.classList.toggle('full', g.dashCd <= 0);
      db.style.opacity = g.dashCd <= 0 ? String(Math.min(1, g.dashFull / 0.3)) : '1';
    } else db.style.display = 'none';
    const tbDash = this.els.tb.querySelector('[data-a=dash]') as HTMLElement | null;
    if (tbDash) tbDash.style.setProperty('--p', `${Math.max(0, g.dashCd / 2.5) * 100}%`);
    // joystick visual (sentuh)
    const J = g.input.joy;
    if (J.active) { this.els.joy.style.display = 'block'; this.els.joy.style.transform = `translate(${J.ox}px, ${J.oy}px)`; this.els.knob.style.transform = `translate(${J.x * 34}px, ${J.y * 34}px)`; this.els.joyhint.classList.remove('show'); }
    else this.els.joy.style.display = 'none';
    if (!slow) return;
    this.els.hptxt.textContent = `${Math.ceil(g.hp)}/${Math.round(g.maxHp)}`;
    this.els.timer.textContent = fmt(g.time);
    // wave (PRD v0.5 E4)
    const W = g.waves;
    const wn = Math.max(1, W.highest);
    if (this.els.wave.dataset.n !== String(wn) + getLang()) { this.els.wave.dataset.n = String(wn) + getLang(); this.els.wave.innerHTML = `<small>${t('ui.wave')}</small><b>${wn}</b>`; }
    this.els.wavebox.classList.toggle('isboss', !!W.top?.boss);
    this.els.wleft.textContent = W.inBreak ? t('ui.nextWave', { n: W.highest + 1, s: Math.max(0, Math.ceil(W.breakT)) }) : t('ui.waveLeft', { n: W.remaining });
    this.els.yarn.textContent = `🧶 ${g.yarn.toLocaleString()}`;
    this.waveBtns();
    const reg = regionAt(g.p.x, g.p.z);
    if (reg >= 0) { this.els.bio.style.display = ''; this.els.bio.textContent = `${BIOME_IC[BIOMES[reg]]} ${t('biome.' + BIOMES[reg])}`; } else this.els.bio.style.display = 'none';
    this.els.lvl.innerHTML = `<small>LV</small>${g.level}`;
    this.els.kills.textContent = `💀 ${g.kills}`;
    this.els.score.textContent = `⭐ ${g.score().toLocaleString()}`;
    this.els.gold.textContent = `🪙 ${g.goldRun}`;
    this.els.phase.textContent = `${PHASE_IC[g.env.phase]} ${t('phase.' + g.env.phase)}`;
    this.els.weather.textContent = `${WEATHER_IC[g.env.weather]} ${t('weather.' + g.env.weather)}`;
    const dg = g.env.dungeon > 0.5; this.els.dg.style.display = dg ? '' : 'none'; if (dg) this.els.dg.textContent = `💎 ${t('ui.dungeon')}`;
    if (this.evKind) { const ic: Record<string, string> = { tornado: '🌪️', tsunami: '🌊', meteor: '☄️' }; const r = g.disasters.remain(); this.els.ev.textContent = `${ic[this.evKind]} ${t('dis.' + this.evKind)}${r ? ' ' + r + 's' : ''}`; }
    const bi = g.enemies.bossIndex;
    if (bi >= 0) {
      this.els.boss.style.display = 'block';
      this.els.bossbar.style.width = `${Math.max(0, g.enemies.hp[bi] / g.enemies.maxhp[bi]) * 100}%`;
      this.els.bossnm.textContent = g.bossName();
      this.els.bossloop.textContent = g.curLoop > 1 ? '★'.repeat(Math.min(5, g.curLoop - 1)) : '';
      this.els.boss.classList.toggle('enraged', g.enemies.bossEnraged);
    } else this.els.boss.style.display = 'none';
    const sig = g.weapons.map((w) => w.def.id + w.level + (w.evolved ? '*' : '') + 't' + w.tier).join() + '|' + JSON.stringify(g.relics);
    if (sig !== this.slotSig) {
      this.slotSig = sig;
      let ws = '';
      for (let i = 0; i < g.maxWeapons; i++) {
        const w = g.weapons[i];
        ws += w ? `<div class="slot ${w.evolved ? 'evo' : ''} ${w.tier >= 5 ? 'tmax' : ''}" title="${t('w.' + w.def.id)}"><div class="sw" style="background:${w.def.color}"></div>${ICON[w.def.id] ? `<div class="si">${ICON[w.def.id]}</div>` : `<span class="em">${EMO[w.def.id] || ''}</span>`}<u>${w.evolved ? '★' : w.level}</u>${w.tier ? `<i class="tr">${['I', 'II', 'III', 'IV', 'V'][w.tier - 1]}</i>` : ''}</div>` : `<div class="slot empty"></div>`;
      }
      this.els.wslots.innerHTML = ws;
      let rs = ''; const keys = Object.keys(g.relics);
      for (let i = 0; i < g.maxRelics; i++) { const k = keys[i]; rs += k ? `<div class="slot rel" title="${t('r.' + k)}"><div class="sw" style="background:#2f5fb8"></div><span class="em">${EMO[k] || ''}</span><u>${g.relics[k]}</u></div>` : `<div class="slot empty"></div>`; }
      this.els.rslots.innerHTML = rs;
    }
    if (this.debugOn) {
      const info = g.renderer.info;
      this.els.debug.textContent = `FPS ${(1000 / Math.max(1, g.frameMs)).toFixed(0)} | ${g.frameMs.toFixed(1)} ms | sim ${g.simMs.toFixed(2)} ms | enemies ${g.enemies.aliveCount} | draw ${info.render.calls} | tri ${(info.render.triangles / 1000).toFixed(0)}k | px ${g.renderer.getPixelRatio().toFixed(2)} | tier ${g.q.tier} | ${DEVICE.label}${DEVICE.fpsCap ? ' cap' + DEVICE.fpsCap : ''} | enemy cap ${(g.capScale * 100).toFixed(0)}% | ${g.env.weather} ${g.env.night.toFixed(2)}`;
    }
  }

  private waveSig = '';
  /** tombol toko / panggil / auto (PRD v0.5 E3) */
  waveBtns() {
    const g = this.g, W = g.waves;
    const can = W.inBreak || W.canCall();
    const sig = `${can}|${W.inBreak}|${W.autoSkip}|${getLang()}|${g.yarn >= 40}`;
    if (sig === this.waveSig) return;
    this.waveSig = sig;
    this.els.bcall.classList.toggle('on', can);
    this.els.bcallT.textContent = W.inBreak ? t('ui.startNow') : t('ui.call');
    this.els.bauto.classList.toggle('on', W.autoSkip);
    this.els.bautoT.textContent = `${t('ui.auto')} ${W.autoSkip ? 'ON' : 'OFF'}`;
    this.els.bshop.classList.toggle('pulse', W.inBreak && g.yarn >= 40);
  }
  waveBanner(n: number, boss: boolean) {
    const b = h(`<div class="wavebanner ${boss ? 'boss' : ''}"><div class="wcard"><small>${t('ui.wave')}</small><b>${n}</b>${boss ? `<span class="tag">💀 BOSS!</span>` : ''}</div></div>`);
    this.root.appendChild(b); setTimeout(() => b.remove(), 1900);
  }
  waveClear(n: number, yarn: number) {
    const b = h(`<div class="wavebanner clear"><div class="wcard"><span class="ok">✓</span><em>${t('banner.waveClear', { n })}</em><span class="yarn">+${yarn} 🧶</span></div></div>`);
    this.root.appendChild(b); setTimeout(() => b.remove(), 2000);
  }
  /** banner Luapan Kawanan (PRD v0.6 F4) */
  swarmBanner(title: string, sub: string) {
    const b = h(`<div class="wavebanner swarmb"><div class="wcard"><span class="tag">🦇 ${esc(title)}</span><em>${esc(sub)}</em></div></div>`);
    this.root.appendChild(b); setTimeout(() => b.remove(), 2600);
  }
  private updateSwarmArrow() {
    const g = this.g, a = g.swarmArrow, el = this.els.sarrow;
    if (!a || g.state !== 'play') { el.style.display = 'none'; return; }
    const W = window.innerWidth, H = window.innerHeight;
    this.v.set(a.x, 1, a.z).project(g.camera);
    let x = this.v.x, y = -this.v.y; if (this.v.z > 1) { x = -x; y = -y; }
    const m = Math.max(Math.abs(x) / 0.82, Math.abs(y) / 0.72, 1); x /= m; y /= m;
    el.style.display = 'flex';
    el.style.transform = `translate(${(x * 0.5 + 0.5) * W}px, ${(y * 0.5 + 0.5) * H}px)`;
    (el.querySelector('i') as HTMLElement).style.transform = `rotate(${Math.atan2(y, x)}rad)`;
    this.els.sarrowT.textContent = `🦇 ${t('swarm.short')}`;
  }
  /** panah ke bioma yang baru terbuka (PRD E8) */
  private updateBiomeArrow() {
    const g = this.g, a = g.biomeArrow, el = this.els.barrow;
    if (!a) { el.style.display = 'none'; return; }
    const d = Math.hypot(a.x - g.p.x, a.z - g.p.z);
    if (d < 30) { g.biomeArrow = null; el.style.display = 'none'; return; }
    const W = window.innerWidth, H = window.innerHeight;
    this.v.set(a.x, 1, a.z).project(g.camera);
    let x = this.v.x, y = -this.v.y; if (this.v.z > 1) { x = -x; y = -y; }
    const m = Math.max(Math.abs(x) / 0.8, Math.abs(y) / 0.7, 1); x /= m; y /= m;
    el.style.display = 'flex';
    el.style.transform = `translate(${(x * 0.5 + 0.5) * W}px, ${(y * 0.5 + 0.5) * H}px)`;
    (el.querySelector('i') as HTMLElement).style.transform = `rotate(${Math.atan2(y, x)}rad)`;
    this.els.barrowT.textContent = `${BIOME_IC[BIOMES[a.reg]]} ${t('biome.' + BIOMES[a.reg])} · ${Math.round(d)} m`;
  }

  // ---------------- Toko Benang (PRD v0.5 E5) ----------------
  showShop() {
    const g = this.g;
    const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);
    const el = h(`<div class="modal shopm"><div class="panel shoppanel">
      <div class="shead"><h2>🧶 ${t('ui.shop')}</h2><div class="yb" data-k="yb">🧶 ${g.yarn.toLocaleString()}</div></div>
      <div class="ssub">${t('ui.shopTip')}</div>
      <div class="scards"></div>
      <div class="sitems"></div>
      <div class="sfoot"><button class="btn sky" data-a="call">⏩ ${g.waves.inBreak ? t('ui.startNow') : t('ui.call')}</button><button class="btn big" data-a="close">${t('ui.close')} <small>(${keyName(g.input.binds.shop[0] || g.input.binds.shop[1])})</small></button></div>
    </div></div>`);
    const cards = el.querySelector('.scards') as HTMLElement, items = el.querySelector('.sitems') as HTMLElement;
    const render = () => {
      (el.querySelector('[data-k=yb]') as HTMLElement).textContent = `🧶 ${g.yarn.toLocaleString()}`;
      cards.innerHTML = '';
      g.weapons.forEach((w, k) => {
        const max = w.tier >= 5, price = max ? 0 : TIER_COST[w.tier];
        const nx = w.tier + 1;
        const eff = max ? t('tier.max') : nx === 3 ? (w.projTier ? t('tier.3p') : t('tier.3a')) : t('tier.' + nx);
        const c = h(`<div class="panel card scard ${max ? 'max' : ''} ${!max && g.yarn < price ? 'poor' : ''}" style="--d:${k * 0.05}s">
          <div class="sw" style="background:${w.def.color}"></div>
          <div class="ic">${ICON[w.def.id] || `<b>${EMO[w.def.id] || ''}</b>`}</div>
          <div class="nm">${w.evolved ? '★ ' + t('evo.' + w.def.id) : t('w.' + w.def.id)}</div>
          <div class="st">${stars(w.tier)}</div>
          <div class="ef">${max ? '' : `${t('shop.tier')} ${['I', 'II', 'III', 'IV', 'V'][w.tier]}: `}${eff}</div>
          <button class="btn small ${max ? 'cream' : ''}" ${max || g.yarn < price ? 'disabled' : ''}>${max ? t('tier.maxBtn') : `${t('ui.buy')} · 🧶 ${price}`}</button>
        </div>`);
        c.querySelector('button')!.addEventListener('click', () => { if (g.shopBuy(w.def.id)) { this.slotSig = ''; render(); } });
        cards.appendChild(c);
      });
      items.innerHTML = '';
      for (const [id, ic] of [['milk', '🥛'], ['stitch', '🪡'], ['wool', '🧺']] as const) {
        const price = g.shopPrice(id), full = id === 'milk' && g.hp >= g.maxHp;
        const it = h(`<div class="sitem ${g.yarn < price || full ? 'poor' : ''}"><b>${ic}</b><div><div class="nm">${t('it.' + id)}</div><div class="ef">${full ? t('ui.hpFull') : t('it.' + id + '.d')}</div></div><button class="btn small sage" ${g.yarn < price || full ? 'disabled' : ''}>🧶 ${price}</button></div>`);
        it.querySelector('button')!.addEventListener('click', () => { if (g.shopBuy(id)) render(); });
        items.appendChild(it);
      }
    };
    render();
    this.btn(el, '[data-a=close]', () => g.closeShop());
    this.btn(el, '[data-a=call]', () => { g.closeShop(); g.callWave(); });
    this.setModal(el, () => this.showShop());
  }

  /** Penanda peti di tepi layar (PRD A13). */
  private updateArrows() {
    const g = this.g, W = window.innerWidth, H = window.innerHeight;
    const list: { x: number; z: number; kind: number }[] = [];
    if (g.waves.rush) {
      const E = g.enemies;
      for (let i = 0; i < E.count && list.length < 5; i++) if (E.alive[i] && E.waveTag[i]) list.push({ x: E.px[i], z: E.pz[i], kind: 3 });
    }
    for (const c of g.chests.list) if (c.open === 0 && list.length < this.arrows.length) list.push(c);
    const cols = ['#c98a4a', '#cfd6e0', '#ffd23f', '#e2422d'];
    for (let k = 0; k < this.arrows.length; k++) {
      const a = this.arrows[k]; const c = list[k];
      if (!c) { a.style.display = 'none'; continue; }
      this.v.set(c.x, 1, c.z).project(g.camera);
      let x = this.v.x, y = -this.v.y;
      const behind = this.v.z > 1;
      if (behind) { x = -x; y = -y; }
      const inside = !behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.88;
      a.style.display = 'block';
      a.style.setProperty('--c', cols[c.kind]);
      if (inside) {
        a.classList.add('in'); a.style.transform = `translate(${(x * 0.5 + 0.5) * W}px, ${(y * 0.5 + 0.5) * H - 60}px)`;
      } else {
        a.classList.remove('in');
        const m = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.85) || 1;
        const ex = x / m, ey = y / m;
        const ang = Math.atan2(ey, ex);
        a.style.transform = `translate(${(ex * 0.5 + 0.5) * W}px, ${(ey * 0.5 + 0.5) * H}px) rotate(${ang}rad)`;
      }
    }
  }
}
