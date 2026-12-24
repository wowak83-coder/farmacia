import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../cripto.js';

const IT = 100000;   // il minimo accettato: nei test basta, nell'app si usa ITERAZIONI (600.000)

test('base64url andata e ritorno, anche con byte qualsiasi', () => {
  const u = new Uint8Array(70000).map((_, i) => (i * 7) % 256);
  assert.deepEqual(K.daB64(K.b64(u)), u);
  assert.throws(() => K.daB64('a+b/'));
});

test('cifra e decifra un oggetto; IV diverso ogni volta', async () => {
  const k = await K.nuovaChiave();
  const o = { nome: 'Farmaco A', note: 'àèì “virgolette” 💊', n: 3 };
  const a = await K.cifra(k, o), b = await K.cifra(k, o);
  assert.notEqual(a, b);
  assert.match(a, /^c1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/);
  assert.equal(a.includes('Farmaco'), false);
  assert.deepEqual(await K.decifra(k, a), o);
});

test('dati manomessi o chiave sbagliata: errore, mai dati sbagliati', async () => {
  const k = await K.nuovaChiave(), altra = await K.nuovaChiave();
  const t = await K.cifra(k, { x: 1 });
  await assert.rejects(K.decifra(altra, t), /Decifratura non riuscita/);
  const p = t.split('.');
  const ct = K.daB64(p[2]); ct[0] ^= 1;
  await assert.rejects(K.decifra(k, `${p[0]}.${p[1]}.${K.b64(ct)}`), /Decifratura non riuscita/);
  const iv = K.daB64(p[1]); iv[3] ^= 1;
  await assert.rejects(K.decifra(k, `${p[0]}.${K.b64(iv)}.${p[2]}`), /Decifratura non riuscita/);
  await assert.rejects(K.decifra(k, 'c2.' + p[1] + '.' + p[2]), /non valido/);
  await assert.rejects(K.decifra(k, 'testo in chiaro'), /non valido/);
});

test('file: andata e ritorno, manomissione rilevata', async () => {
  const k = await K.nuovaChiave();
  const f = new Uint8Array(100000).map((_, i) => i % 251);
  const cf = await K.cifraFile(k, f);
  assert.equal(cf.length, f.length + 29);
  assert.deepEqual(await K.decifraFile(k, cf), f);
  cf[500] ^= 1;
  await assert.rejects(K.decifraFile(k, cf), /Decifratura non riuscita/);
});

test('forza della passphrase', () => {
  assert.equal(K.forzaPassphrase('Password1!').ok, false);
  assert.equal(K.forzaPassphrase('aaaaaaaaaaaaaaa').ok, false);
  assert.equal(K.forzaPassphrase('cane mela treno blu').ok, true);
  assert.equal(K.forzaPassphrase('Girasole-Verde-42').ok, true);
});

