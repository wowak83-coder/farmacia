# Test dell'app iPhone sul simulatore (Maestro) e i due comandi small / full

Questa cartella contiene i test automatici dell'app iPhone. Li esegue **Maestro**, un programma che
apre l'app nel simulatore di Xcode e tocca lo schermo come faresti tu, leggendo i testi visibili.

Insieme ai test del sito (`test/e2e`) e a quelli della logica (`test/*.test.mjs`) formano due giri:

| Comando | Quando | Cosa fa | Durata |
|---|---|---|---|
| `npm run test:small` | prima di ogni rilascio piccolo (una correzione, un testo) | logica dell'app, test veloci del sito, 4 flussi iPhone (accesso, schede, farmaco, uscita) | circa 10 minuti |
| `npm run test:full` | prima di una versione nuova sull'App Store | tutto quello sopra, più le regole del database, tutti i ~250 casi del sito e tutti i flussi iPhone | circa 1 ora |
| `npm run test:ios` | quando hai toccato solo l'app iPhone | solo i flussi iPhone (aggiungi `-- --senza-build` se l'app è già installata nel simulatore) | 5-10 minuti |

Alla fine ogni comando stampa un riepilogo con ✓ / ✗ per ogni blocco. Se un blocco non si può fare
(Maestro non installato, account di prova mancante) viene **saltato** e te lo dice, senza bloccare il resto.

---

## Installazione (una volta sola)

Lavora sempre nella copia di prova `~/Progetti/farmacia-test`, non in quella da cui fai le build.

### 1. Controlla Java e Xcode

Maestro ha bisogno di Java 17 o più recente (hai già Java 25 per gli emulatori Firebase) e di Xcode con
i Command Line Tools.

```sh
java -version          # deve dire 17 o più
xcode-select -p        # deve stampare un percorso, non un errore
```

Se `xcode-select` dà errore: `xcode-select --install`.

### 2. Installa Maestro

