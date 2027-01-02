// Détourage dans le téléphone (modèle U²-Net « p », licence Apache 2.0) puis fond de vitrine.
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const BACKDROPS = {
  studio: { name: 'Studio blanc', top: '#ffffff', bottom: '#e4e8ef' }, nuit: { name: 'Bleu nuit', top: '#223b66', bottom: '#0a192f', ring: '#ffcc00' },
  sable: { name: 'Sable doré', top: '#fff8e8', bottom: '#edd9ae' }, menthe: { name: 'Vert frais', top: '#f1fbf6', bottom: '#c4e7d4' }
};
let engine = null;
function cutter() {
  return engine ||= (async () => {
    await new Promise((ok, ko) => { const s = el('script', { src: ORT + 'ort.wasm.min.js', onload: ok, onerror: ko }); document.head.append(s); });
    ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1;
    return ort.InferenceSession.create('/models/u2netp.onnx');
  })().catch(() => { engine = null; throw new Error('L’outil de retouche ne se charge pas. Vérifiez la connexion et réessayez.'); });
}
const canvasOf = (w, h) => el('canvas', { width: w, height: h });
// Renvoie le produit seul, recadré au plus près.
async function detach(file) {
  const session = await cutter(), url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode().catch(() => { throw new Error('Cette image ne peut pas être lue.'); });
    const k = Math.min(1, 1100 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k), S = 320;
    const small = canvasOf(S, S).getContext('2d'); small.drawImage(img, 0, 0, S, S);
    const px = small.getImageData(0, 0, S, S).data, input = new Float32Array(3 * S * S), mean = [0.485, 0.456, 0.406], dev = [0.229, 0.224, 0.225];
    let top = 1;
    for (let i = 0; i < px.length; i += 4) top = Math.max(top, px[i], px[i + 1], px[i + 2]);
    for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) input[c * S * S + i] = (px[i * 4 + c] / top - mean[c]) / dev[c];
    const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, S, S]) }))[session.outputNames[0]].data;
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < S * S; i++) { min = Math.min(min, out[i]); max = Math.max(max, out[i]); }
    const mask = canvasOf(S, S), m = mask.getContext('2d'), grey = m.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { grey.data[i * 4 + 3] = Math.max(0, Math.min(255, ((out[i] - min) / (max - min || 1) - 0.08) / 0.84 * 255)); }
    m.putImageData(grey, 0, 0);
    const full = canvasOf(w, h), f = full.getContext('2d');
    f.drawImage(img, 0, 0, w, h); f.globalCompositeOperation = 'destination-in'; f.drawImage(mask, 0, 0, w, h);
    const data = f.getImageData(0, 0, w, h).data;
    let x1 = w, y1 = h, x2 = 0, y2 = 0, kept = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 80) { kept++; x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
    if (kept < w * h * 0.02) throw new Error('Je n’arrive pas à détacher ce produit. Photographiez-le seul, sur un fond uni et bien éclairé.');
    const cropped = canvasOf(x2 - x1 + 1, y2 - y1 + 1);
    cropped.getContext('2d').drawImage(full, x1, y1, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return cropped;
  } finally { URL.revokeObjectURL(url); }
}
// Photo de vitrine carrée : fond dégradé, ombre au sol, lumière légèrement renforcée.
function showcase(product, back) {
  const b = BACKDROPS[back], S = 900, canvas = canvasOf(S, S), c = canvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, S); g.addColorStop(0, b.top); g.addColorStop(1, b.bottom); c.fillStyle = g; c.fillRect(0, 0, S, S);
  if (b.ring) { c.strokeStyle = b.ring; c.lineWidth = 6; c.strokeRect(24, 24, S - 48, S - 48); }
  const k = Math.min(S * 0.8 / product.width, S * 0.76 / product.height), w = product.width * k, h = product.height * k, x = (S - w) / 2, y = S * 0.88 - h - (S * 0.76 - h) / 2;
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1); shade.addColorStop(0, 'rgba(0,0,0,.32)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
  c.save(); c.translate(S / 2, y + h); c.scale(w * 0.56, 34); c.fillStyle = shade; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore();
  const lit = canvasOf(product.width, product.height), l = lit.getContext('2d');
  l.drawImage(product, 0, 0);
  const d = l.getImageData(0, 0, lit.width, lit.height);
  for (let i = 0; i < d.data.length; i += 4) for (let n = 0; n < 3; n++) d.data[i + n] = (d.data[i + n] - 128) * 1.06 + 132;
  l.putImageData(d, 0, 0);
  c.imageSmoothingQuality = 'high'; c.drawImage(lit, x, y, w, h);
  const out = canvas.toDataURL('image/webp', 0.85);
  return out.startsWith('data:image/webp') && out.length < 390000 ? out : canvas.toDataURL('image/jpeg', 0.82);
}
