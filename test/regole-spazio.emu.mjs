// Prova delle regole di spazio (firestore.rules + storage.rules) con gli emulatori Firebase.
// Non fa parte di "npm test" perché serve Java e firebase-tools. Per lanciarla:
//   npm i -D firebase-tools @firebase/rules-unit-testing
//   npx firebase emulators:exec --only firestore,storage --project demo-cerottino "node test/regole-spazio.emu.mjs"
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';

const env = await initializeTestEnvironment({
  projectId: 'demo-cerottino',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
});

const MB = 1024 * 1024;
const uid = 'utente1';
const ctx = env.authenticatedContext(uid);
const plusCtx = env.authenticatedContext('utente2', { revenueCatEntitlements: ['plus'] });
const db = ctx.firestore();
const st = ctx.storage();
const id = n => n.toString(16).padStart(20, '0');
const path = (u, fid, ext = 'jpg') => `users/${u}/profili/p1/documenti/d1/${fid}.${ext}`;

async function prenota(d, u, fid, byte, p = path(u, fid)) {
  await runTransaction(d, async tx => {
    const s = await tx.get(doc(d, 'users', u, 'spazio', 'uso'));
    const c = s.data();
    tx.set(doc(d, 'users', u, 'spazio', 'uso'), { byte: c.byte + byte, file: c.file + 1, ultimo: fid });
    tx.set(doc(d, 'users', u, 'allegati', fid), { byte, path: p, creato: serverTimestamp() });
  });
}
async function rilascia(d, u, fid) {
  await runTransaction(d, async tx => {
    const s = await tx.get(doc(d, 'users', u, 'spazio', 'uso'));
    const p = await tx.get(doc(d, 'users', u, 'allegati', fid));
    const c = s.data();
    tx.set(doc(d, 'users', u, 'spazio', 'uso'), { byte: c.byte - p.data().byte, file: c.file - 1, ultimo: fid });
    tx.delete(doc(d, 'users', u, 'allegati', fid));
  });
}
const usoDi = async (d, u) => (await getDoc(doc(d, 'users', u, 'spazio', 'uso'))).data();
const ok = (nome, p) => assertSucceeds(p).then(() => console.log('ok  ', nome));
const no = (nome, p) => assertFails(p).then(() => console.log('ok  ', nome, '(rifiutato)'));

const uso = doc(db, 'users', uid, 'spazio', 'uso');
await no('contatore che nasce già pieno di "spazio negativo"', setDoc(uso, { byte: -500, file: 0 }));
await ok('contatore che nasce a zero', setDoc(uso, { byte: 0, file: 0 }));
await no('azzerare il contatore a mano', setDoc(uso, { byte: 0, file: 0, ultimo: 'x' }));

await ok('prenota 2 MB', prenota(db, uid, id(1), 2 * MB));
assert.deepEqual(await usoDi(db, uid), { byte: 2 * MB, file: 1, ultimo: id(1) });
const bytes2 = new Uint8Array(2 * MB);
await no('caricare un file di dimensione diversa dalla prenotazione', uploadBytes(ref(st, path(uid, id(1))), new Uint8Array(3 * MB), { contentType: 'image/jpeg' }));
await no('caricare un file non prenotato', uploadBytes(ref(st, path(uid, id(9))), bytes2, { contentType: 'image/jpeg' }));
await ok('caricare il file prenotato', uploadBytes(ref(st, path(uid, id(1))), bytes2, { contentType: 'image/jpeg' }));
await ok('leggere il file prenotato', getBytes(ref(st, path(uid, id(1)))));

// Trucchi: prenotazione senza alzare il contatore, contatore che scende senza togliere la prenotazione.
await no('prenotazione senza contatore', setDoc(doc(db, 'users', uid, 'allegati', id(2)), { byte: MB, path: path(uid, id(2)), creato: serverTimestamp() }));
await no('contatore che scende da solo', setDoc(uso, { byte: 0, file: 0, ultimo: id(1) }));
await no('prenotazione con dimensione sbagliata nel contatore', runTransaction(db, async tx => {
  tx.set(uso, { byte: 2 * MB + 1, file: 2, ultimo: id(2) });
  tx.set(doc(db, 'users', uid, 'allegati', id(2)), { byte: MB, path: path(uid, id(2)), creato: serverTimestamp() });
}));
await no('due prenotazioni nello stesso batch', (async () => {
  const b = writeBatch(db);
  b.set(uso, { byte: 4 * MB, file: 3, ultimo: id(3) });
  b.set(doc(db, 'users', uid, 'allegati', id(2)), { byte: MB, path: path(uid, id(2)), creato: serverTimestamp() });
  b.set(doc(db, 'users', uid, 'allegati', id(3)), { byte: MB, path: path(uid, id(3)), creato: serverTimestamp() });
  await b.commit();
})());
await no('prenotazione con percorso di un altro utente', prenota(db, uid, id(4), MB, path('altro', id(4))));
await no('cancellare il contatore quando non è vuoto', deleteDoc(uso));
await no('leggere lo spazio di un altro', getDoc(doc(env.authenticatedContext('altro').firestore(), 'users', uid, 'spazio', 'uso')));
await no('darsi Plus da soli', setDoc(doc(db, 'abbonamenti', uid), { piano: 'plus', fino: new Date(2100, 0, 1) }));

