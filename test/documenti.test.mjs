// Prove delle funzioni dei documenti (ricette, referti...). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../documenti.js';

test('riconosce foto e PDF, rifiuta il resto', () => {
  assert.equal(D.tipoAllegato({ type: 'image/jpeg', name: 'a.jpg' }), 'img');
  assert.equal(D.tipoAllegato({ type: 'image/heic', name: 'IMG_1.HEIC' }), 'img');
  assert.equal(D.tipoAllegato({ type: 'application/pdf', name: 'referto.pdf' }), 'pdf');
  assert.equal(D.tipoAllegato({ type: '', name: 'Referto.PDF' }), 'pdf');
  assert.equal(D.tipoAllegato({ type: 'application/zip', name: 'x.zip' }), null);
  assert.equal(D.tipoAllegato({ type: 'text/html', name: 'x.html' }), null);
});

test('il percorso in Storage non contiene il nome del file e rifiuta caratteri strani', () => {
  const id = D.idCasuale();
  assert.match(id, /^[0-9a-f]{20}$/);
  assert.notEqual(id, D.idCasuale());
  assert.equal(D.percorsoAllegato('u1', 'p1', 'd1', id, 'pdf'), `users/u1/profili/p1/documenti/d1/${id}.pdf`);
  assert.equal(D.percorsoAllegato('u1', 'p1', 'd1', id, 'img'), `users/u1/profili/p1/documenti/d1/${id}.jpg`);
  assert.throws(() => D.percorsoAllegato('u1', '../p', 'd1', id, 'img'));
  assert.throws(() => D.percorsoAllegato('u1', 'p1', 'd/1', id, 'img'));
});

test('validità: ok, in scadenza entro 7 giorni, scaduto', () => {
  assert.equal(D.statoValidita('', '2026-12-11'), null);
  assert.equal(D.statoValidita('2027-01-30', '2026-12-11'), 'ok');
  assert.equal(D.statoValidita('2026-12-18', '2026-12-11'), 'warn');
  assert.equal(D.statoValidita('2026-12-11', '2026-12-11'), 'warn');
  assert.equal(D.statoValidita('2026-12-10', '2026-12-11'), 'exp');
  assert.equal(D.giorniA('2027-01-01', '2026-12-31'), 1);
  assert.equal(D.giorniA('2026-03-30', '2026-03-28'), 2); // cambio dell'ora legale
});

test('ordina dal più recente e raggruppa per anno', () => {
  const lista = [
    { id: 'a', data: '2025-05-01', createdAt: 1 },
    { id: 'b', data: '2026-12-01', createdAt: 1 },
    { id: 'c', data: '2026-12-01', createdAt: 5 },
    { id: 'd', data: '', createdAt: 9 },
  ];
  assert.deepEqual(D.ordinaDocumenti(lista).map(d => d.id), ['c', 'b', 'a', 'd']);
  const g = D.raggruppaPerAnno(lista);
  assert.deepEqual(g.map(([anno, v]) => [anno, v.map(d => d.id)]), [['2026', ['c', 'b']], ['2025', ['a']], ['Senza data', ['d']]]);
});

test('la ricerca guarda titolo, tipo, medico, note e farmaci collegati, senza accenti', () => {
  const d = { titolo: 'Esami del sangue', tipo: 'referto', medico: 'Dott.ssa Rossi', note: 'tiroide, TSH alto', medicinaliIds: ['m1'] };
  const nomi = { m1: 'Eutirox 50 mcg' };
  assert.ok(D.corrispondeDocumento(d, '', nomi));
  assert.ok(D.corrispondeDocumento(d, 'sangue rossi', nomi));
  assert.ok(D.corrispondeDocumento(d, 'eutirox', nomi));
  assert.ok(D.corrispondeDocumento(d, 'referto', nomi));
  assert.ok(D.corrispondeDocumento({ titolo: 'Visita cardiologica' }, 'cardiologìca'));
  assert.ok(!D.corrispondeDocumento(d, 'ricetta', nomi));
});

test('controlli prima del salvataggio', () => {
  const base = { tipo: 'ricetta', titolo: 'Ricetta Eutirox', data: '2026-12-01', allegati: [] };
  assert.equal(D.validaDocumento(base), null);
  assert.match(D.validaDocumento({ ...base, tipo: 'boh' }), /tipo/);
  assert.match(D.validaDocumento({ ...base, titolo: '  ' }), /titolo/);
  assert.match(D.validaDocumento({ ...base, data: '' }), /data/);
  assert.match(D.validaDocumento({ ...base, allegati: new Array(11).fill({}) }), /10 file/);
});

