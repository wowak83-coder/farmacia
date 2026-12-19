// Avviso di dose saltata (F-03): funzioni senza Firebase, usate dall'app e dalla Cloud Function
// (functions/index.js). Chi attiva l'avviso su un profilo (proprietario o familiare che lo segue)
// riceve una notifica se una dose prevista non è segnata come presa dopo RITARDO_MIN minuti.
// Gli orari delle dosi sono in ora italiana: la funzione gira con TZ=Europe/Rome.
import { dosiDelGiorno, isoLocale } from './calcoli.js';

export const RITARDO_MIN = 30;     // minuti dopo l'orario della dose
export const FINESTRA_MIN = 20;    // la funzione gira ogni 5 minuti: margine se un giro salta
export const FUSO = 'Europe/Rome';

const due = n => String(n).padStart(2, '0');
// "AAAA-MM-GGTHH:MM" in ora locale: si confronta come testo.
export function orologio(d) { return `${isoLocale(d)}T${due(d.getHours())}:${due(d.getMinutes())}`; }

// Dosi non segnate il cui orario + ritardo cade in (adesso - finestra, adesso].
export function dosiDaAvvisare(terapie, medicinali, adesso = new Date(), { ritardo = RITARDO_MIN, finestra = FINESTRA_MIN } = {}) {
  const fino = new Date(adesso.getTime() - ritardo * 60000);
  const dal = new Date(fino.getTime() - finestra * 60000);
  const a = orologio(dal), b = orologio(fino);
  const out = [];
  for (const giorno of new Set([isoLocale(dal), isoLocale(fino)])) {
    for (const d of dosiDelGiorno(terapie || [], medicinali || [], giorno)) {
      const quando = `${giorno}T${d.ora}`;
      if (!d.presa && quando > a && quando <= b) out.push({ giorno, ora: d.ora, terapiaId: d.terapiaId, chiave: d.chiave });
    }
  }
  return out;
}

// Identificativo dell'avviso già mandato (uno per dose e per persona): niente doppioni tra un giro e l'altro.
export function chiaveAvviso(uid, owner, profiloId, d) {
  return [uid, owner, profiloId, d.terapiaId, d.giorno, d.chiave].join('_').replace(/[^A-Za-z0-9_@:-]/g, '-').slice(0, 1400);
}

// Testo della notifica: niente nome del farmaco (passa dai server di Apple e Google), come le notifiche anonime.
export function testoAvviso(nomeProfilo, dosi) {
  const ore = [...new Set(dosi.map(d => d.ora))].sort();
  const chi = nomeProfilo || 'Un profilo';
  return {
    title: 'Dose non segnata',
    body: ore.length === 1
      ? `${chi}: la dose delle ${ore[0]} non è ancora segnata come presa.`
      : `${chi}: le dosi delle ${ore.slice(0, -1).join(', ')} e delle ${ore.at(-1)} non sono ancora segnate come prese.`,
  };
}

// Può ricevere avvisi su quel profilo? Il proprietario, o un familiare che lo segue ancora.
export function puoSorvegliare(uid, owner, profilo) {
  return !!profilo && (uid === owner || !!(profilo.membri || {})[uid]);
}

export function chiaveSorveglia(owner, profiloId) { return `${owner}_${profiloId}`; }
