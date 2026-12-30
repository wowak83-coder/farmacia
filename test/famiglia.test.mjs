import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuovoCodice, normalizzaCodice, codiceDaUrl, testoInvito, statoInvito, elencoMembri, restaMembro, nomeVisibile, ALFABETO } from '../famiglia.js';
import * as FAM from '../famiglia.js';

test('codici di invito', () => {
  const c = nuovoCodice();
  assert.match(c, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(nuovoCodice(n => new Uint8Array(n).fill(255)), ALFABETO[255 % 32].repeat(8));
  assert.equal(normalizzaCodice(' abcd-2345 '), 'ABCD2345');
  assert.equal(normalizzaCodice('ABCD0345'), null);   // 0 non c'è
  assert.equal(normalizzaCodice('ABC'), null);
  assert.equal(codiceDaUrl('?invito=wxyz6789&x=1'), 'WXYZ6789');
  assert.equal(codiceDaUrl('?x=1'), null);
  // Stesso alfabeto delle regole: ^[A-HJ-NP-Z2-9]{8}$
  assert.ok([...ALFABETO].every(ch => /[A-HJ-NP-Z2-9]/.test(ch)) && ALFABETO.length === 32);
});

test('stato di un invito', () => {
  const inv = { owner: 'a', profiloId: 'p', usato: false, scade: { toMillis: () => 2000 } };
  assert.equal(statoInvito(null, { uid: 'b' }), 'non-trovato');
  assert.equal(statoInvito(inv, { uid: 'a', adessoMs: 1000 }), 'tuo');
  assert.equal(statoInvito(inv, { uid: 'b', adessoMs: 1000 }), 'ok');
  assert.equal(statoInvito(inv, { uid: 'b', adessoMs: 3000 }), 'scaduto');
  assert.equal(statoInvito({ ...inv, usato: true }, { uid: 'b', adessoMs: 1000 }), 'usato');
  assert.equal(statoInvito(inv, { uid: 'b', adessoMs: 1000, condivisi: [{ owner: 'a', profiloId: 'p' }] }), 'gia-membro');
});

test('testo, membri e nomi', () => {
  const t = testoInvito({ daNome: 'Fabrizio', nomeProfilo: 'Mamma', codice: 'ABCD2345', ruolo: 'modifica' });
  assert.ok(t.includes('ABCD2345') && t.includes('Mamma') && t.includes('modifica'));
  assert.deepEqual(elencoMembri({ membri: { x: 'lettura', y: 'modifica' }, membriNomi: { x: 'Zia', y: 'Anna' } }).map(m => m.nome), ['Anna', 'Zia']);
  assert.equal(restaMembro([{ id: 'p1', membri: { m: 'modifica' } }, { id: 'p2', membri: { m: 'lettura' } }], 'm', 'p1'), true);
  assert.equal(restaMembro([{ id: 'p1', membri: { m: 'modifica' } }], 'm', 'p1'), false);
  assert.equal(nomeVisibile({ email: 'luca.rossi@example.com' }), 'luca.rossi');
  assert.equal(nomeVisibile({ displayName: ' Luca ', email: 'x@y.it' }), 'Luca');
});

test('allineaMembriCasa: chi vive in casa è in ogni profilo con modifica', () => {
  const profili = [
    { id: 'p1', membri: { m1: 'modifica' }, membriNomi: { m1: 'Marco' } },
    { id: 'p2', membri: { m1: 'lettura', s: 'lettura' } },
    { id: 'p3' },
  ];
  assert.deepEqual(FAM.allineaMembriCasa(profili, [{ uid: 'm1', nome: 'Marco' }]), [
    { profiloId: 'p2', campi: { 'membri.m1': 'modifica', 'membriNomi.m1': 'Marco' } },
    { profiloId: 'p3', campi: { 'membri.m1': 'modifica', 'membriNomi.m1': 'Marco' } },
  ]);
  assert.deepEqual(FAM.allineaMembriCasa(profili, []), []);
  assert.match(FAM.testoInvitoCasa({ daNome: 'Anna', codice: 'ABCD2345' }), /Anna ti invita nella sua casa.*ABCD2345/s);
});
