// Cloud Functions di Cerottino. Per ora una sola: l'avviso di dose saltata (F-03).
// Ogni 5 minuti guarda i profili per cui qualcuno ha chiesto l'avviso (users/{uid}/sorveglia/{owner_profilo})
// e, se una dose prevista non è segnata come presa dopo 30 minuti, manda una notifica push ai suoi telefoni
// (users/{uid}/dispositivi/{id}). Ogni avviso parte una volta sola (avvisiInviati/{chiave}).
// avvisi.js e calcoli.js sono copiati qui dalla radice del progetto al momento del deploy (firebase.json).
process.env.TZ = 'Europe/Rome';   // gli orari delle dosi sono in ora italiana

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { dosiDaAvvisare, chiaveAvviso, testoAvviso, puoSorvegliare } from './avvisi.js';

initializeApp();
const db = getFirestore();
const TOKEN_NON_VALIDI = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

// invia: di norma Firebase Cloud Messaging; nelle prove sugli emulatori una funzione finta.
export async function controllaDosiSaltate(adesso = new Date(), invia = m => getMessaging().sendEachForMulticast(m)) {
  // Chi vuole l'avviso, raggruppato per profilo: i dati di ogni profilo si leggono una volta sola.
  const richieste = await db.collectionGroup('sorveglia').get();
  const gruppi = new Map();
  for (const s of richieste.docs) {
    const { owner, profiloId } = s.data();
    if (typeof owner !== 'string' || typeof profiloId !== 'string') continue;
    const k = `${owner}/${profiloId}`;
    if (!gruppi.has(k)) gruppi.set(k, { owner, profiloId, utenti: [] });
    gruppi.get(k).utenti.push(s.ref.parent.parent.id);
  }
  let inviati = 0;
  for (const { owner, profiloId, utenti } of gruppi.values()) {
    const ref = db.doc(`users/${owner}/profili/${profiloId}`);
    const profilo = await ref.get();
    if (!profilo.exists) continue;
    const terapie = (await ref.collection('terapie').where('attiva', '==', true).get()).docs.map(d => ({ id: d.id, ...d.data() }));
    const dosi = dosiDaAvvisare(terapie, [], adesso);
    if (!dosi.length) continue;
    for (const uid of utenti) {
      if (!puoSorvegliare(uid, owner, profilo.data())) continue;
      const nuove = [];
      for (const d of dosi) {
        try {
          await db.collection('avvisiInviati').doc(chiaveAvviso(uid, owner, profiloId, d))
            .create({ creato: FieldValue.serverTimestamp(), scade: Timestamp.fromMillis(adesso.getTime() + 3 * 86400000) });
          nuove.push(d);
        } catch (e) { if (e.code !== 6) throw e; }   // 6 = ALREADY_EXISTS: già avvisato
      }
      if (!nuove.length) continue;
      const dispositivi = (await db.collection(`users/${uid}/dispositivi`).get()).docs.filter(d => typeof d.data().token === 'string');
      if (!dispositivi.length) continue;
      const res = await invia({
        tokens: dispositivi.map(d => d.data().token),
        notification: testoAvviso(profilo.data().nome, nuove),
        data: { tipo: 'dose-saltata', owner, profiloId },
        apns: { payload: { aps: { sound: 'default' } } },
        android: { priority: 'high', notification: { sound: 'default' } },
      });
      inviati += res.successCount;
      // Token di telefoni che non ci sono più (app tolta, accesso da un altro account): si cancellano.
      await Promise.all(res.responses.map((r, i) => !r.success && TOKEN_NON_VALIDI.has(r.error?.code)
        ? dispositivi[i].ref.delete() : null));
    }
  }
  // Pulizia dei segni degli avvisi già mandati (bastano 3 giorni per non ripeterli).
  const vecchi = await db.collection('avvisiInviati').where('scade', '<', Timestamp.fromDate(adesso)).limit(300).get();
  if (!vecchi.empty) { const b = db.batch(); vecchi.docs.forEach(d => b.delete(d.ref)); await b.commit(); }
  return { profili: gruppi.size, inviati };
}

export const avvisoDoseSaltata = onSchedule(
  { schedule: 'every 5 minutes', timeZone: 'Europe/Rome', region: 'europe-west1', memory: '256MiB', maxInstances: 1, retryCount: 0 },
  async () => { const r = await controllaDosiSaltate(); if (r.inviati) logger.info('Avvisi di dose saltata', r); });
