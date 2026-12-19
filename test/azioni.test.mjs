import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segnaPrese, gruppiNotifiche, prossimeDosi } from '../calcoli.js';

test('segnaPrese aggiunge senza togliere e senza doppioni', () => {
  const prima = { '2026-12-19': ['m1@08:00'], '2024-01-01': ['vecchia@08:00'] };
  const dopo = segnaPrese(prima, [{ giorno: '2026-12-19', chiave: 'm1@08:00' }, { giorno: '2026-12-19', chiave: 'm2@08:00' }, { giorno: '2026-12-20', chiave: 'm1@08:00' }], '2026-12-19');
  assert.deepEqual(dopo, { '2026-12-19': ['m1@08:00', 'm2@08:00'], '2026-12-20': ['m1@08:00'] });
  assert.deepEqual(prima['2026-12-19'], ['m1@08:00']);   // l'originale non cambia
  assert.deepEqual(segnaPrese(undefined, [{ giorno: '2026-12-19', chiave: 'x@09:00' }], '2026-12-19'), { '2026-12-19': ['x@09:00'] });
});

const io = { id: 'io', nome: 'Io' }, mamma = { id: 'mamma', nome: 'Mamma', _owner: 'fab', _ruolo: 'lettura' };
const t1 = { id: 't1', attiva: true, cronica: true, inizio: '2026-12-01', medicinali: [{ medId: 'a', alarms: ['08:00'] }, { medId: 'b', alarms: ['08:00', '20:00'] }] };
const t2 = { id: 't2', attiva: true, cronica: true, inizio: '2026-12-01', medicinali: [{ medId: 'c', alarms: ['08:00'] }] };
const adesso = new Date(2026, 11, 19, 7, 0);

test('una notifica per dose, con i dati per il tasto Presa', () => {
  const dosi = prossimeDosi([{ terapia: t1, profilo: io }], adesso, { giorni: 1 });
  const g = gruppiNotifiche(dosi, { proprietario: p => p._owner || 'me' });
  assert.equal(g.length, 3);
  assert.deepEqual(g[0].voci, [{ o: 'me', p: 'io', t: 't1', g: '2026-12-19', c: 'a@08:00' }]);
  assert.ok(g.every(x => x.segnabile));
});

test('notifiche anonime: una per orario con tutte le dosi; niente Presa su un profilo solo da vedere', () => {
  const dosi = prossimeDosi([{ terapia: t1, profilo: io }, { terapia: t2, profilo: mamma }], adesso, { giorni: 1 });
  const g = gruppiNotifiche(dosi, { anonime: true, proprietario: p => p._owner || 'me' });
  assert.equal(g.length, 2);   // 08:00 e 20:00
  assert.deepEqual(g[0].voci.map(v => `${v.o}/${v.p}/${v.c}`).sort(), ['fab/mamma/c@08:00', 'me/io/a@08:00', 'me/io/b@08:00']);
  assert.equal(g[0].segnabile, false);
  assert.equal(g[1].segnabile, true);
  assert.ok(!('l' in g[0].voci[0]));
});
