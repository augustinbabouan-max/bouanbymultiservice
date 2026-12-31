// Render gratuit bloque le SMTP : l'e-mail passe par le relais Cloudflare du site, qui parle à Gmail.
const RELAY = () => process.env.MAIL_RELAY_URL || 'https://bouanbymultiservice.augustinbabouan.workers.dev/_mail';
async function send(to, subject, html) {
  const user = (process.env.SMTP_FROM_EMAIL || '').trim(), pass = (process.env.SMTP_PASSWORD || '').replace(/\s/g, '');
  const unavailable = () => Object.assign(new Error('L’e-mail n’a pas pu partir. Réessayez plus tard ou utilisez Google.'), { status: 502 });
  if (!user || !pass) { console.error('mail : SMTP_FROM_EMAIL ou SMTP_PASSWORD absent'); throw unavailable(); }
  const r = await fetch(RELAY(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(25000), body: JSON.stringify({ user, pass, to, subject, html }) }).catch(() => null);
  if (!r?.ok) { console.error('mail : relais', r?.status, r ? (await r.text()).slice(0, 120) : 'injoignable'); throw unavailable(); }
}
module.exports = { send };
