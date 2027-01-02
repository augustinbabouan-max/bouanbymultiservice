// Publicité de l'accueil : défilement automatique, qu'on peut arrêter et faire glisser du doigt.
(() => {
  const box = document.getElementById('pub'); if (!box) return;
  const track = box.querySelector('.slides'), count = track.children.length, dots = box.querySelector('.dots'), pause = box.querySelector('.pause');
  let stopped = matchMedia('(prefers-reduced-motion: reduce)').matches, busy = 0, seen = true;
  for (let i = 0; i < count; i++) dots.append(document.createElement('i'));
  const index = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
  const mark = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i === index()));
  const go = i => track.scrollTo({ left: ((i + count) % count) * track.clientWidth, behavior: 'smooth' });
  const label = () => { pause.textContent = stopped ? '▶' : '❚❚'; pause.setAttribute('aria-label', stopped ? 'Relancer le défilement' : 'Arrêter le défilement'); };
  const touch = () => { busy = Date.now() + 9000; };
  box.querySelector('.prev').onclick = () => { touch(); go(index() - 1); };
  box.querySelector('.next').onclick = () => { touch(); go(index() + 1); };
  pause.onclick = () => { stopped = !stopped; label(); };
  track.addEventListener('scroll', mark, { passive: true });
  for (const e of ['pointerdown', 'touchstart', 'focusin', 'wheel']) track.addEventListener(e, touch, { passive: true });
  if (window.IntersectionObserver) new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(box);
  setInterval(() => { if (!stopped && seen && !document.hidden && Date.now() > busy) go(index() + 1); }, 5000);
  label(); mark();
})();
