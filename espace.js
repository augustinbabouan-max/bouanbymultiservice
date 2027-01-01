const posters = ['chansons', 'videos', 'graphisme', 'reseaux', 'voix', 'site-web', 'automatisation'];
const photos = ['hacking-ethique', 'developpement-web', 'ia-ollama', 'mobile-money', 'applications'];
const tabs = ['home', 'catalog', 'certs', 'settings'];
let me, data, course;
const date = d => new Date(d).toLocaleDateString('fr-FR');
const leave = () => { session.clear(); location.href = 'compte.html'; };
const run = work => async () => { try { await work(); } catch (e) { if (e.status === 401) leave(); else say(e.message); } };
const percent = c => c.lessons ? Math.min(100, Math.round(100 * c.done / c.lessons)) : 0;

function card(c) {
  const kids = [photos.includes(c.id) && el('img', { className: 'thumb', src: `images/${c.id}.webp`, alt: '', loading: 'lazy' }), posters.includes(c.id) && el('img', { className: 'thumb poster', src: `images/affiches/${c.id}.webp`, alt: '', loading: 'lazy' }), el('h3', { textContent: c.title }), c.summary && el('p', { textContent: c.summary })];
  if (c.active) kids.push(el('progress', { max: 100, value: percent(c) }), el('p', { className: 'note', textContent: `${percent(c)} % terminé` }), button(c.done ? 'Continuer' : 'Commencer', run(() => openCourse(c.id)), 'btn dark'));
  else if (c.active === false) kids.push(el('p', { className: 'badge2', textContent: 'Demande envoyée, en attente de validation' }),
    el('a', { className: 'btn wa', target: '_blank', rel: 'noopener', textContent: 'Confirmer sur WhatsApp', href: 'https://wa.me/22663122295?text=' + encodeURIComponent(`Bonjour, je souhaite suivre « ${c.title} ». Mon compte : ${me.email}`) }));
  else kids.push(el('p', { className: 'badge2', textContent: c.price ? c.price.toLocaleString('fr-FR') + ' F CFA' : 'Gratuit' }),
    button('Je veux suivre', run(async () => { await api('/inscrire', { course: c.id }); await refresh(); sections(tabs, 'home'); $('view').hidden = true; say('Inscription enregistrée.', true); }), 'btn gold'));
  return el('article', { className: 'card' }, ...kids.filter(Boolean));
}
async function refresh() {
  data = await api('/tableau');
  const mine = data.courses.filter(c => c.active !== null), others = data.courses.filter(c => c.active === null);
  const open = data.courses.filter(c => c.active);
  $('s-courses').textContent = open.length;
  $('s-progress').textContent = (open.length ? Math.round(open.reduce((n, c) => n + percent(c), 0) / open.length) : 0) + ' %';
  $('s-certs').textContent = data.certificates.length;
  $('mine').replaceChildren(...(mine.length ? mine.map(card) : [el('p', { textContent: 'Vous ne suivez pas encore de formation. Ouvrez l’onglet « Formations » pour choisir.' })]));
  $('others').replaceChildren(...(others.length ? others.map(card) : [el('p', { textContent: 'Vous êtes inscrit à toutes les formations disponibles.' })]));
  $('certlist').replaceChildren(...(data.certificates.length ? data.certificates.map(c => el('article', { className: 'card' }, el('h3', { textContent: c.title }),
    el('p', { textContent: `N° ${c.number} · ${date(c.issued)}` }), button('Voir et enregistrer en PDF', () => certificate(c), 'btn dark'))) : [el('p', { textContent: 'Terminez toutes les leçons et réussissez l’évaluation pour obtenir un certificat.' })]),
    ...(data.model ? [button('Voir un modèle (administrateur)', () => certificate({ name: 'Prénom NOM', title: 'Titre de la formation', number: 'MODÈLE', issued: new Date() }), 'btn line2')] : []));
  $('history').replaceChildren(...data.history.map(h => el('li', { textContent: `${date(h.at)} · ${h.action}` })));
}
async function certificate(c) {
  const sheet = await drawCertificate({ ...c, date: new Date(c.issued).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) }, data.signature);
  $('view').replaceChildren(el('div', { className: 'sheet' }, sheet),
    el('div', { className: 'actions' }, button('Enregistrer en PDF', () => print(), 'btn dark'),
      button('Télécharger l’image', () => downloadCertificate(sheet, c.number), 'btn gold'), button('← Retour', () => show('certs'), 'btn line2')));
  show('view');
  document.body.classList.add('certif');
  document.head.append(el('style', { id: 'page-cert', textContent: '@page{size:A4 landscape;margin:0}' }));
}
function show(v) { document.body.classList.remove('certif'); document.getElementById('page-cert')?.remove(); sections(tabs, v); $('view').hidden = v !== 'view'; $('menu').hidden = v === 'view'; }

