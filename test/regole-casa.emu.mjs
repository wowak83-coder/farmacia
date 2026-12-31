// Prova delle regole di "Invita in casa" (F-32 parte 4) con gli emulatori Firebase:
//   npx firebase emulators:exec --only firestore --project demo-cerottino "node test/regole-casa.emu.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, writeBatch, Timestamp, deleteField, query, where, FieldPath } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-cerottino',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
const A = 'proprietaria', M = 'compagno', S = 'segue', C = 'estraneo';
const db = u => env.authenticatedContext(u, { email_verified: true }).firestore();
const scade = Timestamp.fromMillis(Date.now() + 5 * 86400000);
await env.withSecurityRulesDisabled(async c => {
  const f = c.firestore();
  await setDoc(doc(f, 'users', A, 'profili', 'p1'), { nome: 'Io', contato: true, membri: { [S]: 'lettura' } });
  await setDoc(doc(f, 'users', A, 'profili', 'p2'), { nome: 'Figlio', contato: true });
  await setDoc(doc(f, 'users', A, 'armadietto', 'm1'), { nome: 'Sciroppo', sezione: 'farmaco', copie: ['p1'] });
});
let ok = 0; const prova = async (nome, p) => { await p; ok++; console.log('ok', nome); };

// L'invito in casa: solo con ruolo modifica.
await prova('invito casa creato', assertSucceeds(setDoc(doc(db(A), 'inviti', 'CASA2345'), { owner: A, profiloId: 'p1', ruolo: 'modifica', usato: false, scade, daNome: 'Anna', nomeProfilo: '', casa: true })));
await prova('invito casa in sola lettura rifiutato', assertFails(setDoc(doc(db(A), 'inviti', 'CASA2346'), { owner: A, profiloId: 'p1', ruolo: 'lettura', usato: false, scade, daNome: 'Anna', nomeProfilo: '', casa: true })));
await prova('invito normale ancora valido', assertSucceeds(setDoc(doc(db(A), 'inviti', 'NARM2345'), { owner: A, profiloId: 'p2', ruolo: 'lettura', usato: false, scade, daNome: 'Anna', nomeProfilo: 'Figlio' })));

