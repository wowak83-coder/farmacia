// ---- PROTEZIONE AVANZATA (F-08): CIFRATURA SUL DISPOSITIVO ----
// Solo funzioni pure su WebCrypto (browser, WKWebView, WebView Android e Node 20+): nessun dato,
// nessuna rete. Progetto: https://claude.ai/artifact/PPi9jXM3v52Fr9dwWeDyYA
//
// Gerarchia delle chiavi:
// - chiave del PROFILO (AES-GCM 256, casuale): cifra i campi sensibili e gli allegati di un profilo;
// - chiave dell'ACCOUNT (AES-GCM 256, casuale): "chiude" le chiavi dei profili e la chiave privata
//   per la famiglia;
// - la chiave dell'account si apre con la PASSPHRASE (PBKDF2-SHA256, 600.000 passaggi) o con la
//   CHIAVE DI RECUPERO (24 caratteri casuali, 120 bit, HKDF-SHA256). Su Firebase va solo la
//   "cassaforte": la chiave dell'account chiusa con l'una e con l'altra.
// - famiglia: ogni persona ha una coppia ECDH P-256; la chiave di un profilo si consegna a un familiare
//   chiudendola con una chiave derivata da una coppia usa-e-getta e dalla sua chiave pubblica.
//
// Formato dei testi cifrati: "c1.<iv base64url>.<dati base64url>" (AES-GCM, IV casuale di 12 byte ogni
// volta, il tag di 16 byte è in coda ai dati). Una modifica anche di un solo carattere fa fallire la
// decifratura: decifra() lancia un errore, non restituisce dati sbagliati.

const c = globalThis.crypto;
const subtle = c.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();

export const VERSIONE = 1;
export const ITERAZIONI = 600000;
const AES = { name: 'AES-GCM', length: 256 };
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

// ---- base64url ----
export function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function daB64(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('Testo cifrato non valido');
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
const casuali = n => c.getRandomValues(new Uint8Array(n));

// ---- chiavi simmetriche ----
// `estraibile` serve solo per poterla chiudere con un'altra chiave (wrapKey); sul dispositivo
// la si reimporta non estraibile.
export function nuovaChiave() {
  return subtle.generateKey(AES, true, ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);
}

async function aesCifra(chiave, dati) {
  const iv = casuali(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, chiave, dati);
  return `c${VERSIONE}.${b64(iv)}.${b64(ct)}`;
}
function separa(testo) {
  const p = typeof testo === 'string' ? testo.split('.') : [];
  if (p.length !== 3 || p[0] !== `c${VERSIONE}`) throw new Error('Testo cifrato non valido');
  const iv = daB64(p[1]);
  if (iv.length !== 12) throw new Error('Testo cifrato non valido');
  return { iv, ct: daB64(p[2]) };
}
async function aesDecifra(chiave, testo) {
  const { iv, ct } = separa(testo);
  try { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, chiave, ct)); }
  catch { throw new Error('Decifratura non riuscita: chiave sbagliata o dati modificati'); }
}

// Oggetti (campi sensibili di un documento Firestore) → testo, e ritorno.
export async function cifra(chiave, oggetto) { return aesCifra(chiave, enc.encode(JSON.stringify(oggetto))); }
export async function decifra(chiave, testo) { return JSON.parse(dec.decode(await aesDecifra(chiave, testo))); }

// File (foto e PDF): stessi byte in uscita, IV in testa. Formato: [1 byte versione][12 IV][dati+tag].
export async function cifraFile(chiave, byte) {
  const iv = casuali(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, chiave, byte));
  const out = new Uint8Array(13 + ct.length);
  out[0] = VERSIONE; out.set(iv, 1); out.set(ct, 13);
  return out;
}
export async function decifraFile(chiave, byte) {
  const u = byte instanceof Uint8Array ? byte : new Uint8Array(byte);
  if (u.length < 29 || u[0] !== VERSIONE) throw new Error('File cifrato non valido');
  try { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(1, 13) }, chiave, u.subarray(13))); }
  catch { throw new Error('Decifratura non riuscita: chiave sbagliata o file modificato'); }
}

