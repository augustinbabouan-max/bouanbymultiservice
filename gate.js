// Compte obligatoire : sans connexion, on est envoyé vers « Mon compte ».
// Pour rouvrir le site à tout le monde, mettre OBLIGATOIRE à false.
(() => {
  const OBLIGATOIRE = true, KEY = 'bouanby-session';
  if (!OBLIGATOIRE) return;
  let token = null;
  try { token = localStorage.getItem(KEY) || sessionStorage.getItem(KEY); } catch {}
  const page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') + '.html';
  const offer = new URLSearchParams(location.search).get('offre');
  if (offer) try { sessionStorage.setItem('bouanby-offre', offer); } catch {}
  const go = () => location.replace('compte.html?next=' + page);
  if (!token) return go();
  // Une session expirée est retirée. Si le serveur ne répond pas, on laisse la page affichée.
  fetch('https://assistant-bouanby.onrender.com/moi', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' })
    .then(r => { if (r.status === 401) { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {} go(); } })
    .catch(() => {});
})();
