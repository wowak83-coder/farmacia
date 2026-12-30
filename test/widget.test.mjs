import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaDatiWidget, vistaWidget, vociPerProfilo } from '../widget.js';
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
  // alle 21 la dose delle 20 non è segnata: resta "da prendere" per 3 ore, poi si passa a domani
  v = vistaWidget(d, new Date(2026, 11, 19, 21, 0));
  assert.equal(v.prossima.ora, '20:00'); assert.equal(v.daPrendere, true);
  v = vistaWidget(d, new Date(2026, 11, 19, 23, 30));
  assert.equal(v.prossima.ora, '08:00'); assert.equal(v.domani, true); assert.equal(v.daPrendere, false);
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
  const w = creaDatiWidget(v2, prossimeDosi(v2, ore8e05, { giorni: 2 }), ore8e05, { rimandi, proprietario: () => 'U' });
  assert.equal(vistaWidget(w, ore8e05).prossima.ora, '08:15');
  assert.equal(w.orari.some(o => o.ora === '08:00' && o.giorno === '2026-12-19'), false);   // la dose delle 8 non compare due volte
  assert.equal(vistaWidget(w, ore8e05).prossima.n, 1);
  const o = creaDatiOrologio(v2, ore8e05, { u: 'U', proprietario: () => 'U', rimandi });
  assert.equal(o.dosi[0].ora, '08:15');
  assert.equal(o.dosi[0].quando, alle);
  assert.deepEqual(o.dosi[0].voci[0].c, 'a@08:00');   // "Presa" segna ancora la dose delle 8
  assert.equal(o.dosi[1].ora, '20:00');
  // un rimando vecchio di oltre un'ora non conta più: resta la dose delle 8 da prendere, fino alle 11
  const tardi = new Date(2026, 11, 19, 10, 0);
  const vt = vistaWidget(creaDatiWidget(v2, prossimeDosi(v2, tardi, { giorni: 2 }), tardi, { rimandi, proprietario: () => 'U' }), tardi);
  assert.equal(vt.prossima.ora, '08:00'); assert.equal(vt.daPrendere, true);
  const piuTardi = new Date(2026, 11, 19, 11, 30);
  assert.equal(vistaWidget(creaDatiWidget(v2, prossimeDosi(v2, piuTardi, { giorni: 2 }), piuTardi, { rimandi }), piuTardi).prossima.ora, '20:00');
});

// Prova di Fabrizio del 30/12 su 1.0.7: dose delle 16:11 rimandata, dose delle 16:12 segnata.
// Prima widget e complicazione passavano a domani mattina; l'app del Watch mostrava ancora la 16:11.
test('dose rimandata e passata, segnata quella dopo: widget e Watch mostrano ancora quella da prendere', () => {
  const g = '2026-12-30';
  const tr = { id: 't', nome: 'T', attiva: true, cronica: true, inizio: '2026-12-01',
    medicinali: [{ medId: 'a', alarms: ['16:11', '08:00'], posDosi: 2, posQxDose: 1 }, { medId: 'b', alarms: ['16:12'], posDosi: 1, posQxDose: 1 }],
    prese: { [g]: ['a@08:00', 'b@16:12'] } };
  const vv = [{ terapia: tr, profilo: { id: 'p' } }];
  const adesso = new Date(2026, 11, 30, 16, 25);
  const voce = { o: 'U', p: 'p', t: 't', g, c: 'a@16:11' };
  const proprietario = () => 'U';
  // Rimanda dall'app ("Non ancora" o notifica): conta l'orario del rimando, 16:21
  const rimandi = [{ quando: new Date(2026, 11, 30, 16, 21).getTime(), voci: [voce] }];
  let v = vistaWidget(creaDatiWidget(vv, prossimeDosi(vv, adesso, { giorni: 2 }), adesso, { rimandi, proprietario }), adesso);
  assert.equal(v.prossima.ora, '16:21'); assert.equal(v.daPrendere, true); assert.equal(v.prossima.n, 1);
  let o = creaDatiOrologio(vv, adesso, { u: 'U', proprietario, rimandi });
  assert.equal(o.dosi[0].ora, '16:21'); assert.equal(o.dosi[0].voci[0].c, 'a@16:11');
  // Rimanda di iOS dalla sveglia a telefono bloccato (l'app non lo vede): resta la 16:11 da prendere
  v = vistaWidget(creaDatiWidget(vv, prossimeDosi(vv, adesso, { giorni: 2 }), adesso, { proprietario }), adesso);
  assert.equal(v.prossima.ora, '16:11'); assert.equal(v.daPrendere, true);
  o = creaDatiOrologio(vv, adesso, { u: 'U', proprietario });
  assert.equal(o.dosi[0].ora, '16:11');
  // segnata anche la 16:11: si passa a domani mattina
  const fatto = { ...tr, prese: { [g]: ['a@08:00', 'b@16:12', 'a@16:11'] } };
  const vf = [{ terapia: fatto, profilo: { id: 'p' } }];
  v = vistaWidget(creaDatiWidget(vf, prossimeDosi(vf, adesso, { giorni: 2 }), adesso, { proprietario }), adesso);
  assert.equal(v.prossima.ora, '08:00'); assert.equal(v.domani, true); assert.equal(v.daPrendere, false);
});

test('sveglia: dosi della stessa ora divise per profilo', () => {
  const v = [
    { o: 'u', p: 'luca', t: 't1', c: 'tachi@08:00' }, { o: 'u', p: 'sara', t: 't2', c: 'tachi@08:00' },
    { o: 'u', p: 'luca', t: 't3', c: 'vit@08:00' }, null,
  ];
  const g = vociPerProfilo(v);
  assert.deepEqual(g.map(x => x.p), ['luca', 'sara']);
  assert.equal(g[0].voci.length, 2);
  assert.deepEqual(vociPerProfilo(undefined), []);
});
