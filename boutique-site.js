// Boutique du site : les administrateurs ajoutent et modifient les produits sans mot de passe de boutique.
(() => {
  if (!session.get()) return;
  const manage = hash => async () => {
    try {
      say('Ouverture de la gestion…', true);
      const r = await api('/admin/ma-boutique');
      shopKey.set(r.slug, r.key); location.href = '/b/' + r.slug + '/gerer' + hash;
    } catch (e) { say(e.message); }
  };
  $('add-product').onclick = manage('#ajouter'); $('edit-products').onclick = manage('');
  api('/moi').then(r => { if (r.user.admin) $('admin-bar').hidden = false; }).catch(() => {});
})();
