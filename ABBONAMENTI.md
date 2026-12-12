# Spazio per i documenti e Cerottino Plus

## Come funziona, in breve

- **Piano gratuito**: 100 MB per foto e PDF (circa 250 pagine fotografate), per tutto l'account, cioè per tutti i profili insieme. Tutto il resto dell'app resta gratis.
- **Avvisi**: dall'80% compare un avviso in Documenti; al 100% l'app non carica altri file e apre la schermata Plus. I documenti salvati restano sempre tutti.
- **Cerottino Plus**: 5 GB. Proposta: **1,99 €/mese o 19,99 €/anno**.
- Se Plus scade, non si cancella nulla: semplicemente non si aggiungono file finché non si torna sotto i 100 MB.

I numeri stanno in `spazio.js` (`PIANI`) e in `firestore.rules` (`limiteByte`, `limiteFile`): vanno cambiati **in entrambi i posti**.

### Perché il limite non si può aggirare

Le regole di Firebase non sanno sommare le dimensioni dei file, quindi l'app tiene un contatore:

- `users/{uid}/spazio/uso` → `{ byte, file }`, il totale usato;
- `users/{uid}/allegati/{id}` → una "prenotazione" per ogni file, con la sua dimensione.

Per caricare un file l'app prima lo prenota: nella stessa transazione crea la prenotazione e alza il contatore della stessa cifra. Le regole controllano che i conti tornino e che non si superi il limite del piano. Storage accetta il file solo se la prenotazione esiste e ha **esattamente** la sua dimensione. Chi modificasse l'app non può quindi caricare più del dovuto, né azzerare il contatore. È tutto provato con gli emulatori Firebase (`test/regole-spazio.emu.mjs`, 31 controlli).

Non serve nessuna Cloud Function per il limite: costa zero in più.

### Costi (Storage in UE, prezzi indicativi di listino Google: controllali nella console)

