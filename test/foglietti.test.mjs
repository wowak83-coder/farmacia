// Prove della copia dei foglietti sul telefono (foglietti.js) con un Filesystem finto.
// Uso: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const F = await import('../foglietti.js');

const URL1 = 'https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/1234/farmaci/012745/stampati?ts=FI';
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3]);
let file, scritture;
const fs = {
  readFile: async ({ path }) => { if (!(path in file)) throw new Error('manca'); return { data: file[path] }; },
  writeFile: async ({ path, data }) => { file[path] = data; scritture++; },
  deleteFile: async ({ path }) => { delete file[path]; },
  rmdir: async () => { file = {}; },
};
beforeEach(() => { for (const k in mem) delete mem[k]; file = {}; scritture = 0; });

test('chiave dal link AIFA', () => {
  assert.equal(F.chiaveFoglietto(URL1), '1234-012745');
  assert.equal(F.chiaveFoglietto('https://example.com/x.pdf'), null);
});

test('la seconda apertura usa la copia salvata senza scaricare', async () => {
  let scaricati = 0;
  const scarica = async () => { scaricati++; return PDF; };
  const a = await F.apriConCache(URL1, scarica, fs);
  assert.deepEqual([...a.bytes], [...PDF]);
  const b = await F.apriConCache(URL1, scarica, fs);
  assert.equal(scaricati, 1);
  assert.deepEqual([...b.bytes], [...PDF]);
  assert.equal(b.salvatoIl, undefined);
});

test('dopo 30 giorni riscarica; se AIFA non risponde mostra la copia vecchia con la data', async () => {
  await F.apriConCache(URL1, async () => PDF, fs);
  const ind = JSON.parse(mem.farm_fogli);
  const vecchia = Date.now() - 31 * 86400000;
  ind['1234-012745'].ts = vecchia;
  mem.farm_fogli = JSON.stringify(ind);
  const r = await F.apriConCache(URL1, async () => { throw new Error('offline'); }, fs);
  assert.equal(r.salvatoIl, vecchia);
  const nuovo = new Uint8Array([0x25, 0x50, 0x44, 0x46, 9]);
  const r2 = await F.apriConCache(URL1, async () => nuovo, fs);
  assert.deepEqual([...r2.bytes], [...nuovo]);
  assert.ok(F.fresco(JSON.parse(mem.farm_fogli)['1234-012745']));
});

test('senza copia e senza rete l\'errore arriva a chi apre (che apre il browser)', async () => {
  await assert.rejects(F.apriConCache(URL1, async () => { throw new Error('offline'); }, fs), /offline/);
});

test('se il sistema ha svuotato la cache riscarica', async () => {
  await F.apriConCache(URL1, async () => PDF, fs);
  file = {};
  let scaricati = 0;
  await F.apriConCache(URL1, async () => { scaricati++; return PDF; }, fs);
  assert.equal(scaricati, 1);
});

test('oltre il limite toglie i foglietti aperti meno di recente', () => {
  const ind = {};
  for (let i = 0; i < F.MAX_FILE + 2; i++) ind['k' + i] = { ts: i, usato: i, bytes: 10 };
  assert.deepEqual(F.daTogliere(ind, 'k0'), ['k1', 'k2']);
  assert.deepEqual(F.daTogliere({ a: { ts: 1, bytes: F.MAX_BYTES }, b: { ts: 2, bytes: 5 } }, 'b'), ['a']);
});

test('uscendo dall\'account la cache si svuota', async () => {
  await F.apriConCache(URL1, async () => PDF, fs);
  await F.svuotaFoglietti(fs);
  assert.equal(mem.farm_fogli, undefined);
  assert.deepEqual(file, {});
});
