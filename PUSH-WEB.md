# Promemoria del sito a sito chiuso (notifiche push web)

Per chi usa Cerottino dal browser, soprattutto su Android finché l'app non è su Google Play.
Il sito salva in `users/{uid}/pushWeb/{id}` l'iscrizione push del browser e gli **orari** delle prossime
dosi (14 giorni, senza nomi). La Cloud Function `promemoriaWeb` gira ogni minuto, cerca gli orari di
adesso e manda la notifica anonima "È ora della tua terapia", cifrata per quel browser (Web Push con
chiavi VAPID, libreria `web-push`). Codice comune: `push-web.js`.

Oltre alle dosi ci sono gli stessi promemoria dell'app, ognuno con una lettera davanti all'orario:
`R` ricetta, `G` appuntamento in Agenda, `P` appuntamento da prenotare, `E` "Com'è andato?",
`I` impegnativa in scadenza, `A` "apri Cerottino per continuare". Il testo è fisso e anonimo per tipo.

Finché `VAPID_PUBBLICA` in `push-web.js` è vuota, la funzione è spenta e il sito usa i promemoria del
service worker come prima (arrivano solo se il browser lo tiene acceso).

## Accenderla (una volta)

1. Crea le chiavi, dalla cartella del progetto:
   ```
   cd functions && npm ci && npx web-push generate-vapid-keys && cd ..
   ```
   Escono due righe: **Public Key** e **Private Key**.
2. Salva la privata come secret delle Cloud Functions (incollala quando la chiede):
   ```
   firebase functions:secrets:set VAPID_PRIVATA --project farmacia-di-casa-eu
   ```
3. Manda a Claude la **Public Key** (è pubblica, va nel codice del sito): finisce in `push-web.js`.
   La privata non va mai nel repository né in chat.
4. Dopo il merge di quella modifica:
   ```
   git pull
   firebase deploy --only firestore:rules,firestore:indexes,functions --project farmacia-di-casa-eu
   ```
   `firestore:indexes` crea l'indice per cercare gli orari (`firestore.indexes.json`). Se Firebase
   chiede di cancellare indici che non sono nel file, rispondi **No**.

## Provarla

Su un telefono Android con Chrome: apri www.cerottino.it, accedi, tocca **Installa** nel riquadro in
Oggi, apri Cerottino dalla schermata Home, consenti le notifiche, crea una terapia con un orario fra
3 minuti, chiudi Cerottino. All'orario arriva la notifica. Funziona anche su computer (Chrome, Edge,
Firefox) e su iPhone dal sito aggiunto alla Home (iOS 16.4 o successivo).

Nei log delle funzioni (`firebase functions:log --only promemoriaWeb`) compare "Promemoria web" con
quante notifiche sono partite.

## Costi

Una chiamata al minuto (circa 43.000 al mese, dentro la quota gratuita di 2 milioni) e una lettura
per ogni notifica mandata. Cloud Scheduler: 2 job (gratis fino a 3 per account).

## Prove automatiche

- `test/push-web.test.mjs` (logica, in `npm test`)
- `test/push-web.emu.mjs` (regole e funzione sugli emulatori, nel blocco Regole di `npm run test:full`)
- `test/e2e/scenari/promemoria-web.spec.mjs` (PSH-01..07: cosa salva il sito, uscita, riquadri
  "Installa Cerottino" su Android e "Ricevi i promemoria")
