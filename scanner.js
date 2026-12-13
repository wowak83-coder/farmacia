// Scansione dei codici sulla confezione (e del codice NRE della ricetta) con la fotocamera.
// - Nell'app iPhone usa il lettore nativo di Apple (plugin "Scanner", ios/App/App/ScannerPlugin.swift):
//   legge meglio i Data Matrix piccoli e riconosce anche il testo stampato, quindi la scadenza "EXP 10/2027".
// - Altrove (web, Android, iPhone vecchi) usa zxing-wasm (MIT, in lib/zxing/), con "Scatta una foto" di riserva.
// La decisione su quando fermarsi è in Sessione: unisce i codici visti in più inquadrature
// (es. il codice AIC del bollino per sapere che farmaco è + il Data Matrix per scadenza e lotto).

import { leggiCodice, scadenzaDaTesti, lottoDaTesti, nreDa, aicDaTesti } from './codici.js';

// Compare nei dettagli della scansione: serve a capire se sul telefono c'è la versione giusta.
export const VERSIONE_LETTORE = 'lettore 6';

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

// Testi grezzi dei codici trovati in un'immagine.
async function leggiImmagine(zx, imageData) {
  const r = await zx.readBarcodesFromImageData(imageData, OPZIONI);
  return r.filter(x => x.isValid !== false && x.text).map(x => x.text);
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
    const a = await leggiImmagine(zx, pixel(img, img.naturalWidth, img.naturalHeight, 2600));
    const b = await leggiImmagine(zx, pixel(img, img.naturalWidth, img.naturalHeight, 1400));
    return [...new Set(a.concat(b))];
  } finally { URL.revokeObjectURL(url); }
}

const ICONA_FOTO = '<svg class="i sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

// Riga di dettagli tecnici sotto la fotocamera: nascosta di default, si attiva tenendo premuta
// la nota del catalogo AIFA (in Armadietto, "+") per un secondo. Serve solo per capire i casi che non vanno.
export const diagnostica = () => { try { return localStorage.getItem('cerottino-diagnostica') === '1'; } catch { return false; } };
export function cambiaDiagnostica() {
  const on = !diagnostica();
  try { on ? localStorage.setItem('cerottino-diagnostica', '1') : localStorage.removeItem('cerottino-diagnostica'); } catch {}
  return on;
}

const meseAnnoLeggibile = s => s.slice(5, 7) + '/' + s.slice(0, 4);

const ATTESA_DATAMATRIX = 2000;   // web: dopo il codice AIC aspettiamo un po' un Data Matrix con la scadenza
const ATTESA_PARZIALE = 4000;     // scadenza letta ma farmaco non riconosciuto: poi ci si ferma lo stesso

// Decide, inquadratura dopo inquadratura, quando la lettura è completa.
// opz.modo: 'farmaco' | 'nre'; opz.riconosci(lettura) -> { nome } se il farmaco è nel catalogo;
// opz.testo: true se arrivano anche i testi stampati (lettore nativo).
export class Sessione {
  constructor({ modo = 'farmaco', riconosci = () => null, testo = false, ora = () => Date.now() } = {}) {
    Object.assign(this, { modo, riconosci, testo, ora });
    this.codici = new Set(); this.testi = new Set();
    this.l = { tipo: 'sconosciuto', aic: '', gtin: '', scadenza: '', lotto: '', seriale: '', grezzo: '', scadenzaDaTesto: false };
    this.daQuando = {}; this.sconosciutoDa = null;
    this.aicVisti = [];
    this.grezzi = [];     // ultimi codici letti così come arrivano dal lettore, per i dettagli a schermo   // sul bollino ci sono più codici a 9 cifre (AIC e numero progressivo): vince quello nel catalogo
  }

