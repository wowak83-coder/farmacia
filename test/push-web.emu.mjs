// Promemoria del sito a sito chiuso (push-web.js): regole di users/{uid}/pushWeb e la Cloud Function promemoriaWeb.
// Fa parte di "npm run test:full" (blocco Regole). Per lanciarla da sola:
//   cp avvisi.js calcoli.js push-web.js functions/ && (cd functions && npm i)
//   npx firebase emulators:exec --only firestore --project demo-cerottino "node test/push-web.emu.mjs"
process.env.TZ = 'Europe/Rome';
process.env.GCLOUD_PROJECT = 'demo-cerottino';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, deleteDoc, getDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-cerottino',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
await env.clearFirestore();
const A = 'anna', B = 'bruno';
const dbA = env.authenticatedContext(A).firestore(), dbB = env.authenticatedContext(B).firestore();
let ok = 0; const prova = async (nome, p) => { await p; ok++; console.log('ok', nome); };

const iscr = (endpoint, orari) => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }, orari, aggiornato: 1 });
const ID1 = '1'.repeat(40), ID2 = '2'.repeat(40), ID3 = '3'.repeat(40);

// Regole
await prova('salva la propria iscrizione', assertSucceeds(setDoc(doc(dbA, 'users', A, 'pushWeb', ID1), iscr('https://push.example/a1', ['2027-01-02T08:00', 'R2027-01-02T09:00', 'G2027-01-02T20:00', '2027-01-02T20:00']))));
await prova('la rilegge', assertSucceeds(getDoc(doc(dbA, 'users', A, 'pushWeb', ID1))));
await prova('un altro non la legge', assertFails(getDoc(doc(dbB, 'users', A, 'pushWeb', ID1))));
await prova('un altro non la scrive', assertFails(setDoc(doc(dbB, 'users', A, 'pushWeb', ID2), iscr('https://push.example/x', []))));
await prova('id non valido rifiutato', assertFails(setDoc(doc(dbA, 'users', A, 'pushWeb', 'x'), iscr('https://push.example/a', []))));
await prova('indirizzo non https rifiutato', assertFails(setDoc(doc(dbA, 'users', A, 'pushWeb', ID2), iscr('http://push.example/a', []))));
await prova('campi in più rifiutati (niente nomi)', assertFails(setDoc(doc(dbA, 'users', A, 'pushWeb', ID2), { ...iscr('https://push.example/a', []), farmaco: 'Oki' })));
await prova('troppi orari rifiutati', assertFails(setDoc(doc(dbA, 'users', A, 'pushWeb', ID2), iscr('https://push.example/a', Array(301).fill('2027-01-02T08:00')))));
await prova('chiavi con campi in più rifiutate', assertFails(setDoc(doc(dbA, 'users', A, 'pushWeb', ID2), { ...iscr('https://push.example/a', []), keys: { p256dh: 'x', auth: 'y', altro: 'z' } })));
await prova('Bruno salva la sua', assertSucceeds(setDoc(doc(dbB, 'users', B, 'pushWeb', ID2), iscr('https://push.example/scaduta', ['2027-01-02T08:00']))));
await prova('Bruno ha anche un avviso "apri Cerottino"', assertSucceeds(setDoc(doc(dbB, 'users', B, 'pushWeb', ID3), iscr('https://push.example/b2', ['A2027-01-02T20:00']))));

