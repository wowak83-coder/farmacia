// Farmacie vicine: logica pura sui file di farmacie/ (generati da scripts/build-farmacie.mjs dagli open data
// del Ministero della Salute, licenza IODL 2.0). Testata in test/farmacie.test.mjs.
// La posizione dell'utente si usa solo sul telefono per calcolare le distanze: non si salva e non si invia.

// Riga di una provincia: [id, nome, indirizzo, cap, comune, frazione, lat, lon, tipo]
export const TIPI = ['Farmacia', 'Dispensario farmaceutico', 'Dispensario stagionale', 'Farmacia succursale', 'Parafarmacia'];
// Le parafarmacie (tipo 4) vendono farmaci senza ricetta, anche veterinari, ma non quelli con ricetta.
export const isParafarmacia = f => f?.tipo === 4;
export const filtraTipo = (lista, conParafarmacie) => conParafarmacie ? lista : lista.filter(f => !isParafarmacia(f));

export function daRiga(r, sigla = '') {
  return { codice: r[0], nomeRaw: r[1], indirizzo: r[2], cap: r[3], comune: r[4], frazione: r[5],
    lat: r[6] || 0, lon: r[7] || 0, tipo: r[8] || 0, approssimata: r[9] === 1, sigla };
}

// Il Ministero dà a molte farmacie la stessa posizione (spesso il centro del comune): se due o più
// farmacie con indirizzi diversi hanno identiche coordinate, la posizione non è affidabile e la
// segniamo come approssimativa (10° campo = 1): l'app non mostra la distanza e le mette dopo le altre.
export function segnaApprossimate(righe) {
  const gruppi = new Map();
  for (const r of righe) {
    if (!r[6]) continue;
    const k = r[6] + ',' + r[7];
    if (!gruppi.has(k)) gruppi.set(k, new Set());
    gruppi.get(k).add(String(r[2]).toLowerCase().replace(/[^a-z0-9]/g, ''));
  }
  // Altre posizioni sbagliate non sono condivise ma sono lontane dalle farmacie con lo stesso CAP
  // (es. una farmacia della periferia ovest di Milano messa in centro). Per ogni CAP con almeno
  // 3 farmacie prendiamo il punto mediano e la distanza tipica: chi è oltre max(2 km, 3 volte
  // la distanza tipica) è approssimativa.
  const mediana = a => { const v = [...a].sort((x, y) => x - y); return v[v.length >> 1]; };
  const perCap = new Map();
  const condivisa = r => gruppi.get(r[6] + ',' + r[7]).size >= 2;
  for (const r of righe) if (r[6] && !condivisa(r) && /^\d{5}$/.test(r[3])) { if (!perCap.has(r[3])) perCap.set(r[3], []); perCap.get(r[3]).push(r); }
  const lontane = new Set();
  for (const g of perCap.values()) {
    if (g.length < 3) continue;
    const cLat = mediana(g.map(r => r[6])), cLon = mediana(g.map(r => r[7]));
    const d = g.map(r => distanzaKm(cLat, cLon, r[6], r[7]));
    const soglia = Math.max(2, 3 * mediana(d));
    g.forEach((r, i) => { if (d[i] > soglia) lontane.add(r); });
  }
  let n = 0;
  for (const r of righe) {
    r.length = 9;
    if (r[6] && (gruppi.get(r[6] + ',' + r[7]).size >= 2 || lontane.has(r))) { r[9] = 1; n++; }
  }
  return n;
}


