(() => {
const API = 'https://assistant-bouanby.onrender.com';
const WA = 'https://wa.me/22663122295';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const open = el('button', 'chat-open'); open.innerHTML = '<img src="IMG-20260506-WA0036.jpg" alt=""> Discuter';
const box = el('div', 'chat'); box.hidden = true;
box.innerHTML = '<div class="chat-top"><img src="IMG-20260506-WA0036.jpg" alt=""><div><b>Assistant Bouanby</b><small>Réponses automatiques</small></div><button aria-label="Fermer">✕</button></div><div class="chat-log" aria-live="polite"></div><p class="chat-note">Ne partagez aucun mot de passe ni code secret.</p><form><input aria-label="Votre message" placeholder="Écrivez votre message" maxlength="600" autocomplete="off"><button>Envoyer</button></form>';
document.body.append(open, box);
const log = box.querySelector('.chat-log'), input = box.querySelector('input'), history = [];
const add = (cls, text) => { const m = el('div', 'msg ' + cls, text); log.append(m); log.scrollTop = log.scrollHeight; return m; };
let started = false, busy = false;
open.onclick = () => { box.hidden = false; open.hidden = true; if (!started) { started = true; add('bot', 'Bonjour et bienvenue chez Bouanby Multi-services ! Comment puis-je vous aider ?'); fetch(API).catch(() => {}); } };
box.querySelector('.chat-top button').onclick = () => { box.hidden = true; open.hidden = false; };
box.querySelector('form').onsubmit = async ev => {
  ev.preventDefault();
  const text = input.value.trim(); if (!text || busy) return;
  busy = true; input.value = ''; add('me', text); history.push({ role: 'user', text });
  const wait = add('bot', 'Écrit…');
  try {
    const r = await fetch(API + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history.slice(-8) }), signal: AbortSignal.timeout(75000) });
    if (!r.ok) throw new Error(r.status);
    const { reply } = await r.json(); wait.textContent = reply; history.push({ role: 'model', text: reply });
  } catch (err) {
    history.pop();
    wait.textContent = "Je ne peux pas répondre pour le moment. Notre équipe vous répond sur WhatsApp : ";
    const a = el('a', '', '63 12 22 95'); a.href = WA; a.target = '_blank'; a.rel = 'noopener'; wait.append(a, el('small', '', ' (code : ' + (Number(err.message) || 'réseau') + ')'));
  }
  busy = false; log.scrollTop = log.scrollHeight;
};
})();
