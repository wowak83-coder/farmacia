// Firebase App Check: dimostra a Firebase che le richieste arrivano dalla vera app Cerottino
// (App Attest di Apple sull'iPhone, reCAPTCHA Enterprise sul sito) e non da uno script
// che ha copiato la chiave API pubblica. Le regole di sicurezza restano la protezione principale:
// App Check è un secondo strato.
//
// Finché nella console Firebase App Check è in "monitoraggio" le richieste senza gettone passano
// lo stesso, quindi un errore qui non blocca mai l'app. Il blocco ("Applica") si accende dalla
// console solo quando quasi tutti hanno aggiornato l'app (guida: APPCHECK.md).
// Qui c'è solo la logica pura (provata in test/appcheck.test.mjs); il collegamento a Firebase
// è in firebase-init.js.

// Chiave del sito reCAPTCHA Enterprise creata dalla console Firebase (App Check → app web).
// È pubblica come la chiave API. Vuota = App Check spento sul sito.
export const CHIAVE_RECAPTCHA = '6Let8FIuAAAAAI7Vpa4kSBAKTF8PsF5bwXnA1KWi';

// Su un iPhone di sviluppo o nel simulatore App Attest non funziona: con questa voce a '1'
// (impostata dall'Inspector di Safari) si usa il "fornitore di debug", che stampa nella console
// di Xcode un gettone da registrare in Firebase. Mai attiva nelle copie degli utenti.
export const CHIAVE_DEBUG = 'cerottino-appcheck-debug';

// Indirizzi dove App Check sul sito non va acceso: prove in locale e test con gli emulatori.
const HOST_LOCALI = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/;

// Quale App Check usare: 'ios' (App Attest tramite il plugin nativo), 'sito' (reCAPTCHA Enterprise)
// oppure null (spento). Android resta spento finché l'app non è su Google Play (serve Play Integrity
// collegato alla Play Console).
export function modoAppCheck({ piattaforma, host = '', chiaveSito = CHIAVE_RECAPTCHA, progetto = '' }) {
  if (String(progetto).startsWith('demo-')) return null;
  if (piattaforma === 'ios') return 'ios';
  if (piattaforma === 'android') return null;
  if (!chiaveSito || HOST_LOCALI.test(host)) return null;
  return 'sito';
}

// Il plugin nativo risponde { token, expireTimeMillis }: lo controlliamo prima di passarlo a Firebase,
// così un valore strano diventa un errore chiaro (e la richiesta parte senza gettone) invece di un blocco.
export function gettoneValido(r) {
  const token = typeof r?.token === 'string' ? r.token : '';
  const scade = Number(r?.expireTimeMillis);
  if (!token || !Number.isFinite(scade) || scade <= 0) throw new Error('App Check: gettone nativo non valido');
  return { token, expireTimeMillis: scade };
}

// Una promessa che si arrende dopo ms millisecondi: l'avvio dell'app non aspetta mai App Check.
export function conLimite(promessa, ms, messaggio = 'App Check: tempo scaduto') {
  let t;
  return Promise.race([
    Promise.resolve(promessa).finally(() => clearTimeout(t)),
    new Promise((_, no) => { t = setTimeout(() => no(new Error(messaggio)), ms); }),
  ]);
}
