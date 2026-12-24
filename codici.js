// Lettura dei codici stampati sulle confezioni.
//
// Riconosce:
//  - GS1 Data Matrix (farmaci col nuovo codice, veterinari, dispositivi medici con UDI):
//    (01) GTIN, (17) scadenza AAMMGG, (10) lotto, (21) seriale, (716) codice AIC italiano;
//  - codice AIC del bollino o della scatola (Code 39, "A" + 9 cifre);
//  - EAN-13 / UPC (parafarmaci, integratori).
// Tutte le funzioni sono "pure": nessun accesso a rete o pagina, così si possono provare anche con Node.

import { normalizzaNre, trovaNre } from './contatti.js';

const GS = '\u001d';

// Application Identifier GS1 che ci interessano. n = lunghezza fissa, max = lunghezza variabile.
const AI = {
  '00': { n: 18 }, '01': { n: 14 }, '02': { n: 14 },
  '10': { max: 20 }, '11': { n: 6, data: true }, '12': { n: 6, data: true }, '13': { n: 6, data: true },
  '15': { n: 6, data: true }, '16': { n: 6, data: true }, '17': { n: 6, data: true },
  '20': { n: 2 }, '21': { max: 20 }, '22': { max: 20 }, '240': { max: 30 }, '241': { max: 30 },
  '30': { max: 8 }, '37': { max: 8 }, '7003': { n: 10 },
  '710': { max: 20 }, '711': { max: 20 }, '712': { max: 20 }, '713': { max: 20 },
  '714': { max: 20 }, '715': { max: 20 }, '716': { max: 20 },
  '90': { max: 30 }, '91': { max: 90 }, '92': { max: 90 }, '93': { max: 90 }, '94': { max: 90 },
  '95': { max: 90 }, '96': { max: 90 }, '97': { max: 90 }, '98': { max: 90 }, '99': { max: 90 }
};
const DOPO_VARIABILE = ['01', '11', '17'];
const AI_ORDINATI = Object.keys(AI).sort((a, b) => b.length - a.length);

function dataValida(v) {
  if (!/^\d{6}$/.test(v)) return false;
  const m = +v.slice(2, 4), g = +v.slice(4, 6);
  return m >= 1 && m <= 12 && g <= 31;
}

export function gtinValido(g) {
  if (!/^\d{8}$|^\d{12,14}$/.test(g)) return false;
  const d = g.split('').map(Number), chk = d.pop();
  let s = 0;
  d.reverse().forEach((x, i) => { s += x * (i % 2 === 0 ? 3 : 1); });
  return (10 - (s % 10)) % 10 === chk;
}

function valoreValido(ai, v) {
  const def = AI[ai];
  if (def.data) return dataValida(v);
  if (ai === '01' || ai === '02') return gtinValido(v);
  if (ai === '00' || ai === '20' || ai === '30' || ai === '37' || ai === '7003') return /^\d+$/.test(v);
  return v.length > 0 && !v.includes(GS);
}

// Separa "01...17...10..." in campi. Se mancano i separatori dopo un campo di lunghezza variabile
// (succede su alcune confezioni) prova tutte le divisioni possibili e tiene la prima che fa tornare il resto.
function separa(s, i = 0) {
  if (i >= s.length) return [];
  if (s[i] === GS) return separa(s, i + 1);
  for (const ai of AI_ORDINATI) {
    if (!s.startsWith(ai, i)) continue;
    const def = AI[ai], start = i + ai.length;
    if (def.n) {
      const v = s.slice(start, start + def.n);
      if (v.length !== def.n || !valoreValido(ai, v)) continue;
      const resto = separa(s, start + def.n);
      if (resto) return [[ai, v], ...resto];
      continue;
    }
    const gs = s.indexOf(GS, start);
    if (gs >= 0 && gs - start <= def.max) {
      const v = s.slice(start, gs);
      if (!valoreValido(ai, v)) continue;
      const resto = separa(s, gs + 1);
      if (resto) return [[ai, v], ...resto];
      continue;
    }
    // Senza separatore: il campo finisce solo prima di un campo a lunghezza fissa (GTIN o data),
    // altrimenti arriva fino in fondo. Es. "10DD1189" + "17310331" = lotto DD1189, scadenza 31/03/2031.
    const lim = Math.min(def.max, s.length - start);
    for (let len = 1; len <= lim; len++) {
      const v = s.slice(start, start + len);
      if (!valoreValido(ai, v)) break;
      const dopo = start + len;
      if (dopo < s.length && !DOPO_VARIABILE.some(a => s.startsWith(a, dopo))) continue;
      const resto = separa(s, dopo);
      if (resto) return [[ai, v], ...resto];
    }
  }
  return null;
}

