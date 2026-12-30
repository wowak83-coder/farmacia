// ---- PROTEZIONE AVANZATA (F-08): QUALI CAMPI SI CIFRANO ----
// Per ogni tipo di documento c'è lo "scheletro" che resta in chiaro (serve alle regole, ai promemoria,
// allo spazio e all'avviso di dose saltata, F-03); tutto il resto finisce cifrato nel campo `cif`.
// Un campo nuovo che non è nello scheletro viene cifrato: in dubbio si protegge.
// Decisione di Fabrizio del 20/12: date, orari, fasi, quantità e dosi segnate restano in chiaro.
import { cifra, decifra } from './cripto.js';

export const SCHELETRO = {
  profilo: ['colore', 'tipo', 'membri', 'membriNomi', 'invito', 'chiave', 'contato', 'createdAt', 'updatedAt'],
  medicinale: ['quantita', 'unita', 'scadenza', 'soglia', 'ricetta', 'ricettaChiesta', 'dataAggiornaScorte', 'scorteTs', 'createdAt', 'updatedAt'],
  terapia: ['cronica', 'inizio', 'fine', 'frequenza', 'attiva', 'archiviata', 'pausaDal', 'pause', 'prese', 'bisogno', 'medicinali', 'createdAt', 'updatedAt'],
  documento: ['data', 'validoFino', 'allegati', 'medicinaliIds', 'terapieIds', 'archiviato', 'archiviatoIl', 'createdAt', 'updatedAt'],
  // Agenda (F-12): giorno, ora e ripetizione restano in chiaro (promemoria); il resto (tipo, titolo, luogo,
  // medico, note, cosa portare, domande) va in `cif`.
  appuntamento: ['data', 'ora', 'ripeti', 'ricordaPrenotare', 'createdAt', 'updatedAt'],
  // Armadietto di casa (F-32): come un farmaco, più sezione e profili con la copia (servono alle app vecchie
  // e alle regole). Si cifra con la chiave di casa, non con quella di un profilo.
  armadio: ['quantita', 'unita', 'scadenza', 'soglia', 'ricetta', 'ricettaChiesta', 'dataAggiornaScorte', 'scorteTs', 'sezione', 'copie', 'createdAt', 'updatedAt'],
};
// Dentro le liste: dei farmaci di una terapia restano orari, fasi e quantità (servono ai promemoria
// e alle scorte), degli allegati percorso e dimensione (servono allo spazio). Il resto va in `cif`.
const SCHELETRO_MED_TERAPIA = ['medId', 'alarms', 'fasi', 'posDosi', 'posQxDose', 'bisogno', 'maxGiorno', 'intervalloOre'];
const SCHELETRO_ALLEGATO = ['id', 'path', 'tipo', 'dimensione', 'cifrato'];
const LISTE = { terapia: ['medicinali', 'medId', SCHELETRO_MED_TERAPIA], documento: ['allegati', 'id', SCHELETRO_ALLEGATO] };

export const TIPI = Object.keys(SCHELETRO);
export const inScheletro = (tipo, campo) => SCHELETRO[tipo].includes(String(campo).split('.')[0]);
// Valore da usare in `modifica` per togliere un campo cifrato (al posto di deleteField()).
export const TOGLI = Symbol('togli');
export function tipoDaPercorso(path) {
  const p = String(path || '').split('/');
  if (p[0] === 'users' && p[2] === 'armadietto' && p.length === 4) return 'armadio';
  if (p[0] !== 'users' || p[2] !== 'profili') return null;
  if (p.length === 4) return 'profilo';
  if (p.length === 6) return { medicinali: 'medicinale', terapie: 'terapia', documenti: 'documento', appuntamenti: 'appuntamento' }[p[4]] || null;
  return null;
}

