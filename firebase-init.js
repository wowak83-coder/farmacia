// Inizializzazione Firebase condivisa da index.html e login.html.
// Funziona sia come web app (GitHub Pages) sia dentro l'app iOS (Capacitor).
import { initializeApp } from './lib/firebase/firebase-app.js';
import { getAuth, initializeAuth, indexedDBLocalPersistence }
  from './lib/firebase/firebase-auth.js';
import { getFirestore, initializeFirestore, persistentLocalCache, terminate, clearIndexedDbPersistence } from './lib/firebase/firebase-firestore.js';
import { getStorage } from './lib/firebase/firebase-storage.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, CustomProvider }
  from './lib/firebase/firebase-app-check.js';
import { modoAppCheck, gettoneValido, conLimite, CHIAVE_RECAPTCHA, CHIAVE_DEBUG } from './appcheck.js';
import { firebaseConfig } from './firebase-config.js';

// Dentro le app iOS e Android il "ponte" di Capacitor definisce window.Capacitor prima della pagina.
export const isNative = !!window.Capacitor?.isNativePlatform?.();
// 'ios', 'android' oppure 'web'. Serve per i pochi testi e comportamenti che cambiano tra i telefoni.
export const piattaforma = isNative ? (window.Capacitor.getPlatform?.() || 'ios') : 'web';
export const isAndroid = piattaforma === 'android';
export const isIOS = piattaforma === 'ios';

export const app = initializeApp(firebaseConfig);

