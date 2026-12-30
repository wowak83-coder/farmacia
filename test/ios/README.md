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

### Apple Watch (una volta sola: il target di test in Xcode)

Il test dell'Apple Watch (`test/watch/CerottinoWatchUITests.swift`) gira sul simulatore watchOS con XCUITest: Maestro sul Watch non funziona.
Apre l'app del Watch con dati finti (non serve l'iPhone abbinato) e controlla la prossima dose, il nome del farmaco,
il conto di oggi, che **Presa** la tolga dalla lista e che senza dati compaia "Apri Cerottino sull'iPhone".
Finché il target non c'è, `npm run test:ios` e `test:full` lo saltano.

1. Nel progetto dove crei i target (come per la complicazione), dopo `git pull`, apri `ios/App/App.xcodeproj`.
2. **File › New › Target…** › **watchOS** › **UI Testing Bundle** › Next.
   Product Name: `CerottinoWatchUITests`. Target to be Tested: **Cerottino Watch App**. Finish.
3. Xcode crea la cartella `ios/App/CerottinoWatchUITests` con due file. Cancella `CerottinoWatchUITestsLaunchTests.swift`
   (tasto destro › Delete › Move to Trash) e metti il nostro test al posto dell'altro, dal Terminale nella cartella del progetto:
   `cp test/watch/CerottinoWatchUITests.swift ios/App/CerottinoWatchUITests/`
4. **Product › Scheme › Manage Schemes…**: spunta **Shared** sulla riga **Cerottino Watch App** (così il test si lancia anche dal Terminale).
5. Prova: in alto scegli lo schema **Cerottino Watch App** e un simulatore Apple Watch, poi **Product › Test** (⌘U). Devono passare 4 test.
6. Mandami il commit (o la patch) del progetto Xcode, come per la complicazione.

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

`_comune-dentro.yaml` (chiude consenso e guida se compaiono) e `_chiudi-tastiera.yaml` (tocca "Fine" sopra la tastiera) sono pezzi riusati.

## Cosa resta da provare a mano su un iPhone vero

Il simulatore non fa suonare le sveglie, non ha la fotocamera, Face ID va simulato e le notifiche push
non arrivano. Prima di una versione nuova, sull'iPhone (build di TestFlight):

1. Un promemoria arriva all'ora giusta; dalla notifica, tenendo premuto, **Presa** e **Rimanda** funzionano.
2. Con la sveglia attiva: suona, **Rimanda** la fa risuonare dopo 10 minuti, **Spegni** → "Sì" apre Oggi e segna la dose.
3. Fotocamera: scansione di una confezione e foto di un documento.
4. Face ID all'apertura (se attivo).

Widget (`06-widget.yaml`) e app dell'Apple Watch (`test/watch`) ora li controlla `npm run test:ios`.

### Novità della 1.0.7

Quasi tutto adesso è automatico:

| Prova | Dove è automatica |
|---|---|
| Giorni alterni: promemoria, sveglie, widget e Watch solo nei giorni previsti | `test/frequenza.test.mjs` (npm test) + scenario `frequenza` (sito) |
| Da prenotare: promemoria alle 9 e tasto per chiamare il medico | `test/agenda.test.mjs` + scenario `prenotare` + PRE-04 in `test/e2e/versione-107.spec.mjs` |
| Dalla rubrica del telefono | flusso Maestro `05-rubrica.yaml` (iPhone) + CNT-21 (sito: tasto solo con il Contact Picker) |
| "Non ancora, ricordamelo" leggibile con iPhone scuro e tema chiaro | SVE-18 (contrasto almeno 4,5) |
| Lista per la farmacia divisa, tasto per la ricetta | LST-01 in `scorte-avvisi` |
| Dose rimandata su widget e Watch | `test/widget.test.mjs` (caso dei rimandi) |

Restano a mano, sull'iPhone vero con l'Apple Watch, solo le cose di sistema che il simulatore non fa:

5. **Complicazione del Watch** (F-30): aggiungila al quadrante. Mostra la prossima dose e si aggiorna dopo "Presa".
6. **Rimanda dalla sveglia vera, a telefono bloccato**: dopo "Rimanda", widget e Watch mostrano la dose rimandata come prossima.