Dal Terminale (istruzioni ufficiali: https://docs.maestro.dev/maestro-cli/how-to-install-maestro-cli):

```sh
curl -fsSL "https://get.maestro.mobile.dev" | bash
```

Chiudi e riapri il Terminale, poi controlla:

```sh
maestro --version
```

In alternativa con Homebrew (https://docs.maestro.dev/getting-started/installing-maestro/macos):

```sh
brew tap mobile-dev-inc/tap
brew install mobile-dev-inc/tap/maestro
```

### 3. Crea l'account di prova (non usare mai il tuo account vero né "revisione")

I flussi accedono con email e password, aggiungono e cancellano un farmaco. Serve un account dedicato:

1. Apri l'app (sul simulatore o sul sito) ed esci dal tuo account.
2. "Continua con email" → registra un indirizzo solo per i test, per esempio il tuo indirizzo Gmail con
   `+maestro` prima della chiocciola (le email arrivano comunque a te).
3. Accetta il consenso, chiudi la guida. Fine.

Poi di' al Terminale email e password, così i test le leggono senza che finiscano nel repository.
Aggiungi queste due righe in fondo a `~/.zshrc` (sostituendo i valori) e riapri il Terminale:

```sh
export CEROTTINO_TEST_EMAIL="tuo.indirizzo+maestro@gmail.com"
export CEROTTINO_TEST_PASSWORD="la-password-di-prova"
```

### 4. Scegli il simulatore

I comandi usano l'**iPhone 17**. Se vuoi un altro modello, aggiungi anche:

```sh
export CEROTTINO_SIMULATORE="iPhone 17 Pro"
```

(l'elenco dei simulatori installati: `xcrun simctl list devices available`).

### 5. Prima corsa

```sh
cd ~/Progetti/farmacia-test
git pull
npm ci
npm run test:ios
```

La prima volta la compilazione dura qualche minuto. Se Xcode chiede il team per la firma, aprilo una volta
con `npm run ios`, scegli il tuo team in "Signing & Capabilities" e rilancia.

Mentre gira vedrai il simulatore muoversi da solo: non toccarlo.

---

### Widget sulla Home del simulatore (una volta sola)

Per il flusso `06-widget.yaml`: nel simulatore, su una pagina della Home (il flusso la cerca da solo), tieni premuto su uno spazio vuoto
→ **Modifica** (o il **+** in alto a sinistra) → cerca **Cerottino** → scegli il widget **piccolo** → **Aggiungi widget** → **Fine**.
Resta lì anche nei giri successivi.

### Apple Watch

Il test dell'Apple Watch (`ios/App/CerottinoWatchUITests/CerottinoWatchUITests.swift`, target `CerottinoWatchUITests`)
gira sul simulatore watchOS con XCUITest: Maestro sul Watch non funziona. Apre l'app del Watch con dati finti
(non serve l'iPhone abbinato) e controlla la prossima dose, il nome del farmaco, il conto di oggi, che **Presa**
la tolga dalla lista e che senza dati compaia "Apri Cerottino sull'iPhone".
Da Xcode: schema **Cerottino Watch App**, un simulatore Apple Watch, **Product › Test** (⌘U).
Con 8 GB di memoria tieni acceso un simulatore alla volta: la suite spegne quello dell'iPhone prima del Watch.

Dal Terminale: `npm run test:ios` lancia prima Maestro e poi il Watch. Per scegliere un simulatore preciso:
`CEROTTINO_WATCH_SIMULATORE="Apple Watch Series 11 (46mm)" npm run test:ios`.

## Quando un flusso iPhone fallisce

- Il Terminale dice quale passo non è riuscito (per esempio `Tap on "Salva nell'armadietto"... FAILED`).
- In `~/.maestro/tests/<data>/` c'è lo screenshot del momento in cui si è fermato.
- Per guardare l'app passo per passo: `maestro studio` apre una pagina nel browser dove vedi lo schermo
  del simulatore e puoi provare i comandi uno alla volta.
- Per rilanciare un solo flusso: `maestro test -e EMAIL=$CEROTTINO_TEST_EMAIL -e PASSWORD=$CEROTTINO_TEST_PASSWORD test/ios/03-farmaco.yaml`

Se il passo fallito è un testo cambiato nell'app (un bottone rinominato), il test va aggiornato:
apri il file `.yaml` e cambia il testo tra virgolette.

## I flussi

| File | Cosa prova | In small |
|---|---|---|
| `01-accesso.yaml` | accesso con email e password partendo da app pulita | sì |
| `02-schede.yaml` | le schede Oggi, Armadietto, Agenda, Altro si aprono | sì |
| `03-farmaco.yaml` | aggiunge un farmaco a mano, lo ritrova, lo elimina | sì |
| `04-documento-foto.yaml` | nuovo documento con una foto dalla libreria del simulatore, poi eliminato | no |
| `05-rubrica.yaml` | "Dalla rubrica del telefono": si apre la rubrica senza chiedere permessi, si sceglie Kate Bell (contatto d'esempio del simulatore) | no |
| `06-widget.yaml` | torna alla Home e controlla che il widget di Cerottino abbia ricevuto i dati ("Nessuna dose in programma" o "Prossima dose", non "Apri Cerottino…"). Serve il widget già sulla Home del simulatore, se no viene saltato | no |
| `09-uscita.yaml` | esce dall'account e torna alla pagina di accesso | sì |

`_comune-dentro.yaml` (chiude consenso, guida e il messaggio dell'armadietto di casa se compaiono) e `_chiudi-tastiera.yaml` (tocca "Fine" sopra la tastiera) sono pezzi riusati.

## Cosa resta da provare a mano su un iPhone vero

Solo quello che il simulatore non può fare: sveglie vere, notifiche con i tasti, fotocamera, Watch abbinato.
Face ID, widget, app del Watch, PDF di più pagine e i testi della sveglia sono automatici.
Prima di una versione nuova lancia `npm run test:mano`: guarda cosa è cambiato dall'ultima versione provata
(`test/ios/ultimo-rilascio.txt`) e dice quali di queste prove servono davvero; le altre si saltano, perché quel codice
non è cambiato e l'ultima volta erano passate. Quando una versione esce in App Store, aggiorna quel file (versione e commit).
Le prove da fare, con la build di TestFlight:

1. **Sveglia vera, telefono bloccato**, meglio con due profili alla stessa ora: suona; **Rimanda** → dopo l'ora widget e
   complicazione dicono "Da prendere"; quando risuona **Spegni** → Face ID → una riga per ciascun profilo → "Sì" segna le dosi.
2. **Notifica tenuta premuta**: **Presa** e **Rimanda** funzionano (per la prova spegni "Promemoria come sveglia" in Account, poi riaccendilo).
3. **Fotocamera**: scansione di una confezione.
4. **Presa dal Watch**: la dose risulta segnata anche sul telefono e la complicazione passa alla dose dopo.
   Se non arriva: Console.app sul Mac, il tuo iPhone, cerca "Cerottino Presa".

Una volta sola, quando esce una versione che cambia i dati (per la 1.0.8: l'armadietto di casa):

5. **Prima apertura con i tuoi dati veri**: prima fai Account › **Esporta i dati** (ZIP); poi controlla che farmaci,
   scorte e terapie ci siano tutti, anche negli animali. Lo ZIP serve solo come copia di sicurezza: non reimportarlo.

Quando cambiano i link d'invito (per la 1.0.8):

6. **Link d'invito da WhatsApp**: manda un invito a te stesso, toccalo sull'iPhone: si apre Cerottino (non Safari)
   con il codice già scritto. Se si apre Safari, controlla che https://www.cerottino.it/.well-known/apple-app-site-association risponda.

Quando cambiano i promemoria push o il blocco del sito (per il 31/12 sì):

8. **Telefono Android, Chrome, sito installato**: con Cerottino chiuso arriva la notifica di una dose (anche con
   un minuto di ritardo); il tasto **Presa** la segna; il blocco con l'**impronta vera** chiede lo sblocco alla riapertura.

Messe da parte: gli avvisi in famiglia con un
secondo telefono, la sveglia su un telefono Android vero.

### Face ID sul simulatore

`npm run test:ios` e `test:full`, dopo i flussi, fanno la prova Face ID (`test/ios/faceid/`): attivano "Blocca con Face ID",
riaprono l'app (deve comparire "Cerottino è bloccato"), sbloccano, tolgono il blocco. Il volto lo simula la suite con
`notifyutil` sul simulatore (come Features › Face ID nel menu del Simulatore). Se si ferma a metà, al giro dopo i flussi
escono dal blocco da soli con "Non riesci a sbloccare? Esci e accedi di nuovo".

### Novità della 1.0.7

Quasi tutto adesso è automatico:

| Prova | Dove è automatica |
|---|---|
| Giorni alterni: promemoria, sveglie, widget e Watch solo nei giorni previsti | `test/frequenza.test.mjs` (npm test) + scenario `frequenza` (sito) |
| Da prenotare: promemoria alle 9 e tasto per chiamare il medico | `test/agenda.test.mjs` + scenario `prenotare` + PRE-04 in `test/e2e/versione-107.spec.mjs` |
| Dalla rubrica del telefono | flusso Maestro `05-rubrica.yaml` (iPhone) + CNT-21 (sito: tasto solo con il Contact Picker) |
| "Non ancora, ricordamelo" leggibile con iPhone scuro e tema chiaro | SVE-18 (contrasto almeno 4,5) |
| Lista per la farmacia divisa, tasto per la ricetta | LST-01 in `scorte-avvisi` |
| Dose rimandata su widget e Watch, anche dopo la sua ora ("Da prendere") | `test/widget.test.mjs` (casi dei rimandi e della prova del 30/12) |

Quello che resta a mano è nell'elenco qui sopra (prove 1 e 4).

### Novità della 1.0.8

| Prova | Dove è automatica |
|---|---|
| Armadietto di casa: passaggio alla prima apertura, farmaci uguali uniti solo se lo scegli, scorte che calano con le terapie di tutti | `test/armadietto.test.mjs` + scenario `armadietto-casa` (CASA-01…08) |
| Sezioni Farmaci / Veterinari / Integratori / Parafarmaci, "In terapia per", scorrimento | scenario `armadietto-casa` (CASA-06, CASA-07) |
| "Invita in casa" e "Condividi il profilo" con tre account | scenari `invita-in-casa` (CASA-09, CASA-10) e `protezione-famiglia` + `test/famiglia.test.mjs` |
| Mittente delle email dell'account (verifica, nuova password, cambio email) | `test/email-account.test.mjs` |
| Chiave di casa con la Protezione avanzata: non si attiva se in casa c'è chi non ha la protezione; l'armadietto resta di casa, cifrato, e il familiare protetto riceve la chiave, legge e aggiunge; disattivando torna in chiaro e la chiave si toglie | scenario `chiave-casa` (CASA-14…17) + `test/regole-casa.emu.mjs` + `test/protezione.test.mjs` |
| Casa condivisa ben visibile: "Casa mia" / "Casa di …" nei Profili, "Armadietto · Casa di …", note in Aggiungi farmaco e Nuova terapia | CASA-18 in `chiave-casa` (PR 171) |
| Sveglia con più persone alla stessa ora: dopo Spegni la domanda dice chi e cosa, una riga per persona | scenario `sveglia-figli` (SVE-19, SVE-20, PR 172) |
| PDF di più pagine nel visore delle app (pdf.js 6): tutte le pagine disegnate | DOC-30 in `test/e2e/versione-108.spec.mjs` |
| Collegamenti del sito a Instagram, TikTok, Facebook e App Store (dati per Google, PR 175) | `test/collegamenti-sito.test.mjs` |
| Face ID all'apertura, anche con la Protezione avanzata | flussi `test/ios/faceid/` + CASA-14…17 |
| Casa protetta, un familiare toglie la sua protezione: avviso, "Armadietto protetto", chiave tolta e rifatta quando la riattiva | scenario `casa-membro-senza-protezione` (CASA-19…21, PR 174) + `test/regole-casa.emu.mjs` |
| Reimportare la propria copia è un ripristino: i profili si riscrivono al loro posto, nessun doppione; cancellare un profilo lo toglie dall'armadietto | IMP-04, IMP-08, IMP-13 in `importa-famiglia-bisogno` + CASA-22 in `armadietto-casa` (PR 179) |
| Regole del database della casa | `test/regole-casa.emu.mjs` (in `test:full`) |
| Veterinari partner nei Contatti di un animale | `test/veterinari-partner.test.mjs` + VET-01 in `libretto-rev` |
| Messaggio "Un armadietto per tutta la casa" sull'iPhone | i flussi Maestro lo chiudono se compare (`_comune-dentro.yaml`) |

A mano resta solo la prova 5 qui sopra (prima apertura con i tuoi dati); le altre sono nelle 4 prove di ogni versione.

### Novità della 1.0.8, seconda parte (inviti e un account, un armadietto)

| Cosa | Dove |
|---|---|
| Un solo "Invita un familiare": "Vive con te" (casa) o "Segue una persona" (un profilo); "La tua casa" solo se qualcuno ci vive; primo profilo col nome dell'account; "Io" condiviso col nome di chi condivide | INV-01…04 in `inviti-chiari` (PR 182); IMP-01, IMP-07, CASA-02 aggiornati |
| Link d'invito che apre l'app: file `.well-known/apple-app-site-association`, `_config.yml` che lo pubblica, entitlement `applinks:www.cerottino.it`, link su www | `test/collegamenti-app.test.mjs` (in `npm test`); l'apertura vera dal link è la prova a mano 6 (`npm run test:mano`) |
| Un account, un armadietto: chi entra in casa sceglie "Aggiungili all'armadietto di casa" (poi i doppioni) o "Lasciali" (i suoi farmaci si cancellano, quello di casa non cambia) | CASA-23, CASA-28 in `casa-un-armadietto` (PR 184) |
| Chi vive nella casa vede e modifica i profili di tutti; le scorte contano le dosi di tutti | CASA-24, CASA-25 in `casa-un-armadietto` |
| Chi esce riparte con l'armadietto vuoto; le sue terapie tengono il nome del farmaco | CASA-26 in `casa-un-armadietto` |
| Una sola casa per account: chi vive in una casa invita nella stessa casa ("X ti invita nella casa di Y"); non si entra in un'altra casa se ne hai già una o hai già gente nella tua; case incrociate bloccate dalle regole e sistemate da sole se esistono (bug A invita B, B invita A: armadietti svuotati) | CASA-29…32 in `casa-incrociata` (PR 185; CASA-32 = B invita A, la vecchia prova a mano con due telefoni) |
| Link d'invito a chi non ha l'account: si registra, trova l'invito già spuntato con un solo tasto, la guida aspetta | CASA-27 in `casa-un-armadietto` |
| Casa protetta: la nuova domanda all'entrata; il familiare può accendere la protezione prima di entrare | `chiave-casa`, `casa-membro-senza-protezione` aggiornati |
| Una dose di oggi segnata come presa cala subito dalle scorte, per tutta la casa (se segnata dopo l'ultimo aggiornamento delle scorte); quelle non segnate calano da domani | ARM-35 in `versione-108.spec.mjs` (anche in `test:small`) + `test/calcoli.test.mjs` (PR 188) |
| Account › Funzioni avanzate: "Segue una persona" e Protezione avanzata spenti e nascosti in un account nuovo, compaiono se accesi; se in uso restano accesi e bloccati con "In uso" | AVZ-01…03 (PR 182) |



### Novità del sito (31/12): Cerottino su Android dal browser

| Cosa | Dove |
|---|---|
| Promemoria push a sito chiuso: il sito salva solo gli orari delle prossime dosi; anche ricetta, Agenda, "da prenotare", "Com'è andata?", impegnative | PSH-01…03, PSH-08 in `promemoria-web` (PR 192, 195) + `test/push-web.test.mjs` + `test/push-web.emu.mjs` (regole e funzione, in `test:full`) |
| Riquadro "Installa Cerottino" su Android (passi dal menu, "Non ora"), non sul computer | PSH-04…06 in `promemoria-web` |
| Riquadro "Ricevi i promemoria delle dosi": chiede il permesso e sparisce | PSH-07 |
| Tasto "Presa" sulla notifica push: Cerottino si apre e segna la dose | PSH-09; NOT-27 aggiornato (il tasto è ammesso se gestito nel click) |
| Avviso al familiare per una dose saltata anche dal sito | PSH-10 + 2 casi in `push-web.emu` (PR 196) |
| Blocco con impronta, volto o PIN (passkey): si attiva, chiede lo sblocco alla riapertura, si spegne; senza sblocco sul dispositivo non si attiva | BLW-01, BLW-02 in `blocco-sito` (PR 197; aperti da localhost) + `test/blocco.test.mjs` |
| Veterinari: "Cerca altri veterinari" apre l'anagrafe FNOVI, partner sopra | VET-02, VET-03 in `veterinari-fnovi` (PR 193, quando è unita) |

`promemoria-web` e `blocco-sito` sono in `test:small`. A mano resta solo la prova 8 qui sopra.