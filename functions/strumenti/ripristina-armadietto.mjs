// Rimette i farmaci di un account com'erano a un'ora passata (Firestore point-in-time recovery, ultimi 7 giorni).
// Nato per le "case incrociate" della 1.0.8 (A invita B, poi B invita A e A sceglie "Lasciali").
//
// Uso (Cloud Shell del progetto, o un Mac con `gcloud auth application-default login`):
//   npm i firebase-admin@14
//   node ripristina-armadietto.mjs --email persona@esempio.it --ora 2026-12-31T08:30:00+01:00          (solo guarda)
//   node ripristina-armadietto.mjs --email persona@esempio.it --ora 2026-12-31T08:30:00+01:00 --scrivi (ripristina)
//
// Cosa fa con --scrivi:
// - rimette i documenti di users/{uid}/armadietto e users/{uid}/profili/{p}/medicinali che c'erano a quell'ora e ora
//   mancano (quelli che ci sono ancora non li tocca: le scorte di oggi restano);
// - toglie l'eventuale casa incrociata: se l'account vive nella casa di qualcuno che vive anche nella sua, esce da quella.
// Non tocca terapie, dosi, documenti, profili.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const email = arg('email'), uidArg = arg('uid'), ora = arg('ora'), scrivi = process.argv.includes('--scrivi');
if ((!email && !uidArg) || !ora) { console.log('Serve --email (o --uid) e --ora, es. --ora 2026-12-31T08:30:00+01:00'); process.exit(1); }
const quando = new Date(ora);
if (isNaN(quando)) { console.log('Ora non valida:', ora); process.exit(1); }
quando.setSeconds(0, 0);   // oltre l'ultima ora il point-in-time vale solo a minuti interi

initializeApp({ credential: applicationDefault(), projectId: process.env.PROGETTO || 'farmacia-di-casa-eu' });
const db = getFirestore();
const uid = uidArg || (await getAuth().getUserByEmail(email)).uid;
console.log(`Account ${email || uid} (${uid}), com'era alle ${quando.toLocaleString('it-IT', { timeZone: 'Europe/Rome' })}${scrivi ? '' : ' — SOLO LETTURA, aggiungi --scrivi per ripristinare'}`);

const passato = await db.runTransaction(async t => {
  const leggi = async ref => (await t.get(ref)).docs;
  const arm = await leggi(db.collection(`users/${uid}/armadietto`));
  const profili = await leggi(db.collection(`users/${uid}/profili`));
  const copie = [];
  for (const p of profili) for (const d of await leggi(db.collection(`users/${uid}/profili/${p.id}/medicinali`))) copie.push(d);
  return { arm, copie };
}, { readOnly: true, readTime: Timestamp.fromDate(quando) });

const nome = d => { const x = d.data(); return x.nome || (x.cif ? '(cifrato)' : d.id); };
let mancanti = [];
for (const d of [...passato.arm, ...passato.copie]) {
  const ora = await d.ref.get();
  if (!ora.exists) mancanti.push(d);
}
console.log(`Allora: ${passato.arm.length} farmaci nell'armadietto, ${passato.copie.length} copie nei profili.`);
console.log(`Mancano oggi: ${mancanti.length}${mancanti.length ? ' → ' + mancanti.map(nome).join(', ') : ''}`);

// Casa incrociata: vivo nella casa di o, e o vive nella mia.
const incrociate = [];
for (const c of (await db.collection(`users/${uid}/case`).get()).docs)
  if ((await db.doc(`users/${uid}/casa/${c.id}`).get()).exists) incrociate.push(c.id);
if (incrociate.length) console.log(`Casa incrociata con: ${incrociate.join(', ')} (esce dalla loro, chi vive nella sua resta)`);

if (!scrivi) process.exit(0);
const b = db.bulkWriter();
for (const d of mancanti) b.set(d.ref, d.data());
for (const o of incrociate) { b.delete(db.doc(`users/${uid}/case/${o}`)); b.delete(db.doc(`users/${o}/casa/${uid}`)); b.delete(db.doc(`users/${o}/membri/${uid}`)); }
await b.close();
console.log(`Fatto: ${mancanti.length} documenti rimessi${incrociate.length ? ', casa incrociata sciolta' : ''}.`);
