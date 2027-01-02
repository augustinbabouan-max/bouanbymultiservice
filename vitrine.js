const slug = slugFromPath(), cache = 'vitrine-' + slug;
let data, category = '', cart = {};
const chez = name => /^chez\s/i.test(name) ? 'c' + name.slice(1) : 'chez ' + name;
const price = p => p.promo ?? p.price;
function contact(s) {
  const wa = `https://wa.me/${s.phone}?text=` + encodeURIComponent('Bonjour ' + s.name + ', ');
  return [el('h2', { textContent: 'Nous trouver' }), el('p', { textContent: '📍 ' + s.location }), s.hours && el('p', { textContent: '🕒 ' + s.hours }), s.email && el('p', { textContent: '✉️ ' + s.email }),
    el('a', { className: 'btn wa', href: wa, target: '_blank', rel: 'noopener', textContent: 'WhatsApp' }), el('a', { className: 'btn soft', href: 'tel:+' + (s.phone2 || s.phone), textContent: 'Appeler' })].filter(Boolean);
}
function draw() {
  const s = data.shop;
  document.body.dataset.color = s.color; if (!window.SHOP_SLUG) document.title = s.name; $('name').textContent = s.name;
  if (s.logo) { $('logo').src = picture(s.logo); $('logo').hidden = false; $('logo').alt = 'Logo ' + s.name; }
  $('slogan').textContent = s.slogan || s.location; $('about').textContent = s.about; $('about-box').hidden = !s.about;
  $('contact').replaceChildren(...contact(s)); $('contact').hidden = false;
  $('hero').style.backgroundImage = s.cover ? `linear-gradient(#000a,#000c),url("${picture(s.cover)}")` : '';
  $('big-logo').hidden = !s.logo; $('badge').hidden = Boolean(s.logo);
  if (s.logo) { $('big-logo').src = picture(s.logo); $('big-logo').alt = 'Logo ' + s.name; }
  $('badge').textContent = s.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  $('title').textContent = window.SHOP_SLUG ? 'La boutique Bouanby' : 'Bienvenue ' + chez(s.name);
  $('welcome').textContent = 'Qui sommes-nous ?'; $('hero-chat').hidden = !s.ai; $('hero-chat').href = $('open-chat').href = '/b/' + slug + '/assistant';
  $('story').textContent = s.story || ''; $('story-box').hidden = !s.story;
  $('highlights').replaceChildren(...(s.highlights || []).map(h => el('article', {}, el('h3', { textContent: h.title }), el('p', { textContent: h.text })))); $('highlights').hidden = !s.highlights?.length;
  if (window.SHOP_SLUG && !s.logo) { $('big-logo').src = '/images/logo.webp'; $('big-logo').alt = 'Logo ' + s.name; $('big-logo').hidden = false; $('badge').hidden = true; }
  opinions();
  const icons = ['✨', '🛍️', '⭐', '🎁', '📦', '🔥'];
  $('tiles').replaceChildren(...[...new Set(data.products.map(p => p.category).filter(Boolean))].slice(0, 5).map((c, i) =>
    el('a', { href: '#products', onclick: () => { category = c; draw(); } }, el('span', { textContent: icons[i] }), c)),
    el('a', { href: `https://wa.me/${s.phone}`, target: '_blank', rel: 'noopener' }, el('span', { textContent: '💬' }), 'Nous écrire'));
  $('copy').textContent = `© ${new Date().getFullYear()} ${s.name}`;
  $('report').href = 'https://wa.me/22663122295?text=' + encodeURIComponent('Signalement de la boutique ' + slug + ' : ');
  $('open-chat').hidden = !s.ai; $('preview').hidden = !data.preview;
  const cats = [...new Set(data.products.map(p => p.category).filter(Boolean))];
  $('cats').replaceChildren(...(cats.length ? ['', ...cats].map(c => { const b = button(c || 'Tout', () => { category = c; draw(); }, ''); b.setAttribute('aria-pressed', c === category); return b; }) : []));
  $('manage').hidden = Boolean(window.SHOP_SLUG) || !shopKey.get(slug); $('manage-link').href = '/b/' + slug + '/gerer';
  list(); basket(); $('page').hidden = false;
}
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
function opinions() {
  const { count = 0, average = 0 } = data.score || {};
  $('average').textContent = count ? `${stars(Math.round(average))} ${average.toLocaleString('fr-FR')} sur 5 · ${count} avis` : 'Soyez la première personne à donner votre avis.';
  $('review-list').replaceChildren(...(data.reviews || []).slice(0, 30).map(r => el('article', { className: 'box' }, el('p', { className: 'rating', textContent: stars(r.rating) }),
    el('p', { textContent: r.body }), el('p', { className: 'note', textContent: [r.name, r.product, new Date(r.created).toLocaleDateString('fr-FR')].filter(Boolean).join(' · ') }),
    r.reply && el('p', { className: 'answer' }, el('b', { textContent: 'Réponse de la boutique : ' }), r.reply))));
  const chosen = $('r-product').value;
  $('r-product').replaceChildren(el('option', { value: '', textContent: 'La boutique en général' }), ...data.products.map(p => el('option', { value: p.name, textContent: p.name })));
  $('r-product').value = chosen;
}
for (let n = 1; n <= 5; n++) $('stars').append(el('label', {}, el('input', { type: 'radio', name: 'rating', value: n, required: true }), '★'.repeat(n)));
$('r-kind').onchange = () => {
  const idea = $('r-kind').value === 'suggestion';
  $('review').querySelector('fieldset').hidden = idea; $('r-product').parentElement.hidden = idea;
  $('review').querySelectorAll('[name=rating]').forEach(i => { i.required = !idea; });
};
$('review').onsubmit = async e => {
  e.preventDefault();
  const out = $('r-msg'), send = $('review').querySelector('.main'), kind = $('r-kind').value;
  send.disabled = true; out.textContent = 'Envoi…';
  try {
    await api('/boutique/avis', { slug, kind, name: $('r-name').value, rating: Number($('review').elements.rating.value), product: $('r-product').value, text: $('r-text').value });
    $('review').reset(); $('r-kind').onchange(); out.textContent = kind === 'avis' ? 'Merci ! Votre avis sera visible après validation par la boutique.' : 'Merci ! Votre message a été envoyé à la boutique.';
  } catch (err) { out.textContent = err.message; }
  send.disabled = false;
};
function list() {
  const words = $('search').value.toLowerCase(), sort = $('sort').value;
  const found = data.products.filter(p => (!category || p.category === category) && (p.name + ' ' + p.description + ' ' + p.category).toLowerCase().includes(words));
  if (sort !== 'new') found.sort((a, b) => ((price(a) ?? Infinity) - (price(b) ?? Infinity)) * (sort === 'up' ? 1 : -1));
  $('list').replaceChildren(...(found.length ? found.map(p => el('article', { className: 'p' },
    el('div', { className: 'pic', onclick: () => detail(p) }, p.image ? el('img', { src: picture(p.image), alt: p.name, loading: 'lazy' }) : '🛍️', p.promo !== null && el('span', { className: 'tag', textContent: 'Promo' }), Date.now() - new Date(p.created || 0) < 14 * 864e5 && el('span', { className: 'tag new', textContent: 'Nouveau' })),
    el('div', { className: 'body' }, el('h3', { textContent: p.name }), p.description && el('p', { textContent: p.description }),
      el('p', { className: 'price' }, p.promo !== null && el('s', { textContent: money(p.price) }), price(p) !== null ? money(price(p)) : 'Prix sur demande'),
      p.available ? button('🛒 Ajouter', () => { cart[p.id] = (cart[p.id] || 0) + 1; basket(); say(''); }, '') : el('p', { textContent: 'Indisponible' }),
      el('a', { className: 'btn wa', target: '_blank', rel: 'noopener', textContent: 'Commander', href: `https://wa.me/${data.shop.phone}?text=` + encodeURIComponent(`Bonjour, je suis intéressé par « ${p.name} ». Est-il disponible ?`) })))) : [el('p', { textContent: data.products.length ? 'Aucun produit trouvé.' : 'Les produits arrivent bientôt.' })]));
}
function detail(p) {
  $('p-name').textContent = p.name;
  $('p-info').replaceChildren(...[p.image && el('img', { src: picture(p.image), alt: p.name, className: 'full' }), p.description && el('p', { textContent: p.description }),
    el('p', { className: 'price' }, p.promo !== null && el('s', { textContent: money(p.price) }), price(p) !== null ? money(price(p)) : 'Prix sur demande'),
    el('a', { className: 'btn wa', target: '_blank', rel: 'noopener', textContent: 'Demander sur WhatsApp', href: `https://wa.me/${data.shop.phone}?text=` + encodeURIComponent(`Bonjour, je suis intéressé par « ${p.name} ».`) })].filter(Boolean));
  const about = (data.reviews || []).filter(r => r.product === p.name).slice(0, 10);
  $('p-info').append(...about.map(r => el('div', { className: 'answer' }, el('p', { className: 'rating', textContent: stars(r.rating) }), el('p', { textContent: r.body }), el('p', { className: 'note', textContent: r.name }))),
    button('⭐ Donner mon avis sur ce produit', () => { $('product').hidden = true; $('r-kind').value = 'avis'; $('r-kind').onchange(); $('r-product').value = p.name; $('review').scrollIntoView({ behavior: 'smooth' }); }, 'soft'));
  $('cart').hidden = true; $('product').hidden = false;
}
function basket() {
  const items = data.products.filter(p => cart[p.id] > 0 && p.available);
  $('count').textContent = items.reduce((n, p) => n + cart[p.id], 0);
  $('lines').replaceChildren(...(items.length ? items.map(p => el('div', { className: 'row' }, el('span', { textContent: `${cart[p.id]} × ${p.name}` }),
    el('span', {}, button('−', () => { cart[p.id]--; basket(); }, 'soft'), ' ', button('+', () => { cart[p.id]++; basket(); }, 'soft')))) : [el('p', { textContent: 'Votre panier est vide.' })]));
  const total = items.reduce((n, p) => n + (price(p) || 0) * cart[p.id], 0), unknown = items.some(p => price(p) === null);
  $('total').textContent = items.length ? `Total indicatif : ${money(total)}${unknown ? ' + prix à confirmer' : ''}` : '';
  $('order').disabled = !items.length;
  return { items, total, unknown };
}
$('order').onclick = () => {
  const { items, total, unknown } = basket(), name = $('c-name').value.trim(), place = $('c-place').value.trim();
  const text = [`Bonjour ${data.shop.name}, je souhaite commander :`, ...items.map(p => `• ${cart[p.id]} × ${p.name}${price(p) !== null ? ' — ' + money(price(p)) : ''}`),
    `Total indicatif : ${money(total)}${unknown ? ' + prix à confirmer' : ''}`, name && 'Nom : ' + name, place && 'Lieu : ' + place].filter(Boolean).join('\n');
  window.open(`https://wa.me/${data.shop.phone}?text=` + encodeURIComponent(text), '_blank', 'noopener');
};
$('search').oninput = list; $('sort').onchange = list;
$('open-cart').onclick = () => { $('cart').hidden = false; };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { $(b.dataset.close).hidden = true; }; });
(async () => {
  try { data = JSON.parse(localStorage.getItem(cache)); if (data?.shop) draw(); } catch {}
  // Boutique du site : les articles s'affichent tout de suite, même si le serveur se réveille.
  if (!data?.shop && window.SHOP_SLUG) { try { data = await (await fetch('/boutique-initiale.json')).json(); draw(); } catch {} }
  if (!data) say('Ouverture de la boutique… La première fois, cela peut prendre une minute.', true);
  try {
    data = await api('/boutique/voir', { slug, key: shopKey.get(slug) });
    draw(); say('');
    try { data.preview ? localStorage.removeItem(cache) : localStorage.setItem(cache, JSON.stringify(data)); } catch {}
  } catch (e) {
    if (window.SHOP_SLUG) return;
    if (e.status === 404) { $('page').hidden = true; try { localStorage.removeItem(cache); } catch {} }
    say(e.message);
  }
})();
