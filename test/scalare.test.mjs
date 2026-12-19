import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faseIl, medIl, fineFasi, dosiDelGiorno, prossimeDosi, consumoGiornaliero, unitaConsumateFinora, differenzaGiorni } from '../calcoli.js';

const m = { medId: 'c', alarms: ['08:00', '20:00'], posDosi: 2, posQxDose: 2,
  fasi: [{ giorni: 3, q: 2, orari: ['08:00', '20:00'] }, { giorni: 2, q: 1, orari: ['08:00'] }] };
const t = { id: 't', nome: 'Cortisone', attiva: true, cronica: false, inizio: '2026-12-10', fine: '2026-12-14', medicinali: [m] };

test('differenzaGiorni', () => {
  assert.equal(differenzaGiorni('2026-12-30', '2027-01-02'), 3);
  assert.equal(differenzaGiorni('2026-03-28', '2026-03-30'), 2); // cambio d'ora
});

test('faseIl e medIl', () => {
  assert.equal(faseIl(t, m, '2026-12-09').indice, -1);
  assert.deepEqual([faseIl(t, m, '2026-12-12').indice, faseIl(t, m, '2026-12-12').giorno], [0, 3]);
  assert.equal(faseIl(t, m, '2026-12-13').indice, 1);
  assert.equal(faseIl(t, m, '2026-12-15').fase, null);
  assert.deepEqual(medIl(t, m, '2026-12-13').alarms, ['08:00']);
  assert.equal(medIl(t, m, '2026-12-13').posQxDose, 1);
  assert.deepEqual(medIl(t, m, '2026-12-20').alarms, []);
  assert.equal(medIl(t, { medId: 'x', alarms: ['09:00'] }, '2026-12-13').alarms[0], '09:00');
  // orari tolti dal farmaco non valgono più nella fase
  assert.deepEqual(medIl(t, { ...m, alarms: ['20:00'] }, '2026-12-10').alarms, ['20:00']);
  assert.equal(fineFasi('2026-12-10', m), '2026-12-14');
});

test('dosi del giorno e prossime dosi seguono le fasi', () => {
  assert.equal(dosiDelGiorno([t], [], '2026-12-11').length, 2);
  const d = dosiDelGiorno([t], [], '2026-12-14');
  assert.equal(d.length, 1);
  assert.equal(d[0].m.posQxDose, 1);
  const p = prossimeDosi([{ terapia: { ...t, fine: null, cronica: true }, profilo: {} }], new Date(2026, 11, 12, 9, 0), { giorni: 10 });
  assert.deepEqual(p.map(x => `${x.giorno} ${x.ora}`), ['2026-12-12 20:00', '2026-12-13 08:00', '2026-12-14 08:00']);
});

test('scorte con le fasi', () => {
  assert.equal(consumoGiornaliero('c', [t], new Date(2026, 11, 11, 12)), 4);
  assert.equal(consumoGiornaliero('c', [t], new Date(2026, 11, 14, 12)), 1);
  // fino a ieri (13/12): 3 giorni x 4 + 1 giorno x 1 = 13
  assert.equal(unitaConsumateFinora({ id: 'c', quantita: 30 }, [t], new Date(2026, 11, 14, 12)), 13);
});
