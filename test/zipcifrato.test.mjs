import test from 'node:test';
import assert from 'node:assert/strict';
import { cifraVoce, decifraVoce, usaAesJs } from '../zipcifrato.js';
import * as aesJs from '../lib/aesjs/aes.js';
const { aesBlocco } = aesJs;
import { creaZip, creaZipProtetto, leggiZip, NOME_INTERNO } from '../esporta.js';

test('AES-256: vettore FIPS-197', () => {
  const k = Uint8Array.from({ length: 32 }, (_, i) => i), p = Uint8Array.from({ length: 16 }, (_, i) => i * 17);
  assert.equal(Buffer.from(aesBlocco(k, p)).toString('hex'), '8ea2b7ca516745bfeafc49904b496089');
});

test('voce AE-2: andata e ritorno, password sbagliata, file alterato', async () => {
  const dati = Uint8Array.from({ length: 1000 }, (_, i) => i % 7);
  const v = await cifraVoce(dati, 'password-lunga');
  assert.equal(v.length, dati.length + 28);
  assert.deepEqual(await decifraVoce(v, 'password-lunga'), dati);
  await assert.rejects(decifraVoce(v, 'altra'), e => e.code === 'password');
  v[30] ^= 1;
  await assert.rejects(decifraVoce(v, 'password-lunga'), e => e.code === 'danneggiato');
});

test('ZIP protetto: nomi nascosti, si legge solo con la password', async () => {
  const file = [{ nome: 'Mamma/farmaci.csv', dati: 'Tachipirina;1' }, { nome: 'cerottino-dati.json', dati: '{}' }];
  const z = await creaZipProtetto(file, 'segreta123');
  const testo = new TextDecoder('latin1').decode(z);
  assert.ok(!testo.includes('Mamma') && !testo.includes('Tachipirina'));
  assert.ok(testo.includes(NOME_INTERNO));
  await assert.rejects(leggiZip(z), e => e.code === 'password-richiesta');
  await assert.rejects(leggiZip(z, 'no'), e => e.code === 'password');
  const m = await leggiZip(z, 'segreta123');
  assert.deepEqual([...m.keys()], ['Mamma/farmaci.csv', 'cerottino-dati.json']);
  assert.equal(new TextDecoder().decode(m.get('Mamma/farmaci.csv')), 'Tachipirina;1');
  // Lo ZIP normale non cambia.
  assert.equal((await leggiZip(creaZip(file))).size, 2);
});

test('WebCrypto (app) e AES in JS (sito) danno lo stesso risultato', async () => {
  const dati = Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256);
  usaAesJs(null);
  const conWebCrypto = await cifraVoce(dati, 'pw-di-prova');
  usaAesJs(aesJs);
  assert.deepEqual(await decifraVoce(conWebCrypto, 'pw-di-prova'), dati);
  const conJs = await cifraVoce(dati, 'pw-di-prova');
  usaAesJs(null);
  assert.deepEqual(await decifraVoce(conJs, 'pw-di-prova'), dati);
});
