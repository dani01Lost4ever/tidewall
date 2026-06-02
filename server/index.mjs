// TIDEWALL backend — a small self-hosted accounts + progression server.
//
// Stack (deliberately minimal, no native builds): Express for routing, the
// BUILT-IN node:sqlite for storage, and node:crypto (scrypt for password hashing,
// HMAC-SHA256 for signed tokens) so the only real dependency is `express`. Runs
// alongside Vite in dev (Vite proxies /api -> this server). Owns the data; deploy
// anywhere Node runs later.
//
// SECURITY NOTE: set TIDEWALL_SECRET (and ideally HTTPS + a stricter CORS/rate
// limit) before exposing this publicly. The default secret is dev-only.

import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);
const SECRET = process.env.TIDEWALL_SECRET ?? 'tidewall-dev-secret-change-me';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const USERNAME_RE = /^[A-Za-z0-9_]{3,24}$/;

// ---- DB ---------------------------------------------------------------------
const db = new DatabaseSync(join(HERE, 'data.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT UNIQUE NOT NULL,
    pw_hash    TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS progress (
    user_id    INTEGER PRIMARY KEY,
    data       TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

// ---- password hashing (scrypt) ---------------------------------------------
function hashPassword(pw) {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 32);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [saltHex, hashHex] = String(stored).split(':');
  if (!saltHex || !hashHex) return false;
  const hash = scryptSync(pw, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(hashHex, 'hex');
  return hash.length === expected.length && timingSafeEqual(hash, expected);
}

// ---- signed tokens (HMAC-SHA256) -------------------------------------------
function signToken(uid) {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  const sig = createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(token) {
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (typeof uid !== 'number' || typeof exp !== 'number' || exp < Date.now()) return null;
    return uid;
  } catch {
    return null;
  }
}

// ---- app --------------------------------------------------------------------
const app = express();
app.use(express.json({ limit: '64kb' }));

app.post('/api/signup', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    return res.status(400).json({ error: 'Name must be 3–24 letters, numbers, or _' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
    return res.status(409).json({ error: 'That name is taken' });
  }
  const info = db
    .prepare('INSERT INTO users (username, pw_hash, created_at) VALUES (?, ?, ?)')
    .run(username, hashPassword(password), new Date().toISOString());
  return res.json({ token: signToken(Number(info.lastInsertRowid)), username });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Missing credentials' });
  }
  const row = db.prepare('SELECT id, pw_hash FROM users WHERE username = ?').get(username);
  if (!row || !verifyPassword(password, row.pw_hash)) {
    return res.status(401).json({ error: 'Wrong name or password' });
  }
  return res.json({ token: signToken(Number(row.id)), username });
});

function auth(req, res, next) {
  const uid = verifyToken((req.headers.authorization ?? '').replace(/^Bearer /, ''));
  if (uid === null) return res.status(401).json({ error: 'Not signed in' });
  req.uid = uid;
  next();
}

app.get('/api/me', auth, (req, res) => {
  const row = db.prepare('SELECT username FROM users WHERE id = ?').get(req.uid);
  return row ? res.json({ username: row.username }) : res.status(404).json({ error: 'Gone' });
});

app.get('/api/progress', auth, (req, res) => {
  const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(req.uid);
  return res.json(row ? JSON.parse(row.data) : {});
});

app.put('/api/progress', auth, (req, res) => {
  db.prepare(
    `INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(req.uid, JSON.stringify(req.body ?? {}), new Date().toISOString());
  return res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`[tidewall] API listening on http://localhost:${PORT}`);
});
