// F-07: email dell'account con i link di www.cerottino.it (functions/email-account.js + credenziali.inviaEmailAccount).
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkNostro, testoEmail, emailValida, puoInviare } from '../functions/email-account.js';
import { inviaEmailAccount, leggiAzione } from '../credenziali.js';

const FB = 'https://farmacia-di-casa-eu.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=ABC_123-x&apiKey=K1&continueUrl=https%3A%2F%2Fwww.cerottino.it%2Flogin.html&lang=en';

test('il link punta ad azione.html con lo stesso codice', () => {
  const l = linkNostro(FB, 'reset');
  const u = new URL(l);
  assert.equal(u.origin + u.pathname, 'https://www.cerottino.it/azione.html');
  assert.equal(u.searchParams.get('oobCode'), 'ABC_123-x');
  assert.equal(u.searchParams.get('mode'), 'resetPassword');
  assert.equal(u.searchParams.get('lang'), 'it');
  const a = leggiAzione(u.search);
  assert.equal(a.mode, 'resetPassword');
  assert.equal(a.oobCode, 'ABC_123-x');
});

test('link senza codice: errore', () => {
  assert.throws(() => linkNostro('https://x.firebaseapp.com/__/auth/action?mode=verifyEmail', 'verifica'));
});

test('testo dell\'email: italiano, link presente, niente HTML iniettato', () => {
  const t = testoEmail('cambio', 'https://www.cerottino.it/azione.html?a=1&b=2', { nuova: '<b>x@y.it</b>' });
  assert.match(t.subject, /Cerottino/);
  assert.ok(t.text.includes('https://www.cerottino.it/azione.html?a=1&b=2'));
  assert.ok(t.html.includes('a=1&amp;b=2'));
  assert.ok(!t.html.includes('<b>x@y.it</b>'));
  for (const tipo of ['verifica', 'reset']) assert.ok(testoEmail(tipo, 'https://l').html.includes('href="https://l"'));
  assert.throws(() => testoEmail('altro', 'https://l'));
});

test('email valida', () => {
  assert.ok(emailValida('mario.rossi@example.test'));
  assert.ok(!emailValida('mario'));
  assert.ok(!emailValida('a b@c.it'));
  assert.ok(!emailValida(null));
});

test('limite: 1 al minuto, 5 all\'ora', () => {
  const t0 = 10_000_000;
  assert.ok(puoInviare([], t0));
  assert.ok(!puoInviare([t0 - 30_000], t0));
  assert.ok(puoInviare([t0 - 61_000], t0));
  const cinque = [1, 2, 3, 4, 5].map(i => t0 - i * 600_000 + 1);
  assert.ok(!puoInviare(cinque, t0));
  assert.ok(puoInviare(cinque.map(x => x - 3_600_000), t0));
});

const risposta = (ok, corpo) => async () => ({ ok, json: async () => corpo });

test('inviaEmailAccount: true se la funzione risponde ok, con il token', async () => {
  let visto;
  const fa = async (url, o) => { visto = { url, o }; return { ok: true, json: async () => ({ result: { ok: true } }) }; };
  const utente = { getIdToken: async () => 'TOK' };
  assert.equal(await inviaEmailAccount('verifica', { utente }, fa), true);
  assert.match(visto.url, /^https:\/\/europe-west1-farmacia-di-casa-eu\.cloudfunctions\.net\/emailAccount$/);
  assert.equal(visto.o.headers.Authorization, 'Bearer TOK');
  assert.deepEqual(JSON.parse(visto.o.body).data.tipo, 'verifica');
});

test('inviaEmailAccount: false (si usa Firebase) se la funzione manca o fallisce', async () => {
  assert.equal(await inviaEmailAccount('reset', { email: 'a@b.it' }, risposta(false, { error: { status: 'FAILED_PRECONDITION' } })), false);
  assert.equal(await inviaEmailAccount('reset', { email: 'a@b.it' }, risposta(false, 'not json')), false);
  assert.equal(await inviaEmailAccount('reset', { email: 'a@b.it' }, async () => { throw new TypeError('rete'); }), false);
});

test('inviaEmailAccount: troppe richieste è un errore, non si ripiega', async () => {
  await assert.rejects(inviaEmailAccount('reset', { email: 'a@b.it' }, risposta(false, { error: { status: 'RESOURCE_EXHAUSTED' } })),
    e => e.code === 'auth/too-many-requests');
});

test('mittente: nome e indirizzo comunque sia scritto SMTP_FROM', async () => {
  const { mittente } = await import('../functions/email-account.js');
  const atteso = { name: 'Cerottino', address: 'noreply@cerottino.it' };
  for (const s of ['Cerottino <noreply@cerottino.it>', '"Cerottino" <noreply@cerottino.it>', "'Cerottino <noreply@cerottino.it>'",
    ' Cerottino  <noreply@cerottino.it> ', 'noreply@cerottino.it', 'Cerottino noreply@cerottino.it', '"Cerottino <noreply@cerottino.it>"'])
    assert.deepEqual(mittente(s), atteso, s);
  assert.deepEqual(mittente(''), atteso);
  assert.deepEqual(mittente('Cerottino'), atteso);
});