function campiGs1(testo) {
  let s = testo.trim().replace(/^\]([dCQe][0-9])/, '');
  // Formato leggibile "(01)0542...(17)271000(10)LE20"
  if (s.startsWith('(')) {
    const out = [];
    const re = /\((\d{2,4})\)([^(]*)/g;
    let m;
    while ((m = re.exec(s))) out.push([m[1], m[2].trim()]);
    return out.length ? out : null;
  }
  if (!/^\d{2}/.test(s)) return null;
  return separa(s);
}

// "271000" -> "2027-10" (giorno 00 = fine mese). Restituisce il formato del campo <input type="month">.
export function scadenzaDaGs1(v) {
  if (!dataValida(v)) return '';
  return `20${v.slice(0, 2)}-${v.slice(2, 4)}`;
}

// Il codice a barre del bollino è in "Code 32" (codice farmaceutico italiano): il codice AIC a 9 cifre
// scritto in base 32 con 6 caratteri Code 39 (es. "04KCQ2" = AIC 004763330, stampato sotto come "A004763330").
// Un lettore Code 39 restituisce i 6 caratteri: qui li riconvertiamo e controlliamo la cifra di controllo.
const BASE32 = '0123456789BCDFGHJKLMNPQRSTUVWXYZ';
function controlloCode32(d) {
  let somma = 0;
  for (let i = 0; i < 8; i++) { let v = +d[i]; if (i % 2 === 1) { v *= 2; if (v > 9) v -= 9; } somma += v; }
  return somma % 10 === +d[8];
}
export function aicDaCode32(testo) {
  const t = String(testo || '').toUpperCase().replace(/^\*|\*$/g, '');
  if (!/^[0-9BCDFGHJKLMNPQRSTUVWXYZ]{6}$/.test(t)) return '';
  let n = 0;
  for (const c of t) n = n * 32 + BASE32.indexOf(c);
  if (n >= 1e9) return '';
  const d = String(n).padStart(9, '0');
  return controlloCode32(d) ? d : '';
}

function aicDa(v) {
  const m = String(v || '').replace(/\s/g, '').match(/^A?(\d{9})$/i);
  return m ? m[1] : '';
}

// Restituisce { tipo, aic, gtin, scadenza, lotto, seriale, grezzo }.
// tipo: 'gs1' | 'aic' | 'ean' | 'sconosciuto'
export function leggiCodice(testo) {
  const grezzo = String(testo || '').trim().replace(/^\*(.+)\*$/, '$1');
  const r = { tipo: 'sconosciuto', aic: '', gtin: '', scadenza: '', lotto: '', seriale: '', grezzo };
  if (!grezzo) return r;

  const c32 = aicDaCode32(grezzo);
  if (c32) return { ...r, tipo: 'aic', aic: c32 };

  const aic = aicDa(grezzo);
  if (aic && (/^A/i.test(grezzo) || grezzo.length === 9)) return { ...r, tipo: 'aic', aic };

  if (/^\d{8}$|^\d{12,13}$/.test(grezzo) && gtinValido(grezzo)) return { ...r, tipo: 'ean', gtin: grezzo.padStart(14, '0') };

  const campi = campiGs1(grezzo);
  if (campi && campi.some(([ai]) => ai === '01' || ai === '716' || ai === '17')) {
    const get = ai => (campi.find(c => c[0] === ai) || [])[1] || '';
    return {
      ...r, tipo: 'gs1',
      gtin: get('01') || get('02'),
      aic: aicDa(get('716')),
      scadenza: scadenzaDaGs1(get('17')),
      lotto: get('10'),
      seriale: get('21')
    };
  }
  return r;
}

