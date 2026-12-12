# Cerottino per Android: come provarlo e pubblicarlo

L'app Android è la stessa di iPhone: stesso codice, stesso account, stessi dati.
La cartella `android/` è il progetto che apri con **Android Studio** sul MacBook.

Cosa c'è, come su iPhone:

| Funzione | Su Android |
|---|---|
| Accesso | Google (nativo, con il selettore degli account del telefono) ed email + password. "Accedi con Apple" per ora solo su iPhone |
| Promemoria | Notifiche locali, anonime di base. Android 13+ chiede il permesso; per l'ora esatta serve "Sveglie e promemoria" (lo chiediamo una volta, poi si cambia da Account) |
| Blocco app | Impronta, volto o codice/PIN/sequenza del telefono |
| Privacy | Cerottino è nascosto nelle app recenti e gli screenshot sono bloccati (si può spegnere da Account → "Proteggi lo schermo", utile per fare le schermate del Play Store). Niente backup automatico su Google Drive |
| Scansione | Fotocamera per il codice sulla scatola e foto di ricette/referti |
| PDF per il medico | Menu Condividi di Android (WhatsApp, Gmail, Drive, stampa…) |
| Tasto Indietro | Chiude la finestra aperta; se non c'è niente aperto, manda l'app in background |
| Icona | Cerotto sorridente, icona adattiva + icona "a tema" di Android 13 |
| Abbonamento Plus | Spento, come su iPhone (vedi in fondo) |

---

## 1. Installare Android Studio sul MacBook (una volta)

