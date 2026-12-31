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

// Gli altri promemoria (come nell'app): un orario con una lettera davanti dice di che si tratta.
// Le dosi non hanno lettera. Il testo è sempre anonimo, uguale per tutti: sul server non c'è nient'altro.
export const TIPI = { ricetta: 'R', agenda: 'G', prenotare: 'P', esito: 'E', impegnativa: 'I', apri: PREFISSO_APRI };
const MESSAGGI = {
  '': { testo: TESTO_DOSE, tag: 'cerottino-dose' },
  R: { testo: 'Una scorta sta per finire. Apri Cerottino per i dettagli.', tag: 'cerottino-ricetta' },
  G: { testo: 'Hai un appuntamento in arrivo. Apri Cerottino per i dettagli.', tag: 'cerottino-agenda' },
  P: { testo: 'Hai un appuntamento da prenotare. Apri Cerottino per i dettagli.', tag: 'cerottino-prenotare' },
  E: { testo: 'Com\'è andato l\'appuntamento? Segna cosa ti hanno detto, finché lo ricordi.', tag: 'cerottino-esito' },
  I: { testo: 'Un\'impegnativa sta per scadere. Apri Cerottino per i dettagli.', tag: 'cerottino-impegnativa' },
  A: { testo: TESTO_APRI, tag: 'cerottino-apri' },
};
// Tutte le voci che il server cerca per un minuto ("2027-01-02T08:00", "R2027-01-02T08:00", ...).
export function vociDelMinuto(m) { return Object.keys(MESSAGGI).map(p => p + m); }

// Dalle prossime dosi (calc.prossimeDosi) e dagli altri promemoria ({ quando, tipo }) all'elenco da salvare:
// uno per minuto e per tipo, ordinati per orario, al massimo `max`. Gli altri promemoria hanno la precedenza
// (sono pochi: l'app ne tiene al massimo 28); se le dosi non ci stanno, dopo l'ultima tenuta un avviso
// "apri Cerottino" (all'apertura il sito riscrive l'elenco).
export function orariPush(dosi, { max = MAX_ORARI, altri = [] } = {}) {
  const extra = [...new Set((altri || []).filter(x => x.quando instanceof Date && MESSAGGI[x.tipo] && x.tipo !== PREFISSO_APRI)
    .map(x => x.tipo + minuto(x.quando)))].slice(0, 40);
  const posti = max - extra.length;
  const visti = [...new Set((dosi || []).map(d => d.quando instanceof Date ? minuto(d.quando) : null).filter(Boolean))].sort();
  let tenute = visti;
  if (visti.length > posti) {
    tenute = visti.slice(0, posti - 1);
    const [g, o] = tenute.at(-1).split('T');
    const [h, m] = o.split(':').map(Number);
    const [y, mo, d] = g.split('-').map(Number);
    tenute.push(PREFISSO_APRI + minuto(new Date(y, mo - 1, d, h, m + 1)));
  }
  const ora = v => v.replace(/^[A-Z]/, '');
  return [...tenute, ...extra].sort((a, b) => ora(a) < ora(b) ? -1 : ora(a) > ora(b) ? 1 : a < b ? -1 : 1);
}

// Cosa mandare per una voce trovata in elenco.
export function messaggioPush(voce) {
  const p = /^[A-Z]/.test(String(voce)) ? String(voce)[0] : '';
  const m = MESSAGGI[p] || MESSAGGI[''];
  // Le dosi hanno il tasto "Presa": il service worker passa il minuto a Cerottino, che sa quali dosi segnare.
  return { titolo: TITOLO, testo: m.testo, tag: m.tag, ...(p === '' ? { minuto: String(voce) } : {}) };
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
