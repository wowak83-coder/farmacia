// Prova delle regole della condivisione in famiglia (F-02) con gli emulatori Firebase.
// Non fa parte di "npm test" perché serve Java e firebase-tools. Per lanciarla:
//   npm i -D firebase-tools @firebase/rules-unit-testing
//   npx firebase emulators:exec --only firestore,storage --project demo-cerottino "node test/regole-famiglia.emu.mjs"
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, runTransaction, serverTimestamp, writeBatch, Timestamp, deleteField } from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';

const env = await initializeTestEnvironment({
  projectId: 'demo-cerottino',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
});
await env.clearFirestore();
const A = 'proprietario', B = 'figlio', C = 'estraneo';
const dbA = env.authenticatedContext(A).firestore(), dbB = env.authenticatedContext(B).firestore(), dbC = env.authenticatedContext(C).firestore();
const stA = env.authenticatedContext(A).storage(), stB = env.authenticatedContext(B).storage(), stC = env.authenticatedContext(C).storage();
const fra = g => Timestamp.fromMillis(Date.now() + g * 86400000);
let ok = 0; const prova = async (nome, p) => { await p; ok++; console.log('ok', nome); };

// Profilo del proprietario, con contatore (come fa l'app).
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'users', A, 'profili', 'mamma'), { nome: 'Mamma', contato: true, createdAt: 1 });
  await setDoc(doc(d, 'users', A, 'profili', 'mamma', 'medicinali', 'm1'), { nome: 'Farmaco' });
  await setDoc(doc(d, 'users', A, 'profili', 'altro'), { nome: 'Altro', contato: true, createdAt: 2 });
  await setDoc(doc(d, 'users', A, 'spazio', 'uso'), { byte: 0, file: 0 });
});

await prova('estraneo non legge', assertFails(getDoc(doc(dbC, 'users', A, 'profili', 'mamma', 'medicinali', 'm1'))));
await prova('invito di un profilo non mio rifiutato', assertFails(setDoc(doc(dbC, 'inviti', 'ABCD2345'), { owner: A, profiloId: 'mamma', ruolo: 'modifica', scade: fra(7), usato: false, daNome: 'x', nomeProfilo: 'Mamma' })));
await prova('invito troppo lungo rifiutato', assertFails(setDoc(doc(dbA, 'inviti', 'ABCD2345'), { owner: A, profiloId: 'mamma', ruolo: 'modifica', scade: fra(30), usato: false, daNome: 'Fabrizio', nomeProfilo: 'Mamma' })));
await prova('il proprietario crea un invito', assertSucceeds(setDoc(doc(dbA, 'inviti', 'ABCD2345'), { owner: A, profiloId: 'mamma', ruolo: 'modifica', scade: fra(7), usato: false, daNome: 'Fabrizio', nomeProfilo: 'Mamma' })));
await prova('chi ha il codice lo legge', assertSucceeds(getDoc(doc(dbB, 'inviti', 'ABCD2345'))));
await prova('nessuno elenca gli inviti altrui', assertFails(getDocs(collection(dbB, 'inviti'))));

function entra(d, me, codice, profilo = 'mamma', ruolo = 'modifica') {
  const b = writeBatch(d);
  b.update(doc(d, 'inviti', codice), { usato: true, usatoDa: me });
  b.update(doc(d, 'users', A, 'profili', profilo), { [`membri.${me}`]: ruolo, [`membriNomi.${me}`]: 'Luca', invito: codice });
  b.set(doc(d, 'users', A, 'membri', me), { invito: codice });
  b.set(doc(d, 'users', me, 'condivisi', `${A}_${profilo}`), { owner: A, profiloId: profilo, ruolo, daNome: 'Fabrizio', aggiunto: 1 });
  return b.commit();
}
await prova('ruolo diverso da quello dell\'invito rifiutato', assertFails(entra(dbB, B, 'ABCD2345', 'mamma', 'lettura')));
await prova('profilo diverso da quello dell\'invito rifiutato', assertFails(entra(dbB, B, 'ABCD2345', 'altro')));
await prova('il figlio entra con l\'invito', assertSucceeds(entra(dbB, B, 'ABCD2345')));
await prova('invito già usato', assertFails(entra(dbC, C, 'ABCD2345')));
await prova('il figlio legge i farmaci', assertSucceeds(getDoc(doc(dbB, 'users', A, 'profili', 'mamma', 'medicinali', 'm1'))));
await prova('il figlio elenca i farmaci', assertSucceeds(getDocs(collection(dbB, 'users', A, 'profili', 'mamma', 'medicinali'))));
await prova('il figlio aggiunge un farmaco', assertSucceeds(setDoc(doc(dbB, 'users', A, 'profili', 'mamma', 'medicinali', 'm2'), { nome: 'Nuovo' })));
await prova('ma non vede l\'altro profilo', assertFails(getDoc(doc(dbB, 'users', A, 'profili', 'altro'))));
await prova('modifica la scheda del profilo', assertSucceeds(updateDoc(doc(dbB, 'users', A, 'profili', 'mamma'), { emergenza: { allergie: 'nessuna' } })));
await prova('mette la foto del profilo', assertSucceeds(updateDoc(doc(dbB, 'users', A, 'profili', 'mamma'), { foto: 'data:image/jpeg;base64,' + 'A'.repeat(20000) })));
await prova('foto troppo grande rifiutata', assertFails(updateDoc(doc(dbB, 'users', A, 'profili', 'mamma'), { foto: 'data:image/jpeg;base64,' + 'A'.repeat(70000) })));
await prova('non si cambia il ruolo da solo', assertFails(updateDoc(doc(dbB, 'users', A, 'profili', 'mamma'), { [`membri.${B}`]: 'proprietario' })));
await prova('non aggiunge altri membri', assertFails(updateDoc(doc(dbB, 'users', A, 'profili', 'mamma'), { [`membri.${C}`]: 'modifica' })));
await prova('non elimina il profilo', assertFails(deleteDoc(doc(dbB, 'users', A, 'profili', 'mamma'))));

