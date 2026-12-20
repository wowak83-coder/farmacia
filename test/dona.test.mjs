import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mesiValidita, valutaFarmaco, raggruppa, testoElenco } from '../dona.js';

const oggi = '2026-12-20';
test('validità: il mese di scadenza vale fino alla fine', () => {
  assert.ok(mesiValidita('2026-12', oggi) > 0);
  assert.ok(mesiValidita('2026-11', oggi) <= 0);
  assert.equal(mesiValidita('', oggi), null);
});
test('giudizio sul singolo farmaco', () => {
  assert.equal(valutaFarmaco({ scadenza: '2026-11' }, oggi).esito, 'smaltisci');
  assert.equal(valutaFarmaco({ scadenza: '2028-01', categoria: 'Vaccino' }, oggi).esito, 'smaltisci');
  assert.equal(valutaFarmaco({ scadenza: '2028-01', specie: 'Cane' }, oggi).esito, 'controlla');
  assert.equal(valutaFarmaco({}, oggi).esito, 'controlla');
  assert.equal(valutaFarmaco({ scadenza: '2027-03' }, oggi).esito, 'controlla');   // meno di 6 mesi
  assert.equal(valutaFarmaco({ scadenza: '2027-09' }, oggi).esito, 'dona');
});
test('elenco per la farmacia, in gruppi e in ordine', () => {
  const g = raggruppa([{ nome: 'Zeta', scadenza: '2028-01', quantita: 10, unita: 'compresse' }, { nome: 'Alfa', scadenza: '2028-02' }, { nome: 'Beta', scadenza: '2025-01' }], oggi);
  assert.deepEqual(g.dona.map(x => x.m.nome), ['Alfa', 'Zeta']);
  assert.equal(g.smaltisci.length, 1);
  const t = testoElenco(g);
  assert.match(t, /Da donare[\s\S]*- Alfa · scad\. 02\/2028\n- Zeta · scad\. 01\/2028 · 10 compresse/);
  assert.match(t, /Da smaltire[\s\S]*- Beta/);
  assert.doesNotMatch(t, /controllare/);
});