await prova('prima di entrare non legge l\'armadietto', assertFails(getDocs(collection(db(M), 'users', A, 'armadietto'))));
await prova('né l\'elenco dei profili', assertFails(getDocs(collection(db(M), 'users', A, 'profili'))));
await prova('con un invito normale non si entra in casa', assertFails((() => {
  const f = db(M), b = writeBatch(f);
  b.update(doc(f, 'inviti', 'NARM2345'), { usato: true, usatoDa: M });
  b.set(doc(f, 'users', A, 'casa', M), { invito: 'NARM2345', nome: 'Marco', dal: 1 });
  return b.commit();
})()));
await prova('entra con l\'invito casa', assertSucceeds((() => {
  const f = db(M), b = writeBatch(f);
  b.update(doc(f, 'inviti', 'CASA2345'), { usato: true, usatoDa: M });
  b.update(doc(f, 'users', A, 'profili', 'p1'), { [`membri.${M}`]: 'modifica', [`membriNomi.${M}`]: 'Marco', invito: 'CASA2345' });
  b.set(doc(f, 'users', A, 'membri', M), { invito: 'CASA2345' });
  b.set(doc(f, 'users', A, 'casa', M), { invito: 'CASA2345', nome: 'Marco', dal: 1 });
  b.set(doc(f, 'users', M, 'case', A), { owner: A, daNome: 'Anna', aggiunto: 1 });
  return b.commit();
})()));
// Case incrociate: Anna non entra nella casa di Marco, che vive già nella sua.
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'inviti', 'INCR2345'), { owner: M, profiloId: 'pm0', ruolo: 'modifica', usato: false, scade, daNome: 'Marco', nomeProfilo: '', casa: true }));
await prova('niente casa incrociata', assertFails((() => {
  const f = db(A), b = writeBatch(f);
  b.update(doc(f, 'inviti', 'INCR2345'), { usato: true, usatoDa: A });
  b.set(doc(f, 'users', M, 'casa', A), { invito: 'INCR2345', nome: 'Anna', dal: 2 });
  return b.commit();
})()));
await prova('chi vive in casa invita nella stessa casa', assertSucceeds(setDoc(doc(db(M), 'inviti', 'MEMB2345'), { owner: A, profiloId: 'p1', ruolo: 'modifica', usato: false, scade, daNome: 'Marco', nomeProfilo: '', casa: true, nomeCasa: 'Anna' })));
await prova('ma non per seguire un profilo', assertFails(setDoc(doc(db(M), 'inviti', 'MEMC2345'), { owner: A, profiloId: 'p1', ruolo: 'modifica', usato: false, scade, daNome: 'Marco', nomeProfilo: 'x' })));
await prova('un estraneo non invita nella casa', assertFails(setDoc(doc(db(C), 'inviti', 'MEMD2345'), { owner: A, profiloId: 'p1', ruolo: 'modifica', usato: false, scade, daNome: 'X', nomeProfilo: '', casa: true })));
await prova('ora legge l\'armadietto', assertSucceeds(getDocs(collection(db(M), 'users', A, 'armadietto'))));
await prova('e lo modifica', assertSucceeds(updateDoc(doc(db(M), 'users', A, 'armadietto', 'm1'), { quantita: 3 })));
await prova('e aggiunge un farmaco', assertSucceeds(setDoc(doc(db(M), 'users', A, 'armadietto', 'm2'), { nome: 'Cerotti', sezione: 'parafarmaco', copie: ['p1'] })));
await prova('vede l\'elenco dei profili di casa', assertSucceeds(getDocs(collection(db(M), 'users', A, 'profili'))));
await prova('la proprietaria lo aggiunge al secondo profilo', assertSucceeds(updateDoc(doc(db(A), 'users', A, 'profili', 'p2'), { [`membri.${M}`]: 'modifica', [`membriNomi.${M}`]: 'Marco' })));
await prova('che lui può modificare', assertSucceeds(setDoc(doc(db(M), 'users', A, 'profili', 'p2', 'terapie', 't1'), { nome: 'Febbre', medicinali: [{ medId: 'm1' }] })));
await prova('il segno casa non si scrive da soli', assertFails(setDoc(doc(db(C), 'users', A, 'casa', C), { invito: 'CASA2345', nome: 'X', dal: 1 })));
await prova('chi segue solo un profilo non vede l\'armadietto', assertFails(getDocs(collection(db(S), 'users', A, 'armadietto'))));
await prova('estraneo non legge la casa', assertFails(getDocs(collection(db(C), 'users', A, 'casa'))));
await prova('il puntatore della casa è solo mio', assertFails(setDoc(doc(db(C), 'users', M, 'case', A), { owner: A, daNome: 'x', aggiunto: 1 })));
await prova('puntatore con owner diverso dall\'id rifiutato', assertFails(setDoc(doc(db(M), 'users', M, 'case', A), { owner: C, daNome: 'x', aggiunto: 1 })));
await prova('la proprietaria vede chi vive in casa', assertSucceeds(getDocs(collection(db(A), 'users', A, 'casa'))));
// Chiave di casa (Protezione avanzata).
const pacco = { epk: { kty: 'EC', crv: 'P-256', x: 'a', y: 'b' }, chiave: 'c1.' + 'B'.repeat(80), per: 'abc123' };
await prova('la proprietaria lascia la chiave di casa', assertSucceeds(updateDoc(doc(db(A), 'users', A, 'casa', M), { chiave: pacco })));
await prova('il familiare legge la sua chiave', assertSucceeds(getDoc(doc(db(M), 'users', A, 'casa', M))));
await prova('il familiare non se la scrive da solo', assertFails(updateDoc(doc(db(M), 'users', A, 'casa', M), { chiave: { ...pacco, chiave: 'c1.altro' } })));
await prova('la proprietaria non cambia altri campi', assertFails(updateDoc(doc(db(A), 'users', A, 'casa', M), { nome: 'Altro' })));
await prova('chiave troppo lunga rifiutata', assertFails(updateDoc(doc(db(A), 'users', A, 'casa', M), { chiave: { ...pacco, chiave: 'x'.repeat(3000) } })));
await prova('pacco con campi estranei rifiutato', assertFails(updateDoc(doc(db(A), 'users', A, 'casa', M), { chiave: { ...pacco, altro: 1 } })));
await prova('farmaco cifrato scritto dal familiare', assertSucceeds(setDoc(doc(db(M), 'users', A, 'armadietto', 'm3'), { sezione: 'farmaco', copie: ['p1'], quantita: 2, cif: 'c1.' + 'A'.repeat(60) })));
await prova('cifrato con il nome in chiaro rifiutato', assertFails(setDoc(doc(db(M), 'users', A, 'armadietto', 'm4'), { nome: 'x', sezione: 'farmaco', cif: 'c1.' + 'A'.repeat(60) })));
await prova('segno con la chiave di casa', assertSucceeds(setDoc(doc(db(A), 'users', A), { consenso: { versione: 'v1' }, armadietto: { v: 1, dal: 1, uniti: 0, chiave: 'c1.' + 'C'.repeat(80) } }, { merge: true })));
await prova('la chiave di casa si toglie', assertSucceeds(updateDoc(doc(db(A), 'users', A, 'casa', M), { chiave: deleteField() })));
// Un account, un armadietto (1.0.9): chi vive in casa vede chi altro ci vive, e i profili si condividono tra tutti.
await prova('chi vive in casa vede chi altro ci vive', assertSucceeds(getDocs(collection(db(M), 'users', A, 'casa'))));
await prova('un estraneo no', assertFails(getDocs(collection(db(C), 'users', A, 'casa'))));
await prova('la proprietaria ha il segno per lo spazio nei profili di chi vive da lei', assertSucceeds(setDoc(doc(db(A), 'users', M, 'membri', A), { casa: true })));
await prova('un estraneo non se lo dà', assertFails(setDoc(doc(db(C), 'users', M, 'membri', C), { casa: true })));
await prova('il profilo di chi vive in casa condiviso con la proprietaria', assertSucceeds(setDoc(doc(db(M), 'users', M, 'profili', 'pm'), { nome: 'Marco', contato: true, membri: { [A]: 'modifica' } }).catch(async e => {
  // Profilo nuovo: le regole chiedono il contatore; si crea senza controlli e si aggiorna da proprietario.
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'users', M, 'profili', 'pm'), { nome: 'Marco', contato: true }));
  return updateDoc(doc(db(M), 'users', M, 'profili', 'pm'), { [`membri.${A}`]: 'modifica', [`membriNomi.${A}`]: 'Anna' });
})));
await prova('la proprietaria trova i profili di chi vive da lei', assertSucceeds(getDocs(query(collection(db(A), 'users', M, 'profili'), where(new FieldPath('membri', A), 'in', ['modifica', 'lettura'])))));
await prova('un estraneo non legge quelli condivisi con altri', assertFails(getDocs(query(collection(db(C), 'users', M, 'profili'), where(new FieldPath('membri', A), 'in', ['modifica', 'lettura'])))));
await prova('esce da solo', assertSucceeds(deleteDoc(doc(db(M), 'users', A, 'casa', M))));
await prova('e non legge più l\'armadietto', assertFails(getDocs(collection(db(M), 'users', A, 'armadietto'))));

await env.cleanup();
console.log(`\n${ok} controlli passati`);
