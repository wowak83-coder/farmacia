// ---- "NON MI SERVE PIÙ" (F-14) ----
// Cosa fare di un farmaco che non serve più (fine della cura, una persona cara che non c'è più…).
// In Italia i farmaci ancora validi, in confezione integra, si possono donare (legge 166/2016):
// le farmacie che aderiscono a RecuperoFarmaci del Banco Farmaceutico li raccolgono per gli enti
// assistenziali. Non si possono donare i farmaci da frigorifero, gli stupefacenti e psicotropi e quelli
// solo ospedalieri. Scaduti o aperti vanno nei contenitori per i farmaci, di solito davanti alle farmacie.
// Qui c'è solo il primo giudizio sui dati dell'armadietto: confezione chiusa e conservazione li controlla
// la persona, e l'ultima parola è del farmacista.

export const MESI_MINIMI = 6;   // molte raccolte chiedono qualche mese di validità residua
export const LINK_RECUPERO = 'https://www.bancofarmaceutico.org/';
export const CONTROLLI = [
  'La confezione è chiusa e integra, con il foglietto illustrativo',
  'Non va conservato in frigorifero',
  'Non è uno stupefacente né un farmaco solo per uso ospedaliero (nel dubbio decide il farmacista)',
];

// Mesi (con decimali) da oggi alla fine del mese di scadenza: "01/2027" vale fino al 31 gennaio.
export function mesiValidita(scadenza, oggi) {
  if (!/^\d{4}-\d{2}$/.test(scadenza || '') || !/^\d{4}-\d{2}-\d{2}/.test(oggi || '')) return null;
  const [y, m] = scadenza.split('-').map(Number);
  const [oy, om, od] = oggi.slice(0, 10).split('-').map(Number);
  return (new Date(y, m, 1) - new Date(oy, om - 1, od)) / (86400000 * 30.44);
}

// esito: 'dona' (si può donare, dopo i CONTROLLI), 'controlla' (chiedi al farmacista), 'smaltisci'.
export function valutaFarmaco(m, oggi) {
  const mesi = mesiValidita(m?.scadenza, oggi);
  if (mesi !== null && mesi <= 0) return { esito: 'smaltisci', motivo: 'È scaduto: non si può donare' };
  // Gli integratori (F-17) non sono farmaci: la raccolta RecuperoFarmaci non li accetta.
  if (m?.tipo === 'integratore') return { esito: 'controlla', motivo: 'È un integratore: la raccolta dei farmaci non lo accetta. Se è chiuso e ancora valido puoi regalarlo a chi lo usa' };
  if (m?.categoria === 'Vaccino') return { esito: 'smaltisci', motivo: 'I vaccini vanno tenuti in frigorifero: non si possono donare' };
  if (m?.specie) return { esito: 'controlla', motivo: 'È un farmaco veterinario: la raccolta di solito accetta solo farmaci per persone, chiedi al farmacista o al veterinario' };
  if (mesi === null) return { esito: 'controlla', motivo: 'Manca la scadenza: controllala sulla confezione' };
  if (mesi < MESI_MINIMI) return { esito: 'controlla', motivo: `Scade entro ${MESI_MINIMI} mesi: alcune farmacie non lo accettano` };
  return { esito: 'dona', motivo: 'È ancora valido: se la confezione è chiusa si può donare' };
}

export function raggruppa(medicinali, oggi) {
  const g = { dona: [], controlla: [], smaltisci: [] };
  for (const m of medicinali || []) g[valutaFarmaco(m, oggi).esito].push({ m, ...valutaFarmaco(m, oggi) });
  for (const k of Object.keys(g)) g[k].sort((a, b) => String(a.m.nome || '').localeCompare(String(b.m.nome || ''), 'it'));
  return g;
}

function riga(m) {
  const scad = /^\d{4}-\d{2}$/.test(m.scadenza || '') ? `scad. ${m.scadenza.slice(5)}/${m.scadenza.slice(0, 4)}` : '';
  const qta = m.quantita != null && m.quantita !== '' ? `${m.quantita} ${m.unita || ''}`.trim() : '';
  return '- ' + [m.nome || 'Farmaco', m.confezione, scad, qta].filter(Boolean).join(' · ');
}

// Elenco da mostrare in farmacia (lo condivide la persona: niente nome del profilo).
export function testoElenco(gruppi) {
  const parti = ['Farmaci che non servono più'];
  if (gruppi.dona.length) parti.push('Da donare (RecuperoFarmaci):\n' + gruppi.dona.map(x => riga(x.m)).join('\n'));
  if (gruppi.controlla.length) parti.push('Da controllare con il farmacista:\n' + gruppi.controlla.map(x => riga(x.m)).join('\n'));
  if (gruppi.smaltisci.length) parti.push('Da smaltire nei contenitori per farmaci:\n' + gruppi.smaltisci.map(x => riga(x.m)).join('\n'));
  return parti.join('\n\n');
}
