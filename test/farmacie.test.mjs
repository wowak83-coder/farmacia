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

test('posizioni approssimative: segnate, senza distanza e dopo le altre (BUG-37)', async () => {
  const F = await import('../farmacie.js');
  const righe = [
    [1, 'A', 'Via Roma 1', '20100', 'MILANO', '', 45.46662, 9.19062, 0],
    [2, 'B', 'Via Verdi 2', '20100', 'MILANO', '', 45.46662, 9.19062, 0],
    [3, 'C', 'Corso Como 3', '20100', 'MILANO', '', 45.48, 9.19, 0],
    [4, 'D', 'Via Roma 1', '20100', 'MILANO', '', 45.47, 9.2, 0],
    [5, 'E', 'Via Roma 1', '20100', 'MILANO', '', 45.47, 9.2, 0]
  ];
  assert.equal(F.segnaApprossimate(righe), 2);
  const f = righe.map(r => F.daRiga(r, 'MI'));
  assert.deepEqual(f.map(x => x.approssimata), [true, true, false, false, false]);
  const v = F.piuVicine(f, 45.4642, 9.19, 10);
  assert.deepEqual(v.map(x => x.codice).slice(-2).sort(), [1, 2]);
  assert.ok(v.slice(-2).every(x => x.km === null));
  assert.ok(v.slice(0, 3).every(x => x.km > 0));
  assert.match(F.linkIndicazioni(f[0]), /Via%20Roma/);
});

test('ricerca per nome della farmacia', async () => {
  const F = await import('../farmacie.js');
  const f = [
    [1, 'FARMACIA CENTRALE SNC', 'Piazza Duomo 1', '20100', 'MILANO', '', 45.4642, 9.19, 0],
    [2, 'FARMACIA DEL CENTRO', 'Via Roma 2', '00100', 'ROMA', '', 41.9, 12.49, 0],
    [3, 'ROSSI MARIO', 'Via Centrale 5', '20100', 'MILANO', '', 45.48, 9.2, 0],
    [4, 'FARMACIA CENTRALE', 'Via Po 1', '10100', 'TORINO', '', 45.07, 7.68, 0]
  ].map(r => F.daRiga(r));
  assert.deepEqual(F.cercaPerNome(f, 'centrale').map(x => x.codice).slice(0, 2).sort(), [1, 4]);
  assert.deepEqual(F.cercaPerNome(f, 'centrale').map(x => x.codice)[2], 3);
  assert.deepEqual(F.cercaPerNome(f, 'centrale milano').map(x => x.codice), [1, 3]);
  const v = F.cercaPerNome(f, 'centrale', { pos: { lat: 45.07, lon: 7.68 } });
  assert.equal(v[0].codice, 4);
  assert.ok(v[0].km < 1);
  assert.deepEqual(F.cercaPerNome(f, ''), []);
});

test('dove cercare le farmacie di turno (F-23)', () => {
  const idx = { p: [['BG', 'BERGAMO', 'LOMBARDIA'], ['RM', 'ROMA', 'LAZIO']] };
  assert.equal(F.regioneDi(idx, 'BG'), 'LOMBARDIA');
  const bg = F.doveCercareTurni({ comune: 'BERGAMO', sigla: 'BG', regione: F.regioneDi(idx, 'BG') });
  assert.deepEqual(bg.map(x => x.id), ['lombardia', 'google']);
  assert.equal(bg[0].url, 'https://www.farmacia-aperta.eu/');
  assert.equal(bg[1].url, 'https://www.google.com/search?q=farmacie%20di%20turno%20Bergamo%20BG');
  const rm = F.doveCercareTurni({ comune: 'ROMA', sigla: 'RM', regione: 'LAZIO' });
  assert.deepEqual(rm.map(x => x.id), ['google']);
  assert.match(rm[0].nome, /Roma/);
  assert.equal(F.doveCercareTurni().length, 1);
});

test('parafarmacie (tipo 4): nome, filtro, codici distinti dalle farmacie', () => {
  const para = roma.filter(F.isParafarmacia);
  assert.ok(para.length > 200, 'parafarmacie a Roma: ' + para.length);
  assert.ok(para.every(f => f.codice > 1000000));
  assert.ok(roma.filter(f => !F.isParafarmacia(f)).every(f => f.codice < 1000000));
  assert.equal(F.filtraTipo(roma, false).length, roma.length - para.length);
  assert.equal(F.filtraTipo(roma, true).length, roma.length);
  assert.equal(F.nomeFarmacia({ nomeRaw: 'Eurosan', tipo: 4 }), 'Parafarmacia Eurosan');
  assert.equal(F.nomeFarmacia({ nomeRaw: 'Parafarmacia Fasani', tipo: 4 }), 'Parafarmacia Fasani');
});

test('farmacie partner (F-25): solo vicine, al massimo 2, mai inventate', () => {
  assert.deepEqual([...F.codiciPartner({ partner: [{ codice: 5 }, { codice: '7' }, { codice: 'x' }, {}, { codice: -1 }] })], [5, 7]);
  assert.equal(F.codiciPartner(null).size, 0);
  assert.equal(F.codiciPartner({ partner: 'no' }).size, 0);
  const lista = [{ codice: 1, km: 0.3 }, { codice: 2, km: 1.2 }, { codice: 3, km: 4.9 }, { codice: 4, km: 2 }, { codice: 5, km: 7 }, { codice: 6, km: null }];
  const codici = new Set([3, 4, 5, 6, 99]);
  assert.deepEqual(F.partnerVicine(lista, codici).map(f => f.codice), [4, 3]);
  assert.deepEqual(F.partnerVicine(lista, new Set([5])), [], 'oltre 5 km non compare');
  assert.deepEqual(F.partnerVicine(lista, new Set([6])), [], 'senza distanza no, se non è un comune scelto');
  assert.deepEqual(F.partnerVicine(lista, new Set([6]), { senzaDistanza: true }).map(f => f.codice), [6]);
  assert.deepEqual(F.partnerVicine(lista, new Set()), []);
  assert.deepEqual(F.partnerVicine([], codici), []);
});

test('partner-farmacie.json: valido e con codici esistenti', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dati = JSON.parse(readFileSync(new URL('../partner-farmacie.json', import.meta.url)));
  assert.ok(Array.isArray(dati.partner));
  const codici = F.codiciPartner(dati);
  assert.equal(codici.size, dati.partner.length, 'ogni voce ha un codice numerico');
  if (!codici.size) return;
  const dir = new URL('../farmacie/', import.meta.url);
  const tutti = new Set();
  for (const f of readdirSync(dir).filter(f => /^[A-Z]{2}\.json$/.test(f))) for (const r of JSON.parse(readFileSync(new URL(f, dir)))) tutti.add(r[0]);
  for (const c of codici) assert.ok(tutti.has(c), `codice ${c} non trovato tra le farmacie`);
});