// Distanza in km tra due punti (formula dell'emisenoverso).
export function distanzaKm(lat1, lon1, lat2, lon2) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
export function testoDistanza(km) {
  if (km == null || !Number.isFinite(km)) return '';
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} m`;
  return `${String(Math.round(km * 10) / 10).replace('.', ',')} km`;
}

// Province da caricare per una posizione: quelle il cui riquadro, allargato di `margineKm`, contiene il punto.
// indice.p: [[sigla, nome, regione, minLat, minLon, maxLat, maxLon, n]]
export function provinceVicine(indice, lat, lon, margineKm = 15) {
  const dLat = margineKm / 111, dLon = margineKm / (111 * Math.cos(lat * Math.PI / 180));
  return (indice?.p || []).filter(p => p[3] && lat >= p[3] - dLat && lat <= p[5] + dLat && lon >= p[4] - dLon && lon <= p[6] + dLon).map(p => p[0]);
}

// Le più vicine, con la distanza, entro maxKm. Le farmacie senza posizione restano fuori.
// Quelle con posizione approssimativa vengono dopo le altre (e solo se ne mancano) e senza distanza:
// la loro distanza vera può essere molto diversa.
export function piuVicine(farmacie, lat, lon, quante = 20, maxKm = 30) {
  const conKm = farmacie.filter(f => f.lat && f.lon)
    .map(f => ({ ...f, km: distanzaKm(lat, lon, f.lat, f.lon) }))
    .filter(f => f.km <= maxKm)
    .sort((a, b) => a.km - b.km);
  const precise = conKm.filter(f => !f.approssimata);
  const altre = conKm.filter(f => f.approssimata).map(f => ({ ...f, km: null }));
  return [...precise, ...altre].slice(0, quante);
}

export function normalizza(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
// "SAN GIOVANNI IN PERSICETO" -> "San Giovanni in Persiceto"
const MINUSCOLE = new Set(['di', 'del', 'della', 'dei', 'delle', 'degli', 'dello', 'da', 'in', 'e', 'al', 'alla', 'sul', 'sulla', 'a', 'de', 'la', 'le', 'lo', 'il', 'con', 'per', 'snc', 'sas', 'srl', 'spa', 'dott', 'dr', 'dott.ssa', 'dr.ssa']);
const MAIUSCOLE = new Set(['snc', 'sas', 'srl', 'spa', 'srls', 'sncf', 'ss']);
export function titolo(s) {
  return String(s || '').toLowerCase().replace(/[\p{L}\p{N}.']+/gu, (w, i) => {
    const pulita = w.replace(/\./g, '');
    if (MAIUSCOLE.has(pulita)) return w.toUpperCase();
    if (i > 0 && MINUSCOLE.has(w)) return w;
    return w.replace(/^(\p{L})|(['’])(\p{L})/gu, (m, a, ap, b) => a ? a.toUpperCase() : ap + b.toUpperCase());
  });
}
// Nome da mostrare: il Ministero a volte riporta la ragione sociale ("FARMACIA X S.N.C. DEI DOTT.RI ...")
// o solo il nome del titolare ("ROSSI MARIO"). Togliamo la forma societaria e aggiungiamo "Farmacia" se manca.
export function nomeFarmacia(f) {
  let n = String(f?.nomeRaw ?? f?.nome ?? '').trim();
  n = n.replace(/\s*(,|-)?\s*\b(s\.?\s?n\.?\s?c\.?|s\.?\s?a\.?\s?s\.?|s\.?\s?r\.?\s?l\.?\s?s?\.?|s\.?\s?p\.?\s?a\.?)([\s&,].*)?$/i, '').trim();
  n = n.replace(/\s*&\s*c\.?$/i, '');
  n = n.replace(/[\s,.-]+$/, '').replace(/(\s+(e|&|di|del|dei|della))+$/i, '');
  if (!n) n = String(f?.nomeRaw || '').trim();
  const t = titolo(n);
  if (/farmac|dispensari|parafarm/i.test(t)) return t;
  return `${f?.tipo === 4 ? 'Parafarmacia' : f?.tipo === 1 || f?.tipo === 2 ? 'Dispensario' : 'Farmacia'} ${t}`;
}
export function indirizzoCompleto(f) {
  const luogo = [f.cap, titolo(f.comune)].filter(Boolean).join(' ') + (f.sigla ? ` (${f.sigla})` : '');
  const fraz = f.frazione && normalizza(f.frazione) !== normalizza(f.comune) ? `, ${titolo(f.frazione)}` : '';
  return [String(f.indirizzo || '').trim() + fraz, luogo.trim()].filter(Boolean).join(', ');
}

// Ricerca nel nome del comune o nel CAP. indice.c: [[comune, sigla]], indice.k: { cap: [sigle] }
// Restituisce i comuni che corrispondono: [{ comune, sigla }], prima quelli che iniziano con il testo.
export function cercaComuni(indice, testo, quanti = 8) {
  const q = normalizza(testo);
  if (q.length < 2) return [];
  if (/^\d{5}$/.test(q)) return (indice?.k?.[q] || []).map(sigla => ({ cap: q, sigla }));
  const inizio = [], dentro = [];
  for (const [comune, sigla] of indice?.c || []) {
    const n = normalizza(comune);
    if (n.startsWith(q)) inizio.push({ comune, sigla });
    else if (n.includes(' ' + q)) dentro.push({ comune, sigla });
    if (inizio.length >= quanti) break;
  }
  return [...inizio, ...dentro].slice(0, quanti);
}
// Farmacie di un comune (o di un CAP) dentro i dati di una provincia.
export function nelComune(farmacie, scelta) {
  if (scelta?.cap) return farmacie.filter(f => f.cap === scelta.cap);
  const c = normalizza(scelta?.comune);
  return farmacie.filter(f => normalizza(f.comune) === c);
}
// Filtra per nome o indirizzo dentro un elenco già caricato.
// Ricerca per nome (anche con indirizzo o comune: "centrale milano", "comunale 3 via roma").
// Tutte le parole devono comparire; prima quelle in cui il nome contiene la ricerca intera.
// Con `pos` le altre si ordinano per distanza (posizione approssimativa = in fondo).
export function cercaPerNome(farmacie, testo, { quante = 20, pos = null } = {}) {
  const q = normalizza(testo);
  const parole = q.split(' ').filter(Boolean);
  if (!parole.length) return [];
  const trovate = [];
  for (const f of farmacie) {
    const nome = normalizza(`${f.nomeRaw} ${nomeFarmacia(f)}`);
    const tutto = `${nome} ${normalizza(`${f.indirizzo} ${f.frazione} ${f.comune}`)}`;
    if (!parole.every(p => tutto.includes(p))) continue;
    const km = pos && f.lat && f.lon && !f.approssimata ? distanzaKm(pos.lat, pos.lon, f.lat, f.lon) : null;
    trovate.push({ ...f, km, _p: nome.includes(q) ? 0 : 1 });
  }
  trovate.sort((a, b) => a._p - b._p || (a.km ?? 1e9) - (b.km ?? 1e9) || nomeFarmacia(a).localeCompare(nomeFarmacia(b)));
  return trovate.slice(0, quante).map(({ _p, ...f }) => f);
}

export function filtra(farmacie, testo) {
  const parole = normalizza(testo).split(' ').filter(Boolean);
  if (!parole.length) return farmacie;
  return farmacie.filter(f => { const h = normalizza(`${f.nomeRaw} ${f.indirizzo} ${f.frazione}`); return parole.every(p => h.includes(p)); });
}

// Link per le indicazioni stradali: Apple Mappe su iPhone, Google Maps altrove.
export function linkIndicazioni(f, ios = false) {
  // Con una posizione approssimativa è meglio far cercare l'indirizzo alle mappe.
  const dove = f.lat && f.lon && !f.approssimata ? `${f.lat},${f.lon}` : indirizzoCompleto(f);
  if (ios) return `https://maps.apple.com/?daddr=${encodeURIComponent(dove)}&q=${encodeURIComponent(nomeFarmacia(f))}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dove)}`;
}
// Il Ministero non pubblica i numeri: una ricerca web con nome e indirizzo li trova quasi sempre.
export function linkCercaTelefono(f) {
  return `https://www.google.com/search?q=${encodeURIComponent(`${nomeFarmacia(f)} ${f.indirizzo} ${titolo(f.comune)} telefono`)}`;
}
// Farmacie di turno: i turni li decidono le ASL e gli Ordini provinciali, non esiste un elenco nazionale aperto.
export const LINK_TURNI = 'https://www.federfarma.it/farmaci-e-farmacie/cerca-una-farmacia.aspx';
export function linkCercaTurno(comune) {
  return `https://www.google.com/search?q=${encodeURIComponent(`farmacie di turno ${titolo(comune || '')}`.trim())}`;
}
// Maps è un aiuto per trovare gli orari, non un elenco ufficiale dei turni.
// Non si inviano coordinate o dati del profilo: contesto soltanto del comune scelto.
export function linkMapsFarmacieAperte(comune = '', sigla = '') {
  const zona = String(comune || '').trim();
  const query = zona ? `farmacie aperte ora ${titolo(zona)}${sigla ? ' ' + sigla : ''}` : 'farmacie aperte ora vicino a me';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
// F-23: dove cercare i turni per una zona. Sempre la ricerca Google sul comune; in Lombardia anche
// il sito regionale delle farmacie aperte. Solo link: non leggiamo i siti dall'app.
export const SITO_LOMBARDIA = 'https://www.farmacia-aperta.eu/';
export function regioneDi(indice, sigla) {
  return (indice?.p || []).find(p => p[0] === sigla)?.[2] || '';
}
export function doveCercareTurni({ comune = '', sigla = '', regione = '' } = {}) {
  const out = [{ id: 'google', nome: `Cerca su Google${comune ? ' a ' + titolo(comune) : ''}`, url: `https://www.google.com/search?q=${encodeURIComponent(`farmacie di turno ${titolo(comune)}${comune && sigla ? ' ' + sigla : ''}`.trim())}` }];
  if (normalizza(regione) === 'lombardia') out.unshift({ id: 'lombardia', nome: 'Farmacia aperta (Lombardia)', url: SITO_LOMBARDIA });
  return out;
}
// Per "La mia farmacia": i campi da salvare nel profilo.
export function comeContatto(f) {
  return { nome: nomeFarmacia(f), indirizzo: indirizzoCompleto(f), codice: f.codice || undefined, lat: f.lat || undefined, lon: f.lon || undefined };
}

// ---- Farmacie partner (F-25) ----
// Farmacie che aiutano Cerottino (oggi: distribuiscono i volantini). L'elenco è in partner-farmacie.json
// ({ partner: [{ codice }] }, codice = id del Ministero). Sono mostrate in un riquadro "Farmacie partner"
// sopra l'elenco, solo se vicine, sempre con l'etichetta: l'elenco sotto resta in ordine di distanza e le
// contiene ancora al loro posto. Mai nelle farmacie di turno.
export const PARTNER_MAX_KM = 5;
export const PARTNER_QUANTE = 2;
export function codiciPartner(dati) {
  const l = Array.isArray(dati?.partner) ? dati.partner : [];
  return new Set(l.map(p => Number(p?.codice)).filter(n => Number.isInteger(n) && n > 0));
}
// lista: le farmacie già mostrate (con km se sappiamo dove sei). senzaDistanza: elenco di un comune o CAP
// scelto, dove una partner senza distanza è comunque in zona.
export function partnerVicine(lista, codici, { senzaDistanza = false, maxKm = PARTNER_MAX_KM, quante = PARTNER_QUANTE } = {}) {
  if (!codici?.size || !lista?.length) return [];
  return lista
    .filter(f => codici.has(f.codice) && (f.km != null ? f.km <= maxKm : senzaDistanza))
    .sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9))
    .slice(0, quante);
}

