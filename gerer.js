const slug = slugFromPath(), tabs = ['list', 'product', 'shop', 'advice', 'reviews'];
let data, editing = null, readShop;
const call = (path, extra = {}) => api(path, { slug, key: shopKey.get(slug), ...extra });
const ask = () => { shopKey.set(slug, ''); $('app').hidden = true; $('login').hidden = false; };
const guard = work => async (...a) => { try { await work(...a); } catch (e) { if (e.status === 403) ask(); say(e.message); } };
const link = location.origin + '/b/' + slug;

async function load() {
  data = await call('/boutique/gerer');
  const s = data.shop;
  document.body.dataset.color = s.color; $('name').textContent = s.name;
  const online = data.state === 'en ligne';
  $('status').replaceChildren(el('p', {}, el('b', { textContent: 'Boutique ' + data.state }), data.until ? ` · jusqu’au ${new Date(data.until).toLocaleDateString('fr-FR')}` : ''),
    el('p', { textContent: `${data.products.length} produit(s). Votre lien : ${link}` }),
    button('Copier le lien', async () => { await navigator.clipboard.writeText(link); say('Lien copié.', true); }, 'soft'),
    ...(online ? [] : [el('p', { className: 'note', textContent: `Votre lien sera ouvert au public après vérification du paiement${data.tarif.price !== null ? ' de ' + money(data.tarif.price) : ' (tarif confirmé sur WhatsApp)'}. Avant cela : ${data.max} produits au maximum.` }),
      ...(data.tarif.price ? [payOptions(data.tarif.price)] : []),
      el('a', { className: 'btn wa', target: '_blank', rel: 'noopener', textContent: data.tarif.price ? 'J’ai payé : envoyer la référence' : 'Demander l’activation', href: 'https://wa.me/22663122295?text=' + encodeURIComponent(`Bonjour, je souhaite activer ma boutique « ${s.name} » : ${link}` + (data.tarif.price ? '\nRéférence du paiement : ' : '')) })]));
  $('cats').replaceChildren(...[...new Set(data.products.map(p => p.category).filter(Boolean))].map(value => el('option', { value })));
  $('import').hidden = !data.official;
  list(); opinions();
}
function list() {
  const words = $('search').value.toLowerCase(), found = data.products.filter(p => p.name.toLowerCase().includes(words));
  $('items').replaceChildren(...(found.length ? found.map(p => el('article', { className: 'p' },
    el('div', { className: 'pic' }, p.image ? el('img', { src: picture(p.image), alt: '', loading: 'lazy' }) : '🛍️'),
    el('div', { className: 'body' }, el('h3', { textContent: p.name }), el('p', { textContent: (p.price === null ? 'Sans prix' : money(p.price)) + (p.promo !== null ? ' · promo ' + money(p.promo) : '') + (p.available ? '' : ' · indisponible') }),
      button('Modifier', () => edit(p), ''), button('Supprimer', guard(async () => { if (!confirm(`Supprimer « ${p.name} » ?`)) return; await call('/boutique/supprimer-produit', { id: p.id }); await load(); say('Produit supprimé.', true); }), 'danger'))))
    : [el('p', { textContent: 'Aucun produit. Touchez « Ajouter un produit ».' })]));
}
function opinions() {
  const all = data.reviews || [], waiting = all.filter(r => !r.published && r.kind !== 'suggestion').length;
  $('tab-reviews').textContent = '⭐ Avis' + (waiting ? ` (${waiting} à valider)` : '');
  const act = (r, action, extra) => guard(async () => { await call('/boutique/moderer', { id: r.id, action, ...extra }); await load(); say('Enregistré.', true); });
  $('reviews').replaceChildren(...(all.length ? all.map(r => {
    const reply = el('textarea', { rows: 2, maxLength: 400, value: r.reply, placeholder: 'Votre réponse (facultatif)' });
    if (r.kind === 'suggestion') return el('article', { className: 'box' }, el('p', {}, el('b', { textContent: '💡 Suggestion de ' + r.name })), el('p', { textContent: r.body }), el('p', { className: 'note', textContent: 'Privée : vous seul la voyez. ' + new Date(r.created).toLocaleDateString('fr-FR') }),
      button('Supprimer', () => { if (confirm('Supprimer cette suggestion ?')) act(r, 'supprimer')(); }, 'danger'));
    return el('article', { className: 'box' }, el('p', {}, el('b', { textContent: '★'.repeat(r.rating) + ' · ' + r.name }), r.product ? ' · ' + r.product : ''), el('p', { textContent: r.body }),
      el('p', { className: 'note', textContent: r.published ? 'Publié' : 'En attente : invisible pour le public' }), reply,
      button(r.published ? 'Masquer' : 'Publier', act(r, r.published ? 'masquer' : 'publier'), r.published ? 'soft' : 'gold'), ' ',
      button('Répondre', () => act(r, 'repondre', { reply: reply.value })(), ''), ' ',
      button('Supprimer', () => { if (confirm('Supprimer cet avis ?')) act(r, 'supprimer')(); }, 'danger'));
  }) : [el('p', { textContent: 'Aucun avis pour le moment. Envoyez votre lien à vos clients.' })]));
}
function edit(p) {
  editing = p; $('product').reset(); forget(); $('retouch').hidden = !p?.image;
  $('form-title').textContent = p ? 'Modifier le produit' : 'Nouveau produit';
  if (p) { for (const f of ['name', 'category', 'description', 'price', 'promo']) $('f-' + f).value = p[f] ?? ''; $('f-available').checked = p.available; }
  $('remove-line').hidden = !p?.image;
  sections(tabs, 'product');
}
$('tab-list').onclick = () => sections(tabs, 'list');
$('tab-product').onclick = () => edit(null);
$('tab-shop').onclick = () => { const box = $('fields'); box.replaceChildren(); readShop = shopForm(box, data.shop); sections(tabs, 'shop'); };
$('search').oninput = list;
$('tab-reviews').onclick = () => sections(tabs, 'reviews');
$('try-chat').href = '/b/' + slug + '/assistant';
$('tab-advice').onclick = () => sections(tabs, 'advice');
for (const [label, question] of [['Message promo WhatsApp', 'Écris un message de promotion pour mon statut WhatsApp.'], ['Idées pour vendre plus', 'Donne-moi 5 idées simples pour vendre plus cette semaine.'], ['Accueillir un client', 'Écris un message d’accueil pour un client qui me contacte sur WhatsApp.']])
  $('presets').append(button(label, () => { $('a-text').value = question; $('advise').requestSubmit(); }, 'soft'), ' ');
