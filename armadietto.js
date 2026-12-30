// ---- Armadietto di casa (F-32) ----
// Un solo armadietto per l'account (users/{uid}/armadietto/{medId}); terapie, dosi, agenda e documenti
// restano per profilo. Un farmaco è "di" un profilo solo perché è in una sua terapia: nessuna etichetta a mano.
// Qui c'è solo la logica pura (niente Firestore), così si prova con i test:
//   - sezioneDi: in quale sezione dell'armadietto va un farmaco;
//   - trovaDoppioni / pianoMigrazione: il passaggio dagli armadietti per profilo a quello di casa;
//   - unisciFarmaci / ricollegaTerapia / ricollegaDocumento: l'unione dei doppioni che l'utente conferma;
//   - profiliInTerapia: "In terapia per: …" nella scheda del farmaco.

export const SEZIONI = [
  { id: 'farmaco', nome: 'Farmaci' },
  { id: 'veterinario', nome: 'Veterinari' },
  { id: 'integratore', nome: 'Integratori' },
  { id: 'parafarmaco', nome: 'Parafarmaci' },
];
const ID_SEZIONI = new Set(SEZIONI.map(s => s.id));

// Versione del passaggio: alla 1.0.8 l'app la scrive in users/{uid}.armadietto.v quando ha finito.
export const VERSIONE_MIGRAZIONE = 1;

// Sezione proposta per un farmaco (l'utente può cambiarla). Un campo sezione già valido vince sempre.
// Veterinari: segnati dal catalogo veterinario, o antiparassitari di un profilo animale (collari, pipette).
// Integratori: tipo integratore (F-17) o categoria "Vitamina/Integratore" senza codice AIC.
// Parafarmaci: cerotti, bende e simili senza codice AIC (non sono farmaci).
export function sezioneDi(m = {}, profilo = {}) {
  if (ID_SEZIONI.has(m.sezione)) return m.sezione;
  if (m.veterinario) return 'veterinario';
  if (profilo?.tipo === 'animale' && m.categoria === 'Antiparassitario') return 'veterinario';
  if (m.tipo === 'integratore') return 'integratore';
  if (!m.aic && m.categoria === 'Vitamina/Integratore') return 'integratore';
  if (!m.aic && m.categoria === 'Cerotti/Bende') return 'parafarmaco';
  return 'farmaco';
}

const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Due farmaci sono "lo stesso" se hanno lo stesso codice AIC (stessa confezione), altrimenti
// se hanno lo stesso nome, la stessa confezione e la stessa unità. Senza nome non si uniscono mai.
export function chiaveDoppione(m = {}) {
  const aic = String(m.aic || '').replace(/\D/g, '');
  if (aic.length >= 6) return 'aic:' + aic;
  const nome = norm(m.nome);
  if (!nome) return null;
  return ['nome', nome, norm(m.confezione), norm(m.unita), m.veterinario ? 'vet' : ''].join('|');
}

// profili: [{ id, nome, tipo, medicinali: [{ id, ... }] }]
// Restituisce i gruppi di farmaci uguali presenti in PIÙ profili (o più volte nello stesso):
// [{ chiave, nome, voci: [{ profiloId, profiloNome, medId, med }] }], nell'ordine in cui compaiono.
export function trovaDoppioni(profili = []) {
  const gruppi = new Map();
  for (const p of profili) for (const med of p.medicinali || []) {
    const k = chiaveDoppione(med); if (!k) continue;
    if (!gruppi.has(k)) gruppi.set(k, { chiave: k, nome: med.nome, voci: [] });
    gruppi.get(k).voci.push({ profiloId: p.id, profiloNome: p.nome || '', medId: med.id, med });
  }
  return [...gruppi.values()].filter(g => g.voci.length > 1);
}

const giornoMin = (a, b) => (!a ? b : !b ? a : (a < b ? a : b));