async function openCourse(id) {
  say('Ouverture…', true);
  course = { id, ...await api('/formation', { course: id }) };
  const kids = [button('← Mon espace', run(async () => { await refresh(); show('home'); }), 'linkish'), el('h2', { textContent: course.title })];
  if (course.pdf) kids.push(el('p', { className: 'note', textContent: 'Étudiez les leçons ici, puis gardez le pack complet en PDF.' }),
    el('div', { className: 'actions' }, button('⬇ Pack complet (PDF)', run(() => download(course.id)), 'btn gold'),
      el('a', { className: 'btn line2', href: `guides/${course.id}.pdf`, target: '_blank', textContent: 'Guide gratuit (PDF)' })));
  let module = '';
  for (const l of course.lessons) {
    if (l.module !== module) { module = l.module; kids.push(el('h3', { textContent: module })); }
    const done = course.done.includes(l.id);
    kids.push(button((done ? '✓ ' : '▶ ') + l.title, run(() => openLesson(l)), 'toggle' + (done ? ' on' : '')));
  }
  if (!course.lessons.length) kids.push(el('p', { textContent: 'Les leçons de cette formation sont en préparation.' }));
  if (course.quiz.length) kids.push(quizForm());
  $('view').replaceChildren(...kids); show('view');
}
async function download(id) {
  say('Préparation du document…', true);
  const d = await api('/pack', { course: id });
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(d.data), c => c.charCodeAt(0))], { type: 'application/pdf' }));
  const a = el('a', { href: url, download: d.name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  say('Document téléchargé. Il est réservé à votre usage personnel.', true);
}
function quizForm() {
  const form = el('form', { className: 'auth' }, el('h3', { textContent: 'Évaluation finale (70 % pour réussir)' }));
  if (course.result) form.append(el('p', { textContent: `Dernier résultat : ${course.result.score} %${course.result.passed ? ' · réussi' : ''}` }));
  course.quiz.forEach((x, i) => form.append(el('fieldset', {}, el('legend', { textContent: `${i + 1}. ${x.question}` }),
    ...x.options.map((o, n) => el('label', { className: 'tick' }, el('input', { type: 'radio', name: 'q' + i, value: n, required: true }), el('span', { textContent: o }))))));
  form.append(el('button', { className: 'main', textContent: 'Valider mes réponses' }));
  onSubmit(form, async () => {
    const r = await api('/quiz', { course: course.id, answers: course.quiz.map((x, i) => Number(new FormData(form).get('q' + i))) });
    await openCourse(course.id); say(`Résultat : ${r.score} %. ${r.passed ? 'Réussi, bravo !' : 'Révisez puis réessayez.'}`, r.passed);
  });
  return form;
}
function video(url) {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/);
  return m ? el('iframe', { className: 'video', src: 'https://www.youtube-nocookie.com/embed/' + m[1], title: 'Vidéo de la leçon', allowFullscreen: true })
    : el('a', { className: 'btn dark', href: url, target: '_blank', rel: 'noopener', textContent: 'Voir la vidéo' });
}
async function openLesson(l) {
  say('Ouverture…', true);
  const d = await api('/lecon', { course: course.id, lesson: l.id });
  const body = el('article', { className: 'lesson' });
  if (d.html) body.innerHTML = d.html; // document rédigé par Bouanby, fourni par notre serveur
  else {
    body.append(el('h2', { textContent: d.title }));
    if (d.video) body.append(video(d.video));
    body.append(el('p', { className: 'text', textContent: d.body }));
    if (d.resource) body.append(el('a', { className: 'btn dark', href: d.resource, target: '_blank', rel: 'noopener', textContent: 'Ouvrir la ressource' }));
  }
  $('view').replaceChildren(button('← ' + course.title, run(() => openCourse(course.id)), 'linkish'), body,
    el('div', { className: 'actions' }, button('✓ J’ai terminé cette leçon', run(async () => { await api('/terminer', { course: course.id, lesson: l.id }); await openCourse(course.id); say('Progression enregistrée.', true); }), 'btn gold'),
      button('Enregistrer en PDF', () => print(), 'btn line2')));
  show('view');
}

tabs.forEach(t => { $('tab-' + t).onclick = () => show(t); });
onSubmit($('profile'), async () => { me = (await api('/profil', { firstName: $('p-first').value, lastName: $('p-last').value })).user; $('hello').textContent = me.firstName; say('Profil enregistré.', true); });
onSubmit($('password'), async () => {
  if ($('p-new').value !== $('p-new2').value) throw new Error('Les deux mots de passe sont différents.');
  await api('/mot-de-passe', { current: $('p-current').value, password: $('p-new').value }); $('password').reset(); say('Mot de passe changé.', true);
});
onSubmit($('remove'), async () => { await api('/supprimer', { confirm: $('p-confirm').value.trim() }); leave(); });
$('logout').onclick = async () => { try { await api('/auth/logout'); } catch {} leave(); };
run(async () => {
  if (!session.get()) return leave();
  say('Chargement… La première fois, cela peut prendre une minute.', true);
  me = (await api('/moi')).user;
  $('hello').textContent = me.firstName; $('mail').textContent = me.email; $('p-first').value = me.firstName; $('p-last').value = me.lastName;
  $('admin-link').hidden = !me.admin; $('password').hidden = !me.hasPassword;
  await refresh(); $('app').hidden = false; show('home');
})();
