// Leaderboard (PRD A17): lokal (localStorage) + global opsional via api/leaderboard (Cloudflare/Vercel) atau api/leaderboard.php.
export interface Entry { name: string; score: number; time: number; kills: number; level: number; loop: number; bosses: number; bossPts: number; weapon: string; date: number; id?: string; wave?: number }

export const calcScore = (kills: number, seconds: number, bossPts: number, level: number, wave = 0) => Math.floor(10 * kills + 5 * Math.floor(seconds) + 1000 * bossPts + 50 * level + 300 * wave);
export const rankOf = (s: number) => (s >= 60000 ? 'S' : s >= 30000 ? 'A' : s >= 15000 ? 'B' : s >= 6000 ? 'C' : 'D');
export const NAME_RE = /^[\p{L}\p{N} _\-]{1,12}$/u;
export const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} _\-]/gu, '').trim().slice(0, 12);

const KEY = 'pow.scores';
const APIS = ['api/leaderboard', 'api/leaderboard.php'];

export class Leaderboard {
  globalOk: boolean | null = null; // null = belum dicek
  private cache: Entry[] | null = null;
  private api = APIS[0];

  local(): Entry[] {
    try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
  }
  best(): number { const l = this.local(); return l.length ? l[0].score : 0; }

  /** @returns posisi (0-based) di top 10 lokal, atau -1 */
  addLocal(e: Entry): number {
    e.id = e.id || Math.random().toString(36).slice(2, 10);
    const list = this.local(); list.push(e);
    list.sort((a, b) => b.score - a.score);
    const top = list.slice(0, 10);
    try { localStorage.setItem(KEY, JSON.stringify(top)); } catch { /* storage penuh/diblok */ }
    return top.findIndex((x) => x.id === e.id);
  }
  rename(id: string, name: string) {
    const list = this.local(); const e = list.find((x) => x.id === id); if (!e) return;
    e.name = name; try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* */ }
  }

  async fetchGlobal(force = false): Promise<Entry[] | null> {
    if (this.cache && !force) return this.cache;
    if (location.protocol === 'file:') { this.globalOk = false; return null; }
    const urls = this.globalOk ? [this.api] : APIS;
    for (const url of urls) {
      try {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
        const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
        clearTimeout(to);
        if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) continue;
        const j = await r.json();
        if (!j || !Array.isArray(j.top)) continue;
        this.api = url; this.globalOk = true; this.cache = j.top; return j.top;
      } catch { /* coba endpoint berikutnya */ }
    }
    this.globalOk = false; return null;
  }

  async submit(e: Entry): Promise<{ ok: boolean; rank?: number; err?: string }> {
    if (this.globalOk === false) return { ok: false, err: 'off' };
    try {
      const r = await fetch(this.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) return { ok: false, err: j.err || String(r.status) };
      this.cache = j.top || null; this.globalOk = true;
      return { ok: true, rank: j.rank };
    } catch { return { ok: false, err: 'net' }; }
  }
}
