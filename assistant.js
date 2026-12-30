(() => {
const API = 'https://assistant-bouanby.onrender.com';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const log = document.getElementById('log');
if (!log) { // autres pages : raccourci vers la page de discussion
  const a = el('a', 'chat-open'); a.href = 'assistant.html';
  a.innerHTML = '<img src="IMG-20260506-WA0036.jpg" alt=""> Discuter';
  document.body.append(a); return;
}
const form = document.getElementById('form'), input = document.getElementById('text'), state = document.getElementById('state'), chips = document.getElementById('chips');
let saved = [];
try { saved = JSON.parse(sessionStorage.getItem('chat')) || []; } catch {}
const now = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function bubble(role, text, time) {
  const m = el('div', 'msg ' + (role === 'user' ? 'me' : 'bot'));
  const t = el('span', '', text); m.append(t, el('time', '', time)); log.append(m); log.scrollTop = log.scrollHeight; return t;
}
function keep(role, text) { saved.push({ role, text, time: now() }); try { sessionStorage.setItem('chat', JSON.stringify(saved.slice(-30))); } catch {} }
bubble('model', 'Bonjour et bienvenue chez Bouanby Multi-services ! Comment puis-je vous aider ?', now());
saved.forEach(m => bubble(m.role, m.text, m.time));
let busy = false;
async function send(text) {
  if (!text || busy) return;
  busy = true; chips.hidden = true; input.value = '';
  bubble('user', text, now()); keep('user', text);
  state.textContent = 'écrit…';
  const wait = bubble('model', '…', now());
  try {
    const r = await fetch(API + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: saved.slice(-8).map(({ role, text }) => ({ role, text })) }), signal: AbortSignal.timeout(90000) });
    if (!r.ok) throw new Error(r.status);
    const { reply } = await r.json(); wait.textContent = reply; keep('model', reply);
  } catch (err) {
    wait.textContent = 'Je ne peux pas répondre pour le moment. Écrivez à notre équipe sur WhatsApp : ';
    const a = el('a', '', '63 12 22 95'); a.href = 'https://wa.me/22663122295'; a.target = '_blank'; a.rel = 'noopener';
    wait.append(a, ' (code : ' + (Number(err.message) || 'réseau') + ')');
  }
  state.textContent = 'Réponses automatiques'; busy = false; log.scrollTop = log.scrollHeight;
}
['Où êtes-vous ?', 'Vos formations', 'Créer un site web', 'Démarches étudiantes'].forEach(q => { const c = el('button', '', q); c.onclick = () => send(q); chips.append(c); });
chips.hidden = saved.length > 0;
form.onsubmit = e => { e.preventDefault(); send(input.value.trim()); };
fetch(API).catch(() => {});
})();
