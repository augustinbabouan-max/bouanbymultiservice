// Relais e-mail du site. Il n'envoie que depuis l'adresse de l'entreprise, avec le mot de passe
// d'application fourni par l'appelant : sans ce mot de passe, il ne permet rien.
import { connect } from 'cloudflare:sockets';
import { send } from './smtp.js';

const SENDER = 'fc16bb2145734bd5f6e7b202b8045d7227a57e969e37c016310f3535332ceabf'; // empreinte SHA-256 de l'adresse expéditrice autorisée
const ADDRESS = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i;
const reply = (status, error) => Response.json(error ? { error } : { ok: true }, { status });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Chaque boutique a son adresse : /b/nom-de-la-boutique (/gerer pour le commerçant, /assistant pour la conversation).
    if (/^\/b\/bouanby-multiservices\/?$/.test(url.pathname)) return Response.redirect(new URL('/boutique.html', url), 302);
    const shop = url.pathname.match(/^\/b\/[a-z0-9-]+(\/gerer|\/assistant)?\/?$/);
    if (shop) return env.ASSETS.fetch(new Request(new URL(shop[1] === '/gerer' ? '/gerer' : shop[1] ? '/assistant-boutique' : '/vitrine', url), { headers: request.headers }));
    if (url.pathname !== '/_mail') return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return reply(405, 'POST uniquement');
    let d;
    try { d = await request.json(); } catch { return reply(400, 'demande invalide'); }
    const { user, pass, to, subject, html } = d || {};
    if ([user, pass, to, subject, html].some(v => typeof v !== 'string') || !ADDRESS.test(user) || !ADDRESS.test(to)
      || /[\r\n]/.test(subject) || subject.length > 200 || html.length > 5000) return reply(400, 'demande invalide');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user.toLowerCase()));
    if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') !== SENDER) return reply(403, 'expéditeur refusé');
    try {
      await send(connect, { user, pass, to, subject, html });
      return reply(200);
    } catch (e) {
      console.error(e.message);
      return reply(502, e.message.slice(0, 40));
    }
  }
};
