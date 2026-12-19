import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Europe/Rome';
const { dosiDaAvvisare, testoAvviso, chiaveAvviso, puoSorvegliare, orologio } = await import('../avvisi.js');

const ter = (extra = {}) => ({ id: 't1', nome: 'T', attiva: true, cronica: true, inizio: '2026-12-01',
  medicinali: [{ medId: 'm1', alarms: ['08:00', '20:00'] }], prese: {}, ...extra });
const meds = [{ id: 'm1', nome: 'Farmaco' }];
const alle = s => new Date(s);   // ora locale (TZ Europe/Rome)

test('dose delle 8 non segnata: avviso tra le 8:30 e le 8:50', () => {
  assert.deepEqual(dosiDaAvvisare([ter()], meds, alle('2026-12-19T08:29')), []);
  const d = dosiDaAvvisare([ter()], meds, alle('2026-12-19T08:30'));
  assert.deepEqual(d.map(x => x.chiave + ' ' + x.giorno), ['m1@08:00 2026-12-19']);
  assert.equal(dosiDaAvvisare([ter()], meds, alle('2026-12-19T08:45')).length, 1);
  assert.equal(dosiDaAvvisare([ter()], meds, alle('2026-12-19T08:51')).length, 0);
});

test('dose segnata, terapia in pausa o non ancora iniziata: niente avviso', () => {
  assert.deepEqual(dosiDaAvvisare([ter({ prese: { '2026-12-19': ['m1@08:00'] } })], meds, alle('2026-12-19T08:35')), []);
  assert.deepEqual(dosiDaAvvisare([ter({ attiva: false, pausaDal: '2026-12-18' })], meds, alle('2026-12-19T08:35')), []);
  assert.deepEqual(dosiDaAvvisare([ter({ inizio: '2026-12-20' })], meds, alle('2026-12-19T08:35')), []);
  assert.deepEqual(dosiDaAvvisare([ter({ archiviata: '2026-12-19' })], meds, alle('2026-12-19T08:35')), []);
});

test('a cavallo della mezzanotte', () => {
  const t = ter({ medicinali: [{ medId: 'm1', alarms: ['23:50'] }] });
  const d = dosiDaAvvisare([t], meds, alle('2026-12-20T00:25'));
  assert.deepEqual(d.map(x => x.giorno + ' ' + x.ora), ['2026-12-19 23:50']);
});

test('testo senza nome del farmaco, chiave e permessi', () => {
  const t = testoAvviso('Mamma', [{ ora: '20:00' }, { ora: '08:00' }, { ora: '08:00' }]);
  assert.equal(t.body, 'Mamma: le dosi delle 08:00 e delle 20:00 non sono ancora segnate come prese.');
  assert.ok(!/Farmaco/.test(t.body + t.title));
  assert.equal(testoAvviso('Io', [{ ora: '08:00' }]).body, 'Io: la dose delle 08:00 non è ancora segnata come presa.');
  assert.equal(chiaveAvviso('u', 'o', 'p', { terapiaId: 't', giorno: '2026-12-19', chiave: 'm1@08:00' }), 'u_o_p_t_2026-12-19_m1@08:00');
  assert.ok(puoSorvegliare('o', 'o', {}));
  assert.ok(puoSorvegliare('m', 'o', { membri: { m: 'lettura' } }));
  assert.ok(!puoSorvegliare('x', 'o', { membri: { m: 'lettura' } }));
  assert.ok(!puoSorvegliare('o', 'o', null));
  assert.equal(orologio(alle('2026-12-19T08:05')), '2026-12-19T08:05');
});