test('le foto si riducono a 2000 px sul lato lungo e non si ingrandiscono', () => {
  assert.deepEqual(D.dimensioniRidotte(4032, 3024), { w: 2000, h: 1500 });
  assert.deepEqual(D.dimensioniRidotte(3024, 4032), { w: 1500, h: 2000 });
  assert.deepEqual(D.dimensioniRidotte(800, 600), { w: 800, h: 600 });
  assert.equal(D.fmtDimensione(300 * 1024), '300 KB');
  assert.equal(D.fmtDimensione(2.5 * 1024 * 1024), '2,5 MB');
});

test('impegnativa (F-20): tipo solo per le persone, priorità, da prenotare e promemoria', () => {
  assert.ok(D.tipiDocPer(false).some(t => t.id === 'impegnativa'));
  assert.ok(!D.tipiDocPer(true).some(t => t.id === 'impegnativa'));
  assert.equal(D.nomeBreveTipo('impegnativa'), 'Impegnativa');
  assert.equal(D.prioritaDi('B').entro, 'entro 10 giorni');
  assert.equal(D.prioritaDi('X'), null);
  const base = { tipo: 'impegnativa', titolo: 'Visita cardiologica', data: '2026-12-20' };
  assert.equal(D.validaDocumento({ ...base, priorita: 'Z' }), 'La priorità non è valida');
  assert.equal(D.validaDocumento({ ...base, priorita: 'D' }), null);
  const oggi = '2026-12-27';
  assert.equal(D.daPrenotare(base, oggi), true);
  assert.equal(D.daPrenotare({ ...base, appuntamentoId: 'a1' }, oggi), false);
  assert.equal(D.daPrenotare({ ...base, validoFino: '2026-12-26' }, oggi), false);
  assert.equal(D.daPrenotare({ ...base, archiviato: true }, oggi), false);
  assert.equal(D.daPrenotare({ ...base, tipo: 'ricetta' }, oggi), false);
  // 7 giorni prima e il giorno prima, alle 10; solo le date future.
  const q = D.promemoriaImpegnativa({ ...base, validoFino: '2027-01-20' }, new Date(2026, 11, 27, 12));
  assert.deepEqual(q.map(x => [x.getMonth(), x.getDate(), x.getHours()]), [[0, 13, 10], [0, 19, 10]]);
  assert.equal(D.promemoriaImpegnativa({ ...base, validoFino: '2027-01-02' }, new Date(2026, 11, 27, 12)).length, 1);
  assert.deepEqual(D.promemoriaImpegnativa(base, new Date(2026, 11, 27)), []);
  assert.deepEqual(D.promemoriaImpegnativa({ ...base, validoFino: '2027-01-20', appuntamentoId: 'a1' }, new Date(2026, 11, 27)), []);
});

test('fattura (F-20b): importo e totale', () => {
  assert.equal(D.nomeBreveTipo('fattura'), 'Fattura');
  assert.equal(D.leggiImporto('120,00'), 120);
  assert.equal(D.leggiImporto('€ 1.234,50'), 1234.5);
  assert.equal(D.leggiImporto('45.5'), 45.5);
  assert.equal(D.leggiImporto('abc'), null);
  assert.equal(D.leggiImporto('12,345'), null);
  assert.equal(D.leggiImporto(''), null);
  assert.equal(D.fmtEuro(1234.5).replace(/\s/g, ' '), '€ 1.234,50');
  assert.equal(D.totaleFatture([{ tipo: 'fattura', importo: 80 }, { tipo: 'fattura', importo: 40.5 }, { tipo: 'fattura' }, { tipo: 'referto', importo: 9 }]), 120.5);
  const base = { tipo: 'fattura', titolo: 'Fattura visita', data: '2026-12-20' };
  assert.equal(D.validaDocumento({ ...base, importo: 120 }), null);
  assert.equal(D.validaDocumento({ ...base, importo: null }), null);
  assert.equal(D.validaDocumento({ ...base, importo: -1 }), 'L\'importo non è valido');
});
