# Widget "Prossima dose" (F-05): cosa fare in Xcode

Il widget mostra l'orario della prossima dose e quante dosi di oggi sono state segnate ("Oggi 1 di 3").
Ci sono le versioni per la schermata Home (piccola e media) e per il blocco schermo (rettangolare, rotonda,
in linea). Toccandolo si apre Cerottino.

**Riservatezza**: come le notifiche, il widget mostra i nomi dei farmaci solo se in Account hai acceso le
notifiche con i dettagli. Sul blocco schermo i nomi non compaiono mai. Uscendo dall'account il widget si svuota.

**Come funziona**: a ogni aggiornamento dei promemoria l'app calcola i dati (`widget.js`) e li passa al
plugin `Widget` (`ios/App/App/WidgetPlugin.swift`, `android/.../WidgetPlugin.java`), che li salva in uno
spazio che il widget può leggere. Il widget non legge il database: se l'app non viene aperta per giorni,
continua a mostrare le dosi già calcolate (fino a 14 giorni).

## iPhone (una volta sola)

Il codice del widget è pronto in `ios/App/WidgetCerottino/CerottinoWidget.swift`, ma il "contenitore"
(il target dell'estensione) va creato da Xcode, perché Xcode deve registrarlo con la tua firma.

1. `git pull`, poi `npm ci && npm run ios` come sempre (si apre Xcode).
2. **Crea il target**: File › New › Target… › iOS › **Widget Extension** › Next.
   - Product Name: `CerottinoWidget`
   - Team: il tuo; **togli la spunta** a "Include Live Activity", "Include Control" e "Include Configuration App Intent".
   - Finish. Se chiede "Activate scheme?", rispondi **Cancel** (resta attivo lo schema App).
3. **Sostituisci il codice generato**: nella colonna a sinistra apri la cartella gialla `CerottinoWidget`
   appena creata, seleziona i file `.swift` che Xcode ha generato (es. `CerottinoWidget.swift`,
   `CerottinoWidgetBundle.swift`) › tasto destro › **Delete** › **Move to Trash**.
   Lascia `Assets.xcassets` e `Info.plist`.
4. **Aggiungi il nostro file**: trascina `ios/App/WidgetCerottino/CerottinoWidget.swift` dal Finder dentro la
   cartella `CerottinoWidget` di Xcode. Nella finestra che si apre: "Copy items if needed" **non** spuntato,
   in "Add to targets" spunta **solo CerottinoWidget** (non App). Finish.
5. **Versione minima**: seleziona il target `CerottinoWidget` › General › Minimum Deployments › iOS **16.0**.
   Controlla che Version e Build siano uguali a quelli dell'app (es. 1.0.3 e 17): App Store Connect li confronta.
6. **App Group** (lo spazio condiviso tra app e widget), su **entrambi** i target:
   - Target `App` › Signing & Capabilities › **+ Capability** › **App Groups** › **+** ›
     `group.com.wowak83.farmaciadicasa` › OK, e assicurati che la casella accanto sia spuntata.
   - Target `CerottinoWidget` › stessa cosa, spuntando lo **stesso** gruppo.
7. Prova: schema **App** su un iPhone vero o sul simulatore › apri Cerottino (serve almeno una terapia con
   orari) › torna alla Home › tieni premuto › **+** › cerca "Cerottino" › aggiungi il widget.
   Sul blocco schermo: tieni premuto il blocco schermo › Personalizza › Blocco schermo › widget.
8. Archive e caricamento come sempre: il widget viaggia dentro l'app.

Se dopo il punto 7 il widget dice "Apri Cerottino per vedere le prossime dosi", l'App Group non coincide tra
i due target (punto 6) oppure l'app non ha ancora riprogrammato i promemoria: aprila e attendi un secondo.

## Android

Niente da fare: il widget è già nel progetto (`WidgetCerottino.java`). Dopo il nuovo build: tieni premuto
sulla schermata Home › Widget › Cerottino › "Prossima dose".

## Cosa non fa (ancora)

- Il tasto "Presa" direttamente nel widget (iOS 17 lo permette): arriverà dopo, insieme ad Apple Watch.
- Sul sito non ci sono widget: sono una funzione delle app.
