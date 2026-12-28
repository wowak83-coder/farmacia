# Cerottino su iPhone: da Xcode a TestFlight e all'App Store

Guida passo passo per l'account **Apple Developer Program** (individuale, attivato il 12/12/2026).
Tu fai i clic nelle console e in Xcode; il codice è già pronto in questo repository.

Dati fissi da usare ovunque:

| Cosa | Valore |
|---|---|
| Bundle ID | `com.wowak83.farmaciadicasa` (non si può più cambiare dopo il primo caricamento) |
| Nome sull'App Store | **Cerottino** |
| Lingua principale | Italiano |
| SKU | `cerottino-ios` (codice interno, non lo vede nessuno) |
| Privacy | https://www.cerottino.it/privacy.html |
| Assistenza | https://www.cerottino.it/supporto.html |
| Email di contatto | info@cerottino.it |

---

## 0. Aspettare che l'iscrizione sia attiva

L'email "Abbonamento confermato" arriva subito, ma l'account a volte si attiva dopo qualche ora (fino a 48).
È attivo quando su https://developer.apple.com/account vedi la sezione **Certificates, IDs & Profiles**
e su https://appstoreconnect.apple.com vedi **App** (non solo "Accordi").

Appena entri in App Store Connect, apri **Attività commerciali** (o "Accordi, imposte e banche") e accetta
eventuali accordi in sospeso. Per un'app **gratuita** basta l'accordo "Free Apps", che è già incluso.

---

## 1. Xcode: firmare l'app con il tuo team

1. Nel Terminale, nella cartella del progetto:
   ```
   git pull
   npm install
   npm run ios
   ```
   (Serve `ios/App/App/GoogleService-Info.plist`, che hai già sul Mac.) Si apre Xcode.
