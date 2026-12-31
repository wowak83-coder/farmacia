// Promemoria del sito anche a sito chiuso (notifiche push web), soprattutto per chi ha Android e usa
// Cerottino dal browser. Funzioni senza Firebase, usate dal sito (index.html) e dalla Cloud Function
// promemoriaWeb (functions/index.js, copiato lì al deploy come avvisi.js).
//
// Come funziona: il sito calcola da sé le prossime dosi (anche con la Protezione avanzata, perché i dati
// li decifra il telefono) e salva in users/{uid}/pushWeb/{id} solo gli ORARI, senza nomi di farmaci o di
// persone. Ogni minuto la funzione cerca chi ha un orario adesso e manda una notifica anonima, cifrata
// per quel browser (standard Web Push con chiavi VAPID): il servizio push del browser non la può leggere.

// Chiave pubblica VAPID (si crea con `npx web-push generate-vapid-keys`; la privata è il secret
// VAPID_PRIVATA delle Cloud Functions, vedi PUSH-WEB.md). Vuota = promemoria push spenti, il sito usa
// i promemoria del service worker come prima.
export const VAPID_PUBBLICA = 'BN2TWkj4Md57W08l9fnb5gi1f42hmJRP7VrX7FgvOJBCd_sjRzHDgkiG-wSmILnPChKWh_mzCndqQA59hZ7Yr7U';

export const MAX_ORARI = 300;          // ~14 giorni di dosi; il documento resta piccolo
export const GIORNI = 14;
export const TITOLO = 'Cerottino';
export const TESTO_DOSE = 'È ora della tua terapia. Apri Cerottino per i dettagli.';
export const TESTO_APRI = 'Apri Cerottino per continuare a ricevere i promemoria delle dosi.';
export const PREFISSO_APRI = 'A';      // "A2027-01-14T08:01": l'ultimo avviso, "apri il sito"

const due = n => String(n).padStart(2, '0');
// "AAAA-MM-GGTHH:MM" in ora locale (sul server TZ=Europe/Rome, come gli orari delle dosi).
export function minuto(d) {
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}`;
}

// Dalle prossime dosi (calc.prossimeDosi) all'elenco degli orari da salvare: uno per minuto, ordinati,
// al massimo MAX_ORARI. Se l'elenco è tagliato, dopo l'ultimo orario un avviso "apri Cerottino"
// (all'apertura il sito riscrive l'elenco).
export function orariPush(dosi, { max = MAX_ORARI } = {}) {
  const visti = [...new Set((dosi || []).map(d => d.quando instanceof Date ? minuto(d.quando) : null).filter(Boolean))].sort();
  if (visti.length <= max) return visti;
  const tenuti = visti.slice(0, max - 1);
  const [g, o] = tenuti.at(-1).split('T');
  const [h, m] = o.split(':').map(Number);
  const [y, mo, d] = g.split('-').map(Number);
  return [...tenuti, PREFISSO_APRI + minuto(new Date(y, mo - 1, d, h, m + 1))];
}

// Cosa mandare per un orario trovato in elenco.
export function messaggioPush(voce) {
  return String(voce).startsWith(PREFISSO_APRI)
    ? { titolo: TITOLO, testo: TESTO_APRI, tag: 'cerottino-apri' }
    : { titolo: TITOLO, testo: TESTO_DOSE, tag: 'cerottino-dose' };
}

// L'iscrizione del browser (PushSubscription.toJSON()) è valida per noi?
export function iscrizioneValida(s) {
  return !!s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length <= 1000
    && !!s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string'
    && s.keys.p256dh.length <= 200 && s.keys.auth.length <= 100;
}

// La chiave VAPID in base64url → Uint8Array, come la vuole pushManager.subscribe.
export function chiaveInByte(b64) {
  const s = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
