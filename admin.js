const tabs = ['stats', 'users', 'courses', 'certs', 'shops', 'log'];
let data;
const opened = new Set();
const date = d => new Date(d).toLocaleDateString('fr-FR');
const leave = () => { session.clear(); location.href = 'compte.html'; };
const act = (path, body, done) => async () => {
  try { say('Patientez…', true); const r = await api(path, body()); await refresh(); say(done, true); return r; }
  catch (e) { if (e.status === 401) leave(); else say(e.message); }
};
function fold(key, summary, ...kids) {
  const d = el('details', { open: opened.has(key) }, el('summary', { textContent: summary }), ...kids);
  d.ontoggle = () => { d.open ? opened.add(key) : opened.delete(key); };
  return d;
}
const field = (label, input) => el('label', { textContent: label }, input);
const input = (value = '', type = 'text', props = {}) => el('input', { type, value, ...props });
const area = (value = '', rows = 4) => el('textarea', { value, rows });
function form(label, work, ...kids) {
  const f = el('form', {}, ...kids, el('button', { className: 'main', textContent: label }));
  onSubmit(f, work);
  return f;
}
const save = async (path, body) => { await api(path, body); await refresh(); say('Enregistré.', true); };

function users() {
  const q = $('search').value.trim().toLowerCase();
  const list = data.users.filter(u => (u.email + ' ' + u.name).toLowerCase().includes(q)).slice(0, 60);
  $('userlist').replaceChildren(...(list.length ? list.map(u => {
    const wants = Object.values(u.courses).filter(v => !v).length;
    const paid = data.payments.filter(p => p.user_id === u.id).map(p => el('p', { className: u.courses[p.course_id] === true ? 'note' : 'badge2',
      textContent: `💳 ${data.courses.find(c => c.id === p.course_id)?.title || p.course_id} : ${p.amount} F CFA par ${p.method === 'wave' ? 'Wave' : 'Orange Money'}, numéro ${p.phone}, réf. ${p.reference}, le ${date(p.created)}` }));
    const rows = data.courses.map(c => {
      const state = u.courses[c.id];
      const label = state === true ? '✓ Ouvert : ' : state === false ? '⏳ Demandé, ouvrir : ' : 'Ouvrir : ';
      return button(label + c.title, () => {
        if (!confirm(state === true ? `Retirer « ${c.title} » à ${u.email} ?` : `Paiement vérifié ? Ouvrir « ${c.title} » à ${u.email} ?`)) return;
        act('/admin/acces', () => ({ id: u.id, course: c.id, open: state !== true }), 'Accès mis à jour.')();
      }, 'toggle' + (state === true ? ' on' : ''));
    });
    return fold('u' + u.id, `${u.name || u.email}${wants ? ` · ⏳ ${wants} demande(s)` : ''}${u.blocked ? ' · suspendu' : ''}`,
      el('p', { textContent: `${u.email} · inscrit le ${date(u.created)}` }), ...paid, ...rows,
      button(u.blocked ? 'Réactiver ce compte' : 'Suspendre ce compte', () => { if (confirm(u.email + ' ?')) act('/admin/bloquer', () => ({ id: u.id, blocked: !u.blocked }), 'Compte mis à jour.')(); }, 'linkish'));
  }) : [el('p', { textContent: 'Aucun compte trouvé.' })]));
}