1. Scarica Android Studio da https://developer.android.com/studio (versione **Mac con chip Apple**), trascinalo in Applicazioni e aprilo.
2. Procedura guidata: scegli **Standard** e lascia scaricare tutto (qualche GB, serve un po' di tempo).
3. Se non l'hai già: Node.js è già installato (lo usi per iOS).

## 2. Firebase: aggiungere l'app Android (una volta)

Progetto **farmacia-di-casa-eu** → https://console.firebase.google.com/project/farmacia-di-casa-eu/settings/general

1. Nel Terminale, nella cartella del progetto:
   ```
   git pull
   npm install
   npm run android:impronte
   ```
   Stampa due righe, **SHA-1** e **SHA-256**: sono le "impronte" della chiave di prova del tuo Mac.
   (Se la chiave non c'è ancora la crea lo script, uguale a quella che creerebbe Android Studio.)
2. In Firebase: **Impostazioni progetto → Le tue app → Aggiungi app → Android**.
   - Nome pacchetto: `com.wowak83.farmaciadicasa` (identico a iOS)
   - Nickname: `Cerottino Android`
   - Certificato di firma SHA-1: incolla lo **SHA-1** del punto 1
   - **Registra app**, poi **Scarica google-services.json**.
3. Copia il file in `android/app/google-services.json` (non finisce su GitHub: è nel `.gitignore`).
4. Torna in Impostazioni progetto → app Android → **Aggiungi impronta digitale** → incolla anche lo **SHA-256**.
5. Controlla che in **Authentication → Metodo di accesso** Google sia attivo (lo è già per iOS).

> Senza le impronte giuste l'app parte, ma "Continua con Google" dà errore. Se cambi Mac servono le impronte del nuovo Mac.

6. **Foto e PDF dei Documenti**: l'app Android li scarica da `https://localhost`, che va aggiunto alle origini CORS
   (`storage-cors.json` è già aggiornato). Apri Cloud Shell dalla console Google Cloud del progetto e lancia:
   ```
   cat > cors.json <<'EOF'
   [{"origin":["https://www.cerottino.it","https://cerottino.it","https://wowak83-coder.github.io","capacitor://localhost","https://localhost","http://localhost","http://localhost:8080"],"method":["GET"],"responseHeader":["Content-Type"],"maxAgeSeconds":3600}]
   EOF
   gcloud storage buckets update gs://farmacia-di-casa-eu.firebasestorage.app --cors-file=cors.json
   ```
7. Se in Google Cloud hai **limitato la chiave API del browser** per sito (lista della DPIA), aggiungi anche
   `https://localhost/*` tra i siti consentiti, altrimenti l'app Android non riesce a parlare con Firebase.

## 3. Avviare l'app

```
npm run android
```

Controlla `google-services.json`, prepara i file dell'app e apre Android Studio. La prima volta Android Studio
scarica Gradle e le librerie (qualche minuto: in basso vedi "Gradle sync").

Poi in alto scegli il dispositivo e premi **▶ Run**.

**Sull'emulatore** (telefono finto sul Mac):
- **Device Manager** (icona del telefono a destra) → **+** → **Create Virtual Device** → **Pixel 8** →
  immagine di sistema **API 36 con "Google Play"** (serve Google Play per l'accesso con Google) → Fine.
- Nell'emulatore entra con un account Google (Impostazioni → Account) prima di provare "Continua con Google".
- L'impronta si simula dai "…" dell'emulatore → **Fingerprint** → Touch sensor (prima imposta un PIN e un'impronta nelle Impostazioni dell'emulatore).

**Sul tuo telefono Android** (se ne hai uno):
- Impostazioni → Informazioni sul telefono → tocca 7 volte **Numero build** → si attivano le Opzioni sviluppatore.
- Impostazioni → Sistema → Opzioni sviluppatore → attiva **Debug USB**.
- Collega il cavo al Mac, sul telefono tocca **Consenti**: il telefono compare in Android Studio accanto a ▶.

Ogni volta che cambia il codice dell'app (index.html, ecc.) rilancia `npm run android`
(oppure `npm run build && npx cap sync android` con Android Studio già aperto) e premi ▶.

### Cosa provare
- Accesso con Google e con email; uscita e nuovo accesso.
- Terapia con un orario tra 2 minuti: arriva il promemoria? (la prima volta l'app chiede il permesso per le notifiche e poi "Sveglie e promemoria").
- Account → Blocca con impronta; chiudi e riapri l'app.
- Nelle app recenti Cerottino è coperto; tasto Indietro su una finestra aperta la chiude.
- Scansione di una scatola, foto di una ricetta, PDF per il medico → Condividi.
- Telefono in tema scuro: Cerottino resta chiaro (come su iPhone).

## 4. Google Play Console

### Account sviluppatore
- https://play.google.com/console → crea un account **personale**: **25 $ una tantum** (Apple invece chiede 99 $/anno).
- Google verifica la tua identità (documento) e il telefono: può richiedere qualche giorno.
- Un account **organizzazione** salterebbe la regola dei tester qui sotto, ma richiede un numero D-U-N-S (ditta/società).

### La regola dei 12 tester (account personali nuovi)
Prima di poter pubblicare per tutti, Google chiede un **test chiuso con almeno 12 tester** che restino iscritti
per **14 giorni di fila**. Poi rispondi a un breve questionario e chiedi l'accesso alla produzione
(la risposta arriva di solito in circa 7 giorni). Conviene partire presto:
1. Raccogli 12–15 persone con un account Google e un telefono Android (famiglia, amici, follower Instagram).
2. Play Console → **Test → Test chiuso** → crea un canale, aggiungi le loro email (o un Gruppo Google).
3. Carica la prima versione (vedi sotto), invia il link di adesione: devono **accettare l'invito e installare l'app**, e restare iscritti 14 giorni. Chiedi di usarla davvero e lasciarti un parere: Google guarda anche questo.

### Creare il file da caricare (.aab)
1. In `android/app/build.gradle` aumenta **versionCode** (1, 2, 3… a ogni caricamento) e se vuoi **versionName** ("1.0", "1.1"…).
2. `npm run android`, poi in Android Studio: **Build → Generate Signed App Bundle or APK → Android App Bundle**.
3. La prima volta **Create new…** keystore: è la tua **chiave di caricamento**.
   - Salvala **fuori** dalla cartella del progetto (es. in Documenti), con una password forte nel portachiavi/gestore password.
   - **Fanne un backup** (chiavetta o cloud cifrato): se la perdi si può sostituire tramite il supporto Google, ma è una seccatura.
   - Non va mai su GitHub (il `.gitignore` blocca `*.jks` e `*.keystore`).
4. Variante **release** → Create. Il file è in `android/app/release/app-release.aab`: lo carichi nella Play Console.
5. Lascia attiva la **Firma dell'app da parte di Google Play** (proposta al primo caricamento).

### Impronte per l'app scaricata dal Play Store (importante)
L'app che arriva dal Play Store è firmata da Google con un'altra chiave: Play Console →
**Test e rilascio → Configurazione → Integrità dell'app → Firma dell'app**. Copia **SHA-1 e SHA-256** sia del
"certificato della chiave di firma dell'app" sia del "certificato della chiave di caricamento" e aggiungile in
Firebase (app Android → Aggiungi impronta digitale). Riscarica `google-services.json`, ricompila e ricarica.
Senza questo, "Continua con Google" non funziona per i tester.

### Scheda dello Store e moduli obbligatori
- **Nome**: Cerottino. **Breve descrizione** (max 80 caratteri), descrizione completa: si possono riusare i testi dell'App Store.
- **Icona 512×512**: `play-store-icona-512.png` (te l'ho preparata). **Immagine in evidenza** 1024×500 e almeno 2 **screenshot** del telefono (spegni prima "Proteggi lo schermo" in Account).
- **Categoria**: Medicina. **Pubblico di destinazione**: 18+. **Annunci**: no.
- **Accesso all'app**: l'app chiede l'accesso, quindi dai ai revisori un **account di prova** (email + password confermata) con qualche farmaco già inserito.
- **Norme sulla privacy**: `https://www.cerottino.it/privacy.html`
- **Eliminazione dell'account** (obbligatorio per le app con account): `https://www.cerottino.it/privacy.html#elimina-account`
- **Dichiarazione app per la salute** (Contenuti dell'app → App per la salute): scegli la gestione di farmaci/terapie e promemoria; Cerottino **non** è un dispositivo medico e non fa diagnosi.
- **Classificazione dei contenuti**: questionario, categoria "Utilità/Produttività", nessun contenuto sensibile.
- **Sicurezza dei dati** (Data safety), da compilare così finché Plus è spento:

| Tipo di dato | Raccolto | Condiviso | Obbligatorio? | Scopo |
|---|---|---|---|---|
| Informazioni personali → Indirizzo email | Sì | No | Sì | Gestione account |
| Informazioni personali → Nome (da Google) | Sì | No | No | Gestione account |
| Informazioni personali → ID utente | Sì | No | Sì | Gestione account, funzionalità |
| Salute e fitness → Informazioni sanitarie (farmaci, terapie, dosi, documenti) | Sì | No | Sì | Funzionalità dell'app |
| Foto e video → Foto (ricette e referti) | Sì | No | No (facoltativo) | Funzionalità dell'app |
| File e documenti (PDF allegati) | Sì | No | No (facoltativo) | Funzionalità dell'app |

  - I dati sono **criptati in transito**: sì. L'utente può **chiedere l'eliminazione**: sì (in app e al link sopra).
  - Niente pubblicità, analisi, posizione, contatti, ID dispositivo, log di arresti anomali.
  - Firebase e Google Cloud sono **fornitori di servizi** per conto tuo: non conta come "condivisione".
  - La scansione del codice avviene sul telefono: le immagini della fotocamera non vengono inviate.
  - Quando accenderai Plus aggiungi: Informazioni finanziarie → **Cronologia acquisti** (raccolta, scopo gestione account; la vede RevenueCat).

### Livello API
L'app punta ad **Android 16 (API 36)**, quello che Google chiede per le app nuove e gli aggiornamenti dal 31 agosto 2026.
Ogni anno Google alza il requisito: nell'estate 2027 servirà aggiornare Capacitor e passare all'API 37.

## 5. Abbonamento Plus su Android (spento, come su iPhone)

Su Android gli abbonamenti passano da **Google Play Billing**; RevenueCat gestisce sia Apple sia Google e Plus
vale per l'account (comprato su iPhone vale anche su Android e viceversa). I passi per accenderlo (prodotti nella
Play Console, collegamento a RevenueCat, chiave `goog_...`) sono in `ABBONAMENTI.md`. Il progetto Android non
richiede modifiche: il plugin di RevenueCat aggiunge da solo il permesso di fatturazione.

## 6. Verifica automatica su GitHub

Ogni pull request che tocca l'app Android viene compilata da GitHub (Actions → **App Android**): se diventa
rossa, qualcosa si è rotto. Facoltativo: se in GitHub → Settings → Secrets and variables → Actions crei il secret
`GOOGLE_SERVICES_JSON` con il contenuto di `google-services.json`, ogni compilazione produce anche un **APK di prova**
scaricabile (Artifacts) da installare sul telefono.
