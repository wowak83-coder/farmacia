// Agenda salute (F-12): appuntamenti di un profilo (visite, esami, vaccini, controlli),
// cosa portare, domande per il medico e promemoria. Solo logica: niente DOM, niente Firebase.
//
// Appuntamento (users/{uid}/profili/{p}/appuntamenti/{id}):
//   data 'AAAA-MM-GG', ora 'HH:MM' o '', ripeti (mesi, 0 = no) → in chiaro anche con la protezione
//   tipo, titolo, luogo, medico, note, portare [testi], digiuno bool,
//   domande [{ id, testo, fatta bool, risposta }], esito (com'è andata) → cifrati con la protezione avanzata
// I referti della visita sono documenti con appuntamentoId.

export const TIPI_APPUNTAMENTO = [
  { id: 'visita', nome: 'Visita' },
  { id: 'esame', nome: 'Esame' },
  { id: 'vaccino', nome: 'Vaccino' },
  { id: 'controllo', nome: 'Controllo' },
  { id: 'ospedale', nome: 'Terapia in ospedale' },
  { id: 'antiparassitario', nome: 'Antiparassitario o sverminazione', animali: true },   // F-18, solo per animali
  { id: 'altro', nome: 'Altro' },
];
// Antiparassitario o sverminazione: un trattamento fatto a casa, non una visita. Niente domande per il medico,
// niente "com'è andata?", referto o nuova terapia: solo "Fatto" con una nota facoltativa.
export const trattamento = a => a?.tipo === 'antiparassitario';
export const tipiPer = animale => TIPI_APPUNTAMENTO.filter(t => !t.animali || animale);
export const PORTARE = ['Impegnativa', 'Esami precedenti', 'Tessera sanitaria', 'Elenco dei farmaci', 'Libretto vaccinale'];
export const RIPETI = [
  { mesi: 0, nome: 'No' }, { mesi: 1, nome: 'Ogni mese' }, { mesi: 3, nome: 'Ogni 3 mesi' },
  { mesi: 6, nome: 'Ogni 6 mesi' }, { mesi: 12, nome: 'Ogni anno' },
];
export const ORA_VIGILIA = 18;      // promemoria del giorno prima, alle 18
export const ORE_PRIMA = 2;         // e 2 ore prima (se c'è l'ora)
export const ORA_SENZA_ORARIO = 8;  // senza ora: la mattina stessa alle 8

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const giornoBreve = s => { const [y, m, g] = String(s).split('-').map(Number); const d = new Date(y, m - 1, g); return `${GIORNI[d.getDay()]} ${g} ${MESI_BREVI[m - 1]}`; };
export const nomeTipo = id => TIPI_APPUNTAMENTO.find(t => t.id === id)?.nome || 'Appuntamento';

const dataValida = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const oraValida = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));

// Inizio dell'appuntamento (ora locale). Senza ora vale tutta la giornata: per "passato" conta la fine.
export function inizio(a) {
  if (!dataValida(a?.data)) return null;
  const [y, m, g] = a.data.split('-').map(Number);
  const [h, mi] = oraValida(a.ora) ? a.ora.split(':').map(Number) : [0, 0];
  return new Date(y, m - 1, g, h, mi);
}
export function passato(a, adesso = new Date()) {
  const d = inizio(a);
  if (!d) return false;
  const fine = oraValida(a.ora) ? new Date(d.getTime() + 60 * 60 * 1000) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
  return fine < adesso;
}

