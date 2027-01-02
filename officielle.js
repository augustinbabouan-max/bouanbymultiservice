// Montre le lien vers la boutique officielle dès qu'elle contient des produits.
(() => {
  const box = document.getElementById('officielle'); if (!box) return;
  fetch('https://assistant-bouanby.onrender.com/boutique/voir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: 'bouanby-multiservices' }) })
    .then(r => r.ok ? r.json() : null).then(d => { if (d?.products?.length) box.hidden = false; }).catch(() => {});
})();
