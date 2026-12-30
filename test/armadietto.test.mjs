import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../armadietto.js';

const profili = () => [
  { id: 'p1', nome: 'Fabrizio', tipo: 'persona', medicinali: [
    { id: 'm1', nome: 'Sciroppo tosse', aic: '012345678', quantita: 100, unita: 'ml', scadenza: '2027-05-01', soglia: 7, note: 'dopo i pasti', createdAt: 5 },
    { id: 'm2', nome: 'Cerotti', categoria: 'Cerotti/Bende', quantita: 20, unita: 'pezzi' },
    { id: 'm3', nome: 'Creatina', tipo: 'integratore', quantita: 300, unita: 'g' } ],
    terapie: [{ id: 't1', medicinali: [{ medId: 'm1' }], prese: { '2026-12-29': ['m1@08:00'] } }] },
  { id: 'p2', nome: 'Compagna', tipo: 'persona', medicinali: [
    { id: 'm4', nome: 'Sciroppo tosse', aic: '012345678', quantita: 50, unita: 'ml', scadenza: '2027-02-01', soglia: 3, ricetta: true, createdAt: 2 } ],
    terapie: [{ id: 't2', medicinali: [{ medId: 'm4' }], prese: { '2026-12-29': ['m4@20:00'] }, bisogno: { '2026-12-28': [{ m: 'm4', q: 1, ts: 1 }] } }] },
  { id: 'p3', nome: 'PJ', tipo: 'animale', medicinali: [
    { id: 'm5', nome: 'Collare', categoria: 'Antiparassitario', quantita: 1 },
    { id: 'm6', nome: 'Antibiotico vet', veterinario: 'si', aic: '102000011' } ], terapie: [] },
];

test('sezioneDi', () => {
  const [p1, , p3] = profili();
  assert.deepEqual(p1.medicinali.map(m => A.sezioneDi(m, p1)), ['farmaco', 'parafarmaco', 'integratore']);
  assert.deepEqual(p3.medicinali.map(m => A.sezioneDi(m, p3)), ['veterinario', 'veterinario']);
  assert.equal(A.sezioneDi({ sezione: 'parafarmaco', aic: '1' }), 'parafarmaco');
  assert.equal(A.sezioneDi({ categoria: 'Antiparassitario' }, { tipo: 'persona' }), 'farmaco');
});

test('chiaveDoppione e trovaDoppioni', () => {
  assert.equal(A.chiaveDoppione({ nome: '' }), null);
  assert.equal(A.chiaveDoppione({ nome: 'Tachipirina', aic: '012745093' }), 'aic:012745093');
  assert.equal(A.chiaveDoppione({ nome: 'Crèma  X', unita: 'g' }), A.chiaveDoppione({ nome: 'crema x', unita: 'G' }));
  const d = A.trovaDoppioni(profili());
  assert.equal(d.length, 1);
  assert.deepEqual(d[0].voci.map(v => v.medId), ['m1', 'm4']);
});

test('unisciFarmaci: scorte sommate, scadenza più vicina, ricetta se una la chiede', () => {
  const [a, b] = [profili()[0].medicinali[0], profili()[1].medicinali[0]];
  const u = A.unisciFarmaci([a, b], { scorteOggi: m => m.quantita - 10, oggi: '2026-12-30', adesso: 99 });
  assert.equal(u.quantita, 130);
  assert.equal(u.scadenza, '2027-02-01');
  assert.equal(u.soglia, 3);
  assert.equal(u.ricetta, true);
  assert.equal(u.createdAt, 2);
  assert.equal(u.dataAggiornaScorte, '2026-12-30');
  assert.equal(u.scorteTs, 99);
  // Unità diverse: le scorte non si sommano.
  const v = A.unisciFarmaci([{ quantita: 10, unita: 'ml' }, { quantita: 3, unita: 'pezzi' }]);
  assert.equal(v.quantita, 10);
});