// ---- chiudere e aprire una chiave con un'altra ----
export async function chiudiChiave(chiave, conChiave) {
  const iv = casuali(12);
  const ct = await subtle.wrapKey('raw', chiave, conChiave, { name: 'AES-GCM', iv });
  return `c${VERSIONE}.${b64(iv)}.${b64(ct)}`;
}
export async function apriChiave(testo, conChiave, { estraibile = true } = {}) {
  const { iv, ct } = separa(testo);
  try {
    return await subtle.unwrapKey('raw', ct, conChiave, { name: 'AES-GCM', iv }, AES, estraibile,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);
  } catch { throw new Error('Chiave non aperta: passphrase o chiave sbagliata'); }
}

// ---- passphrase ----
// Almeno 12 caratteri, oppure 4 parole: "cane mela treno blu" va bene, "Password1!" no.
export function forzaPassphrase(p) {
  const s = String(p || '').trim();
  const parole = s.split(/\s+/).filter(w => w.length >= 3).length;
  if (s.length < 12 && parole < 4) return { ok: false, msg: 'Usa almeno 12 caratteri o 4 parole' };
  if (/^(.)\1+$/.test(s.replace(/\s/g, ''))) return { ok: false, msg: 'Non ripetere lo stesso carattere' };
  if (new Set(s.toLowerCase().replace(/\s/g, '')).size < 6) return { ok: false, msg: 'Usa più caratteri diversi' };
  return { ok: true, msg: s.length >= 20 || parole >= 5 ? 'Ottima' : 'Buona' };
}
async function chiaveDaPassphrase(passphrase, sale, iterazioni) {
  const base = await subtle.importKey('raw', enc.encode(String(passphrase).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sale, iterations: iterazioni }, base, AES, false, ['wrapKey', 'unwrapKey']);
}

// ---- chiave di recupero ----
// 24 caratteri da un alfabeto senza simboli che si confondono (niente 0/O, 1/I/L, U),
// mostrati a gruppi di 4: "K7MD-3QZX-…". 24 × 5 bit = 120 bit casuali.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTVWXYZ';   // 30 simboli: si scarta il byte oltre 240 per non sbilanciare
export function nuovaChiaveRecupero() {
  let out = '';
  while (out.length < 24) for (const b of casuali(32)) { if (b < 240 && out.length < 24) out += ALFABETO[b % 30]; }
  return out.match(/.{4}/g).join('-');
}
export function normalizzaRecupero(s) {
  const t = String(s || '').toUpperCase().replace(/[\s-]/g, '');
  return t.length === 24 && [...t].every(ch => ALFABETO.includes(ch)) ? t : null;
}
async function chiaveDaRecupero(codice, sale) {
  const n = normalizzaRecupero(codice);
  if (!n) throw new Error('Chiave di recupero non valida');
  const base = await subtle.importKey('raw', enc.encode(n), 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: sale, info: enc.encode('cerottino-recupero-v1') }, base, AES, false, ['wrapKey', 'unwrapKey']);
}