// ---- DA PRENOTARE (F-28) ----
// Un appuntamento senza data è "da prenotare": si sa che serve (una visita, un esame) ma non è ancora fissato.
//   prenotaCon: 'struttura' (CUP, ospedale, centro) | 'medico' → chi va chiamato; cifrato con la protezione
//   ricordaPrenotare: 'AAAA-MM-GG' → quel giorno alle 9 un promemoria "ricordati di prenotare"; in chiaro (promemoria)
// "Ho prenotato" gli dà una data e lo fa diventare un appuntamento normale.
export const PRENOTA_CON = [
  { id: 'struttura', nome: 'La struttura', spiega: 'CUP, ospedale, centro analisi' },
  { id: 'medico', nome: 'Il medico', spiega: 'Lo studio del medico' },
];
export const ORA_RICORDA_PRENOTARE = 9;
export const daPrenotare = a => !!a && !dataValida(a.data);
export function descriviPrenotaCon(a, animale = false) {
  if (a?.prenotaCon === 'struttura') return 'Da prenotare con la struttura';
  if (a?.prenotaCon === 'medico') return animale ? 'Da prenotare con il veterinario' : 'Da prenotare con il medico';
  return 'Da prenotare';
}
// Promemoria per prenotare: il giorno scelto alle 9, finché non ha una data.
export function promemoriaPrenotare(a, adesso = new Date()) {
  if (!daPrenotare(a) || !dataValida(a.ricordaPrenotare)) return null;
  const [y, m, g] = a.ricordaPrenotare.split('-').map(Number);
  const q = new Date(y, m - 1, g, ORA_RICORDA_PRENOTARE, 0);
  return q > adesso ? q : null;
}
export function testoPrenotare(a, { dettagli = false, profilo = '', animale = false } = {}) {
  if (!dettagli) return { title: 'Cerottino', body: 'Hai un appuntamento da prenotare.' };
  return { title: `Prenota: ${a.titolo || nomeTipo(a.tipo)}` + (profilo ? ` · ${profilo}` : ''),
    body: descriviPrenotaCon(a, animale).replace('Da prenotare', 'Ricordati di prenotare') + '.' };
}

// Prossimi (dal più vicino) e passati (dal più recente). Quelli senza data stanno a parte, in daFissare
// (dal più recente inserito), e non sono né prossimi né passati.
export function dividi(lista, adesso = new Date()) {
  const prossimi = [], passati = [], daFissare = [];
  for (const a of lista || []) (daPrenotare(a) ? daFissare : passato(a, adesso) ? passati : prossimi).push(a);
  const t = a => inizio(a)?.getTime() ?? Infinity;
  prossimi.sort((a, b) => t(a) - t(b));
  passati.sort((a, b) => t(b) - t(a));
  daFissare.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { prossimi, passati, daFissare };
}

// Promemoria scelti per ogni appuntamento (F-21). Senza scelta valgono quelli predefiniti (Account, su questo
// telefono): il giorno prima alle 18 e 2 ore prima, come prima di F-21.
export const AVVISI = [
  { id: 'settimana', nome: 'Una settimana prima' },
  { id: 'vigilia', nome: 'Il giorno prima' },
  { id: 'mattina', nome: 'La mattina stessa' },
  { id: 'ore1', nome: '1 ora prima', ore: 1 },
  { id: 'ore2', nome: '2 ore prima', ore: 2 },
  { id: 'ore3', nome: '3 ore prima', ore: 3 },
];
export const AVVISI_PREDEFINITI = ['vigilia', 'ore2'];
export const pulisciAvvisi = v => Array.isArray(v) ? AVVISI.map(x => x.id).filter(id => v.includes(id)) : null;
export const oraVigiliaDi = (a, predefinita) => oraValida(a?.oraVigilia) ? a.oraVigilia : oraValida(predefinita) ? predefinita : `${String(ORA_VIGILIA).padStart(2, '0')}:00`;
export function descriviAvvisi(avvisi, oraVigilia) {
  if (!avvisi.length) return 'Nessun avviso';
  return avvisi.map(id => {
    const n = AVVISI.find(x => x.id === id)?.nome || '';
    return id === 'vigilia' || id === 'settimana' ? `${n} alle ${oraVigilia}` : n;
  }).join(', ');
}

