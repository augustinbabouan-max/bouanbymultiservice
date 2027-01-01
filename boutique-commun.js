// Commun à la vitrine, à la gestion et à la création des boutiques (après auth.js).
const money = n => Number(n).toLocaleString('fr-FR') + ' F CFA';
const picture = id => API + '/img/' + encodeURIComponent(id);
const slugFromPath = () => (location.pathname.match(/\/b\/([a-z0-9-]+)/) || [])[1] || new URLSearchParams(location.search).get('b') || '';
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
const SHOP_FIELDS = [['name', 'Nom de la boutique', 'input', 60], ['slogan', 'Phrase d’accroche (facultatif)', 'input', 120], ['about', 'Présentation (facultatif)', 'textarea', 800],
  ['location', 'Lieu et repères (ville, quartier, à côté de…)', 'textarea', 300], ['hours', 'Horaires (facultatif)', 'input', 120], ['phone', 'Numéro WhatsApp', 'input', 20],
  ['phone2', 'Numéro d’appel (facultatif)', 'input', 20], ['email', 'E-mail (facultatif)', 'input', 120]];
function shopForm(box, shop = {}) {
  const inputs = {};
  for (const [id, label, tag, max] of SHOP_FIELDS) {
    inputs[id] = el(tag, { maxLength: max, value: shop[id] || '', required: ['name', 'location', 'phone'].includes(id) });
    if (id.startsWith('phone')) inputs[id].inputMode = 'tel';
    box.append(el('label', {}, label, inputs[id]));
  }
  inputs.color = el('select', {}, ...[['nuit', 'Bleu nuit'], ['vert', 'Vert'], ['bordeaux', 'Bordeaux'], ['violet', 'Violet']].map(([value, textContent]) => el('option', { value, textContent })));
  inputs.color.value = shop.color || 'nuit';
  inputs.logo = el('input', { type: 'file', accept: 'image/*' });
  inputs.cover = el('input', { type: 'file', accept: 'image/*' });
  inputs.removeCover = el('input', { type: 'checkbox' });
  const idea = el('textarea', { maxLength: 500, rows: 2, placeholder: 'Ex. : je vends des téléphones et accessoires aux étudiants' });
  const fill = button('✨ Remplir avec l’IA', async () => {
    if (!inputs.name.value.trim()) return say('Écrivez d’abord le nom de votre boutique.');
    fill.disabled = true; say('L’IA rédige votre présentation…', true);
    try {
      const r = await api('/boutique/rediger', { type: 'shop', name: inputs.name.value, location: inputs.location.value, phrase: idea.value || inputs.about.value, ...(shop.slug && { slug: shop.slug, key: shopKey.get(shop.slug) }) });
      inputs.slogan.value = r.slogan || inputs.slogan.value; inputs.about.value = r.about || inputs.about.value;
      say('Texte proposé. Relisez-le et corrigez-le avant d’enregistrer.', true);
    } catch (e) { say(e.message); }
    fill.disabled = false;
  }, 'btn dark gold');
  inputs.name.closest('label').after(el('label', {}, 'Une petite phrase sur votre activité, l’IA fait le reste', idea), fill);
  inputs.ai = el('input', { type: 'checkbox', checked: shop.ai !== false });
  box.append(el('label', {}, 'Couleur de la boutique', inputs.color), el('label', {}, shop.logo ? 'Changer le logo (facultatif)' : 'Logo (facultatif)', inputs.logo),
    el('label', {}, 'Photo de bannière (facultatif : votre boutique, vos produits)', inputs.cover), ...(shop.cover ? [el('label', { className: 'line' }, inputs.removeCover, 'Retirer la bannière actuelle')] : []),
    el('label', { className: 'line' }, inputs.ai, 'Activer l’assistant IA sur ma boutique'));
  return async () => ({ ...Object.fromEntries(SHOP_FIELDS.map(([id]) => [id, inputs[id].value])), color: inputs.color.value, ai: inputs.ai.checked, logo: await shrink(inputs.logo.files[0], 500), cover: await shrink(inputs.cover.files[0], 1200), removeCover: inputs.removeCover.checked });
}