// Unisce farmaci uguali in uno. scorteOggi(med) = pezzi rimasti oggi (calcolati dall'app con le terapie
// del loro profilo); senza, vale med.quantita. Le scorte si sommano solo con la stessa unità.
// La scadenza è la più vicina (meglio avvisare prima), la soglia la più bassa, la ricetta se una la chiede.
export function unisciFarmaci(meds = [], { scorteOggi = m => m.quantita, oggi = '', adesso = Date.now() } = {}) {
  if (!meds.length) return null;
  const [primo] = meds;
  const stessaUnita = meds.every(m => (m.unita || '') === (primo.unita || ''));
  const out = { ...primo };
  if (stessaUnita) {
    const tot = meds.reduce((s, m) => { const q = Number(scorteOggi(m)); return s + (Number.isFinite(q) && q > 0 ? q : 0); }, 0);
    out.quantita = Math.round(tot * 100) / 100;
    if (oggi) out.dataAggiornaScorte = oggi;
    out.scorteTs = adesso;
  }
  out.scadenza = meds.reduce((s, m) => giornoMin(s, m.scadenza || ''), '');
  const soglie = meds.map(m => Number(m.soglia)).filter(Number.isFinite);
  if (soglie.length) out.soglia = Math.min(...soglie);
  out.ricetta = meds.some(m => m.ricetta);
  const note = [...new Set(meds.map(m => String(m.note || '').trim()).filter(Boolean))];
  out.note = note.join('\n').slice(0, 2000);
  const lotti = [...new Set(meds.map(m => String(m.lotto || '').trim()).filter(Boolean))];
  if (lotti.length) out.lotto = lotti.join(', ').slice(0, 500);
  const creati = meds.map(m => Number(m.createdAt)).filter(Number.isFinite);
  if (creati.length) out.createdAt = Math.min(...creati);
  for (const k of ['aic', 'gtin', 'principio', 'confezione', 'foglietto', 'categoria', 'specie', 'foto'])
    if (!out[k]) { const m = meds.find(x => x[k]); if (m) out[k] = m[k]; }
  return out;
}

// Piano del passaggio. unisci = Set delle chiavi dei doppioni che l'utente ha deciso di unire.
// Ogni farmaco tiene il suo id (gli id di Firestore sono casuali: due profili non ne hanno di uguali),
// così terapie, prese e documenti non cambiano. Solo i doppioni uniti prendono l'id del primo.
// Restituisce { farmaci: [{ id, dati, origini: [{ profiloId, medId }] }], rimappa: { [profiloId]: { vecchioId: nuovoId } } }.
export function pianoMigrazione(profili = [], { unisci = new Set(), scorteOggi, oggi = '', adesso = Date.now() } = {}) {
  const farmaci = [], rimappa = {}, presi = new Set(), usati = new Set();
  const doppioni = new Map(trovaDoppioni(profili).filter(g => unisci.has(g.chiave)).map(g => [g.chiave, g]));
  const nuovoId = (id, profiloId) => {
    let n = id; let i = 1;
    while (usati.has(n)) n = `${id}_${profiloId}${i > 1 ? i : ''}`, i++;
    usati.add(n); return n;
  };
  for (const p of profili) for (const med of p.medicinali || []) {
    const k = chiaveDoppione(med);
    const g = k && doppioni.get(k);
    if (g) {
      if (presi.has(k)) continue;
      presi.add(k);
      const id = nuovoId(g.voci[0].medId, g.voci[0].profiloId);
      const dati = unisciFarmaci(g.voci.map(v => v.med), { scorteOggi, oggi, adesso });
      dati.sezione = sezioneDi(dati, profili.find(x => x.id === g.voci[0].profiloId));
      delete dati.id;
      farmaci.push({ id, dati, origini: g.voci.map(v => ({ profiloId: v.profiloId, medId: v.medId })) });
      for (const v of g.voci) if (v.medId !== id) (rimappa[v.profiloId] ||= {})[v.medId] = id;
      continue;
    }
    const id = nuovoId(med.id, p.id);
    const { id: _, ...dati } = med;
    dati.sezione = sezioneDi(med, p);
    farmaci.push({ id, dati, origini: [{ profiloId: p.id, medId: med.id }] });
    if (id !== med.id) (rimappa[p.id] ||= {})[med.id] = id;
  }
  return { farmaci, rimappa };
}

// Cambia gli id dei farmaci di una terapia secondo la mappa del suo profilo: medicinali, prese
// ("medId@08:00") e dosi al bisogno ({ m: medId }). Restituisce null se non c'è niente da cambiare.
export function ricollegaTerapia(t = {}, mappa = {}) {
  const nuovo = id => mappa[id] || id;
  if (!Object.keys(mappa).length) return null;
  let cambiato = false;
  const medicinali = (t.medicinali || []).map(m => { const id = nuovo(m.medId); if (id !== m.medId) { cambiato = true; return { ...m, medId: id }; } return m; });
  const prese = {};
  for (const [g, lista] of Object.entries(t.prese || {})) prese[g] = (lista || []).map(c => {
    const at = String(c).lastIndexOf('@'); if (at < 0) return c;
    const id = c.slice(0, at); const n = nuovo(id);
    if (n !== id) { cambiato = true; return n + c.slice(at); }
    return c;
  });
  const bisogno = {};
  for (const [g, lista] of Object.entries(t.bisogno || {})) bisogno[g] = (lista || []).map(b => {
    const n = nuovo(b?.m); if (b && n !== b.m) { cambiato = true; return { ...b, m: n }; } return b;
  });
  if (!cambiato) return null;
  const out = { medicinali };
  if (t.prese) out.prese = prese;
  if (t.bisogno) out.bisogno = bisogno;
  return out;
}

