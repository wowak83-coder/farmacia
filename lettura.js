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
  // Date di nascita ("nato il", "data di nascita") e numeri di versione ("versione 2.1.10") non sono appuntamenti.
  const daSaltare = pos => /(?:nat[oa]|nascita|versione|ver\.?|\bv)\s*(?:il|:)?\s*$/i.test(t.slice(Math.max(0, pos - 22), pos));
  const aggiungi = (pos, a, m, g, anno2) => { if (valida(a, m, g) && !daSaltare(pos)) out.push({ pos, data: iso(a, m, g), anno2 }); };
  // Senza anno: la prossima volta che capita da oggi (il 29/02 al prossimo anno bisestile).
  const annoProssimo = (m, g) => {
    const oggi0 = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
    for (let y = oggi.getFullYear(); y < oggi.getFullYear() + 8; y++) if (valida(y, m, g) && new Date(y, m - 1, g) >= oggi0) return y;
    return oggi.getFullYear();
  };
  for (const r of t.matchAll(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b(?![.\/\-]\d)/g)) {
    if (r[3].length === 3) continue;
    aggiungi(r.index, anno4(+r[3]), +r[2], +r[1], r[3].length === 2);
  }
  const mesiRe = MESI.map(m => m.slice(0, 3) + `(?:${m.slice(3)})?`).join('|');
  for (const r of t.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(${mesiRe})\\.?(?:\\s+(\\d{4}))?\\b`, 'gi'))) {
    const m = MESI.findIndex(x => x.startsWith(r[2].toLowerCase().slice(0, 3))) + 1;
    aggiungi(r.index, r[3] ? +r[3] : annoProssimo(m, +r[1]), m, +r[1]);
  }
  for (const r of t.matchAll(/(?:^|[^\d\/.\-])(\d{1,2})\/(\d{1,2})(?![\d\/.\-])/g)) aggiungi(r.index + 1, annoProssimo(+r[2], +r[1]), +r[2], +r[1]);
  return out.sort((a, b) => a.pos - b.pos).filter((x, i, v) => !v.slice(0, i).some(y => Math.abs(y.pos - x.pos) < 3));
}

// Ora: "ore 10:30", "alle 10.30", "h 9:00", oppure un orario hh:mm da solo.
export function trovaOra(testo) {
  const t = String(testo || '');
  // L'ora d'invio dell'SMS ("inviato alle 08:12") non è quella dell'appuntamento.
  const valide = re => [...t.matchAll(re)].filter(r => !/(?:inviat|ricevut|spedit|generat|stampat|sms)\w*\s*(?:il\s+\S+\s+)?(?:alle|ore|h)?\s*$/i.test(t.slice(Math.max(0, r.index - 25), r.index + (r[0].match(/^\D*/)[0].length))));
  const r = valide(/\b(?:ore|alle|h)\.?\s*(\d{1,2})[:.](\d{2})\b/gi)[0] || valide(/(?:^|[^\d\/.])(\d{1,2}):(\d{2})\b/g)[0];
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
// Lo specialista scritto nel testo ("urologo", "dalla cardiologa") dà il nome della visita.
const SPECIALISTI = [
  [/urolog/, 'urologica'], [/cardiolog/, 'cardiologica'], [/dermatolog/, 'dermatologica'], [/oculist|oftalmolog/, 'oculistica'],
  [/ortoped/, 'ortopedica'], [/neurolog/, 'neurologica'], [/ginecolog/, 'ginecologica'], [/otorino/, 'otorinolaringoiatrica'],
  [/endocrinolog/, 'endocrinologica'], [/gastroenterolog/, 'gastroenterologica'], [/pneumolog/, 'pneumologica'],
  [/allergolog/, 'allergologica'], [/reumatolog/, 'reumatologica'], [/nefrolog/, 'nefrologica'], [/diabetolog/, 'diabetologica'],
  [/fisiatr/, 'fisiatrica'], [/pediatr/, 'pediatrica'], [/psichiatr/, 'psichiatrica'], [/oncolog/, 'oncologica'],
  [/geriatr/, 'geriatrica'], [/angiolog/, 'angiologica'], [/ematolog/, 'ematologica'], [/odontoiatr|dentist/, 'odontoiatrica'],
];
function specialista(testo) {
  const r = String(testo || '').toLowerCase().match(/\b([a-zà-ü]*(?:log|ist|iatr|ped|otorino)[a-zà-ü]*)\b/g) || [];
  for (const w of r) {
    if (!/(?:o|a|i|he|ica|ico|ista|iatra)$/.test(w)) continue;
    const s = SPECIALISTI.find(([re]) => re.test(w));
    if (s) return { tipo: 'visita', titolo: 'Visita ' + s[1] };
  }
  return null;
}
function prestazione(testo) {
  for (const [re, tipo] of PRESTAZIONI) {
    const r = String(testo || '').match(re);
    if (r) {
      // Il nome si ferma prima di data, ora, luogo o medico.
      const nome = r[0].split(/\s+(?:il|del|della|per|in data|alle|ore|presso|c\/o|dott|dr|prof|n\.|numero|è|e'|sono|sar[àa]|conferma\w*|prenota\w*|fissat\w*|programmat\w*|prevista|previsto|\d)(?=\s|$|\.)/i)[0];
      return { tipo, titolo: maiuscola(taglia(nome, 80).toLowerCase()) };
    }
  }
  return null;
}

const NOME = "(?:[A-ZÀ-Ü][a-zà-ü'’]+|[A-ZÀ-Ü]{2,})";
// Dopo il titolo serve un punto o uno spazio: così "DRENAGGIO" o "PROFILO" non diventano un medico.
const MEDICO_RE = new RegExp(`\\b(DOTT|[Dd]ott|DR|[Dd]r|PROF|[Pp]rof)(\\.?\\s?ssa|\\.?\\s?SSA|ore|essore|or|\\.)?(?:\\.\\s*|\\s+)((?:[A-Z]\\.\\s?)?${NOME}(?:[ ]+${NOME}){0,2})`);
// Scritto a mano, tutto minuscolo e senza punto: "dott pivetta", "dr.ssa rossi".
const MEDICO_MIN_RE = /\b(dott|dr|prof)(\.?\s?ssa|ore|essore|essa)?\.?\s+([a-zà-ü][a-zà-ü'’]{2,}(?:\s+[a-zà-ü][a-zà-ü'’]{2,})?)/i;
const NON_NOMI = /^(?:il|lo|la|le|gli|di|del|della|dei|in|per|con|che|ore|alle|presso|reparto|ambulatorio|studio)$/i;
function trovaMedico(testo) {
  const t = String(testo || '');
  let r = t.match(MEDICO_RE);
  if (!r) {
    const m = t.match(MEDICO_MIN_RE);
    if (!m) return '';
    const parole = m[3].split(/\s+/).filter((w, i, v) => !NON_NOMI.test(w) && !(i > 0 && NON_NOMI.test(v[i - 1])));
    if (!parole.length || NON_NOMI.test(m[3].split(/\s+/)[0])) return '';
    // Una sola parola dopo il titolo, la seconda solo se non è una specialità ("pivetta, urologo").
    const nomi = parole.slice(0, 2).filter((w, i) => i === 0 || !specialista(w));
    r = [m[0], m[1], m[2], nomi.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')];
  }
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
  // Il medico che segue ("ambulatorio Dott. Rossi") non fa parte del luogo.
  const senzaMedico = r[1].split(/,?\s*(?:\b(?:ambulatorio|studio)\s+)?\b(?:dott|dr|prof)(?:\.?\s?ssa|ore|or)?\.?\s/i)[0];
  return taglia(senzaMedico.split(/\.\s+(?=[A-Z])|,?\s+(?:il|alle|ore|in data)\s+\d/)[0], 120);
}

// Nome scritto dopo un'etichetta: "Esame: Emocromo completo", "Prestazione: Visita oculistica".
function etichettato(t) {
  const r = String(t || '').match(/\b(?:esame|esami|prestazione|prestazioni|tipo (?:di )?esame|esame richiesto|oggetto)\s*:\s*([^\d\s\n;][^\n;]{2,80})/i);
  return r ? r[1].split(/\s{2,}|\s+(?:data|del|il)\b/i)[0].trim() : '';
}

// Appuntamento da un SMS di prenotazione o dal foglio del CUP.
export function leggiAppuntamento(testo, oggi = new Date()) {
  const t = pulito(testo);
  if (!t) return null;
  const oggiIso = iso(oggi.getFullYear(), oggi.getMonth() + 1, oggi.getDate());
  // La data dell'appuntamento è la prima da oggi a 3 anni (le altre sono di solito la data dell'SMS
  // o della prenotazione; una data a 2 cifre come 03/05/48 sarebbe il 2048).
  const limite = iso(oggi.getFullYear() + 3, oggi.getMonth() + 1, oggi.getDate());
  const date = trovaDate(t, oggi).map(x => x.data);
  let data = date.find(d => d >= oggiIso && d <= limite) || '', passata = false;
  // Nessuna data futura (SMS letto in ritardo, visita già fatta): se nel testo c'è una sola data
  // degli ultimi due anni la usiamo lo stesso, e chi compila viene avvisato che è passata.
  if (!data) {
    const anno = iso(oggi.getFullYear() - 2, oggi.getMonth() + 1, oggi.getDate());
    const passate = [...new Set(date.filter(d => d < oggiIso && d >= anno))];
    if (passate.length === 1) { data = passate[0]; passata = true; }
  }
  let p = prestazione(etichettato(t) || t) || prestazione(t);
  // "Visita" da sola o "Visita dalla cardiologa": il nome lo dà lo specialista. "Visita oculistica" resta.
  if (!p || /^(?:prima )?visita(?:$|\s+(?:dal|dalla|dallo|dall['’]|con|presso|da)\b)/i.test(p.titolo)) p = specialista(p?.titolo) || specialista(t) || p;
  const portare = [];
  if (/impegnativa|ricetta (?:medica|rossa|dematerializzata|elettronica)|prescrizione del medico/i.test(t)) portare.push('Impegnativa');
  if (/tessera sanitaria|tessera (?:ts|cns)|carta regionale/i.test(t)) portare.push('Tessera sanitaria');
  if (/(?:esami|referti|documentazione) (?:precedenti|clinica|sanitaria)/i.test(t)) portare.push('Esami precedenti');
  if (/elenco dei farmaci|terapia in corso|farmaci assunti/i.test(t)) portare.push('Elenco dei farmaci');
  if (/\b(?:con|portare|porti|campione|raccolta|contenitore)\b[^.\n]{0,25}\bfeci\b/i.test(t)) portare.push('Campione di feci');
  if (/\b(?:con|portare|porti|campione|raccolta|contenitore)\b[^.\n]{0,25}\burine\b/i.test(t)) portare.push('Campione di urine');
  const pren = t.match(/\b(?:codice(?: di)? prenotazione|n(?:umero|\.)?\s*(?:di\s+)?prenotazione|prenotazione n\.?|appuntamento n(?:umero|\.|°)?|cod\.? pren\.?|pratica n\.?)\s*[:n°.]*\s*([A-Z0-9\-\/]{4,30})/i);
  const out = {
    tipo: p?.tipo || 'visita',
    titolo: p?.titolo || '',
    data, passata, ora: trovaOra(t),
    luogo: trovaLuogo(t),
    medico: trovaMedico(t),
    portare,
    digiuno: /digiun/i.test(t),
    note: pren ? `${/appuntamento/i.test(pren[0]) ? 'Appuntamento' : 'Prenotazione'} ${pren[1]}` : '',
  };
  out.trovati = ['titolo', 'data', 'ora', 'luogo', 'medico'].filter(k => out[k]).length + (portare.length ? 1 : 0);
  return out;
}

// Codice NRE della ricetta elettronica: 4 cifre (regione), una lettera, 10 cifre.
const NRE_RE = /\b(\d{4}\s?[A-Z]\s?\d{5}\s?\d{5})\b/;
const LAB_RE = /emocromo|glicemia|colesterolo|trigliceridi|creatinina|emoglobina|ematocrito|piastrine|leucociti|transaminasi|\bTSH\b|\bPSA\b|azotemia|sideremia|ferritina/i;

// Promemoria della ricetta elettronica veterinaria (REV): "Numero" e "PIN" con le loro cifre (spesso a capo,
// sotto il codice a barre), il veterinario in "Veterinario › Cognome e Nome", altrimenti la "Struttura".
// Nel promemoria c'è anche "Cognome e Nome" dell'intestatario: prendiamo solo quello dopo "Veterinario".
function leggiRev(t) {
  if (!/ricetta elettronica veterinaria|\bREV\b|veterinari\w*[\s\S]{0,80}ricetta|ricetta[\s\S]{0,80}veterinari/i.test(t)) return null;
  const cifre = s => (s || '').replace(/\s/g, '');
  const num = t.match(/\bnumero(?:\s+(?:di\s+)?ricetta)?(?:\s+REV)?\s*[:.]?\s*((?:\d[ ]?){8,20})(?!\d)/i);
  const pin = t.match(/\bPIN\b\s*[:.]?\s*(\d{3,8})(?!\d)/i);
  let numero = num ? cifre(num[1]) : '';
  // Senza etichetta vicina: la sequenza di 12-20 cifre (non una data) è il numero di ricetta.
  if (!numero) numero = ((t.match(/(?<![\d\/.\-])\d{12,20}(?![\d\/.\-])/) || [])[0]) || '';
  let veterinario = '';
  // La sezione "Veterinario": una riga da sola, altrimenti la parola al maschile ("Ricetta Elettronica Veterinaria" no).
  let sez = t.search(/(?:^|\n)[ \t]*(?:dati del )?veterinari[oa](?: prescrittore)?[ \t]*:?[ \t]*(?=\n|$)/i);
  if (sez < 0) sez = t.search(/\bveterinario\b/i);
  const dopo = sez >= 0 ? t.slice(sez) : '';
  const nome = dopo.match(/cognome\s+e\s+nome\s*[:.]?\s*([A-ZÀ-Üa-zà-ü'’][A-ZÀ-Üa-zà-ü'’ ]{2,60})/i);
  if (nome) {
    const n = taglia(nome[1].split(/\s{2,}|\s+(?:codice|cod\.|struttura|indirizzo|telefono|tel\.|n\.|iscri)/i)[0], 60)
      .toLowerCase().split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    if (n.length > 2) veterinario = 'Dott. ' + n;
  }
  if (!veterinario) { const st = dopo.match(/struttura\s*[:.]?\s*([^\n]{3,80})/i) || t.match(/struttura\s*[:.]?\s*([^\n]{3,80})/i); if (st) veterinario = taglia(st[1], 80); }
  return { numero: numero.length >= 8 && numero.length <= 20 ? numero : '', pin: pin ? pin[1] : '', veterinario };
}

// Documento (referto, ricetta, piano terapeutico, certificato) da un testo.
export function leggiDocumento(testo, oggi = new Date()) {
  const t = pulito(testo);
  if (!t) return null;
  const nre = ((t.match(NRE_RE) || [])[1] || '').replace(/\s/g, '');
  let tipo = 'altro';
  // Impegnativa (F-20): prescrizione di visite o esami, con prestazioni, quesito diagnostico e priorità U/B/D/P.
  // Ha anche lei l'NRE: la si distingue dalla ricetta dei farmaci perché non ci sono AIC, confezioni o posologia.
  const prior = t.match(/\bpriorit[àa](?:\s+(?:della\s+)?(?:prescrizione|prestazione))?\s*:?\s*\(?([UBDP])\b/i);
  const segniImp = /impegnativa|quesito diagnostico|prestazion[ei]\s+(?:richiest|specialistic|ambulatorial)|visita\s+specialistica/i.test(t) || prior;
  const segniFarmaco = /\bAIC\b|confezion[ei]|posologia|\bfarmac[oi]\s*:/i.test(t);
  // Fattura o ricevuta (F-20b): l'importo pagato, dopo "totale" o "importo".
  const totale = t.match(/\b(?:totale(?:\s+(?:documento|fattura|da\s+pagare|pagato|ricevuta))?|importo(?:\s+(?:totale|pagato))?|netto\s+a\s+pagare)\s*(?:euro|eur|€)?\s*:?\s*(?:euro|eur|€)?\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{2})/i);
  const segniFattura = /\bfattura\b|ricevuta\s+(?:fiscale|sanitaria|di\s+pagamento)|\bquietanza|documento\s+commerciale/i.test(t);
  if (/piano terapeutico/i.test(t)) tipo = 'piano';
  else if (segniFattura) tipo = 'fattura';
  else if (segniImp && !segniFarmaco) tipo = 'impegnativa';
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
  if (tipo === 'referto') titolo = (etichettato(t) ? maiuscola(taglia(etichettato(t), 80).toLowerCase()) : '') || prestazione(t)?.titolo || (LAB_RE.test(t) ? 'Esami del sangue' : 'Referto');
  else if (tipo === 'impegnativa') titolo = (etichettato(t) ? maiuscola(taglia(etichettato(t), 80).toLowerCase()) : '') || specialista(t)?.titolo || prestazione(t)?.titolo || 'Impegnativa';
  if (tipo === 'impegnativa') titolo = titolo.replace(/(?:\s+[\d.]{2,})+$/, '') || 'Impegnativa';   // senza il codice della prestazione
  else if (tipo === 'fattura') titolo = specialista(t)?.titolo ? 'Fattura ' + specialista(t).titolo.toLowerCase() : /ricevuta/i.test(t) && !/\bfattura\b/i.test(t) ? 'Ricevuta' : 'Fattura';
  else if (tipo === 'ricetta') titolo = 'Ricetta';
  else if (tipo === 'piano') titolo = 'Piano terapeutico';
  else if (tipo === 'certificato') titolo = /vaccin/i.test(t) ? 'Certificato di vaccinazione' : 'Certificato';
  const rev = leggiRev(t);
  // "Valida fino al", "valido fino al", "scadenza": la data fino a cui vale la ricetta o il certificato.
  const fino = t.match(/\b(?:valid[oaie]\s+fino\s+al?|validit[àa](?:\s+fino\s+al?)?|scadenza(?:\s+(?:ricetta|prescrizione))?|scade\s+il)\s*:?\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{1,2}\s+[a-z]+\s+\d{4})/i);
  const validoFino = fino ? (trovaDate(fino[1], oggi)[0]?.data || '') : '';
  if (rev) { tipo = 'ricetta'; titolo = 'Ricetta veterinaria'; }
  const out = { tipo, titolo, data, medico: (rev && rev.veterinario) || trovaMedico(t) || trovaLuogo(t).slice(0, 80), nre: rev ? '' : nre, validoFino, priorita: tipo === 'impegnativa' && prior ? prior[1].toUpperCase() : '',
    importo: tipo === 'fattura' && totale ? totale[1] : '', rev: rev && (rev.numero || rev.pin) ? { numero: rev.numero, pin: rev.pin } : null };
  out.trovati = ['data', 'medico', 'nre', 'importo'].filter(k => out[k]).length + (tipo !== 'altro' ? 1 : 0) + (out.rev ? 1 : 0);
  return out;
}

// --- Modello sul dispositivo (Apple Intelligence), se c'è ---
// Gli chiediamo solo di estrarre campi in JSON. Teniamo un valore del modello solo se riempie un campo
// rimasto vuoto e se si ritrova nel testo (le date devono essere valide): così non inventa niente.
export const ISTRUZIONI_APPUNTAMENTO = 'Estrai dal testo di una prenotazione sanitaria italiana questi campi e rispondi solo con JSON: ' +
  '{"titolo": nome della prestazione, "data": "AAAA-MM-GG", "ora": "HH:MM", "luogo": struttura e indirizzo, "medico": nome del medico}. ' +
  'Usa stringhe vuote per i campi che non ci sono. Non aggiungere altro.';
export const ISTRUZIONI_DOCUMENTO = 'Estrai dal testo di un documento sanitario italiano questi campi e rispondi solo con JSON: ' +
  '{"titolo": nome dell\'esame o del documento, "data": "AAAA-MM-GG" del documento, "medico": medico, veterinario o struttura}. ' +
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
