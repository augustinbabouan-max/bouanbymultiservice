// Boutons « Copier » des prompts : un seul écouteur pour toutes les pages.
document.addEventListener('click', async e => {
  const button = e.target.closest('button.copy');
  if (!button) return;
  const text = button.closest('.prompt').querySelector('.prompt-text');
  let done = false;
  try { await navigator.clipboard.writeText(text.textContent); done = true; } catch {
    const range = document.createRange(); range.selectNodeContents(text);
    getSelection().removeAllRanges(); getSelection().addRange(range);
    try { done = document.execCommand('copy'); } catch {}
  }
  button.textContent = done ? '✓ Copié' : 'Texte sélectionné';
  setTimeout(() => { button.textContent = 'Copier'; }, 2500);
});