// ---- cassaforte dell'account (va su Firebase così com'è) ----
// { v, iter, sale, conPassphrase, saleRec, conRecupero }
export async function creaCassaforte(passphrase, { iterazioni = ITERAZIONI } = {}) {
  if (!forzaPassphrase(passphrase).ok) throw new Error('Passphrase troppo debole');
  const chiaveAccount = await nuovaChiave();
  const recupero = nuovaChiaveRecupero();
  const sale = casuali(16), saleRec = casuali(16);
  const cassaforte = {
    v: VERSIONE, iter: iterazioni, sale: b64(sale), saleRec: b64(saleRec),
    conPassphrase: await chiudiChiave(chiaveAccount, await chiaveDaPassphrase(String(passphrase).trim(), sale, iterazioni)),
    conRecupero: await chiudiChiave(chiaveAccount, await chiaveDaRecupero(recupero, saleRec)),
  };
  return { chiaveAccount, cassaforte, recupero };
}
function controllaCassaforte(k) {
  if (!k || k.v !== VERSIONE || !Number.isInteger(k.iter) || k.iter < 100000) throw new Error('Cassaforte non valida');
}
// Gli spazi all'inizio e alla fine non contano (LIM-058): dal 24/12 la chiave nasce dalla passphrase
// senza spazi. Una cassaforte di prima, creata con gli spazi, si apre ancora scrivendola com'era.
export async function apriConPassphrase(cassaforte, passphrase) {
  controllaCassaforte(cassaforte);
  const prova = async p => apriChiave(cassaforte.conPassphrase, await chiaveDaPassphrase(p, daB64(cassaforte.sale), cassaforte.iter));
  const pulita = String(passphrase).trim();
  try { return await prova(pulita); }
  catch (e) { if (pulita === String(passphrase)) throw e; return prova(String(passphrase)); }
}
export async function apriConRecupero(cassaforte, codice) {
  controllaCassaforte(cassaforte);
  return apriChiave(cassaforte.conRecupero, await chiaveDaRecupero(codice, daB64(cassaforte.saleRec)));
}
// Cambiare passphrase o chiave di recupero richiude solo la chiave dell'account: i dati non cambiano.
export async function cambiaPassphrase(cassaforte, chiaveAccount, nuova, { iterazioni = cassaforte.iter } = {}) {
  if (!forzaPassphrase(nuova).ok) throw new Error('Passphrase troppo debole');
  const sale = casuali(16);
  return { ...cassaforte, iter: iterazioni, sale: b64(sale),
    conPassphrase: await chiudiChiave(chiaveAccount, await chiaveDaPassphrase(String(nuova).trim(), sale, iterazioni)) };
}
export async function nuovoRecupero(cassaforte, chiaveAccount) {
  const recupero = nuovaChiaveRecupero(), saleRec = casuali(16);
  return { recupero, cassaforte: { ...cassaforte, saleRec: b64(saleRec),
    conRecupero: await chiudiChiave(chiaveAccount, await chiaveDaRecupero(recupero, saleRec)) } };
}

// ---- famiglia: coppia ECDH e consegna della chiave di un profilo ----
export async function nuovaCoppia() {
  const k = await subtle.generateKey(ECDH, true, ['deriveKey']);
  return { pubblica: await subtle.exportKey('jwk', k.publicKey), privata: k.privateKey };
}
// La privata viaggia chiusa con la chiave dell'account (per i nuovi dispositivi della stessa persona).
export async function chiudiPrivata(privata, chiaveAccount) {
  return cifra(chiaveAccount, await subtle.exportKey('jwk', privata));
}
export async function apriPrivata(testo, chiaveAccount) {
  return subtle.importKey('jwk', await decifra(chiaveAccount, testo), ECDH, false, ['deriveKey']);
}
async function chiaveCondivisa(privata, pubblicaJwk) {
  const pub = await subtle.importKey('jwk', pubblicaJwk, ECDH, false, []);
  return subtle.deriveKey({ name: 'ECDH', public: pub }, privata, AES, false, ['wrapKey', 'unwrapKey']);
}
// Pacco per un familiare: { epk, chiave } con una coppia usa-e-getta, così il mittente non serve per aprirlo.
export async function consegnaChiave(chiaveProfilo, pubblicaDestinatario) {
  const usa = await subtle.generateKey(ECDH, true, ['deriveKey']);
  return { epk: await subtle.exportKey('jwk', usa.publicKey),
    chiave: await chiudiChiave(chiaveProfilo, await chiaveCondivisa(usa.privateKey, pubblicaDestinatario)) };
}
export async function riceviChiave(pacco, privataMia) {
  if (!pacco?.epk || !pacco?.chiave) throw new Error('Chiave del profilo non valida');
  return apriChiave(pacco.chiave, await chiaveCondivisa(privataMia, pacco.epk));
}

// ---- campi di un documento ----
// Toglie i campi sensibili e li mette cifrati in `cif`; il resto (lo "scheletro") resta com'è.
export async function cifraCampi(chiave, documento, campi) {
  const segreto = {}, resto = {};
  for (const [k, v] of Object.entries(documento || {})) (campi.includes(k) ? segreto : resto)[k] = v;
  if (!Object.keys(segreto).length) return resto;
  return { ...resto, cif: await cifra(chiave, segreto) };
}
// Rimette insieme il documento. Un campo in chiaro con lo stesso nome di uno cifrato perde:
// vale quello cifrato (non lo può aver scritto chi non ha la chiave).
export async function decifraCampi(chiave, documento) {
  if (!documento || typeof documento.cif !== 'string') return documento;
  const { cif, ...resto } = documento;
  return { ...resto, ...(await decifra(chiave, cif)) };
}
