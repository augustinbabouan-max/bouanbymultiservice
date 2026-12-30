// Commun aux pages « Mon compte » et « Administration ».
const API = 'https://assistant-bouanby.onrender.com';
const $ = i => document.getElementById(i);
const CFG = window.AUTH || {};
const sb = CFG.url && CFG.key && window.supabase ? window.supabase.createClient(CFG.url, CFG.key) : null;

async function api(path, data = {}) {
  const { data: { session } } = await sb.auth.getSession();
  const headers = { 'Content-Type': 'application/json' };
  if (session) headers.Authorization = 'Bearer ' + session.access_token;
  const r = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Erreur. Réessayez.');
  return j;
}

// Messages d'erreur simples, en français.
function fr(e) {
  const c = e.code || '', m = e.message || '';
  if (c === 'invalid_credentials') return 'E-mail ou mot de passe incorrect.';
  if (c === 'email_not_confirmed') return 'Votre adresse e-mail n’est pas encore vérifiée.';
  if (c === 'user_already_exists' || c === 'email_exists') return 'Un compte existe déjà avec cette adresse.';
  if (c === 'otp_expired') return 'Code incorrect ou expiré. Demandez un nouveau code.';
  if (c === 'weak_password') return 'Mot de passe trop faible : au moins 8 caractères.';
  if (c === 'same_password') return 'Choisissez un mot de passe différent de l’ancien.';
  if (c === 'email_address_invalid' || c === 'validation_failed') return 'Adresse e-mail invalide.';
  if (c.startsWith('over_') || e.status === 429) return 'Trop de demandes. Patientez quelques minutes.';
  if (m === 'Failed to fetch' || e.name === 'AuthRetryableFetchError') return 'Connexion impossible. Vérifiez votre réseau et réessayez.';
  return m && !e.code && !e.status ? m : 'Une erreur est survenue. Réessayez.';
}

function say(text, ok) { const m = $('msg'); m.textContent = text; m.className = 'msg-line' + (text ? (ok ? ' ok' : ' info') : ''); }

// Bouton officiel « Continuer avec Google » (dessiné par Google lui-même).
function googleButton(box, done) {
  if (!CFG.google) { box.hidden = true; return; }
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  s.onload = async () => {
    const nonce = crypto.randomUUID() + crypto.randomUUID();
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))), b => b.toString(16).padStart(2, '0')).join('');
    google.accounts.id.initialize({
      client_id: CFG.google, nonce: hash,
      callback: async r => {
        const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: r.credential, nonce });
        if (error) say(fr(error)); else done();
      }
    });
    google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'fr', width: Math.min(box.clientWidth || 300, 400) });
  };
  s.onerror = () => { box.textContent = 'La connexion Google ne se charge pas. Utilisez votre e-mail.'; };
  document.head.append(s);
}

document.addEventListener('click', e => {
  const b = e.target.closest('.eye');
  if (!b) return;
  const i = b.previousElementSibling, show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.textContent = show ? 'Masquer' : 'Afficher';
});
