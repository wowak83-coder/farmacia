// Documenti sanitari (ricette, referti, piani terapeutici...): funzioni senza Firebase,
// così si possono provare con "npm test". Il salvataggio vero è in index.html.
//
// Struttura in Firestore: users/{uid}/profili/{profiloId}/documenti/{docId}
//   { tipo, titolo, data: "AAAA-MM-GG", medico, validoFino: "AAAA-MM-GG" | "", note,
//     allegati: [{ id, path, tipo: "img"|"pdf", nome, dimensione }],
//     medicinaliIds: [...], terapieIds: [...], createdAt, updatedAt }
// File in Cloud Storage: users/{uid}/profili/{profiloId}/documenti/{docId}/{idCasuale}.jpg|.pdf
// Nel percorso non finisce mai il nome del file scelto dall'utente (potrebbe contenere nomi o diagnosi).

export const TIPI_DOC = [
  { id: 'ricetta', nome: 'Ricetta', breve: 'Ricetta', plurale: 'Ricette' },
  { id: 'impegnativa', nome: 'Impegnativa (visita o esame)', breve: 'Impegnativa', plurale: 'Impegnative', persone: true },
  { id: 'referto', nome: 'Referto o esame', breve: 'Referto', plurale: 'Referti ed esami' },
  { id: 'piano', nome: 'Piano terapeutico', breve: 'Piano terapeutico', plurale: 'Piani terapeutici' },
  { id: 'certificato', nome: 'Certificato o vaccinazione', breve: 'Certificato', plurale: 'Certificati e vaccinazioni' },
  { id: 'fattura', nome: 'Fattura o ricevuta', breve: 'Fattura', plurale: 'Fatture e ricevute' },
  { id: 'altro', nome: 'Altro', breve: 'Documento', plurale: 'Altri' },
];
export const MAX_ALLEGATI = 10;
export const MAX_BYTES = 15 * 1024 * 1024;   // stesso limite delle regole di Storage
export const LATO_MAX = 2000;                // le foto vengono ridotte a questo lato massimo
export const GIORNI_AVVISO_VALIDITA = 7;
// Tipi che si possono scegliere: l'impegnativa (prescrizione di visite ed esami del SSN) solo per le persone.
export const tipiDocPer = animale => TIPI_DOC.filter(t => !(animale && t.persone));

// Classe di priorità dell'impegnativa (F-20), come è scritta sulla ricetta: il tempo entro cui
// la prestazione dovrebbe essere fatta secondo il Piano nazionale per il governo delle liste d'attesa.
export const PRIORITA = [
  { id: 'U', nome: 'U · Urgente', entro: 'entro 72 ore' },
  { id: 'B', nome: 'B · Breve', entro: 'entro 10 giorni' },
  { id: 'D', nome: 'D · Differibile', entro: 'entro 30 giorni (visite) o 60 giorni (esami)' },
  { id: 'P', nome: 'P · Programmata', entro: 'entro 120 giorni' },
];
// Importo di una fattura o ricevuta (F-20b): "45,50", "€ 1.234,00", "45.5" → numero, altrimenti null.
export function leggiImporto(testo) {
  let t = String(testo ?? '').replace(/[€\s]|EUR/gi, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100) / 100;
  return n >= 0 && n <= 100000 ? n : null;
}
export function fmtEuro(n) {
  const [int, dec] = Math.abs(Number(n) || 0).toFixed(2).split('.');
  return (Number(n) < 0 ? '-' : '') + '€ ' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
}
// Somma degli importi delle fatture (quelli che ci sono).
export const totaleFatture = docs => Math.round(docs.filter(d => d?.tipo === 'fattura' && typeof d.importo === 'number').reduce((s, d) => s + d.importo, 0) * 100) / 100;

export const prioritaDi = id => PRIORITA.find(p => p.id === id) || null;

// Impegnativa ancora da prenotare: senza appuntamento collegato, non archiviata e non scaduta.
export function daPrenotare(d, oggi) {
  if (d?.tipo !== 'impegnativa' || d.appuntamentoId || d.archiviato === true) return false;
  const g = giorniA(d.validoFino, oggi);
  return g === null || g >= 0;
}
// Promemoria di un'impegnativa da prenotare che sta per scadere: 7 giorni prima e il giorno prima, alle 10.
// Restituisce le date future (Date), al massimo due. Senza "valido fino al" niente promemoria.
export const ORA_AVVISO_IMPEGNATIVA = 10;
export function promemoriaImpegnativa(d, adesso = new Date()) {
  const oggi = `${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, '0')}-${String(adesso.getDate()).padStart(2, '0')}`;
  if (!daPrenotare(d, oggi) || !/^\d{4}-\d{2}-\d{2}$/.test(d.validoFino || '')) return [];
  const [y, m, g] = d.validoFino.split('-').map(Number);
  return [7, 1].map(n => new Date(y, m - 1, g - n, ORA_AVVISO_IMPEGNATIVA)).filter(q => q > adesso);
}

function tipoDi(id) { return TIPI_DOC.find(t => t.id === id) || TIPI_DOC[TIPI_DOC.length - 1]; }
export function nomeTipo(id) { return tipoDi(id).nome; }
export function nomeBreveTipo(id) { return tipoDi(id).breve; }

