const views = ['login', 'signup', 'verify', 'forgot', 'reset', 'space'];
let pending = '', mode = 'email', timer;

function show(v) {
  views.forEach(x => { $(x).hidden = x !== v; });
  $('tabs').hidden = !['login', 'signup'].includes(v);
  $('providers').hidden = !['login', 'signup'].includes(v) || !CFG.google;
  $('tab-login').setAttribute('aria-pressed', v === 'login');
  $('tab-signup').setAttribute('aria-pressed', v === 'signup');
  $('lesson').hidden = true;
  $('box').hidden = false;
  say('');
  scrollTo(0, 0);
}

function cooldown() {
  let s = 60;
  const b = $('resend');
  clearInterval(timer);
  b.disabled = true;
  b.textContent = 'Renvoyer le code (60 s)';
  timer = setInterval(() => {
    b.textContent = --s > 0 ? `Renvoyer le code (${s} s)` : 'Renvoyer le code';
    if (s <= 0) { clearInterval(timer); b.disabled = false; }
  }, 1000);
}

function askCode(email, kind) {
  pending = email; mode = kind;
  show(kind === 'recovery' ? 'reset' : 'verify');
  $(kind === 'recovery' ? 'reset-to' : 'verify-to').textContent = email;
  $('resend-row').hidden = false;
  cooldown();
}

async function space() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return show('login');
  show('space');
  $('resend-row').hidden = true;
  const u = session.user;
  $('who').textContent = u.user_metadata?.full_name || u.user_metadata?.name || u.email;
  $('mail').textContent = u.email;
  $('courses').textContent = '';
  $('admin-link').hidden = true;
  say('Chargement de vos cours… La première fois, cela peut prendre une minute.', true);
  try {
    const me = await api('/moi');
    say('');
    $('admin-link').hidden = !me.admin;
    $('none').hidden = me.courses.length > 0;
    for (const c of me.courses) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn dark'; b.textContent = 'Ouvrir : ' + c.title;
      b.onclick = () => open(c.id);
      $('courses').append(b);
    }
  } catch (e) { say(fr(e)); }
}

async function open(course) {
  say('Ouverture du cours…', true);
  try {
    const j = await api('/cours', { course });
    $('body').innerHTML = j.html;
    $('box').hidden = true; $('lesson').hidden = false; say(''); scrollTo(0, 0);
  } catch (e) { say(fr(e)); }
}

// Un envoi à la fois ; le bouton est bloqué pendant la demande.
function onSubmit(id, work) {
  $(id).onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('button.main');
    b.disabled = true; say('Patientez…', true);
    try { await work(); } catch (x) { say(fr(x)); }
    b.disabled = false;
  };
}
const check = r => { if (r.error) throw r.error; return r.data; };
const same = (a, b) => { if ($(a).value !== $(b).value) throw new Error('Les deux mots de passe sont différents.'); };

if (!sb) {
  $('box').hidden = true;
  $('soon').hidden = false;
} else {
  onSubmit('login', async () => {
    const email = $('l-email').value.trim();
    const { error } = await sb.auth.signInWithPassword({ email, password: $('l-pass').value });
    if (error?.code === 'email_not_confirmed') {
      check(await sb.auth.resend({ type: 'signup', email }));
      return askCode(email, 'email');
    }
    if (error) throw error;
    $('login').reset(); await space();
  });
  onSubmit('signup', async () => {
    same('s-pass', 's-pass2');
    const email = $('s-email').value.trim();
    const full_name = ($('s-first').value.trim() + ' ' + $('s-last').value.trim()).trim();
    const data = check(await sb.auth.signUp({ email, password: $('s-pass').value, options: { data: { full_name } } }));
    if (data.user && data.user.identities?.length === 0) throw new Error('Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié ».');
    $('signup').reset();
    if (data.session) return space();
    askCode(email, 'email');
  });
  onSubmit('verify', async () => {
    check(await sb.auth.verifyOtp({ email: pending, token: $('v-code').value.trim(), type: 'email' }));
    $('verify').reset(); await space();
  });
  onSubmit('forgot', async () => {
    const email = $('f-email').value.trim();
    check(await sb.auth.resetPasswordForEmail(email));
    askCode(email, 'recovery');
    say('Si un compte existe pour cette adresse, un code vient d’être envoyé.', true);
  });
  let verified = false;
  onSubmit('reset', async () => {
    same('r-pass', 'r-pass2');
    // Le code ne sert qu'une fois : on ne le revérifie pas si seul le mot de passe a été refusé.
    if (!verified) { check(await sb.auth.verifyOtp({ email: pending, token: $('r-code').value.trim(), type: 'recovery' })); verified = true; }
    check(await sb.auth.updateUser({ password: $('r-pass').value }));
    verified = false; $('reset').reset(); await space(); say('Mot de passe changé.', true);
  });
  $('resend').onclick = async () => {
    try {
      check(mode === 'recovery' ? await sb.auth.resetPasswordForEmail(pending) : await sb.auth.resend({ type: 'signup', email: pending }));
      cooldown(); say('Nouveau code envoyé.', true);
    } catch (e) { say(fr(e)); }
  };
  $('tab-login').onclick = () => show('login');
  $('tab-signup').onclick = () => show('signup');
  $('to-forgot').onclick = () => { show('forgot'); $('resend-row').hidden = true; $('f-email').value = $('l-email').value; };
  document.querySelectorAll('.back').forEach(b => { b.onclick = () => { verified = false; $('resend-row').hidden = true; show('login'); }; });
  $('logout').onclick = async () => { await sb.auth.signOut(); $('body').textContent = ''; show('login'); };
  $('return').onclick = () => { $('lesson').hidden = true; $('box').hidden = false; };
  $('print').onclick = () => print();
  googleButton($('google'), space);
  space();
}
