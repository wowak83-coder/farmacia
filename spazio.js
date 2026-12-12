// Spazio per gli allegati dei documenti: piano gratuito e Cerottino Plus.
// Funzioni senza Firebase, così si provano con "npm test". Il lavoro vero è in index.html.
//
// Come funziona il limite (vedi anche firestore.rules e storage.rules):
//   users/{uid}/spazio/uso          { byte, file, ultimo }  totale usato da tutto l'account
//   users/{uid}/allegati/{fileId}   { byte, path, creato }  una "prenotazione" per ogni file
// Prima di caricare un file l'app lo "prenota" (batch: crea la prenotazione e alza il contatore
// della stessa dimensione). Le regole rifiutano la prenotazione se si supera il limite del piano
// e Storage rifiuta un file che non è stato prenotato con la sua dimensione esatta.
// Quando un file si cancella, nello stesso modo si toglie la prenotazione e il contatore scende.
//
// Profili: stesso schema con users/{uid}/spazio/profili { n, ultimo } e il segno contato: true sul profilo.
//
// I LIMITI DEVONO ESSERE UGUALI A QUELLI IN firestore.rules (limiteByte, limiteFile, limiteProfili).

const MB = 1024 * 1024;
export const PIANI = {
  gratuito: { id: 'gratuito', nome: 'Gratuito', byte: 100 * MB, file: 2000, profili: 3 },
  plus: { id: 'plus', nome: 'Cerottino Plus', byte: 5 * 1024 * MB, file: 50000, profili: 100 },
};

// Cosa resta gratis per sempre e cosa dà Plus (testi della schermata Plus e dei termini).
export const GRATIS_PER_SEMPRE = [
  'Armadietto, scadenze e scorte',
  'Terapie e promemoria',
  'Scansione della confezione e foglietto AIFA',
  'Storico delle dosi e PDF per il medico (fino a 90 giorni)',
  'Esportazione completa dei tuoi dati',
];
export const FUNZIONI_PLUS = [
  { titolo: '5 GB per i documenti', testo: 'Foto e PDF di ricette, referti e certificati' },
  { titolo: 'Profili illimitati', testo: 'Tutta la famiglia e gli animali, non solo 3 profili' },
  { titolo: 'Report avanzati per il medico', testo: '6 o 12 mesi, grafici di aderenza, più profili in un solo PDF' },
];
export const FUNZIONI_IN_ARRIVO = [
  'Condivisione in famiglia: un familiare vede armadietto e terapie e riceve un avviso se salti una dose',
  'Widget e Apple Watch per segnare la dose al volo',
  'Temi e icone dell\'app con la mascotte',
];
// Periodi del PDF per il medico: i primi tre sono per tutti, gli altri con Plus.
export const PERIODI_REPORT = [
  { giorni: 7, plus: false }, { giorni: 30, plus: false }, { giorni: 90, plus: false },
  { giorni: 182, plus: true, nome: '6 mesi' }, { giorni: 365, plus: true, nome: '12 mesi' },
];

// Si può creare un altro profilo? nProfili conta TUTTI i profili, anche quelli di prima del limite.
export function puoCreareProfilo(nProfili, piano) {
  return (Number(nProfili) || 0) < piano.profili;
}
export const SOGLIA_AVVISO = 0.8;     // da qui in poi avvisiamo che lo spazio sta finendo
export const ENTITLEMENT = 'plus';    // nome del "diritto" in RevenueCat
export const PRENOTAZIONE_ORFANA_MS = 60 * 60 * 1000;   // dopo un'ora una prenotazione senza documento si libera

// Piano attivo, dai "custom claim" del token (abbonamento comprato nell'app, messi da RevenueCat)
// oppure da users → abbonamenti/{uid} scritto a mano dalla console (regalo, tester).
// claims: oggetto claims del token Firebase; regalo: dati del documento abbonamenti/{uid} o null;
// fino può essere un Timestamp di Firestore (ha toMillis), una data o un numero.
export function pianoAttivo(claims, regalo, adesso = Date.now()) {
  const diritti = Array.isArray(claims?.revenueCatEntitlements) ? claims.revenueCatEntitlements : [];
  if (diritti.includes(ENTITLEMENT)) return PIANI.plus;
  const fino = regalo?.fino;
  const ms = typeof fino?.toMillis === 'function' ? fino.toMillis() : fino instanceof Date ? fino.getTime() : Number(fino);
  if (regalo && Number.isFinite(ms) && ms > adesso) return PIANI.plus;
  return PIANI.gratuito;
}

// { usati, limite, libero, quota (0..1+), livello: 'ok' | 'avviso' | 'pieno' }
export function statoSpazio(uso, piano) {
  const usati = Math.max(0, Number(uso?.byte) || 0);
  const file = Math.max(0, Number(uso?.file) || 0);
  const limite = piano.byte;
  const quota = limite ? usati / limite : 1;
  const pieno = usati >= limite || file >= piano.file;
  return {
    usati, file, limite, libero: Math.max(0, limite - usati), quota,
    livello: pieno ? 'pieno' : quota >= SOGLIA_AVVISO ? 'avviso' : 'ok',
  };
}

// Ci stanno questi nuovi file (dimensioni in byte)?
export function ciStanno(uso, piano, dimensioni) {
  const nuovi = dimensioni.reduce((s, n) => s + (Number(n) || 0), 0);
  return (Number(uso?.byte) || 0) + nuovi <= piano.byte
    && (Number(uso?.file) || 0) + dimensioni.length <= piano.file;
}

// Testo breve per l'utente: "37 MB di 100 MB", "1,2 GB di 5 GB".
export function fmtSpazio(byte) {
  const n = Math.max(0, Number(byte) || 0);
  if (n >= 1024 * MB) return (Math.floor(n / 1024 / MB * 10) / 10).toFixed(1).replace('.0', '').replace('.', ',') + ' GB';
  if (n >= MB) return Math.floor(n / MB) + ' MB';   // per difetto: mai "100 MB di 100 MB" se non è pieno
  if (n === 0) return '0 MB';
  return Math.max(1, Math.round(n / 1024)) + ' KB';
}
export function testoUso(stato) {
  return `${fmtSpazio(stato.usati)} di ${fmtSpazio(stato.limite)}`;
}
export function percentuale(stato) {
  return Math.min(100, Math.round(stato.quota * 100));
}

// Nuovo valore del contatore quando si aggiunge (segno +1) o si toglie (segno -1) un file.
// Va scritto nello stesso batch della prenotazione: le regole controllano che torni.
export function contatoreDopo(uso, fileId, byte, segno) {
  return {
    byte: (Number(uso?.byte) || 0) + segno * byte,
    file: (Number(uso?.file) || 0) + segno,
    ultimo: fileId,
  };
}

// L'id della prenotazione è l'id casuale del file (il nome in Storage senza estensione).
export function idDaPercorso(path) {
  const m = /\/([0-9a-f]{20})\.(jpg|pdf)$/.exec(String(path || ''));
  return m ? m[1] : null;
}

// Prenotazioni che nessun documento usa più (caricamento interrotto, app chiusa a metà).
// prenotazioni: [{ id, path, creatoMs }]; percorsiUsati: Set dei path presenti nei documenti.
// Quelle recenti si lasciano stare: potrebbe esserci un salvataggio in corso su un altro dispositivo.
export function prenotazioniOrfane(prenotazioni, percorsiUsati, adesso = Date.now()) {
  return prenotazioni.filter(p => !percorsiUsati.has(p.path)
    && Number.isFinite(p.creatoMs) && adesso - p.creatoMs > PRENOTAZIONE_ORFANA_MS);
}
