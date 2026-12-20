# App per Apple Watch (F-05, fase 2): cosa fare in Xcode

Sull'orologio Cerottino mostra:
- il conto di oggi ("Oggi 1 di 3");
- le dosi delle ultime 3 ore non ancora segnate, in arancione;
- le prossime dosi di oggi e domani.

Sulle dosi già passate e su quelle che arrivano entro 30 minuti c'è il tasto **Presa**.

**Come funziona**: l'iPhone calcola i dati (`widget.js` › `creaDatiOrologio`) a ogni aggiornamento dei
promemoria e li manda all'orologio con WatchConnectivity (`ios/App/App/WidgetPlugin.swift`, classe `Orologio`).
Il tasto "Presa" rimanda all'iPhone le stesse informazioni del tasto "Presa" delle notifiche. Se Cerottino
sull'iPhone è chiuso, la dose resta in coda e si segna appena l'app si apre. L'orologio non ha un account
e non legge il database.

**Riservatezza**: l'orologio mostra i nomi dei farmaci solo se in Account sono attive le notifiche con i
dettagli, come le notifiche e il widget. Uscendo dall'account l'orologio si svuota.

## Xcode (una volta sola)

1. `git pull`, poi `npm ci && npm run ios`.
2. **Crea il target**: File › New › Target… › **watchOS** › **App** › Next.
   - Product Name: `Cerottino`
   - Team: il tuo
   - Scegli **Watch App for Existing iOS App** e come app iOS **App**
   - Togli la spunta a "Include Notification Scene" e ai test
   - Finish. Se chiede "Activate scheme?", premi **Cancel**.
3. **Metti il nostro codice**: Xcode crea la cartella `ios/App/Cerottino Watch App` con due file di esempio.
   Nel Terminale, in `~/Progetti/farmacia`:
   ```
   ls "ios/App/Cerottino Watch App"
   rm "ios/App/Cerottino Watch App/ContentView.swift" "ios/App/Cerottino Watch App/CerottinoApp.swift"
   cp ios/App/CerottinoWatch/CerottinoWatchApp.swift "ios/App/Cerottino Watch App/"
   ```
   Se i nomi dei file di esempio sono diversi, usa quelli che mostra `ls`. `Assets.xcassets` resta.
4. **General** del target `Cerottino Watch App`:
   - Minimum Deployments: **watchOS 10.0**, o il minimo che Xcode propone se è più alto.
   - Version e Build uguali a quelli dell'app.
5. **Icona**: apri `Cerottino Watch App/Assets.xcassets › AppIcon` e trascina dentro
   `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`, che è 1024×1024.
6. Non servono App Group né altre capacità: l'orologio riceve i dati dall'iPhone.
7. **Prova sul simulatore**:
   - In alto scegli lo schema **Cerottino Watch App** e un simulatore Apple Watch abbinato a un iPhone.
   - Avvia prima l'app sull'iPhone simulato (schema App, stesso iPhone dell'abbinamento) con una terapia con orari.
   - Poi avvia l'orologio.
   - Il simulatore non sempre consegna i dati tra iPhone e orologio: se l'orologio resta su
     "Apri Cerottino sull'iPhone", prova su iPhone e Watch veri con un build da Xcode o da TestFlight.
8. Archive dello schema **App** come sempre: l'app per l'orologio viaggia dentro l'app per iPhone.
   In App Store Connect, per la versione, servono anche gli screenshot per Apple Watch.

## Cosa non fa (ancora)

- Nessuna complicazione sul quadrante: richiede un altro target (widget per watchOS), si può aggiungere dopo.
- "Rimanda" dall'orologio: per ora c'è solo nelle notifiche, che sull'orologio arrivano già dall'iPhone
  con i tasti Presa/Rimanda.
