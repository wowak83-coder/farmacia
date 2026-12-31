// Calcoli di Cerottino che non dipendono dalla pagina: scorte, dosi previste,
// storico delle dosi prese e saltate, aderenza. Sono funzioni "pure" (ricevono
// terapie e farmaci come argomenti), così si possono provare con `npm test`
// e usare anche per i profili che non sono quello aperto.
//
// Dati usati (dentro ogni terapia):
//   prese:  { "AAAA-MM-GG": ["medId@08:00", ...] }   dosi segnate come prese
//   pause:  [ { dal:"AAAA-MM-GG", al:"AAAA-MM-GG" } ]  pause concluse
//   pausaDal: "AAAA-MM-GG"                             pausa in corso (con attiva=false)
//   archiviata: "AAAA-MM-GG"                           spostata nell'archivio quel giorno (vedi archivio.js)

// Quanti giorni di storico teniamo nel documento della terapia (circa 13 mesi).
export const GIORNI_STORICO = 400;

// ---- DATE (sempre in ora locale, formato AAAA-MM-GG) ----
export function isoLocale(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function aggiungiGiorni(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoLocale(new Date(y, m - 1, d + n));
}
// Elenco dei giorni da `dal` ad `al` compresi.
export function giorniTra(dal, al) {
  const out = [];
  for (let g = dal; g <= al; g = aggiungiGiorni(g, 1)) out.push(g);
  return out;
}

// Giorni da `dal` ad `al` (al - dal), anche negativi.
export function differenzaGiorni(dal, al) {
  const [y1, m1, d1] = dal.split('-').map(Number), [y2, m2, d2] = al.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

// ---- TERAPIE A SCALARE (F-11) ----
// Un farmaco della terapia può avere delle fasi, una dopo l'altra a partire dall'inizio della terapia:
//   fasi: [{ giorni: 5, q: 2, orari: ["08:00", "20:00"] }, { giorni: 5, q: 1, orari: ["08:00"] }]
// q = quantità per volta, orari = quali orari del farmaco valgono in quella fase (tutti se manca).
// Finite le fasi, quel farmaco non ha più dosi. Le pause non spostano le fasi.
export const MAX_FASI = 12;
export function faseIl(t, m, giorno) {
  const fasi = (m && m.fasi) || [];
  if (!fasi.length || !t.inizio) return null;
  let off = differenzaGiorni(t.inizio, giorno);
  if (off < 0) return { indice: -1, fase: null };
  for (let i = 0; i < fasi.length; i++) {
    const n = Math.max(1, parseInt(fasi[i].giorni) || 1);
    if (off < n) return { indice: i, fase: fasi[i], giorno: off + 1, giorni: n };
    off -= n;
  }
  return { indice: fasi.length, fase: null };
}
// Il farmaco come vale in quel giorno: orari e quantità della fase (o quelli fissi se non ha fasi).
export function medIl(t, m, giorno) {
  if (!m?.fasi?.length) return m;
  const f = faseIl(t, m, giorno);
  if (!f?.fase) return { ...m, alarms: [], posDosi: 0, posQxDose: 0 };
  const tutti = m.alarms || [];
  const orari = Array.isArray(f.fase.orari) ? tutti.filter(o => f.fase.orari.includes(o)) : tutti;
  return { ...m, alarms: orari, posDosi: orari.length, posQxDose: parseFloat(f.fase.q) || 0, fase: f };
}
// Volte al giorno di un farmaco a orari fissi: con dei promemoria contano gli orari (BUG-56: il campo
// "Volte al giorno" poteva restare a 1 con 3 orari), senza promemoria il numero scritto.
export function volteAlGiorno(m) {
  if (!m || m.bisogno) return 0;
  const orari = new Set((m.alarms || []).filter(Boolean));
  return orari.size || parseFloat(m.posDosi) || 0;
}
// Ultimo giorno delle fasi di un farmaco (null se non ne ha).
export function fineFasi(inizio, m) {
  const fasi = (m && m.fasi) || [];
  if (!fasi.length || !inizio) return null;
  return aggiungiGiorni(inizio, fasi.reduce((s, f) => s + Math.max(1, parseInt(f.giorni) || 1), 0) - 1);
}
// Unità al giorno di un farmaco della terapia in quel giorno (0 al bisogno o fuori dalle fasi).
function unitaGiorno(t, m, giorno) {
  if (m.bisogno) return 0;
  const e = medIl(t, m, giorno);
  if (m.fasi?.length) return e.alarms.length * (parseFloat(e.posQxDose) || 0);
  return volteAlGiorno(e) * (parseFloat(e.posQxDose) || 0);
}

// ---- FREQUENZA (F-29) ----
// Quando vale una terapia (campo t.frequenza; senza il campo vale tutti i giorni, come prima):
//   { tipo: 'ogni', n: 2 }              ogni n giorni contando dall'inizio (2 = a giorni alterni, 7 = una volta a settimana)
//   { tipo: 'settimana', giorni: [1, 4] } solo in quei giorni della settimana (1 = lunedì … 7 = domenica)
//   { tipo: 'mese', giorno: 15 }         una volta al mese, quel giorno (nei mesi più corti l'ultimo giorno del mese)
// Nei giorni esclusi la terapia non ha dosi: niente promemoria, niente dosi saltate, niente consumo.
export const MAX_OGNI = 90;
export function normalizzaFrequenza(f) {
  if (!f || typeof f !== 'object') return null;
  if (f.tipo === 'ogni') {
    const n = Math.min(MAX_OGNI, Math.max(1, parseInt(f.n) || 1));
    return n > 1 ? { tipo: 'ogni', n } : null;
  }
  if (f.tipo === 'settimana') {
    const giorni = [...new Set((f.giorni || []).map(Number).filter(g => Number.isInteger(g) && g >= 1 && g <= 7))].sort();
    return giorni.length && giorni.length < 7 ? { tipo: 'settimana', giorni } : null;
  }
  if (f.tipo === 'mese') {
    const giorno = parseInt(f.giorno);
    return giorno >= 1 && giorno <= 31 ? { tipo: 'mese', giorno } : null;
  }
  return null;
}
function giornoSettimana(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() || 7;
}
// Il giorno rientra nella frequenza della terapia? (Inizio, fine e pause li controlla terapiaPrevistaIl.)
export function giornoDellaFrequenza(t, giorno) {
  const f = normalizzaFrequenza(t?.frequenza);
  if (!f) return true;
  if (f.tipo === 'ogni') {
    const dal = t.inizio || (t.createdAt ? isoLocale(new Date(t.createdAt)) : null);
    if (!dal) return true;
    const off = differenzaGiorni(dal, giorno);
    return off >= 0 && off % f.n === 0;
  }
  if (f.tipo === 'settimana') return f.giorni.includes(giornoSettimana(giorno));
  const [y, m, d] = giorno.split('-').map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return d === Math.min(f.giorno, ultimo);
}
// Parte dei giorni in cui si prende (per il consumo medio al giorno e i giorni di scorta).
export function quotaFrequenza(f) {
  f = normalizzaFrequenza(f);
  if (!f) return 1;
  if (f.tipo === 'ogni') return 1 / f.n;
  if (f.tipo === 'settimana') return f.giorni.length / 7;
  return 12 / 365;
}
const NOMI_GIORNI = ['', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
export function descriviFrequenza(f) {
  f = normalizzaFrequenza(f);
  if (!f) return 'Ogni giorno';
  if (f.tipo === 'ogni') return f.n === 2 ? 'A giorni alterni' : f.n === 7 ? 'Una volta a settimana' : f.n % 7 === 0 ? `Ogni ${f.n / 7} settimane` : `Ogni ${f.n} giorni`;
  if (f.tipo === 'settimana') {
    const nomi = f.giorni.map(g => (g === 7 ? 'la ' : 'il ') + NOMI_GIORNI[g]);
    const testo = nomi.length > 1 ? nomi.slice(0, -1).join(', ') + ' e ' + nomi.at(-1) : nomi[0];
    return testo[0].toUpperCase() + testo.slice(1);
  }
  return `Una volta al mese, il ${f.giorno}`;
}

// ---- SCORTE ----
// Date locali (LIM-031): con UTC tra mezzanotte e le 2 una terapia finita ieri contava ancora.
function terapiaInCorso(t, oggiStr) {
  if (!t.attiva || t.archiviata) return false;
  if (!t.cronica && t.fine && t.fine < oggiStr) return false;
  return true;
}
export function consumoGiornaliero(medId, terapie, adesso = new Date()) {
  const oggi = isoLocale(adesso);
  let tot = 0;
  terapie.forEach(t => {
    if (!terapiaInCorso(t, oggi)) return;
    (t.medicinali || []).forEach(m => {
      // Media al giorno: una terapia settimanale consuma 1/7 della dose del suo giorno (F-29).
      if (m.medId === medId) tot += unitaGiorno(t, m, isoLocale(adesso)) * quotaFrequenza(t.frequenza);
    });
  });
  return tot;
}
// Unità consumate dall'inizio della terapia (o dall'ultimo aggiornamento delle scorte) a ieri compreso.
// Contano solo i giorni in cui la terapia era davvero in corso: niente consumo nei giorni di pausa,
// dopo la fine o dopo l'archiviazione, ma quello che è già stato preso prima resta consumato
// (prima le scorte "tornavano indietro" mettendo in pausa o archiviando una terapia).
export function unitaConsumateFinora(med, terapie, adesso = new Date()) {
  const ieri = aggiungiGiorni(isoLocale(adesso), -1);
  let tot = 0;
  terapie.forEach(t => {
    if (!t.inizio) return;
    const suoi = (t.medicinali || []).filter(m => m.medId === med.id && !m.bisogno);
    if (!suoi.length) return;
    const alGiorno = g => suoi.reduce((s, m) => s + unitaGiorno(t, m, g), 0);
    const dal = med?.dataAggiornaScorte && med.dataAggiornaScorte > t.inizio ? med.dataAggiornaScorte : t.inizio;
    // La data di creazione non conta qui: chi scrive un inizio nel passato ha già preso quelle dosi.
    const tt = { ...t, createdAt: undefined };
    for (let g = dal; g <= ieri; g = aggiungiGiorni(g, 1)) if (terapiaPrevistaIl(tt, g)) tot += alGiorno(g);
    // Oggi: le dosi già segnate come prese calano subito (le altre da domani, come i giorni passati).
    tot += unitaPreseOggi(med, t, suoi, adesso);
  });
  return tot + unitaBisognoFinora(med, terapie);
}
// Dosi di oggi segnate come prese (t.prese[oggi] = ["medId@HH:MM"]), dopo l'ultimo aggiornamento delle scorte:
// una dose delle 8 segnata dopo aver scritto le scorte alle 7 conta; scritte alle 10, si dà per già tolta.
export function unitaPreseOggi(med, t, suoi = null, adesso = new Date()) {
  const oggi = isoLocale(adesso);
  if (!t?.inizio || oggi < t.inizio || !terapiaPrevistaIl({ ...t, createdAt: undefined }, oggi)) return 0;
  const lista = (suoi || (t.medicinali || []).filter(m => m.medId === med.id && !m.bisogno));
  let tot = 0;
  for (const c of t.prese?.[oggi] || []) {
    const at = String(c).lastIndexOf('@'); if (at < 0 || c.slice(0, at) !== med.id) continue;
    const ora = c.slice(at + 1), [hh, mm] = ora.split(':').map(Number);
    const quando = new Date(adesso.getFullYear(), adesso.getMonth(), adesso.getDate(), hh || 0, mm || 0).getTime();
    if (med.scorteTs ? quando <= med.scorteTs : (med.dataAggiornaScorte && med.dataAggiornaScorte >= oggi)) continue;
    const m = lista.find(x => (medIl(t, x, oggi).alarms || []).includes(ora)) || lista[0];
    if (m) tot += parseFloat(medIl(t, m, oggi).posQxDose) || 0;
  }
  return tot;
}
export function scorteReali(med, terapie, adesso = new Date()) {
  if (med.quantita === null || med.quantita === undefined || med.quantita === '') return null;
  return Math.max(0, parseFloat(med.quantita) - unitaConsumateFinora(med, terapie, adesso));
}

// ---- FARMACI AL BISOGNO (F-10) ----
// Nella terapia, un farmaco con bisogno: true non ha orari: si prende quando serve, con un massimo
// in 24 ore (maxGiorno) e un intervallo minimo (intervalloOre). Le volte in cui è stato preso stanno in
//   bisogno: { "AAAA-MM-GG": [{ m: medId, q: quantità, ts: millisecondi, motivo: "mal di testa" }] }
// Non contano nell'aderenza (non sono dosi previste) ma scalano le scorte.
export const MAX_GIORNO_PREDEFINITO = 3;
export function preseAlBisogno(t, medId = null) {
  const out = [];
  Object.entries(t?.bisogno || {}).forEach(([giorno, lista]) => (lista || []).forEach(x => {
    if (x && (!medId || x.m === medId) && Number.isFinite(x.ts)) out.push({ ...x, giorno, terapiaId: t.id });
  }));
  return out.sort((a, b) => a.ts - b.ts);
}
// Unità prese al bisogno dopo l'ultimo aggiornamento delle scorte (scorteTs, o la data se è un dato di prima).
export function unitaBisognoFinora(med, terapie) {
  let tot = 0;
  for (const t of terapie || []) for (const x of preseAlBisogno(t, med.id)) {
    if (med.scorteTs ? x.ts <= med.scorteTs : (med.dataAggiornaScorte && x.giorno <= med.dataAggiornaScorte)) continue;
    tot += parseFloat(x.q) || 0;
  }
  return tot;
}
// Stato di un farmaco al bisogno adesso: quante volte nelle ultime 24 ore, se si può prendere.
// Massimo in 24 ore di un farmaco al bisogno. 0 = nessun massimo (integratori, F-17): il modulo
// prima del 24/12 non permetteva lo 0, quindi un valore vuoto o mancante resta il predefinito.
export function maxGiornoDi(m) {
  if (m?.maxGiorno === 0 || m?.maxGiorno === '0') return 0;
  return Math.max(1, parseInt(m?.maxGiorno) || MAX_GIORNO_PREDEFINITO);
}
// Quanto è stato preso oggi (somma delle quantità delle prese al bisogno dalla mezzanotte).
export function quantitaOggi(t, medId, adesso = new Date()) {
  const da = new Date(adesso.getFullYear(), adesso.getMonth(), adesso.getDate()).getTime();
  return preseAlBisogno(t, medId).filter(x => x.ts >= da && x.ts <= adesso.getTime()).reduce((s, x) => s + (parseFloat(x.q) || 0), 0);
}
export function statoBisogno(t, m, adesso = new Date()) {
  const ora = adesso.getTime();
  const max = maxGiornoDi(m);
  const intervallo = Math.max(0, parseFloat(m.intervalloOre) || 0);
  const prese = preseAlBisogno(t, m.medId).filter(x => x.ts <= ora);
  const ultime24 = prese.filter(x => x.ts > ora - 86400000);
  const ultima = prese.at(-1) || null;
  // Si può riprendere quando è passato l'intervallo dall'ultima e quando la più vecchia delle ultime 24 ore esce dalla finestra.
  let dalle = ultima && intervallo ? ultima.ts + intervallo * 3600000 : 0;
  if (max && ultime24.length >= max) dalle = Math.max(dalle, ultime24[ultime24.length - max].ts + 86400000);
  return {
    max, intervallo, n24: ultime24.length, ultima,
    troppoPresto: !!ultima && intervallo > 0 && ora < ultima.ts + intervallo * 3600000,
    superato: max > 0 && ultime24.length >= max,
    prossima: dalle > ora ? new Date(dalle) : null,
  };
}
// Aggiunge una presa al bisogno e scarta i giorni più vecchi di GIORNI_STORICO.
// Una presa "al bisogno" come si salva nella terapia (bisogno[giorno] = [voce, ...]).
// r: sigla casuale, così due prese uguali nello stesso millisecondo (due telefoni) restano due
// (arrayUnion scarta i doppioni identici).
export function voceBisogno({ m, q, ts, motivo, r }) {
  const voce = { m, q: parseFloat(q) || 1, ts };
  if (r) voce.r = String(r).slice(0, 8);
  const mot = String(motivo || '').trim().slice(0, 80);
  if (mot) voce.motivo = mot;
  return voce;
}
// Giorni più vecchi dello storico in una mappa giorno → lista (prese, bisogno): si cancellano
// campo per campo insieme alla scrittura, invece di riscrivere tutta la mappa (BUG-46).
export function giorniVecchi(mappa, oggi) {
  const limite = aggiungiGiorni(oggi, -GIORNI_STORICO);
  return Object.keys(mappa || {}).filter(g => g < limite);
}
export function giornoNelloStorico(giorno, oggi) { return !!giorno && giorno >= aggiungiGiorni(oggi, -GIORNI_STORICO); }
export function aggiungiBisogno(bisognoAttuale, { giorno, m, q, ts, motivo }, oggi) {
  const limite = aggiungiGiorni(oggi, -GIORNI_STORICO);
  const out = {};
  Object.entries(bisognoAttuale || {}).forEach(([g, v]) => { if (g >= limite) out[g] = [...v]; });
  (out[giorno] || (out[giorno] = [])).push(voceBisogno({ m, q, ts, motivo }));
  return out;
}
export function togliBisogno(bisognoAttuale, giorno, ts) {
  const out = { ...(bisognoAttuale || {}) };
  const lista = (out[giorno] || []).filter(x => x.ts !== ts);
  if (lista.length) out[giorno] = lista; else delete out[giorno];
  return out;
}
// Motivi usati di recente per quel farmaco (i più frequenti prima): proposte rapide nel modulo.
export function motiviRecenti(terapie, medId, max = 4) {
  const conta = new Map();
  for (const t of terapie || []) for (const x of preseAlBisogno(t, medId)) if (x.motivo) {
    const k = x.motivo.trim(); conta.set(k, (conta.get(k) || 0) + 1);
  }
  return [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([k]) => k);
}
// Farmaco solo al bisogno: scorte basse quando non bastano per il massimo di un giorno.
export function scorteBasseAlBisogno(med, terapie, adesso = new Date()) {
  const s = scorteReali(med, terapie, adesso);
  if (s === null) return false;
  let soglia = 0;
  for (const t of terapie || []) {
    if (!terapiaInCorso(t, isoLocale(adesso))) continue;
    for (const m of t.medicinali || []) if (m.medId === med.id && m.bisogno)
      soglia = Math.max(soglia, (parseFloat(m.posQxDose) || 1) * (maxGiornoDi(m) || 1));
  }
  return soglia > 0 && s <= soglia;
}
export function giorniScorte(med, terapie, adesso = new Date()) {
  const c = consumoGiornaliero(med.id, terapie, adesso);
  const s = scorteReali(med, terapie, adesso);
  if (!c || s === null) return null;
  return Math.floor(s / c);
}
export function sogliaMed(med) { return med.soglia || 7; }
export function isScorteBassa(med, terapie, adesso = new Date()) {
  const g = giorniScorte(med, terapie, adesso);
  if (g === null) return consumoGiornaliero(med.id, terapie, adesso) === 0 && (scorteBasseAlBisogno(med, terapie, adesso) || sottoMinimo(med, terapie, adesso));
  return g <= sogliaMed(med);
}
// Farmaci senza terapia (F-22): si scalano a mano e avvisano quando ne restano `minimo` o meno.
export function sottoMinimo(med, terapie, adesso = new Date()) {
  const s = scorteReali(med, terapie, adesso);
  const min = parseFloat(med.minimo);
  return s !== null && Number.isFinite(min) && min >= 0 && s <= min;
}
// Quanti pezzi ha una confezione: quello salvato, o letto dalla descrizione AIFA ("20 compresse", "30 cps").
const PEZZI_RE = /(\d+)\s*(compress|cpr|capsul|cps|bustin|bust|fial|flaconcin|cerott|suppost|suppo|pastigl|past|confett|ovul|dosi|erogazion|stick|monodos|perl|gomm|sacch|film|caramell)/i;
export function pezziConfezione(med) {
  const n = parseFloat(med?.perConfezione);
  if (Number.isFinite(n) && n > 0) return n;
  const m = String(med?.confezione || '').match(PEZZI_RE);
  return m && Number(m[1]) > 0 && Number(m[1]) <= 1000 ? Number(m[1]) : null;
}

// ---- RICETTA ----
// Una ricetta chiesta vale finché non si aggiornano le scorte (e al massimo 30 giorni).
export function ricettaGiaChiesta(med, oggi) {
  const c = med.ricettaChiesta;
  if (!c) return false;
  if (med.dataAggiornaScorte && med.dataAggiornaScorte > c) return false;
  return c >= aggiungiGiorni(oggi, -30);
}
// Il giorno in cui avvisare di chiedere la ricetta: quando i giorni di scorta scendono alla soglia.
// null se il farmaco non ha bisogno di ricetta, se la ricetta è già stata chiesta o se non si può calcolare.
export function giornoAvvisoRicetta(med, terapie, adesso = new Date()) {
  if (!med.ricetta) return null;
  const oggi = isoLocale(adesso);
  if (ricettaGiaChiesta(med, oggi)) return null;
  const g = giorniScorte(med, terapie, adesso);
  if (g === null) return null;
  return aggiungiGiorni(oggi, Math.max(0, g - sogliaMed(med)));
}

// ---- DOSI PREVISTE E STORICO ----
// La terapia era prevista in quel giorno? Considera inizio, fine, data di creazione, pause e frequenza (F-29).
export function terapiaPrevistaIl(t, giorno) {
  if (t.inizio && giorno < t.inizio) return false;
  if (t.createdAt) {
    const creata = isoLocale(new Date(t.createdAt));
    if (giorno < creata) return false;
  }
  if (!t.cronica && t.fine && giorno > t.fine) return false;
  // Archiviata: dal giorno dell'archiviazione non è più prevista (i giorni prima restano nello storico).
  if (t.archiviata && giorno >= t.archiviata) return false;
  for (const p of t.pause || []) if (p?.dal && giorno >= p.dal && (!p.al || giorno < p.al)) return false;
  if (!t.attiva) {
    // Pausa in corso: se sappiamo da quando, i giorni prima restano validi.
    if (!t.pausaDal || giorno >= t.pausaDal) return false;
  }
  return giornoDellaFrequenza(t, giorno);
}

// Dosi di un giorno: quelle previste dagli orari attuali, più quelle segnate come prese
// con un orario che nel frattempo è stato tolto (restano nello storico come prese).
export function dosiDelGiorno(terapie, medicinali, giorno) {
  const dosi = [];
  terapie.forEach(t => {
    const prese = (t.prese && t.prese[giorno]) || [];
    const viste = new Set();
    const nomeDi = medId => {
      const info = medicinali.find(x => x.id === medId);
      const inTer = (t.medicinali || []).find(x => x.medId === medId);
      return info ? info.nome : (inTer?.nome || 'Farmaco');
    };
    if (terapiaPrevistaIl(t, giorno)) {
      (t.medicinali || []).forEach(m0 => {
        const m = medIl(t, m0, giorno);
        (m.alarms || []).forEach(ora => {
          const chiave = `${m.medId}@${ora}`;
          if (viste.has(chiave)) return;
          viste.add(chiave);
          dosi.push({ giorno, ora, terapiaId: t.id, terapia: t.nome, medId: m.medId, chiave,
            presa: prese.includes(chiave), nome: nomeDi(m.medId), m });
        });
      });
    }
    prese.forEach(chiave => {
      if (viste.has(chiave)) return;
      viste.add(chiave);
      const at = chiave.lastIndexOf('@');
      const medId = chiave.slice(0, at), ora = chiave.slice(at + 1);
      dosi.push({ giorno, ora, terapiaId: t.id, terapia: t.nome, medId, chiave, presa: true,
        nome: nomeDi(medId), m: (t.medicinali || []).find(x => x.medId === medId) || null });
    });
  });
  return dosi.sort((a, b) => a.ora.localeCompare(b.ora) || a.nome.localeCompare(b.nome));
}

// Storico e aderenza tra due giorni (compresi). Per oggi contano solo le dosi già passate
// (o già prese): una dose delle 20:00 non è "saltata" alle 10 del mattino.
export function storico(terapie, medicinali, dal, al, adesso = new Date()) {
  const oggi = isoLocale(adesso);
  const ora = `${String(adesso.getHours()).padStart(2, '0')}:${String(adesso.getMinutes()).padStart(2, '0')}`;
  const giorni = [];
  const perFarmaco = {};
  let previste = 0, prese = 0;
  for (const g of giorniTra(dal, al > oggi ? oggi : al)) {
    let dosi = dosiDelGiorno(terapie, medicinali, g);
    if (g === oggi) dosi = dosi.filter(d => d.presa || d.ora <= ora);
    const nPrese = dosi.filter(d => d.presa).length;
    giorni.push({ data: g, dosi, previste: dosi.length, prese: nPrese });
    previste += dosi.length; prese += nPrese;
    dosi.forEach(d => {
      const f = perFarmaco[d.medId] || (perFarmaco[d.medId] = { medId: d.medId, nome: d.nome, previste: 0, prese: 0 });
      f.previste++; if (d.presa) f.prese++;
    });
  }
  return {
    dal, al, giorni, previste, prese,
    percentuale: previste ? Math.round(prese / previste * 100) : null,
    perFarmaco: Object.values(perFarmaco).sort((a, b) => a.nome.localeCompare(b.nome))
  };
}

// Aggiunge o toglie una dose presa e scarta i giorni più vecchi di GIORNI_STORICO.
export function aggiornaPrese(preseAttuali, giorno, chiave, oggi) {
  const limite = aggiungiGiorni(oggi, -GIORNI_STORICO);
  const prese = {};
  Object.entries(preseAttuali || {}).forEach(([g, v]) => { if (g >= limite) prese[g] = v; });
  const lista = new Set(prese[giorno] || []);
  lista.has(chiave) ? lista.delete(chiave) : lista.add(chiave);
  if (lista.size) prese[giorno] = [...lista]; else delete prese[giorno];
  return prese;
}

// Segna come prese (senza mai toglierle) le dosi indicate: dal tasto "Presa" della notifica.
// dosi: [{ giorno, chiave }]. Scarta i giorni più vecchi di GIORNI_STORICO come aggiornaPrese.
export function segnaPrese(preseAttuali, dosi, oggi) {
  const limite = aggiungiGiorni(oggi, -GIORNI_STORICO);
  const prese = {};
  Object.entries(preseAttuali || {}).forEach(([g, v]) => { if (g >= limite) prese[g] = [...v]; });
  for (const { giorno, chiave } of dosi || []) {
    if (!giorno || !chiave || giorno < limite) continue;
    const lista = prese[giorno] || (prese[giorno] = []);
    if (!lista.includes(chiave)) lista.push(chiave);
  }
  return prese;
}

// Notifiche delle dosi raggruppate: una per dose (notifiche con il nome del farmaco) oppure una per
// orario (notifiche anonime). Ogni gruppo porta le dosi da segnare con il tasto "Presa".
// dosi: risultato di prossimeDosi; proprietario(profilo) → uid del proprietario del profilo.
export function gruppiNotifiche(dosi, { anonime = false, proprietario = p => p?._owner } = {}) {
  const gruppi = [];
  const perOrario = new Map();
  for (const d of dosi) {
    const voce = { o: proprietario(d.profilo), p: d.profilo?.id, t: d.terapia?.id, g: d.giorno, c: `${d.m.medId}@${d.ora}`,
      l: d.profilo?._ruolo === 'lettura' };
    if (anonime && perOrario.has(+d.quando)) { perOrario.get(+d.quando).voci.push(voce); continue; }
    const gruppo = { quando: d.quando, d, voci: [voce] };
    gruppi.push(gruppo);
    if (anonime) perOrario.set(+d.quando, gruppo);
  }
  // "Presa" solo se tutte le dosi del gruppo si possono segnare (non su un profilo condiviso "solo da vedere").
  return gruppi.map(g => ({ ...g, segnabile: g.voci.every(v => !v.l), voci: g.voci.map(({ l, ...v }) => v) }));
}

// ---- PROMEMORIA DELLE DOSI (app iOS e Android) ----
// Le notifiche giornaliere "ripetute" del telefono non sanno nulla di inizio, fine, pause e dosi
// già segnate: suonavano prima dell'inizio, dopo la fine e anche per una dose già presa.
// Programmiamo invece una notifica per ogni dose dei prossimi giorni, solo quando la terapia è
// prevista e la dose non è ancora segnata. `voci` = [{ terapia, profilo }].
// Restituisce le dosi in ordine di tempo: { quando: Date, giorno, ora, terapia, profilo, m }.
export function prossimeDosi(voci, adesso = new Date(), { giorni = 14, max = 64 } = {}) {
  const oggi = isoLocale(adesso);
  const out = [];
  for (let i = 0; i < giorni; i++) {
    const g = aggiungiGiorni(oggi, i);
    for (const { terapia: t, profilo } of voci) {
      if (t.archiviata && g >= t.archiviata) continue;
      if (!terapiaPrevistaIl(t, g)) continue;
      const prese = (t.prese && t.prese[g]) || [];
      const viste = new Set();
      for (const m0 of t.medicinali || []) {
        const m = medIl(t, m0, g);
        for (const ora of m.alarms || []) {
          const [h, mi] = String(ora).split(':').map(Number);
          if (!Number.isInteger(h) || !Number.isInteger(mi)) continue;
          const chiave = `${m.medId}@${ora}`;
          if (viste.has(chiave) || prese.includes(chiave)) continue;
          viste.add(chiave);
          const [y, mo, d] = g.split('-').map(Number);
          const quando = new Date(y, mo - 1, d, h, mi, 0, 0);
          if (quando <= adesso) continue;
          out.push({ quando, giorno: g, ora, terapia: t, profilo, m });
        }
      }
    }
  }
  out.sort((a, b) => a.quando - b.quando);
  return out.slice(0, max);
}
