// Comptes : mots de passe hachés (scrypt), sessions côté serveur, code e-mail à 6 chiffres, Google.
const crypto = require('crypto');
const { promisify } = require('util');
const { q } = require('./db');
const mail = require('./mail');
const scrypt = promisify(crypto.scrypt);

const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
const fail = (status, error) => Object.assign(new Error(error), { status });
const admins = () => (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
const SITE = process.env.SITE_URL || 'https://bouanbymultiservice.augustinbabouan.workers.dev';

async function hash(password) {
  const salt = crypto.randomBytes(16);
  return salt.toString('hex') + ':' + (await scrypt(password, salt, 64)).toString('hex');
}
async function matches(password, stored) {
  const [salt, key] = String(stored || '00:00').split(':');
  const given = await scrypt(password, Buffer.from(salt, 'hex'), 64);
  const real = Buffer.from(key, 'hex');
  return real.length === given.length && crypto.timingSafeEqual(real, given);
}

// Refuse les mots de passe déjà présents dans des fuites connues (ceux que le téléphone signale « compromis »).
// Seuls les 5 premiers caractères de l'empreinte SHA-1 sont envoyés ; si le service ne répond pas, on laisse passer.
const LEAKED = 'Ce mot de passe est trop connu : il a déjà circulé dans des fuites d’autres sites. Choisissez-en un autre, par exemple 3 ou 4 mots et des chiffres.';
async function notLeaked(password) {
  const h = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
  const r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(4000) }).catch(() => null);
  const list = r?.ok ? await r.text().catch(() => '') : '';
  if (list.split('\n').some(l => { const [end, n] = l.trim().split(':'); return end === h.slice(5) && Number(n) > 0; })) throw fail(400, LEAKED);
  return password;
}

// Limites contre les abus (en mémoire : remises à zéro si le serveur redémarre).
const hits = new Map();
function limit(key, max, minutes) {
  const now = Date.now();
  const h = (hits.get(key) || []).filter(t => now - t < minutes * 60000);
  if (h.length >= max) throw fail(429, 'Trop d’essais. Patientez quelques minutes.');
  h.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, h);
}

function emailOf(v) {
  const e = String(v || '').trim().toLowerCase();
  if (e.length > 120 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/.test(e)) throw fail(400, 'Adresse e-mail invalide.');
  return e;
}
function nameOf(v, label) {
  const n = String(v || '').replace(/\s+/g, ' ').trim();
  if (!n || n.length > 40 || /[<>]/.test(n)) throw fail(400, label + ' : entre 1 et 40 caractères.');
  return n;
}
function passwordOf(v) {
  const p = String(v || '');
  if (p.length < 8) throw fail(400, 'Le mot de passe doit contenir au moins 8 caractères.');
  if (p.length > 200) throw fail(400, 'Mot de passe trop long.');
  return p;
}

const journal = (userId, action, admin = false) => q('INSERT INTO journal(user_id,action,admin) VALUES($1,$2,$3)', [userId, action.slice(0, 200), admin]);
const profile = u => ({ email: u.email, firstName: u.first_name, lastName: u.last_name, admin: admins().includes(u.email), hasPassword: Boolean(u.password), google: Boolean(u.google_sub) });

async function open(user, remember) {
  if (user.blocked) throw fail(403, 'Ce compte est suspendu. Contactez-nous sur WhatsApp.');
  const token = random();
  await q('DELETE FROM sessions WHERE expires < now()');
  await q('INSERT INTO sessions(token,user_id,expires) VALUES($1,$2, now() + $3::interval)', [sha(token), user.id, remember ? '30 days' : '12 hours']);
  await journal(user.id, 'Connexion');
  return { token, user: profile(user) };
}
async function userOf(token) {
  if (!token) return null;
  const [u] = await q('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=$1 AND s.expires > now() AND NOT u.blocked', [sha(token)]);
  return u ? { ...u, admin: admins().includes(u.email) } : null;
}

const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const sendCode = (email, code) => mail.send(email, 'Votre code Bouanby : ' + code,
  `<h2>Bouanby Multi-services</h2><p>Bonjour, voici le code demandé pour créer votre compte Bouanby Multiservices :</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px">${code}</p><p>Il expire dans 10 minutes. Ne le partagez avec personne. Si vous n'avez rien demandé, ignorez ce message.</p><p>Bouanby Multiservices, Nadialpoun, Koudougou (Burkina Faso)</p>`);

