// AES-256, solo cifratura di un blocco, in JavaScript. Lo usa SOLO il sito (zipcifrato.js con usaAesJs):
// nelle app iOS e Android questo file non viene copiato (scripts/build-www.mjs copia solo alcune cartelle
// di lib/), così le app usano esclusivamente la crittografia del sistema (WebCrypto del WebView):
// è quello che dichiariamo ad Apple (ITSAppUsesNonExemptEncryption = NO).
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
// Cifra blocchi da 16 byte uno per uno (ECB, senza riempimento).
export function cifraBlocchi(chiave, blocchi) {
  const w = espandiChiave(chiave), out = new Uint8Array(blocchi.length);
  for (let p = 0; p < blocchi.length; p += 16) cifraBlocco(w, blocchi.subarray(p, p + 16), out.subarray(p, p + 16));
  return out;
}

