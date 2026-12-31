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
function decrypt(file, encoding = 'utf8') {
  const raw = fs.readFileSync(path.join(__dirname, file));
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(process.env.COURSES_KEY, 'hex'), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  const out = Buffer.concat([d.update(raw.subarray(28)), d.final()]);
  return encoding ? out.toString(encoding) : out;
}
const read = course => decrypt('cours/' + course + '.enc');
// Accès par numéro et code (clients sans compte). Limite globale des essais ratés.
let fails = [];
function handle(data) {
  if (!process.env.ACCESS_SECRET || !process.env.COURSES_KEY) return [503, { error: 'Espace client pas encore configuré.' }];
  const now = Date.now();
  fails = fails.filter(t => now - t < 15 * 60000);
  if (fails.length >= 60) return [429, { error: 'Trop d’essais. Réessayez dans 15 minutes.' }];
  const course = String(data.course || ''), phone = phoneOf(data.phone);
  if (!Object.hasOwn(COURSES, course) || !phone) return [400, { error: 'Choisissez un cours et écrivez un numéro à 8 chiffres.' }];
  const given = String(data.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!same(given, codeFor(course, phone).replace('-', ''))) { fails.push(now); return [401, { error: 'Numéro ou code incorrect pour ce cours.' }]; }
  return [200, { title: COURSES[course], html: read(course) }];
}
const hasDoc = id => Object.hasOwn(COURSES, id) && Boolean(process.env.COURSES_KEY);
module.exports = { handle, COURSES, hasDoc, read, decrypt, codeFor, phoneOf };