// Le compte n'est créé qu'après le bon code. Le « ticket » lie le code à l'appareil qui s'inscrit.
async function register(d, ip) {
  const email = emailOf(d.email), first = nameOf(d.firstName, 'Prénom'), last = nameOf(d.lastName, 'Nom');
  const password = await notLeaked(passwordOf(d.password));
  if (d.terms !== true) throw fail(400, 'Acceptez les conditions d’utilisation.');
  limit('reg:' + ip, 10, 60); limit('mail:' + email, 5, 60); limit('mail', 200, 1440);
  if ((await q('SELECT 1 FROM users WHERE email=$1', [email])).length) throw fail(409, 'Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié ».');
  const ticket = random(), code = newCode();
  await q('DELETE FROM pending WHERE expires < now() - interval \'1 day\'');
  await q('INSERT INTO pending(ticket,email,first_name,last_name,password,code,expires) VALUES($1,$2,$3,$4,$5,$6, now() + interval \'10 minutes\')',
    [sha(ticket), email, first, last, await hash(password), sha(ticket + code)]);
  await sendCode(email, code);
  return { ticket };
}
async function resend(d) {
  const ticket = String(d.ticket || '');
  const [p] = await q('SELECT *, sent > now() - interval \'60 seconds\' AS recent FROM pending WHERE ticket=$1', [sha(ticket)]);
  if (!p) throw fail(400, 'Recommencez l’inscription.');
  if (p.recent) throw fail(429, 'Patientez une minute avant de renvoyer le code.');
  limit('mail:' + p.email, 5, 60); limit('mail', 200, 1440);
  const code = newCode();
  await q('UPDATE pending SET code=$2, tries=0, sent=now(), expires=now() + interval \'10 minutes\' WHERE ticket=$1', [p.ticket, sha(ticket + code)]);
  await sendCode(p.email, code);
  return {};
}
async function verify(d) {
  const ticket = String(d.ticket || '');
  // Le compteur d'essais augmente avant la comparaison, pour résister aux envois simultanés.
  const [p] = await q('UPDATE pending SET tries=tries+1 WHERE ticket=$1 AND expires > now() AND tries < 5 RETURNING *', [sha(ticket)]);
  if (!p) throw fail(400, 'Code expiré ou trop d’essais. Demandez un nouveau code.');
  if (sha(ticket + String(d.code || '').trim()) !== p.code) throw fail(400, 'Code incorrect.');
  const [u] = await q('INSERT INTO users(email,first_name,last_name,password) VALUES($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING *', [p.email, p.first_name, p.last_name, p.password]);
  await q('DELETE FROM pending WHERE email=$1', [p.email]);
  if (!u) throw fail(409, 'Un compte existe déjà avec cette adresse. Connectez-vous.');
  await journal(u.id, 'Compte créé');
  return open(u, d.remember === true);
}
async function login(d, ip) {
  const email = emailOf(d.email);
  limit('login-ip:' + ip, 30, 15); limit('login:' + email, 8, 15);
  const [u] = await q('SELECT * FROM users WHERE email=$1', [email]);
  if (!await matches(String(d.password || '').slice(0, 200), u?.password) || !u) throw fail(401, 'E-mail ou mot de passe incorrect.');
  return open(u, d.remember === true);
}

async function forgot(d, ip) {
  const email = emailOf(d.email);
  limit('forgot:' + ip, 10, 60); limit('mail:' + email, 5, 60); limit('mail', 200, 1440);
  const [u] = await q('SELECT * FROM users WHERE email=$1 AND NOT blocked', [email]);
  if (u) {
    const token = random();
    await q('DELETE FROM resets WHERE user_id=$1 OR expires < now()', [u.id]);
    await q('INSERT INTO resets(token,user_id,expires) VALUES($1,$2, now() + interval \'30 minutes\')', [sha(token), u.id]);
    const link = SITE + '/compte.html#reset=' + token;
    await mail.send(email, 'Choisissez un nouveau mot de passe',
      `<h2>Bouanby Multi-services</h2><p><a href="${link}">Choisir un nouveau mot de passe</a></p><p>Ce lien expire dans 30 minutes et ne sert qu'une fois. Si vous n'avez rien demandé, ignorez ce message.</p>`)
      .catch(e => console.error('mail', e.message));
  }
  return {}; // Même réponse que le compte existe ou non.
}
async function reset(d, ip) {
  const password = await notLeaked(passwordOf(d.password));
  limit('reset:' + ip, 10, 15);
  const [r] = await q('DELETE FROM resets WHERE token=$1 AND expires > now() RETURNING user_id', [sha(String(d.token || ''))]);
  if (!r) throw fail(400, 'Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.');
  await q('UPDATE users SET password=$2 WHERE id=$1', [r.user_id, await hash(password)]);
  await q('DELETE FROM sessions WHERE user_id=$1', [r.user_id]);
  await journal(r.user_id, 'Mot de passe réinitialisé');
  return {};
}

