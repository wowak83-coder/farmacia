// Visore PDF per le app iOS e Android.
// Nel WebView un PDF dentro un iframe mostra solo la prima pagina (iOS) o niente (Android):
// qui lo disegniamo pagina per pagina con pdf.js (copiato in lib/pdfjs da `npm run vendor`).
let pdfjs = null;
async function caricaPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import('./lib/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./lib/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return pdfjs;
}

// sorgente: { url } (anche blob:) oppure { data: Uint8Array }.
// Disegna tutte le pagine dentro `contenitore`, larghe quanto lo schermo.
export async function mostraPdf(contenitore, sorgente, { nome = 'PDF' } = {}) {
  const lib = await caricaPdfjs();
  const pdf = await lib.getDocument({ ...sorgente, isEvalSupported: false }).promise;
  contenitore.innerHTML = '';
  const pagine = document.createElement('div');
  pagine.className = 'visore-pagine';
  pagine.setAttribute('role', 'document');
  pagine.setAttribute('aria-label', nome);
  contenitore.appendChild(pagine);
  const larghezza = Math.max(280, Math.min(contenitore.clientWidth || window.innerWidth, 900) - 16);
  const dpr = Math.min(3, window.devicePixelRatio || 2);
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const scala = larghezza / base.width;
    const vista = pagina.getViewport({ scale: scala * dpr });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vista.width);
    canvas.height = Math.floor(vista.height);
    canvas.style.width = Math.floor(larghezza) + 'px';
    canvas.style.height = Math.floor(base.height * scala) + 'px';
    canvas.setAttribute('aria-label', `Pagina ${n} di ${pdf.numPages}`);
    pagine.appendChild(canvas);
    await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vista }).promise;
  }
  return pdf.numPages;
}

// Scarica un PDF da un altro sito dalla parte nativa dell'app (niente CORS),
// per esempio il foglietto illustrativo AIFA che il sito manda come "allegato da scaricare".
export async function scaricaPdfNativo(url) {
  const { registerPlugin } = await import('./vendor/capacitor-core.js');
  const Http = registerPlugin('CapacitorHttp');
  const r = await Http.request({ url, method: 'GET', responseType: 'blob', connectTimeout: 20000, readTimeout: 30000 });
  if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
  const bin = atob(String(r.data || '').replace(/^data:[^,]*,/, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  // Un PDF comincia sempre con "%PDF".
  if (!(out[0] === 0x25 && out[1] === 0x50 && out[2] === 0x44 && out[3] === 0x46)) throw new Error('non è un PDF');
  return out;
}

// F-16: testo di un PDF (i PDF del Fascicolo e dei laboratori di solito ce l'hanno), prime pagine.
export async function testoPdf(data, maxPagine = 4) {
  const lib = await caricaPdfjs();
  const pdf = await lib.getDocument({ data, isEvalSupported: false }).promise;
  const righe = [];
  for (let n = 1; n <= Math.min(pdf.numPages, maxPagine); n++) {
    const c = await (await pdf.getPage(n)).getTextContent();
    let riga = '';
    for (const it of c.items) { riga += it.str; if (it.hasEOL) { righe.push(riga); riga = ''; } else riga += ' '; }
    if (riga.trim()) righe.push(riga);
  }
  return righe.join('\n').replace(/[ \t]+/g, ' ');
}
// PDF senza testo (una scansione): la prima pagina come JPEG in base64, da far leggere al telefono.
export async function primaPaginaJpeg(data) {
  const lib = await caricaPdfjs();
  const pdf = await lib.getDocument({ data, isEvalSupported: false }).promise;
  const pagina = await pdf.getPage(1);
  const vista = pagina.getViewport({ scale: 2 });
  const tela = document.createElement('canvas');
  tela.width = vista.width; tela.height = vista.height;
  await pagina.render({ canvasContext: tela.getContext('2d'), viewport: vista }).promise;
  return tela.toDataURL('image/jpeg', 0.85).split(',')[1];
}
// F-20b: le pagine di un PDF disegnate su canvas (al massimo `max`, lato lungo ~1600 punti),
// per metterle nel PDF unico della visita.
export async function pagineTele(data, max = 20) {
  const lib = await caricaPdfjs();
  const pdf = await lib.getDocument({ data, isEvalSupported: false }).promise;
  const tele = [];
  for (let n = 1; n <= Math.min(pdf.numPages, max); n++) {
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const vista = pagina.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
    const tela = document.createElement('canvas');
    tela.width = Math.round(vista.width); tela.height = Math.round(vista.height);
    const cx = tela.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, tela.width, tela.height);
    await pagina.render({ canvasContext: cx, viewport: vista }).promise;
    tele.push(tela);
  }
  return tele;
}
