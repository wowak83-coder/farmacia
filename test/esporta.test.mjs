import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, creaZip, csv, nomeSicuro, fileEsportazione } from '../esporta.js';

test('crc32 come da standard', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});

test('csv con punto e virgola, virgolette e BOM', () => {
  const s = csv([{ a: 'x;y', b: 'di "lui"', c: ['1', '2'] }], [['a', 'A'], ['b', 'B'], ['c', 'C']]);
  assert.equal(s, '﻿A;B;C\r\n"x;y";"di ""lui""";1, 2\r\n');
});

test('nomi di file sicuri', () => {
  assert.equal(nomeSicuro('Papà / Nonno'), 'Papa-Nonno');
  assert.equal(nomeSicuro(''), 'senza-nome');
  assert.ok(!nomeSicuro('a/b\\c').includes('/'));
});

test('esportazione completa: ZIP valido con dati e cartelle per profilo', () => {
  const { file, cartellaDi } = fileEsportazione([
    { profilo: { id: 'p1', nome: 'Io' }, medicinali: [{ nome: 'Tachipirina', quantita: 10 }], terapie: [{ nome: 'Febbre', medicinali: [{ nome: 'Tachipirina', posDosi: 2, posQxDose: 1, alarms: ['08:00'] }] }], documenti: [] },
    { profilo: { id: 'p2', nome: 'Io' }, medicinali: [], terapie: [], documenti: [{ titolo: 'Ricetta', allegati: [{}] }] },
  ], { adesso: new Date(2026, 11, 12) });
  assert.deepEqual(cartellaDi, { p1: 'Io', p2: 'Io-2' });
  file.push({ nome: 'Io/documenti/foto.jpg', dati: new Uint8Array([1, 2, 3]) });
  const zip = creaZip(file, new Date(2026, 11, 12, 10, 30));
  const dir = mkdtempSync(join(tmpdir(), 'zip-'));
  writeFileSync(join(dir, 'x.zip'), zip);
  let elenco;
  try { elenco = execFileSync('python3', ['-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print("\\n".join(z.namelist()))', join(dir, 'x.zip')]).toString(); }
  catch (e) { if (e.code === 'ENOENT') return; throw e; }
  assert.deepEqual(elenco.trim().split('\n'), ['LEGGIMI.txt', 'cerottino-dati.json', 'Io/farmaci.csv', 'Io/terapie.csv', 'Io/documenti.csv',
    'Io-2/farmaci.csv', 'Io-2/terapie.csv', 'Io-2/documenti.csv', 'Io/documenti/foto.jpg']);
  const json = JSON.parse(file.find(f => f.nome === 'cerottino-dati.json').dati);
  assert.equal(json.profili[0].terapie[0].nome, 'Febbre');
});
test('niente cartelle che risalgono', () => {
  assert.equal(nomeSicuro('..'), 'senza-nome');
  assert.ok(!nomeSicuro('../../etc').startsWith('.'));
});

import { senzaFamiglia, fileEsportazione as fe2 } from '../esporta.js';
test('BUG-47: la copia e l\'importazione non portano i familiari del profilo', () => {
  const profilo = { id: 'p1', nome: 'Mamma', membri: { B: 'modifica' }, membriNomi: { B: 'Bea' }, invito: 'ABCD2345', colore: '#1F6F55' };
  assert.deepEqual(senzaFamiglia(profilo), { id: 'p1', nome: 'Mamma', colore: '#1F6F55' });
  const { file } = fe2([{ profilo, medicinali: [], terapie: [], documenti: [] }]);
  const json = file.find(f => f.nome === 'cerottino-dati.json').dati;
  assert.equal(/membri|Bea|ABCD2345/.test(json), false);
});

test('CSV: le formule non partono in Excel (LIM-071)', async () => {
  const { csv } = await import('../esporta.js');
  const out = csv([{ a: '=HYPERLINK("x")', b: '+39 333', c: -2, d: '@SUM(A1)' }], [['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']]);
  const riga = out.split('\r\n')[1];
  assert.equal(riga, `"'=HYPERLINK(""x"")";'+39 333;-2;'@SUM(A1)`);
});

test('import: file modificato a mano non rompe terapie e agenda (LIM-067)', async () => {
  const { leggiEsportazione } = await import('../esporta.js');
  const j = { formato: 'cerottino-esportazione', versione: 1, profili: [{ nome: 'Io',
    terapie: [{ id: 't1', nome: 'X' }],
    appuntamenti: [{ id: 'a1', data: '2027-01-10', ora: '25:00', domande: 'una stringa' }, { id: 'a2', data: 'boh' }] }] };
  const mappa = new Map([['cerottino-dati.json', new TextEncoder().encode(JSON.stringify(j))]]);
  const e = leggiEsportazione(mappa);
  assert.ok(Number.isFinite(e.profili[0].terapie[0].createdAt));
  assert.equal(e.profili[0].appuntamenti.length, 1);
  assert.equal(e.profili[0].appuntamenti[0].ora, '');
  assert.deepEqual(e.profili[0].appuntamenti[0].domande, []);
  const v0 = new Map([['cerottino-dati.json', new TextEncoder().encode(JSON.stringify({ ...j, versione: 0 }))]]);
  assert.throws(() => leggiEsportazione(v0), /non riconosciuta/);
});
