import test from 'node:test';
import assert from 'node:assert/strict';
import { volteAlGiorno } from '../calcoli.js';
import { descriviDose } from '../esporta.js';

test('BUG-56: con i promemoria le volte al giorno sono gli orari', () => {
  assert.equal(volteAlGiorno({ posDosi: 1, alarms: ['08:00', '14:00', '20:00'] }), 3);
  assert.equal(volteAlGiorno({ posDosi: 2, alarms: [] }), 2);
  assert.equal(volteAlGiorno({ posDosi: 2, alarms: ['08:00', '08:00'] }), 1);
  assert.equal(volteAlGiorno({ bisogno: true, posDosi: 1 }), 0);
});

test('CSV: al bisogno e a scalare descritti per intero', () => {
  assert.match(descriviDose({ nome: 'A', bisogno: true, posQxDose: 1, maxGiorno: 4 }), /al bisogno.*max 4 in 24 ore/);
  const s = descriviDose({ nome: 'B', alarms: ['08:00', '20:00'], fasi: [{ giorni: 5, q: 2, orari: ['08:00', '20:00'] }, { giorni: 5, q: 1, orari: ['08:00'] }] });
  assert.match(s, /fase 1 5 gg 2\/giorno x 2.*fase 2 5 gg 1\/giorno x 1/);
  assert.equal(descriviDose({ nome: 'C', posDosi: 1, posQxDose: 1, alarms: ['08:00', '14:00', '20:00'] }), 'C: 3/giorno x 1 ore 08:00 14:00 20:00');
});
