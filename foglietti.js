// Copia dei foglietti illustrativi sul telefono (solo app iPhone/Android).
// Un foglietto aperto viene salvato nella cache dell'app: la volta dopo si apre subito, anche
// senza connessione o quando il sito AIFA non risponde. Dopo 30 giorni l'app riscarica il
// foglietto da AIFA (potrebbe essere stato aggiornato); se non riesce, mostra la copia salvata
// dicendo di quando è. Teniamo al massimo 40 foglietti / 80 MB: oltre, togliamo quelli aperti
// meno di recente. All'uscita dall'account la cache si svuota (dice quali farmaci hai).
//
// La logica (chiave, scadenza, cosa togliere) è separata dal Filesystem per poterla provare.

export const GIORNI_VALIDITA = 30;
export const MAX_FILE = 40;
export const MAX_BYTES = 80 * 1024 * 1024;
const INDICE = 'farm_fogli';
const CARTELLA = 'foglietti';

// Chiave del foglietto: azienda + codice farmaco, presi dal link AIFA.
export function chiaveFoglietto(url) {
  const m = String(url || '').match(/\/organizzazione\/([^/]+)\/farmaci\/([^/]+)\/stampati/);
  return m ? `${m[1]}-${m[2]}`.replace(/[^\w-]/g, '_') : null;
}

export function fresco(voce, ora = Date.now()) {
  return !!voce && ora - voce.ts < GIORNI_VALIDITA * 86400000;
}

// Chiavi da togliere per rientrare nei limiti, partendo da quelle aperte meno di recente.
// "tieni" è la chiave appena salvata, che non va mai tolta.
export function daTogliere(indice, tieni) {
  const voci = Object.entries(indice).sort((a, b) => (a[1].usato || a[1].ts) - (b[1].usato || b[1].ts));
  let n = voci.length, bytes = voci.reduce((s, [, v]) => s + (v.bytes || 0), 0);
  const via = [];
  for (const [k, v] of voci) {
    if (n <= MAX_FILE && bytes <= MAX_BYTES) break;
    if (k === tieni) continue;
    via.push(k); n--; bytes -= v.bytes || 0;
  }
  return via;
}

const leggiIndice = () => { try { return JSON.parse(localStorage.getItem(INDICE) || '{}') || {}; } catch { return {}; } };
const scriviIndice = i => localStorage.setItem(INDICE, JSON.stringify(i));
const percorso = k => `${CARTELLA}/${k}.pdf`;

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function daBase64(b64) {
  const bin = atob(String(b64).replace(/^data:[^,]*,/, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function leggiCopia(Filesystem, k) {
  const r = await Filesystem.readFile({ path: percorso(k), directory: 'CACHE' });
  const b = daBase64(r.data);
  if (!(b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46)) throw new Error('copia non valida');
  return b;
}

// Restituisce { bytes, salvatoIl } dove salvatoIl è valorizzato solo se mostriamo una copia
// vecchia perché non siamo riusciti a scaricare quella nuova.
export async function apriConCache(url, scarica, Filesystem) {
  const k = chiaveFoglietto(url);
  if (!k || !Filesystem) return { bytes: await scarica(url) };
  const indice = leggiIndice();
  const voce = indice[k];
  if (fresco(voce)) {
    try {
      const bytes = await leggiCopia(Filesystem, k);
      indice[k] = { ...voce, usato: Date.now() }; scriviIndice(indice);
      return { bytes };
    } catch { delete indice[k]; scriviIndice(indice); }   // il sistema ha svuotato la cache: riscarichiamo
  }
  let bytes;
  try { bytes = await scarica(url); }
  catch (e) {
    if (!voce) throw e;
    const vecchio = await leggiCopia(Filesystem, k).catch(() => null);
    if (!vecchio) throw e;
    indice[k] = { ...voce, usato: Date.now() }; scriviIndice(indice);
    return { bytes: vecchio, salvatoIl: voce.ts };
  }
  try {
    await Filesystem.writeFile({ path: percorso(k), data: base64(bytes), directory: 'CACHE', recursive: true });
    const ora = Date.now();
    indice[k] = { ts: ora, usato: ora, bytes: bytes.length };
    for (const via of daTogliere(indice, k)) {
      delete indice[via];
      Filesystem.deleteFile({ path: percorso(via), directory: 'CACHE' }).catch(() => {});
    }
    scriviIndice(indice);
  } catch (e) { console.warn('Foglietto non salvato', e); }
  return { bytes };
}

export async function svuotaFoglietti(Filesystem) {
  localStorage.removeItem(INDICE);
  if (Filesystem) await Filesystem.rmdir({ path: CARTELLA, directory: 'CACHE', recursive: true }).catch(() => {});
}
