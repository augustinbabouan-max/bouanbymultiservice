let users = [], courses = [];
const opened = new Set(); // fiches dépliées, gardées après un changement
const el = (tag, text, cls) => { const x = document.createElement(tag); if (text) x.textContent = text; if (cls) x.className = cls; return x; };

function render() {
  const q = $('search').value.trim().toLowerCase();
  const list = users.filter(u => (u.email + ' ' + u.name).toLowerCase().includes(q));
  $('s-users').textContent = users.length;
  $('s-paid').textContent = users.filter(u => u.courses.length).length;
  $('s-access').textContent = users.reduce((n, u) => n + u.courses.length, 0);
  $('users').textContent = '';
  if (!list.length) $('users').append(el('p', 'Aucun compte trouvé.'));
  for (const u of list.slice(0, 50)) {
    const card = el('details');
    card.open = opened.has(u.id);
    card.ontoggle = () => { card.open ? opened.add(u.id) : opened.delete(u.id); };
    card.append(el('summary', (u.name || u.email) + (u.courses.length ? ` · ${u.courses.length} cours` : '')));
    card.append(el('p', u.email + (u.confirmed ? ' · e-mail vérifié' : ' · e-mail NON vérifié') + ' · inscrit le ' + new Date(u.created).toLocaleDateString('fr-FR')));
    for (const c of courses) {
      const has = u.courses.includes(c.id);
      const b = el('button', (has ? '✓ Ouvert : ' : 'Ouvrir : ') + c.title, 'toggle' + (has ? ' on' : ''));
      b.type = 'button';
      b.onclick = async () => {
        const question = has ? `Retirer « ${c.title} » à ${u.email} ?` : `Avez-vous vu l’argent arriver sur votre compte ? Ouvrir « ${c.title} » à ${u.email} ?`;
        if (!confirm(question)) return;
        b.disabled = true;
        try {
          const j = await api('/admin/acces', { id: u.id, course: c.id, open: !has });
          Object.assign(u, j.user); render(); say(has ? 'Accès retiré.' : 'Accès ouvert.', true);
        } catch (e) { say(fr(e)); b.disabled = false; }
      };
      card.append(b);
    }
    $('users').append(card);
  }
}

async function start() {
  const { data: { session } } = await sb.auth.getSession();
  $('gate').hidden = false; $('panel').hidden = true;
  if (!session) { say('Connectez-vous avec un compte administrateur.', true); return; }
  say('Vérification… La première fois, cela peut prendre une minute.', true);
  try {
    const me = await api('/moi');
    if (!me.admin) { say('Ce compte (' + me.email + ') n’est pas administrateur.'); $('logout').hidden = false; return; }
    $('admin-name').textContent = me.email;
    $('gate').hidden = true; $('panel').hidden = false;
    const j = await api('/admin/comptes');
    users = j.users; courses = j.courses;
    $('course').textContent = '';
    for (const c of courses) { const o = el('option', c.title); o.value = c.id; $('course').append(o); }
    say(''); render();
  } catch (e) { say(fr(e)); }
}

if (!sb) say('Les comptes ne sont pas encore configurés (fichier auth-config.js).');
else {
  $('search').oninput = render;
  $('logout').onclick = $('logout2').onclick = async () => { await sb.auth.signOut(); users = []; location.reload(); };
  $('f').onsubmit = async e => {
    e.preventDefault(); $('wa').hidden = true; say('Patientez…', true);
    try {
      const j = await api('/code', { course: $('course').value, phone: $('phone').value });
      say('Code : ' + j.code, true);
      const t = 'Bonjour, merci pour votre achat. Formation : ' + j.title + '. Ouvrez ' + new URL('acces.html', location.href).href + ' puis entrez votre numéro ' + j.phone + ' et le code ' + j.code + '. Ne partagez pas ce code.';
      $('wa').href = 'https://wa.me/226' + j.phone + '?text=' + encodeURIComponent(t); $('wa').hidden = false;
    } catch (x) { say(fr(x)); }
  };
  googleButton($('google'), start);
  start();
}
