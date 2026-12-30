import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuovaChiave, decifra } from '../cripto.js';
import * as P from '../protezione.js';

const k = await nuovaChiave();
const terapia = { nome: 'Cura del mal di schiena', note: 'dopo i pasti', cronica: false, inizio: '2026-12-01', fine: '2026-12-31', attiva: true,
  medicinali: [{ medId: 'm1', nome: 'Farmaco A', posDosi: 2, posQxDose: 1, posIstr: 'a stomaco pieno', alarms: ['08:00', '20:00'] }],
  prese: { '2026-12-20': ['m1@08:00'] }, createdAt: 1 };

test('percorsi', () => {
  assert.equal(P.tipoDaPercorso('users/u/profili/p'), 'profilo');
  assert.equal(P.tipoDaPercorso('users/u/profili/p/terapie/t'), 'terapia');
  assert.equal(P.tipoDaPercorso('users/u/armadietto/m'), 'armadio');
  assert.equal(P.tipoDaPercorso('users/u/armadietto'), null);
  assert.equal(P.tipoDaPercorso('users/u/profili/p/uso/x'), null);
  assert.equal(P.tipoDaPercorso('inviti/x'), null);
});

test('terapia: orari e prese in chiaro, nomi e istruzioni cifrati, andata e ritorno', async () => {
  const c = await P.chiudi('terapia', k, { id: 't1', ...terapia });
  assert.equal(JSON.stringify(c).includes('Farmaco A'), false);
  assert.equal(JSON.stringify(c).includes('schiena'), false);
  assert.equal(JSON.stringify(c).includes('stomaco'), false);
  assert.deepEqual(c.medicinali, [{ medId: 'm1', posDosi: 2, posQxDose: 1, alarms: ['08:00', '20:00'] }]);
  assert.deepEqual(c.prese, terapia.prese);
  assert.equal(c.id, undefined);
  assert.deepEqual(await P.apri('terapia', k, c), terapia);
});

test('aggiornamenti parziali', async () => {
  const c = await P.chiudi('terapia', k, terapia);
  const aperta = await P.apri('terapia', k, c);
  // solo scheletro: passa così com'è, niente cif
  assert.deepEqual(await P.modifica('terapia', k, aperta, { attiva: false, 'prese.2026-12-21': ['x'] }), { attiva: false, 'prese.2026-12-21': ['x'] });
  // cambia il nome: cif riscritto con il resto invariato
  const m = await P.modifica('terapia', k, aperta, { nome: 'Nuovo nome', attiva: false });
  assert.equal(m.attiva, false); assert.equal(m.nome, undefined);
  assert.deepEqual(await P.apri('terapia', k, { ...c, ...m }), { ...terapia, nome: 'Nuovo nome', attiva: false });
  // cambia la lista dei farmaci: scheletro della lista + cif con i nomi nuovi
  const meds = [{ medId: 'm2', nome: 'Farmaco B', posDosi: 1, posQxDose: 2, posIstr: '', alarms: ['09:00'] }];
  const m2 = await P.modifica('terapia', k, aperta, { medicinali: meds });
  assert.deepEqual(m2.medicinali, [{ medId: 'm2', posDosi: 1, posQxDose: 2, alarms: ['09:00'] }]);
  assert.deepEqual((await P.apri('terapia', k, { ...c, ...m2 })).medicinali, meds);
  await assert.rejects(P.modifica('profilo', k, {}, { 'emergenza.allergie': 'x' }), /non supportato/);
});

test('farmaco e profilo: campi nuovi cifrati per prudenza; dati non protetti invariati', async () => {
  const med = { nome: 'Farmaco A', principio: 'X', quantita: 20, scadenza: '2027-01', campoNuovo: 'segreto' };
  const c = await P.chiudi('medicinale', k, med);
  assert.deepEqual(Object.keys(c).sort(), ['cif', 'quantita', 'scadenza']);
  assert.deepEqual(await P.apri('medicinale', k, c), med);
  const prof = { nome: 'Mamma', colore: '#112233', tipo: 'persona', emergenza: { allergie: 'penicillina' }, membri: { u2: 'modifica' }, _owner: 'u' };
  const cp = await P.chiudi('profilo', k, prof);
  assert.deepEqual(Object.keys(cp).sort(), ['cif', 'colore', 'membri', 'tipo']);
  assert.deepEqual(await P.apri('profilo', k, cp), { nome: 'Mamma', colore: '#112233', tipo: 'persona', emergenza: { allergie: 'penicillina' }, membri: { u2: 'modifica' } });
  assert.deepEqual(await P.apri('medicinale', null, { nome: 'In chiaro' }), { nome: 'In chiaro' });
});

test('documento: nome dei file cifrato, percorso e dimensione in chiaro', async () => {
  const d = { titolo: 'Referto', tipo: 'referto', data: '2026-12-01', allegati: [{ id: 'a1', path: 'users/u/x.jpg', tipo: 'img', nome: 'esame sangue.jpg', dimensione: 1000 }] };
  const c = await P.chiudi('documento', k, d);
  assert.deepEqual(c.allegati, [{ id: 'a1', path: 'users/u/x.jpg', tipo: 'img', dimensione: 1000 }]);
  assert.deepEqual(await P.apri('documento', k, c), d);
});

test('motivo delle prese al bisogno cifrato voce per voce, voce originale per arrayRemove', async () => {
  const voce = await P.chiudiMotivo(k, { m: 'm1', q: 1, ts: 5, motivo: 'mal di testa' });
  assert.equal(voce.motivo.startsWith('c1.'), true);
  assert.equal(await decifra(k, voce.motivo), 'mal di testa');
  const t = await P.apri('terapia', k, { attiva: true, bisogno: { '2026-12-20': [voce, { m: 'm1', q: 1, ts: 6 }] } });
  assert.equal(t.bisogno['2026-12-20'][0].motivo, 'mal di testa');
  assert.equal(t.bisogno['2026-12-20'][0]._raw, voce);
  assert.equal(Object.keys(t.bisogno['2026-12-20'][0]).includes('_raw'), false);
  assert.deepEqual(await P.chiudiMotivo(k, { m: 'x', q: 1, ts: 1 }), { m: 'x', q: 1, ts: 1 });
});

test('modifica: TOGLI elimina un campo cifrato', async () => {
  const att = { nome: 'A', note: 'x', quantita: 3 };
  const m = await P.modifica('medicinale', k, att, { note: P.TOGLI });
  const letto = await P.apri('medicinale', k, { quantita: 3, ...m });
  assert.equal(letto.note, undefined);
  assert.equal(letto.nome, 'A');
});

test('armadio: sezione, copie e scorte in chiaro, nome e note cifrati', async () => {
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const dati = { nome: 'Tachipirina', note: 'dopo cena', sezione: 'farmaco', copie: ['p1', 'p2'], quantita: 20, unita: 'compresse', scorteTs: 5 };
  const chiuso = await P.chiudi('armadio', k, dati);
  assert.equal(chiuso.nome, undefined); assert.equal(chiuso.note, undefined);
  assert.equal(chiuso.sezione, 'farmaco'); assert.deepEqual(chiuso.copie, ['p1', 'p2']); assert.equal(chiuso.quantita, 20);
  assert.equal(typeof chiuso.cif, 'string');
  assert.deepEqual(await P.apri('armadio', k, chiuso), dati);
});
