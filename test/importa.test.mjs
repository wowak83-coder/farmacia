import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creaZip, fileEsportazione, leggiZip, leggiEsportazione, riepilogoImport, puliscoDati} from '../esporta.js';

const dati = () => [
  { profilo: { id: 'p1', nome: 'Io', colore: '#1F6F55' },
    medicinali: [{ id: 'm1', nome: 'Tachipirina', quantita: 10 }],
    terapie: [{ id: 't1', nome: 'Febbre', medicinali: [{ medId: 'm1', posDosi: 2 }] }],
    documenti: [
      { id: 'd1', titolo: 'Ricetta', data: '2026-12-01', medicinaliIds: ['m1'], allegati: [{ id: 'a1', path: 'users/u/x/a1.jpg', tipo: 'jpg' }, { id: 'a2', path: 'users/u/x/a2.pdf', tipo: 'pdf' }] },
      { id: 'd2', titolo: 'Ricetta', data: '2026-12-01', allegati: [{ id: 'a3', path: 'users/u/x/a3.jpg', tipo: 'jpg' }] },
    ] },
  { profilo: { id: 'p2', nome: 'Fuffi' }, medicinali: [], terapie: [], documenti: [] },
];

function zipEsportazione(profili, mancanti = []) {
  const { file, allegati } = fileEsportazione(profili, { adesso: new Date(2026, 11, 18) });
  for (const [n, x] of allegati.entries()) if (!mancanti.includes(x.allegato.id)) file.push({ nome: x.nome, dati: new Uint8Array([n + 1, 9, 9]) });
  return creaZip(file);
}

test('export → import: dati e allegati tornano al loro posto', async () => {
  const mappa = await leggiZip(zipEsportazione(dati()));
  const e = leggiEsportazione(mappa);
  assert.equal(e.profili.length, 2);
  assert.equal(e.profili[0].profilo.nome, 'Io');
  assert.equal(e.profili[0].terapie[0].medicinali[0].medId, 'm1');
  assert.deepEqual([...e.fileAllegato('p1', 'd1', 0)], [1, 9, 9]);
  assert.deepEqual([...e.fileAllegato('p1', 'd1', 1)], [2, 9, 9]);
  assert.deepEqual([...e.fileAllegato('p1', 'd2', 0)], [3, 9, 9]);
  assert.deepEqual(riepilogoImport(e.profili), { profili: 2, farmaci: 1, terapie: 1, documenti: 2, appuntamenti: 0, file: 3 });
});

test('file allegato non scaricato: gli altri restano giusti', async () => {
  const e = leggiEsportazione(await leggiZip(zipEsportazione(dati(), ['a1'])));
  assert.equal(e.fileAllegato('p1', 'd1', 0), null);
  assert.deepEqual([...e.fileAllegato('p1', 'd2', 0)], [3, 9, 9]);
});

test('esportazioni di prima (senza nome del file nel JSON)', async () => {
  // Vecchio formato: nessun "file" negli allegati; il primo file non era stato scaricato.
  const profili = dati();
  const file = [{ nome: 'cerottino-dati.json', dati: JSON.stringify({ formato: 'cerottino-esportazione', versione: 1,
    profili: profili.map(({ profilo, ...r }) => ({ ...profilo, ...r })) }) }];
  // Come faceva l'export: il nome si "consumava" solo se il file era stato scaricato.
  file.push({ nome: 'Io/documenti/2026-12-01-Ricetta.pdf', dati: new Uint8Array([2]) });
  file.push({ nome: 'Io/documenti/2026-12-01-Ricetta-2.jpg', dati: new Uint8Array([3]) });
  const e = leggiEsportazione(await leggiZip(creaZip(file)));
  assert.equal(e.fileAllegato('p1', 'd1', 0), null);
  assert.deepEqual([...e.fileAllegato('p1', 'd1', 1)], [2]);
  assert.deepEqual([...e.fileAllegato('p1', 'd2', 0)], [3]);
});

test('ZIP ricompresso (deflate, dentro una cartella)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'imp-'));
  writeFileSync(join(dir, 'a.zip'), zipEsportazione(dati()));
  try {
    execFileSync('python3', ['-c', `import zipfile,sys
a=zipfile.ZipFile(sys.argv[1]); b=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED)
b.writestr('Cerottino-dati/', '')
for n in a.namelist(): b.writestr('Cerottino-dati/'+n, a.read(n))
b.writestr('__MACOSX/._x', 'x'); b.close()`, join(dir, 'a.zip'), join(dir, 'b.zip')]);
  } catch (err) { if (err.code === 'ENOENT') return; throw err; }
  const e = leggiEsportazione(await leggiZip(new Uint8Array(readFileSync(join(dir, 'b.zip')))));
  assert.equal(e.profili[1].profilo.nome, 'Fuffi');
  assert.deepEqual([...e.fileAllegato('p1', 'd2', 0)], [3, 9, 9]);
});

test('file sbagliati', async () => {
  await assert.rejects(leggiZip(new Uint8Array([1, 2, 3])), /ZIP/);
  const altro = await leggiZip(creaZip([{ nome: 'foto.jpg', dati: new Uint8Array([1]) }]));
  assert.throws(() => leggiEsportazione(altro), /cerottino-dati\.json/);
  const strano = await leggiZip(creaZip([{ nome: 'cerottino-dati.json', dati: '{"formato":"altro"}' }]));
  assert.throws(() => leggiEsportazione(strano), /esportazione di Cerottino/);
});

test('id non validi scartati e Timestamp convertiti', async () => {
  const j = { formato: 'cerottino-esportazione', versione: 1, profili: [{ id: 'p', nome: 'Io', medicinali: [{ id: '../x', nome: 'A' }, { id: 'ok', nome: 'B' }] }] };
  const e = leggiEsportazione(await leggiZip(creaZip([{ nome: 'cerottino-dati.json', dati: JSON.stringify(j) }])));
  assert.deepEqual(e.profili[0].medicinali.map(m => m.id), ['ok']);
  assert.deepEqual(puliscoDati({ a: { seconds: 2, nanoseconds: 5e8 }, b: [1, { c: 'x' }] }), { a: 2500, b: [1, { c: 'x' }] });
});

test('agenda (F-12): appuntamenti nella copia e di nuovo all\'import', async () => {
  const d = dati();
  d[0].appuntamenti = [{ id: 'ap1', data: '2027-01-10', ora: '09:30', tipo: 'visita', titolo: 'Cardiologo', digiuno: true,
    portare: ['Impegnativa'], domande: [{ id: 'q1', testo: 'Posso correre?', fatta: true, risposta: 'Sì' }] }];
  const mappa = await leggiZip(zipEsportazione(d));
  const nomi = [...mappa.keys()];
  assert.ok(nomi.some(n => n.endsWith('/agenda.csv')), 'agenda.csv solo dove ci sono appuntamenti');
  assert.equal(nomi.filter(n => n.endsWith('/agenda.csv')).length, 1);
  const csv = new TextDecoder().decode(mappa.get(nomi.find(n => n.endsWith('/agenda.csv'))));
  assert.match(csv, /Cardiologo/);
  assert.match(csv, /Impegnativa, digiuno/);
  assert.match(csv, /\[x\] Posso correre\? → Sì/);
  const e = leggiEsportazione(mappa);
  assert.equal(e.profili[0].appuntamenti[0].titolo, 'Cardiologo');
  assert.deepEqual(e.profili[1].appuntamenti, []);
  assert.equal(riepilogoImport(e.profili).appuntamenti, 1);
});
