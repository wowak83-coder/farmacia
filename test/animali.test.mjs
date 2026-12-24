import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../animali.js';
import { normalizzaRev, messaggio } from '../contatti.js';

test('microchip e peso', () => {
  assert.equal(A.normalizzaMicrochip('380 260 100 123 456'), '380260100123456');
  assert.equal(A.normalizzaMicrochip(''), '');
  assert.equal(A.normalizzaMicrochip('ABC'), null);
  assert.equal(A.pesoDa('4,35'), 4.35);
  assert.equal(A.pesoDa('350 g'), 0.35);
  assert.equal(A.pesoDa('12 kg'), 12);
  assert.equal(A.pesoDa('0'), null);
  assert.equal(A.pesoDa('dieci'), null);
});

test('pesi: uno al giorno, in ordine, ultimo con differenza', () => {
  let l = A.aggiungiPeso({}, '2026-12-01', 10);
  l = A.aggiungiPeso(l, '2026-11-01', 9.5);
  l = A.aggiungiPeso(l, '2026-12-01', 10.2);
  assert.deepEqual(l.pesi.map(p => p.data), ['2026-11-01', '2026-12-01']);
  assert.deepEqual(A.ultimoPeso(l), { data: '2026-12-01', kg: 10.2, diff: 0.7 });
  assert.equal(A.togliPeso(l, '2026-12-01').pesi.length, 1);
  assert.equal(A.ultimoPeso({}), null);
  const g = A.puntiGrafico(l.pesi, 300, 120, 10);
  assert.deepEqual([g[0].x, g[0].y, g[1].x, g[1].y], [10, 110, 290, 10]);
});

test('prossimi richiami dall\'agenda', () => {
  const r = A.prossimiRichiami([
    { tipo: 'vaccino', data: '2027-03-01' }, { tipo: 'vaccino', data: '2027-01-10' },
    { tipo: 'antiparassitario', data: '2026-12-01' }, { tipo: 'visita', data: '2027-01-01' },
  ], '2026-12-24');
  assert.equal(r.vaccino.data, '2027-01-10');
  assert.equal(r.antiparassitario, undefined);
});

test('ricetta veterinaria elettronica (REV)', () => {
  assert.deepEqual(normalizzaRev('1234 5678 9012 3456', '1234'), { numero: '1234567890123456', pin: '1234' });
  assert.equal(normalizzaRev('', ''), null);
  assert.equal(normalizzaRev('123', '1234'), false);
  assert.equal(normalizzaRev('1234567890123456', ''), false);
  const m = messaggio({ destinatario: 'farmacia', scopo: 'ricetta', farmaci: ['Interceptor'], rev: { numero: '1234567890123456', pin: '1234' }, paziente: 'Fido', animale: true });
  assert.match(m, /ricetta veterinaria elettronica per Interceptor per Fido: numero 1234567890123456, PIN 1234/);
});
