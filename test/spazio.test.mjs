import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PIANI, pianoAttivo, statoSpazio, ciStanno, fmtSpazio, testoUso, percentuale, contatoreDopo, idDaPercorso, prenotazioniOrfane, PRENOTAZIONE_ORFANA_MS } from '../spazio.js';

const MB = 1024 * 1024;

test('piano: gratuito di base, Plus da RevenueCat o da regalo non scaduto', () => {
  assert.equal(pianoAttivo({}, null).id, 'gratuito');
  assert.equal(pianoAttivo({ revenueCatEntitlements: ['plus'] }, null).id, 'plus');
  assert.equal(pianoAttivo({ revenueCatEntitlements: ['altro'] }, null).id, 'gratuito');
  const ora = Date.UTC(2026, 11, 12);
  assert.equal(pianoAttivo({}, { fino: { toMillis: () => ora + 1000 } }, ora).id, 'plus');
  assert.equal(pianoAttivo({}, { fino: { toMillis: () => ora - 1000 } }, ora).id, 'gratuito');
  assert.equal(pianoAttivo({}, { fino: new Date(ora + 5000) }, ora).id, 'plus');
  assert.equal(pianoAttivo({}, { piano: 'plus' }, ora).id, 'gratuito');   // senza scadenza non vale
});

test('stato dello spazio: ok, avviso all\'80%, pieno', () => {
  const g = PIANI.gratuito;
  assert.equal(statoSpazio({ byte: 10 * MB, file: 5 }, g).livello, 'ok');
  assert.equal(statoSpazio({ byte: 80 * MB, file: 5 }, g).livello, 'avviso');
  assert.equal(statoSpazio({ byte: 100 * MB, file: 5 }, g).livello, 'pieno');
  assert.equal(statoSpazio({ byte: 1, file: g.file }, g).livello, 'pieno');
  assert.equal(statoSpazio(null, g).usati, 0);
  // Dopo la fine di Plus si può stare sopra il limite: i file restano, il livello è "pieno".
  const s = statoSpazio({ byte: 300 * MB, file: 10 }, g);
  assert.equal(s.livello, 'pieno');
  assert.equal(s.libero, 0);
  assert.equal(percentuale(s), 100);
});

test('ci stanno i nuovi file?', () => {
  const g = PIANI.gratuito;
  assert.equal(ciStanno({ byte: 99 * MB, file: 3 }, g, [MB]), true);
  assert.equal(ciStanno({ byte: 99 * MB, file: 3 }, g, [MB, 1]), false);
  assert.equal(ciStanno({ byte: 0, file: g.file - 1 }, g, [1, 1]), false);
  assert.equal(ciStanno({ byte: 99 * MB, file: 3 }, PIANI.plus, [MB, 1]), true);
});

test('testi dello spazio', () => {
  assert.equal(fmtSpazio(0), '0 MB');
  assert.equal(fmtSpazio(300 * 1024), '300 KB');
  assert.equal(fmtSpazio(37.4 * MB), '37 MB');
  assert.equal(fmtSpazio(5 * 1024 * MB), '5 GB');
  assert.equal(fmtSpazio(1.25 * 1024 * MB), '1,2 GB');
  assert.equal(fmtSpazio(99.9 * MB), '99 MB');
  assert.equal(testoUso(statoSpazio({ byte: 37 * MB }, PIANI.gratuito)), '37 MB di 100 MB');
});

test('contatore prima e dopo una prenotazione', () => {
  assert.deepEqual(contatoreDopo({ byte: 100, file: 2 }, 'abc', 50, +1), { byte: 150, file: 3, ultimo: 'abc' });
  assert.deepEqual(contatoreDopo({ byte: 150, file: 3, ultimo: 'abc' }, 'abc', 50, -1), { byte: 100, file: 2, ultimo: 'abc' });
});

test('id della prenotazione dal percorso del file', () => {
  assert.equal(idDaPercorso('users/u/profili/p/documenti/d/0123456789abcdef0123.jpg'), '0123456789abcdef0123');
  assert.equal(idDaPercorso('users/u/profili/p/documenti/d/0123456789abcdef0123.pdf'), '0123456789abcdef0123');
  assert.equal(idDaPercorso('users/u/x.png'), null);
  assert.equal(idDaPercorso(undefined), null);
});

test('prenotazioni orfane: senza documento e più vecchie di un\'ora', () => {
  const ora = 10 * PRENOTAZIONE_ORFANA_MS;
  const pren = [
    { id: 'a', path: 'p/a.jpg', creatoMs: 0 },
    { id: 'b', path: 'p/b.jpg', creatoMs: 0 },
    { id: 'c', path: 'p/c.jpg', creatoMs: ora - 1000 },   // recente: forse un salvataggio in corso
    { id: 'd', path: 'p/d.jpg' },                        // senza data: non si tocca
  ];
  assert.deepEqual(prenotazioniOrfane(pren, new Set(['p/a.jpg']), ora).map(p => p.id), ['b']);
});

import { puoCreareProfilo, PERIODI_REPORT } from '../spazio.js';
test('profili: 3 col piano gratuito, molti con Plus', () => {
  assert.equal(puoCreareProfilo(2, PIANI.gratuito), true);
  assert.equal(puoCreareProfilo(3, PIANI.gratuito), false);
  assert.equal(puoCreareProfilo(5, PIANI.gratuito), false);   // profili di prima: restano, ma non se ne creano altri
  assert.equal(puoCreareProfilo(5, PIANI.plus), true);
  assert.deepEqual(PERIODI_REPORT.filter(p => !p.plus).map(p => p.giorni), [7, 30, 90]);
});
