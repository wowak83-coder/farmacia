// Dati per i widget della schermata Home e del blocco schermo (F-05), iPhone e Android.
// L'app li calcola a ogni riprogrammazione dei promemoria e li passa al codice nativo (plugin
// "Widget"), che li salva dove il widget li può leggere e gli chiede di ridisegnarsi.
// Il widget non ha accesso al database: mostra solo quello che c'è qui, quindi la lista contiene
// anche le dosi dei prossimi giorni, così resta giusto anche se l'app non viene aperta per un po'.
//
// Riservatezza: come le notifiche, i nomi dei farmaci ci sono solo se la persona ha scelto le
// notifiche con i dettagli (dettagli: true). Il widget del blocco schermo non li mostra mai.
import { isoLocale, dosiDelGiorno } from './calcoli.js';

export const VERSIONE_DATI = 1;
export const MAX_ORARI = 60;

// voci: [{ terapia, profilo }] come per prossimeDosi; prossime: risultato di calc.prossimeDosi.
export function creaDatiWidget(voci, prossime, adesso = new Date(), { dettagli = false, giorni = 3 } = {}) {
  // Dosi previste e prese per i prossimi giorni (oggi compreso), di tutti i profili con i promemoria.
  const contaGiorni = {};
  for (let i = 0; i < giorni; i++) {
    const d = new Date(adesso.getFullYear(), adesso.getMonth(), adesso.getDate() + i);
    const g = isoLocale(d);
    let previste = 0, prese = 0;
    for (const { terapia } of voci || []) {
      for (const x of dosiDelGiorno([terapia], [], g)) { previste++; if (x.presa) prese++; }
    }
    contaGiorni[g] = { previste, prese };
  }
  // Prossimi orari, raggruppati: una riga per orario con quante dosi e (solo con i dettagli) i nomi.
  const perOrario = new Map();
  for (const d of prossime || []) {
    const k = +d.quando;
    const r = perOrario.get(k) || { quando: k, giorno: d.giorno, ora: d.ora, n: 0, nomi: [] };
    r.n++;
    const nome = d.m?.nome;
    if (dettagli && nome && !r.nomi.includes(nome)) r.nomi.push(nome);
    perOrario.set(k, r);
  }
  const orari = [...perOrario.values()].sort((a, b) => a.quando - b.quando).slice(0, MAX_ORARI)
    .map(r => dettagli ? r : { quando: r.quando, giorno: r.giorno, ora: r.ora, n: r.n });
  return { v: VERSIONE_DATI, aggiornato: adesso.getTime(), dettagli: !!dettagli, giorni: contaGiorni, orari };
}

// Cosa mostra il widget in un certo momento (stessa logica del codice nativo, qui per i test e
// come riferimento): la prossima dose dopo "adesso" e il conto di oggi.
export function vistaWidget(dati, adesso = new Date()) {
  if (!dati || dati.v !== VERSIONE_DATI) return { stato: 'vuoto' };
  const oggi = isoLocale(adesso);
  const conto = dati.giorni?.[oggi] || null;
  const prossima = (dati.orari || []).find(o => o.quando > adesso.getTime()) || null;
  if (!prossima && !conto?.previste) return { stato: 'nessuna', conto };
  return { stato: 'ok', conto, prossima, domani: prossima ? prossima.giorno !== oggi : false };
}