  // Aggiunge quello che si vede ora; restituisce { fine, suggerimento, salta }.
  // codici: testi dei codici, oppure { testo, formato } dal lettore nativo.
  aggiungi(codici = [], testi = []) {
    for (const c of codici) {
      const g = typeof c === 'string' ? { testo: c, formato: '' } : c;
      if (g?.testo && !this.grezzi.some(x => x.testo === g.testo)) this.grezzi = [...this.grezzi, g].slice(-4);
    }
    codici = codici.map(c => typeof c === 'string' ? c : c?.testo).filter(Boolean);
    for (const t of testi) if (t) this.testi.add(String(t));
    const nuovi = codici.filter(c => c && !this.codici.has(c));
    nuovi.forEach(c => this.codici.add(c));
    if (this.modo === 'nre') {
      const nre = nreDa([...this.codici], [...this.testi]);
      if (nre) return { fine: { nre } };
      return { suggerimento: this.codici.size ? 'Inquadra il codice a barre NRE (in alto sul promemoria), anche tutte e due le parti' : '' };
    }

    const l = this.l;
    for (const c of nuovi) {
      const x = leggiCodice(c);
      if (x.tipo === 'sconosciuto') { this.sconosciutoDa ??= this.ora(); continue; }
      if (x.aic && !this.aicVisti.includes(x.aic)) this.aicVisti.push(x.aic);
      if (!l.gtin && x.gtin) l.gtin = x.gtin;
      if (x.scadenza && (!l.scadenza || l.scadenzaDaTesto)) { l.scadenza = x.scadenza; l.scadenzaDaTesto = false; }
      if (!l.lotto && x.lotto) l.lotto = x.lotto;
      if (!l.seriale && x.seriale) l.seriale = x.seriale;
      if (l.tipo === 'sconosciuto' || x.tipo === 'gs1') l.tipo = x.tipo;
      l.grezzo = l.grezzo ? l.grezzo + ' ' + c : c;
    }
    if (this.testi.size) {
      // Prima l'inquadratura attuale (se l'utente ri-inquadra una data letta male, vince quella nuova), poi tutto.
      if (!l.scadenza || l.scadenzaDaTesto) {
        const s = scadenzaDaTesti(testi) || scadenzaDaTesti([...this.testi]);
        if (s) { l.scadenza = s; l.scadenzaDaTesto = true; }
      }
      if (!l.lotto) l.lotto = lottoDaTesti([...this.testi]);
    }

    // Tra i codici a 9 cifre visti si sceglie quello che il catalogo riconosce.
    let voce = null;
    for (const aic of this.aicVisti) { voce = this.riconosci({ ...l, aic }); if (voce) { l.aic = aic; break; } }
    // Se le barre non si leggono, il codice AIC stampato sotto (A004763330) letto come testo.
    if (!voce && this.testi.size) {
      for (const aic of aicDaTesti([...this.testi])) { voce = this.riconosci({ ...l, aic }); if (voce) { l.aic = aic; break; } }
    }
    if (!voce && l.gtin) voce = this.riconosci({ ...l, aic: '' });
    if (!voce && !l.aic && this.aicVisti.length) l.aic = this.aicVisti[0];
    const haCodice = !!(l.aic || l.gtin);
    const t = k => (this.daQuando[k] ??= this.ora(), this.ora() - this.daQuando[k]);
    // Scadenza dal Data Matrix: sicura, si chiude da soli. Dal testo stampato: la si fa confermare.
    if (voce && l.scadenza && !l.scadenzaDaTesto) return { fine: this.risultato() };
    if (voce && l.scadenza) return {
      suggerimento: `${voce.nome}: scadenza ${meseAnnoLeggibile(l.scadenza)}. Se è giusta tocca il pulsante, altrimenti inquadra di nuovo la data`,
      salta: `Conferma scadenza ${meseAnnoLeggibile(l.scadenza)}`
    };
    if (voce) {
      if (!this.testo && t('voce') > ATTESA_DATAMATRIX) return { fine: this.risultato() };
      return {
        suggerimento: this.testo
          ? `Trovato: ${voce.nome}. Ora inquadra la data di scadenza (SCAD o EXP)`
          : `Trovato: ${voce.nome}. Se la scatola ha il Data Matrix (il quadratino), inquadralo per leggere la scadenza`,
        salta: 'Continua senza scadenza'
      };
    }
    if (haCodice || l.scadenza) {
      // Ci si ferma da soli solo con scadenza letta e nessun codice AIC (dispositivi medici, molti veterinari):
      // un codice a 9 cifre non riconosciuto (es. il numero progressivo del bollino) non basta mai.
      if (l.scadenza && !l.scadenzaDaTesto && !this.aicVisti.length && t('parziale') > ATTESA_PARZIALE) return { fine: this.risultato() };
      return {
        suggerimento: (l.scadenza ? 'Ho letto la scadenza. ' : 'Ho letto il codice. ') +
          'Per riconoscere il farmaco inquadra anche il codice a barre lungo della scatola (codice AIC)',
        salta: 'Continua così'
      };
    }
    if (this.sconosciutoDa !== null && this.ora() - this.sconosciutoDa > 1500)
      return { suggerimento: 'Questo codice non contiene i dati del farmaco. Prova con il codice sulla scatola o col bollino.' };
    return {};
  }

