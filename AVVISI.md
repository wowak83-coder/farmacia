# Avviso di dose saltata (F-03): cosa configurare

L'app manda una notifica push a chi ha attivato l'avviso (Account › Avvisi in famiglia) se una dose
non è segnata come presa 30 minuti dopo l'orario. Il controllo lo fa una Cloud Function ogni 5 minuti
(`functions/index.js`, logica in `avvisi.js`). Senza i passi qui sotto l'app funziona lo stesso, ma gli avvisi non arrivano.

## 1. Chiave APNs per le notifiche su iPhone (una volta sola)
1. developer.apple.com › Certificates, Identifiers & Profiles › **Keys** › **+**.
2. Nome "Cerottino push", spunta **Apple Push Notifications service (APNs)**, Continue › Register.
3. Scarica il file `.p8` (si scarica una volta sola: tienilo al sicuro, non nel repository) e annota il **Key ID**.
4. Console Firebase › progetto `farmacia-di-casa-eu` › ⚙️ Impostazioni progetto › **Cloud Messaging** ›
   Configurazione app Apple (Cerottino iOS) › **Chiave di autenticazione APNs** › Carica:
   il `.p8`, il Key ID e il Team ID (lo stesso usato per Accedi con Apple).

## 2. Xcode
1. `npm run ios` come sempre (installa il nuovo plugin `@capacitor-firebase/messaging`).
2. Target App › **Signing & Capabilities** › **+ Capability** › **Push Notifications**
   (`App.entitlements` ha già `aps-environment`: Xcode aggiunge la capacità all'App ID).
3. Archive e caricamento come per le altre versioni.

## 3. Pubblicare regole e Cloud Function
Serve il piano Blaze (già attivo per i documenti). Dal Mac, nella cartella del progetto:

```bash
npm i -g firebase-tools        # una volta sola
firebase login                 # una volta sola
(cd functions && npm ci)
firebase deploy --only firestore:rules,storage,functions --project farmacia-di-casa-eu
```

Al primo deploy Firebase chiede di attivare alcune API (Cloud Functions, Cloud Build, Artifact Registry,
Cloud Scheduler, Eventarc): rispondi di sì. Il deploy copia `avvisi.js` e `calcoli.js` in `functions/`.

Costi: una funzione ogni 5 minuti sono circa 8.700 esecuzioni al mese, dentro la quota gratuita
(2 milioni); Cloud Scheduler è gratis fino a 3 job. Le letture del database sono poche (solo i profili con l'avviso attivo).

## 4. Android
Niente da fare oltre al nuovo build: usa il `google-services.json` che c'è già.

## Come provarlo
1. Su iPhone: Account › Avvisi in famiglia › accendi l'avviso su un profilo (iOS chiede il permesso per le notifiche).
2. Crea una terapia con un orario tra 2 minuti e non segnare la dose.
3. Circa 30-35 minuti dopo l'orario arriva "Dose non segnata". Toccandola si apre il profilo sulla pagina Terapie.
4. Log della funzione: console Firebase › Functions › `avvisoDoseSaltata` › Log.

## Prove automatiche
`test/avvisi.test.mjs` (in `npm test`) e `test/avvisi.emu.mjs` sugli emulatori:
```bash
cp avvisi.js calcoli.js functions/ && (cd functions && npm i)
npx firebase emulators:exec --only firestore --project demo-cerottino "node test/avvisi.emu.mjs"
```
