// Cloud Functions di Cerottino: l'avviso di dose saltata (F-03) e le email dell'account con i nostri link (F-07, in fondo).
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
// Chiave privata dei promemoria push del sito (PUSH-WEB.md): la usano promemoriaWeb e avvisoDoseSaltata.
const VAPID_PRIVATA = defineSecret('VAPID_PRIVATA');
const db = getFirestore();
const TOKEN_NON_VALIDI = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

// invia: di norma Firebase Cloud Messaging; nelle prove sugli emulatori una funzione finta.
// inviaWeb: notifica push del sito (push-web.js) a un browser; null = niente sito (chiavi VAPID mancanti).
export async function controllaDosiSaltate(adesso = new Date(), invia = m => getMessaging().sendEachForMulticast(m), inviaWeb = null) {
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
      const testo = testoAvviso(profilo.data().nome, nuove);
      // Sito (Android dal browser): la stessa notifica sui browser iscritti ai promemoria push.
      if (inviaWeb) {
        const browser = (await db.collection(`users/${uid}/pushWeb`).get()).docs;
        await Promise.all(browser.map(async b => {
          const { endpoint, keys } = b.data();
          try {
            await inviaWeb({ endpoint, keys }, JSON.stringify({ titolo: testo.title, testo: testo.body, tag: 'cerottino-saltata', owner, profiloId }), { TTL: 3600, urgency: 'high' });
            inviati++;
          } catch (e) {
            if (e?.statusCode === 404 || e?.statusCode === 410) await b.ref.delete().catch(() => {});
          }
        }));
      }
      const dispositivi = (await db.collection(`users/${uid}/dispositivi`).get()).docs.filter(d => typeof d.data().token === 'string');
      if (!dispositivi.length) continue;
      const res = await invia({
        tokens: dispositivi.map(d => d.data().token),
        notification: testo,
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
  { schedule: 'every 5 minutes', timeZone: 'Europe/Rome', region: 'europe-west1', memory: '256MiB', maxInstances: 1, retryCount: 0, secrets: [VAPID_PRIVATA] },
  async () => {
    const vapid = VAPID_PUBBLICA && VAPID_PRIVATA.value() ? { subject: 'mailto:info@cerottino.it', publicKey: VAPID_PUBBLICA, privateKey: VAPID_PRIVATA.value() } : null;
    const inviaWeb = vapid ? (s, testo, opz) => sendNotification(s, testo, { ...opz, vapidDetails: vapid }) : null;
    const r = await controllaDosiSaltate(new Date(), undefined, inviaWeb);
    if (r.inviati) logger.info('Avvisi di dose saltata', r);
  });

// ---- Promemoria del sito a sito chiuso (notifiche push web, vedi push-web.js e PUSH-WEB.md) ----
// Ogni minuto: chi ha salvato un orario per adesso riceve la notifica anonima su quel browser.
// Le iscrizioni scadute (il browser risponde 404 o 410) si cancellano.
import { sendNotification } from 'web-push';
import { minuto, messaggioPush, vociDelMinuto, VAPID_PUBBLICA } from './push-web.js';

// invia: di norma web-push; nelle prove sugli emulatori una funzione finta.
export async function mandaPromemoriaWeb(adesso, invia) {
  const voci = vociDelMinuto(minuto(adesso));
  let inviati = 0, tolti = 0;
  // Una sola ricerca per tutti i tipi di promemoria di questo minuto (dosi, ricetta, Agenda...).
  const snap = await db.collectionGroup('pushWeb').where('orari', 'array-contains-any', voci).get();
  await Promise.all(snap.docs.map(async d => {
    const { endpoint, keys, orari } = d.data();
    for (const voce of voci.filter(v => (orari || []).includes(v))) {
      try {
        await invia({ endpoint, keys }, JSON.stringify(messaggioPush(voce)), { TTL: 1800, urgency: 'high' });
        inviati++;
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await d.ref.delete().catch(() => {}); tolti++; return; }
        logger.warn('Promemoria web non inviato', { codice: e?.statusCode });
      }
    }
  }));
  return { inviati, tolti };
}

export const promemoriaWeb = onSchedule(
  { schedule: 'every 1 minutes', timeZone: 'Europe/Rome', region: 'europe-west1', memory: '256MiB', maxInstances: 1, retryCount: 0, secrets: [VAPID_PRIVATA] },
  async () => {
    if (!VAPID_PUBBLICA || !VAPID_PRIVATA.value()) return;
    const vapidDetails = { subject: 'mailto:info@cerottino.it', publicKey: VAPID_PUBBLICA, privateKey: VAPID_PRIVATA.value() };
    const r = await mandaPromemoriaWeb(new Date(), (s, testo, opz) => sendNotification(s, testo, { ...opz, vapidDetails }));
    if (r.inviati || r.tolti) logger.info('Promemoria web', r);
  });

// ---- F-07: email dell'account con i link di www.cerottino.it ----
// Chiamata dal sito e dalle app (credenziali.js › inviaEmailAccount). Se non risponde, l'app usa le email
// standard di Firebase: si può pubblicare il codice prima di configurare l'SMTP.
// Configurazione (una volta): firebase functions:secrets:set SMTP_PASSWORD, e in functions/.env
// SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_FROM (vedi EMAIL.md).
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret, defineString, defineInt } from 'firebase-functions/params';
import { getAuth } from 'firebase-admin/auth';
import { createHash } from 'node:crypto';
import nodemailer from 'nodemailer';
import { linkNostro, testoEmail, emailValida, puoInviare, mittente, RITORNO, TIPI } from './email-account.js';