// Vérification du jeton Google avec les clés publiques de Google.
let keys = [], keysUntil = 0;
async function googleClaims(credential) {
  const [h, p, s] = String(credential || '').split('.');
  const bad = () => fail(401, 'Connexion Google refusée. Réessayez.');
  if (!s) throw bad();
  let header, claims;
  try { header = JSON.parse(Buffer.from(h, 'base64url')); claims = JSON.parse(Buffer.from(p, 'base64url')); } catch { throw bad(); }
  if (header.alg !== 'RS256') throw bad();
  if (Date.now() > keysUntil || !keys.some(k => k.kid === header.kid)) {
    const r = await fetch(process.env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(10000) });
    keys = (await r.json()).keys; keysUntil = Date.now() + 3600000;
  }
  const jwk = keys.find(k => k.kid === header.kid);
  if (!jwk || !crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) throw bad();
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) || claims.aud !== (process.env.GOOGLE_CLIENT_ID || '').trim()
    || !(claims.exp * 1000 > Date.now()) || claims.email_verified !== true) throw bad();
  return claims;
}
async function google(d, ip) {
  limit('google:' + ip, 30, 15);
  const c = await googleClaims(d.credential);
  const email = emailOf(c.email);
  let [u] = await q('SELECT * FROM users WHERE google_sub=$1', [c.sub]);
  if (!u) {
    // Même adresse vérifiée = même compte : pas de doublon.
    [u] = await q('UPDATE users SET google_sub=$2 WHERE email=$1 AND google_sub IS NULL RETURNING *', [email, c.sub]);
    if (!u) {
      const first = String(c.given_name || c.name || email.split('@')[0]).replace(/[<>]/g, '').slice(0, 40);
      [u] = await q('INSERT INTO users(email,first_name,last_name,google_sub) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING *', [email, first, String(c.family_name || '').replace(/[<>]/g, '').slice(0, 40), c.sub]);
      if (!u) throw fail(409, 'Cette adresse est liée à un autre compte Google.');
      await journal(u.id, 'Compte créé avec Google');
    }
  }
  return open(u, true);
}

async function account(url, d, user, token) {
  if (url === '/auth/logout') { await q('DELETE FROM sessions WHERE token=$1', [sha(token)]); return {}; }
  if (url === '/profil') {
    const [u] = await q('UPDATE users SET first_name=$2, last_name=$3 WHERE id=$1 RETURNING *', [user.id, nameOf(d.firstName, 'Prénom'), nameOf(d.lastName, 'Nom')]);
    return { user: profile(u) };
  }
  if (url === '/mot-de-passe') {
    limit('pw:' + user.id, 8, 15);
    if (!user.password) throw fail(400, 'Utilisez « Mot de passe oublié » pour créer votre premier mot de passe.');
    if (!await matches(String(d.current || '').slice(0, 200), user.password)) throw fail(401, 'Mot de passe actuel incorrect.');
    await q('UPDATE users SET password=$2 WHERE id=$1', [user.id, await hash(await notLeaked(passwordOf(d.password)))]);
    await q('DELETE FROM sessions WHERE user_id=$1 AND token<>$2', [user.id, sha(token)]);
    await journal(user.id, 'Mot de passe changé');
    return {};
  }
  if (url === '/supprimer') {
    if (d.confirm !== 'SUPPRIMER') throw fail(400, 'Écrivez SUPPRIMER pour confirmer.');
    await q('DELETE FROM users WHERE id=$1', [user.id]);
    return {};
  }
  return null;
}
module.exports = { register, resend, verify, login, forgot, reset, google, account, userOf, profile, journal, fail, limit, hash, matches, passwordOf, notLeaked };
