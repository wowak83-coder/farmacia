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

import { creaDatiOrologio } from '../widget.js';
test('dati per Apple Watch: dosi delle ultime ore non segnate, voci per "Presa", anonimi', () => {
  const t2 = { ...t, prese: {} };
  const v2 = [{ terapia: t2, profilo: { id: 'p' } }];
  const ore9 = new Date(2026, 11, 19, 9, 30);
  const d = creaDatiOrologio(v2, ore9, { u: 'U', proprietario: () => 'U' });
  assert.equal(d.dosi[0].ora, '08:00');            // un'ora e mezza fa, non segnata: resta
  assert.equal(d.dosi[0].segnabile, true);
  assert.deepEqual(d.dosi[0].voci, [{ o: 'U', p: 'p', t: 't', g: '2026-12-19', c: 'a@08:00' }]);
  assert.equal(d.dosi[1].ora, '20:00');
  assert.equal(d.dosi[1].n, 2);                     // due farmaci alla stessa ora: un gruppo
  assert.deepEqual(d.conto, { previste: 3, prese: 0 });
  assert.equal(JSON.stringify(d).includes('Farmaco'), false);
  const det = creaDatiOrologio(v2, ore9, { dettagli: true, u: 'U', proprietario: () => 'U' });
  assert.deepEqual(det.dosi[1].nomi, ['Farmaco A', 'Farmaco B']);
  // dopo 3 ore la dose delle 8 non c'è più
  assert.equal(creaDatiOrologio(v2, new Date(2026, 11, 19, 11, 30)).dosi[0].ora, '20:00');
  // la dose già segnata non compare
  assert.equal(creaDatiOrologio(voci, ore9).dosi[0].ora, '20:00');
});
