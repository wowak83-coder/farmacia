# Farmacie partner (F-25)

Le farmacie che aiutano Cerottino, per ora distribuendo i volantini, compaiono in **Farmacie vicine** in un
riquadro "Farmacie partner" sopra l'elenco.

## Come appaiono
- Al massimo 2, e solo se sono entro 5 km da chi cerca, oppure nel comune o CAP che ha scritto.
- Hanno sempre l'etichetta **Partner** e il riquadro ha la spiegazione "Perché sono qui?". Va dichiarato
  anche se non c'è pagamento: uno scambio volantini ↔ visibilità è comunque un vantaggio (Codice del Consumo).
- L'elenco sotto resta in ordine di distanza e le contiene al loro posto.
- Non compaiono nella ricerca per nome, nelle **Farmacie di turno** e nella scheda di emergenza.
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
