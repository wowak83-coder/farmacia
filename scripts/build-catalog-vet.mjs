// Rigenera catalogo/vet.json dagli open data del Ministero della Salute, dataset "Farmaci veterinari"
// (licenza IODL 2.0): https://www.dati.salute.gov.it/it/dataset/farmaci-veterinari/
// Uso: npm run catalogo:vet          (trova e scarica il file più recente)
//      node scripts/build-catalog-vet.mjs percorso/FRM_VET_....csv   (usa un file già scaricato)
//
// Stesso formato compatto di catalogo/aifa.json (vedi build-catalog.mjs), così catalogo.js li unisce:
//   f: [codFarmaco, nome, principiAttivi, 0, iForma, 3 (= veterinario), fornitura, [codConf, iDescr, ...], iSpecie, atc]
//   g: [gtin, aic, gtin, aic, ...]   codici GTIN delle confezioni, quando il Ministero li riporta
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const PAGINA = 'https://www.dati.salute.gov.it/it/dataset/farmaci-veterinari/';
const OUT = 'catalogo/vet.json';

async function leggiCsv() {
  const file = process.argv[2];
  if (file) return readFileSync(file, 'utf8');
  // Il nome del file cambia a ogni aggiornamento (FRM_VET_2_90_AAAAMMGG.csv): lo leggiamo dalla pagina del dataset.
  const html = await (await fetch(PAGINA)).text();
  const m = html.match(/\/sites\/default\/files\/opendata\/FRM_VET_[\w]+\.csv/);
  if (!m) throw new Error('Non trovo il link al CSV nella pagina del dataset');
  const res = await fetch(new URL(m[0], PAGINA));
  if (!res.ok) throw new Error(`Il Ministero ha risposto ${res.status}`);
  return await res.text();
}

// CSV con ; e campi tra virgolette ("" = virgoletta).
function* righe(testo) {
  let campo = '', riga = [], virg = false;
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (virg) {
      if (c === '"') { if (testo[i + 1] === '"') { campo += '"'; i++; } else virg = false; }
      else campo += c;
    } else if (c === '"') virg = true;
    else if (c === ';') { riga.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && testo[i + 1] === '\n') i++;
      riga.push(campo); campo = '';
      if (riga.length > 1 || riga[0] !== '') yield riga;
      riga = [];
    } else campo += c;
  }
  if (campo !== '' || riga.length) { riga.push(campo); yield riga; }
}

// Alcuni testi sono codificati due volte ("UnitÃ" invece di "Unità").
function ripara(s) {
  if (!/[ÃÂ]/.test(s)) return s;
  try {
    const r = Buffer.from(s, 'latin1').toString('utf8');
    return r.includes('�') ? s : r;
  } catch { return s; }
}

// "milbemicina ossima - 5.75 MILLIGRAMMO (I) |praziquantel - 25 MILLIGRAMMO (I)" -> "milbemicina ossima, praziquantel"
function principi(s) {
  return [...new Set(s.split('|').map(p => p.split(' - ')[0].trim()).filter(p => p && p !== '-'))].join(', ');
}

// "CANI - CANI DI TAGLIA MEDIA - N/A - N/A - USO ORALE|GATTI - ..." -> "Cani, Gatti"
function specie(s) {
  const t = x => x.charAt(0) + x.slice(1).toLowerCase();
  return [...new Set(s.split('|').map(p => p.split(' - ')[0].trim()).filter(p => p && p !== '-'))].map(t).join(', ');
}

// Forma farmaceutica ricavata dalla descrizione della confezione (il dataset non la riporta a parte).
const FORME = [
  [/COMPRESS|CPR\b/, 'Compresse'], [/CAPSUL/, 'Capsule'], [/PIPETT|SPOT[- ]?ON/, 'Soluzione spot-on'],
  [/COLLAR/, 'Collare'], [/SPRAY/, 'Spray'], [/SHAMPOO/, 'Shampoo'], [/INIETT|FIAL|SIRING/, 'Soluzione iniettabile'],
  [/POMATA|UNGUENTO|CREMA|GEL\b/, 'Uso cutaneo'], [/COLLIRIO|OFTALM/, 'Collirio'], [/AURICOL/, 'Gocce auricolari'],
  [/PASTA/, 'Pasta orale'], [/POLVERE|BUSTIN|GRANUL/, 'Polvere/granulato'], [/SOSPENSIONE|SOLUZIONE|FLACONE|SCIROPPO|GOCCE/, 'Soluzione/sospensione']
];
const forma = d => (FORME.find(([re]) => re.test(d.toUpperCase())) || [, ''])[1];

