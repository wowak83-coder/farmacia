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
| Abbonamento Plus | Nascosto nella prima versione, come su iPhone (vedi in fondo) |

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

### Lista dei passi, in ordine

| # | Passo | Chi | Note |
|---|---|---|---|
| 1 | Account sviluppatore personale (25 $) e verifica dell'identità | Fabrizio | Fatto il 13/12, in attesa di verifica |
| 2 | **Verifica di un telefono Android vero** con l'app Play Console | Fabrizio | Android 10 o successivo, niente emulatore. Va bene il telefono di un amico, una volta sola |
| 3 | Chiave di caricamento: `npm run android:chiave` + backup | Fabrizio sul Mac | Vedi sotto |
| 4 | Creare l'app nella Play Console | Fabrizio | Nome, lingua, gratuita, dichiarazioni |
| 5 | Moduli "Contenuti dell'app" e scheda dello Store | Fabrizio | Testi e tabelle già pronti qui sotto |
| 6 | Primo `.aab`: `npm run android:release` e caricamento nel **test chiuso** | Fabrizio sul Mac | |
| 7 | Impronte di "Firma dell'app" di Google Play in Firebase | Fabrizio | Senza, "Continua con Google" non va |
| 8 | 12 tester iscritti per **14 giorni di fila** | Fabrizio + tester | Il passo più lungo: cercare i tester subito |
| 9 | Questionario e richiesta di accesso alla produzione | Fabrizio | Risposta in circa 7 giorni |
| 10 | Pubblicazione in produzione | Fabrizio | |

