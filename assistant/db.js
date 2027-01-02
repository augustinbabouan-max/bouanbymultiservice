// Base PostgreSQL (variable DATABASE_URL). Les tables sont créées au démarrage, sans rien effacer.
const { Pool } = require('pg');
const url = process.env.DATABASE_URL;
const pool = url ? new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 15000 }) : null;
if (pool) pool.on('error', e => console.error('base', e.message));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL DEFAULT '',
  password TEXT, google_sub TEXT UNIQUE, blocked BOOLEAN NOT NULL DEFAULT false, created TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pending(ticket TEXT PRIMARY KEY, email TEXT NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL, password TEXT NOT NULL,
  code TEXT NOT NULL, tries INT NOT NULL DEFAULT 0, expires TIMESTAMPTZ NOT NULL, sent TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, expires TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS resets(token TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, expires TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS courses(id TEXT PRIMARY KEY, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', price INT NOT NULL DEFAULT 2000 CHECK (price >= 0),
  published BOOLEAN NOT NULL DEFAULT false, quiz JSONB NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS lessons(id SERIAL PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses ON DELETE CASCADE, module TEXT NOT NULL, title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '', video TEXT NOT NULL DEFAULT '', resource TEXT NOT NULL DEFAULT '', position INT NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS enrollments(user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, course_id TEXT NOT NULL REFERENCES courses ON DELETE CASCADE,
  active BOOLEAN NOT NULL DEFAULT false, created TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(user_id, course_id));
CREATE TABLE IF NOT EXISTS payments(id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, course_id TEXT NOT NULL REFERENCES courses ON DELETE CASCADE,
  amount INT NOT NULL, method TEXT NOT NULL, phone TEXT NOT NULL, reference TEXT NOT NULL UNIQUE, created TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(user_id, course_id));
CREATE TABLE IF NOT EXISTS progress(user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, course_id TEXT NOT NULL REFERENCES courses ON DELETE CASCADE,
  lesson TEXT NOT NULL, done TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(user_id, course_id, lesson));
CREATE TABLE IF NOT EXISTS results(user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, course_id TEXT NOT NULL REFERENCES courses ON DELETE CASCADE,
  score INT NOT NULL, passed BOOLEAN NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(user_id, course_id));
CREATE TABLE IF NOT EXISTS certificates(number TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, course_id TEXT NOT NULL,
  title TEXT NOT NULL, name TEXT NOT NULL, issued TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(user_id, course_id));
CREATE TABLE IF NOT EXISTS journal(id SERIAL PRIMARY KEY, user_id INT REFERENCES users ON DELETE SET NULL, admin BOOLEAN NOT NULL DEFAULT false,
  action TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS shops(id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, owner_id INT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL,
  slogan TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', location TEXT NOT NULL, hours TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL, phone2 TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT 'nuit', ai BOOLEAN NOT NULL DEFAULT true, logo TEXT, password TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', until TIMESTAMPTZ, created TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY, shop_id INT NOT NULL REFERENCES shops ON DELETE CASCADE, mime TEXT NOT NULL, data BYTEA NOT NULL);
CREATE TABLE IF NOT EXISTS products(id SERIAL PRIMARY KEY, shop_id INT NOT NULL REFERENCES shops ON DELETE CASCADE, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', price INT, promo INT, image TEXT, available BOOLEAN NOT NULL DEFAULT true, created TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS shop_sessions(token TEXT PRIMARY KEY, shop_id INT NOT NULL REFERENCES shops ON DELETE CASCADE, expires TIMESTAMPTZ NOT NULL);
ALTER TABLE shops ADD COLUMN IF NOT EXISTS cover TEXT;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS story TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS highlights JSONB NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS reviews(id SERIAL PRIMARY KEY, shop_id INT NOT NULL REFERENCES shops ON DELETE CASCADE, product TEXT NOT NULL DEFAULT '', name TEXT NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL, reply TEXT NOT NULL DEFAULT '', published BOOLEAN NOT NULL DEFAULT false, created TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'avis';
`;

const q = async (text, values) => (await pool.query(text, values)).rows;
let ready = null;
function init(courses) {
  if (!pool) return Promise.resolve(false);
  return ready ||= (async () => {
    await pool.query(SCHEMA);
    for (const [id, title] of Object.entries(courses)) await q('INSERT INTO courses(id,title,published) VALUES($1,$2,true) ON CONFLICT DO NOTHING', [id, title]);
    const pack = require('./pack');
    for (const [id, c] of Object.entries(pack.PACKS)) if (pack.has(id)) await q('INSERT INTO courses(id,title,summary,price,published,quiz) VALUES($1,$2,$3,$4,true,$5) ON CONFLICT DO NOTHING',
      [id, c.title, c.summary, c.price, JSON.stringify(pack.content(id).quiz)]);
    // Évaluation des formations IA : ajoutée seulement si l'administrateur n'en a pas déjà écrit une.
    for (const id of pack.AI) if (pack.has(id)) await q("UPDATE courses SET quiz=$2 WHERE id=$1 AND quiz='[]'::jsonb", [id, JSON.stringify(pack.content(id).quiz)]);
    await require('./shop').prepare().catch(e => console.error('boutique', e.message));
    return true;
  })().catch(e => { ready = null; throw e; });
}
module.exports = { q, init, configured: () => Boolean(pool) };