// Tra più codici letti nella stessa inquadratura sceglie il più utile.
export function migliore(letture) {
  const punti = l => l.tipo === 'gs1' ? (l.aic ? 5 : 4) : l.tipo === 'aic' ? 3 : l.tipo === 'ean' ? 2 : 0;
  return letture.slice().sort((a, b) => punti(b) - punti(a))[0] || null;
}

// ---- Testo stampato sulla confezione (solo con il lettore nativo di iPhone, che riconosce anche il testo) ----

const MESI = { GEN: 1, JAN: 1, FEB: 2, MAR: 3, APR: 4, MAG: 5, MAY: 5, GIU: 6, JUN: 6, LUG: 7, JUL: 7, AGO: 8, AUG: 8,
  SET: 9, SEP: 9, OTT: 10, OCT: 10, NOV: 11, DIC: 12, DEC: 12 };
const PAROLA_SCAD = /(?:^|[^A-Z])(?:SCAD(?:ENZA)?|EXP(?:IRY|IRES)?|EX|USE\s*BY|UTILIZZARE\s*ENTRO|DA\s*CONSUMARSI|VAL(?:IDO)?|VALID\s*UNTIL|BEST\s*BEFORE)(?![A-Z])\.?/;
const PAROLA_PROD = /\b(?:PROD|MFG|MFD|FAB|PRODUZIONE|DATA\s*DI\s*PRODUZIONE|PRODOTTO|MANUFACTURED)\b/;
const PREZZO = /€|EUR\b|PREZZO|\d,\d{2}\b/;

function annoPieno(a) { a = +a; return a < 100 ? 2000 + a : a; }
function meseAnno(m, a) {
  m = +m; a = annoPieno(a);
  if (!(m >= 1 && m <= 12) || a < 2015 || a > 2045) return '';
  return `${a}-${String(m).padStart(2, '0')}`;
}

// L'OCR sulle date impresse a rilievo scambia spesso lettere e cifre (2O27, O3/2027, l0/2027).
// Correggiamo solo dentro i "pezzi" che sono quasi tutti cifre, così le parole restano come sono.
export function correggiOcr(s) {
  return String(s || '').toUpperCase().replace(/[0-9OQDILISBZ]+(?:\s*[\/\-.]\s*[0-9OQDILISBZ]+)*/g, t => {
    const cifre = (t.match(/\d/g) || []).length, lettere = (t.match(/[A-Z]/g) || []).length;
    if (cifre < 2 || lettere > cifre / 2) return t;
    return t.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2');
  });
}

// Mese e anno da un pezzo di testo (dopo SCAD/EXP o una riga con solo la data).
// conParola: true se il testo segue SCAD/EXP, e allora si accettano anche forme più ambigue ("03 27", "032027").
export function dataDaTesto(s, conParola = false) {
  s = correggiOcr(s);
  let m;
  if ((m = s.match(/(?:^|\D)(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4}|\d{2})(?!\d)/))) return meseAnno(m[2], m[3]);
  if ((m = s.match(/(?:^|\D)(20[1-4]\d)\s*[\/\-. ]\s*(\d{1,2})(?!\d)/))) return meseAnno(m[2], m[1]);
  if ((m = s.match(/(?:^|\D)(\d{1,2})\s*[\/\-. ]\s*(20[1-4]\d)(?!\d)/))) return meseAnno(m[1], m[2]);
  if ((m = s.match(/(GEN|JAN|FEB|MAR|APR|MAG|MAY|GIU|JUN|LUG|JUL|AGO|AUG|SET|SEP|OTT|OCT|NOV|DIC|DEC)[A-Z]*\.?\s*[\/\-. ]?\s*(20\d{2}|\d{2})(?!\d)/))) return meseAnno(MESI[m[1]], m[2]);
  if ((m = s.match(/(?:^|\D)(\d{1,2})\s*[\/\-.]\s*(\d{2})(?!\d)/))) return meseAnno(m[1], m[2]);
  if (conParola) {
    if ((m = s.match(/^\W*(\d{1,2})\s+(\d{2})(?!\d)/))) return meseAnno(m[1], m[2]);            // SCAD 03 27
    if ((m = s.match(/^\W*(0[1-9]|1[0-2])(20[1-4]\d)(?!\d)/))) return meseAnno(m[1], m[2]);      // SCAD 032027
    if ((m = s.match(/^\W*(20[1-4]\d)(0[1-9]|1[0-2])(?!\d)/))) return meseAnno(m[2], m[1]);      // EXP 202703
  }
  return '';
}

