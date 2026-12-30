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
const fails = { cours: [], code: [] };
const MAX = { cours: 60, code: 10 };
function blocked(kind) {
  const now = Date.now();
  fails[kind] = fails[kind].filter(t => now - t < 15 * 60000);
  return fails[kind].length >= MAX[kind];
}
function handle(url, data) {
  const kind = url === '/code' ? 'code' : 'cours';
  if (!process.env.ACCESS_SECRET || !process.env.COURSES_KEY) return [503, { error: 'Espace client pas encore configuré.' }];
  if (kind === 'code' && (process.env.ADMIN_PASSWORD || '').length < 12) return [503, { error: 'Mot de passe administrateur absent ou trop court (12 caractères minimum).' }];
  if (blocked(kind)) return [429, { error: 'Trop d’essais. Réessayez dans 15 minutes.' }];
  const course = String(data.course || ''), phone = phoneOf(data.phone);
  if (kind === 'code' && !same(String(data.password || ''), process.env.ADMIN_PASSWORD)) { fails.code.push(Date.now()); return [401, { error: 'Mot de passe incorrect.' }]; }
  if (!Object.hasOwn(COURSES, course) || !phone) return [400, { error: 'Choisissez un cours et écrivez un numéro à 8 chiffres.' }];
  if (kind === 'code') return [200, { code: codeFor(course, phone), phone, title: COURSES[course] }];
  const given = String(data.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!same(given, codeFor(course, phone).replace('-', ''))) { fails.cours.push(Date.now()); return [401, { error: 'Numéro ou code incorrect pour ce cours.' }]; }
  return [200, { title: COURSES[course], html: read(course) }];
}
module.exports = { handle };
