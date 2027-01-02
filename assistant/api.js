const db = require('./db');
const auth = require('./auth');
const { learner, admin } = require('./learn');
const shop = require('./shop');
const { COURSES } = require('./acces');
const PUBLIC = { '/auth/register': auth.register, '/auth/resend': auth.resend, '/auth/verify': auth.verify, '/auth/login': auth.login, '/auth/forgot': auth.forgot, '/auth/reset': auth.reset, '/auth/google': auth.google };

async function handle(url, data, token, ip) {
  if (url === '/auth/config') return [200, { ready: db.configured(), google: (process.env.GOOGLE_CLIENT_ID || '').trim() }];
  if (!db.configured()) return [503, { error: 'Les comptes ouvrent bientôt.' }];
  await db.init(COURSES);
  if (Object.hasOwn(PUBLIC, url)) return [200, await PUBLIC[url](data, ip)];
  const user = await auth.userOf(token);
  if (url.startsWith('/boutique/')) { // visiteurs et gérants : sans compte Bouanby
    const out = await shop.open(url, data, ip, user);
    if (out) return [200, out];
  }
  if (!user) return [401, { error: 'Connectez-vous.' }];
  if (url === '/moi') return [200, { user: auth.profile(user) }];
  const out = url.startsWith('/boutique/') ? await shop.owner(url, data, user)
    : /^\/admin\/(boutiques?|tarif|ma-boutique)$/.test(url) ? await shop.admin(url, data, { ...user })
    : url.startsWith('/admin/') ? await admin(url, data, user)
    : await auth.account(url, data, user, token) || await learner(url, data, user);
  return out ? [200, out] : [404, {}];
}
module.exports = { handle };