// "img", "pdf" oppure null se il file non è ammesso.
export function tipoAllegato(file) {
  const t = String(file?.type || '').toLowerCase();
  const n = String(file?.name || '').toLowerCase();
  if (t === 'application/pdf' || (!t && n.endsWith('.pdf'))) return 'pdf';
  if (t.startsWith('image/') || (!t && /\.(jpe?g|png|heic|heif|webp|gif)$/.test(n))) return 'img';
  return null;
}

// Identificativo casuale di 20 caratteri esadecimali, per i nomi dei file.
export function idCasuale() {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

export function percorsoAllegato(uid, profiloId, docId, id, tipo) {
  const ok = s => /^[A-Za-z0-9_-]+$/.test(String(s || ''));
  if (![uid, profiloId, docId, id].every(ok)) throw new Error('Percorso non valido');
  return `users/${uid}/profili/${profiloId}/documenti/${docId}/${id}.${tipo === 'pdf' ? 'pdf' : 'jpg'}`;
}

// Giorni da oggi a una data "AAAA-MM-GG" (negativo se passata). oggi = "AAAA-MM-GG".
export function giorniA(data, oggi) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '') || !/^\d{4}-\d{2}-\d{2}$/.test(oggi || '')) return null;
  const a = Date.UTC(...oggi.split('-').map((n, i) => i === 1 ? n - 1 : +n));
  const b = Date.UTC(...data.split('-').map((n, i) => i === 1 ? n - 1 : +n));
  return Math.round((b - a) / 86400000);
}

// Stato del campo "Valido fino al": null (non impostato), "ok", "warn" (entro 7 giorni), "exp" (scaduto).
export function statoValidita(validoFino, oggi) {
  const g = giorniA(validoFino, oggi);
  if (g === null) return null;
  if (g < 0) return 'exp';
  if (g <= GIORNI_AVVISO_VALIDITA) return 'warn';
  return 'ok';
}

// Dal più recente; a parità di data, l'ultimo inserito prima.
export function ordinaDocumenti(lista) {
  return [...lista].sort((a, b) =>
    String(b.data || '').localeCompare(String(a.data || '')) || (b.createdAt || 0) - (a.createdAt || 0));
}

// [[anno, [documenti]], ...] dal più recente. I documenti senza data finiscono in "Senza data".
export function raggruppaPerAnno(lista) {
  const gruppi = new Map();
  for (const d of ordinaDocumenti(lista)) {
    const anno = /^\d{4}/.test(d.data || '') ? d.data.slice(0, 4) : 'Senza data';
    if (!gruppi.has(anno)) gruppi.set(anno, []);
    gruppi.get(anno).push(d);
  }
  return [...gruppi.entries()];
}

export function normRicerca(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

// Una data "AAAA-MM-GG" anche come "12/03/2025", "12/3/2025" e "marzo 2025", per la ricerca.
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export function dataPerRicerca(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y} ${+d}/${+m}/${y} ${MESI[+m - 1]} ${y}`;
}

// Ogni parola cercata deve comparire in titolo, tipo, medico, note, data o nei nomi dei farmaci collegati.
export function corrispondeDocumento(d, query, nomiMedicinali = {}) {
  const parole = normRicerca(query).split(' ').filter(Boolean);
  if (!parole.length) return true;
  const farmaci = (d.medicinaliIds || []).map(id => nomiMedicinali[id] || '');
  const testo = ' ' + normRicerca([d.titolo, nomeTipo(d.tipo), d.medico, d.note, dataPerRicerca(d.data), ...farmaci].join(' ')) + ' ';
  return parole.every(p => testo.includes(p));
}

// Controlli prima del salvataggio. Restituisce un messaggio d'errore oppure null.
export function validaDocumento(d) {
  if (!TIPI_DOC.some(t => t.id === d.tipo)) return 'Scegli il tipo di documento';
  if (!String(d.titolo || '').trim()) return 'Scrivi un titolo';
  if (String(d.titolo).length > 200) return 'Il titolo è troppo lungo';
  if (d.priorita && !prioritaDi(d.priorita)) return 'La priorità non è valida';
  if (d.importo != null && !(typeof d.importo === 'number' && d.importo >= 0 && d.importo <= 100000)) return 'L\'importo non è valido';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) return 'Indica la data del documento';
  if (d.validoFino && !/^\d{4}-\d{2}-\d{2}$/.test(d.validoFino)) return 'La data di validità non è valida';
  if (d.validoFino && d.validoFino < d.data) return 'La validità non può finire prima della data del documento';
  if (String(d.note || '').length > 4000) return 'Le note sono troppo lunghe';
  if ((d.allegati || []).length > MAX_ALLEGATI) return `Puoi allegare al massimo ${MAX_ALLEGATI} file`;
  return null;
}

// Dimensioni finali di una foto ridotta a LATO_MAX sul lato lungo (mai ingrandita).
export function dimensioniRidotte(w, h, max = LATO_MAX) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

// Ridisegna la foto su un canvas e la salva in JPEG: così si riduce il peso
// e si eliminano i metadati EXIF (posizione GPS, modello del telefono...).
// Solo nel browser.
export async function preparaFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error('Immagine non leggibile'));
      i.src = url;
    });
    const { w, h } = dimensioniRidotte(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
    if (!blob) throw new Error('Conversione non riuscita');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function fmtDimensione(byte) {
  const n = Number(byte) || 0;
  if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
  return (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}
