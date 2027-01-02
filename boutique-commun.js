// Commun à la vitrine, à la gestion et à la création des boutiques (après auth.js).
const money = n => Number(n).toLocaleString('fr-FR') + ' F CFA';
// « site:… » désigne une photo déjà publiée avec le site.
const picture = id => id.startsWith('site:') ? '/' + id.slice(5) : API + '/img/' + encodeURIComponent(id);
const slugFromPath = () => window.SHOP_SLUG || (location.pathname.match(/\/b\/([a-z0-9-]+)/) || [])[1] || new URLSearchParams(location.search).get('b') || '';
const shopKey = {
  get(slug) { try { return localStorage.getItem('boutique-' + slug) || ''; } catch { return this.mem || ''; } },
  set(slug, v) { this.mem = v; try { v ? localStorage.setItem('boutique-' + slug, v) : localStorage.removeItem('boutique-' + slug); } catch {} }
};
// Réduit la photo dans le téléphone avant l'envoi : plus rapide et moins de données.
async function shrink(file, max = 900) {
  if (!file) return '';
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('Cette image ne peut pas être lue. Choisissez une photo JPG ou PNG.'); });
    for (let size = max; size > 200; size = Math.round(size * 0.75)) {
      const k = Math.min(1, size / Math.max(img.width, img.height));
      const c = el('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let out = c.toDataURL('image/webp', 0.8);
      if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', 0.8);
      if (out.length < 390000) return out;
    }
    throw new Error('Photo trop lourde. Choisissez-en une autre.');
  } finally { URL.revokeObjectURL(url); }
}

// Champs d'une boutique, partagés entre la création et la modification.
function shopForm(box, shop = {}) {
  const inputs = {};
  const field = (id, label, tag, max, props = {}) => {
    inputs[id] = el(tag, { maxLength: max, value: shop[id] || '', required: ['name', 'location', 'phone'].includes(id), ...props });
    if (id.startsWith('phone')) inputs[id].inputMode = 'tel';
    box.append(el('label', {}, label, inputs[id]));
  };
  const step = text => box.append(el('h3', { className: 'step', textContent: text }));
  step('1. Présentez votre projet à Nafa');
  field('name', 'Nom de la boutique', 'input', 60);
  field('location', 'Lieu et repères (ville, quartier, à côté de…)', 'textarea', 300, { rows: 2 });
  inputs.logo = el('input', { type: 'file', accept: 'image/*' });
  box.append(el('label', {}, shop.logo ? 'Changer le logo (facultatif)' : 'Logo (facultatif)', inputs.logo));
  const idea = el('textarea', { maxLength: 500, rows: 2, placeholder: 'Ex. : je vends des téléphones et des accessoires aux étudiants' });
  const refs = el('textarea', { maxLength: 1200, rows: 5, placeholder: 'Ex. : 3 ans d’expérience, formation suivie, produits ou marques proposés, services, clients habituels, ce que les gens apprécient chez vous…' });
  const fill = button('✨ Nafa, prépare ma page d’accueil', async () => {
    if (!inputs.name.value.trim()) return say('Écrivez d’abord le nom de votre boutique.');
    fill.disabled = true; note.textContent = 'Nafa rédige votre page, quelques secondes…';
    try {
      const r = await api('/boutique/rediger', { type: 'shop', name: inputs.name.value, location: inputs.location.value, phrase: idea.value || inputs.about.value, refs: refs.value, image: await shrink(inputs.logo.files[0], 400), ...(shop.slug && { slug: shop.slug, key: shopKey.get(shop.slug) }) });
      for (const id of ['slogan', 'about', 'story']) if (r[id]) inputs[id].value = r[id];
      (r.highlights || []).forEach((h, i) => { if (cards[i]) { cards[i][0].value = h.title; cards[i][1].value = h.text; } });
      if ([...inputs.color.options].some(o => o.value === r.color)) inputs.color.value = r.color;
      details.open = true; note.textContent = '✓ Votre page est proposée ci-dessous. Relisez, corrigez et gardez seulement ce qui est vrai.';
    } catch (e) { note.textContent = e.message; }
    fill.disabled = false;
  }, 'btn dark gold');
  const note = el('p', { className: 'note', role: 'status', textContent: 'Plus vos références sont précises, plus votre page vous ressemble. Nafa n’invente rien à votre place.' });
  box.append(el('div', { className: 'nafa' }, el('p', {}, el('b', { textContent: '🤝 Bonjour, je suis Nafa. ' }), 'Dites-moi ce que vous faites : je prépare une page d’accueil professionnelle pour votre boutique.'),
    el('label', {}, 'Votre activité en une phrase', idea), el('label', {}, 'Vos références et votre savoir-faire (facultatif)', refs), fill, note));
  step('2. Votre page d’accueil (modifiable)');
  field('slogan', 'Phrase d’accroche', 'input', 120);
  field('about', 'Message de bienvenue', 'textarea', 800, { rows: 4 });
  field('story', 'Notre savoir-faire', 'textarea', 900, { rows: 5 });
  const cards = [0, 1, 2, 3].map(i => [el('input', { maxLength: 50, value: shop.highlights?.[i]?.title || '', placeholder: 'Titre' }), el('input', { maxLength: 160, value: shop.highlights?.[i]?.text || '', placeholder: 'Une phrase' })]);
  const details = el('details', { open: Boolean(shop.highlights?.length) }, el('summary', { textContent: 'Points forts (jusqu’à 4)' }), ...cards.map((c, i) => el('label', {}, 'Point fort ' + (i + 1), ...c)));
  box.append(details);
  step('3. Contact et apparence');
  field('phone', 'Numéro WhatsApp', 'input', 20);
  field('phone2', 'Numéro d’appel (facultatif)', 'input', 20);
  field('hours', 'Horaires (facultatif)', 'input', 120);
  field('email', 'E-mail (facultatif)', 'input', 120);
  inputs.color = el('select', {}, ...[['nuit', 'Bleu nuit'], ['vert', 'Vert'], ['bordeaux', 'Bordeaux'], ['violet', 'Violet']].map(([value, textContent]) => el('option', { value, textContent })));
  inputs.color.value = shop.color || 'nuit';
  inputs.cover = el('input', { type: 'file', accept: 'image/*' });
  inputs.removeCover = el('input', { type: 'checkbox' });
  inputs.ai = el('input', { type: 'checkbox', checked: shop.ai !== false });
  box.append(el('label', {}, 'Couleur de la boutique', inputs.color), el('label', {}, 'Photo de bannière (facultatif : votre boutique, vos produits)', inputs.cover),
    ...(shop.cover ? [el('label', { className: 'line' }, inputs.removeCover, 'Retirer la bannière actuelle')] : []),
    el('label', { className: 'line' }, inputs.ai, 'Activer Nafa, l’assistant IA, sur ma boutique'));
  return async () => ({ ...Object.fromEntries(['name', 'slogan', 'about', 'story', 'location', 'hours', 'phone', 'phone2', 'email'].map(id => [id, inputs[id].value])), highlights: cards.map(([t, x]) => ({ title: t.value, text: x.value })),
    color: inputs.color.value, ai: inputs.ai.checked, logo: await shrink(inputs.logo.files[0], 500), cover: await shrink(inputs.cover.files[0], 1200), removeCover: inputs.removeCover.checked });
}
