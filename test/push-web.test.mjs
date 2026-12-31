// Promemoria push del sito (push-web.js): orari salvati, messaggi anonimi, iscrizioni valide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PW from '../push-web.js';

const d = (y, mo, g, h, mi) => ({ quando: new Date(y, mo - 1, g, h, mi) });

test('orariPush: un orario per minuto, ordinati, senza doppioni', () => {
  const o = PW.orariPush([d(2027, 1, 2, 20, 0), d(2027, 1, 2, 8, 0), d(2027, 1, 2, 8, 0), { quando: null }]);
  assert.deepEqual(o, ['2027-01-02T08:00', '2027-01-02T20:00']);
});

test('orariPush: oltre il massimo, l\'ultimo posto è "apri Cerottino" un minuto dopo', () => {
  const dosi = Array.from({ length: 10 }, (_, i) => d(2027, 1, 1 + i, 23, 59));
  const o = PW.orariPush(dosi, { max: 4 });
  assert.equal(o.length, 4);
  assert.deepEqual(o.slice(0, 3), ['2027-01-01T23:59', '2027-01-02T23:59', '2027-01-03T23:59']);
  assert.equal(o[3], 'A2027-01-04T00:00');   // passa al giorno dopo
});

test('messaggioPush: sempre anonimo, niente nomi', () => {
  assert.deepEqual(PW.messaggioPush('2027-01-02T08:00'), { titolo: 'Cerottino', testo: PW.TESTO_DOSE, tag: 'cerottino-dose', minuto: '2027-01-02T08:00' });
  assert.equal(PW.messaggioPush('R2027-01-02T08:00').minuto, undefined);   // "Presa" solo sulle dosi
  assert.equal(PW.messaggioPush('A2027-01-02T08:01').testo, PW.TESTO_APRI);
});

test('iscrizioneValida', () => {
  const buona = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'x'.repeat(87), auth: 'y'.repeat(22) } };
  assert.ok(PW.iscrizioneValida(buona));
  assert.ok(!PW.iscrizioneValida({ ...buona, endpoint: 'http://insicuro' }));
  assert.ok(!PW.iscrizioneValida({ endpoint: buona.endpoint }));
  assert.ok(!PW.iscrizioneValida(null));
});

test('chiaveInByte: base64url senza "=" → 65 byte per una chiave VAPID', () => {
  const k = PW.chiaveInByte('BLqti26Er8p0ewAe4cgAYQTDh8j9vBDYk063cgNQvhii7prHwTUPI8YQlnXeNp7UOUzaROpfKhatnK4SBCPk4kM');
  assert.equal(k.length, 65);
  assert.equal(k[0], 4);
});

test('minuto: ora locale', () => {
  assert.equal(PW.minuto(new Date(2027, 0, 5, 7, 3)), '2027-01-05T07:03');
});

test('orariPush: ricetta, Agenda e impegnative con la loro lettera, in ordine di orario, prima delle dosi in più', () => {
  const dosi = Array.from({ length: 10 }, (_, i) => d(2027, 1, 1 + i, 8, 0));
  const altri = [{ quando: new Date(2027, 0, 1, 9, 0), tipo: PW.TIPI.ricetta }, { quando: new Date(2027, 0, 1, 8, 0), tipo: PW.TIPI.agenda },
    { quando: new Date(2027, 0, 3, 10, 0), tipo: PW.TIPI.impegnativa }, { quando: new Date(2027, 0, 3, 10, 0), tipo: 'X' }];
  const o = PW.orariPush(dosi, { max: 6, altri });
  assert.deepEqual(o, ['2027-01-01T08:00', 'G2027-01-01T08:00', 'R2027-01-01T09:00', '2027-01-02T08:00', 'A2027-01-02T08:01', 'I2027-01-03T10:00']);
});

test('messaggioPush e vociDelMinuto: un testo anonimo per tipo', () => {
  assert.match(PW.messaggioPush('R2027-01-01T09:00').testo, /scorta/);
  assert.match(PW.messaggioPush('G2027-01-01T09:00').testo, /appuntamento in arrivo/);
  assert.match(PW.messaggioPush('P2027-01-01T09:00').testo, /da prenotare/);
  assert.match(PW.messaggioPush('I2027-01-01T09:00').testo, /impegnativa/);
  assert.match(PW.messaggioPush('E2027-01-01T09:00').testo, /Com'è andato/);
  assert.deepEqual(PW.vociDelMinuto('2027-01-01T09:00').sort(), ['2027-01-01T09:00', 'A2027-01-01T09:00', 'E2027-01-01T09:00', 'G2027-01-01T09:00', 'I2027-01-01T09:00', 'P2027-01-01T09:00', 'R2027-01-01T09:00']);
  for (const v of PW.vociDelMinuto('x')) assert.doesNotMatch(PW.messaggioPush(v).testo, /Oki|Mamma/);
});
