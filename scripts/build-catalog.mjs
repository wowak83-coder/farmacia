// Rigenera catalogo/aifa.json dagli open data AIFA (licenza CC BY 4.0).
// Uso: npm run catalogo            (scarica il file da AIFA)
//      node scripts/build-catalog.mjs percorso/confezioni_fornitura.csv   (usa un file già scaricato)
//
// Formato compatto letto da catalogo.js:
//   t: tabella di testi ripetuti (descrizioni delle confezioni e forme farmaceutiche)
//   f: un elemento per farmaco: [codFarmaco, nome, principiAttivi, codiceDitta, iForma, tipo (0/1 omeopatico/2 import), fornitura,
//                                [codConfezione, iDescrizione, codConfezione, iDescrizione, ...]]
//   s: codici AIC delle confezioni che AIFA indica come "Sospesa" (le revocate non sono più nel file)
//   codice AIC = codFarmaco (6 cifre) + codConfezione (3 cifre)
// Scrive anche catalogo/versione.json, che le app leggono per sapere se c'è un catalogo più nuovo.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const URL_AIFA = 'https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv';
const OUT = 'catalogo/aifa.json';

async function leggiCsv() {
  const file = process.argv[2];
  if (file) return readFileSync(file, 'utf8');
  const res = await fetch(URL_AIFA);
  if (!res.ok) throw new Error(`AIFA ha risposto ${res.status}`);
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

// 0 = normale, 1 = omeopatico, 2 = importazione parallela (stesso farmaco importato da un altro Paese UE).
const tipoProc = t => t === 'Omeopatico' ? 1 : t === 'Importazione Parallela' ? 2 : 0;

// Fornitura: A = da banco/senza ricetta, R = con ricetta, H = uso ospedaliero/limitativa.
function codFornitura(s) {
  s = s.toLowerCase();
  if (s.startsWith('medicinali non soggetti')) return 'A';
  if (s.includes('limitativa')) return 'H';
  if (s.startsWith('medicinali soggetti')) return 'R';
  return '';
}

const testo = await leggiCsv();
const it = righe(testo);
const head = it.next().value.map(h => h.trim().toUpperCase());
const col = n => { const i = head.indexOf(n); if (i < 0) throw new Error('Colonna mancante: ' + n); return i; };
const C = Object.fromEntries(['CODICE_AIC', 'COD_FARMACO', 'COD_CONFEZIONE', 'DENOMINAZIONE', 'DESCRIZIONE',
  'CODICE_DITTA', 'STATO_AMMINISTRATIVO', 'TIPO_PROCEDURA', 'FORMA', 'PA_ASSOCIATI', 'FORNITURA', 'LINK_FI'].map(n => [n, col(n)]));

const testi = [], idxTesto = new Map();
const tid = s => { if (!idxTesto.has(s)) { idxTesto.set(s, testi.length); testi.push(s); } return idxTesto.get(s); };
const farmaci = new Map();
let n = 0, linkDiversi = 0;
const sospesi = [];
for (const r of it) {
  if (r.length < head.length) continue;
  const stato = r[C.STATO_AMMINISTRATIVO];
  if (stato !== 'Autorizzata' && stato !== 'Sospesa') continue;
  const aic = r[C.CODICE_AIC].trim();
  if (!/^\d{9}$/.test(aic)) continue;
  if (stato === 'Sospesa') sospesi.push(aic);
  const codF = parseInt(aic.slice(0, 6), 10), codC = parseInt(aic.slice(6), 10);
  const ditta = parseInt(r[C.CODICE_DITTA], 10) || 0;
  // Il link al foglietto si ricostruisce da ditta + farmaco: controlliamo che AIFA usi ancora questo schema.
  const atteso = `https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/${ditta}/farmaci/${codF}/stampati?ts=FI`;
  if (r[C.LINK_FI] && r[C.LINK_FI].trim() !== atteso) linkDiversi++;
  let f = farmaci.get(codF);
  if (!f) {
    const pa = r[C.PA_ASSOCIATI].trim();
    f = [codF, r[C.DENOMINAZIONE].trim(), pa === 'N.D.' ? '' : pa, ditta, tid(r[C.FORMA].trim()),
      tipoProc(r[C.TIPO_PROCEDURA]), codFornitura(r[C.FORNITURA]), []];
    farmaci.set(codF, f);
  }
  f[7].push(codC, tid(r[C.DESCRIZIONE].trim()));
  n++;
}
if (n < 50000) throw new Error(`Solo ${n} confezioni: il file AIFA sembra incompleto, non aggiorno il catalogo.`);
if (linkDiversi > n / 100) throw new Error(`${linkDiversi} link al foglietto non seguono lo schema atteso: aggiornare catalogo.js.`);

const oggi = new Date().toISOString().slice(0, 10);
// Controllo di sicurezza per l'aggiornamento automatico: se il nuovo file ha molte meno confezioni
// del catalogo attuale, probabilmente AIFA ha pubblicato un file parziale e non lo usiamo.
if (existsSync(OUT)) {
  const prima = JSON.parse(readFileSync(OUT, 'utf8'));
  const nPrima = prima.f.reduce((a, f) => a + f[7].length / 2, 0);
  if (n < nPrima * 0.9) throw new Error(`Confezioni scese da ${nPrima} a ${n}: non aggiorno il catalogo.`);
}
const out = { v: oggi, fonte: 'AIFA – Agenzia Italiana del Farmaco, open data (CC BY 4.0)', t: testi, f: [...farmaci.values()], s: sospesi };
mkdirSync('catalogo', { recursive: true });
writeFileSync(OUT, JSON.stringify(out));
scriviVersione('aifa', oggi);
console.log(`✓ ${OUT}: ${farmaci.size} farmaci, ${n} confezioni (${sospesi.length} sospese), ${(JSON.stringify(out).length / 1e6).toFixed(1)} MB`);

function scriviVersione(chiave, v) {
  const p = 'catalogo/versione.json';
  const ver = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
  ver[chiave] = v;
  writeFileSync(p, JSON.stringify(ver) + '\n');
}