  // Riga di dettagli a schermo: cosa è arrivato davvero dal lettore (per capire i casi che non vanno).
  dettagli() {
    const c = this.grezzi.map(g => `${g.formato || '?'}: ${g.testo.replace(/[\x00-\x1f]/g, '·').slice(0, 40)}`);
    // Testi letti: prima quelli con delle cifre (dove di solito c'è la data), gli ultimi 4.
    const tutti = [...this.testi].map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const t = [...tutti.filter(x => !/\d/.test(x)), ...tutti.filter(x => /\d/.test(x))].slice(-4).map(x => x.slice(0, 40));
    return [VERSIONE_LETTORE, c.length ? 'Codici → ' + c.join(' | ') : 'Nessun codice', t.length ? 'Testo → ' + t.join(' | ') : ''].filter(Boolean).join('\n');
  }

  // Quello che si è letto finora (null se niente).
  risultato() {
    if (this.modo === 'nre') { const nre = nreDa([...this.codici], [...this.testi]); return nre ? { nre } : null; }
    const l = this.l;
    return (l.aic || l.gtin || l.scadenza) ? { ...l } : null;
  }
}

const SUGGERIMENTO = {
  farmaco: 'Inquadra il codice a barre o il Data Matrix (il quadratino) della scatola',
  nre: 'Inquadra il codice a barre NRE in alto sul promemoria della ricetta'
};

// ---- Lettore nativo (app iPhone, iOS 16+) ----
// ATTENZIONE: il plugin di Capacitor è un Proxy che risponde a qualsiasi proprietà, anche "then".
// Non va MAI restituito da una funzione async né passato a resolve(): JavaScript lo scambierebbe
// per una promessa, chiamerebbe S.then(...) sul nativo e resterebbe in attesa per sempre
// (è quello che bloccava il pulsante "Scansiona"). Per questo lo teniamo dentro un oggetto { S }.
let nativo;   // undefined = non ancora controllato; { S } oppure null
const entro = (ms, p) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error('timeout')), ms))]);

async function lettoreNativo() {
  if (nativo !== undefined) return nativo;
  nativo = null;
  try {
    if (!window.Capacitor?.isNativePlatform?.() || window.Capacitor.getPlatform?.() !== 'ios') return null;
    const { registerPlugin } = await import('./vendor/capacitor-core.js');
    const S = registerPlugin('Scanner');
    const r = await entro(3000, S.disponibile());
    if (r?.disponibile) nativo = { S };
  } catch (e) { console.warn('Lettore nativo non disponibile', e); }
  return nativo;
}

function scansionaNativo(S, opz) {
  return new Promise(resolve => {
    const sess = new Sessione({ ...opz, testo: true });
    let finito = false, ultimo = '', h1 = null, h2 = null, timer = null;
    const fine = r => {
      if (finito) return;
      finito = true;
      clearInterval(timer);
      h1?.remove(); h2?.remove();
      S.chiudi().catch(() => {});
      resolve(r);
    };
    const gestisci = st => {
      if (finito) return;
      if (st.fine) return fine(st.fine);
      const agg = { suggerimento: st.suggerimento || SUGGERIMENTO[opz.modo], salta: st.salta || '', dettagli: diagnostica() ? sess.dettagli() : '' };
      const ora = JSON.stringify(agg);
      if (ora !== ultimo) { ultimo = ora; S.aggiorna(agg).catch(() => {}); }
    };
    (async () => {
      try {
        h1 = await entro(3000, S.addListener('letture', d => gestisci(sess.aggiungi(d.codici || [], d.testi || []))));
        h2 = await entro(3000, S.addListener('chiuso', d => {
          if (finito) return;
          finito = true; clearInterval(timer); h1?.remove(); h2?.remove();
          // "salta": l'utente tiene quello che c'è; "errore": la fotocamera nativa non va, si prova quella web.
          resolve(d?.motivo === 'salta' ? sess.risultato() : d?.motivo === 'errore' ? { errore: 'errore' } : null);
        }));
      } catch (e) {
        console.error(e);
        finito = true; h1?.remove?.(); h2?.remove?.();
        return resolve({ errore: 'errore' });
      }
      try {
        // Se la fotocamera nativa non si apre entro pochi secondi si passa a quella web.
        await entro(30000, S.avvia({ testo: true, suggerimento: SUGGERIMENTO[opz.modo] }));
        timer = setInterval(() => gestisci(sess.aggiungi()), 500);
      } catch (e) {
        S.chiudi().catch(() => {});
        console.error(e);
        finito = true; h1?.remove(); h2?.remove();
        resolve({ errore: e?.code === 'PERMESSO' ? 'permesso' : 'errore' });
      }
    })();
  });
}