// Limite del piano gratuito: 100 MB.
await no('un file oltre 15 MB', prenota(db, uid, id(5), 16 * MB));
await ok('prenota fino a 100 MB esatti (7 file da 14 MB)', (async () => { for (let i = 0; i < 7; i++) await prenota(db, uid, id(50 + i), 14 * MB); })());
await no('superare i 100 MB', prenota(db, uid, id(6), 1));

// Liberare spazio: prima il file, poi la prenotazione.
await ok('cancellare il file', deleteObject(ref(st, path(uid, id(1)))));
await ok('liberare lo spazio', rilascia(db, uid, id(1)));
assert.equal((await usoDi(db, uid)).byte, 98 * MB);
await ok('ora 2 MB ci stanno di nuovo', prenota(db, uid, id(6), 2 * MB));

// Liberare lo spazio senza cancellare il file: il file non si legge più.
await ok('prenota e carica un PDF da 1 byte... dopo aver fatto posto', (async () => { await rilascia(db, uid, id(6)); await prenota(db, uid, id(7), 1, path(uid, id(7), 'pdf')); })());
await ok('carica il PDF', uploadBytes(ref(st, path(uid, id(7), 'pdf')), new Uint8Array(1), { contentType: 'application/pdf' }));
await ok('libera senza cancellare il file', rilascia(db, uid, id(7)));
await no('il file "furbo" non si legge più', getBytes(ref(st, path(uid, id(7), 'pdf'))));

// Regalo a mano dalla console (scritto con i privilegi di amministratore).
await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'abbonamenti', uid), { piano: 'plus', fino: new Date(2100, 0, 1) }));
await ok('con Plus regalato si va oltre i 100 MB', prenota(db, uid, id(8), 10 * MB));
await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'abbonamenti', uid), { piano: 'plus', fino: new Date(2020, 0, 1) }));
await no('regalo scaduto: di nuovo 100 MB', prenota(db, uid, id(10), MB));

// Plus comprato nell'app (custom claim messo da RevenueCat).
const dbPlus = plusCtx.firestore();
await ok('utente Plus: contatore', setDoc(doc(dbPlus, 'users', 'utente2', 'spazio', 'uso'), { byte: 0, file: 0 }));
await ok('utente Plus: 15 MB alla volta fino a oltre 100 MB', (async () => { for (let i = 1; i <= 8; i++) await prenota(dbPlus, 'utente2', id(100 + i), 15 * MB); })());

// Elimina account: si libera tutto e il contatore vuoto si può cancellare.
for (const n of [50, 51, 52, 53, 54, 55, 56, 8]) await rilascia(db, uid, id(n));
assert.deepEqual({ ...(await usoDi(db, uid)), ultimo: undefined }, { byte: 0, file: 0, ultimo: undefined });
await ok('cancellare il contatore vuoto', deleteDoc(uso));

// Accesso con email e password: senza email confermata non si legge né si scrive nulla.
const pwNo = env.authenticatedContext('utente3', { email: 'a@b.it', email_verified: false, firebase: { sign_in_provider: 'password' } });
const pwSi = env.authenticatedContext('utente4', { email: 'c@d.it', email_verified: true, firebase: { sign_in_provider: 'password' } });
const gNo = env.authenticatedContext('utente5', { email: 'e@f.it', email_verified: false, firebase: { sign_in_provider: 'google.com' } });
await no('email non confermata: creare un profilo', setDoc(doc(pwNo.firestore(), 'users', 'utente3', 'profili', 'p1'), { nome: 'Io', colore: '#1F6F55', createdAt: 1 }));
await no('email non confermata: leggere il proprio contatore', getDoc(doc(pwNo.firestore(), 'users', 'utente3', 'spazio', 'uso')));
await no('email non confermata: caricare un file', uploadBytes(ref(pwNo.storage(), path('utente3', id(300))), new Uint8Array(10), { contentType: 'image/jpeg' }));
await ok('email confermata: creare il contatore', setDoc(doc(pwSi.firestore(), 'users', 'utente4', 'spazio', 'uso'), { byte: 0, file: 0 }));
await ok('email confermata: leggere il proprio contatore', getDoc(doc(pwSi.firestore(), 'users', 'utente4', 'spazio', 'uso')));
await ok('Google (email già garantita da Google): leggere', getDoc(doc(gNo.firestore(), 'users', 'utente5', 'spazio', 'uso')));

