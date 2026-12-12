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
