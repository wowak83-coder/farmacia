// Prove di "Farmacie vicine" sui dati del Ministero della Salute. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../farmacie.js';

const indice = JSON.parse(readFileSync(new URL('../farmacie/indice.json', import.meta.url)));
const roma = JSON.parse(readFileSync(new URL('../farmacie/RM.json', import.meta.url))).map(r => F.daRiga(r, 'RM'));

test('distanze', () => {
  assert.ok(Math.abs(F.distanzaKm(41.9028, 12.4964, 45.4642, 9.19) - 477) < 5);   // Roma-Milano
  assert.equal(F.testoDistanza(0.234), '230 m');
  assert.equal(F.testoDistanza(0.001), '10 m');
  assert.equal(F.testoDistanza(3.456), '3,5 km');
});

test('i file del Ministero ci sono e sono sensati', () => {
  assert.ok(indice.p.length >= 100);
  assert.ok(indice.p.reduce((n, p) => n + p[7], 0) > 18000);
  assert.ok(roma.length > 1000);
  assert.ok(roma.filter(f => f.lat).length / roma.length > 0.8);
});

test('province da caricare e farmacie più vicine', () => {
  assert.deepEqual(F.provinceVicine(indice, 41.9028, 12.4964), ['RM']);
  assert.ok(F.provinceVicine(indice, 45.4642, 9.19).includes('MI'));
  assert.deepEqual(F.provinceVicine(indice, 48.85, 2.35), []);   // Parigi
  const v = F.piuVicine(roma, 41.9028, 12.4964, 5);
  assert.equal(v.length, 5);
  assert.ok(v[0].km <= v[4].km && v[4].km < 2);
});

test('ricerca per comune e CAP', () => {
  assert.deepEqual(F.cercaComuni(indice, '00041'), [{ cap: '00041', sigla: 'RM' }]);
  assert.ok(F.cercaComuni(indice, 'albano').some(c => c.comune === 'ALBANO LAZIALE' && c.sigla === 'RM'));
  assert.deepEqual(F.cercaComuni(indice, 'a'), []);
  assert.ok(F.nelComune(roma, { comune: 'Albano Laziale' }).length >= 3);
  assert.ok(F.nelComune(roma, { cap: '00041' }).every(f => f.cap === '00041'));
});

test('nomi e indirizzi leggibili', () => {
  assert.equal(F.nomeFarmacia({ nomeRaw: 'ROSSI MARIO' }), 'Farmacia Rossi Mario');
  assert.equal(F.nomeFarmacia({ nomeRaw: 'FARMACIA CANCELLIERA S.A.S. DEI DOTTORI PIERLUIGI E LAURA' }), 'Farmacia Cancelliera');
  assert.equal(F.nomeFarmacia({ nomeRaw: 'EUROPA DI TIMPANO UGO & C. SNC' }), 'Farmacia Europa di Timpano Ugo');
  assert.equal(F.nomeFarmacia({ nomeRaw: 'DISPENSARIO LIDO DEI PINI', tipo: 1 }), 'Dispensario Lido dei Pini');
  assert.equal(F.nomeFarmacia({ nomeRaw: 'LIDO', tipo: 1 }), 'Dispensario Lido');
  assert.equal(F.titolo("SANT'ANGELO DEI LOMBARDI"), "Sant'Angelo dei Lombardi");
  assert.equal(F.indirizzoCompleto({ indirizzo: 'Via Roma, 1', cap: '00041', comune: 'ALBANO LAZIALE', frazione: 'PAVONA', sigla: 'RM' }),
    'Via Roma, 1, Pavona, 00041 Albano Laziale (RM)');
});

test('link per mappe e ricerche', () => {
  const f = { nomeRaw: 'ROSSI', indirizzo: 'Via Roma 1', comune: 'ROMA', lat: 41.9, lon: 12.5 };
  assert.equal(F.linkIndicazioni(f), 'https://www.google.com/maps/dir/?api=1&destination=41.9%2C12.5');
  assert.match(F.linkIndicazioni(f, true), /^https:\/\/maps\.apple\.com\/\?daddr=41\.9%2C12\.5&q=Farmacia%20Rossi$/);
  assert.match(F.linkIndicazioni({ ...f, lat: 0, lon: 0 }), /destination=Via%20Roma%201%2C%20Roma$/);
  assert.match(F.linkCercaTurno('SAN DONATO MILANESE'), /farmacie%20di%20turno%20San%20Donato%20Milanese$/);
  const c = F.comeContatto({ ...f, codice: 7, cap: '00100', sigla: 'RM' });
  assert.deepEqual(c, { nome: 'Farmacia Rossi', indirizzo: 'Via Roma 1, 00100 Roma (RM)', codice: 7, lat: 41.9, lon: 12.5 });
});
