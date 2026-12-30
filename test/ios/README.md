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

Il simulatore non fa suonare le sveglie, non ha la fotocamera, Face ID va simulato e le notifiche push
non arrivano. Prima di una versione nuova, sull'iPhone (build di TestFlight):

1. Un promemoria arriva all'ora giusta; dalla notifica, tenendo premuto, **Presa** e **Rimanda** funzionano.
   Le dosi con la sveglia non mandano la notifica: per questa prova spegni "Promemoria come sveglia" in Account, poi riaccendilo.
2. Con la sveglia attiva: suona, **Rimanda** la fa risuonare dopo 10 minuti, **Spegni** → "Sì" apre Oggi e segna la dose.
3. Fotocamera: scansione di una confezione e foto di un documento.
4. Face ID all'apertura (se attivo).

Con l'Apple Watch (dalla 1.0.7, il simulatore non collega Watch e iPhone veri):

5. **Complicazione** sul quadrante: mostra la prossima dose e si aggiorna dopo "Presa".
6. **Rimanda dalla sveglia, a telefono bloccato**: widget e complicazione mostrano la dose rimandata; passata l'ora,
   se non è segnata, dicono "Da prendere" (per 3 ore). Il 30/12 questa prova ha trovato un errore (PR 161).
7. **Presa dal Watch**: con Cerottino aperta sul telefono, la dose risulta segnata anche lì (il 30/12 non arrivava, PR 163).
   Se non arriva: Console.app sul Mac, il tuo iPhone, cerca "Cerottino Presa".

Sito, solo dopo cambi importanti: installazione sulla schermata Home da Safari (si apre a tutto schermo).
La notifica del sito con la pagina aperta è stata messa da parte il 30/12 (non arrivava: da rivedere).

Widget (`06-widget.yaml`) e app dell'Apple Watch (`CerottinoWatchUITests`) ora li controlla `npm run test:ios`.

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

Sull'iPhone vero restano le prove 5, 6 e 7 qui sopra.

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
| Casa protetta, un familiare toglie la sua protezione: avviso, "Armadietto protetto", chiave tolta e rifatta quando la riattiva | scenario `casa-membro-senza-protezione` (CASA-19…21, PR 174) + `test/regole-casa.emu.mjs` |
| Regole del database della casa | `test/regole-casa.emu.mjs` (in `test:full`) |
| Veterinari partner nei Contatti di un animale | `test/veterinari-partner.test.mjs` + VET-01 in `libretto-rev` |
| Messaggio "Un armadietto per tutta la casa" sull'iPhone | i flussi Maestro lo chiudono se compare (`_comune-dentro.yaml`) |

A mano, una volta sola sull'iPhone vero:

8. **Prima apertura della 1.0.8 sul tuo account**: prima di installarla fai **Esporta i dati** (ZIP) in Account,
   per avere una copia. Poi apri l'app: compare "Un armadietto per tutta la casa" (e, se hai lo stesso farmaco in più profili,
   la domanda per unirli). Controlla che farmaci, scorte e terapie ci siano tutti, anche nei profili degli animali.
9. **PDF di più pagine** (pdf.js 6): apri un documento PDF lungo, scorri tutte le pagine e chiudilo.
10. **"Password dimenticata"** dalla pagina di accesso, dopo il deploy delle functions (firebase-admin 14, nodemailer 11):
    l'email arriva da noreply@cerottino.it e il link funziona. Passata il 30/12 dopo la PR 168: da rifare solo se cambiano le functions.
11. **Protezione avanzata con l'armadietto di casa**: su un account già passato all'armadietto di casa attiva la protezione,
    chiudi e riapri l'app con Face ID. I farmaci e le scorte ci sono tutti; "Invita in casa" resta disponibile.
12. **Sveglia con due profili alla stessa ora** (per esempio due figli): fai suonare la sveglia vera, **Spegni**, Face ID:
    la domanda mostra una riga per ciascun profilo, con il farmaco.