onSubmit($('advise'), guard(async () => {
  const r = await call('/boutique/rediger', { type: 'conseil', phrase: $('a-text').value });
  $('a-out').textContent = r.reply; $('answer').hidden = false; say('');
}));
$('a-copy').onclick = async () => { await navigator.clipboard.writeText($('a-out').textContent); say('Texte copié.', true); };
$('f-fill').onclick = guard(async () => {
  const file = $('f-image').files[0];
  if (!$('f-name').value.trim() && !file) return say('Écrivez le nom du produit ou choisissez sa photo.');
  $('f-fill').disabled = true; say('L’IA rédige la fiche…', true);
  try {
    const r = await call('/boutique/rediger', { type: 'produit', produit: $('f-name').value, phrase: $('f-idea').value || $('f-description').value, image: await shrink(file, 500) });
    if (!$('f-name').value.trim() && r.name) $('f-name').value = r.name;
    if (r.description) $('f-description').value = r.description;
    if (!$('f-category').value.trim() && r.category) $('f-category').value = r.category;
    say('Fiche proposée. Vérifiez-la, ajoutez le prix, puis publiez.', true);
  } finally { $('f-fill').disabled = false; }
});
// Retouche : la photo reste dans le téléphone, rien n'est envoyé avant « Publier ».
let retouched = '', cut = null;
function forget() { retouched = ''; cut = null; $('studio').hidden = true; }
const original = async () => $('f-image').files[0] || (editing?.image ? await (await fetch(picture(editing.image))).blob() : null);
$('f-image').onchange = () => { forget(); $('retouch').hidden = !$('f-image').files[0] && !editing?.image; };
const paint = name => {
  retouched = showcase(cut, name); $('after').src = retouched; $('f-remove').checked = false;
  [...$('backs').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.back === name));
};
for (const [id, label] of Object.entries(BACKDROPS)) { const b = button(label.name, () => paint(id), 'soft'); b.dataset.back = id; $('backs').append(b); }
$('retouch').onclick = guard(async () => {
  const file = await original(); if (!file) return say('Choisissez d’abord une photo.');
  $('retouch').disabled = true; say('L’IA détache le produit du fond… La première fois, comptez une à deux minutes.', true);
  try {
    cut = await detach(file);
    $('before').src = await shrink(file, 500); $('studio').hidden = false; paint('studio');
    say('Comparez, choisissez un fond, puis touchez « Publier ».', true);
  } finally { $('retouch').disabled = false; }
});
$('keep').onclick = () => { forget(); say('Votre photo d’origine sera gardée.', true); };

