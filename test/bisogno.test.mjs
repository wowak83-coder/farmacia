import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preseAlBisogno, unitaBisognoFinora, statoBisogno, aggiungiBisogno, togliBisogno, motiviRecenti,
  scorteBasseAlBisogno, isScorteBassa, consumoGiornaliero, scorteReali, MAX_GIORNO_PREDEFINITO } from '../calcoli.js';

const H = 3600000;
const adesso = new Date('2026-12-19T12:00:00Z');
const ora = adesso.getTime();
const mBis = { medId: 'a', bisogno: true, maxGiorno: 3, intervalloOre: 6, posQxDose: 1 };
const terapia = (bisogno, extra = {}) => ({ id: 't1', attiva: true, cronica: true, inizio: '2026-12-01', medicinali: [mBis], bisogno, ...extra });

test('preseAlBisogno filtra per farmaco e ordina per ora', () => {
  const t = terapia({ '2026-12-19': [{ m: 'a', q: 1, ts: ora - H }, { m: 'b', q: 1, ts: ora - 2 * H }], '2026-12-18': [{ m: 'a', q: 2, ts: ora - 20 * H }] });
  const p = preseAlBisogno(t, 'a');
  assert.deepEqual(p.map(x => x.q), [2, 1]);
  assert.equal(p[0].giorno, '2026-12-18');
  assert.equal(preseAlBisogno(t).length, 3);
});

test('statoBisogno: troppo presto, massimo superato, prossima', () => {
  assert.deepEqual(statoBisogno(terapia({}), mBis, adesso).n24, 0);
  let s = statoBisogno(terapia({ x: [{ m: 'a', q: 1, ts: ora - 2 * H }] }), mBis, adesso);
  assert.equal(s.troppoPresto, true);
  assert.equal(s.superato, false);
  assert.equal(s.prossima.getTime(), ora + 4 * H);
  s = statoBisogno(terapia({ x: [{ m: 'a', q: 1, ts: ora - 23 * H }, { m: 'a', q: 1, ts: ora - 16 * H }, { m: 'a', q: 1, ts: ora - 8 * H }] }), mBis, adesso);
  assert.equal(s.troppoPresto, false);
  assert.equal(s.superato, true);
  assert.equal(s.prossima.getTime(), ora + H); // la più vecchia esce dalle 24 ore fra 1 ora
  // fuori dalla finestra di 24 ore non conta
  s = statoBisogno(terapia({ x: [{ m: 'a', q: 1, ts: ora - 30 * H }] }), mBis, adesso);
  assert.equal(s.n24, 0); assert.equal(s.prossima, null);
  assert.equal(statoBisogno(terapia({}), { medId: 'a', bisogno: true }, adesso).max, MAX_GIORNO_PREDEFINITO);
});

test('aggiungiBisogno e togliBisogno', () => {
  let b = aggiungiBisogno({ '2025-01-01': [{ m: 'a', q: 1, ts: 1 }] }, { giorno: '2026-12-19', m: 'a', q: '2', ts: 5, motivo: '  mal di testa ' + 'x'.repeat(100) }, '2026-12-19');
  assert.equal(b['2025-01-01'], undefined);
  assert.equal(b['2026-12-19'][0].q, 2);
  assert.equal(b['2026-12-19'][0].motivo.length, 80);
  b = aggiungiBisogno(b, { giorno: '2026-12-19', m: 'a', q: 1, ts: 6 }, '2026-12-19');
  assert.equal('motivo' in b['2026-12-19'][1], false);
  b = togliBisogno(b, '2026-12-19', 5);
  assert.equal(b['2026-12-19'].length, 1);
  b = togliBisogno(b, '2026-12-19', 6);
  assert.deepEqual(b, {});
});

test('motiviRecenti: i più frequenti prima', () => {
  const t = terapia({ g: [{ m: 'a', ts: 1, motivo: 'febbre' }, { m: 'a', ts: 2, motivo: 'dolore' }, { m: 'a', ts: 3, motivo: 'dolore' }, { m: 'b', ts: 4, motivo: 'altro' }] });
  assert.deepEqual(motiviRecenti([t], 'a'), ['dolore', 'febbre']);
});

test('scorte: le prese al bisogno scalano, non contano nel consumo giornaliero', () => {
  const t = terapia({ '2026-12-18': [{ m: 'a', q: 1, ts: ora - 20 * H }], '2026-12-19': [{ m: 'a', q: 2, ts: ora - H }] });
  const med = { id: 'a', quantita: 10 };
  assert.equal(consumoGiornaliero('a', [t], adesso), 0);
  assert.equal(unitaBisognoFinora(med, [t]), 3);
  assert.equal(scorteReali(med, [t], adesso), 7);
  // dopo un aggiornamento delle scorte contano solo le prese successive
  assert.equal(unitaBisognoFinora({ ...med, scorteTs: ora - 10 * H }, [t]), 2);
  assert.equal(unitaBisognoFinora({ ...med, dataAggiornaScorte: '2026-12-18' }, [t]), 2);
});

test('scorte basse per un farmaco solo al bisogno', () => {
  const t = terapia({});
  assert.equal(scorteBasseAlBisogno({ id: 'a', quantita: 3 }, [t], adesso), true);
  assert.equal(scorteBasseAlBisogno({ id: 'a', quantita: 10 }, [t], adesso), false);
  assert.equal(isScorteBassa({ id: 'a', quantita: 2 }, [t], adesso), true);
  assert.equal(isScorteBassa({ id: 'a', quantita: 20 }, [t], adesso), false);
  assert.equal(scorteBasseAlBisogno({ id: 'a' }, [t], adesso), false);
});
