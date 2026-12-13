// Prove dell'archivio (terapie concluse, documenti passati), della ricerca nelle terapie
// e della guida iniziale. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../archivio.js';
import * as C from '../calcoli.js';
import { corrispondeDocumento } from '../documenti.js';

const OGGI = '2026-12-12';
const adesso = new Date(2026, 11, 12, 23, 0);   // sera tardi: le dosi di oggi sono tutte passate

const med = { id: 'm1', nome: 'Amoxicillina 1g', principio: 'AMOXICILLINA' };
const base = { nome: 'Antibiotico', attiva: true, cronica: false, createdAt: new Date(2026, 0, 1).getTime(),
  medicinali: [{ medId: 'm1', nome: 'Amoxicillina 1g', posDosi: 2, posQxDose: 1, posIstr: 'a stomaco pieno', alarms: ['08:00', '20:00'] }] };

test('una terapia finita per data va nell\'archivio, una continuativa no', () => {
  const finita = { ...base, inizio: '2026-12-01', fine: '2026-12-07' };
  const inCorso = { ...base, inizio: '2026-12-01', fine: '2026-12-20' };
  const cronica = { ...base, cronica: true, inizio: '2026-01-01', fine: '2026-02-01' };
  assert.equal(A.terapiaInArchivio(finita, OGGI), true);
  assert.equal(A.motivoArchivio(finita, OGGI), 'terminata');
  assert.equal(A.terapiaInArchivio(inCorso, OGGI), false);
  assert.equal(A.terapiaInArchivio(cronica, OGGI), false);
  // L'ultimo giorno della terapia è ancora "in corso".
  assert.equal(A.terapiaInArchivio({ ...base, inizio: '2026-12-01', fine: OGGI }, OGGI), false);
});

test('una terapia archiviata a mano finisce il giorno prima dell\'archiviazione', () => {
  const t = { ...base, cronica: true, inizio: '2026-11-01', archiviata: '2026-12-05', attiva: false };
  assert.equal(A.motivoArchivio(t, OGGI), 'archiviata');
  assert.equal(A.fineEffettiva(t), '2026-12-04');
  // Se la data di fine era prima, vale quella.
  const t2 = { ...base, inizio: '2026-11-01', fine: '2026-11-20', archiviata: '2026-12-05' };
  assert.equal(A.fineEffettiva(t2), '2026-11-20');
  assert.equal(A.motivoArchivio(t2, OGGI), 'terminata');
});

test('dopo l\'archiviazione la terapia non è più prevista e non consuma scorte', () => {
  const t = { ...base, cronica: true, inizio: '2026-11-01', archiviata: '2026-12-05', attiva: false, pausaDal: '2026-12-05' };
  assert.equal(C.terapiaPrevistaIl(t, '2026-12-04'), true);
  assert.equal(C.terapiaPrevistaIl(t, '2026-12-05'), false);
  assert.equal(C.dosiDelGiorno([t], [med], '2026-12-10').length, 0);
  // Anche se per errore restasse attiva=true, una terapia archiviata non consuma.
  assert.equal(C.consumoGiornaliero('m1', [{ ...t, attiva: true }]), 0);
});

test('divide correnti e archivio, archivio dalla più recente', () => {
  const a = { ...base, id: 'a', inizio: '2026-10-01', fine: '2026-10-10' };
  const b = { ...base, id: 'b', inizio: '2026-11-01', fine: '2026-11-10' };
  const c = { ...base, id: 'c', cronica: true, inizio: '2026-01-01' };
  const d = { ...base, id: 'd', cronica: true, inizio: '2026-01-01', archiviata: '2026-12-01' };
  const { correnti, archivio } = A.dividiTerapie([a, b, c, d], OGGI);
  assert.deepEqual(correnti.map(t => t.id), ['c']);
  assert.deepEqual(archivio.map(t => t.id), ['d', 'b', 'a']);
  assert.deepEqual(A.terapiePerAnno(archivio).map(([anno, v]) => [anno, v.length]), [['2026', 3]]);
});

test('riepilogo: dosi prese su tutta la durata della terapia', () => {
  const t = { ...base, inizio: '2026-12-01', fine: '2026-12-03',
    prese: { '2026-12-01': ['m1@08:00', 'm1@20:00'], '2026-12-02': ['m1@08:00'] } };
  const r = A.riepilogoTerapia(t, [med], adesso);
  assert.equal(r.dal, '2026-12-01');
  assert.equal(r.al, '2026-12-03');
  assert.equal(r.previste, 6);
  assert.equal(r.prese, 3);
  assert.equal(r.percentuale, 50);
  assert.equal(A.durataGiorni(r.dal, r.al), 3);
  // Senza orari non c'è aderenza da mostrare.
  const senza = { ...t, medicinali: [{ ...t.medicinali[0], alarms: [] }], prese: {} };
  assert.equal(A.riepilogoTerapia(senza, [med], adesso).percentuale, null);
});

