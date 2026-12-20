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

## iPhone

Il target `CerottinoWidgetExtension` è già nel progetto Xcode (creato il 20/12). Il codice è in
`ios/App/CerottinoWidget/CerottinoWidget.swift`: è una cartella sincronizzata, quindi un file aggiunto lì
entra da solo nel target. L'App Group `group.com.wowak83.farmaciadicasa` è attivo sia sul target App sia sul
widget (`App.entitlements`, `CerottinoWidgetExtension.entitlements`).

- Version e Build del widget devono restare uguali a quelli dell'app: App Store Connect li confronta.
- Prova: schema **App** su iPhone o simulatore › apri Cerottino (serve una terapia con orari) › Home ›
  tieni premuto › **+** › "Cerottino". Sul blocco schermo: tieni premuto › Personalizza › Blocco schermo.
- Archive e caricamento come sempre: il widget viaggia dentro l'app.

Se il widget dice "Apri Cerottino per vedere le prossime dosi", l'App Group non coincide tra i due target
oppure l'app non ha ancora riprogrammato i promemoria: aprila e attendi un secondo.

## Android

Niente da fare: il widget è già nel progetto (`WidgetCerottino.java`). Dopo il nuovo build: tieni premuto
sulla schermata Home › Widget › Cerottino › "Prossima dose".

## Cosa non fa (ancora)

- Il tasto "Presa" direttamente nel widget (iOS 17 lo permette): arriverà dopo, insieme ad Apple Watch.
- Sul sito non ci sono widget: sono una funzione delle app.
