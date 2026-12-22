// Agenda salute (F-12): appuntamenti di un profilo (visite, esami, vaccini, controlli),
// cosa portare, domande per il medico e promemoria. Solo logica: niente DOM, niente Firebase.
//
// Appuntamento (users/{uid}/profili/{p}/appuntamenti/{id}):
//   data 'AAAA-MM-GG', ora 'HH:MM' o '', ripeti (mesi, 0 = no) → in chiaro anche con la protezione
//   tipo, titolo, luogo, medico, note, portare [testi], digiuno bool,
//   domande [{ id, testo, fatta bool, risposta }] → cifrati con la protezione avanzata

export const TIPI_APPUNTAMENTO = [
  { id: 'visita', nome: 'Visita' },
  { id: 'esame', nome: 'Esame' },
  { id: 'vaccino', nome: 'Vaccino' },
  { id: 'controllo', nome: 'Controllo' },
  { id: 'ospedale', nome: 'Terapia in ospedale' },
  { id: 'altro', nome: 'Altro' },
];
export const PORTARE = ['Impegnativa', 'Esami precedenti', 'Tessera sanitaria', 'Elenco dei farmaci', 'Libretto vaccinale'];
export const RIPETI = [
  { mesi: 0, nome: 'No' }, { mesi: 1, nome: 'Ogni mese' }, { mesi: 3, nome: 'Ogni 3 mesi' },
  { mesi: 6, nome: 'Ogni 6 mesi' }, { mesi: 12, nome: 'Ogni anno' },
];
export const ORA_VIGILIA = 18;      // promemoria del giorno prima, alle 18
export const ORE_PRIMA = 2;         // e 2 ore prima (se c'è l'ora)
export const ORA_SENZA_ORARIO = 8;  // senza ora: la mattina stessa alle 8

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

// Prossimi (dal più vicino) e passati (dal più recente). Senza data valida finiscono tra i prossimi, in fondo.
export function dividi(lista, adesso = new Date()) {
  const prossimi = [], passati = [];
  for (const a of lista || []) (passato(a, adesso) ? passati : prossimi).push(a);
  const t = a => inizio(a)?.getTime() ?? Infinity;
  prossimi.sort((a, b) => t(a) - t(b));
  passati.sort((a, b) => t(b) - t(a));
  return { prossimi, passati };
}

// Quando suonano i promemoria: il giorno prima alle 18 e 2 ore prima (o la mattina alle 8 se non c'è l'ora).
// Solo quelli ancora nel futuro.
export function promemoria(a, adesso = new Date()) {
  const d = inizio(a);
  if (!d) return [];
  const out = [];
  const vigilia = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, ORA_VIGILIA, 0);
  if (vigilia > adesso) out.push({ quando: vigilia, tipo: 'vigilia' });
  const prima = oraValida(a.ora)
    ? new Date(d.getTime() - ORE_PRIMA * 60 * 60 * 1000)
    : new Date(d.getFullYear(), d.getMonth(), d.getDate(), ORA_SENZA_ORARIO, 0);
  if (prima > adesso && prima > vigilia) out.push({ quando: prima, tipo: 'prima' });
  return out;
}

// Testo della notifica. Anonimo di base (compare a telefono bloccato); con i dettagli il titolo e l'ora.
export function testoPromemoria(a, tipo, { dettagli = false, profilo = '' } = {}) {
  const quando = tipo === 'vigilia' ? 'domani' : 'oggi';
  if (!dettagli) return {
    title: 'Cerottino',
    body: `Hai un appuntamento ${quando}.` + (tipo === 'vigilia' && a.digiuno ? ' Ricorda il digiuno.' : ''),
  };
  const titolo = (a.titolo || nomeTipo(a.tipo)) + (profilo ? ` · ${profilo}` : '');
  const parti = [`${quando === 'domani' ? 'Domani' : 'Oggi'}${oraValida(a.ora) ? ' alle ' + a.ora : ''}`];
  if (a.luogo) parti.push(a.luogo);
  let body = parti.join(', ') + '.';
  if (tipo === 'vigilia' && a.digiuno) body += ' Ricorda il digiuno.';
  const porta = (a.portare || []).filter(Boolean);
  if (tipo === 'vigilia' && porta.length) body += ' Porta: ' + porta.join(', ').toLowerCase() + '.';
  return { title: titolo, body };
}

// Data dopo `mesi` mesi (fine mese gestita: 31 gennaio + 1 mese = 28/29 febbraio).
export function aggiungiMesi(data, mesi) {
  if (!dataValida(data)) return '';
  const [y, m, g] = data.split('-').map(Number);
  const tot = m - 1 + Number(mesi || 0);
  const ny = y + Math.floor(tot / 12), nm = ((tot % 12) + 12) % 12;
  const ultimo = new Date(ny, nm + 1, 0).getDate();
  const d = new Date(ny, nm, Math.min(g, ultimo));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Il prossimo appuntamento suggerito, se l'appuntamento si ripete.
export function prossimaData(a) {
  const mesi = Number(a?.ripeti) || 0;
  return mesi > 0 ? aggiungiMesi(a.data, mesi) : '';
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
    portare: [...new Set((d.portare || []).map(x => testo(x, 60)).filter(Boolean))].slice(0, 12),
    digiuno: !!d.digiuno,
    ripeti: RIPETI.some(r => r.mesi === Number(d.ripeti)) ? Number(d.ripeti) : 0,
    domande: (d.domande || []).map(q => ({ id: testo(q.id, 20) || Math.random().toString(36).slice(2, 10),
      testo: testo(q.testo, 500), fatta: !!q.fatta, risposta: testo(q.risposta, 1000) })).filter(q => q.testo).slice(0, 50),
  };
  if (!out.titolo) out.titolo = nomeTipo(out.tipo);
  return out;
}
