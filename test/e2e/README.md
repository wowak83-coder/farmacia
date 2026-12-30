# Test e2e del sito

Provano Cerottino nel browser come farebbe una persona: accesso, armadietto, terapie, scheda Oggi…
Girano su **emulatori Firebase** (progetto finto `demo-cerottino`): non toccano mai i dati veri e non serve internet.

Ogni test porta nel nome il codice del test plan (per esempio `[OGG-02]`), così l'esito si riporta sul foglio.

## Sul Mac

Una volta sola:

```bash
npm install
npx playwright install chromium
```

Serve anche Java 25 o più recente per gli emulatori (firebase-tools 16). Sul Mac, una volta sola:

```bash
brew install --cask temurin@25
echo 'export JAVA_HOME=$(/usr/libexec/java_home -v 25)' >> ~/.zshrc   # poi apri un nuovo Terminale
java -version                                                        # deve dire 25
```

Android Studio continua a usare il suo Java: per l'app Android non cambia niente.

Poi, ogni volta:

```bash
npm run e2e            # avvia gli emulatori e il sito, lancia tutti i test, spegne tutto (circa 40 minuti)
npm run e2e:report     # apre nel browser il resoconto dell'ultima corsa
```

Per lanciare solo una parte:

```bash
npm run e2e -- base.spec.mjs oggi.spec.mjs   # solo i test veloci (1 minuto)
npm run e2e -- scenari/agenda                # solo uno scenario (vedi l'elenco sotto)
npm run e2e -- -g "OGG"                      # solo i test (o gli scenari) che contengono casi OGG
```

Per vedere il browser mentre lavora:

```bash
npm run e2e -- --headed
```

Se un test fallisce, nel resoconto ci sono lo screenshot e la traccia passo per passo.

## Su GitHub

Il flusso `.github/workflows/e2e.yml` lancia gli stessi test a ogni pull request e a ogni modifica di `main`,
divisi in 4 parti che girano insieme (circa 10-15 minuti in tutto).
L'esito compare in fondo alla PR; il resoconto si scarica da Actions → la corsa → Artifacts.

## Come sono fatti

- `server.mjs` serve la cartella del progetto su `http://127.0.0.1:8765` e, solo per i test, collega Firebase agli emulatori
  e usa la copia di Firebase in `lib/firebase` (i file del repository non cambiano).
- `aiuti.mjs` ha le funzioni comuni: azzera gli emulatori, crea un utente di prova e fa l'accesso, aggiunge farmaci e terapie.
  Il "fixture" `utente` dà a ogni test un utente nuovo già dentro l'app; gli errori JavaScript della pagina fanno fallire il test.
- `base.spec.mjs`, `oggi.spec.mjs` e `versione-105.spec.mjs` (novità della 1.0.5) sono test brevi, uno per caso del test plan. Girano nella small insieme a `versione-107.spec.mjs` e agli scenari `frequenza` e `prenotare` (novità della 1.0.7).
- `scenari/` sono percorsi lunghi che provano molti casi di fila sullo stesso utente (come una sessione vera):
  ogni caso è un passo con il suo codice (`[FAM-03]`), e un caso fallito non ferma gli altri.
  Gli esiti di ogni scenario finiscono anche in `e2e-risultati/esiti-<scenario>.json`, comodi per il foglio.

| Scenario | Cosa prova |
|---|---|
| `accesso-account` | accesso con email, consenso, password, cambio email, eliminazione account |
| `profili-armadietto-terapie-documenti` | profili, armadietto, terapie, notifiche web, documenti e spazio, esporta, avvio |
| `documenti-notifiche-esporta` | documenti (spazio quasi pieno/pieno, validità), esporta, inviti |
| `importa-famiglia-bisogno` | importa ZIP, famiglia (inviti, sola lettura), al bisogno |
| `ricontrolli-revisione` | promemoria nel service worker, a scalare, al bisogno, famiglia, importa |
| `scalare` | terapie a scalare |
| `casi-rimasti` | a scalare, ZIP non validi, codici di invito |
| `non-mi-serve-piu-famiglia` | "Non mi serve più", famiglia |
| `protezione`, `protezione-famiglia` | Protezione avanzata (cifratura), anche in famiglia |
| `esporta-protetto` | export ZIP con password |
| `agenda-integratori-lettura` | Agenda, integratori, lettura di referti e ricette |
| `agenda-famiglia` | Agenda e integratori in famiglia e con la protezione |
| `libretto-rev` | libretto dell'animale, ricetta veterinaria, funzioni accese per tutti |
| `guida` | guida breve e completa |
| `scorte-avvisi` | scorte, lista della spesa, avvisi degli appuntamenti, farmacie di turno |
| `frequenza` | terapie a giorni alterni, in certi giorni della settimana o una volta al mese (F-29) |
| `prenotare` | appuntamenti da prenotare, senza data, e "Ho prenotato" (F-28) |

Sono nati dagli script con cui sono stati eseguiti a mano i test plan (dicembre 2026) e sono stati adattati alla struttura "Oggi".

## Cosa resta da provare a mano

Gli scenari coprono circa 250 casi web del test plan. Restano fuori:

- **NOT-03**: la notifica vera che arriva dopo qualche minuto con la pagina aperta. In un browser automatico il service worker
  si addormenta, quindi il risultato non è affidabile. Va provata a mano sul sito.
- **AVV-03**: l'installazione del sito sulla schermata Home del telefono (il test controlla solo che il manifest ci sia).
- **ACC-03**: l'accesso con Google apre la finestra di Google, che serve internet. Su GitHub può passare, in un ambiente senza
  rete fallisce: in quel caso non è un bug.
- Tutto quello che è solo dell'app (iPhone, Watch, widget, sveglia, fotocamera vera, rubrica): è in `test/ios/README.md`,
  "Cosa resta da provare a mano su un iPhone vero".

Alcuni casi sono spenti con `if (0)` perché una versione più nuova dello stesso caso è in un altro scenario
(ARM-24, NOT-08, FAM-13 in `documenti-notifiche-esporta`) oppure perché il comportamento dell'app è cambiato
e il caso nuovo sta altrove (AGE-01, GUI-05, PRT-12, ACC-18).

## Quando un test fallisce

1. `npm run e2e:report` e apri il caso rosso: c'è il messaggio con i valori letti, lo screenshot e la traccia.
2. Rilancia solo quello: `npm run e2e -- -g "FAM-07"`. Se il caso sta in uno scenario, gira lo scenario intero che lo contiene
   (i casi di uno scenario si passano l'utente), cioè qualche minuto.
3. Se l'app è cambiata apposta, va aggiornato il test; se no è un bug: incolla il messaggio del caso nella chat.
