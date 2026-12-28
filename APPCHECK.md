# Firebase App Check (dalla versione 1.0.5)

App Check fa portare a ogni richiesta verso Firestore, Storage e Authentication un **gettone** che
dimostra che arriva dalla vera app Cerottino. Chi copia la chiave API pubblica e scrive uno script
non ha il gettone. Le regole di sicurezza restano la difesa principale: App Check è un secondo strato.

- **iPhone:** App Attest di Apple (gratis), tramite il plugin `@capacitor-firebase/app-check`.
- **Sito:** reCAPTCHA Enterprise, punteggio invisibile senza test da risolvere (10.000 verifiche al mese gratis).
- **Android:** spento finché l'app non è su Google Play (serve Play Integrity collegato alla Play Console).

Il codice è in `appcheck.js` (logica, provata in `test/appcheck.test.mjs`) e in `firebase-init.js`.
Se il gettone non arriva, l'app funziona lo stesso **finché in console App Check non è su "Applica"**.

## Si fa in tre tempi

1. **Prima del merge:** crei la chiave reCAPTCHA per il sito e la mandi a Claude (passi 1-3).
2. **Con la 1.0.5:** registri l'app iOS e compili con App Attest (passi 4-6).
3. **Due o tre settimane dopo l'uscita della 1.0.5:** guardi le statistiche e accendi il blocco (passi 7-8).
   Se lo accendessimo subito, chi ha ancora la 1.0.4 o prima non riuscirebbe più a usare l'app.

## 1. Chiave reCAPTCHA del sito

Con l'account Google proprietario del progetto:

1. Apri [Google Cloud > Sicurezza > reCAPTCHA](https://console.cloud.google.com/security/recaptcha?project=farmacia-di-casa-eu).
   Se chiede di attivare l'API reCAPTCHA Enterprise, attivala.
2. **Crea chiave**: nome `Cerottino sito`, piattaforma **Sito web**.
3. Domini: `www.cerottino.it` e `cerottino.it`.
4. Lascia **disattivata** la verifica con casella di controllo ("Utilizza la verifica tramite casella di controllo"):
   deve restare invisibile.
5. Crea e copia l'**ID chiave** (inizia di solito con `6L`). È pubblica come la chiave API:
   mandala a Claude, che la scrive in `appcheck.js` (`CHIAVE_RECAPTCHA`).

## 2. Registra il sito in App Check

1. [Console Firebase > App Check](https://console.firebase.google.com/project/farmacia-di-casa-eu/appcheck), scheda **App**.
2. Sull'app web scegli **reCAPTCHA Enterprise**, incolla l'ID chiave, lascia la durata del gettone a 1 ora e salva.

## 3. Aggiungi App Check alla chiave API del sito

Il 27 dicembre 2026 la Browser key è stata limitata a 4 API. Senza questa aggiunta il sito non riesce a chiedere il gettone.

1. [Google Cloud > Credenziali](https://console.cloud.google.com/apis/credentials?project=farmacia-di-casa-eu) > **Browser key (auto created by Firebase)**.
2. In **Restrizioni delle API** aggiungi **Firebase App Check API** (restano anche le 4 di prima) e salva.
3. Aspetta 5 minuti, poi prova ad accedere dal sito.

## 4. Registra l'app iOS in App Check

1. Console Firebase > App Check > scheda **App** > app iOS `com.wowak83.farmaciadicasa`.
2. Scegli **App Attest**, ID team `2V8ZVUQG8H`, salva. DeviceCheck non serve.

## 5. Compila la 1.0.5 sul Mac

```sh
git pull
npm install
npm run ios
```

In Xcode, target **App** > **Signing & Capabilities**: deve comparire **App Attest** (l'autorizzazione è già nel file
`App.entitlements`). Se non c'è, premi **+ Capability** e aggiungi App Attest. Se Xcode segnala un errore sul profilo,
premi **Try Again**: con la firma automatica aggiorna da solo l'App ID.

## 6. Prova sull'iPhone vero

App Attest funziona solo su un iPhone vero, non nel simulatore. Apri l'app, accedi, apri un farmaco.
Dopo qualche minuto, in Console Firebase > App Check > scheda **API** > Cloud Firestore devono comparire
richieste **verificate**.

Solo se ti serve provare nel simulatore: da Safari > Sviluppo > Simulatore > Cerottino scrivi nella console
`localStorage.setItem('cerottino-appcheck-debug', '1')`, riapri l'app e copia dalla console di Xcode la riga
"Firebase App Check debug token". In Console Firebase > App Check > app iOS > menu ⋮ > **Gestisci token di debug**
aggiungilo. Toglilo quando hai finito. Non usarlo mai sulle copie degli utenti.

## 7. Guarda le statistiche (2-3 settimane)

Console Firebase > App Check > scheda **API**: per Cloud Firestore, Cloud Storage e Authentication guarda la quota
di richieste **verificate**. Le richieste non verificate arrivano da chi ha ancora la 1.0.4 o prima (o da script).
**Non premere "Applica"** finché le verificate non sono quasi tutte (circa il 95%).

## 8. Accendi il blocco

Premi **Applica** in quest'ordine, un servizio al giorno: Cloud Firestore, Cloud Storage, Authentication.
Dopo ognuno prova l'app sull'iPhone e sul sito. Se qualcosa non va, **Annulla applicazione** rimette tutto
come prima in pochi minuti.

Poi spunta "Valutare Firebase App Check" nella checklist della DPIA, con la data.

## Note

- La funzione `avvisoDoseSaltata` gira sul server con l'SDK Admin: App Check non la tocca.
- Le notifiche push e l'accesso con Apple o Google passano dagli SDK nativi, che usano lo stesso App Check nativo.
- L'informativa privacy cita App Attest e reCAPTCHA Enterprise (cookie tecnico `_GRECAPTCHA`, solo sul sito).
