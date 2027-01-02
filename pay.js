// Paiement manuel : Orange Money (code composé sur le téléphone) ou Wave. Aucun accès sans vérification humaine.
const PAY = { number: '64002590', shown: '64 00 25 90', name: 'Augustin Babouan' };
function payOptions(amount) {
  const make = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };
  const copy = (label, value) => {
    const b = make('button', { type: 'button', className: 'btn line2', textContent: label });
    b.onclick = async () => { try { await navigator.clipboard.writeText(value); b.textContent = '✓ Copié'; } catch { b.textContent = value; } setTimeout(() => { b.textContent = label; }, 2500); };
    return b;
  };
  const code = `*144*10*${PAY.number}*${amount}#`, sum = Number(amount).toLocaleString('fr-FR') + ' F CFA';
  return make('div', { className: 'pay' },
    make('article', { className: 'paycard om' }, make('h3', { textContent: 'Orange Money' }), make('p', { textContent: 'Touchez le bouton : le code s’affiche dans le clavier d’appel. Lancez l’appel et confirmez.' }),
      make('p', { className: 'ussd', textContent: code }),
      make('a', { className: 'btn om', href: 'tel:' + code.replace('#', '%23'), textContent: `📞 Payer ${sum}` }), copy('Copier le code', code)),
    make('article', { className: 'paycard wave' }, make('h3', { textContent: 'Wave' }), make('p', { textContent: `Ouvrez Wave, touchez « Envoyer » et envoyez exactement ${sum} à ce numéro.` }),
      make('p', { className: 'ussd', textContent: PAY.shown }), copy('Copier le numéro', PAY.number)),
    make('p', { className: 'note', textContent: `Bénéficiaire : ${PAY.name}. Vérifiez ce nom avant de valider. Ne donnez jamais votre code secret ni un code OTP, même à nous.` }));
}