// Apre la fotocamera. opz: { modo: 'farmaco' | 'nre', riconosci(lettura) -> { nome } | null }.
// Restituisce, per un farmaco, { tipo, aic, gtin, scadenza, lotto, seriale, grezzo, scadenzaDaTesto };
// per una ricetta { nre }; null se l'utente annulla; { errore: 'permesso' } se manca il permesso della fotocamera.
export async function scansiona(opz = {}) {
  opz = { modo: 'farmaco', ...opz };
  const n = await lettoreNativo();
  if (n) {
    const r = await scansionaNativo(n.S, opz);
    if (!r?.errore || r.errore === 'permesso') return r;
    // Se il lettore nativo non parte si prova con quello web, e per il resto della sessione si usa quello.
    nativo = null;
  }
  return scansionaWeb(opz);
}

function scansionaWeb(opz) {
  return new Promise(resolve => {
    const sess = new Sessione({ ...opz, testo: false });
    const ov = document.createElement('div');
    ov.className = 'scan-overlay';
    ov.innerHTML = `
      <video playsinline muted autoplay></video>
      <div class="scan-frame"><span></span></div>
      <div class="scan-top"><button class="scan-btn" data-a="annulla">Annulla</button></div>
      <div class="scan-bottom">
        <div class="scan-hint">${SUGGERIMENTO[opz.modo]}</div>
        <div class="scan-dettagli" style="font:11px/1.35 ui-monospace,Menlo,monospace;opacity:.75;white-space:pre-wrap;max-width:340px;text-align:left"></div>
        <button class="scan-btn" data-a="salta" hidden></button>
        <label class="scan-btn scan-foto">${ICONA_FOTO}Scatta una foto
          <input type="file" accept="image/*" capture="environment" hidden></label>
      </div>`;
    document.body.appendChild(ov);
    const video = ov.querySelector('video'), hint = ov.querySelector('.scan-hint'), salta = ov.querySelector('[data-a=salta]');
    let stream = null, finito = false, timer = null, giri = 0;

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
    const gestisci = st => {
      if (st.fine) return chiudi(st.fine), true;
      if (st.suggerimento) dici(st.suggerimento);
      ov.querySelector('.scan-dettagli').textContent = diagnostica() ? sess.dettagli() : '';
      salta.hidden = !st.salta;
      if (st.salta) salta.textContent = st.salta;
      return false;
    };

    ov.querySelector('[data-a=annulla]').onclick = () => chiudi(null);
    salta.onclick = () => chiudi(sess.risultato());

    ov.querySelector('input').onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      dici('Leggo la foto…');
      try {
        const zx = await caricaZxing();
        const codici = await leggiFoto(zx, file);
        if (gestisci(sess.aggiungi(codici))) return;
        // Da una foto non arriva altro: si tiene quello che c'è.
        const r = sess.risultato();
        if (r) return chiudi(r);
        dici(codici.length
          ? (opz.modo === 'nre' ? 'Non trovo il codice NRE in questa foto. Riprova più vicino.' : 'Questo codice non contiene i dati del farmaco. Prova con il codice sulla scatola.')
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
      const traccia = stream.getVideoTracks()[0];
      try { await traccia.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch {}
      // Un po' di zoom: i codici piccoli si leggono tenendo il telefono più lontano, dove mette a fuoco.
      try {
        const z = traccia.getCapabilities?.().zoom;
        if (z && z.max >= 1.5) await traccia.applyConstraints({ advanced: [{ zoom: Math.min(2, z.max) }] });
      } catch {}

      const giro = async () => {
        if (finito) return;
        if (video.videoWidth) {
          try {
            const vw = video.videoWidth, vh = video.videoHeight;
            // Un giro sì e uno no: la parte centrale a piena risoluzione (codici piccoli) o tutta l'inquadratura.
            const lato = giri++ % 2 === 0 ? Math.min(vw, vh) * 0.8 : Math.max(vw, vh);
            const sw = Math.min(vw, lato), sh = Math.min(vh, lato);
            const k = Math.min(1, 1280 / Math.max(sw, sh));
            const c = document.createElement('canvas');
            c.width = Math.round(sw * k); c.height = Math.round(sh * k);
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
            const codici = await leggiImmagine(zx, ctx.getImageData(0, 0, c.width, c.height));
            if (gestisci(sess.aggiungi(codici))) return;
          } catch (err) { console.error(err); }
        }
        timer = setTimeout(giro, 120);
      };
      giro();
    })();
  });
}
