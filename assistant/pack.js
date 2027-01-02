// Formations métiers : leçons et PDF chiffrés (dossier contenu/), lisibles seulement avec COURSES_KEY.
const acces = require('./acces');
const PACKS = {
  'hacking-ethique': {"title": "Hacking éthique pour débutants", "summary": "Comprendre, se protéger et tester uniquement ce qui vous appartient.", "price": 7500},
  'developpement-web': {"title": "Développement web", "summary": "Créer un site vitrine de boutique, de la première balise à la mise en ligne.", "price": 10000},
  'ia-ollama': {"title": "IA en local avec Ollama", "summary": "Un assistant qui tourne sur votre propre ordinateur.", "price": 10000},
  'mobile-money': {"title": "Sécurité Mobile Money et arnaques", "summary": "Reconnaître les pièges et protéger son argent.", "price": 2500},
  'jeux': {"title": "Créer des jeux avec l'IA", "summary": "Du premier jeu au jeu 3D installable sur Android, avec Giraa en exemple.", "price": 5000},
  'applications': {"title": "Développer des applications web, mobile et desktop", "summary": "Un projet fil rouge : la mini-boutique, du site à l’application.", "price": 15000},
};
const cache = {};
// Les 7 formations « Créer avec l'IA » ont elles aussi leurs leçons complètes et leur PDF chiffrés.
const AI = Object.keys(acces.COURSES);
const has = id => (Object.hasOwn(PACKS, id) || AI.includes(id)) && Boolean(process.env.COURSES_KEY);
const content = id => cache[id] ||= JSON.parse(acces.decrypt('contenu/' + id + '.enc'));
const pdf = id => acces.decrypt('contenu/' + id + '.pdf.enc', null);
// La signature du certificat n'est jamais publiée en clair : elle part seulement aux titulaires d'un certificat.
const signature = () => { try { return acces.decrypt('contenu/signature.enc'); } catch { return ''; } };
module.exports = { PACKS, AI, has, content, pdf, signature };
