// POW! Paws of War — global leaderboard endpoint for Cloudflare Pages Functions + D1 (SQLite).
// Bind D1 database as `DB` in Cloudflare Pages → Settings → Bindings.
// Optional env var: `POW_SALT` (random text for IP rate-limit hashing).
// If `DB` is not bound yet, replies 503 so the game falls back cleanly to localStorage.

const MAX_KEEP = 100;
const SHOW = 20;
const RATE_SEC = 20;
const NAME_RE = /^[\p{L}\p{N} _\-]{1,12}$/u;
const WEAPONS = ['spear', 'sword', 'bow', 'staff'];

let fallbackSalt = '';
function getFallbackSalt() {
  if (!fallbackSalt) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    fallbackSalt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return fallbackSalt;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

const publicRow = (r) => ({
  name: r.name,
  score: r.score,
  time: r.time,
  kills: r.kills,
  level: r.level,
  loop: r.loop,
  bosses: r.bosses,
  weapon: r.weapon,
  date: r.date,
  wave: r.wave || 0,
});

function send(code, obj) {
  return new Response(JSON.stringify(obj), {
    status: code,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Validasi sama persis dengan api/leaderboard.js dan public/api/leaderboard.php */
export function validate(inp) {
  if (!inp || typeof inp !== 'object') return { err: 'json' };
  const name = typeof inp.name === 'string' ? inp.name.trim() : '';
  if (!NAME_RE.test(name)) return { err: 'name' };
  const int = (k, max) => {
    const v = Number(inp[k]);
    if (!Number.isFinite(v)) return -1;
    const f = Math.floor(v);
    return f < 0 || f > max ? -1 : f;
  };
  const row = {
    name,
    time: int('time', 7200),
    kills: int('kills', 400000),
    level: int('level', 500),
    loop: int('loop', 50),
    bosses: int('bosses', 200),
    bossPts: int('bossPts', 6000),
    score: int('score', 100000000),
    wave: int('wave', 2000),
    weapon: WEAPONS.includes(inp.weapon) ? inp.weapon : 'sword',
  };
  for (const k of ['time', 'kills', 'level', 'loop', 'bosses', 'bossPts', 'score', 'wave']) {
    if (row[k] < 0) return { err: 'range' };
  }
  const expect = 10 * row.kills + 5 * row.time + 1000 * row.bossPts + 50 * row.level + 300 * row.wave;
  if (Math.abs(expect - row.score) > 60) return { err: 'score' };
  if (row.kills > row.time * 45 + 50) return { err: 'kills' };
  if (row.bosses > Math.floor(row.wave / 5) + 1) return { err: 'boss' };
  if (row.wave > Math.floor(row.time / 6) + 2) return { err: 'wave' };
  if (row.level > row.time / 3 + 5) return { err: 'level' };
  delete row.bossPts;
  return { row };
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, score INTEGER NOT NULL, time INTEGER NOT NULL, kills INTEGER NOT NULL, level INTEGER NOT NULL, loop INTEGER NOT NULL, bosses INTEGER NOT NULL, weapon TEXT NOT NULL, wave INTEGER NOT NULL DEFAULT 0, date INTEGER NOT NULL)'
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, date ASC, id ASC)'),
    db.prepare('CREATE TABLE IF NOT EXISTS rate_limits (ip_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)'),
  ]);
}

async function withSchema(db, fn) {
  try {
    return await fn();
  } catch (err) {
    if (String(err?.message || err).includes('no such table')) {
      await ensureSchema(db);
      return await fn();
    }
    throw err;
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env?.DB;
  if (!db) return send(503, { ok: false, err: 'no_storage' });

  try {
    if (request.method === 'GET') {
      return await withSchema(db, async () => {
        const { results } = await db
          .prepare('SELECT name, score, time, kills, level, loop, bosses, weapon, date, wave FROM scores ORDER BY score DESC, date ASC, id ASC LIMIT ?')
          .bind(SHOW)
          .all();
        return send(200, { top: (results || []).map(publicRow) });
      });
    }

    if (request.method !== 'POST') return send(405, { ok: false, err: 'method' });

    const raw = await request.text();
    if (raw.length > 2048) return send(400, { ok: false, err: 'json' });
    let body = null;
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }

    const v = validate(body);
    if (v.err) return send(400, { ok: false, err: v.err });

    const ip = (request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '').split(',')[0].trim();
    const salt = env.POW_SALT || getFallbackSalt();
    const ipHash = (await sha256Hex(ip + salt)).slice(0, 32);

    return await withSchema(db, async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const existing = await db.prepare('SELECT expires_at FROM rate_limits WHERE ip_hash = ?').bind(ipHash).first();
      if (existing && Number(existing.expires_at) > nowSec) {
        return send(429, { ok: false, err: 'rate' });
      }

      await db.batch([
        db.prepare('DELETE FROM rate_limits WHERE expires_at <= ?').bind(nowSec),
        db.prepare(
          'INSERT INTO rate_limits (ip_hash, expires_at) VALUES (?, ?) ON CONFLICT(ip_hash) DO UPDATE SET expires_at = excluded.expires_at'
        ).bind(ipHash, nowSec + RATE_SEC),
      ]);

      const nowMs = Date.now();
      const row = v.row;
      const ins = await db
        .prepare('INSERT INTO scores (name, score, time, kills, level, loop, bosses, weapon, wave, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(row.name, row.score, row.time, row.kills, row.level, row.loop, row.bosses, row.weapon, row.wave, nowMs)
        .run();
      const insertedId = ins?.meta?.last_row_id;

      const { results } = await db
        .prepare('SELECT id, name, score, time, kills, level, loop, bosses, weapon, date, wave FROM scores ORDER BY score DESC, date ASC, id ASC LIMIT ?')
        .bind(MAX_KEEP + 1)
        .all();

      const list = results || [];
      if (list.length > MAX_KEEP) {
        await db
          .prepare('DELETE FROM scores WHERE id NOT IN (SELECT id FROM scores ORDER BY score DESC, date ASC, id ASC LIMIT ?)')
          .bind(MAX_KEEP)
          .run();
      }

      const topKeep = list.slice(0, MAX_KEEP);
      const rank = topKeep.findIndex((r) => r.id === insertedId);
      return send(200, { ok: true, rank, top: topKeep.slice(0, SHOW).map(publicRow) });
    });
  } catch {
    return send(502, { ok: false, err: 'storage' });
  }
}
