let ticket = '', resetToken = '', remember = true, timer;
const views = ['login', 'signup', 'verify', 'forgot', 'reset'];
let email = false; // Google d'abord : le formulaire e-mail ne s'ouvre que sur demande.
function show(v) {
  const entry = ['login', 'signup'].includes(v);
  sections(views, v);
  $('providers').hidden = !entry; $('email-zone').hidden = !entry || !email;
  if (entry && !email) { $('login').hidden = $('signup').hidden = true; }
}
const useEmail = () => { email = true; $('use-email').hidden = true; show('login'); };
$('use-email').onclick = useEmail;
// Après connexion, retour à la page demandée (uniquement une page du site).
const next = (new URLSearchParams(location.search).get('next') || '').match(/^[a-z-]+\.html$/)?.[0];
const enter = r => { session.set(r.token, remember); location.href = next && next !== 'compte.html' ? next : r.user.admin ? 'admin.html' : 'espace.html'; };

function cooldown() {
  let s = 60; const b = $('resend');
  clearInterval(timer); b.disabled = true;
  const tick = () => { b.textContent = s > 0 ? `Renvoyer le code (${s} s)` : 'Renvoyer le code'; if (s-- <= 0) { clearInterval(timer); b.disabled = false; } };
  tick(); timer = setInterval(tick, 1000);
}
function strength(p) {
  let n = 0;
  if (p.length >= 8) n++; if (p.length >= 12) n++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) n++;
  if (p.length < 8) n = 0;
  $('meter').value = n;
  $('meter-text').textContent = !p ? '' : p.length < 8 ? 'Trop court (8 caractères minimum)' : ['Faible', 'Faible', 'Moyen', 'Bon', 'Très bon'][n];
}
const same = (a, b) => { if ($(a).value !== $(b).value) throw new Error('Les deux mots de passe sont différents.'); };

// Bouton officiel « Continuer avec Google », dessiné par Google.
function google_(clientId) {
  const s = el('script', { src: 'https://accounts.google.com/gsi/client', async: true });
  s.onload = () => {
    google.accounts.id.initialize({ client_id: clientId, callback: async r => {
      say('Connexion avec Google…', true);
      try { remember = true; enter(await api('/auth/google', { credential: r.credential })); } catch (e) { say(e.message); }
    } });
    google.accounts.id.renderButton($('google'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'fr', width: Math.min($('google').clientWidth || 300, 400) });
  };
  s.onerror = () => { $('google').textContent = 'Google ne se charge pas. Utilisez votre e-mail.'; useEmail(); };
  document.head.append(s);
}

onSubmit($('login'), async () => {
  remember = $('l-remember').checked;
  enter(await api('/auth/login', { email: $('l-email').value, password: $('l-pass').value, remember }));
});
onSubmit($('signup'), async () => {
  same('s-pass', 's-pass2');
  if (await leaked($('s-pass').value)) throw new Error(LEAKED);
  const r = await api('/auth/register', { firstName: $('s-first').value, lastName: $('s-last').value, email: $('s-email').value, password: $('s-pass').value, terms: $('s-terms').checked });
  ticket = r.ticket; $('verify-to').textContent = $('s-email').value;
  show('verify'); cooldown();
});
onSubmit($('verify'), async () => { remember = true; enter(await api('/auth/verify', { ticket, code: $('v-code').value, remember })); });
onSubmit($('forgot'), async () => {
  await api('/auth/forgot', { email: $('f-email').value });
  say('Si un compte existe pour cette adresse, un lien vient d’être envoyé. Regardez aussi les courriers indésirables.', true);
});
onSubmit($('reset'), async () => {
  same('r-pass', 'r-pass2');
  if (await leaked($('r-pass').value)) throw new Error(LEAKED);
  await api('/auth/reset', { token: resetToken, password: $('r-pass').value });
  session.clear(); $('reset').reset(); show('login'); say('Mot de passe changé. Connectez-vous.', true);
});
$('resend').onclick = async () => { try { await api('/auth/resend', { ticket }); cooldown(); say('Nouveau code envoyé.', true); } catch (e) { say(e.message); } };
let wait;
$('s-pass').oninput = e => {
  const p = e.target.value;
  strength(p); clearTimeout(wait);
  if (p.length >= 8) wait = setTimeout(async () => {
    if (await leaked(p) && $('s-pass').value === p) { $('meter').value = 1; $('meter-text').textContent = '⚠️ ' + LEAKED; }
  }, 600);
};
$('tab-login').onclick = $('to-login').onclick = () => show('login');
$('tab-signup').onclick = $('to-signup').onclick = () => show('signup');
$('to-forgot').onclick = () => { show('forgot'); $('f-email').value = $('l-email').value; };
document.querySelectorAll('.back').forEach(b => { b.onclick = () => show('login'); });

(async () => {
  const hash = location.hash.match(/^#reset=([\w-]+)$/);
  if (hash) { resetToken = hash[1]; history.replaceState(null, '', location.pathname); }
  show(resetToken ? 'reset' : 'login');
  say('Préparation… La première fois, cela peut prendre une minute.', true);
  try {
    const cfg = await api('/auth/config');
    if (!cfg.ready) { $('box').hidden = true; $('soon').hidden = false; return; }
    say('');
    if (cfg.google) google_(cfg.google); else { document.querySelector('.google-first').hidden = true; useEmail(); }
    if (!resetToken && session.get()) enter({ token: session.get(), user: (await api('/moi')).user });
  } catch (e) { say(e.status === 401 ? '' : e.message); if (e.status !== 401) useEmail(); }
})();