// A = senza ricetta, R = con ricetta veterinaria, H = non vendibile al pubblico.
function codFornitura(s) {
  s = s.toLowerCase();
  if (s.startsWith('senza obbligo')) return 'A';
  if (s.includes('non vendibile')) return 'H';
  return s.includes('ricetta') ? 'R' : '';
}

function inCommercio(fine) {
  const m = String(fine).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return true;                       // "-" = nessuna data di fine
  return `${m[3]}-${m[2]}-${m[1]}` >= new Date().toISOString().slice(0, 10);
}

const testo = await leggiCsv();
const it = righe(testo.replace(/^﻿/, ''));
const head = it.next().value.map(h => h.trim().toLowerCase());
const col = n => { const i = head.indexOf(n); if (i < 0) throw new Error('Colonna mancante: ' + n); return i; };
const C = Object.fromEntries(['medicinale_veterinario', 'codice_aic', 'codice_gtin', 'descrizione_confezione', 'principio_attivo',
  'specie', 'atc_vet', 'modalita_prescrizione', 'data_fine_commercializzazione'].map(n => [n, col(n)]));

const testi = [], idxTesto = new Map();
const tid = s => { if (!idxTesto.has(s)) { idxTesto.set(s, testi.length); testi.push(s); } return idxTesto.get(s); };
const farmaci = new Map(), gtin = [];
let n = 0;
for (const r0 of it) {
  if (r0.length < head.length) continue;
  const r = r0.map(x => ripara(x.trim()));
  if (!inCommercio(r[C.data_fine_commercializzazione])) continue;
  const aic = r[C.codice_aic];
  if (!/^\d{9}$/.test(aic)) continue;
  const codF = parseInt(aic.slice(0, 6), 10), codC = parseInt(aic.slice(6), 10);
  const descr = r[C.descrizione_confezione].replace(/\s+/g, ' ');
  let f = farmaci.get(codF);
  if (!f) {
    f = [codF, r[C.medicinale_veterinario].replace(/\s+/g, ' '), principi(r[C.principio_attivo]), 0, tid(forma(descr)),
      3, codFornitura(r[C.modalita_prescrizione]), [], tid(specie(r[C.specie])), r[C.atc_vet].split('-')[0].trim().slice(0, 8)];
    farmaci.set(codF, f);
  }
  f[7].push(codC, tid(descr));
  const g = r[C.codice_gtin].replace(/\D/g, '');
  if (g.length >= 8 && g.length <= 14 && /[1-9]/.test(g)) gtin.push(g.padStart(14, '0'), aic);
  n++;
}
if (n < 5000) throw new Error(`Solo ${n} confezioni: il file del Ministero sembra incompleto, non aggiorno il catalogo.`);

const oggi = new Date().toISOString().slice(0, 10);
const out = { v: oggi, fonte: 'Ministero della Salute, open data "Farmaci veterinari" (IODL 2.0)', t: testi, f: [...farmaci.values()], g: gtin };
mkdirSync('catalogo', { recursive: true });
writeFileSync(OUT, JSON.stringify(out));
{ // versione letta dalle app per sapere se c'è un catalogo più nuovo
  const p = 'catalogo/versione.json';
  const ver = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
  ver.vet = oggi;
  writeFileSync(p, JSON.stringify(ver) + '\n');
}
console.log(`✓ ${OUT}: ${farmaci.size} farmaci, ${n} confezioni, ${gtin.length / 2} GTIN, ${(JSON.stringify(out).length / 1e6).toFixed(1)} MB`);
