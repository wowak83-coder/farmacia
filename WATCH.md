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

## Xcode

Il target `Cerottino Watch App` (bundle `com.wowak83.farmaciadicasa.watchkitapp`) è già nel progetto
(creato il 20/12). Il codice è in `ios/App/Cerottino Watch App/CerottinoWatchApp.swift`, cartella
sincronizzata. Non servono App Group né altre capacità: l'orologio riceve i dati dall'iPhone.

- Version e Build uguali a quelli dell'app.
- **Prova sul simulatore**: avvia prima lo schema **App** su un iPhone simulato abbinato a un Apple Watch,
  con una terapia con orari; poi lo schema **Cerottino Watch App** sull'orologio abbinato. Il simulatore
  non sempre consegna i dati tra iPhone e orologio: se l'orologio resta su "Apri Cerottino sull'iPhone",
  prova su dispositivi veri con un build da Xcode o da TestFlight.
- Archive dello schema **App** come sempre: l'app per l'orologio viaggia dentro l'app per iPhone.
  In App Store Connect, per la versione, servono anche gli screenshot per Apple Watch.

## Complicazione sul quadrante (F-30)

Un riquadro di Cerottino da mettere sul quadrante: **tonda** (cerotto e "1/3", le dosi di oggi),
**rettangolare** ("Prossima: 20:00 · Oggi 1 di 3"), **in linea** ("Prossima dose 20:00") e **ad angolo**.
Mai i nomi dei farmaci, anche con le notifiche con i dettagli: il quadrante è sempre in vista.
Toccandola si apre Cerottino sul Watch. La "prossima dose" avanza da sola; il conto di oggi si
aggiorna quando l'iPhone manda dati nuovi (cioè quando Cerottino sull'iPhone ricalcola i promemoria).

Il codice è in `ios/App/CerottinoComplicazione/CerottinoComplicazione.swift`. L'app del Watch salva i dati
ricevuti anche nel gruppo `group.com.wowak83.farmaciadicasa` e chiede alla complicazione di ricaricarsi.

### Una volta, in Xcode (sul Mac, in `~/Progetti/farmacia`, dopo il merge e `git pull`)

1. **File › New › Target… › watchOS › Widget Extension** › Next.
   - Product Name: `Cerottino Complicazione`
   - **Togli** la spunta *Include Configuration App Intent*
   - Embed in Application: **Cerottino Watch App**
   - Finish; alla domanda *Activate scheme?* rispondi **Don't Activate**.
2. Nel Terminale, dalla cartella del progetto, metti il nostro codice al posto di quello d'esempio:
   ```
   rm "ios/App/Cerottino Complicazione/"*.swift
   cp ios/App/CerottinoComplicazione/CerottinoComplicazione.swift "ios/App/Cerottino Complicazione/"
   ```
3. Target **Cerottino Complicazione** › General: *Minimum Deployments* watchOS **10.0**; Version e Build
   uguali a quelli dell'app.
4. **App Group** (Signing & Capabilities › + Capability › App Groups › spunta `group.com.wowak83.farmaciadicasa`)
   su **due** target: **Cerottino Watch App** e **Cerottino Complicazione**. Team: il tuo su entrambi.
5. Prova: schema **App** sull'iPhone, poi sul Watch tieni premuto il quadrante › Modifica › Complicazioni ›
   **Cerottino**. Se mostra "Apri Cerottino", apri Cerottino sull'iPhone e poi sul Watch una volta.
6. Mandami il commit (o la patch) del progetto Xcode: tolgo io la cartella doppia `ios/App/CerottinoComplicazione`.

## Cosa non fa (ancora)

- "Rimanda" dall'orologio: per ora c'è solo nelle notifiche, che sull'orologio arrivano già dall'iPhone
  con i tasti Presa/Rimanda.
