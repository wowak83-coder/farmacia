# Passaggio a Capacitor 9 (F-24)

Questa PR porta l'app da Capacitor 8 a Capacitor 9 (e tutti i plugin alla 9). Toglie le 7 vulnerabilità alte di
`npm audit` (restano 7 moderate di `firebase-tools`, solo per i test). Il sito non cambia.
Comprende anche App Check (PR 95): `@capacitor-firebase/app-check` passa dalla 8.7 alla 9.0. Dopo la build, nella console di
Xcode controlla che non ci siano errori di App Check (App Attest) all'avvio, come in APPCHECK.md.

## Cosa serve sul Mac
- **Node 24 o più** (hai la 26: va bene).
- **Xcode 27 o più** (hai la 27.2: va bene).
- **Android Studio 2026.1.4 o più**, solo per Android (Aiuto › Controlla aggiornamenti).

## Prima build dopo l'unione
1. In `~/Progetti/farmacia` metti da parte le modifiche locali e scarica:
   ```
   git stash
   git pull
   npm ci
   ```
   Questa PR cambia `project.pbxproj`, `Info.plist` e `Package.swift`. Se dopo `git stash pop` ci sono conflitti,
   tieni la versione nuova e rimetti a mano solo il numero di build (Xcode › App › General).
2. `npm run ios`. La prima compilazione è più lenta: Capacitor ora si compila da `node_modules`.
   Per `npm run test:small` / `test:ios` cancella prima la cartella `build/ios-simulatore` (`rm -rf build/ios-simulatore`):
   se contiene ancora i pacchetti Swift di Capacitor 8 la compilazione per il simulatore fallisce.
3. Prova sul simulatore e poi sull'iPhone:
   - apertura;
   - accesso con Apple e con Google (il ritorno nell'app passa dal nuovo `App.swift`);
   - scansione;
   - promemoria con Presa e Rimanda;
   - sveglia;
   - widget e Watch;
   - Face ID;
   - notifica push dei familiari.
4. Android: `npm run android`. Android Studio propone l'aggiornamento di Gradle: accetta (AGP 9.4.1, Gradle 9.8.2).

## Cosa è cambiato
- **iOS**:
  - minimo iOS 16 (prima 15);
  - nuovo avvio SwiftUI: `App.swift` e `CapacitorView.swift`, quest'ultimo mostra `CerottinoViewController` con i nostri plugin;
  - `AppDelegate` senza finestra e `SceneDelegate` vuoto;
  - tolti `Main.storyboard` e `debug.xcconfig`;
  - `Info.plist` ridotto;
  - le notifiche push usano `banner` e `list` al posto di `alert`.
- **Android**:
  - API 37, minimo Android 8 (API 26);
  - AGP 9.4.1, Gradle 9.8.2, google-services 4.5.0;
  - R8 attivo nella release, con le regole per i nostri plugin in `proguard-rules.pro`;
  - edge-to-edge in `MainActivity`;
  - tolto il modulo Cordova, che non usiamo.
- **GitHub Actions**: Node 24.
- **Plugin**:
  - Firebase Authentication/Messaging 9;
  - Privacy Screen 3;
  - gli altri tutti alla 9.

Se qualcosa non va dopo la build, si torna indietro annullando questa PR: il sito non dipende da Capacitor.