test('pianoMigrazione senza unire: gli id restano, nessuna rimappatura', () => {
  const p = profili();
  const piano = A.pianoMigrazione(p);
  assert.equal(piano.farmaci.length, 6);
  assert.deepEqual(piano.farmaci.map(f => f.id), ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
  assert.deepEqual(piano.rimappa, {});
  assert.equal(piano.farmaci.find(f => f.id === 'm5').dati.sezione, 'veterinario');
  assert.equal(piano.farmaci[0].dati.id, undefined);
  assert.deepEqual(A.farmaciMancanti(p, piano), []);
});

test('pianoMigrazione unendo il doppione: terapia, prese e al bisogno ricollegati', () => {
  const p = profili();
  const k = A.trovaDoppioni(p)[0].chiave;
  const piano = A.pianoMigrazione(p, { unisci: new Set([k]), oggi: '2026-12-30' });
  assert.equal(piano.farmaci.length, 5);
  const sc = piano.farmaci.find(f => f.id === 'm1');
  assert.equal(sc.dati.quantita, 150);
  assert.deepEqual(sc.origini, [{ profiloId: 'p1', medId: 'm1' }, { profiloId: 'p2', medId: 'm4' }]);
  assert.deepEqual(piano.rimappa, { p2: { m4: 'm1' } });
  assert.deepEqual(A.farmaciMancanti(p, piano), []);
  const t2 = A.ricollegaTerapia(p[1].terapie[0], piano.rimappa.p2);
  assert.deepEqual(t2.medicinali, [{ medId: 'm1' }]);
  assert.deepEqual(t2.prese, { '2026-12-29': ['m1@20:00'] });
  assert.equal(t2.bisogno['2026-12-28'][0].m, 'm1');
  assert.equal(A.ricollegaTerapia(p[0].terapie[0], piano.rimappa.p1 || {}), null);
  assert.deepEqual(A.ricollegaDocumento({ medicinaliIds: ['m4', 'm1'] }, piano.rimappa.p2), { medicinaliIds: ['m1'] });
  assert.equal(A.ricollegaDocumento({ medicinaliIds: ['m2'] }, piano.rimappa.p2), null);
});

test('id uguali in due profili (caso teorico): il secondo cambia id e viene rimappato', () => {
  const p = [{ id: 'a', medicinali: [{ id: 'x', nome: 'Uno' }], terapie: [] },
             { id: 'b', medicinali: [{ id: 'x', nome: 'Due' }], terapie: [{ id: 't', medicinali: [{ medId: 'x' }] }] }];
  const piano = A.pianoMigrazione(p);
  assert.deepEqual(piano.farmaci.map(f => f.id), ['x', 'x_b']);
  assert.deepEqual(piano.rimappa, { b: { x: 'x_b' } });
  assert.deepEqual(A.farmaciMancanti(p, piano), []);
});

test('farmaciMancanti trova una terapia senza farmaco', () => {
  const p = [{ id: 'a', medicinali: [], terapie: [{ id: 't', medicinali: [{ medId: 'perso' }] }] }];
  assert.deepEqual(A.farmaciMancanti(p, A.pianoMigrazione(p)), [{ profiloId: 'a', terapiaId: 't', medId: 'perso' }]);
});

test('profiliInTerapia e farmaciVisibiliA', () => {
  const tp = [
    { profilo: { id: 'p1', nome: 'Fabrizio' }, terapie: [{ medicinali: [{ medId: 'm1' }] }] },
    { profilo: { id: 'p2', nome: 'Compagna' }, terapie: [{ archiviata: true, medicinali: [{ medId: 'm1' }] }, { medicinali: [{ medId: 'm2' }] }] },
  ];
  assert.deepEqual(A.profiliInTerapia('m1', tp).map(p => p.nome), ['Fabrizio']);
  assert.deepEqual(A.profiliInTerapia('m9', tp), []);
  const visti = A.farmaciVisibiliA([{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }], [{ medicinali: [{ medId: 'm1' }, { medId: 'm3' }] }]);
  assert.deepEqual(visti.map(f => f.id), ['m1', 'm3']);
});

test('testoNovita', () => {
  const t = A.testoNovita({ profili: 3, doppioniUniti: 2 });
  assert.match(t, /un solo armadietto/);
  assert.match(t, /3 profili/);
  assert.match(t, /2 farmaci che erano in più profili/);
  assert.doesNotMatch(A.testoNovita({ profili: 1 }), /profili\./);
});

test('operazioniMigrazione: copia, doppioni sostituiti nei profili, ricollegamenti, segno finale', () => {
  const p = profili();
  p[1].documenti = [{ id: 'd1', medicinaliIds: ['m4'] }, { id: 'd2', medicinaliIds: [] }];
  const k = A.trovaDoppioni(p)[0].chiave;
  const piano = A.pianoMigrazione(p, { unisci: new Set([k]) });
  const ops = A.operazioniMigrazione(p, piano, { adesso: 7 });
  const s = o => `${o.op} ${o.percorso.join('/')}`;
  const elenco = ops.map(s);
  assert.equal(elenco.filter(x => x.startsWith('set armadietto/')).length, 5);
  assert.ok(elenco.includes('set profili/p2/medicinali/m1'));
  assert.ok(elenco.includes('delete profili/p2/medicinali/m4'));
  assert.ok(elenco.includes('set profili/p1/medicinali/m1'));
  assert.ok(!elenco.includes('delete profili/p1/medicinali/m1'));
  assert.ok(elenco.includes('update profili/p2/terapie/t2'));
  assert.ok(!elenco.includes('update profili/p1/terapie/t1'));
  assert.ok(elenco.includes('update profili/p2/documenti/d1'));
  assert.ok(!elenco.includes('update profili/p2/documenti/d2'));
  assert.equal(ops.find(o => o.percorso.join('/') === 'profili/p2/medicinali/m1').dati.sezione, undefined);
  assert.deepEqual(ops.at(-1), { op: 'merge', percorso: [], dati: { armadietto: { v: 1, dal: 7, uniti: 1 } } });
  // Senza doppioni uniti: solo copie e il segno.
  const semplici = A.operazioniMigrazione(p, A.pianoMigrazione(p));
  assert.equal(semplici.length, 7);
  assert.equal(A.aBlocchi(new Array(900).fill(0)).map(b => b.length).join(','), '400,400,100');
});

test('allineamentoCasa: farmaci nuovi dalle app vecchie, copie e scorte più recenti', () => {
  const casa = [
    { id: 'a', nome: 'A', quantita: 10, scorteTs: 100, copie: ['p1'] },
    { id: 'b', nome: 'B', quantita: 5, scorteTs: 300, copie: ['p1', 'p2'] },
  ];
  const profili = [
    { id: 'p1', medicinali: [{ id: 'a', nome: 'A', quantita: 8, scorteTs: 200, dataAggiornaScorte: '2026-12-30' }, { id: 'b', nome: 'B', quantita: 7, scorteTs: 250 }] },
    { id: 'p2', tipo: 'animale', medicinali: [{ id: 'a', nome: 'A', quantita: 10, scorteTs: 100 }, { id: 'n', nome: 'Collare', categoria: 'Antiparassitario' }, { id: 'b', nome: 'B' }] },
  ];
  const ops = A.allineamentoCasa(casa, profili);
  const per = id => ops.find(o => o.percorso[1] === id);
  assert.deepEqual(per('n'), { op: 'set', percorso: ['armadietto', 'n'], dati: { nome: 'Collare', categoria: 'Antiparassitario', sezione: 'veterinario', copie: ['p2'] } });
  assert.deepEqual(per('a').dati, { quantita: 8, scorteTs: 200, dataAggiornaScorte: '2026-12-30', copie: ['p1', 'p2'] }, 'scorte più recenti nella copia + nuova copia');
  assert.equal(per('b'), undefined, 'b è già a posto (scorte dell\'armadietto più recenti)');
  assert.deepEqual(A.allineamentoCasa(casa, []), []);
});

test('operazioniRitorno: i farmaci tornano nei profili, poi l\'armadietto si svuota', () => {
  const casa = [{ id: 'a', nome: 'A', sezione: 'farmaco', copie: ['p1', 'cancellato'] }, { id: 'b', nome: 'B', sezione: 'parafarmaco', copie: [] }];
  const ops = A.operazioniRitorno(casa, { profiliIds: ['p1', 'p2'], primoProfilo: 'p1' });
  assert.deepEqual(ops, [
    { op: 'set', percorso: ['profili', 'p1', 'medicinali', 'a'], dati: { nome: 'A' } },
    { op: 'set', percorso: ['profili', 'p1', 'medicinali', 'b'], dati: { nome: 'B' } },
    { op: 'delete', percorso: ['armadietto', 'a'] },
    { op: 'delete', percorso: ['armadietto', 'b'] },
    { op: 'togli-segno', percorso: [] },
  ]);
  assert.deepEqual(A.senzaCasa({ id: 'x', nome: 'N', sezione: 'farmaco', copie: ['p'] }), { nome: 'N' });
});
