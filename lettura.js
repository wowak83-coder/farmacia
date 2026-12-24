// F-16: lettura di appuntamenti (SMS del CUP, foglio di prenotazione) e documenti (referti, ricette)
// da un testo: incollato, letto da un PDF o riconosciuto in una foto sul telefono.
// Tutto avviene sul dispositivo. Il risultato serve solo a precompilare i moduli: la persona
// controlla e salva. Non interpretiamo mai valori o esiti (niente consigli medici).

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const pad = n => String(n).padStart(2, '0');
const iso = (a, m, g) => `${a}-${pad(m)}-${pad(g)}`;
const valida = (a, m, g) => { const d = new Date(a, m - 1, g); return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === g; };
const anno4 = a => (a < 100 ? 2000 + a : a);
const pulito = s => String(s || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
const maiuscola = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const taglia = (s, n) => pulito(s).replace(/[\s,;:.\-–]+$/, '').slice(0, n);

// Date nel testo, nell'ordine in cui compaiono: 12/01/2027, 12-1-27, 12.01.2027, 12 gennaio 2027,
// "lun 12 gen", 12/01 (senza anno: la prossima volta che capita da oggi).
export function trovaDate(testo, oggi = new Date()) {
  const t = String(testo || '');
  const out = [];
  const aggiungi = (pos, a, m, g) => { if (valida(a, m, g)) out.push({ pos, data: iso(a, m, g) }); };
  const annoProssimo = (m, g) => {
    const y = oggi.getFullYear();
    const d = new Date(y, m - 1, g);
    return d < new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()) ? y + 1 : y;
  };
  for (const r of t.matchAll(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g)) aggiungi(r.index, anno4(+r[3]), +r[2], +r[1]);
  const mesiRe = MESI.map(m => m.slice(0, 3) + `(?:${m.slice(3)})?`).join('|');
  for (const r of t.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(${mesiRe})\\.?(?:\\s+(\\d{4}))?\\b`, 'gi'))) {
    const m = MESI.findIndex(x => x.startsWith(r[2].toLowerCase().slice(0, 3))) + 1;
    aggiungi(r.index, r[3] ? +r[3] : annoProssimo(m, +r[1]), m, +r[1]);
  }
  for (const r of t.matchAll(/(?<![\d\/.\-])(\d{1,2})\/(\d{1,2})(?![\d\/.\-])/g)) aggiungi(r.index, annoProssimo(+r[2], +r[1]), +r[2], +r[1]);
  return out.sort((a, b) => a.pos - b.pos).filter((x, i, v) => !v.slice(0, i).some(y => Math.abs(y.pos - x.pos) < 3));
}

// Ora: "ore 10:30", "alle 10.30", "h 9:00", oppure un orario hh:mm da solo.
export function trovaOra(testo) {
  const t = String(testo || '');
  const r = t.match(/\b(?:ore|alle|h)\.?\s*(\d{1,2})[:.](\d{2})\b/i) || t.match(/(?<![\d\/.])\b(\d{1,2}):(\d{2})\b/);
  if (!r) return '';
  const h = +r[1], m = +r[2];
  return h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : '';
}

// Prestazioni riconosciute: tipo dell'appuntamento e nome "pulito" per il titolo.
const PRESTAZIONI = [
  [/ecocardiogra\w*/i, 'esame'], [/ecocolordoppler[^\n,.;]*/i, 'esame'], [/ecografi\w*[^\n,.;]*/i, 'esame'],
  [/elettrocardiogramma|\becg\b/i, 'esame'], [/holter[^\n,.;]*/i, 'esame'], [/mammografi\w*/i, 'esame'],
  [/radiografi\w*[^\n,.;]*|\brx\b[^\n,.;]*/i, 'esame'], [/\btac\b[^\n,.;]*|tomografia[^\n,.;]*/i, 'esame'],
  [/risonanza[^\n,.;]*|\brmn?\b[^\n,.;]*/i, 'esame'], [/colonscopi\w*|gastroscopi\w*|endoscopi\w*/i, 'esame'],
  [/spirometri\w*|densitometri\w*|\bmoc\b/i, 'esame'], [/prelievo[^\n,.;]*|esami del sangue|analisi del sangue|esami di laboratorio/i, 'esame'],
  [/vaccin\w*[^\n,.;]*|richiamo[^\n,.;]*/i, 'vaccino'],
  [/day hospital|infusione[^\n,.;]*|chemioterapi\w*|dialisi/i, 'ospedale'],
  [/visita[^\n,.;]*|consulto[^\n,.;]*|prima visita[^\n,.;]*/i, 'visita'],
  [/controllo[^\n,.;]*/i, 'controllo'],
];
function prestazione(testo) {
  for (const [re, tipo] of PRESTAZIONI) {
    const r = String(testo || '').match(re);
    if (r) {
      // Il nome si ferma prima di data, ora, luogo o medico.
      const nome = r[0].split(/\s+(?:il|del|per il|in data|alle|ore|presso|c\/o|dott|dr|prof|n\.|numero|\d)/i)[0];
      return { tipo, titolo: maiuscola(taglia(nome, 80).toLowerCase()) };
    }
  }
  return null;
}

const NOME = "(?:[A-ZÀ-Ü][a-zà-ü'’]+|[A-ZÀ-Ü]{2,})";
const MEDICO_RE = new RegExp(`\\b(DOTT|[Dd]ott|DR|[Dd]r|PROF|[Pp]rof)(\\.?\\s?ssa|\\.?\\s?SSA|ore|essore|or|\\.)?\\.?\\s*((?:[A-Z]\\.\\s?)?${NOME}(?:[ ]+${NOME}){0,2})`);
function trovaMedico(testo) {
  const r = String(testo || '').match(MEDICO_RE);
  if (!r) return '';
  const pref = /^p/i.test(r[1]) ? 'Prof.' : /ssa/i.test(r[2] || '') ? 'Dott.ssa' : 'Dott.';
  // I nomi tutti maiuscoli (stampati dai programmi) diventano "Rossi Mario".
  const nome = taglia(r[3], 60).split(/\s+/).map(w => /^[A-ZÀ-Ü]{2,}$/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w).join(' ');
  return `${pref} ${nome}`;
}

function trovaLuogo(testo) {
  const t = String(testo || '');
  const r = t.match(/\b(?:presso|c\/o|sede:?|luogo:?|recarsi (?:presso|a|in))\s+([^\n;]{3,120})/i)
    || t.match(/\b((?:ospedale|poliambulatorio|ambulatorio|casa della (?:salute|comunità)|presidio|ASST|ASL|AUSL|ULSS|centro prelievi|policlinico|clinica)\b[^\n;]{0,100})/i);
  if (!r) return '';
  // Fino al primo punto che chiude la frase (non quello di "Dott." o di un indirizzo come "v.le").
  return taglia(r[1].split(/\.\s+(?=[A-Z])|,?\s+(?:il|alle|ore|in data)\s+\d/)[0], 120);
}

// Appuntamento da un SMS di prenotazione o dal foglio del CUP.
export function leggiAppuntamento(testo, oggi = new Date()) {
  const t = pulito(testo);
  if (!t) return null;
  const oggiIso = iso(oggi.getFullYear(), oggi.getMonth() + 1, oggi.getDate());
  const date = trovaDate(t, oggi).map(x => x.data);
  // La data dell'appuntamento è la prima da oggi in poi (le altre sono di solito la data dell'SMS o della prenotazione).
  const data = date.find(d => d >= oggiIso) || date[0] || '';
  const p = prestazione(t);
  const portare = [];
  if (/impegnativa|ricetta (?:medica|rossa|dematerializzata|elettronica)|prescrizione del medico/i.test(t)) portare.push('Impegnativa');
  if (/tessera sanitaria|tessera (?:ts|cns)|carta regionale/i.test(t)) portare.push('Tessera sanitaria');
  if (/(?:esami|referti|documentazione) (?:precedenti|clinica|sanitaria)/i.test(t)) portare.push('Esami precedenti');
  if (/elenco dei farmaci|terapia in corso|farmaci assunti/i.test(t)) portare.push('Elenco dei farmaci');
  const pren = t.match(/\b(?:codice(?: di)? prenotazione|n(?:umero|\.)?\s*(?:di\s+)?prenotazione|prenotazione n\.?|cod\.? pren\.?|pratica n\.?)\s*[:n°.]*\s*([A-Z0-9\-\/]{4,30})/i);
  const out = {
    tipo: p?.tipo || 'visita',
    titolo: p?.titolo || '',
    data, ora: trovaOra(t),
    luogo: trovaLuogo(t),
    medico: trovaMedico(t),
    portare,
    digiuno: /digiun/i.test(t),
    note: pren ? `Prenotazione ${pren[1]}` : '',
  };
  out.trovati = ['titolo', 'data', 'ora', 'luogo', 'medico'].filter(k => out[k]).length + (portare.length ? 1 : 0);
  return out;
}

// Codice NRE della ricetta elettronica: 4 cifre (regione), una lettera, 10 cifre.
const NRE_RE = /\b(\d{4}\s?[A-Z]\s?\d{5}\s?\d{5})\b/;
const LAB_RE = /emocromo|glicemia|colesterolo|trigliceridi|creatinina|emoglobina|ematocrito|piastrine|leucociti|transaminasi|\bTSH\b|\bPSA\b|azotemia|sideremia|ferritina/i;

// Documento (referto, ricetta, piano terapeutico, certificato) da un testo.
export function leggiDocumento(testo, oggi = new Date()) {
  const t = pulito(testo);
  if (!t) return null;
  const nre = ((t.match(NRE_RE) || [])[1] || '').replace(/\s/g, '');
  let tipo = 'altro';
  if (/piano terapeutico/i.test(t)) tipo = 'piano';
  else if (nre || /ricetta (?:elettronica|dematerializzata)|promemoria per l'assistito|servizio sanitario nazionale.*prescrizione/i.test(t)) tipo = 'ricetta';
  else if (/certificat\w*|vaccinazion\w*|green pass/i.test(t)) tipo = 'certificato';
  else if (/refert\w*|esito|risultat\w*|conclusion\w*|laboratorio|diagnosi/i.test(t) || LAB_RE.test(t) || (prestazione(t)?.tipo === 'esame')) tipo = 'referto';
  const oggiIso = iso(oggi.getFullYear(), oggi.getMonth() + 1, oggi.getDate());
  // Data del documento: quella dopo "data", "del", "refertato il"…, altrimenti la prima non futura.
  const etichetta = t.match(/\b(?:data(?: (?:referto|prescrizione|esame|emissione|di stampa))?|refertato il|del|emesso il|in data)\s*:?\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/i);
  const date = trovaDate(t, oggi).map(x => x.data);
  const daEtichetta = etichetta ? trovaDate(etichetta[1], oggi)[0]?.data : '';
  const data = (daEtichetta && daEtichetta <= oggiIso ? daEtichetta : '') || date.find(d => d <= oggiIso) || '';
  let titolo = '';
  if (tipo === 'referto') titolo = prestazione(t)?.titolo || (LAB_RE.test(t) ? 'Esami del sangue' : 'Referto');
  else if (tipo === 'ricetta') titolo = 'Ricetta';
  else if (tipo === 'piano') titolo = 'Piano terapeutico';
  else if (tipo === 'certificato') titolo = /vaccin/i.test(t) ? 'Certificato di vaccinazione' : 'Certificato';
  const out = { tipo, titolo, data, medico: trovaMedico(t) || trovaLuogo(t).slice(0, 80), nre };
  out.trovati = ['data', 'medico', 'nre'].filter(k => out[k]).length + (tipo !== 'altro' ? 1 : 0);
  return out;
}

// --- Modello sul dispositivo (Apple Intelligence), se c'è ---
// Gli chiediamo solo di estrarre campi in JSON. Teniamo un valore del modello solo se riempie un campo
// rimasto vuoto e se si ritrova nel testo (le date devono essere valide): così non inventa niente.
export const ISTRUZIONI_APPUNTAMENTO = 'Estrai dal testo di una prenotazione sanitaria italiana questi campi e rispondi solo con JSON: ' +
  '{"titolo": nome della prestazione, "data": "AAAA-MM-GG", "ora": "HH:MM", "luogo": struttura e indirizzo, "medico": nome del medico}. ' +
  'Usa stringhe vuote per i campi che non ci sono. Non aggiungere altro.';
export const ISTRUZIONI_DOCUMENTO = 'Estrai dal testo di un documento sanitario italiano questi campi e rispondi solo con JSON: ' +
  '{"titolo": nome dell\'esame o del documento, "data": "AAAA-MM-GG" del documento, "medico": medico o struttura}. ' +
  'Non riassumere e non interpretare i risultati. Usa stringhe vuote per i campi che non ci sono.';

export function jsonDaRisposta(risposta) {
  const r = String(risposta || '').match(/\{[\s\S]*\}/);
  if (!r) return null;
  try { const o = JSON.parse(r[0]); return o && typeof o === 'object' ? o : null; } catch { return null; }
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function unisci(regole, modello, testo, campi) {
  if (!regole || !modello) return regole;
  const fonte = norm(testo);
  const out = { ...regole };
  for (const k of campi) {
    const v = typeof modello[k] === 'string' ? modello[k].trim() : '';
    if (!v || out[k]) continue;
    if (k === 'data' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) continue;
    if (k === 'ora' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) continue;
    if (k !== 'data' && k !== 'ora' && !fonte.includes(norm(v))) continue;
    out[k] = v.slice(0, k === 'luogo' ? 120 : 80);
  }
  return out;
}
