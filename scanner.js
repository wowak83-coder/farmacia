// Scansione dei codici sulla confezione con la fotocamera.
// Usa zxing-wasm (MIT, in lib/zxing/): funziona uguale nella web app e nell'app iOS, senza plugin nativi.
// Se la fotocamera "dal vivo" non è disponibile si può scattare una foto e leggere il codice da lì.

import { leggiCodice, migliore } from './codici.js';

const FORMATI = ['DataMatrix', 'Code39', 'EAN-13', 'EAN-8', 'UPC-A', 'Code128', 'QRCode'];
const OPZIONI = { formats: FORMATI, tryHarder: true, textMode: 'HRI', maxNumberOfSymbols: 4 };

let zxingPronto = null;
function caricaZxing() {
  if (!zxingPronto) {
    zxingPronto = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = new URL('lib/zxing/zxing-reader.js', document.baseURI).href;
      s.onload = () => {
        const wasm = new URL('lib/zxing/zxing_reader.wasm', document.baseURI).href;
        window.ZXingWASM.prepareZXingModule({
          overrides: { locateFile: (p, prefix) => p.endsWith('.wasm') ? wasm : prefix + p },
          fireImmediately: true
        }).then(() => ok(window.ZXingWASM), ko);
      };
      s.onerror = () => { zxingPronto = null; ko(new Error('Lettore codici non disponibile')); };
      document.head.appendChild(s);
    });
  }
  return zxingPronto;
}

async function leggiImmagine(zx, imageData) {
  const r = await zx.readBarcodesFromImageData(imageData, OPZIONI);
  return r.filter(x => x.isValid !== false && x.text).map(x => ({ ...leggiCodice(x.text), formato: x.format }));
}

// Disegna un'immagine o un frame su un canvas, rimpicciolendo se serve.
function pixel(sorgente, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sorgente, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

async function leggiFoto(zx, file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let letture = await leggiImmagine(zx, pixel(img, img.naturalWidth, img.naturalHeight, 2600));
    if (!letture.some(l => l.tipo !== 'sconosciuto'))
      letture = letture.concat(await leggiImmagine(zx, pixel(img, img.naturalWidth, img.naturalHeight, 1400)));
    return letture;
  } finally { URL.revokeObjectURL(url); }
}

const ICONA_FOTO = '<svg class="i sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

// Apre la fotocamera a tutto schermo. Restituisce la lettura migliore, oppure null se l'utente annulla.
// Una lettura è { tipo: 'gs1'|'aic'|'ean'|'sconosciuto', aic, gtin, scadenza, lotto, seriale, grezzo }.
export function scansiona() {
  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = 'scan-overlay';
    ov.innerHTML = `
      <video playsinline muted autoplay></video>
      <div class="scan-frame"><span></span></div>
      <div class="scan-top"><button class="scan-btn" data-a="annulla">Annulla</button></div>
      <div class="scan-bottom">
        <div class="scan-hint">Inquadra il Data Matrix (il quadratino) o il codice a barre della scatola</div>
        <label class="scan-btn scan-foto">${ICONA_FOTO}Scatta una foto
          <input type="file" accept="image/*" capture="environment" hidden></label>
      </div>`;
    document.body.appendChild(ov);
    const video = ov.querySelector('video'), hint = ov.querySelector('.scan-hint');
    let stream = null, finito = false, timer = null, sconosciutiDa = 0;

    const chiudi = risultato => {
      if (finito) return;
      finito = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(t => t.stop());
      ov.remove();
      if (risultato) navigator.vibrate?.(40);
      resolve(risultato);
    };
    const dici = t => { hint.textContent = t; };

    ov.querySelector('[data-a=annulla]').onclick = () => chiudi(null);

    ov.querySelector('input').onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      dici('Leggo la foto…');
      try {
        const zx = await caricaZxing();
        const letture = await leggiFoto(zx, file);
        const l = migliore(letture);
        if (l && l.tipo !== 'sconosciuto') return chiudi(l);
        dici(letture.length
          ? 'Questo codice non contiene i dati del farmaco. Prova con il codice sulla scatola.'
          : 'Non trovo nessun codice nella foto. Avvicinati un po\' e riprova.');
      } catch (err) { console.error(err); dici('Non riesco a leggere la foto.'); }
      e.target.value = '';
    };

    (async () => {
      let zx;
      try { zx = await caricaZxing(); }
      catch (err) { console.error(err); dici('Lettore non disponibile. Controlla la connessione e riprova.'); return; }
      if (!navigator.mediaDevices?.getUserMedia) { dici('Fotocamera non disponibile: usa "Scatta una foto".'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
        });
      } catch (err) {
        console.error(err);
        dici('Non ho il permesso di usare la fotocamera. Puoi usare "Scatta una foto", oppure abilitarla nelle Impostazioni.');
        return;
      }
      if (finito) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      try { await video.play(); } catch {}
      try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch {}

      const giro = async () => {
        if (finito) return;
        if (video.videoWidth) {
          try {
            // Si legge la parte centrale dell'inquadratura, dove c'è il riquadro: più veloce e più preciso.
            const vw = video.videoWidth, vh = video.videoHeight, lato = Math.min(vw, vh) * 0.8;
            const c = document.createElement('canvas');
            c.width = c.height = Math.min(1000, Math.round(lato));
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, (vw - lato) / 2, (vh - lato) / 2, lato, lato, 0, 0, c.width, c.height);
            const letture = await leggiImmagine(zx, ctx.getImageData(0, 0, c.width, c.height));
            const l = migliore(letture);
            if (l && l.tipo !== 'sconosciuto') return chiudi(l);
            if (letture.length) {
              sconosciutiDa ||= Date.now();
              if (Date.now() - sconosciutiDa > 1500) dici('Questo codice non contiene i dati del farmaco. Prova con il codice sulla scatola o col bollino.');
            }
          } catch (err) { console.error(err); }
        }
        timer = setTimeout(giro, 150);
      };
      giro();
    })();
  });
}