export function ricollegaDocumento(d = {}, mappa = {}) {
  const ids = d.medicinaliIds || [];
  if (!ids.some(id => mappa[id])) return null;
  return { medicinaliIds: [...new Set(ids.map(id => mappa[id] || id))] };
}

// Controllo prima di cancellare i vecchi farmaci: ogni farmaco di ogni terapia deve trovarsi
// nell'armadietto nuovo (dopo la rimappatura). Restituisce l'elenco dei mancanti (vuoto = tutto ok).
export function farmaciMancanti(profili = [], piano = { farmaci: [], rimappa: {} }) {
  const ci = new Set(piano.farmaci.map(f => f.id));
  const mancanti = [];
  for (const p of profili) {
    const mappa = piano.rimappa[p.id] || {};
    for (const t of p.terapie || []) for (const m of t.medicinali || []) {
      const id = mappa[m.medId] || m.medId;
      if (m.medId && !ci.has(id)) mancanti.push({ profiloId: p.id, terapiaId: t.id, medId: m.medId });
    }
  }
  return mancanti;
}

// "In terapia per: …": i profili con una terapia attiva (non archiviata) che usa il farmaco.
// terapiePerProfilo: [{ profilo: { id, nome }, terapie: [...] }]
export function profiliInTerapia(medId, terapiePerProfilo = []) {
  return terapiePerProfilo
    .filter(({ terapie }) => (terapie || []).some(t => !t.archiviata && (t.medicinali || []).some(m => m.medId === medId)))
    .map(({ profilo }) => profilo);
}

// Per chi segue un profilo da fuori ("Condividi il profilo"): solo i farmaci delle sue terapie.
export function farmaciVisibiliA(farmaci = [], terapie = []) {
  const ids = new Set();
  for (const t of terapie || []) for (const m of t.medicinali || []) if (m.medId) ids.add(m.medId);
  return farmaci.filter(f => ids.has(f.id));
}

// Testo del messaggio a comparsa alla prima apertura della 1.0.8.
export function testoNovita({ profili = 0, doppioniUniti = 0 } = {}) {
  const righe = ['Ora c\'è un solo armadietto per tutta la casa, diviso in Farmaci, Veterinari, Integratori e Parafarmaci.'];
  if (profili > 1) righe.push(`Abbiamo messo insieme i farmaci dei tuoi ${profili} profili. Terapie, promemoria e agenda restano di ciascuno.`);
  else righe.push('Terapie, promemoria e agenda restano del loro profilo.');
  if (doppioniUniti) righe.push(`${doppioniUniti === 1 ? 'Un farmaco che era in più profili è stato unito' : `${doppioniUniti} farmaci che erano in più profili sono stati uniti`}: le scorte si sommano.`);
  righe.push('Le scorte di un farmaco calano con le dosi di tutti quelli che lo usano.');
  return righe.join('\n\n');
}

// Scritture del passaggio, in ordine, da eseguire a blocchi (writeBatch) dall'app. I percorsi sono
// relativi a users/{uid}. Per qualche versione i farmaci restano ANCHE nei profili (le app vecchie
// leggono da lì): per i doppioni uniti il farmaco unito prende il posto dei vecchi in ogni profilo.
// L'ultima scrittura segna il passaggio come fatto (users/{uid}.armadietto), così se si interrompe
// alla prossima apertura riparte da capo senza danni (le scritture sono idempotenti).
// profili: [{ id, medicinali, terapie, documenti }]; piano: risultato di pianoMigrazione.
export function operazioniMigrazione(profili = [], piano = { farmaci: [], rimappa: {} }, { adesso = Date.now() } = {}) {
  const ops = [];
  // copie: i profili dove il farmaco resta anche (per le app vecchie e per chi segue il profilo).
  for (const f of piano.farmaci) ops.push({ op: 'set', percorso: ['armadietto', f.id], dati: { ...f.dati, copie: [...new Set(f.origini.map(o => o.profiloId))] } });
  let uniti = 0;
  for (const f of piano.farmaci) {
    if (f.origini.length < 2) continue;
    uniti++;
    for (const o of f.origini) {
      ops.push({ op: 'set', percorso: ['profili', o.profiloId, 'medicinali', f.id], dati: senzaCasa(f.dati) });   // nel profilo come prima
      if (o.medId !== f.id) ops.push({ op: 'delete', percorso: ['profili', o.profiloId, 'medicinali', o.medId] });
    }
  }
  for (const p of profili) {
    const mappa = piano.rimappa[p.id] || {};
    for (const t of p.terapie || []) {
      const nuovo = ricollegaTerapia(t, mappa);
      if (nuovo) ops.push({ op: 'update', percorso: ['profili', p.id, 'terapie', t.id], dati: nuovo });
    }
    for (const d of p.documenti || []) {
      const nuovo = ricollegaDocumento(d, mappa);
      if (nuovo) ops.push({ op: 'update', percorso: ['profili', p.id, 'documenti', d.id], dati: nuovo });
    }
  }
  ops.push({ op: 'merge', percorso: [], dati: { armadietto: { v: VERSIONE_MIGRAZIONE, dal: adesso, uniti } } });
  return ops;
}

