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

import { creaSveglie } from '../widget.js';
import { gruppiNotifiche } from '../calcoli.js';
test('sveglie (F-13): una per orario anche con i dettagli, solo future e segnabili, senza nomi', () => {
  const dosi = prossimeDosi(voci, adesso, { giorni: 2 });
  const gruppi = gruppiNotifiche(dosi, { anonime: false, proprietario: () => 'U' });   // con i dettagli: uno per farmaco
  const s = creaSveglie(gruppi, adesso, { u: 'U' });
  assert.equal(s.length, 3);                                    // 20:00 oggi, 8:00 e 20:00 domani
  assert.equal(s[0].quando, +new Date(2026, 11, 19, 20, 0));
  const d0 = JSON.parse(s[0].dati);
  assert.equal(d0.u, 'U');
  assert.deepEqual(d0.voci.map(v => v.c), ['a@20:00', 'b@20:00']);
  assert.equal(s.some(x => x.dati.includes('Farmaco')), false);
  // profilo condiviso "solo da vedere": niente sveglia
  const sola = gruppiNotifiche(prossimeDosi([{ terapia: t, profilo: { id: 'p', _ruolo: 'lettura' } }], adesso, { giorni: 1 }), { anonime: true });
  assert.equal(creaSveglie(sola, adesso).length, 0);
  // passate escluse, limite rispettato
  assert.equal(creaSveglie(gruppi, new Date(2026, 11, 19, 20, 0)).length, 2);
  assert.equal(creaSveglie(gruppi, adesso, { max: 1 }).length, 1);
});

test('dose rimandata: è la prossima nel widget e sul Watch', () => {
  const t2 = { ...t, prese: {} };
  const v2 = [{ terapia: t2, profilo: { id: 'p' } }];
  const ore8e05 = new Date(2026, 11, 19, 8, 5);
  const alle = new Date(2026, 11, 19, 8, 15).getTime();
  const rimandi = [{ quando: alle, voci: [{ o: 'U', p: 'p', t: 't', g: '2026-12-19', c: 'a@08:00' }] }];
  const w = creaDatiWidget(v2, prossimeDosi(v2, ore8e05, { giorni: 2 }), ore8e05, { rimandi });
  assert.equal(vistaWidget(w, ore8e05).prossima.ora, '08:15');
  assert.equal(vistaWidget(w, ore8e05).prossima.n, 1);
  const o = creaDatiOrologio(v2, ore8e05, { u: 'U', proprietario: () => 'U', rimandi });
  assert.equal(o.dosi[0].ora, '08:15');
  assert.equal(o.dosi[0].quando, alle);
  assert.deepEqual(o.dosi[0].voci[0].c, 'a@08:00');   // "Presa" segna ancora la dose delle 8
  assert.equal(o.dosi[1].ora, '20:00');
  // un rimando vecchio di oltre un'ora non conta più
  const tardi = new Date(2026, 11, 19, 10, 0);
  assert.equal(vistaWidget(creaDatiWidget(v2, prossimeDosi(v2, tardi, { giorni: 2 }), tardi, { rimandi }), tardi).prossima.ora, '20:00');
});
