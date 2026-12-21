// ZIP protetto da password con AES-256 (formato WinZip AE-2, lo stesso di 7-Zip, Keka e The Unarchiver).
// Serve all'esportazione: con la protezione avanzata la copia dei dati non deve uscire in chiaro.
// - Chiavi: PBKDF2-HMAC-SHA1 (1000 passaggi, come vuole il formato) da password e sale casuale.
// - Cifratura: AES-256 in modalità CTR con contatore little-endian (per questo l'AES è qui in JS:
//   WebCrypto non permette quel contatore). Integrità: HMAC-SHA1 sui dati cifrati (10 byte).
// I nomi dei file dentro uno ZIP non si possono cifrare: per non mostrare i nomi dei profili
// l'esportazione mette tutto in uno ZIP interno, che è l'unico file (cifrato) di quello esterno.

const cs = globalThis.crypto.subtle;

// ---- AES (solo cifratura di un blocco, chiave 256 bit) ----
const SBOX = new Uint8Array(256);
const T0 = new Uint32Array(256), T1 = new Uint32Array(256), T2 = new Uint32Array(256), T3 = new Uint32Array(256);
(() => {
  // S-box calcolata (inverso in GF(2^8) + trasformazione affine), poi le tabelle T.
  const exp = new Uint8Array(256), log = new Uint8Array(256);
  for (let i = 0, x = 1; i < 256; i++) { exp[i] = x; log[x] = i; x ^= (x << 1) ^ (x & 0x80 ? 0x11b : 0); x &= 0xff; }
  for (let i = 0; i < 256; i++) {
    let s = i === 0 ? 0 : exp[(255 - log[i]) % 255];
    let r = s;
    for (let k = 0; k < 4; k++) { s = ((s << 1) | (s >> 7)) & 0xff; r ^= s; }
    SBOX[i] = r ^ 0x63;
  }
  for (let i = 0; i < 256; i++) {
    const s = SBOX[i], s2 = ((s << 1) ^ (s & 0x80 ? 0x11b : 0)) & 0xff, s3 = s2 ^ s;
    const t = (s2 << 24) | (s << 16) | (s << 8) | s3;
    T0[i] = t >>> 0; T1[i] = ((t >>> 8) | (t << 24)) >>> 0; T2[i] = ((t >>> 16) | (t << 16)) >>> 0; T3[i] = ((t >>> 24) | (t << 8)) >>> 0;
  }
})();
function espandiChiave(k) {
  const w = new Uint32Array(60);
  for (let i = 0; i < 8; i++) w[i] = (k[4 * i] << 24 | k[4 * i + 1] << 16 | k[4 * i + 2] << 8 | k[4 * i + 3]) >>> 0;
  let rcon = 1;
  for (let i = 8; i < 60; i++) {
    let t = w[i - 1];
    if (i % 8 === 0) {
      t = ((SBOX[(t >>> 16) & 0xff] << 24) | (SBOX[(t >>> 8) & 0xff] << 16) | (SBOX[t & 0xff] << 8) | SBOX[t >>> 24]) ^ (rcon << 24);
      rcon = ((rcon << 1) ^ (rcon & 0x80 ? 0x11b : 0)) & 0xff;
    } else if (i % 8 === 4) {
      t = (SBOX[t >>> 24] << 24) | (SBOX[(t >>> 16) & 0xff] << 16) | (SBOX[(t >>> 8) & 0xff] << 8) | SBOX[t & 0xff];
    }
    w[i] = (w[i - 8] ^ t) >>> 0;
  }
  return w;
}
// Cifra un blocco di 16 byte (in → out).
function cifraBlocco(w, inp, out) {
  let s0 = (inp[0] << 24 | inp[1] << 16 | inp[2] << 8 | inp[3]) ^ w[0];
  let s1 = (inp[4] << 24 | inp[5] << 16 | inp[6] << 8 | inp[7]) ^ w[1];
  let s2 = (inp[8] << 24 | inp[9] << 16 | inp[10] << 8 | inp[11]) ^ w[2];
  let s3 = (inp[12] << 24 | inp[13] << 16 | inp[14] << 8 | inp[15]) ^ w[3];
  let k = 4;
  for (let r = 1; r < 14; r++) {
    const t0 = T0[s0 >>> 24] ^ T1[(s1 >>> 16) & 0xff] ^ T2[(s2 >>> 8) & 0xff] ^ T3[s3 & 0xff] ^ w[k++];
    const t1 = T0[s1 >>> 24] ^ T1[(s2 >>> 16) & 0xff] ^ T2[(s3 >>> 8) & 0xff] ^ T3[s0 & 0xff] ^ w[k++];
    const t2 = T0[s2 >>> 24] ^ T1[(s3 >>> 16) & 0xff] ^ T2[(s0 >>> 8) & 0xff] ^ T3[s1 & 0xff] ^ w[k++];
    const t3 = T0[s3 >>> 24] ^ T1[(s0 >>> 16) & 0xff] ^ T2[(s1 >>> 8) & 0xff] ^ T3[s2 & 0xff] ^ w[k++];
    s0 = t0; s1 = t1; s2 = t2; s3 = t3;
  }
  const f = (a, b, c, d, kk) => ((SBOX[a >>> 24] << 24) | (SBOX[(b >>> 16) & 0xff] << 16) | (SBOX[(c >>> 8) & 0xff] << 8) | SBOX[d & 0xff]) ^ kk;
  const o = [f(s0, s1, s2, s3, w[k]), f(s1, s2, s3, s0, w[k + 1]), f(s2, s3, s0, s1, w[k + 2]), f(s3, s0, s1, s2, w[k + 3])];
  for (let i = 0; i < 4; i++) { out[4 * i] = o[i] >>> 24; out[4 * i + 1] = (o[i] >>> 16) & 0xff; out[4 * i + 2] = (o[i] >>> 8) & 0xff; out[4 * i + 3] = o[i] & 0xff; }
}
export function aesBlocco(chiave, blocco) { const out = new Uint8Array(16); cifraBlocco(espandiChiave(chiave), blocco, out); return out; }

