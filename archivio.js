// Archivio di Cerottino: terapie concluse e documenti passati, più la ricerca nelle terapie.
// Funzioni "pure" (niente Firebase né pagina), provate con `npm test`.
//
// Una terapia va nell'archivio quando:
//   - è finita (non continuativa, con data di fine passata), oppure
//   - l'utente l'ha archiviata: campo archiviata = "AAAA-MM-GG" (giorno dell'archiviazione).
//     Da quel giorno non è più prevista (niente promemoria, niente dosi "saltate").
// Un documento va nell'archivio quando:
//   - l'utente l'ha archiviato (archiviato = true), oppure
//   - ha una data "Valido fino al" già passata (ricetta o piano scaduto).
// Nulla viene cancellato: dati, dosi prese e file restano dove sono.

import { storico, aggiungiGiorni, isoLocale, GIORNI_STORICO } from './calcoli.js';
import { normRicerca, statoValidita, dataPerRicerca } from './documenti.js';

// ---- TERAPIE ----
export function terapiaArchiviata(t) { return /^\d{4}-\d{2}-\d{2}$/.test(t?.archiviata || ''); }
export function terapiaTerminata(t, oggi) { return !t?.cronica && !!t?.fine && t.fine < oggi; }
export function terapiaInArchivio(t, oggi) { return terapiaArchiviata(t) || terapiaTerminata(t, oggi); }

// "terminata" (finita per data) oppure "archiviata" (a mano); null se è in corso.
export function motivoArchivio(t, oggi) {
  if (terapiaTerminata(t, oggi) && (!terapiaArchiviata(t) || t.fine < t.archiviata)) return 'terminata';
  if (terapiaArchiviata(t)) return 'archiviata';
  return null;
}

// Primo giorno della terapia: data di inizio, altrimenti il giorno in cui è stata creata.
export function inizioTerapia(t) {
  if (t?.inizio) return t.inizio;
  if (t?.createdAt) return isoLocale(new Date(t.createdAt));
  return null;
}

// Ultimo giorno in cui la terapia era prevista (null se è ancora in corso e senza fine).
export function fineEffettiva(t) {
  const fine = !t?.cronica && t?.fine ? t.fine : null;
  if (terapiaArchiviata(t)) {
    // Archiviata dopo aver segnato una dose quel giorno: anche quel giorno fa parte della terapia
    // (altrimenti la dose presa sparirebbe dall'archivio).
    const presaQuelGiorno = (t.prese?.[t.archiviata] || []).length > 0;
    const ultimo = presaQuelGiorno ? t.archiviata : aggiungiGiorni(t.archiviata, -1);
    return fine && fine < ultimo ? fine : ultimo;
  }
  return fine;
}

// { correnti, archivio }: l'archivio dalla terapia finita più di recente.
export function dividiTerapie(terapie, oggi) {
  const correnti = [], archivio = [];
  (terapie || []).forEach(t => (terapiaInArchivio(t, oggi) ? archivio : correnti).push(t));
  archivio.sort((a, b) => String(fineEffettiva(b) || '').localeCompare(String(fineEffettiva(a) || ''))
    || (b.createdAt || 0) - (a.createdAt || 0));
  return { correnti, archivio };
}

// Dosi prese su previste durante tutta la terapia (al massimo gli ultimi GIORNI_STORICO giorni,
// quelli che teniamo). previste = 0 se la terapia non aveva orari o non è mai partita.
export function riepilogoTerapia(t, medicinali, adesso = new Date()) {
  const oggi = isoLocale(adesso);
  const limite = aggiungiGiorni(oggi, -(GIORNI_STORICO - 1));
  const inizio = inizioTerapia(t);
  let al = fineEffettiva(t) || oggi;
  if (al > oggi) al = oggi;
  let dal = inizio && inizio > limite ? inizio : limite;
  const parziale = !!inizio && inizio < limite;
  if (!inizio || dal > al) return { dal: inizio, al, previste: 0, prese: 0, percentuale: null, parziale: false };
  const st = storico([t], medicinali || [], dal, al, adesso);
  return { dal, al, previste: st.previste, prese: st.prese, percentuale: st.percentuale, parziale };
}

// Durata in giorni (inizio e fine compresi), null se non si può dire.
export function durataGiorni(dal, al) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dal || '') || !/^\d{4}-\d{2}-\d{2}$/.test(al || '') || al < dal) return null;
  const [y1, m1, d1] = dal.split('-').map(Number), [y2, m2, d2] = al.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}

// Ogni parola cercata deve comparire nel nome della terapia, nelle indicazioni, nei farmaci
// (nome, principio attivo, istruzioni) o nelle date di inizio e fine.
export function corrispondeTerapia(t, query, medicinali = []) {
  const parole = normRicerca(query).split(' ').filter(Boolean);
  if (!parole.length) return true;
  const farmaci = (t.medicinali || []).map(m => {
    const info = medicinali.find(x => x.id === m.medId);
    return [info?.nome || m.nome, info?.principio, m.posIstr].join(' ');
  });
  const testo = ' ' + normRicerca([t.nome, t.note, ...farmaci, dataPerRicerca(t.inizio), dataPerRicerca(t.fine)].join(' ')) + ' ';
  return parole.every(p => testo.includes(p));
}

// ---- DOCUMENTI ----
export function documentoScaduto(d, oggi) { return statoValidita(d?.validoFino, oggi) === 'exp'; }
export function documentoInArchivio(d, oggi) { return d?.archiviato === true || documentoScaduto(d, oggi); }
export function dividiDocumenti(documenti, oggi) {
  const correnti = [], archivio = [];
  (documenti || []).forEach(d => (documentoInArchivio(d, oggi) ? archivio : correnti).push(d));
  return { correnti, archivio };
}

// [[anno, [terapie]], ...] per anno di fine (dalla più recente).
export function terapiePerAnno(lista) {
  const gruppi = new Map();
  for (const t of lista) {
    const f = fineEffettiva(t) || inizioTerapia(t) || '';
    const anno = /^\d{4}/.test(f) ? f.slice(0, 4) : 'Senza data';
    if (!gruppi.has(anno)) gruppi.set(anno, []);
    gruppi.get(anno).push(t);
  }
  return [...gruppi.entries()];
}

// ---- GUIDA INIZIALE ----
// Si mostra una volta per utente. Se un giorno la guida cambia molto, si alza la versione
// e chi l'ha già vista la rivede una volta.
export const VERSIONE_GUIDA = 1;
export function guidaDaMostrare(...versioniViste) {
  return !versioniViste.some(v => Number(v) >= VERSIONE_GUIDA);
}
// L'app iOS e il sito sono diversi (fotocamera, promemoria, installazione): la guida si mostra
// una volta nell'app (guida.versione) e una volta nel browser (guida.web).
export function campoGuida(nativa) { return nativa ? 'versione' : 'web'; }
