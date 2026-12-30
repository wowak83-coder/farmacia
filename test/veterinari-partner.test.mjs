import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as VP from '../veterinari-partner.js';

const milano = { lat: 45.4642, lon: 9.19 };
const dati = { partner: [
  { id: 'a', nome: 'Ambulatorio A', comune: 'Milano', lat: 45.47, lon: 9.2, telefono: '02 1234567' },
  { id: 'b', nome: 'Clinica B', comune: 'Monza', lat: 45.584, lon: 9.274, whatsapp: '333 1234567' },     // ~14 km
  { id: 'c', nome: 'Clinica C', comune: 'Pavia', lat: 45.185, lon: 9.155, email: 'c@esempio.it' },        // ~31 km
  { id: 'd', nome: 'Vicinissimo', lat: 45.4645, lon: 9.1905, telefono: '+39 02 7654321' },
  { id: 'a', nome: 'Doppione', lat: 45.47, lon: 9.2, telefono: '02 1' },
  { id: 'e', nome: 'Senza recapiti', lat: 45.47, lon: 9.2 },
  { id: 'f', nome: 'Fuori Italia', lat: 48.85, lon: 2.35, telefono: '02 1234567' },
  { id: 'g', nome: '', lat: 45.47, lon: 9.2, telefono: '02 1234567' },
  { nome: 'Senza id', lat: 45.47, lon: 9.2, telefono: '02 1234567' },
] };

test('veterinari partner (F-33): solo voci complete', () => {
  const l = VP.pulisciVeterinari(dati);
  assert.deepEqual(l.map(v => v.id), ['a', 'b', 'c', 'd']);
  assert.equal(l[0].telefono, '+39021234567');
  assert.deepEqual(VP.pulisciVeterinari({ partner: 'no' }), []);
  assert.deepEqual(VP.pulisciVeterinari(null), []);
});

test('veterinari partner: solo vicini, al massimo 2, dal più vicino', () => {
  const l = VP.pulisciVeterinari(dati);
  const v = VP.veterinariVicini(l, milano);
  assert.deepEqual(v.map(x => x.id), ['d', 'a']);
  assert.ok(v[0].km < v[1].km);
  assert.deepEqual(VP.veterinariVicini(l, milano, { quanti: 5 }).map(x => x.id), ['d', 'a', 'b'], 'Monza entro 15 km, Pavia no');
  assert.deepEqual(VP.veterinariVicini(l, { lat: 41.9, lon: 12.5 }), [], 'a Roma nessuno');
  assert.deepEqual(VP.veterinariVicini(l, null), []);
  assert.deepEqual(VP.veterinariVicini([], milano), []);
});

test('veterinari partner: il contatto salvato si riconosce dai recapiti', () => {
  const l = VP.pulisciVeterinari(dati);
  const salvato = VP.contattoDaPartner(l[0]);
  assert.equal(salvato.nome, 'Ambulatorio A');
  assert.equal(salvato.indirizzo, 'Milano');
  assert.equal(VP.partnerDelContatto(l, salvato)?.id, 'a');
  assert.equal(VP.partnerDelContatto(l, { nome: 'Altro', telefono: '021234567' })?.id, 'a', 'stesso numero scritto diverso');
  assert.equal(VP.partnerDelContatto(l, { whatsapp: '+393331234567' })?.id, 'b');
  assert.equal(VP.partnerDelContatto(l, { email: 'C@Esempio.it' })?.id, 'c');
  assert.equal(VP.partnerDelContatto(l, { nome: 'Ambulatorio A' }), null, 'il solo nome non basta');
  assert.equal(VP.partnerDelContatto(l, null), null);
});

test('partner-veterinari.json: valido, ogni voce completa', () => {
  const d = JSON.parse(readFileSync(new URL('../partner-veterinari.json', import.meta.url)));
  assert.ok(Array.isArray(d.partner));
  assert.equal(VP.pulisciVeterinari(d).length, d.partner.length, 'una voce è incompleta: vedi PARTNER.md');
});
