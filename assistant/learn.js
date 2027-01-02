// Espace apprenant et administration. Tous les droits sont vérifiés ici, côté serveur.
const crypto = require('crypto');
const { q } = require('./db');
const { journal, fail, limit } = require('./auth');
const mail = require('./mail');
const { hasDoc, read, codeFor, phoneOf } = require('./acces');

const pack = require('./pack');
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const link = v => { const s = clean(v, 500); if (s && !/^https:\/\/[^\s<>"]+$/.test(s)) throw fail(400, 'Les liens doivent commencer par https://'); return s; };
const packLessons = id => pack.has(id) ? pack.content(id).lessons : [];
const builtIn = id => (hasDoc(id) ? 1 : 0) + packLessons(id).length;
const lessonsOf = async id => [
  ...packLessons(id).map(({ id, module, title }) => ({ id, module, title })),
  ...(hasDoc(id) ? [{ id: 'doc', module: 'Cours complet', title: 'Le cours pas à pas' }] : []),
  ...(await q('SELECT id::text, module, title FROM lessons WHERE course_id=$1 ORDER BY position, id', [id]))
];
async function courseOf(id) {
  const [c] = await q('SELECT * FROM courses WHERE id=$1', [clean(id, 60)]);
  if (!c) throw fail(404, 'Formation introuvable.');
  return c;
}
async function allowed(user, id) {
  const c = await courseOf(id);
  if (user.admin) return c;
  const [e] = await q('SELECT active FROM enrollments WHERE user_id=$1 AND course_id=$2', [user.id, c.id]);
  if (!e?.active) throw fail(403, 'Ce cours n’est pas encore ouvert sur votre compte.');
  return c;
}
async function certify(user, course) {
  const lessons = await lessonsOf(course.id);
  if (!lessons.length) return;
  const done = new Set((await q('SELECT lesson FROM progress WHERE user_id=$1 AND course_id=$2', [user.id, course.id])).map(r => r.lesson));
  if (!lessons.every(l => done.has(l.id))) return;
  if (course.quiz.length && !(await q('SELECT 1 FROM results WHERE user_id=$1 AND course_id=$2 AND passed', [user.id, course.id])).length) return;
  const number = 'BM-' + new Date().getFullYear() + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const rows = await q('INSERT INTO certificates(number,user_id,course_id,title,name) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING number',
    [number, user.id, course.id, course.title, (user.first_name + ' ' + user.last_name).trim()]);
  if (rows.length) await journal(user.id, 'Certificat obtenu : ' + course.title);
}

async function learner(url, d, user) {
  if (url === '/tableau') {
    const courses = await q(`SELECT c.id, c.title, c.summary, c.price, jsonb_array_length(c.quiz) AS questions, e.active,
      (SELECT count(*) FROM lessons l WHERE l.course_id=c.id)::int AS lessons,
      (SELECT count(*) FROM progress p WHERE p.user_id=$1 AND p.course_id=c.id)::int AS done
      FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id AND e.user_id=$1
      WHERE c.published OR e.active ORDER BY c.title`, [user.id]);
    for (const c of courses) { c.lessons += builtIn(c.id); c.active = user.admin ? true : c.active; }
    const certificates = await q('SELECT number, title, name, issued FROM certificates WHERE user_id=$1 ORDER BY issued DESC', [user.id]);
    return {
      payments: await q('SELECT course_id, method, phone, reference FROM payments WHERE user_id=$1', [user.id]),
      courses, certificates, model: Boolean(user.admin), signature: certificates.length || user.admin ? pack.signature() : '',
      history: await q('SELECT action, at FROM journal WHERE user_id=$1 AND NOT admin ORDER BY id DESC LIMIT 20', [user.id])
    };
  }
  if (url === '/inscrire') {
    const c = await courseOf(d.course);
    if (!c.published) throw fail(404, 'Formation introuvable.');
    const rows = await q('INSERT INTO enrollments(user_id,course_id,active) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING active', [user.id, c.id, c.price === 0]);
    if (rows.length) await journal(user.id, 'Inscription : ' + c.title);
    return { active: c.price === 0 };
  }
  // Le client déclare son paiement : rien ne s'ouvre ici, l'administrateur vérifie l'argent reçu puis ouvre l'accès.
  if (url === '/paiement') {
    const c = await courseOf(d.course);
    const [e] = await q('SELECT active FROM enrollments WHERE user_id=$1 AND course_id=$2', [user.id, c.id]);
    if (!e || e.active || !c.price) throw fail(400, e?.active ? 'Cette formation est déjà ouverte.' : 'Inscrivez-vous d’abord à la formation.');
    const phone = phoneOf(d.phone), reference = clean(d.reference, 60).toUpperCase().replace(/\s+/g, '');
    if (!['orange', 'wave'].includes(d.method)) throw fail(400, 'Choisissez Orange Money ou Wave.');
    if (!phone) throw fail(400, 'Écrivez le numéro à 8 chiffres qui a payé.');
    if (!/^[A-Z0-9._-]{6,40}$/.test(reference)) throw fail(400, 'Copiez l’identifiant de la transaction reçu par SMS ou affiché dans Wave (au moins 6 caractères).');
    limit('pay:' + user.id, 10, 60);
    if ((await q('SELECT 1 FROM payments WHERE reference=$1 AND NOT (user_id=$2 AND course_id=$3)', [reference, user.id, c.id])).length) throw fail(409, 'Cette référence de transaction a déjà été envoyée.');
    await q(`INSERT INTO payments(user_id,course_id,amount,method,phone,reference) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT (user_id,course_id) DO UPDATE SET amount=$3, method=$4, phone=$5, reference=$6, created=now()`, [user.id, c.id, c.price, d.method, phone, reference]);
    await journal(user.id, 'Paiement déclaré : ' + c.title);
    for (const to of (process.env.ADMIN_EMAILS || '').split(',').map(x => x.trim()).filter(Boolean))
      Promise.resolve(mail.send(to, 'Paiement à vérifier : ' + c.title, `<p>Client : ${user.email}<br>Montant attendu : ${c.price} F CFA<br>Moyen : ${d.method}<br>Numéro : ${phone}<br>Référence : ${reference}</p><p>Vérifiez que l’argent est bien reçu avant d’ouvrir l’accès dans l’administration.</p>`)).catch(x => console.error('mail', x.message));
    return {};
  }
  if (url === '/formation') {
    const c = await allowed(user, d.course);
    const done = (await q('SELECT lesson FROM progress WHERE user_id=$1 AND course_id=$2', [user.id, c.id])).map(r => r.lesson);
    const [result] = await q('SELECT score, passed FROM results WHERE user_id=$1 AND course_id=$2', [user.id, c.id]);
    return { title: c.title, pdf: pack.has(c.id), lessons: await lessonsOf(c.id), done, quiz: c.quiz.map(x => ({ question: x.question, options: x.options })), result: result || null };
  }
  if (url === '/lecon') {
    const c = await allowed(user, d.course);
    if (d.lesson === 'doc' && hasDoc(c.id)) return { html: read(c.id) };
    const ready = packLessons(c.id).find(l => l.id === d.lesson);
    if (ready) return { html: ready.html };
    const [l] = await q('SELECT title, body, video, resource FROM lessons WHERE course_id=$1 AND id::text=$2', [c.id, clean(d.lesson, 20)]);
    if (!l) throw fail(404, 'Leçon introuvable.');
    return l;
  }
  if (url === '/pack') {
    const c = await allowed(user, d.course);
    if (!pack.has(c.id)) throw fail(404, 'Aucun document pour cette formation.');
    await journal(user.id, 'PDF téléchargé : ' + c.title);
    return { name: 'Bouanby-' + c.id + '-pack-complet.pdf', data: pack.pdf(c.id).toString('base64') };
  }
  if (url === '/terminer') {
    const c = await allowed(user, d.course);
    const lesson = (await lessonsOf(c.id)).find(l => l.id === String(d.lesson));
    if (!lesson) throw fail(404, 'Leçon introuvable.');
    const rows = await q('INSERT INTO progress(user_id,course_id,lesson) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING lesson', [user.id, c.id, lesson.id]);
    if (rows.length) await journal(user.id, 'Leçon terminée : ' + lesson.title);
    await certify(user, c);
    return {};
  }
  if (url === '/quiz') {
    const c = await allowed(user, d.course);
    if (!c.quiz.length || !Array.isArray(d.answers)) throw fail(400, 'Évaluation indisponible.');
    const score = Math.round(100 * c.quiz.filter((x, i) => Number(d.answers[i]) === x.answer).length / c.quiz.length);
    const passed = score >= 70;
    await q('INSERT INTO results(user_id,course_id,score,passed) VALUES($1,$2,$3,$4) ON CONFLICT (user_id,course_id) DO UPDATE SET score=$3, passed=results.passed OR $4, at=now()', [user.id, c.id, score, passed]);
    await journal(user.id, `Évaluation ${c.title} : ${score} %`);
    await certify(user, c);
    return { score, passed };
  }
  return null;
}

function quizOf(list) {
  if (!Array.isArray(list) || list.length > 40) throw fail(400, 'Évaluation invalide.');
  return list.map(x => {
    const question = clean(x.question, 300), options = (x.options || []).map(o => clean(o, 200)).filter(Boolean).slice(0, 6), answer = Number(x.answer);
    if (!question || options.length < 2 || !Number.isInteger(answer) || answer < 0 || answer >= options.length) throw fail(400, 'Chaque question a besoin d’au moins 2 réponses et d’une bonne réponse.');
    return { question, options, answer };
  });
}

async function admin(url, d, user) {
  if (!user.admin) throw fail(403, 'Réservé à l’administrateur.');
  const note = text => journal(user.id, text, true);
  if (url === '/admin/donnees') {
    const [stats] = await q(`SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM enrollments WHERE active)::int AS access,
      (SELECT count(*) FROM enrollments WHERE NOT active)::int AS requests, (SELECT count(*) FROM certificates)::int AS certificates,
      (SELECT count(*) FROM results)::int AS evaluations`);
    return {
      stats,
      users: await q(`SELECT u.id, u.email, trim(u.first_name || ' ' || u.last_name) AS name, u.blocked, u.created,
        COALESCE((SELECT jsonb_object_agg(course_id, active) FROM enrollments e WHERE e.user_id=u.id), '{}') AS courses
        FROM users u ORDER BY EXISTS(SELECT 1 FROM enrollments e WHERE e.user_id=u.id AND NOT e.active) DESC, u.id DESC LIMIT 1000`),
      courses: await q('SELECT * FROM courses ORDER BY title'),
      payments: await q('SELECT user_id, course_id, amount, method, phone, reference, created FROM payments ORDER BY created DESC LIMIT 2000'),
      lessons: await q('SELECT * FROM lessons ORDER BY course_id, position, id'),
      certificates: await q('SELECT number, name, title, issued FROM certificates ORDER BY issued DESC LIMIT 100'),
      journal: await q('SELECT j.action, j.at, u.email FROM journal j LEFT JOIN users u ON u.id=j.user_id WHERE j.admin ORDER BY j.id DESC LIMIT 50')
    };
  }
  if (url === '/admin/acces') {
    const c = await courseOf(d.course);
    const [target] = await q('SELECT email FROM users WHERE id=$1', [Number(d.id) || 0]);
    if (!target || typeof d.open !== 'boolean') throw fail(400, 'Demande incomplète.');
    if (d.open) await q('INSERT INTO enrollments(user_id,course_id,active) VALUES($1,$2,true) ON CONFLICT (user_id,course_id) DO UPDATE SET active=true', [d.id, c.id]);
    else await q('DELETE FROM enrollments WHERE user_id=$1 AND course_id=$2', [d.id, c.id]);
    await note(`${d.open ? 'Accès ouvert' : 'Accès retiré'} : ${c.title} pour ${target.email}`);
    return {};
  }
  if (url === '/admin/bloquer') {
    const id = Number(d.id) || 0;
    if (id === user.id) throw fail(400, 'Vous ne pouvez pas suspendre votre propre compte.');
    const [u] = await q('UPDATE users SET blocked=$2 WHERE id=$1 RETURNING email', [id, d.blocked === true]);
    if (!u) throw fail(404, 'Compte introuvable.');
    await q('DELETE FROM sessions WHERE user_id=$1', [id]);
    await note(`${d.blocked ? 'Compte suspendu' : 'Compte réactivé'} : ${u.email}`);
    return {};
  }
  if (url === '/admin/formation') {
    const title = clean(d.title, 120), price = Number(d.price);
    if (!title || !Number.isInteger(price) || price < 0 || price > 2000000) throw fail(400, 'Titre et prix entier en FCFA obligatoires.');
    const id = d.id ? (await courseOf(d.id)).id : title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
    if (!id) throw fail(400, 'Titre invalide.');
    if (!d.id && (await q('SELECT 1 FROM courses WHERE id=$1', [id])).length) throw fail(409, 'Une formation porte déjà ce titre.');
    await q(`INSERT INTO courses(id,title,summary,price,published,quiz) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT (id) DO UPDATE SET title=$2, summary=$3, price=$4, published=$5, quiz=$6`,
      [id, title, clean(d.summary, 500), price, d.published === true, JSON.stringify(quizOf(d.quiz || []))]);
    await note('Formation enregistrée : ' + title);
    return { id };
  }
  if (url === '/admin/lecon') {
    const c = await courseOf(d.course);
    const module = clean(d.module, 80), title = clean(d.title, 120);
    if (!module || !title) throw fail(400, 'Module et titre obligatoires.');
    const values = [c.id, module, title, clean(d.body, 15000), link(d.video), link(d.resource), Number(d.position) || 0];
    if (d.id) await q('UPDATE lessons SET module=$2, title=$3, body=$4, video=$5, resource=$6, position=$7 WHERE course_id=$1 AND id=$8', [...values, Number(d.id)]);
    else await q('INSERT INTO lessons(course_id,module,title,body,video,resource,position) VALUES($1,$2,$3,$4,$5,$6,$7)', values);
    await note('Leçon enregistrée : ' + title);
    return {};
  }
  if (url === '/admin/supprimer-lecon') {
    const [l] = await q('DELETE FROM lessons WHERE id=$1 RETURNING title', [Number(d.id) || 0]);
    if (l) await note('Leçon supprimée : ' + l.title);
    return {};
  }
  if (url === '/admin/code') {
    const c = await courseOf(d.course), phone = phoneOf(d.phone);
    if (!phone || !hasDoc(c.id) || !process.env.ACCESS_SECRET) throw fail(400, 'Choisissez un cours avec document et un numéro à 8 chiffres.');
    await note('Code créé : ' + c.title);
    return { code: codeFor(c.id, phone), phone, title: c.title };
  }
  return null;
}
module.exports = { learner, admin };