### Account sviluppatore
- https://play.google.com/console → account **personale**: **25 $ una tantum** (Apple invece chiede 99 $/anno).
- Google verifica la tua identità con un documento: può richiedere qualche giorno.
- **Verifica del telefono**: gli account personali nuovi devono dimostrare di avere un telefono Android vero
  (Android 10 o successivo, non "rootato"; l'emulatore non vale). Nella Play Console tocca **Visualizza dettagli** sul compito
  di verifica, sul telefono installa l'app **Google Play Console**, accedi con lo stesso account, inquadra il codice QR e tocca
  **Verifica**. Dura un minuto e il telefono può essere di un'altra persona: non serve tenerlo.
  ([guida di Google](https://support.google.com/googleplay/android-developer/answer/14316361))
- Un account **organizzazione** salterebbe la regola dei tester qui sotto, ma richiede un numero D-U-N-S (ditta/società).

### La regola dei 12 tester (account personali nuovi)
Prima di poter pubblicare per tutti, Google chiede un **test chiuso con almeno 12 tester** che restino iscritti
per **14 giorni di fila**. Poi rispondi a un breve questionario e chiedi l'accesso alla produzione
(la risposta arriva di solito in circa 7 giorni). Conviene partire presto:
1. Raccogli 15 persone (meglio qualcuna in più: se uno si disiscrive, il conteggio dei 14 giorni rischia di ripartire)
   con un account Google e un telefono Android: famiglia, amici, follower Instagram.
2. Crea un **Gruppo Google** (https://groups.google.com, es. `cerottino-tester`) e aggiungi lì le loro email: così le gestisci in un posto solo.
3. Play Console → **Test → Test chiuso** → canale "Alpha" → **Tester** → aggiungi il Gruppo Google.
4. Carica la prima versione (sotto) e invia il **link di adesione**: devono accettare l'invito, **installare l'app** e
   restare iscritti 14 giorni. Chiedi di usarla davvero e di lasciarti un parere privato dal Play Store: Google guarda anche questo.
   Testo pronto per l'invito:
   > Ciao! Sto per pubblicare Cerottino, la mia app per tenere in ordine i medicinali di casa. Prima Google mi chiede 12 persone che la provino per 14 giorni. Ti va di aiutarmi? Apri questo link dal telefono Android, tocca "Diventa un tester", poi installa l'app dal Play Store: [LINK]. Basta tenerla installata per due settimane e provarla ogni tanto. Grazie!

### Chiave di caricamento (una volta sola)
```
git pull
npm install
npm run android:chiave
```
Crea la chiave in `Documenti/Cerottino-chiave-Play/` (fuori dal progetto) e il file `android/keystore.properties`
(che non va su GitHub), e stampa **una password** e due **impronte**.
1. Salva la password nell'app **Password** del Mac.
2. Fai un **backup** della cartella `Cerottino-chiave-Play` (chiavetta o iCloud Drive).
3. Aggiungi le due impronte in Firebase (app Android → **Aggiungi impronta digitale**): servono se installi a mano la versione release.

Se perdi la chiave, Google Play ne accetta una nuova dopo una richiesta dalla Play Console
(**Integrità dell'app → Richiedi reimpostazione della chiave di caricamento**): l'app non si perde, perché la firma finale la mette Google.

### Creare il file da caricare (.aab)
```
npm run android:release
```
Ricostruisce l'app, la copia nel progetto Android e crea il file firmato. Ogni volta il **numero di versione** sale di uno
(la Play Console non accetta due volte lo stesso numero). Il file pronto finisce sulla **Scrivania**, ad esempio
`Cerottino-1.0-1.aab`.
- Per cambiare il nome della versione: `npm run android:release -- --nome 1.1`
- Se la Play Console dice che il numero è già usato: `npm run android:release -- --codice 5` (un numero più alto).
- In alternativa, da Android Studio: **Build → Generate Signed App Bundle or APK** con la stessa chiave.

Al primo caricamento lascia attiva la **Firma dell'app da parte di Google Play**.

### Impronte per l'app scaricata dal Play Store (importante)
L'app che arriva dal Play Store è firmata da Google con un'altra chiave: Play Console →
**Test e rilascio → Configurazione → Integrità dell'app → Firma dell'app**. Copia **SHA-1 e SHA-256** del
"certificato della chiave di firma dell'app" e aggiungile in Firebase (app Android → Aggiungi impronta digitale).
Non serve ricompilare: Firebase le usa subito. Senza questo passo, "Continua con Google" non funziona per i tester
(l'accesso con email sì).

### Creare l'app
Play Console → **Crea app**:
- Nome: `Cerottino` · Lingua predefinita: **Italiano** · App o gioco: **App** · Gratuita o a pagamento: **Gratuita**
  (attenzione: una volta pubblicata gratuita non si può rendere a pagamento; gli abbonamenti dentro l'app restano possibili).
- Spunta le dichiarazioni (norme del programma, leggi sull'esportazione USA).

### Scheda dello Store (Crescita → Presenza nello Store → Scheda principale)
**Nome dell'app** (max 30): `Cerottino: farmaci e promemoria`

**Breve descrizione** (max 80):
> Medicinali di casa in ordine: scadenze, terapie e promemoria per tutta la famiglia

**Descrizione completa** (max 4000):
> Cerottino tiene in ordine i medicinali di casa e ti ricorda quando prenderli.
>
> ARMADIETTO
> • Aggiungi un farmaco inquadrando il codice sulla confezione: nome, principio attivo e formato arrivano dal catalogo ufficiale AIFA.
> • Scadenze sempre sotto controllo, con avviso prima che un farmaco scada.
> • Scorte calcolate in automatico: sai quando la confezione sta finendo.
> • Il foglietto illustrativo ufficiale AIFA a un tocco.
>
> TERAPIE E PROMEMORIA
> • Orari e dosi per ogni terapia, con notifiche anche ad app chiusa.
> • Storico delle dosi prese e saltate, e un PDF chiaro da mostrare al medico.
> • Promemoria per rinnovare la ricetta.
>
> TUTTA LA FAMIGLIA
> • Un profilo per ogni persona e anche per cani e gatti, con i medicinali veterinari.
> • Ricette e referti in foto o PDF, collegati ai farmaci.
> • Contatti della tua farmacia e del tuo medico, farmacie vicine e una scheda di emergenza da usare come sfondo della schermata di blocco.
>
> PRIVACY
> • Nessuna pubblicità, nessun dato venduto.
> • I dati sono salvati in Europa e li vedi solo tu.
> • Blocco con impronta o codice del telefono, notifiche anonime, schermata nascosta nelle app recenti.
> • Esporti tutti i tuoi dati quando vuoi, ed elimini l'account dall'app.
>
> Cerottino non è un dispositivo medico: non fa diagnosi, non cura e non previene malattie, e non sostituisce il parere del medico o del farmacista. Per ogni dubbio su un farmaco chiedi al tuo medico o farmacista.
>
> Dati dei farmaci: AIFA, licenza CC BY 4.0. Elenco farmacie: Ministero della Salute, licenza IODL 2.0.

(Google chiede che le app per la salute che non sono dispositivi medici lo dicano nella descrizione: è la penultima frase.)

**Grafica**
(i file sono nella Libreria del progetto Claude)
- Icona 512×512: `android/play-store-icona-512.png`
- Immagine in evidenza 1024×500: `android/play-store-in-evidenza.png`
- Screenshot del telefono 1080×1920, nell'ordine: cartella `play-store/screenshot-telefono/` (6 immagini)
  (oppure fai le tue sull'emulatore, dopo aver spento "Proteggi lo schermo" in Account)

**Dettagli di contatto** (Presenza nello Store → Impostazioni dello Store)
- Categoria: **Medicina** · Tag: Medicina, Salute e fitness
- Email: `info@cerottino.it` (è pubblica, la stessa della privacy) · Sito web: `https://www.cerottino.it`

### Contenuti dell'app (Monitora e migliora → Norme → Contenuti dell'app)
- **Norme sulla privacy**: `https://www.cerottino.it/privacy.html`
- **Accesso all'app**: "Tutte o alcune funzionalità sono limitate" → aggiungi le istruzioni con lo **stesso account di prova
  usato per Apple** (email + password, email già confermata, con qualche farmaco e una terapia). Istruzioni: "Accedi con email e password".
- **Annunci**: No.
- **Classificazione dei contenuti**: categoria **Tutte le altre app** (o "Utilità, produttività, comunicazione o altro"):
  nessuna violenza, sesso, linguaggio, sostanze controllate (i farmaci da banco e su ricetta non contano come
  "droghe"), nessuna interazione tra utenti, nessuna condivisione della posizione, niente acquisti digitali per ora.
- **Pubblico di destinazione**: **18 anni e oltre**. L'app non è pensata per bambini.
- **App per la salute**: spunta **Gestione dei farmaci e delle terapie** (e, se compare, "Promemoria"). Alla domanda
  sui dispositivi medici: Cerottino **non** è un dispositivo medico regolamentato.
- **App governative**: No. **Funzionalità finanziarie**: nessuna. **App di notizie**: No.
- **ID pubblicità**: No (Cerottino non lo usa).
- **Eliminazione dell'account**: Sì, si può eliminare dall'app (Account → Elimina account) e dal web:
  `https://www.cerottino.it/privacy.html#elimina-account`. Eliminare solo alcuni dati senza chiudere l'account: sì, dall'app.
- **Sveglie esatte** (se la Play Console lo chiede per `SCHEDULE_EXACT_ALARM`): l'app è un **promemoria per i farmaci**
  scelto dall'utente, l'ora esatta serve perché la dose va presa a quell'ora; l'utente può spegnerla da Account.

### Sicurezza dei dati (Data safety)
Raccoglie o condivide dati? **Sì**. Criptati in transito? **Sì**. L'utente può chiedere l'eliminazione? **Sì**.

| Tipo di dato | Raccolto | Condiviso | Obbligatorio? | Scopo |
|---|---|---|---|---|
| Informazioni personali → Indirizzo email | Sì | No | Sì | Gestione account |
| Informazioni personali → Nome (da Google, e nomi dei profili) | Sì | No | No | Funzionalità dell'app, gestione account |
| Informazioni personali → ID utente | Sì | No | Sì | Funzionalità dell'app, gestione account |
| Informazioni personali → Altre informazioni (contatti di farmacia e medico) | Sì | No | No (facoltativo) | Funzionalità dell'app |
| Salute e fitness → Informazioni sanitarie (farmaci, terapie, dosi, scheda di emergenza) | Sì | No | Sì | Funzionalità dell'app |
| Foto e video → Foto (ricette e referti) | Sì | No | No (facoltativo) | Funzionalità dell'app |
| File e documenti (PDF allegati) | Sì | No | No (facoltativo) | Funzionalità dell'app |

- Per ognuno: trattamento **non temporaneo** (restano salvati nell'account).
- **Non** dichiarare: posizione (per le farmacie vicine la distanza si calcola sul telefono e la posizione non si invia),
  contatti della rubrica, ID dispositivo o pubblicità, analisi, log degli arresti anomali, cronologia web.
- Firebase e Google Cloud sono **fornitori di servizi** per tuo conto: non conta come "condivisione".
- La scansione del codice avviene sul telefono: le immagini della fotocamera non vengono inviate.
- Quando accenderai Plus aggiungi: Informazioni finanziarie → **Cronologia acquisti** (raccolta, scopo gestione account).

### Paesi
**Produzione → Paesi/regioni**: solo **Italia** all'inizio (testi, catalogo AIFA e farmacie sono italiani).
Puoi aggiungerne altri più avanti.

### Livello API
L'app punta ad **Android 16 (API 36)**, quello che Google chiede per le app nuove e gli aggiornamenti dal 31 agosto 2026.
Ogni anno Google alza il requisito: nell'estate 2027 servirà aggiornare Capacitor e passare all'API 37.

## 4b. Promemoria come sveglia (F-13)

In Account › Notifiche e promemoria c'è **Promemoria come sveglia**, come su iPhone. Le dosi suonano con il suono della
sveglia (volume sveglia, anche in silenzioso) e il suono si ripete finché non tocchi **Presa** (si apre Cerottino e
segna la dose) o **Rimanda 10 min**. Se tocchi la notifica, Cerottino chiede se l'hai presa. Dopo 30 minuti senza
risposta smette (la dose resta da segnare in Oggi). Il testo è sempre anonimo.

- Codice: `SvegliaPlugin.java` (stessi metodi del plugin iOS) e `SvegliaReceiver.java` (suona, Rimanda).
  Usa `AlarmManager.setAlarmClock` e il permesso **Sveglie e promemoria** (`SCHEDULE_EXACT_ALARM`): da Android 14 va
  concesso a mano, e attivando l'opzione l'app apre la schermata delle impostazioni.
- Canale di notifica "Sveglia delle dosi": chi vuole che suoni anche con Non disturbare lo consente nelle impostazioni
  del canale. Niente schermata a tutto schermo (Google la permette solo alle app di sveglia e chiamate).
- Dopo un riavvio del telefono le sveglie ripartono alla prima apertura di Cerottino (come le notifiche).
- Da provare su un telefono vero: suono a telefono bloccato e in silenzioso, Presa, Rimanda, tocco sulla notifica.

## 5. Abbonamento Plus su Android (nascosto, come su iPhone)

Nella prima versione per il Play Store Plus non si vede (scelta del 14/12/2026, `mostraPlusSuAndroid: false` in
`abbonamento.js`): niente prezzi né inviti, restano i limiti gratuiti con messaggi neutri.

Su Android gli abbonamenti passano da **Google Play Billing**; RevenueCat gestisce sia Apple sia Google e Plus
vale per l'account (comprato su iPhone vale anche su Android e viceversa). I passi per accenderlo (prodotti nella
Play Console, collegamento a RevenueCat, chiave `goog_...`) sono in `ABBONAMENTI.md`. Il progetto Android non
richiede modifiche: il plugin di RevenueCat aggiunge da solo il permesso di fatturazione.

## 6. Verifica automatica su GitHub

Ogni pull request che tocca l'app Android viene compilata da GitHub (Actions → **App Android**): se diventa
rossa, qualcosa si è rotto. Facoltativo: se in GitHub → Settings → Secrets and variables → Actions crei il secret
`GOOGLE_SERVICES_JSON` con il contenuto di `google-services.json`, ogni compilazione produce anche un **APK di prova**
scaricabile (Artifacts) da installare sul telefono.
