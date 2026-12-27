# Cerottino Plus: piani, prezzi e come accendere i pagamenti

## Piani

| | Gratis per sempre | Cerottino Plus |
|---|---|---|
| Armadietto, scadenze, scorte | ✓ | ✓ |
| Terapie e promemoria | ✓ | ✓ |
| Scansione e foglietto AIFA | ✓ | ✓ |
| Storico dosi e PDF per il medico | fino a 90 giorni, un profilo | anche 6 e 12 mesi, più profili in un PDF, grafici per settimana e mese |
| Esportazione completa dei dati (ZIP) | ✓ | ✓ |
| Profili (animali compresi) | 3 | illimitati (tetto tecnico 100) |
| Spazio per foto e PDF | 100 MB | 5 GB |

**Prezzi**: Annuale **19,99 €/anno** (in evidenza, "risparmi il 33%"), Mensile **2,49 €/mese**, Famiglia **29,99 €/anno**.

**In arrivo** (mostrate nella schermata Plus come "in arrivo", non vendute come incluse): condivisione in famiglia con avviso se si salta una dose, widget e Apple Watch, temi e icone con la mascotte.

Alcune scelte:
- **L'esportazione dei dati è gratis per tutti.** Il GDPR (art. 20, portabilità) dà a chiunque il diritto di avere i propri dati in un formato leggibile: farla pagare esporrebbe a reclami al Garante. È anche un buon argomento di fiducia ("i tuoi dati sono tuoi").
- **Il piano Famiglia** oggi dà Plus a tutto il tuo account (che già contiene i profili dei familiari) e, su iPhone, si condivide fino a 6 persone con "In famiglia" di Apple: ognuno ha Plus sul proprio account. La condivisione dei dati tra account arriverà dopo.
- **Se Plus scade** non si cancella nulla: profili e documenti restano, solo non se ne aggiungono oltre i limiti gratuiti.

I limiti stanno in `spazio.js` (`PIANI`) e in `firestore.rules` (`limiteByte`, `limiteFile`, `limiteProfili`): vanno cambiati **in entrambi i posti**. I prezzi veri li decidi negli store; quelli in `abbonamento.js` sono solo il testo mostrato finché gli acquisti sono spenti.

### Perché il limite non si può aggirare

Le regole di Firebase non sanno sommare le dimensioni dei file, quindi l'app tiene un contatore:

- `users/{uid}/spazio/uso` → `{ byte, file }`, il totale usato;
- `users/{uid}/allegati/{id}` → una "prenotazione" per ogni file, con la sua dimensione.

Per caricare un file l'app prima lo prenota: nella stessa transazione crea la prenotazione e alza il contatore della stessa cifra. Le regole controllano che i conti tornino e che non si superi il limite del piano. Storage accetta il file solo se la prenotazione esiste e ha **esattamente** la sua dimensione. Chi modificasse l'app non può quindi caricare più del dovuto, né azzerare il contatore. Per i **profili** vale lo stesso schema: `users/{uid}/spazio/profili` → `{ n }` e il segno `contato: true` su ogni profilo nuovo. I profili creati prima del limite non si perdono: l'app li aggiunge al conteggio senza controllare il limite, quindi chi ne ha già più di 3 li tiene tutti ma non ne crea altri. È tutto provato con gli emulatori Firebase (`test/regole-spazio.emu.mjs`).

Non serve nessuna Cloud Function per il limite: costa zero in più.

### Costi (Storage in UE, prezzi indicativi di listino Google: controllali nella console)

