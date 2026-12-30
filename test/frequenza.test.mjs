// F-29: terapie a giorni alterni, settimanali, ogni N giorni o mensili.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizzaFrequenza, giornoDellaFrequenza, terapiaPrevistaIl, dosiDelGiorno, prossimeDosi, consumoGiornaliero,
  unitaConsumateFinora, giorniScorte, descriviFrequenza, quotaFrequenza } from '../calcoli.js';

const med = { medId: 'a', posDosi: 1, posQxDose: 1, alarms: ['08:00'] };
const ter = frequenza => ({ id: 't', nome: 'T', inizio: '2026-12-01', cronica: true, attiva: true, medicinali: [med], frequenza });

test('normalizza: ogni giorno resta senza frequenza', () => {
  assert.equal(normalizzaFrequenza(null), null);
  assert.equal(normalizzaFrequenza({ tipo: 'ogni', n: 1 }), null);
  assert.equal(normalizzaFrequenza({ tipo: 'settimana', giorni: [1, 2, 3, 4, 5, 6, 7] }), null);
  assert.deepEqual(normalizzaFrequenza({ tipo: 'settimana', giorni: [4, '1', 9, 1] }), { tipo: 'settimana', giorni: [1, 4] });
  assert.deepEqual(normalizzaFrequenza({ tipo: 'ogni', n: 500 }), { tipo: 'ogni', n: 90 });
  assert.equal(normalizzaFrequenza({ tipo: 'mese', giorno: 0 }), null);
});

test('a giorni alterni dall\'inizio', () => {
  const t = ter({ tipo: 'ogni', n: 2 });
  assert.equal(terapiaPrevistaIl(t, '2026-12-01'), true);
  assert.equal(terapiaPrevistaIl(t, '2026-12-02'), false);
  assert.equal(terapiaPrevistaIl(t, '2026-12-03'), true);
  assert.equal(dosiDelGiorno([t], [], '2026-12-02').length, 0);
});

test('certi giorni della settimana (1 dicembre 2026 è martedì)', () => {
  const t = ter({ tipo: 'settimana', giorni: [2, 5] });
  assert.equal(giornoDellaFrequenza(t, '2026-12-01'), true);   // martedì
  assert.equal(giornoDellaFrequenza(t, '2026-12-02'), false);
  assert.equal(giornoDellaFrequenza(t, '2026-12-04'), true);   // venerdì
  assert.equal(giornoDellaFrequenza(t, '2026-12-06'), false);  // domenica
});

test('una volta al mese, nei mesi corti l\'ultimo giorno', () => {
  const t = ter({ tipo: 'mese', giorno: 31 });
  assert.equal(giornoDellaFrequenza(t, '2026-12-31'), true);
  assert.equal(giornoDellaFrequenza(t, '2027-02-28'), true);
  assert.equal(giornoDellaFrequenza(t, '2027-02-27'), false);
  assert.equal(giornoDellaFrequenza(t, '2027-04-30'), true);
});

test('promemoria solo nei giorni giusti', () => {
  const t = ter({ tipo: 'ogni', n: 7 });
  const d = prossimeDosi([{ terapia: t, profilo: {} }], new Date(2026, 11, 1, 6, 0), { giorni: 21 });
  assert.deepEqual([...new Set(d.map(x => x.giorno))], ['2026-12-01', '2026-12-08', '2026-12-15']);
});

test('consumo medio e giorni di scorta', () => {
  const t = ter({ tipo: 'ogni', n: 7 });
  const adesso = new Date(2026, 11, 15, 12);
  assert.ok(Math.abs(consumoGiornaliero('a', [t], adesso) - 1 / 7) < 1e-9);
  // Dal 1 al 14 dicembre: prese il 1 e l'8.
  assert.equal(unitaConsumateFinora({ id: 'a' }, [t], adesso), 2);
  assert.equal(giorniScorte({ id: 'a', quantita: 4 }, [t], adesso), 14);
  assert.equal(quotaFrequenza({ tipo: 'settimana', giorni: [1, 4] }), 2 / 7);
});

test('descrizione', () => {
  assert.equal(descriviFrequenza(null), 'Ogni giorno');
  assert.equal(descriviFrequenza({ tipo: 'ogni', n: 2 }), 'A giorni alterni');
  assert.equal(descriviFrequenza({ tipo: 'ogni', n: 7 }), 'Una volta a settimana');
  assert.equal(descriviFrequenza({ tipo: 'ogni', n: 28 }), 'Ogni 4 settimane');
  assert.equal(descriviFrequenza({ tipo: 'settimana', giorni: [1, 4] }), 'Il lunedì e il giovedì');
  assert.equal(descriviFrequenza({ tipo: 'settimana', giorni: [7] }), 'La domenica');
  assert.equal(descriviFrequenza({ tipo: 'mese', giorno: 15 }), 'Una volta al mese, il 15');
});
