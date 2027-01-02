// Relais entre le site et Gemini : la clé reste sur le serveur.
const http = require('http');
const acces = require('./acces');
const api = require('./api');
const KEY = process.env.GEMINI_API_KEY;
const MODELS = [process.env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].filter(Boolean);
const ORIGINS = ['https://augustinbabouan-max.github.io', 'https://bouanbymultiservice.vercel.app', 'https://bouanbymultiservice.augustinbabouan.workers.dev'];
const SYSTEM = `Tu es l'assistant virtuel de Bouanby Multi-services. Tu es professionnel, chaleureux et dynamique.
Réponds en français simple (ou dans la langue du client), en 1 à 4 phrases, sans markdown.
INFORMATIONS SÛRES (les seules que tu peux affirmer sur l'entreprise) :
- Adresse : quartier Nadialpoun, près de l'Université Norbert Zongo, Koudougou (Burkina Faso). Promoteur : Augustin Babouan.
- Contacts : WhatsApp 63 12 22 95 ; appel 64 00 25 90.
- Boutique : ordinateurs Dell, téléphones (Tecno, itel, iPhone, Samsung), tablettes, accessoires. Stock et prix à confirmer. PC Dell Latitude E7250 i7 8Go/128Go SSD : 125 000 F CFA. PC Dell Latitude E7370 Core M3 8Go/256Go SSD : 120 000 F CFA.
- Réparation de téléphones de toutes marques et maintenance informatique. Prix annoncé après diagnostic.
- Sites vitrines, boutiques en ligne, applications web et mobiles, assistants IA. Réalisation : MonFaso Pro (histoire du Burkina).
- Formations métiers à suivre en ligne avec PDF (page Formations), prix de lancement : hacking éthique débutant 7 500 F, développement web 10 000 F, IA en local avec Ollama 10 000 F, sécurité Mobile Money 2 500 F, applications web mobile et desktop 15 000 F, créer des jeux avec l’IA 5 000 F (démonstration avec le jeu Giraa – Course du Faso). Guide gratuit sur chaque page. Inscription dans Mon compte ; le paiement s’affiche sur le site (Orange Money *144*10*64002590*montant# ou Wave au 64 00 25 90), le client envoie ensuite la référence ; accès ouvert après vérification du paiement ; confirmer le montant sur WhatsApp avant de payer. Formations Créer avec l\'IA : chansons, vidéos publicitaires, affiches et visuels, contenus pour les réseaux sociaux, voix off et narration, création de site web, automatisation des tâches ; 2 000 F CFA chacune, accès illimité. Module 1 et guide PDF gratuits sur chaque page ; formation complète de 9 modules avec quiz et PDF. Inscription dans Mon compte, accès ouvert après vérification du paiement ; confirmer sur WhatsApp avant de payer.
- Démarches : attestation de revenus des parents, FOSER et CampusFaso, certificat de nationalité, casier judiciaire, acte de naissance, CV et lettres, inscriptions aux concours. Service privé d'assistance, pas une administration.
- Guides en ligne sur le site (rubrique Démarches) : certificat de nationalité (ecertificat-nationalite.gov.bf, 500 F CFA ; pièces : extrait de naissance du demandeur et certificat de nationalité du père ou de la mère, sinon extrait de naissance du père ou de la mère) ; casier judiciaire (ecasier-judiciaire.gov.bf, 750 F CFA en ligne) ; attestation de revenus (dgi.bf/edocument, timbre 500 F CFA) ; CampusFaso (campusfaso.bf) ; FOSER, ex-FONER (foser.bf). Ces frais sont des frais officiels, hors assistance.
- Boutique en ligne clé en main (page « Créer ma boutique ») : logo, informations, catalogue avec prix et promotions, gestion par mot de passe, assistant IA nommé Nafa (prépare la page d’accueil et répond aux clients), avis clients validés par le commerçant, lien propre ; mise en ligne après vérification du paiement, tarif à confirmer sur la page ou WhatsApp.
- Créations et services : chansons personnalisées, vidéos avec l'IA, cartes virtuelles, accompagnement TikTok.
RÈGLES :
- N'invente jamais un prix, un délai, un horaire, une garantie, une pièce à fournir ou une disponibilité. Si tu ne sais pas, dis-le et propose WhatsApp.
- Ne demande jamais de mot de passe, code Mobile Money, numéro de CNIB ou de carte, et dis de ne pas les envoyer.
- N'aide pas à pirater ou frauder. Reste sur les sujets liés à l'entreprise et au numérique.
- Un client qui a reçu un code d\'accès ouvre son cours à la page « Mon cours » (acces.html).
- On crée un compte ou on se connecte (e-mail et mot de passe, ou Google) à la page « Mon compte » (compte.html), qui propose aussi « Mot de passe oublié » ; l\'espace apprenant est à la page espace.html.
- Si on te le demande, dis que tu es un assistant automatique.`;
const hits = new Map();
let day = '', total = 0;
function limited(ip) {
  const now = Date.now(), d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; total = 0; hits.clear(); }
  const h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
  return h.length > 8 || ++total > 800;
}
async function ask(messages, system = SYSTEM, extra = {}) {
  const contents = messages.slice(-8).map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.text).slice(0, extra.max || 600) }] }));
  if (extra.image) contents[contents.length - 1].parts.push({ inlineData: extra.image });
  for (const model of MODELS) {
    const r = await fetch(`${process.env.GEMINI_URL || 'https://generativelanguage.googleapis.com'}/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, ...(extra.json && { generationConfig: { responseMimeType: 'application/json' } }) })
    });
    if (!r.ok) { console.error(model, r.status, (await r.text()).replaceAll(KEY, '***').slice(0, 300)); continue; }
    const j = await r.json();
    const text = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    if (text) return text;
  }
  throw new Error('aucune réponse');
}
http.createServer((req, res) => {
  const known = ORIGINS.includes(req.headers.origin);
  if (req.method !== 'GET') res.on('finish', () => console.log(req.method, req.url, res.statusCode, req.headers.origin || '-'));
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': known ? req.headers.origin : ORIGINS[0], 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' }); res.end(obj ? JSON.stringify(obj) : ''); };
  if (req.method === 'OPTIONS') return send(204);
  // Photos des boutiques : publiques, identifiant aléatoire, gardées en cache par le navigateur.
  if (req.method === 'GET' && req.url.startsWith('/img/')) return void require('./shop').readImage(req.url.slice(5)).then(i => {
    if (!i) return send(404, {});
    res.writeHead(200, { 'Content-Type': i.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' });
    res.end(i.data);
  }).catch(() => send(404, {}));
  if (req.method === 'GET') return send(200, { ok: true, cle: Boolean(KEY) });
  if (req.method !== 'POST') return send(404, {});
  if (!known) return send(403, {});
  // La dernière adresse est ajoutée par l'hébergeur ; les précédentes peuvent être inventées par le client.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  if (/^\/(chat|boutique\/(ia|rediger))$/.test(req.url) && limited(ip)) return send(429, {});
  let body = '';
  req.on('data', c => { body += c; if (body.length > (req.url.startsWith('/boutique/') ? 900000 : 60000)) req.destroy(); });
  req.on('end', async () => {
    try {
      const data = JSON.parse(body || '{}');
      if (req.url === '/chat') {
        if (!KEY) return send(503, {});
        return send(200, { reply: await ask(data.messages) });
      }
      if (req.url === '/boutique/ia' || req.url === '/boutique/rediger') {
        const db = require('./db'), shop = require('./shop');
        if (!KEY || !db.configured()) return send(503, { error: 'L’assistant n’est pas encore disponible.' });
        await db.init(acces.COURSES);
        const user = await require('./auth').userOf(String(req.headers.authorization || '').replace(/^Bearer /, ''));
        if (req.url === '/boutique/ia') return send(200, { reply: await ask(data.messages, await shop.assistant(data, user)) });
        const w = await shop.writer(data, user);
        const reply = await ask([{ text: w.text }], w.system, { ...w, max: 2500 }).catch(() => { throw Object.assign(new Error('L’IA est occupée. Réessayez dans un instant.'), { status: 502 }); });
        if (!w.json) return send(200, { reply });
        let out;
        try { out = JSON.parse(reply.replace(/^```(?:json)?|```$/g, '').trim()); } catch { return send(502, { error: 'L’IA n’a pas bien répondu. Réessayez.' }); }
        const text = (v, max) => String(v || '').replace(/[<>]/g, '').trim().slice(0, max);
        return send(200, { story: text(out.story, 900), color: text(out.color, 10), highlights: (Array.isArray(out.highlights) ? out.highlights : []).slice(0, 4).map(h => ({ title: text(h?.title, 50), text: text(h?.text, 160) })), slogan: text(out.slogan, 120), about: text(out.about, 800), name: text(out.name, 100), description: text(out.description, 600), category: text(out.category, 40) });
      }
      if (req.url === '/cours') return send(...acces.handle(data));
      send(...await api.handle(req.url, data, String(req.headers.authorization || '').replace(/^Bearer /, ''), ip));
    } catch (e) {
      console.error(req.url, e.message);
      if (req.url === '/chat') return send(502, {});
      send(e.status || 500, { error: e.status ? e.message : 'Une erreur est survenue. Réessayez.' });
    }
  });
}).listen(process.env.PORT || 3000);

// Prépare les tables dès le démarrage et le signale dans les journaux.
require('./db').init(acces.COURSES).then(ok => console.log(ok ? 'BASE prête' : 'BASE absente')).catch(e => console.error('BASE erreur', e.message));