// Boutique officielle : reprend les articles déjà présents sur la page « Boutique » du site.
$('import').onclick = guard(async () => {
  const page = new DOMParser().parseFromString(await (await fetch('/boutique.html')).text(), 'text/html');
  const known = new Set(data.products.map(p => p.name)), kinds = { ordi: 'Ordinateurs', tel: 'Téléphones', tab: 'Tablettes', acc: 'Accessoires' };
  const todo = [...page.querySelectorAll('.prod')].map(a => ({ name: a.querySelector('h3').textContent.trim().slice(0, 100), category: kinds[a.dataset.c] || '', price: a.querySelector('.price').textContent.replace(/\D/g, ''), src: a.querySelector('img').getAttribute('src') })).filter(p => !known.has(p.name)).reverse();
  if (!todo.length) return say('Tous ces produits sont déjà dans votre boutique.', true);
  if (!confirm(`Ajouter ${todo.length} produit(s) de la page Boutique ? Gardez la page ouverte pendant l’envoi.`)) return;
  $('import').disabled = true;
  try {
    for (const [i, p] of todo.entries()) {
      say(`Envoi ${i + 1} sur ${todo.length}…`, true);
      await call('/boutique/produit', { name: p.name, category: p.category, price: p.price, promo: '', description: '', available: true, image: await shrink(await (await fetch('/' + p.src)).blob()) });
    }
    say('Produits ajoutés. Vérifiez chaque fiche : prix et disponibilité.', true);
  } finally { $('import').disabled = false; await load(); }
});
onSubmit($('login'), async () => {
  const r = await api('/boutique/connexion', { slug, password: $('password').value });
  shopKey.set(slug, r.key); $('login').reset(); await load(); $('login').hidden = true; $('app').hidden = false; sections(tabs, 'list');
});
onSubmit($('product'), guard(async () => {
  await call('/boutique/produit', { id: editing?.id, image: retouched || await shrink($('f-image').files[0]), removeImage: $('f-remove').checked, name: $('f-name').value, category: $('f-category').value,
    description: $('f-description').value, price: $('f-price').value, promo: $('f-promo').value, available: $('f-available').checked });
  editing = null; $('product').reset(); forget(); $('retouch').hidden = true; await load(); sections(tabs, 'list'); say('Produit publié.', true);
}));
onSubmit($('shop'), guard(async () => { await call('/boutique/infos', await readShop()); await load(); sections(tabs, 'list'); say('Boutique mise à jour.', true); }));
$('logout').onclick = async () => { try { await call('/boutique/deconnexion'); } catch {} ask(); say(''); };
$('view').href = '/b/' + slug;
(async () => {
  if (!shopKey.get(slug)) return ask();
  say('Chargement…', true);
  try { await load(); $('app').hidden = false; sections(tabs, 'list'); }
  catch (e) { if (e.status === 403) ask(); say(e.message); }
})();