test('riepilogo: una terapia molto vecchia conta solo i giorni tenuti', () => {
  const t = { ...base, inizio: '2024-01-01', fine: '2024-06-30', createdAt: new Date(2024, 0, 1).getTime() };
  const r = A.riepilogoTerapia(t, [med], adesso);
  assert.equal(r.previste, 0);
  const t2 = { ...base, inizio: '2025-06-01', fine: '2026-01-31', createdAt: new Date(2025, 5, 1).getTime() };
  const r2 = A.riepilogoTerapia(t2, [med], adesso);
  assert.equal(r2.parziale, true);
  assert.equal(r2.dal, C.aggiungiGiorni(OGGI, -(C.GIORNI_STORICO - 1)));
});

test('ricerca nelle terapie: nome, farmaco, principio attivo, istruzioni, date', () => {
  const t = { ...base, nome: 'Dopo l\'intervento', note: 'Prescritta dal dott. Rossi', inizio: '2026-03-12', fine: '2026-03-20' };
  assert.equal(A.corrispondeTerapia(t, '', [med]), true);
  assert.equal(A.corrispondeTerapia(t, 'intervento', [med]), true);
  assert.equal(A.corrispondeTerapia(t, 'amoxi', [med]), true);
  assert.equal(A.corrispondeTerapia(t, 'amoxicillina rossi', [med]), true);
  assert.equal(A.corrispondeTerapia(t, 'stomaco', [med]), true);
  assert.equal(A.corrispondeTerapia(t, 'marzo 2026', [med]), true);
  assert.equal(A.corrispondeTerapia(t, '12/03/2026', [med]), true);
  assert.equal(A.corrispondeTerapia(t, 'ibuprofene', [med]), false);
  // Farmaco tolto dall'armadietto: resta il nome salvato nella terapia.
  assert.equal(A.corrispondeTerapia(t, 'amoxicillina', []), true);
});

test('ricerca nei documenti anche per data', () => {
  const d = { titolo: 'Esami del sangue', tipo: 'referto', data: '2025-03-04' };
  assert.equal(corrispondeDocumento(d, 'marzo 2025'), true);
  assert.equal(corrispondeDocumento(d, '04/03/2025'), true);
  assert.equal(corrispondeDocumento(d, '2024'), false);
});

test('documenti: archiviati a mano o scaduti vanno nell\'archivio', () => {
  const docs = [
    { id: 'a', titolo: 'Referto', data: '2024-01-01' },
    { id: 'b', titolo: 'Ricetta', data: '2026-11-01', validoFino: '2026-12-01' },
    { id: 'c', titolo: 'Ricetta', data: '2026-12-01', validoFino: '2026-12-30' },
    { id: 'd', titolo: 'Vecchio referto', data: '2020-01-01', archiviato: true },
  ];
  const { correnti, archivio } = A.dividiDocumenti(docs, OGGI);
  assert.deepEqual(correnti.map(d => d.id), ['a', 'c']);
  assert.deepEqual(archivio.map(d => d.id), ['b', 'd']);
  assert.equal(A.documentoScaduto(docs[1], OGGI), true);
});

test('guida iniziale: si mostra finché non è stata vista', () => {
  assert.equal(A.guidaDaMostrare(), true);
  assert.equal(A.guidaDaMostrare(null, undefined), true);
  assert.equal(A.guidaDaMostrare('1'), false);
  assert.equal(A.guidaDaMostrare(null, A.VERSIONE_GUIDA), false);
  assert.equal(A.guidaDaMostrare(A.VERSIONE_GUIDA - 1), true);
  // Nell'app e nel browser il segno è separato.
  assert.equal(A.campoGuida(true), 'versione');
  assert.equal(A.campoGuida(false), 'web');
});

test('archiviata lo stesso giorno di una dose presa: quel giorno resta nella terapia', () => {
  const t = { inizio: '2026-12-11', archiviata: '2026-12-13', prese: { '2026-12-13': ['m1@08:00'] } };
  assert.equal(A.fineEffettiva(t), '2026-12-13');
  assert.equal(A.fineEffettiva({ ...t, prese: {} }), '2026-12-12');
});