2. A sinistra clicca **App** (l'icona blu in alto) → target **App** → scheda **Signing & Capabilities**.
3. **Automatically manage signing**: acceso.
4. **Team**: scegli il tuo team a pagamento (il tuo nome, *senza* "Personal Team").
   Se non compare: Xcode → Settings → Accounts → seleziona il tuo ID Apple → **Download Manual Profiles**,
   oppure togli e rimetti l'account.
5. Sotto deve comparire la capacità **Sign in with Apple** (arriva dal file `App.entitlements` del repository).
   Xcode registra da solo l'App ID `com.wowak83.farmaciadicasa` con Sign in with Apple attivo.
   Se vedi un errore rosso, fai una foto e mandamela.
6. Controllo (facoltativo): su https://developer.apple.com/account/resources/identifiers/list deve esserci
   l'identificatore `com.wowak83.farmaciadicasa` con **Sign In with Apple** spuntato.
7. Collega l'iPhone, sceglilo in alto come destinazione e premi ▶︎. Prova **Accedi con Apple**:
   con questo account adesso deve funzionare.

---

## 2. Firebase: attivare Apple come metodo di accesso

Serve sia per entrare con Apple sia per **revocare** il collegamento quando qualcuno elimina l'account
(Apple lo pretende: linea guida 5.1.1(v)).

### 2a. Una chiave "Sign in with Apple" (una volta)
1. https://developer.apple.com/account/resources/authkeys/list → **+**.
2. Nome: `Cerottino Firebase`. Spunta **Sign in with Apple** → **Configure** → Primary App ID:
   `com.wowak83.farmaciadicasa` → Save → Continue → **Register**.
3. **Download**: scarica il file `AuthKey_XXXXXXXXXX.p8`. Si può scaricare **una volta sola**:
   salvalo in un posto sicuro (non su GitHub). Annota il **Key ID** (10 caratteri).
4. Annota anche il tuo **Team ID**: https://developer.apple.com/account → Membership details (10 caratteri).

### 2b. In Firebase
Progetto **farmacia-di-casa-eu** → **Authentication → Metodo di accesso → Aggiungi nuovo provider → Apple**.
1. **Attiva**.
2. *ID servizio*: `com.wowak83.farmaciadicasa.web`, il Services ID creato su developer.apple.com (Identifiers → Services IDs) con dominio `farmacia-di-casa-eu.firebaseapp.com` e return URL `https://farmacia-di-casa-eu.firebaseapp.com/__/auth/handler`. Serve per "Accedi con Apple" sul sito; l'app iOS funziona comunque.
3. Sezione **Configurazione del flusso di codice OAuth**:
   - ID team Apple: il Team ID del punto 2a.4
   - ID chiave: il Key ID del punto 2a.3
   - Chiave privata: apri il file `.p8` con TextEdit e incolla **tutto** il contenuto
     (comprese le righe `-----BEGIN PRIVATE KEY-----` e `-----END PRIVATE KEY-----`).
4. **Salva**.

Prova: sull'iPhone accedi con Apple, poi Account → Elimina account. Dopo, su iPhone in
Impostazioni → il tuo nome → Accedi con Apple, Cerottino non deve più comparire.

---

## 3. App Store Connect: creare la scheda dell'app (prenota il nome)

https://appstoreconnect.apple.com → **App** → **+** → **Nuova app**.

| Campo | Cosa scrivere |
|---|---|
| Piattaforme | iOS |
| Nome | `Cerottino` (se fosse occupato: `Cerottino – Farmaci di casa`) |
| Lingua principale | Italiano |
| ID pacchetto | `com.wowak83.farmaciadicasa` (lo trovi nel menu dopo il punto 1) |
| SKU | `cerottino-ios` |
| Accesso utente | Accesso completo |

Il nome è prenotato appena salvi. Poi in **Informazioni sull'app**:
- **Sottotitolo** (max 30): `Farmaci, scadenze e promemoria`
- **Categoria**: principale **Medicina**, secondaria **Salute e fitness**
- **Diritti sui contenuti**: "Sì, contiene contenuti di terzi e ho i diritti" → i dati dei farmaci sono
  open data AIFA (CC BY 4.0) e l'elenco farmacie del Ministero (IODL 2.0), entrambi con licenza che ne permette l'uso.
- **URL informativa sulla privacy**: https://www.cerottino.it/privacy.html

---

## 4. Archiviare e caricare la prima build

1. Ogni volta prima di caricare: `npm run ios` (ricostruisce l'app web e la copia dentro Xcode).
2. In Xcode, in alto come destinazione scegli **Any iOS Device (arm64)**.
3. Versione: target App → General → **Version** `1.0`, **Build** `1`.
   Ad ogni nuovo caricamento la **Build** deve salire (2, 3, …); la Version cambia solo per i rilasci.
4. Menu **Product → Archive**. Alla fine si apre l'Organizer.
5. **Distribute App** → **App Store Connect** → **Upload** → lascia le opzioni predefinite → **Upload**.
6. Dopo 10–30 minuti la build compare in App Store Connect → Cerottino → **TestFlight** (arriva anche un'email).
   La domanda sulla crittografia non compare: è già risposta nell'app (nessuna crittografia proprietaria).

---

## 5. TestFlight: provarla sul tuo iPhone (test interno)

1. App Store Connect → Cerottino → **TestFlight** → **Test interno** → **+** → gruppo `Io`
   → aggiungi te stesso → spunta "Distribuisci automaticamente le build".
2. Sull'iPhone installa l'app **TestFlight** dall'App Store, apri l'invito arrivato per email → **Installa**.
3. Il test interno non passa dalla revisione Apple: è immediato (fino a 100 persone del tuo account).
4. Per amici e parenti senza account sviluppatore serve il **test esterno**: crea un gruppo esterno,
   compila "Informazioni di test" (email di contatto, cosa provare, account demo del punto 6e) e la prima build
   va in una breve revisione beta (di solito meno di un giorno). Poi puoi condividere un link pubblico.

Cosa provare: accesso con Apple, Google ed email; aggiunta farmaco con scansione; una terapia con promemoria
(la notifica deve arrivare ad app chiusa); Face ID; documento con foto; PDF per il medico; elimina account.

---

## 6. Preparare la pubblicazione sull'App Store

Tutto in App Store Connect → Cerottino → versione **1.0 (Preparazione per l'invio)**.

### 6a. Testi (Italiano)

**Testo promozionale** (max 170, si cambia senza nuova revisione):
> L'armadietto dei medicinali di tutta la famiglia, animali compresi: scadenze, terapie e promemoria in un posto solo. Gratis, senza pubblicità, dati in Europa.

**Descrizione** (max 4000):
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
> • Contatti della tua farmacia e del tuo medico, farmacie vicine e una scheda di emergenza da tenere sulla schermata di blocco.
>
> PRIVACY
> • Nessuna pubblicità, nessun dato venduto.
> • I dati sono salvati in Europa e li vedi solo tu.
> • Blocco con Face ID e notifiche anonime.
> • Esporti tutti i tuoi dati quando vuoi, ed elimini l'account dall'app.
>
> Cerottino non è un dispositivo medico e non sostituisce il parere del medico o del farmacista.
>
> Dati dei farmaci: AIFA, licenza CC BY 4.0. Elenco farmacie: Ministero della Salute, licenza IODL 2.0.

**Parole chiave** (max 100, separate da virgola senza spazi; non ripetere nome e sottotitolo):
```
armadietto,medicinali,terapie,pillole,AIFA,bugiardino,ricetta,famiglia,dosi,farmacia,veterinario
```

**URL di assistenza**: https://www.cerottino.it/supporto.html
**URL di marketing** (facoltativo): https://www.cerottino.it
**Copyright**: `2026 Fabrizio Seghi`

### 6b. Privacy dell'app ("etichette nutrizionali")
App Store Connect → Cerottino → **Privacy dell'app** → Inizia. Deve corrispondere al file `PrivacyInfo.xcprivacy`.

- Raccogli dati? **Sì**.
- Tipi di dati da spuntare:
  - **Salute e fitness → Salute**
  - **Informazioni di contatto → Nome** e **Indirizzo email**
  - **Contenuti utente → Foto o video** (le foto di ricette e referti)
  - **Informazioni finanziarie → Altre informazioni finanziarie** (l'importo delle fatture delle visite, dalla 1.0.4)
  - **Identificatori → ID utente**
- Per **ognuno**: utilizzo **Funzionalità dell'app**; collegati all'identità dell'utente **Sì**; usati per il tracciamento **No**.
- **Non** spuntare: Posizione (resta sul telefono, non viene inviata), Dati diagnostici, Dati d'uso, Acquisti
  (quando accenderai Plus aggiungeremo "Acquisti → Cronologia acquisti").

### 6c. Classificazione per età
Rispondi al questionario: tutto **No / Nessuno**, tranne la domanda su **contenuti medici o di trattamento**
(Cerottino parla di farmaci e terapie): rispondi **Sì / Rari**. Nessun contenuto generato da altri utenti, nessuna chat,
nessun browser web libero. Accetta l'età che risulta.

### 6d. Stato di operatore commerciale (DSA, Unione Europea)
App Store Connect → **Attività commerciali** → Conformità DSA. Finché l'app è **gratuita e senza acquisti**
puoi dichiarare di **non essere un operatore commerciale**. Quando accenderai Plus diventerai operatore
commerciale: Apple pubblicherà sull'App Store indirizzo, telefono ed email di contatto (ne parliamo col commercialista).

### 6e. Account demo per la revisione Apple
I revisori devono poter entrare senza il tuo ID Apple.
1. Sul web o nell'app crea un account **email + password** con un indirizzo tuo che puoi aprire
   (per esempio un alias della tua email), conferma l'indirizzo dal link.
2. Mettici dentro due profili (uno persona, uno animale), qualche farmaco, una terapia con promemoria e un documento finto.
3. In **Informazioni per la revisione dell'app**: spunta "Accesso richiesto", scrivi email e password,
   e nelle note (in inglese):
   > Cerottino is a personal medicine cabinet and medication reminder app for families in Italy. It is not a medical device and gives no diagnosis or dosage advice. Medicine data comes from the Italian Medicines Agency (AIFA) open data. To test the barcode scan, use the "Search" field instead (e.g. "Tachipirina"). Account deletion: Account → Elimina account. Health data is stored in Firebase (EU region), never used for ads or tracking.

### 6f. Screenshot
Servono solo quelli **iPhone 6,9"** (1320 × 2868 o 1290 × 2796), da 3 a 10. L'app è solo per iPhone, niente iPad.
Te li posso preparare io con dati di esempio e una frase sopra ogni schermata, come i post Instagram.

### 6g. Plus nella prima versione
Deciso il 13/12/2026: su iPhone la versione 1.0 **non mostra Plus** (PR 28), così non ci sono funzioni "in arrivo"
(linea guida 2.1). Restano i limiti gratuiti (100 MB di documenti, 6 profili). Plus arriverà in un aggiornamento con
gli acquisti in-app (accordo **Paid Apps**, conto bancario e moduli fiscali in App Store Connect, RevenueCat,
parere del commercialista: vedi ABBONAMENTI.md). Nei testi dello store non citare Plus né prezzi.

Nota: Apple chiede che le app nel campo sanitario siano pubblicate da chi offre il servizio (linea guida 5.1.1(ix)).
Cerottino non offre prestazioni sanitarie (è un promemoria personale), quindi come sviluppatore individuale va bene,
ma se un revisore lo contesta si risponde così; per il futuro una ditta o società risolverebbe del tutto.

---

## 7. Dopo il primo rilascio
- Nuova versione: aumenta Build (e Version se è un rilascio), `npm run ios`, Archive, Upload, poi in App Store Connect
  crea la nuova versione e scegli la build.
- Il rinnovo dell'iscrizione Apple è il 12/12/2027 (98,99 €). Se scade, l'app sparisce dall'App Store.