// Cloud Function
const { mandaPromemoriaWeb } = await import('../functions/index.js');
const inviati = [];
const finto = async (s, testo, opz) => {
  if (s.endpoint.endsWith('/scaduta')) { const e = new Error('Gone'); e.statusCode = 410; throw e; }
  inviati.push({ a: s.endpoint, m: JSON.parse(testo), opz });
};
let r = await mandaPromemoriaWeb(new Date(2027, 0, 2, 7, 59, 30), finto);
await prova('alle 7:59 niente', Promise.resolve(assert.equal(inviati.length, 0)));
r = await mandaPromemoriaWeb(new Date(2027, 0, 2, 8, 0, 4), finto);
await prova('alle 8:00 la notifica ad Anna', Promise.resolve(assert.deepEqual(inviati.map(x => x.a), ['https://push.example/a1'])));
await prova('anonima', Promise.resolve(assert.deepEqual(inviati[0].m, { titolo: 'Cerottino', testo: 'È ora della tua terapia. Apri Cerottino per i dettagli.', tag: 'cerottino-dose', minuto: '2027-01-02T08:00' })));
await prova('scade dopo 30 minuti, urgente', Promise.resolve(assert.equal(inviati[0].opz.TTL, 1800) || assert.equal(inviati[0].opz.urgency, 'high')));
await prova('iscrizione scaduta (410) cancellata', (async () => {
  assert.equal(r.tolti, 1);
  await env.withSecurityRulesDisabled(async c => assert.equal((await getDoc(doc(c.firestore(), 'users', B, 'pushWeb', ID2))).exists(), false));
})());
inviati.length = 0;
await mandaPromemoriaWeb(new Date(2027, 0, 2, 20, 0, 10), finto);
await prova('alle 20:00 anche l\'avviso "apri Cerottino" di Bruno', Promise.resolve(assert.ok(
  inviati.some(x => x.a === 'https://push.example/b2' && x.m.tag === 'cerottino-apri'))));
await prova('alle 20:00 per Anna dose e appuntamento, due notifiche', Promise.resolve(assert.deepEqual(
  inviati.filter(x => x.a.endsWith('/a1')).map(x => x.m.tag).sort(), ['cerottino-agenda', 'cerottino-dose'])));
inviati.length = 0;
await mandaPromemoriaWeb(new Date(2027, 0, 2, 9, 0, 1), finto);
await prova('alle 9:00 la ricetta, anonima', Promise.resolve(assert.deepEqual(inviati.map(x => [x.a, x.m.testo]),
  [['https://push.example/a1', 'Una scorta sta per finire. Apri Cerottino per i dettagli.']])));
await prova('Anna toglie l\'iscrizione', assertSucceeds(deleteDoc(doc(dbA, 'users', A, 'pushWeb', ID1))));

// Avviso di dose saltata anche sul sito: la stessa notifica sui browser iscritti.
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'users', A, 'profili', 'nonno'), { nome: 'Nonno', createdAt: 1 });
  await setDoc(doc(d, 'users', A, 'profili', 'nonno', 'terapie', 't1'), { nome: 'T', attiva: true, cronica: true, inizio: '2026-12-01',
    medicinali: [{ medId: 'm1', alarms: ['08:00'] }] });
  await setDoc(doc(d, 'users', A, 'sorveglia', `${A}_nonno`), { owner: A, profiloId: 'nonno', aggiornato: 1 });
  await setDoc(doc(d, 'users', A, 'pushWeb', ID1), iscr('https://push.example/a-sito', []));
});
const { controllaDosiSaltate } = await import('../functions/index.js');
const web = [];
const nessunFcm = async m => ({ successCount: 0, responses: m.tokens.map(() => ({ success: true })) });
await controllaDosiSaltate(new Date(2027, 0, 3, 8, 35), nessunFcm, async (s, testo) => { web.push({ a: s.endpoint, m: JSON.parse(testo) }); });
await prova('dose saltata: notifica sul browser', Promise.resolve(assert.deepEqual(web.map(x => [x.a, x.m.titolo, x.m.testo, x.m.tag]),
  [['https://push.example/a-sito', 'Dose non segnata', 'Nonno: la dose delle 08:00 non è ancora segnata come presa.', 'cerottino-saltata']])));
web.length = 0;
await controllaDosiSaltate(new Date(2027, 0, 3, 8, 40), nessunFcm, async (s, testo) => { web.push(testo); });
await prova('una volta sola', Promise.resolve(assert.equal(web.length, 0)));
console.log(`\n${ok} prove superate`);
await env.cleanup();
process.exit(0);
