import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaDatiWidget, vistaWidget } from '../widget.js';
import { prossimeDosi } from '../calcoli.js';

const t = { id: 't', nome: 'T', attiva: true, cronica: true, inizio: '2026-12-01',
  medicinali: [{ medId: 'a', nome: 'Farmaco A', alarms: ['08:00', '20:00'], posDosi: 2, posQxDose: 1 },
               { medId: 'b', nome: 'Farmaco B', alarms: ['20:00'], posDosi: 1, posQxDose: 1 }],
  prese: { '2026-12-19': ['a@08:00'] } };
const voci = [{ terapia: t, profilo: { id: 'p' } }];
const adesso = new Date(2026, 11, 19, 12, 0);

test('dati del widget: conto di oggi e orari raggruppati, anonimi', () => {
  const d = creaDatiWidget(voci, prossimeDosi(voci, adesso, { giorni: 2 }), adesso);
  assert.deepEqual(d.giorni['2026-12-19'], { previste: 3, prese: 1 });
  assert.deepEqual(d.giorni['2026-12-20'], { previste: 3, prese: 0 });
  assert.equal(d.orari[0].ora, '20:00');
  assert.equal(d.orari[0].n, 2);
  assert.equal(d.orari[0].nomi, undefined);
  assert.equal(JSON.stringify(d).includes('Farmaco'), false);
});

test('con i dettagli ci sono i nomi', () => {
  const d = creaDatiWidget(voci, prossimeDosi(voci, adesso, { giorni: 2 }), adesso, { dettagli: true });
  assert.deepEqual(d.orari[0].nomi, ['Farmaco A', 'Farmaco B']);
});

test('vista: prossima dose che avanza col tempo', () => {
  const d = creaDatiWidget(voci, prossimeDosi(voci, adesso, { giorni: 2 }), adesso);
  let v = vistaWidget(d, adesso);
  assert.equal(v.prossima.ora, '20:00'); assert.equal(v.domani, false);
  v = vistaWidget(d, new Date(2026, 11, 19, 21, 0));
  assert.equal(v.prossima.ora, '08:00'); assert.equal(v.domani, true);
  assert.equal(vistaWidget(null).stato, 'vuoto');
  assert.equal(vistaWidget(creaDatiWidget([], [], adesso), adesso).stato, 'nessuna');
});