// App Check (vedi appcheck.js e APPCHECK.md): va acceso subito, prima che Auth, Firestore e Storage
// facciano richieste. Nell'iPhone il gettone arriva da App Attest tramite il plugin nativo, sul sito
// da reCAPTCHA Enterprise. Ogni errore resta qui: senza gettone le richieste partono lo stesso
// (finché in console App Check non è su "Applica").
const modoCheck = modoAppCheck({ piattaforma, host: location.hostname, progetto: firebaseConfig.projectId });
if (modoCheck === 'sito') {
  try {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(CHIAVE_RECAPTCHA), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check non avviato', e); }
} else if (modoCheck === 'ios') {
  try {
    const { registerPlugin } = await import('./vendor/capacitor-core.js');
    const AppCheckNativo = registerPlugin('FirebaseAppCheck');
    let debug = false;
    try { debug = localStorage.getItem(CHIAVE_DEBUG) === '1'; } catch {}
    const pronto = conLimite(AppCheckNativo.initialize({ debugToken: debug, isTokenAutoRefreshEnabled: true }), 5000);
    pronto.catch(e => console.warn('App Check non avviato', e));
    initializeAppCheck(app, {
      provider: new CustomProvider({
        getToken: async () => {
          await pronto;
          return gettoneValido(await conLimite(AppCheckNativo.getToken({ forceRefresh: false }), 10000));
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) { console.warn('App Check non avviato', e); }
}

// Nell'app nativa getAuth() può bloccarsi (cerca popup/iframe che in iOS non esistono):
// usiamo initializeAuth con la sola persistenza IndexedDB.
export const auth = isNative
  ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
  : getAuth(app);
// Email di Firebase (conferma indirizzo, nuova password, cambio email) in italiano.
auth.languageCode = 'it';

// Nelle app: i dati restano anche sul telefono (si aprono senza rete) e la connessione usa il
// "long polling", più affidabile nel WebView di iOS dove lo streaming a volte resta appeso
// per decine di secondi prima di ripiegare (creare o eliminare un profilo era lentissimo).
export const db = isNative
  ? initializeFirestore(app, { localCache: persistentLocalCache(), experimentalForceLongPolling: true })
  : getFirestore(app);

// Se Firestore va in "INTERNAL ASSERTION FAILED" il suo client resta rotto: ogni lettura e scrittura
// fallisce finché l'app non riparte (succedeva sull'iPhone creando un profilo o salvando un farmaco).
// La prima volta ricarichiamo la pagina (le scritture in attesa restano nella cache del telefono);
// se ricapita entro 5 minuti svuotiamo prima la cache locale (si riscarica dal server); poi ci fermiamo.
const CHIAVE_RIPRESA = 'cerottino-ripresa-firestore';
let ripresaInCorso = false;
async function riprendiFirestore() {
  if (ripresaInCorso) return;
  ripresaInCorso = true;
  let st = {};
  try { st = JSON.parse(sessionStorage.getItem(CHIAVE_RIPRESA) || '{}'); } catch {}
  const recente = Date.now() - (st.il || 0) < 5 * 60 * 1000;
  const volte = recente ? (st.volte || 0) : 0;
  if (volte >= 2) return;
  sessionStorage.setItem(CHIAVE_RIPRESA, JSON.stringify({ il: Date.now(), volte: volte + 1 }));
  if (volte === 1 && isNative) {
    try { await terminate(db); await clearIndexedDbPersistence(db); } catch (e) { console.warn('Cache non svuotata', e); }
  }
  setTimeout(() => location.reload(), 300);
}
const eAssert = x => /INTERNAL ASSERTION FAILED/.test(String(x?.message || x || ''));
const consoleErrore = console.error.bind(console);
console.error = (...a) => { consoleErrore(...a); if (a.some(eAssert)) riprendiFirestore(); };
addEventListener('unhandledrejection', e => { if (eAssert(e.reason)) riprendiFirestore(); });
addEventListener('error', e => { if (eAssert(e.error || e.message)) riprendiFirestore(); });

// Allegati dei documenti (foto e PDF): Cloud Storage nella stessa regione UE del database.
export const storage = getStorage(app);

// Plugin nativi (solo nelle app iOS e Android). Sul web restano null.
// Filesystem e Share servono per salvare e condividere il PDF per il medico.
// NativeBiometric: blocco con Face ID / Touch ID / impronta. PrivacyScreen: nasconde i dati nell'elenco app aperte.
// App: tasto "Indietro" di Android.
let FirebaseAuthentication = null, FirebaseMessaging = null, LocalNotifications = null, Filesystem = null, Share = null,
  NativeBiometric = null, PrivacyScreen = null, App = null, Widget = null, Sveglia = null, Calendario = null, Lettore = null, Rubrica = null;
if (isNative) {
  const { registerPlugin } = await import('./vendor/capacitor-core.js');
  FirebaseAuthentication = registerPlugin('FirebaseAuthentication');
  // Notifiche push (avviso di dose saltata, F-03).
  FirebaseMessaging = registerPlugin('FirebaseMessaging');
  LocalNotifications = registerPlugin('LocalNotifications');
  Filesystem = registerPlugin('Filesystem');
  Share = registerPlugin('Share');
  NativeBiometric = registerPlugin('NativeBiometric');
  PrivacyScreen = registerPlugin('PrivacyScreen');
  App = registerPlugin('App');
  // Widget della schermata Home e del blocco schermo (F-05): plugin scritto per Cerottino.
  Widget = registerPlugin('Widget');
  // Promemoria come sveglia (F-13, iPhone con iOS 26): plugin scritto per Cerottino.
  Sveglia = registerPlugin('Sveglia');
  // Agenda (F-12): "Aggiungi al calendario" con la schermata di sistema, senza permessi.
  Calendario = registerPlugin('Calendario');
  // F-16: testo dalle foto (Vision) e campi estratti dal modello sul telefono. Solo iOS: altrove manca.
  if (!isAndroid) Lettore = registerPlugin('Lettore');
  // F-27: "Dalla rubrica" nei Contatti, col selettore di sistema (nessun permesso sulla rubrica).
  Rubrica = registerPlugin('Rubrica');
}
export { FirebaseAuthentication, FirebaseMessaging, LocalNotifications, Filesystem, Share, NativeBiometric, PrivacyScreen, App, Widget, Sveglia, Calendario, Lettore, Rubrica };