function dividi(tipo, dati) {
  const sk = SCHELETRO[tipo], chiaro = {}, segreto = {};
  for (const [k, v] of Object.entries(dati || {})) {
    if (k === 'cif' || k === 'id' || k.startsWith('_')) continue;   // id e campi di servizio dell'app (_owner…)
    (sk.includes(k) ? chiaro : segreto)[k] = v;
  }
  const lista = LISTE[tipo];
  if (lista && Array.isArray(chiaro[lista[0]])) {
    const [campo, id, skl] = lista, parti = {};
    chiaro[campo] = chiaro[campo].map(x => {
      const c = {}, s = {};
      for (const [k, v] of Object.entries(x || {})) (skl.includes(k) ? c : s)[k] = v;
      if (Object.keys(s).length) parti[x?.[id]] = s;
      return c;
    });
    if (Object.keys(parti).length) segreto['__' + campo] = parti;
  }
  return { chiaro, segreto };
}

// Documento intero (setDoc/addDoc) → scheletro + cif.
export async function chiudi(tipo, chiave, dati) {
  const { chiaro, segreto } = dividi(tipo, dati);
  return Object.keys(segreto).length ? { ...chiaro, cif: await cifra(chiave, segreto) } : chiaro;
}

// Documento letto → com'era prima della cifratura. Senza `cif` (dati non protetti) torna uguale.
// Le prese al bisogno hanno il motivo cifrato voce per voce (vedi chiudiMotivo): la voce originale
// resta in `_raw` (non enumerabile) per poterla togliere con arrayRemove.
export async function apri(tipo, chiave, dati) {
  if (!dati) return dati;
  let out = dati;
  if (typeof dati.cif === 'string') {
    const { cif, ...chiaro } = dati;
    const segreto = await decifra(chiave, cif);
    const lista = LISTE[tipo];
    const parti = lista ? segreto['__' + lista[0]] : null;
    if (lista) delete segreto['__' + lista[0]];
    out = { ...chiaro, ...segreto };
    if (lista && Array.isArray(chiaro[lista[0]]))
      out[lista[0]] = chiaro[lista[0]].map(x => ({ ...x, ...(parti?.[x?.[lista[1]]] || {}) }));
  }
  if (tipo === 'terapia' && out.bisogno && typeof out.bisogno === 'object') {
    const b = {};
    for (const [g, voci] of Object.entries(out.bisogno)) {
      b[g] = await Promise.all((Array.isArray(voci) ? voci : []).map(async v => {
        if (typeof v?.motivo !== 'string' || !v.motivo.startsWith('c1.')) return v;
        let motivo = '';
        try { motivo = String(await decifra(chiave, v.motivo)); } catch { motivo = ''; }
        const nuova = { ...v, motivo };
        Object.defineProperty(nuova, '_raw', { value: v, enumerable: false });
        return nuova;
      }));
    }
    out = { ...out, bisogno: b };
  }
  return out;
}

// Aggiornamento parziale (updateDoc con un oggetto). `attuale` è il documento già aperto.
// I campi dello scheletro passano così come sono (anche i percorsi con il punto, es. "membri.x");
// se cambia anche un solo campo segreto si riscrive tutto `cif` partendo da `attuale`.
export async function modifica(tipo, chiave, attuale, modifiche) {
  const sk = SCHELETRO[tipo];
  const radice = k => k.split('.')[0];
  const lista = LISTE[tipo]?.[0];
  const tocca = Object.keys(modifiche).some(k => !sk.includes(radice(k)) || radice(k) === lista);
  if (!tocca) return { ...modifiche };
  if (Object.keys(modifiche).some(k => k.includes('.') && !sk.includes(radice(k))))
    throw new Error('Campo cifrato modificato con un percorso: non supportato');
  const unito = { ...(attuale || {}) };
  for (const [k, v] of Object.entries(modifiche)) if (!k.includes('.')) { if (v === TOGLI) delete unito[k]; else unito[k] = v; }
  const { chiaro, segreto } = dividi(tipo, unito);
  const out = {};
  for (const [k, v] of Object.entries(modifiche)) if (sk.includes(radice(k)) && v !== TOGLI) out[k] = k === lista ? chiaro[lista] : v;
  out.cif = await cifra(chiave, segreto);
  return out;
}

// Motivo di una presa al bisogno: cifrato da solo, perché la voce si aggiunge con arrayUnion.
export async function chiudiMotivo(chiave, voce) {
  if (!voce?.motivo) return voce;
  return { ...voce, motivo: await cifra(chiave, voce.motivo) };
}