- Spazio: circa 0,026 $ al GB al mese. Un utente gratuito pieno (100 MB) costa **circa 0,003 $ al mese**; 10.000 utenti tutti pieni costano circa 26 $ al mese.
- Download: circa 0,12 $ al GB. Le foto si scaricano solo quando si aprono, e restano in memoria finché l'app è aperta.
- Un utente Plus pieno (5 GB) costa circa 0,13 $ al mese, contro circa 1,39 € netti che ti restano da 1,99 € (tolta l'IVA del 22% e il 15% di Apple con lo Small Business Program).
- Tieni l'avviso di budget a 5 € su Google Cloud.

## Cosa fare adesso (con Blaze attivo)

1. Firebase → **Firestore → Regole**: incolla `firestore.rules` e pubblica.
2. Firebase → **Storage → Regole**: incolla `storage.rules` e pubblica. La prima volta la console chiede di **consentire a Storage di leggere Firestore**: accetta (serve per controllare le prenotazioni).
3. Se avevi già caricato file di prova prima di questa versione, non si aprono più (non hanno la prenotazione): eliminali e ricaricali.
4. Per regalare Plus a qualcuno (tester, amici): Firestore → collezione `abbonamenti` → documento con id = uid dell'utente → campi `piano` (stringa `plus`) e `fino` (timestamp di scadenza). Solo tu puoi scriverlo dalla console; l'app non può.

## Quando hai l'account Apple Developer (a pagamento)

Gli abbonamenti in un'app iOS **devono** passare dagli acquisti in-app di Apple (regola 3.1.1 della App Review). L'app è già pronta, spenta (`abbonamento.js`, `attivi: false`). Per accenderla:

### 1. App Store Connect
1. **Contratti, imposte e banking**: firma il contratto "Paid Applications", inserisci IBAN e moduli fiscali.
2. Iscriviti all'**App Store Small Business Program** (commissione 15% invece del 30%).
3. App → **Abbonamenti** → crea il gruppo "Cerottino Plus" con due prodotti:
   - `cerottino_plus_mensile`, 1 mese, 1,99 €;
   - `cerottino_plus_annuale`, 1 anno, 19,99 €.
   Per ognuno: nome e descrizione in italiano e uno screenshot della schermata Plus per la revisione.
4. **In famiglia (Family Sharing)**: lascialo spento all'inizio. Plus vale già per tutti i profili dell'account, e una volta acceso non si può più spegnere.
5. **Chiavi**: Utenti e accessi → Integrazioni → crea una chiave "In-App Purchase" (file .p8) e una chiave API App Store Connect. Servono a RevenueCat.

### 2. RevenueCat (gratis fino a 2.500 $ di incassi al mese)
1. Crea un progetto e aggiungi l'app iOS con il bundle id di Cerottino; carica le chiavi del punto 1.5.
2. Crea l'**entitlement** `plus` e collegaci i due prodotti.
3. Crea l'**offering** `default` con i pacchetti Monthly e Annual.
4. In App Store Connect imposta l'URL delle "App Store Server Notifications" che ti dà RevenueCat.
5. Copia la **chiave pubblica iOS** (`appl_...`).

### 3. Firebase: estensione di RevenueCat
1. Firebase → Extensions → installa **"Enable In-App Purchases with RevenueCat"**, nella stessa regione UE del database.
2. Attiva l'opzione che imposta i **custom claims** sugli utenti: mette `revenueCatEntitlements: ["plus"]` sull'account, che è ciò che leggono le regole.
3. Copia in RevenueCat (Integrations → Firebase) l'URL del webhook e il segreto che ti dà l'estensione.

### 4. Nell'app
1. `npm i @revenuecat/purchases-capacitor` e poi `npm run ios` (fa `cap sync`).
2. In Xcode → target App → Signing & Capabilities → aggiungi **In-App Purchase**.
3. In `abbonamento.js`: `attivi: true` e `revenueCatChiaveIos: 'appl_...'`.
4. `ios/App/App/PrivacyInfo.xcprivacy`: aggiungi il tipo di dato "Purchase History" (collegato all'utente, non usato per tracciamento, scopo "App Functionality"). Fai lo stesso nelle etichette privacy di App Store Connect.
5. Prova con un account **Sandbox** (Impostazioni → App Store → Account sandbox) e poi su TestFlight: acquisto, "Ripristina acquisti", annullamento, rinnovo.

## Pagamenti sul web e regole UE

- **Sul web (PWA)** per ora non si compra: chi ha Plus dall'iPhone lo ritrova anche sul web, perché è legato all'account. Se un giorno vorrai vendere anche dal sito, la strada più semplice è **RevenueCat Web Billing** con **Stripe**: lo stesso entitlement `plus` vale ovunque. In quel caso l'IVA delle vendite web la gestisci tu (regime OSS per i clienti UE), a meno di usare un "merchant of record" come Paddle o Lemon Squeezy.
- **Dentro l'app iOS** non bisogna invitare a pagare altrove. Nell'UE il Digital Markets Act permette, con un'autorizzazione di Apple, di linkare a un pagamento esterno, ma Apple applica comunque commissioni e un iter in più: per un'app piccola non conviene. Per questo, dentro l'app iOS, la schermata Plus non parla mai del sito.
- **IVA**: sugli acquisti nell'App Store il venditore è Apple, che incassa e versa l'IVA di ogni paese. Tu ricevi da Apple il netto: chiedi al commercialista come registrarlo.

## Privacy e termini (già aggiornati in questa versione)

- **Termini d'uso**: nuova sezione "8 bis" con piano gratuito, Plus, rinnovo automatico, annullamento, cosa succede alla scadenza.
- **Informativa privacy**: il contatore di spazio e RevenueCat come responsabile (riceve solo l'id casuale dell'account e i dati dell'acquisto, mai dati sanitari). Prima di accendere gli acquisti, firma il DPA di RevenueCat (dalla dashboard).
- Non ho cambiato la versione del consenso: RevenueCat non riceve dati sanitari. Se preferisci far riaccettare a tutti l'informativa, basta cambiare `CONSENSO_VERSIONE` in `index.html`.
- **Elimina account**: se l'utente ha Plus, l'app ricorda che l'abbonamento Apple va annullato a parte (Apple lo chiede).