// Quando suonano i promemoria, solo quelli ancora nel futuro e prima dell'appuntamento, dal primo.
// Senza ora: "N ore prima" diventa la mattina stessa alle 8. `predefiniti` = { avvisi, oraVigilia } di Account.
export function promemoria(a, adesso = new Date(), predefiniti = {}) {
  const d = inizio(a);
  if (!d) return [];
  const scelti = pulisciAvvisi(a.avvisi) ?? pulisciAvvisi(predefiniti.avvisi) ?? AVVISI_PREDEFINITI;
  const [hv, mv] = oraVigiliaDi(a, predefiniti.oraVigilia).split(':').map(Number);
  const giorno = (n, h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, h, m);
  const out = [];
  for (const id of scelti) {
    const av = AVVISI.find(x => x.id === id);
    if (id === 'settimana') out.push({ quando: giorno(7, hv, mv), tipo: 'settimana' });
    else if (id === 'vigilia') out.push({ quando: giorno(1, hv, mv), tipo: 'vigilia' });
    else if (id === 'mattina') out.push({ quando: giorno(0, ORA_SENZA_ORARIO, 0), tipo: 'mattina' });
    else if (av?.ore) out.push(oraValida(a.ora)
      ? { quando: new Date(d.getTime() - av.ore * 3600000), tipo: 'prima', ore: av.ore }
      : { quando: giorno(0, ORA_SENZA_ORARIO, 0), tipo: 'prima', ore: av.ore });
  }
  // Senza ora l'appuntamento vale tutto il giorno: un avviso della mattina stessa va bene anche dopo la mezzanotte.
  const limite = oraValida(a.ora) ? d.getTime() : giorno(0, 23, 59).getTime();
  const visti = new Set();
  return out.filter(x => x.quando > adesso && x.quando.getTime() < limite)
    .sort((x, y) => x.quando - y.quando)
    .filter(x => { const k = x.quando.getTime(); if (visti.has(k)) return false; visti.add(k); return true; });
}

export function testoPromemoria(a, tipo, { dettagli = false, profilo = '', ore = ORE_PRIMA } = {}) {
  // "N ore prima" di un appuntamento tra mezzanotte e le N suona il giorno prima (LIM-001): lì è "tra N ore".
  const notte = tipo === 'prima' && oraValida(a.ora) && Number(a.ora.slice(0, 2)) < ore;
  const quando = tipo === 'vigilia' ? 'domani' : tipo === 'settimana' ? 'tra una settimana' : notte ? `tra ${ore} ${ore === 1 ? 'ora' : 'ore'}` : 'oggi';
  if (!dettagli) return {
    title: 'Cerottino',
    body: (trattamento(a) ? `Hai un promemoria ${quando === 'domani' ? 'per domani' : quando}.` : `Hai un appuntamento ${quando}.`) + (tipo === 'vigilia' && a.digiuno ? ' Ricorda il digiuno.' : ''),
  };
  const titolo = (a.titolo || nomeTipo(a.tipo)) + (profilo ? ` · ${profilo}` : '');
  const parti = [`${quando === 'domani' ? 'Domani' : tipo === 'settimana' ? 'Tra una settimana, ' + giornoBreve(a.data) : notte ? 'Stanotte' : 'Oggi'}${oraValida(a.ora) ? ' alle ' + a.ora : ''}`];
  if (a.luogo) parti.push(a.luogo);
  let body = parti.join(', ') + '.';
  if (tipo === 'vigilia' && a.digiuno) body += ' Ricorda il digiuno.';
  const porta = (a.portare || []).filter(Boolean);
  if (tipo === 'vigilia' && porta.length) body += ' Porta: ' + porta.join(', ').toLowerCase() + '.';
  return { title: titolo, body };
}

