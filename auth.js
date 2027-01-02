// Commun à « Mon compte », « Mon espace » et « Administration ».
const API = 'https://assistant-bouanby.onrender.com';
const $ = i => document.getElementById(i);
const KEY = 'bouanby-session';
const session = {
  get() { try { return localStorage.getItem(KEY) || sessionStorage.getItem(KEY); } catch { return this.mem; } },
  set(token, remember) { this.clear(); this.mem = token; try { (remember ? localStorage : sessionStorage).setItem(KEY, token); } catch {} },
  clear() { this.mem = null; try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {} }
};
async function api(path, data = {}) {
  const headers = { 'Content-Type': 'application/json' }, token = session.get();
  if (token) headers.Authorization = 'Bearer ' + token;
  let r;
  try { r = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(data) }); }
  catch { throw new Error('Connexion impossible. Vérifiez votre réseau et réessayez dans une minute.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && token && path !== '/mot-de-passe') session.clear(); throw Object.assign(new Error(j.error || 'Une erreur est survenue. Réessayez.'), { status: r.status }); }
  return j;
}
function say(text, ok) { const m = $('msg'); m.textContent = text; m.className = 'msg-line' + (text ? (ok ? ' ok' : ' info') : ''); }
function el(tag, props = {}, ...children) {
  const x = Object.assign(document.createElement(tag), props);
  x.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return x;
}
const button = (text, onclick, cls = 'toggle') => el('button', { type: 'button', textContent: text, onclick, className: cls });
// Mot de passe déjà vu dans des fuites ? On le dit avant l'envoi, avec des mots rassurants (le serveur vérifie aussi).
const LEAKED = 'Ce mot de passe est trop connu : il a déjà circulé dans des fuites d’autres sites. Choisissez-en un autre, par exemple 3 ou 4 mots et des chiffres.';
async function leaked(password) {
  try {
    const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password))), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(4000) });
    return r.ok && (await r.text()).split('\n').some(l => { const [end, n] = l.trim().split(':'); return end === h.slice(5) && Number(n) > 0; });
  } catch { return false; }
}
// Un envoi à la fois ; le bouton est bloqué pendant la demande.
function onSubmit(form, work) {
  form.onsubmit = async e => {
    e.preventDefault();
    const b = form.querySelector('button.main');
    b.disabled = true; say('Patientez…', true);
    try { await work(); } catch (x) { say(x.message); }
    b.disabled = false;
  };
}
function sections(names, current) {
  for (const n of names) { $(n).hidden = n !== current; $('tab-' + n)?.setAttribute('aria-pressed', n === current); }
  say(''); scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.eye');
  if (!b) return;
  const i = b.previousElementSibling, show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.textContent = show ? 'Masquer' : 'Afficher';
});
