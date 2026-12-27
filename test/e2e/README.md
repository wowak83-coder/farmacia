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
npm run e2e            # avvia gli emulatori e il sito, lancia tutti i test, spegne tutto
npm run e2e:report     # apre nel browser il resoconto dell'ultima corsa
```

Per lanciare solo alcuni test si aggiunge un filtro sul nome:

```bash
npm run e2e -- -g "OGG"      # solo i test della scheda Oggi
```

Per vedere il browser mentre lavora:

```bash
npm run e2e -- --headed
```

Se un test fallisce, nel resoconto ci sono lo screenshot e la traccia passo per passo.

## Su GitHub

Il flusso `.github/workflows/e2e.yml` lancia gli stessi test a ogni pull request e a ogni modifica di `main`.
L'esito compare in fondo alla PR; il resoconto si scarica da Actions → la corsa → Artifacts.

## Come sono fatti

- `server.mjs` serve la cartella del progetto su `http://127.0.0.1:8765` e, solo per i test, collega Firebase agli emulatori
  e usa la copia di Firebase in `lib/firebase` (i file del repository non cambiano).
- `aiuti.mjs` ha le funzioni comuni: azzera gli emulatori, crea un utente di prova e fa l'accesso, aggiunge farmaci e terapie.
  Il "fixture" `utente` dà a ogni test un utente nuovo già dentro l'app; gli errori JavaScript della pagina fanno fallire il test.
- `*.spec.mjs` sono i test, uno per caso del test plan.