// Data dopo `mesi` mesi (fine mese gestita: 31 gennaio + 1 mese = 28/29 febbraio).
// giorno: il giorno da tenere quando il mese prima era più corto (dal 31/01: 28/02, poi 31/03).
export function aggiungiMesi(data, mesi, giorno = 0) {
  if (!dataValida(data)) return '';
  const [y, m, g0] = data.split('-').map(Number);
  const g = Math.max(g0, Number(giorno) || 0);
  const tot = m - 1 + Number(mesi || 0);
  const ny = y + Math.floor(tot / 12), nm = ((tot % 12) + 12) % 12;
  const ultimo = new Date(ny, nm + 1, 0).getDate();
  const d = new Date(ny, nm, Math.min(g, ultimo));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Il prossimo appuntamento suggerito, se l'appuntamento si ripete.
export function prossimaData(a) {
  const mesi = Number(a?.ripeti) || 0;
  return mesi > 0 ? aggiungiMesi(a.data, mesi, a.giorno) : '';
}

// Domande cambiate da due persone insieme (LIM-011): alle domande attuali si applicano solo le modifiche
// fatte rispetto a quelle che c'erano quando si è aperto il modulo (aggiunte, tolte, cambiate per id).
export function unisciDomande(base = [], mie = [], attuali = []) {
  const b = new Map((base || []).map(q => [q.id, q])), m = new Map((mie || []).map(q => [q.id, q]));
  const out = [];
  for (const q of attuali || []) {
    if (b.has(q.id) && !m.has(q.id)) continue;   // l'ho tolta io
    const mia = m.get(q.id), vecchia = b.get(q.id);
    out.push(mia && vecchia && JSON.stringify(mia) !== JSON.stringify(vecchia) ? mia : q);
  }
  for (const q of mie || []) if (!b.has(q.id) && !out.some(x => x.id === q.id)) out.push(q);   // aggiunte da me
  return out;
}
export const domandeAperte = a => (a?.domande || []).filter(q => q && q.testo && !q.fatta);

// Domande ancora senza risposta dell'ultimo appuntamento passato dello stesso tipo e medico (o, se non c'è,
// dell'ultimo passato): si propongono quando se ne crea uno nuovo.
export function domandeDaRiportare(lista, nuovo = {}, adesso = new Date()) {
  const { passati } = dividi(lista, adesso);
  const stesso = passati.find(a => a.tipo === nuovo.tipo && (a.medico || '') === (nuovo.medico || ''));
  return domandeAperte(stesso || passati[0]);
}

// Pulisce i dati del modulo prima di salvarli.
export function normalizza(d) {
  const testo = (s, n) => String(s || '').trim().slice(0, n);
  const out = {
    tipo: TIPI_APPUNTAMENTO.some(t => t.id === d.tipo) ? d.tipo : 'visita',
    titolo: testo(d.titolo, 200),
    data: dataValida(d.data) ? d.data : '',
    ora: oraValida(d.ora) ? d.ora : '',
    luogo: testo(d.luogo, 200),
    medico: testo(d.medico, 200),
    note: testo(d.note, 2000),
    portare: [...new Set((Array.isArray(d.portare) ? d.portare : []).map(x => testo(x, 60)).filter(Boolean))].slice(0, 12),
    digiuno: !!d.digiuno,
    ripeti: RIPETI.some(r => r.mesi === Number(d.ripeti)) ? Number(d.ripeti) : 0,
    esito: testo(d.esito, 2000),
    domande: (Array.isArray(d.domande) ? d.domande : []).filter(q => q && typeof q === 'object').map(q => ({ id: testo(q.id, 20) || Math.random().toString(36).slice(2, 10),
      testo: testo(q.testo, 500), fatta: !!q.fatta, risposta: testo(q.risposta, 1000) })).filter(q => q.testo).slice(0, 50),
  };
  // Da prenotare (F-28): con chi, e quando ricordarlo. Con una data questi campi non servono più.
  if (!out.data) {
    if (PRENOTA_CON.some(x => x.id === d.prenotaCon)) out.prenotaCon = d.prenotaCon;
    if (dataValida(d.ricordaPrenotare)) out.ricordaPrenotare = d.ricordaPrenotare;
  }
  const av = pulisciAvvisi(d.avvisi);
  if (av) out.avvisi = av;
  if (oraValida(d.oraVigilia)) out.oraVigilia = d.oraVigilia;
  if (!out.titolo) out.titolo = nomeTipo(out.tipo);
  // Giorno originale di un appuntamento che si ripete, solo se la data è stata accorciata a fine mese (LIM-004).
  const gg = Math.round(Number(d.giorno) || 0), giornoData = out.data ? Number(out.data.slice(8)) : 0;
  if (out.ripeti && gg > giornoData && gg <= 31 && out.data && giornoData === new Date(+out.data.slice(0, 4), +out.data.slice(5, 7), 0).getDate()) out.giorno = gg;
  return out;
}

// Cronologia del profilo (dal più recente): visite ed esami passati, documenti, terapie iniziate e finite.
// Solo fatti già accaduti (fino a oggi). Ogni voce: { data, tipo: 'app'|'doc'|'inizio'|'fine', id, titolo, sub }.
export function cronologia({ appuntamenti = [], documenti = [], terapie = [] } = {}, adesso = new Date()) {
  const oggi = `${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, '0')}-${String(adesso.getDate()).padStart(2, '0')}`;
  const out = [];
  const titoliApp = new Map();
  for (const a of appuntamenti) {
    if (!passato(a, adesso)) continue;
    titoliApp.set(a.id, a.titolo || nomeTipo(a.tipo));
    out.push({ data: a.data, ora: a.ora || '', tipo: 'app', id: a.id, titolo: a.titolo || nomeTipo(a.tipo),
      sub: [nomeTipo(a.tipo), a.medico || a.luogo || ''].filter(Boolean).join(' · '), esito: a.esito || '' });
  }
  for (const d of documenti) {
    if (!dataValida(d.data) || d.data > oggi) continue;
    out.push({ data: d.data, ora: '', tipo: 'doc', id: d.id, titolo: d.titolo || 'Documento', docTipo: d.tipo || '',
      sub: [d.medico || '', d.appuntamentoId && titoliApp.has(d.appuntamentoId) ? 'dalla visita' : ''].filter(Boolean).join(' · ') });
  }
  for (const t of terapie) {
    if (dataValida(t.inizio) && t.inizio <= oggi) out.push({ data: t.inizio, ora: '', tipo: 'inizio', id: t.id, titolo: t.nome || 'Terapia', sub: t.cronica ? 'Terapia continuativa iniziata' : 'Terapia iniziata' });
    if (!t.cronica && dataValida(t.fine) && t.fine < oggi) out.push({ data: t.fine, ora: '', tipo: 'fine', id: t.id, titolo: t.nome || 'Terapia', sub: 'Terapia finita' });
  }
  const peso = { fine: 0, inizio: 1, doc: 2, app: 3 };   // stesso giorno: prima la visita, poi il referto, poi la terapia
  return out.sort((a, b) => b.data.localeCompare(a.data) || (b.ora || '').localeCompare(a.ora || '') || peso[b.tipo] - peso[a.tipo]);
}

// Raggruppa la cronologia per mese: [{ mese: 'AAAA-MM', voci }]
export function perMese(voci) {
  const out = [];
  for (const v of voci) {
    const m = v.data.slice(0, 7);
    if (!out.length || out[out.length - 1].mese !== m) out.push({ mese: m, voci: [] });
    out[out.length - 1].voci.push(v);
  }
  return out;
}

// Per il PDF del medico: visite ed esami del periodo (dal più recente) e i prossimi appuntamenti.
export function perRapporto(lista, dal, adesso = new Date(), maxProssimi = 5) {
  const { prossimi, passati } = dividi(lista, adesso);
  return {
    visite: passati.filter(a => a.data >= dal),
    prossimi: prossimi.filter(a => dataValida(a.data)).slice(0, maxProssimi),
  };
}

// "Com'è andata?" (F-12): la sera della visita, se non è ancora scritto. Alle 20, o 3 ore dopo l'inizio
// se la visita è tardi (al massimo alle 22); oltre, la mattina dopo alle 9. Solo se nel futuro.
export const ORA_ESITO = 20, ORA_ESITO_MAX = 22, ORA_ESITO_MATTINA = 9;
export function domandaEsito(a, adesso = new Date()) {
  const d = inizio(a);
  if (!d || String(a?.esito || '').trim() || trattamento(a)) return null;
  const sera = new Date(d.getFullYear(), d.getMonth(), d.getDate(), ORA_ESITO, 0);
  // Tra le 20 e le 22 (LIM-008: prima una visita alle 19:01 saltava alla mattina dopo); la mattina dopo
  // solo se alle 22 la visita sarebbe iniziata da meno di un'ora.
  const max = new Date(d.getFullYear(), d.getMonth(), d.getDate(), ORA_ESITO_MAX, 0);
  let quando = oraValida(a.ora) ? new Date(Math.min(max.getTime(), Math.max(sera.getTime(), d.getTime() + 3 * 3600000))) : sera;
  if (oraValida(a.ora) && quando.getTime() < d.getTime() + 3600000)
    quando = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, ORA_ESITO_MATTINA, 0);
  return quando > adesso ? quando : null;
}
export function testoEsito(a, { dettagli = false, profilo = '' } = {}) {
  const body = 'Segna cosa ti hanno detto, finché lo ricordi.';
  if (!dettagli) return { title: 'Com\'è andato l\'appuntamento?', body };
  return { title: `Com'è andata? · ${a.titolo || nomeTipo(a.tipo)}${profilo ? ' · ' + profilo : ''}`, body };
}

