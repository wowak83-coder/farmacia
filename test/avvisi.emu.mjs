// Prova dell'avviso di dose saltata (F-03) con gli emulatori: regole di sorveglia/dispositivi e la Cloud Function.
// Non fa parte di "npm test". Per lanciarla:
//   cp avvisi.js calcoli.js functions/ && (cd functions && npm i)
//   npx firebase emulators:exec --only firestore --project demo-cerottino "node test/avvisi.emu.mjs"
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
const A = 'proprietario', B = 'figlio', C = 'estraneo';
const dbA = env.authenticatedContext(A).firestore(), dbB = env.authenticatedContext(B).firestore(), dbC = env.authenticatedContext(C).firestore();
let ok = 0; const prova = async (nome, p) => { await p; ok++; console.log('ok', nome); };

await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'users', A, 'profili', 'mamma'), { nome: 'Mamma', contato: true, createdAt: 1, membri: { [B]: 'lettura' } });
  await setDoc(doc(d, 'users', A, 'profili', 'mamma', 'terapie', 't1'), { nome: 'T', attiva: true, cronica: true, inizio: '2026-12-01',
    medicinali: [{ medId: 'm1', alarms: ['08:00', '20:00'] }], prese: { '2026-12-19': ['m1@20:00'] } });
});

// Regole
await prova('il proprietario sorveglia il suo profilo', assertSucceeds(setDoc(doc(dbA, 'users', A, 'sorveglia', `${A}_mamma`), { owner: A, profiloId: 'mamma', aggiornato: 1 })));
await prova('il familiare sorveglia il profilo che segue', assertSucceeds(setDoc(doc(dbB, 'users', B, 'sorveglia', `${A}_mamma`), { owner: A, profiloId: 'mamma', aggiornato: 1 })));
await prova('un estraneo no', assertFails(setDoc(doc(dbC, 'users', C, 'sorveglia', `${A}_mamma`), { owner: A, profiloId: 'mamma', aggiornato: 1 })));
await prova('id diverso da owner_profilo rifiutato', assertFails(setDoc(doc(dbB, 'users', B, 'sorveglia', 'x'), { owner: A, profiloId: 'mamma', aggiornato: 1 })));
await prova('non nella cartella di un altro', assertFails(setDoc(doc(dbC, 'users', B, 'sorveglia', `${A}_mamma`), { owner: A, profiloId: 'mamma', aggiornato: 1 })));
const tok = id => ({ token: 'tok-' + id, piattaforma: 'ios', aggiornato: 1 });
await prova('registra il telefono', assertSucceeds(setDoc(doc(dbB, 'users', B, 'dispositivi', 'a'.repeat(40)), tok('b1'))));
await prova('piattaforma sconosciuta rifiutata', assertFails(setDoc(doc(dbB, 'users', B, 'dispositivi', 'b'.repeat(40)), { ...tok('x'), piattaforma: 'web' })));
await prova('telefono di un altro: no', assertFails(setDoc(doc(dbC, 'users', B, 'dispositivi', 'c'.repeat(40)), tok('x'))));
await prova('nessuno legge avvisiInviati', assertFails(getDoc(doc(dbA, 'avvisiInviati', 'x'))));
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'users', A, 'dispositivi', 'd'.repeat(40)), tok('a1'));
  await setDoc(doc(d, 'users', A, 'dispositivi', 'e'.repeat(40)), tok('vecchio'));
  // C aveva sorveglia di prima (es. tolto dal profilo): la funzione non deve avvisarlo.
  await setDoc(doc(d, 'users', C, 'sorveglia', `${A}_mamma`), { owner: A, profiloId: 'mamma', aggiornato: 1 });
  await setDoc(doc(d, 'users', C, 'dispositivi', 'f'.repeat(40)), tok('c1'));
});

// Cloud Function
const { controllaDosiSaltate } = await import('../functions/index.js');
const inviati = [];
const finto = async m => { inviati.push(m); return { successCount: m.tokens.filter(t => t !== 'tok-vecchio').length,
  responses: m.tokens.map(t => t === 'tok-vecchio' ? { success: false, error: { code: 'messaging/registration-token-not-registered' } } : { success: true }) }; };
let r = await controllaDosiSaltate(new Date('2026-12-19T08:20'), finto);
await prova('alle 8:20 ancora niente', Promise.resolve(assert.equal(inviati.length, 0)));
r = await controllaDosiSaltate(new Date('2026-12-19T08:35'), finto);
await prova('alle 8:35 avvisati proprietario e familiare, non l\'estraneo', Promise.resolve(assert.deepEqual(inviati.map(m => m.tokens.sort().join(',')).sort(), ['tok-a1,tok-vecchio', 'tok-b1'])));
await prova('testo senza farmaco', Promise.resolve(assert.equal(inviati[0].notification.body, 'Mamma: la dose delle 08:00 non è ancora segnata come presa.')));
await prova('token non valido cancellato', (async () => {
  await env.withSecurityRulesDisabled(async c => assert.equal((await getDoc(doc(c.firestore(), 'users', A, 'dispositivi', 'e'.repeat(40)))).exists(), false)); })());
inviati.length = 0;
await controllaDosiSaltate(new Date('2026-12-19T08:40'), finto);
await prova('al giro dopo nessun doppione', Promise.resolve(assert.equal(inviati.length, 0)));
await controllaDosiSaltate(new Date('2026-12-19T20:35'), finto);
await prova('dose delle 20 segnata: niente avviso', Promise.resolve(assert.equal(inviati.length, 0)));
await prova('il familiare spegne l\'avviso', assertSucceeds(deleteDoc(doc(dbB, 'users', B, 'sorveglia', `${A}_mamma`))));
await controllaDosiSaltate(new Date('2026-12-20T08:35'), finto);
await prova('il giorno dopo avvisato solo il proprietario', Promise.resolve(assert.deepEqual(inviati.map(m => m.tokens.join(',')), ['tok-a1'])));
console.log(`\n${ok} prove superate`);
await env.cleanup();
process.exit(0);