// Scadenza dai testi letti. Vince una data vicino a "SCAD"/"EXP"; altrimenti una data con l'anno a 4 cifre
// trovata in una riga senza "PROD" né prezzi (se ce n'è più d'una si prende la più lontana:
// la scadenza viene dopo la data di produzione). Un blocco di testo può contenere più righe.
export function scadenzaDaTesti(testi) {
  const righe = [...new Set((testi || []).flatMap(t => String(t || '').toUpperCase().split(/[\r\n]+/))
    .map(r => r.replace(/\s+/g, ' ').trim()).filter(Boolean))];
  for (const r of righe) {
    const k = r.match(PAROLA_SCAD);
    if (!k) continue;
    const d = dataDaTesto(r.slice(k.index + k[0].length, k.index + k[0].length + 24), true);
    if (d) return d;
  }
  const date = [];
  for (const r of righe) {
    if (PAROLA_PROD.test(r) || PREZZO.test(r)) continue;
    const c = correggiOcr(r);
    // riga corta con solo la data ("10 2027", "03/27"), oppure una data con l'anno a 4 cifre ovunque nella riga
    if (/^[\s\d\/\-.A-Z]{4,14}$/.test(r) && /\d{2}/.test(c)) { const d = dataDaTesto(r); if (d) { date.push(d); continue; } }
    const m = c.match(/(?:^|\D)(\d{1,2})\s*[\/\-.]\s*(20[1-4]\d)(?!\d)|(?:^|\D)(20[1-4]\d)\s*[\/\-.]\s*(\d{1,2})(?!\d)/);
    if (m) { const d = m[1] ? meseAnno(m[1], m[2]) : meseAnno(m[4], m[3]); if (d) date.push(d); }
  }
  return date.length ? date.sort().pop() : '';
}

export function lottoDaTesti(testi) {
  for (const t of testi || []) {
    const m = String(t || '').toUpperCase().match(/\b(?:LOTTO|LOT|BATCH|L\.)[\s:.]*([A-Z0-9][A-Z0-9\-\/]{2,19})\b/);
    if (m && /\d/.test(m[1])) return m[1];
  }
  return '';
}

// ---- Codice NRE della ricetta elettronica ----
// Sul promemoria il codice NRE (15 caratteri, es. 1200A1234567890) è stampato come codice a barre,
// spesso diviso in due: "1200A" e "1234567890". Lo ricomponiamo, oppure lo prendiamo dal testo stampato.
export function nreDa(codici, testi) {
  const pezzi = [...new Set((codici || []).map(c => String(c || '').toUpperCase().replace(/[\s*]/g, '')))];
  for (const p of pezzi) { const n = normalizzaNre(p); if (n) return n; }
  const inizio = pezzi.filter(p => /^\d{4}A$/.test(p)), fine = pezzi.filter(p => /^\d{10}$/.test(p));
  for (const a of inizio) for (const b of fine) { const n = normalizzaNre(a + b); if (n) return n; }
  return trovaNre((testi || []).join('\n'));
}

// Codici AIC scritti in chiaro (sul bollino sotto le barre: "A004763330"). Servono quando la fotocamera
// legge il testo ma non le barre. L'OCR può scambiare O/0 e I/l/1: li correggiamo solo dentro il numero.
export function aicDaTesti(testi) {
  const out = [];
  for (const t of testi || []) {
    const s = String(t || '').toUpperCase();
    for (const m of s.matchAll(/\bA\s*([0-9OIL][0-9OIL\s]{8,12})/g)) {
      const d = m[1].replace(/\s/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
      if (/^\d{9}/.test(d) && !out.includes(d.slice(0, 9))) out.push(d.slice(0, 9));
    }
  }
  return out;
}
