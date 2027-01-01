// Conversation plein écran avec Nafa, l'assistant d'une boutique.
const slug = slugFromPath(), memory = 'nafa-' + slug;
const chez = name => /^chez\s/i.test(name) ? 'c' + name.slice(1) : 'chez ' + name;
let saved = [], busy = false;
try { saved = JSON.parse(sessionStorage.getItem(memory)) || []; } catch {}
const now = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function bubble(role, text, time = now()) {
  const line = el('span', { textContent: text });
  $('log').append(el('div', { className: 'msg' + (role === 'user' ? ' me' : '') }, line, el('time', { textContent: time })));
  $('log').scrollTop = $('log').scrollHeight; return line;
}
function keep(role, text) { saved.push({ role, text, time: now() }); saved = saved.slice(-30); try { sessionStorage.setItem(memory, JSON.stringify(saved)); } catch {} }
async function send(text) {
  if (!text || busy) return;
  busy = true; $('chips').hidden = true; $('text').value = '';
  bubble('user', text); keep('user', text);
  const wait = bubble('model', 'Nafa écrit…');
  try {
    const r = await api('/boutique/ia', { slug, key: shopKey.get(slug), messages: saved.slice(-8).map(({ role, text }) => ({ role, text })) });
    wait.textContent = r.reply; keep('model', r.reply);
  } catch (e) {
    wait.textContent = e.status === 404 ? 'L’assistant de cette boutique n’est pas disponible.' : 'Je ne peux pas répondre pour le moment. Réessayez dans une minute ou écrivez à la boutique sur WhatsApp.';
  }
  busy = false; $('log').scrollTop = $('log').scrollHeight;
}
$('form').onsubmit = e => { e.preventDefault(); send($('text').value.trim()); };
for (const question of ['Que proposez-vous ?', 'Vos promotions', 'Où êtes-vous ?', 'Comment commander ?']) $('chips').append(button(question, () => send(question), ''));
$('back').href = '/b/' + slug;
(async () => {
  const wait = bubble('model', 'Ouverture de la conversation…');
  try {
    const { shop } = await api('/boutique/voir', { slug, key: shopKey.get(slug) });
    document.body.dataset.color = shop.color; document.title = 'Nafa · ' + shop.name; $('name').textContent = 'Nafa · ' + shop.name;
    if (shop.logo) { $('logo').src = picture(shop.logo); $('logo').hidden = false; $('face').hidden = true; }
    $('wa').href = `https://wa.me/${shop.phone}`; $('wa').hidden = false;
    wait.textContent = shop.ai ? `Bonjour et bienvenue ${chez(shop.name)} ! Je suis Nafa, l’assistant de la boutique. Que cherchez-vous ?` : 'L’assistant de cette boutique n’est pas activé. Écrivez-lui sur WhatsApp.';
    saved.forEach(m => bubble(m.role, m.text, m.time));
    $('chips').hidden = saved.length > 0 || !shop.ai; $('form').hidden = !shop.ai;
  } catch (e) { wait.textContent = e.message; $('form').hidden = $('chips').hidden = true; }
})();
