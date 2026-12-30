// Catalogo dei farmaci autorizzati in Italia:
//  - uso umano: open data AIFA (CC BY 4.0), file catalogo/aifa.json  -> npm run catalogo
//  - uso veterinario: open data del Ministero della Salute (IODL 2.0), file catalogo/vet.json -> npm run catalogo:vet
// I file vengono scaricati solo la prima volta che servono e poi restano in memoria.
// Nelle app i file sono inclusi; una volta alla settimana l'app controlla sul sito se c'è un catalogo più
// nuovo (aggiornato ogni mese da GitHub) e lo salva sul telefono (IndexedDB): vedi aggiornaCatalogoRemoto.

let catalogo = null, caricamento = null;
let perAic = null;      // codice AIC -> [farmaco, codConfezione, descrizione]
let gruppi = null;      // farmaci con lo stesso nome e principio attivo (es. importazioni parallele) uniti
let perGtin = null;     // GTIN (14 cifre) -> codice AIC, solo veterinari (i farmaci umani non lo pubblicano)
let versioneVet = '';
let sospesi = new Set(); // AIC delle confezioni sospese da AIFA

const scaricaIncluso = nome => fetch(new URL('catalogo/' + nome, document.baseURI))
  .then(r => { if (!r.ok) throw new Error('Catalogo non disponibile'); return r.json(); });