// Divide le scritture in blocchi per writeBatch (massimo 500 per blocco; ne usiamo meno per stare larghi).
export function aBlocchi(ops = [], dimensione = 400) {
  const out = [];
  for (let i = 0; i < ops.length; i += dimensione) out.push(ops.slice(i, i + dimensione));
  return out;
}

// Il farmaco com'è nella copia del profilo: senza i campi che servono solo all'armadietto di casa.
export function senzaCasa(dati = {}) {
  const { sezione, copie, id, ...resto } = dati;
  return resto;
}

// Campi delle scorte: quando un'app vecchia aggiorna le scorte nella copia del profilo, l'armadietto le prende.
export const CAMPI_SCORTE = ['quantita', 'dataAggiornaScorte', 'scorteTs'];

// Allineamento a ogni apertura (dalla 1.0.8, finché ci sono app vecchie che scrivono nei profili).
// casa: [{ id, ...dati }] dell'armadietto; profili: [{ id, tipo, medicinali: [{ id, ... }] }].
// Restituisce le scritture da fare sull'armadietto:
//   - un farmaco aggiunto in un profilo da un'app vecchia (o da un'importazione) entra nell'armadietto;
//   - un profilo che ha la copia ma non è in copie ci viene aggiunto;
//   - scorte aggiornate nella copia dopo quelle dell'armadietto (scorteTs più recente) passano all'armadietto.
// Niente cancellazioni: una copia che manca può essere solo una scrittura non ancora arrivata.
export function allineamentoCasa(casa = [], profili = []) {
  const perId = new Map(casa.map(m => [m.id, m]));
  const nuovi = new Map(), modifiche = new Map();
  for (const p of profili) for (const med of p.medicinali || []) {
    const c = perId.get(med.id);
    if (!c) {
      const n = nuovi.get(med.id);
      if (n) { if (!n.copie.includes(p.id)) n.copie.push(p.id); continue; }
      nuovi.set(med.id, { ...senzaCasa(med), sezione: sezioneDi(med, p), copie: [p.id] });
      continue;
    }
    const mod = modifiche.get(med.id) || {};
    const copie = mod.copie || c.copie || [];
    if (!copie.includes(p.id)) mod.copie = [...copie, p.id];
    const tsCopia = Number(med.scorteTs) || 0, tsCasa = Number(mod.scorteTs ?? c.scorteTs) || 0;
    if (tsCopia > tsCasa) for (const k of CAMPI_SCORTE) if (med[k] !== undefined) mod[k] = med[k];
    if (Object.keys(mod).length) modifiche.set(med.id, mod);
  }
  return [
    ...[...nuovi].map(([id, dati]) => ({ op: 'set', percorso: ['armadietto', id], dati })),
    ...[...modifiche].map(([id, dati]) => ({ op: 'update', percorso: ['armadietto', id], dati })),
  ];
}

// Ritorno agli armadietti per profilo (prima di attivare la Protezione avanzata, finché la chiave di casa
// non c'è): ogni farmaco torna in ogni profilo di copie, o nel primo profilo se non ne ha; poi l'armadietto
// si svuota e il segno del passaggio si toglie. primoProfilo: id del profilo che lo riceve se non ha copie.
export function operazioniRitorno(casa = [], { profiliIds = [], primoProfilo = '' } = {}) {
  const esistono = new Set(profiliIds);
  const ops = [];
  for (const m of casa) {
    let dove = (m.copie || []).filter(p => esistono.has(p));
    if (!dove.length && primoProfilo) dove = [primoProfilo];
    for (const p of dove) ops.push({ op: 'set', percorso: ['profili', p, 'medicinali', m.id], dati: senzaCasa(m) });
  }
  for (const m of casa) ops.push({ op: 'delete', percorso: ['armadietto', m.id] });
  ops.push({ op: 'togli-segno', percorso: [] });
  return ops;
}
