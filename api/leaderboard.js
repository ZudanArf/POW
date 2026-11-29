// POW! Paws of War — leaderboard global untuk Vercel (Serverless Function, Node 18+).
// Penyimpanan: Upstash Redis lewat REST (pasang integrasi "Upstash Redis"/KV di dashboard Vercel).
// TIDAK ADA kredensial di kode: semuanya dibaca dari environment variable Vercel:
//   KV_REST_API_URL + KV_REST_API_TOKEN   (atau UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
//   POW_SALT (opsional) — garam hash IP untuk rate limit
// Tanpa env tersebut, endpoint menjawab 503 dan game otomatis memakai papan skor lokal.
// vercel.json mengarahkan /api/leaderboard.php ke sini, jadi kode game sama untuk hosting PHP maupun Vercel.
import { createHash, randomBytes } from 'node:crypto';

const MAX_KEEP = 100, SHOW = 20, RATE_SEC = 20, KEY = 'pow:scores';
const NAME_RE = /^[\p{L}\p{N} _\-]{1,12}$/u;
const WEAPONS = ['spear', 'sword', 'bow', 'staff'];
const SALT = process.env.POW_SALT || randomBytes(16).toString('hex');

const kv = () => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
};
async function redis(cfg, cmd) {
  const r = await fetch(cfg.url, { method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('kv ' + r.status);
  return (await r.json()).result;
}
const publicRow = (r) => ({ name: r.name, score: r.score, time: r.time, kills: r.kills, level: r.level, loop: r.loop, bosses: r.bosses, weapon: r.weapon, date: r.date, wave: r.wave || 0 });
const send = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.end(JSON.stringify(obj)); };

/** validasi sama persis dengan api/leaderboard.php */
export function validate(inp) {
  if (!inp || typeof inp !== 'object') return { err: 'json' };
  const name = typeof inp.name === 'string' ? inp.name.trim() : '';
  if (!NAME_RE.test(name)) return { err: 'name' };
  const int = (k, max) => { const v = Number(inp[k]); if (!Number.isFinite(v)) return -1; const f = Math.floor(v); return f < 0 || f > max ? -1 : f; };
  const row = {
    name, time: int('time', 7200), kills: int('kills', 400000), level: int('level', 500), loop: int('loop', 50), bosses: int('bosses', 200),
    bossPts: int('bossPts', 6000), score: int('score', 100000000), wave: int('wave', 2000), weapon: WEAPONS.includes(inp.weapon) ? inp.weapon : 'sword',
  };
  for (const k of ['time', 'kills', 'level', 'loop', 'bosses', 'bossPts', 'score', 'wave']) if (row[k] < 0) return { err: 'range' };
  const expect = 10 * row.kills + 5 * row.time + 1000 * row.bossPts + 50 * row.level + 300 * row.wave;
  if (Math.abs(expect - row.score) > 60) return { err: 'score' };
  if (row.kills > row.time * 45 + 50) return { err: 'kills' };
  if (row.bosses > Math.floor(row.wave / 5) + 1) return { err: 'boss' };
  if (row.wave > Math.floor(row.time / 6) + 2) return { err: 'wave' };
  if (row.level > row.time / 3 + 5) return { err: 'level' };
  delete row.bossPts;
  return { row };
}

export default async function handler(req, res) {
  const cfg = kv();
  if (!cfg) return send(res, 503, { ok: false, err: 'no_storage' });
  try {
    if (req.method === 'GET') {
      const raw = await redis(cfg, ['GET', KEY]);
      const list = raw ? JSON.parse(raw) : [];
      return send(res, 200, { top: list.slice(0, SHOW).map(publicRow) });
    }
    if (req.method !== 'POST') return send(res, 405, { ok: false, err: 'method' });
    let body = req.body;
    if (typeof body === 'string') { if (body.length > 2048) return send(res, 400, { ok: false, err: 'json' }); try { body = JSON.parse(body); } catch { body = null; } }
    const v = validate(body);
    if (v.err) return send(res, 400, { ok: false, err: v.err });
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    const ipHash = createHash('sha256').update(ip + SALT).digest('hex').slice(0, 32);
    const okRate = await redis(cfg, ['SET', `pow:rate:${ipHash}`, '1', 'EX', String(RATE_SEC), 'NX']);
    if (okRate !== 'OK') return send(res, 429, { ok: false, err: 'rate' });
    const row = { ...v.row, date: Date.now() };
    const raw = await redis(cfg, ['GET', KEY]);
    const list = raw ? JSON.parse(raw) : [];
    list.push(row);
    list.sort((a, b) => b.score - a.score);
    const top = list.slice(0, MAX_KEEP);
    await redis(cfg, ['SET', KEY, JSON.stringify(top)]);
    return send(res, 200, { ok: true, rank: top.indexOf(row), top: top.slice(0, SHOW).map(publicRow) });
  } catch {
    return send(res, 502, { ok: false, err: 'storage' });
  }
}
