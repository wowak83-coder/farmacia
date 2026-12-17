// Promemoria delle dosi nelle app: solo nei giorni previsti e per le dosi non ancora segnate (BUG-31).
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prossimeDosi } from '../calcoli.js';

const adesso = new Date(2026, 11, 17, 12, 0); // 17 dicembre 2026, ore 12
const profilo = { id: 'p1', nome: 'Io' };
const base = { attiva: true, cronica: false, createdAt: new Date(2026, 11, 1).getTime(),
  medicinali: [{ medId: 'm1', nome: 'Farmaco', posDosi: 2, posQxDose: 1, alarms: ['08:00', '20:00'] }] };

test('niente promemoria prima dell\'inizio né dopo la fine', () => {
  const t = { ...base, id: 't1', inizio: '2026-12-19', fine: '2026-12-20' };
  const d = prossimeDosi([{ terapia: t, profilo }], adesso);
  assert.deepEqual(d.map(x => `${x.giorno} ${x.ora}`), ['2026-12-19 08:00', '2026-12-19 20:00', '2026-12-20 08:00', '2026-12-20 20:00']);
});

test('la dose già segnata non suona, quella passata nemmeno', () => {
  const t = { ...base, id: 't2', cronica: true, inizio: '2026-12-01', prese: { '2026-12-17': ['m1@20:00'] } };
  const d = prossimeDosi([{ terapia: t, profilo }], adesso, { giorni: 2 });
  assert.deepEqual(d.map(x => `${x.giorno} ${x.ora}`), ['2026-12-18 08:00', '2026-12-18 20:00']);
});

test('terapia in pausa o archiviata: nessun promemoria', () => {
  const pausa = { ...base, id: 't3', cronica: true, inizio: '2026-12-01', attiva: false };
  const arch = { ...base, id: 't4', cronica: true, inizio: '2026-12-01', archiviata: '2026-12-17' };
  assert.equal(prossimeDosi([{ terapia: pausa, profilo }, { terapia: arch, profilo }], adesso).length, 0);
});

test('in ordine di tempo e al massimo max', () => {
  const t = { ...base, id: 't5', cronica: true, inizio: '2026-12-01' };
  const d = prossimeDosi([{ terapia: t, profilo }], adesso, { max: 3 });
  assert.equal(d.length, 3);
  assert.ok(d[0].quando < d[1].quando && d[1].quando < d[2].quando);
  assert.equal(d[0].ora, '20:00');
});
