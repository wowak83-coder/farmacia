// ZIP protetto da password con AES-256 (formato WinZip AE-2, lo stesso di 7-Zip, Keka e The Unarchiver).
// Serve all'esportazione: con la protezione avanzata la copia dei dati non deve uscire in chiaro.
// - Chiavi: PBKDF2-HMAC-SHA1 (1000 passaggi, come vuole il formato) da password e sale casuale.
// - Cifratura: AES-256 in modalità CTR con contatore little-endian. WebCrypto non ha quel contatore,
//   quindi il flusso si calcola blocco per blocco (cifraBlocchi). Integrità: HMAC-SHA1 (10 byte).
// I nomi dei file dentro uno ZIP non si possono cifrare: per non mostrare i nomi dei profili
// l'esportazione mette tutto in uno ZIP interno, che è l'unico file (cifrato) di quello esterno.

const cs = globalThis.crypto.subtle;

// Motore per cifrare i blocchi del contatore. Predefinito: WebCrypto (la crittografia del sistema),
// un blocco alla volta con AES-CTR (contatore = blocco, flusso su 16 zeri = AES del blocco).
// Il sito, più veloce, registra l'AES in JS di lib/aesjs con usaAesJs.
let motoreJs = null;
export function usaAesJs(modulo) { motoreJs = modulo; }
async function cifraBlocchi(chiave, blocchi) {
  if (motoreJs) return motoreJs.cifraBlocchi(chiave, blocchi);
  const k = await cs.importKey('raw', chiave, 'AES-CTR', false, ['encrypt']);
  const out = new Uint8Array(blocchi.length), zero = new Uint8Array(16), PASSO = 2048;
  for (let p = 0; p < blocchi.length; p += 16 * PASSO) {
    const fine = Math.min(blocchi.length, p + 16 * PASSO), lavori = [];
    for (let q = p; q < fine; q += 16) {
      lavori.push(cs.encrypt({ name: 'AES-CTR', counter: blocchi.slice(q, q + 16), length: 64 }, k, zero)
        .then(r => out.set(new Uint8Array(r), q)));
    }
    await Promise.all(lavori);
  }
  return out;
}

// CTR come WinZip: contatore da 1, little-endian nei primi 8 byte. Cifrare e decifrare sono la stessa cosa.
async function ctr(chiave, dati) {
  const n = Math.ceil(dati.length / 16), cont = new Uint8Array(n * 16);
  for (let b = 0; b < n; b++) {
    let x = b + 1;
    for (let i = 0; i < 8; i++) { cont[b * 16 + i] = x % 256; x = Math.floor(x / 256); }
  }
  const flusso = await cifraBlocchi(chiave, cont), out = new Uint8Array(dati.length);
  for (let i = 0; i < dati.length; i++) out[i] = dati[i] ^ flusso[i];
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
  const cifrato = await ctr(k.aes, dati);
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
  return await ctr(k.aes, cifrato);
}

// Campo extra 0x9901 del formato AE-2: versione 2, "AE", AES-256, metodo reale 0 (non compresso).
export const EXTRA_AES = new Uint8Array([0x01, 0x99, 7, 0, 2, 0, 0x41, 0x45, 3, 0, 0]);