// Evento per il calendario del telefono (o file .ics sul sito). Senza ora: tutto il giorno.
// Le domande e le note restano in Cerottino: nel calendario solo titolo, luogo e cosa portare.
export function eventoCalendario(a) {
  const d = inizio(a);
  if (!d) return null;
  const tutto = !oraValida(a.ora);
  const fine = tutto ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : new Date(d.getTime() + 3600000);
  const porta = a.portare || [];
  // Il medico resta in Cerottino: il calendario può essere sincronizzato con altri servizi.
  return {
    titolo: a.titolo || nomeTipo(a.tipo),
    luogo: a.luogo || '',
    note: [a.digiuno ? 'A digiuno' : '', porta.length ? 'Da portare: ' + porta.join(', ') : ''].filter(Boolean).join('\n'),
    inizio: d.getTime(), fine: fine.getTime(), tuttoIlGiorno: tutto,
  };
}
const dueCifre = n => String(n).padStart(2, '0');
const icsTesto = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
export function fileIcs(ev, uid = 'cerottino', adesso = new Date()) {
  const loc = t => { const d = new Date(t); return `${d.getFullYear()}${dueCifre(d.getMonth() + 1)}${dueCifre(d.getDate())}`; };
  const ora = t => { const d = new Date(t); return `${loc(t)}T${dueCifre(d.getHours())}${dueCifre(d.getMinutes())}00`; };
  const utc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cerottino//Agenda//IT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${uid}@cerottino.it`, `DTSTAMP:${utc(adesso)}`,
    ev.tuttoIlGiorno ? `DTSTART;VALUE=DATE:${loc(ev.inizio)}` : `DTSTART:${ora(ev.inizio)}`,
    ev.tuttoIlGiorno ? `DTEND;VALUE=DATE:${loc(ev.fine)}` : `DTEND:${ora(ev.fine)}`,
    `SUMMARY:${icsTesto(ev.titolo)}`];
  if (ev.luogo) righe.push(`LOCATION:${icsTesto(ev.luogo)}`);
  if (ev.note) righe.push(`DESCRIPTION:${icsTesto(ev.note)}`);
  righe.push('END:VEVENT', 'END:VCALENDAR');
  return righe.join('\r\n') + '\r\n';
}
