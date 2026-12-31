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
  assert.deepEqual(PW.messaggioPush('2027-01-02T08:00'), { titolo: 'Cerottino', testo: PW.TESTO_DOSE, tag: 'cerottino-dose' });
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
