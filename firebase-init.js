// Inizializzazione Firebase condivisa da index.html e login.html.
// Funziona sia come web app (GitHub Pages) sia dentro l'app iOS (Capacitor).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, initializeAuth, indexedDBLocalPersistence }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { getFirestore, initializeFirestore, persistentLocalCache } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';
import { firebaseConfig } from './firebase-config.js';

// Dentro le app iOS e Android il "ponte" di Capacitor definisce window.Capacitor prima della pagina.
export const isNative = !!window.Capacitor?.isNativePlatform?.();
// 'ios', 'android' oppure 'web'. Serve per i pochi testi e comportamenti che cambiano tra i telefoni.
export const piattaforma = isNative ? (window.Capacitor.getPlatform?.() || 'ios') : 'web';
export const isAndroid = piattaforma === 'android';
export const isIOS = piattaforma === 'ios';

export const app = initializeApp(firebaseConfig);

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

// Allegati dei documenti (foto e PDF): Cloud Storage nella stessa regione UE del database.
export const storage = getStorage(app);

// Plugin nativi (solo nelle app iOS e Android). Sul web restano null.
// Filesystem e Share servono per salvare e condividere il PDF per il medico.
// NativeBiometric: blocco con Face ID / Touch ID / impronta. PrivacyScreen: nasconde i dati nell'elenco app aperte.
// App: tasto "Indietro" di Android.
let FirebaseAuthentication = null, FirebaseMessaging = null, LocalNotifications = null, Filesystem = null, Share = null,
  NativeBiometric = null, PrivacyScreen = null, App = null, Widget = null, Sveglia = null;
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
}
export { FirebaseAuthentication, FirebaseMessaging, LocalNotifications, Filesystem, Share, NativeBiometric, PrivacyScreen, App, Widget, Sveglia };
