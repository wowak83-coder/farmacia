// Blocco dell'app con Face ID / Touch ID / impronta (o codice del telefono): funzioni senza plugin,
// così si possono provare con "npm test". La parte nativa è in index.html.
//
// Impostazioni (solo su questo dispositivo, in localStorage):
//   farm_blocco         "1" se il blocco è attivo
//   farm_blocco_attesa  secondi in background prima di richiedere lo sblocco (0, 60, 300)

export const ATTESE = [
  { s: 0, nome: 'Subito' },
  { s: 60, nome: 'Dopo 1 minuto' },
  { s: 300, nome: 'Dopo 5 minuti' },
];
export const ATTESA_PREDEFINITA = 60;

export function leggiAttesa(valore) {
  const n = Number(valore);
  return ATTESE.some(a => a.s === n) && valore !== null && valore !== '' ? n : ATTESA_PREDEFINITA;
}

// L'app è rimasta in background da "nascostaDa" (ms) ad "adesso" (ms): va bloccata?
// Se non sappiamo quando è andata in background (null) blocchiamo per sicurezza.
export function deveBloccare({ attivo, nascostaDa, adesso, attesaS }) {
  if (!attivo) return false;
  if (nascostaDa == null || !Number.isFinite(nascostaDa)) return true;
  const trascorso = adesso - nascostaDa;
  if (trascorso < 0) return true;   // orologio spostato all'indietro: meglio chiedere
  return trascorso >= attesaS * 1000;
}

// Nome da mostrare per il tipo di sblocco offerto dal telefono.
// biometryType del plugin: 1 Touch ID, 2 Face ID (iPhone); 3 impronta, 4 volto, 5 iride,
// 6 più di uno (Android); 7 solo codice / PIN / sequenza del dispositivo.
export function nomeSblocco(biometryType) {
  if (biometryType === 2) return 'Face ID';
  if (biometryType === 1) return 'Touch ID';
  if (biometryType === 3) return 'impronta';
  if (biometryType === 4) return 'riconoscimento del volto';
  if (biometryType === 5) return 'riconoscimento dell\'iride';
  if (biometryType === 6) return 'impronta o volto';
  return 'codice del telefono';
}

// L'utente (o il sistema) ha annullato la richiesta? Non è un errore da mostrare.
// Codici del plugin: 11 annullato dall'app, 15 dal sistema, 16 dall'utente.
export function eAnnullato(err) {
  if (['11', '15', '16'].includes(String(err?.code ?? ''))) return true;
  return /cancel/i.test(String(err?.message ?? ''));
}
