// Prova delle regole dell'armadietto di casa (F-32) con gli emulatori Firebase:
//   npx firebase emulators:exec --only firestore --project demo-cerottino "node test/regole-armadietto.emu.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { pianoMigrazione, operazioniMigrazione, trovaDoppioni } from '../armadietto.js';

const env = await initializeTestEnvironment({
  projectId: 'demo-cerottino',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
const A = 'proprietario', M = 'familiare', C = 'estraneo';
const db = u => env.authenticatedContext(u).firestore();
await env.withSecurityRulesDisabled(async c => {
  const f = c.firestore();
  await setDoc(doc(f, 'users', A), { consenso: { versione: 'v1' } });
  await setDoc(doc(f, 'users', A, 'profili', 'p1'), { nome: 'Io', contato: true, membri: { [M]: 'modifica' } });
  await setDoc(doc(f, 'users', A, 'profili', 'p2'), { nome: 'Compagna', contato: true });
  await setDoc(doc(f, 'users', A, 'profili', 'p1', 'medicinali', 'm1'), { nome: 'Sciroppo', aic: '012345678', quantita: 100, unita: 'ml' });
  await setDoc(doc(f, 'users', A, 'profili', 'p2', 'medicinali', 'm4'), { nome: 'Sciroppo', aic: '012345678', quantita: 50, unita: 'ml' });
  await setDoc(doc(f, 'users', A, 'profili', 'p2', 'terapie', 't2'), { nome: 'Tosse', medicinali: [{ medId: 'm4' }], prese: { '2026-12-29': ['m4@20:00'] } });
});
const ref = (d, id = 'x1') => doc(d, 'users', A, 'armadietto', id);
const med = { nome: 'Tachipirina', sezione: 'farmaco', quantita: 20, unita: 'compresse' };
let ok = 0; const prova = async (nome, p) => { await p; ok++; console.log('ok', nome); };

await prova('il proprietario aggiunge un farmaco', assertSucceeds(setDoc(ref(db(A)), med)));
await prova('e lo legge', assertSucceeds(getDocs(collection(db(A), 'users', A, 'armadietto'))));
await prova('sezione sconosciuta rifiutata', assertFails(setDoc(ref(db(A), 'x2'), { ...med, sezione: 'altro' })));
await prova('nome vuoto rifiutato', assertFails(setDoc(ref(db(A), 'x3'), { ...med, nome: '' })));
await prova('cifrato: solo cif', assertSucceeds(setDoc(ref(db(A), 'c1'), { sezione: 'farmaco', cif: 'c1.' + 'A'.repeat(60) })));
await prova('cifrato con nome in chiaro rifiutato', assertFails(setDoc(ref(db(A), 'c2'), { nome: 'x', cif: 'c1.' + 'A'.repeat(60) })));
await prova('un familiare (per ora) non legge', assertFails(getDoc(ref(db(M)))));
await prova('né scrive', assertFails(setDoc(ref(db(M), 'm'), med)));
await prova('estraneo non legge', assertFails(getDocs(collection(db(C), 'users', A, 'armadietto'))));
await prova('il proprietario elimina', assertSucceeds(deleteDoc(ref(db(A)))));
await prova('segno del passaggio sul documento utente', assertSucceeds(setDoc(doc(db(A), 'users', A), { armadietto: { v: 1, dal: 1, uniti: 0 } }, { merge: true })));
await prova('segno con campi in più rifiutato', assertFails(setDoc(doc(db(A), 'users', A), { armadietto: { v: 1, x: 1 } }, { merge: true })));
await prova('funzioni avanzate salvate', assertSucceeds(setDoc(doc(db(A), 'users', A), { avanzate: { seguire: true, protezione: false } }, { merge: true })));
await prova('funzioni avanzate con chiavi in più rifiutate', assertFails(setDoc(doc(db(A), 'users', A), { avanzate: { seguire: true, altro: 1 } }, { merge: true })));
await prova('funzioni avanzate non booleane rifiutate', assertFails(setDoc(doc(db(A), 'users', A), { avanzate: { seguire: 'si' } }, { merge: true })));

// Il passaggio vero, con le regole attive: copia nell'armadietto, unione del doppione, terapia ricollegata.
const profili = [
  { id: 'p1', medicinali: [{ id: 'm1', nome: 'Sciroppo', aic: '012345678', quantita: 100, unita: 'ml' }], terapie: [] },
  { id: 'p2', medicinali: [{ id: 'm4', nome: 'Sciroppo', aic: '012345678', quantita: 50, unita: 'ml' }],
    terapie: [{ id: 't2', medicinali: [{ medId: 'm4' }], prese: { '2026-12-29': ['m4@20:00'] } }] },
];
const piano = pianoMigrazione(profili, { unisci: new Set(trovaDoppioni(profili).map(g => g.chiave)), oggi: '2026-12-30' });
const ops = operazioniMigrazione(profili, piano, { adesso: 1 });
const d = db(A), b = writeBatch(d);
for (const o of ops) {
  const r = doc(d, 'users', A, ...o.percorso);
  if (o.op === 'set') b.set(r, o.dati); else if (o.op === 'delete') b.delete(r);
  else if (o.op === 'update') b.update(r, o.dati); else b.set(r, o.dati, { merge: true });
}
await prova('il passaggio passa le regole', assertSucceeds(b.commit()));
await env.withSecurityRulesDisabled(async c => {
  const f = c.firestore();
  const arm = { docs: (await getDocs(collection(f, 'users', A, 'armadietto'))).docs.filter(x => x.id !== 'c1') };
  arm.size = arm.docs.length;
  const t2 = (await getDoc(doc(f, 'users', A, 'profili', 'p2', 'terapie', 't2'))).data();
  const vecchio = await getDoc(doc(f, 'users', A, 'profili', 'p2', 'medicinali', 'm4'));
  const nuovo = (await getDoc(doc(f, 'users', A, 'profili', 'p2', 'medicinali', 'm1'))).data();
  const u = (await getDoc(doc(f, 'users', A))).data();
  if (arm.size !== 1 || arm.docs[0].data().quantita !== 150) throw new Error('armadietto: ' + arm.size);
  if (t2.medicinali[0].medId !== 'm1' || t2.prese['2026-12-29'][0] !== 'm1@20:00') throw new Error('terapia non ricollegata');
  if (vecchio.exists() || nuovo?.quantita !== 150) throw new Error('profilo p2 non aggiornato');
  if (u.armadietto?.v !== 1 || u.consenso?.versione !== 'v1') throw new Error('segno o consenso');
  ok++; console.log('ok dati dopo il passaggio');
});
console.log(`\n${ok} prove superate`);
await env.cleanup();
process.exit(0);