test('chiave di recupero: formato, lettura tollerante', () => {
  const r = K.nuovaChiaveRecupero();
  assert.match(r, /^([2-9A-HJKMNP-TV-Z]{4}-){5}[2-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(K.normalizzaRecupero(r.toLowerCase().replace(/-/g, ' ')), r.replace(/-/g, ''));
  assert.equal(K.normalizzaRecupero('ABC'), null);
  assert.notEqual(K.nuovaChiaveRecupero(), r);
});

test('cassaforte: si apre con passphrase o recupero, non con quelli sbagliati', async () => {
  const { chiaveAccount, cassaforte, recupero } = await K.creaCassaforte('cane mela treno blu', { iterazioni: IT });
  assert.equal(JSON.stringify(cassaforte).includes('cane'), false);
  const prof = await K.nuovaChiave();
  const chiusa = await K.chiudiChiave(prof, chiaveAccount);
  const dati = await K.cifra(prof, { nome: 'Io' });
  for (const k of [await K.apriConPassphrase(cassaforte, 'cane mela treno blu'), await K.apriConRecupero(cassaforte, recupero)]) {
    assert.deepEqual(await K.decifra(await K.apriChiave(chiusa, k), dati), { nome: 'Io' });
  }
  await assert.rejects(K.apriConPassphrase(cassaforte, 'cane mela treno ver'), /Chiave non aperta/);
  await assert.rejects(K.apriConRecupero(cassaforte, K.nuovaChiaveRecupero()), /Chiave non aperta/);
  await assert.rejects(K.creaCassaforte('corta'), /troppo debole/);
  await assert.rejects(K.apriConPassphrase({ ...cassaforte, iter: 10 }, 'x'), /non valida/);
});

test('cambiare passphrase e chiave di recupero non tocca i dati', async () => {
  const { chiaveAccount, cassaforte, recupero } = await K.creaCassaforte('cane mela treno blu', { iterazioni: IT });
  const prof = await K.nuovaChiave();
  const chiusa = await K.chiudiChiave(prof, chiaveAccount);
  const dati = await K.cifra(prof, { a: 1 });
  const c2 = await K.cambiaPassphrase(cassaforte, chiaveAccount, 'girasole verde quarantadue');
  await assert.rejects(K.apriConPassphrase(c2, 'cane mela treno blu'), /Chiave non aperta/);
  const k2 = await K.apriConPassphrase(c2, 'girasole verde quarantadue');
  assert.deepEqual(await K.decifra(await K.apriChiave(chiusa, k2), dati), { a: 1 });
  assert.ok(await K.apriConRecupero(c2, recupero));   // il recupero vecchio vale ancora
  const { cassaforte: c3, recupero: r3 } = await K.nuovoRecupero(c2, k2);
  await assert.rejects(K.apriConRecupero(c3, recupero), /Chiave non aperta/);
  assert.ok(await K.apriConRecupero(c3, r3));
});

test('chiave aperta non estraibile sul dispositivo', async () => {
  const acc = await K.nuovaChiave(), prof = await K.nuovaChiave();
  const k = await K.apriChiave(await K.chiudiChiave(prof, acc), acc, { estraibile: false });
  assert.equal(k.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('raw', k));
});

test('famiglia: la chiave del profilo arriva solo al familiare giusto', async () => {
  const acc = await K.nuovaChiave();
  const prof = await K.nuovaChiave();
  const dati = await K.cifra(prof, { nome: 'Nonna' });
  const fam = await K.nuovaCoppia(), estraneo = await K.nuovaCoppia();
  const pacco = await K.consegnaChiave(prof, fam.pubblica);
  assert.deepEqual(await K.decifra(await K.riceviChiave(pacco, fam.privata), dati), { nome: 'Nonna' });
  await assert.rejects(K.riceviChiave(pacco, estraneo.privata), /Chiave non aperta/);
  // la privata del familiare si salva chiusa con la sua chiave dell'account e si riapre su un altro dispositivo
  const priv2 = await K.apriPrivata(await K.chiudiPrivata(fam.privata, acc), acc);
  assert.deepEqual(await K.decifra(await K.riceviChiave(pacco, priv2), dati), { nome: 'Nonna' });
});

test('campi di un documento: scheletro in chiaro, il resto in cif', async () => {
  const k = await K.nuovaChiave();
  const med = { nome: 'Farmaco A', note: 'dopo cena', quantita: 20, scadenza: '2027-05' };
  const c = await K.cifraCampi(k, med, ['nome', 'note', 'principio']);
  assert.deepEqual(Object.keys(c).sort(), ['cif', 'quantita', 'scadenza']);
  assert.deepEqual(await K.decifraCampi(k, c), med);
  assert.deepEqual(await K.cifraCampi(k, { quantita: 1 }, ['nome']), { quantita: 1 });
  assert.deepEqual(await K.decifraCampi(k, { quantita: 1 }), { quantita: 1 });
  // un campo in chiaro scritto da altri non sovrascrive quello cifrato
  assert.equal((await K.decifraCampi(k, { ...c, nome: 'falso' })).nome, 'Farmaco A');
});

test('passphrase: gli spazi all\'inizio e alla fine non contano (LIM-058)', async () => {
  const K = await import('../cripto.js');
  const { cassaforte } = await K.creaCassaforte('  cavallo batteria graffetta corretta  ', { iterazioni: 100000 });
  assert.ok(await K.apriConPassphrase(cassaforte, 'cavallo batteria graffetta corretta'));
  assert.ok(await K.apriConPassphrase(cassaforte, '  cavallo batteria graffetta corretta  '));
  await assert.rejects(K.apriConPassphrase(cassaforte, 'cavallo batteria graffetta'));
});
