// Prove della logica di Firebase App Check. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../appcheck.js';

test('iPhone: sempre App Attest, anche senza chiave del sito', () => {
  assert.equal(A.modoAppCheck({ piattaforma: 'ios', chiaveSito: '' }), 'ios');
});

test('Android resta spento finché non è su Google Play', () => {
  assert.equal(A.modoAppCheck({ piattaforma: 'android', chiaveSito: 'k' }), null);
});

test('sito: solo con la chiave reCAPTCHA e fuori dalle prove in locale', () => {
  assert.equal(A.modoAppCheck({ piattaforma: 'web', host: 'www.cerottino.it', chiaveSito: '' }), null);
  assert.equal(A.modoAppCheck({ piattaforma: 'web', host: 'www.cerottino.it', chiaveSito: 'k' }), 'sito');
  assert.equal(A.modoAppCheck({ piattaforma: 'web', host: 'localhost', chiaveSito: 'k' }), null);
  assert.equal(A.modoAppCheck({ piattaforma: 'web', host: '127.0.0.1', chiaveSito: 'k' }), null);
});

test('mai con il progetto finto degli emulatori', () => {
  assert.equal(A.modoAppCheck({ piattaforma: 'ios', progetto: 'demo-cerottino' }), null);
  assert.equal(A.modoAppCheck({ piattaforma: 'web', host: 'x.it', chiaveSito: 'k', progetto: 'demo-cerottino' }), null);
});

test('gettone nativo: accettato solo se completo', () => {
  assert.deepEqual(A.gettoneValido({ token: 'abc', expireTimeMillis: 1700000000000 }), { token: 'abc', expireTimeMillis: 1700000000000 });
  assert.throws(() => A.gettoneValido(null));
  assert.throws(() => A.gettoneValido({ token: '', expireTimeMillis: 1 }));
  assert.throws(() => A.gettoneValido({ token: 'abc' }));
  assert.throws(() => A.gettoneValido({ token: 'abc', expireTimeMillis: 'domani' }));
});

test('limite di tempo: passa il risultato o si arrende', async () => {
  assert.equal(await A.conLimite(Promise.resolve(7), 50), 7);
  await assert.rejects(A.conLimite(new Promise(() => {}), 20), /tempo scaduto/);
  await assert.rejects(A.conLimite(Promise.reject(new Error('no')), 50), /no/);
});
