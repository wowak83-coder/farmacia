import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailValida, normalizzaEmail, problemiPassword, passwordValida, forzaPassword, messaggioErrore,
  metodiAccesso, metodoPerConferma, serveVerifica, nomeMetodo, leggiAzione, URL_RITORNO } from '../credenziali.js';

test('email: forma valida, spazi e maiuscole tolti', () => {
  assert.equal(normalizzaEmail('  Mario.Rossi@Gmail.COM '), 'mario.rossi@gmail.com');
  assert.ok(emailValida('mario.rossi@gmail.com'));
  assert.ok(emailValida(' info@cerottino.it '));
  assert.ok(emailValida('a+b@sub.dominio.it'));
  for (const e of ['', 'mario', 'mario@', '@gmail.com', 'mario@gmail', 'mario rossi@gmail.com', 'mario@@gmail.com', 'mario@gmail..com', null])
    assert.equal(emailValida(e), false, String(e));
});

test('password: lunghezza, lettere + numero/simbolo, niente password comuni', () => {
  assert.ok(passwordValida('Tachipirina1'));
  assert.ok(passwordValida('armadio-verde'));
  assert.ok(passwordValida('caffè!mattina'));
  assert.deepEqual(problemiPassword('abc1'), ['Almeno 8 caratteri']);
  assert.ok(problemiPassword('abcdefgh').includes('Lettere e almeno un numero o un simbolo'));
  assert.ok(problemiPassword('12345678').includes('Lettere e almeno un numero o un simbolo'));
  assert.ok(problemiPassword('Password123').includes('È una password troppo comune'));
  assert.ok(problemiPassword('Cerottino1').includes('È una password troppo comune'));
  assert.ok(problemiPassword(' spazio123').includes('Niente spazi all\'inizio o alla fine'));
  assert.ok(problemiPassword('x'.repeat(129) + '1').includes('Al massimo 128 caratteri'));
  assert.equal(passwordValida(''), false);
  assert.equal(passwordValida(undefined), false);
});

test('password: non deve contenere il nome dell\'email', () => {
  assert.ok(problemiPassword('fabrizio2026', 'Fabrizio@cerottino.it').includes('Non usare il tuo indirizzo email'));
  assert.ok(passwordValida('fabrizio2026', 'mario@cerottino.it'));
  assert.ok(passwordValida('abc12345xyz', 'abc@x.it'));   // nomi brevi (< 4) non contano
});

test('forza della password', () => {
  assert.equal(forzaPassword(''), 0);
  assert.equal(forzaPassword('abc'), 1);
  assert.equal(forzaPassword('armadio1'), 2);
  assert.equal(forzaPassword('armadio1verde'), 3);
  assert.equal(forzaPassword('Armadio1verde!'), 4);
});

test('messaggi di errore in italiano, con un testo di riserva', () => {
  assert.match(messaggioErrore({ code: 'auth/invalid-credential' }), /Email o password non corretti/);
  assert.match(messaggioErrore('auth/email-already-in-use'), /Esiste già un account/);
  assert.match(messaggioErrore({ code: 'auth/too-many-requests' }), /Troppi tentativi/);
  assert.match(messaggioErrore({ code: 'auth/qualcosa-di-nuovo' }), /Riprova/);
  assert.match(messaggioErrore(null), /Riprova/);
});

test('metodi di accesso: ordinati, senza doppioni', () => {
  assert.deepEqual(metodiAccesso([{ providerId: 'google.com' }, { providerId: 'password' }, { providerId: 'google.com' }]), ['password', 'google.com']);
  assert.deepEqual(metodiAccesso(null), []);
  assert.equal(nomeMetodo('apple.com'), 'Apple');
  assert.equal(nomeMetodo('password'), 'Email e password');
});

test('metodo per confermare l\'identità', () => {
  const pd = [{ providerId: 'google.com' }, { providerId: 'password' }];
  assert.equal(metodoPerConferma(pd, 'google.com'), 'google.com');
  assert.equal(metodoPerConferma(pd, 'password'), 'password');
  assert.equal(metodoPerConferma(pd, 'apple.com'), 'password');   // non più collegato: il primo
  assert.equal(metodoPerConferma([{ providerId: 'apple.com' }], undefined), 'apple.com');
  assert.equal(metodoPerConferma([], 'password'), '');
});

test('verifica email: solo per chi entra solo con la password', () => {
  assert.equal(serveVerifica({ providerData: [{ providerId: 'password' }], emailVerified: false }), true);
  assert.equal(serveVerifica({ providerData: [{ providerId: 'password' }], emailVerified: true }), false);
  assert.equal(serveVerifica({ providerData: [{ providerId: 'google.com' }], emailVerified: false }), false);
  assert.equal(serveVerifica({ providerData: [{ providerId: 'password' }, { providerId: 'google.com' }], emailVerified: false }), false);
  assert.equal(serveVerifica(null), false);
});

test('link nelle email: modalità note, ritorno solo verso Cerottino', () => {
  const a = leggiAzione('?mode=resetPassword&oobCode=ABC&apiKey=k&continueUrl=https%3A%2F%2Fwww.cerottino.it%2Flogin.html&lang=it');
  assert.deepEqual(a, { mode: 'resetPassword', oobCode: 'ABC', continua: 'https://www.cerottino.it/login.html', lang: 'it' });
  assert.equal(leggiAzione('?mode=verifyEmail&oobCode=X&continueUrl=https%3A%2F%2Fevil.example%2F').continua, URL_RITORNO);
  assert.equal(leggiAzione('?mode=verifyEmail&oobCode=X&continueUrl=http%3A%2F%2Fwww.cerottino.it%2F').continua, URL_RITORNO);
  assert.equal(leggiAzione('?mode=verifyEmail&oobCode=X').continua, URL_RITORNO);
  assert.equal(leggiAzione('?mode=signIn&oobCode=X'), null);
  assert.equal(leggiAzione('?mode=verifyEmail'), null);
  assert.equal(leggiAzione(''), null);
});

test('la password non può contenere il nome dell\'email anche senza punti', () => {
  assert.ok(problemiPassword('mariorossi1', 'mario.rossi@example.com').includes('Non usare il tuo indirizzo email'));
  assert.ok(problemiPassword('Mario.Rossi!9', 'mario.rossi+test@example.com').includes('Non usare il tuo indirizzo email'));
  assert.ok(!problemiPassword('Girasole#42', 'mario.rossi@example.com').includes('Non usare il tuo indirizzo email'));
});
