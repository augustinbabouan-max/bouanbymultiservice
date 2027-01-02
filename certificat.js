// Certificat A4 paysage dessiné en SVG : même rendu à l'écran, en PDF et en image.
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const asData = async url => { const blob = await (await fetch(url)).blob(); return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); };
const wrap = (text, max) => text.split(' ').reduce((lines, w) => { const last = lines[lines.length - 1]; if (last && (last + ' ' + w).length <= max) lines[lines.length - 1] = last + ' ' + w; else lines.push(w); return lines; }, []);

async function drawCertificate(c, signature) {
  const navy = '#10203a', gold = '#b0801c', ink = '#1d3a8f';
  const logo = await asData('images/logo-certificat.png').catch(() => '');
  const mark = await asData('images/logo-cachet.png').catch(() => '');
  const text = (x, y, size, value, more = '') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" ${more}>${esc(value)}</text>`;
  const title = wrap(c.title, 52).slice(0, 2);
  const nameSize = Math.min(54, Math.floor(1500 / Math.max(c.name.length, 1)));
  const corner = (x, y, sx, sy) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" fill="none" stroke="${gold}" stroke-width="3"><path d="M0 70V0H70"/><path d="M12 48V12H48"/><circle cx="24" cy="24" r="5" fill="${gold}"/></g>`;
  const box = document.createElement('div');
  box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1123 794" width="1123" height="794" font-family="Georgia, 'Times New Roman', serif" fill="${navy}" role="img" aria-label="Certificat de réussite de ${esc(c.name)}">
<rect width="1123" height="794" fill="#fff"/>
<rect x="14" y="14" width="1095" height="766" fill="none" stroke="${navy}" stroke-width="12"/>
<rect x="30" y="30" width="1063" height="734" fill="none" stroke="${gold}" stroke-width="3"/>
<rect x="38" y="38" width="1047" height="718" fill="none" stroke="${gold}" stroke-width="1"/>
${corner(48, 48, 1, 1)}${corner(1075, 48, -1, 1)}${corner(48, 746, 1, -1)}${corner(1075, 746, -1, -1)}
${logo ? `<image href="${logo}" x="485" y="47" width="152" height="152"/>` : text(561, 120, 30, 'BOUANBY MULTISERVICES', 'font-weight="700"')}
${text(561, 240, 46, 'CERTIFICAT DE RÉUSSITE', 'font-weight="700" letter-spacing="5"')}
<path d="M381 264H541M581 264H741" stroke="${gold}" stroke-width="2"/><path d="M561 255l10 9-10 9-10-9z" fill="${gold}"/>
${text(561, 312, 20, 'Bouanby Multiservices décerne ce certificat à', 'font-style="italic"')}
${text(561, 378, nameSize, c.name, `font-style="italic" font-weight="700" fill="${gold}"`)}
<path d="M281 398H841" stroke="${navy}" stroke-width="1"/>
${text(561, 436, 20, 'pour avoir terminé toutes les leçons de la formation')}
${title.map((line, i) => text(561, 478 + i * 34, 28, line, 'font-weight="700"')).join('')}
${text(245, 636, 19, 'Fait à Koudougou,')}${text(245, 664, 19, 'le ' + c.date.replace(/^1 /, '1er '))}
<path d="M135 686H355" stroke="${gold}"/>${text(245, 710, 15, 'Certificat N° ' + c.number, 'letter-spacing="1"')}
${text(850, 570, 18, 'Pour Bouanby Multiservices', 'font-weight="700"')}
<g transform="translate(610 640) rotate(-9)" fill="${ink}" opacity=".9">
<circle r="88" fill="none" stroke="${ink}" stroke-width="4"/><circle r="81" fill="none" stroke="${ink}" stroke-width="1.5"/><circle r="53" fill="none" stroke="${ink}" stroke-width="2"/>
<path id="stamp-top" d="M-62 0A62 62 0 0 1 62 0" fill="none"/><path id="stamp-bottom" d="M-73 0A73 73 0 0 0 73 0" fill="none"/>
<text font-size="13.5" font-weight="700" font-family="Arial, sans-serif"><textPath href="#stamp-top" startOffset="50%" text-anchor="middle" textLength="162" lengthAdjust="spacingAndGlyphs">BOUANBY MULTISERVICES</textPath></text>
<text font-size="11" font-weight="700" font-family="Arial, sans-serif"><textPath href="#stamp-bottom" startOffset="50%" text-anchor="middle" textLength="180" lengthAdjust="spacingAndGlyphs">KOUDOUGOU · BURKINA FASO</textPath></text>
${text(-67, 5, 13, '★')}${text(67, 5, 13, '★')}
${mark ? `<image href="${mark}" x="-46" y="-46" width="92" height="92"/>` : text(0, 14, 42, 'B', 'font-weight="700"')}
</g>
${signature ? `<image href="${signature}" x="735" y="578" width="230" height="112" preserveAspectRatio="xMidYMid meet"/>` : ''}
<path d="M740 696H960" stroke="${gold}"/>${text(850, 718, 16, 'La Direction', 'font-style="italic"')}
${text(561, 748, 13, 'Attestation privée de formation, ce n’est pas un diplôme d’État.', 'fill="#5b6575"')}
</svg>`;
  return box.firstElementChild;
}

function downloadCertificate(svg, number) {
  const img = new Image();
  img.onload = () => setTimeout(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2246, height: 1588 });
    canvas.getContext('2d').drawImage(img, 0, 0, 2246, 1588);
    canvas.toBlob(blob => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `Certificat ${number}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  }, 200);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
