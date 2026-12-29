// Prova delle regole dell'agenda (F-12) con gli emulatori Firebase. Come regole-famiglia.emu.mjs:
//   npx firebase emulators:exec --only firestore --project demo-cerottino "node test/regole-agenda.emu.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, deleteDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-cerottino',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
const A = 'proprietario', L = 'lettore', M = 'modificatore', C = 'estraneo';
const db = u => env.authenticatedContext(u).firestore();
await env.withSecurityRulesDisabled(async c => {
  await setDoc(doc(c.firestore(), 'users', A, 'profili', 'mamma'), { nome: 'Mamma', contato: true, membri: { [L]: 'lettura', [M]: 'modifica' } });
});
const ref = (d, id = 'a1') => doc(d, 'users', A, 'profili', 'mamma', 'appuntamenti', id);
const app = { tipo: 'visita', titolo: 'Cardiologo', data: '2027-01-10', ora: '09:30', ripeti: 0, luogo: 'Ospedale', note: 'n',
  portare: ['Impegnativa'], digiuno: false, domande: [{ id: 'q', testo: 'Posso correre?', fatta: false, risposta: '' }], createdAt: 1, updatedAt: 1 };
let ok = 0; const prova = async (nome, p) => { await p; ok++; console.log('ok', nome); };
await prova('il proprietario crea', assertSucceeds(setDoc(ref(db(A)), app)));
await prova('senza data = da prenotare (F-28)', assertSucceeds(setDoc(ref(db(A), 'p1'), { ...app, data: '', ora: '', prenotaCon: 'struttura', ricordaPrenotare: '2027-01-05' })));
await prova('data non valida rifiutata', assertFails(setDoc(ref(db(A), 'x'), { ...app, data: '2027-1-1' })));
await prova('cifrato con prenotaCon in chiaro rifiutato', assertFails(setDoc(ref(db(A), 'c5'), { data: '', prenotaCon: 'medico', cif: 'c1.' + 'A'.repeat(60) })));
await prova('titolo vuoto rifiutato', assertFails(setDoc(ref(db(A), 'x'), { ...app, titolo: '' })));
await prova('cifrato: solo scheletro + cif', assertSucceeds(setDoc(ref(db(A), 'c'), { data: '2027-02-01', ora: '', ripeti: 6, cif: 'c1.' + 'A'.repeat(60), createdAt: 1 })));
await prova('cifrato con titolo in chiaro rifiutato', assertFails(setDoc(ref(db(A), 'c2'), { data: '2027-02-01', titolo: 'x', cif: 'c1.' + 'A'.repeat(60) })));
await prova('cifrato con domande in chiaro rifiutato', assertFails(setDoc(ref(db(A), 'c3'), { data: '2027-02-01', domande: [], cif: 'c1.' + 'A'.repeat(60) })));
await prova('com\'è andata salvato', assertSucceeds(setDoc(ref(db(A), 'e1'), { ...app, esito: 'Tutto bene' })));
await prova('com\'è andata troppo lungo rifiutato', assertFails(setDoc(ref(db(A), 'e2'), { ...app, esito: 'x'.repeat(2001) })));
await prova('cifrato con esito in chiaro rifiutato', assertFails(setDoc(ref(db(A), 'c4'), { data: '2027-02-01', esito: 'x', cif: 'c1.' + 'A'.repeat(60) })));
await prova('familiare in lettura legge', assertSucceeds(getDocs(collection(db(L), 'users', A, 'profili', 'mamma', 'appuntamenti'))));
await prova('ma non scrive', assertFails(setDoc(ref(db(L), 'l'), app)));
await prova('familiare con modifica aggiunge', assertSucceeds(setDoc(ref(db(M), 'm'), app)));
await prova('e elimina', assertSucceeds(deleteDoc(ref(db(M), 'm'))));
await prova('estraneo non legge', assertFails(getDoc(ref(db(C)))));
await prova('estraneo non scrive', assertFails(setDoc(ref(db(C), 'e'), app)));
console.log(`\n${ok} prove superate`);
await env.cleanup();
process.exit(0);
