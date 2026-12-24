// Integratori (F-17): al bisogno senza massimo, quanto preso oggi, niente donazione.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maxGiornoDi, statoBisogno, quantitaOggi, MAX_GIORNO_PREDEFINITO } from '../calcoli.js';
import { valutaFarmaco } from '../dona.js';
import { descriviDose } from '../esporta.js';

const adesso = new Date(2026, 11, 24, 18, 0);
const ts = (h, g = 24) => new Date(2026, 11, g, h, 0).getTime();
const terapia = prese => ({ bisogno: prese });

test('massimo in 24 ore: 0 vuol dire nessun massimo, vuoto resta il predefinito', () => {
  assert.equal(maxGiornoDi({ maxGiorno: 0 }), 0);
  assert.equal(maxGiornoDi({ maxGiorno: '0' }), 0);
  assert.equal(maxGiornoDi({}), MAX_GIORNO_PREDEFINITO);
  assert.equal(maxGiornoDi({ maxGiorno: '' }), MAX_GIORNO_PREDEFINITO);
  assert.equal(maxGiornoDi({ maxGiorno: 4 }), 4);
});

test('senza massimo non si supera mai e non c\'è "di nuovo dalle"', () => {
  const t = terapia({ '2026-12-24': [1, 2, 3, 4, 5, 6].map(h => ({ m: 'c', q: 5, ts: ts(8 + h) })) });
  const st = statoBisogno(t, { medId: 'c', maxGiorno: 0 }, adesso);
  assert.equal(st.max, 0);
  assert.equal(st.superato, false);
  assert.equal(st.prossima, null);
  assert.equal(st.n24, 6);
  // Con il massimo predefinito le stesse prese lo supererebbero.
  assert.equal(statoBisogno(t, { medId: 'c' }, adesso).superato, true);
});

test('quanto preso oggi: somma da mezzanotte, ieri escluso', () => {
  const t = terapia({
    '2026-12-23': [{ m: 'c', q: 5, ts: ts(22, 23) }],
    '2026-12-24': [{ m: 'c', q: 5, ts: ts(8) }, { m: 'c', q: 2.5, ts: ts(13) }, { m: 'p', q: 30, ts: ts(9) }],
  });
  assert.equal(quantitaOggi(t, 'c', adesso), 7.5);
  assert.equal(quantitaOggi(t, 'p', adesso), 30);
});

test('un integratore non si dona con RecuperoFarmaci, uno scaduto si butta', () => {
  assert.equal(valutaFarmaco({ tipo: 'integratore', scadenza: '2028-01' }, '2026-12-24').esito, 'controlla');
  assert.match(valutaFarmaco({ tipo: 'integratore', scadenza: '2028-01' }, '2026-12-24').motivo, /integratore/);
  assert.equal(valutaFarmaco({ tipo: 'integratore', scadenza: '2026-01' }, '2026-12-24').esito, 'smaltisci');
});

test('CSV: al bisogno senza massimo', () => {
  assert.equal(descriviDose({ nome: 'Creatina', bisogno: true, posQxDose: 5, maxGiorno: 0 }), 'Creatina: al bisogno x 5, senza massimo');
});
