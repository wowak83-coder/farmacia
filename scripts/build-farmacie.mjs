// Rigenera farmacie/ dagli open data del Ministero della Salute, dataset "Farmacie"
// (licenza IODL 2.0): https://www.dati.salute.gov.it/it/dataset/farmacie/
// Uso: npm run farmacie                                   (trova e scarica il file più recente)
//      node scripts/build-farmacie.mjs percorso/FRM_FARMA_....csv   (usa un file già scaricato)
//
// Il Ministero pubblica indirizzo e posizione di ogni farmacia, ma non telefono, email o orari.
// Teniamo solo le farmacie ancora aperte (data_fine_validita = "-") e scriviamo:
//   farmacie/indice.json  { v, p: [[sigla, nome, regione, minLat, minLon, maxLat, maxLon, n]], c: [[comune, sigla]], k: {cap: [sigle]} }
//   farmacie/XX.json      [[id, nome, indirizzo, cap, comune, frazione, lat, lon, tipo, approssimata?], ...]  (una per provincia)
// tipo: 0 farmacia, 1 dispensario, 2 dispensario stagionale, 3 succursale. lat/lon 0 = posizione non nota.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { segnaApprossimate } from '../farmacie.js';

const PAGINA = 'https://www.dati.salute.gov.it/it/dataset/farmacie/';
const OUT = 'farmacie';

async function leggiCsv() {
  const file = process.argv[2];
  if (file) return readFileSync(file, 'utf8');
  const html = await (await fetch(PAGINA)).text();
  const m = html.match(/\/sites\/default\/files\/opendata\/FRM_FARMA_[\w]+\.csv/);
  if (!m) throw new Error('Non trovo il link al CSV nella pagina del dataset');
  const res = await fetch(new URL(m[0], PAGINA));
  if (!res.ok) throw new Error(`Il Ministero ha risposto ${res.status}`);
  return await res.text();
}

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
  const r = Buffer.from(s, 'latin1').toString('utf8');
  return r.includes('�') ? s : r;
}
const entita = s => s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"');
// Nei dati del Ministero apostrofi, accenti e trattini a volte arrivano come "¿" (BUG-50):
// "Dell¿Arte" → "Dell'Arte", "CIRIE¿ ROMA" → "CIRIE' ROMA", "Prospero ¿ Ing." → "Prospero - Ing.".
const senzaPuntiDomanda = s => s.replace(/(\p{L})¿/gu, "$1'").replace(/\s¿\s/g, ' - ').replace(/¿/g, '').replace(/\s+/g, ' ').trim();
const pulisci = s => { s = senzaPuntiDomanda(entita(ripara(String(s || '').trim()))).replace(/\s+/g, ' '); return s === '-' ? '' : s; };
const coord = s => { const n = parseFloat(String(s).replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 1e5) / 1e5 : 0; };
const TIPI = { 'dispensario': 1, 'dispensario stagionale': 2, 'succursale': 3 };

const testo = await leggiCsv();
const it = righe(testo);
const testa = it.next().value.map(h => h.trim().toLowerCase());
const col = n => { const i = testa.indexOf(n); if (i < 0) throw new Error('Manca la colonna ' + n); return i; };
const C = Object.fromEntries(['cod_farmacia', 'indirizzo', 'descrizione_farmacia', 'cap', 'comune', 'frazione', 'sigla_provincia',
  'provincia', 'regione', 'data_fine_validita', 'descrizione_tipologia', 'latitudine', 'longitudine'].map(n => [n, col(n)]));

const perProv = new Map();   // sigla -> { nome, regione, righe }
const comuni = new Map();    // "COMUNE|SIGLA"
const cap = {};
let n = 0;
for (const r of it) {
  if (pulisci(r[C.data_fine_validita])) continue;          // chiusa o trasferita
  const sigla = pulisci(r[C.sigla_provincia]).toUpperCase();
  if (!/^[A-Z]{2}$/.test(sigla)) continue;
  let lat = coord(r[C.latitudine]), lon = coord(r[C.longitudine]);
  if (lat < 35 || lat > 48 || lon < 6 || lon > 19) { lat = 0; lon = 0; }   // fuori dall'Italia: posizione sbagliata
  const comune = pulisci(r[C.comune]), c = pulisci(r[C.cap]);
  const riga = [Number(r[C.cod_farmacia]) || 0, pulisci(r[C.descrizione_farmacia]), pulisci(r[C.indirizzo]), c, comune,
    pulisci(r[C.frazione]), lat, lon, TIPI[pulisci(r[C.descrizione_tipologia]).toLowerCase()] || 0];
  if (!perProv.has(sigla)) perProv.set(sigla, { nome: pulisci(r[C.provincia]), regione: pulisci(r[C.regione]), righe: [] });
  perProv.get(sigla).righe.push(riga);
  comuni.set(comune + '|' + sigla, [comune, sigla]);
  if (/^\d{5}$/.test(c)) { cap[c] ??= []; if (!cap[c].includes(sigla)) cap[c].push(sigla); }
  n++;
}
if (n < 15000) throw new Error(`Solo ${n} farmacie aperte: il file sembra incompleto`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const prov = [];
for (const [sigla, p] of [...perProv].sort()) {
  segnaApprossimate(p.righe);
  p.righe.sort((a, b) => a[4].localeCompare(b[4]) || a[2].localeCompare(b[2]));
  // Riquadro della provincia, senza le posizioni sbagliate (oltre 120 km dalla mediana).
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const tutte = p.righe.filter(r => r[6]);
  const mLat = med(tutte.map(r => r[6])), mLon = med(tutte.map(r => r[7]));
  const pos = tutte.filter(r => Math.abs(r[6] - mLat) < 1.1 && Math.abs(r[7] - mLon) < 1.5);
  const lats = pos.map(r => r[6]), lons = pos.map(r => r[7]);
  prov.push([sigla, p.nome, p.regione, ...(pos.length ? [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)] : [0, 0, 0, 0]), p.righe.length]);
  writeFileSync(`${OUT}/${sigla}.json`, JSON.stringify(p.righe));
}
const versione = (process.argv[2] || '').match(/(\d{8})/)?.[1] || new Date().toISOString().slice(0, 10).replace(/-/g, '');
writeFileSync(`${OUT}/indice.json`, JSON.stringify({ v: versione, p: prov, c: [...comuni.values()].sort((a, b) => a[0].localeCompare(b[0])), k: cap }));
console.log(`${n} farmacie in ${prov.length} province, ${comuni.size} comuni → ${OUT}/`);