// CTR come WinZip: contatore da 1, little-endian nei primi 8 byte. Cifrare e decifrare sono la stessa cosa.
function ctr(chiave, dati) {
  const w = espandiChiave(chiave), out = new Uint8Array(dati.length);
  const cont = new Uint8Array(16), flusso = new Uint8Array(16);
  for (let p = 0, n = 1; p < dati.length; p += 16, n++) {
    let x = n;
    for (let i = 0; i < 8; i++) { cont[i] = x % 256; x = Math.floor(x / 256); }
    cifraBlocco(w, cont, flusso);
    const fine = Math.min(16, dati.length - p);
    for (let i = 0; i < fine; i++) out[p + i] = dati[p + i] ^ flusso[i];
  }
  return out;
}

async function chiavi(password, sale) {
  const base = await cs.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await cs.deriveBits({ name: 'PBKDF2', hash: 'SHA-1', salt: sale, iterations: 1000 }, base, 66 * 8));
  return { aes: b.subarray(0, 32), hmac: b.subarray(32, 64), verifica: b.subarray(64, 66) };
}
async function firma(chiaveHmac, dati) {
  const k = await cs.importKey('raw', chiaveHmac, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return new Uint8Array(await cs.sign('HMAC', k, dati)).subarray(0, 10);
}

// Dati di un file (non compressi) → sale + verifica + cifrato + firma.
export async function cifraVoce(dati, password) {
  const sale = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const k = await chiavi(password, sale);
  const cifrato = ctr(k.aes, dati);
  const out = new Uint8Array(16 + 2 + cifrato.length + 10);
  out.set(sale, 0); out.set(k.verifica, 16); out.set(cifrato, 18); out.set(await firma(k.hmac, cifrato), 18 + cifrato.length);
  return out;
}
// Il contrario. Errore con code 'password' se la password è sbagliata, 'danneggiato' se il file è alterato.
export async function decifraVoce(voce, password) {
  if (voce.length < 28) throw Object.assign(new Error('ZIP danneggiato'), { code: 'danneggiato' });
  const k = await chiavi(password, voce.subarray(0, 16));
  if (k.verifica[0] !== voce[16] || k.verifica[1] !== voce[17]) throw Object.assign(new Error('password sbagliata'), { code: 'password' });
  const cifrato = voce.subarray(18, voce.length - 10), atteso = await firma(k.hmac, cifrato), firmato = voce.subarray(voce.length - 10);
  if (atteso.some((x, i) => x !== firmato[i])) throw Object.assign(new Error('password sbagliata o file alterato'), { code: 'password' });
  return ctr(k.aes, cifrato);
}

// Campo extra 0x9901 del formato AE-2: versione 2, "AE", AES-256, metodo reale 0 (non compresso).
export const EXTRA_AES = new Uint8Array([0x01, 0x99, 7, 0, 2, 0, 0x41, 0x45, 3, 0, 0]);