const SMTP_PASSWORD = defineSecret('SMTP_PASSWORD');
const SMTP_HOST = defineString('SMTP_HOST', { default: 'smtps.aruba.it' });
const SMTP_PORT = defineInt('SMTP_PORT', { default: 465 });
const SMTP_USER = defineString('SMTP_USER', { default: '' });
const SMTP_FROM = defineString('SMTP_FROM', { default: 'Cerottino <info@cerottino.it>' });

export const emailAccount = onCall({ region: 'europe-west1', secrets: [SMTP_PASSWORD], maxInstances: 5, timeoutSeconds: 30 }, async req => {
  const { tipo, email: perEmail, nuova } = req.data || {};
  if (!TIPI.includes(tipo)) throw new HttpsError('invalid-argument', 'tipo');
  if (!SMTP_USER.value()) throw new HttpsError('failed-precondition', 'smtp');
  // Verifica e cambio: solo per chi ha fatto l'accesso, sul proprio indirizzo. Reset: chiunque, ma con un limite.
  let email;
  if (tipo === 'reset') email = String(perEmail || '').trim().toLowerCase();
  else {
    if (!req.auth?.token?.email) throw new HttpsError('unauthenticated', 'accesso');
    email = req.auth.token.email;
  }
  if (!emailValida(email) || (tipo === 'cambio' && !emailValida(nuova))) throw new HttpsError('invalid-argument', 'email');
  const ref = db.doc(`limitiEmail/${createHash('sha256').update(email).digest('hex')}`);
  const adesso = Date.now();
  const ok = await db.runTransaction(async t => {
    const s = await t.get(ref);
    const storia = (s.exists ? s.data().inviate : []) || [];
    if (!puoInviare(storia, adesso)) return false;
    t.set(ref, { inviate: [...storia.filter(x => adesso - x < 3600000), adesso], scade: Timestamp.fromMillis(adesso + 86400000) });
    return true;
  });
  if (!ok) throw new HttpsError('resource-exhausted', 'troppe');
  const impostazioni = { url: RITORNO, handleCodeInApp: false };
  let linkFb;
  try {
    linkFb = tipo === 'verifica' ? await getAuth().generateEmailVerificationLink(email, impostazioni)
      : tipo === 'reset' ? await getAuth().generatePasswordResetLink(email, impostazioni)
      : await getAuth().generateVerifyAndChangeEmailLink(email, String(nuova).trim(), impostazioni);
  } catch (e) {
    // Reset per un indirizzo senza account: rispondiamo come se fosse partita, per non rivelare chi è iscritto.
    if (tipo === 'reset' && e?.code === 'auth/user-not-found') return { ok: true };
    logger.error('Link non creato', { tipo, codice: e?.code });
    throw new HttpsError('internal', 'link');
  }
  const a = tipo === 'cambio' ? String(nuova).trim() : email;
  const posta = nodemailer.createTransport({ host: SMTP_HOST.value(), port: SMTP_PORT.value(), secure: SMTP_PORT.value() === 465,
    auth: { user: SMTP_USER.value(), pass: SMTP_PASSWORD.value() } });
  try {
    await posta.sendMail({ from: mittente(SMTP_FROM.value()), to: a, ...testoEmail(tipo, linkNostro(linkFb, tipo), { nuova: a }) });
  } catch (e) {
    // Il motivo senza indirizzi del destinatario (solo il mittente, che è nostro).
    logger.error('Email non inviata', { tipo, codice: e?.code || e?.responseCode, comando: e?.command, motivo: /sender/i.test(e?.message || '') ? e.message : String(e?.response || '').slice(0, 200) });
    throw new HttpsError('unavailable', 'smtp');
  }
  return { ok: true };
});
