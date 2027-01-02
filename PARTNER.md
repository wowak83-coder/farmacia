# Farmacie partner (F-25)

Le farmacie che aiutano Cerottino, per ora distribuendo i volantini, compaiono in **Farmacie vicine** in un
riquadro "Farmacie partner" sopra l'elenco.

## Come appaiono
- Al massimo 2, e solo se sono entro 5 km da chi cerca, oppure nel comune o CAP che ha scritto.
- Hanno sempre l'etichetta **Partner** e il riquadro ha la spiegazione "Perché sono qui?". Va dichiarato
  anche se non c'è pagamento: uno scambio volantini ↔ visibilità è comunque un vantaggio (Codice del Consumo).
- L'elenco sotto resta in ordine di distanza e le contiene al loro posto.
- Nella ricerca per nome, una partner tra i risultati può essere evidenziata se la posizione indica che è entro 5 km. Senza posizione la lista per nome conserva l'ordine normale; la farmacia ha comunque il badge Partner. Nessuna promozione nelle **Farmacie di turno** e nella scheda di emergenza.
- La ricerca di farmacie funziona senza salvarle in un profilo. Le farmacie già salvate restano consultabili e modificabili. Maps permette di cercare gli orari, non certifica i turni: restano i link alle fonti dei turni e l'invito a telefonare prima di andare.
- La farmacia non riceve nessun dato: la posizione resta sul telefono.

## Aggiungere o togliere una farmacia
1. Trova il codice:
   ```
   npm run farmacia:cerca -- "castoldi abbiategrasso"
   ```
   Il codice è il primo numero della riga (qui `3203`).
2. Mettilo in `partner-farmacie.json`:
   ```json
   "partner": [
     { "codice": 3203, "nome": "Farmacia Castoldi, Abbiategrasso", "dal": "2027-01-15" }
   ]
   ```
   Contano solo i codici: `nome` e `dal` sono promemoria per te.
3. `npm test` controlla che ogni codice esista davvero. Poi commit (o chiedi a Claude una PR).

Sul sito la modifica si vede subito dopo l'unione. Le app leggono l'elenco da www.cerottino.it, quindi non serve
una nuova versione; senza rete usano la copia che hanno dentro.

## Prima di aggiungerla
Tieni un accordo scritto (anche una email) con: cosa fa la farmacia, cosa fai tu, che si chiude quando si vuole,
che non riceve dati degli utenti. Quando l'accordo finisce, togli il codice.
Se un giorno diventa a pagamento: servono P.IVA, stato "trader" su App Store (DSA) e una riga nei termini.

# Veterinari partner (F-33)

Gli ambulatori veterinari che aiutano Cerottino (vetrofania, volantini) compaiono nei **Contatti di un animale**,
nel riquadro "Veterinari partner vicino a te", sotto "Il mio veterinario".

## Come appaiono
- Il riquadro c'è solo nei profili animali, solo se l'elenco ha almeno un veterinario e sparisce quando
  l'utente ne ha già salvato uno partner.
- La posizione si chiede solo quando l'utente tocca **Cerca vicino a te**. Compaiono al massimo 2 ambulatori
  entro 15 km, dal più vicino.
- Ognuno ha l'etichetta **Partner di Cerottino** e il riquadro ha "Perché sono qui?". Stessa regola delle farmacie:
  va dichiarato anche se non c'è pagamento.
- "Salva come mio veterinario" apre la scheda già compilata: l'utente controlla e salva. Il veterinario salvato
  mantiene l'etichetta Partner (si riconosce da telefono, WhatsApp o email).
- Il veterinario non riceve nessun dato: la posizione resta sul telefono.

## Aggiungere o togliere un veterinario
Non esiste un elenco pubblico nazionale degli ambulatori, quindi i dati li scrivi tu in `partner-veterinari.json`:
```json
"partner": [
  { "id": "san-francesco-abbiategrasso", "nome": "Clinica veterinaria San Francesco",
    "indirizzo": "Via Roma 1", "comune": "Abbiategrasso", "lat": 45.398, "lon": 8.918,
    "telefono": "02 1234567", "whatsapp": "", "email": "", "orari": "Lun-Ven 9-19", "dal": "2027-01-15" }
]
```
- `id`: una parola unica a tua scelta, senza spazi.
- `lat` e `lon`: su Google Maps tasto destro (o tieni premuto) sull'ambulatorio, il primo numero è `lat`.
- Serve almeno uno tra `telefono`, `whatsapp`, `email`. `dal` è un promemoria per te.
- `npm test` controlla che ogni voce sia completa. Poi commit (o chiedi a Claude una PR).

Come per le farmacie, le app leggono l'elenco da www.cerottino.it: non serve una nuova versione per aggiungere
un ambulatorio. Tieni lo stesso accordo scritto (cosa fa, cosa fai tu, si chiude quando si vuole, nessun dato
degli utenti) e togli la voce quando finisce.