// Évaluation écrite simplement : la question, puis une réponse par ligne ; « * » devant la bonne.
const quizText = quiz => quiz.map(x => [x.question, ...x.options.map((o, i) => (i === x.answer ? '* ' : '- ') + o)].join('\n')).join('\n\n');
const quizParse = text => text.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
  const [question, ...lines] = b.split('\n').map(l => l.trim());
  return { question, options: lines.map(l => l.replace(/^[*-]\s*/, '')), answer: lines.findIndex(l => l.startsWith('*')) };
});
function courseForm(c) {
  const t = input(c?.title, 'text', { required: true, maxLength: 120 }), s = area(c?.summary, 2), p = input(c?.price ?? 2000, 'number', { min: 0, step: 1, required: true });
  const pub = input('', 'checkbox', { checked: c?.published || false }), quiz = area(c ? quizText(c.quiz) : '', 6);
  quiz.placeholder = 'Que veut dire HTML ?\n* Un langage de structure\n- Un navigateur';
  return form(c ? 'Enregistrer la formation' : 'Créer la formation', () => save('/admin/formation', { id: c?.id, title: t.value, summary: s.value, price: Number(p.value), published: pub.checked, quiz: quizParse(quiz.value) }),
    field('Titre', t), field('Présentation', s), field('Prix en F CFA (0 = gratuit)', p), el('label', { className: 'tick' }, pub, el('span', { textContent: 'Visible par les apprenants' })),
    field('Évaluation (« * » devant la bonne réponse, ligne vide entre les questions)', quiz));
}
function lessonForm(course, l) {
  const m = input(l?.module, 'text', { required: true, placeholder: 'Module 1 : les bases' }), t = input(l?.title, 'text', { required: true });
  const b = area(l?.body, 6), v = input(l?.video, 'url', { placeholder: 'https://youtu.be/…' }), r = input(l?.resource, 'url', { placeholder: 'https://…' });
  const n = input(l?.position ?? data.lessons.filter(x => x.course_id === course.id).length + 1, 'number');
  return form(l ? 'Enregistrer la leçon' : 'Ajouter la leçon', () => save('/admin/lecon', { id: l?.id, course: course.id, module: m.value, title: t.value, body: b.value, video: v.value, resource: r.value, position: Number(n.value) }),
    field('Module', m), field('Titre de la leçon', t), field('Texte', b), field('Lien de la vidéo (YouTube…)', v), field('Lien d’une ressource', r), field('Ordre', n));
}
function courses() {
  $('courselist').replaceChildren(fold('new', '➕ Nouvelle formation', el('div', { className: 'auth' }, courseForm())),
    ...data.courses.map(c => {
      const lessons = data.lessons.filter(l => l.course_id === c.id);
      return fold('c' + c.id, `${c.title}${c.published ? '' : ' · masquée'} · ${lessons.length} leçon(s)`,
        fold('e' + c.id, 'Informations et évaluation', courseForm(c)),
        ...lessons.map(l => fold('l' + l.id, `${l.module} › ${l.title}`, lessonForm(c, l),
          button('Supprimer cette leçon', () => { if (confirm('Supprimer « ' + l.title + ' » ?')) act('/admin/supprimer-lecon', () => ({ id: l.id }), 'Leçon supprimée.')(); }, 'linkish'))),
        fold('a' + c.id, '➕ Ajouter une leçon', lessonForm(c)));
    }));
}
async function refresh() {
  data = await api('/admin/donnees');
  for (const [k, v] of Object.entries(data.stats)) $('s-' + k).textContent = v;
  users(); courses();
  $('certlist').replaceChildren(...data.certificates.map(c => el('li', { textContent: `${c.number} · ${c.name} · ${c.title} · ${date(c.issued)}` })));
  $('loglist').replaceChildren(...data.journal.map(j => el('li', { textContent: `${date(j.at)} · ${j.email || '?'} · ${j.action}` })));
  const old = $('k-course').value;
  $('k-course').replaceChildren(...data.courses.map(c => el('option', { value: c.id, textContent: c.title })));
  if (old) $('k-course').value = old;
}
tabs.forEach(t => { $('tab-' + t).onclick = () => sections(tabs, t); });
$('search').oninput = users;
$('logout').onclick = async () => { try { await api('/auth/logout'); } catch {} leave(); };
onSubmit($('code'), async () => {
  $('wa').hidden = true;
  const j = await api('/admin/code', { course: $('k-course').value, phone: $('k-phone').value });
  say('Code : ' + j.code, true);
  const t = `Bonjour, merci pour votre achat. Formation : ${j.title}. Ouvrez ${new URL('acces.html', location.href).href} puis entrez votre numéro ${j.phone} et le code ${j.code}. Ne partagez pas ce code.`;
  $('wa').href = 'https://wa.me/226' + j.phone + '?text=' + encodeURIComponent(t); $('wa').hidden = false;
});
(async () => {
  if (!session.get()) return leave();
  say('Vérification… La première fois, cela peut prendre une minute.', true);
  try {
    const me = (await api('/moi')).user;
    if (!me.admin) { location.href = 'espace.html'; return; }
    $('admin-name').textContent = me.email;
    await refresh(); $('app').hidden = false; sections(tabs, 'stats');
  } catch (e) { if (e.status === 401) leave(); else say(e.message); }
})();

// Boutiques des clients : tarif et activation après vérification du paiement.
async function shops() {
  const d = await api('/admin/boutiques');
  $('t-price').value = d.tarif.price ?? ''; $('t-months').value = d.tarif.months;
  const set = (s, status, question) => async () => { if (!confirm(question)) return; try { await api('/admin/boutique', { slug: s.slug, status }); await shops(); say('Enregistré.', true); } catch (e) { say(e.message); } };
  $('shoplist').replaceChildren(...(d.shops.length ? d.shops.map(s => el('article', { className: 'card' }, el('h3', { textContent: s.name }),
    el('p', { textContent: `${s.state} · ${s.products} produit(s) · ${s.owner} · WhatsApp +${s.phone}${s.until ? ' · jusqu’au ' + new Date(s.until).toLocaleDateString('fr-FR') : ''}` }),
    el('a', { className: 'btn line2', href: '/b/' + s.slug, target: '_blank', textContent: 'Voir' }),
    button('Paiement vérifié : activer', set(s, 'active', `Avez-vous bien reçu l’argent pour « ${s.name} » ?`), 'btn gold'),
    button('Suspendre', set(s, 'suspended', `Suspendre « ${s.name} » ?`), 'btn line2'))) : [el('p', { textContent: 'Aucune boutique pour le moment.' })]));
}
onSubmit($('tarif'), async () => { await api('/admin/tarif', { price: $('t-price').value, months: $('t-months').value }); await shops(); say('Tarif enregistré.', true); });
$('tab-shops').addEventListener('click', () => shops().catch(e => say(e.message)));

// Boutique officielle : ouverte sans mot de passe pour les administrateurs.
const openShop = hash => async () => {
  $('my-shop').disabled = $('my-shop-add').disabled = true; say('Ouverture de votre boutique…', true);
  try {
    const r = await api('/admin/ma-boutique');
    shopKey.set(r.slug, r.key);
    if (r.created) { // première ouverture : logo et photo de couverture
      try {
        const { shop } = await api('/boutique/gerer', { slug: r.slug, key: r.key });
        const file = async url => (await fetch(url)).blob();
        await api('/boutique/infos', { ...shop, slug: r.slug, key: r.key, logo: await shrink(await file('images/logo.webp'), 400), cover: await shrink(await file('images/pub/telephones.webp'), 1000) });
      } catch {}
    }
    location.href = '/b/' + r.slug + '/gerer' + hash;
  } catch (e) { say(e.message); $('my-shop').disabled = $('my-shop-add').disabled = false; }
};
$('my-shop').onclick = openShop('');
$('my-shop-add').onclick = openShop('#ajouter');
