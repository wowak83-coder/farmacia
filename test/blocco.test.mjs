// Prove del blocco con Face ID / Touch ID. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../blocco.js';

test('blocca solo se attivo e dopo l\'attesa scelta', () => {
  const adesso = 1_000_000;
  assert.equal(B.deveBloccare({ attivo: false, nascostaDa: 0, adesso, attesaS: 0 }), false);
  assert.equal(B.deveBloccare({ attivo: true, nascostaDa: adesso - 30_000, adesso, attesaS: 60 }), false);
  assert.equal(B.deveBloccare({ attivo: true, nascostaDa: adesso - 60_000, adesso, attesaS: 60 }), true);
  assert.equal(B.deveBloccare({ attivo: true, nascostaDa: adesso - 1, adesso, attesaS: 0 }), true);
});

test('nel dubbio blocca (ora sconosciuta o orologio all\'indietro)', () => {
  assert.equal(B.deveBloccare({ attivo: true, nascostaDa: null, adesso: 5, attesaS: 300 }), true);
  assert.equal(B.deveBloccare({ attivo: true, nascostaDa: 10_000, adesso: 5_000, attesaS: 300 }), true);
});

test('attesa: valori ammessi, altrimenti 1 minuto', () => {
  assert.equal(B.leggiAttesa('0'), 0);
  assert.equal(B.leggiAttesa('300'), 300);
  assert.equal(B.leggiAttesa(null), 60);
  assert.equal(B.leggiAttesa(''), 60);
  assert.equal(B.leggiAttesa('42'), 60);
});

test('nome del tipo di sblocco e annullamento', () => {
  assert.equal(B.nomeSblocco(2), 'Face ID');
  assert.equal(B.nomeSblocco(1), 'Touch ID');
  assert.equal(B.nomeSblocco(7), 'codice del telefono');
  // Android
  assert.equal(B.nomeSblocco(3), 'impronta');
  assert.equal(B.nomeSblocco(4), 'riconoscimento del volto');
  assert.equal(B.nomeSblocco(6), 'impronta o volto');
  assert.equal(B.nomeSblocco(0), 'codice del telefono');
  assert.equal(B.eAnnullato({ code: '16' }), true);
  assert.equal(B.eAnnullato({ code: '10', message: 'Biometric authentication failed' }), false);
});

test('blocco sul sito: base64url, flag UV, annullamento', () => {
  const b = new Uint8Array([0, 251, 255, 3, 62, 63]);
  assert.deepEqual([...B.daBase64(B.inBase64(b))], [...b]);
  assert.ok(!B.inBase64(b).includes('=') && !/[+/]/.test(B.inBase64(b)));
  const dati = new Uint8Array(37); assert.equal(B.verificatoDaiDati(dati), false);
  dati[32] = 0x05; assert.equal(B.verificatoDaiDati(dati), true);
  assert.equal(B.verificatoDaiDati(new Uint8Array(10)), false);
  assert.equal(B.eAnnullatoWeb({ name: 'NotAllowedError' }), true);
  assert.equal(B.eAnnullatoWeb(new Error('x')), false);
});

test('blocco sul sito: disponibile solo con un autenticatore del dispositivo', async () => {
  assert.equal(await B.webDisponibile({}), false);
  const w = ok => ({ navigator: { credentials: {} }, PublicKeyCredential: { isUserVerifyingPlatformAuthenticatorAvailable: async () => ok } });
  assert.equal(await B.webDisponibile(w(true)), true);
  assert.equal(await B.webDisponibile(w(false)), false);
});

test('blocco sul sito: crea e verifica chiedono la verifica della persona', async () => {
  let opzC, opzG;
  const dati = new Uint8Array(37); dati[32] = 0x05;
  const w = { crypto: globalThis.crypto, navigator: { credentials: {
    create: async o => { opzC = o.publicKey; return { rawId: new Uint8Array([1, 2, 3]).buffer }; },
    get: async o => { opzG = o.publicKey; return { response: { authenticatorData: dati.buffer } }; },
  } } };
  const id = await B.webCrea(w);
  assert.equal(opzC.authenticatorSelection.userVerification, 'required');
  assert.equal(opzC.authenticatorSelection.authenticatorAttachment, 'platform');
  assert.equal(await B.webVerifica(id, w), true);
  assert.deepEqual([...opzG.allowCredentials[0].id], [1, 2, 3]);
  assert.equal(opzG.userVerification, 'required');
  dati[32] = 0x01;
  await assert.rejects(B.webVerifica(id, w));
});