// ---- Catalogo più recente salvato sul telefono (solo app) ----
export const SITO_CATALOGO = 'https://www.cerottino.it/catalogo/';
const nativo = () => !!globalThis.window?.Capacitor?.isNativePlatform?.();
function db() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('cerottino-catalogo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('file');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
async function idb(modo, fn) {
  const d = await db();
  try {
    return await new Promise((ok, ko) => {
      const tx = d.transaction('file', modo); const st = tx.objectStore('file');
      const r = fn(st); tx.oncomplete = () => ok(r?.result); tx.onerror = () => ko(tx.error);
    });
  } finally { d.close(); }
}
const leggiSalvato = nome => idb('readonly', st => st.get(nome)).catch(() => null);
const salva = (nome, valore) => idb('readwrite', st => st.put(valore, nome));

// Data più recente tra due "AAAA-MM-GG" (stringhe confrontabili).
export const piuNuovo = (a, b) => String(a || '') > String(b || '');

// Il file incluso nell'app, oppure la copia scaricata dal sito se è più recente.
async function scarica(nome) {
  if (!nativo()) return scaricaIncluso(nome);
  const salvato = await leggiSalvato(nome);
  if (salvato?.testo) {
    const inclusi = await scaricaIncluso('versione.json').catch(() => ({}));
    const chiave = nome.replace('.json', '');
    if (piuNuovo(salvato.v, inclusi[chiave])) {
      try { return JSON.parse(salvato.testo); } catch (e) { console.warn('Catalogo salvato illeggibile', e); }
    }
  }
  return scaricaIncluso(nome);
}

// Controlla sul sito se c'è un catalogo più nuovo di quello in uso e, se sì, lo scarica per il prossimo avvio
// (o lo usa subito se il catalogo non è ancora stato caricato). Al massimo una volta ogni 7 giorni.
export async function aggiornaCatalogoRemoto({ forza = false } = {}) {
  if (!nativo()) return false;     // sul sito ci pensa il service worker
  const CHIAVE = 'farm_catalogo_controllo';
  const ultimo = Number(localStorage.getItem(CHIAVE) || 0);
  if (!forza && Date.now() - ultimo < 7 * 86400000) return false;
  const remoto = await (await fetch(SITO_CATALOGO + 'versione.json', { cache: 'no-store' })).json();
  localStorage.setItem(CHIAVE, String(Date.now()));
  const inclusi = await scaricaIncluso('versione.json').catch(() => ({}));
  let nuovi = false;
  for (const chiave of ['aifa', 'vet']) {
    const salvato = await leggiSalvato(chiave + '.json');
    const attuale = piuNuovo(salvato?.v, inclusi[chiave]) ? salvato.v : inclusi[chiave];
    if (!piuNuovo(remoto[chiave], attuale)) continue;
    const r = await fetch(SITO_CATALOGO + chiave + '.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('Catalogo ' + chiave + ': HTTP ' + r.status);
    const testo = await r.text();
    const j = JSON.parse(testo);          // deve essere un catalogo valido prima di salvarlo
    if (!Array.isArray(j.f) || j.f.length < (chiave === 'aifa' ? 5000 : 500)) throw new Error('Catalogo ' + chiave + ' incompleto');
    await salva(chiave + '.json', { v: j.v, testo });
    nuovi = true;
  }
  return nuovi;
}

// Aggiunge i veterinari al catalogo umano: i loro testi vanno in coda alla tabella t, quindi gli indici si spostano.
function unisciVet(c, vet) {
  const off = c.t.length;
  c.t = c.t.concat(vet.t);
  for (const f of vet.f) {
    f[4] += off; f[8] += off;
    for (let i = 1; i < f[7].length; i += 2) f[7][i] += off;
    c.f.push(f);
  }
  perGtin = new Map();
  for (let i = 0; i < (vet.g || []).length; i += 2) perGtin.set(vet.g[i], vet.g[i + 1]);
  versioneVet = vet.v;
}

export function caricaCatalogo() {
  if (catalogo) return Promise.resolve(catalogo);
  if (!caricamento) {
    // Se manca il file dei veterinari il catalogo umano funziona lo stesso.
    caricamento = Promise.all([scarica('aifa.json'), scarica('vet.json').catch(() => null)])
      .then(([c, vet]) => { if (vet) unisciVet(c, vet); catalogo = c; sospesi = new Set(c.s || []); indicizza(); return c; })
      .catch(e => { caricamento = null; throw e; });
  }
  return caricamento;
}

export function versioneCatalogo() { return catalogo?.v || ''; }
export function versioneCatalogoVet() { return versioneVet; }

function normalizza(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function indicizza() {
  perAic = new Map();
  const perChiave = new Map();
  for (const f of catalogo.f) {
    const [codF, nome, pa, , , tipo, , conf] = f;
    for (let i = 0; i < conf.length; i += 2) {
      const aic = String(codF).padStart(6, '0') + String(conf[i]).padStart(3, '0');
      perAic.set(aic, [f, conf[i], catalogo.t[conf[i + 1]]]);
    }
    const chiave = nome + '|' + pa + (tipo === 3 ? '|vet' : '');
    let g = perChiave.get(chiave);
    if (!g) {
      g = { nome, pa, farmaci: [], tipo, specie: tipo === 3 ? catalogo.t[f[8]] : '', cerca: ' ' + normalizza(nome) + ' ', cercaPa: ' ' + normalizza(pa) + ' ' };
      perChiave.set(chiave, g);
    }
    g.farmaci.push(f);
    if (tipo !== 2) g.tipo = tipo;      // se esiste l'originale, vale quello
  }
  gruppi = [...perChiave.values()];
}

// Link ufficiale AIFA al foglietto illustrativo (PDF), uguale a quello degli open data.
// Per i veterinari il Ministero non pubblica un link diretto al foglietto.
export function linkFoglietto(f) {
  if (f[5] === 3) return '';
  return `https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/${f[3]}/farmaci/${f[0]}/stampati?ts=FI`;
}

function voce(f, codC, descr) {
  const aic = String(f[0]).padStart(6, '0') + String(codC).padStart(3, '0');
  return {
    aic, nome: f[1], principio: f[2], forma: catalogo.t[f[4]] || '', descrizione: descr,
    omeopatico: f[5] === 1, fornitura: f[6], foglietto: linkFoglietto(f), sospeso: sospesi.has(aic),
    veterinario: f[5] === 3, specie: f[5] === 3 ? catalogo.t[f[8]] : '', atc: f[5] === 3 ? f[9] : ''
  };
}

export function trovaAic(aic) {
  const x = perAic?.get(aic);
  return x ? voce(...x) : null;
}

// Stato di una confezione salvata rispetto al catalogo in uso:
// null = catalogo non ancora caricato o codice mancante, 'autorizzata', 'sospesa' oppure 'assente'
// (non più nell'elenco: revocata, ritirata o non più in commercio).
export function statoAic(aic) {
  if (!perAic || !/^\d{9}$/.test(String(aic || ''))) return null;
  if (!perAic.has(aic)) return 'assente';
  return sospesi.has(aic) ? 'sospesa' : 'autorizzata';
}

// Link al foglietto calcolato dal catalogo in uso (se l'azienda titolare cambia, il link salvato
// quando si è aggiunto il farmaco non funziona più). Se il catalogo non lo conosce, resta quello salvato.
export function fogliettoAttuale(salvato, aic) {
  const v = perAic && aic ? trovaAic(String(aic)) : null;
  return v?.foglietto || salvato || '';
}

// Confezione veterinaria dal GTIN del Data Matrix (quando il Ministero lo riporta).
export function trovaGtin(gtin) {
  const aic = perGtin?.get(String(gtin || '').padStart(14, '0'));
  return aic ? trovaAic(aic) : null;
}

// Ricerca per nome commerciale o principio attivo. Restituisce gruppi { nome, pa, id, veterinario, specie }.
// animale = true quando il profilo attivo è un animale: i veterinari vengono prima, altrimenti dopo.
export function cerca(testo, max = 40, animale = false) {
  if (!gruppi) return [];
  // I numeri ("tachipirina 1000") riguardano la confezione, non il nome: servono dopo, in confezioni().
  const parole = normalizza(testo).split(' ').filter(p => p && !/^\d+$/.test(p));
  if (!parole.length) return [];
  const risultati = [];
  for (let i = 0; i < gruppi.length; i++) {
    const g = gruppi[i];
    let punti = 0, ok = true;
    for (const p of parole) {
      if (g.cerca.includes(' ' + p)) punti += 10;
      else if (g.cerca.includes(p)) punti += 4;
      else if (g.cercaPa.includes(' ' + p)) punti += 3;
      else { ok = false; break; }
    }
    if (!ok) continue;
    if (g.cerca.startsWith(' ' + parole[0])) punti += 20;
    if (g.tipo === 1) punti -= 15;            // gli omeopatici dopo
    if (g.tipo === 2) punti -= 5;             // le importazioni parallele dopo
    if (g.tipo === 3) punti += animale ? 30 : -8;
    else if (animale) punti -= 30;
    risultati.push([punti - g.nome.length / 50, i]);
  }
  risultati.sort((a, b) => b[0] - a[0]);
  return risultati.slice(0, max).map(([, i]) => ({ id: i, nome: gruppi[i].nome, pa: gruppi[i].pa, omeopatico: gruppi[i].tipo === 1,
    veterinario: gruppi[i].tipo === 3, specie: gruppi[i].specie,
    // Serve la ricetta (fornitura R o H) per almeno una delle sue confezioni: nella lista per la farmacia.
    ricetta: gruppi[i].farmaci.some(f => /^[RH]/.test(f[6] || '')) }));
}

// Le confezioni di un gruppo, senza doppioni (le importazioni parallele ripetono le stesse descrizioni).
// Se la ricerca conteneva numeri (es. "1000") le confezioni che li contengono vengono prima.
export function confezioni(idGruppo, testo = '') {
  const g = gruppi?.[idGruppo];
  if (!g) return [];
  const viste = new Map();
  const farmaci = g.farmaci.slice().sort((a, b) => (a[5] === 2) - (b[5] === 2));
  for (const f of farmaci) {
    const conf = f[7];
    for (let i = 0; i < conf.length; i += 2) {
      const d = catalogo.t[conf[i + 1]];
      if (!viste.has(d)) viste.set(d, voce(f, conf[i], d));
    }
  }
  const numeri = normalizza(testo).split(' ').filter(p => /^\d+$/.test(p));
  const lista = [...viste.values()];
  if (!numeri.length) return lista;
  const ha = v => numeri.every(n => new RegExp('(^|[^\\d.,])' + n + '(?![\\d])').test(v.descrizione));
  return lista.filter(ha).concat(lista.filter(v => !ha(v)));
}

// ---- Dalla scheda AIFA ai campi del modulo ----

function titolo(s) {
  return String(s || '').toLowerCase().replace(/(^|[\s\-(/*])([a-zà-ù])/g, (m, a, b) => a + b.toUpperCase());
}

// "TACHIPIRINA" + "500 MG COMPRESSE" -> "Tachipirina 500 mg"
export function nomeBreve(v) {
  const dose = (v.descrizione.match(/\d+(?:[.,]\d+)?\s*(?:MG|G|MCG|µG|UI|U\.I\.|ML|%)(?:\s*\/\s*\d*(?:[.,]\d+)?\s*(?:ML|G|DOSE|ORE|H))?/i) || [''])[0];
  const n = titolo(v.nome.replace(/^[A-Z]+\*/, ''));
  const d = dose.toLowerCase().replace('.', ',').replace(/\s*\/\s*/, '/').replace(/(\d)([a-zµ%])/, '$1 $2');
  return (dose ? `${n} ${d}` : n).slice(0, 200);
}

const UNITA = [
  [/COMPRESS|CPR\b/, 'compresse'], [/CAPSUL|CPS\b|PERLE/, 'capsule'], [/BUSTIN/, 'bustine'],
  [/FIAL/, 'fiale'], [/CEROTT/, 'cerotti'], [/EROGAZ|SPRUZZ|PUFF/, 'erogazioni'], [/SUPPOST|OVUL|FLACONCIN|CONTENITOR|PASTIGL|CARAMELL/, 'pezzi']
];

// Quantità e unità dalla descrizione della confezione, es. "20 COMPRESSE" o "FLACONE DA 5 ML".
export function quantitaDa(v) {
  const d = v.descrizione.toUpperCase();
  for (const [re, unita] of UNITA) {
    const m = [...d.matchAll(new RegExp('(\\d+)\\s*(?:' + re.source + ')', 'g'))].pop();
    if (m) return { quantita: parseInt(m[1], 10), unita };
  }
  const ml = [...d.matchAll(/(\d+(?:[.,]\d+)?)\s*ML\b/g)].pop();
  if (ml && !/\/\s*ML/.test(d.slice(ml.index, ml.index + ml[0].length + 3))) return { quantita: parseFloat(ml[1].replace(',', '.')), unita: 'ml' };
  return { quantita: null, unita: '' };
}

// "500 MG COMPRESSE-10 COMPRESSE" -> "500 mg compresse - 10 compresse"
export function descrizioneLeggibile(v) {
  const d = String(v.descrizione || '').replace(/^[^A-Za-z0-9]+/, '').replace(/\s+/g, ' ').replace(/\s*[->]+\s*/g, ' – ').replace(/[,\s]+$/, '');
  const l = d.toLowerCase().replace(/(\d)\.(\d)/g, '$1,$2');
  return l.charAt(0).toUpperCase() + l.slice(1);
}

// Categoria dal codice ATC veterinario (es. QP54AB01 = antiparassitario).
const ATC_VET = [[/^QP5/, 'Antiparassitario'], [/^QI/, 'Vaccino'], [/^QJ01/, 'Antibiotico'], [/^QM01/, 'Antinfiammatorio'],
  [/^QN02/, 'Analgesico'], [/^QR06/, 'Antiistaminico'], [/^QA/, 'Gastrointestinale']];

// Il catalogo AIFA dei farmaci per uso umano non ha il codice ATC: la categoria la deduciamo
// dal principio attivo, per i più comuni. Se non lo riconosciamo resta "Altro" (si cambia a mano).
const CATEGORIE_PRINCIPIO = [
  [/VACCIN/, 'Vaccino'],
  [/PARACETAMOLO|ACETILSALICILICO|METAMIZOLO|TRAMADOLO|CODEINA|TAPENTADOLO|ALMOTRIPTAN|SUMATRIPTAN|RIZATRIPTAN|ZOLMITRIPTAN|ELETRIPTAN|FROVATRIPTAN/, 'Analgesico'],
  [/IBUPROFENE|KETOPROFENE|DEXKETOPROFENE|DICLOFENAC|NAPROSSENE|NIMESULIDE|ETORICOXIB|CELECOXIB|PIROXICAM|MELOXICAM|INDOMETACINA|FLURBIPROFENE|ACECLOFENAC|BETAMETASONE|PREDNISONE|PREDNISOLONE|METILPREDNISOLONE|DESAMETASONE|DEFLAZACORT/, 'Antinfiammatorio'],
  [/AMOXICILLINA|AMPICILLINA|AZITROMICINA|CLARITROMICINA|ERITROMICINA|CIPROFLOXACINA|LEVOFLOXACINA|MOXIFLOXACINA|PRULIFLOXACINA|CEF[A-Z]*|FOSFOMICINA|NITROFURANTOINA|DOXICICLINA|MINOCICLINA|SULFAMETOSSAZOLO|CLINDAMICINA|RIFAXIMINA|METRONIDAZOLO|LINCOMICINA/, 'Antibiotico'],
  [/CETIRIZINA|LEVOCETIRIZINA|LORATADINA|DESLORATADINA|FEXOFENADINA|BILASTINA|EBASTINA|RUPATADINA|CLORFENAMINA|IDROXIZINA|OXATOMIDE|DIFENIDRAMINA/, 'Antiistaminico'],
  [/OMEPRAZOLO|PANTOPRAZOLO|LANSOPRAZOLO|RABEPRAZOLO|ESOMEPRAZOLO|RANITIDINA|FAMOTIDINA|ALGINATO|MAGALDRATO|IDROSSIDO DI ALLUMINIO|LOPERAMIDE|DOMPERIDONE|METOCLOPRAMIDE|SIMETICONE|DIMETICONE|LATTULOSIO|MACROGOL|BISACODILE|SENNOSIDI|MESALAZINA|TRIMEBUTINA|OTILONIO|BUTILSCOPOLAMMONIO|ONDANSETRON|DIOSMECTITE/, 'Gastrointestinale'],
  [/COLECALCIFEROLO|CALCIFEDIOLO|ERGOCALCIFEROLO|VITAMINA|ACIDO ASCORBICO|ACIDO FOLICO|CIANOCOBALAMINA|IDROSSOCOBALAMINA|TIAMINA|PIRIDOSSINA|RIBOFLAVINA|FERROSO|FERRICO|FERRO |MAGNESIO|POTASSIO|CALCIO CARBONATO|RETINOLO|TOCOFEROLO/, 'Vitamina/Integratore'],
];
export function categoriaDa(v) {
  if (v.atc) { const c = ATC_VET.find(([re]) => re.test(v.atc)); if (c) return c[1]; }
  const t = (v.forma + ' ' + v.descrizione).toUpperCase();
  if (/COLLIRIO|OFTALM|NASAL|AURICOLAR/.test(t)) return 'Collirio/Nasale';
  if (/CEROTT/.test(t) && !/TRANSDERM/.test(t)) return 'Cerotti/Bende';
  const pa = String(v.principio || '').toUpperCase();
  if (pa) { const c = CATEGORIE_PRINCIPIO.find(([re]) => re.test(pa)); if (c) return c[1]; }
  return '';
}
