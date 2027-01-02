const read = shopForm($('fields'));
async function mine() {
  const d = await api('/boutique/mes');
  if (d.tarif.price !== null) $('price').textContent = `Activation : ${money(d.tarif.price)}${d.tarif.months ? ` pour ${d.tarif.months} mois` : ''}.`;
  $('mine-box').hidden = !d.shops.length;
  $('mine').replaceChildren(...d.shops.map(s => {
    const link = location.origin + '/b/' + s.slug;
    const pw = el('input', { type: 'password', placeholder: 'Nouveau mot de passe', autocomplete: 'new-password' }), pw2 = el('input', { type: 'password', placeholder: 'Confirmer', autocomplete: 'new-password' });
    return el('article', { className: 'card' }, el('h3', { textContent: s.name }), el('p', { textContent: `${s.state} · ${s.products} produit(s)` }), el('p', { textContent: link }),
      el('a', { className: 'btn dark', href: '/b/' + s.slug + '/gerer', textContent: 'Gérer mes produits' }), el('a', { className: 'btn line2', href: '/b/' + s.slug, textContent: 'Voir la boutique' }),
      button('Copier le lien', async () => { await navigator.clipboard.writeText(link); say('Lien copié.', true); }, 'btn line2'),
      s.state !== 'en ligne' && el('a', { className: 'btn wa', target: '_blank', rel: 'noopener', textContent: 'Demander l’activation', href: 'https://wa.me/22663122295?text=' + encodeURIComponent(`Bonjour, je souhaite activer ma boutique « ${s.name} » : ${link}`) }),
      el('details', {}, el('summary', { textContent: 'Mot de passe oublié' }), pw, pw2, button('Changer le mot de passe', async () => {
        try { await api('/boutique/mdp', { slug: s.slug, password: pw.value, password2: pw2.value }); pw.value = pw2.value = ''; say('Mot de passe changé.', true); } catch (e) { say(e.message); }
      }, 'btn dark')));
  }));
}
onSubmit($('new-shop'), async () => {
  if ($('pw').value !== $('pw2').value) throw new Error('Les deux mots de passe sont différents.');
  const r = await api('/boutique/creer', { ...await read(), password: $('pw').value, password2: $('pw2').value, accept: $('accept').checked });
  shopKey.set(r.slug, r.key); location.href = '/b/' + r.slug + '/gerer';
});
if (!session.get()) $('new-shop').replaceWith(el('div', {}, el('p', { textContent: 'Connectez-vous pour créer votre boutique. La création du compte est gratuite.' }), el('a', { className: 'btn dark', href: 'compte.html?next=creer-boutique.html', textContent: 'Continuer' })));
else mine().catch(e => { if (e.status === 401) location.href = 'compte.html?next=creer-boutique.html'; else say(e.message); });
