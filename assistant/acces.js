// Espace client : codes d'accès et cours chiffrés. Les secrets restent dans les variables d'environnement.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const COURSES = {
  chansons: "Chansons personnalisées avec l'IA",
  videos: "Vidéos publicitaires avec l'IA",
  graphisme: "Affiches et visuels avec l'IA",
  reseaux: 'Contenus pour les réseaux sociaux',
  voix: 'Voix off et narration',
  'site-web': "Créer un site web avec l'IA",
  automatisation: 'Automatiser ses tâches'
};
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function phoneOf(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('226')) d = d.slice(3);
  return d.length === 8 ? d : null;
}
function codeFor(course, phone) {
  const h = crypto.createHmac('sha256', process.env.ACCESS_SECRET).update(course + '|' + phone).digest();
  const c = Array.from(h.subarray(0, 10), b => ALPHABET[b % 32]).join('');
  return c.slice(0, 5) + '-' + c.slice(5);
}
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
function read(course) {
  const raw = fs.readFileSync(path.join(__dirname, 'cours', course + '.enc'));
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(process.env.COURSES_KEY, 'hex'), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}
// Limite globale des essais ratés : elle ne dépend pas de l'adresse IP, qui peut être falsifiée.
let fails = [];
function blocked() {
  const now = Date.now();
  fails = fails.filter(t => now - t < 15 * 60000);
  return fails.length >= 60;
}

// Comptes clients : Supabase. La clé secrète reste dans les variables d'environnement.
const env = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), anon: process.env.SUPABASE_ANON_KEY || '', service: process.env.SUPABASE_SERVICE_KEY || '' });
const admins = () => (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
async function supa(pathname, key, token, options = {}) {
  const r = await fetch(env().url + '/auth/v1' + pathname, {
    ...options, signal: AbortSignal.timeout(15000),
    headers: { apikey: key, Authorization: 'Bearer ' + (token || key), 'Content-Type': 'application/json' }
  });
  if (!r.ok) throw Object.assign(new Error('supabase ' + r.status), { status: r.status });
  return r.json();
}
// Si Supabase confirme les e-mails tout seul, une adresse ne prouve rien : pas d'administrateur.
async function emailsAreChecked() {
  const s = await supa('/settings', env().anon);
  return s.mailer_autoconfirm === false;
}
async function userOf(token) {
  if (!token || !env().url || !env().anon) return null;
  try {
    const u = await supa('/user', env().anon, token);
    const email = String(u.email || '').toLowerCase();
    const admin = Boolean(u.email_confirmed_at) && admins().includes(email) && await emailsAreChecked();
    const owned = Array.isArray(u.app_metadata?.courses) ? u.app_metadata.courses : [];
    return { id: u.id, email, admin, confirmed: Boolean(u.email_confirmed_at), courses: owned.filter(c => Object.hasOwn(COURSES, c)) };
  } catch (e) {
    if (e.status === 401 || e.status === 403) return null;
    throw e;
  }
}
const list = ids => ids.map(id => ({ id, title: COURSES[id] }));
const row = u => ({
  id: u.id, email: u.email, name: String(u.user_metadata?.full_name || u.user_metadata?.name || '').slice(0, 80),
  confirmed: Boolean(u.email_confirmed_at), created: u.created_at,
  courses: (u.app_metadata?.courses || []).filter(c => Object.hasOwn(COURSES, c))
});

async function handle(url, data, token) {
  if (url === '/moi') {
    const me = await userOf(token);
    if (!me) return [401, { error: 'Connectez-vous.' }];
    return [200, { email: me.email, admin: me.admin, courses: list(me.admin ? Object.keys(COURSES) : me.courses) }];
  }
  const course = String(data.course || '');
  if (url === '/cours') {
    if (!process.env.COURSES_KEY) return [503, { error: 'Espace client pas encore configuré.' }];
    if (!Object.hasOwn(COURSES, course)) return [400, { error: 'Choisissez un cours.' }];
    if (token) {
      const me = await userOf(token);
      if (!me) return [401, { error: 'Connectez-vous à nouveau.' }];
      if (!me.confirmed || !(me.admin || me.courses.includes(course))) return [403, { error: 'Ce cours n’est pas ouvert sur votre compte.' }];
      return [200, { title: COURSES[course], html: read(course) }];
    }
    if (!process.env.ACCESS_SECRET) return [503, { error: 'Espace client pas encore configuré.' }];
    if (blocked()) return [429, { error: 'Trop d’essais. Réessayez dans 15 minutes.' }];
    const phone = phoneOf(data.phone);
    if (!phone) return [400, { error: 'Écrivez un numéro à 8 chiffres.' }];
    const given = String(data.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!same(given, codeFor(course, phone).replace('-', ''))) { fails.push(Date.now()); return [401, { error: 'Numéro ou code incorrect pour ce cours.' }]; }
    return [200, { title: COURSES[course], html: read(course) }];
  }
  // Tout ce qui suit est réservé aux administrateurs.
  const me = await userOf(token);
  if (!me) return [401, { error: 'Connectez-vous.' }];
  if (!me.admin) return [403, { error: 'Réservé à l’administrateur.' }];
  if (url === '/code') {
    const phone = phoneOf(data.phone);
    if (!process.env.ACCESS_SECRET || !Object.hasOwn(COURSES, course) || !phone) return [400, { error: 'Choisissez un cours et écrivez un numéro à 8 chiffres.' }];
    console.log('ADMIN', me.email, 'code', course);
    return [200, { code: codeFor(course, phone), phone, title: COURSES[course] }];
  }
  const key = env().service;
  if (!key) return [503, { error: 'Clé secrète Supabase absente sur le serveur.' }];
  if (url === '/admin/comptes') {
    const users = [];
    for (let page = 1; page <= 20; page++) {
      const j = await supa(`/admin/users?page=${page}&per_page=200`, key);
      users.push(...j.users.map(row));
      if (j.users.length < 200) break;
    }
    users.sort((a, b) => String(b.created).localeCompare(String(a.created)));
    return [200, { users, courses: list(Object.keys(COURSES)) }];
  }
  if (url === '/admin/acces') {
    const id = String(data.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id) || !Object.hasOwn(COURSES, course) || typeof data.open !== 'boolean') return [400, { error: 'Demande incomplète.' }];
    const u = await supa('/admin/users/' + id, key);
    if (data.open && !u.email_confirmed_at) return [400, { error: 'Cette adresse e-mail n’est pas encore vérifiée.' }];
    const set = new Set(u.app_metadata?.courses || []);
    data.open ? set.add(course) : set.delete(course);
    const saved = await supa('/admin/users/' + id, key, null, { method: 'PUT', body: JSON.stringify({ app_metadata: { courses: [...set] } }) });
    console.log('ADMIN', me.email, data.open ? 'ouvre' : 'ferme', course, id);
    return [200, { user: row(saved) }];
  }
  return [404, {}];
}
module.exports = { handle };