- Spazio: circa 0,026 $ al GB al mese. Un utente gratuito pieno (100 MB) costa **circa 0,003 $ al mese**; 10.000 utenti tutti pieni costano circa 26 $ al mese.
- Download: circa 0,12 $ al GB. Le foto si scaricano solo quando si aprono, e restano in memoria finché l'app è aperta.
- Un utente Plus pieno (5 GB) costa circa 0,13 $ al mese, contro circa 1,73 € netti che ti restano da 2,49 € al mese (tolta l'IVA del 22% e il 15% dello store con i programmi per piccoli sviluppatori di Apple e Google).
- Tieni l'avviso di budget a 5 € su Google Cloud.

## Cosa fare adesso (con Blaze attivo)

1. Firebase → **Firestore → Regole**: incolla `firestore.rules` e pubblica.
2. Firebase → **Storage → Regole**: incolla `storage.rules` e pubblica. La prima volta la console chiede di **consentire a Storage di leggere Firestore**: accetta (serve per controllare le prenotazioni).
3. Se avevi già caricato file di prova prima di questa versione, non si aprono più (non hanno la prenotazione): eliminali e ricaricali.
4. Per regalare Plus a qualcuno (tester, amici): Firestore → collezione `abbonamenti` → documento con id = uid dell'utente → campi `piano` (stringa `plus`) e `fino` (timestamp di scadenza). Solo tu puoi scriverlo dalla console; l'app non può.

## Accendere i pagamenti

Su iPhone e Android gli abbonamenti **devono** passare dagli acquisti in-app degli store (Apple: regola 3.1.1; Google: norme sui pagamenti di Google Play). Tutto passa da **RevenueCat** (gratis fino a 2.500 $ di incassi al mese), che controlla le ricevute e mette sull'account Firebase il segno `revenueCatEntitlements: ["plus"]` letto dalle regole. L'app è pronta ma spenta (`abbonamento.js`, `attivi: false`).

**Prima versione su iPhone: Plus nascosto** (scelta del 13/12/2026). Con `mostraPlusSuIos: false` l'app per iPhone non nomina mai Plus: niente prezzi, niente "in arrivo", niente badge o inviti. Restano i limiti gratuiti (100 MB, 6 profili (3 fino al 27/12/2026), PDF fino a 90 giorni) con messaggi neutri. Così Apple non rifiuta l'app per funzioni "in arrivo" o acquisti non attivi. Dal 14/12/2026 vale lo stesso per la prima versione Android (`mostraPlusSuAndroid: false`). Il web resta com'è. Chi ha Plus regalato dalla console lo vede anche su iPhone.

**Gli stessi ID ovunque** (entitlement `plus` per tutti):

| Piano | ID prodotto | Google Play: piano base |
|---|---|---|
| Mensile 2,49 € | `cerottino_plus_mensile` | `mensile` (1 mese) |
| Annuale 19,99 € | `cerottino_plus_annuale` | `annuale` (1 anno) |
| Famiglia 29,99 € | `cerottino_plus_famiglia` | `annuale` (1 anno) |

### 1. App Store Connect (quando hai l'account Apple Developer)
1. **Contratti, imposte e banking**: firma "Paid Applications", inserisci IBAN e moduli fiscali. Iscriviti all'**App Store Small Business Program** (15% invece del 30%).
2. App → **Abbonamenti** → gruppo "Cerottino Plus" con i tre prodotti della tabella. Per ognuno: nome e descrizione in italiano e uno screenshot della schermata Plus.
3. Su `cerottino_plus_famiglia` attiva **"In famiglia" (Family Sharing)**; sugli altri due lascialo spento (una volta acceso non si spegne più).
4. Utenti e accessi → Integrazioni: crea una chiave **In-App Purchase** (.p8) e una chiave API App Store Connect per RevenueCat.
5. In Xcode → target App → Signing & Capabilities → aggiungi **In-App Purchase**.
6. `PrivacyInfo.xcprivacy` ed etichette privacy di App Store Connect: aggiungi "Purchase History" (collegato all'utente, non per tracciamento, scopo App Functionality).

### 2. Google Play Console (quando hai l'account sviluppatore Google)
1. **Profilo pagamenti** collegato e iscrizione al programma con commissione del **15%**.
2. Monetizza → Prodotti → **Abbonamenti**: crea i tre abbonamenti con gli ID della tabella e i piani base indicati, prezzo in euro (Google propone i prezzi per gli altri paesi).
3. Per il piano Famiglia controlla se Google Play permette la condivisione in famiglia per gli abbonamenti nel tuo account: se non c'è, **non** mettere `cerottino_plus_famiglia` nell'offerta Android (l'app mostra solo i piani che lo store restituisce).
4. Crea un **account di servizio** con accesso alle API di Google Play per RevenueCat e attiva le **notifiche in tempo reale** (Pub/Sub) seguendo la guida di RevenueCat.
5. Il permesso BILLING lo aggiunge da solo il plugin. Sezione "Sicurezza dei dati": aggiungi "Cronologia acquisti".

### 3. Sul sito
Sul web **non si vende** (scelta di Fabrizio, 12/12/2026): la pagina pubblica `plus.html` mostra piani, prezzi e domande frequenti e rimanda alle app. Chi compra Plus su iPhone o Android lo ritrova anche sul web, perché è legato all'account Cerottino. `plus.html` non entra nelle app (non è nell'elenco di `scripts/build-www.mjs`), e dentro le app non si nomina mai il sito per i pagamenti.

Se un giorno vorrai vendere anche dal sito: RevenueCat Web Billing (con Stripe, venditore sei tu e l'IVA la gestisci tu) oppure Paddle collegato a RevenueCat (Paddle fa da venditore e gestisce l'IVA). Con ogni probabilità serve la partita IVA: vedi sotto.

### 4. RevenueCat
1. Progetto con le app iOS (bundle id) e Android (`com.wowak83.farmaciadicasa`); carica le chiavi dei punti sopra.
2. **Entitlement** `plus` con tutti i prodotti; **offering** `default` con i pacchetti Annual, Monthly e un pacchetto personalizzato per Famiglia.
3. Firma il **DPA** di RevenueCat dalla dashboard.
4. Copia le chiavi pubbliche `appl_...` e `goog_...`.

### 5. Firebase: estensione di RevenueCat
1. Firebase → Extensions → **"Enable In-App Purchases with RevenueCat"**, nella stessa regione UE del database.
2. Attiva l'opzione che imposta i **custom claims** sugli utenti.
3. Copia in RevenueCat (Integrations → Firebase) l'URL del webhook e il segreto dell'estensione.

### 6. Nell'app
1. `npm i @revenuecat/purchases-capacitor`, poi `npx cap sync`.
2. In `abbonamento.js`: `attivi: true`, `revenueCatChiaveIos` e `revenueCatChiaveAndroid`, e anche `mostraPlusSuIos: true` e `mostraPlusSuAndroid: true`.
3. Prova con gli account **Sandbox** (Apple) e con i **tester con licenza** (Google Play), poi su TestFlight e sul canale di test interno: acquisto, "Ripristina acquisti", annullamento, rinnovo, Plus che compare anche sul web con lo stesso account.

## Prima di vendere: tasse e partita IVA (da verificare con un commercialista)
Queste sono indicazioni generali, non una consulenza: prima di accendere i pagamenti parlane con un commercialista.
- **Negli store il venditore è Apple o Google** ("merchant of record"): incassano dal cliente, applicano e versano l'IVA di ogni paese e a te girano il netto. Non devi fare fatture ai clienti né occuparti dell'IVA verso di loro.
- **Il guadagno però è tuo e va dichiarato.** Un abbonamento venduto in modo continuativo di solito è considerato un'attività abituale, e per un'attività abituale in Italia serve in genere la **partita IVA** (spesso in regime forfettario), con l'iscrizione all'INPS (gestione separata o commercianti, a seconda dell'inquadramento). Il commercialista ti dirà codice ATECO, regime e come registrare i pagamenti di Apple e Google (che ti mandano i loro resoconti mensili).
- **Per gli store** servono comunque: IBAN, moduli fiscali (per Apple il modulo W-8BEN, che dichiara che non sei residente negli Stati Uniti) e, su Google, il profilo pagamenti. Tutti e due chiedono un codice fiscale o una partita IVA.
- **Vendere dal sito** (che per ora non facciamo) ti renderebbe venditore diretto: IVA del paese del cliente con il regime **OSS** sopra i 10.000 € di vendite ad altri paesi UE, ricevute, diritto di recesso di 14 giorni: per questo conviene partire dagli store.
- **Commissioni**: 15% sia con Apple (Small Business Program) sia con Google, se ti iscrivi ai programmi per i piccoli sviluppatori.

## Privacy e termini (aggiornati)
- **Termini d'uso**, sezione "8 bis": cosa resta gratis, cosa dà Plus, piano Famiglia, rinnovo e annullamento su App Store e Google Play (sul sito non si compra), cosa succede alla scadenza.
- **Informativa privacy**: contatori di spazio e profili, RevenueCat come responsabile (mai dati sanitari), esportazione gratuita da Account.
- La versione del consenso non è cambiata: nessuno dei nuovi fornitori riceve dati sanitari. Se preferisci far riaccettare a tutti l'informativa, cambia `CONSENSO_VERSIONE` in `index.html`.
- **Elimina account**: se l'utente ha Plus, l'app ricorda che l'abbonamento va annullato nello store (testo diverso per iPhone e Android).
