const slug = slugFromPath(), cache = 'vitrine-' + slug;
let data, category = '', cart = {};
const price = p => p.promo ?? p.price;
function contact(s) {
  const wa = `https://wa.me/${s.phone}?text=` + encodeURIComponent('Bonjour ' + s.name + ', ');
  return [el('h2', { textContent: 'Nous trouver' }), el('p', { textContent: '📍 ' + s.location }), s.hours && el('p', { textContent: '🕒 ' + s.hours }), s.email && el('p', { textContent: '✉️ ' + s.email }),
    el('a', { className: 'btn wa', href: wa, target: '_blank', rel: 'noopener', textContent: 'WhatsApp' }), el('a', { className: 'btn soft', href: 'tel:+' + (s.phone2 || s.phone), textContent: 'Appeler' })].filter(Boolean);
}
function draw() {
  const s = data.shop;
  document.body.dataset.color = s.color; document.title = s.name; $('name').textContent = $('title').textContent = s.name;
  if (s.logo) { $('logo').src = picture(s.logo); $('logo').hidden = false; $('logo').alt = 'Logo ' + s.name; }
  $('slogan').textContent = s.slogan || s.location; $('about').textContent = s.about; $('about-box').hidden = !s.about;
  $('contact').replaceChildren(...contact(s));
  $('copy').textContent = `© ${new Date().getFullYear()} ${s.name}`;
  $('report').href = 'https://wa.me/22663122295?text=' + encodeURIComponent('Signalement de la boutique ' + slug + ' : ');
  $('open-chat').hidden = !s.ai; $('preview').hidden = !data.preview;
  const cats = [...new Set(data.products.map(p => p.category).filter(Boolean))];
  $('cats').replaceChildren(...(cats.length ? ['', ...cats].map(c => { const b = button(c || 'Tout', () => { category = c; draw(); }, ''); b.setAttribute('aria-pressed', c === category); return b; }) : []));
  list(); basket(); $('page').hidden = false;
}
function list() {
  const words = $('search').value.toLowerCase(), sort = $('sort').value;
  const found = data.products.filter(p => (!category || p.category === category) && (p.name + ' ' + p.description + ' ' + p.category).toLowerCase().includes(words));
  if (sort !== 'new') found.sort((a, b) => ((price(a) ?? Infinity) - (price(b) ?? Infinity)) * (sort === 'up' ? 1 : -1));
  $('list').replaceChildren(...(found.length ? found.map(p => el('article', { className: 'p' },
    el('div', { className: 'pic' }, p.image ? el('img', { src: picture(p.image), alt: p.name, loading: 'lazy' }) : '🛍️', p.promo !== null && el('span', { className: 'tag', textContent: 'Promo' })),
    el('div', { className: 'body' }, el('h3', { textContent: p.name }), p.description && el('p', { textContent: p.description }),
      el('p', { className: 'price' }, p.promo !== null && el('s', { textContent: money(p.price) }), price(p) !== null ? money(price(p)) : 'Prix sur demande'),
      p.available ? button('Ajouter', () => { cart[p.id] = (cart[p.id] || 0) + 1; basket(); }, '') : el('p', { textContent: 'Indisponible' })))) : [el('p', { textContent: data.products.length ? 'Aucun produit trouvé.' : 'Les produits arrivent bientôt.' })]));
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
$('open-cart').onclick = () => { $('chat').hidden = true; $('cart').hidden = false; };
$('open-chat').onclick = () => { $('cart').hidden = true; $('chat').hidden = false; };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { $(b.dataset.close).hidden = true; }; });
const talk = [];
$('ask').onsubmit = async e => {
  e.preventDefault();
  const text = $('question').value.trim(); if (!text) return;
  const show = (t, me) => { const p = el('p', { textContent: t, className: me ? 'me' : '' }); $('talk').append(p); p.scrollIntoView(); return p; };
  show(text, true); $('question').value = ''; talk.push({ role: 'user', text });
  const wait = show('…');
  try { const r = await api('/boutique/ia', { slug, messages: talk }); wait.textContent = r.reply; talk.push({ role: 'model', text: r.reply }); }
  catch { wait.textContent = 'Je ne peux pas répondre pour le moment. Écrivez à la boutique sur WhatsApp.'; }
};
(async () => {
  try { data = JSON.parse(localStorage.getItem(cache)); if (data?.shop) draw(); } catch {}
  if (!data) say('Ouverture de la boutique… La première fois, cela peut prendre une minute.', true);
  try {
    data = await api('/boutique/voir', { slug, key: shopKey.get(slug) });
    draw(); say('');
    try { data.preview ? localStorage.removeItem(cache) : localStorage.setItem(cache, JSON.stringify(data)); } catch {}
  } catch (e) {
    if (e.status === 404) { $('page').hidden = true; try { localStorage.removeItem(cache); } catch {} }
    say(e.message);
  }
})();