// Documento con file caricato dal figlio: lo spazio è quello del proprietario.
const fid = 'a'.repeat(20), path = `users/${A}/profili/mamma/documenti/d1/${fid}.jpg`;
async function prenota(d, fid, byte, p) {
  await runTransaction(d, async tx => {
    const s = await tx.get(doc(d, 'users', A, 'spazio', 'uso'));
    const c = s.data();
    tx.set(doc(d, 'users', A, 'spazio', 'uso'), { byte: c.byte + byte, file: c.file + 1, ultimo: fid });
    tx.set(doc(d, 'users', A, 'allegati', fid), { byte, path: p, creato: serverTimestamp() });
  });
}
await prova('il figlio prenota spazio sul profilo condiviso', assertSucceeds(prenota(dbB, fid, 3, path)));
await prova('il figlio carica il file', assertSucceeds(uploadBytes(ref(stB, path), new Uint8Array([1, 2, 3]), { contentType: 'image/jpeg' })));
await prova('il proprietario legge il file', assertSucceeds(getBytes(ref(stA, path))));
await prova('l\'estraneo no', assertFails(getBytes(ref(stC, path))));
const fid2 = 'b'.repeat(20);
await prova('niente prenotazioni su un profilo non condiviso', assertFails(prenota(dbB, fid2, 3, `users/${A}/profili/altro/documenti/d1/${fid2}.jpg`)));

// Ruolo "lettura".
await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'inviti', 'WXYZ6789'), { owner: A, profiloId: 'altro', ruolo: 'lettura', scade: fra(7), usato: false, daNome: 'F', nomeProfilo: 'Altro' }));
await prova('entra in sola lettura', assertSucceeds(entra(dbC, C, 'WXYZ6789', 'altro', 'lettura')));
await prova('legge', assertSucceeds(getDoc(doc(dbC, 'users', A, 'profili', 'altro'))));
await prova('non scrive', assertFails(setDoc(doc(dbC, 'users', A, 'profili', 'altro', 'medicinali', 'x'), { nome: 'X' })));
await prova('non modifica il profilo', assertFails(updateDoc(doc(dbC, 'users', A, 'profili', 'altro'), { emergenza: {} })));

// Invito scaduto.
await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'inviti', 'SCAD2345'), { owner: A, profiloId: 'mamma', ruolo: 'modifica', scade: fra(-1), usato: false, daNome: 'F', nomeProfilo: 'Mamma' }));
const D = 'altro-utente'; const dbD = env.authenticatedContext(D).firestore();
await prova('invito scaduto rifiutato', assertFails(entra(dbD, D, 'SCAD2345')));

// Uscire e togliere.
await prova('il figlio esce da solo', assertSucceeds(updateDoc(doc(dbB, 'users', A, 'profili', 'mamma'), { [`membri.${B}`]: deleteField(), [`membriNomi.${B}`]: deleteField() })));
await prova('e non legge più', assertFails(getDoc(doc(dbB, 'users', A, 'profili', 'mamma', 'medicinali', 'm1'))));
await prova('il proprietario toglie un membro', assertSucceeds(updateDoc(doc(dbA, 'users', A, 'profili', 'altro'), { [`membri.${C}`]: deleteField(), [`membriNomi.${C}`]: deleteField() })));
await prova('il proprietario cancella il segno di membro', assertSucceeds(deleteDoc(doc(dbA, 'users', A, 'membri', C))));
console.log(`\n${ok} prove superate`);
await env.cleanup();
