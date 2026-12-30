// Dati per i widget della schermata Home e del blocco schermo (F-05), iPhone e Android.
// L'app li calcola a ogni riprogrammazione dei promemoria e li passa al codice nativo (plugin
// "Widget"), che li salva dove il widget li può leggere e gli chiede di ridisegnarsi.
// Il widget non ha accesso al database: mostra solo quello che c'è qui, quindi la lista contiene
// anche le dosi dei prossimi giorni, così resta giusto anche se l'app non viene aperta per un po'.
//
// Riservatezza: come le notifiche, i nomi dei farmaci ci sono solo se la persona ha scelto le
// notifiche con i dettagli (dettagli: true). Il widget del blocco schermo non li mostra mai.
import { isoLocale, dosiDelGiorno, prossimeDosi, gruppiNotifiche } from './calcoli.js';

export const VERSIONE_DATI = 1;
export const MAX_ORARI = 60;

// voci: [{ terapia, profilo }] come per prossimeDosi; prossime: risultato di calc.prossimeDosi.
// Dosi rimandate a mano (Rimanda nella notifica, "Non ancora" dopo la sveglia), ancora da segnare:
// rimandi = [{ quando: ms, voci: [{ o, p, t, g, c }] }]. Diventano un orario in più (widget) o spostano
// l'orario della dose (Watch), così la prossima dose mostrata è quella rimandata.
const chiaveVoce = v => [v?.o, v?.p, v?.t, v?.g, v?.c].join('/');
function rimandiAttivi(rimandi, adesso) {
  const ms = adesso.getTime();
  return (rimandi || []).filter(r => r && Number.isFinite(+r.quando) && +r.quando > ms - 3600000 && (r.voci || []).length);
}
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function creaDatiWidget(voci, prossime, adesso = new Date(), { dettagli = false, giorni = 3, rimandi = [], proprietario = p => p?._owner } = {}) {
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
  // Dosi delle ultime ore non ancora segnate: restano "da prendere" finché non si segnano (come sul Watch).
  // Prima il widget mostrava solo le dosi future e una dose saltata o rimandata spariva appena passava l'ora.
  // Se la dose è rimandata conta l'orario del rimando, non quello di partenza.
  const attivi = rimandiAttivi(rimandi, adesso);
  const chiaviRimandate = new Set(attivi.flatMap(r => r.voci.map(chiaveVoce)));
  const dal = new Date(adesso.getTime() - ORE_INDIETRO * 3600000);
  const passate = prossimeDosi(voci || [], dal, { giorni: 2, max: 200 }).filter(d => d.quando <= adesso);
  for (const g of gruppiNotifiche(passate, { anonime: true, proprietario })) {
    const restano = g.voci.filter(v => !chiaviRimandate.has(chiaveVoce(v)));
    if (!restano.length) continue;
    const k = +g.quando;
    const r = perOrario.get(k) || { quando: k, giorno: g.d.giorno, ora: g.d.ora, n: 0, nomi: [] };
    r.n += restano.length;
    if (dettagli) for (const d of passate) if (+d.quando === k && d.m?.nome && !r.nomi.includes(d.m.nome)) r.nomi.push(d.m.nome);
    perOrario.set(k, r);
  }
  for (const r of attivi) {
    const k = +r.quando, d = new Date(k);
    const o = perOrario.get(k) || { quando: k, giorno: isoLocale(d), ora: hhmm(d), n: 0, nomi: [] };
    o.n += r.voci.length;
    perOrario.set(k, o);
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
  // La prima dose non segnata: anche passata, fino a ORE_INDIETRO ore dopo il suo orario ("da prendere").
  const ms = adesso.getTime();
  const prossima = (dati.orari || []).find(o => o.quando > ms - ORE_INDIETRO * 3600000) || null;
  if (!prossima && !conto?.previste) return { stato: 'nessuna', conto };
  return { stato: 'ok', conto, prossima, daPrendere: prossima ? prossima.quando <= ms : false, domani: prossima ? prossima.giorno !== oggi : false };
}

// ---- APPLE WATCH (F-05, fase 2) ----
// L'orologio riceve dall'iPhone (WatchConnectivity) le dosi di oggi e dei prossimi giorni, comprese
// quelle delle ultime ore non ancora segnate, così dal polso si può toccare "Presa" anche in ritardo.
// Ogni gruppo porta le stesse "voci" delle notifiche con il tasto Presa (calc.gruppiNotifiche): l'iPhone
// le segna con lo stesso codice (azioneNotifica). Nomi dei farmaci solo con le notifiche con i dettagli.
export const VERSIONE_OROLOGIO = 1;
export const ORE_INDIETRO = 3;
export const MAX_DOSI_OROLOGIO = 30;
export function creaDatiOrologio(voci, adesso = new Date(), { dettagli = false, u = '', proprietario = p => p?._owner, rimandi = [] } = {}) {
  const dal = new Date(adesso.getTime() - ORE_INDIETRO * 3600000);
  const dosi = prossimeDosi(voci || [], dal, { giorni: 3, max: 200 });
  const gruppi = gruppiNotifiche(dosi, { anonime: true, proprietario }).slice(0, MAX_DOSI_OROLOGIO);
  const nomiPer = new Map();
  if (dettagli) for (const d of dosi) {
    const k = +d.quando, n = d.m?.nome;
    if (!n) continue;
    if (!nomiPer.has(k)) nomiPer.set(k, []);
    if (!nomiPer.get(k).includes(n)) nomiPer.get(k).push(n);
  }
  const oggi = isoLocale(adesso);
  let previste = 0, prese = 0;
  for (const { terapia } of voci || []) for (const x of dosiDelGiorno([terapia], [], oggi)) { previste++; if (x.presa) prese++; }
  const attivi = rimandiAttivi(rimandi, adesso).map(r => ({ quando: +r.quando, chiavi: new Set(r.voci.map(chiaveVoce)) }));
  return {
    v: VERSIONE_OROLOGIO, aggiornato: adesso.getTime(), u, dettagli: !!dettagli, oggi, conto: { previste, prese },
    dosi: gruppi.map(g => {
      const base = { quando: +g.quando, giorno: g.d.giorno, ora: g.d.ora, n: g.voci.length, segnabile: g.segnabile, voci: g.voci,
        ...(dettagli ? { nomi: nomiPer.get(+g.quando) || [] } : {}) };
      // Rimandata: sul Watch compare all'orario nuovo (con il tasto Presa quando si avvicina).
      const r = attivi.find(x => g.voci.every(v => x.chiavi.has(chiaveVoce(v))));
      if (!r) return base;
      const d = new Date(r.quando);
      return { ...base, quando: r.quando, giorno: isoLocale(d), ora: hhmm(d) };
    }).sort((a, b) => a.quando - b.quando)
  };
}

// ---- PROMEMORIA COME SVEGLIA (F-13, iPhone con iOS 26) ----
// Una sveglia per orario, solo per le dosi future che si possono segnare (non per i profili
// condivisi "solo da vedere"). Mai il nome del farmaco: la sveglia compare a schermo intero
// anche a telefono bloccato. `dati` è letto dal tasto "Spegni" (con conferma) come il "Presa" dell'orologio: {voci, u}.
// `gruppi` = calc.gruppiNotifiche, in ordine di tempo.
export const MAX_SVEGLIE = 48;
export const TITOLO_SVEGLIA = 'È ora della tua terapia';
export function creaSveglie(gruppi, adesso = new Date(), { u = '', max = MAX_SVEGLIE } = {}) {
  const perOra = new Map();
  for (const g of gruppi || []) {
    if (!g.segnabile || +g.quando <= +adesso) continue;
    const k = +g.quando;
    if (!perOra.has(k)) {
      if (perOra.size >= max) break;
      perOra.set(k, []);
    }
    perOra.get(k).push(...g.voci);
  }
  return [...perOra].map(([quando, voci]) => ({ quando, dati: JSON.stringify({ voci, u }) }));
}

// Dopo la sveglia (F-13): le dosi di un orario divise per profilo, nell'ordine in cui arrivano,
// così la domanda dice a chi tocca (per esempio due figli con la Tachipirina alla stessa ora).
export function vociPerProfilo(voci) {
  const gruppi = new Map();
  for (const v of voci || []) {
    if (!v || typeof v !== 'object') continue;
    const k = (v.o || '') + '/' + (v.p || '');
    if (!gruppi.has(k)) gruppi.set(k, { o: v.o || '', p: v.p || '', voci: [] });
    gruppi.get(k).voci.push(v);
  }
  return [...gruppi.values()];
}