// ---- PROFILI: 3 gratis, illimitati con Plus, quelli di prima del limite non si perdono ----
const u3 = 'utente3';
const db3 = env.authenticatedContext(u3).firestore();
const cp = doc(db3, 'users', u3, 'spazio', 'profili');
const nuovoProfilo = (d, u, pid, extra = {}) => runTransaction(d, async tx => {
  const c = (await tx.get(doc(d, 'users', u, 'spazio', 'profili'))).data();
  tx.set(doc(d, 'users', u, 'profili', pid), { nome: 'P ' + pid, createdAt: 1, contato: true, ...extra });
  tx.set(doc(d, 'users', u, 'spazio', 'profili'), { n: c.n + 1, ultimo: pid });
});
const togliProfilo = (d, u, pid) => runTransaction(d, async tx => {
  const c = (await tx.get(doc(d, 'users', u, 'spazio', 'profili'))).data();
  tx.delete(doc(d, 'users', u, 'profili', pid));
  tx.set(doc(d, 'users', u, 'spazio', 'profili'), { n: c.n - 1, ultimo: pid });
});
// Due profili creati prima del limite (scritti come amministratore, senza "contato").
await env.withSecurityRulesDisabled(async c => {
  for (const pid of ['vecchio1', 'vecchio2']) await setDoc(doc(c.firestore(), 'users', u3, 'profili', pid), { nome: pid, createdAt: 0 });
});
await no('profilo nuovo senza contatore', setDoc(doc(db3, 'users', u3, 'profili', 'x'), { nome: 'X', createdAt: 1 }));
await ok('contatore profili a zero', setDoc(cp, { n: 0 }));
await no('profilo nuovo senza segno "contato"', setDoc(doc(db3, 'users', u3, 'profili', 'x'), { nome: 'X', createdAt: 1 }));
await ok('profili da 1 a 6', (async () => { for (const pid of ['a', 'b', 'c', 'h', 'i', 'j']) await nuovoProfilo(db3, u3, pid); })());
await no('il settimo profilo (piano gratuito)', nuovoProfilo(db3, u3, 'd'));
await no('contatore che scende senza togliere un profilo', setDoc(cp, { n: 0, ultimo: 'a' }));
await no('cancellare un profilo contato senza scalarlo', deleteDoc(doc(db3, 'users', u3, 'profili', 'a')));
await ok('modificare il nome di un profilo', setDoc(doc(db3, 'users', u3, 'profili', 'a'), { nome: 'Mamma', createdAt: 1, contato: true }));
await no('togliere il segno "contato" a un profilo', setDoc(doc(db3, 'users', u3, 'profili', 'a'), { nome: 'Mamma', createdAt: 1 }));
await ok('i profili di prima restano e si modificano', setDoc(doc(db3, 'users', u3, 'profili', 'vecchio1'), { nome: 'Nonno', createdAt: 0 }));
await ok('"adottare" un profilo di prima oltre il limite', runTransaction(db3, async tx => {
  const c = (await tx.get(cp)).data();
  tx.update(doc(db3, 'users', u3, 'profili', 'vecchio1'), { contato: true });
  tx.set(cp, { n: c.n + 1, ultimo: 'vecchio1' });
}));
await ok('cancellare un profilo di prima non contato', deleteDoc(doc(db3, 'users', u3, 'profili', 'vecchio2')));
await ok('togliere un profilo contato', togliProfilo(db3, u3, 'vecchio1'));
await ok('togliere un altro profilo', togliProfilo(db3, u3, 'c'));
await ok('ora (5 di 6) se ne crea di nuovo uno', nuovoProfilo(db3, u3, 'e'));
await no('ma non un altro ancora', nuovoProfilo(db3, u3, 'f'));
await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'abbonamenti', u3), { piano: 'plus', fino: new Date(2100, 0, 1) }));
await ok('con Plus il settimo e l\'ottavo profilo', (async () => { await nuovoProfilo(db3, u3, 'f'); await nuovoProfilo(db3, u3, 'g'); })());
await no('cancellare il contatore profili non vuoto', deleteDoc(cp));

await env.cleanup();
console.log('\nTutte le prove sulle regole di spazio sono passate.');
process.exit(0);
